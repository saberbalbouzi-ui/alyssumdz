/* قياس استهلاك Gemini وخصم رصيد التاجر. الفصل المطلوب:
 *  1) تكلفة المزوّد الفعلية  → vf_ai_usage.provider_cost_* (من usageMetadata فقط؛ لا تُسجَّل افتراضات كفاتورة)
 *  2) الخصم من رصيد التاجر   → vf_charges (وحدة واحدة عند نجاح التحقق، فريدة لكل طلب)
 *  3) إيراد الخدمة وتكاليف البنية الأخرى: خارج هذا الملف عمداً (لا تُخلط بتكلفة Google).
 * الأسعار المعتمدة (لكل مليون رمز): Gemini 2.5 Flash إدخال 0.30$ / إخراج 2.50$ ؛ سعر الصرف 1$ = 280 دج.
 * لا يُستبدل النموذج تلقائياً: معرّف غير موجود في جدول الأسعار يُرفض ولا يُستدعى. */
import { randHex } from "../lib/util.js";
import { DB } from "../lib/db.js";

export const PRICING_USD_PER_M = Object.freeze({ "gemini-2.5-flash": Object.freeze({ in: 0.30, out: 2.50 }) });
export const DEFAULT_MODEL = "gemini-2.5-flash", USD_DZD = 280, MAX_CALLS_PER_ORDER = 3;
export const ASSUMED = Object.freeze({ input_tokens: 3000, output_tokens: 300, retry_share: 0.25 });   // افتراض تخطيط فقط، لا يدخل أي سجل فعلي
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

/** تكلفة بالدولار من رموز فعلية. thoughtsTokenCount (إن وُجد) يُحاسَب كإخراج. */
export function costUsd(model, inputTokens, outputTokens) {
  const p = PRICING_USD_PER_M[model]; if (!p) return null; if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) return null;
  return (inputTokens * p.in + outputTokens * p.out) / 1e6;
}
export const toDzd = (usd, rate = USD_DZD) => (usd == null ? null : usd * rate);
/** مرجع نظري (لا فاتورة): تكلفة عملية بافتراض 3000/300 */
export function referenceCost(calls = 1, model = DEFAULT_MODEL, rate = USD_DZD) { const u = costUsd(model, ASSUMED.input_tokens, ASSUMED.output_tokens) * calls; return { usd: round(u, 8), dzd: round(u * rate, 6) }; }
export const modelAllowed = (model) => Object.prototype.hasOwnProperty.call(PRICING_USD_PER_M, model);

/** يحجز محاولة (صف started) قبل الإرسال. يعيد { ok, id, attempt, request_id } أو { ok:false, reason:'cap'|'model_unpriced' }. */
export async function reserveCall(ctx, order, model) {
  if (!modelAllowed(model)) return { ok: false, reason: "model_unpriced" };
  const cap = Math.max(1, Math.min(MAX_CALLS_PER_ORDER, Math.floor(+(await ctx.setting("sys:ai_max_calls_per_order", MAX_CALLS_PER_ORDER))) || MAX_CALLS_PER_ORDER)), rate = +(await ctx.setting("sys:ai_usd_dzd", USD_DZD)) || USD_DZD;
  for (let i = 0; i < 4; i++) {
    const n = (await ctx.db.val("SELECT COALESCE(MAX(attempt_number),0) FROM vf_ai_usage WHERE order_id=?", order.id)) ?? 0, attempt = n + 1; if (attempt > cap) return { ok: false, reason: "cap" };
    const request_id = "aic_" + randHex(10);
    try { const r = await ctx.db.run("INSERT INTO vf_ai_usage (model_id,request_id,order_id,merchant_id,attempt_number,exchange_rate,created_at) VALUES (?,?,?,?,?,?,?)", model, request_id, order.id, order.merchant_id, attempt, rate, ctx.now()); return { ok: true, id: r.id, attempt, request_id, rate }; }
    catch (e) { if (!DB.isUnique(e)) throw e; }          // طلب متزامن حجز الرقم نفسه ← أعد القراءة
  }
  return { ok: false, reason: "cap" };
}
/** يسوّي المحاولة بما أعاده المزوّد. usage = { input, output } فعليان أو null (لم يُبلَّغ). */
export async function settleCall(ctx, request_id, { ok, usage = null, latency_ms = null, error = null }) {
  const row = await ctx.db.one("SELECT model_id, exchange_rate FROM vf_ai_usage WHERE request_id=?", request_id); if (!row) return;
  const have = usage && Number.isFinite(usage.input) && Number.isFinite(usage.output), usd = have ? costUsd(row.model_id, usage.input, usage.output) : null;
  await ctx.db.run("UPDATE vf_ai_usage SET status=?, input_tokens=?, output_tokens=?, token_source=?, provider_cost_usd=?, provider_cost_dzd=?, latency_ms=?, error=? WHERE request_id=? AND status='started'",
    ok ? "ok" : "failed", have ? usage.input : null, have ? usage.output : null, have ? "provider" : "unreported", usd, usd == null ? null : usd * row.exchange_rate, latency_ms == null ? null : Math.round(latency_ms), error ? String(error).slice(0, 80) : null, request_id);
}
/** يكتب خصم الطلب (وحدة واحدة) ضمن معاملة الانتقال إلى TRANSFER_CONFIRMED. UNIQUE(order_id) يجعل التكرار صامتاً بلا أثر. */
export const chargeStatement = (order, now) => ["INSERT OR IGNORE INTO vf_charges (order_id,merchant_id,units,status,created_at) SELECT ?,?,1,'pending',? WHERE {GUARD}", order.id, order.merchant_id, now];
/** يربط الوحدة المخصومة بآخر محاولة ناجحة لنفس الطلب (تقرير فقط؛ المصدر الفعلي للخصم هو vf_charges). */
export async function markCharged(ctx, orderId) { await ctx.db.run("UPDATE vf_ai_usage SET merchant_charge=1 WHERE id=(SELECT id FROM vf_ai_usage WHERE order_id=? AND status='ok' ORDER BY attempt_number DESC LIMIT 1) AND merchant_charge=0", orderId); }

