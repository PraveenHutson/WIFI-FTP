const FtpServer = require('./ftp-server');
const WebServer = require('./web-server');
const os = require('os');
const path = require('path');
const fs = require('fs');

const ftpPort = process.env.FTP_PORT || 2121;
const webPort = process.env.WEB_PORT || 8080;
const sharedDir = path.resolve(__dirname, '..', 'shared');

// Ensure shared directory exists with sample welcome files
if (!fs.existsSync(sharedDir)) {
  fs.mkdirSync(sharedDir, { recursive: true });
}

const sampleReadme = path.join(sharedDir, 'Welcome_to_MatrixWifi-Server.txt');
if (!fs.existsSync(sampleReadme)) {
  fs.writeFileSync(sampleReadme, `Welcome to MatrixWifi-Server!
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

const ftpServer = new FtpServer({
  port: ftpPort,
  multiDrive: true,
  rootDir: process.env.FTP_ROOT || os.homedir(),
  user: 'admin',
  password: 'password123',
  anonymous: true,
  readOnly: false
});

const webServer = new WebServer(ftpServer, {
  port: webPort
});

ftpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Error: Port ${ftpPort} is already in use by another running instance.`);
    console.error(`👉 Close the existing instance, or run on a custom port:`);
    console.error(`   $env:FTP_PORT=2221; node server/index.js\n`);
  } else {
    console.error('FTP Server error:', err.message);
  }
});

async function main() {
  console.log('\n======================================================');
  console.log('   🚀 MatrixWifi-Server - Starting Services...         ');
  console.log('======================================================\n');

  try {
    await ftpServer.start();
    await webServer.start();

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

    console.log(`📡 FTP Server listening on:`);
    ips.forEach(ip => {
      console.log(`   👉 ftp://${ip}:${ftpPort}`);
    });
    console.log(`   (Anonymous login: Enabled | Multi-Drive Mode: All System Drives Accessible)\n`);

    console.log(`🌐 Web Dashboard & Mobile Web Manager listening on:`);
    ips.forEach(ip => {
      console.log(`   👉 http://${ip}:${webPort}`);
    });
    console.log(`\n💡 To connect from Windows File Explorer:`);
    console.log(`   1. Open File Explorer (Win + E)`);
    console.log(`   2. In the top address bar, type: ftp://${primaryIp}:${ftpPort}`);
    console.log(`   3. Press Enter!\n`);

    console.log(`📱 To connect from Mobile:`);
    console.log(`   Scan QR code in Web Dashboard or open: http://${primaryIp}:${webPort}\n`);
    console.log('======================================================\n');
  } catch (err) {
    if (err.code !== 'EADDRINUSE') {
      console.error('Failed to start servers:', err.message);
    }
    process.exit(1);
  }
}

main();
