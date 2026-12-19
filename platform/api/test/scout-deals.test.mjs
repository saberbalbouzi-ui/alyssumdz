/* Product Scout — عروض Affiliate وعروض الموردين (واجهة التاجر): لا شيء بلا اعتماد، فصل النوعين، إسقاط بلا حقول داخلية، عزل المستأجرين، تتبّع النقرات وطلبات العرض. */
import { makeEnv, Tally } from "./_harness.mjs";
import { scoutDeals, pubAff, pubSupplier, pubOffer } from "../src/modules/scout-deals.js";
const { ok, done } = Tally();
const E = makeEnv([scoutDeals]); const { call, tenant, app } = E; const db = app.db;
const A = await tenant("A"), B = await tenant("B"), R = await tenant("R", ["sourcing:read"]), S = await tenant("S", ["*"], "test");
const now = 1_700_000_000;
const aff = (o) => ({ title: "t", img: "https://i.example.com/a.jpg", url: "https://s.click.aliexpress.com/e/_x1", cat: "phones", price: 20, currency: "USD", weight_g: 250, weight_src: "estimated", market_price: 30000, program: "AliExpress Affiliate", program_ref: "SECRET-PROOF-7", verified: 0, status: "draft", commission_pct: 7.5, note_internal: "INTERNAL-NOTE", source_at: 0, ...o });
const insAff = async (o) => { const x = aff(o); return (await db.run("INSERT INTO sd_aff_items (title,img,url,cat,price,currency,weight_g,weight_src,market_price,program,program_ref,verified,status,commission_pct,note_internal,source_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", x.title, x.img, x.url, x.cat, x.price, x.currency, x.weight_g, x.weight_src, x.market_price, x.program, x.program_ref, x.verified, x.status, x.commission_pct, x.note_internal, x.source_at, now, now)).id; };
const insSup = async (name, agreement) => (await db.run("INSERT INTO sd_suppliers (name,about,city,regions,contact_public,agreement,agreement_ref,verified_at,terms_internal,commission_terms_internal,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", name, "نبذة", "الجزائر", "كل الولايات", "wa.me/213", agreement, "CONTRACT-REF-9", agreement === "approved" ? now : 0, "TERMS-INTERNAL", "COMM-INTERNAL-12%", now, now)).id;
const insOff = async (sid, status, o = {}) => (await db.run("INSERT INTO sd_sup_offers (supplier_id,title,img,cat,price_special,price_regular,weight_g,min_qty,stock,regions,payment_terms,lead_days,discount_note,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", sid, o.title ?? "عرض", "https://i.example.com/o.jpg", o.cat ?? "phones", 9000, 12000, 300, 5, 20, "كل الولايات", "عند الاستلام", 3, "خصم", status, now, now)).id;
const leak = (j) => /SECRET-PROOF|INTERNAL-NOTE|commission_pct|program_ref|CONTRACT-REF|TERMS-INTERNAL|COMM-INTERNAL|terms_internal|agreement_ref|commission_terms/.test(JSON.stringify(j));

/* 1) الافتراضي: لا عروض بلا اعتماد */
let [c, b] = await call("GET", "/v1/deals/affiliate", null, A.key); ok("Affiliate: فارغ افتراضياً مع سبب صريح", c === 200 && b.count === 0 && b.empty_reason === "no_approved_programs", b);
[c, b] = await call("GET", "/v1/deals/suppliers", null, A.key); ok("الموردون: فارغ افتراضياً مع سبب صريح", c === 200 && b.count === 0 && b.empty_reason === "no_approved_suppliers", b);
[c] = await call("GET", "/v1/deals/affiliate"); ok("بلا مفتاح ← 401", c === 401);

/* 2) Affiliate: المعتمد النشط وحده */
const a1 = await insAff({ title: "معتمد", verified: 1, status: "active" }), a2 = await insAff({ title: "غير موثّق", verified: 0, status: "active" }), a3 = await insAff({ title: "مسودة", verified: 1, status: "draft" }), a4 = await insAff({ title: "رابط غير آمن", verified: 1, status: "active", url: "http://insecure.example/x" }), a5 = await insAff({ title: "موقوف", verified: 1, status: "paused" });
[c, b] = await call("GET", "/v1/deals/affiliate", null, A.key);
ok("يُعرض المعتمد النشط فقط (verified=1 وstatus=active)", c === 200 && b.items.length === 1 && b.items[0].id === a1, b.items.map((x) => x.title));
ok("عرض معتمد برابط غير https لا يُعرض أصلاً (لا قيمة له بلا رابط صالح)", !b.items.some((x) => x.id === a4));
ok("لا حقول داخلية في استجابة Affiliate (برنامج/عمولة/ملاحظة)", !leak(b));
ok("الإسقاط بقائمة بيضاء: المفاتيح بالضبط", JSON.stringify(Object.keys(pubAff({ ...aff({}), id: 1 })).sort()) === JSON.stringify(["cat", "currency", "disclosure", "id", "img", "kind", "link", "market_price", "price", "program", "title", "updated_at", "weight_g", "weight_src"]));
ok("كل عنصر يحمل kind=affiliate وإفصاح الإحالة", b.items.every((x) => x.kind === "affiliate" && x.disclosure === true));
[c, b] = await call("GET", "/v1/deals/affiliate", null, A.key, { cat: "nope" }); ok("تصفية الفئة", c === 200 && b.count === 0);

