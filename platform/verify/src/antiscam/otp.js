import { HttpError } from "../lib/http.js";
import { randInt, safeEq } from "../lib/util.js";
import { sys } from "../core/ctx.js";

/** مرسل OTP للإنتاج: بوابة رسائل عامة عبر HTTPS (OTP_URL/OTP_TOKEN). لا يوجد مرسل افتراضي وهمي في الإنتاج: غيابه = فشل مُغلق. */
export function httpOtpSender(ctx) {
  if (!ctx.cfg.OTP_URL) return null;
  return { async send(phoneLocal, code) { const r = await ctx.fetchFn(ctx.cfg.OTP_URL, { method: "POST", headers: { "content-type": "application/json", ...(ctx.cfg.OTP_TOKEN ? { authorization: "Bearer " + ctx.cfg.OTP_TOKEN } : {}) }, body: JSON.stringify({ to: "213" + phoneLocal.slice(1), message: `رمز التحقق SABYOR: ${code}` }) }); return r.status >= 200 && r.status < 300; } };
}
export async function sendOtp(ctx, order, phoneLocal) {
  const sender = ctx.otp ?? httpOtpSender(ctx); if (!sender) throw new HttpError(503, "otp_unavailable", "خدمة الرمز غير متاحة حالياً");
  const last = await ctx.db.one("SELECT * FROM vf_otps WHERE order_id=? ORDER BY id DESC LIMIT 1", order.id), now = ctx.now();
  if (last && now - last.created_at < 60) throw new HttpError(429, "otp_too_soon", "انتظر قبل إعادة الإرسال", null, { "retry-after": String(60 - (now - last.created_at)) });
  if ((await ctx.db.val("SELECT COUNT(*) FROM vf_otps WHERE order_id=?", order.id)) >= 3) throw new HttpError(429, "otp_limit", "تجاوزت عدد مرات الإرسال");
  const code = String(randInt(1_000_000)).padStart(6, "0"), ttl = (await sys(ctx, "otp_ttl_min")) * 60;
  await ctx.db.run("INSERT INTO vf_otps (order_id,phone_hash,code_hash,expires_at,phone_enc,created_at) VALUES (?,?,?,?,?,?)", order.id, order.buyer_phone_hash, await ctx.h("otp:" + order.id, code), now + ttl, await ctx.seal(phoneLocal, "otp:" + order.id), now);
  if (!(await sender.send(phoneLocal, code))) throw new HttpError(502, "otp_send_failed", "تعذّر إرسال الرمز");
  return { sent: true, resend_in: 60 };
}
export async function resendTarget(ctx, order) { const r = await ctx.db.one("SELECT phone_enc FROM vf_otps WHERE order_id=? AND phone_enc IS NOT NULL ORDER BY id DESC LIMIT 1", order.id); return r ? ctx.unseal(r.phone_enc, "otp:" + order.id) : null; }
export async function verifyOtp(ctx, order, code) {
  const row = await ctx.db.one("SELECT * FROM vf_otps WHERE order_id=? AND verified_at IS NULL ORDER BY id DESC LIMIT 1", order.id);
  if (!row || row.expires_at < ctx.now()) throw new HttpError(410, "otp_expired", "انتهت صلاحية الرمز؛ اطلب رمزاً جديداً");
  const maxA = await sys(ctx, "otp_max_attempts"); if (row.attempts >= maxA) throw new HttpError(429, "otp_attempts", "تجاوزت عدد المحاولات");
  await ctx.db.run("UPDATE vf_otps SET attempts=attempts+1 WHERE id=?", row.id);
  if (!safeEq(await ctx.h("otp:" + order.id, String(code ?? "").replace(/\D/g, "")), row.code_hash)) throw new HttpError(403, "otp_invalid", "الرمز غير صحيح");
  await ctx.db.run("UPDATE vf_otps SET verified_at=?, phone_enc=NULL WHERE id=?", ctx.now(), row.id); return true;
}
