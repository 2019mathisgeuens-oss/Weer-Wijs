// Bewaart enkel de app zelf, zodat ze ook zonder internet opent. Weerdata bewaart de app zelf.
const DOOS = 'weerwijs-4';
const SCHIL = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'weer.js', 'beeld.js', 'gabarito.woff2', 'manifest.webmanifest', 'icons/zon-180.png', 'icons/zon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(DOOS).then((c) => c.addAll(SCHIL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('weerwijs-') && x !== DOOS).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // no-cache: altijd nakijken of er een nieuwe versie is, anders blijft een oude tot 10 minuten hangen
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const kopie = r.clone(); e.waitUntil(caches.open(DOOS).then((c) => c.put(e.request, kopie))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
