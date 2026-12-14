const dgram = require('dgram');
const os = require('os');
const EventEmitter = require('events');

const MDNS_ADDR = '224.0.0.251';
const MDNS_PORT = 5353;
const SERVICE_TYPE = '_matrixwifi._tcp.local';

function encodeDnsName(name) {
  const clean = String(name || '').replace(/\.+$/, '');
  if (!clean) return Buffer.from([0]);
  const labels = clean.split('.').filter(Boolean);
  const parts = [];
  for (const label of labels) {
    const b = Buffer.from(label, 'utf8');
    const len = Math.min(63, b.length);
    parts.push(Buffer.from([len]), b.subarray(0, len));
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}

function decodeDnsName(buf, offset, depth = 0) {
  if (depth > 10 || offset >= buf.length) return { name: '', nextOffset: offset };
  const labels = [];
  let pos = offset;
  let jumped = false;
  let returnOffset = offset;

  while (pos < buf.length) {
    const len = buf[pos];
    if (len === 0) {
      if (!jumped) returnOffset = pos + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1];
      if (!jumped) returnOffset = pos + 2;
      jumped = true;
      const nested = decodeDnsName(buf, ptr, depth + 1);
      if (nested.name) labels.push(nested.name);
      break;
    }
    pos += 1;
    if (pos + len > buf.length) break;
    labels.push(buf.subarray(pos, pos + len).toString('utf8'));
    pos += len;
    if (!jumped) returnOffset = pos;
  }

  return { name: labels.join('.'), nextOffset: returnOffset };
}

function encodeTxtData(entries) {
  const parts = [];
  for (const [k, v] of Object.entries(entries || {})) {
    const line = `${k}=${v}`;
    const b = Buffer.from(line, 'utf8');
    const len = Math.min(255, b.length);
    parts.push(Buffer.from([len]), b.subarray(0, len));
  }
  if (parts.length === 0) return Buffer.from([0]);
  return Buffer.concat(parts);
}

function decodeTxtData(rdata) {
  const out = {};
  let pos = 0;
  while (pos < rdata.length) {
    const len = rdata[pos++];
    if (pos + len > rdata.length) break;
    const str = rdata.subarray(pos, pos + len).toString('utf8');
    pos += len;
    const eq = str.indexOf('=');
    if (eq > 0) {
      out[str.slice(0, eq)] = str.slice(eq + 1);
    }
  }
  return out;
}

function buildPtrQuery(serviceType) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0); // ID
  header.writeUInt16BE(0, 2); // Standard Query
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  const qname = encodeDnsName(serviceType);
  const qtail = Buffer.alloc(4);
  qtail.writeUInt16BE(12, 0); // TYPE = PTR
  qtail.writeUInt16BE(1, 2);  // CLASS = IN
  return Buffer.concat([header, qname, qtail]);
}

function buildRr(name, type, cls, ttl, rdata) {
  const nameBuf = encodeDnsName(name);
  const meta = Buffer.alloc(10);
  meta.writeUInt16BE(type, 0);
  meta.writeUInt16BE(cls, 2);
  meta.writeUInt32BE(ttl, 4);
  meta.writeUInt16BE(rdata.length, 8);
  return Buffer.concat([nameBuf, meta, rdata]);
}

function ipToBuffer(ip) {
  const octets = String(ip || '').split('.').map(n => parseInt(n, 10) & 0xff);
  if (octets.length !== 4) return null;
  return Buffer.from(octets);
}

class MdnsDiscovery extends EventEmitter {
  constructor(options = {}) {
    super();
    this.ftpPort = options.ftpPort || 2121;
    this.webPort = options.webPort || 8080;
    this.serviceName = options.serviceName || `MatrixWifi-${os.hostname().slice(0, 16)}`;
    this.hostFqdn = `${os.hostname().replace(/[^a-zA-Z0-9-]/g, '-') || 'matrixwifi'}.local`;
    this.socket = null;
    this.started = false;
    this.advertising = false;
    this.peers = new Map();
    this.srvRecords = new Map(); // instanceName -> { port, target }
    this.txtRecords = new Map(); // instanceName -> { webPort, platform }
    this.aRecords = new Map();   // hostTarget -> ip
    this.queryTimer = null;
    this.pruneTimer = null;
  }

  getLocalIpv4List() {
    const ifaces = os.networkInterfaces();
    const list = [];
    for (const key of Object.keys(ifaces)) {
      for (const iface of ifaces[key] || []) {
        if (iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254.')) {
          list.push(iface.address);
        }
      }
    }
    return list;
  }

