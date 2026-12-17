/* =========================================================
   library.js — Library view: render, filter, import, covers
   ========================================================= */
(function () {
  'use strict';

  /* ---------- DOM refs ---------- */
  const grid          = document.getElementById('book-grid');
  const empty         = document.getElementById('empty-state');
  const fileInput     = document.getElementById('file-input');
  const dropzone      = document.getElementById('dropzone');
  const searchInput   = document.getElementById('search-input');
  const segmented     = document.querySelector('#view-library .segmented');
  const ctxMenu       = document.getElementById('ctx-menu');
  const btnImport     = document.getElementById('btn-import');
  const btnEmpty      = document.getElementById('empty-import-btn');
  const tabbar        = document.getElementById('tabbar');

  /* ---------- State ---------- */
  let books          = [];          // current list of books from IndexedDB
  let progressMap    = {};          // bookId → progress entry
  let activeFilter   = 'all';       // all | recent | favorites
  let searchTerm     = '';
  let longPressTimer = null;
  let ctxBookId      = null;        // which book is the long-press context for

  /* =========================================================
     Filters / sort
     ========================================================= */
  function applyFilters() {
    let list = [...books];
    if (activeFilter === 'favorites') list = list.filter(b => b.favorite);
    if (activeFilter === 'recent') {
      // Books opened in the last 30 days, sorted by lastOpenedAt desc
      const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
      list = list.filter(b => b.lastOpenedAt && b.lastOpenedAt > cutoff);
      list.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    } else {
      // Default sort: most recently opened first, then most recently added
      list.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));
    }
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      list = list.filter(b => b.name.toLowerCase().includes(q));
    }
    return list;
  }

  /* =========================================================
     Cover generation — when no cover blob is stored, we
     deterministically derive a colorful gradient from the
     book's name and overlay the title.
     ========================================================= */
  const GRADIENTS = [
    ['#FF6B6B', '#C0392B'], ['#4ECDC4', '#1A535C'], ['#FFD93D', '#F39C12'],
    ['#A29BFE', '#6C5CE7'], ['#55EFC4', '#00B894'], ['#FD79A8', '#E84393'],
    ['#74B9FF', '#0984E3'], ['#FAB1A0', '#E17055'], ['#81ECEC', '#00CEC9'],
    ['#FFEAA7', '#FDCB6E'], ['#636E72', '#2D3436'], ['#A8E6CF', '#3D8B7A'],
  ];

  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h << 5) - h + str.charCodeAt(i) | 0;
    return Math.abs(h);
  }

  function gradientFor(name) {
    const [a, b] = GRADIENTS[hashCode(name) % GRADIENTS.length];
    const angle = (hashCode(name) % 90) + 110;
    return `linear-gradient(${angle}deg, ${a} 0%, ${b} 100%)`;
  }

  function cleanTitle(name) {
    // Strip extension and common file noise
    return name.replace(/\.(pdf|epub)$/i, '').replace(/[_\-]+/g, ' ').trim();
  }

  /* =========================================================
     Render
     ========================================================= */
  function renderGrid() {
    const list = applyFilters();
    grid.innerHTML = '';

    if (list.length === 0) {
      empty.hidden = false;
      // Adjust empty state copy depending on context
      const title = empty.querySelector('.empty__title');
      const sub   = empty.querySelector('.empty__sub');
      if (activeFilter === 'favorites' && books.length > 0) {
        title.textContent = 'Aucun favori';
        sub.textContent   = 'Maintenez un livre pour l\'ajouter aux favoris';
      } else if (activeFilter === 'recent' && books.length > 0) {
        title.textContent = 'Aucune lecture récente';
        sub.textContent   = 'Vos lectures des 30 derniers jours apparaîtront ici';
      } else if (searchTerm) {
        title.textContent = 'Aucun résultat';
        sub.textContent   = `Pas de livre correspondant à « ${searchTerm} »`;
      } else {
        title.textContent = 'Votre bibliothèque est vide';
        sub.textContent   = 'Importez un PDF ou un EPUB pour commencer';
      }
      return;
    }
    empty.hidden = true;

    list.forEach((book, i) => grid.appendChild(buildBookEl(book, i)));
  }

  function buildBookEl(book, idx) {
    const card = document.createElement('button');
    card.className = 'book' + (book.favorite ? ' book--favorite' : '');
    card.dataset.id = book.id;
    // Stagger the fade-in animation slightly per item
    card.style.animationDelay = `${Math.min(idx, 10) * 35}ms`;

    const wrap = document.createElement('div');
    wrap.className = 'book__cover-wrap';

    // Cover (real thumbnail if available, otherwise generated gradient)
    const title = cleanTitle(book.name);
    if (book.cover) {
      const img = document.createElement('img');
      img.className = 'book__cover';
      img.alt = title;
      img.loading = 'lazy';
      // book.cover is a Blob; create a URL we'll keep around
      img.src = URL.createObjectURL(book.cover);
      // Prevent memory leak when card is detached
      img.addEventListener('load', () => { /* keep URL — revoke on rerender via innerHTML='' */ }, { once: true });
      wrap.appendChild(img);
    } else {
      const gen = document.createElement('div');
      gen.className = 'book__cover--generated';
      gen.style.backgroundImage = gradientFor(book.name);
      gen.textContent = title;
      wrap.appendChild(gen);
    }

    // Type badge
    const badge = document.createElement('span');
    badge.className = 'book__badge';
    badge.textContent = book.type === 'pdf' ? 'PDF' : 'EPUB';
    wrap.appendChild(badge);

    // Favorite indicator
    const fav = document.createElement('span');
    fav.className = 'book__fav';
    fav.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
    wrap.appendChild(fav);

    // Reading progress bar
    const prog = progressMap[book.id];
    if (prog && prog.percent > 1) {
      card.classList.add('book--has-progress');
      const bar = document.createElement('div');
      bar.className = 'book__progress';
      const fill = document.createElement('div');
      fill.className = 'book__progress-bar';
      fill.style.width = Math.min(100, prog.percent) + '%';
      bar.appendChild(fill);
      wrap.appendChild(bar);
    }

    card.appendChild(wrap);

    const titleEl = document.createElement('div');
    titleEl.className = 'book__title';
    titleEl.textContent = title;
    card.appendChild(titleEl);

    const meta = document.createElement('div');
    meta.className = 'book__meta';
    meta.textContent = prog && prog.percent > 1
      ? `${Math.round(prog.percent)}% lu`
      : formatBytes(book.blob && book.blob.size);
    card.appendChild(meta);

    /* ---------- Interactions ---------- */
    card.addEventListener('click', (e) => {
      // If we just finished a long-press, swallow the click
      if (card.dataset.suppressClick === '1') {
        delete card.dataset.suppressClick;
        return;
      }
      openBookWithAnimation(book, card);
    });

    // Long-press → open context menu (favorite, delete)
    const startLP = (e) => {
      clearTimeout(longPressTimer);
      longPressTimer = setTimeout(() => {
        if (navigator.vibrate) navigator.vibrate(8);
        card.dataset.suppressClick = '1';
        openCtxMenu(book.id);
      }, 480);
    };
    const cancelLP = () => clearTimeout(longPressTimer);
    card.addEventListener('touchstart', startLP, { passive: true });
    card.addEventListener('touchend',   cancelLP);
    card.addEventListener('touchmove',  cancelLP);
    card.addEventListener('mousedown',  startLP);
    card.addEventListener('mouseup',    cancelLP);
    card.addEventListener('mouseleave', cancelLP);
    // Right-click on desktop opens the same menu
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openCtxMenu(book.id);
    });

    return card;
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' o';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' Ko';
    return (bytes / 1024 / 1024).toFixed(1) + ' Mo';
  }

  /* =========================================================
     Open animation → reader
     ========================================================= */
  function openBookWithAnimation(book, cardEl) {
    cardEl.classList.add('book--opening');
    // After cover-zoom animation, hand off to the app router
    setTimeout(() => {
      cardEl.classList.remove('book--opening');
      window.App.openBook(book.id);
    }, 380);
  }

  /* =========================================================
     Context menu
     ========================================================= */
  function openCtxMenu(bookId) {
    ctxBookId = bookId;
    const book = books.find(b => b.id === bookId);
    if (!book) return;
    ctxMenu.querySelector('[data-action="favorite"] .ctx-menu__label').textContent =
      book.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris';
    ctxMenu.hidden = false;
  }
  function closeCtxMenu() {
    ctxMenu.hidden = true;
    ctxBookId = null;
  }
  ctxMenu.addEventListener('click', async (e) => {
    const item = e.target.closest('.ctx-menu__item');
    const backdrop = e.target.closest('.ctx-menu__backdrop');
    if (backdrop) { closeCtxMenu(); return; }
    if (!item || !ctxBookId) return;

    const action = item.dataset.action;
    if (action === 'favorite') {
      const book = books.find(b => b.id === ctxBookId);
      if (book) {
        await Store.updateBook(book.id, { favorite: !book.favorite });
        window.App.toast(book.favorite ? 'Retiré des favoris' : 'Ajouté aux favoris');
        await reload();
      }
    } else if (action === 'delete') {
      if (confirm('Supprimer ce livre de la bibliothèque ?')) {
        await Store.deleteBook(ctxBookId);
        window.App.toast('Livre supprimé');
        await reload();
      }
    }
    closeCtxMenu();
  });

  /* =========================================================
     Importing files
     ========================================================= */
  function pickFiles() { fileInput.click(); }

  fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) await importFiles(files);
    fileInput.value = '';
  });

  async function importFiles(files) {
    let imported = 0;
    const errors = []; // { name, reason }
    for (const f of files) {
      try {
        await importOne(f);
        imported++;
      } catch (err) {
        console.error('[Aypona Reader] Import error', f.name, f.type, f.size, err);
        errors.push({ name: f.name, reason: err && err.message ? err.message : String(err) });
      }
    }
    if (imported) window.App.toast(
      imported === 1
        ? 'Livre importé'
        : `${imported} livres importés`
    );
    if (errors.length) {
      // Show the first real error message — much more useful than the old generic toast
      const first = errors[0];
      const extra = errors.length > 1 ? ` (+${errors.length - 1} autre${errors.length > 2 ? 's' : ''})` : '';
      window.App.toast(`${first.name} : ${first.reason}${extra}`, 'warn');
    }
    await reload();
  }

  /**
   * Detect file type from (in order of trust):
   *   1) Extension in file name
   *   2) MIME type
   *   3) Magic bytes (first 4 bytes for PDF "%PDF", first 4 bytes "PK\x03\x04" for EPUB/zip)
   * Returns 'pdf' | 'epub' | null.
   */
  async function detectType(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.pdf'))  return 'pdf';
    if (name.endsWith('.epub')) return 'epub';

    const mime = (file.type || '').toLowerCase();
    if (mime === 'application/pdf')        return 'pdf';
    if (mime === 'application/epub+zip')   return 'epub';
    if (mime === 'application/x-pdf')      return 'pdf';

    // Magic-bytes fallback (files without extension or from iOS share sheet)
    try {
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      // PDF: 25 50 44 46  ("%PDF")
      if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return 'pdf';
      // EPUB is a zip — but so are .docx/.zip etc. We only trust zip-magic if MIME hints epub
      // OR the name contains "epub" somewhere. Otherwise we refuse, to avoid importing random zips.
      if (head[0] === 0x50 && head[1] === 0x4B && head[2] === 0x03 && head[3] === 0x04) {
        if (name.includes('epub') || mime.includes('epub')) return 'epub';
      }
    } catch (_) { /* ignored */ }

    return null;
  }

  async function importOne(file) {
    const type = await detectType(file);
    if (!type) {
      throw new Error('format inconnu (ni PDF ni EPUB)');
    }

    // Generate cover thumbnail (best-effort — never throws)
    let cover = null;
    try {
      cover = type === 'pdf'
        ? await generatePdfCover(file)
        : await generateEpubCover(file);
    } catch (e) {
      console.warn('[Aypona Reader] Cover generation failed for', file.name, e);
    }

    const book = {
      id: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name: file.name || (type === 'pdf' ? 'Document.pdf' : 'Livre.epub'),
      type,
      blob: file,
      cover,
      addedAt: Date.now(),
      lastOpenedAt: 0,
      favorite: false,
    };
    try {
      await Store.addBook(book);
    } catch (e) {
      // Surface common storage errors in plain French
      if (e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e)))) {
        throw new Error('espace de stockage insuffisant');
      }
      throw new Error('échec de la sauvegarde (' + (e && e.name ? e.name : 'erreur') + ')');
    }
  }

  /* ---------- PDF cover generation (first page → blob) ---------- */
  async function generatePdfCover(file) {
    const buf = await file.arrayBuffer();
    // pdf.js is loaded as ESM module; access via global pdfjsLib if present,
    // otherwise dynamically import.
    const pdfjs = await getPdfJs();
    const pdf = await pdfjs.getDocument({ data: buf }).promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    // Target ~300px wide for the cover thumbnail
    const targetW = 320;
    const scale = targetW / viewport.width;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width  = vp.width;
    canvas.height = vp.height;
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return await canvasToBlob(canvas, 'image/jpeg', 0.82);
  }

  function canvasToBlob(canvas, type, q) {
    return new Promise(res => canvas.toBlob(res, type, q));
  }

  /* ---------- EPUB cover generation ---------- */
  async function generateEpubCover(file) {
    const buf = await file.arrayBuffer();
    const book = ePub(buf);
    await book.ready;
    const url = await book.coverUrl();
    if (!url) return null;
    const resp = await fetch(url);
    return await resp.blob();
  }

  /* ---------- pdf.js loader (cached) ---------- */
  let _pdfjs = null;
  async function getPdfJs() {
    if (_pdfjs) return _pdfjs;
    const mod = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs');
    mod.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.mjs';
    _pdfjs = mod;
    window.__pdfjs = mod; // expose for the PDF reader module
    return mod;
  }
  // Pre-warm pdfjs on idle
  ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(() => { getPdfJs().catch(() => {}); }, 100);

  /* =========================================================
     Drag & drop on the whole window
     ========================================================= */
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropzone.classList.add('dropzone--active');
  });
  window.addEventListener('dragover', (e) => { e.preventDefault(); });
  window.addEventListener('dragleave', () => {
    dragDepth--;
    if (dragDepth <= 0) { dragDepth = 0; dropzone.classList.remove('dropzone--active'); }
  });
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropzone.classList.remove('dropzone--active');
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) await importFiles(files);
  });

  /* =========================================================
     Wire up the static UI controls
     ========================================================= */
  btnImport.addEventListener('click', pickFiles);
  btnEmpty .addEventListener('click', pickFiles);

  segmented.addEventListener('click', (e) => {
    const b = e.target.closest('.segmented__item');
    if (!b) return;
    [...segmented.children].forEach(c => c.classList.remove('segmented__item--active'));
    b.classList.add('segmented__item--active');
    activeFilter = b.dataset.filter;
    renderGrid();
  });

  let searchDebounce = null;
  searchInput.addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      searchTerm = e.target.value.trim();
      renderGrid();
    }, 80);
  });

  /* =========================================================
     Public API
     ========================================================= */
  async function reload() {
    books = await Store.getAllBooks();
    progressMap = {};
    // Build progress map in parallel
    await Promise.all(books.map(async b => {
      const p = await Store.getProgress(b.id);
      if (p) progressMap[b.id] = p;
    }));
    renderGrid();
  }

  function setFilter(filter) {
    activeFilter = filter;
    [...segmented.children].forEach(c => {
      c.classList.toggle('segmented__item--active', c.dataset.filter === filter);
    });
    renderGrid();
  }

  window.Library = { reload, setFilter, importFiles };
})();
