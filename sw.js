// Offline support: keep a copy of this page and of the reading tools after the first visit.
// Only code and the text-recognition data are cached. Letters are never sent or stored.
const CACHE = "plainletter-v6";
const SHELL = ["./", "index.html", "style.css", "src/ui.js", "src/extract.js", "src/dates.js", "src/kinds.js", "src/scam.js", "src/ics.js", "src/ocr.js", "src/i18n.js", "src/summary.js", "src/glossary.js", "manifest.webmanifest", "icon.svg", "test/letters/medicaid-renewal.txt", "test/letters/es-medicaid-renovacion.txt"];
const LIBS = /^https:\/\/(cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com)\//;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const ours = url.origin === self.location.origin;
  if (!ours && !LIBS.test(req.url)) return;
  // Our own files: network first (so updates arrive), cache when offline.
  // Pinned library versions never change: cache first.
  e.respondWith(ours
    ? fetch(req).then((r) => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then((c) => c.put(req, copy)); return r; }).catch(() => caches.match(req, { ignoreSearch: true }))
    : caches.match(req).then((hit) => hit || fetch(req).then((r) => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then((c) => c.put(req, copy)); return r; })));
});
