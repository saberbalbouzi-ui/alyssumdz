#!/usr/bin/env node
/* اختبار صفحات حساب Sabyor في متصفح حقيقي (Playwright) — على **محاكاة** لخدمة الحساب (mock-auth-server.js)، لا على الخدمة الحية.
   يبني الموقع بعلم SABYOR_ACCOUNT=1 إلى مجلد مؤقت، يشغّل المحاكاة، ثم يفحص 3 لغات × (هاتف + حاسوب).
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/test-account.js [مجلد_لقطات] */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { start } = require("./mock-auth-server.js");

const ROOT = path.resolve(__dirname, "../..");
const API = 8896, WEB = 8895, BASE = "http://127.0.0.1:" + WEB, MOCK = "http://127.0.0.1:" + API;
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-acct-"));
let pass = 0, fail = 0; const failures = [];
function ok(c, name, extra) { if (c) { pass++; } else { fail++; failures.push(name + (extra ? " — " + extra : "")); console.log("  ✗ " + name + (extra ? " — " + extra : "")); } }
const ARABIC = /[؀-ۿ]/;
const P = (lang, page) => BASE + (lang === "en" ? "" : "/" + lang) + "/account/" + page + "/";
const HOME = (lang) => BASE + (lang === "en" ? "" : "/" + lang) + "/";
const mock = (p) => fetch(MOCK + p).then((r) => r.json());
/* نصوص المرجع بكل لغة (حرفية، لا تُقرأ من account.json كي يكشف الاختبار أي انحراف عن المرجع) */
const EXP = {
  en: { h1: "Create your account", lead: "Your store is reviewed with our team before it opens.", google: "Continue with Google", soon: "Not available yet", orWith: "Or continue with", or: "or", name: "Name", phone: "Phone", shop: "Store name", email: "Email address", wilaya: "Wilaya", wilayaPh: "Choose a wilaya", commune: "Commune", communePh: "Choose a commune", cHint: "Choose a wilaya first.", pw: "Password", pHint: "At least 8 characters.", submit: "Sign up", have: "Already have an account?", link: "Sign in" },
  fr: { h1: "Créez votre compte", lead: "Votre boutique est vérifiée avant son ouverture.", google: "Continuer avec Google", soon: "Pas encore disponible", orWith: "Ou continuer avec", or: "ou", name: "Nom", phone: "Téléphone", shop: "Nom de la boutique", email: "Adresse e-mail", wilaya: "Wilaya", wilayaPh: "Choisir une wilaya", commune: "Commune", communePh: "Choisir une commune", cHint: "Choisissez d'abord une wilaya.", pw: "Mot de passe", pHint: "Au moins 8 caractères.", submit: "S'inscrire", have: "Vous avez déjà un compte ?", link: "Connectez-vous" },
  ar: { h1: "أنشئ حسابك", lead: "يُراجَع متجرك مع فريقنا قبل افتتاحه.", google: "المتابعة باستخدام Google", soon: "غير متاح بعد", orWith: "أو تابع عبر", or: "أو", name: "الاسم", phone: "الهاتف", shop: "اسم المتجر", email: "البريد الإلكتروني", wilaya: "الولاية", wilayaPh: "اختر الولاية", commune: "البلدية", communePh: "اختر البلدية", cHint: "اختر الولاية أولاً.", pw: "كلمة المرور", pHint: "8 أحرف على الأقل.", submit: "إنشاء الحساب", have: "هل لديك حساب؟", link: "سجّل دخولك" },
};
const ACC = JSON.parse(fs.readFileSync(path.join(__dirname, "content/account.json"), "utf8"));
const GEO = JSON.parse(fs.readFileSync(path.join(__dirname, "data/geo-dz.json"), "utf8"));
const SMALL_FONT_FN = () => {   /* أي نص مرئي أو حقل/قائمة أصغر من 12.5px */
  const bad = [];
  document.querySelectorAll("body *").forEach((el) => {
    if (!el.checkVisibility || !el.checkVisibility() || el.closest("svg,script,style,noscript,.sr")) return;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), isIn = (el.tagName === "INPUT" && !["checkbox", "radio", "hidden"].includes(el.type)) || el.tagName === "SELECT";
    if (!own && !isIn) return;
    const px = parseFloat(getComputedStyle(el).fontSize); if (px < 12.5) bad.push((el.className || el.tagName) + ":" + px + ":" + (el.textContent || "").trim().slice(0, 14));
  });
  return bad;
};

