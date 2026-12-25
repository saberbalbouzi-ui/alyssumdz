#!/usr/bin/env node
/* اختبار صفحة SABYOR Verify داخل مركز SABYOR APPS (/apps/sabyor-verify/ وبطاقة «افتح» الحيّة) في متصفح حقيقي (Playwright) — على **محاكاة** (mock-auth-server.js + معالج وسيط منصة محاكى هنا)، لا على أي خدمة حيّة.
   يبني الموقع بـSABYOR_ACCOUNT=1 إلى مجلد مؤقت (SABYOR_API_URL = المحاكاة) ويبني نسخة بـSABYOR_ACCOUNT=0 لفحص محتوى الاحتياط.
   ما لا يثبته: سلوك وسيط المنصة الحقيقي/SSO/Verify الحيّ (غير منشورة)؛ يثبت فقط عقد الواجهة معها كما يوثّقه platform/api/src/modules/verify.js.
   اختبار main (test-apps.js) يغطي الصفحات الأخرى في المركز؛ هذا يغطي صفحة Verify وبطاقتها وبطاقة الكتالوج وتحويل الاسم البديل.
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-verify-page.js [مجلد_لقطات] */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { start } = require("./mock-auth-server.js");

const ROOT = path.resolve(__dirname, "../..");
const API = 8898, WEB = 8897, BASE = "http://127.0.0.1:" + WEB, MOCK = "http://127.0.0.1:" + API;
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-apps-")), OUT0 = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-apps0-"));
let pass = 0, fail = 0; const failures = [];
function ok(c, name, extra) { if (c) { pass++; } else { fail++; failures.push(name + (extra ? " — " + extra : "")); console.log("  ✗ " + name + (extra ? " — " + extra : "")); } }
const LANGS = ["en", "fr", "ar"];
const U = (lang, p) => BASE + (lang === "en" ? "" : "/" + lang) + p;
const APPS = (lang) => U(lang, "/apps/"), VER = (lang) => U(lang, "/apps/sabyor-verify/");
const C = {}, A = {}, CAT = JSON.parse(fs.readFileSync(path.join(__dirname, "content/apps-catalog.json"), "utf8"));
for (const l of LANGS) { C[l] = JSON.parse(fs.readFileSync(path.join(__dirname, "content", l + ".json"), "utf8")); A[l] = JSON.parse(fs.readFileSync(path.join(__dirname, "content/apps.json"), "utf8"))[l]; }
const V = (l) => A[l].pages.verify, CARD = (l) => V(l).card;
const shape = (o) => Array.isArray(o) ? "[" + (o.length ? shape(o[0]) : "") + "]#" + o.length : (o && typeof o === "object") ? "{" + Object.keys(o).sort().map((k) => k + ":" + shape(o[k])).join(",") + "}" : typeof o;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ───── وسيط المنصة المحاكى (عقد: POST {method,path,body,idempotencyKey} ← {ok,status,data}) ───── */
const PX = { mode: "plans", log: [], orders: {}, launch: null };
const PLANS = [
  { item_id: "vf_basic", title: "Verify Basic", price: 3000, currency: "DZD", days: 30, plan: "verify_basic", ops_limit: 200, ccp: false, sms_layer: false },
  { item_id: "vf_pro", title: "Verify Pro", price: 7500, currency: "DZD", days: 30, plan: "verify_pro", ops_limit: 0, ccp: true, sms_layer: true },
];
const EXPIRES = Math.floor(Date.UTC(2027, 5, 15) / 1000);
async function proxy(req, res, h) {
  const b = await h.readBody(req), u = h.authUser(req);
  PX.log.push({ method: b.method, path: b.path, body: b.body, idem: b.idempotencyKey, auth: req.headers["authorization"] || "", apikey: req.headers["apikey"] || "", user: u && u.email });
  const m = PX.mode, J = (code, o) => h.json(res, code, o);
  if (m === "404") return J(404, { error: "not_found" });
  if (!u) return J(401, { error: "unauthorized" });
  if (m === "401") return J(401, { error: "unauthorized" });
  if (m === "403") return J(403, { error: "forbidden" });
  if (m === "pna") return J(400, { error: "path_not_allowed" });
  if (m === "502") return J(502, { error: "upstream_failed" });
  if (m === "inner503") return J(200, { ok: true, status: 503, data: { error: { code: "verify_unavailable" } } });
  const base = { slug: "sabyor-verify", first_party: true, name: "SABYOR Verify", description: "x", billing: "central", plans: PLANS };
  if (b.method === "GET" && b.path === "/v1/verify/app") {
    if (m === "entitled") return J(200, { ok: true, status: 200, data: Object.assign({}, base, { available: true, entitled: true, plan: { id: "verify_pro", name: "Verify Pro", ops_limit: 0, ccp: 1, sms_layer: 1, period_start: EXPIRES - 2592000, expires_at: EXPIRES } }) });
    if (m === "entitled-pe") return J(200, { ok: true, status: 200, data: Object.assign({}, base, { available: true, entitled: true, plan: { id: "verify_pro", period_end: EXPIRES } }) });
    if (m === "unavailable") return J(200, { ok: true, status: 200, data: Object.assign({}, base, { available: false, entitled: false, plan: null }) });
    if (m === "xss") return J(200, { ok: true, status: 200, data: Object.assign({}, base, { name: "<img src=x onerror=window.__xss=1>V", available: true, entitled: false, plan: null, plans: [Object.assign({}, PLANS[0], { title: "<img src=x onerror=window.__xss=1>Plan" })] }) });
    return J(200, { ok: true, status: 200, data: Object.assign({}, base, { available: true, entitled: false, plan: null }) });
  }
  if (b.method === "POST" && b.path === "/v1/verify/launch") {
    if (m === "sandbox") return J(200, { ok: true, status: 200, data: { sandbox: true, launch_url: null } });
    return J(200, { ok: true, status: 200, data: { launch_url: PX.launch || (BASE + "/__ext/launch#sso=abc.def"), entitled: m === "entitled", expires_in: 120 } });
  }
  if (b.method === "POST" && b.path === "/v1/verify/checkout") {
    const k = b.idempotencyKey || ""; if (!/^vf-/.test(k)) return J(400, { error: "no_idem" });
    const o = PX.orders[k] || (PX.orders[k] = { id: "pvo_" + (Object.keys(PX.orders).length + 1) });
    return J(200, { ok: true, status: 201, data: { id: o.id, item_id: b.body && b.body.item_id, pay_url: BASE + "/__ext/pay/" + o.id } });
  }
  return J(200, { ok: true, status: 404, data: { error: { code: "not_found" } } });
}

const MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, DESKTOP = { viewport: { width: 1280, height: 800 } };

(async () => {
  const env = (extra) => Object.assign({}, process.env, extra);
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: env({ SABYOR_ACCOUNT: "1", SABYOR_API_URL: MOCK }), stdio: "pipe" });
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT0], { cwd: ROOT, env: env({ SABYOR_ACCOUNT: "0" }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img", "assets/brand"]) { fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT, d), { recursive: true }); }
  fs.writeFileSync(path.join(OUT, "admin.html"), "<!doctype html><title>panel</title><p>panel stub</p>");
  const srv = await start({ apiPort: API, webPort: WEB, root: OUT, proxy });
  const br = await chromium.launch({ args: ["--no-sandbox"] });
  const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.addStyleTag({ content: ".hdr{position:absolute!important}.rv{opacity:1!important;transform:none!important}" }); await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: true }); } };
  const mk = async (em) => {
    await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: "Passw0rd!x" }) });
    const code = (await (await fetch(MOCK + "/__mock/otp?email=" + encodeURIComponent(em))).json()).code;
    const r = await (await fetch(MOCK + "/auth/v1/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "signup", email: em, token: code }) })).json();
    return { access_token: r.access_token, refresh_token: r.refresh_token, expires_at: r.expires_at, email: em };
  };
  const SESS = await mk("merchant@test.local");
  const ctxFor = async (view, signed) => {
    const ctx = await br.newContext(view);
    if (signed) await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem("__seeded")) { localStorage.setItem("sabyor_session", s); sessionStorage.setItem("__seeded", "1"); } } catch (e) { /* لا شيء */ } }, JSON.stringify(SESS));
    return ctx;
  };
  const mkPage = async (ctx) => { const p = await ctx.newPage(); p.__errs = []; p.__perr = []; p.on("console", (m) => { if (m.type() === "error") p.__errs.push(m.text().slice(0, 160)); }); p.on("pageerror", (e) => p.__perr.push(String(e).slice(0, 160))); return p; };
  const settle = (p) => p.waitForFunction(() => { const e = document.querySelector("[data-appcard]"); const s = e && e.getAttribute("data-state"); return !!s && s !== "loading"; }, null, { timeout: 8000 });
  const goCard = async (ctx, url, mode) => { PX.mode = mode || PX.mode; const p = await mkPage(ctx); await p.goto(url, { waitUntil: "load" }); await settle(p); return p; };
  const state = (p) => p.getAttribute("[data-appcard]", "data-state");
  const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const apiCalls = () => PX.log.filter((x) => x.path);

  /* ───── 0) المحتوى والكتالوج: ثلاث لغات متطابقة المفاتيح، لا مفاتيح يتيمة ولا تعارض بين content/*.json وapps.json ───── */
  {
    ok(shape(A.en.pages.verify) === shape(A.fr.pages.verify) && shape(A.en.pages.verify) === shape(A.ar.pages.verify), "apps.json: pages.verify متطابقة المخطط بالثلاث لغات");
    ok(shape(A.en.items["sabyor-verify"]) === shape(A.fr.items["sabyor-verify"]) && shape(A.en.items["sabyor-verify"]) === shape(A.ar.items["sabyor-verify"]), "apps.json: items.sabyor-verify متطابقة المخطط");
    ok(shape(A.en) === shape(A.fr) && shape(A.en) === shape(A.ar), "apps.json كله متطابق المخطط بالثلاث لغات");
    const app = CAT.apps.find((a) => a.id === "sabyor-verify");
    ok(app && app.cat === "ecom" && app.icon === "shield" && app.status === "beta" && app.featured === true && app.page === "apps_verify", "الكتالوج: sabyor-verify (ecom/shield/beta/featured/apps_verify)", JSON.stringify(app));
    const pg = JSON.parse(fs.readFileSync(path.join(__dirname, "pages.json"), "utf8")).pages.find((p) => p.id === "apps_verify");
    ok(pg && pg.path === "apps/sabyor-verify" && pg.apps === "verify" && pg.indexable === true && pg.sections.join() === "verify_hero,verify_app,verify_value,verify_methods,verify_dash,verify_results,verify_trust,verify_transparency,verify_limits,verify_faq", "pages.json: صفحة apps_verify بمسارها وأقسامها");
    for (const l of LANGS) {
      ok(!("verify" in C[l]) && !("apps" in C[l]) && !("appcard" in C[l]), `[${l}] content/${l}.json بلا مفاتيح verify/apps/appcard اليتيمة (لا تعارض مع apps.json)`);
      ok(A[l].items["sabyor-verify"].name && A[l].items["sabyor-verify"].tag && A[l].items["sabyor-verify"].desc && A[l].status.beta, `[${l}] نصوص بطاقة الكتالوج (الاسم/الوصف/حالة beta)`);
      ok(V(l).meta.title && V(l).meta.description.length >= 100, `[${l}] بيانات SEO لصفحة Verify`, String(V(l).meta.description.length));
    }
    // لا أسعار ولا أرقام مستخدمين ولا تقييمات مختلقة في نصوص Verify (الأرقام المسموحة: ترقيم الخطوات و«ثلاثة إطارات»)
    for (const l of LANGS) { const t = JSON.stringify([Object.assign({}, V(l), { limits: null, faq: null, hero: Object.assign({}, V(l).hero, { art: null }) }), A[l].items["sabyor-verify"]]); const m = t.match(/\d[\d.,]*\s?(DZD|د\.ج|دج|DA|\$|€|users|utilisateurs|مستخدم|merchants|commerçants|تاجر)|★|⭐|\b(100|99)\s?%|garanti|guarantee|ضمان بنكي/i); ok(!m, `[${l}] لا أسعار/أرقام استخدام/تقييمات/ضمانات مختلقة في نص Verify`, m && m[0]); }
  }

  /* ───── 1) فتح مباشر لكل رابط: 200، عنوان وH1 وcanonical/hreflang، RTL، تذييل بروابط التطبيقات، بلا أخطاء؛ والبطاقة والحقن في صفحة Verify وحدها ───── */
  {
    const ctx = await br.newContext(DESKTOP);
    for (const lang of LANGS) for (const [id, url, path_] of [["apps", APPS(lang), "apps"], ["verify", VER(lang), "apps/sabyor-verify"]]) {
      const tag = `[${lang}/${path_}]`, p = await mkPage(ctx); const r = await p.goto(url, { waitUntil: "load" });
      ok(r.status() === 200, `${tag} يفتح مباشرةً 200`, String(r.status()));
      ok(await p.locator("h1").count() === 1 && (await p.title()).length > 10, `${tag} H1 واحد وعنوان صفحة`);
      const canon = await p.getAttribute('link[rel="canonical"]', "href");
      ok(canon.endsWith("/" + (lang === "en" ? "" : lang + "/") + path_ + "/"), `${tag} canonical يطابق المسار`, canon);
      ok(await p.locator('link[rel="alternate"][hreflang]').count() === 4, `${tag} hreflang لثلاث لغات + x-default`);
      ok(await p.evaluate(() => document.documentElement.dir) === (lang === "ar" ? "rtl" : "ltr"), `${tag} اتجاه الصفحة`);
      ok(await p.locator(".ft a", { hasText: C[lang].footer.apps }).count() >= 1, `${tag} تذييل فيه رابط «${C[lang].footer.apps}»`);
      ok((await p.locator('meta[name=robots]').getAttribute("content")).startsWith("index"), `${tag} قابلة للفهرسة`);
      if (id === "verify") {
        ok(await p.locator(".a-hdr").count() === 1 && await p.locator("header.hdr:not(.a-hdr)").count() === 0, `${tag} ترويسة مركز التطبيقات (a-hdr) لا ترويسة الموقع العام`);
        ok(await p.locator("[data-appcard]").count() === 1 && await p.locator("script#appcard-i18n").count() === 1 && await p.locator("#myapp [data-appcard=full]").count() === 1, `${tag} حاوية بطاقة التطبيق + JSON النصوص`);
        ok(await p.locator('script[src*="portal-auth.js"]').count() === 1 && await p.locator('script[src*="apps-card.js"]').count() === 1 && await p.locator('meta[name="sabyor-api"]').count() === 1, `${tag} سكربتا الجلسة والبطاقة وميتا الخدمة محقونة`);
        await settle(p); ok(await state(p) === "signedout", `${tag} بلا جلسة ⇒ حالة signedout`, await state(p));
        ok(await p.evaluate(() => getComputedStyle(document.querySelector(".appcard")).display === "grid"), `${tag} ملحق CSS البطاقة محمَّل على صفحة التطبيقات`);
        ok(await p.locator("#value, #methods, #dashboard, #results, #trust, #limits, #faq").count() === 7 && await p.locator("#how, #protect").count() === 0 && await p.locator("#value li").count() === 6 && await p.locator("#results li").count() === 4 && await p.locator("#methods li").count() === 3 && await p.locator("#limits li").count() === 6 && await p.locator("#trust li").count() === 4 && await p.locator(".vfd-chips li").count() === 4 && await p.locator(".a-q").count() === V(lang).faq.items.length, `${tag} أقسام الصفحة وعدّ عناصرها`);
      } else {
        ok(await p.locator("[data-appcard]").count() === 0 && await p.locator('script[src*="portal-auth.js"], script[src*="apps-card.js"], meta[name="sabyor-api"]').count() === 0, `${tag} صفحة المركز الرئيسية لا تحمل بطاقة ولا حقن حساب (سلوك main محفوظ)`);
      }
      ok(p.__perr.length === 0 && p.__errs.length === 0, `${tag} بلا أخطاء JS/console`, [...p.__perr, ...p.__errs].join(" | "));
      await p.close();
    }
    /* بطاقة Verify في كتالوج /apps/ تقود إلى الصفحة */
    for (const lang of LANGS) {
      const p = await mkPage(ctx); await p.goto(APPS(lang)); const card = p.locator('.a-card[data-app="sabyor-verify"]'), a = card.locator("a");
      ok(await card.count() === 1 && await card.locator("h3").innerText() === "SABYOR Verify" && (await card.innerText()).includes(A[lang].status.beta) && (await card.innerText()).includes(A[lang].items["sabyor-verify"].desc), `[${lang}] بطاقة Verify ظاهرة في /apps/ باسمها وحالتها ووصفها`);
      ok((await a.getAttribute("href")).endsWith("apps/sabyor-verify/") || (await a.getAttribute("href")) === "sabyor-verify/", `[${lang}] زر البطاقة يشير إلى صفحة التطبيق`, await a.getAttribute("href"));
      await Promise.all([p.waitForURL(/apps\/sabyor-verify\/$/), a.click()]);
      ok(await p.locator("#myapp [data-appcard=full]").count() === 1 && /\/apps\/sabyor-verify\/$/.test(p.url()) && (lang === "en" ? !/\/(fr|ar)\//.test(p.url()) : p.url().includes("/" + lang + "/")), `[${lang}] النقر يفتح صفحة Verify بنفس اللغة وفيها البطاقة`, p.url());
      await p.close();
    }
    /* تصفية التصنيف ecom تُظهر Verify */
    { const p = await mkPage(ctx); await p.goto(APPS("en")); await p.click('.a-cat[data-cat="ecom"]');
      ok(await p.locator('.a-card[data-app="sabyor-verify"]:not([hidden])').count() === 1 && await p.locator(".a-card:not([hidden])").count() === CAT.apps.filter((a) => a.cat === "ecom" && a.featured).length, "تصنيف التجارة الإلكترونية يعرض Verify مع بقية تطبيقات التصنيف"); await p.close(); }
    await ctx.close();
  }

  /* ───── 2) حالة CCP: مفتاح واحد pages.verify.ccp يغذّي كل مواضع الحالة، ولا نص حالة CCP صلباً في غيره؛ والنص صادق ───── */
  {
    const ctx = await br.newContext(DESKTOP);
    for (const lang of LANGS) {
      const v = V(lang), k = v.ccp, rest = JSON.stringify([v.hero, v.how, v.methods.items.filter((x) => !x.ref), v.protect, v.limits, v.cta, v.faq, v.app, A[lang].items["sabyor-verify"]]);
      ok(k && k.chip && k.st && k.d, `[${lang}] المفتاح الوحيد pages.verify.ccp فيه chip/st/d`);
      ok(!/in testing|en test|قيد التجربة|not switched on|pas encore activée|لم يُفعَّل|in development|en développement|قيد التطوير/i.test(rest), `[${lang}] لا نص حالة CCP صلب خارج pages.verify.ccp`);
      const p = await mkPage(ctx); await p.goto(VER(lang)); const txt = await p.locator("main").innerText();
      ok(txt.includes(k.st) && txt.includes(k.d.slice(0, 40)), `[${lang}] صفحة التطبيق تعرض حالة CCP ووصفها من pages.verify.ccp (بطاقة وسائل الدفع)`);
      // صدق النص: لا ادعاء ضمان/دقة 100%/وصول المال؛ والحالات الثلاث منفصلة ومذكورة
      const noLim = txt.replace(await p.locator("#limits").innerText(), ""); ok(!/100\s?%|bank guarantee|garantie bancaire|ضمان بنكي|guaranteed|infaillible|معصوم/i.test(noLim), `[${lang}] لا ادعاء ضمان مصرفي أو دقة 100% خارج قسم الحدود (الذي ينفيه صراحة)`); ok(/100\s?%/.test(await p.locator("#limits").innerText()) && /no absolute|aucune garantie absolue|لا ضمان مطلق/i.test(await p.locator("#limits").innerText()), `[${lang}] قسم الحدود ينفي الضمان المطلق والحماية 100%`);
      ok(/separate status|statut distinct|حالة منفصلة/.test(txt) && /not necessarily|pas (nécessairement|forcément)|بالضرورة/.test(txt), `[${lang}] وصول الأموال حالة منفصلة والتحقق من الوصل لا يعني وصول المال`);
      /* حماية أسرار المنتج: لا تفاصيل آلية التحقق في أي نص عام (الصفحة، الوصف، SEO، JSON-LD، alt) بكل اللغات */
      const html = await p.content(); const pub = JSON.stringify([Object.assign({}, V(lang), { card: null, hero: Object.assign({}, V(lang).hero, { art: null }) }), A[lang].items["sabyor-verify"]]) + " " + html.replace(/<script[^>]*id="appcard-i18n"[\s\S]*?<\/script>/, "").replace(/<style[\s\S]*?<\/style>/g, "");
      const leak = pub.match(/\bOCR\b|\bDKIM\b|\bSPF\b|Gemini|computer vision|vision api|forensic|three frames|3 frames|trois (images|cadres)|ثلاثة إطارات|3 إطارات|camera angle|قاعدة المطابقة|matching rule|same person|même personne|third[- ]party payer|payeur tiers|الطرف الثالث|الدافع الطرف|temporary (e-?mail|address|code)|adresse temporaire|عنوان مؤقت|رمز مؤقت|code temporaire|transfer ID|identifiant de (transfert|virement)|معرّف (التحويل|العملية)|secret question|question secr|سؤال سري|decoy|leurre|خيارات مموهة|similar name|nom similaire|اسم مشابه|<!--/i);
      ok(!leak, `[${lang}] لا تسريب لآلية التحقق الداخلية في النص العام/SEO/JSON-LD/alt`, leak && leak[0]);
      await p.close();
    }
    await ctx.close();
  }

  /* ───── 3) بلا جلسة: لا طلب شبكة للخدمة، رابط الدخول بوجهة صحيحة، ودخول حقيقي (محاكى) يعيد إلى صفحة التطبيق مع بطاقة جاهزة ───── */
  {
    const ctx = await br.newContext(DESKTOP);
    for (const lang of LANGS) {
      PX.log.length = 0;
      let p = await goCard(ctx, VER(lang), "plans");
      const fb = p.locator("[data-ac-fb]"); const href = await fb.getAttribute("href");
      ok(/account\/login\/\?returnTo=appverify$/.test(href), `[${lang}/verify] زر الدخول يحمل returnTo=appverify`, href);
      ok((await fb.innerText()).trim() === CARD(lang).signIn && (await p.locator("[data-appcard] .ac-msg").innerText()).trim() === CARD(lang).signedOut, `[${lang}/verify] نصوص «غير مسجَّل» من الـJSON`);
      ok(apiCalls().length === 0, `[${lang}/verify] زائر بلا جلسة: لا طلب لوسيط المنصة`, JSON.stringify(PX.log));
      await p.close();
      p = await mkPage(ctx); PX.log.length = 0; await p.goto(APPS(lang)); await p.waitForLoadState("networkidle");
      ok(await p.locator("[data-appcard]").count() === 0 && apiCalls().length === 0, `[${lang}/apps] صفحة المركز: لا بطاقة ولا طلب لوسيط المنصة`);
      await p.close();
    }
    /* الدخول الفعلي: صفحة التطبيق ← الدخول ← العودة تلقائياً ← بطاقة ready */
    for (const lang of LANGS) {
      const c2 = await br.newContext(DESKTOP), p = await mkPage(c2); PX.mode = "plans"; PX.log.length = 0;
      await p.goto(VER(lang)); await settle(p);
      await Promise.all([p.waitForURL(/account\/login\//), p.click("[data-ac-fb]")]); await p.waitForSelector("input[name=email]");
      await p.fill("input[name=email]", "merchant@test.local"); await p.fill("input[name=password]", "Passw0rd!x"); await p.click("button[type=submit]");
      await p.waitForURL(new RegExp((lang === "en" ? "" : "/" + lang) + "/apps/sabyor-verify/$"), { timeout: 8000 }); await settle(p);
      ok(await state(p) === "ready", `[${lang}] دخول حقيقي (محاكى) ← عودة إلى صفحة التطبيق ← البطاقة جاهزة`, await state(p));
      ok(p.__perr.length === 0, `[${lang}] بلا أخطاء JS بعد الدخول`, p.__perr.join("|"));
      await c2.close();
    }
    /* قيم returnTo الخارجية/المخادعة لا تُقبل، و apps/appverify تُقبل */
    const p = await mkPage(ctx);
    await p.goto(BASE + "/account/login/?returnTo=appverify"); await p.waitForSelector("input[name=email]");
    ok(await p.evaluate(() => /"k":"appverify"/.test(sessionStorage.getItem("sabyor_rt") || "")), "returnTo=appverify مقبول من القائمة البيضاء (والعودة تذهب إلى /apps/sabyor-verify/)");
    ok(await p.evaluate(() => document.querySelector('meta[name="sabyor-url-appverify"]').content) === "../../apps/sabyor-verify/", "ميتا sabyor-url-appverify تشير إلى /apps/sabyor-verify/ الجديدة");
    ok(await p.evaluate(() => !document.querySelector('meta[name="sabyor-url-apps"]')), "لا ميتا sabyor-url-apps يتيمة");
    for (const bad of ["apps", "verify", "https://evil.example", "//evil.example", "javascript:alert(1)", "appverify/../x", "apps%2F..%2Fx"]) {
      await p.goto(BASE + "/account/login/?returnTo=" + encodeURIComponent(bad)); await p.waitForSelector("input[name=email]");
      ok(await p.evaluate(() => !sessionStorage.getItem("sabyor_rt") && !localStorage.getItem("sabyor_rt")), "returnTo مخادع مرفوض: " + bad);
    }
    await ctx.close();
  }

  /* ───── 4) مشترك فعّال: الحالة والتاريخ، زر الفتح ← launch_url (نافذة جديدة)، ولا شيء غير المسارات الثلاثة (لا محفظة) ───── */
  for (const lang of LANGS) {
    const ctx = await ctxFor(DESKTOP, true), T = CARD(lang);
    PX.log.length = 0; const p = await goCard(ctx, VER(lang), "entitled");
    ok(await state(p) === "ready", `[${lang}/entitled] ready`, await state(p));
    const t = await p.locator("[data-appcard]").innerText();
    ok(t.includes("SABYOR Verify") && t.includes(T.subOn) && t.includes(T.available) && t.includes(T.billing) && t.includes("merchant@test.local"), `[${lang}/entitled] اسم التطبيق + الاشتراك + التوفّر + ملاحظة الفوترة المركزية + البريد`);
    ok(/2027/.test(t), `[${lang}/entitled] تاريخ الانتهاء من plan.expires_at ظاهر`, t.slice(0, 160));
    ok(await p.locator("[data-ac-buy]").count() === 0 && await p.locator(".ac-plans").count() === 0, `[${lang}/entitled] لا قائمة باقات للمشترك`);
    ok(await p.locator("[data-ac-open]").count() === 1 && (await p.locator("[data-ac-open]").innerText()).trim() === T.open, `[${lang}/entitled] زر «${T.open}» موجود`);
    const [pop] = await Promise.all([ctx.waitForEvent("page"), p.click("[data-ac-open]")]);
    await pop.waitForURL(/__ext\/launch#sso=abc\.def$/, { timeout: 8000 });
    ok(true, `[${lang}/entitled] «فتح» ← launch_url في نافذة جديدة`);
    await p.waitForSelector("[data-ac-link]"); ok((await p.getAttribute("[data-ac-link]", "href")).endsWith("/__ext/launch#sso=abc.def") && (await p.getAttribute("[data-ac-link]", "rel")).includes("noopener"), `[${lang}/entitled] رابط احتياطي ظاهر (noopener) إن حجب المتصفح النافذة`);
    const calls = apiCalls();
    ok(calls.length === 2 && calls[0].method === "GET" && calls[0].path === "/v1/verify/app" && calls[1].method === "POST" && calls[1].path === "/v1/verify/launch" && JSON.stringify(calls[1].body) === "{}", `[${lang}/entitled] الطلبات: GET app ثم POST launch {} فقط (لا محفظة ولا مسار آخر)`, JSON.stringify(calls.map((x) => x.method + " " + x.path)));
    ok(calls.every((x) => x.auth === "Bearer " + SESS.access_token && x.apikey.length > 5), `[${lang}/entitled] كل طلب يحمل JWT المستخدم ومفتاح apikey العام`);
    ok(p.__perr.length === 0 && p.__errs.length === 0, `[${lang}/entitled] بلا أخطاء`, [...p.__perr, ...p.__errs].join("|"));
    if (lang === "en") await shot(p, "verify-en-desktop-entitled");
    await ctx.close();
  }
  { // plan.period_end بديلاً عن expires_at (شكل ما تعيده planOf في المنصة الآن)
    const ctx = await ctxFor(DESKTOP, true), p = await goCard(ctx, VER("en"), "entitled-pe");
    ok(/2027/.test(await p.locator(".ac-until").innerText()), "plan.period_end يُقبل بديلاً عن plan.expires_at"); await ctx.close();
  }

  /* ───── 5) غير مشترك: باقات + شراء ← pay_url، مفتاح Idempotency ثابت عند انقطاع الشبكة ويتجدّد بعد النجاح ───── */
  for (const lang of LANGS) {
    const ctx = await ctxFor(DESKTOP, true), T = CARD(lang);
    PX.log.length = 0; PX.orders = {}; const p = await goCard(ctx, VER(lang), "plans");
    const t = await p.locator("[data-appcard]").innerText();
    ok(t.includes(T.subOff) && t.includes(T.plans) && await p.locator("[data-ac-buy]").count() === 2, `[${lang}/plans] «لا اشتراك» + قائمة باقتين بزر شراء لكل منهما`);
    ok(t.includes("Verify Basic") && t.includes("3000") && t.includes(T.ccp) && t.includes(T.eccp) && t.includes(T.opsFree), `[${lang}/plans] تفاصيل الباقة (السعر، CCP، ECCP، بلا حد)`);
    const idems = []; let cut = false;
    await p.route("**/functions/v1/sabyor-apps-proxy", (route) => { const b = route.request().postDataJSON(); if (b.path === "/v1/verify/checkout") { idems.push(b.idempotencyKey); if (!cut) { cut = true; return route.abort(); } } return route.continue(); });
    await p.click('[data-ac-buy="vf_pro"]'); await p.waitForSelector(".ac-out .ac-msg.err");
    ok((await p.locator(".ac-out .ac-msg").innerText()).trim() === T.network, `[${lang}/plans] انقطاع الشبكة أثناء الشراء ⇒ رسالة «${T.network}»`);
    ok(await p.locator('[data-ac-buy="vf_pro"]').isEnabled(), `[${lang}/plans] الزر يعود فعّالاً للمحاولة`);
    const [pop] = await Promise.all([ctx.waitForEvent("page"), p.click('[data-ac-buy="vf_pro"]')]);
    await pop.waitForURL(/__ext\/pay\/pvo_1$/, { timeout: 8000 });
    ok(idems.length === 2 && idems[0] === idems[1] && /^vf-[0-9a-f]{24}$/.test(idems[0]), `[${lang}/plans] إعادة المحاولة بعد الانقطاع تستعمل مفتاح Idempotency نفسه`, JSON.stringify(idems));
    await p.waitForSelector("[data-ac-link]"); ok((await p.locator("[data-ac-link]").innerText()).trim() === T.payOpen, `[${lang}/plans] رابط «${T.payOpen}» ظاهر`);
    const co = apiCalls().filter((x) => x.path === "/v1/verify/checkout");
    ok(co.length === 1 && JSON.stringify(co[0].body) === JSON.stringify({ item_id: "vf_pro" }), `[${lang}/plans] الخادم استقبل طلب شراء واحداً {item_id}`, JSON.stringify(co));
    const [pop2] = await Promise.all([ctx.waitForEvent("page"), p.click('[data-ac-buy="vf_pro"]')]); await pop2.waitForURL(/__ext\/pay\//);
    ok(idems.length === 3 && idems[2] !== idems[0], `[${lang}/plans] بعد نجاح الشراء يُجدَّد المفتاح لعملية جديدة`);
    ok(apiCalls().every((x) => ["/v1/verify/app", "/v1/verify/checkout", "/v1/verify/launch"].includes(x.path)), `[${lang}/plans] لا مسار خارج المسارات الثلاثة`);
    if (lang === "ar") { await shot(p, "verify-ar-desktop-plans"); }
    await ctx.close();
  }

  /* ───── 6) صفحة المركز /apps/ لا تتصل بخدمة الحساب حتى مع جلسة صالحة (البطاقة الحيّة في صفحة التطبيق وحدها) ───── */
  for (const lang of LANGS) {
    const ctx = await ctxFor(DESKTOP, true); PX.log.length = 0; const p = await mkPage(ctx); await p.goto(APPS(lang), { waitUntil: "networkidle" });
    ok(apiCalls().length === 0 && await p.locator("[data-appcard]").count() === 0, `[${lang}/apps] جلسة صالحة: لا طلب لوسيط المنصة ولا بطاقة في المركز`);
    await ctx.close();
  }

  /* ───── 7) تدهور الخدمة: الوسيط غير منشور/غير مفعّل ⇒ رسالة واضحة + واتساب، لا بطاقة فارغة ولا زر ميت ───── */
  for (const mode of ["404", "401", "403", "pna", "inner503", "unavailable"]) for (const lang of LANGS) {
    const ctx = await ctxFor(DESKTOP, true), T = CARD(lang), p = await goCard(ctx, VER(lang), mode); const tag = `[${lang}/${mode}]`;
    ok(await state(p) === "disabled", `${tag} حالة disabled`, await state(p));
    const txt = (await p.locator("[data-appcard]").innerText()).replace(/\s+/g, " ");
    ok(txt.includes(T.disabled) && txt.length > 40, `${tag} رسالة «الخدمة غير مفعّلة على حسابك» بلا مصطلحات تقنية`);
    ok(!/proxy|404|401|403|503|path_not_allowed|supabase|function|json|error/i.test(txt), `${tag} لا مصطلحات تقنية ظاهرة`, txt.slice(0, 120));
    const wa = p.locator("[data-appcard] a.btn.primary"); ok(/^https:\/\/wa\.me\/\d+\?text=/.test(await wa.getAttribute("href")) && await wa.getAttribute("target") === "_blank", `${tag} رابط واتساب حقيقي`);
    ok(await p.locator("[data-ac-open], [data-ac-buy], button[disabled]").count() === 0, `${tag} لا زر ميت/معطَّل`);
    ok(p.__perr.length === 0, `${tag} بلا أخطاء JS`, p.__perr.join("|"));
    if (mode === "404" && lang === "ar") await shot(p, "verify-ar-desktop-disabled");
    await ctx.close();
  }
  { // أخطاء مؤقتة: 502 وانقطاع الشبكة عند التحميل ⇒ رسالة + إعادة المحاولة تعمل
    for (const kind of ["502", "net"]) for (const lang of LANGS) {
      const ctx = await ctxFor(DESKTOP, true), T = CARD(lang); PX.mode = kind === "502" ? "502" : "entitled";
      const p = await mkPage(ctx); if (kind === "net") await p.route("**/functions/v1/sabyor-apps-proxy", (r) => r.abort());
      await p.goto(VER(lang)); await settle(p); const tag = `[${lang}/${kind}]`;
      ok(await state(p) === "error", `${tag} حالة error`, await state(p));
      ok((await p.locator("[data-appcard] .ac-msg").innerText()).trim() === (kind === "net" ? T.network : T.error) && await p.locator("[data-ac-retry]").count() === 1, `${tag} رسالة مناسبة + زر «${T.retry}»`);
      PX.mode = "entitled"; if (kind === "net") await p.unroute("**/functions/v1/sabyor-apps-proxy");
      await p.click("[data-ac-retry]"); await p.waitForFunction(() => document.querySelector("[data-appcard]").getAttribute("data-state") === "ready");
      ok(true, `${tag} إعادة المحاولة تستعيد البطاقة`); await ctx.close();
    }
  }

  /* ───── 8) أمان: روابط غير آمنة لا تُفتح، XSS من بيانات الخادم يبقى نصاً، sandbox بلا launch_url ───── */
  for (const bad of ["javascript:alert(1)", "http://evil.example/x", "data:text/html,<script>1</script>", "//evil.example", ""]) {
    const ctx = await ctxFor(DESKTOP, true); PX.launch = bad || "x"; if (!bad) PX.launch = null;
    const p = await goCard(ctx, VER("en"), "entitled"); if (!bad) PX.mode = "sandbox";
    await p.click("[data-ac-open]"); await p.waitForSelector(".ac-out .ac-msg.err"); await sleep(250);
    ok(await p.locator("[data-ac-link]").count() === 0 && ctx.pages().length === 1, "launch_url غير آمن/فارغ لا يُفتح ولا يظهر له رابط: " + JSON.stringify(bad));
    ok(await p.locator("[data-ac-open]").isEnabled(), "الزر يعود فعّالاً بعد رفض الرابط");
    PX.launch = null; PX.mode = "entitled"; await ctx.close();
  }
  { const ctx = await ctxFor(DESKTOP, true), p = await goCard(ctx, VER("en"), "xss");
    ok(await p.evaluate(() => window.__xss === undefined) && await p.locator("[data-appcard] img").count() === 0, "بيانات الخادم (الاسم/الباقة) تُدرج نصاً: لا HTML ولا تنفيذ");
    ok((await p.locator("[data-appcard]").innerText()).includes("<img src=x"), "الوسم يظهر نصاً حرفياً"); await ctx.close(); }

  /* ───── 9) ثلاثة أحجام شاشة × ثلاث لغات: لا تمرير أفقي، لا أزرار ميتة ولا روابط فارغة ولا نصوص مؤقتة، أزرار البطاقة ≥ 44px، لقطات ───── */
  for (const lang of LANGS) for (const [vn, view] of [["desk", { viewport: { width: 1440, height: 900 } }], ["tab", { viewport: { width: 820, height: 1100 } }], ["phone", MOBILE]]) for (const [url, mode, signed, nm] of [[VER(lang), "plans", true, "verify-plans"], [VER(lang), "404", true, "verify-disabled"], [VER(lang), "entitled", true, "verify-entitled"], [VER(lang), "plans", false, "verify-signedout"]]) {
    const ctx = await ctxFor(view, signed), p = await goCard(ctx, url, mode), tag = `[${lang}/${vn}/${nm}]`;
    await p.evaluate(() => { document.querySelectorAll(".rv").forEach((e) => e.classList.add("in")); });
    const ov = await overflow(p); ok(ov <= 1, `${tag} بلا تمرير أفقي`, String(ov));
    const box = await p.evaluate(() => { const r = document.querySelector("[data-appcard]").getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth }; });
    ok(box.l >= -1 && box.r <= box.w + 1, `${tag} البطاقة داخل الشاشة`, JSON.stringify(box));
    const small = await p.evaluate(() => [...document.querySelectorAll("[data-appcard] a.btn, [data-appcard] button")].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim().slice(0, 20)));
    ok(small.length === 0, `${tag} أزرار البطاقة ≥ 44px`, small.join(","));
    if (nm === "verify-signedout") {
      const g = await p.evaluate(() => {
        const hrefs = [...document.querySelectorAll("main a[href]")].map((a) => a.getAttribute("href"));
        const unnamed = [...document.querySelectorAll("a,button,summary")].filter((e) => e.checkVisibility && e.checkVisibility() && !(e.textContent || "").trim() && !e.getAttribute("aria-label")).length;
        const txt = document.body.innerText;
        return { hrefs, unnamed, txt, imgs: [...document.images].filter((i) => !i.complete || !i.naturalWidth).length, h1: document.querySelectorAll("h1").length, tiny: [...document.querySelectorAll("body *")].filter((el) => el.checkVisibility && el.checkVisibility() && !el.closest("svg,script,style,noscript,.vfh-stage,.vfd-phone") && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12.5).length };
      });
      ok(g.hrefs.every((h) => h && h !== "#" && !/^javascript:/i.test(h)), `${tag} لا روابط فارغة أو ميتة (#)`, g.hrefs.filter((h) => !h || h === "#").join(","));
      ok(g.unnamed === 0 && g.imgs === 0 && g.h1 === 1 && g.tiny === 0, `${tag} كل رابط/زر باسم، الصور تُحمَّل، h1 واحد، لا خط < 12.5px`, JSON.stringify({ u: g.unnamed, i: g.imgs, h: g.h1, t: g.tiny }));
      ok(!/lorem|ipsum|placeholder|TODO|TBD|XXX|\bundefined\b|\bnull\b|\[object|\{\{|%s|%n/i.test(g.txt.replace(/\s+/g, " ")), `${tag} لا نصوص مؤقتة/غير مستبدلة`, (g.txt.match(/lorem|ipsum|placeholder|TODO|TBD|XXX|\bundefined\b|\bnull\b|\[object|\{\{|%s|%n/i) || [""])[0]);
      const anchors = g.hrefs.filter((h) => h.startsWith("#") && h.length > 1); let miss = [];
      for (const h of anchors) if (!(await p.$(h))) miss.push(h);
      ok(miss.length === 0, `${tag} كل المراسي لها هدف`, miss.join(","));
      if (vn === "desk") { const bad = []; for (const h of [...new Set(g.hrefs.filter((h) => !/^(https?:|mailto:|#)/.test(h)))]) { const u = new URL(h, p.url()); const r = await fetch(u.origin + u.pathname).catch(() => null); if (!r || r.status !== 200) bad.push(h); } ok(bad.length === 0, `${tag} كل الروابط الداخلية تفتح صفحة موجودة`, bad.join(",")); }
    }
    if (lang === "ar") ok(await p.evaluate(() => getComputedStyle(document.querySelector("[data-appcard]")).direction) === "rtl", `${tag} اتجاه RTL`);
    if (vn === "phone" && (lang === "en" || lang === "ar") && ["verify-plans", "verify-signedout", "verify-disabled"].includes(nm)) await shot(p, `${nm}-${lang}-mobile`);
    if (vn === "desk" && lang === "en" && nm === "verify-signedout") await shot(p, "verify-en-desktop-signedout");
    await ctx.close();
  }
  { /* قائمة الهاتف في ترويسة المركز تعمل في صفحة Verify */
    const ctx = await br.newContext(MOBILE), p = await mkPage(ctx); await p.goto(VER("en")); await p.click(".menu-btn"); await p.waitForTimeout(450);
    ok(await p.isVisible("#panel a[href]") && (await p.getAttribute(".menu-btn", "aria-expanded")) === "true", "صفحة Verify: قائمة الهاتف تفتح وفيها روابط"); await ctx.close(); }

  /* ───── 10) بناء الحساب المعطَّل (SABYOR_ACCOUNT=0): لا سكربتات جلسة، ومحتوى الاحتياط رابط واتساب حقيقي؛ ولا حقن في صفحات المركز الأخرى ───── */
  for (const lang of LANGS) {
    const base = (lang === "en" ? "" : lang + "/");
    const h = fs.readFileSync(path.join(OUT0, base + "apps/sabyor-verify/index.html"), "utf8");
    ok(!/portal-auth\.js|apps-card\.js|sabyor-api/.test(h) && /data-appcard/.test(h) && /href="https:\/\/wa\.me\/\d+\?text=[^"]+" target="_blank" rel="noopener noreferrer" data-ac-fb/.test(h), `[${lang}/apps/sabyor-verify] حساب معطَّل ⇒ بلا سكربتات ومحتوى الاحتياط واتساب`);
    for (const p_ of ["apps", "apps/product-scout"]) { const g = fs.readFileSync(path.join(OUT, base + p_ + "/index.html"), "utf8"); ok(!/portal-auth\.js|apps-card\.js|sabyor-api|data-appcard/.test(g), `[${lang}/${p_}] لا حقن حساب ولا بطاقة (سلوك main محفوظ حتى مع تفعيل الحساب)`); }
  }

  /* ───── 11) الاسم البديل /apps/sabyour-verify ← 301 إلى /apps/sabyor-verify/ بالثلاث لغات (deploy/_worker.js) ───── */
  {
    const W = (await import("file://" + path.join(__dirname, "deploy/_worker.js"))).default;
    const env11 = { ASSETS: { fetch: async () => new Response("x", { status: 200 }) } };
    for (const [from, to] of [["/apps/sabyour-verify", "/apps/sabyor-verify/"], ["/fr/apps/sabyour-verify/", "/fr/apps/sabyor-verify/"], ["/ar/apps/sabyour-verify/?x=1", "/ar/apps/sabyor-verify/?x=1"]]) {
      const r = await W.fetch(new Request("https://sabyor.com" + from), env11); ok(r.status === 301 && r.headers.get("location") === "https://sabyor.com" + to, `الاسم البديل ${from} ← 301 إلى ${to}`, r.status + " " + r.headers.get("location"));
    }
    const r = await W.fetch(new Request("https://sabyor.com/apps/sabyor-verify/"), env11); ok(r.status === 200, "المسار الأساسي /apps/sabyor-verify/ لا يُحوَّل");
  }

  await br.close(); srv.close();
  console.log(`\nPASS=${pass} FAIL=${fail}`);
  if (fail) { console.log("\nالإخفاقات:\n" + failures.map((f) => " - " + f).join("\n")); }
  fs.rmSync(OUT, { recursive: true, force: true }); fs.rmSync(OUT0, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
