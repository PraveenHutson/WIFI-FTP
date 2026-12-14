const { app, BrowserWindow, dialog, shell, Menu, Tray, nativeImage, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { startServices, stopServices } = require('../server/index');

let mainWindow = null;
let tray = null;
let trayTimer = null;
let runningServices = null;
let isQuitting = false;
let hasShownTrayHint = false;

function showOrCreateMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
    return;
  }
  if (runningServices) {
    createWindow(runningServices.webServer.port);
  }
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showOrCreateMainWindow();
  });
}

async function startBackendWithFallback() {
  const userData = app.getPath('userData');
  const dataDir = path.join(userData, 'data');
  const sharedDir = path.join(app.getPath('documents'), 'MatrixWifi-Shared');

  const preferredPorts = [8080, 8081, 8082, 8083, 8088, 0];
  let lastErr = null;

  for (const webPort of preferredPorts) {
    try {
      const services = await startServices({ webPort, dataDir, sharedDir });
      return services;
    } catch (err) {
      lastErr = err;
      if (err.code !== 'EADDRINUSE') {
        throw err;
      }
    }
  }
  throw lastErr || new Error('Unable to find an available local web port');
}

function configureMenu() {
  if (process.platform === 'darwin') {
    const template = [
      { role: 'appMenu' },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    Menu.setApplicationMenu(null);
  }
}

function createWindow(webPort) {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  const hasIcon = fs.existsSync(iconPath);

  configureMenu();

  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 380,
    minHeight: 620,
    title: 'MatrixWifi-Server&Client',
    backgroundColor: '#090A0D',
    autoHideMenuBar: true,
    show: true,
    ...(hasIcon ? { icon: iconPath } : {}),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
      if (!hasShownTrayHint && process.platform === 'win32' && typeof tray.displayBalloon === 'function') {
        hasShownTrayHint = true;
        try {
          tray.displayBalloon({
            title: 'MatrixWifi-Server&Client',
            content: 'Running in background. Click the tray icon to reopen or quit.'
          });
        } catch (_) {}
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`http://127.0.0.1:${webPort}/`);
}

function createTrayIcon() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  if (fs.existsSync(iconPath)) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) {
      return img.resize({ width: 16, height: 16 });
    }
  }
  return nativeImage.createEmpty();
}

function updateTrayState() {
  if (!tray || !runningServices) return;
  const ftpStatus = runningServices.ftpServer?.getStatus?.() || {};
  const transfer = runningServices.webServer?.ftpClient?.getStatus?.()?.transfer;
  const isRunning = Boolean(ftpStatus.isRunning);
  const clientCount = Array.isArray(ftpStatus.activeClients) ? ftpStatus.activeClients.length : 0;
  const webUrl = `http://${runningServices.primaryIp || '127.0.0.1'}:${runningServices.webServer?.port || 8080}`;

  let statusLabel = isRunning
    ? `FTP Running (Port ${ftpStatus.port || 2121}) • ${clientCount} client${clientCount === 1 ? '' : 's'}`
    : 'FTP Standby';

  if (transfer && transfer.totalFiles) {
    const pct = transfer.batchTotal > 0
      ? Math.round((transfer.batchLoaded / transfer.batchTotal) * 100)
      : 0;
    statusLabel = `${transfer.direction === 'upload' ? 'Uploading' : 'Downloading'} ${transfer.fileIndex}/${transfer.totalFiles} (${pct}%)`;
  }

  tray.setToolTip(`MatrixWifi-Server&Client — ${statusLabel}`);

  const contextMenu = Menu.buildFromTemplate([
    { label: statusLabel, enabled: false },
    { label: `Web: ${webUrl}`, enabled: false },
    { type: 'separator' },
    {
      label: 'Open Dashboard',
      click: () => showOrCreateMainWindow()
    },
    {
      label: isRunning ? 'Stop FTP Server' : 'Start FTP Server',
      click: async () => {
        try {
          if (runningServices.ftpServer.isRunning) {
            await runningServices.ftpServer.stop();
          } else {
            await runningServices.ftpServer.start();
          }
        } catch (_) {}
        updateTrayState();
      }
    },
    {
      label: 'Open Shared Folder',
      click: () => {
        if (runningServices?.sharedDir) {
          shell.openPath(runningServices.sharedDir);
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Quit MatrixWifi',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function setupTray() {
  if (tray) return;
  tray = new Tray(createTrayIcon());
  tray.on('click', () => showOrCreateMainWindow());
  tray.on('double-click', () => showOrCreateMainWindow());

  const ftpServer = runningServices?.ftpServer;
  if (ftpServer) {
    ['started', 'stopped', 'client:connected', 'client:disconnected'].forEach((evt) => {
      ftpServer.on(evt, updateTrayState);
    });
  }

  updateTrayState();
  trayTimer = setInterval(updateTrayState, 2500);
}

app.whenReady().then(async () => {
  if (!gotTheLock) return;

  try {
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      if (permission === 'media' || permission === 'clipboard-read') return true;
      return true;
    });
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      if (permission === 'media' || permission === 'clipboard-read' || permission === 'mediaKeySystem') {
        return callback(true);
      }
      return callback(false);
    });
  } catch (_) {}

  try {
    runningServices = await startBackendWithFallback();
    createWindow(runningServices.webServer.port);
    setupTray();
  } catch (err) {
    dialog.showErrorBox(
      'MatrixWifi-Server&Client Startup Error',
      `Failed to start local services:\n${err?.message || err}`
    );
    app.quit();
  }
});

app.on('activate', () => {
  showOrCreateMainWindow();
});

app.on('before-quit', async (event) => {
  if (isQuitting && !runningServices) return;
  isQuitting = true;
  if (trayTimer) {
    clearInterval(trayTimer);
    trayTimer = null;
  }
  if (runningServices) {
    event.preventDefault();
    await stopServices(runningServices);
    runningServices = null;
    if (tray) {
      tray.destroy();
      tray = null;
    }
    app.quit();
  }
});

app.on('window-all-closed', () => {
  // Keep running in the tray unless the user explicitly quits from Tray/App menu
  if (!tray && process.platform !== 'darwin') {
    app.quit();
  }
});
