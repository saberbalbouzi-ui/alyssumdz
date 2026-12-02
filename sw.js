/* عامل الخدمة: يجعل الموقع قابلاً للتثبيت على الهاتف ويفتح آخر نسخة محفوظة عند انقطاع الإنترنت.
   الشبكة أولاً دائماً (حتى لا يرى الزبون سعراً قديماً)، والصور تُخدم من الذاكرة المؤقتة أولاً مع تحديثها في الخلفية. لا يمسّ طلبات الـ API ولا غير GET. */
const CACHE = "store-v5";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const isImg = u => /\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(u.pathname);
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || /\/api\//.test(u.pathname)) return;
  /* هوية الموقع (الشعار، صورة المشاركة، الأيقونات): الشبكة أولاً دائماً؛ وإلا بقيت النسخة القديمة تُعرض بعد تغييرها. أيقونات الموقع (تبويب المتصفح، الشاشة الرئيسية، تثبيت التطبيق): الشبكة أولاً وإلا ظلّت أيقونة قديمة تُعرض من الذاكرة حتى بعد تغييرها وإعادة تثبيت التطبيق */
  if (/\/assets\/img\/(favicon|apple-touch-icon|icon-[\w-]+)\.png$|\/assets\/img\/(logo|og)\/|\/assets\/img\/[\w-]*logo[\w-]*\.\w+$/.test(u.pathname)) {
    e.respondWith(caches.open(CACHE).then(c => fetch(r, { cache: "no-cache" }).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => c.match(r).then(h => h || Response.error()))));
    return;
  }
  if (isImg(u)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(r).then(hit => { const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; })));      /* تُعرض النسخة المحفوظة فوراً وتتحدّث في الخلفية: صورة بُدّلت بالمسار نفسه تصل في الزيارة التالية */
    return;
  }
  /* ملفات لها ختم محتوى في رابطها (?v=ثمانية أحرف سداسية، يولّدها build-admin-pb.py عند كل إصدار): الرابط يتغيّر إن تغيّر الملف، فتُخدم من الذاكرة المحفوظة فوراً
     بلا طلب شبكة (كانت 115 ملف سكربت للوحة تُعاد مراجعتها مع الشبكة في كل تحديث للصفحة فتبطؤ اللوحة على الهاتف). */
  if (/[?&]v=[0-9a-f]{8}$/.test(u.search)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }))));
    return;
  }
  /* لوحة التحكم والمحرر: الشبكة دائماً (النسخة المحفوظة فقط عند انقطاع الإنترنت) حتى لا تُعرض أدوات قديمة على اتصال بطيء */
  if (/(^|\/)(admin(\.html)?$|editor\/)/.test(u.pathname) || /admin\.html|\/admin([?#]|$)|\/editor\//.test(r.referrer || "")) {
    e.respondWith(caches.open(CACHE).then(c => fetch(r, { cache: "no-cache" }).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => c.match(r).then(h => h || Response.error()))));
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(c => {
      const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; });
      const cached = c.match(r);
      const slow = new Promise(res => setTimeout(() => res(null), 4000)).then(() => cached);      // شبكة بطيئة جداً ⟵ النسخة المحفوظة
      return Promise.race([net, slow.then(h => h || net)]).catch(() => cached.then(h => h || (r.mode === "navigate" ? c.match("index.html") : Response.error())));
    })
  );
});
