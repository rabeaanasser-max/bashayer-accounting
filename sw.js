/* بشاير هايبر ماركت — service worker
   الهدف: البرنامج يفتح بسرعة، وأي نسخة جديدة ترفعها تظهر على طول.
   - صفحات البرنامج: بنسأل السيرفر الأول (لو فيه جديد بياخده فورًا، ولو مفيش جديد الرد صغير جدًا)
   - ملفات البرنامج الباقية: بتتقرأ من الجهاز على طول وبتتحدث في الخلفية
   - لو النت بطيء أو مقطوع: بيفتح بآخر نسخة محفوظة على الجهاز */
const V = 'v5db59853c4';
const SHELL = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './firebase-config.js'];
const NET_WAIT = 2500;   /* أقصى وقت نستنى فيه السيرفر قبل ما نفتح من النسخة المحفوظة */

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(V);
    /* no-cache = يسأل السيرفر لو فيه جديد بس، مش بينزّل الملف تاني لو مش متغير */
    for (const u of SHELL) { try { await c.add(new Request(u, { cache: 'no-cache' })); } catch (_) { } }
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

async function save(key, res) {
  try { const c = await caches.open(V); await c.put(key, res.clone()); } catch (_) { }
}

self.addEventListener('fetch', function (e) {
  const r = e.request;
  if (r.method !== 'GET') return;
  let u; try { u = new URL(r.url) } catch (_) { return }
  if (u.origin !== self.location.origin) return;   /* فايربيز وأي حاجة برّه السيرفر */

  /* صفحات البرنامج: سؤال السيرفر أولاً (بس من غير ما ننزّل الملف تاني لو مش متغير) */
  if (r.mode === 'navigate') {
    e.respondWith((async function () {
      const cached = await caches.match(r.url, { ignoreSearch: true }) || await caches.match('./index.html');
      const netP = (async function () {
        try {
          const res = await fetch(new Request(r.url, { cache: 'no-cache', credentials: 'same-origin' }));
          if (res && res.ok) save(r.url, res);
          return res;
        } catch (err) { return null; }
      })();
      const net = await Promise.race([netP, new Promise(function (res) { setTimeout(function () { res('LATE'); }, NET_WAIT) })]);
      if (net && net !== 'LATE') return net;
      if (cached) { netP.catch(function () { }); return cached; }
      return netP;
    })());
    return;
  }

  /* باقي الملفات: من الجهاز على طول، والتحديث في الخلفية */
  e.respondWith((async function () {
    const cached = await caches.match(r);
    const netP = fetch(r).then(function (res) {
      if (res && res.ok && res.type === 'basic') save(r, res);
      return res;
    });
    if (cached) { netP.catch(function () { }); return cached; }
    return netP;
  })());
});
