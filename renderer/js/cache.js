/**
 * LRU (Least Recently Used) Cache implementation
 * For caching video metadata and thumbnails
 */

class LRUCache {
    constructor(maxSize = 100) {
        this.maxSize = maxSize;
        this.cache = new Map();
    }

    get(key) {
        if (!this.cache.has(key)) {
            return null;
        }

        // Move to end (most recently used)
        const value = this.cache.get(key);
        this.cache.delete(key);
        this.cache.set(key, value);
        
        return value;
    }

    set(key, value) {
        // Remove if exists
        if (this.cache.has(key)) {
            this.cache.delete(key);
        }

        // Add to end
        this.cache.set(key, value);

        // Remove oldest if over limit
        if (this.cache.size > this.maxSize) {
            const firstKey = this.cache.keys().next().value;
            this.cache.delete(firstKey);
        }
    }

    has(key) {
        return this.cache.has(key);
    }

    delete(key) {
        return this.cache.delete(key);
    }

    clear() {
        this.cache.clear();
    }

    get size() {
        return this.cache.size;
    }
}

/**
 * Video metadata cache manager
 */
class VideoMetadataCache {
    constructor() {
        this.cache = new LRUCache(200); // Cache up to 200 video metadata
        this.thumbnailCache = new LRUCache(100); // Cache up to 100 thumbnails
    }

    // Get video metadata
    getVideoMetadata(url) {
        const normalizedUrl = this.normalizeUrl(url);
        return this.cache.get(normalizedUrl);
    }

    // Set video metadata
    setVideoMetadata(url, metadata) {
        const normalizedUrl = this.normalizeUrl(url);
        const cacheData = {
            ...metadata,
            cachedAt: Date.now(),
            expiresAt: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
        };
        this.cache.set(normalizedUrl, cacheData);
    }

    // Get thumbnail
    getThumbnail(url) {
        const normalizedUrl = this.normalizeUrl(url);
        return this.thumbnailCache.get(normalizedUrl);
    }

    // Set thumbnail
    setThumbnail(url, thumbnailData) {
        const normalizedUrl = this.normalizeUrl(url);
        this.thumbnailCache.set(normalizedUrl, {
            data: thumbnailData,
            cachedAt: Date.now(),
        });
    }

    // Check if cached data is still valid
    isValid(cachedData) {
        if (!cachedData) return false;
        if (!cachedData.expiresAt) return true; // No expiry
        return Date.now() < cachedData.expiresAt;
    }

    // Clear expired entries
    clearExpired() {
        let cleared = 0;
        
        for (const [key, value] of this.cache.cache.entries()) {
            if (!this.isValid(value)) {
                this.cache.delete(key);
                cleared++;
            }
        }
        
        return cleared;
    }

    // Normalize URL for consistent caching
    normalizeUrl(url) {
        try {
            // Remove query parameters except v (video ID) or list (playlist ID)
            const urlObj = new URL(url);
            const videoId = urlObj.searchParams.get('v');
            const listId = urlObj.searchParams.get('list');
            
            if (videoId) {
                return `https://www.youtube.com/watch?v=${videoId}`;
            } else if (listId) {
                return `https://www.youtube.com/playlist?list=${listId}`;
            }
            
            return url;
        } catch {
            return url;
        }
    }

    // Get cache statistics
    getStats() {
        return {
            metadataCount: this.cache.size,
            thumbnailCount: this.thumbnailCache.size,
            metadataCapacity: this.cache.maxSize,
            thumbnailCapacity: this.thumbnailCache.maxSize,
        };
    }

    // Clear all caches
    clear() {
        this.cache.clear();
        this.thumbnailCache.clear();
    }
}

// Export for Node.js (main process)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LRUCache, VideoMetadataCache };
}

// Export for browser (renderer process)
if (typeof window !== 'undefined') {
    window.LRUCache = LRUCache;
    window.VideoMetadataCache = VideoMetadataCache;
}
