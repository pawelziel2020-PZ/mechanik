// Service worker = mały program, dzięki któremu aplikacja działa bez internetu.
// Pliki aplikacji są trzymane w pamięci telefonu; gdy jest internet, po cichu pobiera się nowsza wersja.
const CACHE = 'mechanik-v6';
// Osobny schowek na pliki rozpoznawania części (ok. 18 MB) – nie jest kasowany przy aktualizacjach aplikacji
const AI_CACHE = 'mechanik-ai-1';
const AI_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com'];
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/car.webp'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== AI_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Biblioteka i model AI: raz pobrane, potem zawsze z pamięci telefonu
  if (AI_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(AI_CACHE).then(async cache => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok || r.type === 'opaque') cache.put(e.request, r.clone());
      return r;
    }));
    return;
  }

  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request)
      .then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; })
      .catch(() => hit);
    if (hit) { e.waitUntil(net); return hit; }
    return net;
  }));
});
