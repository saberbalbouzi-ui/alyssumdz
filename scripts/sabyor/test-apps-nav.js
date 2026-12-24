#!/usr/bin/env node
/* اختبار رابط «Apps» في الموقع العام (الترويسة + قائمة الجوال + التذييل) وفتح مركز التطبيقات وVerify مباشرةً — بثلاث لغات وأربعة أحجام.
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-apps-nav.js
   يبني الموقع بـSABYOR_ACCOUNT=1 إلى مجلد مؤقت (SABYOR_API_URL = محاكاة محلية) ويخدمه على المنفذ 8911 (المحاكاة 8912)؛ لا يمسّ المخرجات الحية ولا أي خدمة حيّة.
   يغطي: الرابط في الترويسة والتذييل (وقائمة الجوال) لكل صفحة عامة في pages.json (بلا صفحات المركز والحساب) × en/fr/ar؛ أن كل رابط 200 ويفتح /apps/ بعنوانه؛
   فتح /apps/ و/apps/sabyor-verify/ مباشرةً بلا أخطاء كونسول ولا طلبات فاشلة ولا أطراف ثالثة؛ بطاقة Verify في /apps/ تقود إلى صفحتها؛ لا تمرير أفقي ولا تداخل في الترويسة على 390/768/1280/1600؛
   قائمة الجوال تفتح وفيها الرابط؛ رابط «الموقع» في ترويسة المركز يعود إلى الرئيسية؛ الدخول (SSO) باقٍ؛ لا روابط ميتة (كل الروابط الداخلية في الصفحات المفحوصة تعطي 200 ومراسيها موجودة). */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { start } = require("./mock-auth-server.js");
const ROOT = path.resolve(__dirname, "../..");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-appsnav-"));
const WEB = 8911, API = 8912, BASE = "http://127.0.0.1:" + WEB, MOCK = "http://127.0.0.1:" + API;
const LANGS = ["en", "fr", "ar"];
const rows = []; let cur = "?";
const T = (n) => { cur = n; };
function ok(c, name, extra) { rows.push({ t: cur, name, pass: !!c }); if (!c) console.log("  ✗ [" + cur + "] " + name + (extra ? " — " + extra : "")); }
const U = (lang, p) => BASE + (lang === "en" ? "" : "/" + lang) + p;
const rd = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), "utf8"));
const get = (u) => new Promise((res) => { http.get(u, (r) => { let b = ""; r.on("data", (d) => (b += d)); r.on("end", () => res({ status: r.statusCode, body: b })); }).on("error", () => res({ status: 0, body: "" })); });

const VPS = [["desk", { width: 1600, height: 900 }], ["lap", { width: 1280, height: 800 }], ["tab", { width: 768, height: 1024 }], ["phone", { width: 390, height: 844 }]];

