const { spawn } = require('child_process');
const { getPythonPath, getPythonScriptsDir, clearPythonPathCache } = require('../utils/config');
const path = require('path');

/**
 * Detect if a YouTube URL is a playlist or single video
 */
async function detectUrlType(url) {
  return new Promise((resolve, reject) => {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      resolve({ type: 'unknown', error: 'URL is required' });
      return;
    }

    // Basic URL validation
    if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
      resolve({ type: 'unknown', error: 'Invalid YouTube URL' });
      return;
    }

    let pythonPath;
    try {
      pythonPath = getPythonPath();
    } catch (error) {
      resolve({ type: 'unknown', error: `Python not found: ${error.message}. Please configure Python path in Settings.` });
      return;
    }
    
    const scriptPath = path.join(getPythonScriptsDir(), 'detect_url_type.py');

    console.log('[URL Detector] Python path:', pythonPath);
    console.log('[URL Detector] Script path:', scriptPath);

    // Prepare spawn options
    const spawnOptions = {
      cwd: getPythonScriptsDir(),
      stdio: ['pipe', 'pipe', 'pipe']
    };
    
    // Use shell ONLY for commands (not absolute paths)
    const isAbsolutePath = path.isAbsolute(pythonPath);
    if (process.platform === 'win32' && !isAbsolutePath) {
      spawnOptions.shell = true;
    }
    
    console.log('[URL Detector] Using shell:', !!spawnOptions.shell);

    const pythonProcess = spawn(pythonPath, [scriptPath, url], spawnOptions);

    let stdout = '';
    let stderr = '';

    pythonProcess.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    pythonProcess.on('close', (code) => {
      if (code !== 0) {
        console.error('URL detection error:', stderr);
        resolve({ type: 'unknown', error: stderr || 'Failed to detect URL type' });
        return;
      }

      try {
        const result = JSON.parse(stdout.trim());
        resolve(result);
      } catch (error) {
        console.error('Failed to parse URL detection result:', error);
        resolve({ type: 'unknown', error: 'Failed to parse result' });
      }
    });

    pythonProcess.on('error', (error) => {
      console.error('Python process error:', error);
      if (error && error.code === 'ENOENT') {
        clearPythonPathCache();
        resolve({ type: 'unknown', error: 'Python executable not found. Configure it from Settings → Python Settings (see PYTHON_SETUP.md).' });
        return;
      }
      resolve({ type: 'unknown', error: error.message });
    });
  });
}

module.exports = {
  detectUrlType,
};

