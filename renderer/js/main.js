// Check if electronAPI is available
if (typeof window.electronAPI === 'undefined') {
    console.error('electronAPI is not available. Make sure you are running in Electron.');
    alert('This application must be run in Electron.');
}

const state = {
    jobs: new Map(),
    qualityPresets: [],
    cookiesOptions: {},
    activeTab: 'download',
    searchQuery: '',
    statusFilter: 'all',
    typeFilter: 'all',
    sortBy: 'date-desc',
    selectedJobId: null,
    selectedJobIds: new Set(),
};

// Store selected video IDs for playlist downloads
let selectedVideoIds = new Set();
let playlistVideosData = null;

// Tab switching
function switchTab(tabName) {
    state.activeTab = tabName;
    
    // Update nav items
    document.querySelectorAll('.tab-nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.tab === tabName) {
            item.classList.add('active');
        }
    });

    // Update tab content
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    const tabElement = document.getElementById(tabName + 'Tab');
    if (tabElement) {
        tabElement.classList.add('active');
    }

    // Render jobs if switching to jobs tab
    if (tabName === 'jobs') {
        renderJobsDetailed();
    }
    
    // Render dashboard if switching to dashboard tab
    if (tabName === 'dashboard') {
        renderDashboard();
    }
    
    // Render history if switching to history tab
    if (tabName === 'history') {
        renderHistory();
    }
    
    // Render bookmarks if switching to bookmarks tab
    if (tabName === 'bookmarks') {
        loadBookmarks();
    }
}

// Initialize tab listeners
document.addEventListener('DOMContentLoaded', () => {
    // Set current year
    document.getElementById('currentYear').textContent = new Date().getFullYear();
    
    // Tab navigation
    document.querySelectorAll('.tab-nav-item').forEach(item => {
        item.addEventListener('click', () => {
            const tab = item.dataset.tab;
            if (tab) switchTab(tab);
        });
    });
    
    // Page navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const page = item.dataset.page;
            if (page === 'downloads') {
                // Load downloads page
                window.location.href = 'pages/downloads.html';
            } else if (page === 'playlist-info') {
                // Load playlist info page
                window.location.href = 'pages/playlist-info.html';
            } else if (page === 'settings') {
                // Load settings page
                window.location.href = 'pages/settings.html';
            }
        });
    });
    
    // Open downloads button
    const openDownloadsBtn = document.getElementById('openDownloadsBtn');
    if (openDownloadsBtn) {
        openDownloadsBtn.addEventListener('click', () => {
            window.location.href = 'pages/downloads.html';
        });
    }
});

function setFormStatus(type, message) {
    const status = document.getElementById('formStatus');
    if (!status) return;
    status.textContent = message;
    status.className = 'alert ' + (type === 'success' ? 'alert-success' : 'alert-error');
    status.style.display = 'block';
    if (type === 'success') {
        setTimeout(() => {
            status.style.display = 'none';
        }, 4000);
    }
}

function clearFormStatus() {
    const status = document.getElementById('formStatus');
    if (status) status.style.display = 'none';
}

// Store detected download type
let detectedDownloadType = 'single';

// Video Selection Functions - Define early for hoisting
async function openVideoSelectionModal() {
    const modal = document.getElementById('videoSelectionModal');
    const urlInput = document.getElementById('urlInput');
    
    if (!modal) {
        console.error('Video selection modal not found!');
        showNotification('Modal not found. Please refresh the page.', 'error');
        return;
    }
    
    if (!urlInput || !urlInput.value.trim()) {
        showNotification('Please enter a playlist URL first', 'warning');
        return;
    }
    
    const url = normalizeYouTubeUrl(urlInput.value.trim());
    
    // Show loading state
    const videoList = document.getElementById('videoSelectionList');
    if (videoList) {
        videoList.innerHTML = `
            <div style="padding: 2rem; text-align: center; color: rgba(255,255,255,0.6);">
                <div style="display: inline-block; width: 20px; height: 20px; border: 2px solid rgba(74, 222, 128, 0.3); border-top-color: #4ade80; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 0.5rem;"></div>
                <div>Loading playlist videos...</div>
            </div>
        `;
    }
    
    // Show modal
    modal.style.display = 'flex';
    modal.classList.add('show');
    
    try {
        // Get playlist videos
        const playlistData = await window.electronAPI.playlist.analyze(url);
        playlistVideosData = playlistData;
        
        // Select all videos by default
        if (playlistData.videos && playlistData.videos.length > 0) {
            selectedVideoIds.clear();
            playlistData.videos.forEach(video => {
                selectedVideoIds.add(video.id);
            });
        }
        
        renderVideoSelectionList();
        updateModalSelectionCount();
    } catch (err) {
        console.error('Failed to load playlist videos:', err);
        if (videoList) {
            videoList.innerHTML = `
                <div style="padding: 2rem; text-align: center; color: #f87171;">
                    Failed to load playlist videos: ${escapeHtml(err.message || 'Unknown error')}
                </div>
            `;
        }
    }
}

function updateUIForDownloadType(type) {
    const playlistOptionsGroup = document.getElementById('playlistOptionsGroup');
    if (!playlistOptionsGroup) return;

    detectedDownloadType = type || 'single';

    if (type === 'playlist') {
        playlistOptionsGroup.style.display = 'block';
    } else {
        playlistOptionsGroup.style.display = 'none';
        // Clear selected videos when switching to single video
        selectedVideoIds.clear();
        updateSelectedVideosInfo();
    }
}

// Cookies functions removed - no longer needed

function upsertJob(job) {
    state.jobs.set(job.id, job);
    updateJobsBadge();
    if (state.activeTab === 'jobs') {
        renderJobsDetailed();
    }
    if (state.activeTab === 'dashboard') {
        renderDashboard();
    }
    if (state.activeTab === 'history') {
        renderHistory();
    }
}

function updateJobsBadge() {
    const badge = document.getElementById('jobsBadge');
    if (!badge) return;
    
    const activeJobs = Array.from(state.jobs.values()).filter(job => 
        ['pending', 'running', 'processing', 'paused'].includes(job.status)
    );
    
    if (activeJobs.length > 0) {
        badge.textContent = activeJobs.length;
        badge.style.display = 'inline-block';
        
        // Add status class
        badge.className = 'badge';
        const hasRunning = activeJobs.some(j => j.status === 'running' || j.status === 'processing');
        const hasPaused = activeJobs.some(j => j.status === 'paused');
        
        if (hasRunning) {
            badge.classList.add('running');
        } else if (hasPaused) {
            badge.classList.add('paused');
        } else {
            badge.classList.add('pending');
        }
    } else {
        badge.style.display = 'none';
    }
}

