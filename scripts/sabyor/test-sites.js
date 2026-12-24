#!/usr/bin/env node
/* اختبار «مواقعي» (account/sites/ — صفحة متاجر الحساب) في متصفح حقيقي (Playwright) — على **محاكاة** للخدمة (mock-auth-server.js)، لا على الخدمة الحية.
   لا يُثبت سلوك الخادم الحقيقي: دوال portal_workspace/portal_site_open تُختبر على PostgreSQL محلي في execution-evidence/workspace/run.sh.
   «مساحة عملي» (البوابة account/workspace/) والمسار الكامل يُختبران في test-ia.js.
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-sites.js [مجلد_لقطات]
   يغطّي: بلا متاجر / متجر واحد / عدة متاجر / قيد الإعداد / متوقف / يحتاج تدخلاً / لا وصول لمتجر غيره / بقاء الدخول بعد إعادة التحميل /
   الانتقال إلى المتجر والعودة / فاتح وداكن / هاتف ولوحي وحاسوب / عدم وجود خط أقل من 12.5px على الهاتف / التباين / لوحة المفاتيح / RTL. */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { start } = require("./mock-auth-server.js");

const ROOT = path.resolve(__dirname, "../..");
const API = 8791, WEB = 8792, BASE = "http://127.0.0.1:" + WEB, MOCK = "http://127.0.0.1:" + API;
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-ws-"));
let pass = 0, fail = 0; const failures = [];
function ok(c, name, extra) { if (c) { pass++; } else { fail++; failures.push(name + (extra ? " — " + extra : "")); console.log("  ✗ " + name + (extra ? " — " + extra : "")); } }
const WS = (lang) => BASE + (lang === "en" ? "" : "/" + lang) + "/account/sites/";
const HUB = (lang) => BASE + (lang === "en" ? "" : "/" + lang) + "/account/workspace/";
const ACC = (lang) => BASE + (lang === "en" ? "" : "/" + lang) + "/account/account/";
const LOGIN = (lang) => BASE + (lang === "en" ? "" : "/" + lang) + "/account/login/";
const mock = (p) => fetch(MOCK + p).then((r) => r.json());
const PW = "Passw0rd!x";
const seed = (email, data) => mock("/__mock/seed?email=" + encodeURIComponent(email) + "&data=" + encodeURIComponent(JSON.stringify(data || [])));

const MANY = [
  { name: "متجر ALYSSUM", status: "active", ticket: "resolved", origin: "https://demo-shop.example", domain: "alyssumdz.com", mode: "own", dstatus: "connected", kind: "physical" },
  { name: "متجر تجريبي", status: "provisioning", ticket: "open", domain: "store-demo.sabyor.test", mode: "platform", kind: "physical" },
  { name: "Boutique Atlas", status: "requested", ticket: "waiting", kind: "digital", reason: "Merci d'envoyer le nom de domaine souhaité." },
  { name: "Digital Hub", status: "suspended", ticket: "resolved", origin: "https://dh.example", kind: "digital" },
  { name: "Zeta Rejetée", status: "deleted", ticket: "rejected", kind: "ask" },
];

/* تباين WCAG: يُحسب في الصفحة (تركيب شفافية الخلفيات صعوداً؛ التدرّج يُمثَّل بأول لون فيه) */
const CONTRAST_FN = () => {
  const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (el) => {
    const chain = []; for (let e = el; e; e = e.parentElement) chain.push(e);
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = chain.length - 1; i >= 0; i--) {
      const cs = getComputedStyle(chain[i]); let c = parse(cs.backgroundColor);
      if (cs.backgroundImage && cs.backgroundImage !== "none") { const g = parse(cs.backgroundImage); if (g) c = g.a > 0 ? g : c; }
      if (c && c.a > 0) base = over(c, base);
    }
    return base;
  };
  const bad = [];
  document.querySelectorAll("body *").forEach((el) => {
    if (!el.checkVisibility || !el.checkVisibility()) return;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || el.closest(".sr,[disabled],[aria-disabled=true],svg,script,style,noscript")) return;
    const cs = getComputedStyle(el); const fg0 = parse(cs.color); if (!fg0) return;
    const bg = bgOf(el), fg = over({ r: fg0.r, g: fg0.g, b: fg0.b, a: fg0.a * (parseFloat(cs.opacity) || 1) }, bg);
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
    if (ratio < (large ? 3 : 4.5)) bad.push((el.className || el.tagName) + ":" + ratio.toFixed(2) + ":" + el.textContent.trim().slice(0, 16));
  });
  return bad;
};
const SMALL_FONT_FN = () => {
  const bad = [];
  document.querySelectorAll("body *").forEach((el) => {
    if (!el.checkVisibility || !el.checkVisibility() || el.closest("svg,script,style,noscript")) return;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), isIn = el.tagName === "INPUT" && !["checkbox", "radio", "hidden"].includes(el.type);
    if (!own && !isIn) return;
    if (el.closest(".sr")) return;
    const px = parseFloat(getComputedStyle(el).fontSize); if (px < 12.5) bad.push((el.className || el.tagName) + ":" + px + ":" + (el.textContent || "").trim().slice(0, 14));
  });
  return bad;
};
const SMALL_TARGETS_FN = () => {
  const bad = [];
  document.querySelectorAll("button,a.btn,a.bi,a.ws-bell,input,.chip,.mi").forEach((el) => {
    if (!el.checkVisibility || !el.checkVisibility() || el.disabled || el.closest(".sr")) return;
    const r = el.getBoundingClientRect(); if (Math.min(r.width, r.height) < 43.5) bad.push((el.className || el.tagName) + ":" + Math.round(r.width) + "x" + Math.round(r.height));
  });
  return bad;
};

