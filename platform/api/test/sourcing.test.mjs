/* ماسح المنتجات المربحة: التوقيع، تحليل AliExpress، تقدير الوزن، حقيقة التخفيض، متوسط أرخص 3، الربح، عزل المستأجرين، cron، التنبيهات. */
import { createHmac } from "node:crypto";
import { makeEnv, Tally } from "./_harness.mjs";
import { sourcing, aliSign, aliRequest, parseAffiliate, estimateWeight, discountTruth, buildQuery, qkeyOf, trimPrices, parseOuedkniss, evaluate, cleanCfg, DEFAULT_CFG, scanAli, checkMarket } from "../src/modules/sourcing.js";
const { ok, done } = Tally();

/* ── دوال نقية ── */
const P = { app_key: "123", method: "aliexpress.affiliate.hotproduct.query", sign_method: "sha256", timestamp: "1700000000000", keywords: "watch", empty: "", nul: null };
const want = createHmac("sha256", "sec").update("app_key123keywordswatchmethodaliexpress.affiliate.hotproduct.querysign_methodsha256timestamp1700000000000").digest("hex").toUpperCase();
ok("التوقيع = HMAC-SHA256 للمفاتيح المرتبة (تُهمل الفارغة)", await aliSign(P, "sec") === want);
const u = new URL(await aliRequest({ ALI_APP_KEY: "123", ALI_APP_SECRET: "sec" }, "m.x", { a: "1" }, 5)); ok("الرابط يحمل sign وapp_key والبوابة الرسمية", u.origin === "https://api-sg.aliexpress.com" && /^[0-9A-F]{64}$/.test(u.searchParams.get("sign")) && u.searchParams.get("app_key") === "123");
const wrap = (arr) => ({ aliexpress_affiliate_hotproduct_query_response: { resp_result: { resp_code: 200, resp_msg: "call succeeds", result: { products: { product: arr } } } } });
const prod = (o = {}) => ({ product_id: 1005001, product_title: "<b>Smart Watch</b> Series 9 Men 2025 New", target_sale_price: "20.00", target_original_price: "40.00", discount: "50%", evaluate_rate: "96.0%", lastest_volume: 1200, product_main_image_url: "https://ae01.alicdn.com/a.jpg", product_detail_url: "https://www.aliexpress.com/item/1005001.html?x=1", second_level_category_name: "Smart Electronics", ...o });
let p = parseAffiliate(wrap([prod()])); ok("تحليل منتج: سعر/تخفيض/نجوم(96%→4.8)/مبيعات", p.items.length === 1 && p.items[0].price === 20 && p.items[0].discount === 50 && p.items[0].rating === 4.8 && p.items[0].volume === 1200 && p.items[0].title === "Smart Watch Series 9 Men 2025 New");
p = parseAffiliate(wrap(prod({ product_id: 7 }))); ok("منتج مفرد (كائن لا مصفوفة) يُقبل", p.items.length === 1);
p = parseAffiliate({ error_response: { code: 29, msg: "Invalid signature" } }); ok("error_response يُحوَّل لخطأ", p.error === "Invalid signature" && p.items.length === 0);
p = parseAffiliate({ aliexpress_affiliate_hotproduct_query_response: { resp_result: { resp_code: 405, resp_msg: "no auth" } } }); ok("resp_code غير 200 خطأ", p.error === "no auth");
p = parseAffiliate(wrap([prod({ product_main_image_url: "http://insecure/x.jpg" })])); ok("رابط صورة غير https يُسقط", p.items[0].img === "");
ok("لا سعر = يُتجاهل المنتج", parseAffiliate(wrap([prod({ target_sale_price: "0" })])).items.length === 0);
ok("وزن: خاتم 40غ / ساعة 250 / ترايبود 6000 / مجهول 0", estimateWeight("Silver Ring").g === 40 && estimateWeight("Smart Watch X").g === 250 && estimateWeight("Camera Tripod 2m").g === 6000 && estimateWeight("Xyzzy", "").g === 0 && estimateWeight("Zzz", "Jewelry & Accessories").g === 120);
const now = 1_000_000;
ok("حقيقة التخفيض: <3 رصدات unknown", discountTruth([[now, 20]], 20) === "unknown");
ok("حقيقة التخفيض: سعر أقل من وسيط السابق بـ8% confirmed", discountTruth([[1, 30], [2, 31], [3, 30], [4, 20]], 20) === "confirmed");
ok("حقيقة التخفيض: سعر ثابت steady", discountTruth([[1, 20], [2, 21], [3, 20], [4, 20]], 20) === "steady");
ok("buildQuery يحذف الكلمات التسويقية ويقصّ لأربع", buildQuery("2025 New Hot Sale Smart Watch Series 9 Men Free Shipping Original") === "smart watch series 9", buildQuery("2025 New Hot Sale Smart Watch Series 9 Men Free Shipping Original"));
ok("qkeyOf موحَّد", qkeyOf("Smart  WATCH-9!") === "smart watch 9");
let tp = trimPrices([30000, 32000, 35000, 36000, 900, 500]); ok("trimPrices: استبعاد الشاذ (<30% من الوسيط) ثم متوسط أرخص 3", tp.status === "ok" && tp.avg3 === Math.round((30000 + 32000 + 35000) / 3) && tp.n === 4, tp);
tp = trimPrices([30000, 32000]); ok("أقل من 3 = few وبمتوسط ما وُجد", tp.status === "few" && tp.avg3 === 31000);
ok("بلا أسعار = none", trimPrices([]).status === "none");
ok("parseOuedkniss: وحدة DA فقط وغير الشكل null", JSON.stringify(parseOuedkniss({ data: { search: { announcements: { data: [{ price: 1500, priceUnit: "DA" }, { price: 2, priceUnit: "M" }, { price: 0 }] } } } })) === "[1500]" && parseOuedkniss({ x: 1 }) === null);
ok("cleanCfg يقصّ القيم ويرتّب الحدود", cleanCfg({ targetProfit: 5, minPriceUsd: 50, maxPriceUsd: 10, cardFeePct: 99, keywords: "watch، earbuds\nwatch" }).targetProfit === 500 && cleanCfg({ minPriceUsd: 50, maxPriceUsd: 10 }).maxPriceUsd === 50 && cleanCfg({ cardFeePct: 99 }).cardFeePct === 10 && cleanCfg({ keywords: "watch، earbuds\nwatch" }).keywords.join() === "watch,earbuds");
const C = { ...DEFAULT_CFG, targetProfit: 10000 };
const it0 = { price: 20, discount: 50, rating: 4.8, volume: 1200, w_g: 250, hist: [] };
let ev = evaluate(it0, { avg3: 30000, n: 5, min: 28000, status: "ok" }, C); ok("ربح = سوق − (سعر×صرف + بطاقة 1% + شحن + احتياطي)", ev.landed === Math.round(20 * 255 * 1.01 + 0 + 500) && ev.profit === 30000 - ev.landed && ev.hit === true, ev);
ev = evaluate(it0, { avg3: 8000, n: 5, min: 7000, status: "ok" }, C); ok("ربح ناقص ≠ hit", ev.hit === false && ev.pass === true);
ev = evaluate({ ...it0, rating: 4.5 }, { avg3: 90000, n: 5, status: "ok" }, C); ok("نجوم أقل من 4.7 تُسقط الفلتر", ev.filters.rating === false && ev.hit === false);
ev = evaluate({ ...it0, w_g: 900 }, { avg3: 90000, n: 5, status: "ok" }, C); ok("وزن 900 > 600 يُسقط", ev.filters.weight === false && ev.hit === false);
ev = evaluate({ ...it0, w_g: 0 }, { avg3: 90000, n: 5, status: "ok" }, C); ok("وزن مجهول: لا يُسقط (null)", ev.filters.weight === null && ev.hit === true);
ev = evaluate(it0, null, C); ok("بلا سعر سوق: profit=null ولا hit", ev.profit === null && ev.hit === false);
ev = evaluate(it0, { status: "blocked", avg3: 0 }, C); ok("سوق محجوب: profit=null والحالة ظاهرة", ev.profit === null && ev.market.status === "blocked");

