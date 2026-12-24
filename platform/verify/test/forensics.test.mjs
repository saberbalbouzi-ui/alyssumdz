/* طبقات محرك CCP Forensics كلٌّ على حدة: صور اصطناعية فقط (لا صور حقيقية في المستودع). أرقام الأداء على الاصطناعي لا تُعمَّم على الصور الحقيقية. */
import { Tally } from "./_harness.mjs";
import * as F from "./_forensic-synth.mjs";
import { analyzeImage, decideForensic, analyzeStructure, crossCheck } from "../src/ccp/forensics/index.js";
import { decode, hamming } from "../src/ccp/forensics/image.js";
import { parseReceipt, findOrderCode } from "../src/ccp/engine.js";
const t = Tally("forensics"), REC = F.renderReceipt({ seed: 1 }), B = REC.boxes, gen = F.capture(REC, { seed: 2 });
const ids = (r, lvl) => [...r.tamper.signals, ...r.meta.signals].filter((s) => !lvl || lvl.includes(s.level)).map((s) => s.id);
const heavy = (r) => ids(r, ["strong", "moderate"]);

// A) أصناف أصلية: لا إشارة قوية ولا متوسطة (رفض أصلي خطأً = أسوأ من تفويت تزوير صغير)
for (const [n, j] of [["camera", gen], ["messenger recompress", F.whatsapp(gen)], ["low light", F.capture(REC, { seed: 3, noise: 4.5, light: 0.18, quality: 85 })], ["low noise", F.capture(REC, { seed: 4, noise: 0.9 })], ["jpeg q75", F.capture(REC, { seed: 5, quality: 75 })]]) { const r = analyzeImage(j); t.eq(`genuine (${n}) → no strong/moderate signal`, heavy(r), []); }
// B) تلاعبات: تُكشف بقوة أو تحتاج مراجعة
const tam = { "copy-paste of a region": F.copyMove(gen, { x: 300, y: 150, w: 200, h: 44 }, { x: 300, y: 270, w: 200, h: 44 }), "stamp moved": F.moveStamp(gen, B.stamp, -300, 30), "donor overwritten": F.editField(gen, B.donor, "MOHAMED ALI"), "code typed digitally": F.addDigitalCode(gen, B.code) };
for (const [n, j] of Object.entries(tam)) { const r = analyzeImage(j); t.ok(`tamper detected: ${n}`, heavy(r).length > 0, ids(r)); }
{ const r = analyzeImage(F.screenRecapture(gen)); t.ok("screen recapture detected", ids(r).includes("screen_recapture"), ids(r)); }
{ const r = analyzeImage(F.withExif(gen, { software: "Adobe Photoshop 25.0" })); t.ok("editing software in EXIF → moderate signal", r.meta.signals.some((s) => s.id === "edit_software"), ids(r)); }
{ const r = analyzeImage(F.withExif(gen, { make: "Canon" })); t.ok("camera EXIF alone is not a signal", heavy(r).length === 0, ids(r)); }
{ const plain = new Uint8Array(gen), hdr = [0xff, 0xed, 0, 14, ...new TextEncoder().encode("Photoshop 3.0\0"), 0x38, 0x42, 0x49, 0x4d]; const patched = new Uint8Array([0xff, 0xd8, ...hdr, ...plain.subarray(2)]); const r = analyzeImage(patched); t.ok("APP13 'Photoshop 3.0' container (messenger pipelines) is NOT an editing-software signal", !ids(r).includes("edit_software"), ids(r)); }
{ const r = analyzeImage(new Uint8Array([1, 2, 3])); t.ok("garbage bytes → decode error, no crash", !!r.img.error && r.hashes === null); }
// C) بصمات إدراكية: قريبة بعد التصغير/الضغط، بعيدة لوصل مختلف
{ const a = analyzeImage(gen).hashes, b = analyzeImage(F.whatsapp(gen)).hashes, hx = (x) => x.whole.split(":")[1]; t.ok("pHash survives messenger resize+recompress (distance ≤ 6)", hamming(hx(a), hx(b)) <= 6, hamming(hx(a), hx(b)));
  const other = F.capture(F.renderReceipt({ seed: 77, amount: "5700,00", donor: "SOMEONE ELSE", date: "2026 11 03 0911" }), { seed: 6 }), c = analyzeImage(other).hashes; t.ok("hashes exist for whole image and four quadrants", a.whole.startsWith("w:") && a.q.length === 4); t.ok("pHash is deterministic", analyzeImage(gen).hashes.whole === a.whole); }
