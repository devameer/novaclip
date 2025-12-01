// Check if electronAPI is available
if (typeof window.electronAPI === 'undefined') {
    console.error('electronAPI is not available. Make sure you are running in Electron.');
}

let playlistData = null;

function formatDuration(seconds) {
    if (!seconds) return '0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
}

function formatDurationFull(seconds) {
    if (!seconds) return '0:00';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${minutes}:${String(secs).padStart(2, '0')}`;
}

async function analyzePlaylist() {
    const url = document.getElementById('playlistUrl').value.trim();
    if (!url) {
        alert('Please enter a playlist URL');
        return;
    }

    // Show loading
    document.getElementById('loadingIndicator').classList.remove('hidden');
    document.getElementById('statsSection').classList.add('hidden');
    document.getElementById('exportSection').classList.add('hidden');
    document.getElementById('videoListSection').classList.add('hidden');

    try {
        const data = await window.electronAPI.playlist.analyze(url);
        playlistData = data;

        // Update stats
        document.getElementById('playlistTitle').textContent = data.playlist?.title || 'Untitled Playlist';
        document.getElementById('videoCount').textContent = data.videos?.length || 0;
        
        const totalDuration = data.videos?.reduce((sum, v) => sum + (v.duration || 0), 0) || 0;
        const avgDuration = data.videos?.length > 0 ? Math.round(totalDuration / data.videos.length) : 0;
        
        document.getElementById('totalDuration').textContent = formatDuration(totalDuration);
        document.getElementById('avgDuration').textContent = formatDuration(avgDuration);
        document.getElementById('channelName').textContent = data.playlist?.channel || '-';

        // Render video list
        renderVideoList(data.videos || []);

        // Show sections
        document.getElementById('loadingIndicator').classList.add('hidden');
        document.getElementById('statsSection').classList.remove('hidden');
        document.getElementById('exportSection').classList.remove('hidden');
        document.getElementById('videoListSection').classList.remove('hidden');
    } catch (err) {
        console.error(err);
        document.getElementById('loadingIndicator').classList.add('hidden');
        alert('Failed to analyze playlist: ' + err.message);
    }
}

function renderVideoList(videos) {
    const container = document.getElementById('videoList');
    const count = document.getElementById('videoListCount');
    count.textContent = videos.length;

    if (videos.length === 0) {
        container.innerHTML = '<div class="empty-state">No videos found</div>';
        return;
    }

    container.innerHTML = videos.map((video, index) => {
        const thumbnail = video.thumbnail || '';
        const title = video.title || 'Untitled';
        const channel = video.channel || 'Unknown';
        const duration = formatDurationFull(video.duration || 0);
        const url = video.url || '';

        return `
            <div class="video-item">
                <img src="${thumbnail}" alt="${title}" class="video-thumbnail" onerror="this.style.display='none'">
                <div class="video-details">
                    <div class="video-title">${index + 1}. ${escapeHtml(title)}</div>
                    <div class="video-meta">
                        <span>📺 ${escapeHtml(channel)}</span>
                        <span>⏱️ ${duration}</span>
                        ${video.duration ? `<span>📊 ${video.duration}s</span>` : ''}
                    </div>
                    ${url ? `<a href="${url}" target="_blank" style="color: #4ade80; font-size: 0.85rem; margin-top: 0.5rem; display: inline-block;">🔗 Open Video</a>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getSelectedFields() {
    const fields = {};
    document.querySelectorAll('.checkbox-item input[type="checkbox"]').forEach(checkbox => {
        const fieldName = checkbox.id.replace('export_', '');
        fields[fieldName] = checkbox.checked;
    });
    return fields;
}

async function exportPlaylist() {
    if (!playlistData) {
        alert('Please analyze a playlist first');
        return;
    }

    const format = document.getElementById('fileFormat').value;
    const fields = getSelectedFields();

    try {
        const result = await window.electronAPI.playlist.export({
            playlist: playlistData.playlist,
            videos: playlistData.videos,
            format: format,
            fields: fields
        });

        // Create download link
        const blob = new Blob([result.data], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showNotification('Export completed successfully', 'success');
    } catch (err) {
        console.error(err);
        alert('Failed to export: ' + err.message);
    }
}

function selectAllFields() {
    document.querySelectorAll('.checkbox-item input[type="checkbox"]').forEach(checkbox => {
        checkbox.checked = true;
    });
}

function clearAllFields() {
    document.querySelectorAll('.checkbox-item input[type="checkbox"]').forEach(checkbox => {
        checkbox.checked = false;
    });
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

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('analyzeBtn').addEventListener('click', analyzePlaylist);
    document.getElementById('exportBtn').addEventListener('click', exportPlaylist);
    document.getElementById('selectAllBtn').addEventListener('click', selectAllFields);
    document.getElementById('clearAllBtn').addEventListener('click', clearAllFields);

    // Allow Enter key to trigger analyze
    document.getElementById('playlistUrl').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            analyzePlaylist();
        }
    });
});

