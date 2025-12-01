const Store = require('electron-store');
const { initDatabase } = require('./database');
const { initLogger } = require('../utils/logger');

const logger = initLogger();

/**
 * Migrate data from electron-store to SQLite
 */
async function migrateToSQLite() {
    try {
        logger.info('Starting migration from electron-store to SQLite...');
        
        // Initialize old stores
        const jobsStore = new Store({ name: 'jobs' });
        const bookmarksStore = new Store({ name: 'bookmarks' });
        const settingsStore = new Store({ name: 'settings' });
        
        // Initialize new SQLite database
        const db = initDatabase();
        
        // Migrate jobs
        const jobs = jobsStore.get('jobs', []);
        logger.info(`Migrating ${jobs.length} jobs...`);
        let jobCount = 0;
        for (const job of jobs) {
            try {
                db.createJob(job);
                jobCount++;
            } catch (error) {
                logger.warn(`Failed to migrate job ${job.id}:`, error.message);
            }
        }
        logger.info(`Successfully migrated ${jobCount}/${jobs.length} jobs`);
        
        // Migrate bookmarks
        const bookmarks = bookmarksStore.get('bookmarks', []);
        logger.info(`Migrating ${bookmarks.length} bookmarks...`);
        let bookmarkCount = 0;
        for (const bookmark of bookmarks) {
            try {
                db.createBookmark(bookmark);
                bookmarkCount++;
            } catch (error) {
                logger.warn(`Failed to migrate bookmark ${bookmark.id}:`, error.message);
            }
        }
        logger.info(`Successfully migrated ${bookmarkCount}/${bookmarks.length} bookmarks`);
        
        // Migrate settings
        const settings = settingsStore.store || {};
        logger.info(`Migrating ${Object.keys(settings).length} settings...`);
        let settingCount = 0;
        for (const [key, value] of Object.entries(settings)) {
            try {
                db.setSetting(key, value);
                settingCount++;
            } catch (error) {
                logger.warn(`Failed to migrate setting ${key}:`, error.message);
            }
        }
        logger.info(`Successfully migrated ${settingCount}/${Object.keys(settings).length} settings`);
        
        // Create backups of old stores
        logger.info('Creating backups of old stores...');
        const fs = require('fs');
        const path = require('path');
        const { app } = require('electron');
        
        const userDataPath = app.getPath('userData');
        const backupDir = path.join(userDataPath, 'backups');
        
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }
        
        const timestamp = new Date().toISOString().replace(/:/g, '-');
        
        // Backup jobs store
        const jobsPath = path.join(userDataPath, 'jobs.json');
        if (fs.existsSync(jobsPath)) {
            const backupPath = path.join(backupDir, `jobs-${timestamp}.json`);
            fs.copyFileSync(jobsPath, backupPath);
            logger.info(`Jobs backup created at: ${backupPath}`);
        }
        
        // Backup bookmarks store
        const bookmarksPath = path.join(userDataPath, 'bookmarks.json');
        if (fs.existsSync(bookmarksPath)) {
            const backupPath = path.join(backupDir, `bookmarks-${timestamp}.json`);
            fs.copyFileSync(bookmarksPath, backupPath);
            logger.info(`Bookmarks backup created at: ${backupPath}`);
        }
        
        // Backup settings store
        const settingsPath = path.join(userDataPath, 'settings.json');
        if (fs.existsSync(settingsPath)) {
            const backupPath = path.join(backupDir, `settings-${timestamp}.json`);
            fs.copyFileSync(settingsPath, backupPath);
            logger.info(`Settings backup created at: ${backupPath}`);
        }
        
        logger.info('Migration completed successfully!');
        logger.info('Old electron-store files have been backed up and can be safely deleted.');
        
        // Mark migration as complete
        db.setSetting('migration_completed', true);
        db.setSetting('migration_date', new Date().toISOString());
        
        return {
            success: true,
            stats: {
                jobs: jobCount,
                bookmarks: bookmarkCount,
                settings: settingCount,
            }
        };
    } catch (error) {
        logger.error('Migration failed:', error);
        throw error;
    }
}

/**
 * Check if migration is needed
 */
function needsMigration() {
    try {
        const Store = require('electron-store');
        const jobsStore = new Store({ name: 'jobs' });
        
        // Check if old store has data
        const jobs = jobsStore.get('jobs', []);
        
        // Check if migration was already completed
        try {
            const db = initDatabase();
            const migrationCompleted = db.getSetting('migration_completed', false);
            return !migrationCompleted && jobs.length > 0;
        } catch (error) {
            // Database doesn't exist yet, check if we have data to migrate
            return jobs.length > 0;
        }
    } catch (error) {
        logger.error('Error checking migration status:', error);
        return false;
    }
}

module.exports = { migrateToSQLite, needsMigration };
