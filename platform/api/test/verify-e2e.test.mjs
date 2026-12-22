/* SABYOR Verify × SABYOR Apps: اختبارات تكامل شاملة (§16.9). تشغّل الخدمتين الحقيقيتين في العملية نفسها:
   platform/api (وحدة verify + wallet) ← HTTP محاكى → platform/verify (createApp الحقيقي) ← Webhook موقَّع محاكى → platform/api.
   المحاكى فقط: الشبكة بين الخدمتين، والبريد الوارد (رسائل DKIM موقّعة حقيقياً بمفتاح RSA اختباري). لا مفاتيح أو حسابات حية. */
import { makeEnv, Tally } from "./_harness.mjs";
import { wallet } from "../src/modules/wallet.js"; import { appstore } from "../src/modules/appstore.js";
import { verify, verifySignature } from "../src/modules/verify.js";
import { makeEnv as makeVerifyEnv, makeDkimKey, seedMerchant, driveBuyer, trustedMail, mailAddr } from "../../verify/test/_harness.mjs";
import { createApiKey } from "../../verify/src/api/auth.js";
import { setWebhook, deliverDue, signWebhook } from "../../verify/src/adapter/outbox.js";
import { ingestEmail } from "../../verify/src/engine/email.js";
import { newOrder as _unused } from "../../verify/test/_harness.mjs";
import { randHex } from "../../verify/src/lib/util.js";
const { ok, done } = Tally();
const key = await makeDkimKey("baridimob.test");

async function world({ webhookUp = true } = {}) {
  const config = { VERIFY_API_URL: "https://verify.test", VERIFY_API_KEY: "", VERIFY_WEBHOOK_SECRET: "", VERIFY_SSO_SECRET: "", VERIFY_PUBLIC_URL: "https://verify.test" };
  const P = makeEnv([wallet, appstore, verify], { config, providers: [] }), V = await makeVerifyEnv({ dnsMap: { [key.dnsName]: [key.txt] }, env: { DEPLOYMENT: "integrated", APPS_URL: "https://apps.example" } }); config.VERIFY_SSO_SECRET = V.ctx.cfg.SSO_SECRET;
  P.clock.t = V.clock.t;                                                                                  // ساعة واحدة للخدمتين
  const w = { net: { verifyDown: false, appsDown: false }, hookLog: [] };
  const m = await seedMerchant(V, { name: "SABYOR" });                                                    // تاجر SABYOR في Verify (وضع التكامل)، بلا طبقة ECCP
  config.VERIFY_API_KEY = (await createApiKey(V.ctx, m.id, "sabyor-apps")).key;
  const wh = await setWebhook(V.ctx, m.id, "https://api.example/v1/verify/webhook"); config.VERIFY_WEBHOOK_SECRET = wh.secret;
  /* منصة → Verify */
  P.fake.handler = async (url, init) => {
    if (!url.startsWith("https://verify.test")) return [200, "{}"]; if (w.net.verifyDown) throw new Error("ECONNREFUSED");
    const u = new URL(url), headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    const r = await V.app.handle({ method: init.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers, body: new TextEncoder().encode(init.body ?? ""), ip: "10.0.0.1" }); return [r.status, r.body];
  };
  /* Verify → منصة (Webhook) */
  V.fake.handler = async (url, init) => {
    if (!url.startsWith("https://api.example/v1/verify/webhook")) return [200, "{}"]; if (w.net.appsDown) throw new Error("ETIMEDOUT");
    w.hookLog.push({ headers: init.headers, body: init.body }); const r = await P.app.handle("POST", "/v1/verify/webhook", {}, Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v])), init.body, "1.1.1.1"); return [r.status, r.body];
  };
  const adminPut = (id, b) => P.adm("PUT", `/admin/verify/catalog/${id}`, b);
  await adminPut("pack-s", { title: "باقة منتجات صغيرة", kind: "scout_pack", price: 1500, grants: { credits: 50, valid_days: 60 } }); await adminPut("credits-100", { title: "100 رصيد مسح", kind: "scout_credits", price: 2000, grants: { credits: 100 } });
  await adminPut("sub-scout", { title: "اشتراك Product Scout شهري", kind: "subscription", price: 2900, grants: { days: 30, plan: "scout" } }); await adminPut("verify-pro", { title: "SABYOR Verify — Pro", kind: "subscription", price: 4900, grants: { days: 30, plan: "verify_pro", ops_limit: 2, ccp: 1, sms_layer: 0 } }); await adminPut("verify-biz", { title: "SABYOR Verify — Business", kind: "subscription", price: 9900, grants: { days: 30, plan: "verify_biz", ops_limit: 500, ccp: 1, sms_layer: 1 } });
  await adminPut("topup-5000", { title: "شحن المحفظة 5000", kind: "wallet_topup", price: 5000, grants: { wallet_dzd: 5000 } });
  const A = await P.tenant("A", ["verify:read", "verify:write", "wallet:read", "appstore:read"]), B = await P.tenant("B", ["verify:read", "verify:write", "wallet:read", "appstore:read"]);
  const co = (T, item, h = {}) => P.call("POST", "/v1/verify/checkout", { item_id: item }, T.key, {}, h);
  const tokenOf = (payUrl) => payUrl.split("#")[1];
  /** يحاكي المشتري (حاجز الحماية + مطابقة الصفقة) ثم تحويل BaridiMob: رسالة موقّعة تصل بريد الجلسة */
  async function payOnVerify(payUrl, { txid = "BM" + randHex(5).toUpperCase(), amountText = null } = {}) {
    const token = tokenOf(payUrl), pay = await driveBuyer(V, token); if (!pay.pay) throw new Error("buyer flow " + JSON.stringify(pay));
    const o = V.q("SELECT * FROM vf_orders WHERE pay_token_hash=?", await V.ctx.h("pay", token)), to = mailAddr(V, o);
    const r = await ingestEmail(V.ctx, { to, raw: await trustedMail(V, key, { to, txid, amountText: amountText ?? (o.amount_minor / 100).toFixed(2).replace(".", ",") + " DA" }) }); return { r, vorder: o };
  }
  const flush = () => deliverDue(V.ctx);
  const adv = (s) => { V.advance(s); P.clock.t = V.clock.t; };
  const bal = async (T) => (await P.call("GET", "/v1/wallet", null, T.key))[1].balances.available?.DZD ?? 0;
  const ord = (id) => P.sql("SELECT * FROM pv_orders WHERE id=?", id);
  return { P, V, m, A, B, co, tokenOf, payOnVerify, flush, adv, bal, ord, w, config, adminPut };
}

