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
      password: profile.password || '',
      icon: ['phone', 'laptop', 'server'].includes(profile.icon) ? profile.icon : 'laptop'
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

  async list(targetDir, internalCall = false) {
    if (this.busy && !internalCall) throw new Error('Transfer in progress');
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

  async mkdirRecursive(remoteDirPath) {
    const norm = this.normalizeRemotePath(remoteDirPath);
    if (norm === '/') return;
    const parts = norm.split('/').filter(Boolean);
    let cur = '';
    for (const part of parts) {
      cur += `/${part}`;
      await this.sendCommand(`MKD ${cur}`).catch(() => {});
    }
  }

  async delete(remotePath, isDir = false) {
    const target = this.normalizeRemotePath(remotePath);
    if (!isDir) {
      const res = await this.sendCommand(`DELE ${target}`);
      if (res.code < 400) return true;
      // If caller didn't pass isDir, fall through to try RMD/recursive delete
    }
    const rmdRes = await this.sendCommand(`RMD ${target}`).catch(() => null);
    if (rmdRes && rmdRes.code < 400) return true;

    // Folder not empty: list children and delete recursively
    const prevDir = this.session?.currentDir || '/';
    const listed = await this.list(target, true).catch(() => ({ files: [] }));
    for (const child of listed.files) {
      await this.delete(child.path, Boolean(child.isDirectory));
    }
    if (prevDir && prevDir !== target) {
      await this.sendCommand(`CWD ${prevDir}`).catch(() => {});
      if (this.session) this.session.currentDir = prevDir;
    }
    const finalRmd = await this.sendCommand(`RMD ${target}`);
    if (finalRmd.code >= 400) throw new Error(finalRmd.message);
    return true;
  }

  async deleteBatch(items) {
    let count = 0;
    for (const item of (items || [])) {
      const target = typeof item === 'string' ? item : item?.path;
      const isDir = typeof item === 'object' ? Boolean(item?.isDirectory) : false;
      if (!target) continue;
      await this.delete(target, isDir);
      count++;
    }
    return count;
  }

  expandLocalItems(items, remoteBaseDir) {
    const baseRemote = this.normalizeRemotePath(remoteBaseDir || this.session?.currentDir || '/');
    const files = [];
    const dirsToEnsure = new Set();

    const walk = (localPath, curRemoteDir) => {
      if (!fs.existsSync(localPath)) return;
      const stat = fs.statSync(localPath);
      const name = path.basename(localPath);
      if (stat.isDirectory()) {
        const subRemoteDir = curRemoteDir === '/' ? `/${name}` : `${curRemoteDir}/${name}`;
        dirsToEnsure.add(subRemoteDir);
        for (const entry of fs.readdirSync(localPath)) {
          walk(path.join(localPath, entry), subRemoteDir);
        }
      } else if (stat.isFile()) {
        if (curRemoteDir !== baseRemote) dirsToEnsure.add(curRemoteDir);
        files.push({
          localPath,
          remoteDir: curRemoteDir,
          remotePath: curRemoteDir === '/' ? `/${name}` : `${curRemoteDir}/${name}`,
          fileName: name,
          size: stat.size
        });
      }
    };

    for (const item of (items || [])) {
      const lp = typeof item === 'string' ? item : item?.path;
      if (lp) walk(lp, baseRemote);
    }

    const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    return { files, dirsToEnsure: Array.from(dirsToEnsure), totalBytes };
  }

  async expandRemoteItems(items, localBaseDir) {
    const files = [];
    const dirsToCreate = new Set([localBaseDir]);
    const origDir = this.session?.currentDir || '/';

    const walkRemote = async (remotePath, isDirHint, curLocalDir) => {
      const norm = this.normalizeRemotePath(remotePath);
      const name = path.posix.basename(norm);
      let isDir = Boolean(isDirHint);

      if (isDirHint === undefined) {
        const cwdCheck = await this.sendCommand(`CWD ${norm}`).catch(() => null);
        isDir = Boolean(cwdCheck && cwdCheck.code < 400);
      }

      if (isDir) {
        const subLocal = path.join(curLocalDir, name);
        dirsToCreate.add(subLocal);
        const listed = await this.list(norm, true).catch(() => ({ files: [] }));
        for (const child of listed.files) {
          await walkRemote(child.path, Boolean(child.isDirectory), subLocal);
        }
      } else {
        let size = 0;
        const sizeRes = await this.sendCommand(`SIZE ${norm}`).catch(() => null);
        if (sizeRes && sizeRes.code === 213) {
          size = parseInt(sizeRes.message.trim(), 10) || 0;
        }
        files.push({
          remotePath: norm,
          destPath: path.join(curLocalDir, name),
          fileName: name,
          size
        });
      }
    };

    for (const item of (items || [])) {
      if (typeof item === 'string') {
        await walkRemote(item, undefined, localBaseDir);
      } else if (item && item.path) {
        await walkRemote(item.path, Boolean(item.isDirectory), localBaseDir);
      }
    }

    if (origDir) {
      await this.sendCommand(`CWD ${origDir}`).catch(() => {});
      if (this.session) this.session.currentDir = origDir;
    }

    const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    return { files, dirsToCreate: Array.from(dirsToCreate), totalBytes };
  }

  async transferBatch(direction, items, targetDir) {
    if (this.busy) throw new Error('Transfer already in progress');
    this.busy = true;
    const batchStartTime = Date.now();

    try {
      if (direction === 'download') {
        this.transferState = {
          direction: 'download',
          fileName: 'Scanning remote folders...',
          fileIndex: 0,
          totalFiles: items.length,
          loaded: 0,
          total: 0,
          batchLoaded: 0,
          batchTotal: 0,
          remainingBytes: 0,
          speedBps: 0
        };
        const plan = await this.expandRemoteItems(items, targetDir);
        for (const dir of plan.dirsToCreate) {
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        }
        const totalFiles = plan.files.length;
        const batchTotal = plan.totalBytes;
        let completedBatchBytes = 0;
        const results = [];

        for (let i = 0; i < totalFiles; i++) {
          const entry = plan.files[i];
          const res = await this._downloadOne(entry.remotePath, entry.destPath, entry.fileName, entry.size, {
            fileIndex: i + 1,
            totalFiles,
            completedBatchBytes,
            batchTotal,
            batchStartTime
          });
          completedBatchBytes += res.size;
          results.push(res);
        }
        return { count: results.length || plan.dirsToCreate.length, filesTransferred: results.length, results };
      } else {
        this.transferState = {
          direction: 'upload',
          fileName: 'Preparing files & folders...',
          fileIndex: 0,
          totalFiles: items.length,
          loaded: 0,
          total: 0,
          batchLoaded: 0,
          batchTotal: 0,
          remainingBytes: 0,
          speedBps: 0
        };
        const plan = this.expandLocalItems(items, targetDir);
        for (const remoteSub of plan.dirsToEnsure) {
          await this.mkdirRecursive(remoteSub);
        }
        const totalFiles = plan.files.length;
        const batchTotal = plan.totalBytes;
        let completedBatchBytes = 0;
        const results = [];

        for (let i = 0; i < totalFiles; i++) {
          const entry = plan.files[i];
          const res = await this._uploadOne(entry.localPath, entry.remotePath, entry.fileName, entry.size, {
            fileIndex: i + 1,
            totalFiles,
            completedBatchBytes,
            batchTotal,
            batchStartTime
          });
          completedBatchBytes += res.size;
          results.push(res);
        }
        return { count: results.length || plan.dirsToEnsure.length, filesTransferred: results.length, results };
      }
    } finally {
      this.busy = false;
      this.transferState = null;
    }
  }

  async _downloadOne(remotePath, destPath, fileName, knownSize, batch) {
    let totalSize = knownSize || 0;
    if (!totalSize) {
      const sizeRes = await this.sendCommand(`SIZE ${remotePath}`).catch(() => null);
      if (sizeRes && sizeRes.code === 213) {
        totalSize = parseInt(sizeRes.message.trim(), 10) || 0;
      }
    }

    const batchTotal = Math.max(batch.batchTotal || 0, batch.completedBatchBytes + totalSize);
    this.transferState = {
      direction: 'download',
      fileName,
      fileIndex: batch.fileIndex,
      totalFiles: batch.totalFiles,
      loaded: 0,
      total: totalSize,
      batchLoaded: batch.completedBatchBytes,
      batchTotal,
      remainingBytes: Math.max(0, batchTotal - batch.completedBatchBytes),
      speedBps: 0
    };

    const dataSock = await this.openDataSocket();
    const ws = fs.createWriteStream(destPath);
    let loaded = 0;

    const transferDone = new Promise((resolve, reject) => {
      dataSock.on('data', (chunk) => {
        loaded += chunk.length;
        const batchLoaded = batch.completedBatchBytes + loaded;
        const effectiveTotal = Math.max(batchTotal, batchLoaded);
        const elapsed = Math.max(0.05, (Date.now() - batch.batchStartTime) / 1000);
        this.transferState = {
          direction: 'download',
          fileName,
          fileIndex: batch.fileIndex,
          totalFiles: batch.totalFiles,
          loaded,
          total: totalSize || loaded,
          batchLoaded,
          batchTotal: effectiveTotal,
          remainingBytes: Math.max(0, effectiveTotal - batchLoaded),
          speedBps: Math.round(batchLoaded / elapsed)
        };
      });
      ws.on('finish', resolve);
      ws.on('error', reject);
      dataSock.on('error', reject);
    });

    const retrRes = await this.sendCommand(`RETR ${remotePath}`);
    if (retrRes.code >= 400) {
      try { dataSock.destroy(); } catch (_) {}
      ws.close();
      throw new Error(retrRes.message);
    }

    dataSock.pipe(ws);
    await transferDone;
    await this.waitForReply(this.session);

    return { success: true, fileName, destPath, size: loaded };
  }

  async _uploadOne(localPath, remotePath, fileName, fileSize, batch) {
    const batchTotal = Math.max(batch.batchTotal || 0, batch.completedBatchBytes + fileSize);
    this.transferState = {
      direction: 'upload',
      fileName,
      fileIndex: batch.fileIndex,
      totalFiles: batch.totalFiles,
      loaded: 0,
      total: fileSize,
      batchLoaded: batch.completedBatchBytes,
      batchTotal,
      remainingBytes: Math.max(0, batchTotal - batch.completedBatchBytes),
      speedBps: 0
    };

    const dataSock = await this.openDataSocket();
    const rs = fs.createReadStream(localPath);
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
        const batchLoaded = batch.completedBatchBytes + loaded;
        const effectiveTotal = Math.max(batchTotal, batchLoaded);
        const elapsed = Math.max(0.05, (Date.now() - batch.batchStartTime) / 1000);
        this.transferState = {
          direction: 'upload',
          fileName,
          fileIndex: batch.fileIndex,
          totalFiles: batch.totalFiles,
          loaded,
          total: fileSize,
          batchLoaded,
          batchTotal: effectiveTotal,
          remainingBytes: Math.max(0, effectiveTotal - batchLoaded),
          speedBps: Math.round(batchLoaded / elapsed)
        };
      });
      rs.on('error', reject);
      dataSock.on('error', reject);
      dataSock.on('close', resolve);
      rs.pipe(dataSock);
    });

    await this.waitForReply(this.session);
    return { success: true, fileName, remotePath, size: loaded };
  }

  async downloadToLocal(remotePath, localDir) {
    const res = await this.transferBatch('download', [remotePath], localDir);
    return res.results[0] || { success: true };
  }

  async uploadFromLocal(localPath, remoteDir) {
    const res = await this.transferBatch('upload', [localPath], remoteDir);
    return res.results[0] || { success: true };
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
