const Store = require('electron-store');

let store = null;

function initStorage() {
  // Initialize electron-store
  store = new Store({
    name: 'jobs',
    defaults: {
      jobs: []
    }
  });
  
  return {
    // Get all jobs
    getAllJobs: () => {
      const jobs = store.get('jobs', []);
      // Sort by created_at DESC and limit to 200
      return jobs
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 200)
        .map(job => ({
          ...job,
          progress: job.progress || 0,
        }));
    },
    
    // Get job by ID
    getJob: (jobId) => {
      const jobs = store.get('jobs', []);
      const job = jobs.find(j => j.id === jobId);
      if (!job) return null;
      return {
        ...job,
        progress: job.progress || 0,
      };
    },
    
    // Create job
    createJob: (jobData) => {
      const jobs = store.get('jobs', []);
      const now = new Date().toISOString();
      
      const job = {
        ...jobData,
        status: jobData.status || 'pending',
        progress: jobData.progress || 0,
        download_type: jobData.download_type || 'single',
        playlist_numbering: jobData.playlist_numbering || 'yes',
        cookies_mode: jobData.cookies_mode || 'none',
        cookies_profile: jobData.cookies_profile || null,
        cookies_path: jobData.cookies_path || null,
        created_at: now,
        updated_at: now,
      };
      
      jobs.push(job);
      store.set('jobs', jobs);
      
      return jobData.id;
    },
    
    // Update job
    updateJob: (jobId, updates) => {
      const jobs = store.get('jobs', []);
      const index = jobs.findIndex(j => j.id === jobId);
      
      if (index === -1) return;
      
      jobs[index] = {
        ...jobs[index],
        ...updates,
        updated_at: new Date().toISOString(),
      };
      
      store.set('jobs', jobs);
    },
    
    // Delete job
    deleteJob: (jobId) => {
      const jobs = store.get('jobs', []);
      const filtered = jobs.filter(j => j.id !== jobId);
      store.set('jobs', filtered);
    },
    
    // Get jobs by status
    getJobsByStatus: (status) => {
      const jobs = store.get('jobs', []);
      return jobs
        .filter(j => j.status === status)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map(job => ({
          ...job,
          progress: job.progress || 0,
        }));
    },
    
    // Close database (no-op for electron-store)
    close: () => {
      // electron-store doesn't need explicit closing
    }
  };
}

module.exports = { initStorage };
