/* Product Packs — حزم دراسات تجارية مدفوعة: الشراء والصلاحيات وتسليم المحتوى وتحديث النسخ + قواعد الصدق */
import { makeEnv, Tally } from "./_harness.mjs";
import { wallet } from "../src/modules/wallet.js";
import { packs, cleanStudy, freshness } from "../src/modules/packs.js";
const { ok, done } = Tally();
const E = makeEnv([wallet, packs]); const { call, adm, tenant, db, sql, sqlAll } = E;
const A = await tenant("A"), B = await tenant("B"), R = await tenant("R", ["packs:read"]), S = await tenant("S", ["*"], "test"), N = await tenant("N");
const T = Math.floor(E.clock.t / 1000);
const study = (n, o = {}) => ({ name: n, category: "gadgets", summary: "ملخص", images: ["https://i.example.com/a.jpg", "http://bad.example.com/x.jpg"],
  source: { market: "AliExpress", url: "https://www.aliexpress.com/item/1.html", supplier: { name: "Store X", url: "https://store.example.com", verified: true, verified_at: T - 86400, note: "طلبية تجريبية" } },
  data_status: { buy: "confirmed", shipping: "estimated", landed: "estimated", market: "confirmed", sell: "estimated", profit: "estimated", demand: "unavailable", competition: "unavailable" },
  buy: { price: 4.5, currency: "USD", at: T - 3 * 86400 }, shipping: { cost_dzd: 600, method: "جوي" }, landed: { dzd: 1800 },
  market: { compare: [{ source: "Ouedkniss", price_dzd: 3500, url: "https://www.ouedkniss.com/x", at: T - 86400 }] }, sell: { suggested_dzd: 2900 },
  profit: { net_dzd: 700, margin_pct: 24, assumptions: ["سعر صرف 240", "إرجاع 10%"] }, demand: { level: "high", note: "SECRET-DEMAND" }, competition: { level: "low", note: "SECRET-COMP" },
  audience: "شباب", marketing_idea: "فيديو قصير", risks: { supply: "تأخر", shipping: "جمارك", quality: "غير مضمونة" }, confidence: { level: "medium", note: "" }, verified_at: T - 86400, ...o });
const leak = (j) => /SECRET-|Store X|AliExpress|Ouedkniss|aliexpress\.com|store\.example/.test(JSON.stringify(j));
const mkStudy = async (n, o) => { const [c, b] = await adm("POST", "/admin/packs/studies", study(n, o)); if (c !== 201) return console.log("mkStudy", c, b) || 0; await adm("POST", `/admin/packs/studies/${b.id}/status`, { status: "ready" }); return b.id; };
const fund = (t, amt, ref) => adm("POST", `/admin/wallet/${t.id}/deposit`, { amount: amt, ref });
const bal = async (k) => (await call("GET", "/v1/wallet", null, k))[1].balances;

