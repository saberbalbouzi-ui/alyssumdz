import { parseMime, bodyText, parseHeaders, hget, decodeWords } from "../mail/mime.js";
import { verifyDkim, aligned, fromDomainOf, parseAuthResults } from "../mail/dkim.js";
import { extractTransfer, matchBeneficiary } from "../mail/baridimob.js";
import { loadOrder, transition, transitionFrom, guarded } from "../core/orders.js";
import { sys } from "../core/ctx.js";
import { jsonParse, sha256Hex, nowS } from "../lib/util.js";
import { DB } from "../lib/db.js";

const MAX_RAW = 700_000, CHECK = (id, ok, detail = null) => ({ id, ok, ...(detail != null ? { detail } : {}) });

/** تقييم أصالة المصدر: توقيع DKIM صالح بنطاق موثوق (من إعدادات الإدارة) ومحاذٍ لنطاق From. الترويسات الواردة لا تُعتمد إلا باشتراطات صارمة. */
export function evalSource({ dkim, headers, trustedDomains, acceptUpstream, upstreamServId }) {
  const from = fromDomainOf(hget(headers, "from")), trusted = (d) => trustedDomains.some((t) => d === t || d.endsWith("." + t));
  const good = dkim.find((r) => r.pass && trusted(r.domain) && aligned(from, r.domain));
  const claimedBad = dkim.find((r) => !r.pass && trusted(r.domain));            // يدّعي نطاقاً موثوقاً بتوقيع غير صالح = تزوير أو تلاعب
  const up = parseAuthResults(headers, upstreamServId);
  const upstreamOk = !!(acceptUpstream && up.present && up.trusted_authserv && up.dkim === "pass" && up.dkim_domain && trusted(up.dkim_domain) && aligned(from, up.dkim_domain));
  return { trusted: !!good || upstreamOk, via: good ? "dkim" : upstreamOk ? "upstream_auth_results" : null, domain: good?.domain ?? (upstreamOk ? up.dkim_domain : null), forged: !!claimedBad && !good, from_domain: from,
    date_signed: !!good?.signed?.date, dkim: dkim.map((r) => ({ domain: r.domain, selector: r.selector, pass: r.pass, reason: r.reason })), upstream: up.present ? { servId: up.servId, spf: up.spf ?? null, dkim: up.dkim ?? null, dmarc: up.dmarc ?? null, trusted_authserv: up.trusted_authserv } : null };
}

