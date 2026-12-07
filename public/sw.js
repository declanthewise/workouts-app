// Homebody's service worker: makes launches from the home screen skip the
// network. Everything is served from the cache at once and refreshed in the
// background, so a new deploy shows up on the launch after the one that
// fetched it. Hashed build assets never change, so they're cache-first.
const CACHE = "homebody-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com";
  if (!sameOrigin && !fonts) return;

  // Immutable: hashed build output and font files.
  if (url.pathname.startsWith("/assets/") || url.host === "fonts.gstatic.com") {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((res) => {
              if (res.ok || res.type === "opaque") cache.put(request, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

  // Everything else (the page, icons, font CSS): stale-while-revalidate.
  // Navigations all map to "/" — it's a single page.
  const key = request.mode === "navigate" ? "/" : request;
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(key).then((hit) => {
        const fresh = fetch(request)
          .then((res) => {
            if (res.ok || res.type === "opaque") cache.put(key, res.clone());
            return res;
          })
          .catch(() => hit);
        if (hit) {
          event.waitUntil(fresh);
          return hit;
        }
        return fresh;
      })
    )
  );
});
