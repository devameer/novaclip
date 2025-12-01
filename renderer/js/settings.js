// Check if electronAPI is available
if (typeof window.electronAPI === 'undefined') {
    console.error('electronAPI is not available. Make sure you are running in Electron.');
}

let currentSettings = null;

async function loadSettings() {
    try {
        currentSettings = await window.electronAPI.settings.get();
        updateUI();
    } catch (err) {
        console.error('Failed to load settings:', err);
        showNotification('Failed to load settings', 'error');
    }
}

function updateUI() {
    if (!currentSettings) return;
    
    // Download directory
    const downloadDirPath = document.getElementById('downloadDirPath');
    if (downloadDirPath) {
        if (currentSettings.downloadDir) {
            downloadDirPath.textContent = currentSettings.downloadDir;
        } else {
            downloadDirPath.textContent = 'Using default directory';
        }
    }
    
    // Python path
    const pythonPath = document.getElementById('pythonPath');
    if (pythonPath) {
        if (currentSettings.pythonPath) {
            pythonPath.textContent = currentSettings.pythonPath;
        } else {
            pythonPath.textContent = 'Auto-detecting Python...';
        }
    }
    
    // Notifications toggle
    const notificationsToggle = document.getElementById('notificationsToggle');
    if (notificationsToggle) {
        notificationsToggle.checked = currentSettings.notifications !== false;
    }
    
    // Minimize to tray toggle
    const minimizeToTrayToggle = document.getElementById('minimizeToTrayToggle');
    if (minimizeToTrayToggle) {
        minimizeToTrayToggle.checked = currentSettings.minimizeToTray !== false;
    }
    
    // Auto start toggle
    const autoStartToggle = document.getElementById('autoStartToggle');
    if (autoStartToggle) {
        autoStartToggle.checked = currentSettings.autoStart !== false;
    }
    
    // Theme select
    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect) {
        themeSelect.value = currentSettings.theme || 'dark';
    }
}

async function selectDownloadDirectory() {
    try {
        const result = await window.electronAPI.settings.selectDownloadDir();
        
        if (result.success) {
            currentSettings.downloadDir = result.path;
            updateUI();
            showNotification('Download directory updated successfully', 'success');
        } else if (!result.canceled) {
            showNotification(result.error || 'Failed to select directory', 'error');
        }
    } catch (err) {
        console.error('Failed to select directory:', err);
        showNotification('Failed to select directory: ' + err.message, 'error');
    }
}

async function selectPythonPath() {
    try {
        const result = await window.electronAPI.settings.selectPythonPath();
        
        if (result.success) {
            currentSettings.pythonPath = result.path;
            updateUI();
            showNotification(`Python path updated successfully (${result.version})`, 'success');
        } else if (!result.canceled) {
            showNotification(result.error || 'Failed to select Python executable', 'error');
        }
    } catch (err) {
        console.error('Failed to select Python path:', err);
        showNotification('Failed to select Python path: ' + err.message, 'error');
    }
}

async function updateSetting(key, value) {
    try {
        await window.electronAPI.settings.update({ [key]: value });
        currentSettings[key] = value;
        showNotification('Settings saved', 'success');
    } catch (err) {
        console.error('Failed to update setting:', err);
        showNotification('Failed to save setting', 'error');
    }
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

document.addEventListener('DOMContentLoaded', () => {
    // Load settings
    loadSettings();
    
    // Select directory button
    const selectDirBtn = document.getElementById('selectDirBtn');
    if (selectDirBtn) {
        selectDirBtn.addEventListener('click', selectDownloadDirectory);
    }
    
    // Select Python path button
    const selectPythonBtn = document.getElementById('selectPythonBtn');
    if (selectPythonBtn) {
        selectPythonBtn.addEventListener('click', selectPythonPath);
    }
    
    // Notifications toggle
    const notificationsToggle = document.getElementById('notificationsToggle');
    if (notificationsToggle) {
        notificationsToggle.addEventListener('change', (e) => {
            updateSetting('notifications', e.target.checked);
        });
    }
    
    // Minimize to tray toggle
    const minimizeToTrayToggle = document.getElementById('minimizeToTrayToggle');
    if (minimizeToTrayToggle) {
        minimizeToTrayToggle.addEventListener('change', (e) => {
            updateSetting('minimizeToTray', e.target.checked);
        });
    }
    
    // Auto start toggle
    const autoStartToggle = document.getElementById('autoStartToggle');
    if (autoStartToggle) {
        autoStartToggle.addEventListener('change', (e) => {
            updateSetting('autoStart', e.target.checked);
        });
    }
    
    // Theme select
    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
            updateSetting('theme', e.target.value);
            applyTheme(e.target.value);
        });
        // Apply theme on load
        applyTheme(themeSelect.value);
    }
    
    // Export settings button
    const exportBtn = document.getElementById('exportSettingsBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', async () => {
            try {
                const result = await window.electronAPI.settings.export();
                if (result.success) {
                    showNotification('Settings exported successfully', 'success');
                } else if (!result.canceled) {
                    showNotification('Failed to export settings: ' + (result.error || 'Unknown error'), 'error');
                }
            } catch (err) {
                console.error('Export error:', err);
                showNotification('Failed to export settings: ' + err.message, 'error');
            }
        });
    }
    
    // Import settings button
    const importBtn = document.getElementById('importSettingsBtn');
    if (importBtn) {
        importBtn.addEventListener('click', async () => {
            if (!confirm('This will overwrite your current settings. Continue?')) {
                return;
            }
            try {
                const result = await window.electronAPI.settings.import();
                if (result.success) {
                    showNotification(`Settings imported successfully. ${result.imported.length} setting(s) updated.`, 'success');
                    // Reload settings
                    loadSettings();
                } else if (!result.canceled) {
                    showNotification('Failed to import settings: ' + (result.error || 'Unknown error'), 'error');
                }
            } catch (err) {
                console.error('Import error:', err);
                showNotification('Failed to import settings: ' + err.message, 'error');
            }
        });
    }
});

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