function renderJobsDetailed() {
    const container = document.getElementById('jobsListDetailed');
    const empty = document.getElementById('jobsEmptyDetailed');
    if (!container || !empty) return;

    // Filter and sort jobs
    let jobs = Array.from(state.jobs.values());
    
    // Apply search filter
    if (state.searchQuery) {
        const query = state.searchQuery.toLowerCase();
        jobs = jobs.filter(job => 
            (job.title && job.title.toLowerCase().includes(query)) ||
            (job.url && job.url.toLowerCase().includes(query))
        );
    }
    
    // Apply status filter
    if (state.statusFilter !== 'all') {
        jobs = jobs.filter(job => job.status === state.statusFilter);
    }
    
    // Apply type filter
    if (state.typeFilter !== 'all') {
        jobs = jobs.filter(job => job.download_type === state.typeFilter);
    }
    
    // Apply sorting
    jobs.sort((a, b) => {
        switch (state.sortBy) {
            case 'date-asc':
                return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
            case 'title-asc':
                return (a.title || '').localeCompare(b.title || '');
            case 'title-desc':
                return (b.title || '').localeCompare(a.title || '');
            case 'date-desc':
            default:
                return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
    });

    if (jobs.length === 0) {
        container.innerHTML = '';
        empty.style.display = 'block';
        empty.textContent = state.jobs.size === 0 
            ? 'No active jobs. Submit a download to get started.'
            : 'No jobs match your filters.';
        return;
    }

    empty.style.display = 'none';

    const fragments = document.createDocumentFragment();
    jobs.forEach(job => {
        const card = document.createElement('div');
        card.className = 'job-card';
        if (state.selectedJobId === job.id) {
            card.classList.add('selected');
        }
        if (state.selectedJobIds.has(job.id)) {
            card.classList.add('batch-selected');
        }
        card.dataset.jobId = job.id;
        
        // Add checkbox for batch selection
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'job-checkbox';
        checkbox.checked = state.selectedJobIds.has(job.id);
        checkbox.addEventListener('change', (e) => {
            if (e.target.checked) {
                state.selectedJobIds.add(job.id);
            } else {
                state.selectedJobIds.delete(job.id);
            }
            updateBatchButtons();
            renderJobsDetailed();
        });
        
        // Add click handler for card selection
        card.addEventListener('click', (e) => {
            if (e.target.type !== 'checkbox' && !e.target.closest('button') && !e.target.closest('a')) {
                if (e.ctrlKey || e.metaKey) {
                    // Multi-select
                    if (state.selectedJobIds.has(job.id)) {
                        state.selectedJobIds.delete(job.id);
                    } else {
                        state.selectedJobIds.add(job.id);
                    }
                } else {
                    // Single select
                    state.selectedJobIds.clear();
                    state.selectedJobIds.add(job.id);
                }
                updateBatchButtons();
                renderJobsDetailed();
            }
        });

        // Header
        const header = document.createElement('div');
        header.className = 'job-card-header';
        header.insertBefore(checkbox, header.firstChild);

        const titleDiv = document.createElement('div');
        titleDiv.style.flex = '1';

        const title = document.createElement('div');
        title.className = 'job-card-title';
        // Show title if available, otherwise show URL as fallback
        title.textContent = job.title || job.url || 'Loading...';
        titleDiv.appendChild(title);

        const url = document.createElement('div');
        url.className = 'job-card-url';
        url.textContent = job.url;
        titleDiv.appendChild(url);

        const status = document.createElement('span');
        status.className = 'status';
        // Show 'CANCELLED' instead of 'FAILED' for cancelled jobs
        let statusText = job.status || 'unknown';
        if (statusText === 'cancelled') {
            statusText = 'cancelled';
        }
        status.textContent = statusText.toUpperCase();
        status.dataset.status = job.status || 'unknown';

        header.appendChild(titleDiv);
        header.appendChild(status);
        card.appendChild(header);

        // Progress bar
        const progressOuter = document.createElement('div');
        progressOuter.className = 'progress-outer';
        const progressInner = document.createElement('div');
        progressInner.className = 'progress-inner';
        const percent = typeof job.progress === 'number' ? Math.max(0, Math.min(100, job.progress)) : 0;
        progressInner.style.width = percent + '%';
        progressOuter.appendChild(progressInner);
        card.appendChild(progressOuter);

        // Details
        const details = document.createElement('div');
        details.className = 'job-details';

        if (job.download_type === 'playlist') {
            details.appendChild(detailChip('Type', 'Playlist'));
        }
        details.appendChild(detailChip('Quality', job.quality));
        if (percent) {
            details.appendChild(detailChip('Progress', percent.toFixed(1) + '%'));
        }
        if (job.speed) {
            details.appendChild(detailChip('Speed', job.speed));
        }
        if (job.eta) {
            details.appendChild(detailChip('ETA', job.eta));
        }
        // Only show error if it's not a cancelled job
        if (job.error && job.status !== 'cancelled') {
            details.appendChild(detailChip('Error', job.error, true));
        }
        card.appendChild(details);

        // Actions
        const actions = document.createElement('div');
        actions.className = 'job-actions';

        if (job.output_url && job.status === 'completed') {
            const link = document.createElement('a');
            link.href = job.output_url;
            if (job.download_type === 'playlist') {
                link.textContent = '📁 Open Folder';
            } else {
                link.textContent = '⬇️ Download';
            }
            link.addEventListener('click', (e) => {
                e.preventDefault();
                if (window.electronAPI && window.electronAPI.files) {
                    window.electronAPI.files.openFolder(job.filepath || job.output_url);
                } else {
                    window.open(job.output_url, '_blank');
                }
            });
            actions.appendChild(link);
        }

            // Show retry button only for failed jobs (not cancelled)
            if (job.status === 'failed') {
                const retryBtn = document.createElement('button');
                retryBtn.type = 'button';
                retryBtn.textContent = '🔄 Retry';
                retryBtn.addEventListener('click', () => enqueueJob(job.url, job.quality, job.download_type || 'single', 'yes'));
                actions.appendChild(retryBtn);
            }

        // Actions for running/processing/pending jobs
        if (job.status === 'running' || job.status === 'processing') {
            // Pause button for active downloads
            const pauseBtn = document.createElement('button');
            pauseBtn.type = 'button';
            pauseBtn.textContent = '⏸ Pause';
            pauseBtn.style.background = 'rgba(251, 191, 36, 0.25)';
            pauseBtn.style.color = '#fbbf24';
            pauseBtn.style.marginRight = '0.5rem';
            pauseBtn.addEventListener('click', () => {
                pauseJob(job.id);
            });
            actions.appendChild(pauseBtn);
            
            // Cancel button
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.textContent = '❌ Cancel';
            cancelBtn.style.background = 'rgba(248, 113, 113, 0.25)';
            cancelBtn.style.color = '#f87171';
            cancelBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to cancel this download? This cannot be undone.')) {
                    cancelJob(job.id);
                }
            });
            actions.appendChild(cancelBtn);
        } else if (job.status === 'pending') {
            // For pending jobs, only show cancel
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.textContent = '❌ Cancel';
            cancelBtn.style.background = 'rgba(248, 113, 113, 0.25)';
            cancelBtn.style.color = '#f87171';
            cancelBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to cancel this download? This cannot be undone.')) {
                    cancelJob(job.id);
                }
            });
            actions.appendChild(cancelBtn);
        }

        // Resume button for paused jobs
        if (job.status === 'paused') {
            const resumeBtn = document.createElement('button');
            resumeBtn.type = 'button';
            resumeBtn.textContent = '▶ Resume';
            resumeBtn.style.background = 'rgba(74, 222, 128, 0.25)';
            resumeBtn.style.color = '#4ade80';
            resumeBtn.style.marginRight = '0.5rem';
            resumeBtn.addEventListener('click', () => {
                resumeJob(job.id);
            });
            actions.appendChild(resumeBtn);
            
            // Cancel button for paused jobs
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.textContent = '❌ Cancel';
            cancelBtn.style.background = 'rgba(248, 113, 113, 0.25)';
            cancelBtn.style.color = '#f87171';
            cancelBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to cancel this download? This cannot be undone.')) {
                    cancelJob(job.id);
                }
            });
            actions.appendChild(cancelBtn);
        }

        if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.textContent = '🗑️ Delete';
            deleteBtn.style.background = 'rgba(148, 163, 184, 0.25)';
            deleteBtn.style.color = '#94a3b8';
            deleteBtn.addEventListener('click', () => deleteJob(job.id));
            actions.appendChild(deleteBtn);
        }

        if (actions.children.length > 0) {
            card.appendChild(actions);
        }

        fragments.appendChild(card);
    });

    container.innerHTML = '';
    container.appendChild(fragments);
    
    // Update batch buttons after rendering
    updateBatchButtons();
}

function detailChip(label, value, isError = false) {
    const span = document.createElement('span');
    span.textContent = label + ': ' + value;
    if (isError) {
        span.style.color = '#f87171';
    }
    return span;
}

async function cancelJob(jobId) {
    if (!confirm('Are you sure you want to cancel this download? This action cannot be undone.')) {
        return;
    }
    
    try {
        const result = await window.electronAPI.jobs.cancel(jobId);
        if (result && result.job) {
            upsertJob(result.job);
        }
        showNotification('❌ Download cancelled', 'info');
    } catch (err) {
        console.error('Cancel error:', err);
        alert('Failed to cancel job: ' + err.message);
    }
}

async function pauseJob(jobId) {
    try {
        const result = await window.electronAPI.jobs.pause(jobId);
        if (result && result.job) {
            upsertJob(result.job);
        }
        showNotification('⏸ Job paused successfully', 'warning');
    } catch (err) {
        console.error('Pause error:', err);
        alert('Failed to pause job: ' + err.message);
    }
}

async function resumeJob(jobId) {
    try {
        const result = await window.electronAPI.jobs.resume(jobId);
        if (result && result.job) {
            upsertJob(result.job);
        }
        showNotification('▶ Job resumed successfully', 'success');
    } catch (err) {
        console.error('Resume error:', err);
        alert('Failed to resume job: ' + err.message);
    }
}

