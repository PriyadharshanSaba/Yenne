// Network first and always revalidated, so updates arrive at once; cache fallback, so it opens with no signal.
// The code is stored up front. Store tiles are kept as they are used, so the places you have been work offline.
const C = "yenne-4", FILES = ["./","index.html","style.css","app.js","src/adapters/browser-storage.js","src/adapters/json-area-repository.js","src/adapters/json-region-repository.js","src/adapters/json-store-repository.js","src/adapters/map-links.js","src/adapters/presenter.js","src/application/find-stores.js","src/application/hidden-stores.js","src/application/search-areas.js","src/domain/area.js","src/domain/calendar.js","src/domain/country.js","src/domain/geodesy.js","src/domain/heading.js","src/domain/location.js","src/domain/opening-hours.js","src/domain/region.js","src/domain/store.js","src/platform/area-search.js","src/platform/compass-sensor.js","src/platform/controller.js","src/platform/device.js","src/platform/dial.js","src/platform/dom.js","src/platform/position-sensor.js","src/platform/screen.js","icon.svg","manifest.webmanifest","data/countries.json","data/borders.json","data/dry.json","data/stores/index.json"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("yenne-") && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
