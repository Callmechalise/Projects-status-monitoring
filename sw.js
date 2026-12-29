// Lets the app open without internet: files come from the network when possible, else from the last saved copy.
const CACHE = 'showcase-files';
const FILES = ['./', 'css/style.css', 'js/store.js', 'js/logic.js', 'js/cloud.js', 'js/app.js', 'js/sync.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Google's sign-in and database calls are never stored.
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // no-cache asks the server every time, so old and new files are not mixed after an update.
      const response = await fetch(request.url, { cache: 'no-cache' });
      if (response.ok) await cache.put(request.url, response.clone());
      return response;
    } catch (error) {
      const saved = await cache.match(request.url);
      if (saved) return saved;
      throw error;
    }
  })());
});
