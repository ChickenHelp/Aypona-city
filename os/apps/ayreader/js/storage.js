/* =========================================================
   storage.js — IndexedDB wrapper
   Object stores:
     - books      : { id, name, type, blob, cover, addedAt, lastOpenedAt, favorite }
     - progress   : { bookId, position, percent, updatedAt }
     - bookmarks  : { id (auto), bookId, position, label, createdAt }
     - settings   : { key, value }
   All async functions return Promises. We expose a global `Store` object.
   ========================================================= */
(function () {
  'use strict';

  const DB_NAME    = 'aypona-reader';
  const DB_VERSION = 1;
  let dbPromise    = null;

  /** Open (or upgrade) the database. Idempotent. */
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('books')) {
          const s = db.createObjectStore('books', { keyPath: 'id' });
          s.createIndex('lastOpenedAt', 'lastOpenedAt');
          s.createIndex('favorite', 'favorite');
        }
        if (!db.objectStoreNames.contains('progress')) {
          db.createObjectStore('progress', { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const s = db.createObjectStore('bookmarks', { keyPath: 'id', autoIncrement: true });
          s.createIndex('bookId', 'bookId');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => reject(req.error);
    });
    return dbPromise;
  }

  /**
   * Run a transaction on the given store and return the result of `op(store)`.
   * `op` may return either a request or a value.
   */
  function tx(storeName, mode, op) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store       = transaction.objectStore(storeName);
      let result;
      try {
        const r = op(store);
        if (r && typeof r.onsuccess !== 'undefined') {
          // It's an IDBRequest
          r.onsuccess = () => { result = r.result; };
          r.onerror   = () => reject(r.error);
        } else {
          result = r;
        }
      } catch (err) { reject(err); return; }
      transaction.oncomplete = () => resolve(result);
      transaction.onerror    = () => reject(transaction.error);
      transaction.onabort    = () => reject(transaction.error);
    }));
  }

  /* -------------- Books -------------- */

  async function addBook(book) { return tx('books', 'readwrite', s => s.put(book)); }

  async function getBook(id) { return tx('books', 'readonly', s => s.get(id)); }

  async function getAllBooks() {
    return tx('books', 'readonly', store => new Promise((res, rej) => {
      const out = [];
      const req = store.openCursor();
      req.onsuccess = (e) => {
        const c = e.target.result;
        if (c) { out.push(c.value); c.continue(); }
        else   { res(out); }
      };
      req.onerror = () => rej(req.error);
    }));
  }

  async function deleteBook(id) {
    await tx('books',     'readwrite', s => s.delete(id));
    await tx('progress',  'readwrite', s => s.delete(id));
    // Delete all bookmarks for this book
    await tx('bookmarks', 'readwrite', store => new Promise((res, rej) => {
      const idx = store.index('bookId');
      const req = idx.openCursor(IDBKeyRange.only(id));
      req.onsuccess = (e) => {
        const c = e.target.result;
        if (c) { c.delete(); c.continue(); }
        else { res(); }
      };
      req.onerror = () => rej(req.error);
    }));
  }

  async function updateBook(id, patch) {
    const b = await getBook(id);
    if (!b) return null;
    Object.assign(b, patch);
    await addBook(b);
    return b;
  }

  /* -------------- Progress -------------- */

  async function getProgress(bookId) { return tx('progress', 'readonly',  s => s.get(bookId)); }

  async function saveProgress(bookId, position, percent) {
    return tx('progress', 'readwrite', s => s.put({
      bookId,
      position,
      percent: typeof percent === 'number' ? percent : 0,
      updatedAt: Date.now(),
    }));
  }

  /* -------------- Bookmarks -------------- */

  async function addBookmark(bookId, position, label) {
    return tx('bookmarks', 'readwrite', s => s.add({
      bookId, position, label: label || '',
      createdAt: Date.now(),
    }));
  }

  async function getBookmarks(bookId) {
    return tx('bookmarks', 'readonly', store => new Promise((res, rej) => {
      const idx = store.index('bookId');
      const out = [];
      const req = idx.openCursor(IDBKeyRange.only(bookId));
      req.onsuccess = (e) => {
        const c = e.target.result;
        if (c) { out.push(c.value); c.continue(); }
        else { res(out); }
      };
      req.onerror = () => rej(req.error);
    }));
  }

  async function deleteBookmark(id) {
    return tx('bookmarks', 'readwrite', s => s.delete(id));
  }

  async function findBookmarkAt(bookId, position) {
    const all = await getBookmarks(bookId);
    return all.find(b => String(b.position) === String(position));
  }

  /* -------------- Settings -------------- */

  async function getSetting(key, fallback) {
    const v = await tx('settings', 'readonly', s => s.get(key));
    return v ? v.value : fallback;
  }

  async function setSetting(key, value) {
    return tx('settings', 'readwrite', s => s.put({ key, value }));
  }

  /* -------------- Reset everything -------------- */

  async function resetAll() {
    await tx('books',     'readwrite', s => s.clear());
    await tx('progress',  'readwrite', s => s.clear());
    await tx('bookmarks', 'readwrite', s => s.clear());
    // We keep settings (theme prefs) on purpose
  }

  /* -------------- Expose -------------- */
  window.Store = {
    addBook, getBook, getAllBooks, deleteBook, updateBook,
    getProgress, saveProgress,
    addBookmark, getBookmarks, deleteBookmark, findBookmarkAt,
    getSetting, setSetting,
    resetAll,
  };
})();
