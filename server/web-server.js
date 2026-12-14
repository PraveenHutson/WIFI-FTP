const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const url = require('url');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const { spawn } = require('child_process');
const FtpClientManager = require('./ftp-client');
const MdnsDiscovery = require('./mdns-discovery');

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Chunk(buf, prev = 0) {
  if (typeof zlib.crc32 === 'function') {
    return zlib.crc32(buf, prev) >>> 0;
  }
  let crc = (prev ^ 0xffffffff) >>> 0;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date) {
  const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
  const year = Math.max(1980, d.getFullYear());
  const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { dosTime, dosDate };
}

let QRCode = null;
try {
  QRCode = require('qrcode');
} catch (e) {
  console.warn('Optional qrcode package not loaded:', e.message);
}

class WebServer {
  constructor(ftpServer, options = {}) {
    this.ftpServer = ftpServer;
    this.port = options.port !== undefined ? options.port : 8080;
    this.server = null;
    this.sseClients = new Set();
    this.publicDir = path.resolve(__dirname, '..', 'public');
    this.ftpClient = new FtpClientManager(options.dataDir);
    this.clipboardItems = [];
    this.broadcast = () => {};
    this.mdns = new MdnsDiscovery({
      ftpPort: this.ftpServer.port,
      webPort: this.port
    });
    this.mdns.on('peers', (peers) => {
      this.broadcast('peers', { peers });
    });

    // Subscribe to FTP events to stream via SSE
    this.setupFtpSubscriptions();
  }

  setupFtpSubscriptions() {
    const broadcast = (event, data) => {
      const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      for (const res of this.sseClients) {
        try {
          res.write(payload);
        } catch (e) {
          this.sseClients.delete(res);
        }
      }
    };
    this.broadcast = broadcast;

    this.ftpServer.on('started', (info) => {
      broadcast('status', { running: true, ...info });
      this.mdns?.startAdvertising({ ftpPort: this.ftpServer.port, webPort: this.port });
    });
    this.ftpServer.on('stopped', () => {
      broadcast('status', { running: false });
      this.mdns?.stopAdvertising();
    });
    this.ftpServer.on('log', (log) => broadcast('log', { timestamp: new Date().toLocaleTimeString(), ...log }));
    this.ftpServer.on('client:connected', (c) => broadcast('client:connected', c));
    this.ftpServer.on('client:disconnected', (c) => broadcast('client:disconnected', c));
    this.ftpServer.on('file:downloaded', (f) => broadcast('file:downloaded', f));
    this.ftpServer.on('file:uploaded', (f) => broadcast('file:uploaded', f));
    this.ftpServer.on('stats', (stats) => broadcast('stats', stats));
  }

