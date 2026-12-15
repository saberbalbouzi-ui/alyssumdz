#!/usr/bin/env node
/* اختبار المسار النهائي لـSabyor (الصفحة العامة ← منصة التجارة ← الدخول/التسجيل ← «مساحة عملي» ← «مواقعي») في متصفح حقيقي (Playwright).
   على **محاكاة** لخدمة الحساب (mock-auth-server.js) لا على الخدمة الحية: لا يُثبت سلوك الخادم الحقيقي (الرسائل، حدود المعدّل، Google/Apple الفعليان، PostgreSQL).
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-ia.js [مجلد_اللقطات] [results.json]
   الاختبارات 1..10 = اختبارات المالك الإلزامية (انظر docs/architecture/sabyor-gateway/IA-FINAL.md)، وX = فحوص عابرة (فاتح/داكن، خط ≥ 12.5px، تمرير أفقي، أخطاء الكونسول). */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { start } = require("./mock-auth-server.js");

const ROOT = path.resolve(__dirname, "../..");
const API = 8901, WEB = 8902, BASE = "http://127.0.0.1:" + WEB, MOCK = "http://127.0.0.1:" + API;
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
const RESULTS = process.argv[3] ? path.resolve(process.argv[3]) : "";
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-ia-"));
const PW = "Passw0rd!x", WA = "https://wa.me/213697236128?text=";
const rows = []; let cur = "?";
const T = (n) => { cur = String(n); };
function ok(c, name, extra) { rows.push({ t: cur, name, pass: !!c, extra: c ? "" : String(extra || "") }); if (!c) console.log("  ✗ [" + cur + "] " + name + (extra ? " — " + extra : "")); }
const U = (lang, p) => BASE + (lang === "en" ? "" : "/" + lang) + p;
const mock = (p) => fetch(MOCK + p).then((r) => r.json());
const seed = (email, data) => mock("/__mock/seed?email=" + encodeURIComponent(email) + "&data=" + encodeURIComponent(JSON.stringify(data || [])));
const MANY = [
  { name: "ALYSSUM", status: "active", ticket: "resolved", origin: "https://demo-shop.example", domain: "alyssumdz.com", mode: "own", dstatus: "connected", kind: "physical" },
  { name: "Demo store", status: "provisioning", ticket: "open", domain: "demo.sabyor.test", mode: "platform", kind: "physical" },
  { name: "Boutique Atlas", status: "requested", ticket: "waiting", kind: "digital", reason: "Merci d'envoyer le nom de domaine souhaité." },
  { name: "Digital Hub", status: "suspended", ticket: "resolved", origin: "https://dh.example", kind: "digital" },
];
/* نموذج التسجيل الكامل (الاسم/الهاتف/المتجر/البريد/الولاية/البلدية/كلمة المرور) بقيم صحيحة */
async function fillReg(page, email, pw) {
  await page.waitForFunction(() => document.querySelector("#r-wilaya") && document.querySelector("#r-wilaya").options.length > 60);
  await page.fill("#r-name", "Test User"); await page.fill("#r-phone", "0550 12 34 56"); await page.fill("#r-shop", "Test Shop"); await page.fill("#r-email", email);
  await page.selectOption("#r-wilaya", "16"); await page.selectOption("#r-commune", { index: 1 }); await page.fill("#r-password", pw);
}
const SMALL_FONT_FN = () => {
  const bad = [];
  document.querySelectorAll("body *").forEach((el) => {
    if (!el.checkVisibility || !el.checkVisibility() || el.closest("svg,script,style,noscript,.sr")) return;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), isIn = el.tagName === "INPUT" && !["checkbox", "radio", "hidden"].includes(el.type);
    if (!own && !isIn) return;
    const px = parseFloat(getComputedStyle(el).fontSize); if (px < 12.5) bad.push((el.className || el.tagName) + ":" + px + ":" + (el.textContent || "").trim().slice(0, 14));
  });
  return bad;
};

