/* مسار CCP: التقاط وصل ← OCR/Vision (محوّل) ← قواعد التحقق. OCR قراءة لا إثبات مالي نهائي: أعلى مستوى ممكن هنا `receipt_ocr` ويُعرض صراحةً. */
import { normDigits, parseAmountMinor, sha256Hex, jsonParse } from "../lib/util.js";
import { parseDateAlgiers } from "../mail/baridimob.js";
import { transition, transitionFrom, guarded, loadOrder } from "../core/orders.js";
import { sys } from "../core/ctx.js";
import { DB } from "../lib/db.js";

/* ── مصفوفة رمز الطلب: B-741 ── */
const CONFUSE = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", Z: "2", S: "5", B: "8", G: "6", T: "7" };
export const normCodeDigits = (d) => String(d).toUpperCase().replace(/[OQDILZSBGT|]/g, (c) => CONFUSE[c]);
export function findOrderCode(text, code) {
  const t = normDigits(text).toUpperCase(), [letter, digits] = String(code).toUpperCase().split("-");
  if (new RegExp(`(?<![A-Z0-9])${letter}\\s*[-–—.:/ ]?\\s*${digits}(?![0-9])`).test(t)) return { level: "exact" };
  // OCR يخلط O/0 وB/8 ونحوه: مطابقة ضبابية تُحال للمراجعة ولا تُؤكَّد آلياً
  const re = /(?<![A-Z0-9])([A-Z0-9])\s*[-–—.:/ ]\s*([A-Z0-9|]{3,4})(?![A-Z0-9])/g; let m;
  while ((m = re.exec(t))) { const letterOk = m[1] === letter || normCodeDigits(m[1]) === normCodeDigits(letter), digitsOk = normCodeDigits(m[2]) === digits; if (letterOk && digitsOk) return { level: "fuzzy" }; }
  return { level: "none" };
}
/** اسم المستفيد على الوصل: إشارة مساندة غير مانعة (رقم الحساب هو المرجع). null إن لم يُعرف الاسم. */
export function holderNameMatch(text, holder) {
  const norm = (x) => String(x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), toks = norm(holder).split(/[^a-z\u0600-\u06ff]+/).filter((w) => w.length >= 3);
  if (!toks.length) return null; const t = norm(text); return toks.filter((w) => t.includes(w)).length >= Math.ceil(toks.length / 2);
}
/** يستخرج من نص الوصل: المبلغ (أقرب المطابقات للمبلغ المتوقع)، رقم CCP، المفتاح، التاريخ، مرجع العملية */
export function parseReceipt(text, expect) {
  const t = normDigits(text).replace(/\r/g, ""), f = { amounts: [], ccp_numbers: [] };
  // الطباعة النقطية الباهتة تُقرأ فيها O بدل 0 وl بدل 1: نصحّح داخل الحقول الرقمية فقط (لا في النص كله)
  const digitsOf = (x) => String(x).replace(/[Oo]/g, "0").replace(/[lI|]/g, "1");
  const NUM = "[\\dOo][\\dOo\\s.,]{0,14}[\\dOo]";
  const lab = (re) => { const m = new RegExp(`(?:${re})\\s*[:：]?\\s*(${NUM})`, "i").exec(t); return m ? parseAmountMinor(digitsOf(m[1])) : null; };
  for (const m of t.matchAll(/(\d[\d\s.,]{0,14}\d)\s*(?:DA|DZD|دج|د\.ج|دينار)/gi)) { const a = parseAmountMinor(m[1]); if (a) f.amounts.push(a); }
  for (const m of t.matchAll(/(?:montant|المبلغ)[^\d\n]{0,20}(\d[\d\s.,]{0,14}\d)/gi)) { const a = parseAmountMinor(m[1]); if (a) f.amounts.push(a); }
  // وصل مكتب البريد الحقيقي: VERSEMENT (المدفوع للمستفيد) + TAXE (رسم يدفعه المودِع) = TOTAL. المبلغ المعتمد هو VERSEMENT لا TOTAL أبداً،
  // وإلا لقُبل مبلغ ناقص بحجة أن الإجمالي يطابق الطلب.
  const vers = lab("versement|الدفع|المبلغ المودع"), total = lab("total|المجموع|الإجمالي"), taxe = lab("taxe|frais|commission|الرسم");
  f.versement_minor = vers; f.total_minor = total; f.fee_minor = taxe;
  if (vers) f.amounts = [vers];
  else if (total && taxe && total > taxe) f.amounts = [total - taxe];
  else if (total) f.amounts = f.amounts.filter((a) => a !== total);
  f.amount_minor = f.amounts.includes(expect.amount_minor) ? expect.amount_minor : f.amounts[0] ?? null;
  for (const m of t.matchAll(/(?<![\dOo])([\dOo]{7,10})(?![\dOo])/g)) if (/\d/.test(m[1])) f.ccp_numbers.push(digitsOf(m[1]));
  // «Bénéficiaire 0012345678/45 NOM»: الرقم/المفتاح معاً
  const bn = /b[eé]n[eé]ficiaire\s*[:：]?\s*([\dOo]{7,10})\s*[\/\\-]\s*([\dOo]{2})(?![\dOo])/i.exec(t); if (bn) { f.ccp_numbers.push(digitsOf(bn[1])); f.ccp_key_slash = digitsOf(bn[2]); }
  const num = String(expect.ccp_number ?? "").replace(/\D/g, ""); f.ccp_number_found = !!num && f.ccp_numbers.some((x) => x === num || x.endsWith(num) || num.endsWith(x) && x.length >= 7);
  const key = /(?:cl[eé]|clé|المفتاح)[^\d\n]{0,10}(\d{2})(?!\d)/i.exec(t); f.ccp_key = key?.[1] ?? f.ccp_key_slash ?? null; f.ccp_key_ok = f.ccp_key ? f.ccp_key === String(expect.ccp_key ?? "") : null;
  // «Référence 310072 Z001 2026 11 29 1651 00000 2000,00»: مكتب · طرفية · تاريخ · ساعة · تسلسل · مبلغ — فريدة لكل عملية فتصلح بصمة ضد إعادة الاستعمال
  const rr = /r[eé]f[eé]rence\s*[:：]?\s*([\dOo]{4,8})\s*([A-Z])\s*([\dOo]{3})\s*(20\d{2})\s*(\d{2})\s*(\d{2})\s*(\d{2})\s*(\d{2})\s*([\dOo]{3,6})/i.exec(t);
  if (rr) {
    const [, off, tl, tn, yy, mo, dd, hh, mi, seq] = rr, d = parseDateAlgiers(`${dd}/${mo}/${yy} ${hh}:${mi}`);
    if (d && +hh < 24 && +mi < 60) { f.date_at = d.at; f.date_only = false; f.op_ref = `${digitsOf(off)}-${tl.toUpperCase()}${digitsOf(tn)}-${yy}${mo}${dd}${hh}${mi}-${digitsOf(seq)}`; }
  }
  if (f.date_at == null) { const dm = /(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}(?:[ T,،à]+\d{1,2}[:h.]\d{2}(?::\d{2})?)?)/.exec(t); const d = dm ? parseDateAlgiers(dm[1]) : null; if (d) { f.date_at = d.at; f.date_only = d.dateOnly; } }
  // مرجع عام: لا يُقبل قصيراً (رقم مكتب البريد وحده ليس مرجعاً فريداً)
  if (!f.op_ref) { const ref = /(?:n°|num[eé]ro|r[eé]f[eé]rence|op[eé]ration|رقم\s*(?:العملية|الوصل))\s*(?:d['e ]\s*)?(?:op[eé]ration|versement|ordre)?\s*[:：]?\s*([A-Z0-9][A-Z0-9\-/]{7,24})/i.exec(t); if (ref && /\d{4}/.test(ref[1])) f.op_ref = ref[1].toUpperCase(); }
  return f;
}
/* ── فحوص الصورة بلا فك ترميز كامل: نوع/أبعاد/EXIF ── */
export function inspectImage(u8) {
  const r = { type: null, width: null, height: null, flags: [] };
  if (u8[0] === 0xff && u8[1] === 0xd8) {
    r.type = "jpeg"; let i = 2, exif = null;
    while (i + 4 < u8.length) { if (u8[i] !== 0xff) break; const mk = u8[i + 1], len = (u8[i + 2] << 8) | u8[i + 3];
      if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) { r.height = (u8[i + 5] << 8) | u8[i + 6]; r.width = (u8[i + 7] << 8) | u8[i + 8]; }
      if (mk === 0xe1 && String.fromCharCode(...u8.subarray(i + 4, i + 8)) === "Exif") exif = u8.subarray(i + 10, i + 2 + len);
      if (mk === 0xda) break; i += 2 + len; }
    if (!exif) r.flags.push("no_exif"); else { const txt = new TextDecoder("latin1").decode(exif); if (/photoshop|gimp|canva|snapseed|picsart|lightroom|pixlr|paint\.net|affinity|pixelmator|fotor|photopea/i.test(txt)) r.flags.push("edit_software"); const m = /(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(txt); if (m) r.exif_at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000 - 3600; }
  } else if (u8[0] === 0x89 && u8[1] === 0x50) { r.type = "png"; r.width = ((u8[16] << 24) | (u8[17] << 16) | (u8[18] << 8) | u8[19]) >>> 0; r.height = ((u8[20] << 24) | (u8[21] << 16) | (u8[22] << 8) | u8[23]) >>> 0; r.flags.push("png_screenshot_like"); }
  else if (u8[0] === 0x52 && u8[8] === 0x57) { r.type = "webp"; r.flags.push("no_exif"); }
  if (r.width && r.height && (r.width < 600 || r.height < 400) && Math.max(r.width, r.height) < 1000) r.flags.push("low_resolution");
  return r;
}
/** القرار النقي لوصل CCP */
export function decideCcp({ order, ocr, parsed, codeMatch, img, now, sys: s, policy, sameAmountOpen = 0, nameMatch = null }) {
  const checks = [], reasons = [], c = (id, ok, detail) => checks.push({ id, ok: !!ok, ...(detail != null ? { detail } : {}) });
  const q = (ocr.confidence ?? 0) >= s.ocr_min_confidence && (ocr.text ?? "").length >= 20; c("image_quality", q && !img.flags.includes("low_resolution"), { confidence: ocr.confidence ?? null, flags: img.flags });
  c("order_code", codeMatch.level === "exact", codeMatch.level);
  const amt = parsed.amount_minor === order.amount_minor; c("amount", amt, parsed.amount_minor == null ? null : parsed.amount_minor < order.amount_minor ? "less" : parsed.amount_minor > order.amount_minor ? "greater" : "equal");
  c("beneficiary", parsed.ccp_number_found && parsed.ccp_key_ok !== false, { number: parsed.ccp_number_found, key: parsed.ccp_key_ok });
  // وقت العملية يجب أن يلي كشف بيانات الدفع (تسامح 10 دقائق لدقّة الدقيقة في الوصل وفروق الساعة): وصل أقدم = لا يخص هذا الطلب
  const startAt = order.pending_at ?? order.created_at, predates = parsed.date_at != null && parsed.date_at < startAt - 600, dateOk = parsed.date_at != null && !predates && parsed.date_at <= now + 3600; c("date", dateOk, parsed.date_at == null ? "missing" : predates ? "before_order" : null);
  c("unique_amount", sameAmountOpen === 0, sameAmountOpen); if (nameMatch != null) c("beneficiary_name", nameMatch, null);
  const tamper = img.flags.filter((f) => ["edit_software", "png_screenshot_like"].includes(f)); if (img.exif_at != null && img.exif_at < (order.pending_at ?? order.created_at) - 3600) tamper.push("photo_older_than_session"); c("tamper_signals", tamper.length === 0, tamper);
  if (!q) return { verdict: "soft_fail", reasons: ["ocr_inconclusive"], checks };
  if (parsed.amount_minor != null && !amt) return { verdict: "reject", reasons: [parsed.amount_minor < order.amount_minor ? "amount_less" : "amount_greater"], checks };
  if (!parsed.ccp_number_found || parsed.ccp_key_ok === false) return { verdict: codeMatch.level === "none" ? "soft_fail" : "review", reasons: ["beneficiary_unclear"], checks };
  if (codeMatch.level === "none") return { verdict: "soft_fail", reasons: ["order_code_missing"], checks };
  if (codeMatch.level === "fuzzy" || !dateOk || tamper.length || !amt || img.flags.includes("low_resolution")) return { verdict: "review", reasons: [codeMatch.level === "fuzzy" ? "order_code_fuzzy" : !amt ? "amount_unreadable" : predates ? "receipt_predates_order" : !dateOk ? "date_unclear" : img.flags.includes("low_resolution") ? "low_resolution" : "tamper_signals"], checks };
  if (policy === "review") return { verdict: "review", reasons: ["merchant_policy_review"], checks };
  return { verdict: "confirm", reasons: [], checks };
}
const hexOf = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** مدخل رفع الوصل (من واجهة المشتري). يعيد { outcome } ويُحدِّث الحالة. */
export async function processCcpProof(ctx, order, u8, contentType) {
  const s = { ocr_min_confidence: await sys(ctx, "ocr_min_confidence"), max_proof_attempts: await sys(ctx, "max_proof_attempts") };
  const img = inspectImage(u8), now = ctx.now(), sha = await sha256Hex(u8);
  const merchant = await ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", order.merchant_id), prot = jsonParse(merchant.settings, {}).protection ?? {};
  const dup = await ctx.db.one("SELECT order_id FROM vf_receipts WHERE sha256=?", sha);
  const rec = (verdict, technical, reasons, fields, evidence, key) => ctx.db.run("INSERT INTO vf_proofs (order_id,kind,received_at,verdict,technical_status,reasons,fields,evidence,raw_sha,image_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", order.id, "ccp_image", now, verdict, technical, JSON.stringify(reasons), JSON.stringify(fields), JSON.stringify(evidence), sha, key ?? null, now);
  if (dup) {
    await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,original_order_id,merchant_id,detail) VALUES (?,?,?,?,?,?,?)", now, "receipt_image_reused", sha.slice(0, 32), order.id, dup.order_id, order.merchant_id, "{}");
    await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", now, order.id, order.merchant_id, "receipt_reused", "high", "{}");
    await rec("reject", "receipt_reused", ["receipt_reused"], {}, { image: img }); return { outcome: "rejected", reasons: ["receipt_reused"], state: (await transitionFrom(ctx, order.id, "PAYMENT_PENDING", "REJECTED", { reason: "receipt_reused", source: "ccp" })).order?.state ?? order.state };
  }
  if (order.proof_attempts >= s.max_proof_attempts) return { outcome: "ignored", reasons: ["attempts_exhausted"], state: order.state };
  const t1 = await transitionFrom(ctx, order.id, "PAYMENT_PENDING", "PROOF_RECEIVED", { reason: "receipt_uploaded", source: "ccp", set: { proof_at: now, proof_attempts: order.proof_attempts + 1 } }); if (!t1.ok) return { outcome: "ignored", reasons: ["concurrent"], state: t1.order?.state ?? order.state };
  const t2 = await transitionFrom(ctx, order.id, "PROOF_RECEIVED", "VERIFYING", { reason: "ocr", source: "ccp" }); if (!t2.ok) return { outcome: "ignored", reasons: ["concurrent"], state: "PROOF_RECEIVED" };
  let ocr; try { if (!ctx.ocr) throw new Error("ocr_unavailable"); ocr = await ctx.ocr.read(u8, contentType); } catch (e) { ocr = { text: "", confidence: 0, error: String(e.message).slice(0, 60) }; }
  const key = ctx.store ? `ccp/${order.id}/${sha.slice(0, 16)}` : null; if (key) await ctx.store.put(key, u8);
  const ccp = jsonParse(order.ccp_snapshot, {}), parsed = parseReceipt(ocr.text ?? "", { amount_minor: order.amount_minor, ccp_number: ccp.ccp_number, ccp_key: ccp.ccp_key }), codeMatch = findOrderCode(ocr.text ?? "", order.ccp_code ?? "");
  const sameAmountOpen = (await ctx.db.one("SELECT COUNT(*) c FROM vf_orders WHERE merchant_id=? AND id<>? AND method='ccp' AND amount_minor=? AND state IN ('PAYMENT_PENDING','PROOF_RECEIVED','VERIFYING','REVIEW_REQUIRED') AND proof_deadline>?", order.merchant_id, order.id, order.amount_minor, now))?.c ?? 0, nameMatch = holderNameMatch(ocr.text ?? "", ccp.holder_name ?? order.holder_name);
  const dec = decideCcp({ order: await loadOrder(ctx, order.id), ocr, parsed, codeMatch, img, now, sameAmountOpen, nameMatch, sys: s, policy: prot.ccp_policy === "review" ? "review" : "auto" });
  const fields = { amount_minor: parsed.amount_minor, ccp_number_found: parsed.ccp_number_found, ccp_key_ok: parsed.ccp_key_ok, code_match: codeMatch.level, op_ref_tail: parsed.op_ref ? "…" + parsed.op_ref.slice(-4) : null, date_at: parsed.date_at ?? null }, evidence = { image: { type: img.type, width: img.width, height: img.height, flags: img.flags, bytes: u8.length }, ocr: { confidence: ocr.confidence ?? null, error: ocr.error ?? null }, level: "receipt_ocr", checks: dec.checks };
  const back = (reason) => transitionFrom(ctx, order.id, "VERIFYING", "PAYMENT_PENDING", { reason, source: "ccp" });
  if (dec.verdict === "soft_fail") { await rec("soft_fail", dec.reasons[0], dec.reasons, fields, evidence, key); await back(dec.reasons[0]); return { outcome: "retry", reasons: dec.reasons, checks: dec.checks, state: "PAYMENT_PENDING" }; }
  if (dec.verdict === "reject") { await rec("reject", null, dec.reasons, fields, evidence, key); await transitionFrom(ctx, order.id, "VERIFYING", "REJECTED", { reason: dec.reasons[0], source: "ccp" }); return { outcome: "rejected", reasons: dec.reasons, state: "REJECTED" }; }
  if (dec.verdict === "review") { await rec("review", dec.reasons[0], dec.reasons, fields, evidence, key); await transitionFrom(ctx, order.id, "VERIFYING", "REVIEW_REQUIRED", { reason: dec.reasons[0], source: "ccp", detail: { reasons: dec.reasons } }); return { outcome: "review", reasons: dec.reasons, state: "REVIEW_REQUIRED" }; }
  // تأكيد بمستوى receipt_ocr: استهلاك بصمة الوصل (وبصمة المحتوى إن وُجد مرجع عملية) ذرّياً مع الانتقال
  const fp = parsed.op_ref ? await ctx.h("receipt", `${ccp.ccp_number}:${parsed.op_ref}:${parsed.amount_minor}`) : null;
  try {
    const cur = await loadOrder(ctx, order.id), th = await ctx.h("txid", "ccp:" + (fp ?? sha));
    const r = await transition(ctx, cur, "TRANSFER_CONFIRMED", { reason: "receipt_read", source: "ccp", set: { confirmed_at: ctx.now(), proof_level: "receipt_ocr", txid_hash: th, transfer_at: parsed.date_at ?? null }, extras: [
      guarded("INSERT INTO vf_receipts (sha256,fingerprint,order_id,created_at) SELECT ?,?,?,? WHERE {GUARD}", sha, fp, order.id, now),
      guarded("INSERT INTO vf_txids (txid_hash,order_id,merchant_id,source,created_at) SELECT ?,?,?,?,? WHERE {GUARD}", th, order.id, order.merchant_id, "ccp", now)] });
    if (!r.ok) return { outcome: "ignored", reasons: ["concurrent"], state: "VERIFYING" };
    await rec("confirm", null, [], fields, evidence, key); return { outcome: "confirmed", level: "receipt_ocr", checks: dec.checks, state: "TRANSFER_CONFIRMED" };
  } catch (e) {
    if (!DB.isUnique(e)) throw e;
    await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,merchant_id,detail) VALUES (?,?,?,?,?,?)", now, "receipt_content_reused", fp, order.id, order.merchant_id, "{}");
    await rec("reject", "receipt_reused", ["receipt_reused"], fields, evidence, key); await transitionFrom(ctx, order.id, "VERIFYING", "REJECTED", { reason: "receipt_reused", source: "ccp" }); return { outcome: "rejected", reasons: ["receipt_reused"], state: "REJECTED" };
  }
}
/** محوّل OCR للإنتاج: نقطة نهاية عامة (OCR_ENDPOINT) تستقبل الصورة وتعيد { text, confidence }. لا محاكاة في الإنتاج: غيابه = ocr_inconclusive. */
export function httpOcr(ctx) {
  if (!ctx.cfg.OCR_ENDPOINT) return null;
  return { async read(u8, contentType) { const r = await ctx.fetchFn(ctx.cfg.OCR_ENDPOINT, { method: "POST", headers: { "content-type": contentType || "application/octet-stream", ...(ctx.cfg.OCR_TOKEN ? { authorization: "Bearer " + ctx.cfg.OCR_TOKEN } : {}) }, body: u8 }); if (r.status !== 200) throw new Error("ocr_http_" + r.status); const j = JSON.parse(await r.text()); return { text: String(j.text ?? "").slice(0, 8000), confidence: Number(j.confidence ?? 0) }; } };
}
