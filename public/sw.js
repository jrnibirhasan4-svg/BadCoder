const CACHE_NAME = "badcoder-offline-v4";
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [OFFLINE_URL, "/pwa-icon.svg"];
const MAX_RUNTIME_ENTRIES = 180;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("badcoder-offline-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function trimCache(cache, maxEntries = MAX_RUNTIME_ENTRIES) {
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
  }
}

function isSameOrigin(request) {
  return new URL(request.url).origin === self.location.origin;
}

function isExcluded(url) {
  return url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/_next/image");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !isSameOrigin(request)) return;

  const url = new URL(request.url);
  if (isExcluded(url)) return;

  const isNavigation = request.mode === "navigate";
  const isStatic = url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/pwa-icon.svg" ||
    url.pathname.startsWith("/fonts/");

  // Handle real browser document navigations FIRST. A URL can contain Next.js
  // routing parameters; it must never cause a Flight payload to be returned as a page.
  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        const contentType = response.headers.get("content-type") || "";

        // A document navigation must receive HTML, never a raw RSC/Flight stream.
        if (response && response.ok && response.type !== "opaque" && contentType.includes("text/html")) {
          await cache.put(request, response.clone());
          await trimCache(cache, 35);
          return response;
        }

        return (await cache.match(OFFLINE_URL)) || Response.error();
      } catch {
        const exact = await cache.match(request);
        if (exact) return exact;
        return (await cache.match(OFFLINE_URL)) || Response.error();
      }
    })());
    return;
  }

  // Client-side Next.js Flight requests are not documents and are never cached.
  const isFlight = request.headers.get("RSC") === "1" ||
    request.headers.get("Accept")?.includes("text/x-component");

  if (isFlight) {
    event.respondWith(fetch(request));
    return;
  }

  if (isStatic) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok && response.type !== "opaque") {
        await cache.put(request, response.clone());
        await trimCache(cache);
      }
      return response;
    })());
    return;
  }

  // Runtime-cache same-origin GET assets (images, CSS, scripts and fonts).
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== "opaque") {
        await cache.put(request, response.clone());
        await trimCache(cache);
      }
      return response;
    } catch {
      return (await cache.match(request)) || Response.error();
    }
  })());
});