(async () => {
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SABYOR_ACCOUNT: "1", SABYOR_API_URL: MOCK }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img", "assets/brand"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT, d), { recursive: true });
  const srv = await start({ apiPort: API, webPort: WEB, root: OUT });
  const br = await chromium.launch({ args: ["--no-sandbox"] });

  const C = {}, A = rd("content/apps.json"); for (const l of LANGS) C[l] = rd("content/" + l + ".json");
  const reg = rd("pages.json").pages;
  const PUBLIC = reg.filter((p) => !p.apps);                       // الصفحات العامة: الرئيسية و/ecommerce (بلا صفحات المركز والحساب)
  const APPSP = reg.filter((p) => p.apps);
  const dirOf = (p) => (p.path ? "/" + p.path.replace(/^\/|\/$/g, "") : "") + "/";
  const hubTitle = (l) => A[l].pages.home.meta.title;

  const newPage = async (vp, extra) => {
    const c = await br.newContext(Object.assign({ viewport: vp }, extra || {})); const p = await c.newPage();
    p._errs = []; p._bad = []; p._ext = [];
    p.on("console", (m) => { if (m.type() === "error") p._errs.push(m.text() + " @" + ((m.location() || {}).url || "")); });
    p.on("pageerror", (e) => p._errs.push(e.message));
    p.on("requestfailed", (r) => p._bad.push("FAIL " + r.url()));
    p.on("response", (r) => { if (r.status() >= 400) p._bad.push(r.status() + " " + r.url()); });
    p.on("request", (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith(MOCK) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) p._ext.push(r.url()); });
    return { c, p };
  };
  const fresh = (p) => { p._errs.length = 0; p._bad.length = 0; p._ext.length = 0; };
  const appsOK = async (p, lang, tag, resp) => {
    ok(resp && resp.status() === 200, `${tag} الرابط يفتح 200`, resp && String(resp.status()));
    ok(new RegExp("/" + (lang === "en" ? "" : lang + "/") + "apps/$").test(p.url()), `${tag} الوجهة /apps/ بنفس اللغة`, p.url());
    ok((await p.title()) === hubTitle(lang) && await p.locator("h1").count() === 1, `${tag} عنوان مركز التطبيقات الصحيح وH1 واحد`, await p.title());
  };

  /* ───────── 1) الرابط في الترويسة والقائمة والتذييل لكل صفحة عامة × لغة × حجم ───────── */
  T("1 رابط Apps في الصفحات العامة");
  ok(PUBLIC.length >= 2 && PUBLIC.every((p) => !p.apps), "الصفحات العامة المفحوصة من pages.json: " + PUBLIC.map((p) => p.id).join(","));
  const crawled = new Set();                                          // كل الروابط الداخلية المصادَفة (للفحص الأخير: لا روابط ميتة)
  for (const lang of LANGS) {
    const lbN = C[lang].nav.apps, lbF = C[lang].footer.apps;
    ok(lbN && lbF && lbN === lbF, `${lang}: نص الرابط في الترويسة والتذييل من content/${lang}.json`, lbN + "/" + lbF);
    for (const pg of PUBLIC) for (const [vn, vp] of VPS) {
      const tag = `[${lang}/${pg.id}/${vn}]`;
      const { c, p } = await newPage(vp, vn === "phone" ? { isMobile: true, hasTouch: true } : {});
      const r = await p.goto(U(lang, dirOf(pg)), { waitUntil: "load" }); await p.waitForTimeout(250);
      ok(r.status() === 200, `${tag} الصفحة تفتح`, String(r.status()));
      // لا تمرير أفقي ولا تداخل في الترويسة
      const m = await p.evaluate(() => { const d = document.documentElement, h = document.querySelector("#hdr .in"); return { sx: d.scrollWidth - d.clientWidth, hov: h.scrollWidth - h.clientWidth, btn: getComputedStyle(document.querySelector(".menu-btn")).display, nav: getComputedStyle(document.querySelector(".nav")).display, hmin: d.classList.contains("hmin") }; });
      ok(m.sx <= 0, `${tag} بلا تمرير أفقي`, String(m.sx));
      ok(m.hov <= 1, `${tag} الترويسة تتسع لروابطها بلا تجاوز`, String(m.hov));
      ok((m.btn === "none") !== (m.nav === "none"), `${tag} إمّا روابط سطح المكتب أو زر القائمة (لا الاثنان ولا لا شيء)`, JSON.stringify(m));
      if (vn === "desk") ok(m.nav !== "none", `${tag} على 1600 تظهر قائمة سطح المكتب كاملة (en/fr/ar)`, JSON.stringify(m));
      // الرابط: ترويسة (إن ظهرت القائمة) أو لوحة الجوال، ثم التذييل
      const href = await p.locator("#hdr .nav a.nav-apps").getAttribute("href");
      ok(href && !/^https?:|^\//.test(href), `${tag} رابط الترويسة نسبي`, href);
      const viaPanel = m.nav === "none";
      if (!viaPanel) {
        const a = p.locator("#hdr .nav a.nav-apps");
        ok(await a.isVisible() && (await a.textContent()).trim() === lbN, `${tag} رابط «${lbN}» ظاهر في الترويسة`);
        const bb = await a.boundingBox(); ok(bb && bb.height < 60, `${tag} رابط الترويسة بسطر واحد (بلا التفاف)`, bb && String(bb.height));
        ok(await p.locator("#hdr .nav a").evaluateAll((l) => l.every((x) => x.getBoundingClientRect().height < 60)), `${tag} كل روابط الترويسة بسطر واحد`);
      } else {
        await p.click(".menu-btn"); await p.waitForTimeout(450);
        const a = p.locator("#panel a.nav-apps");
        ok(await a.isVisible() && (await a.textContent()).trim() === lbN, `${tag} قائمة الجوال تفتح وفيها «${lbN}»`);
        ok(await p.locator(".menu-btn").getAttribute("aria-expanded") === "true", `${tag} زر القائمة aria-expanded=true`);
      }
      // التذييل
      const fl = p.locator(".ft a.nav-apps"); await fl.scrollIntoViewIfNeeded();
      ok(await fl.count() === 1 && await fl.isVisible() && (await fl.textContent()).trim() === lbF, `${tag} رابط «${lbF}» في التذييل`);
      ok(await fl.evaluate((e) => e.closest("nav") && e.closest("nav").getAttribute("aria-label").length > 0), `${tag} رابط التذييل داخل nav بتسمية`);
      // SSO: رابط الدخول (data-acct) باقٍ في الصفحات العامة
      ok(await p.locator(".acct-link[data-acct]").count() >= 1 && await p.locator('script[src*="portal-nav.js"]').count() === 1, `${tag} رابط الدخول وسكربت الجلسة (SSO) باقيان`);
      for (const h of await p.$$eval("a[href]", (a) => a.map((x) => x.href))) if (h.startsWith(BASE)) crawled.add(h.split("#")[0]), (h.includes("#") ? crawled.add(h) : 0);
      // النقر: يفتح /apps/ (ترويسة/لوحة، ثم تذييل) — على سطح المكتب والجوال فقط لتقليل الزمن
      if (vn === "desk" || vn === "phone") {
        const first = viaPanel ? p.locator("#panel a.nav-apps") : p.locator("#hdr .nav a.nav-apps");
        const [nav] = await Promise.all([p.waitForNavigation({ waitUntil: "load" }), first.click()]);
        await appsOK(p, lang, `${tag} ${viaPanel ? "قائمة الجوال" : "ترويسة"}`, nav);
        await p.goBack({ waitUntil: "load" }); await p.waitForTimeout(150);
        const [nav2] = await Promise.all([p.waitForNavigation({ waitUntil: "load" }), p.locator(".ft a.nav-apps").click()]);
        await appsOK(p, lang, `${tag} تذييل`, nav2);
      }
      await c.close();
    }
  }

  /* ───────── 2) فتح /apps/ و/apps/sabyor-verify/ مباشرةً (3 لغات): بلا أخطاء ولا طلبات فاشلة؛ بطاقة Verify ← صفحتها ───────── */
  T("2 فتح مباشر لـ/apps/ و/apps/sabyor-verify/");
  for (const lang of LANGS) {
    const { c, p } = await newPage({ width: 1440, height: 900 });
    const r = await p.goto(U(lang, "/apps/"), { waitUntil: "networkidle" });
    ok(r.status() === 200 && (await p.title()) === hubTitle(lang), `[${lang}] /apps/ مباشرةً 200 وعنوانه`, await p.title());
    const card = p.locator('.a-card[data-app="sabyor-verify"]');
    ok(await card.count() === 1 && await card.isVisible(), `[${lang}] بطاقة Verify ظاهرة في /apps/`);
    ok((await card.locator("h3").textContent()).trim() === A[lang].items["sabyor-verify"].name, `[${lang}] اسم البطاقة من apps.json`);
    ok(p._errs.length === 0 && p._bad.length === 0 && p._ext.length === 0, `[${lang}] /apps/: لا أخطاء كونسول ولا طلبات فاشلة ولا أطراف ثالثة`, [...p._errs, ...p._bad, ...p._ext].slice(0, 3).join(" | "));
    ok(await p.locator("header.a-hdr").count() === 1 && await p.locator("main h1").count() === 1, `[${lang}] ترويسة المركز وH1`);
    const hv = await p.locator("header.a-hdr .a-nav a").first().getAttribute("href");
    ok(await p.locator('.a-logo[href="./"]').count() === 1, `[${lang}] شعار المركز يبقى رابط مركز التطبيقات`);
    const [nv] = await Promise.all([p.waitForNavigation({ waitUntil: "load" }), card.locator("a").first().click()]);
    ok(nv.status() === 200 && new RegExp("/" + (lang === "en" ? "" : lang + "/") + "apps/sabyor-verify/$").test(p.url()), `[${lang}] بطاقة Verify تقود إلى صفحتها`, p.url());
    ok(await p.locator("[data-appcard]").count() === 1 && await p.locator('script[src*="portal-auth.js"]').count() === 1, `[${lang}] صفحة Verify تحمل بطاقة التطبيق وجلسة SSO`);
    await c.close();
    const v = await newPage({ width: 1440, height: 900 }); fresh(v.p);
    const rv = await v.p.goto(U(lang, "/apps/sabyor-verify/"), { waitUntil: "networkidle" }); await v.p.waitForTimeout(500);
    ok(rv.status() === 200 && await v.p.locator("h1").count() === 1, `[${lang}] /apps/sabyor-verify/ مباشرةً 200 وH1`);
    ok(v.p._errs.length === 0 && v.p._bad.length === 0 && v.p._ext.length === 0, `[${lang}] Verify: لا أخطاء كونسول ولا طلبات فاشلة ولا أطراف ثالثة`, [...v.p._errs, ...v.p._bad, ...v.p._ext].slice(0, 3).join(" | "));
    await v.c.close();
  }

  /* ───────── 3) ترويسة/تذييل مركز التطبيقات: رابط «الموقع» يعود إلى الرئيسية؛ رابط Apps في التذييل؛ بلا تمرير أفقي ───────── */
  T("3 صفحات المركز");
  for (const lang of LANGS) for (const pg of APPSP) for (const [vn, vp] of VPS) {
    const tag = `[${lang}/${pg.id}/${vn}]`;
    const { c, p } = await newPage(vp, vn === "phone" ? { isMobile: true, hasTouch: true } : {});
    const r = await p.goto(U(lang, dirOf(pg)), { waitUntil: "load" }); await p.waitForTimeout(250);
    const m = await p.evaluate(() => { const d = document.documentElement, h = document.querySelector("#hdr .in"); return { sx: d.scrollWidth - d.clientWidth, hov: h.scrollWidth - h.clientWidth, btn: getComputedStyle(document.querySelector(".menu-btn")).display }; });
    ok(r.status() === 200 && m.sx <= 0 && m.hov <= 1, `${tag} تفتح بلا تمرير أفقي وبلا تجاوز في الترويسة`, JSON.stringify(m));
    ok(await p.locator(".ft a.nav-apps").count() === 1, `${tag} رابط Apps في التذييل`);
    if (vn === "desk" || vn === "phone") {
      if (m.btn !== "none") { await p.click(".menu-btn"); await p.waitForTimeout(450); }
      const site = p.locator(m.btn !== "none" ? "#panel nav a" : "#hdr .a-nav a").first();
      const href = await site.getAttribute("href"); const label = (await site.textContent()).trim();
      ok(label === A[lang].nav.site, `${tag} أول رابط «${A[lang].nav.site}» (الموقع)`, label);
      const [nv] = await Promise.all([p.waitForNavigation({ waitUntil: "load" }), site.click()]);
      ok(nv.status() === 200 && p.url() === U(lang, "/") && await p.locator("#hdr .nav a.nav-apps, #panel a.nav-apps").count() >= 1, `${tag} «الموقع» يعود إلى رئيسية الموقع العام بنفس اللغة`, p.url() + " href=" + href);
    }
    if (pg.id !== "apps_account") for (const h of await p.$$eval("a[href]", (a) => a.map((x) => x.href))) if (h.startsWith(BASE)) crawled.add(h.split("#")[0]), (h.includes("#") ? crawled.add(h) : 0);
    await c.close();
  }

  /* ───────── 4) لا روابط ميتة: كل رابط داخلي مصادَف يعطي 200 ومرساته موجودة ───────── */
  T("4 الروابط");
  const urls = [...crawled]; const pageCache = {}; let dead = [], n = 0;
  for (const u of urls) {
    const [base, frag] = u.split("#"); n++;
    const r = pageCache[base] || (pageCache[base] = await get(base));
    if (r.status !== 200) { if (!dead.includes(base + " " + r.status)) dead.push(base + " " + r.status); continue; }
    if (frag && !new RegExp('id="' + frag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '"').test(r.body)) dead.push(u + " (مرساة مفقودة)");
  }
  ok(urls.length > 20 && dead.length === 0, `${urls.length} رابطاً داخلياً (بمراسيها): لا رابط ميتاً`, dead.slice(0, 5).join(" | "));

  await br.close(); srv.close && srv.close();
  const f = rows.filter((r) => !r.pass);
  console.log(`\nSABYOR Apps nav: ${rows.length - f.length}/${rows.length} نجحت` + (f.length ? " — فشل: " + f.length : ""));
  fs.rmSync(OUT, { recursive: true, force: true });
  process.exit(f.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
