const cacheName = "retail-shell-v12";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll([
        "/",
        "/retail.css",
        "/retail.js",
        "/retail-tour.js",
        "/retail-voice.js",
        "/cloud-mic.js",
        "/pcm-recorder.js",
        "/voice-intent.js",
        "/readback.js",
        "/market.svg",
        "/icon.svg",
        "/jsqr.js",
        "/list-photo.js",
      ]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (
          key.startsWith("counter-v") ||
          (key.startsWith("retail-shell-") && key !== cacheName)
        )
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  event.respondWith(
    fetch(event.request).catch(
      async () =>
        (await caches.match(event.request)) ||
        (event.request.mode === "navigate"
          ? await caches.match("/")
          : undefined) ||
        Response.error(),
    ),
  );
});