/* 1) نقاء الدراسة وقواعد الصدق */
let [c, b] = await adm("POST", "/admin/packs/studies", study("سماعة", { data_status: { ...study("x").data_status, buy: "unavailable" } }));
ok("قسم «غير متوفر» يُفرَّغ في الخادم (لا اختلاق)", c === 201 && sql("SELECT body FROM pk_study_versions WHERE study_id=?", b.id).body.includes('"buy":{}'), b);
[c, b] = await adm("POST", "/admin/packs/studies", study("x", { profit: { net_dzd: 500, margin_pct: 10, assumptions: [] } })); ok("الربح بلا افتراضات مكتوبة مرفوض (400)", c === 400 && b.error.code === "assumptions_required", b);
[c, b] = await adm("POST", "/admin/packs/studies", study("x", { buy: { price: 0, at: 0 } })); ok("سعر شراء بلا تاريخ/قيمة مرفوض (400)", c === 400, b);
[c] = await adm("POST", "/admin/packs/studies", study("")); ok("بلا اسم مرفوض", c === 400);
const cs = cleanStudy(study("<b>س</b>"));
ok("الصور https فقط والنص ينظَّف من وسوم", cs.images.length === 1 && cs.images[0].startsWith("https://") && !cs.name.includes("<"));
ok("القيم غير المعرّفة في data_status تُعامَل غير متوفرة", cleanStudy(study("y", { data_status: { buy: "confirmed", bogus: "confirmed" } })).data_status.demand === "unavailable");
ok("طراوة البيانات: ≤30 يوماً/≤90/أقدم/مجهول", freshness(T - 86400, T) === "fresh" && freshness(T - 40 * 86400, T) === "aging" && freshness(T - 100 * 86400, T) === "stale" && freshness(0, T) === "unknown");
const draftId = (await adm("POST", "/admin/packs/studies", study("مسودة")))[1].id;
[c, b] = await adm("POST", `/admin/packs/studies/${draftId}/status`, { status: "ready" }); ok("جاهزة ← تمر لأن الاكتمال متوفر", c === 200);
const incomplete = (await adm("POST", "/admin/packs/studies", study("ناقصة", { verified_at: 0, data_status: { buy: "unavailable" } })))[1].id;
[c, b] = await adm("POST", `/admin/packs/studies/${incomplete}/status`, { status: "ready" }); ok("دراسة ناقصة (بلا تحقق/سعر شراء) لا تصير جاهزة (409)", c === 409 && b.error.code === "study_incomplete", b);

/* 2) إنشاء الحزمة والتحقق قبل النشر */
const s1 = await mkStudy("منتج 1"), s2 = await mkStudy("منتج 2"), s3 = await mkStudy("منتج 3");
[c, b] = await adm("POST", "/admin/packs", { title: "حزمة 1", category: "gadgets", description: "ثلاث دراسات منتجات موثقة", price: 3500, items: [s1, s2, s3] }); const P = b.id; ok("إنشاء حزمة مسودة", c === 201 && P > 0, b);
[c] = await adm("POST", `/admin/packs/${P}/publish`, { note: "x" }); ok("نشر صالح", c === 201);
[c, b] = await adm("POST", "/admin/packs", { title: "فارغة", description: "وصف طويل كفاية", price: 3500, items: [] }); const Pe = b.id; [c, b] = await adm("POST", `/admin/packs/${Pe}/publish`, {}); ok("حزمة بلا دراسات لا تُنشر (409)", c === 409 && b.error.code === "pack_empty");
[c, b] = await adm("POST", "/admin/packs", { title: "بسعر خطأ", description: "وصف طويل كفاية", price: 5, items: [s1] }); [c, b] = await adm("POST", `/admin/packs/${b.id}/publish`, {}); ok("سعر خارج النطاق لا يُنشر (409)", c === 409 && b.error.code === "bad_price");
[c, b] = await adm("POST", "/admin/packs", { title: "مسودة دراسة", description: "وصف طويل كفاية", price: 3500, items: [incomplete] }); [c, b] = await adm("POST", `/admin/packs/${b.id}/publish`, {}); ok("دراسة غير جاهزة تمنع النشر (409)", c === 409 && b.error.code === "study_not_ready");
[c, b] = await adm("GET", `/admin/packs/${P}/preview`, null); ok("معاينة قبل الشراء: عدد وتغطية بلا أسماء", c === 200 && b.listing.count === 3 && !leak(b.listing) && b.listing.outline.buy === 3, b);
[c, b] = await adm("GET", `/admin/packs/${P}/preview`); ok("المعاينة لا تنشر نسخة جديدة", (await adm("GET", `/admin/packs/${P}`))[1].pack.version === 1);

