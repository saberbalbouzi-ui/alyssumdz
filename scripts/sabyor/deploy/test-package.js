// اختبار الحزمة على متصفح حقيقي: يخدم dist/sabyor-pages/site من الجذر (كما على sabyor.com) ويحجب أي طلب خارجي. + اختبار _worker.js بوحدة محاكاة.
// التشغيل: python3 scripts/sabyor/deploy/make-package.py && NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/deploy/test-package.js
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path");
const SITE = path.resolve(__dirname, "../../../dist/sabyor-pages/site"); const PORT = 8771;
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json", ".webp": "image/webp", ".avif": "image/avif", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain", ".xml": "application/xml" };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]); let f = path.join(SITE, p);
  if (!f.startsWith(SITE)) { r.writeHead(403).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f)) { r.writeHead(404, { "content-type": MIME[".html"] }).end(fs.readFileSync(path.join(SITE, "404.html"))); return; }
  r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }).end(fs.readFileSync(f));
}).listen(PORT);
let pass = 0, fail = 0; const ok = (n, c, i) => { if (c) pass++; else { fail++; console.log("FAIL", n, i === undefined ? "" : i); } if (c) console.log("PASS", n); };
(async () => {
  // 1) _worker.js بوحدة محاكاة (ASSETS مُحاكى)
  const W = (await import("file://" + path.join(SITE, "_worker.js"))).default;
  const env = { ASSETS: { fetch: async (rq) => new Response(new URL(rq.url).pathname === "/missing" ? "nf" : "<html>x</html>", { status: new URL(rq.url).pathname === "/missing" ? 404 : 200, headers: { "content-type": new URL(rq.url).pathname.endsWith(".css") ? "text/css" : "text/html" } }) } };
  let r = await W.fetch(new Request("https://www.sabyor.com/ar/ecommerce/?x=1"), env);
  ok("www ← 301 إلى النطاق الأساسي مع المسار والاستعلام", r.status === 301 && r.headers.get("location") === "https://sabyor.com/ar/ecommerce/?x=1", r.headers.get("location"));
  for (const [from, to] of [["/apps/sabyour-verify", "/apps/sabyor-verify/"], ["/apps/sabyour-verify/", "/apps/sabyor-verify/"], ["/fr/apps/sabyour-verify", "/fr/apps/sabyor-verify/"], ["/ar/apps/sabyour-verify/?x=1", "/ar/apps/sabyor-verify/?x=1"], ["/apps/SABYOUR-verify/", "/apps/sabyor-verify/"]]) {
    r = await W.fetch(new Request("https://sabyor.com" + from), env);
    ok("الاسم البديل " + from + " ← 301 إلى " + to, r.status === 301 && r.headers.get("location") === "https://sabyor.com" + to, r.status + " " + r.headers.get("location"));
  }
  r = await W.fetch(new Request("https://sabyor.com/apps/sabyor-verify/"), env); ok("المسار الأساسي /apps/sabyor-verify/ لا يُحوَّل", r.status === 200);
  r = await W.fetch(new Request("https://sabyor.com/apps/sabyour-verify-x/"), env); ok("مسار يشبه البديل لكنه مختلف لا يُحوَّل", r.status === 200);
  r = await W.fetch(new Request("https://www.sabyor.com/apps/sabyour-verify"), env); ok("www + اسم بديل ← 301 إلى النطاق الأساسي أولاً", r.status === 301 && r.headers.get("location") === "https://sabyor.com/apps/sabyour-verify");
  r = await W.fetch(new Request("https://sabyor.com/"), env);
  ok("الرئيسية 200 مع رؤوس الأمان", r.status === 200 && r.headers.get("x-content-type-options") === "nosniff" && r.headers.get("content-security-policy") === "frame-ancestors 'none'" && /permissions-policy/i.test([...r.headers.keys()].join()));
  r = await W.fetch(new Request("https://sabyor.com/demo/form-ar.html"), env); ok("معاينات /demo/ تُضمَّن من الموقع نفسه فقط (frame-ancestors 'self')", r.headers.get("content-security-policy") === "frame-ancestors 'self'", r.headers.get("content-security-policy"));
  r = await W.fetch(new Request("https://sabyor.com/ar/account/"), env); ok("غير /demo/ يبقى frame-ancestors 'none'", r.headers.get("content-security-policy") === "frame-ancestors 'none'");
  r = await W.fetch(new Request("https://sabyor.com/account/login/"), env); ok("صفحات الحساب noindex بالرأس", /noindex/.test(r.headers.get("x-robots-tag") || ""));
  r = await W.fetch(new Request("https://sabyor.com/dashboard/"), env); ok("لوحة المدير noindex بالرأس", /noindex/.test(r.headers.get("x-robots-tag") || ""));
  r = await W.fetch(new Request("https://sabyor.com/ar/"), env); ok("الصفحة العامة بلا noindex", !r.headers.get("x-robots-tag"));
  r = await W.fetch(new Request("https://sabyor.com/assets/css/site.css"), env); ok("الأصول: cache أسبوع", /max-age=604800/.test(r.headers.get("cache-control") || ""));
  r = await W.fetch(new Request("https://sabyor.com/missing"), env); ok("404 تمرَّر كما هي", r.status === 404);
  // 2) المتصفح
  const b = await chromium.launch(); const errs = [], ext = [], bad = [];
  const pg = async (ctx, url) => { const p = await ctx.newPage(); p.on("console", m => { if (m.type() === "error" && !/net::ERR_FAILED/.test(m.text()) && url !== "/nope") errs.push(url + " " + m.text().slice(0, 140)); }); p.on("pageerror", e => errs.push(url + " PAGEERR " + String(e).slice(0, 140)));
    p.on("response", rs => { if (rs.url().startsWith("http://localhost:" + PORT) && rs.status() >= 400 && !rs.url().includes("nope")) bad.push(rs.status() + " " + rs.url()); });
    await p.route("**/*", rt => { const u = rt.request().url(); if (u.startsWith("http://localhost:" + PORT) || u.startsWith("data:")) return rt.continue(); ext.push(u.slice(0, 90)); return rt.abort(); }); return p; };
  for (const vp of [{ w: 1280, h: 800, n: "desktop" }, { w: 390, h: 844, n: "mobile" }]) {
    const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h } });
    for (const u of ["/", "/fr/", "/ar/", "/ecommerce/", "/ar/ecommerce/", "/apps/", "/fr/apps/", "/ar/apps/", "/apps/product-scout/", "/apps/sabyor-verify/", "/fr/apps/sabyor-verify/", "/ar/apps/sabyor-verify/", "/account/login/", "/ar/account/login/", "/account/register/", "/fr/account/register/", "/account/workspace/", "/account/sites/", "/dashboard/"]) {
      const p = await pg(ctx, u); const rsp = await p.goto("http://localhost:" + PORT + u, { waitUntil: "networkidle" }).catch(e => ({ status: () => 0 }));
      ok(vp.n + " " + u + " يفتح 200", rsp.status() === 200, rsp.status());
      const sw = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(vp.n + " " + u + " بلا تمرير أفقي", sw <= 1, sw);
      if (u === "/ar/") ok("اتجاه RTL في العربية", await p.evaluate(() => document.documentElement.dir === "rtl"));
      await p.close();
    }
    await ctx.close();
  }
  const ctx = await b.newContext(); let p = await pg(ctx, "/account/register/"); await p.goto("http://localhost:" + PORT + "/account/register/", { waitUntil: "networkidle" });
  ok("التسجيل مفتوح في الحزمة: نموذج التسجيل بحقل بريد وكلمة مرور", await p.locator('form input[type="password"]').count() >= 1 && await p.locator('form input[type="email"]').count() >= 1, await p.locator('form input[type="password"]').count());
  await p.close();
  p = await pg(ctx, "/nope"); const nf = await p.goto("http://localhost:" + PORT + "/nope"); ok("صفحة 404 ثلاثية اللغات", nf.status() === 404 && (await p.content()).includes("Page introuvable") && (await p.content()).includes("الصفحة غير موجودة"));
  await b.close(); srv.close();
  ok("لا أخطاء JS ولا أخطاء console", errs.length === 0, errs.slice(0, 4));
  ok("لا طلبات محلية فاشلة (404/5xx) لأصول الحزمة", bad.length === 0, bad.slice(0, 4));
  console.log("طلبات خارجية حُجبت (للعلم):", [...new Set(ext.map(u => u.split("/").slice(0, 3).join("/")))].join(", ") || "لا شيء");
  console.log(`\nPASS=${pass} FAIL=${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