  getSystemDrives() {
    const drives = [];
    if (process.platform === 'win32') {
      for (let i = 65; i <= 90; i++) {
        const letter = String.fromCharCode(i);
        const drivePath = letter + ':\\';
        try {
          if (fs.existsSync(drivePath)) {
            drives.push({ name: letter + ':', path: drivePath });
          }
        } catch (e) {}
      }
    } else if (process.platform === 'darwin') {
      drives.push({ name: 'Macintosh HD', path: '/' });
      try {
        if (fs.existsSync('/Volumes')) {
          for (const entry of fs.readdirSync('/Volumes', { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue;
            const volPath = path.join('/Volumes', entry.name);
            try {
              if (fs.realpathSync(volPath) !== '/') {
                drives.push({ name: entry.name, path: volPath });
              }
            } catch (_) {
              drives.push({ name: entry.name, path: volPath });
            }
          }
        }
      } catch (e) {}
    } else {
      drives.push({ name: 'Root', path: '/' });
    }
    return drives;
  }

  getSystemShortcuts() {
    const home = os.homedir();
    return [
      { name: 'Downloads', path: path.join(home, 'Downloads'), icon: 'download' },
      { name: 'Desktop', path: path.join(home, 'Desktop'), icon: 'desktop' },
      { name: 'Documents', path: path.join(home, 'Documents'), icon: 'document' },
      { name: 'Pictures', path: path.join(home, 'Pictures'), icon: 'image' },
      { name: 'Home Folder', path: home, icon: 'home' }
    ].filter(s => {
      try { return fs.existsSync(s.path); } catch (e) { return false; }
    });
  }

  isLoopbackPortInUse(port, host = '127.0.0.1') {
    if (!port || port <= 0) return Promise.resolve(false);
    return new Promise((resolve) => {
      const sock = net.connect({ host, port });
      let settled = false;
      const done = (inUse) => {
        if (settled) return;
        settled = true;
        try { sock.destroy(); } catch (_) {}
        resolve(inUse);
      };
      sock.setTimeout(350);
      sock.once('connect', () => done(true));
      sock.once('timeout', () => done(false));
      sock.once('error', () => done(false));
    });
  }

  collectZipEntries(paths) {
    const entries = [];
    const seenNames = new Set();

    const uniqueName = (rel) => {
      const normalized = rel.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!seenNames.has(normalized)) {
        seenNames.add(normalized);
        return normalized;
      }
      const ext = path.extname(normalized);
      const base = ext ? normalized.slice(0, -ext.length) : normalized;
      let idx = 1;
      while (seenNames.has(`${base} (${idx})${ext}`)) idx++;
      const candidate = `${base} (${idx})${ext}`;
      seenNames.add(candidate);
      return candidate;
    };

    const walk = (diskPath, relPrefix) => {
      let stat;
      try {
        stat = fs.statSync(diskPath);
      } catch (_) {
        return;
      }
      if (stat.isDirectory()) {
        let children = [];
        try {
          children = fs.readdirSync(diskPath);
        } catch (_) {
          return;
        }
        for (const child of children) {
          walk(path.join(diskPath, child), `${relPrefix}/${child}`);
        }
      } else if (stat.isFile()) {
        entries.push({
          diskPath,
          archiveName: uniqueName(relPrefix),
          size: stat.size,
          mtime: stat.mtime
        });
      }
    };

    for (const rawPath of paths) {
      if (!rawPath || typeof rawPath !== 'string') continue;
      if (!fs.existsSync(rawPath)) continue;
      const cleanRoot = path.basename(rawPath.replace(/[\\/]+$/, '')) || 'Drive';
      walk(rawPath, cleanRoot);
    }
    return entries;
  }

  computeFileCrc32(filePath) {
    return new Promise((resolve, reject) => {
      let crc = 0;
      const stream = fs.createReadStream(filePath, { highWaterMark: 262144 });
      stream.on('data', (chunk) => {
        crc = crc32Chunk(chunk, crc);
      });
      stream.on('end', () => resolve(crc >>> 0));
      stream.on('error', reject);
    });
  }

  async streamZipArchive(targetPaths, req, res) {
    const entries = this.collectZipEntries(targetPaths);
    if (entries.length === 0) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'No readable files found to archive' }));
    }

    const zipName = entries.length === 1
      ? `${path.basename(entries[0].archiveName, path.extname(entries[0].archiveName)) || 'MatrixWifi'}.zip`
      : 'MatrixWifi-Bundle.zip';

    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${zipName.replace(/"/g, '')}"`,
      'Cache-Control': 'no-cache'
    });

    let aborted = false;
    res.on('close', () => {
      if (!res.writableFinished) aborted = true;
    });

    const writeBuf = (buf) => new Promise((resolve) => {
      if (aborted || res.destroyed) return resolve();
      if (res.write(buf)) return resolve();
      res.once('drain', resolve);
    });

    let offset = 0;
    const centralRecords = [];

    for (const entry of entries) {
      if (aborted || res.destroyed) break;
      const crc = await this.computeFileCrc32(entry.diskPath);
      const nameBuf = Buffer.from(entry.archiveName, 'utf8');
      const { dosTime, dosDate } = toDosTimeDate(entry.mtime);

      const lfh = Buffer.alloc(30);
      lfh.writeUInt32LE(0x04034b50, 0);
      lfh.writeUInt16LE(20, 4);        // version needed 2.0
      lfh.writeUInt16LE(0x0800, 6);    // UTF-8 filename flag
      lfh.writeUInt16LE(0, 8);         // Store (no compression)
      lfh.writeUInt16LE(dosTime, 10);
      lfh.writeUInt16LE(dosDate, 12);
      lfh.writeUInt32LE(crc >>> 0, 14);
      lfh.writeUInt32LE(entry.size >>> 0, 18);
      lfh.writeUInt32LE(entry.size >>> 0, 22);
      lfh.writeUInt16LE(nameBuf.length, 26);
      lfh.writeUInt16LE(0, 28);

      const entryOffset = offset;
      await writeBuf(lfh);
      await writeBuf(nameBuf);
      offset += lfh.length + nameBuf.length;

      const rs = fs.createReadStream(entry.diskPath, { highWaterMark: 262144 });
      for await (const chunk of rs) {
        if (aborted || res.destroyed) {
          rs.destroy();
          break;
        }
        await writeBuf(chunk);
      }
      offset += entry.size;

      centralRecords.push({
        nameBuf,
        crc: crc >>> 0,
        size: entry.size >>> 0,
        offset: entryOffset >>> 0,
        dosTime,
        dosDate
      });
    }

    if (aborted || res.destroyed) {
      if (!res.destroyed) res.end();
      return;
    }

    const cdStart = offset;
    let cdSize = 0;
    for (const rec of centralRecords) {
      const cdfh = Buffer.alloc(46);
      cdfh.writeUInt32LE(0x02014b50, 0);
      cdfh.writeUInt16LE(20, 4);
      cdfh.writeUInt16LE(20, 6);
      cdfh.writeUInt16LE(0x0800, 8);
      cdfh.writeUInt16LE(0, 10);
      cdfh.writeUInt16LE(rec.dosTime, 12);
      cdfh.writeUInt16LE(rec.dosDate, 14);
      cdfh.writeUInt32LE(rec.crc, 16);
      cdfh.writeUInt32LE(rec.size, 20);
      cdfh.writeUInt32LE(rec.size, 24);
      cdfh.writeUInt16LE(rec.nameBuf.length, 28);
      cdfh.writeUInt16LE(0, 30);
      cdfh.writeUInt16LE(0, 32);
      cdfh.writeUInt16LE(0, 34);
      cdfh.writeUInt16LE(0, 36);
      cdfh.writeUInt32LE(0, 38);
      cdfh.writeUInt32LE(rec.offset, 42);
      await writeBuf(cdfh);
      await writeBuf(rec.nameBuf);
      cdSize += cdfh.length + rec.nameBuf.length;
    }

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(centralRecords.length, 8);
    eocd.writeUInt16LE(centralRecords.length, 10);
    eocd.writeUInt32LE(cdSize >>> 0, 12);
    eocd.writeUInt32LE(cdStart >>> 0, 16);
    eocd.writeUInt16LE(0, 20);
    await writeBuf(eocd);
    res.end();
  }

  async runDiagnostics() {
    const status = this.ftpServer.getStatus();
    const rawIps = status.ips || [];
    const interfaces = rawIps.map(item => (typeof item === 'string' ? item : item?.address)).filter(Boolean);
    const activeIp = interfaces.find(ip => !ip.startsWith('169.254.')) || interfaces[0] || null;
    const webLocalOk = await this.isLoopbackPortInUse(this.port, '127.0.0.1');
    const webLanOk = activeIp ? await this.isLoopbackPortInUse(this.port, activeIp) : false;
    const ftpLocalOk = status.isRunning ? await this.isLoopbackPortInUse(status.port, '127.0.0.1') : false;
    const ftpLanOk = (status.isRunning && activeIp) ? await this.isLoopbackPortInUse(status.port, activeIp) : false;

    const checks = [
      {
        id: 'wifi',
        title: 'Local Wi-Fi / LAN Adapter',
        status: activeIp ? 'pass' : 'fail',
        detail: activeIp
          ? `Active IPv4 detected: ${activeIp}${interfaces.length > 1 ? ` (${interfaces.length} adapters)` : ''}`
          : 'No active Wi-Fi or Ethernet IPv4 address found (only loopback).',
        tip: activeIp
          ? 'Make sure the other phone or PC is connected to the exact same Wi-Fi network or mobile hotspot.'
          : 'Connect this device to Wi-Fi or enable your mobile hotspot, then run Diagnose again.'
      },
      {
        id: 'web',
        title: `Web Dashboard HTTP (Port ${this.port})`,
        status: webLocalOk && (!activeIp || webLanOk) ? 'pass' : 'warn',
        detail: webLocalOk
          ? `Listening locally${webLanOk ? ` and reachable at http://${activeIp}:${this.port}` : ' (LAN bind unverified)'}`
          : `Port ${this.port} did not respond on local loopback.`,
        tip: process.platform === 'win32'
          ? `If your phone cannot open http://${activeIp || '<IP>'}:${this.port}, allow this app through Windows Defender Firewall for Private Networks.`
          : `Ensure no firewall blocks incoming TCP port ${this.port} on local Wi-Fi.`
      },
      {
        id: 'ftp',
        title: `FTP Transceiver (Port ${status.port})`,
        status: !status.isRunning ? 'warn' : (ftpLocalOk && (!activeIp || ftpLanOk) ? 'pass' : 'fail'),
        detail: !status.isRunning
          ? 'Server is currently in Standby mode (not started yet).'
          : (ftpLocalOk ? `FTP active at ftp://${activeIp || '127.0.0.1'}:${status.port} (PASV ready)` : `FTP flagged running but port ${status.port} did not respond.`),
        tip: !status.isRunning
          ? 'Click "Start server" on Server Hub before connecting from File Explorer or another phone.'
          : (process.platform === 'win32'
            ? 'If File Explorer or phone hangs while listing folders, disable AP/Client Isolation on your router or switch to a Private Wi-Fi profile.'
            : 'If directory listing stalls, check that passive high ports are not blocked by a local firewall.')
      }
    ];

    const hasFail = checks.some(c => c.status === 'fail');
    const hasWarn = checks.some(c => c.status === 'warn');

    return {
      overall: hasFail ? 'issue' : (hasWarn ? 'warning' : 'ok'),
      platform: process.platform,
      activeIp,
      interfaces,
      webPort: this.port,
      ftpPort: status.port,
      ftpRunning: status.isRunning,
      checks,
      checkedAt: new Date().toISOString()
    };
  }

  probeRemoteHttpStatus(host, candidatePorts = [8080, 8081]) {
    const cleanHost = (host || '').trim();
    const uniquePorts = [...new Set(candidatePorts.filter(Boolean).map(p => parseInt(p, 10)).filter(p => p > 0))];
    return (async () => {
      for (const webPort of uniquePorts) {
        const res = await new Promise((resolve) => {
          const req = http.get({ host: cleanHost, port: webPort, path: '/api/status', timeout: 1500 }, (r) => {
            if (r.statusCode !== 200) {
              r.resume();
              return resolve(null);
            }
            let raw = '';
            r.on('data', chunk => { raw += chunk; });
            r.on('end', () => {
              try {
                const parsed = JSON.parse(raw);
                const parsedPort = parseInt(parsed?.port, 10);
                if (parsed && parsedPort > 0) {
                  parsed.port = parsedPort;
                  return resolve({ webPort, status: parsed });
                }
              } catch (_) {}
              resolve(null);
            });
          });
          req.on('timeout', () => { try { req.destroy(); } catch (_) {} resolve(null); });
          req.on('error', () => resolve(null));
        });
        if (res) return res;
      }
      return null;
    })();
  }

  triggerRemoteFtpStart(host, webPort = 8080) {
    return new Promise((resolve, reject) => {
      const req = http.request({
        host: (host || '').trim(),
        port: parseInt(webPort, 10) || 8080,
        path: '/api/start',
        method: 'POST',
        timeout: 3000,
        headers: { 'Content-Length': 0 }
      }, (r) => {
        let raw = '';
        r.on('data', c => { raw += c; });
        r.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}');
            if (r.statusCode === 200 && parsed.success) {
              return resolve(parsed);
            }
            return reject(new Error(parsed.error || `Remote device returned HTTP ${r.statusCode}`));
          } catch (err) {
            reject(err);
          }
        });
      });
      req.on('timeout', () => { try { req.destroy(); } catch (_) {} reject(new Error('Remote start timed out')); });
      req.on('error', reject);
      req.end();
    });
  }

  async start() {
    if (await this.isLoopbackPortInUse(this.port)) {
      const err = new Error(`Port ${this.port} is already bound on 127.0.0.1`);
      err.code = 'EADDRINUSE';
      throw err;
    }
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this.handleRequest(req, res));
      this.server.on('error', reject);
      this.server.on('clientError', (_err, socket) => {
        if (socket && !socket.destroyed) {
          socket.destroy();
        }
      });
      this.server.listen(this.port, '0.0.0.0', () => {
        const addr = this.server.address();
        if (addr && typeof addr === 'object' && addr.port) {
          this.port = addr.port;
        }
        this.mdns.webPort = this.port;
        this.mdns.start().catch(() => {});
        resolve(this.port);
      });
    });
  }

  pipeFileStream(stream, res) {
    res.on('close', () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500);
      }
      if (!res.writableEnded) res.end();
    });
    stream.pipe(res);
  }

  stop() {
    return new Promise((resolve) => {
      try { this.mdns?.stop(); } catch (_) {}
      for (const client of this.sseClients) {
        try { client.end(); } catch (e) {}
      }
      this.sseClients.clear();
      if (this.server) {
        this.server.close(resolve);
      } else {
        resolve();
      }
    });
  }

  openFtpInNativeExplorer(targetUrl) {
    if (process.platform === 'win32') {
      const child = spawn('explorer.exe', [targetUrl], { detached: true, stdio: 'ignore', shell: false });
      child.unref();
    } else if (process.platform === 'darwin') {
      const child = spawn('open', [targetUrl], { detached: true, stdio: 'ignore', shell: false });
      child.unref();
    } else {
      const child = spawn('xdg-open', [targetUrl], { detached: true, stdio: 'ignore', shell: false });
      child.unref();
    }
  }

  isLocalRequest(req) {
    const addr = req.socket?.remoteAddress || '';
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  }

  getAuthToken() {
    return crypto
      .createHash('sha256')
      .update(`${this.ftpServer.user}:${this.ftpServer.password}:matrixwifi`)
      .digest('hex');
  }

  isAuthorized(req, parsedUrl) {
    if (this.ftpServer.anonymous || this.isLocalRequest(req)) return true;
    const expected = this.getAuthToken();
    const cookieHeader = req.headers.cookie || '';
    const cookieMatch = cookieHeader.match(/(?:^|;\s*)matrix_token=([a-f0-9]+)/i);
    if (cookieMatch && cookieMatch[1] === expected) return true;
    const queryToken = parsedUrl?.searchParams?.get('token');
    if (queryToken && queryToken === expected) return true;
    return false;
  }

  handleRequest(req, res) {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const pathname = parsedUrl.pathname;

    // CORS headers for local development and app integration
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Login endpoint for remote password authentication
    if (pathname === '/api/login' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const { user, password } = JSON.parse(body || '{}');
          if (user && user.trim().toLowerCase() === this.ftpServer.user.trim().toLowerCase() && password === this.ftpServer.password) {
            const token = this.getAuthToken();
            res.writeHead(200, {
              'Content-Type': 'application/json',
              'Set-Cookie': `matrix_token=${token}; Path=/; SameSite=Lax`
            });
            return res.end(JSON.stringify({ success: true, token }));
          }
          res.writeHead(401, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: false, error: 'Invalid username or password' }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    if (pathname === '/api/logout' && req.method === 'POST') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Set-Cookie': 'matrix_token=; Path=/; Max-Age=0; SameSite=Lax'
      });
      return res.end(JSON.stringify({ success: true }));
    }

    // API Routes
    if (pathname === '/api/status' && req.method === 'GET') {
      const authorized = this.isAuthorized(req, parsedUrl);
      const status = this.ftpServer.getStatus();
      status.webPort = this.port;
      status.platform = process.platform;
      status.hasPassword = Boolean(this.ftpServer.password && this.ftpServer.password.length > 0);
      status.authRequired = !authorized;
      status.isLocal = this.isLocalRequest(req);
      if (!authorized) {
        status.activeClients = [];
        status.rootDir = '';
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(status));
      return;
    }

    if (pathname.startsWith('/api/') && !this.isAuthorized(req, parsedUrl)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required', authRequired: true }));
      return;
    }

    // SSE Events stream
    if (pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
      });
      res.write(': connected\n\n');
      this.sseClients.add(res);

      req.on('close', () => {
        this.sseClients.delete(res);
      });
      return;
    }

    // Shared intent queue (Android Share Sheet compatibility fallback on desktop)
    if (pathname === '/api/shared-queue' && (req.method === 'GET' || req.method === 'DELETE')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.method === 'DELETE') {
        res.end(JSON.stringify({ success: true }));
      } else {
        res.end(JSON.stringify({ dir: null, count: 0, files: [] }));
      }
      return;
    }

    // QR Code vector SVG endpoint
    if (pathname === '/api/qr.svg' && req.method === 'GET') {
      const text = parsedUrl.searchParams.get('text') || `http://localhost:${this.port}`;
      if (QRCode) {
        QRCode.toString(text, { type: 'svg', margin: 2, color: { dark: '#0a0f18', light: '#ffffff' } }, (err, svg) => {
          if (err) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            return res.end('QR generation failed');
          }
          res.writeHead(200, {
            'Content-Type': 'image/svg+xml',
            'Cache-Control': 'no-cache'
          });
          res.end(svg);
        });
      } else {
        res.writeHead(501, { 'Content-Type': 'text/plain' });
        res.end('QRCode generator module not installed');
      }
      return;
    }

    // QR Code base64 DataURL endpoint
    if (pathname === '/api/qr' && req.method === 'GET') {
      const text = parsedUrl.searchParams.get('text') || `http://localhost:${this.port}`;
      if (QRCode) {
        QRCode.toDataURL(text, { width: 300, margin: 2, color: { dark: '#0a0f18', light: '#ffffff' } }, (err, url) => {
          if (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: err.message }));
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ dataUrl: url }));
        });
      } else {
        res.writeHead(501, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'QRCode generator module not installed' }));
      }
      return;
    }

    if (pathname === '/api/start' && req.method === 'POST') {
      this.ftpServer.start()
        .then(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, status: { ...this.ftpServer.getStatus(), webPort: this.port } }));
        })
        .catch((err) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        });
      return;
    }

    if (pathname === '/api/stop' && req.method === 'POST') {
      this.ftpServer.stop()
        .then(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, status: { ...this.ftpServer.getStatus(), webPort: this.port } }));
        })
        .catch((err) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        });
      return;
    }

    if (pathname === '/api/config' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', async () => {
        try {
          const config = JSON.parse(body);
          const newPort = config.port ? parseInt(config.port, 10) : this.ftpServer.port;
          const portChanged = newPort !== this.ftpServer.port;
          const wasRunning = this.ftpServer.isRunning;

          if (portChanged && wasRunning) {
            await this.ftpServer.stop();
          }

          if (config.port) this.ftpServer.port = newPort;
          if (config.rootDir) {
            this.ftpServer.rootDir = path.resolve(config.rootDir);
            if (!fs.existsSync(this.ftpServer.rootDir)) {
              fs.mkdirSync(this.ftpServer.rootDir, { recursive: true });
            }
          }
          if (config.user !== undefined) this.ftpServer.user = config.user;
          if (config.password !== undefined && config.password !== '' && config.password !== '••••••••') {
            this.ftpServer.password = config.password;
          }
          if (config.anonymous !== undefined) this.ftpServer.anonymous = Boolean(config.anonymous);
          if (config.readOnly !== undefined) this.ftpServer.readOnly = Boolean(config.readOnly);

          if (portChanged && wasRunning) {
            await this.ftpServer.start();
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, status: { ...this.ftpServer.getStatus(), webPort: this.port } }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // System Drives & Shortcuts Endpoint
    if (pathname === '/api/drives' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        drives: this.getSystemDrives(),
        shortcuts: this.getSystemShortcuts(),
        ftpRoot: this.ftpServer.rootDir
      }));
    }

    // Nearby Devices Endpoint (Desktop mDNS + Mobile NSD/Bonjour interoperability)
    if (pathname === '/api/peers' && req.method === 'GET') {
      if (parsedUrl.searchParams.get('refresh') === '1') {
        this.mdns?.sendQuery();
      }
      const peers = this.mdns ? this.mdns.getPeers() : [];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ peers }));
    }

    // Open Self or Connected Remote FTP in Windows File Explorer / macOS Finder
    if (pathname === '/api/open-explorer' && req.method === 'POST') {
      if (!this.isLocalRequest(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Only available on the local desktop host' }));
      }
      let body = '';
      req.on('data', chunk => { if (body.length < 32768) body += chunk; });
      req.on('end', async () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const mode = parsed.target === 'remote' ? 'remote' : 'self';
          let targetUrl = '';
          if (mode === 'self') {
            if (!this.ftpServer.isRunning) {
              await this.ftpServer.start();
            }
            const creds = (!this.ftpServer.anonymous && this.ftpServer.user)
              ? `${encodeURIComponent(this.ftpServer.user)}:${encodeURIComponent(this.ftpServer.password || '')}@`
              : '';
            targetUrl = `ftp://${creds}127.0.0.1:${this.ftpServer.port}/`;
          } else {
            const cfg = this.ftpClient?.config || {};
            const host = String(parsed.host || cfg.host || '').trim();
            const port = parseInt(parsed.port || cfg.port, 10) || 2121;
            const user = String(parsed.user || cfg.user || 'anonymous').trim();
            const pass = String(parsed.password !== undefined ? parsed.password : (cfg.password || ''));
            if (!host) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              return res.end(JSON.stringify({ error: 'No remote FTP host specified or connected' }));
            }
            const creds = (user && user.toLowerCase() !== 'anonymous')
              ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}@`
              : '';
            targetUrl = `ftp://${creds}${host}:${port}/`;
          }
          this.openFtpInNativeExplorer(targetUrl);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: true, url: targetUrl.replace(/\/\/[^@]+@/, '//***@') }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }

    // Wi-Fi Clipboard & Quick Text/Link Sync
    if (pathname === '/api/clipboard') {
      if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ items: this.clipboardItems, latest: this.clipboardItems[0] || null }));
      }
      if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { if (body.length < 131072) body += chunk; });
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body || '{}');
            const text = String(parsed.text || '').trim();
            if (!text) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              return res.end(JSON.stringify({ error: 'Text cannot be empty' }));
            }
            const senderIp = (req.socket?.remoteAddress || '').replace(/^::ffff:/, '') || 'local';
            const item = {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              text: text.slice(0, 65536),
              sender: String(parsed.sender || (this.isLocalRequest(req) ? 'Host' : senderIp)).slice(0, 48),
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };
            this.clipboardItems = [item, ...this.clipboardItems.filter(x => x.text !== item.text)].slice(0, 15);
            this.broadcast('clipboard', { item, items: this.clipboardItems });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ success: true, item, items: this.clipboardItems }));
          } catch (err) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: err.message }));
          }
        });
        return;
      }
      if (req.method === 'DELETE') {
        this.clipboardItems = [];
        this.broadcast('clipboard', { item: null, items: [] });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, items: [] }));
      }
    }

    // Connection & Firewall Diagnostics
    if (pathname === '/api/diagnose' && req.method === 'GET') {
      this.runDiagnostics()
        .then((report) => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(report));
        })
        .catch((err) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        });
      return;
    }

    // Download Selected Files & Folders as a Single ZIP Archive
    if (pathname === '/api/download-zip' && (req.method === 'GET' || req.method === 'POST')) {
      const handlePaths = (paths) => {
        if (!Array.isArray(paths) || paths.length === 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'No files or folders selected' }));
        }
        this.streamZipArchive(paths, req, res).catch((err) => {
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
          } else if (!res.destroyed) {
            res.destroy();
          }
        });
      };

      if (req.method === 'GET') {
        try {
          const raw = parsedUrl.searchParams.get('paths') || '[]';
          handlePaths(JSON.parse(raw));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid paths parameter' }));
        }
        return;
      }

      let body = '';
      req.on('data', chunk => { if (body.length < 1048576) body += chunk; });
      req.on('end', () => {
        try {
          const ct = (req.headers['content-type'] || '').toLowerCase();
          let paths = [];
          if (ct.includes('application/x-www-form-urlencoded')) {
            const params = new URLSearchParams(body);
            paths = JSON.parse(params.get('payload') || params.get('paths') || '[]');
          } else {
            const parsed = JSON.parse(body || '{}');
            paths = parsed.paths || [];
          }
          handlePaths(paths);
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }

    // --- FTP / FTPS CLIENT ROUTES (com.litesapp.ftpclient dual-pane bridge) ---
    if (pathname.startsWith('/api/client/')) {
      const readJsonBody = () => new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          try { resolve(JSON.parse(body || '{}')); } catch (e) { reject(e); }
        });
        req.on('error', reject);
      });

      const sendErr = (code, err) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err?.message || String(err) }));
      };

      if (pathname === '/api/client/status' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(this.ftpClient.getStatus()));
      }

      if (pathname === '/api/client/profiles' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ profiles: this.ftpClient.loadProfiles() }));
      }

      if (pathname === '/api/client/profiles' && req.method === 'POST') {
        readJsonBody().then(body => {
          const profiles = this.ftpClient.saveProfile(body);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, profiles }));
        }).catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/profiles' && req.method === 'DELETE') {
        const id = parsedUrl.searchParams.get('id') || '';
        const profiles = this.ftpClient.deleteProfile(id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, profiles }));
      }

      if (pathname === '/api/client/probe' && req.method === 'GET') {
        const host = parsedUrl.searchParams.get('host') || '';
        const wp = parsedUrl.searchParams.get('webPort');
        const ports = wp ? [parseInt(wp, 10), 8080, 8081] : [8080, 8081];
        this.probeRemoteHttpStatus(host, ports).then(result => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          if (result) {
            res.end(JSON.stringify({
              found: true,
              webPort: result.webPort,
              port: result.status.port,
              isRunning: Boolean(result.status.isRunning),
              anonymous: Boolean(result.status.anonymous),
              authRequired: Boolean(result.status.authRequired)
            }));
          } else {
            res.end(JSON.stringify({ found: false }));
          }
        });
        return;
      }

      if (pathname === '/api/client/start-remote' && req.method === 'POST') {
        readJsonBody()
          .then(b => this.triggerRemoteFtpStart(b.host, b.webPort || 8080))
          .then(result => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, status: result.status }));
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/connect' && req.method === 'POST') {
        readJsonBody()
          .then(async (cfg) => {
            try {
              const status = await this.ftpClient.connect(cfg);
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: true, status }));
            } catch (err) {
              const msg = err?.message || String(err);
              if (err?.code === 'ECONNREFUSED' || /ECONNREFUSED/i.test(msg)) {
                const wpList = cfg.webPort ? [cfg.webPort, 8080, 8081] : [8080, 8081];
                const remote = await this.probeRemoteHttpStatus(cfg.host, wpList);
                if (remote && remote.status) {
                  if (!remote.status.isRunning) {
                    res.writeHead(400, { 'Content-Type': 'application/json' });
                    return res.end(JSON.stringify({
                      success: false,
                      code: 'REMOTE_STANDBY',
                      host: cfg.host,
                      webPort: remote.webPort,
                      port: remote.status.port || cfg.port || 2121,
                      canRemoteStart: !remote.status.authRequired,
                      error: `Phone FTP server (${cfg.host}) is in Standby. Tap Start server on your phone or click Start Phone FTP & Connect.`
                    }));
                  }
                  if (remote.status.port && remote.status.port !== (parseInt(cfg.port, 10) || 2121)) {
                    const retryCfg = { ...cfg, port: remote.status.port };
                    const retryStatus = await this.ftpClient.connect(retryCfg);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    return res.end(JSON.stringify({ success: true, status: retryStatus, resolvedPort: remote.status.port }));
                  }
                }
                return sendErr(400, new Error(`Connection refused at ${cfg.host}:${cfg.port || 2121}. Make sure FTP server is started on the device and both devices share the same Wi-Fi.`));
              }
              if (/timed out|ETIMEDOUT/i.test(msg)) {
                return sendErr(400, new Error(`Timed out connecting to ${cfg.host}:${cfg.port || 2121}. Check both devices are on the same Wi-Fi/hotspot and firewall/VPN isn't blocking it.`));
              }
              sendErr(400, err);
            }
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/disconnect' && req.method === 'POST') {
        this.ftpClient.disconnect().then(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, status: this.ftpClient.getStatus() }));
        });
        return;
      }

      if (pathname === '/api/client/list' && req.method === 'GET') {
        const remotePath = parsedUrl.searchParams.get('path') || undefined;
        this.ftpClient.list(remotePath)
          .then(data => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, ...data }));
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/mkdir' && req.method === 'POST') {
        readJsonBody()
          .then(b => this.ftpClient.mkdir(b.path))
          .then(() => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/rename' && req.method === 'POST') {
        readJsonBody()
          .then(b => this.ftpClient.rename(b.oldPath, b.newPath))
          .then(() => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/delete' && req.method === 'POST') {
        readJsonBody()
          .then(b => this.ftpClient.delete(b.path, Boolean(b.isDirectory)))
          .then(() => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/delete-batch' && req.method === 'POST') {
        readJsonBody()
          .then(b => this.ftpClient.deleteBatch(Array.isArray(b.items) ? b.items : []))
          .then((count) => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, count }));
          })
          .catch(err => sendErr(400, err));
        return;
      }

      if (pathname === '/api/client/transfer' && req.method === 'POST') {
        readJsonBody().then(async (b) => {
          const direction = b.direction;
          const items = Array.isArray(b.items) ? b.items : [];
          const targetDir = b.targetDir;
          if (!items.length || !targetDir) {
            return sendErr(400, new Error('Source items and target directory are required'));
          }
          const summary = await this.ftpClient.transferBatch(direction, items, targetDir);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, ...summary }));
        }).catch(err => sendErr(500, err));
        return;
      }

      if (pathname === '/api/client/preview' && req.method === 'GET') {
        const remotePath = parsedUrl.searchParams.get('file') || '';
        const ext = path.extname(remotePath).toLowerCase();
        const mimeMap = {
          '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
          '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
          '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
          '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
          '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.json': 'text/plain; charset=utf-8',
          '.pdf': 'application/pdf'
        };
        this.ftpClient.streamRemoteToHttp(remotePath, res, mimeMap[ext] || 'application/octet-stream')
          .catch(err => sendErr(500, err));
        return;
      }
    }

    // Set FTP Root Directory
    if (pathname === '/api/set-ftp-root' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', async () => {
        try {
          const { rootDir } = JSON.parse(body);
          if (rootDir && fs.existsSync(rootDir)) {
            const wasRunning = this.ftpServer.isRunning;
            if (wasRunning) await this.ftpServer.stop();
            this.ftpServer.rootDir = path.resolve(rootDir);
            if (wasRunning) await this.ftpServer.start();

            this.ftpServer.emit('status', { running: this.ftpServer.isRunning, rootDir: this.ftpServer.rootDir });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ success: true, rootDir: this.ftpServer.rootDir }));
          } else {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Folder does not exist' }));
          }
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }

    // Web File Manager: Browse any folder on any drive
    if (pathname === '/api/files' && req.method === 'GET') {
      let targetPath = parsedUrl.searchParams.get('path');
      const drives = this.getSystemDrives();
      const shortcuts = this.getSystemShortcuts();

      // If no path requested or root drives requested
      if (!targetPath || targetPath === 'DRIVES' || targetPath === '/') {
        const driveItems = drives.map(d => ({
          name: d.name + ' Drive',
          isDirectory: true,
          isDrive: true,
          size: 0,
          mtime: new Date(),
          path: d.path
        }));

        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          currentDir: 'DRIVES',
          parentDir: null,
          isDrivesView: true,
          files: driveItems,
          drives,
          shortcuts,
          ftpRoot: this.ftpServer.rootDir
        }));
      }

      // Normalize target path
      let normalized = path.normalize(targetPath);
      if (/^[A-Za-z]:$/.test(normalized)) {
        normalized += '\\';
      }

      fs.readdir(normalized, { withFileTypes: true }, (err, items) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: err.message, currentDir: normalized, drives, shortcuts }));
        }

        // Calculate parent
        let parentDir = path.dirname(normalized);
        if (parentDir === normalized || /^[A-Za-z]:\\?$/.test(normalized)) {
          parentDir = 'DRIVES'; // going up from C:\ goes back to Drives overview
        }

        const files = items.map(item => {
          try {
            const itemPath = path.join(normalized, item.name);
            const isDir = item.isDirectory();
            let size = 0;
            let mtime = new Date();
            try {
              const stat = fs.statSync(itemPath);
              size = isDir ? 0 : stat.size;
              mtime = stat.mtime;
            } catch (e) {}

            return {
              name: item.name,
              isDirectory: isDir,
              size,
              mtime,
              path: itemPath
            };
          } catch (e) {
            return null;
          }
        }).filter(Boolean);

        files.sort((a, b) => {
          if (a.isDirectory && !b.isDirectory) return -1;
          if (!a.isDirectory && b.isDirectory) return 1;
          return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          currentDir: normalized,
          parentDir,
          isDrivesView: false,
          files,
          drives,
          shortcuts,
          ftpRoot: this.ftpServer.rootDir
        }));
      });
      return;
    }

    // Web File Manager: Media Preview (Images, Video Range streaming, Audio, PDF, Text)
    if ((pathname === '/api/preview' || pathname === '/api/thumb') && req.method === 'GET') {
      const filePath = parsedUrl.searchParams.get('file') || '';
      try {
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath).toLowerCase();
          const mimeMap = {
            '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
            '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
            '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm',
            '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.3gp': 'video/3gpp',
            '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
            '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8'
          };
          const mime = mimeMap[ext] || 'application/octet-stream';

          if (pathname === '/api/thumb' && !mime.startsWith('image/')) {
            res.writeHead(404);
            return res.end();
          }

          const stat = fs.statSync(filePath);
          const total = stat.size;
          const range = req.headers.range;

          if (range) {
            const match = range.match(/bytes=(\d*)-(\d*)/);
            const start = match && match[1] ? parseInt(match[1], 10) : 0;
            const end = match && match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
            if (start >= total || start > end) {
              res.writeHead(416, { 'Content-Range': `bytes */${total}` });
              return res.end();
            }
            res.writeHead(206, {
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': (end - start) + 1,
              'Content-Type': mime,
              'Content-Disposition': 'inline',
              'Cache-Control': 'public, max-age=3600'
            });
            this.pipeFileStream(fs.createReadStream(filePath, { start, end }), res);
            return;
          }

          res.writeHead(200, {
            'Content-Type': mime,
            'Content-Length': total,
            'Accept-Ranges': 'bytes',
            'Content-Disposition': 'inline',
            'Cache-Control': 'public, max-age=3600'
          });
          this.pipeFileStream(fs.createReadStream(filePath), res);
          return;
        }
      } catch (e) {}
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'File not found or not accessible' }));
      return;
    }

    // Web File Manager: Download any file
    if (pathname === '/api/download' && req.method === 'GET') {
      const filePath = parsedUrl.searchParams.get('file') || '';
      try {
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const stat = fs.statSync(filePath);
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${encodeURIComponent(path.basename(filePath))}"`,
            'Content-Length': stat.size
          });
          this.pipeFileStream(fs.createReadStream(filePath), res);
          return;
        }
      } catch (e) {}
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'File not found or not accessible' }));
      return;
    }

    // Web File Manager: Upload into current directory
    if (pathname === '/api/upload' && req.method === 'POST') {
      if (this.ftpServer.readOnly) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Server is read-only' }));
      }

      const fileName = parsedUrl.searchParams.get('name') || `upload_${Date.now()}.bin`;
      const targetDir = parsedUrl.searchParams.get('dir') || os.homedir();
      const destPath = path.join(targetDir, fileName);

      try {
        const writeStream = fs.createWriteStream(destPath);
        let bytes = 0;

        req.on('data', chunk => {
          bytes += chunk.length;
          this.ftpServer.bytesUploaded += chunk.length;
        });

        req.pipe(writeStream);

        writeStream.on('finish', () => {
          this.ftpServer.emit('file:uploaded', { file: fileName, size: bytes, client: 'WebClient' });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, name: fileName, size: bytes, dir: targetDir }));
        });

        writeStream.on('error', (err) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
      return;
    }

    // Web File Manager: Batch delete multiple files/folders in one request
    if (pathname === '/api/delete-batch' && req.method === 'POST') {
      if (this.ftpServer.readOnly) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Server is read-only' }));
      }
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const paths = Array.isArray(parsed.paths) ? parsed.paths : [];
          let removed = 0;
          for (const targetPath of paths) {
            if (targetPath && fs.existsSync(targetPath)) {
              const isDir = fs.statSync(targetPath).isDirectory();
              if (isDir) {
                fs.rmSync(targetPath, { recursive: true, force: true });
              } else {
                fs.unlinkSync(targetPath);
              }
              removed++;
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, count: removed }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }

    // Web File Manager: Delete file or directory
    if (pathname === '/api/delete' && req.method === 'DELETE') {
      if (this.ftpServer.readOnly) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Server is read-only' }));
      }

      const targetPath = parsedUrl.searchParams.get('file') || '';
      try {
        if (fs.existsSync(targetPath)) {
          const isDir = fs.statSync(targetPath).isDirectory();
          if (isDir) {
            fs.rmSync(targetPath, { recursive: true, force: true });
          } else {
            fs.unlinkSync(targetPath);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: true }));
        }
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'File or directory not found' }));
      return;
    }

    // Serve static files from publicDir
    let safeStaticPath = path.normalize(path.join(this.publicDir, pathname === '/' ? 'index.html' : pathname));
    if (!safeStaticPath.startsWith(this.publicDir)) {
      res.writeHead(403);
      res.end('Access denied');
      return;
    }

    if (fs.existsSync(safeStaticPath) && fs.statSync(safeStaticPath).isFile()) {
      const ext = path.extname(safeStaticPath).toLowerCase();
      const mimeTypes = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon'
      };
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      this.pipeFileStream(fs.createReadStream(safeStaticPath), res);
    } else {
      // Fallback to index.html for SPA routing
      const indexPath = path.join(this.publicDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        this.pipeFileStream(fs.createReadStream(indexPath), res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    }
  }
}

module.exports = WebServer;
