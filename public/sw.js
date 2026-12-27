// Keeps the app's shell on the device so it opens without a connection.
// Your data is not cached here: it lives in the app's own storage, and /api is never touched.
const CACHE = "planner-shell-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener("message", (e) => {
  const files = e.data?.files;
  if (!Array.isArray(files) || !files.length) return;
  e.waitUntil(
    (async () => {
      const page = await fetch("/", { cache: "no-store" });
      if (!page.ok || page.redirected) return;
      const cache = await caches.open(CACHE);
      await Promise.all(files.map(async (f) => (await cache.match(f)) || cache.add(f)));
      await cache.put("/", page);
      // Drop files left over from earlier versions.
      for (const r of await cache.keys()) {
        const u = new URL(r.url);
        if (u.pathname !== "/" && !files.includes(u.pathname + u.search)) await cache.delete(r);
      }
    })().catch(() => {}),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate" && url.pathname === "/") {
    e.respondWith(
      Promise.race([
        fetch(e.request),
        new Promise((_, no) => setTimeout(() => no(new Error("slow")), 5000)),
      ]).catch(async () => (await caches.match("/")) ?? fetch(e.request)),
    );
  } else if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request)));
  }
});