(async () => {
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SABYOR_ACCOUNT: "1", SABYOR_SOCIAL: "google,apple", SABYOR_SIGNUP_OPEN: "1", SABYOR_API_URL: MOCK }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT, d), { recursive: true });
  fs.writeFileSync(path.join(OUT, "admin.html"), "<!doctype html><title>panel</title><p>panel stub</p>");
  const srv = await start({ apiPort: API, webPort: WEB, root: OUT });
  const br = await chromium.launch({ args: ["--no-sandbox"] });
  const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: true }); } };
  const token = async (email) => (await (await fetch(MOCK + "/auth/v1/token?grant_type=password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PW }) })).json());
  /* جلسة جاهزة بلا واجهة دخول (الدخول الفعلي بالواجهة يُختبر في §1) */
  const signIn = async (page, email, theme) => {
    const t = await token(email);
    await page.goto(LOGIN("en"), { waitUntil: "domcontentloaded" });
    await page.evaluate(([t, th]) => { localStorage.setItem("sabyor_session", JSON.stringify({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, email: t.user.email })); if (th) localStorage.setItem("sabyor_theme", th); }, [t, theme || null]);
  };
  const open = async (page, lang) => { await page.goto(WS(lang)); await page.waitForSelector(".ws-card, .ws-state", { timeout: 8000 }); await page.waitForFunction(() => document.querySelector("#ws-list").getAttribute("aria-busy") === "false"); };
  const newPage = async (opts, colorScheme) => {
    const ctx = await br.newContext(Object.assign({ colorScheme: colorScheme || "dark" }, opts || PHONE)); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    return { ctx, page, errs };
  };

  /* ───── 0) HTML الخام (3 لغات): CSP، noindex، لا style/JS مضمَّن، لا أسماء تقنية، ولا origin ───── */
  for (const lang of ["en", "fr", "ar"]) {
    const html = await (await fetch(WS(lang))).text();
    ok(/http-equiv="Content-Security-Policy"/.test(html) && /script-src (&#x27;|')self/.test(html) && /style-src (&#x27;|')self/.test(html), `[${lang}] CSP عبر meta`);
    ok(/name="robots" content="noindex,nofollow"/.test(html) && /name="referrer" content="no-referrer"/.test(html), `[${lang}] noindex + no-referrer`);
    ok(!/style="|<script>[^<]|onclick=|\?next=/.test(html), `[${lang}] لا style/JS مضمَّن ولا ?next`);
    ok(!/GitHub|Supabase|PHP|service_role|Alyssum/i.test(html.replace(/<meta[^>]*sabyor-[^>]*>/g, "").replace(/<script[^>]*sabyor-i18n[^>]*>[\s\S]*?<\/script>/, "")), `[${lang}] لا أسماء تقنية/أليسوم في النص`);
    ok(/<html lang="(en|fr|ar)" dir="(ltr|rtl)" data-theme="auto">/.test(html) && html.includes('/portal-theme.js'), `[${lang}] السمة تُحدَّد بملف خارجي متزامن`);
    ok(/id="sabyor-i18n"/.test(html) && /"sites":\{/.test(html), `[${lang}] قاموس الصفحة مضمَّن`);
  }
  ok(!/workspace/.test(await (await fetch(BASE + "/seo-urls.txt")).text()), "الصفحة خارج seo-urls");
  const nonText = fs.readFileSync(path.join(OUT, "assets/js/portal-sites.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[[^\]\n]*[\u0600-\u06FF][^\]\n]*\]/g, "").replace(/\u2022/g, "");
  ok(!/[\u0600-\u06FF]/.test(nonText) && !/innerHTML|insertAdjacentHTML|document\.write/.test(nonText), "portal-sites.js: لا نص عربي مضمَّن ولا innerHTML");

  /* ───── 1) الدخول بالواجهة: التاجر ⇒ مساحة عملك؛ الموظف ⇒ اللوحة؛ «تذكّرني» ───── */
  {
    const { ctx, page, errs } = await newPage();
    await seed("merchant@test.local", []);
    await page.goto(LOGIN("en")); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", "merchant@test.local"); await page.fill("input[name=password]", PW);
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
    ok(new URL(page.url()).pathname === "/account/workspace/", "الدخول الناجح للتاجر ⇒ /account/workspace/ (مساحة عملي، الوجهة الافتراضية)", page.url());
    await page.waitForSelector(".hub-plat");
    ok(await page.evaluate(() => !localStorage.getItem("sabyor_session") && !!sessionStorage.getItem("sabyor_session")), "بلا «تذكّرني»: الجلسة في sessionStorage فقط");
    ok(await page.evaluate(() => localStorage.getItem("alyssum_sb_session") === null), "التاجر: لا يُكتب مفتاح اللوحة");
    await page.reload(); await page.waitForSelector(".hub-plat");
    ok(new URL(page.url()).pathname === "/account/workspace/" && await page.$("[data-who]") !== null, "إعادة التحميل تُبقي الدخول (sessionStorage)");
    await page.goto(LOGIN("en")); await page.waitForURL(/account\/workspace\/$/, { timeout: 8000 });
    ok(true, "صفحة الدخول مع جلسة قائمة ⇒ مساحة عملي");
    ok(errs.length === 0, "[دخول] لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }
  {
    const { ctx, page } = await newPage();
    await seed("admin@test.local", []);
    await page.goto(LOGIN("en")); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", "admin@test.local"); await page.fill("input[name=password]", PW);
    await Promise.all([page.waitForURL(/admin\.html$/, { timeout: 8000 }), page.click("button[type=submit]")]);
    ok(new URL(page.url()).pathname === "/admin.html", "الموظف/المدير ⇒ /admin.html مباشرة (لم يتغيّر)");
    await ctx.close();
  }
  {   /* «تذكّرني» ⇒ localStorage ويبقى بعد إغلاق السياق ≈ إعادة فتح */
    const { ctx, page } = await newPage();
    await page.goto(LOGIN("en")); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", "merchant@test.local"); await page.fill("input[name=password]", PW); await page.click("input[name=remember]");
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
    await page.waitForSelector(".hub-plat");
    ok(await page.evaluate(() => !!localStorage.getItem("sabyor_session")), "«تذكّرني» ⇒ localStorage");
    await ctx.close();
  }

  /* ───── 2) بلا جلسة ⇒ الدخول ───── */
  {
    const { ctx, page } = await newPage();
    await page.goto(WS("ar")); await page.waitForURL(/account\/login\/\?returnTo=sites$/, { timeout: 8000 });
    ok(true, "«مواقعي» بلا جلسة ⇒ صفحة الدخول (بلغة الصفحة)");
    ok(new URL(page.url()).pathname === "/ar/account/login/" && new URL(page.url()).searchParams.get("returnTo") === "sites", "التحويل يحفظ اللغة والوجهة (returnTo=sites)", page.url());
    await ctx.close();
  }

  /* ───── 3) الحالات × اللغات (هاتف، داكن) ───── */
  const L = {
    ar: { create: "إنشاء متجر جديد", first: "إنشاء متجري الأول", title: "كل متاجرك في مكان واحد.", empty: "مرحباً بك في Sabyor Commerce", open: "الدخول إلى لوحة المتجر", cont: "متابعة إعداد المتجر", stores: "متاجري", active: "نشط", setup: "قيد الإعداد", attn: "يحتاج تدخلاً", susp: "متوقف", settings: "إعدادات الموقع", sitesettings: "إعدادات المتجر" },
    fr: { create: "Créer une nouvelle boutique", first: "Créer ma première boutique", title: "Toutes vos boutiques au même endroit.", empty: "Bienvenue sur Sabyor Commerce", open: "Accéder au tableau de bord", cont: "Poursuivre la préparation", stores: "Mes boutiques", active: "Active", setup: "En préparation", attn: "Action requise", susp: "Suspendue", settings: "Réglages du site", sitesettings: "Réglages de la boutique" },
    en: { create: "Create a new store", first: "Create my first store", title: "All your stores in one place.", empty: "Welcome to Sabyor Commerce", open: "Open the store dashboard", cont: "Continue store setup", stores: "My stores", active: "Active", setup: "Being set up", attn: "Needs attention", susp: "Suspended", settings: "Site settings", sitesettings: "Store settings" },
  };
  for (const lang of ["ar", "fr", "en"]) {
    const T = L[lang], tag = `[${lang}]`;
    /* 3a) مستخدم جديد بلا متاجر */
    await mock("/__mock/reset");
    let { ctx, page, errs } = await newPage();
    await seed("none@test.local", []); await signIn(page, "none@test.local"); await open(page, lang);
    const txt = () => page.evaluate(() => document.body.innerText);
    ok(await page.evaluate(() => document.documentElement.dir) === (lang === "ar" ? "rtl" : "ltr"), `${tag} الاتجاه`);
    let t = await txt();
    ok(t.includes(T.empty) && t.includes(T.first), `${tag} بلا متاجر: حالة فارغة + «${T.first}»`);
    ok(await page.$(".ws-card") === null && await page.$eval("[data-find]", (e) => e.hidden) && await page.$eval("[data-create]", (e) => e.hidden), `${tag} بلا متاجر: لا بطاقات، لا بحث، وزر الترحيب مخفي (لا تكرار للدعوة)`);
    ok(await page.$eval("[data-count]", (e) => e.textContent.trim() === ""), `${tag} بلا متاجر: لا عدّاد`);
    ok((await page.$$eval('a[href*="#request"]', (a) => a.filter((x) => x.getClientRects().length).length)) === 1, `${tag} بلا متاجر: زر إنشاء واحد ظاهر فقط`);
    ok(await page.$eval("[data-bell-dot]", (e) => e.hidden), `${tag} لا نقطة إشعار بلا بيانات حقيقية`);
    await shot(page, `sites-none-${lang}-phone`);
    ok((await page.evaluate(SMALL_FONT_FN)).length === 0, `${tag} بلا متاجر: لا خط < 12.5px`, JSON.stringify(await page.evaluate(SMALL_FONT_FN)));
    ok(errs.length === 0, `${tag} بلا متاجر: لا أخطاء JS`, errs.join("|"));
    await ctx.close();

    /* 3a) نوع الموقع web يظهر في بطاقة مساحة التاجر؛ ask وغير المسجَّل «غير محدد» (لا يُعرض نوع غير مؤكد) */
    await mock("/__mock/reset");
    ({ ctx, page, errs } = await newPage());
    await seed("webkind@test.local", [{ name: "Site Web Un", status: "active", ticket: "resolved", origin: "https://web1.example", kind: "web" }, { name: "Site Sans Type", status: "active", ticket: "resolved", origin: "https://web2.example", kind: "ask" }]);
    await signIn(page, "webkind@test.local"); await open(page, lang);
    const WEBL = { ar: "موقع ويب بلا تجارة", fr: "Site web sans e-commerce", en: "Website, no e-commerce" }[lang], UNK = { ar: "غير محدد", fr: "Non précisé", en: "Not specified" }[lang];
    const cardTxt = (nm) => page.$$eval(".ws-card", (c, n) => (c.find((x) => x.textContent.includes(n)) || { textContent: "" }).textContent, nm);
    const w1 = await cardTxt("Site Web Un"), w2 = await cardTxt("Site Sans Type");
    ok(w1.includes(WEBL) && !w1.includes(UNK), `${tag} نوع web يظهر «${WEBL}» في بطاقة الموقع`);
    ok(w2.includes(UNK) && !w2.includes(WEBL), `${tag} النوع غير المؤكد (ask) يظهر «${UNK}» ولا يُنسب إليه web`);
    ok(await page.$$eval(".ws-card use[href='#w-globe']", (u) => u.length) >= 1, `${tag} أيقونة الكرة الأرضية لموقع web`);
    await ctx.close();
    /* 3b) متجر واحد جاهز */
    await mock("/__mock/reset");
    ({ ctx, page, errs } = await newPage());
    await seed("one@test.local", [MANY[0]]); await signIn(page, "one@test.local"); await open(page, lang);
    t = await txt();
    ok(await page.$$eval(".ws-card", (c) => c.length) === 1 && t.includes(T.stores) && t.includes("(1)") && t.includes(T.active) && t.includes(T.open), `${tag} متجر واحد: بطاقة + (1) + «${T.active}» + «${T.open}»`);
    ok(await page.$eval("[data-create]", (e) => !e.hidden && e.getClientRects().length > 0), `${tag} متجر واحد: «${T.create}» يبقى ظاهراً`);
    ok(await page.$eval("[data-find]", (e) => e.hidden), `${tag} متجر واحد: لا بحث/فرز (لا إزدحام)`);
    ok(await page.$eval(".ws-card", (c) => c.textContent.includes("alyssumdz.com") || c.textContent.includes("demo-shop.example")), `${tag} الدومين يظهر`);
    await shot(page, `sites-one-${lang}-phone`);
    ok((await page.evaluate(SMALL_FONT_FN)).length === 0, `${tag} متجر واحد: لا خط < 12.5px`);
    ok(errs.length === 0, `${tag} متجر واحد: لا أخطاء JS`, errs.join("|"));
    await ctx.close();

    /* 3c) عدة متاجر بكل الحالات */
    await mock("/__mock/reset");
    ({ ctx, page, errs } = await newPage());
    await seed("many@test.local", MANY); await signIn(page, "many@test.local"); await open(page, lang);
    t = await txt();
    ok(await page.$$eval(".ws-card", (c) => c.length) === 5 && t.includes("(5)"), `${tag} عدة متاجر: 5 بطاقات والعدّاد (5)`);
    ok(await page.$eval("[data-find]", (e) => !e.hidden), `${tag} عدة متاجر: البحث والفرز ظاهران`);
    const stages = await page.$$eval(".ws-card", (c) => c.map((x) => x.getAttribute("data-stage")));
    ok(stages.join() === "ready,provisioning,waiting,suspended,rejected", `${tag} الترتيب الافتراضي (الأحدث) وحالات المراحل`, stages.join());
    ok([T.active, T.setup, T.attn, T.susp].every((x) => t.includes(x)), `${tag} الكبسولات: ${T.active}/${T.setup}/${T.attn}/${T.susp}`);
    ok(t.includes("Merci d'envoyer le nom de domaine souhaité."), `${tag} متجر يحتاج تدخلاً: يعرض رسالة الفريق الحقيقية`);
    const card = (n) => page.locator(".ws-card").nth(n);
    ok(await card(0).locator("button.btn.primary").count() === 1 && (await card(0).locator("button.btn.primary").textContent()).includes(T.open), `${tag} الجاهز: زر الدخول للوحة (button)`);
    ok((await card(1).textContent()).includes(T.cont) && await card(1).locator("button.btn.primary").count() === 0, `${tag} قيد الإعداد: «${T.cont}» (رابط) بلا زر دخول للوحة`);
    ok(await card(1).locator(".ws-note").count() === 1, `${tag} قيد الإعداد: ملاحظة صريحة أن الإعداد يدوي ولا شيء يضيع`);
    ok(await card(3).locator('button.btn.primary, a[href*="support"]').count() >= 1 && await card(3).locator(".ws-reason.bad").count() === 1, `${tag} المتوقف: سبب + إجراء الدعم`);
    ok(await card(2).locator('a.btn.primary[href*="#support"]').count() === 1, `${tag} يحتاج تدخلاً: «الرد» ← الدعم`);
    ok(await page.$$eval('.ws-card[data-stage="suspended"] button.btn.primary, .ws-card[data-stage="rejected"] button.btn.primary, .ws-card[data-stage="provisioning"] button.btn.primary', (b) => b.length) === 0, `${tag} لا يوجد زر دخول للوحة إلا للمتجر الجاهز`);
    ok(await page.$eval("[data-bell-dot]", (e) => !e.hidden) && /1/.test(await page.$eval("[data-bell]", (e) => e.getAttribute("aria-label"))), `${tag} الجرس: نقطة حمراء لأن تذكرة تنتظر ردّك (بيانات حقيقية)`);
    /* بحث */
    await page.fill("[data-search]", "atlas"); ok(await page.$$eval(".ws-card", (c) => c.length) === 1, `${tag} البحث بالاسم`);
    await page.fill("[data-search]", "alyssumdz"); ok(await page.$$eval(".ws-card", (c) => c.length) === 1, `${tag} البحث بالدومين`);
    await page.fill("[data-search]", "zzzz"); ok(await page.$$eval(".ws-card", (c) => c.length) === 0 && await page.$(".ws-state") !== null, `${tag} بلا نتائج: رسالة`);
    await page.fill("[data-search]", "");
    /* فرز */
    await page.click("[data-sort-btn]"); ok(await page.$eval("[data-sort-menu]", (e) => !e.hidden), `${tag} قائمة الفرز تُفتح`);
    await page.click('[data-sort="status"]');
    ok((await page.$$eval(".ws-card", (c) => c.map((x) => x.getAttribute("data-stage")))).join() === "waiting,suspended,rejected,provisioning,ready", `${tag} الفرز بالحالة (المحتاجة تدخلاً أولاً)`);
    await page.click("[data-sort-btn]"); await page.click('[data-sort="name"]');
    const names = await page.$$eval(".ws-name", (c) => c.map((x) => x.textContent));
    ok(JSON.stringify(names) === JSON.stringify(names.slice().sort((a, b) => a.localeCompare(b, lang))), `${tag} الفرز بالاسم`, names.join("|"));
    await page.click("[data-sort-btn]"); await page.click('[data-sort="recent"]');
    /* ⋯ إجراءات حقيقية */
    await card(2).locator(".ws-more > button").click();
    ok(await card(2).locator(".ws-pop button.warn").count() === 1 && await card(2).locator('.ws-pop a[href*="#support"]').count() === 1, `${tag} قائمة ⋯: دعم + إلغاء الطلب حيث يُسمح`);
    await page.keyboard.press("Escape");
    await card(0).locator(".ws-more > button").click();
    ok(await card(0).locator(".ws-pop button.warn").count() === 0 && await card(0).locator('.ws-pop a[target=_blank]').count() === 1, `${tag} الجاهز: لا إلغاء، ورابط فتح موقع المتجر (https)`);
    await page.keyboard.press("Escape");
    ok(await page.$eval("a.ws-dom, .ws-dom a", (a) => a.href === "https://alyssumdz.com/" && a.rel.includes("noopener")) , `${tag} الدومين رابط للمتجر العام فقط للجاهز`);
    await shot(page, `sites-many-${lang}-phone`);
    ok(errs.length === 0, `${tag} عدة متاجر: لا أخطاء JS`, errs.join("|"));
    await ctx.close();
  }

  /* ───── 4) الأمان والملكية: لا origin في القائمة؛ فتح المتجر من الخادم؛ لا وصول لمتجر غيرك؛ المتجر الذي تغيّر بعد التحميل ───── */
  {
    await mock("/__mock/reset");
    const a = await seed("owner-a@test.local", [MANY[0]]), b = await seed("owner-b@test.local", [{ name: "B Shop", status: "active", ticket: "resolved", origin: "https://b-shop.example" }]);
    const { ctx, page, errs } = await newPage();
    const bodies = []; page.on("response", async (r) => { if (/rpc\/portal_workspace/.test(r.url())) bodies.push(await r.text()); });
    await ctx.route(/https:\/\/demo-shop\.example\/.*/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>store panel</title><p>store panel stub</p>" }));
    await signIn(page, "owner-a@test.local"); await open(page, "ar");
    ok(bodies.length >= 1 && bodies.every((x) => !/"origin"/.test(x) && !/admin\.html/.test(x)), "قائمة المتاجر من الخادم لا تحمل origin ولا رابط اللوحة", bodies[0]);
    ok(!(await page.content()).includes("demo-shop.example/admin"), "DOM لا يحمل رابط لوحة المتجر قبل الضغط");
    ok(!(await page.$$eval("a", (l) => l.some((x) => !x.hasAttribute("data-panel") && /admin\.html/.test(x.getAttribute("href") || "")))), "لا رابط ثابت إلى admin.html في الصفحة (الفتح بعد تحقق الخادم فقط)");
    /* B يحاول فتح متجر A مباشرة عبر RPC */
    const ctxB = await br.newContext(PHONE); const pb = await ctxB.newPage(); await signIn(pb, "owner-b@test.local"); await open(pb, "en");
    const res = await pb.evaluate((id) => window.SabyorAuth.rpc("portal_site_open", { p_site: id }).then(() => "OPENED", (e) => e.code), a.ids[0]);
    ok(res === "not_found", "مستخدم بلا صلاحية: portal_site_open لمتجر غيره ⇒ not_found", res);
    ok((await pb.evaluate(() => document.body.innerText)).includes("B Shop") && !(await pb.evaluate(() => document.body.innerText)).includes("ALYSSUM"), "حساب B يرى متجره فقط");
    await ctxB.close();
    /* A يفتح متجره: يمرّ بالخادم أولاً ثم ينتقل إلى origin/admin.html */
    mock("/__mock/reset").catch(() => {});
  }
  await mock("/__mock/reset");
  {
    const a = await seed("owner-a@test.local", [MANY[0], MANY[3]]);
    const { ctx, page, errs } = await newPage();
    await ctx.route(/https:\/\/demo-shop\.example\/.*/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>store panel</title><p>store panel stub</p>" }));
    await signIn(page, "owner-a@test.local"); await open(page, "ar");
    await Promise.all([page.waitForURL(/demo-shop\.example\/admin\.html$/, { timeout: 8000 }), page.locator(".ws-card").nth(0).locator("button.btn.primary").click()]);
    ok(new URL(page.url()).href === "https://demo-shop.example/admin.html", "الضغط على «الدخول إلى لوحة المتجر» ⇒ origin/admin.html بعد تحقق الخادم", page.url());
    const opens = await mock("/__mock/opens"); ok(opens.length === 1 && opens[0] === a.ids[0], "استُدعي portal_site_open بمعرّف المتجر المختار", JSON.stringify(opens));
    await page.goBack(); await page.waitForSelector(".ws-card");
    ok(new URL(page.url()).pathname === "/ar/account/sites/" && await page.$eval(".ws-card.is-last", (c) => c.getAttribute("data-id")) === a.ids[0], "العودة (رجوع المتصفح) ⇒ «مواقعي» والمتجر المفتوح أخيراً مميَّز");
    ok(await page.evaluate(() => !!(localStorage.getItem("sabyor_session") || sessionStorage.getItem("sabyor_session"))), "الدخول محفوظ بعد العودة");
    /* متجر تغيّرت حالته بعد تحميل القائمة: الخادم يرفض والواجهة لا تنتقل */
    await mock("/__mock/setstatus?id=" + a.ids[0] + "&status=suspended");
    await page.locator(".ws-card").nth(0).locator("button.btn.primary").click();
    await page.waitForSelector(".ws-msg", { timeout: 8000 });
    ok(new URL(page.url()).pathname === "/ar/account/sites/", "متجر أُوقف بعد التحميل: لا انتقال (الخادم يرفض)");
    ok((await page.locator(".ws-msg").first().textContent()).includes("متوقف"), "رسالة الرفض بلغة الصفحة");
    await page.waitForFunction(() => document.querySelector('.ws-card[data-stage="suspended"]'), null, { timeout: 8000 }); ok(true, "القائمة تُحدَّث بالحالة الحقيقية بعد الرفض");
    ok(errs.length === 0, "[فتح] لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }

  /* ───── 5) المشاريع والحسابات: روابط ← حسابي/الدعم/الإنشاء، العودة، الجرس، الخروج، المدير ───── */
  await mock("/__mock/reset");
  {
    await seed("nav@test.local", [MANY[1], MANY[2]]);
    const { ctx, page, errs } = await newPage();
    await signIn(page, "nav@test.local"); await open(page, "en");
    ok(await page.$eval("[data-create]", (a) => new URL(a.href).hash === "#request"), "«إنشاء متجر جديد» ← مسار الإنشاء القائم (تبويب الطلب)");
    await Promise.all([page.waitForURL(/account\/account\/#request$/), page.click("[data-create]")]); await page.waitForSelector(".tabs");
    ok(await page.$eval('[data-tab="request"]', (b) => b.getAttribute("aria-selected")) === "true", "حسابي يفتح تبويب «اطلب متجراً» من الرابط العميق");
    await page.click('.ac-top a[href*="/sites/"]'); await page.waitForURL(/account\/sites\/$/); await page.waitForSelector(".ws-card");
    ok(true, "حسابي ← زر العودة إلى «مواقعي»");
    await page.click("[data-bell]"); await page.waitForURL(/account\/account\/#support$/); await page.waitForSelector(".tabs");
    ok(await page.$eval('[data-tab="support"]', (b) => b.getAttribute("aria-selected")) === "true", "الجرس ← تبويب الدعم");
    await page.goto(WS("en")); await page.waitForSelector(".ws-card");
    await page.click('.ws-bar a[href*="#support"]'); await page.waitForURL(/#support$/); ok(true, "«المساعدة والدعم» ← الدعم");
    await page.goto(WS("en")); await page.waitForSelector(".ws-card");
    await page.locator(".ws-card").nth(0).locator("a.btn.line").click(); await page.waitForURL(/account\/account\/#sites$/); ok(true, "«متابعة إعداد المتجر» ← «حسابي» (حالة الطلب)");
    await page.goto(WS("en")); await page.waitForSelector(".ws-card");
    ok(await page.$$eval(".ws-bar .bi", (a) => a.length) === 3 && await page.$(".ws-bar button[disabled]") === null && !/Guide|الدليل/.test(await page.$eval(".ws-bar", (n) => n.textContent)), "الشريط السفلي ثلاثة عناصر فقط (حسابي/المساعدة/خروج): لا زر «الدليل» ولا أي زر معطَّل");
    ok(await page.$eval(".ws-bar", (n) => getComputedStyle(n).gridTemplateColumns.split(" ").length) === 3, "الشبكة ثلاثة أعمدة بلا فراغ");
    /* إلغاء طلب بتأكيد */
    page.once("dialog", (d) => d.accept());
    await page.locator('.ws-card[data-stage="waiting"] .ws-more > button').click(); await page.locator('.ws-card[data-stage="waiting"] .ws-pop button.warn').click();
    await page.waitForFunction(() => document.querySelectorAll(".ws-card").length === 1); ok(true, "إلغاء الطلب (⋯) بتأكيد ⇒ يزول من القائمة (cancelled لا يُعرض)");
    /* الخروج من الشريط السفلي */
    await Promise.all([page.waitForURL(/account\/login\/$/), page.click('.ws-bar [data-act="signout"]')]);
    ok(await page.evaluate(() => !localStorage.getItem("sabyor_session") && !sessionStorage.getItem("sabyor_session")), "تسجيل الخروج يمسح الجلسة");
    ok(errs.length === 0, "[تنقّل] لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }
  {   /* حساب المدير: يظهر «لوحة المنصة» في القائمة فقط */
    await seed("admin@test.local", [MANY[0]]);
    const { ctx, page } = await newPage(); await signIn(page, "admin@test.local"); await open(page, "en");
    await page.waitForFunction(() => !document.querySelector("[data-panel]").hidden, null, { timeout: 5000 }); ok(true, "المدير: رابط لوحة المنصة في قائمة الحساب");
    await ctx.close();
    const c2 = await newPage(); await signIn(c2.page, "nav@test.local").catch(() => {});
    await c2.ctx.close();
  }

  /* ───── 6) خطأ الخدمة: حالة خطأ واضحة + إعادة المحاولة (وليس شاشة فارغة) ───── */
  {
    await mock("/__mock/reset"); await seed("err@test.local", [MANY[0]]);
    const { ctx, page } = await newPage(); await signIn(page, "err@test.local");
    await mock("/__mock/set?wsfail=1"); await open(page, "fr");
    ok(await page.$(".ws-state.bad[role=alert]") !== null && (await page.innerText("#ws-list")).includes("Impossible de charger vos boutiques"), "خطأ الخدمة (الدالة غير مطبَّقة بعد): حالة خطأ واضحة بلغة الصفحة");
    ok(await page.$(".ws-state.bad a[href*=account]") !== null, "حالة الخطأ تترك طريقاً إلى «حسابي» القائمة");
    await shot(page, "sites-error-fr-phone");
    await mock("/__mock/set?wsfail=0"); await page.click(".ws-state.bad button.btn.primary"); await page.waitForSelector(".ws-card"); ok(true, "«إعادة المحاولة» تنجح بعد عودة الخدمة");
    await ctx.close();
  }

  /* ───── 7) السمة: تلقائي/فاتح/داكن + حفظ + تباين WCAG + الخطوط واللمس ───── */
  await mock("/__mock/reset"); await seed("theme@test.local", MANY);
  for (const lang of ["ar", "fr", "en"]) for (const scheme of ["dark", "light"]) {
    const tag = `[${lang}/OS-${scheme}]`;
    const { ctx, page, errs } = await newPage(PHONE, scheme);
    await signIn(page, "theme@test.local"); await open(page, lang);
    ok(await page.evaluate(() => getComputedStyle(document.body).colorScheme) === scheme, `${tag} auto يتبع تفضيل النظام`);
    const bad = await page.evaluate(CONTRAST_FN); ok(bad.length === 0, `${tag} تباين النص ≥ 4.5 (≥3 للكبير)`, bad.slice(0, 5).join(" | "));
    ok((await page.evaluate(SMALL_FONT_FN)).length === 0, `${tag} كل العناصر ≥ 12.5px`, (await page.evaluate(SMALL_FONT_FN)).join("|"));
    const tg = await page.evaluate(SMALL_TARGETS_FN); ok(tg.length === 0, `${tag} أهداف اللمس ≥ 44px`, tg.slice(0, 5).join("|"));
    /* قائمة الحساب: تبديل السمة يدوياً ويُحفظ */
    await page.click("#ws-me"); ok(await page.$eval("#ws-menu", (m) => !m.hidden) && await page.$eval("#ws-me", (b) => b.getAttribute("aria-expanded")) === "true", `${tag} قائمة الحساب تُفتح (aria-expanded)`);
    const other = scheme === "dark" ? "light" : "dark";
    await page.click(`[data-theme-set="${other}"]`);
    ok(await page.evaluate(() => document.documentElement.dataset.theme) === other && await page.evaluate(() => getComputedStyle(document.body).colorScheme) === other, `${tag} تبديل يدوي إلى ${other}`);
    ok(await page.evaluate(() => localStorage.getItem("sabyor_theme")) === other, `${tag} الاختيار محفوظ في sabyor_theme`);
    const bad2 = await page.evaluate(CONTRAST_FN); ok(bad2.length === 0, `${tag}→${other} تباين النص بعد التبديل`, bad2.slice(0, 5).join(" | "));
    await shot(page, `sites-menu-${lang}-${other}-phone`);
    await page.keyboard.press("Escape"); ok(await page.$eval("#ws-menu", (m) => m.hidden), `${tag} Esc يغلق القائمة`);
    await page.reload(); await page.waitForSelector(".ws-card");
    ok(await page.evaluate(() => document.documentElement.dataset.theme) === other, `${tag} السمة تبقى بعد إعادة التحميل`);
    ok(errs.length === 0, `${tag} لا أخطاء JS`, errs.join("|"));
    if (lang === "ar" || lang === "en") { await page.evaluate(() => { localStorage.setItem("sabyor_theme", "dark"); }); await page.reload(); await page.waitForSelector(".ws-card"); await shot(page, `sites-many-${lang}-dark-phone`); await page.evaluate(() => { localStorage.setItem("sabyor_theme", "light"); }); await page.reload(); await page.waitForSelector(".ws-card"); await shot(page, `sites-many-${lang}-light-phone`); }
    await ctx.close();
  }

  /* ───── 8) أحجام الشاشات: هاتف صغير/كبير، لوحي، حاسوب ───── */
  const SIZES = { "phone-360": { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, "phone-430": { viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    tablet: { viewport: { width: 768, height: 1024 }, hasTouch: true, deviceScaleFactor: 2 }, desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 } };
  for (const [name, vp] of Object.entries(SIZES)) for (const lang of ["ar", "en"]) {
    const tag = `[${lang}/${name}]`; const { ctx, page, errs } = await newPage(vp);
    await signIn(page, "theme@test.local", "dark"); await open(page, lang);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${tag} لا تمرير أفقي`);
    const g = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const cs = [...document.querySelectorAll(".ws-card")].map((c) => c.getBoundingClientRect()); return { cards: cs.length, firstTops: cs.slice(0, 2).map((c) => Math.round(c.top)), firstW: Math.round(cs[0].width), vw: window.innerWidth, hero: r(".ws-hero"), copy: r(".ws-hero .copy"), fig: r(".ws-hero .fig"), brand: r(".ws-brand"), tools: r(".ws-tools"), bar: r(".ws-bar"), search: r("[data-search]"), icon: r(".ws-search .wi"), h2: r(".ws-sh h2") }; });
    if (vp.viewport.width >= 640) { ok(g.firstTops[0] === g.firstTops[1], `${tag} البطاقات بعمودين (بطاقتان في صف واحد)`); ok(g.firstW < g.vw * 0.6, `${tag} البطاقة لا تمتد على كامل العرض`, g.firstW + "/" + g.vw); }
    else ok(g.firstTops[0] !== g.firstTops[1], `${tag} هاتف: بطاقة واحدة في الصف`);
    ok(g.brand.left < g.tools.left, `${tag} الشعار يساراً والأدوات يميناً (فيزيائياً)`);
    const rtl = lang === "ar";
    ok(rtl ? g.copy.left > g.fig.left : g.copy.left < g.fig.left, `${tag} الرسم في جهة النهاية والنص في جهة البداية (${rtl ? "RTL" : "LTR"})`);
    ok(rtl ? g.icon.left > g.search.left + g.search.width / 2 : g.icon.left < g.search.left + g.search.width / 2, `${tag} أيقونة البحث في جهة البداية`);
    ok(rtl ? g.h2.left + g.h2.width >= g.search.left + g.search.width - 1 : g.h2.left <= g.search.left, `${tag} عنوان «متاجري» في جهة البداية والبحث بعده`);
    if (vp.viewport.width < 700) { ok((await page.evaluate(SMALL_FONT_FN)).length === 0, `${tag} لا خط < 12.5px`, (await page.evaluate(SMALL_FONT_FN)).join("|")); ok((await page.evaluate(SMALL_TARGETS_FN)).length === 0, `${tag} أهداف اللمس ≥ 44px`, (await page.evaluate(SMALL_TARGETS_FN)).join("|")); }
    if (lang === "ar") await shot(page, `sites-many-ar-dark-${name}`);
    ok(errs.length === 0, `${tag} لا أخطاء JS`, errs.join("|"));
    await ctx.close();
  }

  /* ───── 9) لوحة المفاتيح والتركيز ───── */
  {
    const { ctx, page } = await newPage({ viewport: { width: 1280, height: 900 } }); await signIn(page, "theme@test.local", "dark"); await open(page, "en");
    const seq = []; for (let i = 0; i < 6; i++) { await page.keyboard.press("Tab"); seq.push(await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return (e.className || e.tagName) + "|" + (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2); })); }
    ok(seq.every((x) => x.endsWith("|true")), "كل عنصر يستلم التركيز يُظهر حلقة تركيز", seq.join(" ; "));
    await page.focus("#ws-me"); await page.keyboard.press("Enter"); ok(await page.$eval("#ws-menu", (m) => !m.hidden), "Enter يفتح قائمة الحساب");
    ok(await page.evaluate(() => document.activeElement.closest("#ws-menu") !== null), "التركيز ينتقل إلى القائمة عند الفتح بلوحة المفاتيح");
    await page.keyboard.press("Escape"); ok(await page.evaluate(() => document.activeElement.id) === "ws-me", "Esc يعيد التركيز إلى زر الحساب");
    ok(await page.$eval("[data-search]", (i) => i.getAttribute("type") === "search" && !!i.closest("label").querySelector(".sr").textContent), "حقل البحث له تسمية");
    await ctx.close();
  }

  /* ───── 10) تبديل اللغة من القائمة ───── */
  {
    const { ctx, page } = await newPage(); await signIn(page, "theme@test.local", "dark"); await open(page, "ar");
    await page.click("#ws-me"); await Promise.all([page.waitForURL(/\/fr\/account\/sites\/$/), page.click('#ws-menu a[hreflang="fr"]')]);
    await page.waitForSelector(".ws-card"); ok((await page.innerText("h1")).includes("Toutes vos boutiques") && await page.evaluate(() => document.documentElement.dir) === "ltr", "اللغة من القائمة ← الفرنسية والجلسة محفوظة");
    await ctx.close();
  }

  await br.close(); srv.close(); fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`\nSabyor sites (على محاكاة): PASS=${pass} FAIL=${fail}`);
  if (fail) { console.log(failures.join("\n")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
