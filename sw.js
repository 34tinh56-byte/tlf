// TLF V10: keeps the whole page (code, look, photos) on the device, one cache for each version, so opening TLF does not wait for the network.
// Your data always comes from your own Google Apps Script and is never kept here.
const ID = '1004e641e7f', C = 'tlf-v10-' + ID, PH = 'tlf-p10', MIC = './mic.js?v=800';
const CORE = ['./index.html', './app/tlf.css?v=' + ID, './app/tlf.js?v=' + ID, MIC, './manifest.webmanifest', './logo.svg', './icon-192.png', './apple-touch-icon.png', './app/f/bv-400-vi.woff2', './app/f/bv-400-la.woff2', './app/f/bv-500-vi.woff2', './app/f/bv-500-la.woff2', './app/f/bv-600-vi.woff2', './app/f/bv-600-la.woff2', './app/f/bv-700-vi.woff2', './app/f/bv-700-la.woff2', './app/f/bv-800-vi.woff2', './app/f/bv-800-la.woff2'];
const here = u => new URL(u, self.registration.scope).href;
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => Promise.all(CORE.map(u => fetch(new Request(here(u), { cache: 'no-cache' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(here(u), r); })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== PH && !/^tlf-(tai|voice|tieng)/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => self.clients.matchAll({ type: 'window' })).then(cs => cs.forEach(c => c.postMessage({ tlfsw: ID })))); });
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const path = './' + u.href.slice(self.registration.scope.length).replace(/#.*$/, '');
  if (q.mode === 'navigate') { if (/^\.\/(index\.html)?(\?|$)/.test(path)) e.respondWith(caches.open(C).then(c => c.match(here('./index.html'))).then(r => r || fetch(q))); return; }
  if (CORE.includes(path) && path !== './index.html') { e.respondWith(caches.open(C).then(c => c.match(here(path)).then(r => r || fetch(q).then(n => { if (n.ok) c.put(here(path), n.clone()); return n; })))); return; }
  if (/^\.\/app\/p\/[a-z0-9-]+\.webp$/.test(path)) e.respondWith(caches.open(PH).then(c => c.match(q.url).then(r => r || fetch(q).then(n => { if (n.ok) c.put(q.url, n.clone()); return n; }))));
});
