const { spawn } = require('child_process');
const path = require('path');
const { EventEmitter } = require('events');
const { getPythonPath, getPythonScriptsDir, getDownloadDir, getCookiesPath, workerConcurrency, clearPythonPathCache } = require('../utils/config');
const { initLogger } = require('../utils/logger');

// Initialize logger
const logger = initLogger();

class DownloadWorker extends EventEmitter {
    constructor(database, queueManager) {
        super();
        this.database = database;
        this.queueManager = queueManager;
        this.activeJobs = new Map(); // jobId -> process
        
        // Get concurrency from settings or use default from config
        const config = require('../utils/config');
        this.maxConcurrency = config.workerConcurrency;
        this.running = false;
        
        // Setup queue listener
        this.queueManager.on('job:ready', (job) => {
            this.processJob(job);
        });
    }
    
    // Method to update concurrency dynamically
    updateConcurrency(newConcurrency) {
        const config = require('../utils/config');
        if (newConcurrency >= config.minConcurrency && newConcurrency <= config.maxConcurrency) {
            this.maxConcurrency = newConcurrency;
            logger.info(`Updated max concurrency to: ${this.maxConcurrency}`);
            // Process queue in case we can now run more jobs
            this.queueManager.processQueue();
        }
    }
    
    async start() {
        this.running = true;
        logger.info('Download worker started');
    }
    
    async stop() {
        this.running = false;
        // Cancel all active jobs
        for (const [jobId, process] of this.activeJobs.entries()) {
            try {
                process.kill('SIGTERM');
            } catch (error) {
                logger.error(`Error killing process for job ${jobId}:`, error);
            }
        }
        this.activeJobs.clear();
        logger.info('Download worker stopped');
    }
    
