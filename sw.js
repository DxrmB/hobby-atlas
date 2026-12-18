const CACHE_NAME = "hobby-atlas-v12";
const ASSETS = [
  "./", "./index.html", "./manifest.json",
  "./styles/tokens.css", "./styles/layout.css", "./styles/components.css",
  "./js/main.js", "./js/utils.js", "./js/icons.js", "./js/state.js", "./js/engine.js",
  "./js/views/catalog.js", "./js/views/triage.js", "./js/views/quiz.js", "./js/views/bench.js", "./js/views/interests.js", "./js/views/directory.js",
  "./data/hobbies.json", "./data/directory.json", "./data/interests.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request).then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
