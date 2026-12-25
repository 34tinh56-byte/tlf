// TLF App: keeps the app shell on the phone so it opens instantly and can show a friendly offline screen.
// TLF itself (your data) always comes from Google Apps Script over the network.
const CACHE = 'tlf-app-v10';   // V6.8: microphone for Tự học, animated pictures in anh/
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './mic.js', './noi.html', './logo.svg', './apple-touch-icon.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;            // only our own small files
  // network first (so updates to config.js / index.html arrive), cache as fallback when offline
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