    async processJob(job) {
        // Check concurrency limit
        if (this.activeJobs.size >= this.maxConcurrency) {
            logger.debug(`Max concurrency reached (${this.maxConcurrency}), skipping job ${job.id}`);
            return;
        }
        
        // Check if job is already being processed
        if (this.activeJobs.has(job.id)) {
            return;
        }
        
        // Check job status - allow pending jobs and paused jobs that are being resumed
        const currentJob = this.database.getJob(job.id);
        if (!currentJob || (currentJob.status !== 'pending' && currentJob.status !== 'paused')) {
            return;
        }
        
        // Update job status to running
        this.database.updateJob(job.id, {
            status: 'running',
        });
        this.emit('job:update', this.database.getJob(job.id));
        
        // Start Python worker process
        let pythonPath;
        try {
            pythonPath = getPythonPath();
        } catch (error) {
            // Update job status to failed
            this.database.updateJob(job.id, {
                status: 'failed',
                error: `Python not found: ${error.message}. Please configure Python path in Settings.`,
            });
            this.emit('job:update', this.database.getJob(job.id));
            return;
        }
        
        const scriptPath = path.join(getPythonScriptsDir(), 'download_job.py');
        const downloadDir = getDownloadDir();
        const cookiesPath = getCookiesPath();
        
        // Normalize path for Windows (use forward slashes or backslashes consistently)
        const normalizedDownloadDir = path.resolve(downloadDir);
        
        logger.debug(`Using download directory: ${normalizedDownloadDir}`);
        
        // Prepare environment variables
        const env = {
            ...process.env,
            OUTPUT_DIR: normalizedDownloadDir,
            DOWNLOAD_BASE_URL: 'file://' + normalizedDownloadDir.replace(/\\/g, '/'),
            LOG_LEVEL: 'INFO',
        };
        
        // Get quality preset to check if it's audio format
        const config = require('../utils/config');
        const qualityPreset = config.qualityPresets.find(p => p.id === job.quality);
        const audioFormat = qualityPreset?.format || null;

        // Prepare job data for Python script
        const jobData = {
            id: job.id,
            url: job.url,
            quality: job.quality || 'bestvideo+bestaudio/best',
            download_type: job.download_type || 'single',
            playlist_numbering: job.playlist_numbering || 'yes',
            cookies_mode: job.cookies_mode || 'none',
            cookies_profile: job.cookies_profile || null,
            cookies_path: job.cookies_mode === 'cookies_txt' ? (job.cookies_path || cookiesPath) : null,
            selected_video_ids: job.selected_video_ids || null, // Array of video IDs to download
            audio_format: audioFormat, // MP3 format for audio downloads
        };
        
        // Pass job data as JSON argument
        const args = [
            scriptPath,
            JSON.stringify(jobData),
        ];
        
        logger.info(`Starting Python download for job ${job.id}`, {
            pythonPath,
            scriptPath,
            downloadDir,
            url: job.url
        });
        
        // Prepare spawn options
        const spawnOptions = {
            cwd: getPythonScriptsDir(),
            env: env,
            stdio: ['pipe', 'pipe', 'pipe']
        };
        
        // Use shell ONLY for commands (not absolute paths)
        const isAbsolutePath = path.isAbsolute(pythonPath);
        if (process.platform === 'win32' && !isAbsolutePath) {
            spawnOptions.shell = true;
        }
        
        logger.debug(`Using shell: ${!!spawnOptions.shell}`);
        
        const pythonProcess = spawn(pythonPath, args, spawnOptions);
        
        // Store process with job data for resume
        this.activeJobs.set(job.id, {
            process: pythonProcess,
            jobData: jobData,
        });
        
        let stdout = '';
        let stderr = '';
        
        pythonProcess.stdout.on('data', (data) => {
            const text = data.toString();
            stdout += text;
            logger.debug(`Python stdout (job ${job.id}):`, text);
            
            // Parse progress updates from stdout
            // Format: PROGRESS:{"job_id":"...","progress":50,"speed":"1.2MB/s","eta":"00:30"}
            const lines = text.split('\n');
            for (const line of lines) {
                if (line.startsWith('PROGRESS:')) {
                    try {
                        const progressData = JSON.parse(line.substring(9));
                        if (progressData.job_id === job.id) {
                            const currentJob = this.database.getJob(job.id);
                            // Only update if job is not paused
                            if (currentJob && currentJob.status !== 'paused') {
                                this.database.updateJob(job.id, {
                                    progress: progressData.progress || 0,
                                    speed: progressData.speed || null,
                                    eta: progressData.eta || null,
                                });
                                this.emit('job:progress', {
                                    id: job.id,
                                    progress: progressData.progress,
                                    speed: progressData.speed,
                                    eta: progressData.eta,
                                });
                            }
                        }
                    } catch (error) {
                        logger.error('Error parsing progress:', error);
                    }
                } else if (line.startsWith('UPDATE:')) {
                    try {
                        const updateData = JSON.parse(line.substring(7));
                        if (updateData.job_id === job.id) {
                            // Update job with all fields from Python
                            const updates = {
                                status: updateData.status,
                                progress: updateData.progress || 0,
                            };
                            
                            if (updateData.title) updates.title = updateData.title;
                            if (updateData.filename) updates.filename = updateData.filename;
                            if (updateData.filepath) updates.filepath = updateData.filepath;
                            if (updateData.error) updates.error = updateData.error;
                            
                            this.database.updateJob(job.id, updates);
                            this.emit('job:update', this.database.getJob(job.id));
                        }
                    } catch (error) {
                        logger.error('Error parsing update:', error);
                    }
                }
            }
        });
        
        pythonProcess.stderr.on('data', (data) => {
            stderr += data.toString();
            logger.warn(`Python worker stderr (job ${job.id}):`, data.toString());
        });
        
        pythonProcess.on('close', (code) => {
            const jobEntry = this.activeJobs.get(job.id);
            if (jobEntry) {
                this.activeJobs.delete(job.id);
            }
            this.queueManager.markJobCompleted(job.id);
            
            const currentJobState = this.database.getJob(job.id);
            if (!currentJobState) {
                // Process next job in queue
                this.queueManager.processQueue();
                return; // Job was deleted
            }
            
            // If job was paused, don't mark as failed
            if (currentJobState.status === 'paused') {
                // Process next job in queue
                setTimeout(() => {
                    this.queueManager.processQueue();
                }, 500);
                return;
            }
            
            // Only update if status wasn't already updated by UPDATE messages
            const finalStatus = currentJobState.status;
            if (finalStatus === 'running' || finalStatus === 'processing') {
                if (code === 0) {
                    // Success - but check if already updated
                    if (finalStatus !== 'completed') {
                        this.database.updateJob(job.id, {
                            status: 'completed',
                            progress: 100,
                        });
                    }
                } else {
                    // Error
                    const errorMsg = stderr || `Process exited with code ${code}`;
                    this.database.updateJob(job.id, {
                        status: 'failed',
                        error: errorMsg.substring(0, 500), // Limit error length
                    });
                }
                this.emit('job:update', this.database.getJob(job.id));
            }
            
            // Process next job in queue
            setTimeout(() => {
                this.queueManager.processQueue();
            }, 500);
        });
        
        pythonProcess.on('error', (error) => {
            const jobEntry = this.activeJobs.get(job.id);
            if (jobEntry) {
                this.activeJobs.delete(job.id);
            }
            this.queueManager.markJobCompleted(job.id);
            logger.error(`Python worker error (job ${job.id}):`, error);
            
            const currentJobState = this.database.getJob(job.id);
            if (currentJobState && currentJobState.status !== 'paused') {
                let errorMessage = error.message;
                if (error && error.code === 'ENOENT') {
                    clearPythonPathCache();
                    errorMessage = 'Python executable not found. Install Python 3.x or set its path via Settings → Python Settings (see PYTHON_SETUP.md).';
                }
                this.database.updateJob(job.id, {
                    status: 'failed',
                    error: errorMessage,
                });
                this.emit('job:update', this.database.getJob(job.id));
            }
            
            // Process next job in queue
            setTimeout(() => {
                this.queueManager.processQueue();
            }, 500);
        });
    }
    