/* 3) الصلاحيات */
[c] = await call("GET", "/v1/packs"); ok("بلا مفتاح ← 401", c === 401);
for (const [m, p] of [["GET", "/admin/packs"], ["POST", "/admin/packs"], ["GET", "/admin/packs/studies"], ["POST", `/admin/packs/${P}/publish`], ["GET", `/admin/packs/${P}/purchases`]]) { [c] = await call(m, p, {}, A.key); ok("مفتاح تاجر لا يدخل " + m + " " + p, c === 401 || c === 403); }
[c] = await call("GET", "/admin/packs"); ok("إدارة الحزم بلا توكن ← 401/403", c === 401 || c === 403);
[c, b] = await call("GET", "/v1/packs", null, A.key); ok("التاجر يرى الحزمة المنشورة", c === 200 && b.packs.length === 1 && b.packs[0].count === 3 && b.packs[0].owned === false, b);
ok("القائمة لا تكشف أسماء المنتجات ولا مصادرها ولا أرقامها", !leak(b) && !/"price_dzd"|net_dzd|margin_pct|"body"/.test(JSON.stringify(b)));
[c, b] = await call("GET", `/v1/packs/${P}`, null, A.key); ok("التفاصيل قبل الشراء بلا محتوى", c === 200 && !leak(b) && !("studies" in b) && b.pack.price === 3500);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, A.key); ok("المحتوى الكامل قبل الشراء ← 403 not_purchased", c === 403 && b.error.code === "not_purchased");
[c] = await call("POST", `/v1/packs/${P}/buy`, {}, R.key); ok("مفتاح قراءة فقط لا يشتري (403)", c === 403);
[c, b] = await call("GET", "/v1/packs", null, N.key); ok("مفتاح بلا نطاق packs:read — القائمة تعمل بمفتاح كامل", c === 200);
[c] = await call("GET", "/v1/packs/99999", null, A.key); ok("حزمة مجهولة ← 404", c === 404);
[c] = await call("GET", `/v1/packs/${Pe}`, null, A.key); ok("مسودة غير منشورة لا تُرى ← 404", c === 404);

/* 4) الشراء */
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key); ok("شراء بلا رصيد ← 409 insufficient_funds", c === 409 && b.error.code === "insufficient_funds", b);
ok("فشل الدفع لا يترك حق وصول ولا صفاً معلّقاً", sqlAll("SELECT * FROM pk_purchases").length === 0);
await fund(A, 10000, "BANK-A-1");
const platBefore = sql("SELECT COALESCE(SUM(balance),0) s FROM wl_accounts WHERE code='platform_fees'").s;
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key, {}, { "idempotency-key": "k1" }); ok("شراء من الرصيد ← 201", c === 201 && b.price === 3500 && b.version === 1, b);
ok("رصيد التاجر نقص 3500 تماماً", (await bal(A.key)).available.DZD === 6500, await bal(A.key));
ok("المبلغ ذهب إلى platform_fees والقيد متوازن", sql("SELECT COALESCE(SUM(balance),0) s FROM wl_accounts WHERE code='platform_fees'").s - platBefore === 3500 && sqlAll("SELECT currency, SUM(balance) s FROM wl_accounts GROUP BY currency").every((x) => x.s === 0));
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key); ok("شراء ثانٍ لنفس الحزمة ← 409 already_owned ولا خصم", c === 409 && b.error.code === "already_owned" && (await bal(A.key)).available.DZD === 6500, b);
const ra = await Promise.all([call("POST", `/v1/packs/${P}/buy`, {}, B.key), call("POST", `/v1/packs/${P}/buy`, {}, B.key)]); ok("شراء متزامن بلا رصيد لا ينشئ حقاً", ra.every((x) => x[0] === 409) && sqlAll("SELECT * FROM pk_purchases WHERE tenant_id=?", B.id).length === 0);
await fund(B, 3500, "BANK-B-1");
const rb = await Promise.all([call("POST", `/v1/packs/${P}/buy`, {}, B.key), call("POST", `/v1/packs/${P}/buy`, {}, B.key)]);
ok("شراءان متزامنان بنفس الرصيد: واحد ينجح فقط وخصم واحد", rb.filter((x) => x[0] === 201).length === 1 && (await bal(B.key)).available.DZD === 0 && sqlAll("SELECT * FROM pk_purchases WHERE tenant_id=? AND status='paid'", B.id).length === 1, rb.map((x) => x[0]));
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, S.key); ok("وضع التجربة: sandbox بلا كتابة", c === 200 && b.sandbox === true && sqlAll("SELECT * FROM pk_purchases WHERE tenant_id=?", S.id).length === 0);
[c] = await call("POST", "/v1/packs/99999/buy", {}, A.key); ok("شراء حزمة مجهولة ← 404", c === 404);
[c, b] = await call("POST", `/v1/packs/${Pe}/buy`, {}, A.key); ok("شراء مسودة ← 404", c === 404);

