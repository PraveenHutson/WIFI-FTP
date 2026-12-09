const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');

class FtpClientManager {
  constructor(dataDir) {
    this.dataDir = dataDir || path.resolve(__dirname, '..', 'data');
    this.profilesFile = path.join(this.dataDir, 'ftp-profiles.json');
    this.session = null;
    this.transferState = null;
    this.busy = false;
  }

  loadProfiles() {
    try {
      if (fs.existsSync(this.profilesFile)) {
        const raw = fs.readFileSync(this.profilesFile, 'utf8');
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
      }
    } catch (_) {}
    return [];
  }

  saveProfile(profile) {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    const list = this.loadProfiles();
    const entry = {
      id: profile.id || `prof_${Date.now()}`,
      name: (profile.name || profile.host || 'Remote Server').trim(),
      protocol: profile.protocol === 'ftps' ? 'ftps' : 'ftp',
      host: (profile.host || '').trim(),
      port: parseInt(profile.port, 10) || 2121,
      user: (profile.user || 'anonymous').trim(),
      password: profile.password || ''
    };
    const idx = list.findIndex(p => p.id === entry.id || (p.host === entry.host && p.port === entry.port && p.user === entry.user));
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }
    fs.writeFileSync(this.profilesFile, JSON.stringify(list, null, 2), 'utf8');
    return list;
  }

  deleteProfile(id) {
    const list = this.loadProfiles().filter(p => p.id !== id);
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    fs.writeFileSync(this.profilesFile, JSON.stringify(list, null, 2), 'utf8');
    return list;
  }

  getStatus() {
    return {
      connected: Boolean(this.session && !this.session.destroyed),
      host: this.session?.config?.host || null,
      port: this.session?.config?.port || null,
      protocol: this.session?.config?.protocol || 'ftp',
      user: this.session?.config?.user || null,
      currentDir: this.session?.currentDir || '/',
      transfer: this.transferState
    };
  }

  async disconnect() {
    const prev = this.session;
    this.session = null;
    this.busy = false;
    this.transferState = null;
    if (prev) {
      if (prev.waiting) {
        const w = prev.waiting;
        prev.waiting = null;
        w.reject(new Error('Disconnected'));
      }
      prev.destroyed = true;
      try {
        if (prev.socket && !prev.socket.destroyed && prev.ready) {
          prev.socket.write('QUIT\r\n');
        }
      } catch (_) {}
      try {
        prev.socket?.destroy();
      } catch (_) {}
    }
  }

  connect(config) {
    return new Promise(async (resolve, reject) => {
      await this.disconnect();

      const host = (config.host || '').trim();
      const port = parseInt(config.port, 10) || 2121;
      const protocol = config.protocol === 'ftps' ? 'ftps' : 'ftp';
      const user = (config.user || 'anonymous').trim();
      const password = config.password || '';

      if (!host) {
        return reject(new Error('Host address is required'));
      }

      const rawSocket = net.connect({ host, port });
      rawSocket.setTimeout(7000);

      const session = {
        socket: rawSocket,
        config: { host, port, protocol, user, password },
        currentDir: '/',
        buffer: '',
        replyQueue: [],
        waiting: null,
        destroyed: false,
        ready: false,
        useTls: false
      };

      rawSocket.once('connect', () => {
        rawSocket.setTimeout(15000);
      });

      const attachSocketHandlers = (sock) => {
        sock.on('data', (chunk) => {
          session.buffer += chunk.toString('utf8');
          this.drainResponses(session);
        });
        sock.on('error', (err) => {
          session.destroyed = true;
          if (session.waiting) {
            const w = session.waiting;
            session.waiting = null;
            w.reject(err);
          }
        });
        sock.on('close', () => {
          session.destroyed = true;
          if (session.waiting) {
            const w = session.waiting;
            session.waiting = null;
            w.reject(new Error('Connection closed by remote server'));
          }
        });
        sock.on('timeout', () => {
          if (session.waiting) {
            const w = session.waiting;
            session.waiting = null;
            w.reject(new Error('Connection timed out'));
          }
        });
      };

      this.session = session;
      attachSocketHandlers(rawSocket);

      try {
        const welcome = await this.waitForReply(session);
        if (welcome.code >= 400) {
          throw new Error(welcome.message || 'Server rejected connection');
        }

        if (protocol === 'ftps') {
          const authRes = await this.sendCommand('AUTH TLS');
          if (authRes.code >= 400) {
            throw new Error(`FTPS not supported by server: ${authRes.message}`);
          }
          const tlsSock = await new Promise((resTls, rejTls) => {
            let tlsSettled = false;
            const upgraded = tls.connect({
              socket: rawSocket,
              rejectUnauthorized: false,
              servername: host
            }, () => {
              tlsSettled = true;
              resTls(upgraded);
            });
            upgraded.on('error', (err) => {
              if (!tlsSettled) {
                tlsSettled = true;
                rejTls(err);
              }
            });
          });
          rawSocket.removeAllListeners('data');
          rawSocket.removeAllListeners('error');
          rawSocket.on('error', () => {});
          rawSocket.removeAllListeners('close');
          rawSocket.removeAllListeners('timeout');
          session.socket = tlsSock;
          session.useTls = true;
          attachSocketHandlers(tlsSock);

          await this.sendCommand('PBSZ 0').catch(() => {});
          await this.sendCommand('PROT P').catch(() => {});
        }

        const userRes = await this.sendCommand(`USER ${user}`);
        if (userRes.code === 331) {
          const effectivePass = (!password && (user.toLowerCase() === 'anonymous' || user.toLowerCase() === 'guest'))
            ? 'anonymous@'
            : password;
          const passRes = await this.sendCommand(`PASS ${effectivePass}`);
          if (passRes.code >= 400) {
            throw new Error(`Login rejected (530): verify Username & Password on ${host}`);
          }
        } else if (userRes.code >= 400) {
          throw new Error(userRes.message || 'Login rejected');
        }

        await this.sendCommand('OPTS UTF8 ON').catch(() => {});
        await this.sendCommand('TYPE I').catch(() => {});
        const pwdRes = await this.sendCommand('PWD').catch(() => null);
        if (pwdRes && pwdRes.code === 257) {
          const m = pwdRes.message.match(/"([^"]+)"/);
          if (m) session.currentDir = m[1];
        }
        session.ready = true;

        resolve(this.getStatus());
      } catch (err) {
        await this.disconnect();
        reject(err);
      }
    });
  }

  drainResponses(session) {
    while (true) {
      const idx = session.buffer.indexOf('\n');
      if (idx === -1) break;
      const line = session.buffer.slice(0, idx).replace(/\r$/, '');
      session.buffer = session.buffer.slice(idx + 1);

      if (!session.multiLineCode) {
        const m = line.match(/^(\d{3})([ -])(.*)$/);
        if (m) {
          const code = parseInt(m[1], 10);
          if (m[2] === '-') {
            session.multiLineCode = m[1];
            session.multiLineText = [m[3]];
          } else {
            this.resolveWaiting(session, { code, message: m[3] });
          }
        }
      } else {
        session.multiLineText.push(line);
        if (line.startsWith(`${session.multiLineCode} `)) {
          const code = parseInt(session.multiLineCode, 10);
          const msg = session.multiLineText.join('\n');
          session.multiLineCode = null;
          session.multiLineText = null;
          this.resolveWaiting(session, { code, message: msg });
        }
      }
    }
  }

  resolveWaiting(session, reply) {
    if (session.waiting) {
      const w = session.waiting;
      session.waiting = null;
      w.resolve(reply);
    } else {
      session.replyQueue.push(reply);
    }
  }

  waitForReply(session) {
    return new Promise((resolve, reject) => {
      if (!session) {
        return reject(new Error('Not connected'));
      }
      if (session.replyQueue.length > 0) {
        return resolve(session.replyQueue.shift());
      }
      if (session.destroyed) {
        return reject(new Error('Not connected'));
      }
      session.waiting = { resolve, reject };
      this.drainResponses(session);
    });
  }

  sendCommand(cmdLine) {
    const session = this.session;
    if (!session || session.destroyed) {
      return Promise.reject(new Error('Not connected to any FTP server'));
    }
    return new Promise((resolve, reject) => {
      if (session.replyQueue.length > 0) {
        // Flush any stale queued reply before issuing new command
        session.replyQueue.length = 0;
      }
      session.waiting = { resolve, reject };
      session.socket.write(`${cmdLine}\r\n`, 'utf8');
    });
  }

  async openDataSocket() {
    const session = this.session;
    const pasv = await this.sendCommand('PASV');
    if (pasv.code !== 227) {
      throw new Error(`PASV failed: ${pasv.message}`);
    }
    const m = pasv.message.match(/\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/);
    if (!m) {
      throw new Error(`Invalid PASV response: ${pasv.message}`);
    }
    const dataPort = (parseInt(m[5], 10) * 256) + parseInt(m[6], 10);
    // Connect to the same control host (safer across NAT / phone hotspots)
    const dataHost = session.config.host;

    return new Promise((resolve, reject) => {
      let settled = false;
      const sock = session.useTls
        ? tls.connect({ host: dataHost, port: dataPort, rejectUnauthorized: false, servername: dataHost }, () => {
            settled = true;
            resolve(sock);
          })
        : net.connect({ host: dataHost, port: dataPort }, () => {
            settled = true;
            resolve(sock);
          });
      sock.setTimeout(20000);
      sock.on('error', (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        } else {
          try { sock.destroy(); } catch (_) {}
        }
      });
    });
  }

  parseListOutput(raw) {
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const items = [];
    for (const line of lines) {
      // UNIX ls -l format: drwxr-xr-x 1 owner [group] 12345 Nov 28 22:57 filename
      const unix = line.match(/^([dl\-][rwxstST\-]{9})[+@.]?\s+\d+\s+\S+\s+(?:\S+\s+)?(\d+)\s+([A-Za-z]{3}\s+\d+\s+[\d:]+)\s+(.+)$/);
      if (unix) {
        const perms = unix[1];
        const name = unix[4].trim();
        if (name === '.' || name === '..') continue;
        items.push({
          name,
          isDirectory: perms.startsWith('d') || perms.startsWith('l'),
          size: parseInt(unix[2], 10) || 0,
          dateStr: unix[3].trim(),
          permissions: perms
        });
        continue;
      }
      // DOS format: 11-28-26 10:30PM <DIR> FolderName
      const dos = line.match(/^(\d{2}-\d{2}-\d{2,4}\s+\d{2}:\d{2}[AP]M)\s+(<DIR>|\d+)\s+(.+)$/i);
      if (dos) {
        const isDir = dos[2].toUpperCase() === '<DIR>';
        const name = dos[3].trim();
        if (name === '.' || name === '..') continue;
        items.push({
          name,
          isDirectory: isDir,
          size: isDir ? 0 : (parseInt(dos[2], 10) || 0),
          dateStr: dos[1],
          permissions: isDir ? 'drwxr-xr-x' : '-rw-r--r--'
        });
      }
    }
    items.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
    return items;
  }

  normalizeRemotePath(targetDir) {
    if (!targetDir || targetDir === '/') return '/';
    let p = targetDir.replace(/\\/g, '/').trim();
    if (!p.startsWith('/')) p = '/' + p;
    const parts = p.split('/').filter(Boolean);
    const stack = [];
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..') { if (stack.length) stack.pop(); }
      else stack.push(part);
    }
    return '/' + stack.join('/');
  }

  async list(targetDir) {
    if (this.busy) throw new Error('Transfer in progress');
    const dir = this.normalizeRemotePath(targetDir || this.session?.currentDir || '/');
    const cwdRes = await this.sendCommand(`CWD ${dir}`);
    if (cwdRes.code >= 400) {
      throw new Error(cwdRes.message || `Cannot open ${dir}`);
    }
    this.session.currentDir = dir;

    const dataSock = await this.openDataSocket();
    const chunks = [];
    dataSock.on('data', c => chunks.push(c));
    const listDone = new Promise((resolve, reject) => {
      dataSock.once('end', resolve);
      dataSock.once('close', resolve);
      dataSock.once('error', reject);
    });

    const listRes = await this.sendCommand('LIST');
    if (listRes.code >= 400) {
      try { dataSock.destroy(); } catch (_) {}
      throw new Error(listRes.message || 'LIST failed');
    }

    await listDone;
    await this.waitForReply(this.session);

    const raw = Buffer.concat(chunks).toString('utf8');
    const files = this.parseListOutput(raw).map(item => ({
      ...item,
      path: dir === '/' ? `/${item.name}` : `${dir}/${item.name}`
    }));

    const parts = dir.split('/').filter(Boolean);
    const parentDir = parts.length === 0 ? null : ('/' + parts.slice(0, -1).join('/'));

    return {
      currentDir: dir,
      parentDir,
      files
    };
  }

  async mkdir(dirPath) {
    const res = await this.sendCommand(`MKD ${this.normalizeRemotePath(dirPath)}`);
    if (res.code >= 400) throw new Error(res.message);
    return true;
  }

  async rename(oldPath, newPath) {
    const r1 = await this.sendCommand(`RNFR ${this.normalizeRemotePath(oldPath)}`);
    if (r1.code >= 400) throw new Error(r1.message);
    const r2 = await this.sendCommand(`RNTO ${this.normalizeRemotePath(newPath)}`);
    if (r2.code >= 400) throw new Error(r2.message);
    return true;
  }

  async delete(remotePath, isDir = false) {
    const target = this.normalizeRemotePath(remotePath);
    const res = await this.sendCommand(`${isDir ? 'RMD' : 'DELE'} ${target}`);
    if (res.code >= 400) throw new Error(res.message);
    return true;
  }

  async downloadToLocal(remotePath, localDir) {
    const target = this.normalizeRemotePath(remotePath);
    const fileName = path.posix.basename(target);
    const destPath = path.join(localDir, fileName);
    this.busy = true;

    try {
      let totalSize = 0;
      const sizeRes = await this.sendCommand(`SIZE ${target}`).catch(() => null);
      if (sizeRes && sizeRes.code === 213) {
        totalSize = parseInt(sizeRes.message.trim(), 10) || 0;
      }

      this.transferState = {
        direction: 'download',
        fileName,
        loaded: 0,
        total: totalSize,
        speedBps: 0
      };

      const dataSock = await this.openDataSocket();
      const ws = fs.createWriteStream(destPath);
      const startTime = Date.now();
      let loaded = 0;

      const transferDone = new Promise((resolve, reject) => {
        dataSock.on('data', (chunk) => {
          loaded += chunk.length;
          const elapsed = Math.max(0.05, (Date.now() - startTime) / 1000);
          this.transferState = {
            direction: 'download',
            fileName,
            loaded,
            total: totalSize || loaded,
            speedBps: Math.round(loaded / elapsed)
          };
        });
        ws.on('finish', resolve);
        ws.on('error', reject);
        dataSock.on('error', reject);
      });

      const retrRes = await this.sendCommand(`RETR ${target}`);
      if (retrRes.code >= 400) {
        try { dataSock.destroy(); } catch (_) {}
        ws.close();
        throw new Error(retrRes.message);
      }

      dataSock.pipe(ws);
      await transferDone;
      await this.waitForReply(this.session);

      return { success: true, fileName, destPath, size: loaded };
    } finally {
      this.busy = false;
      this.transferState = null;
    }
  }

  async uploadFromLocal(localPath, remoteDir) {
    if (!fs.existsSync(localPath) || !fs.statSync(localPath).isFile()) {
      throw new Error('Local file not found');
    }
    const stat = fs.statSync(localPath);
    const fileName = path.basename(localPath);
    const normDir = this.normalizeRemotePath(remoteDir || this.session?.currentDir || '/');
    const remotePath = normDir === '/' ? `/${fileName}` : `${normDir}/${fileName}`;
    this.busy = true;

    try {
      this.transferState = {
        direction: 'upload',
        fileName,
        loaded: 0,
        total: stat.size,
        speedBps: 0
      };

      const dataSock = await this.openDataSocket();
      const rs = fs.createReadStream(localPath);
      const startTime = Date.now();
      let loaded = 0;

      const storRes = await this.sendCommand(`STOR ${remotePath}`);
      if (storRes.code >= 400) {
        try { dataSock.destroy(); } catch (_) {}
        rs.destroy();
        throw new Error(storRes.message);
      }

      await new Promise((resolve, reject) => {
        rs.on('data', (chunk) => {
          loaded += chunk.length;
          const elapsed = Math.max(0.05, (Date.now() - startTime) / 1000);
          this.transferState = {
            direction: 'upload',
            fileName,
            loaded,
            total: stat.size,
            speedBps: Math.round(loaded / elapsed)
          };
        });
        rs.on('error', reject);
        dataSock.on('error', reject);
        dataSock.on('close', resolve);
        rs.pipe(dataSock);
      });

      await this.waitForReply(this.session);
      return { success: true, fileName, remotePath, size: loaded };
    } finally {
      this.busy = false;
      this.transferState = null;
    }
  }

  async streamRemoteToHttp(remotePath, res, mime) {
    const target = this.normalizeRemotePath(remotePath);
    let totalSize = 0;
    const sizeRes = await this.sendCommand(`SIZE ${target}`).catch(() => null);
    if (sizeRes && sizeRes.code === 213) {
      totalSize = parseInt(sizeRes.message.trim(), 10) || 0;
    }

    const dataSock = await this.openDataSocket();
    const retrRes = await this.sendCommand(`RETR ${target}`);
    if (retrRes.code >= 400) {
      try { dataSock.destroy(); } catch (_) {}
      throw new Error(retrRes.message);
    }

    const headers = {
      'Content-Type': mime || 'application/octet-stream',
      'Content-Disposition': 'inline'
    };
    if (totalSize > 0) headers['Content-Length'] = totalSize;
    res.writeHead(200, headers);

    await new Promise((resolve, reject) => {
      dataSock.pipe(res);
      dataSock.once('end', resolve);
      dataSock.once('error', reject);
    });
    await this.waitForReply(this.session).catch(() => {});
  }
}

module.exports = FtpClientManager;
