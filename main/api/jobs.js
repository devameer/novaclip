const crypto = require('crypto');

// Get all jobs
function getAll(database) {
  const jobs = database.getAllJobs();
  const config = require('../utils/config');
  
  return {
    jobs,
    quality_presets: config.qualityPresets,
    cookies_options: config.cookiesOptions,
    ffmpeg_available: config.checkFFmpeg(),
  };
}

// Enqueue new job
function enqueue(database, queueManager, data) {
  const { url, quality, cookies_mode, cookies_profile, download_type, playlist_numbering, title, selected_video_ids } = data;
  
  // Validate URL
  try {
    new URL(url);
  } catch {
    throw new Error('Invalid URL');
  }
  
  // Generate job ID
  const jobId = crypto.randomBytes(8).toString('hex');
  const now = new Date().toISOString();
  
  // Get cookies path if needed
  const config = require('../utils/config');
  let cookiesPath = null;
  if (cookies_mode === 'cookies_txt') {
    cookiesPath = config.getCookiesPath();
  }
  
  const jobData = {
    id: jobId,
    url,
    title: title || null, // Add title if provided
    quality: quality || config.qualityPresets[0].id,
    download_type: download_type || 'single',
    playlist_numbering: playlist_numbering || 'yes',
    status: 'pending',
    progress: 0,
    cookies_mode: cookies_mode || 'none',
    cookies_profile: cookies_profile || null,
    cookies_path: cookiesPath,
    selected_video_ids: selected_video_ids || null, // Array of video IDs to download (null = all videos)
    created_at: now,
    updated_at: now,
  };
  
  // Save job
  database.createJob(jobData);
  
  // Add to queue - pass the full job object
  queueManager.enqueueJob(jobId, jobData);
  
  return { job: jobData };
}

// Cancel job
function cancel(database, downloadWorker, jobId) {
  const job = database.getJob(jobId);
  if (!job) {
    throw new Error('Job not found');
  }
  
  // Allow canceling pending, running, processing, and paused jobs
  if (!['pending', 'running', 'processing', 'paused'].includes(job.status)) {
    throw new Error(`Cannot cancel job with status: ${job.status}`);
  }
  
  // Update job status to cancelled (not failed)
  database.updateJob(jobId, {
    status: 'cancelled',
    error: null, // Don't show error for cancelled jobs
  });
  
  // Cancel in worker if running or paused
  if (downloadWorker) {
    downloadWorker.cancelJob(jobId);
  }
  
  return { job: database.getJob(jobId) };
}

// Pause job
function pause(database, downloadWorker, jobId) {
  const job = database.getJob(jobId);
  if (!job) {
    throw new Error('Job not found');
  }
  
  if (!['pending', 'running', 'processing'].includes(job.status)) {
    throw new Error(`Cannot pause job with status: ${job.status}`);
  }
  
  // Update job status
  database.updateJob(jobId, {
    status: 'paused',
  });
  
  // Pause in worker if running
  if (downloadWorker) {
    downloadWorker.pauseJob(jobId);
  }
  
  return { job: database.getJob(jobId) };
}

// Resume job
function resume(database, queueManager, downloadWorker, jobId) {
  const job = database.getJob(jobId);
  if (!job) {
    throw new Error('Job not found');
  }
  
  if (job.status !== 'paused') {
    throw new Error(`Cannot resume job with status: ${job.status}`);
  }
  
  // Use worker's resume method which handles re-queuing properly
  if (downloadWorker) {
    downloadWorker.resumeJob(jobId);
  } else {
    // Fallback: manual resume
    database.updateJob(jobId, {
      status: 'pending',
      error: null,
    });
    queueManager.enqueueJob(jobId, job);
  }
  
  return { job: database.getJob(jobId) };
}

// Delete job
function deleteJob(database, jobId) {
  const job = database.getJob(jobId);
  if (!job) {
    throw new Error('Job not found');
  }
  
  database.deleteJob(jobId);
  
  return { success: true };
}

module.exports = {
  getAll,
  enqueue,
  cancel,
  pause,
  resume,
  deleteJob,
};