/* ── 1) شراء Product Pack بـBaridiMob ← تأكيد ← Webhook ← تفعيل (الاختبارات 1،4،5،6،7) ── */
{ const W = await world(); const [c, b] = await W.co(W.A, "pack-s");
  ok("checkout يُنشئ طلباً ويعيد pay_url من Verify", c === 201 && b.state === "PAYMENT_PENDING" && b.pay_url?.startsWith("https://verify.test/pay/#") && b.amount === 1500, b);
  const vo = W.V.q("SELECT * FROM vf_orders WHERE external_ref=?", b.id); ok("طلب Verify بالمبلغ الأصلي بلا سنتيمات مميزة + ربط فريد بالطلب التجاري", vo.amount_minor === 150000 && vo.external_ref === b.id && vo.state === "CREATED", vo);
  ok("الرابط مخزَّن مشفّراً لا نصاً", !JSON.stringify(W.P.sqlAll("SELECT * FROM pv_orders")).includes("/pay/#"));
  const { r } = await W.payOnVerify(b.pay_url); ok("Verify يؤكد التحويل (TRANSFER_CONFIRMED)", r.status === "confirmed", r);
  ok("قبل تسليم الـWebhook لا استحقاق بعد", W.ord(b.id).state === "PAYMENT_PENDING" && W.P.sqlAll("SELECT * FROM pv_entitlements").length === 0);
  const sent = await W.flush(); ok("Webhook مُسلَّم وموقَّع", sent >= 1 && W.w.hookLog.length >= 1 && /^t=\d+,v1=[0-9a-f]{64}$/.test(W.w.hookLog.at(-1).headers["x-sabyor-signature"]), W.w.hookLog.at(-1)?.headers);
  const o = W.ord(b.id); ok("الطلب ENTITLEMENT_GRANTED وبمستوى transfer_email", o.state === "ENTITLEMENT_GRANTED" && o.proof_level === "transfer_email" && o.confirmed_at && o.granted_at, o);
  const ent = W.P.sqlAll("SELECT * FROM pv_entitlements"); ok("الباقة فُعّلت لمالك الطلب فقط: 50 وحدة تنتهي بعد 60 يوماً", ent.length === 1 && ent[0].tenant_id === W.A.id && ent[0].units_left === 50 && ent[0].expires_at - W.P.clock.t / 1000 > 59 * 86400, ent);
  ok("المستأجر ب لا يراها ولا يرى الطلب", (await W.P.call("GET", "/v1/verify/entitlements", null, W.B.key))[1].entitlements.length === 0 && (await W.P.call("GET", `/v1/verify/orders/${b.id}`, null, W.B.key))[0] === 404);
  const log = W.P.sqlAll("SELECT event FROM pv_fin_log WHERE order_id=? ORDER BY id", b.id).map((x) => x.event); ok("سجل مالي مفصول: تأكيد التحويل حدث ومنح الاستحقاق حدث آخر", JSON.stringify(log) === JSON.stringify(["payment_created", "payment_pending", "transfer_confirmed", "entitlement_granted"]), log);
  ok("لم يُستخدم ECCP: لا أجهزة ولا رسائل SMS في Verify ولا SETTLEMENT", W.V.q("SELECT COUNT(*) c FROM vf_devices").c === 0 && W.V.q("SELECT COUNT(*) c FROM vf_sms_events").c === 0 && W.V.q("SELECT state FROM vf_orders WHERE external_ref=?", b.id).state === "TRANSFER_CONFIRMED");
  ok("(13) الشراء اكتمل دون تفعيل إشعارات ECCP", o.state === "ENTITLEMENT_GRANTED");
  /* (8) إعادة إرسال Webhook */
  const last = W.w.hookLog.at(-1), rs = [];
  for (let i = 0; i < 3; i++) rs.push(await W.P.app.handle("POST", "/v1/verify/webhook", {}, Object.fromEntries(Object.entries(last.headers).map(([k, v]) => [k.toLowerCase(), v])), last.body, "1.1.1.1"));
  ok("(8) إعادة إرسال Webhook نفسه ×3: ردود 200 duplicate ولا منح ثانٍ", rs.every((x) => x.status === 200 && JSON.parse(x.body).duplicate === true) && W.P.sqlAll("SELECT * FROM pv_entitlements").length === 1);
  /* حدث جديد بالحالة نفسها (مثلاً SETTLEMENT لاحقاً أو استعلام) لا يمنح ثانية */
  const ev = { id: "evt_" + randHex(10), type: "payment.settlement_verified", created_at: Math.floor(W.P.clock.t / 1000), data: JSON.parse(last.body).data }; const body = JSON.stringify(ev), t = Math.floor(W.P.clock.t / 1000);
  const r2 = await W.P.app.handle("POST", "/v1/verify/webhook", {}, { "x-sabyor-signature": await signWebhook(W.config.VERIFY_WEBHOOK_SECRET, t, body) }, body, "1.1.1.1"); ok("حدث جديد بنفس الحالة لا يمنح مرة ثانية", r2.status === 200 && W.P.sqlAll("SELECT * FROM pv_entitlements").length === 1, r2.body);
  const [, ls] = await W.P.call("GET", "/v1/verify/orders", null, W.A.key); ok("قائمة طلباتي", ls.orders.length === 1 && ls.orders[0].state === "ENTITLEMENT_GRANTED"); }

