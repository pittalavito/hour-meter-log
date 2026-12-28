// Tiene l'app sul telefono: si apre anche senza rete. Cambiare C a ogni versione.
const C = 'letture-ore-1', F = ['./','index.html','app.js','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x!==C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method!=='GET' || new URL(e.request.url).origin!==location.origin) return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r => r || fetch(e.request)));
});