/* 5) تسليم المحتوى */
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, A.key);
ok("المشتري يستلم الدراسات الثلاث كاملة", c === 200 && b.studies.length === 3 && b.studies[0].name === "منتج 1" && b.studies[0].buy.price === 4.5 && b.studies[0].source.supplier.name === "Store X", b);
ok("لكل دراسة طراوة وتاريخ تحقق وافتراضات الربح والصدق (غير متوفر يبقى غير متوفر)", b.studies.every((s) => s.freshness === "fresh" && s.verified_at > 0 && s.profit.assumptions.length === 2 && s.data_status.demand === "unavailable"));
ok("إخلاء مسؤولية: لا ضمان مبيعات/أرباح", /لا تضمن/.test(b.disclaimer));
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, B.key); ok("مشترٍ آخر يستلم محتواه بنفسه", c === 200);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, N.key); ok("غير المشتري ← 403 (عزل)", c === 403);
[c, b] = await call("GET", "/v1/packs/mine", null, A.key); ok("سجل مشترياتي: الحزمة والسعر والتاريخ بلا محتوى", c === 200 && b.count === 1 && b.purchases[0].price_paid === 3500 && !leak(b));
[c, b] = await call("GET", "/v1/packs/mine", null, N.key); ok("تاجر بلا مشتريات: قائمة فارغة", b.count === 0);
[c, b] = await call("GET", "/v1/packs", null, A.key); ok("القائمة تُظهر owned للمشتري", b.packs[0].owned === true && b.packs[0].purchased_version === 1);

/* 6) تحديث النسخ */
[c] = await adm("PUT", `/admin/packs/studies/${s1}`, study("منتج 1 معدّل", { buy: { price: 9, currency: "USD", at: T } })); ok("تعديل دراسة ينشئ نسخة جديدة", c === 200);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, A.key); ok("تعديل الدراسة لا يغيّر الحزمة المشتراة (النسخة المثبّتة)", b.studies[0].name === "منتج 1" && b.studies[0].buy.price === 4.5, b.studies[0].name);
[c, b] = await adm("POST", `/admin/packs/${P}/publish`, { note: "تحديث الأسعار", free_update: false }); ok("نشر نسخة 2 بلا ترقية مجانية", c === 201 && b.version === 2 && b.upgraded === 0, b);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, A.key); ok("المشتري يبقى على النسخة 1 مع تنبيه تحديث متاح", b.pack.version === 1 && b.pack.update_available === true && b.pack.latest_version === 2 && b.pack.update_note === "تحديث الأسعار" && b.studies[0].name === "منتج 1");
[c, b] = await call("GET", "/v1/packs/mine", null, A.key); ok("سجل مشترياتي يعرض update_available", b.purchases[0].update_available === true);
ok("سجل الأذونات: شراء فقط بلا ترقية", sqlAll("SELECT event FROM pk_entitlement_log WHERE tenant_id=?", A.id).map((x) => x.event).join() === "purchased");
[c, b] = await adm("POST", `/admin/packs/${P}/publish`, { note: "ترقية مجانية للمشترين", free_update: true }); ok("نشر نسخة 3 بترقية مجانية يرقّي المشترين (2 مشترٍ)", c === 201 && b.version === 3 && b.upgraded === 2, b);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, A.key); ok("بعد الترقية يرى المشتري المحتوى الجديد", b.pack.version === 3 && b.pack.update_available === false && b.studies[0].name === "منتج 1 معدّل" && b.studies[0].buy.price === 9);
ok("الترقية مسجَّلة (من 1 إلى 3) باسم المدير", sqlAll("SELECT event,from_version,to_version,actor FROM pk_entitlement_log WHERE tenant_id=? AND event='upgraded'", A.id).length === 1 && sql("SELECT from_version f,to_version t,actor a FROM pk_entitlement_log WHERE tenant_id=? AND event='upgraded'", A.id).t === 3);
[c, b] = await adm("GET", `/admin/packs/${P}`); ok("الإدارة ترى كل النسخ", b.versions.length === 3 && b.pack.sold === 2);
[c, b] = await adm("GET", `/admin/packs/${P}/purchases`); ok("قائمة المشترين وسجل الأذونات", b.purchases.length === 2 && b.log.length >= 3);

