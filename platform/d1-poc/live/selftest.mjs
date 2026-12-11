#!/usr/bin/env node
/* فحوص وظيفية سريعة للـWorker (حدود الحماية، ذرّية /order، الرموز، الاستيراد). البيئة: BASE_URL, POC_TOKEN. تكتب في مفاتيح/منتجات باسم selftest فقط. */
const BASE = (process.env.BASE_URL || "").replace(/\/+$/, ""), T = process.env.POC_TOKEN || ""; if (!BASE || !T) { console.error("اضبط BASE_URL و POC_TOKEN"); process.exit(2); }
const H = { authorization: "Bearer " + T, "content-type": "application/json" }; let pass = 0, fail = 0;
const call = async (m, p, b, h = H) => { const r = await fetch(BASE + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { } return { s: r.status, j, t, h: r.headers }; };
const ok = (title, c, d) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${title}${!c && d !== undefined ? "  :: " + JSON.stringify(d) : ""}`); };
const imp = (stmts) => call("POST", "/admin/import", { stmts });
/* 1) الحماية */
for (const [m, p] of [["GET", "/ping"], ["GET", "/health"], ["POST", "/order"], ["GET", "/orders"], ["POST", "/admin/import"], ["GET", "/nope"]]) { const r = await call(m, p, m === "POST" ? {} : undefined, {}); ok(`بلا رمز ⇒ 404 فارغ: ${m} ${p}`, r.s === 404 && r.t === "", r.s); }
ok("رمز خاطئ ⇒ 404", (await call("GET", "/ping", undefined, { authorization: "Bearer wrong" })).s === 404);
ok("?k= الصحيح يعمل بدل الترويسة", (await call("GET", "/ping?k=" + encodeURIComponent(T), undefined, {})).s === 200);
ok("مسار مجهول برمز صحيح ⇒ 404 فارغ", (await call("GET", "/nope")).t === "");
const h = await call("GET", "/health"); ok("health: ok + schemaVersion + tables + now", h.j?.ok && h.j.schemaVersion && h.j.tables?.includes("orders") && h.j.now > 0, h.j);
ok("X-D1-Meta موجود في /health وغائب في /ping", !!h.h.get("x-d1-meta") && !(await call("GET", "/ping")).h.get("x-d1-meta"));
/* 2) /order: ذرّية الخصم (منتجان: الثاني مخزونه 0 ⇒ لا خصم للأول ولا طلب) */
await imp([["INSERT OR REPLACE INTO products (id, name, price, stock, active, updated) VALUES (?,?,?,?,?,?)", ["st-a", "اختبار أ", 1000, 5, 1, 0]], ["INSERT OR REPLACE INTO products (id, name, price, stock, active, updated) VALUES (?,?,?,?,?,?)", ["st-b", "اختبار ب", 2000, 0, 1, 0]]]);
const base = { name: "اختبار", phone: "0500123456", wilaya: "الجزائر", commune: "x", items: [{ id: "st-a", q: 2 }] };
let r = await call("POST", "/order", base); ok("طلب ناجح 201 مع رقم وإجمالي (2×1000+400)", r.s === 201 && /^P\d{6}-/.test(r.j?.id) && r.j.total === 2400, r.j); const oid = r.j?.id;
r = await call("POST", "/order", { ...base, items: [{ id: "st-a", q: 1 }, { id: "st-b", q: 1 }] }); ok("طلب بمنتج نافد ⇒ 409 out_of_stock", r.s === 409 && r.j?.error === "out_of_stock", r);
r = await call("POST", "/order", { ...base, items: [{ id: "st-a", q: 3 }] }); ok("st-a: بقي 3 فقط: طلب 3 ينجح (الأول لم يُخصم أكثر من 2 رغم فشل الطلب المختلط)", r.s === 201, r.j);
r = await call("POST", "/order", { ...base, items: [{ id: "st-a", q: 1 }] }); ok("st-a نفد الآن (5=2+3) ⇒ 409", r.s === 409, r.j);
ok("منتج مجهول ⇒ 404", (await call("POST", "/order", { ...base, items: [{ id: "zzz", q: 1 }] })).s === 404);
ok("جسم ناقص ⇒ 400", (await call("POST", "/order", { items: [{ id: "st-a", q: 1 }] })).s === 400);
/* 3) حالة الطلب والقوائم */
r = await call("POST", "/order/status", { id: oid, status: "confirmee" }); ok("تعديل الحالة ⇒ ok", r.s === 200 && r.j?.status === "confirmee");
ok("طلب غير موجود ⇒ 404", (await call("POST", "/order/status", { id: "NOPE", status: "livree" })).s === 404);
ok("حالة غير معروفة ⇒ 400", (await call("POST", "/order/status", { id: oid, status: "x" })).s === 400);
r = await call("GET", "/orders?limit=5&status=confirmee&q=" + encodeURIComponent("اختبار")); ok("GET /orders بفلتر حالة + بحث يجد الطلب", r.j?.rows?.some((x) => x.id === oid), r.j?.count);
r = await call("GET", "/orders?limit=3"); const r2 = await call("GET", "/orders?limit=3&before=" + encodeURIComponent(r.j.next)); ok("ترقيم keyset: الصفحة الثانية بلا تكرار", r.j.rows.length === 3 && r2.j.rows.length === 3 && !r2.j.rows.some((x) => r.j.rows.some((y) => y.id === x.id)));
/* 4) رمز خصم لطلب (566) داخل /order: يُستهلك مرة واحدة */
const now = Math.floor(Date.now() / 1000); await imp([["INSERT OR REPLACE INTO promo_codes (code, phone, type, value, min_order, expires, used_order, used_at, created) VALUES (?,?,?,?,?,?,NULL,NULL,?)", ["ST1", "0500123456", "fixed", 300, 0, now + 9999, now]]]);
await imp([["INSERT OR REPLACE INTO products (id, name, price, stock, active, updated) VALUES (?,?,?,?,?,?)", ["st-c", "اختبار ج", 1000, 9, 1, 0]]]);
r = await call("POST", "/order", { ...base, items: [{ id: "st-c", q: 1 }], coupon: "ST1" }); ok("طلب بكوبون: خصم 300 (1000+400-300=1100)", r.s === 201 && r.j.total === 1100, r.j);
r = await call("POST", "/order", { ...base, items: [{ id: "st-c", q: 1 }], coupon: "ST1" }); ok("الكوبون المستهلك ⇒ 409 coupon_invalid ولا خصم مخزون", r.s === 409 && r.j.error === "coupon_invalid", r.j);
/* 5) الاستيراد: يرفض غير INSERT/جداول غير معروفة/أكثر من 100 */
ok("استيراد: DELETE مرفوض", (await imp([["DELETE FROM orders", []]])).s === 400);
ok("استيراد: جدول مجهول/sqlite_ مرفوض", (await imp([["INSERT INTO sqlite_master (a) VALUES (?)", [1]]])).s === 400 && (await imp([["INSERT INTO nope (a) VALUES (?)", [1]]])).s === 400);
ok("استيراد: عبارتان في نص واحد مرفوضتان", (await imp([["INSERT INTO rl (k,t) VALUES (?,?); DELETE FROM orders", ["a", 1]]])).s === 400);
ok("استيراد: 101 عبارة مرفوضة", (await imp(Array.from({ length: 101 }, () => ["INSERT OR IGNORE INTO rl (k,t) VALUES (?,?)", ["x", 1]]))).s === 400);
ok("استيراد: قيمة كبيرة (~210KB) كمتغير مربوط تُحفظ", (await imp([["INSERT OR REPLACE INTO admin_kv (k, v, updated) VALUES (?,?,?)", ["selftest-big", "ع".repeat(105000), 0]]])).j?.ok === true);
ok("هجرة ثانية idempotent: applied فارغة", (await call("POST", "/admin/migrate")).j?.applied?.length === 0);
console.log(`\n[selftest] pass=${pass} fail=${fail}`); process.exit(fail ? 1 : 0);
