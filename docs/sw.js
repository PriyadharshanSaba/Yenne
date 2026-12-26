// Network first, so data updates arrive; cache fallback, so it opens with no signal.
const C = "yenne-1", FILES = ["./", "index.html", "style.css", "app.js", "geo.js", "icon.svg", "manifest.webmanifest", "data/shops.json", "data/places.json"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("yenne-") && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
