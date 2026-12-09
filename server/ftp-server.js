const net = require('net');
const fs = require('fs');
const path = require('path');
const os = require('os');
const EventEmitter = require('events');

class FtpServer extends EventEmitter {
  constructor(options = {}) {
    super();
    this.port = parseInt(options.port, 10) || 2121;
    this.host = options.host || '0.0.0.0';
    this.multiDrive = options.multiDrive !== false; // Enabled by default on Windows
    this.rootDir = path.resolve(options.rootDir || os.homedir());
    this.user = options.user || 'admin';
    this.password = options.password || '12345';
    this.anonymous = options.anonymous !== undefined ? options.anonymous : true;
    this.readOnly = options.readOnly || false;
    this.server = null;
    this.clients = new Map();
    this.isRunning = false;
    this.bytesUploaded = 0;
    this.bytesDownloaded = 0;
    this.startTime = null;

    if (!fs.existsSync(this.rootDir)) {
      try {
        fs.mkdirSync(this.rootDir, { recursive: true });
      } catch (err) {
        console.error('Failed to create root directory:', err);
      }
    }
  }

  getPublicIp(socket) {
    const localAddr = socket.localAddress;
    if (localAddr === '127.0.0.1' || localAddr === '::1' || localAddr === '::ffff:127.0.0.1') {
      return '127.0.0.1';
    }
    const cleanAddr = (localAddr || '').replace(/^::ffff:/, '');
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(cleanAddr) && cleanAddr !== '0.0.0.0') {
      return cleanAddr;
    }
    // Fallback to active non-internal IPv4 interface
    const interfaces = os.networkInterfaces();
    const candidates = [];
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254.')) {
          candidates.push({ name, address: iface.address });
        }
      }
    }
    candidates.sort((a, b) => this.rankInterface(a.name) - this.rankInterface(b.name));
    if (candidates.length > 0) return candidates[0].address;
    return '127.0.0.1';
  }

  rankInterface(name) {
    const lower = (name || '').toLowerCase();
    if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) return 0;
    if (lower.includes('hotspot') || lower.includes('local area connection*')) return 1;
    if (lower.includes('ethernet') && !lower.includes('vethernet') && !lower.includes('virtual')) return 2;
    if (lower.includes('vethernet') || lower.includes('wsl') || lower.includes('docker') || lower.includes('vmware') || lower.includes('virtual') || lower.includes('bluetooth')) return 9;
    return 4;
  }

  getSystemDrives() {
    const drives = [];
    if (process.platform === 'win32') {
      for (let i = 65; i <= 90; i++) {
        const letter = String.fromCharCode(i);
        const drivePath = letter + ':\\';
        try {
          if (fs.existsSync(drivePath)) {
            drives.push(letter);
          }
        } catch (e) {}
      }
      return drives.length > 0 ? drives : ['C'];
    }
    if (process.platform === 'darwin') {
      drives.push('Home', 'Root');
      try {
        if (fs.existsSync('/Volumes')) {
          for (const entry of fs.readdirSync('/Volumes', { withFileTypes: true })) {
            if (!entry.name.startsWith('.')) {
              drives.push(entry.name);
            }
          }
        }
      } catch (e) {}
      return drives;
    }
    return ['Home', 'Root'];
  }

  resolveVirtual(currentDir, targetPath) {
    if (!targetPath || targetPath === '.') {
      return currentDir || '/';
    }
    let p = targetPath.replace(/\\/g, '/').trim();
    // Handle drive letter format e.g. "C:" or "C:/Users" or "C:\Users"
    const driveMatch = p.match(/^([A-Za-z]):(?:\/(.*))?$/);
    if (driveMatch) {
      p = '/' + driveMatch[1].toUpperCase() + (driveMatch[2] ? '/' + driveMatch[2] : '');
    } else if (!p.startsWith('/')) {
      if (!currentDir || currentDir === '/') {
        p = '/' + p;
      } else {
        p = currentDir + '/' + p;
      }
    }

    const parts = p.split('/').filter(Boolean);
    const stack = [];
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..') {
        if (stack.length > 0) stack.pop();
      } else {
        if (stack.length === 0 && process.platform === 'win32' && /^[A-Za-z]:?$/.test(part)) {
          stack.push(part.replace(':', '').toUpperCase());
        } else {
          stack.push(part);
        }
      }
    }
    return '/' + stack.join('/');
  }

  virtualToReal(vPath) {
    if (!vPath || vPath === '/') return null;
    if (process.platform === 'win32') {
      const parts = vPath.split('/').filter(Boolean);
      const drive = parts[0].toUpperCase();
      if (parts.length === 1) {
        return drive + ':\\';
      }
      const rest = parts.slice(1).join(path.sep);
      return drive + ':\\' + rest;
    }
    const parts = vPath.split('/').filter(Boolean);
    if (parts[0] === 'Home') {
      return path.join(os.homedir(), ...parts.slice(1));
    }
    if (parts[0] === 'Root') {
      return '/' + parts.slice(1).join('/');
    }
    if (process.platform === 'darwin' && parts[0]) {
      const volCandidate = path.join('/Volumes', parts[0]);
      try {
        if (fs.existsSync(volCandidate)) {
          return path.join(volCandidate, ...parts.slice(1));
        }
      } catch (e) {}
    }
    return vPath;
  }

  realToVirtual(rPath) {
    if (!rPath) return '/';
    if (process.platform === 'win32') {
      const abs = path.resolve(rPath);
      const match = abs.match(/^([A-Za-z]):\\?(.*)$/);
      if (match) {
        const drive = match[1].toUpperCase();
        const rest = match[2].replace(/\\/g, '/');
        return '/' + drive + (rest ? '/' + rest : '');
      }
    }
    return path.resolve(rPath).replace(/\\/g, '/');
  }

  safePath(currentDir, targetPath) {
    if (this.multiDrive) {
      return this.virtualToReal(this.resolveVirtual(currentDir, targetPath));
    }
    let resolved;
    if (targetPath.startsWith('/')) {
      resolved = path.resolve(this.rootDir, '.' + targetPath);
    } else {
      resolved = path.resolve(this.rootDir, '.' + currentDir, targetPath);
    }
    if (!resolved.startsWith(this.rootDir)) {
      return this.rootDir;
    }
    return resolved;
  }

  start() {
    return new Promise((resolve, reject) => {
      if (this.isRunning) {
        return resolve(this.port);
      }

      this.server = net.createServer((socket) => {
        this.handleClient(socket);
      });

      this.server.on('error', (err) => {
        this.emit('error', err);
        reject(err);
      });

      this.server.listen(this.port, this.host, () => {
        this.isRunning = true;
        this.startTime = Date.now();
        this.emit('started', { port: this.port, host: this.host, rootDir: this.rootDir, multiDrive: this.multiDrive });
        resolve(this.port);
      });
    });
  }

  stop() {
    return new Promise((resolve) => {
      if (!this.isRunning || !this.server) {
        this.isRunning = false;
        return resolve();
      }

      // Close all client sockets
      for (const [id, client] of this.clients.entries()) {
        try {
          if (client.dataServer) client.dataServer.close();
          if (client.dataSocket) client.dataSocket.destroy();
          client.socket.destroy();
        } catch (e) {}
      }
      this.clients.clear();

      this.server.close(() => {
        this.isRunning = false;
        this.emit('stopped');
        resolve();
      });
    });
  }

  formatDate(date) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const day = String(date.getDate()).padStart(2, ' ');
    const hours = String(date.getHours()).padStart(2, '0');
    const mins = String(date.getMinutes()).padStart(2, '0');
    return `${month} ${day} ${hours}:${mins}`;
  }

  handleClient(socket) {
    const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
    const clientState = {
      id: clientId,
      socket,
      remoteAddress: socket.remoteAddress,
      remotePort: socket.remotePort,
      connectedAt: Date.now(),
      authenticated: false,
      user: null,
      currentDir: '/', // Start at multi-drive virtual root
      transferType: 'I', // Binary mode
      passiveMode: false,
      dataServer: null,
      dataSocket: null,
      activeDataHost: null,
      activeDataPort: null,
      renameFrom: null
    };

    this.clients.set(clientId, clientState);
    this.emit('client:connected', { id: clientId, ip: socket.remoteAddress });

    const send = (code, message) => {
      try {
        const line = `${code} ${message}\r\n`;
        socket.write(line);
        this.emit('log', { direction: 'OUT', clientId, code, message });
      } catch (err) {}
    };

    // Welcome banner
    send(220, 'MatrixWifi-Server&Client Ready. All drives accessible from phone & laptop.');

    let buffer = '';

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop(); // Keep remaining incomplete fragment

      for (const line of lines) {
        if (!line.trim()) continue;
        this.processCommand(clientState, line.trim(), send);
      }
    });

    socket.on('close', () => {
      if (clientState.dataServer) {
        try { clientState.dataServer.close(); } catch (e) {}
      }
      if (clientState.pendingDataSocket) {
        try { clientState.pendingDataSocket.destroy(); } catch (e) {}
      }
      if (clientState.dataSocket) {
        try { clientState.dataSocket.destroy(); } catch (e) {}
      }
      this.clients.delete(clientId);
      this.emit('client:disconnected', { id: clientId, ip: socket.remoteAddress });
    });

    socket.on('error', (err) => {
      this.emit('log', { direction: 'ERR', clientId, message: err.message });
    });
  }

  processCommand(client, line, send) {
    const spaceIndex = line.indexOf(' ');
    const cmd = (spaceIndex === -1 ? line : line.substring(0, spaceIndex)).toUpperCase();
    const arg = spaceIndex === -1 ? '' : line.substring(spaceIndex + 1).trim();

    this.emit('log', { direction: 'IN', clientId: client.id, command: cmd, argument: arg });

    const preAuthCmds = ['USER', 'PASS', 'SYST', 'FEAT', 'CLNT', 'AUTH', 'OPTS', 'NOOP', 'QUIT'];
    if (!this.anonymous && !client.authenticated && !preAuthCmds.includes(cmd)) {
      send(530, 'Please login with USER and PASS.');
      return;
    }

    switch (cmd) {
      case 'USER':
        client.user = arg;
        client.authenticated = false;
        if (this.anonymous && (arg.toLowerCase() === 'anonymous' || arg.toLowerCase() === 'guest' || !this.password)) {
          client.authenticated = true;
          send(230, 'Anonymous access granted.');
        } else if (arg === this.user) {
          send(331, `Password required for ${arg}.`);
        } else {
          send(331, 'User name okay, need password.');
        }
        break;

      case 'PASS':
        if (client.authenticated) {
          send(230, 'Already logged in.');
        } else if (client.user?.trim().toLowerCase() === this.user.trim().toLowerCase() && arg === this.password) {
          client.authenticated = true;
          send(230, 'User logged in successfully.');
        } else if (this.anonymous && (client.user?.toLowerCase() === 'anonymous' || client.user?.toLowerCase() === 'guest')) {
          client.authenticated = true;
          send(230, 'Anonymous user logged in.');
        } else {
          send(530, 'Login incorrect.');
        }
        break;

      case 'SYST':
        send(215, 'UNIX Type: L8');
        break;

      case 'FEAT':
        try {
          client.socket.write("211-Features:\r\n MDTM\r\n REST STREAM\r\n SIZE\r\n PASV\r\n UTF8\r\n211 End\r\n");
          this.emit('log', { direction: 'OUT', clientId: client.id, code: '211', message: 'Features: MDTM, REST STREAM, SIZE, PASV, UTF8' });
        } catch (e) {}
        break;

      case 'CLNT':
        client.clientName = arg;
        send(200, 'Client name acknowledged.');
        break;

      case 'AUTH':
        send(504, 'Security mechanism not supported.');
        break;

      case 'OPTS':
        if (arg.toUpperCase().startsWith('UTF8')) {
          send(200, 'Always in UTF8 mode.');
        } else {
          send(502, 'Option not implemented.');
        }
        break;

      case 'TYPE':
        client.transferType = arg.toUpperCase();
        send(200, `Type set to ${arg}.`);
        break;

      case 'PWD':
      case 'XPWD':
        send(257, `"${client.currentDir}" is current directory.`);
        break;

      case 'CWD':
      case 'XCWD': {
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        if (targetVirtual === '/') {
          client.currentDir = '/';
          send(250, 'Directory changed to / (All Drives)');
        } else {
          const realPath = this.virtualToReal(targetVirtual);
          if (realPath && fs.existsSync(realPath)) {
            try {
              const stat = fs.statSync(realPath);
              if (stat.isDirectory()) {
                client.currentDir = targetVirtual;
                send(250, `Directory changed to ${client.currentDir}`);
              } else {
                send(550, 'Not a directory.');
              }
            } catch (err) {
              send(550, 'Access denied or drive not ready.');
            }
          } else {
            send(550, 'Failed to change directory. Drive or path not found.');
          }
        }
        break;
      }

      case 'CDUP':
      case 'XCUP': {
        const targetVirtual = this.resolveVirtual(client.currentDir, '..');
        client.currentDir = targetVirtual;
        send(250, `Directory changed to ${client.currentDir}`);
        break;
      }

      case 'PASV': {
        this.createPassiveDataServer(client, send, (pasvPort) => {
          const p1 = Math.floor(pasvPort / 256);
          const p2 = pasvPort % 256;
          const hostIp = this.getPublicIp(client.socket);
          const parts = hostIp.split('.');

          send(227, `Entering Passive Mode (${parts[0]},${parts[1]},${parts[2]},${parts[3]},${p1},${p2})`);
        });
        break;
      }

      case 'EPSV': {
        this.createPassiveDataServer(client, send, (port) => {
          send(229, `Entering Extended Passive Mode (|||${port}|)`);
        });
        break;
      }

      case 'PORT': {
        const parts = arg.split(',');
        if (parts.length === 6) {
          client.activeDataHost = `${parts[0]}.${parts[1]}.${parts[2]}.${parts[3]}`;
          client.activeDataPort = (parseInt(parts[4], 10) * 256) + parseInt(parts[5], 10);
          client.passiveMode = false;
          send(200, 'PORT command successful.');
        } else {
          send(501, 'Illegal PORT command.');
        }
        break;
      }

      case 'LIST':
      case 'NLST': {
        this.openDataConnection(client, send, (dataSocket) => {
          let targetVirtual = client.currentDir;
          if (arg && !arg.startsWith('-')) {
            targetVirtual = this.resolveVirtual(client.currentDir, arg);
          }

          if (targetVirtual === '/') {
            // Root drives container
            const drives = this.getSystemDrives();
            let output = '';
            if (cmd === 'NLST') {
              for (const d of drives) {
                output += `${d}\r\n`;
              }
            } else {
              const nowStr = this.formatDate(new Date());
              for (const d of drives) {
                output += `drwxr-xr-x   1 owner    group               0 ${nowStr} ${d}\r\n`;
              }
            }
            dataSocket.write(output, () => {
              dataSocket.end();
              send(226, 'Drives list sent successfully.');
            });
            return;
          }

          const dirPath = this.virtualToReal(targetVirtual);
          if (!dirPath || !fs.existsSync(dirPath)) {
            send(550, 'Directory not found.');
            dataSocket.end();
            return;
          }

          fs.readdir(dirPath, { withFileTypes: true }, (err, entries) => {
            if (err) {
              send(550, 'Failed to list directory.');
              dataSocket.end();
              return;
            }

            let output = '';
            for (const entry of entries) {
              try {
                const fullEntryPath = path.join(dirPath, entry.name);
                let stat;
                try {
                  stat = fs.statSync(fullEntryPath);
                } catch (e) {
                  // Skip system protected files without read permission
                  continue;
                }
                const isDir = entry.isDirectory();
                const perms = isDir ? 'drwxr-xr-x' : '-rw-r--r--';
                const size = isDir ? 0 : stat.size;
                const dateStr = this.formatDate(stat.mtime);

                if (cmd === 'NLST') {
                  output += `${entry.name}\r\n`;
                } else {
                  output += `${perms}   1 owner    group    ${String(size).padStart(12, ' ')} ${dateStr} ${entry.name}\r\n`;
                }
              } catch (e) {}
            }

            dataSocket.write(output, () => {
              dataSocket.end();
              send(226, 'Directory listing sent.');
            });
          });
        });
        break;
      }

      case 'RETR': {
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const filePath = this.virtualToReal(targetVirtual);
        if (!filePath) {
          send(550, 'Cannot download directory.');
          return;
        }

        fs.stat(filePath, (err, stats) => {
          if (err || !stats.isFile()) {
            send(550, 'File not found or not accessible.');
            return;
          }

          this.openDataConnection(client, send, (dataSocket) => {
            const readStream = fs.createReadStream(filePath);
            let bytesTransferred = 0;

            readStream.on('data', (chunk) => {
              bytesTransferred += chunk.length;
              this.bytesDownloaded += chunk.length;
              this.emit('stats', { downloaded: this.bytesDownloaded, uploaded: this.bytesUploaded });
            });

            readStream.on('end', () => {
              if (!dataSocket.destroyed) dataSocket.end();
              send(226, 'Transfer complete.');
              this.emit('file:downloaded', { file: arg, size: bytesTransferred, client: client.id });
            });

            readStream.on('error', () => {
              send(451, 'Error reading file.');
              if (!dataSocket.destroyed) dataSocket.destroy();
            });

            dataSocket.on('error', () => {
              readStream.destroy();
            });

            readStream.pipe(dataSocket);
          });
        });
        break;
      }

      case 'STOR': {
        if (this.readOnly) {
          send(550, 'Server is in read-only mode.');
          return;
        }

        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const filePath = this.virtualToReal(targetVirtual);
        if (!filePath) {
          send(550, 'Cannot upload to drives container. Please enter a drive (e.g. C or D) first.');
          return;
        }

        this.openDataConnection(client, send, (dataSocket) => {
          const writeStream = fs.createWriteStream(filePath);
          let bytesTransferred = 0;

          dataSocket.on('data', (chunk) => {
            bytesTransferred += chunk.length;
            this.bytesUploaded += chunk.length;
            this.emit('stats', { downloaded: this.bytesDownloaded, uploaded: this.bytesUploaded });
          });

          dataSocket.on('error', () => {
            writeStream.destroy();
          });

          writeStream.on('finish', () => {
            send(226, 'File stored successfully.');
            this.emit('file:uploaded', { file: arg, size: bytesTransferred, client: client.id });
          });

          writeStream.on('error', (err) => {
            send(451, `Error writing file: ${err.message}`);
            if (!dataSocket.destroyed) dataSocket.destroy();
          });

          dataSocket.pipe(writeStream);
        });
        break;
      }

      case 'SIZE': {
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const target = this.virtualToReal(targetVirtual);
        if (!target) {
          send(550, 'Could not get file size for directory.');
          return;
        }
        fs.stat(target, (err, stats) => {
          if (err || !stats.isFile()) {
            send(550, 'Could not get file size.');
          } else {
            send(213, stats.size.toString());
          }
        });
        break;
      }

      case 'DELE': {
        if (this.readOnly) {
          send(550, 'Server is in read-only mode.');
          return;
        }
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const target = this.virtualToReal(targetVirtual);
        if (!target) {
          send(550, 'Cannot delete drives root.');
          return;
        }
        fs.unlink(target, (err) => {
          if (err) {
            send(550, 'Could not delete file.');
          } else {
            send(250, 'File deleted successfully.');
            this.emit('file:deleted', { file: arg, client: client.id });
          }
        });
        break;
      }

      case 'MKD':
      case 'XMKD': {
        if (this.readOnly) {
          send(550, 'Server is in read-only mode.');
          return;
        }
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const target = this.virtualToReal(targetVirtual);
        if (!target) {
          send(550, 'Cannot create directory in drives root. Enter a drive first.');
          return;
        }
        fs.mkdir(target, { recursive: true }, (err) => {
          if (err) {
            send(550, 'Could not create directory.');
          } else {
            send(257, `"${arg}" directory created.`);
          }
        });
        break;
      }

      case 'RMD':
      case 'XRMD': {
        if (this.readOnly) {
          send(550, 'Server is in read-only mode.');
          return;
        }
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const target = this.virtualToReal(targetVirtual);
        if (!target) {
          send(550, 'Cannot remove drives root.');
          return;
        }
        fs.rm(target, { recursive: true, force: true }, (err) => {
          if (err) {
            send(550, 'Could not remove directory.');
          } else {
            send(250, 'Directory removed.');
          }
        });
        break;
      }

      case 'RNFR': {
        if (this.readOnly) {
          send(550, 'Server is in read-only mode.');
          return;
        }
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        client.renameFrom = this.virtualToReal(targetVirtual);
        if (client.renameFrom && fs.existsSync(client.renameFrom)) {
          send(350, 'Ready for RNTO.');
        } else {
          send(550, 'File does not exist.');
        }
        break;
      }

      case 'RNTO': {
        if (!client.renameFrom) {
          send(503, 'Bad sequence of commands (RNFR first).');
          return;
        }
        const targetVirtual = this.resolveVirtual(client.currentDir, arg);
        const target = this.virtualToReal(targetVirtual);
        if (!target) {
          send(550, 'Cannot rename to root.');
          return;
        }
        fs.rename(client.renameFrom, target, (err) => {
          client.renameFrom = null;
          if (err) {
            send(550, 'Rename failed.');
          } else {
            send(250, 'Rename successful.');
          }
        });
        break;
      }

      case 'NOOP':
        send(200, 'NOOP OK.');
        break;

      case 'QUIT':
        send(221, 'Goodbye from MatrixWifi-Server&Client.');
        client.socket.end();
        break;

      default:
        send(502, `Command '${cmd}' not implemented.`);
        break;
    }
  }

  createPassiveDataServer(client, send, onListening) {
    if (client.dataServer) {
      try { client.dataServer.close(); } catch (e) {}
    }
    if (client.pendingDataSocket) {
      try { client.pendingDataSocket.destroy(); } catch (e) {}
    }
    client.pendingDataSocket = null;
    client.onDataSocketReady = null;

    const dataServer = net.createServer();
    dataServer.maxConnections = 1;

    dataServer.on('connection', (sock) => {
      // Guard passive sockets against ECONNRESET before and during active data transfers
      sock.on('error', (err) => {
        if (err && err.code !== 'ECONNRESET' && err.code !== 'EPIPE') {
          this.emit('log', { direction: 'ERR', clientId: client.id, message: `Data socket error: ${err.message}` });
        }
        try { sock.destroy(); } catch (e) {}
      });

      client.pendingDataSocket = sock;
      if (client.onDataSocketReady) {
        const cb = client.onDataSocketReady;
        client.onDataSocketReady = null;
        client.pendingDataSocket = null;
        cb(sock);
      }
    });

    dataServer.listen(0, '0.0.0.0', () => {
      const addr = dataServer.address();
      if (!addr) return;
      client.dataServer = dataServer;
      client.passiveMode = true;
      onListening(addr.port);
    });

    dataServer.on('error', (err) => {
      this.emit('log', { direction: 'ERR', clientId: client.id, message: `PASV error: ${err.message}` });
      send(425, 'Cannot open data connection.');
    });
  }

  openDataConnection(client, send, callback) {
    if (client.passiveMode && client.dataServer) {
      const owningServer = client.dataServer;
      send(150, 'Opening BINARY mode data connection.');
      const doneCallback = (socket) => {
        if (socket.destroyed) {
          send(426, 'Connection closed; transfer aborted.');
          return;
        }
        client.dataSocket = socket;
        socket.once('close', () => {
          try { owningServer.close(); } catch (e) {}
          if (client.dataServer === owningServer) {
            client.dataServer = null;
            client.pendingDataSocket = null;
            client.onDataSocketReady = null;
          }
        });
        callback(socket);
      };

      if (client.pendingDataSocket) {
        const sock = client.pendingDataSocket;
        client.pendingDataSocket = null;
        doneCallback(sock);
      } else {
        client.onDataSocketReady = doneCallback;
      }
    } else if (client.activeDataHost && client.activeDataPort) {
      send(150, 'Opening BINARY mode active data connection.');
      const dataSocket = net.connect(client.activeDataPort, client.activeDataHost, () => {
        client.dataSocket = dataSocket;
        callback(dataSocket);
      });
      dataSocket.on('error', (err) => {
        if (err && err.code !== 'ECONNRESET' && err.code !== 'EPIPE') {
          this.emit('log', { direction: 'ERR', clientId: client.id, message: `Active data socket error: ${err.message}` });
        }
        send(425, 'Cannot open active data connection.');
      });
    } else {
      send(425, 'Use PASV or PORT first.');
    }
  }

  getStatus() {
    const interfaces = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254.')) {
          ips.push({ name, address: iface.address });
        }
      }
    }
    ips.sort((a, b) => this.rankInterface(a.name) - this.rankInterface(b.name));

    const clientList = [];
    for (const [id, c] of this.clients.entries()) {
      clientList.push({
        id,
        remoteAddress: c.remoteAddress,
        remotePort: c.remotePort,
        connectedAt: c.connectedAt,
        authenticated: c.authenticated,
        user: c.user || 'anonymous',
        currentDir: c.currentDir
      });
    }

    return {
      isRunning: this.isRunning,
      port: this.port,
      rootDir: this.rootDir,
      multiDrive: this.multiDrive,
      drives: this.getSystemDrives(),
      user: this.user,
      anonymous: this.anonymous,
      readOnly: this.readOnly,
      bytesUploaded: this.bytesUploaded,
      bytesDownloaded: this.bytesDownloaded,
      uptimeSeconds: this.startTime ? Math.floor((Date.now() - this.startTime) / 1000) : 0,
      activeClients: clientList,
      ips
    };
  }
}

module.exports = FtpServer;
