// Service worker: păstrează aplicația în cache ca să meargă offline.
// La fiecare modificare a fișierelor, crește VERSION ca telefonul să ia versiunea nouă.
const VERSION = 'v1.10.0';
const CACHE = `cheltuieli-${VERSION}`;
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/db.js', './js/calc.js', './js/advice.js', './js/format.js', './js/charts.js', './js/defaults.js',
  './js/ui/common.js', './js/ui/forms.js', './js/ui/home.js', './js/ui/stats.js', './js/ui/subs.js',
  './js/ui/savings.js', './js/ui/firm.js', './js/ui/settings.js', './js/ui/withdrawals.js', './js/ui/goals.js', './js/ui/summary.js', './js/pdf.js', './js/undo.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cheltuieli-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Întâi rețeaua (ca să primești mereu ultima versiune), cu cache-ul ca rezervă
// când nu ai internet sau rețeaua răspunde greu (peste 3 secunde).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    const timeout = new Promise((resolve) => setTimeout(resolve, 3000, null));
    try {
      const res = await Promise.race([network, timeout]);
      if (res) return res;
    } catch { /* offline */ }
    const cached = await cache.match(req, { ignoreSearch: true })
      || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (cached) return cached;
    try { return await network; } catch { return Response.error(); }
  })());
});
