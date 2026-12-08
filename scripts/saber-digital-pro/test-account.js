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
  cp.execFileSync("python3", [path.join(__dirname, "build.py"), "--out", OUT], { cwd: ROOT, env: Object.assign({}, process.env, { SDP_ACCOUNT: "1", SDP_SOCIAL: "google,apple", SDP_API_URL: MOCK }), stdio: "pipe" });
  for (const d of ["assets/fonts", "assets/img"]) fs.cpSync(path.join(ROOT, "lp/saber-digital-pro", d), path.join(OUT, d), { recursive: true });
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
    ok(await page.evaluate(() => document.documentElement.dir) === (lang === "ar" ? "rtl" : "ltr"), `${tag} الاتجاه`);
    const sw = await page.$$eval(".alang a", (a) => a.map((x) => x.textContent + (x.getAttribute("aria-current") ? "*" : "")));
    ok(sw.join("|") === ["EN", "AR", "FR"].map((x) => x + (x.toLowerCase() === lang ? "*" : "")).join("|"), `${tag} مبدّل اللغة EN|AR|FR والفعّال مميَّز`, sw.join("|"));
    const order = await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top : -1; }; return [".alang", ".alogo", "#app h1", "#app .lead", "input[name=email]", "input[name=password]", ".tg", "button[type=submit]", ".alt", ".afoot"].map(q); });
    ok(order.every((v, i) => v >= 0 && (i === 0 || v >= order[i - 1] - 1)), `${tag} ترتيب العناصر كما في المرجع`, order.map(Math.round).join(","));
    ok(await page.$(".social:not([hidden])") === null, `${tag} Google/Apple مخفيان حين المزوّد غير مفعَّل`);
    const sizes = await page.evaluate(() => ({ h: document.querySelector("input[name=email]").getBoundingClientRect().height, b: document.querySelector("button[type=submit]").getBoundingClientRect().height, r: getComputedStyle(document.querySelector("input[name=email]")).borderTopLeftRadius }));
    ok(sizes.h >= 48 && sizes.h <= 56 && sizes.b >= 48 && sizes.r === "12px", `${tag} حقول عالية وزوايا 12px`, JSON.stringify(sizes));
    ok(await page.evaluate(() => getComputedStyle(document.querySelector("button[type=submit]")).backgroundImage.includes("gradient")) , `${tag} زر داكن`);
    const fx = await txt();
    if (lang !== "ar") ok(!ARABIC.test(fx), `${tag} لا عربي في صفحة غير عربية`);
    else { const latin = (fx.match(/[A-Za-z]{3,}/g) || []).filter((w) => !["SABER", "DIGITAL", "PRO", "Google", "Apple"].includes(w) && !/^(EN|AR|FR)$/.test(w)); ok(latin.length === 0, `${tag} لا لاتيني غريب في الصفحة العربية`, latin.join(",")); }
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
    await page.waitForSelector('[data-provider="google"]:not([hidden])', { timeout: 3000 }).catch(() => {});
    ok(await page.$('[data-provider="google"]:not([hidden])') !== null && await page.$('[data-provider="apple"]:not([hidden])') === null, `${tag} Google يظهر عند تفعيله وApple يبقى مخفياً`);
    await shot(page, `login-google-${lang}-${vname}`);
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
    await page.fill("input[name=code]", code); await Promise.all([page.waitForURL(/account\/account\/$/), page.click("button[type=submit]")]);
    await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sdp_session")), `${tag} بعد التأكيد: جلسة sdp_session`);
    ok(await page.evaluate(() => Object.keys(localStorage).every((k) => !/^alyssum_|^store_/.test(k))), `${tag} لا مفاتيح alyssum_*/store_*`);
    ok((await txt()).includes(email), `${tag} حسابي يعرض البريد`);

    /* ───── 5) مواقعي: فارغ ثم طلب ثم مراحل ───── */
    await page.waitForSelector('[data-list="sites"] .empty');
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
    await Promise.all([page.waitForURL(/account\/account\/$/), page.click("button[type=submit]")]); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !!localStorage.getItem("sdp_session")), `${tag} تذكّرني مفعَّل ⇒ localStorage`);
    await Promise.all([page.waitForURL(/account\/login\/$/), page.click('[data-act="signout"]')]); await page.waitForSelector("#app form");
    await page.fill("input[name=email]", email); await page.fill("input[name=password]", pw);
    await Promise.all([page.waitForURL(/account\/account\/$/), page.click("button[type=submit]")]); await page.waitForSelector(".tabs");
    ok(await page.evaluate(() => !localStorage.getItem("sdp_session") && !!sessionStorage.getItem("sdp_session")), `${tag} تذكّرني مطفأ ⇒ sessionStorage فقط`);

    /* الرابط في الصفحة العامة */
    const navLink = async () => { if (vname === "phone") await page.click(".menu-btn"); const a = page.locator("[data-acct]:visible").first(); await a.waitFor({ timeout: 5000 }); return a; };
    await page.goto(HOME(lang)); let nl = await navLink();
    ok((await nl.textContent()).length > 1 && (await nl.getAttribute("href")).includes("account/account"), `${tag} الصفحة العامة (${vname === "phone" ? "قائمة الهاتف" : "الترويسة"}): رابط «حسابي» بعد الدخول`);
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); }); await page.reload(); nl = await navLink();
    ok((await nl.getAttribute("href")).includes("account/login"), `${tag} الصفحة العامة: رابط «دخول» بلا جلسة`);
    await shot(page, `home-${lang}-${vname}`); await noOverflow("home");

    /* ───── 8) بلا جلسة ⇒ إعادة إلى الدخول ───── */
    await page.goto(P(lang, "account")); await page.waitForURL(/account\/login\/$/); ok(true, `${tag} حسابي بلا جلسة ⇒ الدخول`);

    /* ───── 9) تأكيد/استعادة بالـfragment: يُمسح ═ */
    await page.goto(P(lang, "verify")); await page.waitForSelector("#app .done");
    ok(/./.test(await page.$eval("#app .lead", (e) => e.textContent)) && await page.$('#app a[href*="login"]') !== null, `${tag} verify بلا رموز ⇒ رسالة + رابط الدخول`);
    await mock("/__mock/reset"); const su = await (await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "frag-" + lang + vname + "@test.local", password: pw }) })).json();
    const ver = await (await fetch(MOCK + "/auth/v1/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: su.email, type: "signup", token: "123456" }) })).json();
    await page.goto("about:blank"); await page.goto(P(lang, "verify") + "#access_token=" + ver.access_token + "&refresh_token=" + ver.refresh_token + "&expires_in=3600");
    await page.waitForURL(/account\/account\/$/, { timeout: 8000 }); ok(!/access_token/.test(page.url()), `${tag} verify: الرابط الاحتياطي ينجح والرمز يُمسح من الرابط`);
    await page.waitForSelector('[data-list="sites"] .empty, [data-staff]:not([hidden])', { timeout: 8000 });   // انتظر اكتمال تحميل الصفحة قبل مسح الجلسة (وإلا يحوّل استدعاء متأخر إلى الدخول)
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
    await mock("/__mock/set?google=1"); await page.goto(P(lang, "login")); await page.waitForSelector('[data-provider="google"]:not([hidden])');
    await Promise.all([page.waitForURL(/account\/account\/$/, { timeout: 8000 }), page.click('[data-provider="google"]')]); await page.waitForSelector(".tabs");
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
    await page.fill("input[name=code]", c); await Promise.all([page.waitForURL(/account\/account\/$/), page.click("button[type=submit]")]); ok(true, "[en] الرمز المعاد إرساله يؤكّد الحساب");
    await ctx.close();
  }

  /* ───── 12) حساب المدير: بطاقة «افتح لوحة التحكم» تأخذ إلى /admin.html بلا «مواقعي»؛ والتاجر العادي لا يراها ───── */
  for (const lang of ["en", "fr", "ar"]) {
    await mock("/__mock/reset"); const ctx = await br.newContext(VIEWS.phone); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    for (const [em, isStaff] of [["admin@test.local", true], ["merchant@test.local", false]]) {
      const su = await (await fetch(MOCK + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: "Passw0rd!x" }) })).json(); void su;
      const c = (await mock("/__mock/otp?email=" + encodeURIComponent(em))).code;
      await fetch(MOCK + "/auth/v1/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "signup", email: em, token: c }) });
      await page.goto(P(lang, "login")); await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* لا شيء */ } }); await page.reload(); await page.waitForSelector("input[name=email]");
      await page.fill("input[name=email]", em); await page.fill("input[name=password]", "Passw0rd!x"); await Promise.all([page.waitForURL(/account\/account\/$/), page.click("button[type=submit]")]);
      await page.waitForSelector(isStaff ? "[data-staff]:not([hidden])" : '[data-list="sites"] .empty', { timeout: 8000 });
      const st = await page.evaluate(() => { const s = document.querySelector("[data-staff]"), cu = document.querySelector("[data-cust]"), a = document.querySelector("[data-panel]"); return { staffShown: !!s && !s.hidden, custShown: !!cu && !cu.hidden, href: a ? a.getAttribute("href") : "", text: a ? a.textContent.trim() : "" }; });
      ok(st.staffShown === isStaff, `[${lang}] بطاقة المدير ${isStaff ? "تظهر للمدير" : "لا تظهر للتاجر العادي"}`);
      ok(st.custShown === !isStaff, `[${lang}] «مواقعي» ${isStaff ? "مخفية للمدير" : "ظاهرة للتاجر"}`);
      if (isStaff) { ok(st.href === "/admin.html", `[${lang}] الزر يأخذ إلى /admin.html`, st.href); ok(st.text.length > 3, `[${lang}] نص الزر مترجَم`, st.text); await shot(page, `account-staff-${lang}-phone`); }
      await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* لا شيء */ } });
    }
    ok(errs.length === 0, `[${lang}] لا أخطاء JS في صفحة المدير`, errs.slice(0, 2).join(" | "));
    await ctx.close();
  }

  await br.close(); srv.close(); fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`\nSDP account (على محاكاة): PASS=${pass} FAIL=${fail}`);
  if (fail) { console.log(failures.join("\n")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
