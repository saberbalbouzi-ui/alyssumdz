import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { runJobs } from "../src/jobs.js";
import { findOrderCode, parseReceipt } from "../src/ccp/engine.js";
import { analyzeStructure } from "../src/ccp/forensics/index.js";
import { resolveReview } from "../src/core/review.js";
import { loadOrder } from "../src/core/orders.js";
import * as F from "./_forensic-synth.mjs";
import { randHex } from "../src/lib/util.js";
const t = Tally("ccp");
const st = (env, id) => env.q("SELECT * FROM vf_orders WHERE id=?", id);

const receiptText = ({ code = "B-741", amount = "1 500,00 DA", ccp = "0012345678", key = "45", date = "20/12/2026 11:05", ref = "N° opération : 7788991122", extra = "" } = {}) => `ALGERIE POSTE\nVersement CCP\nCompte bénéficiaire : ${ccp} Clé ${key}\nMontant : ${amount}\nDate : ${date}\n${ref}\nMotif: ${code}\n${extra}`;
// 0) الوحدات: رمز الطلب والقراءة
t.eq("code exact", findOrderCode("motif B-741 ok", "B-741").level, "exact"); t.eq("code fuzzy (OCR 8 for B)", findOrderCode("motif 8-741", "B-741").level, "fuzzy"); t.eq("different code → wrong (a code is present but not ours)", findOrderCode("motif C-741", "B-741").level, "wrong"); t.eq("no code → none", findOrderCode("motif sans code", "B-741").level, "none"); t.eq("code missing", findOrderCode("nothing", "B-741").level, "none");
{ const p = parseReceipt(receiptText({}), { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" }); t.ok("receipt parse", p.amount_minor === 150000 && p.ccp_number_found && p.ccp_key_ok === true && p.date_at && p.op_ref === "7788991122", p); }

// 0b) بنية وصل مكتب البريد الحقيقية (نص تركيبي بلا أسماء حقيقية): VERSEMENT/TAXE/TOTAL وBénéficiaire رقم/مفتاح وRéférence
{ const real = (o = {}) => `Reçu de l'opération\nVERSEMENT ESPECES FOUKA\nBénéficiaire ${o.ben ?? "0012345678/45"} MR TEST MERCHANT\nVERSEMENT ${o.vers ?? "1500,00"}\nTAXE ${o.taxe ?? "30,00"}\nTOTAL ${o.total ?? "1530,00"}\nRéférence ${o.ref ?? "310072 Z001 2026 11 29 1651 00000 1500,00"}\nDonneur d'ordre PERSON ONE\nAdresse ${o.adr ?? "B-741"}`;
  const E = { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" };
  const p = parseReceipt(real(), E);
  t.ok("real layout: amount = VERSEMENT (not TOTAL)", p.amount_minor === 150000 && p.versement_minor === 150000 && p.total_minor === 153000 && p.fee_minor === 3000, p);
  t.ok("real layout: beneficiary NUMBER/KEY read together", p.ccp_number_found && p.ccp_key === "45" && p.ccp_key_ok === true, p);
  t.ok("real layout: Référence parsed to a unique op_ref + date/time (not just the office code)", p.op_ref === "310072-Z001-202611291651-00000" && p.date_at === Date.UTC(2026, 10, 29, 16, 51) / 1000 - 3600, p.op_ref);
  t.eq("order code can sit in the Adresse field", findOrderCode(real(), "B-741").level, "exact");
  const p2 = parseReceipt(real({ vers: "1470,00", total: "1500,00", ref: "310072 Z001 2026 11 29 1651 00000 1470,00" }), E);
  t.ok("TOTAL equal to the order but VERSEMENT lower → amount is the lower VERSEMENT (never accept fee-inclusive total)", p2.amount_minor === 147000, p2.amount_minor);
  const p3 = parseReceipt(real().replace(/VERSEMENT 1500,00\n/, ""), E);
  t.eq("VERSEMENT unreadable → amount = TOTAL − TAXE", p3.amount_minor, 150000);
  const p4 = parseReceipt(real({ vers: "15OO,OO", ben: "OO12345678/45", ref: "31OO72 Z0O1 2026 11 29 1651 OOOOO 15OO,OO" }), E);
  t.ok("faint print: O read for 0 inside numeric fields is repaired", p4.amount_minor === 150000 && p4.ccp_number_found && p4.op_ref === "310072-Z001-202611291651-00000", p4);
  const a = parseReceipt(real({ ref: "310072 Z001 2026 11 29 1651 00001 1500,00" }), E), b = parseReceipt(real({ ref: "310072 Z001 2026 11 29 1652 00002 1500,00" }), E);
  t.ok("two receipts from the same office have different fingerprints", a.op_ref && b.op_ref && a.op_ref !== b.op_ref);
  t.ok("garbled Référence → no short office-only op_ref (would collide across receipts)", !parseReceipt(real({ ref: "310072 Z0?? ####" }), E).op_ref);
  const g1 = parseReceipt(real().replace("VERSEMENT 1500,00\nTAXE 30,00", "VERSEMENT1500,00 SAMPLENAME TAXE30,00"), E);
  t.ok("glued OCR text 'VERSEMENT1500,00 NAME TAXE30,00' → 150000 (trailing letters must not be swallowed as zeros)", g1.amount_minor === 150000, g1.amount_minor);
  const g2 = parseReceipt(real({ vers: "2000,00", total: "2030,00" }).replace("VERSEMENT 2000,00", "VERSEMENT2000,00 SAMPLE NAME"), E);
  t.ok("'2000,00 SAMPLE' is not read as 2,000,000", g2.amount_minor !== 200000000 && g2.amount_minor <= 203000, g2.amount_minor);
  t.ok("a Référence line holding only TOTAL/VERSEMENT tokens gives no op_ref", !parseReceipt(real({ ref: "TOTAL2030,00" }), E).op_ref);
  const bad = parseReceipt(real({ ben: "0099999999/45" }), E); t.ok("wrong beneficiary number still detected", !bad.ccp_number_found);
  const badk = parseReceipt(real({ ben: "0012345678/99" }), E); t.ok("wrong key still detected", badk.ccp_number_found && badk.ccp_key_ok === false);
}

/* ═══ المحرك الجنائي: مسار كامل بصور JPEG صالحة الفك (اصطناعية) + قارئ OCR وقارئ ثانٍ (Vision) مصطنعان ═══ */
const REC = F.renderReceipt({ seed: 1 }), BOX = REC.boxes, GEN = (seed = 2) => F.capture(REC, { seed });
const realText = (o = {}) => `Reçu de l'opération\nVERSEMENT ESPCES FOUKA\nBénéficiare ${o.ben ?? "0012345678/45"} MR TEST MERCHANT\nVERSEMENT ${o.vers ?? "1500,00"}\nTAXE 30,00\nTOTAL ${o.total ?? "1530,00"}\nRéférence ${o.ref ?? "310072 Z001 2026 12 20 1105 00001 1500,00"}\nDonneur d'ordre ${o.donor ?? "KARIM BENALI"}\nAdresse ${o.code ?? ""}`;
const readAs = (text) => { const p = parseReceipt(text, { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" }), x = analyzeStructure(text, p); return { amount_minor: p.amount_minor, donor: x.donor, ccp_number: p.ccp_numbers[0] ?? null, date_at: p.date_at, op_ref: p.op_ref }; };
async function setup({ vision = true, requireVisual = true, settings = {}, over = {}, text = null } = {}) {
  const env = await makeEnv(), m = await seedMerchant(env, { settings }), o = await newOrder(env, m), r = await driveBuyer(env, o.token, { method: "ccp" }); if (!r.pay) throw new Error(JSON.stringify(r));
  const code = st(env, o.id).ccp_code; await env.ctx.setSetting("sys:ccp_require_visual", requireVisual);
  const S = { env, m, o, code, text: text ?? realText({ code }), visionOver: over, st: () => st(env, o.id), ev: () => JSON.parse(env.q("SELECT evidence FROM vf_proofs WHERE order_id=? ORDER BY id DESC", o.id).evidence), nProofs: () => env.q("SELECT COUNT(*) c FROM vf_proofs WHERE order_id=?", o.id).c };
  env.ctx.ocr = { read: async () => ({ text: S.text, confidence: 0.9 }) };
  if (vision) env.ctx.vision = { read: async () => ({ fields: { ...readAs(S.text), code: S.codeRead ?? S.code, ...S.visionOver }, confidence: 0.9 }) };
  S.up = (bytes = GEN(), ct = "image/jpeg") => env.call("POST", `/v1/pay/${o.token}/ccp-proof`, null, { rawBody: bytes, headers: { "content-type": ct } });
  S.addOrder = async () => { const o2 = await newOrder(env, m); await driveBuyer(env, o2.token, { method: "ccp" }); const code2 = st(env, o2.id).ccp_code; return { o: o2, code: code2, up: (bytes, text2) => { env.ocrBy = text2; return env.call("POST", `/v1/pay/${o2.token}/ccp-proof`, null, { rawBody: bytes, headers: { "content-type": "image/jpeg" } }); }, st: () => st(env, o2.id) }; };
  return S;
}
const verdict = (S) => S.ev().verdict_code;

// A) وصل أصلي بقراءتين متفقتين → VERIFIED (مستوى receipt_forensic، لا تأكيد مصرفياً)
{ const S = await setup(); const [s, j] = await S.up(); t.ok("genuine receipt, two readers agree → confirmed", s === 200 && j.outcome === "confirmed" && S.st().state === "TRANSFER_CONFIRMED" && verdict(S) === "VERIFIED", j);
  t.eq("proof level is receipt_forensic (not bank confirmation)", S.st().proof_level, "receipt_forensic"); const [, v] = await S.env.call("GET", `/v1/pay/${S.o.token}/status`); t.ok("buyer assurance never claims 'verified transfer'", v.assurance !== "transfer_verified", v.assurance);
  t.ok("evidence keeps engine version, checks, reader agreement, image facts", S.ev().engine?.startsWith("ccp-forensics/") && S.ev().checks.length >= 8 && S.ev().cross.available && S.ev().image.width > 0, Object.keys(S.ev())); }
// B) بلا قارئ ثانٍ: لا VERIFIED (إعداد ccp_require_visual)، والمراجعة سياسية يقررها التاجر
{ const S = await setup({ vision: false }); const [, j] = await S.up(); t.ok("no second reader → REVIEW_REQUIRED, never auto-confirmed", j.outcome === "review" && S.st().state === "REVIEW_REQUIRED" && verdict(S) === "REVIEW_REQUIRED", j);
  t.ok("policy-only review is the merchant's call (not restricted)", S.ev().restricted === false, S.ev().reasons); }
{ const S = await setup({ vision: false, requireVisual: false }); const [, j] = await S.up(); t.ok("require_visual=false (explicit operator choice) → confirmed on one reader", j.outcome === "confirmed", j); }
// C) الطرف الثالث: اسم المودع ≠ صاحب الطلب
for (const [donor, why] of [["OMAR HADDAD", "different person"], ["BENALI KARIM EL AMINE", "extra word"], ["KARIM", "missing family name"], ["KARIM BENAMI", "one consonant differs"], ["KAMEL BENALI", "similar first name"]]) {
  const S = await setup({ text: realText({ donor }) }); S.text = realText({ donor, code: S.code }); const [, j] = await S.up(); t.ok(`third party (${why}) with both readers agreeing → never VERIFIED`, j.outcome !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", j); }
{ const S = await setup(); S.text = realText({ code: S.code }).replace("MR TEST MERCHANT", "MR KARIM BENALI"); const [, j] = await S.up(); t.ok("receipt where payer and beneficiary names are the same person → REJECTED (self_deposit), merchant cannot approve", j.outcome === "rejected" && S.st().state === "REJECTED" && verdict(S) === "REJECTED_MISMATCH" && j.reasons.includes("self_deposit"), j); }
{ const S = await setup(); S.text = realText({ donor: "OMAR HADDAD", code: S.code }); const [, j] = await S.up(); t.ok("other person, readers agree → REJECTED_THIRD_PARTY (terminal)", j.outcome === "rejected" && S.st().state === "REJECTED" && verdict(S) === "REJECTED_THIRD_PARTY" && j.reasons.includes("third_party_deposit"), j);
  const o = await loadOrder(S.env.ctx, S.o.id); let err = null; try { await resolveReview(S.env.ctx, o, { decision: "approve", note: "override attempt", actor: "x", via: "merchant" }); } catch (e) { err = e; } t.ok("merchant cannot override a third-party rejection", !!err && S.st().state === "REJECTED", err?.message); }
{ const S = await setup({ vision: false, requireVisual: false }); S.text = realText({ donor: "OMAR HADDAD", code: S.code }); const [, j1] = await S.up(GEN(3)); t.ok("single reading of another donor → recapture first (OCR error must not reject an honest buyer)", j1.outcome === "retry" && S.st().state === "PAYMENT_PENDING", j1);
  const [, j2] = await S.up(GEN(4)); t.ok("same reading again in an independent proof → REJECTED_THIRD_PARTY", j2.outcome === "rejected" && verdict(S) === "REJECTED_THIRD_PARTY", j2); }
{ const S = await setup(); S.text = realText({ donor: "Karim  BENALI", code: S.code }); const [, j] = await S.up(); t.ok("spacing/case differences are formal only → accepted", j.outcome === "confirmed", j);
  const S2 = await setup(); S2.text = realText({ donor: "BENALI KARIM", code: S2.code }); const [, j2] = await S2.up(); t.ok("word order is a permutation of the same name → accepted", j2.outcome === "confirmed", j2); }
{ const S = await setup(); S.text = realText({ donor: "", code: S.code }); const [, j] = await S.up(); t.ok("missing donor name (blank Donneur d'ordre) → recapture, not accepted", j.outcome === "retry" && S.st().state === "PAYMENT_PENDING", j); }
// D) عدم تطابق العملية مع الطلب
{ const S = await setup(); S.text = realText({ vers: "1000,00", total: "1030,00", ref: "310072 Z001 2026 12 20 1105 00001 1000,00", code: S.code }); const [, j] = await S.up(); t.ok("lower amount, readers agree → REJECTED_MISMATCH", j.outcome === "rejected" && verdict(S) === "REJECTED_MISMATCH" && S.ev().reasons.includes("amount_less"), j); }
{ const S = await setup({ over: { amount_minor: 160000 } }); const [, j] = await S.up(); t.ok("one digit differs between readers → recapture (readers_disagree), never confirmed", j.outcome === "retry" && S.ev().reasons.includes("readers_disagree"), j); }
{ const S = await setup(); S.text = realText({ code: S.code, ben: "0099999999/45" }); const [, j] = await S.up(); t.ok("wrong beneficiary account → not confirmed", j.outcome !== "confirmed", j); }
{ const S = await setup(); S.text = realText({ code: S.code, ben: "0012345678/99" }); S.visionOver = {}; const [, j] = await S.up(); t.ok("wrong account key → not confirmed", j.outcome !== "confirmed", j); }
{ const S = await setup(); S.text = realText({ code: "C-999" }); S.codeRead = "C-999"; const [, j] = await S.up(); t.ok("another order's code on the slip → not confirmed", j.outcome !== "confirmed", j); }
{ const S = await setup(); S.text = realText({}); const [, j] = await S.up(); t.ok("no handwritten code → recapture", j.outcome === "retry" && S.ev().reasons.includes("code_missing"), j); }
{ const S = await setup(); S.text = realText({ code: S.code, ref: "310072 Z001 2026 12 20 0800 00001 1500,00" }); const [, j] = await S.up(); t.ok("receipt dated before payment details were revealed → not confirmed", j.outcome !== "confirmed", j); }
{ const S = await setup(); S.text = "Reçu de l'opération\nRETRAIT ESPECES TESTVILLE\n0000000000 15MME VVE TEST\nRETRAIT 20000,00\nTAXE 78,00\nSOLDE 4612,20\n300000 Z002 2020 10 12 1429 00051 20.000,00 " + S.code; const [, j] = await S.up(); t.ok("a withdrawal slip (RETRAIT) is not deposit proof", j.outcome === "retry" && S.ev().reasons.includes("receipt_type_not_deposit"), j); }
{ const S = await setup({ settings: { protection: { ccp_policy: "review" } } }); const [, j] = await S.up(); t.ok("merchant policy=review → perfect receipt still goes to review", j.outcome === "review", j); }
// E) إعادة الاستخدام والتزامن
{ const S = await setup(), img = GEN(); await S.up(img); const o2 = await S.addOrder(); const [, j] = await o2.up(img, null); t.ok("same image bytes on another order → rejected as reuse", j.outcome === "rejected" && j.reasons.includes("proof_already_used"), j); t.eq("reuse attempt is logged", S.env.q("SELECT COUNT(*) c FROM vf_reuse_attempts").c >= 1, true); }
{ const S = await setup(); await S.up(GEN(2)); const o2 = await S.addOrder(); S.text = realText({ code: o2.code }); const [, j] = await o2.up(GEN(7)); t.ok("re-photographed slip (same Référence) on another order → REJECTED_DUPLICATE", j.outcome === "rejected" && j.reasons.includes("proof_already_used"), j); }
{ const S = await setup(); await S.up(GEN(2)); const o2 = await S.addOrder(); S.text = realText({ code: o2.code, vers: "1600,00", total: "1630,00" }); const [, j] = await o2.up(GEN(8)); t.ok("same Référence with an edited amount cannot bypass reuse detection", j.outcome === "rejected" && S.env.q("SELECT state FROM vf_orders WHERE id=?", o2.o.id).state === "REJECTED", j); }
{ const S = await setup(); const rs = await Promise.all([S.up(GEN(2)), S.up(GEN(3)), S.up(GEN(4))]); t.eq("3 concurrent uploads on one order → exactly one confirmation", S.env.q("SELECT COUNT(*) c FROM vf_order_events WHERE order_id=? AND to_state='TRANSFER_CONFIRMED'", S.o.id).c, 1); }
{ const S = await setup(); const o2 = await S.addOrder(); S.text = realText({ code: S.code }); S.env.ctx.ocr = { read: async () => ({ text: realText({ code: S.code }), confidence: 0.9 }) };
  const [a, b] = await Promise.all([S.up(GEN(2)), o2.up(GEN(9))]); t.ok("same operation proven on two orders at once → at most one confirmed", [S.st().state, o2.st().state].filter((x) => x === "TRANSFER_CONFIRMED").length <= 1, [S.st().state, o2.st().state]); }
// F) فحص التلاعب بالصورة
{ const S = await setup(); const [, j] = await S.up(F.copyMove(GEN(), { x: 300, y: 150, w: 200, h: 44 }, { x: 300, y: 270, w: 200, h: 44 })); t.ok("copy-paste inside the photo → restricted REVIEW (one pixel detector is never a final rejection), generic buyer message", j.outcome === "review" && verdict(S) === "REVIEW_REQUIRED" && S.ev().restricted === true && j.reasons.join() === "pending_review", j); }
{ const S = await setup(); const [, j] = await S.up(F.addDigitalCode(GEN(), BOX.code)); t.ok("order code typed digitally onto the photo → never confirmed (restricted review)", j.outcome === "review" && S.ev().restricted === true, j); }
{ const S = await setup(); const [, j] = await S.up(F.copyMove(F.editField(GEN(), BOX.donor, "MOHAMED ALI"), { x: 300, y: 150, w: 200, h: 44 }, { x: 300, y: 270, w: 200, h: 44 })); t.ok("two independent strong detectors → REJECTED_TAMPERING with a generic buyer message", j.outcome === "rejected" && verdict(S) === "REJECTED_TAMPERING" && j.reasons.join() === "proof_not_accepted", j); }
{ const S = await setup(); const [, j] = await S.up(F.editField(GEN(), BOX.donor, "MOHAMED ALI")); t.ok("donor name overwritten in the image → never confirmed", j.outcome !== "confirmed", j); }
{ const S = await setup(); const [, j] = await S.up(F.screenRecapture(GEN())); t.ok("photo of a screen → recapture (not a paper slip)", j.outcome === "retry" && S.st().state === "PAYMENT_PENDING", j); }
{ const S = await setup(); const [, j] = await S.up(F.withExif(GEN(), { software: "Adobe Photoshop 25.0" })); t.ok("editing software in the file → REVIEW_REQUIRED (restricted)", j.outcome === "review" && S.ev().restricted === true, j);
  const o = await loadOrder(S.env.ctx, S.o.id); let err = null; try { await resolveReview(S.env.ctx, o, { decision: "approve", note: "merchant tries", actor: "m", via: "merchant" }); } catch (e) { err = e; } t.ok("merchant cannot approve a forensic review", err?.status === 403 && S.st().state === "REVIEW_REQUIRED", err?.message);
  await resolveReview(S.env.ctx, o, { decision: "approve", note: "operator verified manually", actor: "ops", via: "admin" }); t.eq("platform operator can decide it", S.st().state, "TRANSFER_CONFIRMED"); }
{ const S = await setup(); const [, j] = await S.up(F.whatsapp(GEN())); t.ok("genuine photo recompressed by a messenger is not a false rejection", j.outcome === "confirmed", j); }
// G) أمور عامة: جودة/حدود/أنواع/مهلة
{ const S = await setup(); const [, j] = await S.up(new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 1, 2, 3, 4])); t.ok("undecodable image → recapture, nothing confirmed", j.outcome === "retry" && S.st().state === "PAYMENT_PENDING", j); }
{ const S = await setup(); let [s] = await S.up(new Uint8Array([1, 2, 3, 4, 5]), "image/jpeg"); t.eq("non-image bytes refused (magic check)", s, 415); [s] = await S.up(GEN(), "application/pdf"); t.eq("wrong content type refused", s, 415); }
{ const S = await setup(); S.text = "xx"; const outs = []; for (let i = 0; i < 4; i++) { const [, j] = await S.up(GEN(10 + i)); outs.push(j.outcome); } t.ok("attempts capped, never confirmed on unreadable text", outs.slice(0, 3).every((x) => x === "retry") && !outs.includes("confirmed"), outs); }
{ const S = await setup(); S.env.advance(25 * 3600); const [s] = await S.up(); t.ok("after the 24h window upload is refused", s >= 400, s); await runJobs(S.env.ctx); t.eq("order EXPIRED", S.st().state, "EXPIRED"); }
{ const env = await makeEnv(), m = await seedMerchant(env), o = await newOrder(env, m); await driveBuyer(env, o.token, { method: "baridimob" }); const [s] = await env.call("POST", `/v1/pay/${o.token}/ccp-proof`, null, { rawBody: GEN(), headers: { "content-type": "image/jpeg" } }); t.ok("CCP proof on a BaridiMob order refused", s >= 400, s); }
{ const env = await makeEnv(), m = await seedMerchant(env); const codes = new Set(); for (let i = 0; i < 12; i++) { const o = await newOrder(env, m); await driveBuyer(env, o.token, { method: "ccp" }); codes.add(st(env, o.id).ccp_code); } t.eq("12 open CCP orders → 12 distinct codes", codes.size, 12); }
t.done();