  async start() {
    if (this.started) return;
    this.started = true;

    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.socket = sock;

    sock.on('error', () => {
      // Non-fatal: firewall or restricted sandbox might block UDP 5353
    });

    sock.on('message', (msg) => {
      try {
        this.handlePacket(msg);
      } catch (_) {}
    });

    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      sock.once('error', done);
      try {
        sock.bind(MDNS_PORT, () => {
          try {
            sock.setMulticastTTL(255);
            sock.setMulticastLoopback(true);
            try { sock.addMembership(MDNS_ADDR); } catch (_) {}
            for (const ip of this.getLocalIpv4List()) {
              try { sock.addMembership(MDNS_ADDR, ip); } catch (_) {}
            }
          } catch (_) {}
          done();
        });
      } catch (_) {
        done();
      }
    });

    this.sendQuery();
    setTimeout(() => this.sendQuery(), 1000);
    setTimeout(() => this.sendQuery(), 3000);
    this.queryTimer = setInterval(() => this.sendQuery(), 15000);
    this.pruneTimer = setInterval(() => this.pruneExpired(), 10000);
  }

  stop() {
    this.stopAdvertising();
    this.started = false;
    if (this.queryTimer) {
      clearInterval(this.queryTimer);
      this.queryTimer = null;
    }
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.socket) {
      try { this.socket.close(); } catch (_) {}
      this.socket = null;
    }
    this.peers.clear();
  }

  startAdvertising({ ftpPort, webPort } = {}) {
    if (ftpPort) this.ftpPort = ftpPort;
    if (webPort) this.webPort = webPort;
    this.advertising = true;
    this.sendAnnouncement(120);
    setTimeout(() => { if (this.advertising) this.sendAnnouncement(120); }, 1000);
  }

  stopAdvertising() {
    if (!this.advertising) return;
    this.advertising = false;
    this.sendAnnouncement(0); // mDNS goodbye
  }

  sendPacket(buf) {
    if (!this.socket || !this.started) return;
    try {
      this.socket.send(buf, 0, buf.length, MDNS_PORT, MDNS_ADDR);
    } catch (_) {}
  }

  sendQuery() {
    this.sendPacket(buildPtrQuery(SERVICE_TYPE));
  }

  sendAnnouncement(ttl = 120) {
    if (!this.socket || !this.started) return;
    const primaryIp = this.getLocalIpv4List()[0];
    const ipBuf = ipToBuffer(primaryIp);
    if (!ipBuf) return;

    const instanceFqdn = `${this.serviceName}.${SERVICE_TYPE}`;
    const header = Buffer.alloc(12);
    header.writeUInt16BE(0, 0);
    header.writeUInt16BE(0x8400, 2); // Response + Authoritative

    const ptrRdata = encodeDnsName(instanceFqdn);
    const ptrRr = buildRr(SERVICE_TYPE, 12, 1, ttl, ptrRdata);

    const targetBuf = encodeDnsName(this.hostFqdn);
    const srvPrefix = Buffer.alloc(6);
    srvPrefix.writeUInt16BE(0, 0);
    srvPrefix.writeUInt16BE(0, 2);
    srvPrefix.writeUInt16BE(this.ftpPort, 4);
    const srvRr = buildRr(instanceFqdn, 33, 0x8001, ttl, Buffer.concat([srvPrefix, targetBuf]));

    const txtRr = buildRr(instanceFqdn, 16, 0x8001, ttl, encodeTxtData({
      webPort: this.webPort,
      platform: process.platform
    }));

    const aRr = buildRr(this.hostFqdn, 1, 0x8001, ttl, ipBuf);

    header.writeUInt16BE(4, 6); // ANCOUNT = 4
    this.sendPacket(Buffer.concat([header, ptrRr, srvRr, txtRr, aRr]));
  }

  handlePacket(buf) {
    if (buf.length < 12) return;
    const flags = buf.readUInt16BE(2);
    const isResponse = (flags & 0x8000) !== 0;
    const qdCount = buf.readUInt16BE(4);
    const anCount = buf.readUInt16BE(6);
    const nsCount = buf.readUInt16BE(8);
    const arCount = buf.readUInt16BE(10);

    let offset = 12;
    for (let i = 0; i < qdCount; i++) {
      const q = decodeDnsName(buf, offset);
      offset = q.nextOffset + 4;
      if (!isResponse && this.advertising && q.name.toLowerCase().includes('_matrixwifi._tcp')) {
        this.sendAnnouncement(120);
      }
    }

    const totalRr = anCount + nsCount + arCount;
    let changed = false;
    const touchedInstances = new Set();

    for (let i = 0; i < totalRr && offset < buf.length; i++) {
      const rrName = decodeDnsName(buf, offset);
      offset = rrName.nextOffset;
      if (offset + 10 > buf.length) break;

      const type = buf.readUInt16BE(offset);
      const ttl = buf.readUInt32BE(offset + 4);
      const rdLen = buf.readUInt16BE(offset + 8);
      offset += 10;
      if (offset + rdLen > buf.length) break;
      const rdataEnd = offset + rdLen;
      const nameLower = rrName.name.toLowerCase();

      if (type === 12 && nameLower === SERVICE_TYPE) { // PTR
        const ptr = decodeDnsName(buf, offset);
        const inst = ptr.name;
        if (ttl === 0) {
          if (this.peers.delete(inst)) changed = true;
          this.srvRecords.delete(inst);
        } else if (inst) {
          touchedInstances.add(inst);
        }
      } else if (type === 33 && nameLower.endsWith(`.${SERVICE_TYPE}`)) { // SRV
        if (rdLen >= 6) {
          const port = buf.readUInt16BE(offset + 4);
          const target = decodeDnsName(buf, offset + 6).name;
          if (ttl === 0) {
            if (this.peers.delete(rrName.name)) changed = true;
            this.srvRecords.delete(rrName.name);
          } else {
            this.srvRecords.set(rrName.name, { port, target });
            touchedInstances.add(rrName.name);
          }
        }
      } else if (type === 16 && nameLower.endsWith(`.${SERVICE_TYPE}`)) { // TXT
        const txt = decodeTxtData(buf.subarray(offset, rdataEnd));
        this.txtRecords.set(rrName.name, txt);
        touchedInstances.add(rrName.name);
      } else if (type === 1 && rdLen === 4) { // A
        const ip = `${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`;
        this.aRecords.set(nameLower, ip);
        for (const inst of this.srvRecords.keys()) {
          touchedInstances.add(inst);
        }
      }

      offset = rdataEnd;
    }

    const myIps = new Set(this.getLocalIpv4List());
    for (const inst of touchedInstances) {
      const srv = this.srvRecords.get(inst);
      if (!srv || !srv.target) continue;
      const hostIp = this.aRecords.get(srv.target.toLowerCase());
      if (!hostIp || hostIp === '127.0.0.1') continue;
      // Skip self advertisement on the exact same machine & port
      if (myIps.has(hostIp) && srv.port === this.ftpPort && inst.startsWith(this.serviceName)) {
        continue;
      }
      const txt = this.txtRecords.get(inst) || {};
      const displayName = inst.replace(new RegExp(`\\.${SERVICE_TYPE}$`, 'i'), '');
      const webPort = parseInt(txt.webPort, 10) || 8080;
      const platform = txt.platform || (/iphone|ipad|ios/i.test(displayName) ? 'ios' : (/win|mac|desktop|laptop|darwin|linux/i.test(displayName) ? 'desktop' : 'android'));

      const existing = this.peers.get(inst);
      const nextPeer = {
        name: displayName,
        host: hostIp,
        port: srv.port || 2121,
        webPort,
        platform,
        webUrl: `http://${hostIp}:${webPort}`,
        ftpUrl: `ftp://${hostIp}:${srv.port || 2121}`,
        lastSeen: Date.now()
      };
      if (!existing || existing.host !== nextPeer.host || existing.port !== nextPeer.port || existing.webPort !== nextPeer.webPort) {
        changed = true;
      }
      this.peers.set(inst, nextPeer);
    }

    if (changed) {
      this.emit('peers', this.getPeers());
    }
  }

  pruneExpired() {
    const now = Date.now();
    let removed = false;
    for (const [k, peer] of this.peers.entries()) {
      if (now - peer.lastSeen > 75000) {
        this.peers.delete(k);
        removed = true;
      }
    }
    if (removed) {
      this.emit('peers', this.getPeers());
    }
  }

  getPeers() {
    return Array.from(this.peers.values()).map(({ lastSeen, ...rest }) => rest);
  }
}

module.exports = MdnsDiscovery;
