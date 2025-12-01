const path = require('path');
const os = require('os');
const fs = require('fs');

// Get app instance safely (may not be available in all contexts)
let app = null;
try {
  app = require('electron').app;
} catch (e) {
  // app not available (shouldn't happen in main process)
  console.warn('[Config] Electron app not available');
}

// Get app data directory
const appDataPath = process.platform === 'win32'
  ? path.join(os.homedir(), 'AppData', 'Local', 'youtube-downloader')
  : process.platform === 'darwin'
  ? path.join(os.homedir(), 'Library', 'Application Support', 'youtube-downloader')
  : path.join(os.homedir(), '.config', 'youtube-downloader');

// Ensure app data directory exists
if (!fs.existsSync(appDataPath)) {
  fs.mkdirSync(appDataPath, { recursive: true });
}

// Cache Python path to avoid repeated lookups
let cachedPythonPath = null;

// Global settings instance for Python path override
let globalSettingsInstance = null;

function isValidPythonPath(pythonPath) {
  if (!pythonPath) {
    return false;
  }
  if (!path.isAbsolute(pythonPath)) {
    // Commands like "py" / "python" will be resolved by the shell
    return true;
  }
  try {
    const stats = fs.statSync(pythonPath);
    return stats.isFile();
  } catch (error) {
    return false;
  }
}

function setGlobalSettings(settings) {
  globalSettingsInstance = settings;
}

// Check if bundled Python exists
function getBundledPythonPath() {
  if (!app) {
    return null;
  }

  const isDev = !app.isPackaged;
  const platform = process.platform;

  if (isDev) {
    // In development, check platform-specific python folder
    let devPythonPath;

    if (platform === 'win32') {
      devPythonPath = path.join(__dirname, '../../python-win/python.exe');
    } else if (platform === 'darwin') {
      // macOS - check for bundled Python
      devPythonPath = path.join(__dirname, '../../python-mac/bin/python3');
    } else {
      // Linux
      devPythonPath = path.join(__dirname, '../../python-linux/bin/python3');
    }

    if (fs.existsSync(devPythonPath)) {
      try {
        const { execSync } = require('child_process');
        const cmd = platform === 'win32'
          ? `"${devPythonPath}" --version`
          : `"${devPythonPath}" --version`;
        execSync(cmd, { stdio: 'ignore', timeout: 2000, windowsHide: platform === 'win32' });
        console.log(`[Config] Found bundled Python in development: ${devPythonPath}`);
        return devPythonPath;
      } catch (e) {
        // Python exists but doesn't work
        return null;
      }
    }
    return null;
  } else {
    // In production, Python is in resources folder
    let bundledPythonPath;

    if (platform === 'win32') {
      bundledPythonPath = path.join(process.resourcesPath, 'python', 'python.exe');
    } else if (platform === 'darwin') {
      bundledPythonPath = path.join(process.resourcesPath, 'python', 'bin', 'python3');
    } else {
      bundledPythonPath = path.join(process.resourcesPath, 'python', 'bin', 'python3');
    }

    if (fs.existsSync(bundledPythonPath)) {
      try {
        const { execSync } = require('child_process');
        const cmd = platform === 'win32'
          ? `"${bundledPythonPath}" --version`
          : `"${bundledPythonPath}" --version`;
        execSync(cmd, { stdio: 'ignore', timeout: 2000, windowsHide: platform === 'win32' });
        console.log(`[Config] Found bundled Python in production: ${bundledPythonPath}`);
        return bundledPythonPath;
      } catch (e) {
        // Python exists but doesn't work
        return null;
      }
    }
    return null;
  }
}

