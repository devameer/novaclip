// Bookmarks API - now uses database directly
let database = null;

function initBookmarks(db) {
  database = db;
}

// Get all bookmarks
function getAll() {
  if (!database) {
    throw new Error('Bookmarks not initialized - database is null');
  }
  return {
    bookmarks: database.getAllBookmarks()
  };
}

// Add bookmark
function add(data) {
  if (!database) {
    throw new Error('Bookmarks not initialized - database is null');
  }
  
  const crypto = require('crypto');
  const bookmarkId = crypto.randomBytes(8).toString('hex');
  
  const bookmarkData = {
    id: bookmarkId,
    url: data.url,
    title: data.title || null,
    thumbnail: data.thumbnail || null,
  };
  
  database.createBookmark(bookmarkData);
  
  return { bookmark: bookmarkData };
}

// Delete bookmark
function remove(bookmarkId) {
  if (!database) {
    throw new Error('Bookmarks not initialized - database is null');
  }
  database.deleteBookmark(bookmarkId);
  return { success: true };
}

// Check if URL is bookmarked
function check(url) {
  if (!database) {
    throw new Error('Bookmarks not initialized - database is null');
  }
  // Get all bookmarks and find by URL
  const bookmarks = database.getAllBookmarks();
  const bookmark = bookmarks.find(b => b.url === url);
  return { isBookmarked: !!bookmark, bookmark };
}

module.exports = {
  initBookmarks,
  getAll,
  add,
  remove,
  check,
};