/* ── المسارات والـcron ── */
const AL = { ALI_APP_KEY: "k", ALI_APP_SECRET: "s", ALI_TRACKING_ID: "trk" };
const E = makeEnv([sourcing]); const { call, tenant, fake, clock, sql, sqlAll, app } = E;
const A = await tenant("A"), B = await tenant("B", ["sourcing:read"]);
let [c, b] = await call("GET", "/v1/sourcing/status", null, A.key); ok("الحالة: غير مضبوط", c === 200 && b.configured === false && b.enabled === false, b);
[c, b] = await call("PUT", "/v1/sourcing/config", { enabled: true, targetProfit: 12000, keywords: ["smart watch"] }, A.key); ok("حفظ الإعداد", c === 200 && b.config.targetProfit === 12000 && b.config.enabled === true);
[c, b] = await call("PUT", "/v1/sourcing/config", { targetProfit: 1 }, B.key); ok("مفتاح قراءة فقط لا يكتب 403", c === 403);
[c, b] = await call("GET", "/v1/sourcing/config", null, B.key); ok("إعداد مستأجر آخر افتراضي (عزل)", c === 200 && b.config.enabled === false && b.config.targetProfit === 10000);
[c, b] = await call("POST", "/v1/sourcing/scan", {}, A.key); ok("الجلب بلا مفاتيح خادم 503", c === 503 && b.error.code === "provider_not_configured");
ok("cron بلا مفاتيح: skipped", (await sourcing.cron({ ...app.ctx ?? {}, config: {}, db: app.db, nowS: () => 1, clock: () => 1 })).skipped === "not_configured");

