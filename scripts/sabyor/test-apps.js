#!/usr/bin/env node
/* اختبار SABYOR APPS (/apps و/apps/product-scout و/apps/account) بثلاث لغات وثلاثة أحجام.
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-apps.js [مجلد_اللقطات]
   يبني في مجلد مؤقت (لا يمسّ المخرجات الحية) ثم يخدمه محلياً. لا يختبر: الدفع/التراخيص/الحسابات الفعلية (غير موجودة بعد)، ولا خدمة الحساب الحية. */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const ROOT = path.resolve(__dirname, "../..");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-apps-"));
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
const PORT = 8903, BASE = "http://127.0.0.1:" + PORT;
const rows = []; let cur = "?";
const T = (n) => { cur = n; };
function ok(c, name, extra) { rows.push({ t: cur, name, pass: !!c }); if (!c) console.log("  ✗ [" + cur + "] " + name + (extra ? " — " + extra : "")); }
const U = (lang, p) => BASE + (lang === "en" ? "" : "/" + lang) + p;
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
function serve(root) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("nf"); }
      r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f));
    }).listen(PORT, "127.0.0.1", () => res(s));
  });
}
const PAGES = [["home", "/apps/"], ["scout", "/apps/product-scout/"], ["acc", "/apps/account/"]];