/* ── 2) شراء رصيد Product Scout واستهلاكه ── */
{ const W = await world(); const [, b] = await W.co(W.A, "credits-100"); await W.payOnVerify(b.pay_url); await W.flush();
  ok("(2) رصيد 100 وحدة مُنح", W.ord(b.id).state === "ENTITLEMENT_GRANTED" && W.P.sql("SELECT units_left u FROM pv_entitlements").u === 100);
  const [, b2] = await W.co(W.A, "pack-s"); await W.payOnVerify(b2.pay_url); await W.flush();
  const ctxP = W.P.app.ctx; ok("خدمة الاستهلاك تخصم من الأقدم انتهاءً (الباقة 60 يوماً قبل الرصيد بلا انتهاء)", await ctxP.entitlements.consume(W.A.id, "scout_credits", 60) && W.P.sql("SELECT units_left u FROM pv_entitlements WHERE kind='scout_pack'").u === 0 && W.P.sql("SELECT units_left u FROM pv_entitlements WHERE kind='scout_credits'").u === 90);
  ok("لا يُسمح بالاستهلاك فوق الرصيد ولا يغيّر شيئاً", !(await ctxP.entitlements.consume(W.A.id, "scout_credits", 91)) && W.P.sql("SELECT SUM(units_left) s FROM pv_entitlements").s === 90);
  ok("مستأجر آخر لا يستهلك رصيدك", !(await ctxP.entitlements.consume(W.B.id, "scout_credits", 1)));
  const [, b3] = await W.co(W.A, "pack-s"); await W.payOnVerify(b3.pay_url); await W.flush(); W.adv(61 * 86400);
  ok("باقة منتهية الصلاحية لا تُستهلك (الرصيد المتاح 90 فقط من الرصيد بلا انتهاء)", !(await ctxP.entitlements.consume(W.A.id, "scout_credits", 91)));
  const left = await ctxP.entitlements.consume(W.A.id, "scout_credits", 90); ok("الرصيد بلا انتهاء ما زال متاحاً بعد 61 يوماً", left === true); }

/* ── 3) اشتراك SABYOR وتجديده ── */
{ const W = await world(); const [, a] = await W.co(W.A, "sub-scout"); await W.payOnVerify(a.pay_url); await W.flush();
  ok("(3) اشتراك فعّال 30 يوماً", await W.P.app.ctx.entitlements.active(W.A.id, "subscription") && !(await W.P.app.ctx.entitlements.active(W.B.id, "subscription")));
  const exp1 = W.P.sql("SELECT expires_at e FROM pv_entitlements").e; W.adv(10 * 86400); const [, b] = await W.co(W.A, "sub-scout"); await W.payOnVerify(b.pay_url); await W.flush();
  const exps = W.P.sqlAll("SELECT expires_at e FROM pv_entitlements ORDER BY id").map((x) => x.e); ok("التجديد يمدّ من نهاية الاشتراك الحالي (30+30 يوماً من البداية)", exps.length === 2 && exps[1] === exp1 + 30 * 86400, [exp1, exps]); }

/* ── 4) شحن المحفظة عبر المحفظة/الدفتر القائم (لا محفظة موازية) ── */
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); ok("قبل الدفع الرصيد 0", (await W.bal(W.A)) === 0);
  await W.payOnVerify(b.pay_url); await W.flush(); ok("الرصيد 5000 بعد التأكيد", (await W.bal(W.A)) === 5000);
  const ledger = (await W.P.call("GET", "/v1/wallet/ledger", null, W.A.key))[1].entries; ok("قيد مزدوج في دفتر المحفظة: ext_deposits ← available بمرجع pv:", ledger.length === 1 && ledger[0].ref === `pv:${b.id}` && ledger[0].legs.some((l) => l.account === "ext_deposits" && l.amount === -5000) && ledger[0].legs.some((l) => l.account === "available" && l.amount === 5000), ledger);
  ok("الدفتر متوازن (مجموع الأرصدة صفر)", W.P.sqlAll("SELECT currency, SUM(balance) s FROM wl_accounts GROUP BY currency").every((x) => x.s === 0));
  ok("(11) لا رصيد لمستأجر آخر", (await W.bal(W.B)) === 0);
  const last = W.w.hookLog.at(-1); await W.P.app.handle("POST", "/v1/verify/webhook", {}, Object.fromEntries(Object.entries(last.headers).map(([k, v]) => [k.toLowerCase(), v])), last.body, "1.1.1.1"); ok("إعادة الـWebhook لا تضيف رصيداً ثانياً", (await W.bal(W.A)) === 5000);
  /* إعادة المنح اليدوية/الآلية لا تكرر القيد (ref فريد) */
  const g = await W.P.app.ctx.verifyInternal.grant(b.id, "test"); ok("منح ثانٍ لطلب منحَ سابقاً لا ينفَّذ", g.claimed === false && (await W.bal(W.A)) === 5000); }

