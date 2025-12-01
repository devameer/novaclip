/**
 * Performance utilities for UI rendering optimization
 */

/**
 * Debounce function - delays execution until after wait milliseconds have elapsed
 * since the last time the function was invoked
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @returns {Function} Debounced function
 */
function debounce(func, wait = 300) {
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

/**
 * Throttle function - ensures function is called at most once per specified time period
 * @param {Function} func - Function to throttle
 * @param {number} limit - Minimum time between calls in milliseconds
 * @returns {Function} Throttled function
 */
function throttle(func, limit = 100) {
    let inThrottle;
    return function(...args) {
        if (!inThrottle) {
            func.apply(this, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

/**
 * Request animation frame wrapper for smooth rendering
 * @param {Function} callback - Function to call on next frame
 * @returns {number} Request ID
 */
function scheduleRender(callback) {
    return requestAnimationFrame(callback);
}

/**
 * Batch DOM updates to minimize reflows
 * @param {Function[]} updates - Array of update functions
 */
function batchDOMUpdates(updates) {
    requestAnimationFrame(() => {
        updates.forEach(update => update());
    });
}

/**
 * Simple memoization for expensive computations
 * @param {Function} fn - Function to memoize
 * @returns {Function} Memoized function
 */
function memoize(fn) {
    const cache = new Map();
    return function(...args) {
        const key = JSON.stringify(args);
        if (cache.has(key)) {
            return cache.get(key);
        }
        const result = fn.apply(this, args);
        cache.set(key, result);
        return result;
    };
}

// Export for use in main.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        debounce,
        throttle,
        scheduleRender,
        batchDOMUpdates,
        memoize,
    };
}
