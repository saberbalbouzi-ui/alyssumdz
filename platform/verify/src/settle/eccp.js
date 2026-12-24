/* طبقة تأكيد وصول الأموال الاختيارية (إشعارات ECCP عبر تطبيق Android). لا تؤثر أبداً على TRANSFER_CONFIRMED؛ تضيف SETTLEMENT_VERIFIED فقط. */
import { transitionFrom, transition, guarded, loadOrder } from "../core/orders.js";
import { sys } from "../core/ctx.js";
import { DB } from "../lib/db.js";

const SKEW = 300;
export function validateEvent(e, nowS) {
  if (!e || typeof e !== "object") return "bad_event";
  if (typeof e.eid !== "string" || !/^[A-Za-z0-9._:-]{8,80}$/.test(e.eid)) return "bad_eid";
  if (!Number.isSafeInteger(e.amount_minor) || e.amount_minor <= 0 || e.amount_minor > 100_000_000_00) return "bad_amount";
  if (!Number.isSafeInteger(e.sms_at) || e.sms_at < (nowS - 30 * 86400) * 1000 || e.sms_at > (nowS + SKEW) * 1000) return "bad_time";
  if (e.kind !== "eccp_credit") return "bad_kind"; return null;
}
/** مرشحو المطابقة: طلبات التاجر المؤكَّدة التحويل ولم تُسوَّ، بالمبلغ نفسه، وإشعار بعد التحويل ضمن نافذة */
export async function candidatesFor(ctx, ev, windowS) {
  const smsS = Math.floor(ev.sms_at / 1000);
  return ctx.db.all(`SELECT id, amount_minor, COALESCE(transfer_at, confirmed_at) AS ref_at, method FROM vf_orders WHERE merchant_id=? AND state='TRANSFER_CONFIRMED' AND amount_minor=? AND COALESCE(transfer_at, confirmed_at) IS NOT NULL
    AND ? >= COALESCE(transfer_at, confirmed_at) - ? AND ? <= COALESCE(transfer_at, confirmed_at) + ? AND id NOT IN (SELECT order_id FROM vf_sms_events WHERE order_id IS NOT NULL AND status IN ('matched','resolved'))`, ev.merchant_id, ev.amount_minor, smsS, SKEW, smsS, windowS);
}
async function settle(ctx, ev, orderId, status, source) {
  const o = await loadOrder(ctx, orderId); if (!o || o.state !== "TRANSFER_CONFIRMED") return { ok: false };
  try {
    const r = await transition(ctx, o, "SETTLEMENT_VERIFIED", { reason: "eccp_notice_matched", source, set: { settled_at: ctx.now() }, extras: [guarded("UPDATE vf_sms_events SET status=?, order_id=? WHERE id=? AND status IN ('pending','unmatched','ambiguous') AND {GUARD}", status, orderId, ev.id)] });
    return { ok: r.ok };
  } catch (e) { if (DB.isUnique(e)) return { ok: false, dup: true }; throw e; }
}
export async function matchSms(ctx, ev) {
  const windowS = (await sys(ctx, "settle_window_min")) * 60, cands = await candidatesFor(ctx, ev, windowS);
  if (cands.length === 1) { const r = await settle(ctx, ev, cands[0].id, "matched", "eccp"); return r.ok ? { status: "matched", order_id: cands[0].id } : { status: "pending" }; }
  if (cands.length > 1) { await ctx.db.run("UPDATE vf_sms_events SET status='ambiguous', candidates=? WHERE id=? AND status IN ('pending','unmatched','ambiguous')", JSON.stringify(cands.map((c) => c.id)), ev.id); return { status: "ambiguous", candidates: cands.map((c) => c.id) }; }
  await ctx.db.run("UPDATE vf_sms_events SET status='unmatched' WHERE id=? AND status='pending'", ev.id); return { status: "unmatched" };
}
export async function ingestDeviceEvents(ctx, device, events) {
  const out = { accepted: 0, duplicates: 0, rejected: 0, matched: [] }, nowSec = ctx.now();
  for (const e of Array.isArray(events) ? events.slice(0, 50) : []) {
    const bad = validateEvent(e, nowSec); if (bad) { out.rejected++; continue; }
    const ins = await ctx.db.run("INSERT OR IGNORE INTO vf_sms_events (merchant_id,device_id,event_id,amount_minor,sms_at,received_at) VALUES (?,?,?,?,?,?)", device.merchant_id, device.id, e.eid, e.amount_minor, e.sms_at, nowSec);
    if (!ins.changes) { out.duplicates++; continue; } out.accepted++;
    const ev = await ctx.db.one("SELECT * FROM vf_sms_events WHERE id=?", ins.id), r = await matchSms(ctx, ev); if (r.status === "matched") out.matched.push({ eid: e.eid, order_id: r.order_id });
  }
  return out;
}
/** إعادة محاولة المطابقة للإشعارات غير المطابَقة (قد يصل الإشعار قبل معالجة بريد التحويل) */
export async function reconcileSms(ctx, merchantId = null) {
  const since = ctx.now() - (await sys(ctx, "settle_window_min")) * 60 - 3600;
  const rows = await ctx.db.all(`SELECT * FROM vf_sms_events WHERE status IN ('unmatched','pending','ambiguous') AND received_at>? ${merchantId ? "AND merchant_id=?" : ""} LIMIT 200`, ...(merchantId ? [since, merchantId] : [since]));
  let n = 0; for (const ev of rows) { const r = await matchSms(ctx, ev); if (r.status === "matched") n++; } return n;
}
/** حسم يدوي من التاجر لإشعار غامض/غير مطابق: يربطه بطلب محدد (شرط: مؤكَّد التحويل وبالمبلغ نفسه) */
export async function resolveSms(ctx, merchantId, eventId, orderId, actor) {
  const ev = await ctx.db.one("SELECT * FROM vf_sms_events WHERE id=? AND merchant_id=?", eventId, merchantId); if (!ev || !["ambiguous", "unmatched", "pending"].includes(ev.status)) return { ok: false, code: "not_resolvable" };
  const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=? AND merchant_id=?", orderId, merchantId); if (!o || o.state !== "TRANSFER_CONFIRMED" || o.amount_minor !== ev.amount_minor) return { ok: false, code: "order_mismatch" };
  const r = await settle(ctx, ev, o.id, "resolved", "merchant:" + actor); if (r.ok) await ctx.audit(actor, "sms.resolve", o.id, { event: ev.id }); return r.ok ? { ok: true } : { ok: false, code: "conflict" };
}