/* ── 5) (9) فشل المنح ثم إعادة المحاولة دون دفع ثانٍ ── */
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); const ctxP = W.P.app.ctx, real = ctxP.wallet.topup; let boom = 2; ctxP.wallet.topup = async (...a) => { if (boom-- > 0) throw new Error("db_unavailable"); return real(...a); };
  await W.payOnVerify(b.pay_url); await W.flush(); let o = W.ord(b.id); ok("(9) المنح فشل: ENTITLEMENT_FAILED مع بقاء TRANSFER_CONFIRMED مسجَّلاً (confirmed_at) والرصيد 0", o.state === "ENTITLEMENT_FAILED" && o.confirmed_at && o.last_error === "db_unavailable" && (await W.bal(W.A)) === 0, o);
  ok("سجل مالي: تأكيد ثم فشل منح", W.P.sqlAll("SELECT event FROM pv_fin_log WHERE order_id=?", b.id).map((x) => x.event).join().includes("transfer_confirmed,entitlement_failed"));
  W.adv(10); let cr = await W.P.app.cron(); o = W.ord(b.id); ok("backoff: لا إعادة محاولة قبل انقضاء المهلة (محاولة واحدة)", o.state === "ENTITLEMENT_FAILED" && o.attempts === 1, o);
  W.adv(120); cr = await W.P.app.cron(); o = W.ord(b.id); ok("بعد المهلة cron يعيد المحاولة فتفشل ثانيةً", o.state === "ENTITLEMENT_FAILED" && o.attempts === 2, o);
  W.adv(300); cr = await W.P.app.cron(); o = W.ord(b.id); ok("المحاولة التالية تنجح: ENTITLEMENT_GRANTED والرصيد 5000 مرة واحدة", o.state === "ENTITLEMENT_GRANTED" && (await W.bal(W.A)) === 5000, [o.state, o.attempts]);
  ok("لم يُطلب من المستخدم الدفع ثانيةً: طلب Verify واحد فقط", W.V.q("SELECT COUNT(*) c FROM vf_orders").c === 1);
  W.adv(600); await W.P.app.cron(); ok("cron لا يمنح ثانية", (await W.bal(W.A)) === 5000); }
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); const ctxP = W.P.app.ctx, real = ctxP.wallet.topup; ctxP.wallet.topup = async () => { throw new Error("always_down"); }; await W.payOnVerify(b.pay_url); await W.flush();
  for (let i = 0; i < 14; i++) { W.adv(3700); await W.P.app.cron(); } const o = W.ord(b.id); ok("بعد 10 محاولات فاشلة: يتوقف cron (يبقى ENTITLEMENT_FAILED ظاهراً للإدارة)", o.state === "ENTITLEMENT_FAILED" && o.attempts === 10, [o.state, o.attempts]);
  ctxP.wallet.topup = real; const [c, j] = await W.P.adm("POST", `/admin/verify/orders/${b.id}/retry`); ok("الإدارة تعيد المنح يدوياً بعد الإصلاح", c === 200 && j.granted === true && (await W.bal(W.A)) === 5000, j); }

/* ── 6) (10) انقطاع الاتصال بين الخدمتين ── */
{ const W = await world(); W.w.net.verifyDown = true; const [c, j] = await W.co(W.A, "pack-s"); ok("Verify غير متاح عند الشراء: 502 والطلب محفوظ PAYMENT_CREATED (لا يضيع)", c === 502 && W.P.sql("SELECT state FROM pv_orders").state === "PAYMENT_CREATED", [c, j]);
  W.w.net.verifyDown = false; const id = W.P.sql("SELECT id FROM pv_orders").id; W.adv(120); const cr = await W.P.app.cron(); ok("cron يكمل إنشاء الجلسة بنفس مفتاح Idempotency (لا جلسات مكررة)", cr.verify?.created === 1 && W.ord(id).state === "PAYMENT_PENDING" && W.V.q("SELECT COUNT(*) c FROM vf_orders").c === 1, cr);
  const [, o] = await W.P.call("GET", `/v1/verify/orders/${id}`, null, W.A.key); ok("المستخدم يستعيد رابط الدفع من الطلب", o.pay_url?.includes("/pay/#"), o);
  /* الـWebhook لا يصل (المنصة متوقفة) ← يعاد من Verify لاحقاً */
  W.w.net.appsDown = true; await W.payOnVerify(o.pay_url); let sent = await W.flush(); ok("المنصة متوقفة: التسليم يفشل ويبقى في صندوق Verify", sent === 0 && W.V.q("SELECT COUNT(*) c FROM vf_outbox WHERE state='pending'").c === 1 && W.ord(id).state === "PAYMENT_PENDING");
  W.w.net.appsDown = false; W.adv(600); sent = await W.flush(); ok("عودة الاتصال: يُعاد الإرسال فيُمنح الاستحقاق", sent === 1 && W.ord(id).state === "ENTITLEMENT_GRANTED"); }
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); W.w.net.appsDown = true; await W.payOnVerify(b.pay_url); await W.flush(); ok("لا Webhook وصل", W.ord(b.id).state === "PAYMENT_PENDING");
  W.adv(200); const cr = await W.P.app.cron(); ok("استعلام cron الاحتياطي يلتقط التأكيد بلا Webhook ويمنح", cr.verify?.polled >= 1 && W.ord(b.id).state === "ENTITLEMENT_GRANTED" && (await W.bal(W.A)) === 5000, [cr, W.ord(b.id).state]);
  W.w.net.appsDown = false; W.adv(900); await W.flush(); ok("وصول الـWebhook المتأخر بعد المنح لا يكرره", (await W.bal(W.A)) === 5000 && W.P.sqlAll("SELECT * FROM pv_entitlements").length === 0); }
{ const W = await world(); const [, b] = await W.co(W.A, "pack-s"); await W.payOnVerify(b.pay_url); W.w.net.appsDown = true; W.w.net.verifyDown = true; const [c] = await W.P.call("GET", `/v1/verify/orders/${b.id}`, null, W.A.key, { refresh: "1" }); ok("refresh أثناء انقطاع Verify لا يفشل ولا يغيّر الحالة", c === 200 && W.ord(b.id).state === "PAYMENT_PENDING"); W.w.net.verifyDown = false; const [, o2] = await W.P.call("GET", `/v1/verify/orders/${b.id}`, null, W.A.key, { refresh: "1" }); ok("refresh بعد عودته يلتقط التأكيد ويمنح", o2.state === "ENTITLEMENT_GRANTED", o2); }

