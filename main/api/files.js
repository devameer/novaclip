const fs = require('fs').promises;
const path = require('path');
const { shell } = require('electron');
const { getDownloadDir } = require('../utils/config');

// Format bytes to human readable
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

// Get all files
async function getAll() {
  const downloadDir = getDownloadDir();
  console.log(`[Files API] Reading files from: ${downloadDir}`);
  const files = [];
  const audios = [];
  let totalSize = 0;
  let totalFiles = 0;
  let totalFolders = 0;
  let totalAudios = 0;

  try {
    // Check if directory exists
    try {
      await fs.access(downloadDir);
    } catch (error) {
      console.error(`[Files API] Download directory does not exist: ${downloadDir}`);
      return {
        files: [],
        audios: [],
        stats: {
          total_files: 0,
          total_size: 0,
          total_size_formatted: '0 B',
          total_folders: 0,
          total_audios: 0,
        },
      };
    }

    const entries = await fs.readdir(downloadDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(downloadDir, entry.name);

      // Skip audios folder in main listing (will be processed separately)
      if (entry.isDirectory() && entry.name === 'audios') {
        // Process audios folder
        try {
          const audioEntries = await fs.readdir(fullPath, { withFileTypes: true });
          for (const audioEntry of audioEntries) {
            if (audioEntry.isFile()) {
              const audioPath = path.join(fullPath, audioEntry.name);
              const stats = await fs.stat(audioPath);
              const ext = path.extname(audioEntry.name).toLowerCase();

              if (['.mp3', '.m4a', '.opus', '.ogg'].includes(ext)) {
                totalAudios++;
                totalSize += stats.size;

                audios.push({
                  name: audioEntry.name,
                  path: audioPath,
                  is_directory: false,
                  is_audio: true,
                  size: stats.size,
                  size_formatted: formatBytes(stats.size),
                  modified: stats.mtime.getTime() / 1000,
                  url: `file://${audioPath}`,
                });
              }
            }
          }
        } catch (error) {
          console.error('Error reading audios folder:', error);
        }
        continue;
      }

      if (entry.isDirectory()) {
        totalFolders++;
        const folderFiles = await getFolderFiles(fullPath);
        const folderSize = folderFiles.reduce((sum, f) => sum + f.size, 0);
        totalSize += folderSize;
        totalFiles += folderFiles.length;

        files.push({
          name: entry.name,
          path: fullPath,
          is_directory: true,
          size: folderSize,
          size_formatted: formatBytes(folderSize),
          modified: (await fs.stat(fullPath)).mtime.getTime() / 1000,
          url: `file://${fullPath}`,
        });
      } else if (entry.isFile()) {
        const stats = await fs.stat(fullPath);
        const ext = path.extname(entry.name).toLowerCase();

        if (['.mp4', '.mkv', '.webm'].includes(ext)) {
          totalFiles++;
          totalSize += stats.size;

          files.push({
            name: entry.name,
            path: fullPath,
            is_directory: false,
            size: stats.size,
            size_formatted: formatBytes(stats.size),
            modified: stats.mtime.getTime() / 1000,
            url: `file://${fullPath}`,
          });
        }
      }
    }
  } catch (error) {
    console.error('Error reading files:', error);
  }

  return {
    files,
    audios,
    stats: {
      total_files: totalFiles,
      total_size: totalSize,
      total_size_formatted: formatBytes(totalSize),
      total_folders: totalFolders,
      total_audios: totalAudios,
    },
  };
}

// Get files in folder
async function getFolderFiles(folderPath) {
  const files = [];
  try {
    const entries = await fs.readdir(folderPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile()) {
        const fullPath = path.join(folderPath, entry.name);
        const stats = await fs.stat(fullPath);
        files.push({
          name: entry.name,
          path: fullPath,
          size: stats.size,
        });
      }
    }
  } catch (error) {
    console.error('Error reading folder:', error);
  }
  return files;
}

// Delete file or folder
async function deleteFile(filePath) {
  try {
    const stats = await fs.stat(filePath);
    if (stats.isDirectory()) {
      await fs.rmdir(filePath, { recursive: true });
    } else {
      await fs.unlink(filePath);
    }
    return { success: true };
  } catch (error) {
    throw new Error(`Failed to delete: ${error.message}`);
  }
}

// Cleanup orphaned files
async function cleanup(jobsStore) {
  const downloadDir = getDownloadDir();
  const allJobs = jobsStore.getAllJobs();
  
  // Get all filepaths from jobs
  const jobPaths = new Set();
  allJobs.forEach(job => {
    if (job.filepath) {
      jobPaths.add(job.filepath);
      // Also add parent directory for playlists
      if (job.download_type === 'playlist') {
        jobPaths.add(path.dirname(job.filepath));
      }
    }
  });
  
  let deletedCount = 0;
  let freedSpace = 0;
  
  try {
    const entries = await fs.readdir(downloadDir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(downloadDir, entry.name);
      
      // Check if file/folder is referenced by any job
      let isReferenced = false;
      for (const jobPath of jobPaths) {
        if (jobPath === fullPath || jobPath.startsWith(fullPath + path.sep)) {
          isReferenced = true;
          break;
        }
      }
      
      if (!isReferenced) {
        try {
          const stats = await fs.stat(fullPath);
          const size = stats.isDirectory() 
            ? await getFolderSize(fullPath)
            : stats.size;
          
          if (stats.isDirectory()) {
            await fs.rmdir(fullPath, { recursive: true });
          } else {
            await fs.unlink(fullPath);
          }
          
          deletedCount++;
          freedSpace += size;
        } catch (error) {
          console.error(`Error deleting ${fullPath}:`, error);
        }
      }
    }
  } catch (error) {
    console.error('Cleanup error:', error);
  }
  
  return {
    deleted_count: deletedCount,
    freed_space: formatBytes(freedSpace),
  };
}

// Get folder size recursively
async function getFolderSize(folderPath) {
  let size = 0;
  try {
    const entries = await fs.readdir(folderPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(folderPath, entry.name);
      if (entry.isDirectory()) {
        size += await getFolderSize(fullPath);
      } else {
        const stats = await fs.stat(fullPath);
        size += stats.size;
      }
    }
  } catch (error) {
    console.error('Error calculating folder size:', error);
  }
  return size;
}

// Open folder in file explorer
async function openFolder(folderPath) {
  try {
    await shell.openPath(folderPath);
    return { success: true };
  } catch (error) {
    throw new Error(`Failed to open folder: ${error.message}`);
  }
}

module.exports = {
  getAll,
  deleteFile,
  cleanup,
  openFolder,
};

