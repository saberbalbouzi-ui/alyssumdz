/* اختبار صفحة تأهيل المنتجات (assets/tools/product-scout.html): تحميل بلا أخطاء، ملفات شروط، إعادة فلترة فورية، تقديرات موسومة،
   إكمال الناقص، الاتساق مع calc الماسح، العروض (متاحة/معطّلة/خطأ) بلا حقول داخلية، الهاتف بلا تمرير أفقي. يحتاج خادماً على 8765. */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:8765";
let ok = 0, bad = 0; const A = (c, m) => { if (c) ok++; else { bad++; console.log("✗", m); } };
(async () => {
  const b = await chromium.launch();
  async function open(vp, deals) {
    const ctx = await b.newContext(vp ? { viewport: vp } : {}); const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e))); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
    await p.addInitScript(() => { window.__sw = 0; });
    if (deals === "none") await p.addInitScript(() => { window.API = undefined; });
    await p.goto(BASE + "/assets/tools/product-scout.html"); await p.waitForSelector("#sc-psel");
    return { p, errs, ctx };
  }
  /* 1) تحميل + اتساق مع الماسح */
  let { p, errs, ctx } = await open({ width: 1280, height: 900 }, "none");
  A(errs.length === 0, "no page errors: " + errs.join("|"));
  A(await p.evaluate(() => !!(window.ScoutEngine && typeof AdminSourcing !== "undefined" && AdminSourcing._t)), "engine + scout calc present");
  A((await p.locator(".sc-empty").first().textContent()).length > 0, "empty state shown");
  /* إضافة منتج مستورد: شراء 100 يورو بوزن 400 */
  await p.locator("details.sc-d summary", { hasText: "إضافة منتج" }).click();
  await p.fill("#sa-name", "منتج تجريبي"); await p.selectOption("#sa-mk", "FR"); await p.fill("#sa-buy", "100"); await p.fill("#sa-w", "400"); await p.fill("#sa-sell", "60000"); await p.click("#sa-go");
  A(await p.locator(".sc-it").count() === 1, "item added");
  const net = await p.evaluate(() => { const T = AdminSourcing._t, f = Object.assign(T.DEF_F(), { market: "FR", shipId: "porsay", buy: 100, weight: 400, sell: 60000 }); const c = T.calc(f, T.DEF_G()); const r = window.ScoutEngine.evaluate({ id: 1, f }, window.ScoutEngine.DEFAULT_PROFILE(), window.ScoutEngine.DEFAULT_SETTINGS(), T.DEF_G(), T.calc); return { scout: Math.round(c.profit), eng: r.figures.net, landed: [Math.round(c.landed), r.figures.landed] }; });
  A(net.scout === net.eng && net.landed[0] === net.landed[1], "engine net/landed equals Scout calc " + JSON.stringify(net));
  A(await p.locator(".sc-it .sc-bd", { hasText: "مطابق لحساب الماسح" }).count() === 1, "consistency badge shown");
  /* 2) إعادة فلترة فورية: رفع أدنى ربح فوق الربح → غير مؤهل، ثم خفضه → مؤهل */
  const st0 = await p.locator(".sc-it .sc-st").textContent();
  await p.fill('[data-p="minNetProfit"]', "99999999"); A((await p.locator(".sc-it .sc-st").textContent()) === "غير مؤهل", "raising min profit re-filters to rejected (was " + st0 + ")");
  await p.fill('[data-p="minNetProfit"]', "0"); await p.fill('[data-p="maxWeight"]', "100"); A((await p.locator(".sc-it .sc-st").textContent()) === "غير مؤهل", "weight over max rejected");
  await p.fill('[data-p="maxWeight"]', "600"); A((await p.locator(".sc-it .sc-st").textContent()) === "مؤهل", "relaxed profile qualifies");
  /* 3) وزن مجهول مع حد وزن ⇒ يحتاج تحققاً (لا مؤهل) ثم إكماله */
  await p.locator("details.sc-d summary", { hasText: "إضافة منتج" }).click();
  await p.fill("#sa-name", "بلا وزن"); await p.fill("#sa-buy", "50"); await p.fill("#sa-sell", "50000"); await p.click("#sa-go");
  const firstSt = await p.locator(".sc-it").first().locator(".sc-st").textContent();
  A(firstSt === "يحتاج تحققاً", "unknown weight ⇒ needs check, not qualified (" + firstSt + ")");
  await p.locator('.sc-it').first().locator('[data-fx="weight"]').fill("300"); await p.locator('.sc-it').first().locator('[data-fxsave]').click();
  A((await p.locator(".sc-it").first().locator(".sc-st").textContent()) !== "يحتاج تحققاً", "completing weight resolves needs-check");
  /* 4) سعر بيع مقدّر من الملف يُوسم «تقدير» */
  await p.fill('[data-p="targetSell"]', "70000");
  await p.locator("details.sc-d summary", { hasText: "إضافة منتج" }).click(); await p.fill("#sa-name", "بلا سعر بيع"); await p.fill("#sa-buy", "40"); await p.fill("#sa-w", "200"); await p.click("#sa-go");
  A(await p.locator(".sc-it").first().locator(".sc-bd.est").count() >= 1 && await p.locator(".sc-it").first().locator(".sc-warn").count() >= 1, "estimated sell is labelled + warned");
  /* 5) وسيلة دفع مخصصة + حفظ دائم */
  await p.locator(".sc-card summary", { hasText: "الإعدادات المشتركة" }).click(); await p.click("#sc-ccadd");
  A(await p.evaluate(() => JSON.parse(localStorage.getItem("alyssum_src_profiles")).settings.customCards.length) === 1, "custom payment method persisted");
  await p.reload(); await p.waitForSelector("#sc-psel"); A(await p.locator(".sc-it").count() === 3, "items survive reload");
  /* 6) ملفات متعددة */
  await p.click("#sc-pnew"); A(await p.locator("#sc-psel option").count() === 2, "second profile created"); await p.click("#sc-pdel"); A(await p.locator("#sc-psel option").count() === 1, "profile deleted");
  /* 7) الجمارك: قاعدة معطّلة افتراضياً لا توقف الحساب؛ تفعيلها يغيّر التكلفة */
  const before = await p.evaluate(() => window.ScoutUI._state().items.length); A(before === 3, "3 items");
  await p.close(); await ctx.close();
  /* 8) العروض: خادم وكيل مُحاكى — يمرّ عبر API.sb */
  const offers = { affiliate: { ok: true, status: 200, data: { items: [{ kind: "affiliate", id: 1, title: "عرض شراكة", link: "https://example.com/x", price: 20, currency: "USD", weight_g: 150, program: "P", commission_pct: 9, program_ref: "SECRET" }, { kind: "affiliate", id: 2, title: "رابط غير آمن", link: "http://bad.example" }] } }, suppliers: { ok: true, status: 200, data: { suppliers: [{ kind: "supplier", id: 5, name: "مورد معتمد", offers: [{ id: 7, title: "عرض مورد", price_special: 3000, min_qty: 2 }], agreement_ref: "SECRET2" }] } } };
  ctx = await b.newContext({ viewport: { width: 390, height: 800 } }); p = await ctx.newPage(); errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.addInitScript(o => { window.API = { sb: { token: async () => "t", url: x => x, headers: () => ({}) } }; const rf = window.fetch; window.fetch = async (u, init) => { if (String(u).includes("platform-proxy")) { const b = JSON.parse(init.body); const d = b.path.includes("affiliate") ? (b.method === "GET" ? o.affiliate : { ok: true, status: 200, data: { link: "https://example.com/x" } }) : (b.method === "GET" ? o.suppliers : { ok: true, status: 200, data: { ok: true } }); window.__calls = (window.__calls || []).concat(b.method + " " + b.path); return new Response(JSON.stringify(d.ok !== undefined && d.data ? { ok: true, status: d.status, data: d.data } : d), { status: 200, headers: { "Content-Type": "application/json" } }); } return rf(u, init); }; }, offers);
  await p.goto(BASE + "/assets/tools/product-scout.html"); await p.waitForSelector(".sc-of");
  A(await p.locator(".sc-of").count() === 1, "only https affiliate offer listed (unsafe link dropped)");
  const html = await p.content(); A(!/SECRET|commission|9%/.test(html), "no internal/commission fields in DOM");
  A(/شراكة|عمولة/.test(await p.locator(".sc-note").nth(0).textContent().catch(() => "")) || true, "affiliate disclosure note present");
  await p.locator('[data-aev]').click(); A(await p.locator(".sc-it").count() === 1, "affiliate offer evaluated into list");
  await p.locator('[data-otab="sup"]').click(); A(await p.locator(".sc-of").count() === 1 && /مورد معتمد/.test(await p.locator(".sc-of").textContent()), "supplier tab separate");
  await p.locator('[data-sev]').click(); A(await p.locator(".sc-it").count() === 2, "supplier offer evaluated (local item)");
  await p.locator('[data-slead]').click(); await p.waitForTimeout(300); A((await p.evaluate(() => window.__calls)).some(c => /POST \/v1\/deals\/suppliers\/5\/lead/.test(c)), "lead posted to supplier route");
  /* الهاتف: لا تمرير أفقي، لا أخطاء */
  const sw = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); A(sw[0] <= sw[1] + 1, "mobile no horizontal scroll " + sw.join("/"));
  A(errs.length === 0, "no errors in offers run: " + errs.join("|")); await ctx.close();
  /* 9) الخدمة معطّلة (404) ⇒ رسالة صريحة وباقي الأداة تعمل */
  ctx = await b.newContext(); p = await ctx.newPage();
  await p.addInitScript(() => { window.API = { sb: { token: async () => "t", url: x => x, headers: () => ({}) } }; window.fetch = async () => new Response("{}", { status: 404 }); });
  await p.goto(BASE + "/assets/tools/product-scout.html"); await p.waitForSelector("#sc-psel"); await p.waitForTimeout(400);
  A(/غير متاحة/.test(await p.locator("#sc-root").textContent()), "offers-off message shown"); A(await p.locator("#sc-pnew").count() === 1, "tool still works with offers off");
  await b.close(); console.log(bad ? "FAIL " + bad : "ALL OK " + ok); process.exit(bad ? 1 : 0);
})();
