const { spawn } = require('child_process');
const path = require('path');
const { getPythonPath, getPythonScriptsDir, clearPythonPathCache } = require('../utils/config');

// Analyze playlist
async function analyze(url) {
  return new Promise((resolve, reject) => {
    let pythonPath;
    try {
      pythonPath = getPythonPath();
    } catch (error) {
      reject(new Error(`Python not found: ${error.message}. Please configure Python path in Settings.`));
      return;
    }
    
    const scriptPath = path.join(getPythonScriptsDir(), 'playlist_info.py');
    
    console.log('[Playlist] Python path:', pythonPath);
    console.log('[Playlist] Script path:', scriptPath);
    
    // Prepare spawn options
    const spawnOptions = { 
      cwd: getPythonScriptsDir()
    };
    
    // Use shell ONLY for commands (not absolute paths)
    // This is needed for 'py', 'python', 'python3' commands on Windows
    const isAbsolutePath = path.isAbsolute(pythonPath);
    if (process.platform === 'win32' && !isAbsolutePath) {
      spawnOptions.shell = true;
    }
    
    console.log('[Playlist] Using shell:', !!spawnOptions.shell);
    
    const python = spawn(pythonPath, [scriptPath, url], spawnOptions);
    
    let stdout = '';
    let stderr = '';
    
    python.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    
    python.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    
    python.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr || `Python script exited with code ${code}`));
        return;
      }
      
      try {
        const result = JSON.parse(stdout);
        resolve(result);
      } catch (error) {
        reject(new Error('Failed to parse playlist data'));
      }
    });
    
    python.on('error', (error) => {
      if (error && error.code === 'ENOENT') {
        clearPythonPathCache();
        reject(new Error('Python executable not found. Install Python 3.x or set the correct path via Settings → Python Settings. See PYTHON_SETUP.md for help.'));
        return;
      }
      reject(new Error(`Failed to start Python: ${error.message}`));
    });
  });
}

// Export playlist data
async function exportPlaylist(data) {
  const { playlist, videos, format, fields } = data;
  
  // This would typically use a library like exceljs for Excel export
  // For now, we'll return JSON or CSV
  
  if (format === 'json') {
    return {
      type: 'json',
      data: JSON.stringify({ playlist, videos }, null, 2),
      filename: `playlist_${Date.now()}.json`,
    };
  }
  
  if (format === 'csv') {
    const headers = Object.keys(fields).filter(k => fields[k]);
    const rows = videos.map(video => {
      return headers.map(header => {
        const value = video[header] || '';
        return `"${String(value).replace(/"/g, '""')}"`;
      });
    });
    
    const csv = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');
    
    return {
      type: 'csv',
      data: csv,
      filename: `playlist_${Date.now()}.csv`,
    };
  }
  
  if (format === 'text') {
    const lines = videos.map((video, index) => {
      const parts = [];
      if (fields.title && video.title) parts.push(video.title);
      if (fields.url && video.url) parts.push(video.url);
      if (fields.channel && video.channel) parts.push(`Channel: ${video.channel}`);
      if (fields.duration && video.duration) parts.push(`Duration: ${formatDuration(video.duration)}`);
      return `${index + 1}. ${parts.join(' | ')}`;
    });
    
    return {
      type: 'text',
      data: lines.join('\n'),
      filename: `playlist_${Date.now()}.txt`,
    };
  }
  
  // For other formats, you'd need additional libraries
  throw new Error(`Export format ${format} not yet implemented`);
}

function formatDuration(seconds) {
  if (!seconds) return '0:00';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

module.exports = {
  analyze,
  export: exportPlaylist,
};