/** القرار النقي: يقيّم الحقول والمصدر مقابل الطلب. لا I/O. */
export function decide({ order, fields, missing, source, receivedS, date, merchantSettings, sysCfg }) {
  const checks = [], reasons = [];
  const A = (id, okv, detail) => checks.push(CHECK(id, !!okv, detail));
  A("authenticity", source.trusted, source.trusted ? { via: source.via, domain: source.domain } : { forged: source.forged });
  const complete = missing.length === 0; A("parsed", complete, complete ? null : { missing });
  const rip = jsonParse(order.rip_snapshot, {}).rip;
  const cur = fields.currency === "DZD"; A("currency", cur, fields.currency ?? null);
  const amt = fields.amount_minor === order.amount_minor; A("amount", amt, fields.amount_minor != null ? (fields.amount_minor < order.amount_minor ? "less" : fields.amount_minor > order.amount_minor ? "greater" : "equal") : null);
  const ben = matchBeneficiary(fields.beneficiary, rip, sysCfg.min_masked_digits); A("beneficiary", ben.level === "exact" || ben.level === "masked" || ben.level === "partial_account", ben.level);
  A("txid_present", !!fields.txid);
  // نافذة التحويل: بعد كشف بيانات الدفع (مع سماح ساعة/تفاوت) وقبل لحظة الاستلام
  const skew = sysCfg.transfer_skew_min * 60; let timeOk = false, timeDetail = null;
  if (fields.transfer_at != null) {
    if (fields.transfer_date_only) { const day = (t) => Math.floor((t + 3600) / 86400); timeOk = day(fields.transfer_at) >= day(order.pending_at ?? order.created_at) && day(fields.transfer_at) <= day(receivedS); timeDetail = "date_only"; }
    else { timeOk = fields.transfer_at >= (order.pending_at ?? order.created_at) - skew && fields.transfer_at <= receivedS + skew && fields.transfer_at >= receivedS - sysCfg.transfer_max_age_min * 60; timeDetail = fields.transfer_at < (order.pending_at ?? order.created_at) - skew ? "before_session" : fields.transfer_at > receivedS + skew ? "in_future" : timeOk ? "ok" : "too_old"; }
  }
  A("transfer_window", timeOk, timeDetail);
  const deadline = order.proof_deadline ?? 0, onTime = receivedS <= deadline, lateOk = !onTime && source.trusted && source.date_signed && date != null && date <= deadline && receivedS <= deadline + sysCfg.late_grace_min * 60;
  A("proof_deadline", onTime || lateOk, onTime ? "on_time" : lateOk ? "late_but_signed_before_deadline" : "late");
  if (!onTime && !lateOk) return { verdict: "late", reasons: ["proof_late"], checks, ben };
  // — القرار —
  if (source.forged) return { verdict: "soft_fail", reasons: ["dkim_invalid_for_trusted_domain"], fraud: "forged_signature", checks, ben };
  const hard = []; if (complete) { if (!cur) hard.push("currency_mismatch"); if (!amt) hard.push(fields.amount_minor < order.amount_minor ? "amount_less" : "amount_greater"); if (ben.level === "none") hard.push("beneficiary_mismatch"); }
  if (!source.trusted) {
    // مطابق شكلياً لكن أصالته غير مثبتة (مثلاً توجيه مضمَّن فقد توقيع البنك): لا تأكيد آلي أبداً، ولا مراجعة بشرية افتراضياً —
    // يعود الطلب إلى PAYMENT_PENDING فيُعيد المشتري الإرسال المباشر من تطبيق BaridiMob ضمن المهلة. المراجعة الاستثنائية اختيارية (إعداد التاجر review_unverified).
    if (complete && !hard.length && timeOk && merchantSettings.review_unverified === true) return { verdict: "review", reasons: ["source_unverified"], technical: "source_unverified", checks, ben };
    return { verdict: "soft_fail", reasons: ["source_unverified", ...(complete ? hard : ["parse_failed"])], technical: "source_unverified", checks, ben };
  }
  if (!complete) return { verdict: "review", reasons: ["parse_failed"], technical: "parse_failed", checks, ben };
  if (hard.length) return { verdict: "reject", reasons: hard, checks, ben };
  if (!timeOk) return { verdict: timeDetail === "date_only" ? "review" : "reject", reasons: ["transfer_window_" + timeDetail], checks, ben };
  if ((ben.level === "masked" || ben.level === "partial_account") && merchantSettings.allow_masked_beneficiary === false) return { verdict: "review", reasons: ["masked_beneficiary"], checks, ben };
  return { verdict: "confirm", reasons: [], checks, ben };
}
const maskLong = (s) => String(s).replace(/\d{10,}/g, (d) => "•".repeat(d.length - 4) + d.slice(-4));
const publicFields = (f, ben) => ({ txid_tail: f.txid ? "…" + f.txid.slice(-4) : null, amount_minor: f.amount_minor ?? null, currency: f.currency ?? null, beneficiary_tail: f.beneficiary ? f.beneficiary.slice(-4) : null, beneficiary_match: ben?.level ?? null, transfer_at: f.transfer_at ?? null, transfer_date_only: !!f.transfer_date_only });

