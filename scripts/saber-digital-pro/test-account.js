#!/usr/bin/env node
/* اختبار صفحات حساب SDP في متصفح حقيقي (Playwright) — على **محاكاة** لخدمة الحساب (mock-auth-server.js)، لا على الخدمة الحية.
   يبني الموقع بعلم SDP_ACCOUNT=1 إلى مجلد مؤقت، يشغّل المحاكاة، ثم يفحص 3 لغات × (هاتف + حاسوب).
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/saber-digital-pro/test-account.js [مجلد_لقطات] */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { start } = require("./mock-auth-server.js");

const ROOT = path.resolve(__dirname, "../..");
const API = 8896, WEB = 8895, BASE = "http://127.0.0.1:" + WEB, MOCK = "http://127.0.0.1:" + API;
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "sdp-acct-"));
let pass = 0, fail = 0; const failures = [];
function ok(c, name, extra) { if (c) { pass++; } else { fail++; failures.push(name + (extra ? " — " + extra : "")); console.log("  ✗ " + name + (extra ? " — " + extra : "")); } }
const ARABIC = /[؀-ۿ]/;
const P = (lang, page) => BASE + (lang === "en" ? "" : "/" + lang) + "/account/" + page + "/";
const HOME = (lang) => BASE + (lang === "en" ? "" : "/" + lang) + "/";
const mock = (p) => fetch(MOCK + p).then((r) => r.json());