// Get Python path
function getPythonPath() {
  // Ensure cached path is still valid (user might have removed Python while app is running)
  if (cachedPythonPath !== null) {
    if (isValidPythonPath(cachedPythonPath)) {
      return cachedPythonPath;
    }
    console.warn(`[Config] Cached Python path is no longer valid: ${cachedPythonPath}. Re-running detection.`);
    cachedPythonPath = null;
  }
  
  // Check if custom path is set in settings
  if (globalSettingsInstance) {
    try {
      const customPythonPath = globalSettingsInstance.getPythonPath();
      if (customPythonPath) {
        if (isValidPythonPath(customPythonPath)) {
          cachedPythonPath = customPythonPath;
          return cachedPythonPath;
        }
        console.warn(`[Config] Stored Python path is invalid or missing: ${customPythonPath}`);
      }
    } catch (error) {
      // Ignore errors, fall through to auto-detection
    }
  }
  
  // Check if custom path is set via environment variable
  if (process.env.PYTHON_PATH) {
    if (isValidPythonPath(process.env.PYTHON_PATH)) {
      cachedPythonPath = process.env.PYTHON_PATH;
      return cachedPythonPath;
    }
    console.warn(`[Config] Ignoring invalid PYTHON_PATH: ${process.env.PYTHON_PATH}`);
  }
  
  // Strategy 0: Check for bundled Python (highest priority after custom settings)
  if (process.platform === 'win32') {
    const bundledPath = getBundledPythonPath();
    if (bundledPath) {
      cachedPythonPath = bundledPath;
      return cachedPythonPath;
    }
  }
  
  if (process.platform === 'win32') {
    const { execSync } = require('child_process');
    
    // Strategy 1: Try to find Python using 'where' command (returns absolute paths)
    const pythonCommands = ['python', 'python3'];
    
    for (const cmd of pythonCommands) {
      try {
        // Use 'where' command to find the executable
        const result = execSync(`where ${cmd}`, { 
          encoding: 'utf8', 
          timeout: 3000,
          windowsHide: true
        });
        
        const paths = result.trim().split('\n').filter(p => p.trim());
        if (paths.length > 0) {
          // Use the first found path
          const foundPath = paths[0].trim();
          // Verify it exists and is executable by trying to run it
          if (fs.existsSync(foundPath)) {
            try {
              execSync(`"${foundPath}" --version`, { stdio: 'ignore', timeout: 2000, windowsHide: true });
              console.log(`[Config] Found Python via 'where': ${foundPath}`);
              cachedPythonPath = foundPath;
              return cachedPythonPath;
            } catch (e) {
              // This path doesn't work, try next
              continue;
            }
          }
        }
      } catch (error) {
        // Continue to next command
        continue;
      }
    }
    
    // Strategy 2: Check common installation paths and verify they work
    const username = os.userInfo().username;
    const commonPaths = [
      `C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python313\\python.exe`,
      `C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python312\\python.exe`,
      `C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python311\\python.exe`,
      `C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python310\\python.exe`,
      `C:\\Users\\${username}\\AppData\\Local\\Programs\\Python\\Python39\\python.exe`,
      'C:\\Python313\\python.exe',
      'C:\\Python312\\python.exe',
      'C:\\Python311\\python.exe',
      'C:\\Python310\\python.exe',
      'C:\\Python39\\python.exe',
      'C:\\Program Files\\Python313\\python.exe',
      'C:\\Program Files\\Python312\\python.exe',
      'C:\\Program Files\\Python311\\python.exe',
      'C:\\Program Files\\Python310\\python.exe',
      'C:\\Program Files\\Python39\\python.exe',
    ];
    
    for (const pythonPath of commonPaths) {
      if (fs.existsSync(pythonPath)) {
        // Verify it actually works by running it
        try {
          execSync(`"${pythonPath}" --version`, { stdio: 'ignore', timeout: 2000, windowsHide: true });
          console.log(`[Config] Found Python at common path: ${pythonPath}`);
          cachedPythonPath = pythonPath;
          return cachedPythonPath;
        } catch (e) {
          // This path exists but doesn't work, try next
          continue;
        }
      }
    }
    
    // Strategy 3: Try 'py' launcher as last resort (requires shell)
    try {
      execSync('py --version', { stdio: 'ignore', timeout: 2000, windowsHide: true });
      console.log('[Config] Found Python via py launcher');
      cachedPythonPath = 'py';
      return cachedPythonPath;
    } catch (error) {
      // py not available
    }
    
    // If nothing found, throw error with helpful message
    const errorMsg = 'Python not found. Please install Python or configure Python path in Settings (⚙️ → Python Settings → Browse).';
    console.error(errorMsg);
    throw new Error(errorMsg);
  } else {
    // On Unix-like systems, use 'which' or 'command -v'
    const { execSync } = require('child_process');
    const pythonCommands = ['python3', 'python'];
    
    for (const cmd of pythonCommands) {
      try {
        const result = execSync(`command -v ${cmd}`, { 
          encoding: 'utf8', 
          timeout: 2000,
          stdio: ['ignore', 'pipe', 'ignore']
        });
        const foundPath = result.trim();
        if (foundPath && fs.existsSync(foundPath)) {
          cachedPythonPath = foundPath;
          return cachedPythonPath;
        }
      } catch (error) {
        continue;
      }
    }
    
    // Fallback
    cachedPythonPath = 'python3';
    return cachedPythonPath;
  }
}

