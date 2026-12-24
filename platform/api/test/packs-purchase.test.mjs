/* Product Packs — اختبار شراء متكامل (مرحلة التحقق قبل النشر): قيود الدفتر، منع الخصم المكرر، استرجاع صف معلّق بعد انقطاع،
   تثبيت النسخة، عزل المحتوى بين التجار، CORS. يكمّل packs.test.mjs ولا يكرّر ما فيه. */
import { makeEnv, Tally } from "./_harness.mjs";
import { wallet } from "../src/modules/wallet.js";
import { packs } from "../src/modules/packs.js";
const { ok, done } = Tally();
const E = makeEnv([wallet, packs]); const { call, adm, tenant, sql, sqlAll } = E;
const A = await tenant("A"), B = await tenant("B");
const T = Math.floor(E.clock.t / 1000);
const study = (n) => ({ name: n, category: "gadgets", summary: "ملخص", source: { market: "AliExpress", url: "https://www.aliexpress.com/item/1.html", supplier: { name: "Store X", url: "https://store.example.com", verified: true, verified_at: T - 86400, note: "" } },
  data_status: { buy: "confirmed", shipping: "estimated", landed: "estimated", market: "estimated", sell: "estimated", profit: "estimated", demand: "unavailable", competition: "unavailable" },
  buy: { price: 4.5, currency: "USD", at: T - 3 * 86400 }, shipping: { cost_dzd: 600, method: "جوي" }, landed: { dzd: 1800 }, market: { compare: [] }, sell: { suggested_dzd: 2900 },
  profit: { net_dzd: 700, margin_pct: 24, assumptions: ["سعر صرف 240"] }, audience: "x", marketing_idea: "y", risks: { supply: "a", shipping: "b", quality: "c" }, confidence: { level: "medium", note: "" }, verified_at: T - 86400 });
const mkStudy = async (n) => { const [, b] = await adm("POST", "/admin/packs/studies", study(n)); await adm("POST", `/admin/packs/studies/${b.id}/status`, { status: "ready" }); return b.id; };
const fund = (t, amt, ref) => adm("POST", `/admin/wallet/${t.id}/deposit`, { amount: amt, ref });
const avail = async (t) => (await call("GET", "/v1/wallet", null, t.key))[1].balances.available?.DZD ?? 0;
const s1 = await mkStudy("منتج 1"), s2 = await mkStudy("منتج 2");
let [c, b] = await adm("POST", "/admin/packs", { title: "حزمة الاختبار", category: "gadgets", description: "دراستان موثقتان للتجربة", price: 3000, items: [s1, s2] }); const P = b.id;
await adm("POST", `/admin/packs/${P}/publish`, { note: "v1" });

/* 1) رصيد كافٍ: قيد واحد متوازن بساقين، مرجعه فريد لكل (تاجر، حزمة)، ومبلغه = السعر */
await fund(A, 10000, "BANK-A");
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key); ok("شراء برصيد كافٍ ← 201", c === 201 && b.price === 3000, b);
const tx = sqlAll("SELECT * FROM wl_tx WHERE kind='pack_purchase'");
ok("قيد واحد فقط بنوع pack_purchase ومرجعه pack:تاجر:حزمة", tx.length === 1 && tx[0].ref === `pack:${A.id}:${P}`, tx);
const legs = sqlAll("SELECT l.amount, a.code FROM wl_legs l JOIN wl_accounts a ON a.id=l.account_id WHERE l.tx_id=?", tx[0].id);
ok("ساقان: -3000 من available و+3000 إلى platform_fees ومجموعهما صفر", legs.length === 2 && legs.reduce((s, x) => s + x.amount, 0) === 0 && legs.some((x) => x.code === "available" && x.amount === -3000) && legs.some((x) => x.code === "platform_fees" && x.amount === 3000), legs);
ok("رصيد التاجر 7000", (await avail(A)) === 7000);
ok("صف الشراء paid بنسخة 1 وسجل «purchased» واحد", sql("SELECT status, version FROM pk_purchases WHERE tenant_id=?", A.id).status === "paid" && sqlAll("SELECT * FROM pk_entitlement_log WHERE tenant_id=? AND event='purchased'", A.id).length === 1);

