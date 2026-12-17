/* ============================================================
   mobile-ui.js — iOS-first mobile UX controller
   - Tab switching (5 panels, one visible at a time)
   - FAB-triggered toolbar popover
   - Pixel-based viewport height (works around iOS Safari 100vh bug)
   - Keyboard detection via visualViewport API
   - Orientation change handling
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const MOBILE_BREAK = 820;
  const STORAGE_KEY = 'mx.activeTab';

  /* ──────────────── viewport sizing ──────────────── */
  // iOS Safari's 100vh is the height including the URL bar.
  // We use --vh to expose a JS-computed unit that matches the *visible* viewport.
  function updateViewportVar() {
    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty('--vh', `${vh}px`);
  }
  updateViewportVar();

  /* ──────────────── mobile detection ──────────────── */
  function isMobile() {
    return window.innerWidth <= MOBILE_BREAK;
  }

  function applyMobileClass() {
    const m = isMobile();
    document.body.classList.toggle('is-mobile', m);
    return m;
  }

  /* ──────────────── tab switching ──────────────── */
  // Map: tab name → selector for the panel it shows
  const TAB_TARGETS = {
    log:    '.panel--terminal',
    stats:  '.widgets',
    agents: '.panel--agents',
    map:    '.panel--network',
    feed:   '.panel--anomalies',
  };

  const tabs = document.querySelectorAll('.mobile-tab');
  let currentTab = 'log';

  function setActiveTab(name, opts = {}) {
    if (!TAB_TARGETS[name]) name = 'log';
    currentTab = name;

    // Update tab buttons
    tabs.forEach((t) => t.classList.toggle('is-active', t.dataset.tab === name));

    // Update panels: only the active one gets the .is-active-tab class
    for (const [tabName, selector] of Object.entries(TAB_TARGETS)) {
      const el = document.querySelector(selector);
      if (!el) continue;
      el.classList.toggle('is-active-tab', tabName === name);
    }

    // Persist
    try { sessionStorage.setItem(STORAGE_KEY, name); } catch (_) {}

    // Clear unread badge on the activated tab
    setBadge(name, 0);

    // Side effects per tab
    if (name === 'log' && opts.focus) {
      setTimeout(() => {
        const input = document.getElementById('terminal-input');
        if (input && document.activeElement !== input) input.focus();
      }, 80);
    }
    if (name === 'map') {
      // Force canvas redraw in case it was sized while hidden
      window.dispatchEvent(new Event('resize'));
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const name = tab.dataset.tab;
      const wasActive = currentTab === name;
      setActiveTab(name, { focus: name === 'log' && wasActive });
    });
  });

  // Restore last tab
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved && TAB_TARGETS[saved]) currentTab = saved;
  } catch (_) {}
  setActiveTab(currentTab);

  /* ──────────────── unread badges ──────────────── */
  // Other modules can call MX.mobile.notify('feed') to add a red dot
  // on the FEED tab when a new anomaly arrives in a non-active tab.
  function setBadge(tabName, count) {
    const tab = document.querySelector(`.mobile-tab[data-tab="${tabName}"]`);
    if (!tab) return;
    let badge = tab.querySelector('.mt-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'mt-badge';
      tab.appendChild(badge);
    }
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.add('is-visible');
    } else {
      badge.classList.remove('is-visible');
    }
  }

  /* ──────────────── FAB toolbar ──────────────── */
  const fab = document.getElementById('mobile-fab');
  const scrim = document.getElementById('mobile-toolbar-scrim');
  // The toolbar element lives in the header on desktop; on mobile we move it
  // into a popover. Use the existing element by reference, applying classes.
  const popover = document.getElementById('mobile-toolbar-popover');

  function openToolbar() {
    fab?.classList.add('is-open');
    popover?.classList.add('is-open');
    scrim?.classList.add('is-open');
  }
  function closeToolbar() {
    fab?.classList.remove('is-open');
    popover?.classList.remove('is-open');
    scrim?.classList.remove('is-open');
  }
  function toggleToolbar() {
    if (popover?.classList.contains('is-open')) closeToolbar();
    else openToolbar();
  }

  fab?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbar();
  });
  scrim?.addEventListener('click', closeToolbar);

  // Close popover when a toolbar button inside it is tapped
  popover?.addEventListener('click', (e) => {
    const btn = e.target.closest('.tool-btn');
    if (btn) {
      // Small delay so the original button click handler runs first
      setTimeout(closeToolbar, 200);
    }
  });

  /* ──────────────── relocate toolbar into popover on mobile ──────────────── */
  // The toolbar buttons are bound to events by main.js; we need to physically
  // move the .toolbar element into the popover when on mobile, and back to
  // the header on desktop, so the existing event handlers keep working.
  const headerToolbar = document.querySelector('.header .toolbar');
  let toolbarOriginalParent = headerToolbar?.parentElement || null;

  function relocateToolbar() {
    if (!headerToolbar || !popover) return;
    if (isMobile()) {
      if (headerToolbar.parentElement !== popover) {
        popover.appendChild(headerToolbar);
      }
    } else {
      if (toolbarOriginalParent && headerToolbar.parentElement !== toolbarOriginalParent) {
        toolbarOriginalParent.appendChild(headerToolbar);
        closeToolbar();
      }
    }
  }
  relocateToolbar();

  /* ──────────────── iOS keyboard handling ──────────────── */
  // When the iOS keyboard slides up, visualViewport shrinks.
  // We hide the tab bar to give the input full vertical space.
  if (window.visualViewport) {
    const vv = window.visualViewport;
    let lastKeyboardOpen = false;
    function handleViewport() {
      const heightDiff = window.innerHeight - vv.height;
      const keyboardOpen = heightDiff > 120; // 120px threshold
      if (keyboardOpen !== lastKeyboardOpen) {
        document.body.classList.toggle('keyboard-open', keyboardOpen);
        lastKeyboardOpen = keyboardOpen;
      }
    }
    vv.addEventListener('resize', handleViewport);
    vv.addEventListener('scroll', handleViewport);
  }

  /* ──────────────── resize / orientation handling ──────────────── */
  let resizeRaf = 0;
  function onResize() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      updateViewportVar();
      applyMobileClass();
      relocateToolbar();
    });
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => {
    // Orientation change needs a delay because innerHeight isn't updated immediately
    setTimeout(onResize, 200);
  });

  /* ──────────────── prevent iOS rubber-band scroll on body ──────────────── */
  // The main scrolling happens inside panels (overflow:auto). The body should
  // not bounce-scroll. This is annoying on iOS Safari otherwise.
  document.addEventListener('touchmove', (e) => {
    if (!isMobile()) return;
    const t = e.target;
    if (!t) return;
    // Allow scrolling inside elements that need it
    let el = t;
    while (el && el !== document.body) {
      const style = window.getComputedStyle(el);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) {
        return; // let it scroll
      }
      el = el.parentElement;
    }
    e.preventDefault();
  }, { passive: false });

  /* ──────────────── apply initial state ──────────────── */
  applyMobileClass();

  /* ──────────────── public API ──────────────── */
  MX.mobile = {
    isMobile,
    setActiveTab,
    notify: (tabName, count = 1) => {
      if (currentTab !== tabName) setBadge(tabName, count);
    },
    clearBadge: (tabName) => setBadge(tabName, 0),
    openToolbar,
    closeToolbar,
  };
})();
