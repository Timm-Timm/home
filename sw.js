const CACHE = "samen-locked-1797575876623";
const ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable.png", "./apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k.startsWith("samen-")).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  const isPhoto = e.request.url.includes("/assets/");
  if (isPhoto) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("./index.html"))));
});
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil((d.enc ? decryptReminder(d.enc) : Promise.resolve(d)).then(m => self.registration.showNotification(m.title || "Knor", {
    body: m.body || "", icon: "icon-192.png", badge: "icon-192.png", tag: d.tag || undefined,
  })));
});
// Agenda reminders are encrypted with the household key, which the app keeps in IndexedDB for this worker.
function decryptReminder(enc) {
  const fallback = { title: "📅 Herinnering", body: "Open Knor voor je afspraak." };
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("knor", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("keys");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = open.result.transaction("keys").objectStore("keys").get("sync");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  }).then(key => {
    const [iv, ct] = enc.split(".");
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(iv) }, key, b64(ct));
  }).then(plain => JSON.parse(new TextDecoder().decode(plain))).catch(() => fallback);
}
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) if ("focus" in w) return w.focus();
    return self.clients.openWindow("./");
  }));
});