/* 2) إعادة المحاولة بنفس مفتاح الـIdempotency لا تخصم ثانية */
await fund(B, 10000, "BANK-B");
const k = { "idempotency-key": "buy-b-1" };
const r1 = await call("POST", `/v1/packs/${P}/buy`, {}, B.key, {}, k), r2 = await call("POST", `/v1/packs/${P}/buy`, {}, B.key, {}, k);
ok("نفس مفتاح Idempotency مرتين ← خصم واحد", r1[0] === 201 && (r2[0] === 201 || r2[0] === 200) && (await avail(B)) === 7000 && sqlAll("SELECT * FROM wl_tx WHERE ref=?", `pack:${B.id}:${P}`).length === 1, [r1[0], r2[0]]);

/* 3) انقطاع بعد الخصم وقبل الإنهاء: صف pending قديم + قيد موجود ← إعادة المحاولة تُكمل بلا خصم ثانٍ، وسجل الحدث «purchased_recovered» */
sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T - 600, A.id);
const before = await avail(A);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key); ok("صف معلّق قديم + قيد موجود ← تُكمل الشراء 201", c === 201, b);
ok("لا خصم ثانٍ (مرجع القيد فريد)", (await avail(A)) === before && sqlAll("SELECT * FROM wl_tx WHERE ref=?", `pack:${A.id}:${P}`).length === 1);
ok("الصف صار paid وسُجّل حدث الإكمال", sql("SELECT status FROM pk_purchases WHERE tenant_id=?", A.id).status === "paid" && sqlAll("SELECT * FROM pk_entitlement_log WHERE tenant_id=? AND event='purchased_recovered'", A.id).length === 1);

/* 4) صف معلّق حديث (<120ث) ← 409 purchase_in_progress ولا قيد جديد */
sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T, A.id);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key); ok("صف معلّق حديث ← 409 purchase_in_progress", c === 409 && b.error.code === "purchase_in_progress", b);
sql("UPDATE pk_purchases SET status='paid' WHERE tenant_id=?", A.id);

/* 5) تثبيت النسخة: نشر نسخة 2 بسعر مختلف لا يغيّر ما اشتراه A ولا ما دفعه */
await adm("PUT", `/admin/packs/${P}`, { price: 4000 }); [c, b] = await adm("POST", `/admin/packs/${P}/publish`, { note: "v2", free_update: false });
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, A.key);
ok("A بقي على نسخة 1 مع إشعار تحديث متاح", c === 200 && b.pack.version === 1 && b.pack.latest_version === 2 && b.pack.update_available === true, b.pack);
[c, b] = await call("GET", "/v1/packs/mine", null, A.key); ok("مشترياتي: السعر المدفوع 3000 لا 4000", b.purchases[0].price_paid === 3000);

/* 6) العزل: تاجر لا يقرأ محتوى حزمة اشتراها غيره ولا يرى مشترياته */
const Cx = await tenant("C"); [c, b] = await call("GET", `/v1/packs/mine/${P}`, null, Cx.key); ok("تاجر لم يشترِ ← 403 not_purchased", c === 403 && b.error.code === "not_purchased");
[c, b] = await call("GET", "/v1/packs/mine", null, Cx.key); ok("قائمة مشتريات تاجر آخر فارغة", b.count === 0);

/* 7) الانقطاع مع حزمة تغيّرت أو أُوقفت بعد بدء الشراء: يكتمل بنسخته وسعره المثبَّتين وقت البدء (لا اليوم) ولا خصم ثانٍ */
const Ev = await tenant("E"); await fund(Ev, 10000, "BANK-E");
await adm("POST", `/admin/packs/${P}/resume`, {}).catch(() => {});
const pubNow = sql("SELECT status, version FROM pk_packs WHERE id=?", P);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Ev.key); ok("E اشترى بالنسخة الحالية", c === 201, b);
const vE = b.version, priceE = b.price, balE = await avail(Ev);
sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T - 600, Ev.id);              // انقطع قبل الإنهاء والقيد موجود
await adm("PUT", `/admin/packs/${P}`, { price: 9000 }); await adm("POST", `/admin/packs/${P}/publish`, { note: "v3 سعر أعلى" });
await adm("POST", `/admin/packs/${P}/pause`, {});
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Ev.key);
ok("حزمة موقوفة وبسعر/نسخة جديدين: الإكمال بالنسخة والسعر المثبَّتين", c === 201 && b.version === vE && b.price === priceE, [c, b]);
ok("لا خصم ثانٍ وقيد واحد", (await avail(Ev)) === balE && sqlAll("SELECT * FROM wl_tx WHERE ref=?", `pack:${Ev.id}:${P}`).length === 1);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, Ev.key); ok("المحتوى يصل المشتري بنسخته المثبَّتة", c === 200 && b.pack.version === vE && b.studies.length === 2, b.pack);
await adm("POST", `/admin/packs/${P}/resume`, {});