/* ── 7) (11)(12) الأمان: توقيع، ربط، مبلغ، مستأجر ── */
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); await W.payOnVerify(b.pay_url); const hook = async (ev, secret = W.config.VERIFY_WEBHOOK_SECRET, t = Math.floor(W.P.clock.t / 1000)) => { const body = JSON.stringify(ev); return W.P.app.handle("POST", "/v1/verify/webhook", {}, { "x-sabyor-signature": await signWebhook(secret, t, body) }, body, "1.1.1.1"); };
  const good = (over = {}) => ({ id: "evt_" + randHex(10), type: "payment.transfer_confirmed", data: { payment_id: W.ord(b.id).verify_id, external_ref: b.id, state: "TRANSFER_CONFIRMED", proof_level: "transfer_email", amount_minor: 500000, currency: "DZD", ...over } });
  let r = await hook(good(), "wrong-secret-0000000000"); ok("توقيع بسرّ خاطئ → 401 ولا أثر", r.status === 401 && W.ord(b.id).state === "PAYMENT_PENDING");
  r = await W.P.app.handle("POST", "/v1/verify/webhook", {}, {}, JSON.stringify(good()), "1.1.1.1"); ok("بلا توقيع → 401", r.status === 401);
  r = await hook(good(), undefined, Math.floor(W.P.clock.t / 1000) - 3600); ok("توقيع قديم (إعادة بث بعد ساعة) → 401", r.status === 401);
  { const body = JSON.stringify(good()), t = Math.floor(W.P.clock.t / 1000), sig = await signWebhook(W.config.VERIFY_WEBHOOK_SECRET, t, body); r = await W.P.app.handle("POST", "/v1/verify/webhook", {}, { "x-sabyor-signature": sig }, body.replace("500000", "100"), "1.1.1.1"); ok("جسم معدّل بعد التوقيع → 401", r.status === 401); }
  r = await hook(good({ amount_minor: 100 })); ok("(12) مبلغ مختلف (حتى بتوقيع صحيح) يُتجاهل ولا يمنح", JSON.parse(r.body).ignored === "amount_mismatch" && W.ord(b.id).state === "PAYMENT_PENDING" && (await W.bal(W.A)) === 0, r.body);
  r = await hook(good({ currency: "EUR" })); ok("عملة مختلفة تُتجاهل", JSON.parse(r.body).ignored === "amount_mismatch");
  r = await hook(good({ payment_id: "pay_other" })); ok("معرّف دفع Verify مختلف عن المرتبط بالطلب يُتجاهل", JSON.parse(r.body).ignored === "payment_id_mismatch" && W.ord(b.id).state === "PAYMENT_PENDING");
  r = await hook(good({ external_ref: "pvo_" + "0".repeat(20) })); ok("طلب غير موجود يُتجاهل", JSON.parse(r.body).ignored === "unknown_order");
  r = await hook({ ...good(), data: { ...good().data, tenant_id: W.B.id, tenant: W.B.id, wallet_tenant: W.B.id } }); ok("(11) حقول مستأجر مزوَّرة في الحمولة لا أثر لها: يُمنح لصاحب الطلب (أ) فقط", (await W.bal(W.A)) === 5000 && (await W.bal(W.B)) === 0, r.body);
  r = await hook({ id: "bad", data: {} }); ok("حدث بلا معرّف صالح → 400", r.status === 400);
  const [, cat] = await W.P.call("POST", "/v1/verify/checkout", { item_id: "pack-s", price: 1, amount: 1, amount_dzd: "0.01", wallet_dzd: 999999, grants: { credits: 99999 } }, W.B.key); ok("(12) السعر والمنح من الكتالوج: حقول price/grants في الطلب مُتجاهلة", cat.amount === 1500 && JSON.parse(W.P.sql("SELECT grants g FROM pv_orders WHERE id=?", cat.id).g).credits === 50, cat);
  ok("طلب Verify المقابل بالمبلغ الصحيح", W.V.q("SELECT amount_minor a FROM vf_orders WHERE external_ref=?", cat.id).a === 150000);
  const [c404] = await W.P.call("POST", "/v1/verify/checkout", { item_id: "nope" }, W.A.key); ok("عنصر غير موجود 404", c404 === 404);
  const [c403] = await W.P.call("POST", "/v1/verify/checkout", { item_id: "pack-s" }, (await W.P.tenant("RO", ["verify:read"])).key); ok("مفتاح قراءة فقط لا يشتري", c403 === 403);
  const [c401] = await W.P.call("POST", "/v1/verify/checkout", { item_id: "pack-s" }); ok("بلا مفتاح 401", c401 === 401);
  /* تغيير السعر في الكتالوج لا يمس طلباً قائماً */
  await W.adminPut("topup-5000", { title: "شحن", kind: "wallet_topup", price: 100, grants: { wallet_dzd: 100 } }); await W.flush(); ok("طلب قائم بسعر قديم (لقطة): الدفع يطابق 5000 ويُمنح 5000", (await W.bal(W.A)) === 5000 && W.ord(b.id).amount === 5000, W.ord(b.id)); }
{ const W = await world(); const [, a1] = await W.co(W.A, "pack-s"); const [, a2] = await W.co(W.A, "pack-s"); ok("طلب مكرر لنفس العنصر خلال 30 دقيقة يعيد الجلسة نفسها (لا تراكم طلبات)", a1.id === a2.id && W.V.q("SELECT COUNT(*) c FROM vf_orders").c === 1);
  const [, b1] = await W.co(W.A, "credits-100", { "idempotency-key": "k-0001" }); const [, b2] = await W.co(W.A, "credits-100", { "idempotency-key": "k-0001" }); ok("Idempotency-Key على المنصة: نفس الرد", b1.id === b2.id);
  const [cc] = await W.P.call("POST", "/v1/verify/checkout", { item_id: "pack-s" }, W.A.key, {}, { "idempotency-key": "k-0001" }); ok("نفس المفتاح بجسم مختلف يُرفض 409", cc === 409, cc); }

