// HYPER service worker: offline access to pages already visited.
//
// - Pages and /data/*.json: network first, so a daily data update shows up on the
//   next visit; the cached copy is used only when offline.
// - /_next/static/*, icons, images: cache first (file names are content-hashed or stable).
// Bump CACHE_VERSION to drop old caches after a format change.

const CACHE_VERSION = "v3"; // v3: page list (2026-12-30)
const PAGES = `hyper-pages-${CACHE_VERSION}`;
const STATIC = `hyper-static-${CACHE_VERSION}`;

self.addEventListener("install", (event) => {
  // one at a time: with addAll a single missing page would fail the whole install
  event.waitUntil(
    caches.open(PAGES).then((cache) => Promise.allSettled(["/", "/market/", "/stocks/", "/custom/"].map((page) => cache.add(page)))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === "navigate") return (await cache.match("/")) ?? Response.error();
    return Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/splash/")) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
