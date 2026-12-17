/* ============================================================
   sw.js — service worker
   - cache-first for static assets (CSS, JS, fonts, icons)
   - network-first for index.html (so updates ship)
   - network-only for /.netlify/functions/matrixos-* (live AI calls)
   ============================================================ */

const VERSION = 'matrix-os-v5.1.0';
const STATIC_CACHE = `${VERSION}-static`;

const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './css/reset.css',
  './css/variables.css',
  './css/animations.css',
  './css/layout.css',
  './css/components.css',
  './css/terminal.css',
  './css/red-pill.css',
  './css/ai.css',
  './css/mobile.css',
  './js/utils.js',
  './js/matrix-rain.js',
  './js/terminal.js',
  './js/dashboard.js',
  './js/agents.js',
  './js/network.js',
  './js/ai-client.js',
  './js/audio.js',
  './js/voice.js',
  './js/voice-input.js',
  './js/wake-word.js',
  './js/world-events.js',
  './js/tools.js',
  './js/red-pill.js',
  './js/pwa.js',
  './js/main.js',
  './js/mobile-ui.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      cache.addAll(STATIC_ASSETS).catch(() => {})
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // never cache function/edge calls — AI must be fresh and streaming
  if (url.pathname.startsWith('/.netlify/functions/matrixos-')) return;
  if (url.pathname.startsWith('/os/apps/matrixos/api/')) return;

  // network-only for non-GET
  if (req.method !== 'GET') return;

  // network-first for the HTML shell
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('./index.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req) || caches.match('./index.html'))
    );
    return;
  }

  // cache-first for the rest
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        // only cache same-origin successful responses
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
    })
  );
});
