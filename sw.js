// Card Wallet Pro - PWA Service Worker
const CACHE_NAME = 'card-wallet-cache-v1';
const ASSETS_TO_CACHE = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'icon.svg',
  'https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js',
  'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap'
];

// Install Event
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async cache => {
        console.log('[Service Worker] Pre-caching application shells...');
        // Resilient cache loading loop: doesn't crash SW install if one item fails
        for (const asset of ASSETS_TO_CACHE) {
          try {
            await cache.add(asset);
            console.log(`[Service Worker] Cached: ${asset}`);
          } catch (err) {
            console.warn(`[Service Worker] Could not cache asset during install: ${asset}`, err);
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

// Activate Event
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('[Service Worker] Clearing old cache storage:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event (Cache First, Network Fallback, Dynamic Font Caching)
self.addEventListener('fetch', event => {
  // Skip cross-origin POST requests and API requests where caching is undesired (like QRServer)
  if (event.request.method !== 'GET' || event.request.url.includes('api.qrserver.com')) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then(cachedResponse => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(event.request)
          .then(networkResponse => {
            // Check if response is valid
            if (!networkResponse || networkResponse.status !== 200) {
              return networkResponse;
            }

            // Cache new dynamic resources (like local requests, font files, and icons)
            const isLocal = event.request.url.startsWith(self.location.origin);
            const isGoogleFont = event.request.url.startsWith('https://fonts.gstatic.com') || event.request.url.startsWith('https://fonts.googleapis.com');
            const isCDN = event.request.url.includes('cdn.jsdelivr.net');

            if (isLocal || isGoogleFont || isCDN) {
              const responseToCache = networkResponse.clone();
              caches.open(CACHE_NAME)
                .then(cache => {
                  cache.put(event.request, responseToCache);
                })
                .catch(err => console.error('[Service Worker] Failed to cache response:', err));
            }

            return networkResponse;
          })
          .catch(err => {
            console.error('[Service Worker] Fetch failed, network unavailable:', err);
            // Navigate request fallback to HTML shell
            if (event.request.mode === 'navigate') {
              return caches.match('index.html');
            }
            return null;
          });
      })
  );
});
