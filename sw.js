// TLF V11: keeps the whole page (code, look, photos) on the device, one cache for each version, so opening TLF does not wait for the network.
// Your data always comes from your own Google Apps Script and is never kept here.
const ID = '1210434e104', C = 'tlf-v11-' + ID, PH = 'tlf-p10', MIC = './mic.js?v=800';
const CORE = ['./index.html', './tlf.css?v=' + ID, './tlf.js?v=' + ID, MIC, './manifest.webmanifest', './logo.svg', './icon-192.png', './apple-touch-icon.png', './bv-400-vi.woff2', './bv-400-la.woff2', './bv-500-vi.woff2', './bv-500-la.woff2', './bv-600-vi.woff2', './bv-600-la.woff2', './bv-700-vi.woff2', './bv-700-la.woff2', './bv-800-vi.woff2', './bv-800-la.woff2'];
const SUM = { css: '5e9bc9453f667966ac2f4975b3a8a349961b20a0d9ae9bc487e479be5ef70e23', js: '4fe8c027eaf7af4aabe9fa5cb5194bb9060b34ff18965ceac22297c4b0ca2cb6' };
const here = u => new URL(u, self.registration.scope).href;
// an upload that is only half done: a tlf.js or tlf.css of another version is never kept, the next opening tries again
const right = (u, r) => { const k = (/^\.\/tlf\.(css|js)\?/.exec(u) || [])[1]; return !k || !self.crypto || !crypto.subtle ? Promise.resolve(true) : r.clone().arrayBuffer().then(b => crypto.subtle.digest('SHA-256', b)).then(d => [...new Uint8Array(d)].map(x => ('0' + x.toString(16)).slice(-2)).join('') === SUM[k]); };
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => Promise.all(CORE.map(u => fetch(new Request(here(u), { cache: 'no-cache' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return right(u, r).then(y => { if (!y) throw new Error(u + ' is from another version'); return c.put(here(u), r); }); })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== PH && !/^tlf-(tai|voice|tieng|note)/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => self.clients.matchAll({ type: 'window' })).then(cs => cs.forEach(c => c.postMessage({ tlfsw: ID })))); });
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const path = './' + u.href.slice(self.registration.scope.length).replace(/#.*$/, '');
  if (q.mode === 'navigate') { if (/^\.\/(index\.html)?(\?|$)/.test(path)) e.respondWith(caches.open(C).then(c => c.match(here('./index.html'))).then(r => r || fetch(q))); return; }
  if (CORE.includes(path) && path !== './index.html') { e.respondWith(caches.open(C).then(c => c.match(here(path)).then(r => r || fetch(q).then(n => { if (n.ok) { const k = n.clone(); right(path, n.clone()).then(y => y && c.put(here(path), k)).catch(() => {}); } return n; })))); return; }
  if (/^\.\/((?![12][0-9a-f])[a-z0-9-]+\.webp|pw-vn[a-z-]*\.woff2)$/.test(path)) e.respondWith(caches.open(PH).then(c => c.match(q.url).then(r => r || fetch(q).then(n => { if (n.ok) c.put(q.url, n.clone()); return n; }))));
});
// V12.1: the teacher rings. A push carries no text: the page left the line for the next lesson on this device (tlf-note)
self.addEventListener('push', e => { e.waitUntil(caches.open('tlf-note').then(c => c.match(here('./__note'))).then(r => r ? r.json() : null).catch(() => null).then(n => self.registration.showNotification('Cô Lâm: đến giờ học rồi', { body: (n && String(n.b || '').slice(0, 140)) || 'Vào lớp 15 phút nhé.', icon: here('./lam-192.png'), badge: here('./icon-192.png'), tag: 'tlf-lam', renotify: true, lang: 'vi', data: 'lop' }))); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(x => x.url.startsWith(self.registration.scope)); if (c) { c.postMessage({ tlfgo: 'lop' }); return c.focus(); } return self.clients.openWindow(here('./index.html#lop')); })); });
