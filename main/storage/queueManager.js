const { EventEmitter } = require('events');

function initQueueManager(database) {
  const queueEmitter = new EventEmitter();
  let processing = false;
  const processingJobs = new Set(); // Track jobs currently being processed
  
  // Add job to queue
  function enqueueJob(jobId, jobData = null, priority = 0) {
    // Job is already in jobs table, just notify
    queueEmitter.emit('job:enqueued', { jobId, priority });
    // If jobData provided, emit ready event immediately
    if (jobData && !processingJobs.has(jobId)) {
      processingJobs.add(jobId);
      queueEmitter.emit('job:ready', jobData);
    } else {
      processQueue();
    }
  }
  
  // Remove job from queue
  function dequeueJob(jobId) {
    processingJobs.delete(jobId);
    queueEmitter.emit('job:dequeued', { jobId });
  }
  
  // Process queue
  async function processQueue() {
    if (processing) return;
    processing = true;
    
    try {
      // Get pending jobs from database
      const pendingJobs = database.getJobsByStatus('pending');
      
      if (pendingJobs.length > 0) {
        // Filter out jobs already being processed
        const availableJobs = pendingJobs.filter(job => !processingJobs.has(job.id));
        
        if (availableJobs.length > 0) {
          // Sort by created_at (FIFO)
          availableJobs.sort((a, b) => 
            new Date(a.created_at) - new Date(b.created_at)
          );
          
          // Emit only the first available job
          const job = availableJobs[0];
          processingJobs.add(job.id);
          queueEmitter.emit('job:ready', job);
        }
      }
    } catch (error) {
      console.error('Queue processing error:', error);
    } finally {
      processing = false;
    }
  }
  
  // Mark job as completed (remove from processing set)
  function markJobCompleted(jobId) {
    processingJobs.delete(jobId);
  }
  
  // Start queue processor
  function start() {
    // Process queue every second
    setInterval(() => {
      processQueue();
    }, 1000);
    
    // Initial process
    processQueue();
  }
  
  return {
    enqueueJob,
    dequeueJob,
    processQueue,
    markJobCompleted,
    start,
    on: (event, callback) => queueEmitter.on(event, callback),
    off: (event, callback) => queueEmitter.off(event, callback),
    emit: (event, data) => queueEmitter.emit(event, data),
  };
}

module.exports = { initQueueManager };