/* ── 8) مستويات الإثبات: إيصال CCP لا يمنح تلقائياً ── */
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); const vid = W.ord(b.id).verify_id, hook = async (ev) => { const body = JSON.stringify(ev), t = Math.floor(W.P.clock.t / 1000); return W.P.app.handle("POST", "/v1/verify/webhook", {}, { "x-sabyor-signature": await signWebhook(W.config.VERIFY_WEBHOOK_SECRET, t, body) }, body, "1.1.1.1"); };
  const r = await hook({ id: "evt_" + randHex(10), type: "payment.transfer_confirmed", data: { payment_id: vid, external_ref: b.id, state: "TRANSFER_CONFIRMED", proof_level: "receipt_ocr", amount_minor: 500000, currency: "DZD" } });
  ok("إثبات receipt_ocr: لا منح تلقائي، يُحفظ بانتظار موافقة الإدارة", JSON.parse(r.body).held === "proof_level" && W.ord(b.id).state === "PAYMENT_PENDING" && W.ord(b.id).note === "awaiting_admin_approval" && (await W.bal(W.A)) === 0);
  const [c, j] = await W.P.adm("POST", `/admin/verify/orders/${b.id}/approve`); ok("الإدارة توافق ← منح مرة واحدة", c === 200 && (await W.bal(W.A)) === 5000, j); const [c2] = await W.P.adm("POST", `/admin/verify/orders/${b.id}/approve`); ok("موافقة ثانية مرفوضة", c2 === 409 && (await W.bal(W.A)) === 5000);
  const W2 = await world(); W2.config.VERIFY_ACCEPT_LEVELS = "transfer_email,receipt_ocr"; const [, b2] = await W2.co(W2.A, "topup-5000"); const body = JSON.stringify({ id: "evt_" + randHex(10), type: "payment.transfer_confirmed", data: { payment_id: W2.ord(b2.id).verify_id, external_ref: b2.id, state: "TRANSFER_CONFIRMED", proof_level: "receipt_ocr", amount_minor: 500000, currency: "DZD" } }); const t = Math.floor(W2.P.clock.t / 1000);
  await W2.P.app.handle("POST", "/v1/verify/webhook", {}, { "x-sabyor-signature": await signWebhook(W2.config.VERIFY_WEBHOOK_SECRET, t, body) }, body, "1.1.1.1"); ok("إن ضبطت الإدارة قبول receipt_ocr يُمنح تلقائياً", (await W2.bal(W2.A)) === 5000); }

/* ── 9) رفض/انتهاء/تأخر ── */
{ const W = await world(); const [, b] = await W.co(W.A, "pack-s"); const token = W.tokenOf(b.pay_url); await driveBuyer(W.V, token, { until: "identity" }); W.adv(3 * 3600); await (await import("../../verify/src/jobs.js")).runJobs(W.V.ctx); await W.flush(); ok("جلسة Verify منتهية بلا دفع → PAYMENT_EXPIRED", W.ord(b.id).state === "PAYMENT_EXPIRED");
  ok("لا منح عند الانتهاء", W.P.sqlAll("SELECT * FROM pv_entitlements").length === 0); }
{ const W = await world(); const [, b] = await W.co(W.A, "pack-s"); const token = W.tokenOf(b.pay_url); await driveBuyer(W.V, token, { until: "identity" }); for (let i = 0; i < 2; i++) { const [, ch] = await W.V.call("GET", `/v1/pay/${token}/challenge`); const row = W.V.q("SELECT * FROM vf_challenges WHERE answered_id IS NULL ORDER BY id DESC LIMIT 1"); await W.V.call("POST", `/v1/pay/${token}/challenge`, { option_id: ch.options.find((x) => x.id !== row.correct_id).id }); }
  await W.flush(); ok("رفض مطابقة الصفقة في Verify يُظهر PAYMENT_REJECTED فقط عند وصول حدثه", ["PAYMENT_PENDING", "PAYMENT_REJECTED"].includes(W.ord(b.id).state) && W.P.sqlAll("SELECT * FROM pv_entitlements").length === 0); }
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); await W.payOnVerify(b.pay_url, { amountText: "4 000,00 DA" }); await W.flush(); ok("تحويل بمبلغ أقل: Verify يرفض فلا منح", (await W.bal(W.A)) === 0 && W.ord(b.id).state !== "ENTITLEMENT_GRANTED"); }

/* ── 10) تأكيد متأخر بعد انتهاء الجلسة لإثبات أُرسل قبل المهلة ── */
{ const W = await world(); const [, b] = await W.co(W.A, "topup-5000"); const token = W.tokenOf(b.pay_url); const pay = await driveBuyer(W.V, token); const vo = W.V.q("SELECT * FROM vf_orders WHERE pay_token_hash=?", await W.V.ctx.h("pay", token)), to = mailAddr(W.V, vo);
  const raw = await trustedMail(W.V, key, { to, sentAt: W.V.clock.t + 5 * 60_000, amountText: "5000,00 DA" }); W.adv(17 * 60); await (await import("../../verify/src/jobs.js")).runJobs(W.V.ctx); await W.flush(); ok("الجلسة انتهت (Verify EXPIRED) وسُجّلت في المنصة", W.ord(b.id).state === "PAYMENT_EXPIRED");
  const r = await ingestEmail(W.V.ctx, { to, raw, receivedAtMs: W.V.clock.t }); ok("وصل الإثبات المُرسل قبل المهلة متأخراً فأكّده Verify", r.status === "confirmed", r); await W.flush(); ok("المنصة تمنح الاستحقاق رغم أن حالتها كانت PAYMENT_EXPIRED (الدفع لا يُضيَّع)", W.ord(b.id).state === "ENTITLEMENT_GRANTED" && (await W.bal(W.A)) === 5000, W.ord(b.id).state); }


