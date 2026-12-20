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

/* 3) انقطاع بعد الخصم وقبل الإنهاء: صف pending قديم + قيد موجود ← إعادة المحاولة تُكمل بلا خصم ثانٍ */
sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T - 600, A.id);
const before = await avail(A);
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, A.key); ok("صف معلّق قديم + قيد موجود ← تُكمل الشراء 201", c === 201, b);
ok("لا خصم ثانٍ (مرجع القيد فريد)", (await avail(A)) === before && sqlAll("SELECT * FROM wl_tx WHERE ref=?", `pack:${A.id}:${P}`).length === 1);
ok("الصف صار paid", sql("SELECT status FROM pk_purchases WHERE tenant_id=?", A.id).status === "paid");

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

/* 7) حزمة أُوقفت بعد انقطاع دفع: ملاحظة سلوك موثّقة — إعادة المحاولة لصف معلّق تُرفض بـ409 وتحتاج تسوية يدوية (خطر معروف، انظر تقرير الجاهزية) */
const D = await tenant("D"); await fund(D, 10000, "BANK-D");
[c] = await call("POST", `/v1/packs/${P}/buy`, {}, D.key); ok("D اشترى (نسخة 2 بسعر 4000)", c === 201 && (await avail(D)) === 6000);
sql("UPDATE pk_purchases SET status='pending', updated_at=? WHERE tenant_id=?", T - 600, D.id);
await adm("POST", `/admin/packs/${P}/pause`, {});
[c, b] = await call("POST", `/v1/packs/${P}/buy`, {}, D.key); const stuck = c === 409;
const dRow = sql("SELECT status FROM pk_purchases WHERE tenant_id=?", D.id);
ok("[خطر موثّق] حزمة موقوفة + صف معلّق مدفوع فعلياً ← الشراء يُرفض والصف يبقى pending (يلزم تسوية)", stuck && dRow.status === "pending", [c, b]);

/* 8) CORS: preflight لمسارات الشراء والإدارة بالرؤوس المسموحة فقط */
const origin = "https://shop.example";
let h; [c, , h] = await call("OPTIONS", `/v1/packs/${P}/buy`, null, null, {}, { origin, "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type,idempotency-key" });
ok("preflight الشراء 204 برؤوس CORS", c === 204 && !!h["Access-Control-Allow-Origin"], h);
[c, , h] = await call("OPTIONS", "/admin/packs", null, null, {}, { origin, "access-control-request-method": "GET", "access-control-request-headers": "authorization" });
ok("preflight الإدارة لا يمنح x-actor", c === 204 && !/x-actor/i.test(String(h["Access-Control-Allow-Headers"] || "")), h);
done();