async function enqueueJob(url, quality, downloadType, playlistNumbering) {
    const submit = document.getElementById('submitButton');
    if (submit) submit.disabled = true;
    clearFormStatus();

    try {
        // Get title from preview data if available
        let title = null;
        if (currentPreviewData && currentPreviewData.success) {
            title = currentPreviewData.data.title || null;
        }
        
        // Get selected video IDs if playlist
        let selectedVideoIdsArray = null;
        if (downloadType === 'playlist' && selectedVideoIds.size > 0) {
            // Only pass selected videos if not all are selected
            if (playlistVideosData && playlistVideosData.videos) {
                const totalVideos = playlistVideosData.videos.length;
                if (selectedVideoIds.size < totalVideos) {
                    selectedVideoIdsArray = Array.from(selectedVideoIds);
                }
            }
        }
        
        const result = await window.electronAPI.jobs.enqueue({
            url,
            quality,
            cookies_mode: 'none',
            cookies_profile: null,
            download_type: downloadType,
            playlist_numbering: playlistNumbering,
            title: title, // Pass title if available
            selected_video_ids: selectedVideoIdsArray, // Pass selected video IDs if any
        });
        
        if (result && result.job) {
            upsertJob(result.job);
        }
            setFormStatus('success', 'Job queued successfully.');
            const form = document.getElementById('jobForm');
            if (form) {
                form.reset();
            }
            // Clear preview data after job is created
            currentPreviewData = null;
            // Reset submit button state
            if (submit) {
                submit.textContent = 'Add to queue';
                submit.style.opacity = '1';
                submit.style.cursor = 'pointer';
            }
            // Hide preview card
            const previewCard = document.getElementById('urlPreviewCard');
            if (previewCard) {
                previewCard.style.display = 'none';
            }
    } catch (err) {
        console.error(err);
        setFormStatus('error', err.message || 'Unknown error while enqueuing job.');
    } finally {
        if (submit) submit.disabled = false;
    }
}

async function deleteJob(jobId) {
    if (!confirm('Are you sure you want to delete this job?')) {
        return;
    }

    try {
        await window.electronAPI.jobs.delete(jobId);
        state.jobs.delete(jobId);
        updateJobsBadge();
        if (state.activeTab === 'jobs') {
            renderJobsDetailed();
        }
    } catch (err) {
        console.error(err);
        alert('Failed to delete job: ' + err.message);
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Extract video ID from YouTube URL and convert to standard format
 * Supports:
 * - https://youtu.be/VIDEO_ID?list=...
 * - https://www.youtube.com/watch?v=VIDEO_ID&list=...
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * Returns: https://www.youtube.com/watch?v=VIDEO_ID
 */
function normalizeYouTubeUrl(url) {
    if (!url || typeof url !== 'string') return url;
    
    url = url.trim();
    
    // Extract video ID from youtu.be links
    const youtuBeMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
    if (youtuBeMatch) {
        return `https://www.youtube.com/watch?v=${youtuBeMatch[1]}`;
    }
    
    // Extract video ID from youtube.com/watch links
    const youtubeMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (youtubeMatch) {
        return `https://www.youtube.com/watch?v=${youtubeMatch[1]}`;
    }
    
    // Extract video ID from youtube.com/embed links
    const embedMatch = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/);
    if (embedMatch) {
        return `https://www.youtube.com/watch?v=${embedMatch[1]}`;
    }
    
    // Extract video ID from youtube.com/v/ links
    const vMatch = url.match(/youtube\.com\/v\/([a-zA-Z0-9_-]{11})/);
    if (vMatch) {
        return `https://www.youtube.com/watch?v=${vMatch[1]}`;
    }
    
    // If no match, return original URL
    return url;
}

function renderQualityOptions() {
    const container = document.getElementById('qualityOptions');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (!state.qualityPresets || state.qualityPresets.length === 0) {
        container.innerHTML = '<div style="color: rgba(255,255,255,0.5); padding: 1rem; text-align: center;">Loading quality options...</div>';
        return;
    }
    
    state.qualityPresets.forEach((preset, index) => {
        const option = document.createElement('div');
        option.className = 'quality-option';
        option.dataset.quality = preset.id;
        
        // Determine badge type based on preset label
        let badgeType = '';
        let badgeText = '';
        const labelLower = preset.label.toLowerCase();
        if (labelLower.includes('best') || labelLower.includes('highest')) {
            badgeType = 'best';
            badgeText = 'BEST';
        } else if (labelLower.includes('1080') || labelLower.includes('720') || labelLower.includes('hd')) {
            badgeType = 'hd';
            badgeText = 'HD';
        } else if (labelLower.includes('480') || labelLower.includes('360') || labelLower.includes('sd')) {
            badgeType = 'sd';
            badgeText = 'SD';
        } else if (labelLower.includes('audio') || labelLower.includes('mp3')) {
            badgeType = 'audio';
            badgeText = 'AUDIO';
        }
        
        // Select first option by default
        if (index === 0) {
            option.classList.add('selected');
        }
        
        // Create radio input
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'quality';
        radio.value = preset.id;
        radio.id = `quality_${preset.id}`;
        if (index === 0) {
            radio.checked = true;
        }
        
        // Create content div
        const content = document.createElement('div');
        content.className = 'quality-option-content';
        
        const title = document.createElement('div');
        title.className = 'quality-option-title';
        title.textContent = preset.label;
        content.appendChild(title);
        
        if (badgeText) {
            const badge = document.createElement('span');
            badge.className = `quality-badge ${badgeType}`;
            badge.textContent = badgeText;
            content.appendChild(badge);
        }
        
        option.appendChild(radio);
        option.appendChild(content);
        
        option.addEventListener('click', (e) => {
            if (e.target.type !== 'radio') {
                radio.checked = true;
                updateQualitySelection();
            } else {
                updateQualitySelection();
            }
        });
        
        radio.addEventListener('change', () => {
            updateQualitySelection();
        });
        
        container.appendChild(option);
    });
}

function updateQualitySelection() {
    const selectedRadio = document.querySelector('input[name="quality"]:checked');
    if (!selectedRadio) return;
    
    // Update visual selection
    document.querySelectorAll('.quality-option').forEach(opt => {
        opt.classList.remove('selected');
    });
    
    const selectedOption = selectedRadio.closest('.quality-option');
    if (selectedOption) {
        selectedOption.classList.add('selected');
    }
}

function getSelectedQuality() {
    const selectedRadio = document.querySelector('input[name="quality"]:checked');
    return selectedRadio ? selectedRadio.value : (state.qualityPresets[0]?.id || 'bestvideo+bestaudio/best');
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

async function bootstrap() {
    try {
        const data = await window.electronAPI.jobs.getAll();
        state.qualityPresets = data.quality_presets || [];
        state.cookiesOptions = data.cookies_options || {};

        // Populate quality options
        renderQualityOptions();

        // Cookies select removed - no longer needed

        if (Array.isArray(data.jobs)) {
            data.jobs.forEach(upsertJob);
        }

        if (data.ffmpeg_available === false) {
            const warning = document.getElementById('ffmpegWarning');
            if (warning) warning.style.display = 'block';
        }
        
        // Setup IPC listeners for real-time updates
        setupIPCListeners();
    } catch (err) {
        console.error(err);
        setFormStatus('error', 'Failed to load existing jobs.');
    }
}

function setupIPCListeners() {
    // Listen for job updates
    window.electronAPI.onJobUpdate((job) => {
        if (job && job.id) {
            upsertJob(job);
        }
    });
    
    // Listen for job progress
    window.electronAPI.onJobProgress((data) => {
        if (data && data.id) {
            const job = state.jobs.get(data.id);
            if (job) {
                job.progress = data.progress || job.progress;
                job.speed = data.speed || job.speed;
                job.eta = data.eta || job.eta;
                upsertJob(job);
            }
        }
    });
}

// Auto-detect URL type when URL changes
let urlDetectionTimeout = null;

async function detectUrlTypeAndUpdateUI(url) {
    const loadingIndicator = document.getElementById('urlLoadingIndicator');
    const previewCard = document.getElementById('urlPreviewCard');
    const submitButton = document.getElementById('submitButton');
    
    if (!url || url.trim() === '') {
        // Reset to default if URL is empty
        if (loadingIndicator) loadingIndicator.style.display = 'none';
        if (previewCard) previewCard.style.display = 'none';
        currentPreviewData = null;
        updateUIForDownloadType('single');
        // Enable submit button
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Add to queue';
            submitButton.style.opacity = '1';
            submitButton.style.cursor = 'pointer';
        }
        return;
    }

    // Normalize YouTube URL (extract video ID)
    url = normalizeYouTubeUrl(url);

    // Basic validation - only check YouTube URLs
    if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
        if (loadingIndicator) loadingIndicator.style.display = 'none';
        if (previewCard) previewCard.style.display = 'none';
        // Enable submit button
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Add to queue';
            submitButton.style.opacity = '1';
            submitButton.style.cursor = 'pointer';
        }
        return;
    }

    // Show loading indicator
    if (loadingIndicator) {
        loadingIndicator.style.display = 'block';
    }
    
    // Disable submit button and show loading state
    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Loading preview...';
        submitButton.style.opacity = '0.6';
        submitButton.style.cursor = 'not-allowed';
    }
    
    // Show preview card with loading state
    if (previewCard) {
        previewCard.style.display = 'block';
        previewCard.innerHTML = `
            <div class="url-preview-loading">
                <span class="url-preview-loading-spinner"></span>
                <span>Loading preview...</span>
            </div>
        `;
    }

    try {
        // Detect type and get preview in parallel
        const [typeResult, previewResult] = await Promise.all([
            window.electronAPI.url.detectType(url),
            window.electronAPI.preview.get(url).catch(err => ({ success: false, error: err.message }))
        ]);
        
        if (typeResult && typeResult.type) {
            if (typeResult.type === 'playlist') {
                updateUIForDownloadType('playlist');
            } else if (typeResult.type === 'single') {
                updateUIForDownloadType('single');
            }
        }
        
        // Show preview
        if (previewResult && previewResult.success && previewCard) {
            // Store preview data for fast bookmark addition
            currentPreviewData = previewResult;
            renderPreviewCard(previewResult);
            
            // Enable submit button after preview is loaded
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Add to queue';
                submitButton.style.opacity = '1';
                submitButton.style.cursor = 'pointer';
            }
        } else {
            currentPreviewData = null;
            if (previewCard) {
                // Hide preview on error (don't show error to user)
                previewCard.style.display = 'none';
            }
            // Enable submit button even if preview failed
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Add to queue';
                submitButton.style.opacity = '1';
                submitButton.style.cursor = 'pointer';
            }
        }
    } catch (error) {
        console.error('Error detecting URL type:', error);
        if (previewCard) {
            previewCard.style.display = 'none';
        }
        // Enable submit button on error
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Add to queue';
            submitButton.style.opacity = '1';
            submitButton.style.cursor = 'pointer';
        }
    } finally {
        // Hide loading indicator
        if (loadingIndicator) {
            loadingIndicator.style.display = 'none';
        }
    }
}

