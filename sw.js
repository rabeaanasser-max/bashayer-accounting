/* بشاير هايبر ماركت — service worker (شبكة أولاً: أي نسخة جديدة تظهر على طول) */
const V = 'v7f986be1f3';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './firebase-config.js'];

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(V);
    for (const u of SHELL) { try { await c.add(new Request(u, { cache: 'reload' })); } catch (_) { } }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const ks = await caches.keys();
    await Promise.all(ks.filter(function (k) { return k !== V }).map(function (k) { return caches.delete(k) }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (e) {
  const r = e.request;
  if (r.method !== 'GET') return;
  let u; try { u = new URL(r.url) } catch (_) { return }
  if (u.origin !== self.location.origin) return;   /* فايربيز وأي حاجة برّه السيرفر */
  e.respondWith((async function () {
    const cache = await caches.open(V);
    try {
      const req = (r.mode === 'navigate') ? new Request(r.url, { cache: 'no-store', credentials: 'same-origin' }) : r;
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') { try { await cache.put(r, res.clone()) } catch (_) { } }
      return res;
    } catch (err) {
      let hit = null;
      try { hit = await cache.match(r, { ignoreSearch: r.mode === 'navigate' }) } catch (_) { }
      if (hit) return hit;
      if (r.mode === 'navigate') { const idx = await cache.match('./index.html'); if (idx) return idx }
      throw err;
    }
  })());
});