/* ── 13) SABYOR Verify كتطبيق رسمي: كتالوج Apps، فتح بحساب المنصة، اشتراك مركزي (لا تسجيل ولا باقات موازية) ── */
{ const W = await world(); const { P, V } = W;
  const [cs, cat] = await P.call("GET", "/v1/appstore/apps", null, W.A.key); ok("(1) SABYOR Verify ضمن كتالوج SABYOR Apps (first_party) مع حالته للمستأجر", cs === 200 && cat.first_party?.length === 1 && cat.first_party[0].slug === "sabyor-verify" && cat.first_party[0].entitled === false && cat.first_party[0].billing === "central" && cat.first_party[0].plans.length === 2, cat);
  ok("الباقات المعروضة من الكتالوج المركزي بأسعارها وحدودها", cat.first_party[0].plans.some((p) => p.plan === "verify_pro" && p.price === 4900 && p.ops_limit === 2));
  const [as_, app] = await P.call("GET", "/v1/verify/app", null, W.A.key); ok("GET /v1/verify/app", as_ === 200 && app.available === true && app.entitled === false, app);
  /* فتح بلا اشتراك: الدخول ممكن (لعرض السجل والخطط) لكن لا إنشاء طلبات */
  let [ls, lj] = await P.call("POST", "/v1/verify/launch", {}, W.A.key); ok("(2) launch يعيد رابطاً بتأكيد SSO", ls === 200 && lj.launch_url?.startsWith("https://verify.test/merchant/#sso=") && lj.entitled === false, lj);
  const sso = (u) => u.split("#sso=")[1]; const open = async (url) => { const [s2, j2, h2] = await V.call("POST", "/v1/auth/sso", { assertion: sso(url) }); return { s: s2, j: j2, cookie: (h2["set-cookie"] ?? "").split(";")[0], csrf: j2.csrf }; };
  let uA = await open(lj.launch_url); ok("Verify يفتح جلسة بحساب SABYOR الحالي (merchant تلقائي، بلا تسجيل)", uA.s === 200 && uA.j.merchant.mode === "integrated" && uA.j.merchant.entitled === 0 && uA.j.apps_url === "https://apps.example", uA.j);
  const [rs] = await V.call("POST", "/v1/auth/sso", { assertion: sso(lj.launch_url) }); ok("إعادة استعمال تأكيد الفتح مرفوضة (استعمال واحد)", rs === 401);
  const vc = (u) => (m, pth, b = null) => V.call(m, pth, b, { cookie: u.cookie, csrf: u.csrf });
  await vc(uA)("POST", "/v1/merchant/accounts", { type: "rip", label: "ر", rip: "00799999001234567890", holder_name: "تاجر أ", is_default: true });
  const mkOrder = (u, n) => vc(u)("POST", "/v1/merchant/payments", { title: "طلب " + n, amount_dzd: "1200.00", category: "digital", methods: ["baridimob"] });
  let [s0, j0] = await mkOrder(uA, 0); ok("بلا اشتراك لا إنشاء طلبات في Verify (402)", s0 === 402 && j0.error.code === "subscription_required", j0);
  ok("لا باقة ولا تسجيل ولا محفظة موازية داخل Verify", (await V.call("POST", "/v1/auth/register", { email: "x@y.co", password: "p".repeat(14), name: "x" }))[0] === 403 && (await vc(uA)("PUT", "/v1/merchant/subscription", { plan_id: "x" }))[0] === 403);
  /* شراء الاشتراك عبر الكتالوج المركزي (BaridiMob عبر Verify نفسه) */
  const [, sub] = await W.co(W.A, "verify-pro"); await W.payOnVerify(sub.pay_url); await W.flush();
  ok("(4) الاشتراك مُنح في نظام المنصة المركزي (pv_entitlements) بخطة verify_pro", W.ord(sub.id).state === "ENTITLEMENT_GRANTED" && P.sql("SELECT plan p FROM pv_entitlements WHERE order_id=?", sub.id).p === "verify_pro");
  const mA = V.q("SELECT * FROM vf_merchants WHERE name=?", P.sql("SELECT name FROM pf_tenants WHERE id=?", W.A.id).name);
  ok("المنح يدفع لقطة الاشتراك إلى Verify فوراً (بلا انتظار دخول التاجر): الحد 2 وentitled", mA.entitled === 1 && mA.plan_id === "sab_verify_pro" && V.q("SELECT ops_limit o FROM vf_plans WHERE id='sab_verify_pro'").o === 2, mA);
  const [s1] = await mkOrder(uA, 1), [s2] = await mkOrder(uA, 2), [s3, j3] = await mkOrder(uA, 3); ok("(5) الطلبات ضمن حد الباقة المركزية: 2 مسموحة والثالثة 402 limit_reached", s1 === 201 && s2 === 201 && s3 === 402 && j3.error.code === "limit_reached", [s1, s2, s3]);
  ok("(6) إدارة العمليات من واجهة الخدمة: قائمة الطلبات للتاجر", (await vc(uA)("GET", "/v1/merchant/payments"))[1].items.length === 2);
  /* ترقية: شراء الباقة الأعلى ← تُمنح وتُزامَن */
  const [, up] = await W.co(W.A, "verify-biz"); await W.payOnVerify(up.pay_url); await W.flush();
  const planNow = await P.app.ctx.verifyInternal.planOf(W.A.id); ok("الباقة الجارية بعد الشراء الثانية = الأولى حتى تنتهي فترتها (التجديد يمدّ ولا يقفز)", planNow.id === "verify_pro", planNow);
  /* انتهاء الاشتراك ← cron يزامن إلغاء الاستحقاق */
  W.adv(31 * 86400); const cr = await P.app.cron(); const planAfter = await P.app.ctx.verifyInternal.planOf(W.A.id);
  ok("(7) بعد انتهاء فترة الباقة تنتقل المنصة للباقة الممدَّدة (verify_biz) وتُزامَن إلى Verify", planAfter?.id === "verify_biz" && cr.verify?.synced >= 1 && V.q("SELECT plan_id p FROM vf_merchants WHERE id=?", mA.id).p === "sab_verify_biz" && V.q("SELECT sms_layer s FROM vf_merchants WHERE id=?", mA.id).s === 1, [planAfter, cr]);
  W.adv(31 * 86400); const cr8 = await P.app.cron(); ok("(8) انتهاء كل الباقات: cron يزامن entitled=0 (لا إنشاء طلبات، الاطلاع يبقى)", V.q("SELECT entitled e FROM vf_merchants WHERE id=?", mA.id).e === 0 && (await vc(uA)("GET", "/v1/merchant/payments"))[0] === 401 && (await vc(await open((await P.call("POST", "/v1/verify/launch", {}, W.A.key))[1].launch_url))("GET", "/v1/merchant/payments"))[1].items.length === 2);
  /* عزل: مستأجر آخر لا يرى بيانات الأول ولا يرث اشتراكه */
  const [, lB] = await P.call("POST", "/v1/verify/launch", {}, W.B.key); const uB = await open(lB.launch_url);
  ok("(9) مستأجر آخر ← تاجر Verify مختلف بلا اشتراك وبلا طلبات الأول", uB.s === 200 && uB.j.merchant.id !== mA.id && uB.j.merchant.entitled === 0 && (await vc(uB)("GET", "/v1/merchant/payments"))[1].items.length === 0);
  /* أمان launch */
  ok("launch بلا مفتاح 401 وبنطاق قراءة فقط 403", (await P.call("POST", "/v1/verify/launch", {}))[0] === 401 && (await P.call("POST", "/v1/verify/launch", {}, (await P.tenant("RO2", ["verify:read"])).key))[0] === 403);
  W.config.VERIFY_SSO_SECRET = ""; ok("دون سرّ SSO تعطّل launch (503) ولا يتسرّب شيء", (await P.call("POST", "/v1/verify/launch", {}, W.A.key))[0] === 503); }

