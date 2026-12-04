// Cache exclusivo da Home; não intercepta APIs nem páginas autenticadas do portal.
const CACHE_NAME = "cockpit-home-v2.0.0-sky2";
const ASSETS = ["./index.html", "./script.js?v=sky-1.1.0", "./js/dynamic-sky.js?v=1.1.0", "./css/dynamic-sky.css?v=1.1.0", "./style.css", "./manifest.json"];
const urls = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key !== CACHE_NAME && (key.startsWith("cockpit-home-") || key === "cockpit-cache-v9.2.0")
  ).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !urls.has(event.request.url)) return;
  event.respondWith(fetch(event.request).then(async response => {
    if (response.ok) { const cache = await caches.open(CACHE_NAME); await cache.put(event.request, response.clone()); }
    return response;
  }).catch(async () => (await caches.open(CACHE_NAME)).match(event.request).then(response => response || Response.error())));
});
