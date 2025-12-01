const { clipboard } = require('electron');
const { EventEmitter } = require('events');

/**
 * Clipboard monitor for detecting YouTube URLs
 */
class ClipboardMonitor extends EventEmitter {
    constructor(interval = 1000) {
        super();
        this.interval = interval;
        this.lastClipboard = '';
        this.running = false;
        this.timer = null;
        this.enabled = false;
    }

    // YouTube URL patterns
    static YOUTUBE_PATTERNS = [
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]+)/,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/playlist\?list=([a-zA-Z0-9_-]+)/,
        /(?:https?:\/\/)?youtu\.be\/([a-zA-Z0-9_-]+)/,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/,
    ];

    start() {
        if (this.running) return;
        
        this.running = true;
        this.lastClipboard = clipboard.readText();
        
        this.timer = setInterval(() => {
            this.check();
        }, this.interval);
        
        console.log('[ClipboardMonitor] Started');
    }

    stop() {
        if (!this.running) return;
        
        this.running = false;
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        
        console.log('[ClipboardMonitor] Stopped');
    }

    check() {
        if (!this.enabled) return;
        
        try {
            const currentClipboard = clipboard.readText();
            
            // Check if clipboard changed
            if (currentClipboard !== this.lastClipboard) {
                this.lastClipboard = currentClipboard;
                
                // Check if it's a YouTube URL
                const url = this.detectYouTubeUrl(currentClipboard);
                if (url) {
                    console.log('[ClipboardMonitor] YouTube URL detected:', url);
                    this.emit('youtube-url-detected', url);
                }
            }
        } catch (error) {
            console.error('[ClipboardMonitor] Error checking clipboard:', error);
        }
    }

    detectYouTubeUrl(text) {
        if (!text || typeof text !== 'string') return null;
        
        // Trim and check length
        text = text.trim();
        if (text.length === 0 || text.length > 500) return null;
        
        // Test against patterns
        for (const pattern of ClipboardMonitor.YOUTUBE_PATTERNS) {
            const match = text.match(pattern);
            if (match) {
                return text;
            }
        }
        
        return null;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        console.log(`[ClipboardMonitor] ${enabled ? 'Enabled' : 'Disabled'}`);
    }

    isEnabled() {
        return this.enabled;
    }

    isRunning() {
        return this.running;
    }
}

module.exports = { ClipboardMonitor };