// D) بنية الوثيقة: اتساق المبالغ بين VERSEMENT/TAXE/TOTAL/Référence
const txt = (o = {}) => `Reçu de l'opération\nVERSEMENT ESPCES X\nBénéficiare 0012345678/45 MR T\nVERSEMENT ${o.v ?? "1500,00"}\nTAXE 30,00\nTOTAL ${o.tot ?? "1530,00"}\nRéférence 310072 Z001 2026 12 20 1105 00001 ${o.r ?? "1500,00"}\nDonneur d'ordre KARIM BENALI\nAdresse B-741`, E = { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" };
{ const p = parseReceipt(txt(), E), s = analyzeStructure(txt(), p); t.ok("consistent slip → template recognised, no inconsistency", s.template && s.inconsistencies.length === 0 && s.donor === "KARIM BENALI", s); }
{ const tx = txt({ v: "5000,00" }), s = analyzeStructure(tx, parseReceipt(tx, E)); t.ok("edited VERSEMENT only → TOTAL/Référence disagree", s.inconsistencies.length >= 1, s.inconsistencies); }
{ const tx = txt({ tot: "9530,00" }), s = analyzeStructure(tx, parseReceipt(tx, E)); t.ok("edited TOTAL only → inconsistency", s.inconsistencies.some((x) => x.kind), s.inconsistencies); }
{ const tx = txt().replace("Z001", "R853"), s = analyzeStructure(tx, parseReceipt(tx, E)); t.ok("a real terminal id like R853 is accepted (not only Z###)", s.checks.find((c) => c.id === "reference_format")?.ok === true); }
{ const tx = txt().replace(/VERSEMENT/g, "RETRAIT"), s = analyzeStructure(tx, parseReceipt(tx, E)); t.eq("withdrawal slip is classified as not a deposit", s.kind, "withdrawal"); }
{ t.eq("'Bénéficiare' (misprint on real slips) still yields the account key", parseReceipt(txt(), E).ccp_key_ok, true); }
// E) قارئان مستقلان: مقارنة حقلاً حقلاً
{ const o = { amount_minor: 150000, donor: "KARIM BENALI", ccp_number: "0012345678", date_at: 1000, op_ref: "A-B", code: "B-741" };
  t.eq("identical readings agree on all fields", crossCheck(o, { fields: { ...o } }).disagree, []);
  t.eq("one-digit amount difference is flagged", crossCheck(o, { fields: { ...o, amount_minor: 160000 } }).disagree, ["amount"]);
  t.eq("different donor is flagged", crossCheck(o, { fields: { ...o, donor: "OMAR HADDAD" } }).disagree, ["donor"]);
  t.eq("no second reader → unavailable (never silently 'agree')", crossCheck(o, null).available, false); }
// F) مصفوفة القرار: كل مخالفة إلزامية تمنع VERIFIED
const base = () => { const p = parseReceipt(txt(), E), s = analyzeStructure(txt(), p); return { order: { amount_minor: 150000 }, now: 2e9, sys: { ocr_min_confidence: 0.5, require_visual: true }, policy: "auto", ocr: { text: txt(), confidence: 0.9 }, parsed: { ...p, date_at: 1.9e9 }, structure: s, donor: "KARIM BENALI", expectedName: "Karim Benali", codeMatch: { level: "exact" }, cross: { available: true, fields: { amount: "agree", donor: "agree", ccp_number: "agree", date: "agree", code: "agree" }, agree: ["amount", "donor", "ccp_number", "date", "code"], disagree: [] }, img: { error: null, flags: [] }, tamper: { signals: [] }, meta: { signals: [] }, stamp: null, startAt: 1.8e9, replay: {}, prior: [] }; };
const V = (m) => { const i = base(); m(i); return decideForensic(i); };
t.eq("all mandatory checks pass → VERIFIED", V(() => {}).verdict, "VERIFIED");
// الدافع = المستفيد (نفس الشخص) مرفوض، ولو اختلفت التهجئة قليلاً (اسم الحساب في البريد غالباً يخالف تهجئة البطاقة)
{ const same = V((i) => { i.holderName = "KARIM BENALI"; }); t.ok("donor == platform account holder → REJECTED_MISMATCH self_deposit", same.verdict === "REJECTED_MISMATCH" && same.reasons.includes("self_deposit"), same.reasons);
  const near = V((i) => { i.donor = i.expectedName = "BALMAZI SALEH"; i.holderName = "BELMAZI SALAH"; }); t.ok("near-identical spelling of the same person (account vs ID spelling) → self_deposit", near.verdict === "REJECTED_MISMATCH" && near.reasons.includes("self_deposit"), [near.verdict, near.reasons]);
  const onReceipt = V((i) => { i.structure = { ...i.structure, benef_name: "MR KARIM BENALI" }; }); t.ok("receipt beneficiary name equals the donor → self_deposit even with no stored holder", onReceipt.verdict === "REJECTED_MISMATCH" && onReceipt.reasons.includes("self_deposit"), [onReceipt.verdict, onReceipt.reasons]);
  t.eq("different holder → unaffected (VERIFIED)", V((i) => { i.holderName = "OMAR HADDAD"; }).verdict, "VERIFIED");
  t.eq("no holder known → check skipped, others still pass", V((i) => { i.holderName = null; }).verdict, "VERIFIED"); }
t.eq("third-party donor + reader agreement → REJECTED_THIRD_PARTY", V((i) => { i.donor = "OMAR HADDAD"; }).verdict, "REJECTED_THIRD_PARTY");
t.eq("near name never accepted (→ recapture)", V((i) => { i.donor = "KARIM BENALIE"; }).verdict === "VERIFIED", false);
t.eq("name of order owner unknown → REVIEW (cannot verify), never VERIFIED", V((i) => { i.expectedName = null; }).verdict, "REVIEW_REQUIRED");
t.eq("amount mismatch + agreement → REJECTED_MISMATCH", V((i) => { i.parsed.amount_minor = 100000; }).verdict, "REJECTED_MISMATCH");
t.eq("amount mismatch, single reader, first time → RECAPTURE (OCR error ≠ final rejection)", V((i) => { i.parsed.amount_minor = 100000; i.cross = { available: false, fields: {}, agree: [], disagree: [] }; i.sys.require_visual = false; }).verdict, "RECAPTURE_REQUIRED");
t.eq("amount mismatch repeated in an independent proof → REJECTED_MISMATCH", V((i) => { i.parsed.amount_minor = 100000; i.cross = { available: false, fields: {}, agree: [], disagree: [] }; i.sys.require_visual = false; i.prior = [{ reasons: ["amount_less"] }]; }).verdict, "REJECTED_MISMATCH");
t.eq("one strong pixel detector → REVIEW_REQUIRED (restricted), not a final rejection", (() => { const d = V((i) => { i.tamper = { signals: [{ id: "copy_move", level: "strong", score: 100 }] }; }); return [d.verdict, d.restricted]; })(), ["REVIEW_REQUIRED", true]);
t.eq("two different strong detectors → REJECTED_TAMPERING", V((i) => { i.tamper = { signals: [{ id: "copy_move", level: "strong", score: 100 }, { id: "noise_clean_region", level: "strong", score: 4 }] }; }).verdict, "REJECTED_TAMPERING");
t.eq("the same detector firing twice is not independent corroboration", V((i) => { i.tamper = { signals: [{ id: "copy_move", level: "strong", score: 100 }, { id: "copy_move", level: "strong", score: 90 }] }; }).verdict, "REVIEW_REQUIRED");
t.eq("deterministic metadata proof (thumbnail mismatch) → REJECTED_TAMPERING", V((i) => { i.meta = { signals: [{ id: "exif_thumbnail_mismatch", level: "strong" }] }; }).verdict, "REJECTED_TAMPERING");
t.eq("one moderate signal → REVIEW_REQUIRED (restricted)", (() => { const d = V((i) => { i.meta = { signals: [{ id: "edit_software", level: "moderate" }] }; }); return [d.verdict, d.restricted]; })(), ["REVIEW_REQUIRED", true]);
t.eq("weak signals alone never block a genuine slip", V((i) => { i.tamper = { signals: Array.from({ length: 30 }, () => ({ id: "ink_too_uniform", level: "weak" })) }; }).verdict, "VERIFIED");
t.eq("exact duplicate → REJECTED_DUPLICATE beats everything", V((i) => { i.replay = { exact: "operation_reference_reused" }; i.tamper = { signals: [{ id: "copy_move", level: "strong" }] }; }).verdict, "REJECTED_DUPLICATE");
t.eq("near image alone → REVIEW (pHash never rejects by itself)", V((i) => { i.replay = { near_only: true }; }).verdict, "REVIEW_REQUIRED");
t.eq("near image + same content → REJECTED_DUPLICATE", V((i) => { i.replay = { content_near: true }; }).verdict, "REJECTED_DUPLICATE");
t.eq("readers disagree on a mandatory field → RECAPTURE_REQUIRED", V((i) => { i.cross = { available: true, fields: { amount: "disagree" }, agree: [], disagree: ["amount"] }; }).verdict, "RECAPTURE_REQUIRED");
t.eq("no second reader and require_visual → REVIEW, never VERIFIED", V((i) => { i.cross = { available: false, fields: {}, agree: [], disagree: [] }; }).verdict, "REVIEW_REQUIRED");
t.eq("low OCR confidence → RECAPTURE_REQUIRED", V((i) => { i.ocr.confidence = 0.1; }).verdict, "RECAPTURE_REQUIRED");
t.eq("code missing → RECAPTURE_REQUIRED", V((i) => { i.codeMatch = { level: "none" }; }).verdict, "RECAPTURE_REQUIRED");
t.eq("receipt older than the order → mismatch / not verified", V((i) => { i.parsed.date_at = 1.7e9; }).verdict === "VERIFIED", false);
t.eq("restricted flag set on every REJECTED_*", V((i) => { i.donor = "OMAR HADDAD"; }).restricted, true);
{ const d = V(() => {}); t.ok("decision exposes auditable checks and reasons", d.checks.length >= 8 && Array.isArray(d.reasons) && d.checks.every((c) => "id" in c && "ok" in c)); }
t.done();
