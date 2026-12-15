/**
 * Service Worker for Shivam Explains (PWA & Offline Chapter Caching).
 * Strategy:
 *  - App shell precached on install (/, /offline/, /manifest.webmanifest)
 *  - Cache-first for immutable hashed /assets/*, /fonts/*, /img/*
 *  - Stale-while-revalidate for same-origin /data/*.json and visited HTML pages
 *  - Network-first with /offline/ fallback for unvisited HTML navigations
 *  - Never intercepts cross-origin Firebase, form, or analytics requests
 */

const CACHE_VERSION = 'se-cache-v1';
const SHELL_URLS = ['/', '/offline/', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle same-origin requests and never intercept Admin or dynamic PHP routes
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/admin') || url.pathname.endsWith('.php')) return;

  // 1. Immutable hashed assets, fonts, and images: cache-first
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/img/')
  ) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // 2. Same-origin JSON / Pagefind chunks: stale-while-revalidate
  if (url.pathname.startsWith('/data/') || url.pathname.startsWith('/pagefind/')) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(
            () =>
              cached ||
              new Response(JSON.stringify({ error: 'Offline and not cached' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              })
          );
        return cached || networkPromise;
      })
    );
    return;
  }

  // 3. HTML navigations: network-first, updating cache for offline revisit, /offline/ fallback
  if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          return (
            cached ||
            (await caches.match('/offline/')) ||
            new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/html' } })
          );
        })
    );
  }
});