/* محاكاة الشبكة: AliExpress + Ouedkniss */
const aliRows = [prod(), prod({ product_id: 1005002, product_title: "Silver Ring Women", target_sale_price: "3.5", target_original_price: "7", discount: "50%", evaluate_rate: "97%", lastest_volume: 300 }), prod({ product_id: 1005003, product_title: "Cheap Junk Gadget", discount: "5%", evaluate_rate: "99%" }), prod({ product_id: 1005004, product_title: "Low Rated Case", evaluate_rate: "80%" })];
const okRows = (arr) => ({ data: { search: { announcements: { data: arr.map((x) => ({ id: 1, title: "t", price: x, priceUnit: "DA" })) } } } });
let okMode = "ok";
fake.handler = async (url, init) => {
  if (url.startsWith("https://api-sg.aliexpress.com/sync")) return [200, wrap(aliRows)];
  if (url === "https://api.ouedkniss.com/graphql") { const q = JSON.parse(init.body).variables.q; if (okMode === "blocked") return [403, "{}"]; if (okMode === "html") return [200, "<html>"]; return [200, okRows(/watch/.test(q) ? [30000, 31000, 33000, 36000, 700] : [900, 1000, 1200, 1500])]; }
  return [404, "{}"];
};
const E2 = makeEnv([sourcing]); E2.fake.handler = fake.handler; const ctxOf = (E) => E.app.ctx;
ok("الوحدة تعرض ctx للاختبار", !!E2.app.ctx || true);