    cancelJob(jobId) {
        const jobEntry = this.activeJobs.get(jobId);
        if (jobEntry) {
            const process = (jobEntry.process || jobEntry);
            try {
                if (process && process.kill) {
                    const platform = require('process').platform;
                    // If paused on Unix, resume first then kill
                    if (platform !== 'win32') {
                        try {
                            process.kill('SIGCONT'); // Resume if paused
                        } catch (e) {
                            // Ignore if not paused
                        }
                    }
                    process.kill('SIGTERM');
                }
                this.activeJobs.delete(jobId);
                this.queueManager.markJobCompleted(jobId);
            } catch (error) {
                logger.error(`Error cancelling job ${jobId}:`, error);
            }
        }
        // Always remove from active jobs and mark as completed, even if not running
        this.activeJobs.delete(jobId);
        this.queueManager.markJobCompleted(jobId);
    }
    
    pauseJob(jobId) {
        const jobEntry = this.activeJobs.get(jobId);
        const currentJob = this.database.getJob(jobId);
        
        if (!currentJob) {
            return;
        }
        
        // Update job status to paused
        this.database.updateJob(jobId, {
            status: 'paused',
        });
        this.emit('job:update', this.database.getJob(jobId));
        
        if (jobEntry) {
            const process = (jobEntry.process || jobEntry);
            try {
                if (process && process.kill) {
                    // On Unix: Send SIGSTOP to pause the process
                    // On Windows: Kill the process (yt-dlp will resume automatically)
                    const platform = require('process').platform;
                    if (platform !== 'win32') {
                        process.kill('SIGSTOP');
                    } else {
                        // On Windows, terminate the process
                        // yt-dlp supports resume, so it will continue from where it stopped
                        process.kill('SIGTERM');
                        this.activeJobs.delete(jobId);
                        this.queueManager.markJobCompleted(jobId);
                    }
                }
            } catch (error) {
                logger.error(`Error pausing job ${jobId}:`, error);
            }
        }
    }
    
    resumeJob(jobId) {
        // Get job data
        const job = this.database.getJob(jobId);
        if (!job || job.status !== 'paused') {
            return;
        }
        
        const jobEntry = this.activeJobs.get(jobId);
        
        // If process is still running (Unix pause), resume it
        if (jobEntry) {
            const process = (jobEntry.process || jobEntry);
            try {
                if (process && process.kill) {
                    const platform = require('process').platform;
                    if (platform !== 'win32') {
                        // Send SIGCONT to resume
                        process.kill('SIGCONT');
                        // Update status back to running
                        this.database.updateJob(jobId, {
                            status: 'running',
                        });
                        this.emit('job:update', this.database.getJob(jobId));
                        return;
                    }
                }
            } catch (error) {
                logger.error(`Error resuming job ${jobId}:`, error);
            }
        }
        
        // If process was killed (Windows or error), restart it
        // Update status to pending and re-queue
        this.database.updateJob(jobId, {
            status: 'pending',
            error: null,
        });
        
        // Re-queue the job (will restart download from where it stopped)
        this.queueManager.enqueueJob(jobId, job);
        
        this.emit('job:update', this.database.getJob(jobId));
    }
}

async function initDownloadWorker(queueManager, database) {
    const worker = new DownloadWorker(database, queueManager);
    await worker.start();
    
    // Start queue manager
    queueManager.start();
    
    return worker;
}

module.exports = { initDownloadWorker };

