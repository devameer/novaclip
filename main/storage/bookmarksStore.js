const Store = require('electron-store');

let store = null;

function initBookmarksStorage() {
  store = new Store({
    name: 'bookmarks',
    defaults: {
      bookmarks: []
    }
  });
  
  return {
    // Get all bookmarks
    getAllBookmarks: () => {
      const bookmarks = store.get('bookmarks', []);
      return bookmarks.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    },
    
    // Add bookmark
    addBookmark: (bookmarkData) => {
      const bookmarks = store.get('bookmarks', []);
      
      // Check if URL already exists
      if (bookmarks.some(b => b.url === bookmarkData.url)) {
        throw new Error('Bookmark already exists');
      }
      
      const bookmark = {
        id: bookmarkData.id || require('crypto').randomBytes(8).toString('hex'),
        url: bookmarkData.url,
        title: bookmarkData.title || bookmarkData.url,
        download_type: bookmarkData.download_type || 'single',
        quality: bookmarkData.quality || 'bestvideo+bestaudio/best',
        thumbnail: bookmarkData.thumbnail || '',
        duration: bookmarkData.duration || 0,
        total_duration: bookmarkData.total_duration || 0,
        video_count: bookmarkData.video_count || 0,
        uploader: bookmarkData.uploader || '',
        created_at: new Date().toISOString(),
      };
      
      bookmarks.push(bookmark);
      store.set('bookmarks', bookmarks);
      
      return bookmark;
    },
    
    // Delete bookmark
    deleteBookmark: (bookmarkId) => {
      const bookmarks = store.get('bookmarks', []);
      const filtered = bookmarks.filter(b => b.id !== bookmarkId);
      store.set('bookmarks', filtered);
    },
    
    // Get bookmark by URL
    getBookmarkByUrl: (url) => {
      const bookmarks = store.get('bookmarks', []);
      return bookmarks.find(b => b.url === url);
    },
  };
}

module.exports = { initBookmarksStorage };

