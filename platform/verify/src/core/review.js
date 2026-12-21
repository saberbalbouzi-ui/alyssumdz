import { HttpError } from "../lib/http.js";
import { DB } from "../lib/db.js";
import { transition, transitionFrom, guarded } from "./orders.js";

/** قرار المراجعة الاستثنائية على طلب REVIEW_REQUIRED (يشترك فيه التاجر ومشغّل الخدمة). المصدر والملاحظة يُسجَّلان؛ الإقرار يستهلك txid ذرّياً (لا إعادة استخدام). */
export async function resolveReview(ctx, o, { decision, note, actor, via }) {
  if (o.state !== "REVIEW_REQUIRED") throw new HttpError(409, "not_in_review", "الطلب ليس قيد المراجعة");
  const source = via + ":" + actor;
  // مراجعة سببها أدلة فحص جنائي: لا يقرّها التاجر (لا نطلب منه قراراً تقنياً بصحة الوصل)؛ للمشغّل فقط
  if (decision !== "reject" && via === "merchant") { const lp = await ctx.db.one("SELECT evidence FROM vf_proofs WHERE order_id=? ORDER BY id DESC LIMIT 1", o.id); if ((lp ? JSON.parse(lp.evidence || "{}") : {}).restricted) throw new HttpError(403, "review_restricted", "هذه الحالة يحسمها مشغّل الخدمة فقط"); }
  if (decision === "reject") { const t = await transitionFrom(ctx, o.id, "REVIEW_REQUIRED", "REJECTED", { reason: "review_rejected", source, detail: { note } }); await ctx.audit(actor, "payment.review.reject", o.id, { note, via }); return { ok: t.ok }; }
  const last = await ctx.db.one("SELECT evidence FROM vf_proofs WHERE order_id=? ORDER BY id DESC LIMIT 1", o.id), th = (last ? JSON.parse(last.evidence || "{}") : {}).txid_hash ?? (await ctx.h("txid", "manual:" + o.id));
  const prior = await ctx.db.one("SELECT order_id FROM vf_txids WHERE txid_hash=?", th);
  if (prior && prior.order_id !== o.id) { await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,original_order_id,merchant_id,detail) VALUES (?,?,?,?,?,?,?)", ctx.now(), "txid_reused_at_review", th, o.id, prior.order_id, o.merchant_id, "{}"); throw new HttpError(409, "txid_reused", "معرّف العملية مستخدم في طلب آخر"); }
  try { const r2 = await transition(ctx, o, "TRANSFER_CONFIRMED", { reason: "review_approved", source, detail: { note }, set: { confirmed_at: ctx.now(), proof_level: "manual_review", txid_hash: th }, extras: [guarded("INSERT INTO vf_txids (txid_hash,order_id,merchant_id,source,created_at) SELECT ?,?,?,?,? WHERE {GUARD}", th, o.id, o.merchant_id, "manual", ctx.now())] }); if (!r2.ok) throw new HttpError(409, "conflict", "تغيّرت الحالة"); }
  catch (e) { if (DB.isUnique(e)) throw new HttpError(409, "txid_reused", "معرّف العملية مستخدم في طلب آخر"); throw e; }
  await ctx.audit(actor, "payment.review.approve", o.id, { note, via }); return { ok: true };
}