/* 7ب) انقطاع قبل الخصم (لا قيد) + رصيد غير كافٍ: يُحرَّر الصف ولا وصول، ثم شراء جديد سليم */
const Fx = await tenant("F");
sql("INSERT INTO pk_purchases (tenant_id,pack_id,version,price,ledger_ref,status,created_at,updated_at) VALUES (?,?,?,?,?,'pending',?,?)", Fx.id, P, 1, 3000, `pack:${Fx.id}:${P}`, T - 600, T - 600);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Fx.key); ok("إكمال شراء لم يُخصم (لا رصيد) ← 409 insufficient_funds", c === 409 && b.error.code === "insufficient_funds", b);
ok("الصف المعلّق حُرِّر ولا وصول", sqlAll("SELECT * FROM pk_purchases WHERE tenant_id=?", Fx.id).length === 0 && (await call("GET", `/v1/packs/mine/${P}`, null, Fx.key))[0] === 403);
await fund(Fx, 20000, "BANK-F"); [c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Fx.key); ok("بعد التحرير: شراء سليم بالسعر الحالي", c === 201 && b.price === sql("SELECT price FROM pk_pack_versions WHERE pack_id=? AND version=(SELECT version FROM pk_packs WHERE id=?)", P, P).price, b);

/* 7ج) مُكمِلان متزامنان لصف معلّق قديم: خصم واحد وحدث إكمال واحد */
const Gx = await tenant("G"); await fund(Gx, 20000, "BANK-G");
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Gx.key); const balG = await avail(Gx);
sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T - 600, Gx.id);
const rr = await Promise.all([call("POST", `/v1/packs/${P}/buy`, {}, Gx.key), call("POST", `/v1/packs/${P}/buy`, {}, Gx.key), call("POST", `/v1/packs/${P}/buy`, {}, Gx.key)]);
ok("ثلاث محاولات إكمال متزامنة: لا خصم إضافي ولا قيد مكرر", (await avail(Gx)) === balG && sqlAll("SELECT * FROM wl_tx WHERE ref=?", `pack:${Gx.id}:${P}`).length === 1, rr.map((x) => x[0]));
ok("حدث إكمال واحد فقط والصف paid", sqlAll("SELECT * FROM pk_entitlement_log WHERE tenant_id=? AND event='purchased_recovered'", Gx.id).length === 1 && sql("SELECT status FROM pk_purchases WHERE tenant_id=?", Gx.id).status === "paid", rr.map((x) => x[0]));
ok("الخاسرون ← 409 فقط (لا 5xx)", rr.every((x) => x[0] === 201 || x[0] === 409), rr.map((x) => x[0]));

/* 7د) الاسترداد */
const Hx = await tenant("H"); await fund(Hx, 20000, "BANK-H"); const balH0 = await avail(Hx);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Hx.key); const paidH = b.price; ok("H اشترى", c === 201 && (await avail(Hx)) === balH0 - paidH);
for (const key of [null, Hx.key]) { [c] = await call("POST", `/admin/packs/${P}/refund`, { tenant_id: Hx.id }, key); ok("الاسترداد ممنوع بلا توكن إدارة/بمفتاح تاجر (" + (key ? "تاجر" : "بلا") + ")", c === 401 || c === 403); }
[c, b] = await adm("POST", `/admin/packs/${P}/refund`, { tenant_id: Hx.id, reason: "اختبار" }); ok("استرداد مدفوع ← 200 والمبلغ كامل", c === 200 && b.refunded === true && b.amount === paidH, b);
ok("الرصيد عاد كما كان قبل الشراء", (await avail(Hx)) === balH0);
const rtx = sql("SELECT id FROM wl_tx WHERE ref=?", `packrefund:${Hx.id}:${P}`);
ok("قيد معاكس واحد بساقين متوازنتين", !!rtx && sqlAll("SELECT l.amount FROM wl_legs l WHERE l.tx_id=?", rtx.id).reduce((a, x) => a + x.amount, 0) === 0 && sqlAll("SELECT l.amount FROM wl_legs l WHERE l.tx_id=?", rtx.id).length === 2);
[c, b] = await call("GET", `/v1/packs/mine/${P}`, null, Hx.key); ok("الوصول سُحب بعد الاسترداد (403)", c === 403);
[c, b] = await adm("POST", `/admin/packs/${P}/refund`, { tenant_id: Hx.id }); ok("استرداد ثانٍ ← 409 already_refunded ولا ردّ إضافي", c === 409 && b.error.code === "already_refunded" && (await avail(Hx)) === balH0, b);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, Hx.key); ok("إعادة الشراء الآلية بعد الاسترداد مرفوضة (لا تسليم بلا خصم)", c === 409 && b.error.code === "purchase_refunded" && (await avail(Hx)) === balH0, b);
ok("قيود الدفتر كلها متوازنة بعد كل ما سبق", sqlAll("SELECT currency, SUM(balance) s FROM wl_accounts GROUP BY currency").every((x) => x.s === 0));