async function recordProof(ctx, orderId, row) {
  await ctx.db.run("INSERT INTO vf_proofs (order_id,kind,received_at,verdict,technical_status,reasons,fields,evidence,raw_sha,raw_excerpt,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", orderId, "email", row.receivedS, row.verdict, row.technical ?? null, JSON.stringify(row.reasons ?? []), JSON.stringify(row.fields ?? {}), JSON.stringify(row.evidence ?? {}), row.rawSha ?? null, row.excerpt ?? null, ctx.now());
}
async function fraud(ctx, order, kind, severity, detail) { await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", ctx.now(), order?.id ?? null, order?.merchant_id ?? null, kind, severity, JSON.stringify(detail ?? {}).slice(0, 600)); }

/** المدخل الرئيسي: رسالة واردة إلى pay-XXXX@domain. يعيد { status, ... } ولا يرمي لأخطاء المحتوى. */
export async function ingestEmail(ctx, { to, raw, receivedAtMs = ctx.nowMs() }) {
  const rcpt = String(to ?? "").trim().toLowerCase(), m = /^pay-([a-z0-9]{10})@([a-z0-9.-]+)$/.exec(rcpt);
  if (!m || m[2] !== ctx.cfg.MAIL_DOMAIN) return { status: "ignored", reason: "bad_recipient" };
  const u8 = raw instanceof Uint8Array ? raw : new Uint8Array(raw); if (!u8.length || u8.length > MAX_RAW) return { status: "ignored", reason: "size" };
  const receivedS = nowS(receivedAtMs), tokenHash = await ctx.h("mail", m[1]), rawSha = await sha256Hex(u8);
  const seen = await ctx.db.run("INSERT OR IGNORE INTO vf_mail_seen (raw_sha,token_hash,received_at) VALUES (?,?,?)", rawSha, tokenHash, receivedS);
  if (!seen.changes) return { status: "duplicate" };                                          // إعادة تسليم الرسالة نفسها (Webhook/إعادة محاولة) لا تُعالج مرتين
  await ctx.limit("mail:" + m[1], 20, 600);
  let order = await ctx.db.one("SELECT * FROM vf_orders WHERE mail_token=?", m[1]);
  if (!order) { await ctx.db.run("INSERT INTO vf_mail_orphans (token_hash,reason,received_at) VALUES (?,?,?)", tokenHash, "no_order", receivedS); return { status: "ignored", reason: "no_order" }; }
  const merchant = await ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", order.merchant_id), ms = jsonParse(merchant?.settings, {}), prot = ms.protection ?? {};
  const sysCfg = { transfer_skew_min: await sys(ctx, "transfer_skew_min"), transfer_max_age_min: await sys(ctx, "transfer_max_age_min"), late_grace_min: await sys(ctx, "late_grace_min"), min_masked_digits: await sys(ctx, "min_masked_digits") };
  const trustedDomains = (await sys(ctx, "trusted_sender_domains")).map((x) => String(x).toLowerCase()), acceptUp = !!(await sys(ctx, "accept_upstream_auth")), upId = await sys(ctx, "upstream_authserv_id");
  // — المرشحون: الرسالة نفسها + الرسائل الأصلية المرفقة (message/rfc822) لأن توقيع الأصل يبقى سليماً عند إعادة التوجيه كمرفق —
  const outer = parseMime(u8), cands = [{ via: "direct", raw: u8, parsed: outer }];
  for (const p of outer.parts) if (p.type === "message/rfc822" && p.bytes && cands.length < 3) cands.push({ via: "attached_original", raw: p.bytes, parsed: parseMime(p.bytes) });
  let best = null;
  for (const c of cands) {
    let dkim = []; try { dkim = await verifyDkim(c.raw, ctx.dns ?? (async () => []), receivedS); } catch { dkim = []; }
    const source = evalSource({ dkim, headers: c.parsed.headers, trustedDomains, acceptUpstream: acceptUp, upstreamServId: upId }), ex = extractTransfer(bodyText(c.parsed)), score = (source.trusted ? 4 : 0) + (ex.complete ? 2 : 0) + (c.via === "direct" ? 1 : 0);
    if (!best || score > best.score) best = { ...c, source, ex, score };
  }
  const dateHdr = hget(best.parsed.headers, "date"), dateS = dateHdr && Number.isFinite(Date.parse(dateHdr)) ? nowS(Date.parse(dateHdr)) : null;
  if (best.ex.fields.transfer_at == null) { if (dateS != null) { best.ex.fields.transfer_at = dateS; best.ex.fields.transfer_time_source = "header_date"; } else best.ex.missing.push("transfer_at"); }      // رسالة BaridiMob الحقيقية بلا تاريخ في الجسم: وقت التحويل = ترويسة Date
  const evidence = { via: best.via, source: best.source, subject: decodeWords(hget(best.parsed.headers, "subject")).slice(0, 120), date: dateS };
  // — حالة الطلب —
  const lateReopen = order.state === "EXPIRED" && order.state_reason === "proof_window_elapsed" && order.method === "baridimob";
  if (order.state !== "PAYMENT_PENDING" && !lateReopen) {
    await recordProof(ctx, order.id, { receivedS, verdict: "ignored", technical: "state_" + order.state, reasons: ["order_not_pending"], fields: publicFields(best.ex.fields), evidence, rawSha });
    if (["TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED"].includes(order.state) && best.ex.fields.txid) {
      const th = await ctx.h("txid", best.ex.fields.txid), own = await ctx.db.one("SELECT order_id FROM vf_txids WHERE txid_hash=?", th);
      if (own && own.order_id !== order.id) await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,original_order_id,merchant_id,detail) VALUES (?,?,?,?,?,?,?)", ctx.now(), "txid_on_other_order", th, order.id, own.order_id, order.merchant_id, "{}");
    }
    return { status: "ignored", reason: "order_" + order.state.toLowerCase() };
  }
  if (merchant?.status !== "active") return { status: "ignored", reason: "merchant_suspended" };
  const dec = decide({ order: lateReopen ? { ...order, pending_at: order.pending_at } : order, fields: best.ex.fields, missing: best.ex.missing, source: best.source, receivedS, date: dateS, merchantSettings: prot, sysCfg });
  const txHash = best.ex.fields.txid ? await ctx.h("txid", best.ex.fields.txid) : null;
  const baseProof = { receivedS, rawSha, evidence: { ...evidence, checks: dec.checks, txid_hash: txHash }, fields: publicFields(best.ex.fields, dec.ben), reasons: dec.reasons };
  if (dec.verdict === "late") { await recordProof(ctx, order.id, { ...baseProof, verdict: "late", technical: "proof_late" }); return { status: "late", reasons: dec.reasons }; }
  if (dec.fraud) await fraud(ctx, order, dec.fraud, "warn", { domain: best.source.dkim.map((d) => d.domain) });
  // — محاولات الإثبات (حدّ أعلى) وانتقال PROOF_RECEIVED —
  const maxAttempts = await sys(ctx, "max_proof_attempts");
  if (order.state === "PAYMENT_PENDING" && order.proof_attempts >= maxAttempts) { await recordProof(ctx, order.id, { ...baseProof, verdict: "ignored", technical: "attempts_exhausted" }); return { status: "ignored", reason: "attempts_exhausted" }; }
  const t1 = await transitionFrom(ctx, order.id, lateReopen ? "EXPIRED" : "PAYMENT_PENDING", "PROOF_RECEIVED", { reason: lateReopen ? "late_proof_reopened" : "email_received", source: "email", set: { proof_at: ctx.now(), proof_attempts: order.proof_attempts + 1 } });
  if (!t1.ok) { await recordProof(ctx, order.id, { ...baseProof, verdict: "ignored", technical: "concurrent" }); return { status: "ignored", reason: "concurrent" }; }
  const t2 = await transitionFrom(ctx, order.id, "PROOF_RECEIVED", "VERIFYING", { reason: "verifying", source: "engine" });
  if (!t2.ok) return { status: "ignored", reason: "concurrent" };
  const excerpt = ["review", "reject"].includes(dec.verdict) && dec.reasons.includes("parse_failed") || dec.reasons.includes("source_unverified") ? maskLong(bodyText(best.parsed)).slice(0, 1500) : null;
  const proofRow = { ...baseProof, verdict: dec.verdict, technical: dec.technical ?? null, excerpt };
  const back = async (reason) => { const t = await transitionFrom(ctx, order.id, "VERIFYING", "PAYMENT_PENDING", { reason, source: "engine" }); return t.ok; };
  if (dec.verdict === "soft_fail") { await recordProof(ctx, order.id, proofRow); await back(dec.reasons[0]); return { status: "soft_fail", reasons: dec.reasons, technical: dec.technical }; }
  if (dec.verdict === "review") { await recordProof(ctx, order.id, proofRow); await transitionFrom(ctx, order.id, "VERIFYING", "REVIEW_REQUIRED", { reason: dec.reasons[0], source: "engine", detail: { reasons: dec.reasons } }); return { status: "review", reasons: dec.reasons }; }
  if (dec.verdict === "reject") { await recordProof(ctx, order.id, proofRow); await transitionFrom(ctx, order.id, "VERIFYING", "REJECTED", { reason: dec.reasons[0], source: "engine", detail: { reasons: dec.reasons } }); return { status: "rejected", reasons: dec.reasons }; }
  // — تأكيد: استهلاك معرف المعاملة + الانتقال ذرّياً في معاملة واحدة —
  const th = await ctx.h("txid", best.ex.fields.txid);
  const prior = await ctx.db.one("SELECT order_id FROM vf_txids WHERE txid_hash=?", th);
  const reuse = async (orig) => { await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,original_order_id,merchant_id,detail) VALUES (?,?,?,?,?,?,?)", ctx.now(), "txid_reused", th, order.id, orig, order.merchant_id, "{}"); await fraud(ctx, order, "txid_reused", "high", { original: orig }); await recordProof(ctx, order.id, { ...proofRow, verdict: "reject", technical: "txid_reused", reasons: ["txid_reused"] }); await transitionFrom(ctx, order.id, "VERIFYING", "REJECTED", { reason: "txid_reused", source: "engine" }); return { status: "rejected", reasons: ["txid_reused"] }; };
  if (prior) return reuse(prior.order_id);
  try {
    const cur = await loadOrder(ctx, order.id);
    const r = await transition(ctx, cur, "TRANSFER_CONFIRMED", { reason: "verified", source: "engine", set: { confirmed_at: ctx.now(), proof_level: "transfer_email", txid_hash: th, transfer_at: best.ex.fields.transfer_at }, extras: [guarded("INSERT INTO vf_txids (txid_hash,order_id,merchant_id,source,created_at) SELECT ?,?,?,?,? WHERE {GUARD}", th, order.id, order.merchant_id, "email", ctx.now())] });
    if (!r.ok) return { status: "ignored", reason: "concurrent" };
    await recordProof(ctx, order.id, { ...proofRow, verdict: "confirm" }); return { status: "confirmed", order_id: order.id };
  } catch (e) {
    if (DB.isUnique(e)) { const o = await ctx.db.one("SELECT order_id FROM vf_txids WHERE txid_hash=?", th); return reuse(o?.order_id ?? null); }
    throw e;
  }
}
