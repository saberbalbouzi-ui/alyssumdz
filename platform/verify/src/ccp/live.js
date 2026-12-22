/* إثبات CCP الحي: رمز عشوائي يُنشأ عند ضغط «دفعت في البريد ولدي الوصل الآن» فقط، صلاحيته 5 دقائق، وثلاثة إطارات متتالية من MediaStream واحد
 * (كامل ← زاوية ← تفصيل). الإطارات مرتبطة بالجلسة والطلب والرمز وتُحلَّل معاً؛ القرار للمحرك الجنائي لا للتاجر.
 * الكاميرا الحية مساعد جودة وإشارة مخاطر لا ضمانة: لا ندّعي أن getUserMedia يمنع الكاميرات الافتراضية، واسم الجهاز لا يرفض وحده. */
import { HttpError } from "../lib/http.js";
import { randHex, randString, sha256Hex, jsonParse } from "../lib/util.js";
import { loadOrder } from "../core/orders.js";
import { sys } from "../core/ctx.js";
import { DB } from "../lib/db.js";
import { frameGeometry, compareFrames } from "./forensics/crossframe.js";
import { imageHashes } from "./forensics/replay.js";
import { decode } from "./forensics/image.js";
import { processCcpProof, parseReceipt } from "./engine.js";

export const FRAME_KINDS = ["full", "angle", "detail"];
const OPEN = ["LIVE_PROOF_PENDING", "LIVE_PROOF_RECEIVED", "LIVE_PROOF_ANALYZING"];
export const SESSION_FINAL = ["LIVE_PROOF_VERIFIED", "RECAPTURE_REQUIRED", "REVIEW_REQUIRED", "REJECTED_TAMPERING", "REJECTED_MISMATCH", "REJECTED_THIRD_PARTY", "REJECTED_DUPLICATE", "EXPIRED"];
const VERDICT_TO_STATUS = { VERIFIED: "LIVE_PROOF_VERIFIED", RECAPTURE_REQUIRED: "RECAPTURE_REQUIRED", REVIEW_REQUIRED: "REVIEW_REQUIRED", REJECTED_TAMPERING: "REJECTED_TAMPERING", REJECTED_MISMATCH: "REJECTED_MISMATCH", REJECTED_THIRD_PARTY: "REJECTED_THIRD_PARTY", REJECTED_DUPLICATE: "REJECTED_DUPLICATE" };
const CODE_LETTERS = "ACDEFGHJKMNPRSTUVWXY";
/** أسماء كاميرات افتراضية معروفة: إشارة مخاطر فقط (الاسم قابل للتغيير وقد يظهر في أجهزة سليمة) */
const VIRTUAL_RE = /(\bobs\b|manycam|xsplit|splitcam|\bvcam\b|snap\s*camera|streamlabs|webcamoid|e2esoft|virtual|\bfake\b|screen[\s-]?cap|\bndi\b|youcam)/i;
export function deviceRisk(label) {
  const l = String(label ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 120);
  return { label: l || null, risk: !l ? "unknown" : VIRTUAL_RE.test(l) ? "virtual_label" : "none" };
}
const genCode = () => `${randString(1, CODE_LETTERS)}-${String(100 + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * 900))}`;

/** عرض الجلسة للمشتري: لا قواعد كشف ولا تفاصيل فحص */
export function sessionView(s, frames = [], now = 0) {
  const done = frames.map((f) => f.idx);
  return { session_id: s.id, status: s.status, code: ["LIVE_PROOF_PENDING", "LIVE_PROOF_RECEIVED", "LIVE_PROOF_ANALYZING", "LIVE_PROOF_VERIFIED", "REVIEW_REQUIRED"].includes(s.status) ? s.code : null,
    created_at: s.created_at, expires_at: s.expires_at, remaining_s: s.status === "LIVE_PROOF_PENDING" ? Math.max(0, s.expires_at - now) : 0,
    frames: done, next_idx: done.length >= 3 ? null : done.length + 1, next_kind: FRAME_KINDS[done.length] ?? null, result: s.result ? jsonParse(s.result, null) : null };
}
const framesOf = (ctx, sid) => ctx.db.all("SELECT idx,kind,offset_ms,received_at,sha256,bytes,width,height,quality,image_key FROM vf_ccp_frames WHERE session_id=? ORDER BY idx", sid);
const audit = (ctx, o, reason, detail) => ctx.db.run("INSERT INTO vf_order_events (order_id,at,from_state,to_state,reason,source,detail) VALUES (?,?,?,?,?,?,?)", o.id, ctx.now(), o.state, o.state, reason, "ccp_live", detail == null ? null : JSON.stringify(detail).slice(0, 600));