(async () => {
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SABYOR_ACCOUNT: "1", SABYOR_SOCIAL: "google,apple", SABYOR_SIGNUP_OPEN: "1", SABYOR_API_URL: MOCK }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT, d), { recursive: true });
  fs.writeFileSync(path.join(OUT, "admin.html"), "<!doctype html><title>panel</title><p>panel stub</p>");   // بديل اللوحة في الاختبار فقط (ملف مؤقت خارج المستودع)
  const srv = await start({ apiPort: API, webPort: WEB, root: OUT });
  const br = await chromium.launch({ args: ["--no-sandbox"] });
  const VIEWS = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, desktop: { viewport: { width: 1280, height: 800 } } };
  const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: true }); } };

  /* ───── 1) HTML الخام: لا كلمات مرور، CSP، noindex، لا ?next ───── */
  for (const lang of ["en", "fr", "ar"]) for (const pg of ["login", "register", "reset", "verify", "account"]) {
    const html = await (await fetch(P(lang, pg))).text();
    const stripped = html.replace(/<template[\s\S]*?<\/template>/g, "");
    ok(!/type="password"/.test(stripped), `[${lang}/${pg}] لا حقل كلمة مرور خارج <template>`);
    ok(/http-equiv="Content-Security-Policy"/.test(html) && /script-src &#x27;self&#x27;|script-src 'self'/.test(html) && /style-src &#x27;self&#x27;|style-src 'self'/.test(html), `[${lang}/${pg}] CSP عبر meta`);
    ok(/name="robots" content="noindex,nofollow"/.test(html) && /name="referrer" content="no-referrer"/.test(html), `[${lang}/${pg}] noindex + no-referrer`);
    ok(!/\?next=|style="|<script>[^<]|onclick=/.test(stripped), `[${lang}/${pg}] لا ?next ولا style/JS مضمَّن`);
    ok(!/GitHub|Supabase|PHP|service_role/i.test(html.replace(/<meta[^>]*sabyor-[^>]*>/g, "")), `[${lang}/${pg}] لا أسماء تقنية في النص`);
  }
  const seo = await (await fetch(BASE + "/seo-urls.txt")).text();
  ok(!/account/.test(seo), "صفحات الحساب خارج seo-urls");

  for (const [vname, vp] of Object.entries(VIEWS)) for (const lang of ["fr", "ar", "en"]) {
    const tag = `[${lang}/${vname}]`; const email = `t${vname}${lang}@test.local`; const pw = "Passw0rd!x";
    await mock("/__mock/reset");
    const ctx = await br.newContext(Object.assign({ locale: lang === "ar" ? "ar" : lang }, vp)); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    const txt = () => page.evaluate(() => document.body.innerText);
    const noOverflow = async (n) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${tag} لا تمرير أفقي (${n})`);

    /* ───── 2) صفحة الدخول: عناصر المرجع بالترتيب ───── */
    await page.goto(P(lang, "login")); await page.waitForSelector("#app form");
    ok(await page.$('#app a[href*="register"]') !== null && await page.$('meta[name="sabyor-signup"][content="1"]') !== null, `${tag} بناء التسجيل المفتوح (SABYOR_SIGNUP_OPEN=1، للاختبار): رابط «إنشاء حساب» ظاهر. الحالة المحجوبة الافتراضية يفحصها test-ia.js (#11)`);
    ok(await page.evaluate(() => document.documentElement.dir) === (lang === "ar" ? "rtl" : "ltr"), `${tag} الاتجاه`);
    const sw = await page.$$eval(".alang a", (a) => a.map((x) => x.textContent + (x.getAttribute("aria-current") ? "*" : "")));
    ok(sw.join("|") === ["EN", "FR", "AR"].map((x) => x + (x.toLowerCase() === lang ? "*" : "")).join("|"), `${tag} مبدّل اللغة EN|FR|AR والفعّال مميَّز`, sw.join("|"));
    ok(await page.$(".alang svg.gl") !== null, `${tag} أيقونة الكرة الأرضية في المبدّل`);
    if (vname === "phone") {
      const order = await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + window.scrollY : -1; }; return [".alang", ".alogo", ".hh", ".hs", ".afig", "#app h1", "#app .lead", "input[name=email]", "input[name=password]", ".opts", "button[type=submit]", ".alt", ".afoot"].map(q); });
      ok(order.every((v, i) => v >= 0 && (i === 0 || v >= order[i - 1] - 1)), `${tag} ترتيب العناصر كما في المرجع`, order.map(Math.round).join(","));
      ok(await page.$(".feats") !== null && await page.$eval(".feats", (e) => getComputedStyle(e).display) === "none", `${tag} صف الميزات الثلاث غير ظاهر على الهاتف`);
      ok(await page.$eval(".clogo", (e) => getComputedStyle(e).display) === "none" && await page.$eval(".abrand", (e) => getComputedStyle(e).display) === "none", `${tag} شعار البطاقة وشعار الترويسة مخفيان على الهاتف`);
    } else {
      const g = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { hero: r(".ahero"), card: r(".acard"), brand: r(".abrand"), lang: r(".alang"), feats: [...document.querySelectorAll(".feats li")].length, cl: r(".clogo"), ft: getComputedStyle(document.querySelector(".feats")).display }; });
      ok(g.hero.right <= g.card.left + 2 && g.hero.left < g.card.left, `${tag} الأعمدة ثابتة: الترحيب يسار والبطاقة يمين`);
      ok(g.brand.left < g.lang.left && g.brand.width > 0, `${tag} الشعار يسار والمبدّل يمين في الترويسة`);
      ok(g.feats === 3 && g.ft === "flex", `${tag} صف الميزات الثلاث ظاهر على الحاسوب`);
      ok(g.cl.width > 0 && g.cl.top >= g.card.top && g.cl.bottom <= g.card.bottom, `${tag} شعار Sabyor الكبير داخل البطاقة`);
    }
    ok(await page.$eval(".afig img", (i) => i.complete && i.naturalWidth > 100), `${tag} صورة الرسم الرئيسي تُحمَّل`);
    ok(await page.$eval("#app .opts .ck input[name=remember]", (i) => i.type) === "checkbox" && await page.$("#app .opts a.forgot") !== null, `${tag} صف «تذكّرني» + «نسيت كلمة المرور؟»`);
    ok(await page.$$eval("#app .fld .lbl svg.ic", (a) => a.length) >= 2 && await page.$("#app .pw .eye svg") !== null, `${tag} أيقونتا البريد/القفل + عين داخل الحقل`);
    await page.waitForTimeout(400);
    const dis = await page.$$eval(".social [data-provider]", (a) => a.map((b) => ({ p: b.getAttribute("data-provider"), vis: b.getBoundingClientRect().height > 40, d: b.disabled, ad: b.getAttribute("aria-disabled"), cur: getComputedStyle(b).cursor, soon: !!b.querySelector(".soon") && b.querySelector(".soon").getBoundingClientRect().width > 0, op: parseFloat(getComputedStyle(b).opacity) })));
    ok(dis.length === 2 && dis[0].p === "apple" && dis.every((x) => x.vis && x.d && x.ad === "true" && x.cur === "not-allowed" && x.soon && x.op < 1), `${tag} Apple ثم Google ظاهران ومعطَّلان (disabled + aria-disabled + not-allowed + «غير متاح بعد» + معتَّمان) حين المزوّد غير مفعَّل`, JSON.stringify(dis));
    await mock("/__mock/log"); const nBefore = (await mock("/__mock/log")).length;
    await page.click('[data-provider="apple"]', { force: true, timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
    ok(page.url() === P(lang, "login") && !(await mock("/__mock/log")).slice(nBefore).some((l) => /authorize/.test(l)), `${tag} نقر الزر المعطَّل: لا طلب شبكة ولا تنقّل`);
    await shot(page, `login-social-disabled-${lang}-${vname}`);
    const sizes = await page.evaluate(() => ({ h: document.querySelector("input[name=email]").getBoundingClientRect().height, b: document.querySelector("button[type=submit]").getBoundingClientRect().height, r: getComputedStyle(document.querySelector("input[name=email]")).borderTopLeftRadius }));
    ok(sizes.h >= 56 && sizes.b >= 56 && sizes.r === "16px", `${tag} حقول 56px وزوايا 16px`, JSON.stringify(sizes));
    const lime = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector("button[type=submit]")); return { bg: cs.backgroundImage, c: cs.color, rad: parseFloat(cs.borderTopLeftRadius) }; });
    ok(/239, 254, 23/.test(lime.bg) && /226, 254, 23/.test(lime.bg) && lime.c === "rgb(31, 33, 35)" && lime.rad >= 28, `${tag} زر الدخول ليموني #effe17→#e2fe17 بنص #1f2123 وكبسولة`, JSON.stringify(lime));
    ok(await page.evaluate(() => { const b = getComputedStyle(document.body).backgroundColor; return b === "rgb(8, 14, 16)"; }), `${tag} الخلفية الداكنة #080e10`);
    const fx = await txt();
    if (lang !== "ar") ok(!ARABIC.test(fx), `${tag} لا عربي في صفحة غير عربية`);
    else { const latin = (fx.match(/[A-Za-z]{3,}/g) || []).filter((w) => !["SABYOR", "COMMERCE", "Sabyor", "Commerce", "Google", "Apple"].includes(w) && !/^(EN|AR|FR)$/.test(w)); ok(latin.length === 0, `${tag} لا لاتيني غريب في الصفحة العربية`, latin.join(",")); }
    ok(/2026/.test(fx) && fx.split("\n").some((l) => /Terms|Conditions|الشروط/.test(l)), `${tag} الذيل: الحقوق + الشروط والخصوصية`);
    await shot(page, `login-${lang}-${vname}`); await noOverflow("login");

    /* عين كلمة المرور + مفتاح تذكّرني */
    await page.fill("input[name=password]", "abc");
    await page.click(".eye"); ok(await page.$eval("input[name=password]", (i) => i.type) === "text", `${tag} العين تُظهر كلمة المرور`);
    await page.click(".eye"); ok(await page.$eval("input[name=password]", (i) => i.type) === "password", `${tag} العين تُخفيها`);
    await page.fill("input[name=password]", "");
    ok(await page.$eval("input[name=remember]", (i) => i.checked) === false, `${tag} «تذكّرني» مطفأ افتراضياً`);

    /* ───── 3) مزوّد اجتماعي: يظهر فقط حين يُفعَّل فعلاً ───── */
    await mock("/__mock/set?google=1"); await page.reload(); await page.waitForSelector("#app form");
    await page.waitForSelector('[data-provider="google"]:not([disabled])', { timeout: 3000 }).catch(() => {});
    ok(await page.$('[data-provider="google"]:not([disabled])') !== null && await page.$('[data-provider="apple"][disabled][aria-disabled="true"]') !== null && await page.$eval('[data-provider="google"] .soon', (e) => e.hidden), `${tag} تفعيل Google وحده: يُفعَّل زره ويبقى Apple معطَّلاً`);
    await mock("/__mock/set?google=1&apple=1"); await page.reload(); await page.waitForSelector("#app form");
    await page.waitForSelector('[data-provider="apple"]:not([disabled])', { timeout: 3000 }).catch(() => {});
    const prov = await page.$$eval(".social [data-provider]:not([disabled])", (a) => a.map((x) => x.getAttribute("data-provider")));
    ok(prov.join(",") === "apple,google", `${tag} الزران مفعَّلان بعد تأكيد الفحص وApple أولاً`, prov.join(","));
    await shot(page, `login-social-${lang}-${vname}`);
    await mock("/__mock/set?apple=0");
    await mock("/__mock/set?google=0");

    /* ───── 4) تسجيل (مرجع المالك): عناصر بالترتيب ← قوائم الولاية/البلدية ← تحقق كل حقل ← signUp مع data ← OTP ← الدخول ───── */
    const X = EXP[lang], AC = ACC[lang], regUrl = P(lang, "register");
    const geoReady = () => page.waitForFunction(() => { const s = document.querySelector("#r-wilaya"); return s && s.options.length > 60; });
    const invalid = () => page.$$eval("#app [aria-invalid=true]", (a) => a.map((x) => x.name));
    const errTxt = (n) => page.$eval("#e-" + n, (e) => (e.hidden ? "" : e.textContent.trim()));
    const T1 = (sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, " ").trim());
    const submit = () => page.click("#app button[type=submit]");
    await mock("/__mock/set?google=0&apple=0");
    await page.goto(regUrl); await page.waitForSelector("#app form"); await geoReady();

    /* (أ) عناصر المرجع بترتيبها: عنوان، نص فرعي، 7 حقول (عمودان على الحاسوب)، زر، «أو تابع عبر»، Google، رابط الدخول */
    const SEL = ["#app h1", "#app .lead", "#r-name", "#r-phone", "#r-shop", "#r-email", "#r-wilaya", "#r-commune", "#r-password", "#app button[type=submit]", "#app .or", "[data-provider=google]", "#app a.red"];
    const order = await page.evaluate((sels) => { const q = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + window.scrollY : -1; }; return sels.map(q); }, SEL);
    const docOrd = await page.evaluate((sels) => { const E = sels.map((s) => document.querySelector(s)); return E.every((e, i) => e && (i === 0 || (E[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)); }, SEL);
    ok(docOrd && order.every((v, i) => v >= 0 && (i === 0 || v >= order[i - 1] - 1)), `${tag} التسجيل: ترتيب العناصر كما في المرجع (عنوان ← نص فرعي ← الاسم ← الهاتف ← المتجر ← البريد ← الولاية ← البلدية ← كلمة المرور ← زر ← أو تابع عبر ← Google ← رابط الدخول)`, order.map(Math.round).join(","));
    ok(await page.$eval("#r-shop", (e) => !e.required) && await page.$eval("label[for=r-shop] .opt", (e) => e.textContent.trim()) === AC.register.f.shop.opt && await T1("#h-shop") === AC.register.f.shop.hint, `${tag} التسجيل: اسم المتجر اختياري (بلا required) بوسم «${AC.register.f.shop.opt}» وملاحظة «${AC.register.f.shop.hint}»`);
    ok(await page.$$eval("#r-name,#r-phone,#r-email,#r-wilaya,#r-password", (L) => L.every((e) => e.required)), `${tag} التسجيل: بقية الحقول الخمسة إجبارية`);
    if (vname === "desktop") { const col = await page.evaluate(() => { const l = (id) => Math.round(document.getElementById(id).getBoundingClientRect().left); return { a: l("r-name") !== l("r-phone"), b: l("r-shop") !== l("r-email"), c: l("r-wilaya") !== l("r-commune"), d: l("r-password") === (document.documentElement.dir === "rtl" ? l("r-phone") : l("r-name")) }; }); ok(col.a && col.b && col.c && col.d, `${tag} التسجيل (حاسوب): الحقول في عمودين وكلمة المرور بعرض كامل`, JSON.stringify(col)); }
    ok(await T1("#app h1") === X.h1 && await T1("#app .lead") === X.lead, `${tag} التسجيل: العنوان والنص الفرعي «${X.h1}» / «${X.lead}»`);
    ok((await page.$$eval("#app [data-provider]", (a) => a.map((b) => b.getAttribute("data-provider")))).join() === "google" && await T1("[data-provider=google] > span") === X.google, `${tag} التسجيل: Google وحده (لا Apple) بنص «${X.google}»`);
    const gd = await page.$eval("[data-provider=google]", (b) => ({ d: b.disabled, a: b.getAttribute("aria-disabled"), op: parseFloat(getComputedStyle(b).opacity), soon: b.querySelector(".soon").textContent.trim(), vis: b.querySelector(".soon").getBoundingClientRect().height > 0, svg: !!b.querySelector("svg path[fill='#4285F4']") }));
    ok(gd.d && gd.a === "true" && gd.op < 1 && gd.soon === X.soon && gd.vis && gd.svg, `${tag} التسجيل: Google معطَّل ومعتَّم و«${X.soon}» (المزوّد غير مفعَّل) وشعاره الملوّن`, JSON.stringify(gd));
    ok(await T1("#app .social-after .or") === X.orWith && await page.$eval("#app .social-after .or", (e) => getComputedStyle(e, "::before").height === "1px" && getComputedStyle(e, "::after").height === "1px"), `${tag} التسجيل: فاصل «${X.orWith}» بخطين`);
    for (const [id, k] of [["name", "name"], ["phone", "phone"], ["shop", "shop"], ["email", "email"], ["wilaya", "wilaya"], ["commune", "commune"], ["password", "pw"]]) ok(await T1(`label[for=r-${id}] > span`) === X[k], `${tag} التسجيل: تسمية «${X[k]}» فوق الحقل`);
    const at = await page.evaluate(() => { const g = (i, a) => document.getElementById(i).getAttribute(a); return { n: g("r-name", "autocomplete"), t: g("r-phone", "autocomplete"), tt: g("r-phone", "type"), im: g("r-phone", "inputmode"), s: g("r-shop", "autocomplete"), e: g("r-email", "autocomplete"), et: g("r-email", "type"), p: g("r-password", "autocomplete"), pt: g("r-password", "type"), p2: !!document.querySelector("[name=password2]"), ph: ["r-name", "r-phone", "r-shop", "r-email"].map((i) => g(i, "placeholder")) }; });
    ok(at.n === "name" && at.t === "tel" && at.tt === "tel" && at.im === "tel" && at.s === "organization" && at.e === "email" && at.et === "email" && at.p === "new-password" && at.pt === "password" && !at.p2 && at.ph.every((x) => x && x.length > 2), `${tag} التسجيل: autocomplete (name/tel/organization/email/new-password) وinputmode=tel وبلا تأكيد كلمة المرور وبنصوص إرشادية`, JSON.stringify(at));
    ok(at.ph[1] === "0550 12 34 56", `${tag} التسجيل: مثال الهاتف 0550 12 34 56`);
    ok((await page.$eval("#r-wilaya", (s) => s.options[0].textContent.trim())) === X.wilayaPh, `${tag} التسجيل: قائمة الولاية بنص «${X.wilayaPh}»`);
    const cm = await page.$eval("#r-commune", (s) => ({ d: s.disabled, op: parseFloat(getComputedStyle(s).opacity), ph: s.options[0].textContent.trim(), n: s.options.length, h: document.getElementById("h-commune").textContent.trim(), hv: !document.getElementById("h-commune").hidden }));
    ok(cm.d && cm.op < 1 && cm.n === 1 && cm.ph === X.communePh && cm.h === X.cHint && cm.hv, `${tag} التسجيل: البلدية معطَّلة وباهتة بسطر «${X.cHint}»`, JSON.stringify(cm));
    ok(await T1("#h-password") === X.pHint, `${tag} التسجيل: سطر «${X.pHint}» تحت كلمة المرور`);
    ok(await page.$("#app .pw .eye svg") !== null && await page.$eval(".eye", (b) => b.getAttribute("aria-pressed") === "false"), `${tag} التسجيل: أيقونة عين في حقل كلمة المرور`);
    await page.fill("#r-password", "abc"); await page.click(".eye"); const ty1 = await page.$eval("#r-password", (i) => i.type); await page.click(".eye"); const ty2 = await page.$eval("#r-password", (i) => i.type); await page.fill("#r-password", "");
    ok(ty1 === "text" && ty2 === "password", `${tag} التسجيل: العين تُظهر كلمة المرور وتُخفيها`);
    const sb = await page.$eval("#app button[type=submit]", (b) => ({ t: b.textContent.replace(/\s+/g, " ").trim(), arr: !!b.querySelector("svg.arr"), bg: getComputedStyle(b).backgroundImage, c: getComputedStyle(b).color, h: b.getBoundingClientRect().height }));
    ok(sb.t === X.submit && sb.arr && /239, 254, 23/.test(sb.bg) && /226, 254, 23/.test(sb.bg) && sb.c === "rgb(31, 33, 35)", `${tag} التسجيل: زر «${X.submit}» بسهم وليموني Sabyor (#effe17→#e2fe17، نص #1f2123)`, JSON.stringify(sb));
    const lk = await page.$eval("#app a.red", (a) => ({ p: a.parentElement.textContent.replace(/\s+/g, " ").trim(), t: a.textContent.trim(), h: a.getAttribute("href") }));
    ok(lk.p === X.have + " " + X.link && lk.t === X.link && /\/?login\/$/.test(lk.h), `${tag} التسجيل: «${X.have} ${X.link}» برابط حقيقي إلى الدخول`, JSON.stringify(lk));
    const hs = await page.evaluate(() => { const r = (s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return [b.width, b.height]; }; return { ctl: ["#r-name", "#r-phone", "#r-shop", "#r-email", "#r-wilaya", "#r-commune", "#r-password", "#app button[type=submit]", "[data-provider=google]"].map((s) => r(s)[1]), eye: r(".eye") }; });
    ok(hs.ctl.every((h) => h >= 44) && hs.eye[0] >= 44 && hs.eye[1] >= 44, `${tag} التسجيل: أهداف اللمس ≥ 44px`, JSON.stringify(hs));
    ok((await page.evaluate(SMALL_FONT_FN)).length === 0, `${tag} التسجيل: لا نص أصغر من 12.5px`, (await page.evaluate(SMALL_FONT_FN)).slice(0, 3).join("|"));
    ok(await page.evaluate(() => { const lbls = [...document.querySelectorAll("#app label[for]")]; return lbls.every((l) => document.getElementById(l.getAttribute("for"))) && [...document.querySelectorAll("#app [aria-describedby]")].every((e) => e.getAttribute("aria-describedby").split(" ").every((i) => document.getElementById(i))); }), `${tag} التسجيل: كل تسمية مربوطة بحقلها وكل aria-describedby يشير إلى عنصر موجود`);
    await shot(page, `register-${lang}-${vname}`); await noOverflow("register");

    /* (ب) الولاية ← البلدية: تُفعَّل وتُصفّى وتُصفَّر عند تغيير الولاية، بأسماء بلغة الصفحة */
    const wl = await page.$$eval("#r-wilaya option", (o) => o.map((x) => ({ v: x.value, t: x.textContent.trim() })));
    ok(wl.length === 70 && wl[1].v === "1" && wl[1].t === (lang === "ar" ? "أدرار" : "Adrar") && wl[16].v === "16" && wl[16].t === (lang === "ar" ? "الجزائر" : "Alger") && wl[69].v === "69", `${tag} الولايات: 69 بأسماء ${lang === "ar" ? "عربية" : "فرنسية"} مرتَّبة برمز الولاية`, JSON.stringify([wl.length, wl[1], wl[16]]));
    ok(wl.slice(1).every((w) => (lang === "ar") === /[؀-ۿ]/.test(w.t)), `${tag} الولايات: كل الأسماء بلغة الصفحة (${lang === "ar" ? "عربية" : "لاتينية"})`);
    await page.selectOption("#r-wilaya", "16");
    const cl = await page.$$eval("#r-commune option", (o) => o.map((x) => ({ v: x.value, t: x.textContent.trim() })));
    const cdis = await page.$eval("#r-commune", (s) => ({ d: s.disabled, op: parseFloat(getComputedStyle(s).opacity), hh: document.getElementById("h-commune").hidden }));
    ok(!cdis.d && cdis.op === 1 && cdis.hh && cl.length === 1 + GEO.w.find((w) => w[0] === 16)[3].length, `${tag} البلدية: تُفعَّل بعد اختيار الولاية (${cl.length - 1} بلدية للجزائر) ويختفي السطر المساعد`, JSON.stringify([cdis, cl.length]));
    const coll = new Intl.Collator(lang === "ar" ? "ar" : "fr");
    ok(cl.slice(1).every((c) => (lang === "ar") === /[؀-ۿ]/.test(c.t)) && cl.slice(2).every((c, i) => coll.compare(cl[i + 1].t, c.t) <= 0), `${tag} البلدية: بلغة الصفحة ومرتَّبة أبجدياً`);
    await page.selectOption("#r-commune", { index: 2 }); await page.selectOption("#r-wilaya", "1");
    const cl2 = await page.$$eval("#r-commune option", (o) => o.length), cv2 = await page.$eval("#r-commune", (s) => s.value);
    ok(cl2 === 1 + GEO.w.find((w) => w[0] === 1)[3].length && cv2 === "", `${tag} البلدية: تتصفّى بالولاية الجديدة ويُصفَّر اختيارها (${cl2 - 1} لأدرار)`);
    await page.selectOption("#r-wilaya", ""); ok(await page.$eval("#r-commune", (s) => s.disabled && s.options.length === 1), `${tag} البلدية: ترجع معطَّلة عند إلغاء الولاية`);

    /* (ج) التحقق قبل الإرسال: كل حقل (فارغ/خاطئ/صحيح) برسائل بلغة الصفحة وaria-invalid وتركيز على الأول، بلا طلب شبكة */
    await page.goto(regUrl); await page.waitForSelector("#app form"); await geoReady();
    let n0 = (await mock("/__mock/signups")).length;
    await submit();
    ok((await invalid()).join() === "name,phone,email,wilaya,password", `${tag} تحقق: نموذج فارغ ⇒ 5 أخطاء (المتجر اختياري، والبلدية معطَّلة فلا خطأ عليها)`, (await invalid()).join());
    ok(await errTxt("name") === AC.register.v.name.req && await errTxt("phone") === AC.register.v.phone.req && await errTxt("email") === AC.register.v.email.req && await errTxt("wilaya") === AC.register.v.wilaya.req && await errTxt("password") === AC.register.v.password.req, `${tag} تحقق: رسائل «مطلوب» بلغة الصفحة تحت كل حقل`);
    ok(await page.evaluate(() => document.activeElement.id) === "r-name", `${tag} تحقق: التركيز على أول حقل خاطئ`);
    ok((await mock("/__mock/signups")).length === n0, `${tag} تحقق: لا signUp مع بيانات ناقصة`);
    const phoneErr = async (v) => { await page.fill("#r-phone", v); await submit(); return (await invalid()).includes("phone"); };
    const badPh = ["0450123456", "055012345", "05501234567", "0550 12 34 5a", "+213 450 12 34 56", "12345", "0550-12-34-5"], goodPh = ["0550 12 34 56", "0550123456", "0660 12 34 56", "07 70 12 34 56", "+213 550 12 34 56", "00213550123456", "٠٥٥٠١٢٣٤٥٦", "0550.12.34.56"];
    const rb = []; for (const v of badPh) if (!(await phoneErr(v))) rb.push("قُبِل: " + v); for (const v of goodPh) if (await phoneErr(v)) rb.push("رُفض: " + v);
    ok(rb.length === 0, `${tag} تحقق الهاتف: يرفض ${badPh.length} صيغاً خاطئة ويقبل ${goodPh.length} صحيحة (05/06/07 + 8 أرقام، مسافات، +213)`, rb.join(" ; "));
    await phoneErr("1234"); ok(await errTxt("phone") === AC.register.v.phone.bad, `${tag} تحقق الهاتف: رسالة «غير صالح» بلغة الصفحة`);
    await page.fill("#r-phone", "0550 12 34 56"); ok(!(await invalid()).includes("phone") && await errTxt("phone") === "", `${tag} تحقق: الخطأ يزول بمجرد التصحيح`);
    await page.fill("#r-email", "a@b"); await submit(); ok((await invalid()).includes("email") && await errTxt("email") === AC.register.v.email.bad, `${tag} تحقق البريد: «a@b» خاطئ برسالة بلغة الصفحة`);
    await page.fill("#r-email", "x@y.com"); await submit(); ok(!(await invalid()).includes("email"), `${tag} تحقق البريد: x@y.com صحيح`);
    await page.fill("#r-password", "short"); await submit(); ok((await invalid()).includes("password") && await errTxt("password") === AC.register.v.password.bad, `${tag} تحقق كلمة المرور: أقل من 8 أحرف خاطئة`);
    await page.fill("#r-password", "12345678"); await submit(); ok(!(await invalid()).includes("password"), `${tag} تحقق كلمة المرور: 8 أحرف صحيحة`);
    await page.fill("#r-name", "a"); await page.fill("#r-shop", "a"); await submit(); ok((await invalid()).includes("name") && (await invalid()).includes("shop") && await errTxt("name") === AC.register.v.name.bad, `${tag} تحقق الاسم/المتجر: حرف واحد خاطئ`);
    await page.fill("#r-name", "Sara"); await page.fill("#r-shop", "Ma Boutique"); await page.selectOption("#r-wilaya", "16"); await submit();
    ok((await invalid()).join() === "commune" && await errTxt("commune") === AC.register.v.commune.req && await page.evaluate(() => document.activeElement.id) === "r-commune" && (await mock("/__mock/signups")).length === n0, `${tag} تحقق: بلدية غير مختارة بعد اختيار الولاية ⇒ خطأ عليها وتركيز، ولا signUp`);

    /* (د-0) اسم المتجر اختياري: تسجيل بلا متجر يُقبل ولا يُرسَل store_name فارغاً */
    await page.goto(regUrl); await page.waitForSelector("#app form"); await geoReady();
    await page.fill("#r-name", "Sara"); await page.fill("#r-phone", "0550123456"); await page.fill("#r-email", email.replace("@", "+noshop@")); await page.selectOption("#r-wilaya", "16"); await page.selectOption("#r-commune", { index: 2 }); await page.fill("#r-password", pw); await submit(); await page.waitForSelector("input[name=code]");
    const sg0 = (await mock("/__mock/signups")).slice(n0); const d0 = sg0[0] && sg0[0].body && sg0[0].body.data;
    ok(sg0.length === 1 && d0 && !("store_name" in d0) && d0.full_name === "Sara", `${tag} signUp بلا اسم متجر: يُقبل ولا يُرسَل store_name`, JSON.stringify(d0));
    n0 = (await mock("/__mock/signups")).length;

    /* (ج2) بريد مسجَّل ومؤكَّد ⇒ رسالة «يوجد حساب بهذا البريد» وزر الدخول (قرار صاحب المنصة)، بلا خطوة رمز */
    { const ex = "exists-" + lang + vname + "@test.local", H = { "Content-Type": "application/json" };
      await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: H, body: JSON.stringify({ email: ex, password: "Passw0rd!x" }) });
      const cx = (await mock("/__mock/otp?email=" + encodeURIComponent(ex))).code; await fetch(MOCK + "/auth/v1/verify", { method: "POST", headers: H, body: JSON.stringify({ type: "signup", email: ex, token: cx }) });
      await page.goto(regUrl); await page.waitForSelector("#app form"); await geoReady();
      await page.fill("#r-name", "Sara"); await page.fill("#r-phone", "0550123456"); await page.fill("#r-email", ex); await page.selectOption("#r-wilaya", "16"); await page.selectOption("#r-commune", { index: 3 });
      await page.fill("#r-password", pw); await submit(); await page.waitForSelector("[data-exists-login]");
      const xr = await page.evaluate(() => { const a = document.querySelector("[data-exists-login]"), m = document.querySelector("#app .msg"); return { href: a.getAttribute("href"), vis: a.getBoundingClientRect().height > 0, msg: m.textContent, code: !!document.querySelector("input[name=code]"), pw: document.querySelector("#r-password").value }; });
      ok(!xr.code && xr.vis && /login\/?\?email=/.test(xr.href) && xr.href.includes(encodeURIComponent(ex)) && xr.msg.length > 20 && xr.pw === "", `${tag} بريد مسجَّل: رسالة صريحة + زر دخول بالبريد، بلا خطوة رمز، وكلمة المرور تُمسَح`, JSON.stringify(xr));
      await page.click("[data-exists-login]"); await page.waitForSelector("input[name=email]");
      ok(await page.$eval("input[name=email]", (i) => i.value) === ex, `${tag} زر الدخول يملأ البريد في صفحة الدخول`); n0 = (await mock("/__mock/signups")).length; }

    /* (د) إرسال صحيح: بيانات الحقول الجديدة ضمن data فقط، بلا شيء في الرابط ولا في التخزين، ونص الزبون لا يُحقَن */
    await page.goto(regUrl); await page.waitForSelector("#app form"); await geoReady();
    const NM = "Sara <b>Benali</b>";
    await page.fill("#r-name", NM); await page.fill("#r-phone", "+213 550 12 34 56"); await page.fill("#r-shop", "Ma Boutique & Co"); await page.fill("#r-email", email);
    await page.selectOption("#r-wilaya", "16"); await page.selectOption("#r-commune", { index: 3 });
    const cIdx = await page.$eval("#r-commune", (s) => s.value), cFr = GEO.w.find((w) => w[0] === 16)[3][Number(cIdx)][0];
    await page.fill("#r-password", pw); await submit(); await page.waitForSelector("input[name=code]");
    const sg = (await mock("/__mock/signups")).slice(n0); const sj = sg[0] && sg[0].body;
    ok(sg.length === 1 && sj && sj.email === email && sj.password === pw && !("phone" in sj) && !("password2" in sj) && Object.keys(sj).sort().join() === "data,email,password", `${tag} signUp: طلب واحد بالبريد وكلمة المرور وdata فقط (بلا phone على مستوى الحساب)`, JSON.stringify(sj && Object.keys(sj)));
    ok(sj && JSON.stringify(sj.data) === JSON.stringify({ full_name: NM, contact_phone: "0550123456", store_name: "Ma Boutique & Co", wilaya_code: 16, wilaya: "Alger", commune: cFr }), `${tag} signUp: data = الاسم والهاتف (10 أرقام) والمتجر ورمز الولاية واسمها الفرنسي وبلديتها الفرنسية`, JSON.stringify(sj && sj.data));
    ok(/redirect_to=/.test(sg[0].url) && !sg[0].url.includes(encodeURIComponent(email)) && !/0550|Boutique|Sara/.test(sg[0].url) && page.url() === regUrl, `${tag} signUp/الصفحة: لا بيانات في الرابط`, sg[0].url + " | " + page.url());
    ok(await page.$("#app b") === null && (await txt()).includes(email), `${tag} نص الزبون لا يُحقَن كـHTML وخطوة الرمز تعرض البريد`);
    ok(await page.evaluate((p) => [localStorage, sessionStorage].every((s) => { let all = ""; for (let i = 0; i < s.length; i++) all += s.key(i) + "=" + s.getItem(s.key(i)) + ";"; return !all.includes(p) && !/sabyor_session/.test(all); }), pw), `${tag} كلمة المرور لا تُحفَظ في أي تخزين ولا جلسة قبل التأكيد`);
    ok(await page.$("input[name=code]") !== null && await page.$eval("input[name=code]", (i) => i.autocomplete) === "one-time-code", `${tag} حقل رمز بـone-time-code`);
    { const nm = await page.$eval("[data-signup-only]", (e) => ({ vis: !e.hidden && e.getBoundingClientRect().height > 0, link: (e.querySelector("[data-login-link]") || {}).getAttribute ? e.querySelector("[data-login-link]").getAttribute("href") : "", t: e.textContent.trim().length })).catch(() => null);
      ok(!!nm && nm.vis && /login\/?$/.test(nm.link) && nm.t > 30, `${tag} خطوة الرمز بعد التسجيل: سطر «لم يصل بريد؟ قد يكون للبريد حساب» ظاهر وفيه رابط الدخول`, JSON.stringify(nm)); }
    const resendTxt = await page.$eval('[data-act="otp-resend"]', (b) => b.textContent); ok(/\d/.test(resendTxt) || lang === "ar", `${tag} إعادة الإرسال بعدّاد`, resendTxt);
    ok(await page.$eval('[data-act="otp-resend"]', (b) => b.disabled), `${tag} الإرسال معطَّل أثناء العدّاد`);
    await shot(page, `otp-${lang}-${vname}`); await noOverflow("otp");
    await page.fill("input[name=code]", "000000"); await submit();
    await page.waitForSelector(".msg.bad"); ok(true, `${tag} رمز خاطئ ⇒ رسالة`);
    ok(await page.evaluate(() => !localStorage.getItem("sabyor_session")), `${tag} لا جلسة بعد رمز خاطئ`);
    await page.click('[data-act="otp-change"]'); await page.waitForSelector("#r-wilaya"); await geoReady();
    const dr = await page.evaluate(() => { const r = (n) => document.getElementById("r-" + n).value; return { n: r("name"), p: r("phone"), s: r("shop"), e: r("email"), w: r("wilaya"), c: r("commune"), pw: r("password") }; });
    ok(dr.n === NM && dr.p === "+213 550 12 34 56" && dr.s === "Ma Boutique & Co" && dr.e === email && dr.w === "16" && dr.c === cIdx && dr.pw === "", `${tag} «تغيير البريد»: يعود النموذج بكل ما أُدخل (الولاية والبلدية أيضاً) وبلا كلمة المرور`, JSON.stringify(dr));
    await page.fill("#r-password", pw); await submit(); await page.waitForSelector("input[name=code]");
    const code = (await mock("/__mock/otp?email=" + encodeURIComponent(email))).code;
    await page.fill("input[name=code]", code); await Promise.all([page.waitForURL(/account\/login\/$/), page.click("button[type=submit]")]);
    await page.waitForSelector("#app form"); ok(await page.isVisible("[data-confirmed-note]") && await page.evaluate(() => !localStorage.getItem("sabyor_session") && !sessionStorage.getItem("sabyor_session")), `${tag} تأكيد البريد ⇒ العودة إلى صفحة الدخول برسالة «تم تأكيد بريدك» وبلا جلسة محفوظة`);
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", pw); await page.evaluate(() => { document.querySelector("input[name=remember]").checked = true; }); await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]);
    await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sabyor_session")), `${tag} بعد التأكيد: جلسة sabyor_session`);
    ok(await page.evaluate(() => Object.keys(localStorage).every((k) => !/^alyssum_|^store_/.test(k))), `${tag} لا مفاتيح alyssum_*/store_*`);
    ok((await txt()).includes(email), `${tag} حسابي يعرض البريد`);

    /* ───── 5) مواقعي: فارغ ثم طلب ثم مراحل ───── */
    await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector('[data-list="sites"] .empty');
    ok(await page.$('[data-list="sites"] a[href*="admin"]') === null, `${tag} لا زر لوحة بلا موقع`);
    await shot(page, `account-empty-${lang}-${vname}`);
    await page.click('[data-tab="request"]');
    await page.fill('[data-form="request"] [name=name]', "Boutique Test"); await page.fill('[data-form="request"] [name=sub]', "Bad_Sub!"); await page.click('[data-form="request"] button[type=submit]');
    ok(await page.isVisible('[data-form="request"] .msg.bad'), `${tag} اسم قصير/غير صالح ⇒ خطأ قبل الإرسال`);
    await page.fill('[data-form="request"] [name=sub]', "admin"); await page.click('[data-form="request"] button[type=submit]');
    await page.waitForFunction(() => { const m = document.querySelector('[data-form="request"] .msg'); return m && !m.hidden && m.textContent; });
    ok(true, `${tag} اسم محجوز ⇒ رسالة من الخادم`);
    await page.fill('[data-form="request"] [name=sub]', "demo-" + vname + lang); await page.click('[data-form="request"] button[type=submit]');
    await page.waitForSelector('[data-list="sites"] .site');
    ok(await page.$('[data-list="sites"] .badge.st-review') !== null, `${tag} بعد الطلب: «قيد المراجعة»`);
    ok(await page.$('[data-list="sites"] a[href*="admin"]') === null, `${tag} لا زر لوحة قبل التجهيز`);
    ok(/./.test(await page.$eval(".view[data-view=sites] .note", (n) => n.textContent)), `${tag} نص التجهيز اليدوي ظاهر`);
    await shot(page, `account-review-${lang}-${vname}`); await noOverflow("account-review");
    await mock("/__mock/reply?email=" + encodeURIComponent(email)); await page.click('[data-act="refresh"]'); await page.waitForSelector(".badge.st-waiting");
    ok(true, `${tag} «نحتاج معلومات» بعد ردّ المزوّد`);
    await mock("/__mock/provision?email=" + encodeURIComponent(email)); await page.click('[data-act="refresh"]'); await page.waitForSelector(".badge.st-provisioning");
    ok(await page.$('[data-list="sites"] a[href*="admin"]') === null, `${tag} «قيد التجهيز»: لا زر لوحة`);
    await mock("/__mock/activate?email=" + encodeURIComponent(email) + "&origin=" + encodeURIComponent("https://demo-shop.example")); await page.click('[data-act="refresh"]'); await page.waitForSelector(".badge.st-ready");
    const link = await page.$eval('[data-list="sites"] a.btn.primary', (a) => ({ href: a.getAttribute("href"), rel: a.rel, target: a.target }));
    ok(link.href === "https://demo-shop.example/admin.html" && /noopener/.test(link.rel) && /noreferrer/.test(link.rel), `${tag} «افتح لوحة التحكم» = رابط عادي إلى origin الخادم`, JSON.stringify(link));
    await shot(page, `account-ready-${lang}-${vname}`); await noOverflow("account-ready");
    await mock("/__mock/activate?email=" + encodeURIComponent(email) + "&origin=" + encodeURIComponent("javascript:alert(1)")); await page.click('[data-act="refresh"]');
    await page.waitForFunction(() => !document.querySelector(".badge.st-ready")); ok(await page.$('[data-list="sites"] a[href^="javascript"]') === null, `${tag} أصل غير https لا يصير زراً`);

    /* ───── 6) الدعم ───── */
    await page.click('[data-tab="support"]'); await page.waitForSelector('[data-list="tickets"] .tk');
    await page.fill('[data-form="ticket"] [name=subject]', "Question"); await page.fill('[data-form="ticket"] [name=body]', "Hello <b>team</b>"); await page.click('[data-form="ticket"] button[type=submit]');
    await page.waitForFunction(() => document.querySelectorAll('[data-list="tickets"] .tk').length >= 2);
    ok(await page.$('[data-list="tickets"] b:not(.x)') !== null && !(await page.$$eval('[data-list="tickets"] .bub p b', (x) => x.length)), `${tag} نص الزبون يُعرض نصاً لا HTML`);
    await shot(page, `account-support-${lang}-${vname}`);

    /* ───── 7) خروج ثم دخول (تذكّرني) ───── */
    await Promise.all([page.waitForURL(/account\/login\/$/), page.click('[data-act="signout"]')]);
    ok(await page.evaluate(() => !localStorage.getItem("sabyor_session") && !sessionStorage.getItem("sabyor_session")), `${tag} الخروج يمسح الجلسة`);
    await page.waitForSelector("#app form");
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", "wrong-password"); await page.click("button[type=submit]");
    await page.waitForSelector(".msg.bad"); ok(true, `${tag} كلمة خاطئة ⇒ رسالة`);
    await page.fill("input[name=password]", pw); await page.click("input[name=remember]"); ok(await page.$eval("input[name=remember]", (i) => i.checked), `${tag} مفتاح التذكّر يعمل`);
    await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sabyor_session")), `${tag} تذكّرني مفعَّل ⇒ localStorage`);
    await Promise.all([page.waitForURL(/account\/login\/$/), page.click('[data-act="signout"]')]); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", pw);
    await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !localStorage.getItem("sabyor_session") && !!sessionStorage.getItem("sabyor_session")), `${tag} تذكّرني مطفأ ⇒ sessionStorage فقط`);

    /* الرابط في الصفحة العامة */
    const navLink = async () => { await page.waitForTimeout(700); /* الترويسة تتكيّف (site.js fit): إن لم تتسع روابط الحساب تُطوى إلى زر القائمة حتى على 1280 */ if (vname === "phone" || await page.locator(".menu-btn").isVisible()) await page.click(".menu-btn"); const a = page.locator("[data-acct]:visible").first(); await a.waitFor({ timeout: 5000 }); return a; };
    await page.goto(HOME(lang)); let nl = await navLink();
    ok((await nl.textContent()).length > 1 && (await nl.getAttribute("href")).includes("account/sites"), `${tag} الصفحة العامة (${vname === "phone" ? "قائمة الهاتف" : "الترويسة"}): رابط «مواقعي» بعد الدخول`);
    { const me = page.locator("[data-acct-me]:visible").first(); await me.waitFor({ timeout: 5000 });
      ok((await me.getAttribute("href")).includes("account/workspace") && (await me.textContent()).trim().length > 1, `${tag} الترويسة: «حسابي» ظاهر بعد الدخول ويقود إلى «مساحة خدماتك»`); }
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); }); await page.reload(); nl = await navLink();
    ok(await page.locator("[data-acct-me]:visible").count() === 0, `${tag} الترويسة: «حسابي» مخفي بلا جلسة`);
    ok((await nl.getAttribute("href")).includes("account/login"), `${tag} الصفحة العامة: رابط «دخول» بلا جلسة`);
    await shot(page, `home-${lang}-${vname}`); await noOverflow("home");

    /* ───── 8) بلا جلسة ⇒ إعادة إلى الدخول ───── */
    await page.goto(P(lang, "account")); await page.waitForURL(/account\/login\/\?returnTo=account$/); ok(true, `${tag} حسابي بلا جلسة ⇒ الدخول مع returnTo=account`);

    /* ───── 9) تأكيد/استعادة بالـfragment: يُمسح ═ */
    await page.goto(P(lang, "verify")); await page.waitForSelector("#app .done");
    ok(/./.test(await page.$eval("#app .lead", (e) => e.textContent)) && await page.$('#app a[href*="login"]') !== null, `${tag} verify بلا رموز ⇒ رسالة + رابط الدخول`);
    await mock("/__mock/reset"); const su = await (await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "frag-" + lang + vname + "@test.local", password: pw }) })).json();
    const ver = await (await fetch(MOCK + "/auth/v1/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: su.email, type: "signup", token: "123456" }) })).json();
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });   // يمسح returnTo=account المحفوظ من الخطوة 8 (يُستهلك مرة واحدة عند الدخول)
    await page.goto("about:blank"); await page.goto(P(lang, "verify") + "#access_token=" + ver.access_token + "&refresh_token=" + ver.refresh_token + "&expires_in=3600");
    await page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }); ok(!/access_token/.test(page.url()), `${tag} verify: الرابط الاحتياطي ينجح والرمز يُمسح من الرابط`);
    /* رابط تأكيد التسجيل في البريد (type=signup) ⇒ العودة إلى صفحة الدخول بلا جلسة */
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
    await page.goto("about:blank"); await page.goto(P(lang, "verify") + "#access_token=" + ver.access_token + "&refresh_token=" + ver.refresh_token + "&expires_in=3600&type=signup");
    await page.waitForURL(/account\/login\/$/, { timeout: 8000 }); await page.waitForSelector("#app form");
    ok(await page.isVisible("[data-confirmed-note]") && await page.evaluate(() => !localStorage.getItem("sabyor_session") && !sessionStorage.getItem("sabyor_session")) && !/access_token/.test(page.url()), `${tag} رابط تأكيد التسجيل في البريد (type=signup) ⇒ صفحة الدخول برسالة النجاح وبلا جلسة`);
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
    await page.goto("about:blank"); await page.goto(P(lang, "verify") + "#access_token=" + ver.access_token + "&refresh_token=" + ver.refresh_token + "&expires_in=3600");
    await page.waitForURL(/account\/workspace\/$/, { timeout: 8000 });
    await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector('[data-list="sites"] .empty, [data-staff]:not([hidden])', { timeout: 8000 });   // انتظر اكتمال تحميل الصفحة قبل مسح الجلسة (وإلا يحوّل استدعاء متأخر إلى الدخول)
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
    await page.goto(P(lang, "reset")); await page.waitForSelector("input[name=email]");
    await page.fill("input[name=email]", "nobody@test.local"); await page.click("button[type=submit]"); await page.waitForSelector("#app .done");
    ok(await page.$("#app .msg.bad") === null, `${tag} استعادة: ردّ محايد حتى لبريد غير مسجَّل`);
    await page.goto("about:blank"); await page.goto(P(lang, "reset") + "#access_token=" + ver.access_token + "&type=recovery"); await page.waitForSelector("input[name=password2]");
    ok(!/access_token/.test(page.url()), `${tag} reset: الرمز يُمسح من الرابط قبل الرسم`);
    await page.fill("input[name=password]", "NewPassw0rd!"); await page.fill("input[name=password2]", "NewPassw0rd!"); await page.click("button[type=submit]"); await page.waitForSelector("#app .done a");
    ok(true, `${tag} reset: كلمة جديدة ⇒ تم`);
    await shot(page, `reset-done-${lang}-${vname}`);

    /* ───── 10) الدخول الاجتماعي (محاكاة) ───── */
    await mock("/__mock/set?google=1"); await page.goto(P(lang, "login")); await page.waitForSelector('[data-provider="google"]:not([disabled])');
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click('[data-provider="google"]')]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sabyor_session")), `${tag} الدخول بـGoogle (محاكاة) ⇒ حسابي`);

    ok(errs.length === 0, `${tag} لا أخطاء JS/CSP في المتصفح`, errs.slice(0, 2).join(" | "));
    await ctx.close();
  }

  /* ───── 11) غير المؤكَّد عند الدخول ⇒ «أدخل الرمز» ───── */
  {
    await mock("/__mock/reset"); const ctx = await br.newContext(VIEWS.phone); const page = await ctx.newPage();
    await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "unconf@test.local", password: "Passw0rd!x" }) });
    await page.goto(P("en", "login")); await page.waitForSelector("input[name=email]"); await page.fill("input[name=email]", "unconf@test.local"); await page.fill("input[name=password]", "Passw0rd!x"); await page.click("button[type=submit]");
    await page.waitForSelector('[data-act="enter-code"]:visible'); ok(true, "[en] حساب غير مؤكَّد عند الدخول ⇒ زر إدخال الرمز");
    await page.click('[data-act="enter-code"]'); await page.waitForSelector("input[name=code]");
    await page.click('[data-act="otp-resend"]'); await page.waitForFunction(() => document.querySelector(".msg.ok:not([hidden])"));
    const c = (await mock("/__mock/otp?email=unconf@test.local")).code; ok(c === "654321", "[en] إعادة الإرسال تغيّر الرمز (محاكاة)");
    await page.fill("input[name=code]", c); await page.click("button[type=submit]"); await page.waitForSelector("[data-confirmed-note]:not([hidden])", { timeout: 8000 }); ok(await page.isVisible("[data-confirmed-note]"), "[en] الرمز المعاد إرساله يؤكّد الحساب ⇒ العودة إلى صفحة الدخول");
    await page.fill("input[name=email]", "unconf@test.local"); await page.fill("input[name=password]", "Passw0rd!x"); await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]); ok(true, "[en] بعد التأكيد يدخل الحساب بالبريد وكلمة المرور ⇒ مساحة خدماتك");
    await ctx.close();
  }

  /* ───── 12) الدخول من الصفحة يفتح لوحة الإدارة مباشرة للمدير؛ التاجر العادي إلى «حسابي» ولا يُكتب مفتاح اللوحة ───── */
  const PK = "alyssum_sb_session";
  const mkUser = async (em) => { await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: "Passw0rd!x" }) }); const c = (await mock("/__mock/otp?email=" + encodeURIComponent(em))).code; await fetch(MOCK + "/auth/v1/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "signup", email: em, token: c }) }); };
  const freshLogin = async (page, lang) => { await page.goto(P(lang, "verify")); await page.waitForSelector("#app .done"); await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* لا شيء */ } }); await page.goto(P(lang, "login")); await page.waitForSelector("input[name=email]"); };
  for (const lang of ["en", "fr", "ar"]) {
    const tag = `[${lang}/admin]`;
    await mock("/__mock/reset"); const ctx = await br.newContext(VIEWS.phone); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    await mkUser("admin@test.local"); await mkUser("merchant@test.local");

    /* المدير: كلمة المرور ⇒ /admin.html مباشرة + جلسة اللوحة بصيغتها */
    await freshLogin(page, lang);
    await page.fill("input[name=email]", "admin@test.local"); await page.fill("input[name=password]", "Passw0rd!x"); await page.click("button[type=submit]");
    await page.waitForURL(/\/admin\.html$/, { timeout: 8000 });
    const ps = await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }, PK);
    ok(!!ps && typeof ps.access_token === "string" && ps.access_token.length > 10 && typeof ps.refresh_token === "string" && ps.email === "admin@test.local", `${tag} المدير: جلسة اللوحة بالصيغة الصحيحة`, JSON.stringify(ps));
    ok(!!ps && ps.expires_at > Date.now() + 30 * 60 * 1000 && ps.expires_at < Date.now() + 3 * 3600 * 1000, `${tag} expires_at بالميلي ثانية ومستقبلي`, ps ? String(ps.expires_at) : "");
    ok(await page.evaluate(() => !!localStorage.getItem("sabyor_session") || !!sessionStorage.getItem("sabyor_session")), `${tag} جلسة البوابة محفوظة بمفتاحها المنفصل`);

    /* فتح صفحة الدخول بجلسة قائمة ⇒ اللوحة مباشرة */
    await page.goto(P(lang, "login")); await page.waitForURL(/\/admin\.html$/, { timeout: 8000 }); ok(true, `${tag} فتح الدخول بجلسة المدير ⇒ اللوحة`);

    /* بطاقة المدير (احتياطية): عند فشل staff_me بعد الدخول ⇒ «حسابي»، ثم النقر على البطاقة يكتب الجلسة ويفتح اللوحة */
    await freshLogin(page, lang); await mock("/__mock/set?stafffail=1");
    await page.fill("input[name=email]", "admin@test.local"); await page.fill("input[name=password]", "Passw0rd!x");
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate((k) => localStorage.getItem(k) === null, PK), `${tag} فشل staff_me ⇒ حسابي ولا يُكتب مفتاح اللوحة`);
    await mock("/__mock/set?stafffail=0"); await page.reload(); await page.waitForSelector("[data-staff]:not([hidden])", { timeout: 8000 });
    const st = await page.evaluate(() => { const a = document.querySelector("[data-panel]"); return { href: a ? a.getAttribute("href") : "", text: a ? a.textContent.trim() : "", cust: !document.querySelector("[data-cust]").hidden }; });
    ok(st.href === "/admin.html" && st.text.length > 3 && st.cust === false, `${tag} بطاقة المدير: نص مترجَم ورابط /admin.html و«مواقعي» مخفية`, JSON.stringify(st));
    await shot(page, `account-staff-${lang}-phone`);
    await Promise.all([page.waitForURL(/\/admin\.html$/), page.click("[data-panel]")]);
    ok(await page.evaluate((k) => { try { return !!JSON.parse(localStorage.getItem(k)).access_token; } catch (e) { return false; } }, PK), `${tag} النقر على البطاقة يكتب جلسة اللوحة`);

    /* رمز في الـfragment (تأكيد/اجتماعي) يمرّ بالمسار نفسه */
    await page.goto(P(lang, "verify")); await page.waitForSelector("#app .done"); await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* لا شيء */ } });
    const tk = await (await fetch(MOCK + "/auth/v1/token?grant_type=password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@test.local", password: "Passw0rd!x" }) })).json();
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });   // يمسح returnTo=account المحفوظ من الخطوة 8 (يُستهلك مرة واحدة عند الدخول)
    await page.goto("about:blank"); await page.goto(P(lang, "verify") + "#access_token=" + tk.access_token + "&refresh_token=" + tk.refresh_token + "&expires_in=3600");
    await page.waitForURL(/\/admin\.html$/, { timeout: 8000 }); ok(!/access_token/.test(page.url()), `${tag} رمز التأكيد/الاجتماعي للمدير ⇒ اللوحة والرابط نظيف`);

    /* دخول برمز يصل إلى البريد (بلا كلمة مرور): المدير ⇒ اللوحة مباشرة */
    const otpLogin = async (em) => { await freshLogin(page, lang); await page.click('[data-act="login-otp"]'); await page.waitForSelector("#app input[name=email]:not([name=password])"); await page.fill("input[name=email]", em); await page.click("button[type=submit]"); await page.waitForSelector("input[name=code]"); };
    await otpLogin("admin@test.local");
    ok(await page.$("input[name=password]") === null && await page.evaluate(() => { const h = document.querySelector("#app h1"); return h.textContent.length > 3 && h.textContent === h.getAttribute("data-t-login"); }), `${tag} شاشة الرمز بعنوان الدخول (لا «تأكيد البريد»)`);
    ok(await page.$eval("[data-signup-only]", (e) => e.hidden).catch(() => false), `${tag} دخول برمز: سطر «لم يصل بريد؟ قد يكون للبريد حساب» مخفي (خاص بالتسجيل)`);
    const codeA = (await mock("/__mock/otp?email=admin%40test.local")).code;
    ok(codeA === "246810", `${tag} طلب الرمز غيّر الرمز (محاكاة /auth/v1/otp)`, String(codeA));
    await page.fill("input[name=code]", "000000"); await page.click("button[type=submit]"); await page.waitForSelector(".msg.bad"); ok(true, `${tag} رمز دخول خاطئ ⇒ رسالة`);
    ok(await page.evaluate((k) => localStorage.getItem(k) === null && !localStorage.getItem("sabyor_session"), PK), `${tag} لا جلسة بعد رمز خاطئ`);
    await page.click('[data-act="otp-resend"]').catch(() => {});
    ok(await page.$eval('[data-act="otp-resend"]', (b) => b.disabled), `${tag} إعادة الإرسال بعدّاد`);
    await shot(page, `login-code-${lang}-phone`);
    await page.fill("input[name=code]", codeA); await page.click("button[type=submit]"); await page.waitForURL(/\/admin\.html$/, { timeout: 8000 });
    ok(await page.evaluate((k) => { try { const o = JSON.parse(localStorage.getItem(k)); return !!o.access_token && o.email === "admin@test.local" && o.expires_at > Date.now(); } catch (e) { return false; } }, PK), `${tag} دخول المدير برمز البريد ⇒ /admin.html + جلسة اللوحة`);
    /* تغيير البريد يعود إلى نموذج طلب الرمز ببريده */
    await otpLogin("merchant@test.local"); await page.click('[data-act="otp-change"]'); await page.waitForSelector("input[name=email]");
    ok(await page.$eval("input[name=email]", (i) => i.value) === "merchant@test.local" && await page.$("input[name=password]") === null, `${tag} «تغيير البريد» يعيد طلب الرمز ببريده`);
    await page.click('[data-act="login-pw"]'); await page.waitForSelector("input[name=password]"); ok(true, `${tag} الرجوع إلى الدخول بكلمة المرور`);
    /* التاجر العادي برمز */
    await otpLogin("merchant@test.local"); const codeM = (await mock("/__mock/otp?email=merchant%40test.local")).code;
    await page.fill("input[name=code]", codeM); await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector('[data-list="sites"] .empty', { timeout: 8000 });
    ok(await page.evaluate((k) => localStorage.getItem(k) === null, PK), `${tag} التاجر العادي برمز البريد ⇒ حسابي ولا مفتاح للوحة`);
    /* بريد غير مسجَّل: رد محايد (شاشة الرمز نفسها) ولا ينشأ حساب */
    await otpLogin("nobody@test.local");
    ok((await mock("/__mock/otp?email=nobody%40test.local")).code === null, `${tag} بريد غير مسجَّل: شاشة الرمز نفسها (محايد) ولم يُنشأ حساب`);
    await page.fill("input[name=code]", "246810"); await page.click("button[type=submit]"); await page.waitForSelector(".msg.bad"); ok(true, `${tag} غير المسجَّل لا يدخل بأي رمز`);

    /* التاجر العادي: حسابي، لا مفتاح للوحة؛ والخروج لا يلمس جلسة اللوحة */
    await freshLogin(page, lang);
    await page.fill("input[name=email]", "merchant@test.local"); await page.fill("input[name=password]", "Passw0rd!x");
    await Promise.all([page.waitForURL(/account\/workspace\/$/, { timeout: 8000 }), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector('[data-list="sites"] .empty', { timeout: 8000 });
    ok(await page.evaluate((k) => localStorage.getItem(k) === null, PK), `${tag} التاجر العادي: لا يُكتب مفتاح اللوحة`);
    ok(await page.evaluate(() => { const s = document.querySelector("[data-staff]"), cu = document.querySelector("[data-cust]"); return !!s && s.hidden && !!cu && !cu.hidden; }), `${tag} التاجر: «مواقعي» ظاهرة وبطاقة المدير مخفية`);
    await page.evaluate((k) => localStorage.setItem(k, "KEEP"), PK);
    await Promise.all([page.waitForURL(/account\/login\/$/), page.click('[data-act="signout"]')]);
    ok(await page.evaluate((k) => localStorage.getItem(k) === "KEEP", PK), `${tag} خروج البوابة لا يمسّ جلسة اللوحة`);
    ok(errs.length === 0, `${tag} لا أخطاء JS`, errs.slice(0, 2).join(" | "));
    await ctx.close();
  }

  /* ───── 4ب) التسجيل: Google حين يؤكد الفحص تفعيله + رابط «سجّل دخولك» يحمل returnTo (سياق نظيف) ───── */
  for (const lang of ["fr", "ar", "en"]) {
    const tag = `[${lang}/register-extra]`;
    await mock("/__mock/reset"); await mock("/__mock/set?google=1");
    const ctx = await br.newContext({ locale: lang, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto(P(lang, "register") + "?returnTo=sites"); await page.waitForSelector("#app form");
    await page.waitForSelector('[data-provider="google"]:not([disabled])', { timeout: 4000 }).catch(() => {});
    const g = await page.$eval("[data-provider=google]", (b) => ({ d: b.disabled, ad: b.getAttribute("aria-disabled"), sh: b.querySelector(".soon").hidden, n: document.querySelectorAll("#app [data-provider]").length, op: parseFloat(getComputedStyle(b).opacity), cur: getComputedStyle(b).cursor }));
    ok(!g.d && g.ad === null && g.sh && g.n === 1 && g.op === 1 && g.cur === "pointer", `${tag} Google: يُفعَّل حين يؤكد /auth/v1/settings أن external.google=true (ولا Apple)`, JSON.stringify(g));
    const href = await page.$eval("#app a.red", (a) => a.getAttribute("href"));
    ok(/login\/\?returnTo=sites$/.test(href), `${tag} رابط الدخول السفلي يحمل returnTo`, href);
    await Promise.all([page.waitForURL(/account\/login\/\?returnTo=sites$/), page.click("#app a.red")]); await page.waitForSelector("#app form");
    ok(await page.$("#app input[name=password]") !== null, `${tag} النقر على «${EXP[lang].link}» يفتح صفحة الدخول مع returnTo=sites`);
    ok(errs.length === 0, `${tag} لا أخطاء JS/CSP (يشمل جلب قائمة الولايات من أصل الصفحة)`, errs.slice(0, 2).join(" | "));
    await ctx.close(); await mock("/__mock/set?google=0");
  }

  /* ───── 4ج) عروض 320/360/390/768/1280 × 3 لغات: لا تمرير أفقي ولا خط < 12.5px ولا هدف لمس < 44px، فارغاً وبالأخطاء وبولاية مختارة ───── */
  for (const lang of ["fr", "ar", "en"]) for (const w of [320, 360, 390, 768, 1280]) {
    const tag = `[${lang}/register/${w}]`;
    const ctx = await br.newContext({ locale: lang, viewport: { width: w, height: 800 } }); const page = await ctx.newPage();
    await page.goto(P(lang, "register")); await page.waitForSelector("#app form"); await page.waitForFunction(() => document.querySelector("#r-wilaya").options.length > 60);
    const chk = async (st) => {
      const o = await page.evaluate(() => ({ ov: document.documentElement.scrollWidth - window.innerWidth, h: [...document.querySelectorAll("#app input,#app select,#app button.btn")].filter((e) => e.checkVisibility()).map((e) => Math.round(e.getBoundingClientRect().height)), eye: Math.round(document.querySelector(".eye").getBoundingClientRect().width) }));
      ok(o.ov <= 1, `${tag} ${st}: لا تمرير أفقي`, String(o.ov)); ok(Math.min(...o.h) >= 44 && o.eye >= 44, `${tag} ${st}: أهداف اللمس ≥ 44px`, o.h.join(",") + "|" + o.eye);
      const sf = await page.evaluate(SMALL_FONT_FN); ok(sf.length === 0, `${tag} ${st}: لا نص < 12.5px`, sf.slice(0, 3).join("|"));
    };
    await chk("فارغ"); await page.click("#app button[type=submit]"); await chk("أخطاء");
    await page.selectOption("#r-wilaya", "16"); await page.selectOption("#r-commune", { index: 5 }); await page.fill("#r-email", "very.long.email.address.for.overflow.testing@subdomain.example-company.com"); await chk("ولاية وبلدية وبريد طويل");
    await ctx.close();
  }

  /* ───── 4د) البناء المنشور الافتراضي (علم SABYOR_SIGNUP_OPEN غير مفعَّل): الصفحة مغلقة فعلاً ───── */
  {
    const API2 = 8894, WEB2 = 8893, MOCK2 = "http://127.0.0.1:" + API2, OUT2 = fs.mkdtempSync(path.join(os.tmpdir(), "sabyor-acct-closed-"));
    const env2 = Object.assign({}, process.env, { SABYOR_ACCOUNT: "1", SABYOR_SOCIAL: "google", SABYOR_API_URL: MOCK2 }); delete env2.SABYOR_SIGNUP_OPEN;
    cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT2], { cwd: ROOT, env: env2, stdio: "pipe" });
    for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, require("./cfg").out_dir, d), path.join(OUT2, d), { recursive: true });
    const srv2 = await start({ apiPort: API2, webPort: WEB2, root: OUT2 }); const B2 = "http://127.0.0.1:" + WEB2;
    ok(!fs.existsSync(path.join(OUT2, "assets/data/geo-dz.json")), "المغلق: قائمة الولايات لا تُشحن أصلاً في البناء الافتراضي");
    for (const lang of ["en", "fr", "ar"]) {
      const tag = `[${lang}/register-closed]`, u = B2 + (lang === "en" ? "" : "/" + lang) + "/account/register/";
      const html = await (await fetch(u)).text();
      ok(/id="t-register-closed"/.test(html) && !/id="t-register"|id="t-otp"|<form|name="(name|phone|shop|wilaya|commune|password)"|type="password"|sabyor-geo|geo-dz/.test(html) && /name="sabyor-signup" content="0"/.test(html), `${tag} HTML: قالب «غير متاح» فقط، بلا نموذج ولا حقول ولا قالب رمز ولا مرجع لقائمة الولايات، وsabyor-signup=0`);
      ok(!/connect-src[^;]*&#x27;self&#x27;|connect-src[^;]*'self'/.test(html), `${tag} CSP: connect-src بلا 'self' في الصفحة المغلقة`);
      ok((await fetch(B2 + "/assets/data/geo-dz.json")).status === 404, `${tag} ملف الولايات غير موجود (404)`);
      const ctx = await br.newContext({ locale: lang, viewport: { width: 390, height: 844 }, isMobile: true }); const page = await ctx.newPage(); const reqs = [];
      page.on("request", (r) => reqs.push(r.url()));
      await page.goto(u); await page.waitForSelector("#app .done"); await page.waitForTimeout(400);
      ok(await page.evaluate(() => document.querySelectorAll("#app form,#app input,#app select,#app textarea").length === 0), `${tag} المتصفح: لا نموذج ولا حقول`);
      ok(!reqs.some((r) => /geo-dz|\/auth\/v1\/|127\.0\.0\.1:8894/.test(r)), `${tag} لا طلب لقائمة الولايات ولا لخدمة الحساب إطلاقاً`, reqs.filter((r) => /geo-dz|\/auth\/v1\//.test(r)).join(","));
      ok(!(await (await fetch(MOCK2 + "/__mock/log")).json()).some((l) => /signup|otp|resend|authorize|settings/.test(l)), `${tag} سجل الخادم: لا signUp ولا OTP ولا settings`);
      await shot(page, `register-closed-${lang}-phone`); await ctx.close();
    }
    srv2.close(); fs.rmSync(OUT2, { recursive: true, force: true });
  }

  await br.close(); srv.close(); fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`\nSabyor account (على محاكاة): PASS=${pass} FAIL=${fail}`);
  if (fail) { console.log(failures.join("\n")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
