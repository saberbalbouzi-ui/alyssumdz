/* مسار CCP: التقاط وصل ← OCR + Vision مستقل ← المحرك الجنائي (forensics/) ← قرار مركزي. VERIFIED ليس تأكيداً مصرفياً لوصول المال: المستوى المعروض `receipt_forensic`. */
import { normDigits, parseAmountMinor, sha256Hex, jsonParse } from "../lib/util.js";
import { parseDateAlgiers } from "../mail/baridimob.js";
import { transition, transitionFrom, guarded, loadOrder } from "../core/orders.js";
import { sys } from "../core/ctx.js";
import { DB } from "../lib/db.js";
import { analyzeImage, decideForensic, crossCheck, analyzeStructure, ENGINE_VERSION } from "./forensics/index.js";
import { findNear, registerStmts } from "./forensics/replay.js";
import { compareNames, normalizeName, scriptOf } from "./forensics/names.js";
import { visionAdapter } from "./forensics/visual.js";
import { chargeStatement } from "../ai/meter.js";

/* ── مصفوفة رمز الطلب: B-741 ── */
const CONFUSE = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", Z: "2", S: "5", B: "8", G: "6", T: "7" };
export const normCodeDigits = (d) => String(d).toUpperCase().replace(/[OQDILZSBGT|]/g, (c) => CONFUSE[c]);
export function findOrderCode(text, code) {
  const t = normDigits(text).toUpperCase(), [letter, digits] = String(code).toUpperCase().split("-");
  if (new RegExp(`(?<![A-Z0-9])${letter}\\s*[-–—.:/ ]?\\s*${digits}(?![0-9])`).test(t)) return { level: "exact" };
  // OCR يخلط O/0 وB/8 ونحوه: مطابقة ضبابية تُحال للمراجعة ولا تُؤكَّد آلياً
  const re = /(?<![A-Z0-9])([A-Z0-9])\s*[-–—.:/ ]\s*([A-Z0-9|]{3,4})(?![A-Z0-9])/g; let m;
  while ((m = re.exec(t))) { const letterOk = m[1] === letter || normCodeDigits(m[1]) === normCodeDigits(letter), digitsOk = normCodeDigits(m[2]) === digits; if (letterOk && digitsOk) return { level: "fuzzy" }; }
  return { level: /(?<![A-Z0-9])[A-Z]\s*-\s*\d{3}(?!\d)/.test(t.replace(/\d{4}\s*-/g, "")) ? "wrong" : "none" };
}
/** يستخرج من نص الوصل: المبلغ (أقرب المطابقات للمبلغ المتوقع)، رقم CCP، المفتاح، التاريخ، مرجع العملية */
export function parseReceipt(text, expect) {
  const t = normDigits(text).replace(/\r/g, ""), f = { amounts: [], ccp_numbers: [] };
  // الطباعة النقطية الباهتة تُقرأ فيها O بدل 0 وl بدل 1: نصحّح داخل الحقول الرقمية فقط (لا في النص كله)
  const digitsOf = (x) => String(x).replace(/[Oo]/g, "0").replace(/[lI|]/g, "1");
  // الحرف O يُقبل بديلاً عن 0 داخل الرقم فقط، لا حرفاً أول من كلمة تلي المبلغ («2000,00 SAMPLE» ليست 2000,000)
  const NUM = "[\\dOo][\\dOo\\s.,]{0,14}[\\dOo](?![A-Za-z])";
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
  const bn = /b[eé]n[eé]fici(?:ai?|a)?re\s*[:：]?\s*([\dOo]{7,10})\s*[\/\\-]\s*([\dOo]{2})(?![\dOo])/i.exec(t); if (bn) { f.ccp_numbers.push(digitsOf(bn[1])); f.ccp_key_slash = digitsOf(bn[2]); }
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
  if (!f.op_ref) { const ref = /(?:n°|num[eé]ro|r[eé]f[eé]rence|op[eé]ration|رقم\s*(?:العملية|الوصل))\s*(?:d['e ]\s*)?(?:op[eé]ration|versement|ordre)?\s*[:：]?\s*([A-Z0-9][A-Z0-9\-/]{7,24})/i.exec(t); if (ref && /\d{4}/.test(ref[1]) && !/^(TOTAL|VERSEMENT|TAXE|DONNEUR|ADRESSE|BENEF)/i.test(ref[1])) f.op_ref = ref[1].toUpperCase(); }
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
const LEGACY = { VERIFIED: "confirm", RECAPTURE_REQUIRED: "soft_fail", REVIEW_REQUIRED: "review" };
/** رموز عامة للمشتري: لا تكشف قواعد كشف التزوير بما يساعد على تجاوزها */
export function publicReasons(v, reasons) {
  if (v === "REJECTED_TAMPERING") return ["proof_not_accepted"];
  if (v === "REJECTED_DUPLICATE") return ["receipt_reused"];
  if (v === "REJECTED_THIRD_PARTY") return ["third_party_deposit"];
  if (v === "REVIEW_REQUIRED") return ["pending_review"];
  if (v === "RECAPTURE_REQUIRED") return [...new Set(reasons.map((r) => (/^(structure_|screen_|forensic_|readers_|image_|screenshot|low_res|frames_|live_|code_frame)/.test(r) ? "recapture_needed" : r.replace(/_unconfirmed$/, ""))))];
  return reasons.map((r) => r.replace(/_unconfirmed$/, ""));
}

/** دمج قراءة Vision لإطارين: حقول الإطار الأول تُملأ فراغاتها من الثالث، وأي حقل مختلف في القراءتين يُسجَّل تعارضاً ويُترك فارغاً (لا يُختار أحدهما) */
function mergeVision(a, b) {
  if (!a) return b ?? null; if (!b) return a;
  const f = { ...a.fields }, conflicts = []; for (const [k, v] of Object.entries(b.fields ?? {})) { if (f[k] == null || f[k] === "") f[k] = v; else if (v != null && v !== "" && String(f[k]) !== String(v) && ["amount_minor", "ccp_number", "op_ref", "date_at", "donor"].includes(k)) { conflicts.push(k); f[k] = null; } }
  return { fields: f, confidence: Math.min(a.confidence ?? 0.5, b.confidence ?? 0.5), conflicts };
}
/** مدخل رفع الوصل (من واجهة المشتري). يعيد { outcome, reasons, state } ويُحدِّث الحالة. */
export async function processCcpProof(ctx, order, u8, contentType, opts = {}) {
  const live = opts.live ?? null;   // إثبات حي: ثلاثة إطارات من جلسة واحدة (انظر live.js)
  const s = { ocr_min_confidence: await sys(ctx, "ocr_min_confidence"), max_proof_attempts: await sys(ctx, "max_proof_attempts"), require_visual: !!(await sys(ctx, "ccp_require_visual")) };
  const flags = inspectImage(u8), now = ctx.now(), sha = await sha256Hex(u8);
  const merchant = await ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", order.merchant_id), prot = jsonParse(merchant.settings, {}).protection ?? {};
  const dup = await ctx.db.one("SELECT order_id FROM vf_receipts WHERE sha256=?", sha);
  const rec = (verdict, technical, reasons, fields, evidence, key) => ctx.db.run("INSERT INTO vf_proofs (order_id,kind,received_at,verdict,technical_status,reasons,fields,evidence,raw_sha,image_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", order.id, "ccp_image", now, verdict, technical, JSON.stringify(reasons), JSON.stringify(fields), JSON.stringify(evidence), sha, key ?? null, now);
  const fraud = (kind, severity) => ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", now, order.id, order.merchant_id, kind, severity, "{}");
  if (dup) {
    await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,original_order_id,merchant_id,detail) VALUES (?,?,?,?,?,?,?)", now, "receipt_image_reused", sha.slice(0, 32), order.id, dup.order_id, order.merchant_id, "{}");
    await fraud("receipt_reused", "high");
    await rec("reject", "receipt_reused", ["receipt_reused"], { verdict_code: "REJECTED_DUPLICATE" }, { engine: ENGINE_VERSION, image: flags, verdict_code: "REJECTED_DUPLICATE" });
    return { outcome: "rejected", reasons: ["receipt_reused"], state: (await transitionFrom(ctx, order.id, "PAYMENT_PENDING", "REJECTED", { reason: "receipt_reused", source: "ccp" })).order?.state ?? order.state };
  }
  if (order.proof_attempts >= s.max_proof_attempts) return { outcome: "ignored", reasons: ["attempts_exhausted"], state: order.state };
  const t1 = await transitionFrom(ctx, order.id, "PAYMENT_PENDING", "PROOF_RECEIVED", { reason: "receipt_uploaded", source: "ccp", set: { proof_at: now, proof_attempts: order.proof_attempts + 1 } }); if (!t1.ok) return { outcome: "ignored", reasons: ["concurrent"], state: t1.order?.state ?? order.state };
  const t2 = await transitionFrom(ctx, order.id, "PROOF_RECEIVED", "VERIFYING", { reason: "forensics", source: "ccp" }); if (!t2.ok) return { outcome: "ignored", reasons: ["concurrent"], state: "PROOF_RECEIVED" };
  // القارئان المستقلان: لا يصحّح أحدهما الآخر؛ النص الأصلي ودرجة الثقة يُحفظان
  let ocr; try { if (!ctx.ocr) throw new Error("ocr_unavailable"); ocr = await ctx.ocr.read(u8, contentType); } catch (e) { ocr = { text: "", confidence: 0, error: String(e.message).slice(0, 60) }; }
  const frameOcr = [ocr];
  if (live) for (const k of [1, 2]) { try { frameOcr.push(await ctx.ocr.read(live.bytes[k], "image/jpeg")); } catch (e) { frameOcr.push({ text: "", confidence: 0, error: String(e.message).slice(0, 60) }); } }
  const frameTexts = frameOcr.map((x) => x.text ?? "");
  // البيانات تُقرأ من الإطارين الكامل والتفصيل (الإطار المائل ضعيف القراءة)، والرمز يُبحث عنه في الثلاثة
  if (live) ocr = { ...ocr, text: [frameTexts[0], frameTexts[2]].join("\n"), confidence: Math.max(...frameOcr.map((x) => x.confidence ?? 0)), frames: frameOcr.map((x) => ({ confidence: x.confidence ?? null, chars: (x.text ?? "").length })) };
  const vp = ctx.vision ?? visionAdapter(ctx); let vision = null, visionError = null;
  if (vp && live && vp.readFrames) { try { vision = await vp.readFrames([{ u8, contentType }, { u8: live.bytes[1], contentType: "image/jpeg" }, { u8: live.bytes[2], contentType: "image/jpeg" }], order); } catch (e) { visionError = String(e.message).slice(0, 60); } }   // استدعاء واحد ثلاثة إطارات، مقيس ومسقوف
  else if (vp) { try { vision = await vp.read(u8, contentType, order); } catch (e) { visionError = String(e.message).slice(0, 60); } }
  if (live && vp && !vp.readFrames) { try { vision = mergeVision(vision, await vp.read(live.bytes[2], "image/jpeg")); } catch (e) { visionError = visionError ?? String(e.message).slice(0, 60); } }
  const key = live ? live.frames[0].image_key : ctx.store ? `ccp/${order.id}/${sha.slice(0, 16)}` : null; if (key && !live) await ctx.store.put(key, u8);
  const fz = analyzeImage(u8), fz3 = live ? analyzeImage(live.bytes[2]) : null, fresh = await loadOrder(ctx, order.id), ccp = jsonParse(order.ccp_snapshot, {});
  if (fz3) { fz.tamper = { ...fz.tamper, signals: [...(fz.tamper?.signals ?? []), ...(fz3.tamper?.signals ?? []).map((x) => ({ ...x, frame: 3 }))] }; fz.meta = { ...fz.meta, signals: [...(fz.meta?.signals ?? []), ...(fz3.meta?.signals ?? []).filter((x) => !(fz.meta?.signals ?? []).some((y) => y.id === x.id)).map((x) => ({ ...x, frame: 3 }))] }; }
  const text = ocr.text ?? "", parsed = parseReceipt(text, { amount_minor: order.amount_minor, ccp_number: ccp.ccp_number, ccp_key: ccp.ccp_key }), structure = analyzeStructure(text, parsed);
  const codeOf = (t) => findOrderCode(t, order.ccp_code ?? ""), RANK = { exact: 3, fuzzy: 2, wrong: 1, none: 0 };
  const perFrameCode = live ? frameTexts.map(codeOf) : [], codeMatch = live ? perFrameCode.reduce((b, c) => (RANK[c.level] > RANK[b.level] ? c : b), { level: "none" }) : codeOf(text);
  const codeFrames = perFrameCode.map((c, i) => (c.level === "exact" ? i + 1 : null)).filter(Boolean);
  // مقارنة الإطارات: هندسة/إضاءة/بصمات + تناقض الحقول بين الإطارين الكامل والتفصيل + انتماؤهما لوثيقة واحدة
  const liveCross = live ? live.compareFrames(live.geos, { texts: frameTexts, parsed: [parseReceipt(frameTexts[0], { amount_minor: order.amount_minor, ccp_number: ccp.ccp_number, ccp_key: ccp.ccp_key }), null, parseReceipt(frameTexts[2], { amount_minor: order.amount_minor, ccp_number: ccp.ccp_number, ccp_key: ccp.ccp_key })] }) : null;
  const liveInfo = live ? { frames: live.frames.length, device: live.device, cross: liveCross, code_frames: codeFrames } : null;
  const cross = crossCheck({ amount_minor: parsed.amount_minor, donor: structure.donor, ccp_number: parsed.ccp_numbers.find((x) => x) ?? null, date_at: parsed.date_at, op_ref: parsed.op_ref, code: codeMatch.level === "exact" ? String(order.ccp_code).toUpperCase() : null }, vision);
  // إعادة الاستعمال: المحتوى (حساب+مرجع+مبلغ)، مرجع العملية وحده (حتى لو عُدّل المبلغ)، والبصمات الإدراكية
  const fp = parsed.op_ref ? await ctx.h("receipt", `${ccp.ccp_number}:${parsed.op_ref}:${parsed.amount_minor}`) : null, th = await ctx.h("txid", "ccp:" + (fp ?? sha)), refHash = parsed.op_ref ? await ctx.h("receipt", `ccpref:${ccp.ccp_number}:${parsed.op_ref}`) : null;
  const replay = {}, fps = [fp, refHash].filter(Boolean);
  for (const f of fps) { const r = await ctx.db.one("SELECT order_id FROM vf_receipts WHERE fingerprint=? AND order_id<>?", f, order.id); if (r) { replay.exact = f === fp ? "receipt_content_reused" : "operation_reference_reused"; break; } }
  if (fz.hashes) {
    const near = await findNear(ctx, fz.hashes, order.id); replay.near_count = near.length;
    for (const n of near) {
      const pr = await ctx.db.one("SELECT fields FROM vf_proofs WHERE order_id=? AND kind='ccp_image' ORDER BY id DESC LIMIT 1", n.order_id), f = pr ? jsonParse(pr.fields, {}) : {};
      if (n.kind === "w" && n.dist <= 6 && f.amount_minor != null && f.amount_minor === parsed.amount_minor && f.date_at === parsed.date_at && f.donor_norm && f.donor_norm === normalizeName(structure.donor ?? "")) replay.content_near = true; else if (n.kind === "w" && n.dist <= 3) replay.near_only = true;
    }
  }
  const priorRows = await ctx.db.all("SELECT reasons, evidence FROM vf_proofs WHERE order_id=? AND kind='ccp_image' ORDER BY id", order.id), prior = priorRows.map((r) => ({ reasons: [...jsonParse(r.reasons, []), ...(jsonParse(r.evidence, {}).persist ?? [])] }));
  const expectedName = fresh.buyer_name_latin || (scriptOf(fresh.buyer_name) === "lat" ? fresh.buyer_name : null);
  const dec = decideForensic({ order: fresh, now, sys: s, policy: prot.ccp_policy === "review" ? "review" : "auto", ocr, parsed, structure, donor: structure.donor, holderName: [ccp.holder_name, fresh.holder_name].filter(Boolean), expectedName, codeMatch, cross, img: { error: fz.img.error ?? null, flags: flags.flags, exif_at: flags.exif_at ?? null }, tamper: fz.tamper, meta: fz.meta, stamp: fz.stamp, startAt: fresh.pending_at ?? fresh.created_at, replay, prior, live: liveInfo });
  const v = dec.verdict, donorCmp = expectedName && structure.donor ? compareNames(expectedName, structure.donor) : null;
  const fields = { verdict_code: v, amount_minor: parsed.amount_minor, ccp_number_found: parsed.ccp_number_found, ccp_key_ok: parsed.ccp_key_ok, code_match: codeMatch.level, op_ref_tail: parsed.op_ref ? "…" + parsed.op_ref.slice(-4) : null, date_at: parsed.date_at ?? null, donor_norm: normalizeName(structure.donor ?? "") || null, donor_match: donorCmp?.level ?? null };
  const evidence = { engine: ENGINE_VERSION, level: "receipt_forensic", verdict_code: v, restricted: dec.restricted, persist: dec.persist, checks: dec.checks, signals: dec.signals, image: { type: flags.type, width: fz.img.w ?? flags.width, height: fz.img.h ?? flags.height, bytes: u8.length, quality_est: fz.img.quality ?? null, error: fz.img.error ?? null, flags: flags.flags }, ocr: { confidence: ocr.confidence ?? null, error: ocr.error ?? null }, vision: vision ? { confidence: vision.confidence ?? null } : { error: visionError }, cross: { available: cross.available, agree: cross.agree, disagree: cross.disagree }, structure: { template: structure.template, score: structure.score }, forensics_ms: fz.ms, stamp: fz.stamp ? { present: fz.stamp.present, aspect: fz.stamp.aspect ?? null } : null, replay: { near: replay.near_count ?? 0 }, reasons: dec.reasons, live: live ? { session: live.session.id, frames: live.frames.map((f) => ({ idx: f.idx, kind: f.kind, sha8: f.sha256.slice(0, 8), bytes: f.bytes, offset_ms: f.offset_ms, w: f.width, h: f.height, q: jsonParse(f.quality, {}) })), device: live.device, cross: liveCross, code_frames: codeFrames, ocr_frames: ocr.frames ?? null, vision_conflicts: vision?.conflicts ?? null } : undefined };
  const back = (reason) => transitionFrom(ctx, order.id, "VERIFYING", "PAYMENT_PENDING", { reason, source: "ccp" });
  const pub = publicReasons(v, dec.reasons), legacy = LEGACY[v] ?? "reject", stateReason = dec.reasons[0] ?? v.toLowerCase();
  const bandRows = () => (fz.hashes ? registerStmts(guarded, fz.hashes, order.id, order.merchant_id, now) : []);
  if (v === "RECAPTURE_REQUIRED") { await rec(legacy, stateReason, dec.reasons, fields, evidence, key); await back(stateReason); return { verdict: v, outcome: "retry", reasons: pub, checks: dec.checks, state: "PAYMENT_PENDING" }; }
  if (v === "REVIEW_REQUIRED") {
    await transitionFrom(ctx, order.id, "VERIFYING", "REVIEW_REQUIRED", { reason: stateReason, source: "ccp", detail: { reasons: dec.reasons }, extras: bandRows() });
    await rec(legacy, stateReason, dec.reasons, fields, evidence, key); return { verdict: v, outcome: "review", reasons: pub, state: "REVIEW_REQUIRED" };
  }
  if (v !== "VERIFIED") { // REJECTED_*
    await rec(legacy, stateReason, dec.reasons, fields, evidence, key); await transitionFrom(ctx, order.id, "VERIFYING", "REJECTED", { reason: stateReason, source: "ccp", detail: { verdict: v } });
    if (v === "REJECTED_DUPLICATE") await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,merchant_id,detail) VALUES (?,?,?,?,?,?)", now, "receipt_content_reused", fp ?? refHash ?? sha.slice(0, 32), order.id, order.merchant_id, "{}");
    await fraud("ccp_" + v.toLowerCase(), v === "REJECTED_MISMATCH" ? "medium" : "high"); return { verdict: v, outcome: "rejected", reasons: pub, state: "REJECTED" };
  }
  // VERIFIED: استهلاك بصمات الوصل ذرّياً مع الانتقال (بصمة المحتوى + مرجع العملية وحده عبر فهرس فريد + بصمة الصورة)
  try {
    const cur = await loadOrder(ctx, order.id);
    const extras = [guarded("INSERT INTO vf_receipts (sha256,fingerprint,order_id,created_at,phash) SELECT ?,?,?,?,? WHERE {GUARD}", sha, fp, order.id, now, fz.hashes?.whole ?? null), guarded("INSERT INTO vf_txids (txid_hash,order_id,merchant_id,source,created_at) SELECT ?,?,?,?,? WHERE {GUARD}", th, order.id, order.merchant_id, "ccp", now)];
    if (refHash) extras.push(guarded("INSERT INTO vf_receipts (sha256,fingerprint,order_id,created_at) SELECT ?,?,?,? WHERE {GUARD}", "ref:" + refHash, refHash, order.id, now));
    const r = await transition(ctx, cur, "TRANSFER_CONFIRMED", { reason: "receipt_verified", source: "ccp", set: { confirmed_at: ctx.now(), proof_level: "receipt_forensic", txid_hash: th, transfer_at: parsed.date_at ?? null }, extras: extras.concat(bandRows(), [guarded(...chargeStatement(order, now))]) });
    if (!r.ok) return { outcome: "ignored", reasons: ["concurrent"], state: "VERIFYING" };
    await rec("confirm", null, [], fields, evidence, key); return { verdict: v, outcome: "confirmed", level: "receipt_forensic", checks: dec.checks, state: "TRANSFER_CONFIRMED" };
  } catch (e) {
    if (!DB.isUnique(e)) throw e;
    await ctx.db.run("INSERT INTO vf_reuse_attempts (at,kind,txid_hash,order_id,merchant_id,detail) VALUES (?,?,?,?,?,?)", now, "receipt_content_reused", fp ?? refHash ?? sha.slice(0, 32), order.id, order.merchant_id, "{}");
    await fraud("receipt_reused", "high"); await rec("reject", "receipt_reused", ["receipt_reused"], { ...fields, verdict_code: "REJECTED_DUPLICATE" }, { ...evidence, verdict_code: "REJECTED_DUPLICATE" }, key);
    await transitionFrom(ctx, order.id, "VERIFYING", "REJECTED", { reason: "receipt_reused", source: "ccp" }); return { outcome: "rejected", reasons: ["receipt_reused"], state: "REJECTED" };
  }
}
/** محوّل OCR للإنتاج: نقطة نهاية عامة (OCR_ENDPOINT) تستقبل الصورة وتعيد { text, confidence }. لا محاكاة في الإنتاج: غيابه = ocr_inconclusive. */
export function httpOcr(ctx) {
  if (!ctx.cfg.OCR_ENDPOINT) return null;
  return { async read(u8, contentType) { const r = await ctx.fetchFn(ctx.cfg.OCR_ENDPOINT, { method: "POST", headers: { "content-type": contentType || "application/octet-stream", ...(ctx.cfg.OCR_TOKEN ? { authorization: "Bearer " + ctx.cfg.OCR_TOKEN } : {}) }, body: u8 }); if (r.status !== 200) throw new Error("ocr_http_" + r.status); const j = JSON.parse(await r.text()); return { text: String(j.text ?? "").slice(0, 8000), confidence: Number(j.confidence ?? 0) }; } };
}