// Get Python scripts directory (relative to app root)
function getPythonScriptsDir() {
  if (!app) {
    // Fallback if app is not available
    return path.join(__dirname, '../../python');
  }
  
  const isDev = !app.isPackaged;
  
  if (isDev) {
    // In development, scripts are in python folder
    return path.join(__dirname, '../../python');
  } else {
    // In production, scripts are unpacked from ASAR
    // When using asarUnpack, files are extracted to app.asar.unpacked folder
    // app.getAppPath() returns the path to app.asar, so we go up one level
    const appPath = app.getAppPath();
    // Remove 'app.asar' from path and add 'app.asar.unpacked/python'
    const unpackedPath = appPath.replace(/app\.asar$/, 'app.asar.unpacked');
    return path.join(unpackedPath, 'python');
  }
}


// Get downloads directory (with settings override)
function getDownloadDir() {
  // Try to get custom directory from settings
  if (globalSettingsInstance) {
    try {
      const customDir = globalSettingsInstance.getDownloadDir();
      if (customDir) {
        if (!fs.existsSync(customDir)) {
          fs.mkdirSync(customDir, { recursive: true });
        }
        return customDir;
      }
    } catch (error) {
      console.error('Error getting custom download dir:', error);
    }
  }
  
  // Fallback to default
  const downloadDir = path.join(appDataPath, 'downloads');
  if (!fs.existsSync(downloadDir)) {
    fs.mkdirSync(downloadDir, { recursive: true });
  }
  return downloadDir;
}

// Get cookies file path
function getCookiesPath() {
  return path.join(appDataPath, 'cookies.txt');
}

// Get database path (deprecated - using electron-store now)
function getDatabasePath() {
  return path.join(appDataPath, 'jobs.json');
}

// Quality presets (same as PHP config)
const qualityPresets = [
  { id: 'bestvideo+bestaudio/best', label: 'Best available' },
  { id: 'bv*[height<=1080]+ba/b[height<=1080]', label: '1080p or best <=1080p' },
  { id: 'bv*[height<=720]+ba/b[height<=720]', label: '720p or best <=720p' },
  { id: 'bestaudio', label: 'Audio only (best)' },
  { id: 'bestaudio[ext=m4a]/bestaudio/best', label: 'Audio MP3', format: 'mp3' },
];

// Cookies options
const cookiesOptions = {
  none: {
    label: 'No cookies',
    description: 'Use without authentication',
  },
  cookies_txt: {
    label: 'cookies.txt file',
    description: 'Use Netscape cookies file',
    path: getCookiesPath(),
  },
  browser: {
    label: 'Browser profile',
    description: 'Use --cookies-from-browser (requires shared profile)',
    browser: process.env.COOKIES_BROWSER || 'chrome',
    profile: process.env.COOKIES_BROWSER_PROFILE || null,
  },
};

// Check FFmpeg availability
function checkFFmpeg() {
  const { execSync } = require('child_process');
  try {
    if (process.platform === 'win32') {
      execSync('where ffmpeg', { stdio: 'ignore' });
      return true;
    } else {
      execSync('command -v ffmpeg', { stdio: 'ignore' });
      return true;
    }
  } catch {
    return false;
  }
}

module.exports = {
  appDataPath,
  getPythonPath,
  getPythonScriptsDir,
  getDownloadDir,
  getCookiesPath,
  getDatabasePath,
  qualityPresets,
  cookiesOptions,
  checkFFmpeg,
  maxJobsRetained: 200,
  workerConcurrency: 4, // Increased from 2 to 4 for better performance
  maxConcurrency: 6, // Maximum allowed concurrent downloads
  minConcurrency: 1, // Minimum allowed concurrent downloads
  bandwidthLimit: null, // Default: no limit (in KB/s, null = unlimited)
  setGlobalSettings,
  clearPythonPathCache: () => { cachedPythonPath = null; },
};

