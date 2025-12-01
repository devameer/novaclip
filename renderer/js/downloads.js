// Check if electronAPI is available
if (typeof window.electronAPI === 'undefined') {
    console.error('electronAPI is not available. Make sure you are running in Electron.');
}

let allFiles = [];
let allAudios = [];
let currentFilter = 'all';

async function loadFiles() {
    try {
        const data = await window.electronAPI.files.getAll();

        document.getElementById('totalFiles').textContent = data.stats.total_files;
        document.getElementById('totalSize').textContent = data.stats.total_size_formatted;
        document.getElementById('totalFolders').textContent = data.stats.total_folders;
        document.getElementById('totalAudios').textContent = data.stats.total_audios;

        allFiles = data.files;
        allAudios = data.audios || [];
        renderFiles();
    } catch (err) {
        console.error(err);
        showError('Failed to load files: ' + err.message);
    }
}

function renderFiles() {
    const playlists = allFiles.filter(f => f.is_directory);
    const videos = allFiles.filter(f => !f.is_directory);
    const audios = allAudios;

    document.getElementById('playlistCount').textContent = playlists.length;
    document.getElementById('videoCount').textContent = videos.length;
    document.getElementById('audioCount').textContent = audios.length;

    const playlistsContainer = document.getElementById('playlistsList');
    const videosContainer = document.getElementById('videosList');
    const audiosContainer = document.getElementById('audiosList');

    // Show/hide sections based on filter
    const playlistsSection = document.getElementById('playlistsSection');
    const videosSection = document.getElementById('videosSection');
    const audiosSection = document.getElementById('audiosSection');

    if (currentFilter === 'playlists') {
        playlistsSection.style.display = 'block';
        videosSection.style.display = 'none';
        audiosSection.style.display = 'none';
    } else if (currentFilter === 'videos') {
        playlistsSection.style.display = 'none';
        videosSection.style.display = 'block';
        audiosSection.style.display = 'none';
    } else if (currentFilter === 'audios') {
        playlistsSection.style.display = 'none';
        videosSection.style.display = 'none';
        audiosSection.style.display = 'block';
    } else {
        playlistsSection.style.display = 'block';
        videosSection.style.display = 'block';
        audiosSection.style.display = 'block';
    }

    // Render playlists
    if (playlists.length === 0) {
        playlistsContainer.innerHTML =
            '<div class="empty-state"><div class="empty-state-icon">📁</div><div>No playlists found</div></div>';
    } else {
        playlistsContainer.innerHTML = playlists.map(file => createFileCard(file)).join('');
    }

    // Render videos
    if (videos.length === 0) {
        videosContainer.innerHTML =
            '<div class="empty-state"><div class="empty-state-icon">🎬</div><div>No single videos found</div></div>';
    } else {
        videosContainer.innerHTML = videos.map(file => createFileCard(file)).join('');
    }

    // Render audios
    if (audios.length === 0) {
        audiosContainer.innerHTML =
            '<div class="empty-state"><div class="empty-state-icon">🎵</div><div>No audio files found</div></div>';
    } else {
        audiosContainer.innerHTML = audios.map(file => createFileCard(file, true)).join('');
    }
}

function createFileCard(file, isAudio = false) {
    const icon = file.is_directory ? '📁' : (isAudio ? '🎵' : '🎬');
    const date = new Date(file.modified * 1000).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });

    const escapedPath = file.path.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const escapedName = file.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    return `
        <div class="file-item">
            <div class="file-header">
                <div class="file-icon">${icon}</div>
                <div class="file-info">
                    <div class="file-name">${escapeHtml(file.name)}</div>
                    <div class="file-meta">
                        <span class="meta-item">📊 ${file.size_formatted}</span>
                        <span class="meta-item">📅 ${date}</span>
                    </div>
                </div>
            </div>
            <div class="file-actions">
                ${file.is_directory ?
                    `<button class="btn btn-primary btn-small" onclick="viewPlaylist('${escapedPath}')">📂 View Content</button>` :
                    isAudio ?
                    `<button class="btn btn-primary btn-small" onclick="openFileLocation('${escapedPath}')">⬇️ Download</button>` :
                    `<button class="btn btn-primary btn-small" onclick="openVideoModal('${file.url}', '${escapedName}')" style="background: #3b82f6;">👁️ View</button>
                    <button class="btn btn-primary btn-small" onclick="openFileLocation('${escapedPath}')">⬇️ Download</button>`
                }
                <button class="btn btn-danger btn-small" onclick="deleteFile('${escapedPath}', '${escapedName}')">🗑️ Delete</button>
            </div>
        </div>
    `;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showError(message) {
    document.getElementById('playlistsList').innerHTML =
        `<div class="empty-state"><div class="empty-state-icon">⚠️</div><div>${message}</div></div>`;
    document.getElementById('videosList').innerHTML = '';
}

async function deleteFile(path, name) {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) {
        return;
    }

    try {
        await window.electronAPI.files.delete(path);
        loadFiles();
        showNotification('File deleted successfully', 'success');
    } catch (err) {
        console.error(err);
        alert('Failed to delete: ' + err.message);
    }
}

async function cleanupOrphanedFiles() {
    if (!confirm('All files and folders not linked to any active job will be deleted. Do you want to continue?')) {
        return;
    }

    try {
        const result = await window.electronAPI.files.cleanup();
        alert(`Cleanup successful!\nDeleted: ${result.deleted_count} items\nFreed space: ${result.freed_space}`);
        loadFiles();
        showNotification('Cleanup completed successfully', 'success');
    } catch (err) {
        console.error(err);
        alert('Failed to cleanup: ' + err.message);
    }
}

function viewPlaylist(folderPath) {
    // Open folder in file explorer
    if (window.electronAPI && window.electronAPI.files) {
        window.electronAPI.files.openFolder(folderPath);
    }
}

function openFileLocation(filePath) {
    // Open file location in explorer
    if (window.electronAPI && window.electronAPI.files) {
        window.electronAPI.files.openFolder(filePath);
    }
}

function openVideoModal(videoUrl, videoName) {
    const modal = document.getElementById('videoModal');
    const video = document.getElementById('modalVideo');
    const source = document.getElementById('modalVideoSource');
    const title = document.getElementById('modalTitle');

    title.textContent = videoName;
    source.src = videoUrl;
    video.load();
    modal.classList.add('show');

    modal.onclick = function(event) {
        if (event.target === modal) {
            closeVideoModal();
        }
    };
}

function closeVideoModal() {
    const modal = document.getElementById('videoModal');
    const video = document.getElementById('modalVideo');
    video.pause();
    modal.classList.remove('show');
}

function showNotification(message, type = 'info') {
    const alertMsg = document.createElement('div');
    const colors = {
        success: { bg: '#4ade80', color: '#000' },
        error: { bg: '#f87171', color: '#fff' },
        warning: { bg: '#fbbf24', color: '#000' },
        info: { bg: '#60a5fa', color: '#fff' }
    };
    const color = colors[type] || colors.info;
    alertMsg.style.cssText = `position:fixed;top:20px;right:20px;background:${color.bg};color:${color.color};padding:1rem 1.5rem;border-radius:8px;z-index:9999;box-shadow:0 4px 6px rgba(0,0,0,0.3);font-weight:600;`;
    alertMsg.textContent = message;
    document.body.appendChild(alertMsg);
    setTimeout(() => alertMsg.remove(), 3000);
}

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeVideoModal();
    }
});

// Filter tabs
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        renderFiles();
    });
});

document.addEventListener('DOMContentLoaded', () => {
    loadFiles();
});

