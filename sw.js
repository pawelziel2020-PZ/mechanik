// Service worker = mały program, dzięki któremu aplikacja działa bez internetu.
// Pliki aplikacji są trzymane w pamięci telefonu; gdy jest internet, po cichu pobiera się nowsza wersja.
const CACHE = 'mechanik-v13';
// Osobny schowek na pliki rozpoznawania części (ok. 18 MB) – nie jest kasowany przy aktualizacjach aplikacji
const AI_CACHE = 'mechanik-ai-1';
const AI_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com'];
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/car.webp'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' })))));
  // Nowe wydanie przejmuje pracę po zamknięciu otwartych kart.
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => /^mechanik-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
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
      if (r.ok || r.type === 'opaque') {
        try { await cache.put(e.request, r.clone()); }
        catch (err) { console.warn('Model dostępny tylko online', err); }
      }
      return r;
    }));
    return;
  }

  if (url.origin !== location.origin) return;
  // Pliki jednej wersji pozostają razem do kolejnej instalacji.
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  }));
});