(async () => {
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SABYOR_ACCOUNT: "1", SABYOR_SOCIAL: "google,apple", SABYOR_SIGNUP_OPEN: "1", SABYOR_API_URL: MOCK }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT, d), { recursive: true });
  fs.writeFileSync(path.join(OUT, "admin.html"), "<!doctype html><title>panel</title><p>panel stub</p>");
  const srv = await start({ apiPort: API, webPort: WEB, root: OUT });
  const br = await chromium.launch({ args: ["--no-sandbox"] });
  const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
  const DESK = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
  const shot = async (page, name, jpeg) => {
    if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
    await page.evaluate(() => document.querySelectorAll(".rv").forEach((n) => n.classList.add("in"))); await page.waitForTimeout(700);
    await page.screenshot(jpeg ? { path: path.join(SHOTS, name + ".jpg"), fullPage: true, type: "jpeg", quality: 72 } : { path: path.join(SHOTS, name + ".png"), fullPage: true });
  };
  const newPage = async (opts, colorScheme) => {
    const ctx = await br.newContext(Object.assign({ colorScheme: colorScheme || "dark" }, opts || PHONE)); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await ctx.route(/^https:\/\/wa\.me\//, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>wa</title>wa stub" }));
    await ctx.route(/^https?:\/\/(evil\.example|evil\.com)(\/|$)/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>EVIL</title>evil" }));
    return { ctx, page, errs };
  };
  const token = async (email) => (await (await fetch(MOCK + "/auth/v1/token?grant_type=password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PW }) })).json());
  const signIn = async (page, email) => {
    const t = await token(email);
    await page.goto(U("en", "/account/login/?x=1"), { waitUntil: "domcontentloaded" });
    await page.evaluate((t) => { sessionStorage.clear(); localStorage.setItem("sabyor_session", JSON.stringify({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, email: t.user.email })); }, t);
  };
  const path_ = (page) => new URL(page.url()).pathname;
  const fillLogin = async (page, email) => { await page.waitForSelector("#app form"); await page.fill("input[name=email]", email); await page.fill("input[name=password]", PW); };
  const rpcSites = (page) => page.evaluate(() => window.SabyorAuth.rpc("portal_workspace").then((r) => (r.sites || []).length, () => -1));

  /* ───── 1) زائر على الصفحة العامة يطلب خدمة عبر واتساب بلا تسجيل (3 لغات) ───── */
  T(1);
  for (const lang of ["en", "fr", "ar"]) {
    await mock("/__mock/reset");
    const { ctx, page, errs } = await newPage(PHONE);
    await page.goto(U(lang, "/")); await page.evaluate(() => document.querySelectorAll(".rv").forEach((n) => n.classList.add("in")));
    const links = await page.$$eval("a[data-wa]", (as) => as.map((a) => ({ id: a.dataset.wa, href: a.href, label: a.getAttribute("aria-label") || "", t: a.target })));
    ok(links.length === 9 && new Set(links.map((l) => l.id)).size === 9, `[${lang}] 9 خدمات كلٌّ برابط واتساب خاص`, JSON.stringify(links.length));
    const names = links.map((l) => l.label.split(": ").slice(1).join(": "));
    ok(links.every((l, i) => l.href.startsWith(WA) && names[i] && decodeURIComponent(l.href.slice(WA.length)).includes(names[i]) && l.t === "_blank"), `[${lang}] رسالة واتساب محدَّدة مسبقاً باسم الخدمة (مرمَّزة) إلى +213697236128`);
    const msg0 = decodeURIComponent(links[0].href.slice(WA.length));
    ok(lang === "ar" ? /[؀-ۿ]/.test(msg0) : lang === "fr" ? /Bonjour/.test(msg0) : /Hello/.test(msg0), `[${lang}] نص الرسالة بلغة الصفحة`, msg0);
    const reqs = []; ctx.on("request", (r) => { if (/\/account\//.test(r.url())) reqs.push(r.url()); });
    const [pop] = await Promise.all([ctx.waitForEvent("page"), page.locator("a[data-wa]").nth(1).click()]);
    ok(pop.url().startsWith(WA) && decodeURIComponent(pop.url().slice(WA.length)).includes(names[1]), `[${lang}] النقر يفتح واتساب برسالة الخدمة الثانية`, pop.url());
    ok(path_(page).replace(/\/$/, "").split("/").pop() !== "login" && reqs.length === 0 && await page.evaluate(() => !localStorage.getItem("sabyor_session") && !sessionStorage.getItem("sabyor_session")), `[${lang}] بلا تسجيل ولا جلسة ولا طلب إلى صفحات الحساب`, reqs.join(","));
    ok(errs.length === 0, `[${lang}] لا أخطاء JS في الصفحة العامة`, errs.join("|"));
    if (lang !== "fr") { await shot(page, `home-${lang}-phone`, true); }
    await ctx.close();
  }
  { const { ctx, page } = await newPage(DESK); await page.goto(U("en", "/")); await shot(page, "home-en-desktop", true); await page.goto(U("ar", "/")); await shot(page, "home-ar-desktop", true); await ctx.close(); }

  /* ───── 2) زائر يفتح صفحة منصة التجارة ويضغط «إنشاء متجر» ⇒ الدخول ثم «مواقعي» مباشرة ───── */
  T(2);
  for (const lang of ["en", "ar", "fr"]) {
    await mock("/__mock/reset"); await seed("visitor-" + lang + "@test.local", []);
    const { ctx, page, errs } = await newPage(PHONE);
    await page.goto(U(lang, "/ecommerce/"));
    ok(await page.$eval("h1", (h) => h.textContent.trim().length > 5) && await page.$$eval("[data-gate]", (a) => a.length) >= 2, `[${lang}] صفحة المنصة مستقلة بعنوان وأزرار «إنشاء متجر»`);
    if (lang === "en") await shot(page, "ecommerce-en-phone", true);
    await Promise.all([page.waitForURL(/account\/login\/\?returnTo=sites$/), page.locator(".ecom-hero [data-gate]").first().click()]);
    ok(path_(page) === (lang === "en" ? "" : "/" + lang) + "/account/login/" && new URL(page.url()).searchParams.get("returnTo") === "sites", `[${lang}] بلا جلسة ⇒ صفحة الدخول بلغتها مع returnTo=sites`, page.url());
    await page.waitForSelector("#app form");
    ok(await page.$eval("[data-sites-note]", (n) => !n.hidden && n.textContent.trim().length > 10 && n.getBoundingClientRect().height > 20), `[${lang}] صفحة الدخول تعرض رسالة واضحة: سجّل الدخول لإنشاء متجرك`);
    await fillLogin(page, "visitor-" + lang + "@test.local");
    await Promise.all([page.waitForURL(/account\/sites\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
    ok(path_(page) === (lang === "en" ? "" : "/" + lang) + "/account/sites/", `[${lang}] بعد المصادقة ⇒ «مواقعي» مباشرة (لا مساحة عملي بينهما)`, page.url());
    await page.waitForSelector(".ws-state, .ws-card");
    ok(errs.length === 0, `[${lang}] لا أخطاء JS`, errs.join("|"));
    await ctx.close();
  }

  /* ───── 3) مستخدم جديد يسجّل حساباً عاماً ويؤكّد بريده برمز ⇒ «مساحة عملي» (و9: بلا متجر) ───── */
  T(3);
  for (const lang of ["en", "ar", "fr"]) {
    await mock("/__mock/reset");
    const { ctx, page, errs } = await newPage(PHONE); const email = "newbie-" + lang + "@test.local";
    await page.goto(U(lang, "/account/login/")); await page.waitForSelector("#app form");
    await Promise.all([page.waitForURL(/account\/register\/$/), page.click('a[href*="register"]')]);
    await fillReg(page, email, PW); await page.click("button[type=submit]");
    await page.waitForSelector("input[name=code]");
    const code = (await mock("/__mock/otp?email=" + encodeURIComponent(email))).code;
    await page.fill("input[name=code]", code);
    await Promise.all([page.waitForURL(/account\/login\/$/, { timeout: 8000 }), page.click("button[type=submit]")]); await page.waitForSelector("#app form");
    ok(await page.isVisible("[data-confirmed-note]"), `[${lang}] تسجيل + رمز البريد ⇒ العودة إلى صفحة الدخول برسالة «تم تأكيد بريدك»`);
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", PW);
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
    ok(path_(page) === (lang === "en" ? "" : "/" + lang) + "/account/workspace/", `[${lang}] تسجيل + رمز البريد + دخول ⇒ «مساحة عملي» (الوجهة الافتراضية)`, page.url());
    await page.waitForSelector(".hub-plat");
    for (const w of [360, 390]) {   // زر «الدخول إلى مواقعي» لا يلتفّ على سطرين على الهاتف
      await page.setViewportSize({ width: w, height: 800 });
      const cta = await page.evaluate(() => { const b = document.querySelector(".hub-plat .btn"), s = b.querySelector("span"), cs = getComputedStyle(b), card = document.querySelector(".hub-plat").getBoundingClientRect(), r = b.getBoundingClientRect(), lh = parseFloat(getComputedStyle(s).lineHeight) || parseFloat(getComputedStyle(s).fontSize) * 1.5; return { lines: Math.round(s.getBoundingClientRect().height / lh), h: r.height, w: r.width, card: card.width, ws: cs.whiteSpace, fs: parseFloat(getComputedStyle(s).fontSize), fits: s.scrollWidth <= s.clientWidth + 1 && r.right <= card.right + 1 && r.left >= card.left - 1 }; });
      ok(cta.lines === 1 && cta.h >= 44 && cta.h <= 64 && cta.w >= cta.card * 0.8 && cta.fs >= 12.5 && cta.fits, `[${lang}] ${w}px: زر «الدخول إلى مواقعي» سطر واحد وبعرض البطاقة (≥12.5px)`, JSON.stringify(cta));
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const hub = await page.evaluate(() => ({ cards: document.querySelectorAll(".ws-card").length, grp: [...document.querySelectorAll("[data-grp]")].map((a) => a.href), sites: document.querySelector("[data-to-sites]").href, home: document.querySelector("[data-to-home]").href, proj: document.querySelector("[data-to-projects]").href, h1: document.querySelector("h1").textContent.trim() }));
    ok(hub.cards === 0 && hub.grp.length === 3 && /account\/sites\/$/.test(hub.sites) && /\/$|index/.test(hub.home) && /account\/account\/#support$/.test(hub.proj), `[${lang}] المساحة: 3 مجموعات خدمات + رابط «مواقعي» + رابط الصفحة العامة + «مشاريعي وطلباتي»، بلا بطاقات متاجر`, JSON.stringify(hub));
    ok(hub.grp.every((h) => /#grp-(content|web|optimize)$/.test(h)), `[${lang}] أزرار «استعراض الخدمات» تقود إلى أقسام المجموعات في الصفحة العامة (مرساة حقيقية)`, hub.grp.join(","));
    ok(await rpcSites(page) === 0, `[${lang}] 9) لا متجر أُنشئ تلقائياً عند التسجيل (portal_workspace = 0)`);
    ok(await page.evaluate(() => document.querySelector(".hub").textContent.length > 200 && !document.querySelector("#ws-list")), `[${lang}] المساحة بوابة خدمات لا لوحة متجر ولا صفحة إنشاء`);
    const hg = await page.$eval("[data-grp]", (a) => a.href); const gp = await ctx.newPage(); await gp.goto(hg); ok(await gp.$("#" + new URL(hg).hash.slice(1)) !== null, `[${lang}] المرساة موجودة في الصفحة العامة (${new URL(hg).hash})`); await gp.close();
    await Promise.all([page.waitForURL(/account\/sites\/$/), page.click("[data-to-sites]")]); await page.waitForSelector(".ws-state");
    ok((await page.innerText("#ws-list")).length > 20 && await page.$("[data-create]") !== null, `[${lang}] 9) «مواقعي» لمستخدم بلا متجر: حالة فارغة + «إنشاء متجري الأول»`);
    if (lang === "en" || lang === "ar") await shot(page, `sites-none-${lang}-phone`);
    ok(errs.length === 0, `[${lang}] لا أخطاء JS`, errs.join("|"));
    await ctx.close();
  }

  /* ───── 4) جلسة نشطة ⇒ «مواقعي» مباشرة (من الصفحة العامة/المنصة/الترويسة) بلا طلب دخول ───── */
  T(4);
  {
    await mock("/__mock/reset"); await seed("active@test.local", [MANY[0]]);
    const { ctx, page, errs } = await newPage(PHONE); await signIn(page, "active@test.local");
    const visited = []; page.on("framenavigated", (f) => { if (f === page.mainFrame()) visited.push(new URL(f.url()).pathname); });
    await page.goto(U("en", "/ecommerce/")); await Promise.all([page.waitForURL(/account\/sites\/$/), page.locator(".ecom-hero [data-gate]").first().click()]);
    await page.waitForSelector(".ws-card");
    ok(!visited.some((p) => /login/.test(p)) && path_(page) === "/account/sites/", "جلسة نشطة: زر «إنشاء متجر» في صفحة المنصة ⇒ «مواقعي» مباشرة بلا صفحة دخول", visited.join(">"));
    await page.goto(U("en", "/")); await Promise.all([page.waitForURL(/account\/sites\/$/), page.locator("#platform [data-gate]").first().click()]);
    ok(!visited.some((p) => /login/.test(p)), "جلسة نشطة: بطاقة المنصة في الصفحة العامة ⇒ «مواقعي» مباشرة");
    await page.goto(U("ar", "/")); await page.click(".menu-btn"); const a = page.locator("[data-acct]:visible").first(); await a.waitFor();
    ok(/account\/sites\//.test(await a.getAttribute("href")), "الترويسة تعرض «مواقعي» (من أي مكان داخل Sabyor) ما دامت الجلسة صالحة", await a.getAttribute("href"));
    /* انتهاء الجلسة ثم العودة إلى الوجهة المطلوبة */
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("sabyor_session")); s.expires_at = 1; s.access_token = "expired"; s.refresh_token = ""; localStorage.setItem("sabyor_session", JSON.stringify(s)); });
    await page.goto(U("en", "/account/sites/")); await page.waitForURL(/account\/login\/\?returnTo=sites$/, { timeout: 8000 });
    ok(true, "جلسة منتهية ⇒ صفحة الدخول مع returnTo=sites");
    await fillLogin(page, "active@test.local"); await Promise.all([page.waitForURL(/account\/sites\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
    ok(path_(page) === "/account/sites/", "بعد إعادة المصادقة ⇒ عاد إلى «مواقعي» (الوجهة المطلوبة لم تضِع)");
    ok(errs.length === 0, "لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }

  /* ───── 5) خروج ثم العودة عبر Google؛ ثم 6) العودة بالبريد وكلمة المرور ───── */
  T(5);
  {
    await mock("/__mock/reset"); await seed("back@test.local", []);
    const { ctx, page, errs } = await newPage(PHONE); await signIn(page, "back@test.local");
    await page.goto(U("en", "/account/workspace/")); await page.waitForSelector(".hub-plat");
    await page.click("#ws-me"); await Promise.all([page.waitForURL(/account\/login\/$/), page.click('#ws-menu [data-act="signout"]')]);
    ok(await page.evaluate(() => !localStorage.getItem("sabyor_session") && !sessionStorage.getItem("sabyor_session")) && path_(page) === "/account/login/" && new URL(page.url()).search === "", "الخروج يمسح الجلسة ويعيد إلى الدخول (بلا returnTo)");
    await page.waitForSelector('[data-provider="google"]');
    const gstate = await page.evaluate(() => ["google", "apple"].map((p) => { const b = document.querySelector('[data-provider="' + p + '"]'); return { disabled: b.disabled, aria: b.getAttribute("aria-disabled") }; }));
    ok(gstate.every((g) => g.disabled && g.aria === "true"), "Google وApple ظاهران ومعطَّلان طالما المزوّدان غير مفعَّلين في الخدمة (قرار المالك)", JSON.stringify(gstate));
    const authReqs = []; page.on("request", (r) => { if (/\/auth\/v1\/authorize/.test(r.url())) authReqs.push(r.url()); });
    await page.click('[data-provider="google"]', { force: true, timeout: 2000 }).catch(() => {}); await page.waitForTimeout(400);
    ok(authReqs.length === 0 && path_(page) === "/account/login/", "النقر على الزر المعطَّل لا يرسل طلباً ولا يتنقّل");
    await shot(page, "login-en-phone");
    /* عبر المحاكاة فقط: حين يُفعَّل المزوّد يعمل الزر ويعيد إلى «مساحة عملي» (لا يُثبت Google الحقيقي) */
    await mock("/__mock/set?google=1"); await page.reload(); await page.waitForSelector('[data-provider="google"]:not([disabled])', { timeout: 8000 });
    ok(true, "(محاكاة) حين يفعّل المالك Google يصير الزر عاملاً تلقائياً بلا تعديل كود");
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click('[data-provider="google"]')]);
    ok(path_(page) === "/account/workspace/", "(محاكاة) العودة عبر Google ⇒ مساحة عملي");
    ok(errs.length === 0, "لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }
  T(6);
  {
    await mock("/__mock/reset"); await seed("pw@test.local", []);
    const { ctx, page, errs } = await newPage(PHONE);
    await page.goto(U("fr", "/account/login/")); await fillLogin(page, "pw@test.local"); await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]);
    ok(path_(page) === "/fr/account/workspace/", "العودة بالبريد وكلمة المرور (بالفرنسية) ⇒ مساحة عملي بلغتها");
    await page.reload(); await page.waitForSelector(".hub-plat"); ok(path_(page) === "/fr/account/workspace/" && await page.$("[data-who]") !== null, "إعادة التحميل تُبقي الجلسة");
    await page.goto(U("fr", "/account/login/")); await page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }); ok(true, "صفحة الدخول مع جلسة قائمة ⇒ مساحة عملي مباشرة");
    ok(errs.length === 0, "لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }

  /* ───── 7) متجر واحد · 8) عدة متاجر ───── */
  T(7);
  {
    await mock("/__mock/reset"); await seed("one@test.local", [MANY[0]]);
    const { ctx, page, errs } = await newPage(PHONE); await signIn(page, "one@test.local");
    await page.goto(U("en", "/account/sites/")); await page.waitForSelector(".ws-card"); await page.waitForFunction(() => document.querySelector("#ws-list").getAttribute("aria-busy") === "false");
    ok(await page.$$eval(".ws-card", (c) => c.length) === 1 && (await page.innerText("#ws-list")).includes("ALYSSUM") && await page.$("[data-create]") !== null, "متجر واحد: بطاقة واحدة + زر إنشاء متجر إضافي ظاهر");
    await shot(page, "sites-one-en-phone");
    ok(errs.length === 0, "لا أخطاء JS", errs.join("|"));
    await ctx.close();
  }
  T(8);
  for (const lang of ["en", "ar"]) {
    await mock("/__mock/reset"); await seed("many@test.local", MANY);
    const { ctx, page, errs } = await newPage(PHONE); await signIn(page, "many@test.local");
    await page.goto(U(lang, "/account/sites/")); await page.waitForSelector(".ws-card"); await page.waitForFunction(() => document.querySelector("#ws-list").getAttribute("aria-busy") === "false");
    ok(await page.$$eval(".ws-card", (c) => c.length) === MANY.length && await page.$eval("[data-find]", (e) => !e.hidden) && await page.$("[data-create]") !== null, `[${lang}] عدة متاجر: ${MANY.length} بطاقات + بحث/فرز + إنشاء متجر إضافي`);
    ok(await page.$$eval(".ws-card button.btn.primary", (b) => b.length) === 1, `[${lang}] زر «الدخول إلى لوحة المتجر» للمتجر الجاهز فقط`);
    await shot(page, `sites-many-${lang}-phone`);
    if (lang === "en") { const d = await ctx.newPage(); await d.setViewportSize({ width: 1280, height: 900 }); await d.goto(U("en", "/account/sites/")); await d.waitForSelector(".ws-card"); await d.waitForTimeout(400); await shot(d, "sites-many-en-desktop"); await d.close(); }
    ok(errs.length === 0, `[${lang}] لا أخطاء JS`, errs.join("|"));
    await ctx.close();
  }

  /* ───── 10) returnTo: وجهات صحيحة، رفض كل ما هو خارجي/مخادع، البقاء عبر register ← verify، والمدير ───── */
  T(10);
  {
    await mock("/__mock/reset"); await seed("rt@test.local", []); await seed("admin@test.local", []);
    for (const [key, re] of [["sites", /\/account\/sites\/$/], ["account", /\/account\/account\/$/], ["ecommerce", /\/ecommerce\/$/], ["workspace", /\/account\/workspace\/$/]]) {
      const { ctx, page } = await newPage(PHONE);
      await page.goto(U("en", "/account/login/?returnTo=" + key)); await fillLogin(page, "rt@test.local");
      await Promise.all([page.waitForURL(re, { timeout: 8000 }), page.click("button[type=submit]")]);
      ok(re.test(path_(page)), `returnTo=${key} ⇒ الوجهة الصحيحة بعد الدخول`, page.url());
      ok(await page.evaluate(() => !sessionStorage.getItem("sabyor_rt") && !localStorage.getItem("sabyor_rt")), `returnTo=${key} يُستهلك مرة واحدة (لا يبقى محفوظاً)`);
      await ctx.close();
    }
    const EVIL = ["//evil.example/x", "https://evil.example/x", "http://evil.example", "javascript:alert(1)", "/\\evil.example", "%2f%2fevil.example", "..%2f..%2fadmin", "sites/../../x", "SITES", "sites%00", "sites%0d%0aX:1", "data:text/html,<b>x</b>", "evil.example", "/account/sites/", "workspace%20", "https:%2f%2fevil.example", " sites", "sites\\"];
    let bad = [];
    for (const v of EVIL) {
      const { ctx, page, errs: ee } = await newPage(PHONE); const seen = []; page.on("request", (r) => { try { if (/^evil\.(example|com)$/.test(new URL(r.url()).hostname)) seen.push(r.url()); } catch (e) { /* لا شيء */ } });
      await page.goto(U("en", "/account/login/?returnTo=" + encodeURI(v).replace(/#/g, "%23")));
      try { await page.waitForSelector("#app form", { timeout: 6000 }); } catch (e) { bad.push(v + " → صفحة الدخول لم تُرسم: " + page.url() + " " + ee.join("|")); await ctx.close(); continue; }
      await fillLogin(page, "rt@test.local"); await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]).catch(() => {});
      const here = new URL(page.url());
      if (here.origin !== BASE || seen.length || !/\/account\/workspace\/$/.test(here.pathname)) bad.push(v + " → " + page.url());
      await ctx.close();
    }
    ok(bad.length === 0, `returnTo خارجي/مخادع (${EVIL.length} قيمة: //، http(s)، javascript:، data:، \\، ترميز مزدوج، .. ، حالة أحرف، NUL/CRLF) يُهمَل كلياً ⇒ الوجهة الافتراضية ولا تنقّل خارج الأصل`, bad.join(" | "));
    { /* وجهة قديمة (> 30 دقيقة) لا تُحترم */
      const { ctx, page } = await newPage(PHONE); await page.goto(U("en", "/account/login/?x=1"));
      await page.evaluate(() => { sessionStorage.setItem("sabyor_rt", JSON.stringify({ k: "sites", t: Math.floor(Date.now() / 1000) - 4000 })); });
      await page.goto(U("en", "/account/login/")); await fillLogin(page, "rt@test.local"); await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
      ok(path_(page) === "/account/workspace/", "وجهة محفوظة منتهية (> 30 دقيقة) تُهمَل"); await ctx.close();
    }
    { /* register ← رمز البريد ⇒ تصمد الوجهة */
      for (const lang of ["en", "ar"]) {
        const { ctx, page } = await newPage(PHONE); const email = "rtsignup-" + lang + "@test.local";
        await page.goto(U(lang, "/ecommerce/")); await Promise.all([page.waitForURL(/account\/login\/\?returnTo=sites$/), page.locator(".ecom-hero [data-gate]").first().click()]);
        await Promise.all([page.waitForURL(/account\/register\//), page.click('a[href*="register"]')]);
        ok(new URL(page.url()).searchParams.get("returnTo") === "sites", `[${lang}] رابط «إنشاء حساب» يحمل returnTo=sites`, page.url());
        await fillReg(page, email, PW); await page.click("button[type=submit]"); await page.waitForSelector("input[name=code]");
        await page.fill("input[name=code]", (await mock("/__mock/otp?email=" + encodeURIComponent(email))).code);
        await Promise.all([page.waitForURL(/account\/login\/$/, { timeout: 8000 }), page.click("button[type=submit]")]); await page.waitForSelector("#app form");
        ok(await page.isVisible("[data-confirmed-note]"), `[${lang}] تأكيد البريد ⇒ العودة إلى صفحة الدخول برسالة نجاح`);
        await page.fill("input[name=email]", email); await page.fill("input[name=password]", PW);
        await Promise.all([page.waitForURL(/account\/sites\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
        ok(path_(page).endsWith("/account/sites/"), `[${lang}] المنصة ← تسجيل ← رمز البريد ← الدخول ⇒ «مواقعي» (الوجهة صمدت عبر الخطوات)`, page.url());
        await ctx.close();
      }
    }
    { /* المدير/الموظف: لوحة مباشرة بلا returnTo، ويُحترم returnTo الصريح */
      let c = await newPage(PHONE); await c.page.goto(U("en", "/account/login/")); await fillLogin(c.page, "admin@test.local"); await Promise.all([c.page.waitForURL(/admin\.html$/, { timeout: 8000 }), c.page.click("button[type=submit]")]);
      ok(path_(c.page) === "/admin.html", "المدير بلا returnTo ⇒ /admin.html مباشرة (كما قرّر المالك)"); await c.ctx.close();
      c = await newPage(PHONE); await c.page.goto(U("en", "/account/login/?returnTo=sites")); await fillLogin(c.page, "admin@test.local"); await Promise.all([c.page.waitForURL(/account\/sites\/$/, { timeout: 8000 }), c.page.click("button[type=submit]")]);
      ok(path_(c.page) === "/account/sites/", "المدير مع returnTo صريح ⇒ يُحترم (مواقعي)"); await c.ctx.close();
    }
  }

  /* ───── X) فاتح/داكن · هاتف/حاسوب · خط ≥ 12.5px · تمرير أفقي · أخطاء الكونسول، للصفحات الجديدة ───── */
  T("X");
  {
    await mock("/__mock/reset"); await seed("x@test.local", MANY);
    for (const [lang, scheme] of [["ar", "dark"], ["en", "light"], ["fr", "dark"], ["ar", "light"]]) {
      const { ctx, page, errs } = await newPage(PHONE, scheme); await signIn(page, "x@test.local");
      for (const [name, p] of [["workspace", "/account/workspace/"], ["sites", "/account/sites/"], ["login", "/account/login/?x=1"], ["ecommerce", "/ecommerce/"]]) {
        if (name === "login") { await page.evaluate(() => { localStorage.removeItem("sabyor_session"); sessionStorage.clear(); }); }
        await page.goto(U(lang, p)); if (name === "workspace") await page.waitForSelector(".hub-plat"); if (name === "sites") await page.waitForSelector(".ws-card"); if (name === "login") await page.waitForSelector("#app form");
        ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `[${lang}/${scheme}] ${name}: لا تمرير أفقي على الهاتف`);
        if (name !== "ecommerce") { const sf = await page.evaluate(SMALL_FONT_FN); ok(sf.length === 0, `[${lang}/${scheme}] ${name}: لا خط < 12.5px على الهاتف`, sf.slice(0, 4).join("|")); }
        if (name === "workspace") await shot(page, `workspace-${lang}-${scheme}-phone`);
        if (name === "ecommerce" && lang === "ar") await shot(page, `ecommerce-ar-${scheme}-phone`, true);
      }
      ok(errs.length === 0, `[${lang}/${scheme}] لا أخطاء JS`, errs.join("|"));
      await ctx.close();
    }
    for (const [lang, scheme] of [["en", "dark"], ["ar", "dark"], ["en", "light"]]) {
      const { ctx, page, errs } = await newPage(DESK, scheme); await signIn(page, "x@test.local");
      await page.goto(U(lang, "/account/workspace/")); await page.waitForSelector(".hub-plat");
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `[${lang}/${scheme}] مساحة عملي: لا تمرير أفقي على الحاسوب`);
      ok(await page.$$eval(".hub-card", (c) => new Set(c.map((x) => Math.round(x.getBoundingClientRect().top))).size) === 1, `[${lang}/${scheme}] الحاسوب: بطاقات المجموعات الثلاث في صف واحد`);
      await shot(page, `workspace-${lang}-${scheme}-desktop`);
      if (lang === "ar" && scheme === "dark") { await page.goto(U("ar", "/ecommerce/")); await shot(page, "ecommerce-ar-dark-desktop", true); }
      ok(errs.length === 0, `[${lang}/${scheme}] لا أخطاء JS`, errs.join("|"));
      await ctx.close();
    }
  }

  /* ───── 11) الإعداد الافتراضي: التسجيل محجوب فعلياً وGoogle ظاهر ومعطَّل وApple مخفي (بناء بلا SABYOR_SIGNUP_OPEN ولا SABYOR_SOCIAL) ───── */
  T(11);
  {
    const API2 = 8903, WEB2 = 8904, BASE2 = "http://127.0.0.1:" + WEB2, MOCK2 = "http://127.0.0.1:" + API2;
    const U2 = (lang, p) => BASE2 + (lang === "en" ? "" : "/" + lang) + p;
    const OUT2 = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-ia-closed-"));
    const env2 = Object.assign({}, process.env, { SABYOR_ACCOUNT: "1", SABYOR_API_URL: MOCK2 }); delete env2.SABYOR_SOCIAL; delete env2.SABYOR_SIGNUP_OPEN;
    cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT2], { cwd: ROOT, env: env2, stdio: "pipe" });
    for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT2, d), { recursive: true });
    fs.writeFileSync(path.join(OUT2, "admin.html"), "<!doctype html><title>panel</title><p>panel stub</p>");
    const srv2 = await start({ apiPort: API2, webPort: WEB2, root: OUT2 });
    const m2 = (p) => fetch(MOCK2 + p).then((r) => r.json());
    const CLOSED = { en: "New accounts are opening soon", fr: "L'ouverture des comptes approche", ar: "فتح الحسابات الجديدة قريباً" };
    const NOTE = { en: "Sign in to create and manage your store.", fr: "Connectez-vous pour créer et gérer votre boutique.", ar: "سجّل الدخول لإنشاء متجرك وإدارته." };
    const BAD = /\/auth\/v1\/(signup|otp|resend|authorize)/;
    for (const lang of ["en", "fr", "ar"]) {
      await m2("/__mock/reset"); await fetch(MOCK2 + "/__mock/seed?email=" + encodeURIComponent("old-" + lang + "@test.local") + "&data=" + encodeURIComponent("[]"));
      /* HTML الخام: لا أزرار اجتماعية ولا روابط «إنشاء حساب» ولا قوالب تسجيل */
      for (const p of ["/", "/ecommerce/", "/account/login/", "/account/register/", "/account/workspace/", "/account/sites/", "/account/account/"]) {
        const html = await (await fetch(U2(lang, p))).text();
        const prov = (html.match(/data-provider="([a-z]+)"/g) || []).join(","); ok((p === "/account/login/" ? prov === 'data-provider="google"' : prov === "") && !/apple/i.test(prov) && (p === "/account/register/" || !/href="[^"]*account\/register\/?[^"]*"/.test(html)) && !/id="t-register"|id="t-otp".*name="password2"/.test(html), `[${lang}] ${p}: ${p === "/account/login/" ? "Google وحده في الدخول (لا Apple)" : "بلا أزرار اجتماعية"}، ولا رابط «إنشاء حساب» ولا نموذج تسجيل في HTML`, prov);
      }
      const reg = await (await fetch(U2(lang, "/account/register/"))).text();
      ok(/id="t-register-closed"/.test(reg) && !/name="password2"|type="password"|id="t-otp"/.test(reg) && /content="0"[^>]*>|name="sabyor-signup" content="0"/.test(reg), `[${lang}] صفحة التسجيل: قالب «غير متاح» فقط، لا حقول ولا قالب رمز، وعلم sabyor-signup=0`);
      /* المتصفح: زائر ← منصة التجارة ← «إنشاء متجر» ⇒ الدخول (لا التسجيل) برسالة واضحة */
      const { ctx, page, errs } = await newPage(PHONE); const api = []; ctx.on("request", (r) => { if (r.url().startsWith(MOCK2)) api.push(r.method() + " " + new URL(r.url()).pathname); });
      await page.goto(U2(lang, "/")); await page.evaluate(() => document.querySelectorAll(".rv").forEach((n) => n.classList.add("in")));
      ok(await page.$('a[href*="register"]') === null && await page.$$eval("a[data-gate]", (a) => a.length) >= 1, `[${lang}] الصفحة العامة: لا رابط تسجيل، وأزرار «إنشاء متجر» تقود إلى الدخول`);
      await page.goto(U2(lang, "/ecommerce/"));
      ok(await page.$$eval("[data-gate]", (a) => a.every((x) => /account\/login\/\?returnTo=sites$/.test(x.href))), `[${lang}] صفحة المنصة: كل زر «إنشاء متجر» ⇒ الدخول مع returnTo=sites (لا register)`);
      await Promise.all([page.waitForURL(/account\/login\/\?returnTo=sites$/), page.locator(".ecom-hero [data-gate]").first().click()]); await page.waitForSelector("#app form");
      ok(await page.$eval("[data-sites-note]", (n, want) => !n.hidden && n.textContent.trim() === want, NOTE[lang]), `[${lang}] رسالة الدخول لإنشاء المتجر ظاهرة بنصها: «${NOTE[lang]}»`);
      const gst = await page.evaluate(() => { const b = document.querySelector('[data-provider="google"]'); return { n: document.querySelectorAll("[data-provider]").length, dis: !!(b && b.disabled), aria: b && b.getAttribute("aria-disabled"), apple: !!document.querySelector('[data-provider="apple"]') }; });
      ok(gst.n === 1 && gst.dis && gst.aria === "true" && !gst.apple && await page.$('#app a[href*="register"]') !== null, `[${lang}] الدخول: زر Google ظاهر ومعطَّل (المزوّد غير مفعَّل في المحاكاة)، لا Apple، ورابط «إنشاء حساب» ظاهر`, JSON.stringify(gst));
      /* صفحة التسجيل المباشرة: رسالة فقط */
      await page.goto(U2(lang, "/account/register/?returnTo=sites")); await page.waitForSelector("#app .done");
      const rg = await page.evaluate(() => ({ h1: document.querySelector("#app h1").textContent.trim(), forms: document.querySelectorAll("#app form,#app input,#app textarea").length, link: document.querySelector("#app a.btn") ? document.querySelector("#app a.btn").getAttribute("href") : "" }));
      ok(rg.h1 === CLOSED[lang] && rg.forms === 0 && /login\/\?returnTo=sites$/.test(rg.link), `[${lang}] التسجيل محجوب فعلياً: «${CLOSED[lang]}» بلا نموذج ولا حقول، ورابط الدخول يحمل returnTo`, JSON.stringify(rg));
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1) && (await page.evaluate(SMALL_FONT_FN)).length === 0, `[${lang}] صفحة «غير متاح»: لا تمرير أفقي ولا خط < 12.5px`);
      if (lang !== "fr") await shot(page, `register-closed-${lang}-phone`);
      /* الدخول لحساب قائم يعمل في الإعداد المغلق ⇒ «مواقعي» (الوجهة المحفوظة) */
      await Promise.all([page.waitForURL(/account\/login\/\?returnTo=sites$/), page.click("#app a.btn")]); await fillLogin(page, "old-" + lang + "@test.local");
      await Promise.all([page.waitForURL(/account\/sites\/$/, { timeout: 8000 }), page.click("button[type=submit]")]);
      ok(true, `[${lang}] دخول حساب قائم بالبريد وكلمة المرور ما زال يعمل ⇒ «مواقعي»`);
      /* لا signUp ولا OTP ولا settings ولا authorize أبداً من أي صفحة */
      const bad = api.filter((x) => BAD.test(x)), srvLog = (await m2("/__mock/log")).filter((x) => BAD.test(x));
      ok(bad.length === 0 && srvLog.length === 0, `[${lang}] لم يُرسَل أي signUp/OTP/resend/settings/authorize (رصد الشبكة في المتصفح + سجل الخادم)`, bad.concat(srvLog).join(","));
      ok(api.some((x) => /\/auth\/v1\/token/.test(x)), `[${lang}] (تحقق من فعالية الرصد) طلب الدخول رُصد`);
      ok(errs.length === 0, `[${lang}] لا أخطاء JS`, errs.join("|"));
      await ctx.close();
    }
    srv2.close(); fs.rmSync(OUT2, { recursive: true, force: true });
  }

  /* ───── E) صفحة عرض منصة التجارة: ترتيب الأقسام، اللقطات الحقيقية (تحميل فعلي)، أزرار «إنشاء متجر» المتكررة، أرقام غير مؤكدة، تمرير أفقي، خط ≥ 12.5px ───── */
  T("E");
  {
    const ORDER = ["top", "landing", "order", "builder", "tools", "more", "how", "start"];
    const SHOTS_N = ["landing", "form"];
    for (const lang of ["ar", "fr", "en"]) {
      const { ctx, page, errs } = await newPage(PHONE);
      await page.goto(U(lang, "/ecommerce/")); await page.waitForLoadState("load");
      const ids = await page.$$eval("section[id]", (s) => s.map((x) => x.id).filter(Boolean));
      const idx = ORDER.map((i) => ids.indexOf(i));
      ok(idx.every((v, k) => v >= 0 && (k === 0 || v > idx[k - 1])), `[${lang}] ecommerce: ترتيب الأقسام (بطل ← هبوط ← نموذج الطلب ← محرر ← أدوات ← المزيد ← كيف ← ختام)`, ids.join(","));
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
      await page.evaluate(async () => { for (const i of document.querySelectorAll("main img[src*='ecom-']")) { i.scrollIntoView({ block: "center" }); for (let k = 0; k < 60 && !(i.complete && i.naturalWidth); k++) await new Promise((r) => setTimeout(r, 50)); } window.scrollTo(0, 0); });
      const imgs = await page.$$eval("main img[src*='ecom-']", (a) => a.map((i) => ({ s: i.getAttribute("src"), w: i.getAttribute("width"), h: i.getAttribute("height"), alt: (i.getAttribute("alt") || "").trim(), lz: i.getAttribute("loading") || (i.getAttribute("fetchpriority") === "high" ? "hero" : ""), nw: i.naturalWidth })));
      const SFX = () => (lang === "ar" ? "" : "-fr");   /* لقطات اللغة: عربية للعربية، فرنسية للفرنسية والإنجليزية (لا واجهة إنجليزية) */
      ok(SHOTS_N.every((k) => imgs.some((i) => i.s.replace(/\?v=[0-9a-f]+$/, "").endsWith("ecom-" + k + SFX(k) + ".webp"))), `[${lang}] ecommerce: لقطتا صفحة المتجر (هبوط ونموذج) حاضرتان بملفات لغة الصفحة (${lang === "ar" ? "ar" : "fr"})`, imgs.map((i) => i.s.split("/").pop()).join(","));
      ok(lang === "ar" ? imgs.every((i) => !/-fr\.webp(\?v=[0-9a-f]+)?$/.test(i.s)) : imgs.every((i) => /-fr\.webp(\?v=[0-9a-f]+)?$/.test(i.s)), `[${lang}] ecommerce: ${lang === "ar" ? "الصفحة العربية بلا لقطة فرنسية" : "كل لقطة فرنسية الملف"}`);
      { ok(lang !== "en" || imgs.every((i) => i.alt.endsWith("(the interface is shown in French)")), `[${lang}] ecommerce: alt اللقطات الإنجليزية يذكر أن الواجهة المعروضة فرنسية`); }
      { const fa = (imgs.find((i) => /ecom-form/.test(i.s)) || { alt: "" }).alt; ok(/(العروض|offres|offer)/i.test(fa) && /(1|١|واحدة|piece|pièce)/i.test(fa) && /(للمنزل|domicile|home)/i.test(fa) && /(مكتب|bureau|desk)/i.test(fa) && !/(الثالثة|3e|3rd|troisième)/i.test(fa), `[${lang}] ecommerce: alt لقطة النموذج يصف بطاقتي العرض وخيار التوصيل (منزل/مكتب) بلا «الثالثة مجاناً»`, fa); }
      { const ord = await page.$$eval("#order .epts li", (a) => a.map((x) => x.textContent)).catch(() => []); ok(ord.length >= 3 && !/(الثالثة|troisième|third)/i.test(ord.join(" ")) && /(المنزل|domicile|home)/i.test(ord.join(" ")) && /(مكتب|bureau|desk)/i.test(ord.join(" ")), `[${lang}] ecommerce: بنود قسم نموذج الطلب لا تذكر «الثالثة مجاناً» وتذكر التوصيل للمنزل أو المكتب`, ord.length); }
      ok(imgs.length === 2 && imgs.every((i) => i.nw > 0), `[${lang}] ecommerce: كل صورة تحمّلت فعلاً (naturalWidth>0)`, imgs.filter((i) => !i.nw).map((i) => i.s).join(","));
      ok(imgs.every((i) => +i.w > 0 && +i.h > 0 && i.alt.length > 5 && (i.lz === "lazy" || i.lz === "hero")), `[${lang}] ecommerce: width/height/alt/loading=lazy على كل لقطة`);
      ok(!(await page.$("main picture")) && !(await page.$("main img[src*='ecom-dash'], main img[src*='ecom-orders'], main img[src*='ecom-pages'], main img[src*='ecom-builder'], main img[src*='ecom-studio'], main img[src*='ecom-addons']")), `[${lang}] ecommerce: لا لقطات من لوحة التحكم في الصفحة (قرار صاحب المتجر)`);
      ok(await page.$eval(".ecom-hero .hr img", (i) => /plat-store\.webp(\?v=[0-9a-f]+)?$/.test(i.getAttribute("src")) && i.naturalWidth > 0 && (i.getAttribute("alt") || "").length > 20).catch(() => false), `[${lang}] ecommerce: صورة البطل هي صورة المتجر الإلكتروني (لابتوب وهاتف) بـ alt وصفي`);
      { const tc = await page.$$eval("#tools .tgrid li", (a) => a.map((li) => ({ n: (li.querySelector("b") || {}).textContent || "", d: (li.querySelector("span") || {}).textContent || "" }))), gh = await page.$$eval("#tools .tg h3", (a) => a.map((h) => h.textContent)), pro = await page.$$eval("#tools .pro", (a) => a.length);
        ok(tc.length === 53 && tc.every((x) => x.n.trim().length > 1 && x.d.trim().length > 8) && gh.length === 4 && pro === 23 && /Sabyor Page Builder/.test(tc.map((x) => x.n).join(" ")), `[${lang}] ecommerce: قسم الأدوات يعرض كل الأدوات الـ53 (11 إضافة + 42 أداة) في 4 مجموعات بنبذة لكل أداة و23 شارة PRO`, tc.length + "/" + gh.length + "/" + pro);
        ok(!/[\u0600-\u06FF]/.test(tc.map((x) => x.n + x.d).join(" ")) === (lang !== "ar"), `[${lang}] ecommerce: نصوص الأدوات بلغة الصفحة (لا عربية في fr/en)`); }
      ok(!(await page.$(".enote")) && !(await page.$(".ecom-hero .pl-note, .ecom-hero .hero-note")), `[${lang}] ecommerce: لا بطاقة ملاحظة مؤطّرة في أي قسم (الهبوط/Design/الإضافات) ولا سطر ملاحظة تحت أزرار البطل`);
      ok(await page.$eval(".ecom-hero .cta-row", (e) => !!e.nextElementSibling && e.nextElementSibling.classList.contains("tags")), `[${lang}] ecommerce: الوسوم تلي أزرار البطل مباشرة`);
      const gates = await page.$$eval("main [data-gate]", (a) => a.map((x) => x.id));
      ok(["ecom-create", "ecom-create-mid", "ecom-create-2"].every((g) => gates.includes(g)), `[${lang}] ecommerce: زر «إنشاء متجر» في البطل ومنتصف الصفحة والختام`, gates.join(","));
      const tags = await page.$$eval(".ecom-hero a[href^='#']", (a) => a.map((x) => x.getAttribute("href").slice(1)).filter((h) => h && h !== "how"));
      ok(tags.length >= 4 && (await Promise.all(tags.map((t) => page.$("#" + t)))).every(Boolean), `[${lang}] ecommerce: روابط وسوم البطل تصل إلى أقسام موجودة`, tags.join(","));
      { /* معاينتان حيّتان: نموذج الطلب الحقيقي داخل إطار هاتف (iframe كسول من الأصل نفسه) + زر معاينة القالب (نافذة) */
        const base = new URL(page.url()).origin, reqs = [];
        page.on("request", (r) => reqs.push({ m: r.method(), u: r.url() }));
        const csp = await page.$eval("meta[http-equiv='Content-Security-Policy']", (m) => m.content).catch(() => "");
        ok(/frame-src 'self'/.test(csp) && !/frame-src[^;]*(https?:|\*)/.test(csp), `[${lang}] ecommerce: CSP تسمح بالإطار من الأصل نفسه فقط (frame-src 'self')`, csp);
        const fr = await page.$$eval("iframe", (a) => a.map((f) => ({ s: f.getAttribute("src"), t: (f.title || "").trim(), lz: f.getAttribute("loading"), rp: f.getAttribute("referrerpolicy"), c: f.className })));
        const L2 = lang === "ar" ? "ar" : "fr";
        ok(fr.length === 2 && fr.every((x) => x.c.includes("live-frame") && x.t.length > 8 && x.lz === "lazy" && x.rp === "no-referrer") && new RegExp("^(\\.\\./)+demo/landing-" + L2 + "\\.html$").test(fr[0].s) && new RegExp("^(\\.\\./)+demo/form-" + L2 + "\\.html\\?p=leather-bag&embed=1$").test(fr[1].s), `[${lang}] ecommerce: إطاران كسولان فقط (صفحة الهبوط ثم النموذج) بعنوان title ومن مجلد demo في الأصل نفسه وreferrer=no-referrer`, JSON.stringify(fr));
        await page.$eval("#landing .live", (e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(600);
        await page.$eval("#order .live", (e) => e.scrollIntoView({ block: "center" }));
        let live = false; for (let k = 0; k < 100 && !live; k++) { live = await page.$$eval("[data-live]", (a) => a.length === 2 && a.every((e) => e.classList.contains("is-live"))); if (!live) await page.waitForTimeout(250); }
        const pst = await page.$$eval(".live .live-poster", (a) => a.map((i) => ({ nw: i.naturalWidth, lz: i.getAttribute("loading"), alt: i.alt.length })));
        ok(pst.length === 2 && pst.every((x) => x.nw > 0 && x.lz === "lazy" && x.alt > 20), `[${lang}] ecommerce: لقطة بديلة (poster) لكل معاينة حيّة بـ alt وloading=lazy`, JSON.stringify(pst));
        ok(live, `[${lang}] ecommerce: المعاينتان الحيّتان (صفحة الهبوط والنموذج) تجهزان داخل الإطار (is-live)`);
        const f = page.frames().find((x) => /\/demo\/form-(ar|fr)\.html/.test(x.url()) && x.parentFrame() === page.mainFrame());
        ok(!!f && f.url().startsWith(base + "/demo/"), `[${lang}] ecommerce: إطار المعاينة من الأصل نفسه`, f && f.url());
        { /* نموذج الطلب كاملاً داخل إطار الهاتف (بلا تمرير داخلي) + خانة الموقع تعمل في المعاينة */
          const fit = () => page.$eval("#order .live", (e) => { const s = e.querySelector(".live-s"), d = e.querySelector("iframe").contentDocument; return { s: s.clientHeight, b: Math.ceil(d.body.getBoundingClientRect().height) }; });
          const a0 = await fit();
          ok(a0.b > 900 && Math.abs(a0.s - a0.b) <= 4, `[${lang}] ecommerce: إطار نموذج الطلب بارتفاع النموذج كله (من العروض إلى أزرار الطلب) بلا تمرير داخلي`, JSON.stringify(a0));
          const gp = f && await f.$(".gp-open");
          ok(!!gp, `[${lang}] ecommerce: خانة «الموقع على الخريطة» ضمن نموذج الطلب`);
          if (gp) {
            await gp.click(); await page.waitForTimeout(300);
            await f.click(".gp-map", { position: { x: 120, y: 80 } }); await page.waitForTimeout(700);
            const r = await f.evaluate(() => ({ pin: !document.querySelector(".gp-pin").hidden, st: document.querySelector(".gp-st").textContent.trim().length, rm: !document.querySelector(".gp-rm").hidden })), a1 = await fit();
            ok(r.pin && r.st > 3 && r.rm, `[${lang}] ecommerce: النقر على الخريطة يضع الدبوس ويعرض الحالة وزر الإزالة`, JSON.stringify(r));
            ok(Math.abs(a1.s - a1.b) <= 4 && a1.b > a0.b, `[${lang}] ecommerce: الإطار يكبر مع فتح الخريطة فيبقى النموذج كاملاً`, JSON.stringify([a0, a1]));
            await f.click(".gp-rm"); ok(await f.evaluate(() => document.querySelector(".gp-pin").hidden), `[${lang}] ecommerce: زر الإزالة يرفع الدبوس`);
          } }
        { /* صفحة الهبوط الحقيقية: صفحة مطوّر الصفحات نفسها + نموذج الطلب الحقيقي داخلها، تجربة وإرسال معترَض */
          const lf = page.frames().find((x) => /\/demo\/landing-(ar|fr)\.html/.test(x.url()) && x.parentFrame() === page.mainFrame()), nf = lf && lf.childFrames().find((x) => /\/demo\/form-(ar|fr)\.html/.test(x.url()));
          ok(!!lf && lf.url().startsWith(base + "/demo/") && !!nf, `[${lang}] ecommerce: صفحة الهبوط الحقيقية تُفتح من الأصل نفسه وفي داخلها إطار نموذج الطلب الحقيقي`, String(lf && lf.url()) + "|" + String(nf && nf.url()));
          if (lf) { const h1 = await lf.$eval("h1", (e) => e.textContent.trim()).catch(() => ""), btn = await lf.$$eval(".pb-btn", (a) => a.length).catch(() => 0);
            ok(h1.length > 8 && btn >= 1 && (lang === "ar" ? /طبيعي/.test(h1) : /naturel/i.test(h1)), `[${lang}] ecommerce: صفحة الهبوط بلغة الصفحة: عنوان كبير وزر اطلب الآن`, h1 + "|" + btn); }
          if (nf) {
            const tn2 = async () => +(await nf.$eval("#btn-total", (e) => e.textContent)).replace(/\D/g, "");
            const n2 = await nf.$$eval("#offers .offer", (a) => a.length), t0 = await tn2();
            await nf.fill("#name", "Sara Mansouri"); await nf.fill("#phone", "0550123456"); await nf.selectOption("#wilaya", "25"); await page.waitForTimeout(900); await nf.selectOption("#commune", { index: 4 }); await page.waitForTimeout(800);
            await nf.locator("button:has(#btn-total)").first().click();
            let sub2 = false; try { await nf.waitForFunction(() => window.__DEMO && window.__DEMO.submitted, null, { timeout: 8000 }); sub2 = true; } catch (e) { }
            ok(n2 === 2 && t0 === 1800 && sub2, `[${lang}] ecommerce: نموذج الطلب داخل صفحة الهبوط حقيقي: عرضان والمجموع 1 800 وإرسال معترَض (لا يُرسَل طلب)`, JSON.stringify({ n2, t0, sub2 }));
          }
        }
        if (f) {
          const tn = async () => +(await f.$eval("#btn-total", (e) => e.textContent)).replace(/\D/g, "");
          const n = await f.$$eval("#offers .offer", (a) => a.length), t1 = await tn();
          await f.fill("#name", "Sara Mansouri"); await f.fill("#phone", "0550123456");
          await f.selectOption("#wilaya", "25"); await page.waitForTimeout(900); await f.selectOption("#commune", { index: 4 }); await page.waitForTimeout(800);
          await f.locator("#offers .offer").nth(1).click(); await page.waitForTimeout(900);
          const dt = f.locator(".dtype:visible > *");
          await dt.nth(0).click(); await page.waitForTimeout(900); const home = await tn(), feeH = await f.$eval("#fee", (e) => +e.textContent.replace(/\D/g, ""));
          await dt.nth(1).click(); await page.waitForTimeout(900); const desk = await tn(), feeD = await f.$eval("#fee", (e) => +e.textContent.replace(/\D/g, ""));
          ok(n === 2 && t1 === 6800 && home === 13090 && desk === 12840 && feeH === 850 && feeD === 600, `[${lang}] ecommerce: النموذج الحيّ: عرضان، والمجموع يتغيّر بالعرض والتوصيل (منزل 13 090 بتوصيل 850، مكتب 12 840 بتوصيل 600)`, JSON.stringify({ n, t1, home, desk, feeH, feeD }));
          await dt.nth(0).click(); await page.waitForTimeout(500);
          await f.locator("button:has(#btn-total)").first().click();
          let sub = false; try { await f.waitForFunction(() => window.__DEMO && window.__DEMO.submitted, null, { timeout: 8000 }); sub = true; } catch (e) { }
          const pill = sub ? await f.$eval("#demo-pill", (e) => e.textContent) : "";
          const blk = sub ? await f.evaluate(() => window.__DEMO.blocked.filter((x) => /^POST .*r=order/.test(x)).length) : 0;
          ok(sub && /(لم يُرسَل|aucune commande)/.test(pill) && blk === 1, `[${lang}] ecommerce: الإرسال يُعترَض ويظهر شريط «معاينة تجريبية: لم يُرسَل أي طلب» (طلب الإرسال استُبدل برد وهمي)`, pill + "|" + blk);
          const cross = reqs.filter((r) => !r.u.startsWith(base) && !r.u.startsWith("data:")), nong = reqs.filter((r) => r.m !== "GET" && !r.u.startsWith("data:"));
          ok(cross.length === 0 && nong.length === 0, `[${lang}] ecommerce: كل الطلبات الشبكية (الصفحة والإطار والإرسال) من الأصل نفسه وGET فقط؛ لا شيء خرج`, cross.concat(nong).map((r) => r.m + " " + r.u).slice(0, 3).join(" | "));
        }
        const pb = await page.$eval("#ecom-preview-tpl", (a) => ({ h: a.getAttribute("href"), t: a.target, r: a.rel, d: a.getAttribute("data-title") }));
        ok(new RegExp("^(\\.\\./)+demo/tpl-" + (lang === "ar" ? "ar" : "fr") + "\\.html$").test(pb.h) && pb.t === "_blank" && /noopener/.test(pb.r) && pb.d.length > 3, `[${lang}] ecommerce: زر معاينة القالب رابط حقيقي إلى demo/tpl (يعمل بلا JS في تبويب)`, JSON.stringify(pb));
        await page.$eval("#ecom-preview-tpl", (e) => e.scrollIntoView({ block: "center" })); await page.click("#ecom-preview-tpl");
        await page.waitForSelector("dialog.demo-dlg[open]", { timeout: 5000 }).catch(() => { });
        const dopen = await page.$eval("dialog.demo-dlg", (d) => d.open).catch(() => false);
        let tf = null; for (let k = 0; k < 40 && !tf; k++) { tf = page.frames().find((x) => /\/demo\/tpl-(ar|fr)\.html/.test(x.url())); if (!tf) await page.waitForTimeout(250); }
        let tok = false; if (tf) { try { await tf.waitForSelector("img", { state: "attached", timeout: 8000 }); await page.waitForTimeout(2500); tok = await tf.evaluate(() => window.__DEMO && document.title.length > 3 && [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.top < innerHeight * 1.5 && r.bottom > 0 && r.width > 0 && i.complete && !i.naturalWidth; }).length === 0 && document.images.length > 2); } catch (e) { } }
        ok(dopen && !!tf && tf.url().startsWith(base + "/demo/") && tok, `[${lang}] ecommerce: زر المعاينة يفتح نافذة بالقالب الحقيقي حيّاً (صوره تحمّلت) من الأصل نفسه`, String(tf && tf.url()));
        const ftitle = await page.$eval("dialog.demo-dlg .demo-frame", (i) => i.title.length).catch(() => 0);
        await page.keyboard.press("Escape"); await page.waitForTimeout(400);
        ok(ftitle > 8 && !(await page.$eval("dialog.demo-dlg", (d) => d.open)) && (await page.evaluate(() => document.activeElement && document.activeElement.id)) === "ecom-preview-tpl", `[${lang}] ecommerce: نافذة المعاينة بعنوان للإطار، تُغلق بـ Esc وتعيد التركيز إلى الزر`);
        { const lbt = await page.$eval("#ecom-preview-landing", (a) => ({ h: a.getAttribute("href"), t: a.target, r: a.rel, d: a.getAttribute("data-title") })), tpt = await page.$eval("#ecom-preview-tpl", (a) => a.getAttribute("data-title"));
          ok(new RegExp("^(\\.\\./)+demo/landing-" + (lang === "ar" ? "ar" : "fr") + "\\.html$").test(lbt.h) && lbt.t === "_blank" && /noopener/.test(lbt.r) && lbt.d.length > 3 && lbt.d !== tpt, `[${lang}] ecommerce: زر «صفحة هبوط حقيقية» رابط حقيقي إلى demo/landing بعنوان مختلف عن زر القالب`, JSON.stringify(lbt));
          await page.$eval("#ecom-preview-landing", (e) => e.scrollIntoView({ block: "center" })); await page.click("#ecom-preview-landing");
          await page.waitForSelector("dialog.demo-dlg[open]", { timeout: 5000 }).catch(() => { });
          const dt2 = await page.$eval("dialog.demo-dlg .demo-bar strong", (e) => e.textContent).catch(() => ""), dsrc = await page.$eval("dialog.demo-dlg .demo-frame", (e) => e.getAttribute("src")).catch(() => "");
          ok(dt2 === lbt.d && /demo\/landing-(ar|fr)\.html$/.test(dsrc), `[${lang}] ecommerce: نافذة المعاينة تأخذ عنوان وصفحة الزر الذي فُتح منه (هبوط لا قالب)`, dt2 + "|" + dsrc);
          await page.keyboard.press("Escape"); await page.waitForTimeout(400);
          ok((await page.evaluate(() => document.activeElement && document.activeElement.id)) === "ecom-preview-landing", `[${lang}] ecommerce: بعد إغلاق نافذة صفحة الهبوط يعود التركيز إلى زرها`); }
        const cross2 = reqs.filter((r) => !r.u.startsWith(base) && !r.u.startsWith("data:"));
        ok(cross2.length === 0, `[${lang}] ecommerce: معاينة القالب أيضاً بلا أي طلب خارج الأصل`, cross2.slice(0, 3).map((r) => r.u).join(" | "));
      }
      const txt = await page.evaluate(() => document.body.innerText + " " + [...document.images].map((i) => i.alt).join(" ") + " " + document.querySelector("meta[name=description]").content);
      ok(!/(?<![0-9])44(?![0-9])/.test(txt) && !/٤٤/.test(txt), `[${lang}] ecommerce: لا ذكر للرقم 44`);
      ok(!/github|supabase|php|openai|gemini|photoroom|anthropic|alyssumdz|أليسوم|عسل|honey/i.test(txt.replace(/Alyssum API/g, "")), `[${lang}] ecommerce: لا مصطلحات تقنية/مزوّدين ولا أثر لهوية أليسوم في النص`);
      const sf = await page.evaluate(SMALL_FONT_FN); ok(sf.length === 0, `[${lang}] ecommerce: لا خط < 12.5px على الهاتف`, sf.slice(0, 4).join("|"));
      ok(errs.length === 0, `[${lang}] ecommerce: لا أخطاء JS`, errs.join("|"));
      await ctx.close();
    }
    { const pth = require("path"), crypto = require("crypto"), outd = pth.join(__dirname, "..", "..", "lp", "saber-digital-pro");
      const bad = [], seen = new Set();
      for (const rel of ["ar/index.html", "fr/index.html", "index.html", "ar/ecommerce/index.html", "fr/ecommerce/index.html", "ecommerce/index.html"]) {
        const f = pth.join(outd, rel); if (!fs.existsSync(f)) continue;
        for (const m of fs.readFileSync(f, "utf8").matchAll(/assets\/img\/([A-Za-z0-9_.-]+\.(?:webp|avif|png|jpe?g|svg))(\?v=([0-9a-f]{8}))?|(?<![\/\w-])img\/([A-Za-z0-9_.-]+\.(?:webp|avif|png|jpe?g|svg))(\?v=([0-9a-f]{8}))?/g)) {
          const name = m[1] || m[4], v = m[3] || m[6], file = pth.join(outd, "assets", "img", name); if (!fs.existsSync(file) || seen.has(rel + name)) continue; seen.add(rel + name);
          if (v !== crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex").slice(0, 8)) bad.push(rel + ":" + name);
        } }
      ok(seen.size > 40 && !bad.length, "روابط الصور المحلية تحمل بصمة محتوى تطابق الملف (استبدال صورة بالاسم نفسه لا يبقى قديماً في كاش الزائر)", seen.size + " صورة، مخالفات: " + bad.slice(0, 4).join(",")); }
    for (const pg of ["form-ar", "form-fr", "tpl-ar", "tpl-fr", "landing-ar", "landing-fr"]) {
      const r = await fetch(BASE + "/demo/" + pg + ".html"), h = await r.text();
      ok(r.ok && /Content-Security-Policy" content="default-src 'none'[^"]*connect-src 'self' data:[^"]*frame-src '(?:none|self)'[^"]*form-action 'none'/.test(h) && (!/^landing/.test(pg) || /frame-src 'self'/.test(h)) && /noindex/.test(h) && /<script src="shim\.js">/.test(h), `demo/${pg}: CSP صارمة (بلا اتصال خارجي ولا إطار ولا إرسال نماذج) + noindex + shim قبل أي سكربت`);
      ok(!(/^landing/.test(pg) ? /supabase\.co|googleapis|gstatic|https?:\/\/wa\.me|213550000000|https?:\/\/(?:www\.)?alyssumdz/i : /alyssum|أليسوم|supabase\.co|googleapis|gstatic|https?:\/\/wa\.me|213550000000/i).test(h), `demo/${pg}: ${/^landing/.test(pg) ? "بلا خدمة خارجية ولا رقم تواصل ولا رابط لنطاق أليسوم (العلامة نفسها مقصودة)" : "بلا أثر لأليسوم ولا خدمة خارجية ولا رقم تواصل"}`);
    }
    { const pth = require("path"), root = pth.join(__dirname, "demo"), all = []; (function w(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = pth.join(d, e.name); e.isDirectory() ? w(p) : all.push(p); } })(root);
      const tot = all.reduce((a, f) => a + fs.statSync(f).size, 0), txt = all.filter((f) => /\.(js|json|html|css)$/.test(f) && !/landing-(ar|fr)\.html$|site-i18n-fr\.json$/.test(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
      ok(tot < 6 * 1024 * 1024, `demo: الحجم الكلي لمجلد المعاينات (${all.length} ملفاً) < 6MB`, Math.round(tot / 1024) + "KB");
      ok(!/alyssum|أليسوم|supabase\.co|googleapis|gstatic|213550000000/i.test(txt) && all.every((f) => !/alyssum/i.test(pth.basename(f))), "demo: لا أثر لأليسوم ولا لخدمة خارجية ولا رقم تواصل في أي ملف"); }
    { const pth = require("path"), dir = pth.join(__dirname, "img", "ecom"), files = fs.readdirSync(dir).filter((f) => f.endsWith(".webp")), tot = files.reduce((a, f) => a + fs.statSync(pth.join(dir, f)).size, 0);
      ok(tot < 2 * 1024 * 1024, `ecommerce: الحجم الكلي لصور اللقطات (${files.length} ملفاً) < 2MB`, Math.round(tot / 1024) + "KB");
      ok(files.every((f) => fs.statSync(pth.join(dir, f)).size < 100 * 1024), "ecommerce: كل لقطة < 100KB", files.filter((f) => fs.statSync(pth.join(dir, f)).size >= 100 * 1024).join(",")); }
    for (const w of [320, 360, 390, 768, 1280]) {
      for (const lang of ["ar", "fr", "en"]) {
        const { ctx, page } = await newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
        await page.goto(U(lang, "/ecommerce/")); await page.waitForLoadState("load");
        ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `[${lang}] ecommerce @${w}px: لا تمرير أفقي`);
        await ctx.close();
      }
    }
    for (const w of [768, 1280]) {
      for (const lang of ["ar", "fr", "en"]) {
        const { ctx, page } = await newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
        await page.goto(U(lang, "/ecommerce/")); await page.waitForLoadState("load"); await page.waitForTimeout(300);
        await page.addStyleTag({ content: ".rv{transform:none!important;opacity:1!important;transition:none!important}" }); /* قياس التخطيط بلا إزاحة حركة الظهور */
        await page.evaluate(() => window.scrollTo(0, 0));
        const g = await page.evaluate(() => {
          const r = (e) => e.getBoundingClientRect(); const endHero = Math.max(r(document.querySelector(".ecom-hero .hl")).bottom, r(document.querySelector(".ecom-hero .hr")).bottom);
          const ids = ["landing", "order", "builder", "tools", "more", "how", "start"];
          const wrapEnd = (id) => { const k = document.querySelector("#" + id + " > .wrap").lastElementChild; return r(k).bottom; };
          const wrapTop = (id) => r(document.querySelector("#" + id + " > .wrap").firstElementChild).top;
          return { hero: wrapTop("landing") - endHero, secs: ids.slice(1).map((id, k) => wrapTop(id) - wrapEnd(ids[k])) };
        });
        ok(g.hero <= 96, `[${lang}] ecommerce @${w}px: الفراغ بين البطل وبداية صفحات الهبوط ≤ 96px`, Math.round(g.hero) + "px");
        ok(g.secs.every((x) => x <= 135), `[${lang}] ecommerce @${w}px: الفراغ بين الأقسام ≤ 135px`, g.secs.map(Math.round).join(","));
        await page.evaluate(async () => { for (const i of document.querySelectorAll("main img[src*='ecom-']")) { i.scrollIntoView({ block: "center" }); for (let k = 0; k < 60 && !(i.complete && i.naturalWidth); k++) await new Promise((r) => setTimeout(r, 50)); } });
        { const ar = await page.$$eval("main img[src*='ecom-'], .ecom-hero .hr img", (a) => a.map((i) => ({ s: i.getAttribute("src").split("/").pop(), nw: i.naturalWidth, d: Math.abs(i.naturalWidth / i.naturalHeight - i.getAttribute("width") / i.getAttribute("height")) })));
          ok(ar.length === 3 && ar.every((x) => x.nw > 0 && x.d < 0.012), `[${lang}] ecommerce @${w}px: نسبة أبعاد كل صورة (البطل ولقطتا الهاتف) تطابق width/height وتُحمَّل فعلاً`, ar.map((x) => x.s + ":" + x.d.toFixed(3)).join(",")); }
        await ctx.close();
      }
    }
    for (const w of [320, 390, 768, 1280]) {
      for (const lang of ["ar", "fr", "en"]) {
        const { ctx, page } = await newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
        await page.goto(U(lang, "/ecommerce/")); await page.waitForLoadState("load"); await page.waitForTimeout(300);
        await page.addStyleTag({ content: ".rv{transform:none!important;opacity:1!important;transition:none!important}" });
        const m = await page.evaluate(() => {
          const R = (e) => e.getBoundingClientRect(), vw = window.innerWidth, hi = R(document.querySelector(".ecom-hero .hr img")), ph = [...document.querySelectorAll(".ph.live")].map((e) => R(e));
          const cards = [...document.querySelectorAll("#tools .tgrid li")].map(R), tw = document.querySelector("#tools .tgrid") && R(document.querySelector("#tools .tgrid")).width;
          return { heroW: hi.width, heroIn: hi.left >= -1 && hi.right <= vw + 1, phN: ph.length, phW: ph.map((r) => Math.round(r.width)), phIn: ph.every((r) => r.left >= -1 && r.right <= vw + 1), cardsIn: cards.every((r) => r.left >= -1 && r.right <= vw + 1), cardH: Math.min(...cards.map((r) => r.height)), cols: cards.length ? new Set(cards.map((r) => Math.round(r.left))).size : 0 };
        });
        ok(m.heroIn && m.heroW >= Math.min(260, w - 40), `[${lang}] ecommerce @${w}px: صورة البطل داخل الشاشة وبعرض مقروء`, Math.round(m.heroW) + " in=" + m.heroIn);
        ok(m.phN === 2 && m.phIn && m.phW.every((x) => x >= 250 && x <= 345), `[${lang}] ecommerce @${w}px: هاتفا المعاينة الحيّة (الهبوط والنموذج) داخل الشاشة وبعرض 250–345`, m.phW.join(","));
        ok(m.cardsIn && m.cardH >= 56 && (w <= 560 ? m.cols === 1 : m.cols >= 2), `[${lang}] ecommerce @${w}px: بطاقات الأدوات داخل الشاشة (عمود واحد على الهاتف الضيق، أعمدة أكثر على الأعرض)`, m.cols + " cols, minH " + Math.round(m.cardH));
        await ctx.close();
      }
    }
    { const { ctx, page } = await newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }); await page.goto(U("en", "/ecommerce/")); await page.waitForTimeout(400);
      ok(await page.$$eval("main .rv", (a) => a.every((x) => getComputedStyle(x).opacity === "1")), "[en] ecommerce: مع prefers-reduced-motion كل العناصر ظاهرة"); await ctx.close(); }
  }

  await br.close(); srv.close(); fs.rmSync(OUT, { recursive: true, force: true });
  const fail = rows.filter((r) => !r.pass), by = {};
  rows.forEach((r) => { by[r.t] = by[r.t] || { pass: 0, fail: 0 }; by[r.t][r.pass ? "pass" : "fail"]++; });
  if (RESULTS) fs.writeFileSync(RESULTS, JSON.stringify({ summary: by, rows }, null, 1));
  console.log("\nSabyor IA (على محاكاة): " + Object.keys(by).map((k) => `#${k}: ${by[k].pass}/${by[k].pass + by[k].fail}`).join("  ") + `\nPASS=${rows.length - fail.length} FAIL=${fail.length}`);
  if (fail.length) { console.log(fail.map((r) => `[${r.t}] ${r.name} — ${r.extra}`).join("\n")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
