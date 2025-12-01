const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const { initLogger } = require('../utils/logger');

const logger = initLogger();

let db = null;

/**
 * Initialize SQLite database
 */
function initDatabase() {
    try {
        // Get database path in user data directory
        const userDataPath = app.getPath('userData');
        const dbPath = path.join(userDataPath, 'novaclip.db');
        
        logger.info('Initializing database at:', dbPath);
        
        // Create database connection
        db = new Database(dbPath, {
            verbose: process.argv.includes('--dev') ? logger.debug : null
        });
        
        // Enable WAL mode for better concurrency
        db.pragma('journal_mode = WAL');
        db.pragma('synchronous = NORMAL');
        db.pragma('foreign_keys = ON');
        
        // Read and execute schema
        const schemaPath = path.join(__dirname, 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        db.exec(schema);
        
        logger.info('Database initialized successfully');
        
        return createDatabaseAPI();
    } catch (error) {
        logger.error('Failed to initialize database:', error);
        throw error;
    }
}

/**
 * Create database API with all operations
 */
function createDatabaseAPI() {
    // Prepared statements for better performance
    const statements = {
        // Jobs
        getAllJobs: db.prepare('SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?'),
        getJob: db.prepare('SELECT * FROM jobs WHERE id = ?'),
        createJob: db.prepare(`
            INSERT INTO jobs (
                id, url, title, quality, status, progress, download_type, 
                playlist_numbering, cookies_mode, cookies_profile, cookies_path,
                selected_video_ids, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `),
        updateJob: db.prepare(`
            UPDATE jobs SET 
                title = COALESCE(?, title),
                status = COALESCE(?, status),
                progress = COALESCE(?, progress),
                speed = ?,
                eta = ?,
                error = ?,
                filepath = ?,
                filename = ?,
                output_url = ?,
                updated_at = ?
            WHERE id = ?
        `),
        deleteJob: db.prepare('DELETE FROM jobs WHERE id = ?'),
        getJobsByStatus: db.prepare('SELECT * FROM jobs WHERE status = ? ORDER BY created_at DESC'),
        
        // Bookmarks
        getAllBookmarks: db.prepare('SELECT * FROM bookmarks ORDER BY created_at DESC'),
        getBookmark: db.prepare('SELECT * FROM bookmarks WHERE id = ?'),
        createBookmark: db.prepare('INSERT INTO bookmarks (id, url, title, thumbnail, created_at) VALUES (?, ?, ?, ?, ?)'),
        deleteBookmark: db.prepare('DELETE FROM bookmarks WHERE id = ?'),
        
        // Settings
        getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
        setSetting: db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)'),
        
        // History
        createHistory: db.prepare(`
            INSERT INTO history (id, url, title, quality, status, filepath, filename, download_type, created_at, completed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `),
        getAllHistory: db.prepare('SELECT * FROM history ORDER BY completed_at DESC LIMIT ?'),
        deleteHistory: db.prepare('DELETE FROM history WHERE id = ?'),
    };
    
    return {
        // Jobs operations
        getAllJobs: (limit = 200) => {
            try {
                const jobs = statements.getAllJobs.all(limit);
                return jobs.map(job => ({
                    ...job,
                    progress: job.progress || 0,
                    selected_video_ids: job.selected_video_ids ? JSON.parse(job.selected_video_ids) : null,
                }));
            } catch (error) {
                logger.error('Error getting all jobs:', error);
                return [];
            }
        },
        
        getJob: (jobId) => {
            try {
                const job = statements.getJob.get(jobId);
                if (!job) return null;
                return {
                    ...job,
                    progress: job.progress || 0,
                    selected_video_ids: job.selected_video_ids ? JSON.parse(job.selected_video_ids) : null,
                };
            } catch (error) {
                logger.error('Error getting job:', error);
                return null;
            }
        },
        
        createJob: (jobData) => {
            try {
                const now = new Date().toISOString();
                const selectedVideoIds = jobData.selected_video_ids ? JSON.stringify(jobData.selected_video_ids) : null;
                
                statements.createJob.run(
                    jobData.id,
                    jobData.url,
                    jobData.title || null,
                    jobData.quality,
                    jobData.status || 'pending',
                    jobData.progress || 0,
                    jobData.download_type || 'single',
                    jobData.playlist_numbering || 'yes',
                    jobData.cookies_mode || 'none',
                    jobData.cookies_profile || null,
                    jobData.cookies_path || null,
                    selectedVideoIds,
                    now,
                    now
                );
                
                return jobData.id;
            } catch (error) {
                logger.error('Error creating job:', error);
                throw error;
            }
        },
        
        updateJob: (jobId, updates) => {
            try {
                const now = new Date().toISOString();
                
                statements.updateJob.run(
                    updates.title !== undefined ? updates.title : null,
                    updates.status !== undefined ? updates.status : null,
                    updates.progress !== undefined ? updates.progress : null,
                    updates.speed !== undefined ? updates.speed : null,
                    updates.eta !== undefined ? updates.eta : null,
                    updates.error !== undefined ? updates.error : null,
                    updates.filepath !== undefined ? updates.filepath : null,
                    updates.filename !== undefined ? updates.filename : null,
                    updates.output_url !== undefined ? updates.output_url : null,
                    now,
                    jobId
                );
            } catch (error) {
                logger.error('Error updating job:', error);
                throw error;
            }
        },
        
        deleteJob: (jobId) => {
            try {
                statements.deleteJob.run(jobId);
            } catch (error) {
                logger.error('Error deleting job:', error);
                throw error;
            }
        },
        
        getJobsByStatus: (status) => {
            try {
                const jobs = statements.getJobsByStatus.all(status);
                return jobs.map(job => ({
                    ...job,
                    progress: job.progress || 0,
                    selected_video_ids: job.selected_video_ids ? JSON.parse(job.selected_video_ids) : null,
                }));
            } catch (error) {
                logger.error('Error getting jobs by status:', error);
                return [];
            }
        },
        
        // Bookmarks operations
        getAllBookmarks: () => {
            try {
                return statements.getAllBookmarks.all();
            } catch (error) {
                logger.error('Error getting bookmarks:', error);
                return [];
            }
        },
        
        getBookmark: (id) => {
            try {
                return statements.getBookmark.get(id);
            } catch (error) {
                logger.error('Error getting bookmark:', error);
                return null;
            }
        },
        
        createBookmark: (bookmarkData) => {
            try {
                const now = new Date().toISOString();
                statements.createBookmark.run(
                    bookmarkData.id,
                    bookmarkData.url,
                    bookmarkData.title || null,
                    bookmarkData.thumbnail || null,
                    now
                );
                return bookmarkData.id;
            } catch (error) {
                logger.error('Error creating bookmark:', error);
                throw error;
            }
        },
        
        deleteBookmark: (id) => {
            try {
                statements.deleteBookmark.run(id);
            } catch (error) {
                logger.error('Error deleting bookmark:', error);
                throw error;
            }
        },
        
        // Settings operations
        getSetting: (key, defaultValue = null) => {
            try {
                const result = statements.getSetting.get(key);
                if (!result) return defaultValue;
                try {
                    return JSON.parse(result.value);
                } catch {
                    return result.value;
                }
            } catch (error) {
                logger.error('Error getting setting:', error);
                return defaultValue;
            }
        },
        
        setSetting: (key, value) => {
            try {
                const now = new Date().toISOString();
                const valueStr = typeof value === 'string' ? value : JSON.stringify(value);
                statements.setSetting.run(key, valueStr, now);
            } catch (error) {
                logger.error('Error setting setting:', error);
                throw error;
            }
        },
        
        // History operations
        createHistory: (historyData) => {
            try {
                const now = new Date().toISOString();
                statements.createHistory.run(
                    historyData.id,
                    historyData.url,
                    historyData.title || null,
                    historyData.quality,
                    historyData.status,
                    historyData.filepath || null,
                    historyData.filename || null,
                    historyData.download_type || 'single',
                    now,
                    historyData.completed_at || now
                );
                return historyData.id;
            } catch (error) {
                logger.error('Error creating history:', error);
                throw error;
            }
        },
        
        getAllHistory: (limit = 500) => {
            try {
                return statements.getAllHistory.all(limit);
            } catch (error) {
                logger.error('Error getting history:', error);
                return [];
            }
        },
        
        deleteHistory: (id) => {
            try {
                statements.deleteHistory.run(id);
            } catch (error) {
                logger.error('Error deleting history:', error);
                throw error;
            }
        },
        
        // Close database
        close: () => {
            if (db) {
                db.close();
                logger.info('Database closed');
            }
        },
        
        // Get raw database instance (for advanced operations)
        getDB: () => db,
    };
}

module.exports = { initDatabase };
