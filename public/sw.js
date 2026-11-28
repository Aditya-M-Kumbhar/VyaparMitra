self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open("counter-v1")
      .then((c) =>
        c.addAll(["/", "/style.css", "/home.js", "/icon.svg", "/shop.svg"]),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method === "GET" &&
    new URL(e.request.url).origin === location.origin &&
    !new URL(e.request.url).pathname.startsWith("/api/")
  )
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
