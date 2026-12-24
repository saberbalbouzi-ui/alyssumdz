/* Webhooks الصادرة: صندوق صادر معاملاتي (يُكتب مع الانتقال نفسه) + توقيع HMAC + إعادة محاولة أسّية. المستقبِل يزيل التكرار بـid. */
import { hmacHex, safeHttpsUrl, randToken } from "../lib/util.js";

export const signWebhook = async (secret, t, body) => `t=${t},v1=${await hmacHex(secret, t + "." + body)}`;
export async function verifyWebhookSignature(secret, header, body, nowS, toleranceS = 300) {
  const m = /^t=(\d{9,12}),v1=([0-9a-f]{64})$/.exec(String(header ?? "")); if (!m) return false;
  if (Math.abs(nowS - +m[1]) > toleranceS) return false;
  const exp = await hmacHex(secret, m[1] + "." + body); let d = 0; for (let i = 0; i < 64; i++) d |= exp.charCodeAt(i) ^ m[2].charCodeAt(i); return d === 0;
}
export async function setWebhook(ctx, merchantId, url) {
  if (!safeHttpsUrl(url)) return { ok: false, code: "bad_url" };
  const existing = await ctx.db.one("SELECT url FROM vf_webhooks WHERE merchant_id=?", merchantId);
  if (existing && existing.url === url) return { ok: true, secret: null };
  const secret = "whsec_" + randToken(24);
  await ctx.db.run("INSERT INTO vf_webhooks (merchant_id,url,secret_enc,created_at) VALUES (?,?,?,?) ON CONFLICT(merchant_id) DO UPDATE SET url=excluded.url, secret_enc=excluded.secret_enc", merchantId, url, await ctx.seal(secret, "wh:" + merchantId), ctx.now());
  return { ok: true, secret };
}
export async function rotateWebhookSecret(ctx, merchantId) { const w = await ctx.db.one("SELECT * FROM vf_webhooks WHERE merchant_id=?", merchantId); if (!w) return null; const secret = "whsec_" + randToken(24); await ctx.db.run("UPDATE vf_webhooks SET secret_enc=? WHERE merchant_id=?", await ctx.seal(secret, "wh:" + merchantId), merchantId); return secret; }
const backoff = (n) => Math.min(21600, 30 * 2 ** Math.min(n, 10));
export async function deliverDue(ctx, limit = 25) {
  const now = ctx.now(), rows = await ctx.db.all("SELECT * FROM vf_outbox WHERE state='pending' AND next_at<=? ORDER BY id LIMIT ?", now, limit); let sent = 0;
  for (const r of rows) {
    const lease = await ctx.db.run("UPDATE vf_outbox SET attempts=attempts+1, next_at=? WHERE id=? AND state='pending' AND next_at<=?", now + 60, r.id, now); if (!lease.changes) continue;       // حجز مؤقت: لا يرسل cron آخر الحدث نفسه
    const w = await ctx.db.one("SELECT * FROM vf_webhooks WHERE merchant_id=?", r.merchant_id); let err = null;
    if (!w) err = "no_webhook"; else if (!safeHttpsUrl(w.url)) err = "unsafe_url";
    else try {
      const secret = await ctx.unseal(w.secret_enc, "wh:" + r.merchant_id), t = now, sig = await signWebhook(secret, t, r.payload);
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
      const res = await ctx.fetchFn(w.url, { method: "POST", headers: { "content-type": "application/json", "x-sabyor-signature": sig, "x-sabyor-event": r.type, "user-agent": "SABYOR-Verify/1" }, body: r.payload, signal: ctl?.signal, redirect: "manual" }); if (timer) clearTimeout(timer);
      if (res.status < 200 || res.status >= 300) err = "http_" + res.status;
    } catch (e) { err = String(e?.message ?? e).slice(0, 80); }
    if (!err) { await ctx.db.run("UPDATE vf_outbox SET state='sent', sent_at=?, last_error=NULL WHERE id=?", ctx.now(), r.id); sent++; }
    else { const att = r.attempts + 1; await ctx.db.run("UPDATE vf_outbox SET state=?, next_at=?, last_error=? WHERE id=?", att >= 12 ? "dead" : "pending", ctx.now() + backoff(att), err, r.id); }
  }
  return sent;
}
