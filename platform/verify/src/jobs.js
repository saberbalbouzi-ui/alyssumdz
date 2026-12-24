import { expireDue } from "./core/orders.js";
import { deliverDue } from "./adapter/outbox.js";
import { postCharges } from "./ai/meter.js";
import { reconcileSms } from "./settle/eccp.js";
import { sys } from "./core/ctx.js";

/** مهام دورية (cron كل دقيقة): انتهاء المهل، تسليم Webhooks، إعادة مطابقة إشعارات ECCP، وسياسة الاحتفاظ بالبيانات. */
export async function runJobs(ctx) {
  const out = {}; const step = async (n, f) => { try { out[n] = await f(); } catch (e) { out[n] = "error:" + String(e?.message ?? e).slice(0, 80); console.error("job_" + n, e); } };
  await step("expired", () => expireDue(ctx)); await step("webhooks", () => deliverDue(ctx)); await step("charges", () => postCharges(ctx)); await step("sms_reconcile", () => reconcileSms(ctx));
  if (ctx.now() % 600 < 60) await step("retention", () => retention(ctx));
  return out;
}
export async function retention(ctx) {
  const days = await sys(ctx, "retention_days"), now = ctx.now(), d = (n) => now - n * 86400, out = {};
  out.excerpts = (await ctx.db.run("UPDATE vf_proofs SET raw_excerpt=NULL WHERE raw_excerpt IS NOT NULL AND created_at<?", d(days.proof_excerpt))).changes;
  out.obs = (await ctx.db.run("DELETE FROM vf_buyer_obs WHERE at<?", d(days.buyer_obs))).changes;
  out.orphans = (await ctx.db.run("DELETE FROM vf_mail_orphans WHERE received_at<?", d(days.mail_orphans))).changes;
  out.otp_phones = (await ctx.db.run("UPDATE vf_otps SET phone_enc=NULL WHERE phone_enc IS NOT NULL AND created_at<?", now - 3600)).changes;
  out.nonces = (await ctx.db.run("DELETE FROM vf_device_nonces WHERE at<?", now - 900)).changes; out.rate = (await ctx.db.run("DELETE FROM vf_rate WHERE t<?", now - 7200)).changes;
  out.sessions = (await ctx.db.run("DELETE FROM vf_sessions WHERE expires_at<?", now)).changes; out.pairing = (await ctx.db.run("DELETE FROM vf_pairing_codes WHERE expires_at<?", now - 3600)).changes;
  out.idem = (await ctx.db.run("DELETE FROM vf_idem WHERE created_at<?", d(7))).changes; out.mail_seen = (await ctx.db.run("DELETE FROM vf_mail_seen WHERE received_at<?", d(30))).changes;
  /* صور الوصولات: تُحذف الصورة نفسها فقط (البصمات SHA-256/pHash وأدلة القرار تبقى في vf_receipts وvf_proofs).
   * - طلب في حالة نهائية: تُحذف بعد images يوماً من إنشاء الإثبات.
   * - طلب مفتوح أو بانتظار مراجعة (PAYMENT_PENDING/PROOF_RECEIVED/VERIFYING/REVIEW_REQUIRED): تبقى حتى يُحسم، بسقف أقصى images_open_max يوماً كي لا تُخزَّن بلا نهاية. */
  if (ctx.store) {
    const FINAL = "('TRANSFER_CONFIRMED','SETTLEMENT_VERIFIED','REJECTED','EXPIRED')";
    const old = await ctx.db.all(`SELECT p.id,p.image_key FROM vf_proofs p JOIN vf_orders o ON o.id=p.order_id WHERE p.image_key IS NOT NULL AND ((o.state IN ${FINAL} AND p.created_at<?) OR p.created_at<?) LIMIT 100`, d(days.images), d(days.images_open_max ?? 180));
    let n = 0; for (const p of old) { try { await ctx.store.delete(p.image_key); } catch { /* يُعاد في الدورة التالية */ continue; } await ctx.db.run("UPDATE vf_proofs SET image_key=NULL WHERE id=?", p.id); n++; } out.images = n;
  }
  return out;
}
