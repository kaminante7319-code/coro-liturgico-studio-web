/* Coro Litúrgico Studio — Service Worker con actualización controlada.
   Actualiza CACHE_VERSION en cada publicación para invalidar recursos anteriores. */
const CACHE_VERSION = 'cls-app-v1';
const APP_SHELL = ['./', './index.html', './manifest.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    for (const url of APP_SHELL) {
      try { await cache.add(new Request(url, { cache: 'reload' })); } catch (_) {}
    }
  })());
  // No se fuerza skipWaiting aquí: la app pide confirmación al usuario.
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'CLS_SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('cls-app-') && key !== CACHE_VERSION)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      try {
        const fresh = await fetch(request, { cache: 'no-store' });
        if (fresh && fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch (_) {
        return (await cache.match(request)) || (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  // Recursos estáticos: red primero para mantenerlos actualizados, caché como respaldo offline.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok && (fresh.type === 'basic' || fresh.type === 'cors')) {
        cache.put(request, fresh.clone());
      }
      return fresh;
    } catch (_) {
      return (await cache.match(request)) || Response.error();
    }
  })());
});
