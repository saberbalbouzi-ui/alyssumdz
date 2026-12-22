import { HttpError, ok } from "../lib/http.js";
import { clampInt, jsonParse, minorToDzd, sanitizeText, hashPassword } from "../lib/util.js";
import { SYSTEM_DEFAULTS } from "../core/ctx.js";
import { STATES } from "../core/states.js";
import { merchantView, loadOrder } from "../core/orders.js";
import { resolveReview } from "../core/review.js";

const SETTABLE_SYS = { trusted_sender_domains: (v) => (Array.isArray(v) ? v.map((x) => String(x).toLowerCase().trim()).filter((x) => /^[a-z0-9.-]{3,100}$/.test(x)).slice(0, 30) : null),
  accept_upstream_auth: (v) => !!v, upstream_authserv_id: (v) => String(v ?? "").slice(0, 100), proof_window_min: (v) => clampInt(v, 15, 5, 120), ccp_window_hours: (v) => clampInt(v, 24, 1, 168), ccp_live_required: (v) => !!v, ccp_code_ttl_s: (v) => clampInt(v, 300, 120, 900), ccp_live_max_sessions: (v) => clampInt(v, 5, 1, 20), late_grace_min: (v) => clampInt(v, 30, 0, 240),
  transfer_skew_min: (v) => clampInt(v, 3, 0, 30), transfer_max_age_min: (v) => clampInt(v, 60, 5, 1440), max_proof_attempts: (v) => clampInt(v, 3, 1, 10), challenge_max_attempts: (v) => clampInt(v, 2, 1, 3),
  settle_window_min: (v) => clampInt(v, 180, 10, 2880), eccp_sender_patterns: (v) => (Array.isArray(v) ? v.map((x) => sanitizeText(x, 40)).filter(Boolean).slice(0, 20) : null), eccp_body_hints: (v) => (Array.isArray(v) ? v.map((x) => sanitizeText(x, 40)).filter(Boolean).slice(0, 30) : null),
  min_masked_digits: (v) => clampInt(v, 12, 8, 20), ocr_min_confidence: (v) => Math.min(1, Math.max(0.3, +v || 0.6)), ccp_require_visual: (v) => !!v, otp_ttl_min: (v) => clampInt(v, 5, 1, 30), otp_max_attempts: (v) => clampInt(v, 5, 3, 10),
  retention_days: (v) => { if (!v || typeof v !== "object") return null; const d = { proof_excerpt: 30, buyer_obs: 30, mail_orphans: 14, images: 90, images_open_max: 180 }; const o = { ...d }; for (const k of Object.keys(d)) if (v[k] !== undefined) o[k] = clampInt(v[k], d[k], k === "images" ? 7 : 1, k === "images_open_max" ? 730 : 365); if (o.images_open_max < o.images) o.images_open_max = o.images; return o; } };

