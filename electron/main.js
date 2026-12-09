const { app, BrowserWindow, dialog, shell, Menu, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { startServices, stopServices } = require('../server/index');

let mainWindow = null;
let runningServices = null;
let isQuitting = false;

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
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

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`http://127.0.0.1:${webPort}/`);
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
  } catch (err) {
    dialog.showErrorBox(
      'MatrixWifi-Server&Client Startup Error',
      `Failed to start local services:\n${err?.message || err}`
    );
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0 && runningServices) {
    createWindow(runningServices.webServer.port);
  }
});

app.on('before-quit', async (event) => {
  if (isQuitting) return;
  isQuitting = true;
  if (runningServices) {
    event.preventDefault();
    await stopServices(runningServices);
    runningServices = null;
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
