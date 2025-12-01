const { BrowserWindow } = require('electron');
const path = require('path');
const jobsAPI = require('./jobs');
const filesAPI = require('./files');
const playlistAPI = require('./playlist');
const configAPI = require('./config');
const { initSettings } = require('./settings');
const urlDetectorAPI = require('./urlDetector');
const bookmarksAPI = require('./bookmarks');
const videoPreviewAPI = require('./videoPreview');

let mainWindow = null;

function setMainWindow(window) {
  mainWindow = window;
}

let settingsAPI = null;

function setupIPC(ipcMain, database, queueManager, downloadWorker) {
  // Initialize settings API
  settingsAPI = initSettings();
  
  // Jobs API
  ipcMain.handle('jobs:getAll', async () => {
    return jobsAPI.getAll(database);
  });
  
  ipcMain.handle('jobs:enqueue', async (event, data) => {
    const result = await jobsAPI.enqueue(database, queueManager, data);
    // Emit update to renderer
    if (mainWindow) {
      mainWindow.webContents.send('job:update', result);
    }
    return result;
  });
  
  ipcMain.handle('jobs:cancel', async (event, jobId) => {
    const result = await jobsAPI.cancel(database, downloadWorker, jobId);
    if (mainWindow && result) {
      mainWindow.webContents.send('job:update', result);
    }
    return result;
  });
  
  ipcMain.handle('jobs:pause', async (event, jobId) => {
    const result = await jobsAPI.pause(database, downloadWorker, jobId);
    if (mainWindow && result) {
      mainWindow.webContents.send('job:update', result);
    }
    return result;
  });
  
  ipcMain.handle('jobs:resume', async (event, jobId) => {
    const result = await jobsAPI.resume(database, queueManager, downloadWorker, jobId);
    if (mainWindow && result) {
      mainWindow.webContents.send('job:update', result);
    }
    return result;
  });
  
  ipcMain.handle('jobs:delete', async (event, jobId) => {
    return jobsAPI.deleteJob(database, jobId);
  });
  
  // Files API
  ipcMain.handle('files:getAll', async () => {
    return filesAPI.getAll();
  });
  
  ipcMain.handle('files:delete', async (event, filePath) => {
    return filesAPI.deleteFile(filePath);
  });
  
  ipcMain.handle('files:cleanup', async () => {
    return filesAPI.cleanup(database);
  });
  
  ipcMain.handle('files:openFolder', async (event, folderPath) => {
    return filesAPI.openFolder(folderPath);
  });
  
  // Playlist API
  ipcMain.handle('playlist:analyze', async (event, url) => {
    return playlistAPI.analyze(url);
  });
  
  ipcMain.handle('playlist:export', async (event, data) => {
    return playlistAPI.export(data);
  });
  
  // Config API
  ipcMain.handle('config:get', async () => {
    return configAPI.get();
  });
  
  ipcMain.handle('config:ffmpegStatus', async () => {
    return configAPI.getFFmpegStatus();
  });
  
  // Settings API
  ipcMain.handle('settings:get', async () => {
    return settingsAPI.getSettings();
  });
  
  ipcMain.handle('settings:update', async (event, updates) => {
    return settingsAPI.updateSettings(updates);
  });
  
  ipcMain.handle('settings:selectDownloadDir', async () => {
    return settingsAPI.selectDownloadDir();
  });
  
  ipcMain.handle('settings:selectPythonPath', async () => {
    return settingsAPI.selectPythonPath();
  });
  
  ipcMain.handle('settings:export', async () => {
    return settingsAPI.exportSettings();
  });
  
  ipcMain.handle('settings:import', async () => {
    return settingsAPI.importSettings();
  });
  
  // URL Detector API
  ipcMain.handle('url:detectType', async (event, url) => {
    return urlDetectorAPI.detectUrlType(url);
  });
  
  // Initialize bookmarks with database
  bookmarksAPI.initBookmarks(database);
  
  // Bookmarks API
  ipcMain.handle('bookmarks:getAll', async () => {
    return bookmarksAPI.getAll();
  });
  
  ipcMain.handle('bookmarks:add', async (event, data) => {
    return bookmarksAPI.add(data);
  });
  
  ipcMain.handle('bookmarks:remove', async (event, bookmarkId) => {
    return bookmarksAPI.remove(bookmarkId);
  });
  
  ipcMain.handle('bookmarks:check', async (event, url) => {
    return bookmarksAPI.check(url);
  });
  
  // Video Preview API
  ipcMain.handle('preview:get', async (event, url) => {
    // First detect type
    const typeResult = await urlDetectorAPI.detectUrlType(url);
    if (typeResult.type === 'playlist') {
      return videoPreviewAPI.getPlaylistPreview(url);
    } else {
      return videoPreviewAPI.getVideoPreview(url);
    }
  });
  
  // Setup job update listener from download worker
  if (downloadWorker) {
    downloadWorker.on('job:update', (job) => {
      if (mainWindow) {
        mainWindow.webContents.send('job:update', job);
      }
    });
    
    downloadWorker.on('job:progress', (data) => {
      if (mainWindow) {
        mainWindow.webContents.send('job:progress', data);
      }
    });
  }
}

module.exports = { setupIPC, setMainWindow };
