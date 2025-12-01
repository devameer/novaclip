const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, shell, Notification } = require('electron');
const path = require('path');
const windowStateKeeper = require('electron-window-state');
const { initDatabase } = require('./storage/database');
const { migrateToSQLite, needsMigration } = require('./storage/migrate');
const { initQueueManager } = require('./storage/queueManager');
const { initDownloadWorker } = require('./worker/downloadWorker');
const { setupIPC, setMainWindow } = require('./api/ipcHandler');
const { initLogger } = require('./utils/logger');

// Keep a global reference of the window object
let mainWindow = null;
let tray = null;
let isQuitting = false;
let logger = null;

// Initialize storage and queue
let database = null;
let queueManager = null;
let downloadWorker = null;

function createWindow() {
  // Load window state
  const mainWindowState = windowStateKeeper({
    defaultWidth: 1200,
    defaultHeight: 800,
  });

  // Create the browser window
  mainWindow = new BrowserWindow({
    x: mainWindowState.x,
    y: mainWindowState.y,
    width: mainWindowState.width,
    height: mainWindowState.height,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#11151f',
    titleBarStyle: 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      sandbox: false
    },
    icon: path.join(__dirname, '../build/icon.png')
  });

  // Let windowStateKeeper manage the window
  mainWindowState.manage(mainWindow);

  // Load the index.html
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Open DevTools in development
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  // Emitted when the window is closed
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

function createTray() {
  // Create system tray icon
  const iconPath = path.join(__dirname, '../build/icon.png');
  const icon = nativeImage.createFromPath(iconPath);
  
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show App',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
        } else {
          createWindow();
        }
      }
    },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  
  tray.setToolTip('NovaClip');
  tray.setContextMenu(contextMenu);
  
  tray.on('click', () => {
    if (mainWindow) {
      mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
    } else {
      createWindow();
    }
  });
}

// Request notification permission (macOS)
if (process.platform === 'darwin') {
  app.whenReady().then(() => {
    if (Notification.isSupported()) {
      // Permission is automatically granted on macOS
    }
  });
}

// This method will be called when Electron has finished initialization
app.whenReady().then(async () => {
  // Initialize logger
  logger = initLogger();
  logger.info('Application starting...');
  
  // Check if migration is needed
  if (needsMigration()) {
    logger.info('Migration from electron-store to SQLite is needed');
    try {
      const result = await migrateToSQLite();
      logger.info('Migration completed successfully:', result.stats);
    } catch (error) {
      logger.error('Migration failed:', error);
      // Continue anyway with empty database
    }
  }
  
  // Initialize database (SQLite)
  database = initDatabase();
  logger.info('Database initialized');
  
  // Initialize queue manager with database
  queueManager = await initQueueManager(database);
  
  // Initialize settings (must be before download worker to use custom download dir)
  const { initSettings } = require('./api/settings');
  const settingsInstance = initSettings();
  const { setGlobalSettings } = require('./utils/config');
  setGlobalSettings(settingsInstance);
  
  // Initialize download worker
  downloadWorker = await initDownloadWorker(queueManager, database);
  
  // Setup IPC handlers
  setupIPC(ipcMain, database, queueManager, downloadWorker);
  
  // Create window and tray
  createWindow();
  setMainWindow(mainWindow);
  createTray();
  createMenu();
  
  // Initialize auto-updater
  initAutoUpdater();
  
  logger.info('Application initialized successfully');
  
  // Setup job notifications after worker is initialized
  if (downloadWorker) {
    downloadWorker.on('job:update', (job) => {
      if (job.status === 'completed') {
        showNotification(
          'Download Completed',
          job.title || 'Your download has completed successfully',
          'success'
        );
      } else if (job.status === 'failed') {
        showNotification(
          'Download Failed',
          job.error || 'Your download has failed',
          'error'
        );
      }
    });
  }
  
  // macOS specific: re-create window when dock icon is clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // On Windows/Linux, minimize to tray instead of quitting
    if (mainWindow && !isQuitting) {
      mainWindow.hide();
    } else {
      app.quit();
    }
  }
});

