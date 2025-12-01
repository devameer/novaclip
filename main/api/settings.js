const Store = require('electron-store');
const { dialog } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');

let settingsStore = null;

function initSettings() {
  settingsStore = new Store({
    name: 'settings',
    defaults: {
      downloadDir: null, // null means use default
      pythonPath: null, // null means use auto-detection
      autoStart: true,
      minimizeToTray: true,
      notifications: true,
      theme: 'dark', // 'dark', 'light', or 'auto'
      concurrentDownloads: 4, // Number of concurrent downloads (1-6)
      bandwidthLimit: null, // Bandwidth limit in KB/s (null = unlimited)
    }
  });
  
  return {
    // Get all settings
    getSettings: () => {
      return {
        downloadDir: settingsStore.get('downloadDir'),
        pythonPath: settingsStore.get('pythonPath'),
        autoStart: settingsStore.get('autoStart', true),
        minimizeToTray: settingsStore.get('minimizeToTray', true),
        notifications: settingsStore.get('notifications', true),
        theme: settingsStore.get('theme', 'dark'),
        concurrentDownloads: settingsStore.get('concurrentDownloads', 4),
        bandwidthLimit: settingsStore.get('bandwidthLimit', null),
      };
    },
    
    // Update settings
    updateSettings: (updates) => {
      Object.keys(updates).forEach(key => {
        if (updates[key] !== undefined) {
          settingsStore.set(key, updates[key]);
        }
      });
      return settingsStore.store;
    },
    
    // Select download directory
    selectDownloadDir: async () => {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory'],
        title: 'Select Download Directory'
      });
      
      if (!result.canceled && result.filePaths.length > 0) {
        const selectedPath = result.filePaths[0];
        // Verify directory is writable
        try {
          const testFile = path.join(selectedPath, '.test-write');
          fsSync.writeFileSync(testFile, 'test');
          fsSync.unlinkSync(testFile);
          
          settingsStore.set('downloadDir', selectedPath);
          return { success: true, path: selectedPath };
        } catch (error) {
          return { success: false, error: 'Directory is not writable' };
        }
      }
      
      return { success: false, canceled: true };
    },
    
    // Get download directory (with fallback to default)
    getDownloadDir: () => {
      const customDir = settingsStore.get('downloadDir');
      if (customDir && fsSync.existsSync(customDir)) {
        return customDir;
      }
      // Return null to use default from config
      return null;
    },
    
    // Get Python path (with fallback to auto-detection)
    getPythonPath: () => {
      const customPath = settingsStore.get('pythonPath');
      if (customPath && fsSync.existsSync(customPath)) {
        return customPath;
      }
      // Return null to use auto-detection
      return null;
    },
    
    // Export settings to JSON file
    exportSettings: async () => {
      const result = await dialog.showSaveDialog({
        title: 'Export Settings',
        defaultPath: 'youtube-downloader-settings.json',
        filters: [
          { name: 'JSON Files', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });
      
      if (result.canceled || !result.filePath) {
        return { success: false, canceled: true };
      }
      
      try {
        const settings = settingsStore.store;
        await fs.writeFile(result.filePath, JSON.stringify(settings, null, 2), 'utf8');
        return { success: true, path: result.filePath };
      } catch (error) {
        return { success: false, error: error.message };
      }
    },
    
    // Import settings from JSON file
    importSettings: async () => {
      const result = await dialog.showOpenDialog({
        title: 'Import Settings',
        filters: [
          { name: 'JSON Files', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
      });
      
      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }
      
      try {
        const filePath = result.filePaths[0];
        const fileContent = await fs.readFile(filePath, 'utf8');
        const settings = JSON.parse(fileContent);
        
        // Validate and merge settings
        const validKeys = ['downloadDir', 'pythonPath', 'autoStart', 'minimizeToTray', 'notifications', 'theme', 'concurrentDownloads', 'bandwidthLimit'];
        const updates = {};
        validKeys.forEach(key => {
          if (settings[key] !== undefined) {
            updates[key] = settings[key];
          }
        });
        
        Object.keys(updates).forEach(key => {
          settingsStore.set(key, updates[key]);
        });
        
        return { success: true, imported: Object.keys(updates) };
      } catch (error) {
        return { success: false, error: error.message };
      }
    },
    
    // Select Python executable
    selectPythonPath: async () => {
      const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        title: 'Select Python Executable',
        filters: [
          { name: 'Python Executable', extensions: ['exe'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });
      
      if (!result.canceled && result.filePaths.length > 0) {
        const selectedPath = result.filePaths[0];
        // Verify it's a valid Python executable
        try {
          const { execSync } = require('child_process');
          const version = execSync(`"${selectedPath}" --version`, { 
            encoding: 'utf8', 
            timeout: 3000,
            stdio: ['ignore', 'pipe', 'ignore']
          });
          
          if (version && version.includes('Python')) {
            settingsStore.set('pythonPath', selectedPath);
            // Clear Python path cache in config
            const { clearPythonPathCache } = require('../utils/config');
            clearPythonPathCache();
            return { success: true, path: selectedPath, version: version.trim() };
          } else {
            return { success: false, error: 'Selected file is not a valid Python executable' };
          }
        } catch (error) {
          return { success: false, error: `Failed to verify Python executable: ${error.message}` };
        }
      }
      
      return { success: false, canceled: true };
    }
  };
}

module.exports = { initSettings };

