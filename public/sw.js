const CACHE_NAME = "badcoder-offline-v2";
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

function normalizedFlightRequest(request) {
  const url = new URL(request.url);
  url.searchParams.delete("_rsc");
  return new Request(url.toString(), { method: "GET", credentials: "same-origin" });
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

  // Next.js App Router may request React Server Component (Flight) payloads
  // during client-side navigation. Cache the latest payload by pathname so
  // the same visited route can be reopened without a network connection.
  const isFlight = request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");

  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type !== "opaque") {
          await cache.put(request, response.clone());
          await trimCache(cache, 35);
        }
        return response;
      } catch {
        const exact = await cache.match(request);
        if (exact) return exact;
        const nearby = await cache.match(new URL("/dashboard/nearby", self.location.origin).toString());
        return nearby || (await cache.match(OFFLINE_URL));
      }
    })());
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

  if (isFlight) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = normalizedFlightRequest(request);
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type !== "opaque") {
          await cache.put(key, response.clone());
          await trimCache(cache, 60);
        }
        return response;
      } catch {
        return (await cache.match(key)) || Response.error();
      }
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
