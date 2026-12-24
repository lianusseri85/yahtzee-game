// Service Worker: שומר עותק של המשחק בטלפון, כדי שייפתח גם בלי אינטרנט (למשל במצב טיסה).
// קבצי המשחק: קודם מהרשת (כדי שעדכונים יגיעו), ואם אין רשת, מהעותק השמור.
// בקשות לשרתים אחרים (Firebase) לא עוברות דרך כאן: בלי אינטרנט המשחק לא פונה אליהם בכלל.

const CACHE = "yahtzee-v3";
const ASSETS = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "scoring.js",
  "firebase-config.js",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];
const NETWORK_TIMEOUT_MS = 5000; // רשת תקועה (Wi-Fi במטוס) לא תעכב את פתיחת המשחק

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT_MS);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (req.mode === "navigate") return (await cache.match("index.html")) || Response.error();
    return Response.error();
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
