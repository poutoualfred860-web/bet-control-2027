const CACHE = "bet-control-v2";
const FICHIERS = ["./", "index.html", "style.css", "app.js", "manifest.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(noms =>
      Promise.all(noms.filter(n => n !== CACHE).map(n => caches.delete(n)))
    )
  );
});

self.addEventListener("fetch", e => {
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