/* 3) الموردون: المعتمدون وحدهم، والعروض النشطة وحدها */
const s1 = await insSup("مورد معتمد", "approved"), s2 = await insSup("مورد مقترح", "proposed"), s3 = await insSup("مورد موقوف", "suspended");
const o1 = await insOff(s1, "active", { title: "عرض نشط" }), o2 = await insOff(s1, "draft", { title: "عرض مسودة" }), o3 = await insOff(s2, "active", { title: "عرض مورد غير معتمد" }), o4 = await insOff(s3, "active");
[c, b] = await call("GET", "/v1/deals/suppliers", null, A.key);
ok("يُعرض المورد المعتمد فقط", c === 200 && b.suppliers.length === 1 && b.suppliers[0].id === s1, b.suppliers.map((x) => x.name));
ok("عروضه النشطة فقط (لا مسودة)", b.suppliers[0].offers.length === 1 && b.suppliers[0].offers[0].id === o1);
ok("لا حقول داخلية في استجابة الموردين (شروط/عمولة/مرجع اتفاق)", !leak(b));
ok("kind=supplier والفصل عن Affiliate (لا حقول affiliate)", b.suppliers[0].kind === "supplier" && !("link" in b.suppliers[0]) && !JSON.stringify(b).includes("disclosure"));
[c, b] = await call("GET", "/v1/deals/affiliate", null, A.key); ok("استجابة Affiliate لا تحوي موردين", !JSON.stringify(b).includes("مورد معتمد"));

/* 4) تتبّع النقرات */
[c, b] = await call("POST", "/v1/deals/affiliate/" + a1 + "/click", {}, A.key); ok("نقرة على عرض معتمد: الرابط المخزَّن يُعاد", c === 200 && b.link === "https://s.click.aliexpress.com/e/_x1", b);
await call("POST", "/v1/deals/affiliate/" + a1 + "/click", {}, B.key);
ok("النقرة تُسجَّل لكل متجر على حدة (عزل)", app.db && (await db.all("SELECT tenant_id FROM sd_aff_clicks WHERE item_id=? ORDER BY id", a1)).length === 2 && (await db.all("SELECT DISTINCT tenant_id FROM sd_aff_clicks")).length === 2);
for (const id of [a2, a3, a4, a5]) { [c] = await call("POST", "/v1/deals/affiliate/" + id + "/click", {}, A.key); if (c !== 404) ok("نقرة على عرض غير معتمد/غير آمن " + id + " ← 404", false); }
ok("نقرات العروض غير المعتمدة كلها 404", true);
[c] = await call("POST", "/v1/deals/affiliate/" + a1 + "/click", {}, R.key); ok("مفتاح قراءة فقط لا يسجّل نقرة (403)", c === 403);
const before = (await db.all("SELECT id FROM sd_aff_clicks")).length;
[c, b] = await call("POST", "/v1/deals/affiliate/" + a1 + "/click", {}, S.key); ok("وضع التجربة (sandbox): لا كتابة", c === 200 && (await db.all("SELECT id FROM sd_aff_clicks")).length === before);

/* 5) طلب عرض من مورد */
[c, b] = await call("POST", "/v1/deals/suppliers/" + s1 + "/lead", { offer_id: o1, message: "x".repeat(900) }, A.key); ok("طلب عرض من مورد معتمد", c === 200 && b.ok === true, b);
const ld = await db.all("SELECT * FROM sd_sup_leads"); ok("يُسجَّل للمتجر نفسه والرسالة مقصوصة بـ500 وحالة new", ld.length === 1 && ld[0].message.length === 500 && ld[0].status === "new" && ld[0].offer_id === o1);
[c] = await call("POST", "/v1/deals/suppliers/" + s2 + "/lead", { message: "hi" }, A.key); ok("مورد غير معتمد ← 404", c === 404);
[c] = await call("POST", "/v1/deals/suppliers/" + s1 + "/lead", { offer_id: o3 }, A.key); ok("عرض من مورد آخر ← 422", c === 422);
[c] = await call("POST", "/v1/deals/suppliers/" + s1 + "/lead", { offer_id: o2 }, A.key); ok("عرض مسودة ← 422", c === 422);
[c] = await call("POST", "/v1/deals/suppliers/" + s1 + "/lead", { message: "hi" }, R.key); ok("مفتاح قراءة فقط لا يرسل طلباً (403)", c === 403);
[c] = await call("POST", "/v1/deals/suppliers/" + s1 + "/lead", { message: "sandbox" }, S.key); ok("sandbox: لا كتابة", c === 200 && (await db.all("SELECT id FROM sd_sup_leads")).length === 1);

/* 6) لا مسارات إدارة/عمولات للتاجر في هذه المرحلة */
for (const [m, p] of [["POST", "/v1/deals/affiliate"], ["PUT", "/v1/deals/suppliers"], ["GET", "/v1/deals/commissions"], ["DELETE", "/v1/deals/affiliate/" + a1]]) { [c] = await call(m, p, {}, A.key); if (c !== 404 && c !== 405) ok("مسار إدارة غير موجود للتاجر: " + m + " " + p, false); }
ok("لا مسارات إدارة أو عمولات مكشوفة للتاجر (مؤجَّلة للواجهة الداخلية)", true);
done();
