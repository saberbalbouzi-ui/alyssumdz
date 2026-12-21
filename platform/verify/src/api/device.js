import { HttpError, ok } from "../lib/http.js";
import { hmacHex, randHex, randToken, safeEq, sanitizeText, sha256Hex } from "../lib/util.js";
import { ingestDeviceEvents } from "../settle/eccp.js";
import { sys } from "../core/ctx.js";

/** توقيع الجهاز: HMAC-SHA256(secret, ts + "." + nonce + "." + sha256hex(body)). نافذة ±5 دقائق، والـnonce يُستهلك مرة واحدة (منع Replay). */
export async function deviceAuth(ctx, req) {
  const id = String(req.headers["x-device-id"] ?? ""), ts = +req.headers["x-timestamp"], nonce = String(req.headers["x-nonce"] ?? ""), sig = String(req.headers["x-signature"] ?? "");
  if (!/^dev_[0-9a-f]{20}$/.test(id) || !Number.isFinite(ts) || !/^[0-9a-f]{16,64}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(sig)) throw new HttpError(401, "bad_signature", "ترويسات التوقيع غير صالحة");
  if (Math.abs(ctx.now() - ts) > 300) throw new HttpError(401, "stale_timestamp", "الطابع الزمني خارج النافذة");
  const dev = await ctx.db.one("SELECT * FROM vf_devices WHERE id=?", id); if (!dev) throw new HttpError(401, "bad_signature", "جهاز غير معروف");
  if (dev.status !== "active") throw new HttpError(403, "device_revoked", "أُلغي ربط هذا الجهاز");
  const secret = await ctx.unseal(dev.secret_enc, "dev:" + id), exp = await hmacHex(secret, `${ts}.${nonce}.${await sha256Hex(req.bytes)}`);
  if (!safeEq(exp, sig)) throw new HttpError(401, "bad_signature", "توقيع غير صحيح");
  try { await ctx.db.run("INSERT INTO vf_device_nonces (device_id,nonce,at) VALUES (?,?,?)", id, nonce, ctx.now()); } catch { throw new HttpError(401, "replayed", "طلب مُعاد"); }
  const m = await ctx.db.one("SELECT status, sms_layer FROM vf_merchants WHERE id=?", dev.merchant_id); if (!m || m.status !== "active" || !m.sms_layer) throw new HttpError(403, "sms_layer_disabled", "الطبقة غير مفعّلة");
  await ctx.db.run("UPDATE vf_devices SET last_seen=? WHERE id=?", ctx.now(), id); return dev;
}
export function deviceRoutes(r, ctx) {
  r.post("/v1/device/pair", { auth: "public" }, async (req) => {
    await ctx.limit("pairip:" + req.ip, 10, 600); const b = req.json(), code = String(b.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const row = code.length === 8 ? await ctx.db.one("SELECT * FROM vf_pairing_codes WHERE code_hash=?", await ctx.h("pair", code)) : null;
    if (!row || row.used_at || row.expires_at < ctx.now()) throw new HttpError(403, "invalid_code", "رمز الربط غير صالح أو منتهٍ");
    const claim = await ctx.db.run("UPDATE vf_pairing_codes SET used_at=? WHERE code_hash=? AND used_at IS NULL", ctx.now(), row.code_hash); if (!claim.changes) throw new HttpError(403, "invalid_code", "رمز الربط غير صالح أو منتهٍ");
    const m = await ctx.db.one("SELECT * FROM vf_merchants WHERE id=? AND status='active' AND sms_layer=1", row.merchant_id); if (!m) throw new HttpError(403, "sms_layer_disabled", "الطبقة غير مفعّلة");
    const id = "dev_" + randHex(10), secret = randToken(32);
    await ctx.db.run("INSERT INTO vf_devices (id,merchant_id,name,secret_enc,paired_at) VALUES (?,?,?,?,?)", id, m.id, sanitizeText(b.name, 60) || "Android", await ctx.seal(secret, "dev:" + id), ctx.now()); await ctx.audit("merchant:" + m.id, "device.pair", id);
    return ok({ device_id: id, secret }, 201);
  });
  const D = { auth: "device" };
  r.get("/v1/device/config", D, async () => ok({ sender_patterns: await sys(ctx, "eccp_sender_patterns"), body_hints: await sys(ctx, "eccp_body_hints"), min_app_version: (await ctx.setting("min_app_version", 1)) }));
  r.post("/v1/device/events", D, async (req) => { await ctx.limit("devev:" + req.device.id, 120, 600); const b = req.json(); return ok(await ingestDeviceEvents(ctx, req.device, b.events)); });
  r.post("/v1/device/heartbeat", D, async (req) => { await ctx.db.run("UPDATE vf_devices SET app_version=? WHERE id=?", sanitizeText(req.json().app_version, 20), req.device.id); return ok({ ok: true }); });
  r.post("/v1/device/unpair", D, async (req) => { await ctx.db.run("UPDATE vf_devices SET status='revoked', revoked_at=? WHERE id=?", ctx.now(), req.device.id); await ctx.audit("device:" + req.device.id, "device.unpair", req.device.id); return ok({ ok: true }); });
}