function renderPreviewCard(previewData) {
    const previewCard = document.getElementById('urlPreviewCard');
    if (!previewCard || !previewData.success) {
        return;
    }
    
    const { type, data } = previewData;
    
    if (type === 'video') {
        const duration = formatDuration(data.duration || 0);
        
        previewCard.innerHTML = `
            <div class="url-preview-card">
                ${data.thumbnail ? `<img src="${escapeHtml(data.thumbnail)}" alt="Thumbnail" class="url-preview-thumbnail" onerror="this.style.display='none'">` : ''}
                <div class="url-preview-content">
                    <div class="url-preview-header">
                        <h3 class="url-preview-title">${escapeHtml(data.title || 'Untitled Video')}</h3>
                        <span class="url-preview-type-badge video">Video</span>
                    </div>
                    <div class="url-preview-meta">
                        ${duration ? `<div class="url-preview-meta-item"><span class="url-preview-meta-icon">⏱️</span><span>${duration}</span></div>` : ''}
                        ${data.uploader ? `<div class="url-preview-meta-item"><span class="url-preview-meta-icon">👤</span><span>${escapeHtml(data.uploader)}</span></div>` : ''}
                    </div>
                </div>
            </div>
        `;
    } else if (type === 'playlist') {
        const totalDuration = formatDuration(data.total_duration || 0);
        const videoCount = data.video_count || 0;
        
        previewCard.innerHTML = `
            <div class="url-preview-card">
                ${data.thumbnail ? `<img src="${escapeHtml(data.thumbnail)}" alt="Thumbnail" class="url-preview-thumbnail" onerror="this.style.display='none'">` : ''}
                <div class="url-preview-content">
                    <div class="url-preview-header">
                        <h3 class="url-preview-title">${escapeHtml(data.title || 'Untitled Playlist')}</h3>
                        <span class="url-preview-type-badge playlist">Playlist</span>
                    </div>
                    ${data.uploader ? `<div class="url-preview-meta-item" style="margin-bottom: 0.5rem;"><span class="url-preview-meta-icon">👤</span><span>${escapeHtml(data.uploader)}</span></div>` : ''}
                    <div class="url-preview-playlist-stats">
                        <div class="url-preview-stat">
                            <span class="url-preview-stat-value">${videoCount}</span>
                            <span class="url-preview-stat-label">Videos</span>
                        </div>
                        <div class="url-preview-stat">
                            <span class="url-preview-stat-value">${totalDuration}</span>
                            <span class="url-preview-stat-label">Total Duration</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
}

function formatDuration(seconds) {
    if (!seconds || seconds === 0) return '0:00';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function formatViews(count) {
    if (!count) return '';
    if (count >= 1000000) {
        return (count / 1000000).toFixed(1) + 'M views';
    } else if (count >= 1000) {
        return (count / 1000).toFixed(1) + 'K views';
    }
    return count + ' views';
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('jobForm');
    const urlInput = document.getElementById('urlInput');

    // Initialize with default type
    updateUIForDownloadType('single');

    // Add event listener for URL input changes
    if (urlInput) {
        urlInput.addEventListener('input', (event) => {
            let url = event.target.value.trim();
            
            // Normalize YouTube URL (extract video ID)
            const normalizedUrl = normalizeYouTubeUrl(url);
            if (normalizedUrl !== url && normalizedUrl.includes('youtube.com/watch?v=')) {
                // Update input with normalized URL
                urlInput.value = normalizedUrl;
                url = normalizedUrl;
            }
            
            // Clear previous timeout
            if (urlDetectionTimeout) {
                clearTimeout(urlDetectionTimeout);
            }
            
            // Wait 800ms after user stops typing before detecting
            urlDetectionTimeout = setTimeout(() => {
                detectUrlTypeAndUpdateUI(url);
            }, 800);
        });
        
        // Also detect on paste
        urlInput.addEventListener('paste', () => {
            setTimeout(() => {
                let url = urlInput.value.trim();
                
                // Normalize YouTube URL (extract video ID)
                const normalizedUrl = normalizeYouTubeUrl(url);
                if (normalizedUrl !== url && normalizedUrl.includes('youtube.com/watch?v=')) {
                    // Update input with normalized URL
                    urlInput.value = normalizedUrl;
                    url = normalizedUrl;
                }
                
                if (urlDetectionTimeout) {
                    clearTimeout(urlDetectionTimeout);
                }
                urlDetectionTimeout = setTimeout(() => {
                    detectUrlTypeAndUpdateUI(url);
                }, 500);
            }, 100);
        });
    }

        if (form) {
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            let url = document.getElementById('urlInput').value.trim();
            
            // Normalize YouTube URL (extract video ID)
            url = normalizeYouTubeUrl(url);
            
            const quality = getSelectedQuality();
            // Use detected download type instead of select value
            const downloadType = detectedDownloadType;
            const playlistNumberingToggle = document.getElementById('playlistNumberingToggle');
            const playlistNumbering = playlistNumberingToggle && playlistNumberingToggle.checked ? 'yes' : 'no';
            enqueueJob(url, quality, downloadType, playlistNumbering);
        });
    }
    
    // Setup numbering toggle
    const numberingToggle = document.getElementById('playlistNumberingToggle');
    const numberingPreview = document.getElementById('numberingPreview');
    const hiddenInput = document.getElementById('playlistNumbering');

    if (numberingToggle && numberingPreview && hiddenInput) {
        numberingToggle.addEventListener('change', (e) => {
            const isEnabled = e.target.checked;
            hiddenInput.value = isEnabled ? 'yes' : 'no';

            if (isEnabled) {
                numberingPreview.classList.remove('disabled');
            } else {
                numberingPreview.classList.add('disabled');
            }
        });
    }
    
    // Setup video selection button
    const selectVideosBtn = document.getElementById('selectVideosBtn');
    if (selectVideosBtn) {
        selectVideosBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            console.log('Select videos button clicked');
            openVideoSelectionModal();
        });
    } else {
        console.error('selectVideosBtn not found');
    }
    
    // Also use event delegation as fallback
    document.addEventListener('click', (e) => {
        if (e.target && (e.target.id === 'selectVideosBtn' || e.target.closest('#selectVideosBtn'))) {
            e.preventDefault();
            e.stopPropagation();
            console.log('Select videos button clicked (delegation)');
            openVideoSelectionModal();
        }
    });
    
    // Setup modal close buttons
    const closeVideoModalBtn = document.getElementById('closeVideoModalBtn');
    const cancelVideoSelectionBtn = document.getElementById('cancelVideoSelectionBtn');
    if (closeVideoModalBtn) {
        closeVideoModalBtn.addEventListener('click', closeVideoSelectionModal);
    }
    if (cancelVideoSelectionBtn) {
        cancelVideoSelectionBtn.addEventListener('click', closeVideoSelectionModal);
    }
    
    // Setup select all/deselect all buttons
    const selectAllVideosBtn = document.getElementById('selectAllVideosBtn');
    const deselectAllVideosBtn = document.getElementById('deselectAllVideosBtn');
    if (selectAllVideosBtn) {
        selectAllVideosBtn.addEventListener('click', () => {
            if (playlistVideosData && playlistVideosData.videos) {
                playlistVideosData.videos.forEach(video => {
                    selectedVideoIds.add(video.id);
                });
                renderVideoSelectionList();
                updateModalSelectionCount();
            }
        });
    }
    if (deselectAllVideosBtn) {
        deselectAllVideosBtn.addEventListener('click', () => {
            selectedVideoIds.clear();
            renderVideoSelectionList();
            updateModalSelectionCount();
        });
    }
    
    // Setup confirm selection button
    const confirmVideoSelectionBtn = document.getElementById('confirmVideoSelectionBtn');
    if (confirmVideoSelectionBtn) {
        confirmVideoSelectionBtn.addEventListener('click', confirmVideoSelection);
    }
    
    // Close modal when clicking outside
    const videoSelectionModal = document.getElementById('videoSelectionModal');
    if (videoSelectionModal) {
        videoSelectionModal.addEventListener('click', (e) => {
            if (e.target === videoSelectionModal) {
                closeVideoSelectionModal();
            }
        });
    }

    bootstrap();
    
    // Setup search and filters
    setupSearchAndFilters();
    
    // Setup keyboard shortcuts
    setupKeyboardShortcuts();
    
    // Setup batch operations
    setupBatchOperations();
    
    // Apply theme on load
    applyThemeOnLoad();
    
    // Load bookmarks
    loadBookmarks();
    
    // Setup history filter
    const historyFilterSelect = document.getElementById('historyFilter');
    if (historyFilterSelect) {
        historyFilterSelect.addEventListener('change', (e) => {
            historyFilter = e.target.value;
            renderHistory();
        });
    }
    
    // Setup add bookmark button
    const addBookmarkBtn = document.getElementById('addBookmarkBtn');
    if (addBookmarkBtn) {
        addBookmarkBtn.addEventListener('click', addBookmarkFromCurrentJob);
    }
    
    // Add bookmark button to download form
    const jobForm = document.getElementById('jobForm');
    if (jobForm) {
        const bookmarkBtn = document.createElement('button');
        bookmarkBtn.type = 'button';
        bookmarkBtn.textContent = '⭐ Add to Bookmarks';
        bookmarkBtn.className = 'btn btn-small';
        bookmarkBtn.style.cssText = 'margin-top: 0.5rem; background: rgba(251, 191, 36, 0.2); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.3);';
        bookmarkBtn.addEventListener('click', addBookmarkFromCurrentJob);
        jobForm.appendChild(bookmarkBtn);
    }
});

async function applyThemeOnLoad() {
    try {
        const settings = await window.electronAPI.settings.get();
        const theme = settings.theme || 'dark';
        applyTheme(theme);
    } catch (err) {
        console.error('Failed to load theme:', err);
        applyTheme('dark');
    }
}

function applyTheme(theme) {
    const html = document.documentElement;
    if (theme === 'auto') {
        // Use system preference
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        html.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
        // Listen for changes
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            html.setAttribute('data-theme', e.matches ? 'dark' : 'light');
        });
    } else {
        html.setAttribute('data-theme', theme);
    }
}

// Debounce function
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function setupSearchAndFilters() {
    const searchInput = document.getElementById('jobsSearchInput');
    const statusFilter = document.getElementById('jobsStatusFilter');
    const typeFilter = document.getElementById('jobsTypeFilter');
    const sortBy = document.getElementById('jobsSortBy');
    
    if (searchInput) {
        searchInput.addEventListener('input', debounce((e) => {
            state.searchQuery = e.target.value;
            renderJobsDetailed();
        }, 300));
    }
    
    if (statusFilter) {
        statusFilter.addEventListener('change', (e) => {
            state.statusFilter = e.target.value;
            renderJobsDetailed();
        });
    }
    
    if (typeFilter) {
        typeFilter.addEventListener('change', (e) => {
            state.typeFilter = e.target.value;
            renderJobsDetailed();
        });
    }
    
    if (sortBy) {
        sortBy.addEventListener('change', (e) => {
            state.sortBy = e.target.value;
            renderJobsDetailed();
        });
    }
}

function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
        // Don't trigger shortcuts when typing in inputs
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) {
            return;
        }
        
        // Ctrl+N or Cmd+N: New download
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
            e.preventDefault();
            switchTab('download');
            const urlInput = document.getElementById('urlInput');
            if (urlInput) {
                urlInput.focus();
            }
        }
        
        // Ctrl+O or Cmd+O: Open downloads folder (handled by menu)
        // This is handled by the menu bar, no need to duplicate
        
        // Ctrl+R or Cmd+R: Refresh jobs list
        if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
            e.preventDefault();
            if (state.activeTab === 'jobs') {
                renderJobsDetailed();
            }
        }
        
        // Delete: Delete selected job
        if (e.key === 'Delete' && state.selectedJobId) {
            e.preventDefault();
            deleteJob(state.selectedJobId);
            state.selectedJobId = null;
        }
        
        // Space: Pause/Resume selected job
        if (e.key === ' ' && state.selectedJobId && !e.target.tagName.match(/INPUT|TEXTAREA|BUTTON/)) {
            e.preventDefault();
            const job = state.jobs.get(state.selectedJobId);
            if (job) {
                if (job.status === 'running' || job.status === 'processing') {
                    pauseJob(state.selectedJobId);
                } else if (job.status === 'paused') {
                    resumeJob(state.selectedJobId);
                }
            }
        }
        
        // Arrow keys: Navigate jobs
        if (state.activeTab === 'jobs' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            const jobs = Array.from(state.jobs.values());
            if (jobs.length === 0) return;
            
            const currentIndex = state.selectedJobId 
                ? jobs.findIndex(j => j.id === state.selectedJobId)
                : -1;
            
            let newIndex;
            if (e.key === 'ArrowDown') {
                newIndex = currentIndex < jobs.length - 1 ? currentIndex + 1 : 0;
            } else {
                newIndex = currentIndex > 0 ? currentIndex - 1 : jobs.length - 1;
            }
            
            state.selectedJobId = jobs[newIndex].id;
            renderJobsDetailed();
            
            // Scroll to selected job
            const selectedCard = document.querySelector(`[data-job-id="${state.selectedJobId}"]`);
            if (selectedCard) {
                selectedCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    });
}

function setupBatchOperations() {
    const selectAllBtn = document.getElementById('selectAllJobs');
    const deselectAllBtn = document.getElementById('deselectAllJobs');
    const batchDeleteBtn = document.getElementById('batchDelete');
    const batchCancelBtn = document.getElementById('batchCancel');
    const batchPauseBtn = document.getElementById('batchPause');
    const batchResumeBtn = document.getElementById('batchResume');
    
    if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => {
            const jobs = Array.from(state.jobs.values());
            jobs.forEach(job => state.selectedJobIds.add(job.id));
            updateBatchButtons();
            renderJobsDetailed();
        });
    }
    
    if (deselectAllBtn) {
        deselectAllBtn.addEventListener('click', () => {
            state.selectedJobIds.clear();
            updateBatchButtons();
            renderJobsDetailed();
        });
    }
    
    if (batchDeleteBtn) {
        batchDeleteBtn.addEventListener('click', async () => {
            if (state.selectedJobIds.size === 0) return;
            if (!confirm(`Are you sure you want to delete ${state.selectedJobIds.size} job(s)?`)) return;
            
            const promises = Array.from(state.selectedJobIds).map(id => deleteJob(id));
            await Promise.all(promises);
            state.selectedJobIds.clear();
            updateBatchButtons();
            renderJobsDetailed();
        });
    }
    
    if (batchCancelBtn) {
        batchCancelBtn.addEventListener('click', async () => {
            if (state.selectedJobIds.size === 0) return;
            if (!confirm(`Are you sure you want to cancel ${state.selectedJobIds.size} job(s)?`)) return;
            
            const promises = Array.from(state.selectedJobIds).map(id => cancelJob(id));
            await Promise.all(promises);
            state.selectedJobIds.clear();
            updateBatchButtons();
            renderJobsDetailed();
        });
    }
    
    if (batchPauseBtn) {
        batchPauseBtn.addEventListener('click', async () => {
            if (state.selectedJobIds.size === 0) return;
            
            const promises = Array.from(state.selectedJobIds)
                .filter(id => {
                    const job = state.jobs.get(id);
                    return job && (job.status === 'running' || job.status === 'processing');
                })
                .map(id => pauseJob(id));
            await Promise.all(promises);
            updateBatchButtons();
            renderJobsDetailed();
        });
    }
    
    if (batchResumeBtn) {
        batchResumeBtn.addEventListener('click', async () => {
            if (state.selectedJobIds.size === 0) return;
            
            const promises = Array.from(state.selectedJobIds)
                .filter(id => {
                    const job = state.jobs.get(id);
                    return job && job.status === 'paused';
                })
                .map(id => resumeJob(id));
            await Promise.all(promises);
            updateBatchButtons();
            renderJobsDetailed();
        });
    }
}

function updateBatchButtons() {
    const batchDeleteBtn = document.getElementById('batchDelete');
    const batchCancelBtn = document.getElementById('batchCancel');
    const batchPauseBtn = document.getElementById('batchPause');
    const batchResumeBtn = document.getElementById('batchResume');
    
    const selectedCount = state.selectedJobIds.size;
    const selectedJobs = Array.from(state.selectedJobIds).map(id => state.jobs.get(id)).filter(Boolean);
    
    if (batchDeleteBtn) {
        batchDeleteBtn.style.display = selectedCount > 0 ? 'inline-block' : 'none';
        if (selectedCount > 0) {
            batchDeleteBtn.textContent = `Delete ${selectedCount}`;
        }
    }
    
    if (batchCancelBtn) {
        const canCancel = selectedJobs.some(j => j.status === 'running' || j.status === 'processing' || j.status === 'pending');
        batchCancelBtn.style.display = canCancel ? 'inline-block' : 'none';
        if (canCancel) {
            const cancelableCount = selectedJobs.filter(j => j.status === 'running' || j.status === 'processing' || j.status === 'pending').length;
            batchCancelBtn.textContent = `Cancel ${cancelableCount}`;
        }
    }
    
    if (batchPauseBtn) {
        const canPause = selectedJobs.some(j => j.status === 'running' || j.status === 'processing');
        batchPauseBtn.style.display = canPause ? 'inline-block' : 'none';
        if (canPause) {
            const pausableCount = selectedJobs.filter(j => j.status === 'running' || j.status === 'processing').length;
            batchPauseBtn.textContent = `Pause ${pausableCount}`;
        }
    }
    
    if (batchResumeBtn) {
        const canResume = selectedJobs.some(j => j.status === 'paused');
        batchResumeBtn.style.display = canResume ? 'inline-block' : 'none';
        if (canResume) {
            const resumableCount = selectedJobs.filter(j => j.status === 'paused').length;
            batchResumeBtn.textContent = `Resume ${resumableCount}`;
        }
    }
}

let dashboardChart = null;

function renderDashboard() {
    const statsContainer = document.getElementById('dashboardStats');
    if (!statsContainer) return;
    
    const jobs = Array.from(state.jobs.values());
    const totalJobs = jobs.length;
    const completedJobs = jobs.filter(j => j.status === 'completed').length;
    const failedJobs = jobs.filter(j => j.status === 'failed').length;
    const runningJobs = jobs.filter(j => j.status === 'running' || j.status === 'processing').length;
    const pendingJobs = jobs.filter(j => j.status === 'pending').length;
    const pausedJobs = jobs.filter(j => j.status === 'paused').length;
    
    const successRate = totalJobs > 0 ? ((completedJobs / totalJobs) * 100).toFixed(1) : 0;
    
    // Calculate total data downloaded (estimate based on completed jobs)
    // This is a placeholder - in real implementation, you'd track actual file sizes
    const totalDataGB = (completedJobs * 0.5).toFixed(2); // Placeholder: assume 0.5GB per video
    
    statsContainer.innerHTML = `
        <div class="stat-card" style="background: rgba(74, 222, 128, 0.1); border: 1px solid rgba(74, 222, 128, 0.3); border-radius: 8px; padding: 1.5rem;">
            <div style="font-size: 2rem; font-weight: bold; color: #4ade80;">${totalJobs}</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.9rem; margin-top: 0.5rem;">Total Downloads</div>
        </div>
        <div class="stat-card" style="background: rgba(96, 165, 250, 0.1); border: 1px solid rgba(96, 165, 250, 0.3); border-radius: 8px; padding: 1.5rem;">
            <div style="font-size: 2rem; font-weight: bold; color: #60a5fa;">${completedJobs}</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.9rem; margin-top: 0.5rem;">Completed</div>
        </div>
        <div class="stat-card" style="background: rgba(248, 113, 113, 0.1); border: 1px solid rgba(248, 113, 113, 0.3); border-radius: 8px; padding: 1.5rem;">
            <div style="font-size: 2rem; font-weight: bold; color: #f87171;">${failedJobs}</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.9rem; margin-top: 0.5rem;">Failed</div>
        </div>
        <div class="stat-card" style="background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.3); border-radius: 8px; padding: 1.5rem;">
            <div style="font-size: 2rem; font-weight: bold; color: #fbbf24;">${runningJobs + pendingJobs + pausedJobs}</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.9rem; margin-top: 0.5rem;">Active</div>
        </div>
        <div class="stat-card" style="background: rgba(139, 92, 246, 0.1); border: 1px solid rgba(139, 92, 246, 0.3); border-radius: 8px; padding: 1.5rem;">
            <div style="font-size: 2rem; font-weight: bold; color: #8b5cf6;">${successRate}%</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.9rem; margin-top: 0.5rem;">Success Rate</div>
        </div>
        <div class="stat-card" style="background: rgba(236, 72, 153, 0.1); border: 1px solid rgba(236, 72, 153, 0.3); border-radius: 8px; padding: 1.5rem;">
            <div style="font-size: 2rem; font-weight: bold; color: #ec4899;">${totalDataGB} GB</div>
            <div style="color: rgba(255,255,255,0.7); font-size: 0.9rem; margin-top: 0.5rem;">Total Data</div>
        </div>
    `;
    
    // Render chart
    renderDashboardChart();
}

function renderDashboardChart() {
    const canvas = document.getElementById('activityChart');
    if (!canvas || typeof Chart === 'undefined') return;
    
    // Set canvas height explicitly
    const chartContainer = document.getElementById('dashboardChart');
    if (chartContainer) {
        const containerHeight = chartContainer.offsetHeight;
        const titleHeight = chartContainer.querySelector('h3')?.offsetHeight || 0;
        const padding = 60; // 1.5rem padding top + bottom
        const availableHeight = containerHeight - titleHeight - padding;
        canvas.style.height = availableHeight + 'px';
    }
    
    const ctx = canvas.getContext('2d');
    const jobs = Array.from(state.jobs.values());
    
    // Group jobs by date
    const jobsByDate = {};
    jobs.forEach(job => {
        const date = new Date(job.created_at).toLocaleDateString();
        if (!jobsByDate[date]) {
            jobsByDate[date] = { completed: 0, failed: 0, total: 0 };
        }
        jobsByDate[date].total++;
        if (job.status === 'completed') jobsByDate[date].completed++;
        if (job.status === 'failed') jobsByDate[date].failed++;
    });
    
    const dates = Object.keys(jobsByDate).sort();
    const completedData = dates.map(date => jobsByDate[date].completed);
    const failedData = dates.map(date => jobsByDate[date].failed);
    
    // Destroy existing chart if it exists
    if (dashboardChart) {
        dashboardChart.destroy();
    }
    
    dashboardChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: dates,
            datasets: [
                {
                    label: 'Completed',
                    data: completedData,
                    borderColor: '#4ade80',
                    backgroundColor: 'rgba(74, 222, 128, 0.1)',
                    tension: 0.4,
                    fill: true
                },
                {
                    label: 'Failed',
                    data: failedData,
                    borderColor: '#f87171',
                    backgroundColor: 'rgba(248, 113, 113, 0.1)',
                    tension: 0.4,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: {
                        color: '#e1e5ee'
                    }
                }
            },
            scales: {
                x: {
                    ticks: {
                        color: '#e1e5ee'
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    }
                },
                y: {
                    ticks: {
                        color: '#e1e5ee'
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    beginAtZero: true
                }
            }
        }
    });
}

// History functions
let historyFilter = 'all';

async function renderHistory() {
    const container = document.getElementById('historyList');
    const empty = document.getElementById('historyEmpty');
    if (!container || !empty) return;
    
    try {
        const data = await window.electronAPI.jobs.getAll();
        let jobs = data.jobs || [];
        
        // Filter by status
        if (historyFilter === 'completed') {
            jobs = jobs.filter(j => j.status === 'completed');
        } else if (historyFilter === 'failed') {
            jobs = jobs.filter(j => j.status === 'failed' || j.status === 'cancelled');
        }
        
        // Sort by date (newest first)
        jobs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        
        if (jobs.length === 0) {
            container.innerHTML = '';
            empty.style.display = 'block';
            return;
        }
        
        empty.style.display = 'none';
        
        const fragments = document.createDocumentFragment();
        jobs.forEach(job => {
            const card = document.createElement('div');
            card.className = 'job-card';
            card.style.marginBottom = '1rem';
            
            // Header
            const header = document.createElement('div');
            header.className = 'job-card-header';
            
            const titleDiv = document.createElement('div');
            titleDiv.style.flex = '1';
            
            const title = document.createElement('div');
            title.className = 'job-card-title';
            // Show title if available, otherwise show URL
            title.textContent = job.title || job.url || 'Unknown';
            titleDiv.appendChild(title);
            
            const url = document.createElement('div');
            url.className = 'job-card-url';
            url.textContent = job.url;
            titleDiv.appendChild(url);
            
            const date = document.createElement('div');
            date.style.marginTop = '0.5rem';
            date.style.fontSize = '0.8rem';
            date.style.color = 'rgba(255,255,255,0.5)';
            const dateStr = new Date(job.created_at).toLocaleString();
            date.textContent = `${dateStr} • ${job.download_type === 'playlist' ? 'Playlist' : 'Single Video'}`;
            titleDiv.appendChild(date);
            
            const status = document.createElement('span');
            status.className = 'status';
            const statusColor = job.status === 'completed' ? '#4ade80' : 
                               job.status === 'failed' ? '#f87171' : 
                               job.status === 'cancelled' ? '#94a3b8' : '#60a5fa';
            status.style.color = statusColor;
            status.textContent = job.status.toUpperCase();
            status.dataset.status = job.status;
            
            header.appendChild(titleDiv);
            header.appendChild(status);
            card.appendChild(header);
            
            // Actions
            const actions = document.createElement('div');
            actions.style.marginTop = '1rem';
            actions.style.display = 'flex';
            actions.style.gap = '0.5rem';
            actions.className = 'job-actions';
            
            const downloadAgainBtn = document.createElement('button');
            downloadAgainBtn.className = 'btn btn-small';
            downloadAgainBtn.textContent = '⬇️ Download Again';
            downloadAgainBtn.style.background = 'rgba(74, 222, 128, 0.2)';
            downloadAgainBtn.style.color = '#4ade80';
            downloadAgainBtn.style.border = '1px solid rgba(74, 222, 128, 0.3)';
            downloadAgainBtn.addEventListener('click', () => {
                downloadFromHistory(job.url, job.quality || 'bestvideo+bestaudio/best', job.download_type || 'single');
            });
            actions.appendChild(downloadAgainBtn);
            
            if (job.status === 'completed' && job.filepath) {
                const openFolderBtn = document.createElement('button');
                openFolderBtn.className = 'btn btn-small';
                openFolderBtn.textContent = '📂 Open Folder';
                openFolderBtn.style.background = 'rgba(96, 165, 250, 0.2)';
                openFolderBtn.style.color = '#60a5fa';
                openFolderBtn.style.border = '1px solid rgba(96, 165, 250, 0.3)';
                openFolderBtn.addEventListener('click', () => {
                    window.electronAPI.files.openFolder(job.filepath);
                });
                actions.appendChild(openFolderBtn);
            }
            
            card.appendChild(actions);
            fragments.appendChild(card);
        });
        
        container.innerHTML = '';
        container.appendChild(fragments);
    } catch (err) {
        console.error('Failed to load history:', err);
        empty.style.display = 'block';
        empty.textContent = 'Failed to load history';
    }
}

function downloadFromHistory(url, quality, downloadType) {
    switchTab('download');
    setTimeout(() => {
        const urlInput = document.getElementById('urlInput');
        if (urlInput) urlInput.value = url;
        // Set quality selection
        const qualityRadio = document.querySelector(`input[name="quality"][value="${quality}"]`);
        if (qualityRadio) {
            qualityRadio.checked = true;
            updateQualitySelection();
        }
        setTimeout(() => {
            const form = document.getElementById('jobForm');
            if (form) {
                const event = new Event('submit', { bubbles: true, cancelable: true });
                form.dispatchEvent(event);
            }
        }, 500);
    }, 100);
}

// Bookmarks functions
let bookmarks = [];
let currentPreviewData = null; // Store current preview data for fast bookmark addition

async function loadBookmarks() {
    try {
        const data = await window.electronAPI.bookmarks.getAll();
        bookmarks = data.bookmarks || [];
        // Only render if bookmarks tab is active
        if (state.activeTab === 'bookmarks') {
            renderBookmarks();
        }
    } catch (err) {
        console.error('Failed to load bookmarks:', err);
    }
}

function renderBookmarks() {
    const container = document.getElementById('bookmarksList');
    const empty = document.getElementById('bookmarksEmpty');
    if (!container || !empty) return;
    
    if (bookmarks.length === 0) {
        container.innerHTML = '';
        empty.style.display = 'block';
        return;
    }
    
    empty.style.display = 'none';
    
    const fragments = document.createDocumentFragment();
    bookmarks.forEach(bookmark => {
        const card = document.createElement('div');
        card.className = 'job-card bookmark-card';
        card.style.marginBottom = '1rem';
        
        // Thumbnail and content wrapper
        const contentWrapper = document.createElement('div');
        contentWrapper.style.display = 'flex';
        contentWrapper.style.gap = '1rem';
        
        // Thumbnail
        if (bookmark.thumbnail) {
            const thumbnailDiv = document.createElement('div');
            thumbnailDiv.style.flexShrink = '0';
            thumbnailDiv.style.width = '200px';
            thumbnailDiv.style.height = '112px';
            thumbnailDiv.style.borderRadius = '8px';
            thumbnailDiv.style.overflow = 'hidden';
            thumbnailDiv.style.border = '2px solid rgba(255, 255, 255, 0.1)';
            thumbnailDiv.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.3)';
            
            const thumbnailImg = document.createElement('img');
            thumbnailImg.src = bookmark.thumbnail;
            thumbnailImg.style.width = '100%';
            thumbnailImg.style.height = '100%';
            thumbnailImg.style.objectFit = 'cover';
            thumbnailImg.onerror = function() { this.style.display = 'none'; };
            thumbnailDiv.appendChild(thumbnailImg);
            contentWrapper.appendChild(thumbnailDiv);
        }
        
        // Content
        const contentDiv = document.createElement('div');
        contentDiv.style.flex = '1';
        
        // Header
        const header = document.createElement('div');
        header.className = 'job-card-header';
        header.style.marginBottom = '0.75rem';
        
        const titleDiv = document.createElement('div');
        titleDiv.style.flex = '1';
        
        const title = document.createElement('div');
        title.className = 'job-card-title';
        title.textContent = bookmark.title || bookmark.url;
        titleDiv.appendChild(title);
        
        const url = document.createElement('div');
        url.className = 'job-card-url';
        url.textContent = bookmark.url;
        titleDiv.appendChild(url);
        
        const typeBadge = document.createElement('span');
        typeBadge.className = 'status';
        typeBadge.textContent = bookmark.download_type === 'playlist' ? 'PLAYLIST' : 'VIDEO';
        typeBadge.style.background = bookmark.download_type === 'playlist' 
            ? 'rgba(139, 92, 246, 0.2)' 
            : 'rgba(96, 165, 250, 0.2)';
        typeBadge.style.color = bookmark.download_type === 'playlist' ? '#8b5cf6' : '#60a5fa';
        
        header.appendChild(titleDiv);
        header.appendChild(typeBadge);
        contentDiv.appendChild(header);
        
        // Details
        const details = document.createElement('div');
        details.className = 'job-details';
        
        if (bookmark.download_type === 'playlist') {
            if (bookmark.video_count) {
                details.appendChild(detailChip('Videos', bookmark.video_count.toString()));
            }
            if (bookmark.total_duration) {
                const duration = typeof bookmark.total_duration === 'number' 
                    ? formatDuration(bookmark.total_duration) 
                    : bookmark.total_duration;
                details.appendChild(detailChip('Duration', duration));
            }
        } else {
            if (bookmark.duration) {
                const duration = typeof bookmark.duration === 'number' 
                    ? formatDuration(bookmark.duration) 
                    : bookmark.duration;
                details.appendChild(detailChip('Duration', duration));
            }
        }
        
        details.appendChild(detailChip('Quality', bookmark.quality));
        
        if (bookmark.uploader) {
            details.appendChild(detailChip('Channel', bookmark.uploader));
        }
        
        const date = new Date(bookmark.created_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
        details.appendChild(detailChip('Added', date));
        
        contentDiv.appendChild(details);
        
        // Actions
        const actions = document.createElement('div');
        actions.className = 'job-actions';
        
        const downloadBtn = document.createElement('button');
        downloadBtn.type = 'button';
        downloadBtn.textContent = '⬇️ Download';
        downloadBtn.className = 'btn btn-small';
        downloadBtn.style.background = 'rgba(74, 222, 128, 0.2)';
        downloadBtn.style.color = '#4ade80';
        downloadBtn.style.border = '1px solid rgba(74, 222, 128, 0.3)';
        downloadBtn.style.marginRight = '0.5rem';
        downloadBtn.addEventListener('click', () => {
            downloadFromBookmark(bookmark.url, bookmark.quality, bookmark.download_type);
        });
        actions.appendChild(downloadBtn);
        
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.textContent = '🗑️ Delete';
        deleteBtn.className = 'btn btn-small';
        deleteBtn.style.background = 'rgba(248, 113, 113, 0.2)';
        deleteBtn.style.color = '#f87171';
        deleteBtn.style.border = '1px solid rgba(248, 113, 113, 0.3)';
        deleteBtn.addEventListener('click', () => {
            deleteBookmark(bookmark.id);
        });
        actions.appendChild(deleteBtn);
        
        contentDiv.appendChild(actions);
        contentWrapper.appendChild(contentDiv);
        card.appendChild(contentWrapper);
        fragments.appendChild(card);
    });
    
    container.innerHTML = '';
    container.appendChild(fragments);
}

function downloadFromBookmark(url, quality, downloadType) {
    switchTab('download');
    setTimeout(() => {
        const urlInput = document.getElementById('urlInput');
        if (urlInput) urlInput.value = url;
        // Set quality selection
        const qualityRadio = document.querySelector(`input[name="quality"][value="${quality}"]`);
        if (qualityRadio) {
            qualityRadio.checked = true;
            updateQualitySelection();
        }
        setTimeout(() => {
            const form = document.getElementById('jobForm');
            if (form) {
                const event = new Event('submit', { bubbles: true, cancelable: true });
                form.dispatchEvent(event);
            }
        }, 500);
    }, 100);
}

async function deleteBookmark(bookmarkId) {
    if (!confirm('Are you sure you want to delete this bookmark?')) return;
    
    try {
        await window.electronAPI.bookmarks.remove(bookmarkId);
        await loadBookmarks();
        showNotification('Bookmark deleted', 'success');
    } catch (err) {
        console.error('Failed to delete bookmark:', err);
        showNotification('Failed to delete bookmark', 'error');
    }
}

function closeVideoSelectionModal() {
    const modal = document.getElementById('videoSelectionModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('show');
    }
}

function renderVideoSelectionList() {
    const videoList = document.getElementById('videoSelectionList');
    if (!videoList || !playlistVideosData || !playlistVideosData.videos) return;
    
    const videos = playlistVideosData.videos;
    
    videoList.innerHTML = videos.map((video, index) => {
        const isSelected = selectedVideoIds.has(video.id);
        const duration = formatDuration(video.duration || 0);
        const thumbnail = video.thumbnail || '';
        
        return `
            <div class="video-selection-item" data-video-id="${video.id}">
                <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleVideoSelection('${video.id}', this.checked)">
                ${thumbnail ? `<img src="${escapeHtml(thumbnail)}" style="width: 80px; height: 45px; object-fit: cover; border-radius: 4px; flex-shrink: 0;" onerror="this.style.display='none'">` : ''}
                <div class="video-selection-item-content">
                    <div class="video-selection-item-title">${escapeHtml(video.title || 'Untitled Video')}</div>
                    <div class="video-selection-item-meta">
                        ${duration ? `<span>⏱️ ${duration}</span>` : ''}
                        ${video.channel ? `<span>👤 ${escapeHtml(video.channel)}</span>` : ''}
                        <span>#${index + 1}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function toggleVideoSelection(videoId, isSelected) {
    if (isSelected) {
        selectedVideoIds.add(videoId);
    } else {
        selectedVideoIds.delete(videoId);
    }
    updateModalSelectionCount();
}

function updateModalSelectionCount() {
    const modalSelectedCount = document.getElementById('modalSelectedCount');
    const modalTotalCount = document.getElementById('modalTotalCount');
    
    if (playlistVideosData && playlistVideosData.videos) {
        const total = playlistVideosData.videos.length;
        const selected = selectedVideoIds.size;
        
        if (modalSelectedCount) modalSelectedCount.textContent = selected;
        if (modalTotalCount) modalTotalCount.textContent = total;
    }
    
    updateSelectedVideosInfo();
}

function updateSelectedVideosInfo() {
    const selectedVideosInfo = document.getElementById('selectedVideosInfo');
    const selectedVideosCount = document.getElementById('selectedVideosCount');
    
    if (selectedVideosInfo && selectedVideosCount) {
        const count = selectedVideoIds.size;
        if (count > 0) {
            selectedVideosInfo.style.display = 'block';
            selectedVideosCount.textContent = count;
        } else {
            selectedVideosInfo.style.display = 'none';
        }
    }
}

function confirmVideoSelection() {
    if (selectedVideoIds.size === 0) {
        showNotification('Please select at least one video', 'warning');
        return;
    }
    
    updateSelectedVideosInfo();
    closeVideoSelectionModal();
    showNotification(`${selectedVideoIds.size} video(s) selected`, 'success');
}

// Make toggleVideoSelection available globally
window.toggleVideoSelection = toggleVideoSelection;

async function addBookmarkFromCurrentJob() {
    const urlInput = document.getElementById('urlInput');
    
    if (!urlInput || !urlInput.value.trim()) {
        showNotification('Please enter a URL first', 'warning');
        return;
    }
    
    const url = urlInput.value.trim();
    const quality = getSelectedQuality();
    
    // Check if already bookmarked first (fast check)
    try {
        const checkResult = await window.electronAPI.bookmarks.check(url);
        if (checkResult.isBookmarked) {
            showNotification('This URL is already bookmarked', 'info');
            return;
        }
    } catch (err) {
        console.error('Failed to check bookmark:', err);
    }
    
    // Use stored preview data if available (fast path)
    let previewData = null;
    
    if (currentPreviewData && currentPreviewData.success) {
        // Use cached preview data
        previewData = {
            title: currentPreviewData.data.title || url,
            thumbnail: currentPreviewData.data.thumbnail || '',
            type: currentPreviewData.type,
            duration: currentPreviewData.data.duration || 0,
            total_duration: currentPreviewData.data.total_duration || 0,
            video_count: currentPreviewData.data.video_count || 0,
            uploader: currentPreviewData.data.uploader || '',
        };
    } else {
        // If no cached data, get it from API (slower path)
        try {
            const previewResult = await window.electronAPI.preview.get(url);
            if (previewResult && previewResult.success) {
                previewData = {
                    title: previewResult.data.title || url,
                    thumbnail: previewResult.data.thumbnail || '',
                    type: previewResult.type,
                    duration: previewResult.data.duration || 0,
                    total_duration: previewResult.data.total_duration || 0,
                    video_count: previewResult.data.video_count || 0,
                    uploader: previewResult.data.uploader || '',
                };
            }
        } catch (err) {
            console.error('Failed to get preview:', err);
        }
    }
    
    // Prepare bookmark data
    const bookmarkData = {
        url,
        title: previewData?.title || url,
        quality,
        download_type: previewData?.type || 'single',
        thumbnail: previewData?.thumbnail || '',
    };
    
    // Add additional data based on type
    if (previewData) {
        if (previewData.type === 'playlist') {
            bookmarkData.video_count = previewData.video_count || 0;
            bookmarkData.total_duration = previewData.total_duration || 0;
        } else {
            bookmarkData.duration = previewData.duration || 0;
        }
        if (previewData.uploader) {
            bookmarkData.uploader = previewData.uploader;
        }
    }
    
    try {
        await window.electronAPI.bookmarks.add(bookmarkData);
        showNotification('Bookmark added successfully', 'success');
        // Reload bookmarks data
        const data = await window.electronAPI.bookmarks.getAll();
        bookmarks = data.bookmarks || [];
        // Always render bookmarks if tab is active
        if (state.activeTab === 'bookmarks') {
            renderBookmarks();
        }
    } catch (err) {
        console.error('Failed to add bookmark:', err);
        showNotification('Failed to add bookmark: ' + err.message, 'error');
    }
}

