// Bewaart de app op het toestel zodat ze ook zonder internet werkt.
// Verhoog VERSION bij elke wijziging zodat telefoons de nieuwe versie ophalen.
const VERSION = 'v17';
const CACHE = 'voeding-' + VERSION;
const FILES = [
  './',
  'index.html',
  'style.css',
  'forma.css',
  'app.js',
  'foods.js',
  'cutplan.js',
  'weight.js',
  'training.js',
  'supplements.js',
  'vital.js',
  'home.js',
  'manifest.webmanifest',
  'onyx/',
  'onyx/index.html',
  'onyx/manifest.webmanifest',
  'fonts/michroma-latin.woff2',
  'fonts/syncopate-latin.woff2',
  'fonts/inter-latin.woff2',
  'icons/forma-180.png',
  'icons/forma-192.png',
  'icons/forma-512.png',
  'icons/onyx-180.png',
  'icons/onyx-192.png',
  'icons/onyx-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Eerst het netwerk proberen (zodat updates meteen binnenkomen), anders de opgeslagen versie.
// GitHub Pages laat browsers bestanden 10 minuten bewaren; 'no-cache' vraagt altijd na of er iets nieuws is.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const sameOrigin = new URL(e.request.url).origin === location.origin;
  e.respondWith(
    fetch(sameOrigin ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : e.request)
      .then(res => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match(e.request.url.includes('/onyx/') ? 'onyx/' : './')))
  );
});