/* 7) حالات الحزمة: إيقاف/صلاحية/سحب */
await adm("POST", `/admin/packs/${P}/pause`, {}); [c, b] = await call("GET", "/v1/packs", null, N.key); ok("حزمة موقوفة لا تظهر لغير المشتري", b.packs.length === 0);
[c, b] = await call("GET", "/v1/packs", null, A.key); ok("لكن المشتري يظل يراها", b.packs.length === 1);
await fund(N, 10000, "BANK-N-1"); [c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, N.key); ok("شراء حزمة موقوفة ← 409 pack_unavailable", c === 409 && b.error.code === "pack_unavailable");
[c] = await call("GET", `/v1/packs/mine/${P}`, null, A.key); ok("الإيقاف لا يسحب محتوى مشترٍ سابق", c === 200);
[c] = await adm("POST", `/admin/packs/${P}/pause`, {}); ok("إيقاف موقوفة ← 409", c === 409);
await adm("POST", `/admin/packs/${P}/resume`, {}); [c] = await call("POST", `/v1/packs/${P}/buy`, {}, N.key); ok("بعد الاستئناف يصح الشراء", c === 201);
await adm("PUT", `/admin/packs/${P}`, { valid_until: T - 10 }); [c, b] = await call("GET", `/v1/packs/mine/${P}`, null, N.key); ok("انتهاء الصلاحية يُعلَّم expired دون إخفاء ما اشتراه", c === 200 && b.pack.expired === true);
await fund(S, 1, "BANK-S"); [c, b] = await call("GET", "/v1/packs", null, R.key); ok("حزمة منتهية الصلاحية لا تُعرض لغير المشتري", b.packs.length === 0);
const Q = (await adm("POST", "/admin/packs", { title: "ثانية", description: "وصف طويل كفاية", price: 1200, items: [s2], valid_until: 0 }))[1].id; await adm("POST", `/admin/packs/${Q}/publish`, {});
await adm("POST", `/admin/packs/${Q}/retire`, {}); [c] = await adm("POST", `/admin/packs/${Q}/publish`, {}); ok("حزمة مسحوبة لا تُنشر ثانية (409)", c === 409);
[c, b] = await call("GET", "/v1/packs", null, R.key); ok("لا تعرض المسحوبة", !b.packs.some((p) => p.id === Q));
await adm("PUT", `/admin/packs/studies/${s2}`, study("منتج 2 جديد")); ok("تعديل دراسة في حزمة منشورة آمن (نسخة جديدة)", (await adm("GET", `/admin/packs/studies/${s2}`))[1].versions.length === 2);
[c, b] = await adm("PUT", `/admin/packs/${P}`, { title: "" }); ok("اسم فارغ للحزمة مرفوض", c === 400);

/* 8) الإدارة: أخطاء */
[c] = await adm("GET", "/admin/packs/studies/9999"); ok("دراسة مجهولة 404", c === 404);
[c] = await adm("POST", `/admin/packs/studies/${s1}/status`, { status: "x" }); ok("حالة دراسة خاطئة 400", c === 400);
[c] = await adm("GET", "/admin/packs/9999"); ok("حزمة مجهولة 404 في الإدارة", c === 404);
done();
