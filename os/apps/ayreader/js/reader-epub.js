/* =========================================================
   reader-epub.js — EPUB rendering using epub.js
   Strategy: paginated horizontal flow, à la Apple Books.
   ========================================================= */
(function () {
  'use strict';

  const container = document.getElementById('epub-container');
  const viewer    = document.getElementById('epub-viewer');
  const tapPrev   = document.getElementById('epub-prev');
  const tapNext   = document.getElementById('epub-next');

  /* ---------- State ---------- */
  let book      = null;       // ePub instance
  let rendition = null;       // ePub rendition
  let bookId    = null;
  let percent   = 0;
  let currentLoc = null;
  let saveTimer = null;
  let prefs = {
    fontSize: 100,
    fontFamily: 'serif',
    theme: 'light',
  };

  /* ---------- Theme CSS injected into the epub iframe ---------- */
  const THEMES = {
    light: { 'body, html': { color: '#1c1c1e !important', background: '#ffffff !important' } },
    sepia: { 'body, html': { color: '#5b4636 !important', background: '#f5ecd9 !important' } },
    dark:  { 'body, html': { color: '#f2f2f7 !important', background: '#1c1c1e !important' } },
  };

  const FONT_STACKS = {
    serif:    'Georgia, "Times New Roman", serif',
    sans:     '-apple-system, "SF Pro Text", system-ui, sans-serif',
    mono:     'ui-monospace, "SF Mono", Menlo, monospace',
    georgia:  'Georgia, serif',
    palatino: '"Palatino Linotype", Palatino, serif',
  };

  /* ---------- Public: open ---------- */
  async function open(bookData) {
    bookId = bookData.id;

    // Reset previous instance
    await close();

    // Load saved prefs from settings
    prefs.fontSize   = await Store.getSetting('epub.fontSize',   100);
    prefs.fontFamily = await Store.getSetting('epub.fontFamily', 'serif');
    prefs.theme      = await Store.getSetting('epub.theme',      'light');

    const buf = await bookData.blob.arrayBuffer();
    book = ePub(buf);

    rendition = book.renderTo(viewer, {
      width:  '100%',
      height: '100%',
      flow:   'paginated',
      spread: 'none',
      manager: 'default',
      allowScriptedContent: false,
    });

    // Register all reader themes
    Object.keys(THEMES).forEach(key => {
      rendition.themes.register(key, THEMES[key]);
    });

    applyAppearance();

    // Restore previous location, or start at the beginning
    const saved = await Store.getProgress(bookId);
    if (saved && saved.position) {
      try { await rendition.display(saved.position); }
      catch (e) { await rendition.display(); }
    } else {
      await rendition.display();
    }

    // Track location & progress
    rendition.on('relocated', (location) => {
      currentLoc = location.start.cfi;
      percent    = (location.start.percentage || 0) * 100;
      updateProgressUI(location);
      // Debounce-saving
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        Store.saveProgress(bookId, currentLoc, percent);
      }, 400);
    });

    // After the table-of-contents loads we have proper percentage info
    book.ready.then(() => book.locations.generate(1024)).then(() => {
      // Re-emit location to refresh percentage
      if (rendition.location) {
        const loc = rendition.location;
        const pct = book.locations.percentageFromCfi(loc.start.cfi);
        percent = (pct || 0) * 100;
        updateProgressUI(loc);
      }
    }).catch(() => {});

    // Tap zones
    tapPrev.onclick = () => rendition.prev();
    tapNext.onclick = () => rendition.next();

    // Keyboard navigation (desktop)
    document.addEventListener('keydown', onKey);
    // Swipe (touch) — for natural feel even with epub.js's own swipe
    attachSwipe();

    return {};
  }

  function onKey(e) {
    if (!rendition) return;
    if (e.key === 'ArrowLeft') rendition.prev();
    else if (e.key === 'ArrowRight') rendition.next();
  }

  /* ---------- Swipe gestures ---------- */
  let touchStartX = null;
  function onTouchStart(e) { touchStartX = e.touches[0].clientX; }
  function onTouchEnd(e) {
    if (touchStartX == null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 50) {
      if (dx < 0) rendition.next(); else rendition.prev();
    }
    touchStartX = null;
  }
  function attachSwipe() {
    viewer.addEventListener('touchstart', onTouchStart, { passive: true });
    viewer.addEventListener('touchend',   onTouchEnd,   { passive: true });
  }
  function detachSwipe() {
    viewer.removeEventListener('touchstart', onTouchStart);
    viewer.removeEventListener('touchend',   onTouchEnd);
  }

  /* ---------- Apply font size, family, theme ---------- */
  function applyAppearance() {
    if (!rendition) return;
    rendition.themes.fontSize(prefs.fontSize + '%');
    rendition.themes.font(FONT_STACKS[prefs.fontFamily] || FONT_STACKS.serif);
    rendition.themes.select(prefs.theme);
    container.dataset.rtheme = prefs.theme;
  }

  function setFontSize(pct) {
    prefs.fontSize = pct;
    Store.setSetting('epub.fontSize', pct);
    applyAppearance();
  }
  function setFontFamily(name) {
    prefs.fontFamily = name;
    Store.setSetting('epub.fontFamily', name);
    applyAppearance();
  }
  function setTheme(name) {
    prefs.theme = name;
    Store.setSetting('epub.theme', name);
    applyAppearance();
  }
  function getPrefs() { return { ...prefs }; }

  /* ---------- Progress / UI sync ---------- */
  function updateProgressUI(loc) {
    let pageInfo = '—';
    try {
      // epub.js gives us page.displayed { page, total } when locations are generated
      if (loc && loc.start && loc.start.displayed && loc.start.displayed.total) {
        pageInfo = `${loc.start.displayed.page} / ${loc.start.displayed.total}`;
      } else if (loc && loc.start && loc.start.location && book.locations) {
        const p = book.locations.percentageFromCfi(loc.start.cfi);
        pageInfo = (p ? Math.round(p * 100) : 0) + '%';
      }
    } catch (_) {}
    window.App.setReaderProgress({ pageInfo, percent: Math.round(percent) });
  }

  function jumpToPercent(pct) {
    if (!book || !rendition || !book.locations) return;
    try {
      const cfi = book.locations.cfiFromPercentage(pct / 100);
      if (cfi) rendition.display(cfi);
    } catch (e) { /* ignore */ }
  }

  /* ---------- Bookmarks ---------- */
  function getCurrentPosition() { return currentLoc; }
  function bookmarkLabel() { return percent ? `${Math.round(percent)}%` : 'Marque-page'; }

  /* ---------- Cleanup ---------- */
  async function close() {
    document.removeEventListener('keydown', onKey);
    detachSwipe();
    if (rendition) { try { rendition.destroy(); } catch(e){} rendition = null; }
    if (book)      { try { book.destroy();    } catch(e){} book = null; }
    viewer.innerHTML = '';
    bookId = null;
    percent = 0;
    currentLoc = null;
  }

  /* ---------- Expose ---------- */
  window.EpubReader = {
    open, close, jumpToPercent,
    setFontSize, setFontFamily, setTheme, getPrefs,
    getCurrentPosition, bookmarkLabel,
    container,
  };
})();
