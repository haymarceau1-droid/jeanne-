// Le carnet s'ouvre aussi sans connexion : réseau d'abord, copie locale sinon.
const CACHE = 'carnet-v1';
const FICHIERS = ['./', 'style.css', 'app.js', 'manifest.webmanifest', 'crayon-1.svg', 'crayon-2.svg', 'crayon-3.svg',
  'fonts/playwrite.woff2', 'fonts/andika-400.woff2', 'fonts/andika-700.woff2', 'icons/icone-192.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((noms) => Promise.all(noms.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })));
});
