const CACHE_NAME = "hobby-atlas-v116";
const ASSETS = [
  "./", "./index.html", "./manifest.json",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./icons/apple-touch-icon.png",
  "./styles/fonts.css", "./styles/tokens.css", "./styles/layout.css", "./styles/components.css",
  "./fonts/dm-serif-display-latin-ext.woff2", "./fonts/dm-serif-display-latin.woff2", "./fonts/inter-latin-ext.woff2", "./fonts/inter-latin.woff2", "./fonts/jetbrains-mono-latin-ext.woff2", "./fonts/jetbrains-mono-latin.woff2",
  "./js/main.js", "./js/utils.js", "./js/icons.js", "./js/location.js", "./js/state.js", "./js/engine.js", "./js/common-words.js", "./js/search.js", "./js/quiz-rank.js",
  "./js/views/catalog.js", "./js/views/quiz.js", "./js/views/bench.js", "./js/views/interests.js", "./js/views/useful.js", "./js/views/home.js",
  "./js/app/context.js", "./js/app/chrome.js", "./js/app/actions.js", "./js/app/render.js", "./js/app/navigation.js", "./js/app/nearby.js", "./js/app/compare.js", "./js/app/session-dialogs.js", "./js/app/picker.js",
  "./js/app/backup-dialog.js", "./js/app/command-palette.js", "./js/app/quiz-actions.js", "./js/app/home-events.js", "./js/app/bench-events.js", "./js/app/interest-events.js", "./js/app/explore-events.js", "./js/app/drawer-events.js", "./js/app/useful-events.js",
  "./data/hobbies.json", "./data/own_items.json", "./data/interests.json", "./data/pairs.json", "./data/shopping.json", "./data/useful.json",
];

self.addEventListener("install", (event) => {
  // "no-cache" asks the server about each file and only downloads the ones that changed.
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

async function matchFallback(request) {
  if (request.mode === "navigate") {
    return (await caches.match("./index.html")) || (await caches.match("./"));
  }
  return caches.match(request, { ignoreSearch: true });
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  event.respondWith(
    // Ask the server each time, so a reload never shows a copy the browser is still holding.
    fetch(event.request, { cache: "no-cache" }).then(async (res) => {
      if (res && res.status === 200 && res.type === "basic") {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return res;
      }
      if (res && res.status >= 500) {
        const cached = await matchFallback(event.request);
        if (cached) return cached;
      }
      return res;
    }).catch(() => matchFallback(event.request))
  );
});