import { usageStats, referenceCost, PRICING_USD_PER_M, USD_DZD, ASSUMED } from "../ai/meter.js";
export function adminRoutes(r, ctx) {
  const A = { auth: "admin" }, page = (req) => ({ lim: clampInt(req.query.limit, 50, 1, 200), off: clampInt(req.query.offset, 0, 0, 100000) });
  r.get("/v1/admin/overview", A, async () => {
    const st = await ctx.db.all("SELECT state, COUNT(*) AS n FROM vf_orders GROUP BY state"), by = {}; for (const x of st) by[x.state] = x.n;
    const ok2 = (by.TRANSFER_CONFIRMED ?? 0) + (by.SETTLEMENT_VERIFIED ?? 0), closed = ok2 + (by.REJECTED ?? 0) + (by.REVIEW_REQUIRED ?? 0);
    return ok({ merchants: await ctx.db.val("SELECT COUNT(*) FROM vf_merchants"), active_merchants: await ctx.db.val("SELECT COUNT(*) FROM vf_merchants WHERE status='active'"), orders: await ctx.db.val("SELECT COUNT(*) FROM vf_orders"), counts_by_state: by, success_rate: closed ? Math.round((ok2 / closed) * 1000) / 10 : null,
      reuse_attempts: await ctx.db.val("SELECT COUNT(*) FROM vf_reuse_attempts"), fraud_events_24h: await ctx.db.val("SELECT COUNT(*) FROM vf_fraud_events WHERE at>?", ctx.now() - 86400), review_queue: by.REVIEW_REQUIRED ?? 0, devices: await ctx.db.val("SELECT COUNT(*) FROM vf_devices WHERE status='active'"), outbox_pending: await ctx.db.val("SELECT COUNT(*) FROM vf_outbox WHERE state='pending'"), outbox_dead: await ctx.db.val("SELECT COUNT(*) FROM vf_outbox WHERE state='dead'") });
  });
  r.get("/v1/admin/ai-usage", A, async (req) => {   // استهلاك Gemini الفعلي لـVerify فقط (application='sabyor_verify')، منفصلاً عن Design Studio وصفحات الهبوط
    const days = clampInt(req.query.days, 30, 1, 365), since = ctx.now() - days * 86400, recent = await ctx.db.all("SELECT feature,model_id,request_id,order_id,attempt_number,input_tokens,output_tokens,token_source,provider_cost_usd,exchange_rate,provider_cost_dzd,merchant_charge,status,latency_ms,created_at FROM vf_ai_usage WHERE created_at>=? ORDER BY id DESC LIMIT 100", since);
    return ok({ days, application: "sabyor_verify", measured: await usageStats(ctx, { since }), assumptions_not_billing: { ...ASSUMED, usd_dzd: USD_DZD, pricing_usd_per_million_tokens: PRICING_USD_PER_M, per_call_reference: referenceCost(1), average_with_retries_reference: referenceCost(1.25), max_per_order_reference: referenceCost(3) }, pricing_policy: await ctx.setting("sys:ccp_pricing", SYSTEM_DEFAULTS.ccp_pricing), recent });
  });
  r.get("/v1/admin/merchants", A, async (req) => { const { lim, off } = page(req); return ok({ items: await ctx.db.all("SELECT m.id,m.name,m.status,m.mode,m.plan_id,m.sms_layer,m.ops_limit_override,m.created_at,(SELECT COUNT(*) FROM vf_orders o WHERE o.merchant_id=m.id) AS orders FROM vf_merchants m ORDER BY m.id DESC LIMIT ? OFFSET ?", lim, off) }); });
  r.put("/v1/admin/merchants/:id", A, async (req) => {
    const id = +req.params.id, m = await ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", id); if (!m) throw new HttpError(404, "not_found", "غير موجود"); const b = req.json(), sets = [], a = [];
    if (ctx.cfg.DEPLOYMENT === "integrated" && m.mode === "integrated" && (b.plan_id !== undefined || b.sms_layer !== undefined || b.ops_limit_override !== undefined)) throw new HttpError(403, "managed_by_sabyor", "الباقة والحدود تُدار من منصة SABYOR (الاشتراك المركزي)");
    if (b.status) { if (!["active", "suspended"].includes(b.status)) throw new HttpError(400, "validation_error", "status"); sets.push("status=?"); a.push(b.status); }
    if (b.plan_id !== undefined) { if (b.plan_id !== null && !(await ctx.db.one("SELECT 1 FROM vf_plans WHERE id=?", String(b.plan_id)))) throw new HttpError(400, "validation_error", "باقة غير معروفة"); sets.push("plan_id=?"); a.push(b.plan_id); }
    if (b.sms_layer !== undefined) { sets.push("sms_layer=?"); a.push(b.sms_layer ? 1 : 0); }
    if (b.ops_limit_override !== undefined) { sets.push("ops_limit_override=?"); a.push(b.ops_limit_override === null ? null : clampInt(b.ops_limit_override, 0, 0, 10_000_000)); }
    if (!sets.length) throw new HttpError(400, "validation_error", "لا تغيير"); await ctx.db.run(`UPDATE vf_merchants SET ${sets.join(",")} WHERE id=?`, ...a, id);
    if (b.status === "suspended") await ctx.db.run("UPDATE vf_devices SET status='revoked', revoked_at=? WHERE merchant_id=? AND status='active'", ctx.now(), id);
    await ctx.audit(req.actor, "admin.merchant.update", id, b); return ok({ ok: true });
  });
  r.get("/v1/admin/payments", A, async (req) => { const { lim, off } = page(req), st = STATES.includes(req.query.state) ? req.query.state : null; return ok({ items: (await ctx.db.all(`SELECT * FROM vf_orders ${st ? "WHERE state=?" : ""} ORDER BY created_at DESC LIMIT ? OFFSET ?`, ...(st ? [st] : []), lim, off)).map((o) => ({ ...merchantView(o), merchant_id: o.merchant_id })) }); });
  /** طابور المراجعة الاستثنائية: كل عنصر مع آخر إثبات (الحقول المستخرجة والفحوص والسبب التقني) ليقرّر المشغّل بدليل لا بتخمين. أصل الصورة لا يُعاد هنا (يُحفظ بمفتاح خاص ويُحذف بسياسة الاحتفاظ). */
  r.get("/v1/admin/review-queue", A, async (req) => { const { lim, off } = page(req); const rows = await ctx.db.all("SELECT * FROM vf_orders WHERE state='REVIEW_REQUIRED' ORDER BY updated_at LIMIT ? OFFSET ?", lim, off), items = [];
    for (const o of rows) { const p = await ctx.db.one("SELECT kind,verdict,technical_status,reasons,fields,evidence,received_at FROM vf_proofs WHERE order_id=? ORDER BY id DESC LIMIT 1", o.id), m = await ctx.db.one("SELECT name FROM vf_merchants WHERE id=?", o.merchant_id);
      items.push({ ...merchantView(o), merchant_id: o.merchant_id, merchant_name: m?.name ?? null, proof: p && { kind: p.kind, verdict: p.verdict, technical: p.technical_status, reasons: jsonParse(p.reasons, []), fields: jsonParse(p.fields, {}), evidence: jsonParse(p.evidence, {}), received_at: p.received_at } }); }
    return ok({ items }); });
  r.post("/v1/admin/review/:id", { ...A, limit: { key: "arev", max: 120, win: 3600 } }, async (req) => {
    const b = req.json(), decision = b.decision, note = sanitizeText(b.note, 300); if (!["approve", "reject"].includes(decision)) throw new HttpError(400, "validation_error", "decision: approve|reject"); if (note.length < 5) throw new HttpError(400, "validation_error", "الملاحظة مطلوبة (5 أحرف فأكثر) لتوثيق القرار");
    const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=?", String(req.params.id)); if (!o) throw new HttpError(404, "not_found", "غير موجود");
    return ok(await resolveReview(ctx, await loadOrder(ctx, o.id), { decision, note, actor: req.actor, via: "admin" }));
  });
  r.get("/v1/admin/reuse-attempts", A, async (req) => { const { lim, off } = page(req); return ok({ items: await ctx.db.all("SELECT * FROM vf_reuse_attempts ORDER BY id DESC LIMIT ? OFFSET ?", lim, off) }); });
  r.get("/v1/admin/fraud-events", A, async (req) => { const { lim, off } = page(req); return ok({ items: (await ctx.db.all("SELECT * FROM vf_fraud_events ORDER BY id DESC LIMIT ? OFFSET ?", lim, off)).map((e) => ({ ...e, detail: jsonParse(e.detail, {}) })) }); });
  // — قائمة المخاطر: كل إدخال بمصدر وتاريخ وانتهاء ومسار اعتراض —
  r.get("/v1/admin/risk-list", A, async (req) => { const { lim, off } = page(req); return ok({ items: await ctx.db.all("SELECT * FROM vf_risk_list ORDER BY id DESC LIMIT ? OFFSET ?", lim, off) }); });
  r.post("/v1/admin/risk-list", A, async (req) => {
    const b = req.json(), kind = b.kind, sev = b.severity === "block" ? "block" : "watch"; if (!["phone", "device", "google"].includes(kind)) throw new HttpError(400, "validation_error", "kind"); const value = String(b.value ?? "").trim();
    if (!value) throw new HttpError(400, "validation_error", "value"); const reason = sanitizeText(b.reason, 200), source = sanitizeText(b.source, 100); if (reason.length < 5 || source.length < 3) throw new HttpError(400, "validation_error", "السبب والمصدر مطلوبان");
    const days = clampInt(b.expires_in_days, 30, 1, sev === "block" ? 180 : 365);
    const x = await ctx.db.run("INSERT INTO vf_risk_list (kind,value_hash,severity,source,reason,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)", kind, await ctx.h(kind, kind === "phone" ? value.replace(/\D/g, "").replace(/^213/, "0").replace(/^(?!0)/, "0") : value), sev, source, reason, req.actor, ctx.now(), ctx.now() + days * 86400);
    await ctx.audit(req.actor, "risk.add", x.id, { kind, severity: sev, source }); return ok({ id: x.id }, 201);
  });
  r.put("/v1/admin/risk-list/:id", A, async (req) => { const b = req.json(); if (b.status !== "lifted") throw new HttpError(400, "validation_error", "status: lifted"); const x = await ctx.db.run("UPDATE vf_risk_list SET status='lifted' WHERE id=?", +req.params.id); if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); await ctx.audit(req.actor, "risk.lift", req.params.id); return ok({ ok: true }); });
  r.get("/v1/admin/appeals", A, async (req) => { const { lim, off } = page(req); return ok({ items: await ctx.db.all("SELECT * FROM vf_appeals ORDER BY id DESC LIMIT ? OFFSET ?", lim, off) }); });
  r.post("/v1/admin/appeals/:id/resolve", A, async (req) => {
    const b = req.json(), a = await ctx.db.one("SELECT * FROM vf_appeals WHERE id=?", +req.params.id); if (!a) throw new HttpError(404, "not_found", "غير موجود"); const accept = b.decision === "accept"; if (!["accept", "reject"].includes(b.decision)) throw new HttpError(400, "validation_error", "decision");
    await ctx.db.run("UPDATE vf_appeals SET status=?, resolved_by=?, resolved_at=?, resolution=? WHERE id=? AND status='open'", accept ? "accepted" : "rejected", req.actor, ctx.now(), sanitizeText(b.note, 300), a.id);
    if (accept && a.order_id) { const o = await ctx.db.one("SELECT buyer_phone_hash, device_fp_hash FROM vf_orders WHERE id=?", a.order_id); await ctx.db.run("UPDATE vf_risk_list SET status='lifted', appeal_status='accepted' WHERE status='active' AND ((kind='phone' AND value_hash=?) OR (kind='device' AND value_hash=?))", o?.buyer_phone_hash ?? "-", o?.device_fp_hash ?? "-"); }
    else if (!accept) await ctx.db.run("UPDATE vf_risk_list SET appeal_status='rejected' WHERE appeal_status='open'");
    await ctx.audit(req.actor, "appeal.resolve", a.id, { decision: b.decision }); return ok({ ok: true });
  });
  r.get("/v1/admin/settings", A, async () => { const out = {}; for (const k of Object.keys(SYSTEM_DEFAULTS)) out[k] = await ctx.setting("sys:" + k, SYSTEM_DEFAULTS[k]); out.registration_open = await ctx.setting("registration_open", true); out.min_app_version = await ctx.setting("min_app_version", 1); return ok({ settings: out, defaults: SYSTEM_DEFAULTS }); });
  r.put("/v1/admin/settings", A, async (req) => {
    const b = req.json(), changed = {}; for (const [k, fn] of Object.entries(SETTABLE_SYS)) if (k in b) { const v = fn(b[k]); if (v === null) throw new HttpError(400, "validation_error", "قيمة غير صالحة: " + k); await ctx.setSetting("sys:" + k, v); changed[k] = v; }
    if ("registration_open" in b) { await ctx.setSetting("registration_open", !!b.registration_open); changed.registration_open = !!b.registration_open; } if ("min_app_version" in b) { await ctx.setSetting("min_app_version", clampInt(b.min_app_version, 1, 1, 100000)); changed.min_app_version = clampInt(b.min_app_version, 1, 1, 100000); }
    await ctx.audit(req.actor, "admin.settings", null, changed); return ok({ ok: true, changed });
  });
  r.get("/v1/admin/plans", A, async () => ok({ items: await ctx.db.all("SELECT * FROM vf_plans ORDER BY monthly_price_minor") }));
  const planBody = (b) => ({ name: sanitizeText(b.name, 60), price: clampInt(b.monthly_price_minor, 0, 0, 100_000_000), ops: clampInt(b.ops_limit, 0, 0, 10_000_000), ccp: b.ccp_allowed === false ? 0 : 1, sms: b.sms_layer_allowed ? 1 : 0, active: b.active === false ? 0 : 1 });   // لا شيء من الباقات الأساسية يتطلب طبقة ECCP
  r.post("/v1/admin/plans", A, async (req) => { if (ctx.cfg.DEPLOYMENT === "integrated") throw new HttpError(403, "managed_by_sabyor", "الباقات تُدار من منصة SABYOR (الاشتراك المركزي)"); const b = req.json(), id = String(b.id ?? "").toLowerCase(); if (!/^[a-z0-9_-]{2,30}$/.test(id)) throw new HttpError(400, "validation_error", "id"); const p = planBody(b); if (!p.name) throw new HttpError(400, "validation_error", "name");
    try { await ctx.db.run("INSERT INTO vf_plans (id,name,monthly_price_minor,ops_limit,ccp_allowed,sms_layer_allowed,active,created_at) VALUES (?,?,?,?,?,?,?,?)", id, p.name, p.price, p.ops, p.ccp, p.sms, p.active, ctx.now()); } catch { throw new HttpError(409, "exists", "الباقة موجودة"); } await ctx.audit(req.actor, "plan.create", id); return ok({ id }, 201); });
  r.put("/v1/admin/plans/:id", A, async (req) => { if (ctx.cfg.DEPLOYMENT === "integrated") throw new HttpError(403, "managed_by_sabyor", "الباقات تُدار من منصة SABYOR (الاشتراك المركزي)"); const p = planBody(req.json()), x = await ctx.db.run("UPDATE vf_plans SET name=?, monthly_price_minor=?, ops_limit=?, ccp_allowed=?, sms_layer_allowed=?, active=? WHERE id=?", p.name, p.price, p.ops, p.ccp, p.sms, p.active, req.params.id); if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); await ctx.audit(req.actor, "plan.update", req.params.id); return ok({ ok: true }); });
  r.get("/v1/admin/devices", A, async (req) => { const { lim, off } = page(req); return ok({ items: await ctx.db.all("SELECT id,merchant_id,name,status,paired_at,last_seen,app_version FROM vf_devices ORDER BY paired_at DESC LIMIT ? OFFSET ?", lim, off) }); });
  r.delete("/v1/admin/devices/:id", A, async (req) => { const x = await ctx.db.run("UPDATE vf_devices SET status='revoked', revoked_at=? WHERE id=? AND status='active'", ctx.now(), req.params.id); if (!x.changes) throw new HttpError(404, "not_found", "غير موجود"); await ctx.audit(req.actor, "device.revoke", req.params.id); return ok({ ok: true }); });
  r.get("/v1/admin/audit", A, async (req) => { const lim = clampInt(req.query.limit, 100, 1, 500), after = +req.query.after || 0; const rows = await ctx.db.all(`SELECT * FROM vf_audit ${after ? "WHERE id<?" : ""} ORDER BY id DESC LIMIT ?`, ...(after ? [after] : []), lim + 1); const more = rows.length > lim, items = rows.slice(0, lim); return ok({ items, next: more ? items[items.length - 1].id : null }); });
  r.get("/v1/admin/usage", A, async () => ok({ items: await ctx.db.all("SELECT merchant_id, period_start, COUNT(*) AS ops FROM vf_usage GROUP BY merchant_id, period_start ORDER BY period_start DESC, ops DESC LIMIT 200") }));
}
export { minorToDzd, hashPassword };
