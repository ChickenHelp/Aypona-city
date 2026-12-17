/* ============================================================
   pwa.js — service worker registration + install prompt
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  let deferredInstall = null;

  // Register SW (only when served over HTTP(S), not file://)
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('[PWA] SW registration failed:', err);
      });
    });
  }

  // Capture the install prompt for our custom button
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    const btn = document.getElementById('pwa-install');
    if (btn) btn.classList.add('install-available');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    const btn = document.getElementById('pwa-install');
    if (btn) btn.classList.remove('install-available');
    MX.terminal?.push({ tag: 'ok', tagText: 'PWA', msg: 'construct anchored to local device · install complete' });
  });

  async function install() {
    if (!deferredInstall) {
      // iOS Safari & friends — show manual hint
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (isIOS) {
        MX.terminal?.push({
          tag: 'info', tagText: 'PWA',
          msg: 'iOS: tap Share → "Add to Home Screen" to anchor matrix.os locally',
        });
      } else {
        MX.terminal?.push({
          tag: 'warn', tagText: 'PWA',
          msg: 'install prompt unavailable here · use browser menu → "Install app"',
        });
      }
      return;
    }
    deferredInstall.prompt();
    const choice = await deferredInstall.userChoice;
    if (choice.outcome === 'accepted') {
      MX.terminal?.push({ tag: 'ok', tagText: 'PWA', msg: 'install accepted · awaiting host commit' });
    } else {
      MX.terminal?.push({ tag: 'sys', tagText: 'PWA', msg: 'install declined · running in browser context' });
    }
    deferredInstall = null;
  }

  MX.pwa = { install };
})();