// Before quitting, cleanup
app.on('before-quit', async () => {
  isQuitting = true;
  if (downloadWorker) {
    await downloadWorker.stop();
  }
});

// Handle app protocol (for deep links if needed)
app.setAsDefaultProtocolClient('youtube-downloader');

// Setup notifications
function showNotification(title, body, type = 'info') {
  if (!Notification.isSupported()) {
    console.log('Notifications not supported');
    return;
  }

  const notification = new Notification({
    title,
    body,
    icon: path.join(__dirname, '../build/icon.png'),
    silent: false
  });

  notification.show();
}

// Setup menu bar
function createMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New Download',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            if (mainWindow) {
              mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
            }
          }
        },
        {
          label: 'Open Downloads Folder',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const { getDownloadDir } = require('./utils/config');
            const downloadDir = getDownloadDir();
            shell.openPath(downloadDir);
          }
        },
        { type: 'separator' },
        {
          label: 'Exit',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo', label: 'Undo' },
        { role: 'redo', label: 'Redo' },
        { type: 'separator' },
        { role: 'cut', label: 'Cut' },
        { role: 'copy', label: 'Copy' },
        { role: 'paste', label: 'Paste' },
        { role: 'selectAll', label: 'Select All' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload', label: 'Reload' },
        { role: 'forceReload', label: 'Force Reload' },
        { role: 'toggleDevTools', label: 'Toggle Developer Tools' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Actual Size' },
        { role: 'zoomIn', label: 'Zoom In' },
        { role: 'zoomOut', label: 'Zoom Out' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Toggle Fullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize', label: 'Minimize' },
        { role: 'close', label: 'Close' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About',
          click: () => {
            shell.openExternal('https://github.com/your-repo/youtube-downloader');
          }
        }
      ]
    }
  ];

  // macOS specific menu adjustments
  if (process.platform === 'darwin') {
    template.unshift({
      label: app.getName(),
      submenu: [
        { role: 'about', label: 'About ' + app.getName() },
        { type: 'separator' },
        { role: 'services', label: 'Services' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide ' + app.getName() },
        { role: 'hideOthers', label: 'Hide Others' },
        { role: 'unhide', label: 'Show All' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit ' + app.getName() }
      ]
    });

    // Window menu
    template[4].submenu = [
      { role: 'close', label: 'Close' },
      { role: 'minimize', label: 'Minimize' },
      { role: 'zoom', label: 'Zoom' },
      { type: 'separator' },
      { role: 'front', label: 'Bring All to Front' }
    ];
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// Initialize auto-updater
function initAutoUpdater() {
  if (app.isPackaged) {
    const { autoUpdater } = require('electron-updater');
    
    autoUpdater.checkForUpdatesAndNotify().catch(err => {
      logger.error('Auto-updater error:', err);
    });
    
    autoUpdater.on('checking-for-update', () => {
      logger.info('Checking for updates...');
    });
    
    autoUpdater.on('update-available', (info) => {
      logger.info('Update available:', info.version);
      if (mainWindow) {
        showNotification(
          'Update Available',
          `Version ${info.version} is available. Downloading...`,
          'info'
        );
      }
    });
    
    autoUpdater.on('update-not-available', () => {
      logger.info('No updates available');
    });
    
    autoUpdater.on('error', (err) => {
      logger.error('Auto-updater error:', err);
    });
    
    autoUpdater.on('update-downloaded', (info) => {
      logger.info('Update downloaded:', info.version);
      if (mainWindow) {
        showNotification(
          'Update Ready',
          `Version ${info.version} has been downloaded. Restart the app to install.`,
          'success'
        );
      }
      // Auto-restart after 5 seconds
      setTimeout(() => {
        autoUpdater.quitAndInstall(false, true);
      }, 5000);
    });
  } else {
    logger.info('Auto-updater disabled in development mode');
  }
}

// Setup global error handlers
process.on('uncaughtException', (error) => {
  if (logger) {
    logger.error('Uncaught Exception:', error);
  } else {
    console.error('Uncaught Exception:', error);
  }
});

process.on('unhandledRejection', (reason, promise) => {
  if (logger) {
    logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  } else {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  }
});


