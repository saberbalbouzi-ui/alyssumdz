/* استهلاك Product Scout من الرصيد المركزي (استحقاقات SABYOR Verify): خصم ذرّي، 402 عند النفاد، استرداد عند الفشل، بلا محفظة موازية.
   الاستحقاقات تُمنح هنا مباشرة (مسار المنح الحقيقي مُختبَر في verify-e2e)؛ الشبكة المحاكاة هي AliExpress/Ouedkniss فقط. */
import { makeEnv, Tally } from "./_harness.mjs";
import { sourcing } from "../src/modules/sourcing.js"; import { verify } from "../src/modules/verify.js";
const { ok, done } = Tally();
const wrap = (arr) => ({ aliexpress_affiliate_hotproduct_query_response: { resp_result: { resp_code: 200, resp_msg: "call succeeds", result: { products: { product: arr } } } } });
const prod = (id) => ({ product_id: id, product_title: "Smart Watch Series " + id, target_sale_price: "20.00", target_original_price: "40.00", discount: "50%", evaluate_rate: "97%", lastest_volume: 500, product_detail_url: "https://x/" + id, product_main_image_url: "https://i/" + id });
const base = { ALI_APP_KEY: "k", ALI_APP_SECRET: "s", VERIFY_API_URL: "", VERIFY_API_KEY: "", VERIFY_WEBHOOK_SECRET: "", VERIFY_SSO_SECRET: "", VERIFY_PUBLIC_URL: "" };
async function world(extra = {}) {
  const config = { ...base, ...extra }, E = makeEnv([verify, sourcing], { config, providers: [] }); let aliDown = false;
  E.fake.handler = async (url) => { if (url.startsWith("https://api-sg.aliexpress.com/sync")) return aliDown ? [500, "{}"] : [200, wrap([prod(1005001)])]; if (url === "https://api.ouedkniss.com/graphql") return [403, "{}"]; return [404, "{}"]; };
  const T = await E.tenant("T"), U = await E.tenant("U"), now = Math.floor(E.clock.t / 1000);
  const grant = (t, kind, n, exp = null, order = "o" + Math.random()) => E.db.prepare("INSERT INTO pv_entitlements (order_id,tenant_id,kind,plan,units_total,units_left,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?)").run(order, t.id, kind, null, n, n, exp, now);
  const cr = (t) => E.call("GET", "/v1/sourcing/credits", null, t.key), left = (t) => E.sql("SELECT COALESCE(SUM(units_left),0) n FROM pv_entitlements WHERE tenant_id=?", t.id).n;
  return { E, T, U, grant, cr, left, now, setAli: (v) => { aliDown = v; } };
}

/* 1) الخصم معطّل افتراضياً: لا يتأثر أحد */
{ const W = await world(); const [c, b] = await W.cr(W.T); ok("افتراضياً enforced=false والمسح يعمل بلا رصيد", c === 200 && b.enforced === false && b.balance === 0);
  const [c2] = await W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key); ok("scan بلا رصيد والخصم معطّل: 200", c2 === 200); }

/* 2) الخصم مفعّل: 402 بلا رصيد، خصم ذرّي بعد الشراء، عزل بين المستأجرين */
{ const W = await world({ SCOUT_ENFORCE: "1" });
  let [c, b] = await W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key); ok("بلا رصيد: 402 credits_required مع التكلفة والرصيد", c === 402 && b.error.code === "credits_required", b);
  W.grant(W.T, "scout_pack", 7, W.now + 86400); W.grant(W.U, "scout_credits", 100);
  [c, b] = await W.cr(W.T); ok("الرصيد 7 والتكلفة 5/1", c === 200 && b.enforced && b.balance === 7 && b.cost.scan === 5 && b.cost.check === 1, b);
  [c] = await W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key); ok("scan ناجح يخصم 5", c === 200 && W.left(W.T) === 2, W.left(W.T));
  [c] = await W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key); ok("رصيد 2 < 5: 402 ولا خصم جزئي", c === 402 && W.left(W.T) === 2);
  [c] = await W.E.call("POST", "/v1/sourcing/check", { q: "smart watch" }, W.T.key); ok("check يخصم 1", c === 200 && W.left(W.T) === 1, [c, W.left(W.T)]);
  ok("رصيد مستأجر آخر لم يُمسّ (عزل)", W.left(W.U) === 100); }