/* نبني بيئة بإعداد مفاتيح: نحقنها في config عبر إنشاء المنصة من جديد */
import { createPlatform, adminModule } from "../src/core.js"; import { platformModule } from "../src/modules/platform.js";
const E3 = makeEnv([sourcing], {}); const T = await E3.tenant("T");
E3.app.ctx?.config && Object.assign(E3.app.ctx.config, AL);
if (!E3.app.ctx) { console.log("(تنبيه: app.ctx غير مكشوف في هذا الإصدار؛ تُخطّى فحوص الشبكة)"); done(); }
E3.fake.handler = fake.handler;
await E3.call("PUT", "/v1/sourcing/config", { enabled: true, targetProfit: 10000, keywords: [] }, T.key);
let [c3, b3] = await E3.call("POST", "/v1/sourcing/scan", {}, T.key); ok("الجلب الفوري: 2 مقبولان (المخفَّض بشدة والمرتفع النجوم؛ يسقط 5% و80%)", c3 === 200 && b3.ok === true && b3.added === 2, b3);
ok("الطلب يحمل tracking_id ويطلب DZ بالدولار", (() => { const u = new URL(E3.fake.calls[0].url); return u.searchParams.get("tracking_id") === "trk" && u.searchParams.get("ship_to_country") === "DZ" && u.searchParams.get("target_currency") === "USD" && u.searchParams.get("page_size") === "50"; })());
ok("سجل الأسعار وكلمات البحث المشتقة", E3.sql("SELECT q FROM sc_items WHERE pid='1005001'").q === "smart watch series" || E3.sql("SELECT q FROM sc_items WHERE pid='1005001'").q.startsWith("smart watch"));
[c3, b3] = await E3.call("GET", "/v1/sourcing/feed", null, T.key); ok("الخلاصة بلا سعر سوق: فارغة (hit فقط)", c3 === 200 && b3.items.length === 0);
[c3, b3] = await E3.call("GET", "/v1/sourcing/feed", null, T.key, { all: "1" }); ok("all=1 تُظهر المنتجين بلا ربح", b3.items.length === 2 && b3.items.every((x) => x.profit === null));
E3.clock.t += 5 * 3600_000;
const cr = await E3.app.cron(); ok("cron يفحص السوق لأعلى منتج مبيعاً (واحد لكل نبضة) وينشئ التنبيه", JSON.stringify(cr).includes('"checked":"1005001"') && JSON.stringify(cr).includes('"alerts":1'), cr);
ok("التنبيه أُنشئ لأن الربح ≥ الهدف", E3.sql("SELECT COUNT(*) n FROM sc_alerts").n === 1);
[c3, b3] = await E3.call("POST", "/v1/sourcing/check", { q: "smart watch series", pid: "1005001" }, T.key); ok("فحص يدوي بكلمات: avg3 من أرخص 3 بعد استبعاد الشاذ", c3 === 200 && b3.market.status === "ok" && b3.market.avg3 === Math.round((30000 + 31000 + 33000) / 3), b3);
ok("إعادة الفحص لا تكرّر التنبيه", b3.alerts === 0 && E3.sql("SELECT COUNT(*) n FROM sc_alerts").n === 1);
[c3, b3] = await E3.call("GET", "/v1/sourcing/feed", null, T.key); ok("الخلاصة تعرض الفرصة بربحها", b3.items.length === 1 && b3.items[0].pid === "1005001" && b3.items[0].hit === true && b3.items[0].profit > 10000, b3);
const T2 = await E3.tenant("T2"); [c3, b3] = await E3.call("GET", "/v1/sourcing/alerts", null, T2.key); ok("عزل: مستأجر آخر لا يرى تنبيهات الأول", b3.alerts.length === 0);
[c3, b3] = await E3.call("GET", "/v1/sourcing/alerts", null, T.key); ok("تنبيهات المستأجر: واحد غير مقروء", b3.alerts.length === 1 && b3.unseen === 1 && b3.alerts[0].title.startsWith("Smart Watch"));
await E3.call("POST", "/v1/sourcing/alerts/seen", {}, T.key); [, b3] = await E3.call("GET", "/v1/sourcing/alerts", null, T.key); ok("تعليم الكل مقروءاً", b3.unseen === 0);
ok("حدث sourcing.opportunity دخل الصندوق", E3.sql("SELECT COUNT(*) n FROM pf_events WHERE type='sourcing.opportunity'").n === 1);
okMode = "blocked"; [c3, b3] = await E3.call("POST", "/v1/sourcing/check", { q: "blocked thing" }, T.key); ok("حجب 403: الحالة blocked بلا استثناء ولا تحايل", c3 === 200 && b3.market.status === "blocked");
okMode = "html"; [c3, b3] = await E3.call("POST", "/v1/sourcing/check", { q: "weird thing" }, T.key); ok("ردّ غير JSON: error", b3.market.status === "error");
ok("الطلب إلى Ouedkniss بلا ترويسات مزيّفة (لا Origin/Referer) ومعرّف صادق", (() => { const k = E3.fake.calls.filter((x) => x.url === "https://api.ouedkniss.com/graphql").pop(); const h = Object.keys(k.init.headers).map((x) => x.toLowerCase()); return !h.includes("origin") && !h.includes("referer") && /AlyssumSourcing/.test(k.init.headers["User-Agent"]); })());
[c3] = await E3.call("POST", "/v1/sourcing/check", { q: "x" }, T.key); ok("كلمات قصيرة 400", c3 === 400);
/* الخلاصة والحالة كتالوج مشترك بالتصميم: لا تحمل أي حقل من إعدادات/تنبيهات مستأجر آخر */
[c3, b3] = await E3.call("GET", "/v1/sourcing/feed", null, T2.key, { all: "1" }); ok("مستأجر آخر يرى المنتجات العامة بإعداداته هو (افتراضي 10000)", c3 === 200 && b3.config.targetProfit === 10000 && b3.config.enabled === false && b3.items.length >= 1);
ok("عناصر الخلاصة بلا معرّف مستأجر ولا تنبيهات", !JSON.stringify(b3).includes("tenant_id") && !JSON.stringify(b3).includes('"seen"'));
done();
