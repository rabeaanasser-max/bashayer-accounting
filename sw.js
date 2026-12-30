/* بشاير هايبر ماركت — service worker
   الهدف: البرنامج يفتح في نفس اللحظة من الجهاز، وأي نسخة جديدة توصل بسرعة.
   - صفحة البرنامج: بتتفتح من الجهاز على طول (صفر انتظار للنت)
   - وفي الخلفية بنسأل السيرفر: لو فيه نسخة جديدة بننزّلها ونقول للصفحة «في تحديث»
     فيظهر زرار صغير «في نسخة جديدة» — يفتحها في ثانية.
   - ملفات البرنامج الباقية: من الجهاز على طول وبتتحدث في الخلفية
   - لو أول مرة (مفيش نسخة محفوظة): بنجيب من النت */
const V = 'v21';
/* كاش مستقل لملفات فايربيز والخطوط: نسخها ثابتة ومش بتتغير، وبنحتفظ بيها حتى بعد تحديث البرنامج */
const EXT = 'bashayer-ext-v1';
/* قارئ النصوص (OCR): ملفات ثابتة، بنحتفظ بيها على الجهاز عشان ما تنزّلش كل مرة */
const OCR = 'bashayer-ocr-v1';
const OCR_RE = /^https:\/\/(cdn\.jsdelivr\.net\/npm\/(tesseract|tesseract\.js|tesseract\.js-core)|tessdata\.projectnaptha\.com\/|unpkg\.com\/(tesseract|@tesseract))/;
const EXT_RE = /^https:\/\/(www\.gstatic\.com\/firebasejs\/)/;
const SHELL = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './firebase-config.js'];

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
    await Promise.all(ks.filter(function (k) { return k !== V && k !== EXT && k !== OCR }).map(function (k) { return caches.delete(k) }));
    await self.clients.claim();
    notify({ type: 'sw-activated' });
  })());
});

self.addEventListener('message', function (e) {
  const d = e.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  if (d.type === 'CHECK') checkForUpdate();
});

async function notify(msg) {
  try {
    const cs = await self.clients.matchAll({ type: 'window' });
    cs.forEach(function (c) { try { c.postMessage(msg); } catch (_) { } });
  } catch (_) { }
}

async function save(key, res) {
  try { const c = await caches.open(V); await c.put(key, res.clone()); } catch (_) { }
}

/* بصمة سريعة للنص: الطول + أول وآخر جزء — كفاية لمعرفة إن النسخة اتغيرت */
function sig(t) { return t.length + '|' + t.slice(0, 160) + '|' + t.slice(-160); }

/* نسأل السيرفر (طلب شرطي رخيص) ونقارن بالنسخة المحفوظة */
async function checkForUpdate() {
  try {
    const url = './index.html';
    const cached = await caches.match(url, { ignoreSearch: true });
    if (!cached) return;
    const res = await fetch(new Request(url, { cache: 'no-cache', credentials: 'same-origin' }));
    if (!res || !res.ok) return;
    const nw = await res.clone().text();
    const old = await cached.clone().text();
    if (sig(nw) !== sig(old)) {
      await save(url, res.clone());
      notify({ type: 'stale' });
    }
  } catch (_) { }
}

self.addEventListener('fetch', function (e) {
  const r = e.request;
  if (r.method !== 'GET') return;
  let u; try { u = new URL(r.url) } catch (_) { return }
  /* ملفات فايربيز (النسخة مثبّتة في الرابط) والخطوط: من الجهاز على طول */
  if (EXT_RE.test(r.url)) {
    e.respondWith((async function () {
      const c = await caches.open(EXT);
      const hit = await c.match(r);
      if (hit) return hit;
      const res = await fetch(r);
      if (res && (res.ok || res.type === 'opaque')) { try { await c.put(r, res.clone()) } catch (_) { } }
      return res;
    })());
    return;
  }
  if (OCR_RE.test(r.url)) {
    e.respondWith((async function () {
      const c = await caches.open(OCR);
      const hit = await c.match(r);
      if (hit) return hit;
      const res = await fetch(r);
      if (res && (res.ok || res.type === 'opaque')) { try { await c.put(r, res.clone()); } catch (_) { } }
      return res;
    })());
    return;
  }
  if (u.origin !== self.location.origin) return;   /* أي حاجة تانية برّه السيرفر */

  /* صفحات البرنامج: الشبكة الأول دايمًا — الكاش بس لما النت يقع فعلاً.
     (23/12: كان فيه مهلة 1.5 ثانية وبعدها بيرجع للنسخة المحفوظة، فلو النت بطيء كان بيفضل
     يعرض نسخة قديمة للأبد. اتشالت — مفيش رجوع للكاش إلا لو الطلب نفسه فشل.) */
  if (r.mode === 'navigate') {
    e.respondWith((async function () {
      const cached = await caches.match('./index.html', { ignoreSearch: true });
      if (cached) {
        /* v14: الصفحة بترجع من الجهاز فورًا (صفر انتظار للنت)،
           والتحقق من النسخة الجديدة بيمشي في الخلفية — مش في مسار الفتح */
        e.waitUntil((async function () {
          try {
            const net = await fetch(new Request('./index.html', { cache: 'no-cache', credentials: 'same-origin' }));
            if (net && net.ok) {
              try {
                const nw = await net.clone().text();
                const old = await cached.clone().text();
                if (sig(nw) !== sig(old)) { await save('./index.html', net.clone()); notify({ type: 'stale' }) }
              } catch (_) { }
            }
          } catch (_) { }
        })());
        return cached;
      }
      /* أول مرة: مفيش نسخة محفوظة */
      try {
        const res = await fetch(new Request(r.url, { cache: 'no-cache', credentials: 'same-origin' }));
        if (res && res.ok) { e.waitUntil(save('./index.html', res.clone())); return res; }
        return res;
      } catch (err) {
        return new Response('<h1 style="font-family:sans-serif;direction:rtl;padding:24px">محتاج نت أول مرة عشان البرنامج يتنزّل</h1>',
          { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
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