/* 3) فشل الجلب يُعيد الرصيد مرة واحدة وبمرجع فريد */
{ const W = await world({ SCOUT_ENFORCE: "1" }); W.grant(W.T, "scout_credits", 5); W.setAli(true);
  const [c, b] = await W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key); ok("جلب فاشل: لا خصم صافٍ (استُرد)", c === 200 && b.ok === false && (await W.cr(W.T))[1].balance === 5, [c, b, W.left(W.T)]);
  ok("الاسترداد مسجَّل في السجل المالي", W.E.sqlAll("SELECT event FROM pv_fin_log WHERE tenant_id=? AND event='scout_refund'", W.T.id).length === 1);
  const rows = W.E.sqlAll("SELECT order_id FROM pv_entitlements WHERE tenant_id=? AND order_id LIKE 'refund:%'", W.T.id); ok("صف استرداد واحد بمرجع فريد", rows.length === 1); }

/* 4) استحقاق منتهٍ لا يُحتسب؛ الأقدم انتهاءً يُستهلك أولاً؛ اشتراك Scout يُعفي، واشتراك verify_* لا يُعفي */
{ const W = await world({ SCOUT_ENFORCE: "1", SCOUT_COST_SCAN: "3" });
  W.grant(W.T, "scout_credits", 50, W.now - 10); W.grant(W.T, "scout_pack", 3, W.now + 5000); W.grant(W.T, "scout_credits", 3, W.now + 100000);
  ok("المنتهي لا يُحتسب: الرصيد 6", (await W.cr(W.T))[1].balance === 6);
  const [c] = await W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key), pk = W.E.sql("SELECT units_left n FROM pv_entitlements WHERE kind='scout_pack' AND tenant_id=?", W.T.id).n, late = W.E.sql("SELECT units_left n FROM pv_entitlements WHERE kind='scout_credits' AND expires_at=? AND tenant_id=?", W.now + 100000, W.T.id).n;
  ok("الأقدم انتهاءً (الباقة) يُستهلك أولاً والتكلفة المضبوطة 3", c === 200 && pk === 0 && late === 3, { pk, late });
  const V = await world({ SCOUT_ENFORCE: "1" }); V.E.db.prepare("INSERT INTO pv_entitlements (order_id,tenant_id,kind,plan,units_total,units_left,expires_at,created_at) VALUES ('s1',?,?,?,NULL,NULL,?,?)").run(V.T.id, "subscription", "verify_pro", V.now + 9999, V.now);
  ok("اشتراك Verify وحده لا يُعفي من رصيد Scout (402)", (await V.E.call("POST", "/v1/sourcing/scan", {}, V.T.key))[0] === 402);
  const S = await world({ SCOUT_ENFORCE: "1" }); S.E.db.prepare("INSERT INTO pv_entitlements (order_id,tenant_id,kind,plan,units_total,units_left,expires_at,created_at) VALUES ('s2',?,?,?,NULL,NULL,?,?)").run(S.T.id, "subscription", "scout", S.now + 9999, S.now);
  const [c2, b2] = await S.E.call("POST", "/v1/sourcing/scan", {}, S.T.key); ok("اشتراك Scout فعّال يُعفي من الخصم", c2 === 200 && (await S.cr(S.T))[1].unlimited === true, [c2, b2]); }

/* 5) تزامن: عمليتان على رصيد يكفي واحدة فقط */
{ const W = await world({ SCOUT_ENFORCE: "1" }); W.grant(W.T, "scout_credits", 5);
  const rs = await Promise.all([1, 2, 3].map(() => W.E.call("POST", "/v1/sourcing/scan", {}, W.T.key))); const s = rs.map((r) => r[0]).sort();
  ok("3 طلبات متزامنة على رصيد 5: واحد ينجح والباقي 402 والرصيد لا يصير سالباً", s.filter((x) => x === 200).length === 1 && s.filter((x) => x === 402).length === 2 && W.left(W.T) === 0, s); }

/* 6) وضع الاختبار (sandbox) لا يخصم */
{ const W = await world({ SCOUT_ENFORCE: "1" }); W.grant(W.T, "scout_credits", 5); const TT = await W.E.tenant("TT", ["*"], "test"); const [c] = await W.E.call("POST", "/v1/sourcing/scan", {}, TT.key); ok("مفتاح الاختبار: sandbox بلا خصم", c === 200 && W.left(W.T) === 5); }
done();
