// ═══════════════════════════════════════════════════════════════════════
//  DocMind v1.0.5 — Service Worker (Production Ready)
//  Handles caching for offline functionality
// ═══════════════════════════════════════════════════════════════════════

const CACHE_NAME = 'docmind-v1.0.7';
const IS_DEV = false; // Set to true for debugging

// Files to cache for offline use
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles/base.css',
  './styles/layout.css',
  './styles/sidebar.css',
  './styles/chat.css',
  './styles/modals.css',
  './styles/responsive.css',
  './js/firebase.js',
  './js/utils.js',
  './js/providers.js',
  './js/history.js',
  './js/auth.js',
  './js/app.js',
  './assets/icons/favicon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

function log(...args) {
  if (IS_DEV) console.log('[SW]', ...args);
}

// ── INSTALL: cache static assets ─────────────────────────────────────
self.addEventListener('install', event => {
  log('Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        log('Cache addAll partial fail:', err);
      });
    })
  );
  self.skipWaiting();
});

// ── ACTIVATE: clean old caches ────────────────────────────────────────
self.addEventListener('activate', event => {
  log('Activating...');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          log('Deleting old cache:', k);
          return caches.delete(k);
        })
      )
    )
  );
  self.clients.claim();
});

// ── FETCH: serve from cache, fall back to network ─────────────────────
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  // Never intercept cross-origin requests (AI provider APIs, Firebase, CDNs)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  // For navigation requests — network first, fallback to cache
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => {
          // Offline — serve cached app shell
          return caches.match('./index.html').then(res => res || caches.match('./'));
        })
    );
    return;
  }

  // For other same-origin GET requests — cache first, then network
  event.respondWith(
    caches.match(event.request).then(cached => {
      return cached || fetch(event.request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});
