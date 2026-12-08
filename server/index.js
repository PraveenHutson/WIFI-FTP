const FtpServer = require('./ftp-server');
const WebServer = require('./web-server');
const os = require('os');
const path = require('path');
const fs = require('fs');

function createServices(options = {}) {
  const ftpPort = options.ftpPort ?? process.env.FTP_PORT ?? 2121;
  const webPort = options.webPort ?? process.env.WEB_PORT ?? 8080;
  const sharedDir = options.sharedDir || process.env.MATRIXWIFI_SHARED_DIR || path.resolve(__dirname, '..', 'shared');
  const dataDir = options.dataDir || process.env.MATRIXWIFI_DATA_DIR || undefined;

  // Ensure shared directory exists with sample welcome files when writable
  try {
    if (!fs.existsSync(sharedDir)) {
      fs.mkdirSync(sharedDir, { recursive: true });
    }
    const sampleReadme = path.join(sharedDir, 'Welcome_to_MatrixWifi-Server.txt');
    if (!fs.existsSync(sampleReadme)) {
      fs.writeFileSync(sampleReadme, `Welcome to MatrixWifi-Server&Client!
------------------------------------
You have successfully connected wirelessly across your local Wi-Fi.
You can drag and drop files here to transfer between your mobile phone and Windows laptop.

Features:
- Full RFC 959 FTP / FTPS protocol support
- High-speed passive mode (PASV) data transfers
- Real-time animated transfer monitor & speedometer
- Compatible with Windows File Explorer, FileZilla, Total Commander, and Web Browsers.
`, 'utf8');
    }
  } catch (err) {
    console.warn('Shared directory setup skipped:', err.message);
  }

  const ftpServer = new FtpServer({
    port: ftpPort,
    multiDrive: true,
    rootDir: options.rootDir || process.env.FTP_ROOT || os.homedir(),
    user: 'admin',
    password: 'password123',
    anonymous: true,
    readOnly: false
  });

  const webServer = new WebServer(ftpServer, {
    port: webPort,
    dataDir
  });

  ftpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n❌ Error: Port ${ftpPort} is already in use by another running instance.`);
    } else {
      console.error('FTP Server error:', err.message);
    }
  });

  return { ftpServer, webServer, ftpPort, webPort, sharedDir };
}

async function startServices(options = {}) {
  const services = createServices(options);
  const { webServer, ftpPort } = services;

  // Launch Web Dashboard in Standby mode; user starts/stops the FTP server manually from UI
  await webServer.start();

  console.log('\n======================================================');
  console.log('   🚀 MatrixWifi-Server&Client - Starting Services...  ');
  console.log('======================================================\n');

  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }

  const primaryIp = ips[0] || '127.0.0.1';
  const actualWebPort = webServer.port;

  console.log(`📡 FTP Server status:`);
  console.log(`   👉 Standby (open Web Dashboard and click "Start server" to start ftp://${primaryIp}:${ftpPort})`);
  console.log(`   (Multi-Drive Mode ready | Default port: ${ftpPort})\n`);

  console.log(`🌐 Web Dashboard & Mobile Web Manager listening on:`);
  ips.forEach(ip => {
    console.log(`   👉 http://${ip}:${actualWebPort}`);
  });
  console.log(`\n📱 Open in browser or scan QR code: http://${primaryIp}:${actualWebPort}\n`);
  console.log('======================================================\n');

  return { ...services, webPort: actualWebPort, primaryIp };
}

async function stopServices(services) {
  if (!services) return;
  try { await services.ftpServer?.stop?.(); } catch (_) {}
  try { await services.webServer?.stop?.(); } catch (_) {}
}

if (require.main === module) {
  startServices().catch((err) => {
    if (err.code !== 'EADDRINUSE') {
      console.error('Failed to start servers:', err.message);
    } else {
      console.error(`Port already in use: ${err.message}`);
    }
    process.exit(1);
  });
}

module.exports = { createServices, startServices, stopServices };
