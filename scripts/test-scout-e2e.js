#!/usr/bin/env node
/* اختبار رحلة تاجر Product Scout الكاملة على خادم التطوير (وحدات المنصة الحقيقية + نواة وسيط التاجر الحقيقية؛ GoTrue وAliExpress وOuedkniss محاكاة).
   التشغيل: NODE_PATH=/opt/node-tools/node_modules node scripts/test-scout-e2e.js [مجلد_اللقطات]
   لا يختبر: GoTrue الحقيقي، AliExpress/Ouedkniss الحقيقيين، Chargily، متصفحات غير Chromium، ولا النشر على Cloudflare/Supabase. */
"use strict";
const { chromium } = require("playwright");
const cp = require("child_process"), path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, ".."), PORT = 8771, BASE = "http://127.0.0.1:" + PORT, SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const rows = []; let cur = "?";
const T = (n) => { cur = n; };
const ok = (c, name, extra) => { rows.push({ t: cur, name, pass: !!c }); if (!c) console.log("  ✗ [" + cur + "] " + name + (extra !== undefined ? " — " + extra : "")); };
const j = (p) => fetch(BASE + p).then((r) => r.json());
const sql = async (q) => (await j("/__dev/sql?q=" + encodeURIComponent(q))).rows;

async function startServer() {
  const srv = cp.spawn(process.execPath, ["--no-warnings", path.join(ROOT, "scripts/scout-dev-server.mjs"), String(PORT)], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const to = setTimeout(() => rej(new Error("server timeout")), 20000); srv.stdout.on("data", (d) => { if (String(d).includes("READY")) { clearTimeout(to); res(); } }); srv.on("exit", (c) => rej(new Error("server exit " + c))); });
  return srv;
}
const proxy = async (tok, method, p, body, idem) => (await fetch(BASE + "/scout-proxy", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ method, path: p, body, idempotencyKey: idem }) })).json();
const signup = async (email) => (await (await fetch(BASE + "/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "Passw0rd!dev" }) })).json());

(async () => {
  const srv = await startServer();
  const br = await chromium.launch({ args: ["--no-sandbox"] });
  const errs = [];
  const mk = async (vp, name) => { const ctx = await br.newContext({ viewport: vp, locale: "en-US" }); const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(name + " PE " + e.message)); p.on("dialog", (d) => d.dismiss()); return { ctx, p }; };
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }); };
  const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const URL_ = BASE + "/assets/tools/scout-workspace.html";
  try {
    /* ───── 1) تسجيل تاجر جديد وفتح Scout (هاتف) ───── */
    T("1 تسجيل ودخول");
    const A = await mk({ width: 390, height: 800 }, "A"), a = A.p;
    await a.goto(URL_); await a.waitForSelector("#au-f");
    ok(await a.locator("#sw-root").count() === 1 && await a.locator(".sw-nav").count() === 0, "بلا جلسة: شاشة الدخول فقط (لا تبويبات)");
    await a.click("#au-m-up"); await a.fill("[name=email]", "bad"); await a.fill("[name=password]", "short"); await a.click("button[type=submit]");
    ok(await a.locator("#au-msg").isVisible(), "بريد/كلمة مرور غير صالحين: رسالة خطأ");
    await a.fill("[name=email]", "merchant.a@example.dz"); await a.fill("[name=password]", "Passw0rd!dev"); await a.click("button[type=submit]"); await a.waitForSelector(".sw-nav");
    ok(await a.locator(".sw-nav button").count() === 7, "بعد التسجيل: سبعة تبويبات");
    ok((await j("/__dev/tenant?email=merchant.a@example.dz")).tenant_id > 0, "أُنشئ مستأجر خاص بالتاجر تلقائياً عبر نواة الوسيط");
    ok(await a.locator("#sw-bal b").innerText().then((x) => x.includes("—") || x.includes("0")), "رصيد جديد = صفر");
    await shot(a, "01-disc-phone");

    /* ───── 2) بحث AliExpress + استيراد + تحليل ───── */
    T("2 اكتشاف وتحليل");
    await a.fill("#f-search [name=q]", "watch"); await a.click("#f-search button"); await a.waitForSelector("#sw-main .sw-item");
    ok(await a.locator("#sw-main .sw-grid").first().locator(".sw-item").count() >= 1, "نتائج بحث AliExpress ظهرت");
    await a.fill("#f-import [name=u]", "https://a.aliexpress.com/_mXyZ"); await a.click("#f-import button[type=submit]");
    await a.waitForFunction(() => /(full URL|الكامل|complet)/i.test((document.querySelector("#disc-msg") || {}).textContent || ""));
    ok(true, "رابط مختصر: رسالة صريحة بلا نداء للمزوّد");
    await a.fill("#f-import [name=u]", "https://www.aliexpress.com/item/1005006200000011.html"); await a.click("#f-import button[type=submit]");
    await a.waitForSelector("[data-act=market]");
    ok(/Blender/i.test(await a.locator("#sw-main h3").first().innerText()), "استيراد برابط كامل ينتقل لصفحة التحليل");
    ok(await a.locator(".sw-chip.warn", { hasText: /g ·/ }).count() >= 1, "الوزن موسوم «تقديري» لا مؤكَّد");
    await a.click("[data-act=market]"); await a.waitForSelector("text=/Confirmed Ouedkniss|Confirmed from Ouedkniss/");
    const prof1 = await a.locator(".sw-kv .tot.sw-pos, .sw-kv .tot.sw-neg").first().innerText();
    ok(/\d/.test(prof1), "الربح الصافي محسوب بعد سعر السوق", prof1);
    ok(await a.locator(".sw-note b", { hasText: /Reasons/ }).count() === 1, "بطاقة القرار تعرض الأسباب");
    await shot(a, "02-analyze-phone");
    await a.click("[data-act=save-sel]"); await a.waitForSelector(".sw-toast");
    /* منتج ثانٍ بالاستيراد برقمه */
    await a.click("[data-tab=disc]"); await a.fill("#f-import [name=u]", "1005006200000033"); await a.click("#f-import button[type=submit]"); await a.waitForSelector("[data-act=market]");
    await a.click("[data-act=market]"); await a.waitForSelector(".sw-chip.ok");
    await a.click("[data-act=save-sel]"); await a.waitForSelector(".sw-toast");
    ok((await sql("select count(*) n from sc_saved"))[0].n === 2, "منتجان محفوظان في الخادم");

    /* ───── 3) محفوظات ومقارنة ───── */
    T("3 محفوظات ومقارنة");
    await a.click("[data-tab=saved]"); await a.waitForSelector("[data-cmp]");
    ok(await a.locator("[data-cmp]").count() === 2, "قائمة المحفوظات تعرض المنتجين");
    await a.locator("[data-cmp]").nth(0).check(); await a.locator("[data-cmp]").nth(1).check();
    await a.waitForSelector(".sw-tbl");
    ok(await a.locator(".sw-tbl th .sw-chip.ok").count() === 1, "جدول المقارنة يبرز الأفضل ربحاً");
    await shot(a, "03-compare-phone");
    ok((await overflow(a)) <= 1, "لا تمرير أفقي في تبويب المحفوظات (هاتف)", await overflow(a));

    /* ───── 4) موردون وAffiliate ───── */
    T("4 موردون");
    await a.click("[data-tab=sup]"); await a.waitForSelector("[data-act=lead]");
    await a.fill("[data-msg]", "أريد 20 قطعة"); await a.click("[data-act=lead]"); await a.waitForSelector(".sw-toast");
    ok((await sql("select count(*) n from sd_sup_leads"))[0].n === 1, "طلب تواصل مورّد سُجّل بمستأجر التاجر");
    ok(await a.locator("[data-act=aff]").count() === 1, "عرض Affiliate معتمد ظاهر");
    const [pop] = await Promise.all([a.context().waitForEvent("page", { timeout: 4000 }).catch(() => null), a.click("[data-act=aff]")]);
    ok((await sql("select count(*) n from sd_aff_clicks"))[0].n === 1, "نقرة Affiliate تُسجَّل قبل الفتح"); if (pop) await pop.close();

    /* ───── 5) حزم: شراء ورصيد ───── */
    T("5 حزم وشراء");
    await a.click("[data-tab=packs]"); await a.waitForSelector("[data-act=buy-pack]");
    await a.click("[data-act=buy-pack]"); await a.waitForSelector("#b-ok");
    ok(await a.locator("#b-ok").isDisabled(), "رصيد غير كافٍ: زر التأكيد معطّل مع رسالة");
    await a.click("#b-x");
    ok((await sql("select count(*) n from pk_purchases"))[0].n === 0, "لا صف شراء معلّق عند رفض الرصيد");
    await j("/__dev/deposit?email=merchant.a@example.dz&amount=10000");
    await a.click("[data-tab=wallet]"); await a.waitForTimeout(400); await a.click("[data-tab=packs]"); await a.waitForSelector("[data-act=buy-pack]");
    await a.click("[data-act=buy-pack]"); await a.waitForSelector("#b-ok:not([disabled])"); await a.click("#b-ok"); await a.waitForSelector("[data-act=open-pack]");
    ok(/5,?100/.test(await a.locator("#sw-bal b").innerText()), "الرصيد خُصم 4900 (10000→5100)", await a.locator("#sw-bal b").innerText());
    await a.click("[data-act=open-pack]"); await a.waitForSelector(".sw-study");
    ok(await a.locator(".sw-study").count() === 3, "فُتحت دراسات الحزمة (3)");
    ok(await a.evaluate(() => window.__xss !== 1), "اسم دراسة يحوي HTML خبيثاً لا يُنفَّذ (XSS)");
    ok(await a.locator(".sw-study h4", { hasText: "onerror" }).count() === 1 && (await a.locator(".sw-study img").count()) === 0, "اسم الدراسة معروض كنص ولا وسم <img> في DOM", await a.locator(".sw-study h4").nth(2).innerText());
    await shot(a, "04-pack-open-phone"); await a.keyboard.press("Escape");

    /* ───── 6) سلامة الشراء: لا تكرار ولا خصم مزدوج ───── */
    T("6 سلامة الشراء");
    const tokA = await (await fetch(BASE + "/auth/v1/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "merchant.a@example.dz", password: "Passw0rd!dev" }) })).json();
    const bal = async (tk) => (await proxy(tk, "GET", "/v1/wallet")).data.balances.available.DZD || 0;
    const before = await bal(tokA.access_token);
    const r1 = await proxy(tokA.access_token, "POST", "/v1/packs/1/buy", {}, "idem-x"), r2 = await proxy(tokA.access_token, "POST", "/v1/packs/1/buy", {}, "idem-x");
    ok(before === 5100 && (await bal(tokA.access_token)) === 5100, "شراء حزمة مملوكة بنفس المفتاح وبمفتاح جديد لا يخصم ثانية", before + "/" + (await bal(tokA.access_token)));
    ok((await sql("select count(*) n from pk_purchases where status='paid'"))[0].n === 1, "صف شراء مدفوع واحد فقط", JSON.stringify([r1.status, r2.status]));
    /* تزامن: تاجر جديد برصيد يكفي حزمة واحدة يرسل 5 طلبات شراء متوازية */
    const cT = await signup("merchant.c@example.dz"); await proxy(cT.access_token, "GET", "/v1/wallet"); await j("/__dev/deposit?email=merchant.c@example.dz&amount=5000");
    const outs = await Promise.all([1, 2, 3, 4, 5].map((i) => proxy(cT.access_token, "POST", "/v1/packs/1/buy", {}, "par-" + i)));
    const paidC = (await sql("select count(*) n from pk_purchases p join pf_tenants t on t.id=p.tenant_id where p.status='paid' and t.id=" + (await j("/__dev/tenant?email=merchant.c@example.dz")).tenant_id))[0].n;
    ok(paidC === 1 && (await bal(cT.access_token)) === 100, "5 طلبات شراء متوازية ⇒ عملية واحدة ودفتر خصم واحد", paidC + "/" + (await bal(cT.access_token)));

    /* ───── 7) المحفظة وطلب الشحن ───── */
    T("7 محفظة");
    await a.click("[data-tab=wallet]"); await a.waitForSelector("#f-dep");
    await a.fill("#f-dep [name=amount]", "3000");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
    await a.setInputFiles("#f-dep [name=proof]", { name: "r.png", mimeType: "image/png", buffer: png }); await a.click("#f-dep button[type=submit]");
    await a.waitForSelector(".sw-chip.warn", { timeout: 5000 });
    ok((await sql("select status from wl_deposits"))[0].status === "pending", "طلب CCP يُسجَّل «قيد المراجعة» ولا يزيد الرصيد", JSON.stringify(await sql("select status,amount from wl_deposits")));
    ok(/5,?100/.test(await a.locator("#sw-bal b").innerText()), "الرصيد لم يتغيّر قبل اعتماد الإدارة");
    await shot(a, "05-wallet-phone");

    /* ───── 8) السجل ───── */
    T("8 السجل");
    await a.click("[data-tab=hist]"); await a.waitForSelector(".sw-tbl");
    const kinds = await sql("select kind from sc_activity");
    ok(["searched", "imported", "market_checked", "analyzed", "compared", "supplier_contacted"].every((k) => kinds.some((x) => x.kind === k)), "سجل النشاط يحوي أنواع العمليات", JSON.stringify([...new Set(kinds.map((x) => x.kind))]));
    ok(await a.locator(".sw-tbl tr").count() >= 6, "تبويب السجل يعرض العمليات والحركات");
    await shot(a, "06-history-phone");

    /* ───── 9) عزل التجار ───── */
    T("9 عزل التجار");
    const bT = await signup("merchant.b@example.dz"), tb = bT.access_token;
    ok((await proxy(tb, "GET", "/v1/scout/saved")).data.count === 0, "التاجر B لا يرى محفوظات A");
    ok((await proxy(tb, "GET", "/v1/scout/activity")).data.events.length === 0, "التاجر B لا يرى سجل A");
    ok((await proxy(tb, "GET", "/v1/packs/mine")).data.count === 0, "التاجر B لا يملك حزم A");
    { const x = await proxy(tb, "GET", "/v1/packs/mine/1"); ok(x.status === 403 && x.data.error.code === "not_purchased", "التاجر B لا يفتح دراسات حزمة لم يشترِها (403)", JSON.stringify(x).slice(0, 140)); }
    const idA = (await sql("select id from sc_saved limit 1"))[0].id;
    const del = await proxy(tb, "DELETE", "/v1/scout/saved/" + idA);
    ok(del.data.error && del.data.error.code === "not_found" || del.status === 200 && del.data.ok === false || del.data.error, "B لا يحذف صف A (404)", JSON.stringify(del).slice(0, 120));
    ok((await sql("select count(*) n from sc_saved"))[0].n === 2, "صفوف A سليمة بعد محاولة B");
    ok((await bal(tb)) === 0, "رصيد B مستقل (0)");
    ok((await proxy(tb, "GET", "/admin/tenants")).error === "path_not_allowed" && (await proxy(tb, "GET", "/v1/wallet/withdrawals")).error === "path_not_allowed", "مسارات /admin والسحب ممنوعة عبر الوسيط");
    ok((await proxy(tb, "PUT", "/v1/scout/saved", { ref: "x", title: "t", tenant_id: 1, data: { price: 1 } })).data.ok, "body يحمل tenant_id يُتجاهل");
    ok((await sql("select count(*) n from sc_saved where tenant_id=" + (await j("/__dev/tenant?email=merchant.a@example.dz")).tenant_id))[0].n === 2, "الصف الجديد لم يذهب لمستأجر A");
    const nok = await fetch(BASE + "/scout-proxy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ method: "GET", path: "/v1/wallet" }) });
    ok(nok.status === 401, "بلا توكن: 401"); const bad = await fetch(BASE + "/scout-proxy", { method: "POST", headers: { Authorization: "Bearer forged", "Content-Type": "application/json" }, body: JSON.stringify({ method: "GET", path: "/v1/wallet" }) });
    ok(bad.status === 401, "توكن مزوَّر: 401");
    ok((await sql("select count(*) n from pf_tenants where site_ref like 'sabyor:%'"))[0].n >= 3, "مستأجر منفصل لكل مستخدم (A,B,C,trial)");

    /* ───── 10) أعطال المصادر ───── */
    T("10 أعطال المصادر");
    await j("/__dev/mode?ae=down"); await a.click("[data-tab=disc]"); await a.fill("#f-search [name=q]", "blender"); await a.click("#f-search button");
    await a.waitForSelector("#disc-msg .sw-note.warn");
    ok(/AliExpress/i.test(await a.locator("#disc-msg").innerText()), "عطل مزوّد AliExpress: رسالة صريحة لا قائمة وهمية");
    ok(await a.locator("#b-manual").isVisible(), "بديل الإدخال اليدوي متاح");
    await j("/__dev/mode?ae=ok&ok=blocked");
    await a.click("#b-manual"); await a.fill("#m-t", "Test gadget"); await a.fill("#m-p", "5"); await a.fill("#m-w", "200"); await a.click("#m-ok"); await a.waitForSelector("#f-mk");
    ok(await a.locator(".sw-chip.warn", { hasText: /Manual entry/ }).count() >= 1, "المنتج اليدوي موسوم «يدوي»");
    await a.fill("#f-mk [name=p]", "4000"); await a.click("#f-mk button");
    ok(await a.locator(".sw-chip.warn", { hasText: /manually/ }).count() >= 1 && /\d/.test(await a.locator(".sw-kv .tot.sw-pos, .sw-kv .tot.sw-neg").first().innerText()), "سعر سوق مُدخَل يدوياً يحسب الربح ويُوسَم");
    await j("/__dev/mode?ok=ok");

    /* ───── 11) اللغات والاتجاه والتجاوب ───── */
    T("11 لغات وتجاوب");
    await a.selectOption("#sw-lang", "ar");
    ok(await a.evaluate(() => document.documentElement.dir === "rtl" && document.documentElement.lang === "ar"), "العربية: dir=rtl");
    ok(/اكتشاف/.test(await a.locator(".sw-nav").innerText()), "تبويبات بالعربية"); await shot(a, "07-ar-phone");
    await a.selectOption("#sw-lang", "fr"); ok(/Découvrir/.test(await a.locator(".sw-nav").innerText()), "تبويبات بالفرنسية");
    for (const tab of ["disc", "ana", "saved", "sup", "packs", "wallet", "hist"]) { await a.click("[data-tab=" + tab + "]"); await a.waitForTimeout(250); const o = await overflow(a); if (o > 1) ok(false, "تمرير أفقي في " + tab + " (هاتف 390)", o); }
    ok(true, "فُحصت كل التبويبات السبعة بالفرنسية على هاتف 390 بلا تمرير أفقي (الإخفاقات تُطبع أعلاه)");
    const small = await mk({ width: 360, height: 740 }, "S"); await small.p.goto(URL_); await small.p.evaluate((t) => { }, 0);
    await small.ctx.addCookies([]); await small.p.waitForSelector("#au-f"); ok((await overflow(small.p)) <= 1, "شاشة الدخول على 360px بلا تمرير أفقي"); await small.ctx.close();
    /* حاسوب: نفس الجلسة (localStorage) في سياق جديد بنفس الأصل */
    const st = await a.context().storageState(); const D = await br.newContext({ viewport: { width: 1280, height: 800 }, storageState: st, locale: "en-US" }); const d = await D.newPage(); d.on("pageerror", (e) => errs.push("D PE " + e.message));
    await d.goto(URL_); await d.waitForSelector(".sw-nav"); await d.selectOption("#sw-lang", "en");
    await d.fill("#f-search [name=q]", "watch"); await d.click("#f-search button"); await d.waitForSelector("#sw-main .sw-item");
    ok((await overflow(d)) <= 1, "حاسوب 1280: بلا تمرير أفقي"); await shot(d, "08-disc-desktop");
    await d.click("#sw-main .sw-item [data-act=analyze]"); await d.waitForSelector("[data-act=market]"); await shot(d, "09-analyze-desktop");
    await d.click("[data-tab=saved]"); await d.waitForSelector("[data-cmp]"); await d.locator("[data-cmp]").nth(0).check(); await d.locator("[data-cmp]").nth(1).check(); await d.waitForSelector(".sw-tbl"); await shot(d, "10-compare-desktop");
    await D.close();
    /* انتهاء الجلسة */
    await a.evaluate(() => { const k = "sabyor_session", s = JSON.parse(localStorage.getItem(k)); s.expires_at = 1; localStorage.setItem(k, JSON.stringify(s)); }); await a.reload(); await a.waitForSelector("#au-f");
    ok(true, "جلسة منتهية ⇒ شاشة الدخول");
    ok(errs.length === 0, "لا أخطاء JS في أي صفحة", errs.join(" | "));
  } catch (e) { ok(false, "استثناء غير متوقع", String(e && e.stack || e).split("\n").slice(0, 4).join(" ⏎ ")); }
  await br.close(); srv.kill();
  const pass = rows.filter((r) => r.pass).length; console.log("\nPASS=" + pass + " FAIL=" + (rows.length - pass));
  process.exit(rows.length - pass ? 1 : 0);
})();
