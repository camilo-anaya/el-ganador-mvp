// Service Worker oficial de El Ganador (PWA Android/iOS optimizado)
const STATIC_CACHE = 'el-ganador-static-v2';
const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/app-icon-192.png',
  '/app-icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Nunca interceptar otros dominios (Wompi, Supabase, Google OAuth) ni rutas /api
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Activos estáticos inmutables de Next.js e íconos: cache-first para máxima velocidad en Android
  const isImmutableStatic =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/app-icon-192.png' ||
    url.pathname === '/app-icon-512.png' ||
    url.pathname === '/apple-touch-icon.png';

  if (isImmutableStatic) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // Navegación y páginas dinámicas: siempre red primero (nunca deja versión vieja)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/'))
    );
  }
});

// Abrir o traer al frente automáticamente la Balotera 3D al tocar la alerta de sorteo en vivo
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) ||
    '/sorteo-en-vivo';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          try {
            if ('navigate' in client) {
              client.navigate(targetUrl).catch(() => {});
            }
          } catch {}
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