/** يبدأ إثباتاً حياً. متكرر الاستدعاء: الجلسة الفعّالة تُعاد كما هي (لا رمز جديد ولا تمديد). */
export async function startLive(ctx, order, { restart = false } = {}) {
  if (order.method !== "ccp") throw new HttpError(409, "wrong_method", "هذه الجلسة ليست CCP");
  if (order.state !== "PAYMENT_PENDING") throw new HttpError(order.state === "EXPIRED" ? 410 : 409, order.state === "EXPIRED" ? "expired" : "wrong_state", "الخطوة غير متاحة في الحالة الحالية: " + order.state);
  const now = ctx.now(); if (order.proof_deadline && now > order.proof_deadline) throw new HttpError(410, "expired", "انتهت مهلة الدفع");
  const ttl = await sys(ctx, "ccp_code_ttl_s"), maxSess = await sys(ctx, "ccp_live_max_sessions"), maxAttempts = await sys(ctx, "max_proof_attempts");
  for (let round = 0; round < 3; round++) {
    const cur = await ctx.db.one(`SELECT * FROM vf_ccp_sessions WHERE order_id=? AND status IN ('LIVE_PROOF_PENDING','LIVE_PROOF_RECEIVED','LIVE_PROOF_ANALYZING') ORDER BY created_at DESC LIMIT 1`, order.id);
    if (cur && restart && cur.status !== "LIVE_PROOF_ANALYZING") { await ctx.db.run("UPDATE vf_ccp_sessions SET status='EXPIRED', ended_reason='restarted', updated_at=? WHERE id=? AND status IN ('LIVE_PROOF_PENDING','LIVE_PROOF_RECEIVED')", now, cur.id); continue; }
    if (cur) {
      if (cur.status === "LIVE_PROOF_PENDING" && now > cur.expires_at + (await sys(ctx, "ccp_upload_grace_s"))) { await ctx.db.run("UPDATE vf_ccp_sessions SET status='EXPIRED', ended_reason='code_expired', updated_at=? WHERE id=? AND status='LIVE_PROOF_PENDING'", now, cur.id); continue; }
      if (cur.status !== "LIVE_PROOF_PENDING" && now - cur.updated_at > 900) { await ctx.db.run("UPDATE vf_ccp_sessions SET status='EXPIRED', ended_reason='stale', updated_at=? WHERE id=? AND status IN ('LIVE_PROOF_RECEIVED','LIVE_PROOF_ANALYZING')", now, cur.id); continue; }
      return sessionView(cur, await framesOf(ctx, cur.id), now);
    }
    if (order.proof_attempts >= maxAttempts) throw new HttpError(409, "attempts_exhausted", "استُنفدت محاولات إثبات الدفع");
    const n = await ctx.db.val("SELECT COUNT(*) FROM vf_ccp_sessions WHERE order_id=?", order.id); if (n >= maxSess) throw new HttpError(429, "live_sessions_exhausted", "تجاوزت عدد محاولات الإثبات المسموح بها لهذا الطلب");
    await ctx.limit("ccplive:" + order.id, maxSess + 2, 3600);
    for (let k = 0; k < 12; k++) {
      const id = "lps_" + randHex(10), code = genCode();
      try {
        await ctx.db.batch([
          ["INSERT INTO vf_ccp_sessions (id,order_id,merchant_id,code,status,created_at,expires_at,updated_at) VALUES (?,?,?,?,?,?,?,?)", id, order.id, order.merchant_id, code, "LIVE_PROOF_PENDING", now, now + ttl, now],
          ["UPDATE vf_orders SET ccp_code=?, updated_at=? WHERE id=? AND state='PAYMENT_PENDING'", code, now, order.id],
        ]);
        await audit(ctx, order, "live_proof_started", { session: id, ttl_s: ttl });
        return sessionView({ id, code, status: "LIVE_PROOF_PENDING", created_at: now, expires_at: now + ttl, result: null }, [], now);
      } catch (e) {
        if (!DB.isUnique(e)) throw e;
        const again = await ctx.db.one("SELECT 1 AS x FROM vf_ccp_sessions WHERE order_id=? AND status IN ('LIVE_PROOF_PENDING','LIVE_PROOF_RECEIVED','LIVE_PROOF_ANALYZING')", order.id); if (again) break;   // ضغطتان متزامنتان: نعيد الجلسة الفائزة
      }
    }
  }
  throw new HttpError(503, "code_unavailable", "تعذر توليد رمز الطلب");
}