(async () => {
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SDP_ACCOUNT: "1", SDP_SOCIAL: "google,apple", SDP_SIGNUP_OPEN: "1", SDP_API_URL: MOCK }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, "lp/saber-digital-pro", d), path.join(OUT, d), { recursive: true });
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
    ok(!/GitHub|Supabase|PHP|service_role/i.test(html.replace(/<meta[^>]*sdp-[^>]*>/g, "")), `[${lang}/${pg}] لا أسماء تقنية في النص`);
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
    ok(await page.$('#app a[href*="register"]') !== null && await page.$('meta[name="sdp-signup"][content="1"]') !== null, `${tag} بناء التسجيل المفتوح (SDP_SIGNUP_OPEN=1، للاختبار): رابط «إنشاء حساب» ظاهر. الحالة المحجوبة الافتراضية يفحصها test-ia.js (#11)`);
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
      ok(g.cl.width > 0 && g.cl.top >= g.card.top && g.cl.bottom <= g.card.bottom, `${tag} شعار SDP الكبير داخل البطاقة`);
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
    else { const latin = (fx.match(/[A-Za-z]{3,}/g) || []).filter((w) => !["SABER", "DIGITAL", "PRO", "SDP", "Google", "Apple"].includes(w) && !/^(EN|AR|FR)$/.test(w)); ok(latin.length === 0, `${tag} لا لاتيني غريب في الصفحة العربية`, latin.join(",")); }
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

    /* ───── 4) تسجيل: تحقق عميل → OTP → حسابي ───── */
    await page.goto(P(lang, "register")); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", pw); await page.fill("input[name=password2]", pw + "x"); await page.click("button[type=submit]");
    ok(await page.isVisible(".msg.bad"), `${tag} كلمتا المرور مختلفتان ⇒ خطأ`);
    await page.fill("input[name=password]", "short"); await page.fill("input[name=password2]", "short"); await page.click("button[type=submit]");
    ok(await page.isVisible(".msg.bad"), `${tag} كلمة قصيرة ⇒ خطأ`);
    await page.fill("input[name=password]", pw); await page.fill("input[name=password2]", pw); await page.click("button[type=submit]");
    await page.waitForSelector("input[name=code]");
    ok((await txt()).includes(email), `${tag} خطوة الرمز تعرض البريد`);
    ok(await page.$("input[name=code]") !== null && await page.$eval("input[name=code]", (i) => i.autocomplete) === "one-time-code", `${tag} حقل رمز بـone-time-code`);
    const resendTxt = await page.$eval('[data-act="otp-resend"]', (b) => b.textContent); ok(/\d/.test(resendTxt) || lang === "ar", `${tag} إعادة الإرسال بعدّاد`, resendTxt);
    ok(await page.$eval('[data-act="otp-resend"]', (b) => b.disabled), `${tag} الإرسال معطَّل أثناء العدّاد`);
    await shot(page, `otp-${lang}-${vname}`); await noOverflow("otp");
    await page.fill("input[name=code]", "000000"); await page.click("button[type=submit]");
    await page.waitForSelector(".msg.bad"); ok(true, `${tag} رمز خاطئ ⇒ رسالة`);
    ok(await page.evaluate(() => !localStorage.getItem("sdp_session")), `${tag} لا جلسة بعد رمز خاطئ`);
    await page.click('[data-act="otp-change"]'); await page.waitForSelector("input[name=password2]");
    ok(await page.$eval("input[name=email]", (i) => i.value) === email, `${tag} تغيير البريد يعيد النموذج ببريده`);
    await page.fill("input[name=password]", pw); await page.fill("input[name=password2]", pw); await page.click("button[type=submit]"); await page.waitForSelector("input[name=code]");
    const code = (await mock("/__mock/otp?email=" + encodeURIComponent(email))).code;
    await page.fill("input[name=code]", code); await Promise.all([page.waitForURL(/account\/login\/$/), page.click("button[type=submit]")]);
    await page.waitForSelector("#app form"); ok(await page.isVisible("[data-confirmed-note]") && await page.evaluate(() => !localStorage.getItem("sdp_session") && !sessionStorage.getItem("sdp_session")), `${tag} تأكيد البريد ⇒ العودة إلى صفحة الدخول برسالة «تم تأكيد بريدك» وبلا جلسة محفوظة`);
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", pw); await page.evaluate(() => { document.querySelector("input[name=remember]").checked = true; }); await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]);
    await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sdp_session")), `${tag} بعد التأكيد: جلسة sdp_session`);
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
    ok(await page.evaluate(() => !localStorage.getItem("sdp_session") && !sessionStorage.getItem("sdp_session")), `${tag} الخروج يمسح الجلسة`);
    await page.waitForSelector("#app form");
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", "wrong-password"); await page.click("button[type=submit]");
    await page.waitForSelector(".msg.bad"); ok(true, `${tag} كلمة خاطئة ⇒ رسالة`);
    await page.fill("input[name=password]", pw); await page.click("input[name=remember]"); ok(await page.$eval("input[name=remember]", (i) => i.checked), `${tag} مفتاح التذكّر يعمل`);
    await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sdp_session")), `${tag} تذكّرني مفعَّل ⇒ localStorage`);
    await Promise.all([page.waitForURL(/account\/login\/$/), page.click('[data-act="signout"]')]); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", pw);
    await Promise.all([page.waitForURL(/account\/workspace\/$/), page.click("button[type=submit]")]); await page.waitForSelector(".ws-top"); await page.goto(P(typeof lang === "undefined" ? "en" : lang, "account")); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !localStorage.getItem("sdp_session") && !!sessionStorage.getItem("sdp_session")), `${tag} تذكّرني مطفأ ⇒ sessionStorage فقط`);

    /* الرابط في الصفحة العامة */
    const navLink = async () => { if (vname === "phone") await page.click(".menu-btn"); const a = page.locator("[data-acct]:visible").first(); await a.waitFor({ timeout: 5000 }); return a; };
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
    ok(await page.isVisible("[data-confirmed-note]") && await page.evaluate(() => !localStorage.getItem("sdp_session") && !sessionStorage.getItem("sdp_session")) && !/access_token/.test(page.url()), `${tag} رابط تأكيد التسجيل في البريد (type=signup) ⇒ صفحة الدخول برسالة النجاح وبلا جلسة`);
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
    ok(await page.evaluate(() => !!localStorage.getItem("sdp_session")), `${tag} الدخول بـGoogle (محاكاة) ⇒ حسابي`);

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
    ok(await page.evaluate(() => !!localStorage.getItem("sdp_session") || !!sessionStorage.getItem("sdp_session")), `${tag} جلسة البوابة محفوظة بمفتاحها المنفصل`);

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
    const codeA = (await mock("/__mock/otp?email=admin%40test.local")).code;
    ok(codeA === "246810", `${tag} طلب الرمز غيّر الرمز (محاكاة /auth/v1/otp)`, String(codeA));
    await page.fill("input[name=code]", "000000"); await page.click("button[type=submit]"); await page.waitForSelector(".msg.bad"); ok(true, `${tag} رمز دخول خاطئ ⇒ رسالة`);
    ok(await page.evaluate((k) => localStorage.getItem(k) === null && !localStorage.getItem("sdp_session"), PK), `${tag} لا جلسة بعد رمز خاطئ`);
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

  await br.close(); srv.close(); fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`\nSDP account (على محاكاة): PASS=${pass} FAIL=${fail}`);
  if (fail) { console.log(failures.join("\n")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
