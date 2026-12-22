import { HttpError, ok, raw } from "../lib/http.js";
import { jsonParse, minorToDzd, randString, sanitizeText, sha256Hex, clampInt, randToken } from "../lib/util.js";
import { createOrder, loadOrder, merchantView, transitionFrom, guarded, transition, currentPeriod } from "../core/orders.js";
import { assuranceOf, STATES } from "../core/states.js";
import { createApiKey } from "./auth.js";
import { resolveReview } from "../core/review.js";
import { setWebhook, rotateWebhookSecret } from "../adapter/outbox.js";
import { resolveSms } from "../settle/eccp.js";
import { DB } from "../lib/db.js";

const RIP_RE = /^\d{20}$/;
const defaults = { display_name: "", session_ttl_min: 60, protection: { turnstile: true, require_google: false, otp: "auto", max_challenge_attempts: 2, ccp_policy: "auto", allow_masked_beneficiary: true, review_unverified: false } };
const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function merchantRoutes(r, ctx) {
  const M = { auth: "merchant" };
  const getMerchant = (req) => ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", req.merchantId);
  const ownOrder = async (req) => { const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=? AND merchant_id=?", req.params.id, req.merchantId); if (!o) throw new HttpError(404, "not_found", "غير موجود"); return o; };

  r.get("/v1/merchant/settings", M, async (req) => { const m = await getMerchant(req), s = jsonParse(m.settings, {}), wh = await ctx.db.one("SELECT url FROM vf_webhooks WHERE merchant_id=?", m.id);
    return ok({ ...defaults, ...s, protection: { ...defaults.protection, ...(s.protection ?? {}) }, name: m.name, webhook: { url: wh?.url ?? null }, sms_layer: !!m.sms_layer, mode: m.mode, turnstile_available: !!ctx.cfg.TURNSTILE_SECRET, google_available: !!ctx.cfg.GOOGLE_CLIENT_ID }); });
  r.put("/v1/merchant/settings", M, async (req) => {
    const b = req.json(), m = await getMerchant(req), cur = jsonParse(m.settings, {}), p = { ...defaults.protection, ...(cur.protection ?? {}) }, bp = b.protection ?? {};
    const next = { ...cur, display_name: "display_name" in b ? sanitizeText(b.display_name, 60) : cur.display_name ?? "", session_ttl_min: "session_ttl_min" in b ? clampInt(b.session_ttl_min, 60, 5, 1440) : cur.session_ttl_min ?? 60,
      protection: { turnstile: "turnstile" in bp ? !!bp.turnstile : p.turnstile, require_google: "require_google" in bp ? !!bp.require_google : p.require_google, otp: ["auto", "always", "never"].includes(bp.otp) ? bp.otp : p.otp, max_challenge_attempts: "max_challenge_attempts" in bp ? clampInt(bp.max_challenge_attempts, 2, 1, 3) : p.max_challenge_attempts, ccp_policy: ["auto", "review"].includes(bp.ccp_policy) ? bp.ccp_policy : p.ccp_policy, allow_masked_beneficiary: "allow_masked_beneficiary" in bp ? !!bp.allow_masked_beneficiary : p.allow_masked_beneficiary, review_unverified: "review_unverified" in bp ? !!bp.review_unverified : !!p.review_unverified } };
    await ctx.db.run("UPDATE vf_merchants SET settings=? WHERE id=?", JSON.stringify(next), m.id); let secret = null;
    if (b.webhook && "url" in b.webhook) { if (b.webhook.url === null || b.webhook.url === "") await ctx.db.run("DELETE FROM vf_webhooks WHERE merchant_id=?", m.id); else { const w = await setWebhook(ctx, m.id, String(b.webhook.url)); if (!w.ok) throw new HttpError(400, "validation_error", "عنوان Webhook يجب أن يكون https عاماً"); secret = w.secret; } }
    if (b.webhook?.rotate_secret) secret = await rotateWebhookSecret(ctx, m.id);
    await ctx.audit(req.actor, "merchant.settings", m.id); return ok({ ok: true, webhook_secret: secret });
  });
  // ── الحسابات ──
  r.get("/v1/merchant/accounts", M, async (req) => ok({ items: await ctx.db.all("SELECT id,type,label,rip,ccp_number,ccp_key,holder_name,is_default,status FROM vf_accounts WHERE merchant_id=? AND status='active' ORDER BY id", req.merchantId) }));
  r.post("/v1/merchant/accounts", M, async (req) => {
    const b = req.json(), type = b.type, holder = sanitizeText(b.holder_name, 80); if (!["rip", "ccp"].includes(type)) throw new HttpError(400, "validation_error", "type: rip|ccp"); if (holder.length < 2) throw new HttpError(400, "validation_error", "اسم صاحب الحساب مطلوب", { holder_name: "required" });
    let rip = null, num = null, key = null;
    if (type === "rip") { rip = String(b.rip ?? "").replace(/\s/g, ""); if (!RIP_RE.test(rip)) throw new HttpError(400, "validation_error", "RIP يجب أن يكون 20 رقماً", { rip: "invalid" }); }
    else { num = String(b.ccp_number ?? "").replace(/\D/g, ""); key = String(b.ccp_key ?? "").replace(/\D/g, ""); if (num.length < 6 || num.length > 12 || key.length !== 2) throw new HttpError(400, "validation_error", "رقم CCP (6–12 رقماً) ومفتاح (رقمان)", { ccp_number: "invalid" }); }
    const def = b.is_default ? 1 : 0; if (def) await ctx.db.run("UPDATE vf_accounts SET is_default=0 WHERE merchant_id=? AND type=?", req.merchantId, type);
    const x = await ctx.db.run("INSERT INTO vf_accounts (merchant_id,type,label,rip,ccp_number,ccp_key,holder_name,is_default,created_at) VALUES (?,?,?,?,?,?,?,?,?)", req.merchantId, type, sanitizeText(b.label, 40), rip, num, key, holder, def, ctx.now());
    await ctx.audit(req.actor, "account.add", x.id, { type }); return ok({ id: x.id }, 201);
  });
  r.delete("/v1/merchant/accounts/:id", M, async (req) => { const x = await ctx.db.run("UPDATE vf_accounts SET status='removed' WHERE id=? AND merchant_id=?", +req.params.id, req.merchantId); if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); await ctx.audit(req.actor, "account.remove", req.params.id); return ok({ ok: true }); });
  // ── الطلبات ──
  const create = async (req) => { const m = await getMerchant(req), res = await createOrder(ctx, m, req.json(), { source: "merchant:" + req.actor });
    return { order: res.order, body: { ...merchantView(res.order), pay_url: res.pay_url, pay_token: res.pay_token, expires_at: res.order.session_expires_at } }; };
  r.post("/v1/merchant/payments", { ...M, limit: { key: "mpay", max: 120, win: 3600 } }, async (req) => ok((await create(req)).body, 201));
  r.get("/v1/merchant/payments/export.csv", M, async (req) => {
    const from = +req.query.from || 0, to = +req.query.to || ctx.now() + 1, st = STATES.includes(req.query.state) ? req.query.state : null;
    const rows = await ctx.db.all(`SELECT * FROM vf_orders WHERE merchant_id=? AND created_at>=? AND created_at<=? ${st ? "AND state=?" : ""} ORDER BY created_at DESC LIMIT 5000`, req.merchantId, from, to, ...(st ? [st] : []));
    const head = ["id", "external_ref", "title", "amount_dzd", "method", "state", "assurance", "proof_level", "created_at", "proof_at", "confirmed_at", "settled_at", "txid_hash"];
    const lines = [head.join(",")].concat(rows.map((o) => [o.id, o.external_ref, o.title, minorToDzd(o.amount_minor), o.method, o.state, assuranceOf(o.state, o.proof_level), o.proof_level, o.created_at, o.proof_at, o.confirmed_at, o.settled_at, o.txid_hash].map(csvCell).join(",")));
    return raw("\ufeff" + lines.join("\n"), "text/csv; charset=utf-8", 200, { "content-disposition": 'attachment; filename="sabyor-verify-payments.csv"' });
  });
  r.get("/v1/merchant/payments", M, async (req) => {
    const lim = clampInt(req.query.limit, 50, 1, 100), after = +req.query.after || 0, a = [req.merchantId]; let q = "SELECT * FROM vf_orders WHERE merchant_id=?";
    if (STATES.includes(req.query.state)) { q += " AND state=?"; a.push(req.query.state); } if (req.query.q) { q += " AND (title LIKE ? OR external_ref LIKE ? OR id LIKE ?)"; const l = "%" + String(req.query.q).replace(/[%_]/g, "").slice(0, 40) + "%"; a.push(l, l, l); }
    if (after) { q += " AND rowid<?"; a.push(after); } const rows = await ctx.db.all(q.replace("SELECT *", "SELECT rowid AS _rid, *") + " ORDER BY rowid DESC LIMIT ?", ...a, lim + 1);
    const more = rows.length > lim, items = rows.slice(0, lim); return ok({ items: items.map(merchantView), next: more ? items[items.length - 1]._rid : null });
  });
  r.get("/v1/merchant/payments/:id", M, async (req) => {
    const o = await ownOrder(req), events = await ctx.db.all("SELECT at,from_state,to_state,reason,source FROM vf_order_events WHERE order_id=? ORDER BY id", o.id);
    const proofs = (await ctx.db.all("SELECT id,kind,received_at,verdict,technical_status,reasons,fields,evidence,raw_excerpt FROM vf_proofs WHERE order_id=? ORDER BY id", o.id)).map((p) => ({ ...p, reasons: jsonParse(p.reasons, []), fields: jsonParse(p.fields, {}), evidence: jsonParse(p.evidence, {}) }));
    const checks = proofs.length ? proofs[proofs.length - 1].evidence.checks ?? [] : [], sms = await ctx.db.one("SELECT id,amount_minor,sms_at,status FROM vf_sms_events WHERE order_id=?", o.id);
    const live = (await ctx.db.all("SELECT id,status,created_at,expires_at,device_label,device_risk,ended_reason FROM vf_ccp_sessions WHERE order_id=? ORDER BY created_at DESC LIMIT 10", o.id)), liveFrames = live.length ? await ctx.db.all("SELECT session_id,idx,kind,received_at,bytes,width,height FROM vf_ccp_frames WHERE session_id=? ORDER BY idx", live[0].id) : [];
    return ok({ ...merchantView(o), events, proofs, checks, sms, live: live.map((x, i) => ({ ...x, frames: i === 0 ? liveFrames : undefined })) });
  });
  r.post("/v1/merchant/payments/:id/cancel", M, async (req) => {
    const o = await ownOrder(req); const t = await transitionFrom(ctx, o.id, ["CREATED", "IDENTITY_CHECKED", "DEAL_MATCHED", "PAYMENT_PENDING"], "EXPIRED", { reason: "cancelled_by_merchant", source: "merchant:" + req.actor });
    if (!t.ok) throw new HttpError(409, "not_cancellable", "لا يمكن إلغاء الطلب في حالته الحالية"); await ctx.audit(req.actor, "payment.cancel", o.id); return ok({ ok: true });
  });
  /* إقرار التاجر بالاستلام: علم منفصل عن تحقق الإثبات وعن ثبوت المال؛ لا يغيّر الحالة ولا يُطلق استحقاقاً. متكرر الاستدعاء بلا أثر. */
  r.post("/v1/merchant/payments/:id/acknowledge", { ...M, limit: { key: "mack", max: 120, win: 3600 } }, async (req) => {
    const o = await ownOrder(req); if (!["TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED"].includes(o.state)) throw new HttpError(409, "not_verified", "لا يُقَرّ بالاستلام قبل تحقق الإثبات");
    if (o.seller_ack_at) return ok({ ok: true, already: true, seller_ack_at: o.seller_ack_at });
    const now = ctx.now(), r2 = await ctx.db.run("UPDATE vf_orders SET seller_ack_at=?, seller_ack_by=? WHERE id=? AND merchant_id=? AND seller_ack_at IS NULL AND state IN ('TRANSFER_CONFIRMED','SETTLEMENT_VERIFIED')", now, String(req.actor ?? "merchant").slice(0, 60), o.id, o.merchant_id);
    if (r2.changes) { await ctx.db.run("INSERT INTO vf_order_events (order_id,at,from_state,to_state,reason,source,detail) VALUES (?,?,?,?,?,?,?)", o.id, now, o.state, o.state, "seller_acknowledged", "merchant:" + req.actor, null); await ctx.audit(req.actor, "payment.acknowledge", o.id); }
    return ok({ ok: true, already: !r2.changes, seller_ack_at: r2.changes ? now : (await loadOrder(ctx, o.id)).seller_ack_at });
  });
  r.post("/v1/merchant/payments/:id/review", { ...M, limit: { key: "mrev", max: 60, win: 3600 } }, async (req) => {
    const o = await ownOrder(req), b = req.json(), decision = b.decision; if (!["approve", "reject"].includes(decision)) throw new HttpError(400, "validation_error", "decision: approve|reject");
    return ok(await resolveReview(ctx, o, { decision, note: sanitizeText(b.note, 300), actor: req.actor, via: "merchant" }));
  });
  // ── الأجهزة وإشعارات ECCP (اختيارية) ──
  r.post("/v1/merchant/devices/pairing-code", M, async (req) => {
    const m = await getMerchant(req); if (!m.sms_layer) throw new HttpError(403, "sms_layer_disabled", "طبقة إشعارات ECCP غير مفعّلة لحسابك"); await ctx.limit("pair:" + m.id, 10, 3600);
    const code = randString(8, "ABCDEFGHJKMNPQRSTUVWXYZ23456789"), exp = ctx.now() + 600; await ctx.db.run("INSERT INTO vf_pairing_codes (code_hash,merchant_id,expires_at) VALUES (?,?,?)", await ctx.h("pair", code), m.id, exp); return ok({ code, expires_at: exp }, 201);
  });
  r.get("/v1/merchant/devices", M, async (req) => ok({ items: await ctx.db.all("SELECT id,name,status,paired_at,last_seen,app_version FROM vf_devices WHERE merchant_id=? ORDER BY paired_at DESC", req.merchantId) }));
  r.delete("/v1/merchant/devices/:id", M, async (req) => { const x = await ctx.db.run("UPDATE vf_devices SET status='revoked', revoked_at=? WHERE id=? AND merchant_id=? AND status='active'", ctx.now(), req.params.id, req.merchantId); if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); await ctx.audit(req.actor, "device.revoke", req.params.id); return ok({ ok: true }); });
  r.get("/v1/merchant/sms-events", M, async (req) => ok({ items: (await ctx.db.all("SELECT id,device_id,amount_minor,sms_at,received_at,status,order_id,candidates FROM vf_sms_events WHERE merchant_id=? ORDER BY id DESC LIMIT 100", req.merchantId)).map((e) => ({ ...e, amount_dzd: minorToDzd(e.amount_minor), candidates: jsonParse(e.candidates, []) })) }));
  r.post("/v1/merchant/sms-events/:id/resolve", M, async (req) => { const res = await resolveSms(ctx, req.merchantId, +req.params.id, String(req.json().order_id ?? ""), req.actor); if (!res.ok) throw new HttpError(409, res.code ?? "conflict", "تعذّر الحسم: " + (res.code ?? "")); return ok({ ok: true }); });
  // ── المفاتيح والاشتراك ──
  r.get("/v1/merchant/api-keys", M, async (req) => ok({ items: await ctx.db.all("SELECT id,prefix,label,scopes,created_at,last_used,revoked_at FROM vf_api_keys WHERE merchant_id=? ORDER BY id DESC", req.merchantId) }));
  r.post("/v1/merchant/api-keys", { ...M, session_only: true }, async (req) => { const k = await createApiKey(ctx, req.merchantId, req.json().label); await ctx.audit(req.actor, "apikey.create", k.id); return ok({ id: k.id, key: k.key, prefix: k.prefix }, 201); });
  r.delete("/v1/merchant/api-keys/:id", { ...M, session_only: true }, async (req) => { const x = await ctx.db.run("UPDATE vf_api_keys SET revoked_at=? WHERE id=? AND merchant_id=? AND revoked_at IS NULL", ctx.now(), +req.params.id, req.merchantId); if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); await ctx.audit(req.actor, "apikey.revoke", req.params.id); return ok({ ok: true }); });
  const subView = async (req) => { const m = await getMerchant(req), plan = m.plan_id ? await ctx.db.one("SELECT * FROM vf_plans WHERE id=?", m.plan_id) : null, per = await currentPeriod(ctx, m), used = await ctx.db.val("SELECT COUNT(*) FROM vf_usage WHERE merchant_id=? AND period_start=?", m.id, per.start);
    return { plan: plan && { id: plan.id, name: plan.name, monthly_price_minor: plan.monthly_price_minor }, period: { start: per.start, end: per.end }, usage: { ops: used, limit: m.ops_limit_override ?? plan?.ops_limit ?? 0 }, features: { sms_layer: !!m.sms_layer, ccp: plan ? !!plan.ccp_allowed : true } }; };
  r.get("/v1/merchant/subscription", M, async (req) => ok(await subView(req)));
  r.put("/v1/merchant/subscription", { ...M, session_only: true }, async (req) => {
    const m = await getMerchant(req); if (m.mode === "integrated" || ctx.cfg.DEPLOYMENT === "integrated") throw new HttpError(403, "managed_by_sabyor", "اشتراكك يُدار من حساب SABYOR");
    const plan = await ctx.db.one("SELECT * FROM vf_plans WHERE id=? AND active=1", String(req.json().plan_id ?? "")); if (!plan) throw new HttpError(404, "not_found", "باقة غير معروفة");
    const now = ctx.now(), d = new Date(now * 1000), start = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000), end = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000);
    await ctx.db.batch([["UPDATE vf_subscriptions SET status='replaced' WHERE merchant_id=? AND status='active'", m.id], ["INSERT INTO vf_subscriptions (merchant_id,plan_id,period_start,period_end) VALUES (?,?,?,?)", m.id, plan.id, start, end], ["UPDATE vf_merchants SET plan_id=? WHERE id=?", plan.id, m.id]]); await ctx.audit(req.actor, "subscription.change", m.id, { plan: plan.id }); return ok(await subView(req));
  });
  r.get("/v1/merchant/plans", M, async () => ok({ items: await ctx.db.all("SELECT id,name,monthly_price_minor,ops_limit,ccp_allowed,sms_layer_allowed FROM vf_plans WHERE active=1 ORDER BY monthly_price_minor") }));
  r.get("/v1/merchant/usage", M, async (req) => ok({ items: await ctx.db.all("SELECT order_id,period_start,at FROM vf_usage WHERE merchant_id=? ORDER BY id DESC LIMIT 200", req.merchantId) }));
  r.get("/v1/merchant/stats", M, async (req) => {
    const rows = await ctx.db.all("SELECT state, COUNT(*) AS n, COALESCE(SUM(amount_minor),0) AS amt FROM vf_orders WHERE merchant_id=? GROUP BY state", req.merchantId), by = {}; let confirmed = 0, closed = 0, total = 0;
    for (const x of rows) { by[x.state] = x.n; total += x.n; if (["TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED"].includes(x.state)) { confirmed += x.amt; } if (["TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED", "REJECTED", "REVIEW_REQUIRED"].includes(x.state)) closed += x.n; }
    const ok2 = (by.TRANSFER_CONFIRMED ?? 0) + (by.SETTLEMENT_VERIFIED ?? 0);
    return ok({ counts_by_state: by, total, success_rate: closed ? Math.round((ok2 / closed) * 1000) / 10 : null, confirmed_minor_total: confirmed, confirmed_dzd_total: minorToDzd(confirmed) });
  });
  return { create };
}
export { sha256Hex, randToken };
