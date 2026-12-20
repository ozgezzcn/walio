/**
 * Walio service worker (D-063). Template: scripts/build-web.mjs writes dist/sw.js with the build
 * id and the list of every file of that build. Never caches financial data: the database lives
 * in the origin private file system (OPFS), not in HTTP caches, and only GET requests for the
 * app's own static files are answered from here.
 */
const BUILD = '__WALIO_BUILD__';
/* global __WALIO_PRECACHE__ -- replaced by scripts/build-web.mjs */
const PRECACHE = __WALIO_PRECACHE__;
const CACHE = `walio-${BUILD}`;
const SHELL = '/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // A half-finished earlier attempt of this same build starts clean.
      await caches.delete(CACHE);
      const cache = await caches.open(CACHE);
      // `reload` skips the HTTP cache: every file comes from this build. Any failure rejects the
      // install, so a broken update never replaces the working version.
      try {
        await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
      } catch (error) {
        await caches.delete(CACHE); // leave no half-filled cache behind
        throw error;
      }
    })(),
  );
  // No skipWaiting() here: a new version waits until the user taps "Update" (or every Walio
  // tab is closed), so a running expense entry or backup is never interrupted.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith('walio-') && key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'GET_BUILD')
    event.source?.postMessage({ type: 'BUILD', build: BUILD });
});

/** Same build only: a file is never mixed in from another version's cache. */
async function fromCache(request) {
  const cache = await caches.open(CACHE);
  return cache.match(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Every in-app route is the single-page shell; the cached shell keeps its COOP/COEP headers,
  // so the offline page is still cross-origin isolated (SQLite needs it).
  if (request.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    event.respondWith((async () => (await fromCache(SHELL)) ?? fetch(request))());
    return;
  }
  event.respondWith((async () => (await fromCache(request)) ?? fetch(request))());
});
