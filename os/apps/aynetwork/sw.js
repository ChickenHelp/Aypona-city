// AyNetwork Service Worker — offline-first basique
const CACHE = 'aynetwork-v1';
const ASSETS = ['/', './index.html', './questions.js', './manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Ne jamais cacher les appels API (Groq via /api/explain)
  if (url.pathname.startsWith('/os/apps/aynetwork/api/') || url.pathname.startsWith('/.netlify/')) {
    return;
  }
  // Stratégie cache-first pour les assets statiques
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).then(resp => {
      if (resp.ok && e.request.method === 'GET') {
        const cloned = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, cloned));
      }
      return resp;
    }).catch(() => caches.match('./index.html')))
  );
});
