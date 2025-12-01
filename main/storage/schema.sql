-- NovaClip Database Schema
-- SQLite database for jobs, bookmarks, and settings

-- Jobs table
CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    title TEXT,
    quality TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    progress REAL DEFAULT 0,
    speed TEXT,
    eta TEXT,
    error TEXT,
    download_type TEXT DEFAULT 'single',
    playlist_numbering TEXT DEFAULT 'yes',
    cookies_mode TEXT DEFAULT 'none',
    cookies_profile TEXT,
    cookies_path TEXT,
    selected_video_ids TEXT, -- JSON array
    filepath TEXT,
    filename TEXT,
    output_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_download_type ON jobs(download_type);

-- Bookmarks table
CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL UNIQUE,
    title TEXT,
    thumbnail TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_created_at ON bookmarks(created_at DESC);

-- Settings table (key-value store)
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- History table (for completed/failed downloads)
CREATE TABLE IF NOT EXISTS history (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    title TEXT,
    quality TEXT,
    status TEXT NOT NULL,
    filepath TEXT,
    filename TEXT,
    download_type TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_history_completed_at ON history(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_status ON history(status);