/** ترحيل الخصومات المعلّقة إلى رصيد المنصة المركزي (موقَّع بسر SSO نفسه)، idempotent بمعرّف chg_<order>. الوضع المستقل: يُسجَّل local فقط. */
export async function postCharges(ctx, limit = 25) {
  const now = ctx.now(); let posted = 0;
  const integrated = ctx.cfg.DEPLOYMENT === "integrated" && ctx.cfg.SSO_SECRET && ctx.cfg.PLATFORM_API_URL;
  for (const c of await ctx.db.all("SELECT * FROM vf_charges WHERE status='pending' AND next_at<=? ORDER BY id LIMIT ?", now, limit)) {
    if (ctx.cfg.DEPLOYMENT === "standalone") { await ctx.db.run("UPDATE vf_charges SET status='local', posted_at=? WHERE id=? AND status='pending'", now, c.id); await markCharged(ctx, c.order_id); continue; }
    if (!integrated) continue;
    const lease = await ctx.db.run("UPDATE vf_charges SET attempts=attempts+1, next_at=? WHERE id=? AND status='pending' AND next_at<=?", now + 60, c.id, now); if (!lease.changes) continue;
    const link = await ctx.db.one("SELECT external_id FROM vf_identity_links WHERE provider='sabyor' AND merchant_id=?", c.merchant_id); let err = null;
    if (!link) err = "no_link"; else try {
      const body = JSON.stringify({ event_id: "chg_" + c.order_id, sub: link.external_id, order_id: c.order_id, feature: c.feature, units: c.units, at: c.created_at }), { hmacHex } = await import("../lib/util.js"), t = now;
      const res = await ctx.fetchFn(String(ctx.cfg.PLATFORM_API_URL).replace(/\/+$/, "") + "/v1/verify/usage", { method: "POST", headers: { "content-type": "application/json", "x-sabyor-signature": `t=${t},v1=${await hmacHex(ctx.cfg.SSO_SECRET, t + "." + body)}` }, body, redirect: "manual" });
      if (res.status < 200 || res.status >= 300) err = "http_" + res.status;
    } catch (e) { err = String(e?.message ?? e).slice(0, 60); }
    if (!err) { await ctx.db.run("UPDATE vf_charges SET status='posted', posted_at=?, last_error=NULL WHERE id=?", ctx.now(), c.id); await markCharged(ctx, c.order_id); posted++; }
    else { const att = c.attempts + 1; await ctx.db.run("UPDATE vf_charges SET status=?, next_at=?, last_error=? WHERE id=?", att >= 12 ? "failed" : "pending", ctx.now() + Math.min(21600, 30 * 2 ** Math.min(att, 10)), err, c.id); }
  }
  return posted;
}

/** إحصاءات Verify (منفصلة عن بقية التطبيقات: كل صف application='sabyor_verify') */
export async function usageStats(ctx, { since = 0, merchantId = null } = {}) {
  const w = merchantId == null ? "" : " AND merchant_id=?", a = merchantId == null ? [since] : [since, merchantId];
  const one = (sql) => ctx.db.one(sql, ...a);
  const u = await one(`SELECT COUNT(*) calls, SUM(status='ok') ok_calls, SUM(status='failed') failed_calls, SUM(attempt_number>1) reanalysis,
      AVG(input_tokens) avg_in, AVG(output_tokens) avg_out, AVG(provider_cost_usd) avg_usd, AVG(provider_cost_dzd) avg_dzd, SUM(provider_cost_usd) sum_usd, SUM(provider_cost_dzd) sum_dzd,
      SUM(token_source='unreported' AND status='ok') unmetered, AVG(latency_ms) avg_latency FROM vf_ai_usage WHERE application='sabyor_verify' AND created_at>=?${w}`);
  const ch = await one(`SELECT COUNT(*) charged_orders, COALESCE(SUM(units),0) charged_units FROM vf_charges WHERE created_at>=?${w}`);
  const per1000 = u.avg_dzd == null || !ch.charged_orders ? null : (u.sum_dzd / ch.charged_orders) * 1000;
  return { calls: u.calls | 0, successful_calls: u.ok_calls | 0, failed_calls: u.failed_calls | 0, reanalysis_calls: u.reanalysis | 0, verified_orders: ch.charged_orders | 0,
    avg_input_tokens: u.avg_in, avg_output_tokens: u.avg_out, avg_cost_usd: u.avg_usd, avg_cost_dzd: u.avg_dzd, total_cost_usd: u.sum_usd ?? 0, total_cost_dzd: u.sum_dzd ?? 0,
    cost_per_1000_verified_dzd: per1000, merchant_units_charged: ch.charged_units | 0, calls_without_usage: u.unmetered | 0, avg_latency_ms: u.avg_latency, measured: true };
}
