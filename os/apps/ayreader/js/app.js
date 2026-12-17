/* =========================================================
   app.js — Main controller
   - Tab navigation (library / favorites / settings)
   - Opening books → choosing PDF or EPUB reader
   - Reader UI controls (top bar, slider, appearance sheet)
   - Immersive mode (tap-to-toggle), toasts
   ========================================================= */
(function () {
  'use strict';

  /* ---------- DOM refs ---------- */
  const viewLibrary  = document.getElementById('view-library');
  const viewSettings = document.getElementById('view-settings');
  const viewReader   = document.getElementById('view-reader');
  const tabbar       = document.getElementById('tabbar');
  const tabs         = tabbar.querySelectorAll('.tabbar__item');

  // Reader controls
  const readerBack       = document.getElementById('reader-back');
  const readerTitle      = document.getElementById('reader-title');
  const readerSlider     = document.getElementById('reader-slider');
  const readerPageInfo   = document.getElementById('reader-page-info');
  const readerPercent    = document.getElementById('reader-percent');
  const btnFavorite      = document.getElementById('btn-favorite');
  const btnBookmark      = document.getElementById('btn-bookmark');
  const btnAppearance    = document.getElementById('btn-appearance');
  const readerSurface    = document.getElementById('reader-surface');
  const sheet            = document.getElementById('appearance-sheet');
  const sheetClose       = document.getElementById('sheet-close');
  const fontDecrease     = document.getElementById('font-decrease');
  const fontIncrease     = document.getElementById('font-increase');
  const readerFontSlider = document.getElementById('reader-font-slider');
  const readerThemePicker= document.getElementById('reader-theme-picker');

  // Toast
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  /* ---------- State ---------- */
  let currentBook       = null;
  let currentReader     = null;   // 'pdf' | 'epub'
  let currentPercent    = 0;
  let immersive         = false;
  let isJumpingFromSlider = false;

  /* =========================================================
     Tabs / view switching
     ========================================================= */
  tabs.forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));

  function switchTab(tab) {
    tabs.forEach(t => t.classList.toggle('tabbar__item--active', t.dataset.tab === tab));

    if (tab === 'library' || tab === 'favorites') {
      showView(viewLibrary);
      window.Library.setFilter(tab === 'favorites' ? 'favorites' : 'all');
    } else if (tab === 'settings') {
      showView(viewSettings);
    }
  }

  function showView(viewEl) {
    [viewLibrary, viewSettings].forEach(v => v.classList.remove('view--active'));
    viewEl.classList.add('view--active');
  }

  /* =========================================================
     Open a book → reader
     ========================================================= */
  async function openBook(bookId) {
    const book = await Store.getBook(bookId);
    if (!book) { toast('Livre introuvable'); return; }

    currentBook   = book;
    currentReader = book.type;

    // Update last-opened timestamp
    await Store.updateBook(book.id, { lastOpenedAt: Date.now() });

    // Prepare reader UI
    readerTitle.textContent = book.name.replace(/\.(pdf|epub)$/i, '');
    btnFavorite.classList.toggle('is-active', !!book.favorite);
    btnAppearance.hidden = book.type !== 'epub';
    immersive = false;
    viewReader.classList.remove('reader--immersive');

    // Show the right surface
    document.getElementById('pdf-container').hidden  = book.type !== 'pdf';
    document.getElementById('epub-container').hidden = book.type !== 'epub';

    // Slide reader in
    viewReader.hidden = false;
    requestAnimationFrame(() => viewReader.classList.add('reader--entering'));
    tabbar.classList.add('tabbar--hidden');

    // Mount the right reader engine
    try {
      if (book.type === 'pdf') {
        await window.PdfReader.open(book);
      } else {
        await window.EpubReader.open(book);
      }
    } catch (err) {
      console.error('Reader open failed', err);
      toast('Impossible d\'ouvrir ce livre', 'warn');
      closeReader();
      return;
    }

    // Update bookmark indicator state
    refreshBookmarkIndicator();
  }

  function closeReader() {
    // Animate out
    viewReader.classList.remove('reader--entering');
    viewReader.classList.add('reader--leaving');
    setTimeout(async () => {
      viewReader.hidden = true;
      viewReader.classList.remove('reader--leaving');
      // Tear down reader
      if (currentReader === 'pdf') window.PdfReader.close();
      else if (currentReader === 'epub') await window.EpubReader.close();
      currentBook = null;
      currentReader = null;
      tabbar.classList.remove('tabbar--hidden');
      // Refresh library to show updated progress / lastOpened
      window.Library.reload();
    }, 480);
  }

  readerBack.addEventListener('click', closeReader);

  /* =========================================================
     Reader → top bar actions
     ========================================================= */
  btnFavorite.addEventListener('click', async () => {
    if (!currentBook) return;
    const b = await Store.updateBook(currentBook.id, { favorite: !currentBook.favorite });
    currentBook = b;
    btnFavorite.classList.toggle('is-active', !!b.favorite);
    toast(b.favorite ? 'Ajouté aux favoris' : 'Retiré des favoris');
  });

  btnBookmark.addEventListener('click', async () => {
    if (!currentBook || !currentReader) return;
    const reader = currentReader === 'pdf' ? window.PdfReader : window.EpubReader;
    const pos = reader.getCurrentPosition();
    if (pos == null || pos === '') return;

    const existing = await Store.findBookmarkAt(currentBook.id, pos);
    if (existing) {
      await Store.deleteBookmark(existing.id);
      toast('Marque-page retiré');
    } else {
      await Store.addBookmark(currentBook.id, pos, reader.bookmarkLabel());
      toast('Marque-page ajouté');
    }
    refreshBookmarkIndicator();
  });

  async function refreshBookmarkIndicator() {
    if (!currentBook || !currentReader) return;
    const reader = currentReader === 'pdf' ? window.PdfReader : window.EpubReader;
    const pos = reader.getCurrentPosition();
    if (pos == null || pos === '') {
      btnBookmark.classList.remove('is-active');
      return;
    }
    const existing = await Store.findBookmarkAt(currentBook.id, pos);
    btnBookmark.classList.toggle('is-active', !!existing);
  }

  /* =========================================================
     Reader → bottom slider
     ========================================================= */
  readerSlider.addEventListener('input', (e) => {
    isJumpingFromSlider = true;
    const pct = parseFloat(e.target.value);
    if (currentReader === 'pdf')  window.PdfReader.jumpToPercent(pct);
    if (currentReader === 'epub') window.EpubReader.jumpToPercent(pct);
    setTimeout(() => isJumpingFromSlider = false, 800);
  });

  /* Receive progress from active reader and reflect into UI */
  function setReaderProgress({ pageInfo, percent }) {
    if (typeof pageInfo === 'string') readerPageInfo.textContent = pageInfo;
    if (typeof percent === 'number') {
      currentPercent = percent;
      readerPercent.textContent = percent + '%';
      if (!isJumpingFromSlider) readerSlider.value = percent;
    }
    // Slight chance position changed → recheck bookmark indicator
    refreshBookmarkIndicator();
  }

  /* =========================================================
     Immersive mode (tap reader content to toggle UI)
     ========================================================= */
  readerSurface.addEventListener('click', (e) => {
    // Don't toggle if user clicked an EPUB tap zone
    if (e.target.closest('.epub-tap')) return;
    // Don't toggle on PDF — vertical scroll is the primary gesture
    if (currentReader === 'pdf') return;
    immersive = !immersive;
    viewReader.classList.toggle('reader--immersive', immersive);
  });

  /* =========================================================
     Appearance sheet (EPUB only)
     ========================================================= */
  btnAppearance.addEventListener('click', async () => {
    // Sync sheet controls to current EPUB prefs
    if (window.EpubReader && window.EpubReader.getPrefs) {
      const p = window.EpubReader.getPrefs();
      readerFontSlider.value = p.fontSize;
      [...readerThemePicker.children].forEach(s => {
        s.classList.toggle('swatch--active', s.dataset.rtheme === p.theme);
      });
    }
    sheet.hidden = false;
  });

  sheet.querySelector('.sheet__backdrop').addEventListener('click', () => sheet.hidden = true);
  sheetClose.addEventListener('click', () => sheet.hidden = true);

  fontDecrease.addEventListener('click', () => {
    const v = Math.max(70, parseInt(readerFontSlider.value, 10) - 10);
    readerFontSlider.value = v;
    window.EpubReader.setFontSize(v);
  });
  fontIncrease.addEventListener('click', () => {
    const v = Math.min(160, parseInt(readerFontSlider.value, 10) + 10);
    readerFontSlider.value = v;
    window.EpubReader.setFontSize(v);
  });
  readerFontSlider.addEventListener('input', (e) => {
    window.EpubReader.setFontSize(parseInt(e.target.value, 10));
  });

  readerThemePicker.addEventListener('click', (e) => {
    const s = e.target.closest('.swatch');
    if (!s) return;
    [...readerThemePicker.children].forEach(c => c.classList.remove('swatch--active'));
    s.classList.add('swatch--active');
    window.EpubReader.setTheme(s.dataset.rtheme);
  });

  /* =========================================================
     Toast utility
     ========================================================= */
  function toast(message, _kind = 'info') {
    toastEl.textContent = message;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('toast--visible'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('toast--visible');
      setTimeout(() => toastEl.hidden = true, 380);
    }, 1900);
  }

  /* =========================================================
     Bootstrap
     ========================================================= */
  async function bootstrap() {
    // Hydrate library on first render
    await window.Library.reload();
    // Apply stored theme as soon as possible (settings.js already does this on init,
    // but we guard against any timing issue)
    const theme = await Store.getSetting('app.theme', 'auto');
    document.body.dataset.theme = theme;
  }

  bootstrap().catch(err => console.error('Bootstrap failed', err));

  /* =========================================================
     Expose for cross-module calls
     ========================================================= */
  window.App = {
    openBook,
    closeReader,
    setReaderProgress,
    toast,
  };
})();
