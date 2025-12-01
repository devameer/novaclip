const { spawn } = require('child_process');
const path = require('path');
const { getPythonPath, getPythonScriptsDir, clearPythonPathCache } = require('../utils/config');

/**
 * Get video preview information (title, thumbnail, duration)
 */
async function getVideoPreview(url) {
  return new Promise((resolve, reject) => {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      resolve({ success: false, error: 'URL is required' });
      return;
    }

    // Basic URL validation
    if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
      resolve({ success: false, error: 'Invalid YouTube URL' });
      return;
    }

    let pythonPath;
    try {
      pythonPath = getPythonPath();
    } catch (error) {
      resolve({ success: false, error: `Python not found: ${error.message}` });
      return;
    }
    
    const scriptPath = path.join(getPythonScriptsDir(), 'video_info.py');

    const spawnOptions = {
      cwd: getPythonScriptsDir(),
      stdio: ['pipe', 'pipe', 'pipe']
    };
    
    const isAbsolutePath = path.isAbsolute(pythonPath);
    if (process.platform === 'win32' && !isAbsolutePath) {
      spawnOptions.shell = true;
    }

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
        console.error('Video preview error:', stderr);
        resolve({ success: false, error: stderr || 'Failed to get video info' });
        return;
      }

      try {
        const result = JSON.parse(stdout.trim());
        if (result.success && result.data) {
          resolve({
            success: true,
            type: 'video',
            data: {
              title: result.data.title || 'Untitled',
              thumbnail: result.data.thumbnail || '',
              duration: result.data.duration || 0,
              uploader: result.data.uploader || '',
            }
          });
        } else {
          resolve({ success: false, error: result.error || 'Failed to get video info' });
        }
      } catch (error) {
        console.error('Failed to parse video preview result:', error);
        resolve({ success: false, error: 'Failed to parse result' });
      }
    });

    pythonProcess.on('error', (error) => {
      console.error('Python process error:', error);
      if (error && error.code === 'ENOENT') {
        clearPythonPathCache();
        resolve({ success: false, error: 'Python executable not found' });
        return;
      }
      resolve({ success: false, error: error.message });
    });
  });
}

/**
 * Get playlist preview information
 */
async function getPlaylistPreview(url) {
  return new Promise((resolve, reject) => {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      resolve({ success: false, error: 'URL is required' });
      return;
    }

    let pythonPath;
    try {
      pythonPath = getPythonPath();
    } catch (error) {
      resolve({ success: false, error: `Python not found: ${error.message}` });
      return;
    }
    
    const scriptPath = path.join(getPythonScriptsDir(), 'playlist_info.py');

    const spawnOptions = {
      cwd: getPythonScriptsDir(),
      stdio: ['pipe', 'pipe', 'pipe']
    };
    
    const isAbsolutePath = path.isAbsolute(pythonPath);
    if (process.platform === 'win32' && !isAbsolutePath) {
      spawnOptions.shell = true;
    }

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
        console.error('Playlist preview error:', stderr);
        resolve({ success: false, error: stderr || 'Failed to get playlist info' });
        return;
      }

      try {
        const result = JSON.parse(stdout.trim());
        if (result.success) {
          resolve({
            success: true,
            type: 'playlist',
            data: {
              title: result.title || 'Untitled Playlist',
              video_count: result.video_count || 0,
              total_duration: result.total_duration || 0,
              uploader: result.uploader || '',
              thumbnail: result.videos && result.videos.length > 0 ? result.videos[0].thumbnail : '',
            }
          });
        } else {
          resolve({ success: false, error: result.error || 'Failed to get playlist info' });
        }
      } catch (error) {
        console.error('Failed to parse playlist preview result:', error);
        resolve({ success: false, error: 'Failed to parse result' });
      }
    });

    pythonProcess.on('error', (error) => {
      console.error('Python process error:', error);
      if (error && error.code === 'ENOENT') {
        clearPythonPathCache();
        resolve({ success: false, error: 'Python executable not found' });
        return;
      }
      resolve({ success: false, error: error.message });
    });
  });
}

module.exports = {
  getVideoPreview,
  getPlaylistPreview,
};

