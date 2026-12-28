// Keeps the app on the phone, so it opens without network.
// Change VERSION at every release, or phones stay on the old one.
const VERSION = 'v4';
const PREFIX = 'hour-meter-log-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-512.png',
  'css/style.css',
  'fonts/barlow-latin-400-normal.woff2',
  'fonts/barlow-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-700-normal.woff2',
  'js/main.js',
  'js/data/backup.js',
  'js/data/db.js',
  'js/data/demo.js',
  'js/data/store.js',
  'js/domain/csv.js',
  'js/domain/dates.js',
  'js/domain/estimates.js',
  'js/domain/numbers.js',
  'js/domain/readings.js',
  'js/services/files.js',
  'js/services/pending-photos.js',
  'js/services/photo-reader.js',
  'js/services/photos.js',
  'js/ui/dom.js',
  'js/ui/month.js',
  'js/ui/reading-form.js',
  'js/ui/screen-fit.js',
  'js/ui/today.js',
  'js/ui/vehicles.js',
];

self.addEventListener('install', (event) => {
  const download = async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  };
  event.waitUntil(download());
});

self.addEventListener('activate', (event) => {
  const removeOld = async () => {
    // Other GitHub Pages of the same user share this storage: touch only our caches.
    const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX));
    await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  };
  event.waitUntil(removeOld());
});

self.addEventListener('fetch', (event) => {
  const isOwnFile = new URL(event.request.url).origin === location.origin;
  if (event.request.method !== 'GET' || !isOwnFile) return;
  const respond = async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(event.request, { ignoreSearch: true })) ?? fetch(event.request);
  };
  event.respondWith(respond());
});