/** الجلسة الحالية أو آخر جلسة (لاستعادة الرحلة بعد إعادة تحميل الصفحة أو انقطاع الشبكة) */
export async function currentLive(ctx, order) {
  const now = ctx.now(); let s = await ctx.db.one("SELECT * FROM vf_ccp_sessions WHERE order_id=? ORDER BY created_at DESC LIMIT 1", order.id); if (!s) return null;
  if (s.status === "LIVE_PROOF_PENDING" && now > s.expires_at + (await sys(ctx, "ccp_upload_grace_s"))) { await ctx.db.run("UPDATE vf_ccp_sessions SET status='EXPIRED', ended_reason='code_expired', updated_at=? WHERE id=? AND status='LIVE_PROOF_PENDING'", now, s.id); s = await ctx.db.one("SELECT * FROM vf_ccp_sessions WHERE id=?", s.id); }
  return sessionView(s, await framesOf(ctx, s.id), now);
}

const isJpeg = (u8) => u8[0] === 0xff && u8[1] === 0xd8 && u8[u8.length - 2] === 0xff && u8[u8.length - 1] === 0xd9;
/** يستلم إطاراً واحداً. إعادة رفع الإطار نفسه (بعد انقطاع) آمنة: النتيجة نفسها بلا تكرار. */
export async function acceptFrame(ctx, order, sessionId, idx, u8, h) {
  const now = ctx.now(), s = await ctx.db.one("SELECT * FROM vf_ccp_sessions WHERE id=? AND order_id=?", sessionId, order.id); if (!s) throw new HttpError(404, "not_found", "جلسة الإثبات غير موجودة");
  if (!Number.isInteger(idx) || idx < 1 || idx > 3) throw new HttpError(400, "validation_error", "رقم الإطار غير صالح");
  if (order.state !== "PAYMENT_PENDING") throw new HttpError(409, "wrong_state", "الخطوة غير متاحة في الحالة الحالية: " + order.state);
  const max = await sys(ctx, "max_image_bytes"); if (!u8.length || u8.length > max) throw new HttpError(413, "image_size", `حجم الإطار غير مقبول (حتى ${Math.floor(max / 1e6)}MB)`);
  if (!isJpeg(u8)) throw new HttpError(415, "image_type", "إطارات JPEG فقط");
  const sha = await sha256Hex(u8), have = await framesOf(ctx, s.id), same = have.find((f) => f.idx === idx);
  if (same) { if (same.sha256 === sha) return { ...sessionView(s, have, now), duplicate: true }; throw new HttpError(409, "frame_conflict", "الإطار مستلم مسبقاً"); }
  if (s.status === "LIVE_PROOF_PENDING" && now > s.expires_at + (await sys(ctx, "ccp_upload_grace_s"))) { await ctx.db.run("UPDATE vf_ccp_sessions SET status='EXPIRED', ended_reason='code_expired', updated_at=? WHERE id=? AND status='LIVE_PROOF_PENDING'", now, s.id); throw new HttpError(410, "code_expired", "انتهت صلاحية الرمز: ابدأ إثباتاً جديداً"); }
  if (s.status !== "LIVE_PROOF_PENDING") throw new HttpError(s.status === "EXPIRED" ? 410 : 409, s.status === "EXPIRED" ? "code_expired" : "wrong_state", "جلسة الإثبات ليست مفتوحة للإطارات");
  if (idx !== have.length + 1) throw new HttpError(409, "frame_order", "الإطارات تُرسل بالترتيب: كامل ثم زاوية ثم تفصيل", { expected: have.length + 1 });
  if (have.some((f) => f.sha256 === sha)) throw new HttpError(409, "frame_duplicate", "الإطار مطابق لإطار سابق: غيّر زاوية الوصل أو قرّب الهاتف");
  const stream = String(h.stream ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64), offset = Math.max(0, Math.min(1e7, +h.offset || 0));
  if (stream.length < 8) throw new HttpError(400, "validation_error", "معرّف البث الحي مفقود");
  if (idx === 1) { const r = await ctx.db.run("UPDATE vf_ccp_sessions SET stream_id=?, updated_at=? WHERE id=? AND stream_id IS NULL", stream, now, s.id); if (!r.changes) { const c = await ctx.db.one("SELECT stream_id FROM vf_ccp_sessions WHERE id=?", s.id); if (c.stream_id !== stream) throw new HttpError(409, "stream_mismatch", "الإطارات يجب أن تُلتقط في جلسة كاميرا واحدة"); } }
  else if (s.stream_id !== stream) { await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", now, order.id, order.merchant_id, "ccp_live_stream_mismatch", "warn", "{}"); throw new HttpError(409, "stream_mismatch", "الإطارات يجب أن تُلتقط في جلسة كاميرا واحدة"); }
  const prev = have[have.length - 1], gap = await sys(ctx, "ccp_frame_min_gap_ms");
  if (prev && (offset - prev.offset_ms < gap || (now - prev.received_at) * 1000 < gap * 0.6)) throw new HttpError(409, "frame_too_fast", "انتظر لحظة بين الإطارات");
  if (offset > ((await sys(ctx, "ccp_code_ttl_s")) + (await sys(ctx, "ccp_upload_grace_s"))) * 1000) throw new HttpError(410, "code_expired", "انتهت صلاحية الرمز: ابدأ إثباتاً جديداً");
  // إعادة استعمال إطار في طلب آخر = محاولة إعادة استعمال مثبتة
  const other = await ctx.db.one("SELECT f.session_id, s2.order_id FROM vf_ccp_frames f JOIN vf_ccp_sessions s2 ON s2.id=f.session_id WHERE f.sha256=? AND s2.order_id<>? LIMIT 1", sha, order.id);
  if (other) { await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,original_order_id,merchant_id,detail) VALUES (?,?,?,?,?,?,?)", now, "receipt_image_reused", sha.slice(0, 32), order.id, other.order_id, order.merchant_id, '{"live_frame":true}'); throw new HttpError(409, "proof_already_used", "هذا الإثبات استُعمل من قبل"); }
  const d = decode(u8); if (d.error) throw new HttpError(415, "image_type", "تعذّر قراءة الإطار");
  const quality = JSON.stringify(Object.fromEntries(Object.entries(jsonParse(h.quality, {}) ?? {}).filter(([k, v]) => /^[a-z_]{1,20}$/.test(k) && Number.isFinite(+v)).slice(0, 12).map(([k, v]) => [k, +(+v).toFixed(3)])));
  const key = ctx.store ? `ccp/live/${s.id}/${idx}` : null; if (key) await ctx.store.put(key, u8);
  try { await ctx.db.run("INSERT INTO vf_ccp_frames (session_id,idx,kind,offset_ms,client_at,received_at,sha256,bytes,width,height,quality,image_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", s.id, idx, FRAME_KINDS[idx - 1], Math.round(offset), null, now, sha, u8.length, d.w, d.h, quality, key); }
  catch (e) { if (DB.isUnique(e)) { const f2 = await framesOf(ctx, s.id); if (f2.find((f) => f.idx === idx)?.sha256 === sha) return { ...sessionView(s, f2, now), duplicate: true }; throw new HttpError(409, "frame_conflict", "الإطار مستلم مسبقاً"); } throw e; }
  const dev = deviceRisk(h.device); if (dev.label && !(await ctx.db.val("SELECT device_label FROM vf_ccp_sessions WHERE id=?", s.id))) await ctx.db.run("UPDATE vf_ccp_sessions SET device_label=?, device_risk=?, updated_at=? WHERE id=? AND device_label IS NULL", dev.label, dev.risk, now, s.id);
  const all = await framesOf(ctx, s.id); let st = s.status;
  if (all.length === 3) { const r = await ctx.db.run("UPDATE vf_ccp_sessions SET status='LIVE_PROOF_RECEIVED', updated_at=? WHERE id=? AND status='LIVE_PROOF_PENDING'", now, s.id); if (r.changes) st = "LIVE_PROOF_RECEIVED"; }
  else await ctx.db.run("UPDATE vf_ccp_sessions SET updated_at=? WHERE id=?", now, s.id);
  return sessionView({ ...s, status: st }, all, now);
}

/** يحلّل الإطارات الثلاثة معاً عبر المحرك. يُستدعى مرة واحدة فعلياً: الاستدعاءات المتكررة تعيد النتيجة المخزَّنة. */
export async function analyzeLive(ctx, order, sessionId) {
  const now = ctx.now(); let s = await ctx.db.one("SELECT * FROM vf_ccp_sessions WHERE id=? AND order_id=?", sessionId, order.id); if (!s) throw new HttpError(404, "not_found", "جلسة الإثبات غير موجودة");
  if (SESSION_FINAL.includes(s.status)) return sessionView(s, await framesOf(ctx, s.id), now);
  if (s.status === "LIVE_PROOF_ANALYZING" && now - (s.analyzing_at ?? 0) < 120) return sessionView(s, await framesOf(ctx, s.id), now);
  const frames = await framesOf(ctx, s.id); if (frames.length < 3) throw new HttpError(409, "frames_incomplete", "أكمل الإطارات الثلاثة أولاً", { have: frames.length });
  const claim = await ctx.db.run("UPDATE vf_ccp_sessions SET status='LIVE_PROOF_ANALYZING', analyzing_at=?, updated_at=? WHERE id=? AND status IN ('LIVE_PROOF_RECEIVED','LIVE_PROOF_ANALYZING') AND (status='LIVE_PROOF_RECEIVED' OR analyzing_at<?)", now, now, s.id, now - 120);
  if (!claim.changes) { s = await ctx.db.one("SELECT * FROM vf_ccp_sessions WHERE id=?", s.id); return sessionView(s, await framesOf(ctx, s.id), now); }
  let out;
  try {
    const bytes = []; for (const f of frames) { const b = ctx.store ? await ctx.store.get(f.image_key) : null; if (!b) throw new Error("frame_missing:" + f.idx); bytes.push(b instanceof Uint8Array ? b : new Uint8Array(b)); }
    const fresh = await loadOrder(ctx, order.id), dev = { label: s.device_label ?? null, risk: s.device_risk ?? "unknown" };
    out = await processCcpProof(ctx, fresh, bytes[0], "image/jpeg", { live: { session: s, frames, bytes, device: dev, geos: bytes.map(frameGeometry), compareFrames } });
  } catch (e) {
    await ctx.db.run("UPDATE vf_ccp_sessions SET status='LIVE_PROOF_RECEIVED', updated_at=? WHERE id=? AND status='LIVE_PROOF_ANALYZING'", ctx.now(), s.id);   // فشل تقني: يُعاد التحليل دون استهلاك محاولة
    console.error("live_analyze", e); throw new HttpError(503, "analysis_unavailable", "تعذّر التحليل الآن، أعد المحاولة بعد لحظات");
  }
  const verdict = out.verdict ?? (out.outcome === "confirmed" ? "VERIFIED" : out.outcome === "retry" ? "RECAPTURE_REQUIRED" : out.outcome === "review" ? "REVIEW_REQUIRED" : "REJECTED_TAMPERING");
  const status = out.outcome === "ignored" ? "LIVE_PROOF_RECEIVED" : VERDICT_TO_STATUS[verdict] ?? "REVIEW_REQUIRED";
  const result = JSON.stringify({ outcome: out.outcome, reasons: (out.reasons ?? []).slice(0, 6) });
  await ctx.db.run("UPDATE vf_ccp_sessions SET status=?, result=?, ended_reason=?, updated_at=? WHERE id=?", status, result, out.outcome === "ignored" ? null : (out.reasons?.[0] ?? verdict), ctx.now(), s.id);
  return sessionView(await ctx.db.one("SELECT * FROM vf_ccp_sessions WHERE id=?", s.id), await framesOf(ctx, s.id), ctx.now());
}