(async () => {
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SABYOR_ACCOUNT: "1" }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img", "assets/brand"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT, d), { recursive: true });
  const srv = await serve(OUT);
  const br = await chromium.launch({ args: ["--no-sandbox"] });

  T("1 البنية والمخرجات");
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, "content/apps-catalog.json"), "utf8"));
  const txt = JSON.parse(fs.readFileSync(path.join(__dirname, "content/apps.json"), "utf8"));
  const shape = (o) => Array.isArray(o) ? "[" + (o.length ? shape(o[0]) : "") + "]#" + o.length : (o && typeof o === "object") ? "{" + Object.keys(o).sort().map((k) => k + ":" + shape(o[k])).join(",") + "}" : typeof o;
  ok(shape(txt.en) === shape(txt.fr) && shape(txt.en) === shape(txt.ar), "apps.json: مخطط متطابق بالإنجليزية والفرنسية والعربية");
  for (const l of ["en", "fr", "ar"]) {
    ok(cat.apps.every((a) => txt[l].items[a.id] && txt[l].status[a.status] && cat.categories.includes(a.cat)), l + ": كل تطبيق في الكتالوج له نص وحالة وتصنيف");
    ok(cat.categories.every((c) => txt[l].cats[c]), l + ": نص لكل تصنيف");
    for (const [k, v] of Object.entries(txt[l].pages)) ok(v.meta.title && v.meta.description && v.meta.description.length >= 100, l + ": بيانات SEO لصفحة " + k, v.meta.description && v.meta.description.length);
  }
  const live = require("./cfg").out_dir;
  for (const f of ["index.html", "ecommerce/index.html", "fr/index.html", "ar/index.html", "assets/css/site.css", "assets/js/site.js"]) {
    ok(fs.readFileSync(path.join(OUT, f)).equals(fs.readFileSync(path.join(ROOT, live, f))), "الصفحة الحالية لم تتغير بايتاً: " + f);
  }
  const sm = fs.readFileSync(path.join(OUT, "seo-urls.txt"), "utf8");
  ok(/\/apps\/\n/.test(sm) && /apps\/product-scout\/\n/.test(sm) && !/apps\/account/.test(sm), "خريطة الموقع: /apps و/product-scout فقط (تطبيقاتي noindex)");

  const ctx = (vp, extra) => br.newContext(Object.assign({ viewport: vp }, extra || {}));
  const VPS = [["desk", { width: 1440, height: 900 }], ["tab", { width: 820, height: 1100 }], ["phone", { width: 390, height: 844 }]];
  for (const lang of ["en", "fr", "ar"]) {
    for (const [vn, vp] of VPS) {
      const c = await ctx(vp, vn === "phone" ? { isMobile: true, hasTouch: true } : {}); const page = await c.newPage();
      const errs = [], ext = [];
      page.on("console", (m) => { if (m.type() === "error") errs.push(m.text() + " @" + (m.location() || {}).url); }); page.on("pageerror", (e) => errs.push(e.message));
      page.on("request", (r) => { if (!r.url().startsWith(BASE)) ext.push(r.url()); });
      for (const [id, p] of PAGES) {
        T("2 " + lang + "/" + vn + "/" + id);
        const resp = await page.goto(U(lang, p), { waitUntil: "networkidle" });
        ok(resp.status() === 200, "الصفحة تُفتح (200)");
        await page.evaluate(() => { document.querySelectorAll(".rv").forEach((e) => e.classList.add("in")); document.querySelectorAll("img[loading=lazy]").forEach((i) => { i.loading = "eager"; }); });
        await page.waitForLoadState("networkidle"); await page.waitForTimeout(300);
        const g = await page.evaluate(() => {
          const de = document.documentElement, bad = [];
          document.querySelectorAll("body *").forEach((el) => {
            if (!el.checkVisibility || !el.checkVisibility() || el.closest("svg,script,style,noscript,.sr,.vfh-stage,.vfd-phone")) return;
            const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) return;
            const px = parseFloat(getComputedStyle(el).fontSize); if (px < 12.5) bad.push((el.className || el.tagName) + ":" + px);
          });
          const hrefs = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
          const names = [...document.querySelectorAll("a,button,summary")].filter((e) => e.checkVisibility && e.checkVisibility() && !(e.textContent || "").trim() && !e.getAttribute("aria-label")).length;
          const imgs = [...document.images].filter((i) => !i.complete || !i.naturalWidth).length;
          return { dir: de.dir, lang: de.lang, ovf: de.scrollWidth - de.clientWidth, bad: bad.slice(0, 5), hrefs, names, imgs, h1: document.querySelectorAll("h1").length, robots: (document.querySelector('meta[name=robots]') || {}).content, alt: document.querySelectorAll("html[lang] link[hreflang]").length, canon: (document.querySelector('link[rel=canonical]') || {}).href };
        });
        ok(g.dir === (lang === "ar" ? "rtl" : "ltr") && g.lang === lang, "اتجاه ولغة الصفحة");
        ok(g.ovf <= 1, "لا تمرير أفقي", g.ovf);
        ok(g.bad.length === 0, "لا خط أصغر من 12.5px", g.bad.join(" | "));
        ok(g.names === 0, "كل رابط/زر له اسم مفهوم");
        ok(g.imgs === 0, "كل الصور تُحمَّل");
        ok(g.h1 === 1, "عنوان h1 واحد", g.h1);
        ok(g.hrefs.every((h) => h && h !== "#" && !/^javascript:/i.test(h)), "لا روابط فارغة أو ميتة (#)");
        ok(g.robots && (id === "acc" ? /noindex/.test(g.robots) : /^index/.test(g.robots)), "robots مناسب للصفحة", g.robots);
        ok(g.alt >= 4, "روابط hreflang موجودة");
        if (vn === "desk") {                                    // فحص الروابط الداخلية فعلياً مرة واحدة لكل لغة/صفحة
          const bad = [];
          for (const h of [...new Set(g.hrefs.filter((h) => !/^(https?:|mailto:|#)/.test(h)))]) {
            const url = new URL(h, page.url()); const r = await fetch(url.origin + url.pathname).catch(() => null);
            if (!r || r.status !== 200) bad.push(h);
          }
          ok(bad.length === 0, "كل الروابط الداخلية تفتح صفحة موجودة", bad.join(","));
          for (const h of g.hrefs.filter((h) => h.startsWith("#") && h.length > 1)) { if (!(await page.$(h))) bad.push(h); }
          ok(bad.length === 0, "كل المراسي لها هدف", bad.join(","));
        }
        if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${id}-${lang}-${vn}.png`), fullPage: true }); }
      }
      T("3 " + lang + "/" + vn + " الرئيسية");
      await page.goto(U(lang, "/apps/"), { waitUntil: "networkidle" });
      await page.evaluate(() => document.querySelectorAll(".rv").forEach((e) => e.classList.add("in")));
      const n = await page.$$eval(".a-card", (a) => a.length), nCat = await page.$$eval(".a-cat", (a) => a.length);
      ok(n === cat.apps.filter((a) => a.featured).length && nCat === 7, "عدد البطاقات والتصنيفات من الكتالوج", n + "/" + nCat);
      const soon = await page.$$eval(".a-card", (cs) => cs.filter((c) => c.querySelector(".s-soon")).map((c) => ({ a: !!c.querySelector("a"), off: !!c.querySelector(".a-off") })));
      ok(soon.every((s) => !s.a && s.off), "تطبيق «قريباً»: لا رابط ونص حالة معطَّل");
      ok(await page.$$eval(".a-card:not(:has(.s-soon)) a[href]", (a) => a.length) === n - soon.length, "كل تطبيق متاح له رابط");
      // التصفية: تصنيف بلا تطبيقات ← حالة فارغة؛ تصنيف فيه تطبيق ← بطاقة واحدة؛ إعادة ← الكل
      await page.click('.a-cat[data-cat="seo"]');
      ok(await page.$$eval(".a-card:not([hidden])", (a) => a.length) === 0 && await page.isVisible("[data-empty]"), "تصنيف بلا تطبيقات يعرض حالة فارغة");
      await page.click('.a-cat[data-cat="research"]');
      ok(await page.$$eval(".a-card:not([hidden])", (a) => a.length) === 1 && !(await page.isVisible("[data-empty]")), "تصنيف البحث: بطاقة واحدة");
      ok((await page.getAttribute('.a-cat[data-cat="research"]', "aria-pressed")) === "true", "aria-pressed يعكس التصنيف المختار");
      await page.click("[data-reset]");
      ok(await page.$$eval(".a-card:not([hidden])", (a) => a.length) === n, "«عرض الكل» يعيد كل التطبيقات");
      if (vn === "phone") {                                     // قائمة الهاتف
        await page.click(".menu-btn"); await page.waitForTimeout(450);
        ok(await page.isVisible("#panel a[href]") && (await page.getAttribute(".menu-btn", "aria-expanded")) === "true", "قائمة الهاتف تفتح وفيها روابط");
        ok(await page.$$eval("#panel a", (a) => a.length) === 7, "قائمة الهاتف: 5 روابط + دخول + إنشاء حساب");
        await page.keyboard.press("Escape"); await page.waitForTimeout(450);
        ok((await page.getAttribute(".menu-btn", "aria-expanded")) === "false", "Escape يغلق القائمة");
      } else {                                                  // قائمة اللغة
        await page.click(".a-lang summary");
        ok(await page.isVisible(".a-lang-m a[hreflang=fr]"), "قائمة اللغة تفتح");
        await page.mouse.click(5, 300); await page.waitForTimeout(100);
        ok(!(await page.isVisible(".a-lang-m")), "النقر خارجها يغلقها");
      }
      ok(ext.length === 0, "لا طلبات لأطراف ثالثة", ext.slice(0, 3).join(","));
      ok(errs.length === 0, "لا أخطاء JS/Console", errs.slice(0, 3).join(" | "));
      await c.close();
    }
  }

  T("4 تنقّل بين الصفحات (Product Scout)");
  const c2 = await ctx({ width: 1440, height: 900 }); const p2 = await c2.newPage();
  await p2.goto(U("ar", "/apps/"), { waitUntil: "networkidle" });
  await p2.click('.a-card[data-app="product-scout"] a'); await p2.waitForLoadState("networkidle");
  ok(/\/ar\/apps\/product-scout\/$/.test(p2.url()), "بطاقة Product Scout ← صفحتها بنفس اللغة", p2.url());
  await p2.click(".a-crumb a"); await p2.waitForLoadState("networkidle");
  ok(/\/ar\/apps\/#apps$/.test(p2.url()), "رابط «كل التطبيقات» يعيد إلى المركز", p2.url());
  await p2.goto(U("en", "/apps/product-scout/"), { waitUntil: "networkidle" });
  ok(await p2.$$eval(".a-list.yes li", (a) => a.length) >= 5 && await p2.$$eval(".a-list.soon li", (a) => a.length) >= 3, "قسم الإتاحة يفصل المتاح عمّا لا يعمل بعد");
  const fake = (await p2.evaluate(() => document.body.innerText)).match(/\b\d[\d,.]*\+?\s?(users|customers|merchants)|★|⭐|\bstars?\b/i);
  ok(!fake, "لا أرقام استخدام أو تقييمات مختلقة", fake && fake[0]);
  await c2.close();

  await br.close(); srv.close();
  const f = rows.filter((r) => !r.pass);
  console.log(`\nSABYOR APPS: ${rows.length - f.length}/${rows.length} نجحت` + (f.length ? " — فشل: " + f.length : ""));
  fs.rmSync(OUT, { recursive: true, force: true });
  process.exit(f.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
