const CACHE_NAME = "badcoder-offline-v5";
const OFFLINE_URL = "/offline.html";
const OFFLINE_DASHBOARD_URL = "/offline-dashboard.html";
const PRECACHE_URLS = [OFFLINE_URL, OFFLINE_DASHBOARD_URL, "/pwa-icon.svg"];
const MAX_RUNTIME_ENTRIES = 220;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("badcoder-offline-") && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
async function trimCache(cache, maxEntries = MAX_RUNTIME_ENTRIES) {
  const keys = await cache.keys();
  if (keys.length > maxEntries) await Promise.all(keys.slice(0, keys.length - maxEntries).map(key => cache.delete(key)));
}
function isSameOrigin(request) { return new URL(request.url).origin === self.location.origin; }
function isExcluded(url) {
  return url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname.startsWith("/_next/image");
}
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !isSameOrigin(request)) return;
  const url = new URL(request.url);
  if (isExcluded(url)) return;
  const isNavigation = request.mode === "navigate";
  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname === "/pwa-icon.svg" || url.pathname.startsWith("/fonts/");
  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        const type = response.headers.get("content-type") || "";
        if (response.ok && response.type !== "opaque" && type.includes("text/html")) {
          await cache.put(request, response.clone());
          await trimCache(cache, 40);
          return response;
        }
        return (await cache.match(url.pathname.startsWith("/dashboard") ? OFFLINE_DASHBOARD_URL : OFFLINE_URL)) || Response.error();
      } catch {
        if (url.pathname.startsWith("/dashboard")) return (await cache.match(OFFLINE_DASHBOARD_URL)) || Response.error();
        return (await cache.match(request)) || (await cache.match(OFFLINE_URL)) || Response.error();
      }
    })());
    return;
  }
  const isFlight = request.headers.get("RSC") === "1" || request.headers.get("Accept")?.includes("text/x-component");
  if (isFlight) { event.respondWith(fetch(request)); return; }
  if (isStatic) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME), cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type !== "opaque") { await cache.put(request, response.clone()); await trimCache(cache); }
      return response;
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok && response.type !== "opaque") { await cache.put(request, response.clone()); await trimCache(cache); }
      return response;
    } catch { return (await cache.match(request)) || Response.error(); }
  })());
});