/* ── 11) استقلال: لا اعتماد من محرك Verify على جداول المنصة ── */
{ const { readFileSync, readdirSync } = await import("node:fs"); const dir = new URL("../../verify/src/", import.meta.url); const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(new URL(e.name + "/", d)) : [new URL(e.name, d)]);
  const bad = walk(dir).filter((f) => f.pathname.endsWith(".js")).filter((f) => /\b(pf_|wl_|sc_|pv_)\w+/.test(readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""))); ok("(§16.7) كود Verify لا يشير إلى أي جدول من المنصة (pf_/wl_/sc_/pv_…) ولا إلى Product Scout", bad.length === 0, bad.map((f) => f.pathname));
  const m = readFileSync(new URL("../src/modules/verify.js", import.meta.url), "utf8"); ok("وحدة المنصة لا تعرف شيئاً عن البريد/DKIM/OCR", !/dkim|imap|ocr|eml/i.test(m.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""))); }
/* ── 11b) خصم وحدة Verify (CCP) من الرصيد المركزي: مرة واحدة لكل طلب، بلا محفظة ولا فوترة موازية ── */
{ const W = await world(); const [, b] = await W.co(W.A, "pack-s"); await W.payOnVerify(b.pay_url); await W.flush();
  const left = () => W.P.sqlAll("SELECT units_left FROM pv_entitlements WHERE tenant_id=?", W.A.id).reduce((a, x) => a + x.units_left, 0), subA = "t" + W.A.id;
  const post = async (o, { sub = subA, units = 1, secret = W.config.VERIFY_SSO_SECRET, event = "chg_" + o } = {}) => { const body = JSON.stringify({ event_id: event, sub, order_id: o, feature: "ccp_receipt_verified", units, at: 1 }), t = Math.floor(W.P.clock.t / 1000); const r = await W.P.app.handle("POST", "/v1/verify/usage", {}, { "x-sabyor-signature": await signWebhook(secret, t, body) }, body, "1.1.1.1"); return [r.status, JSON.parse(r.body)]; };
  ok("رصيد البداية 50 وحدة من الباقة المشتراة", left() === 50, left());
  const [s1, j1] = await post("ord_a1b2c3"); ok("وحدة واحدة تُخصم من الرصيد المركزي عند التحقق", s1 === 200 && j1.result === "charged" && left() === 49, [s1, j1, left()]);
  const dups = []; for (let i = 0; i < 3; i++) dups.push(await post("ord_a1b2c3")); ok("إعادة إرسال الحدث نفسه ×3: لا خصم ثانٍ", dups.every(([s, j]) => s === 200 && j.duplicate === true) && left() === 49, dups);
  const [, j2] = await post("ord_d4e5f6"); ok("طلب آخر = خصم آخر", j2.result === "charged" && left() === 48);
  ok("السجل المالي يحمل الحدث مرة واحدة لكل طلب", W.P.sqlAll("SELECT event FROM pv_fin_log WHERE order_id=?", "usage:ord_a1b2c3").length === 1);
  ok("توقيع خاطئ 401 ولا خصم", (await post("ord_zzzzzz", { secret: "wrong-secret-wrong-secret" }))[0] === 401 && left() === 48);
  ok("حدث لا يطابق معرّف الطلب أو بوحدات ≠1 أو مستأجر مجهول يُرفض", (await post("ord_qqqqqq", { event: "chg_other_id" }))[0] === 400 && (await post("ord_qqqqqq", { units: 5 }))[0] === 400 && (await post("ord_qqqqqq", { sub: "t999999" }))[0] === 404 && left() === 48);
  const w2 = await world(), post2 = async (o) => { const body = JSON.stringify({ event_id: "chg_" + o, sub: "t" + w2.B.id, order_id: o, feature: "ccp_receipt_verified", units: 1, at: 1 }), t = Math.floor(w2.P.clock.t / 1000); const r = await w2.P.app.handle("POST", "/v1/verify/usage", {}, { "x-sabyor-signature": await signWebhook(w2.config.VERIFY_SSO_SECRET, t, body) }, body, "1.1.1.1"); return [r.status, JSON.parse(r.body)]; };
  const [su, ju] = await post2("ord_nobal1"); ok("بلا رصيد: يُسجَّل «غير مدفوع» ولا رصيد سالب ولا إلغاء للتحقق", su === 200 && ju.result === "unpaid" && w2.P.sqlAll("SELECT * FROM pv_entitlements WHERE tenant_id=?", w2.B.id).every((x) => x.units_left >= 0) && w2.P.sqlAll("SELECT event FROM pv_fin_log WHERE order_id='usage:ord_nobal1'")[0].event === "verify_unit_unpaid", ju);
  ok("إعادة الحدث غير المدفوع لا تكرر السجل", (await post2("ord_nobal1"))[1].duplicate === true && w2.P.sqlAll("SELECT * FROM pv_fin_log WHERE order_id='usage:ord_nobal1'").length === 1); }
/* ── 12) التوقيع نقياً ── */
{ const s = "whsec_abc", body = '{"a":1}', t = 1_800_000_000; const h = await signWebhook(s, t, body); ok("verifySignature: صحيح/خاطئ/قديم/تالف", await verifySignature(s, h, body, t) && !(await verifySignature(s, h, body + " ", t)) && !(await verifySignature(s, h, body, t + 400)) && !(await verifySignature(s, "garbage", body, t)) && !(await verifySignature("", h, body, t))); }
done();
