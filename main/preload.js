const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Jobs API
  jobs: {
    getAll: () => ipcRenderer.invoke('jobs:getAll'),
    enqueue: (data) => ipcRenderer.invoke('jobs:enqueue', data),
    cancel: (jobId) => ipcRenderer.invoke('jobs:cancel', jobId),
    pause: (jobId) => ipcRenderer.invoke('jobs:pause', jobId),
    resume: (jobId) => ipcRenderer.invoke('jobs:resume', jobId),
    delete: (jobId) => ipcRenderer.invoke('jobs:delete', jobId),
  },
  
  // Files API
  files: {
    getAll: () => ipcRenderer.invoke('files:getAll'),
    delete: (path) => ipcRenderer.invoke('files:delete', path),
    cleanup: () => ipcRenderer.invoke('files:cleanup'),
    openFolder: (path) => ipcRenderer.invoke('files:openFolder', path),
  },
  
  // Playlist API
  playlist: {
    analyze: (url) => ipcRenderer.invoke('playlist:analyze', url),
    export: (data) => ipcRenderer.invoke('playlist:export', data),
  },
  
  // Config API
  config: {
    get: () => ipcRenderer.invoke('config:get'),
    getFFmpegStatus: () => ipcRenderer.invoke('config:ffmpegStatus'),
  },
  
  // Settings API
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (updates) => ipcRenderer.invoke('settings:update', updates),
    selectDownloadDir: () => ipcRenderer.invoke('settings:selectDownloadDir'),
    selectPythonPath: () => ipcRenderer.invoke('settings:selectPythonPath'),
    export: () => ipcRenderer.invoke('settings:export'),
    import: () => ipcRenderer.invoke('settings:import'),
  },
  
  // URL Detector API
  url: {
    detectType: (url) => ipcRenderer.invoke('url:detectType', url),
  },
  
  // Bookmarks API
  bookmarks: {
    getAll: () => ipcRenderer.invoke('bookmarks:getAll'),
    add: (data) => ipcRenderer.invoke('bookmarks:add', data),
    remove: (id) => ipcRenderer.invoke('bookmarks:remove', id),
    check: (url) => ipcRenderer.invoke('bookmarks:check', url),
  },
  
  // Preview API
  preview: {
    get: (url) => ipcRenderer.invoke('preview:get', url),
  },
  
  // Real-time updates (IPC events)
  onJobUpdate: (callback) => {
    ipcRenderer.on('job:update', (event, data) => callback(data));
  },
  
  onJobProgress: (callback) => {
    ipcRenderer.on('job:progress', (event, data) => callback(data));
  },
  
  // Remove listeners
  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel);
  },
  
  // System
  platform: process.platform,
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron
  }
});

