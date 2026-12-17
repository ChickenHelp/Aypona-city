/* =========================================================
   reader-pdf.js — PDF rendering using PDF.js
   Strategy: vertical scroll, lazy-rendered canvas pages.
   ========================================================= */
(function () {
  'use strict';

  const container = document.getElementById('pdf-container');

  /* ---------- State ---------- */
  let pdfDoc      = null;
  let totalPages  = 0;
  let currentPage = 1;
  let bookId      = null;
  let pagePlaceholders = []; // index 0 = page 1
  let renderedPages    = new Set();
  let observer    = null;
  let scrollSaveTimer = null;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  let baseScale  = 1.5; // base render scale; user can adjust via zoom (future)

  /* ---------- Public API: open ---------- */
  async function open(book) {
    bookId      = book.id;
    container.innerHTML = '';
    pagePlaceholders = [];
    renderedPages    = new Set();
    if (observer) observer.disconnect();

    // Load PDF.js (already cached by library.js)
    const pdfjs = window.__pdfjs || await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs');
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.mjs';
    }

    const buf = await book.blob.arrayBuffer();
    pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
    totalPages = pdfDoc.numPages;

    // Compute page dimensions from page 1, then create empty canvases
    const firstPage = await pdfDoc.getPage(1);
    const vp = firstPage.getViewport({ scale: baseScale });
    // Fit width on small screens
    const screenW = container.clientWidth - 24;
    if (vp.width > screenW) baseScale = baseScale * (screenW / vp.width);

    // Build placeholders for every page
    for (let i = 1; i <= totalPages; i++) {
      const ph = document.createElement('canvas');
      ph.className = 'pdf-page';
      ph.dataset.pageNumber = i;
      // Pre-set dimensions to avoid layout shift (we'll re-set on render)
      const v = (await pdfDoc.getPage(i)).getViewport({ scale: baseScale });
      ph.style.width  = v.width + 'px';
      ph.style.height = v.height + 'px';
      ph.width = 1; ph.height = 1; // tiny placeholder bitmap
      container.appendChild(ph);
      pagePlaceholders.push(ph);
    }

    // Lazy render via IntersectionObserver
    observer = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          const n = parseInt(en.target.dataset.pageNumber, 10);
          renderPage(n);
        }
      });
    }, { root: container, rootMargin: '600px 0px' });

    pagePlaceholders.forEach(p => observer.observe(p));

    // Restore reading position
    const saved = await Store.getProgress(bookId);
    if (saved && saved.position && saved.position >= 1) {
      currentPage = Math.min(saved.position, totalPages);
      // Wait for layout, then scroll into view
      requestAnimationFrame(() => {
        scrollToPage(currentPage, false);
      });
    } else {
      currentPage = 1;
    }

    // Hook scroll to update progress
    container.addEventListener('scroll', onScroll, { passive: true });

    updateProgressUI();
    return { totalPages };
  }

  /* ---------- Render a single page ---------- */
  async function renderPage(n) {
    if (renderedPages.has(n) || !pdfDoc) return;
    renderedPages.add(n);
    try {
      const canvas = pagePlaceholders[n - 1];
      const page   = await pdfDoc.getPage(n);
      const vp     = page.getViewport({ scale: baseScale });
      // Render at devicePixelRatio for crispness
      canvas.width  = Math.floor(vp.width  * pixelRatio);
      canvas.height = Math.floor(vp.height * pixelRatio);
      canvas.style.width  = vp.width  + 'px';
      canvas.style.height = vp.height + 'px';
      const ctx = canvas.getContext('2d');
      const transform = pixelRatio !== 1 ? [pixelRatio, 0, 0, pixelRatio, 0, 0] : null;
      await page.render({ canvasContext: ctx, viewport: vp, transform }).promise;
    } catch (err) {
      console.warn('PDF render failed for page', n, err);
      renderedPages.delete(n); // allow retry
    }
  }

  /* ---------- Scroll handling ---------- */
  function onScroll() {
    // Determine which page is most centered
    const center = container.scrollTop + container.clientHeight / 2;
    let cumul = 0;
    for (let i = 0; i < pagePlaceholders.length; i++) {
      const h = pagePlaceholders[i].offsetHeight + 12; // gap
      if (cumul + h >= center) { currentPage = i + 1; break; }
      cumul += h;
    }
    updateProgressUI();
    // Debounced progress save
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(saveProgress, 600);
  }

  function updateProgressUI() {
    const percent = totalPages ? Math.round((currentPage / totalPages) * 100) : 0;
    window.App.setReaderProgress({
      pageInfo: `${currentPage} / ${totalPages}`,
      percent,
    });
  }

  function saveProgress() {
    if (!bookId) return;
    const percent = totalPages ? (currentPage / totalPages) * 100 : 0;
    Store.saveProgress(bookId, currentPage, percent);
  }

  /* ---------- Jump to page ---------- */
  function scrollToPage(n, smooth = true) {
    n = Math.max(1, Math.min(totalPages, n));
    const target = pagePlaceholders[n - 1];
    if (!target) return;
    container.scrollTo({
      top: target.offsetTop - 12,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }

  function jumpToPercent(pct) {
    const n = Math.max(1, Math.round((pct / 100) * totalPages));
    scrollToPage(n);
  }

  /* ---------- Bookmarks ---------- */
  function getCurrentPosition() {
    return currentPage;
  }
  function bookmarkLabel() {
    return `Page ${currentPage}`;
  }

  /* ---------- Cleanup ---------- */
  function close() {
    if (observer) { observer.disconnect(); observer = null; }
    container.removeEventListener('scroll', onScroll);
    container.innerHTML = '';
    pagePlaceholders = [];
    renderedPages = new Set();
    if (pdfDoc) { pdfDoc.cleanup && pdfDoc.cleanup(); pdfDoc.destroy && pdfDoc.destroy(); }
    pdfDoc = null;
    bookId = null;
    totalPages = 0;
    currentPage = 1;
  }

  /* ---------- Expose ---------- */
  window.PdfReader = {
    open, close, jumpToPercent, scrollToPage,
    getCurrentPosition, bookmarkLabel,
    container,
  };
})();
