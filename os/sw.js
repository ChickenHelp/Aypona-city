/* Aypona OS · service worker du système (Bureau 102).
   Garde le système et le catalogue de l'AypStore pour un démarrage hors ligne.
   Il ne touche pas aux apps (apps/…), ni aux fonctions serveur : ces requêtes passent sans lui. */
const CACHE = 'aypona-os-0.4.0';
const SHELL = ['./', './index.html', './manifest.webmanifest', './aypona-logo-gold.png', './icons/app-icon-192.png',
  './icons/app-icon-512.png', './icons/app-icon-180.png', './aypstore/catalogue.json', './aypstore/icones.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('aypona-os-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  const base = new URL('./', self.registration.scope).pathname;
  const rel = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : null;
  if (rel === null) return;
  const shell = rel === '' || rel === 'index.html' || rel === 'manifest.webmanifest' || rel === 'aypona-logo-gold.png' || rel.startsWith('icons/') || rel.startsWith('aypstore/');
  if (!shell) return; /* apps/… et le reste : réseau direct */
  /* Réseau d'abord (toujours la dernière version), cache en secours hors ligne. */
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
