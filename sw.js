// Le carnet s'ouvre aussi sans connexion : réseau d'abord, copie locale s'il est absent ou trop lent.
const CACHE = 'carnet-v2';
const FICHIERS = ['./', 'style.css', 'app.js', 'synchro.js', 'manifest.webmanifest', 'crayon-1.svg', 'crayon-2.svg', 'crayon-3.svg',
  'fonts/playwrite.woff2', 'fonts/andika-400.woff2', 'fonts/andika-700.woff2', 'icons/icone-192.png'];

self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((noms) => Promise.all(noms.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const reseau = fetch(e.request).then(async (r) => {
    if (r.ok) { const copie = r.clone(); await caches.open(CACHE).then((c) => c.put(e.request, copie)); }
    return r;
  });
  e.waitUntil(reseau.catch(() => {}));
  e.respondWith((async () => {
    const copie = await caches.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    if (!copie) return reseau;
    const attente = new Promise((ok) => setTimeout(ok, 2000, copie));
    return Promise.race([reseau.catch(() => copie), attente]);
  })());
});