/* 7هـ) استرداد متزامن: ردّ واحد فقط */
const Ix = await tenant("I"); await fund(Ix, 20000, "BANK-I"); const balI0 = await avail(Ix);
await call("POST", `/v1/packs/${P}/buy`, {}, Ix.key);
const rf = await Promise.all([adm("POST", `/admin/packs/${P}/refund`, { tenant_id: Ix.id }), adm("POST", `/admin/packs/${P}/refund`, { tenant_id: Ix.id })]);
ok("استردادان متزامنان: الرصيد عاد مرة واحدة فقط", (await avail(Ix)) === balI0 && sqlAll("SELECT * FROM wl_tx WHERE ref=?", `packrefund:${Ix.id}:${P}`).length === 1, rf.map((x) => x[0]));

/* 7و) استرداد صف معلّق: قُيِّد ← يُعاكَس؛ لم يُقيَّد ← يُحرَّر دون مال */
const Jx = await tenant("J"); await fund(Jx, 20000, "BANK-J"); const balJ0 = await avail(Jx);
await call("POST", `/v1/packs/${P}/buy`, {}, Jx.key); sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T - 600, Jx.id);
[c, b] = await adm("POST", `/admin/packs/${P}/refund`, { tenant_id: Jx.id }); ok("معلّق مُقيَّد في الدفتر ← يُردّ", c === 200 && b.refunded === true && (await avail(Jx)) === balJ0, b);
const Kx = await tenant("K"); await fund(Kx, 5000, "BANK-K"); const balK0 = await avail(Kx);
sql("INSERT INTO pk_purchases (tenant_id,pack_id,version,price,ledger_ref,status,created_at,updated_at) VALUES (?,?,?,?,?,'pending',?,?)", Kx.id, P, 1, 3000, `pack:${Kx.id}:${P}`, T - 600, T - 600);
[c, b] = await adm("POST", `/admin/packs/${P}/refund`, { tenant_id: Kx.id }); ok("معلّق لم يُقيَّد ← يُحرَّر بلا رد مال لم يُؤخذ", c === 200 && b.refunded === false && b.released === true && (await avail(Kx)) === balK0 && sqlAll("SELECT * FROM pk_purchases WHERE tenant_id=?", Kx.id).length === 0, b);
[c, b] = await adm("POST", `/admin/packs/${P}/refund`, { tenant_id: 99999 }); ok("استرداد لتاجر بلا شراء ← 404", c === 404);
ok("قيود الدفتر متوازنة في النهاية", sqlAll("SELECT currency, SUM(balance) s FROM wl_accounts GROUP BY currency").every((x) => x.s === 0));

/* 8) CORS: preflight لمسارات الشراء والإدارة بالرؤوس المسموحة فقط */
const origin = "https://shop.example";
let h; [c, , h] = await call("OPTIONS", `/v1/packs/${P}/buy`, null, null, {}, { origin, "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type,idempotency-key" });
ok("preflight الشراء 204 برؤوس CORS", c === 204 && !!h["Access-Control-Allow-Origin"], h);
[c, , h] = await call("OPTIONS", "/admin/packs", null, null, {}, { origin, "access-control-request-method": "GET", "access-control-request-headers": "authorization" });
ok("preflight الإدارة لا يمنح x-actor", c === 204 && !/x-actor/i.test(String(h["Access-Control-Allow-Headers"] || "")), h);
done();
