#!/usr/bin/env node
/* قياس محرك CCP Forensics. تحذير: الأرقام على الصور الاصطناعية لا تُعمَّم على الصور الحقيقية، ولا تُعدّ دليل جاهزية إنتاجية.
 *   node tools/ccp/bench.mjs --synthetic [--n 6] [--json out.json]     حالات اصطناعية بتصنيف حقيقي مسجّل (نوع التعديل ومكانه)
 *   node tools/ccp/bench.mjs --dataset <دليل> [--json out.json]        صور حقيقية مستوردة بـ import.mjs (يُقاس الرفض الخاطئ للأصلي؛ وللمزوَّر إن وُجد تصنيف مزوّر موثوق)
 * القياس يعزل طبقة الصورة: يفترض قراءة OCR/Vision سليمة ليُظهر أثر الفحص الجنائي وحده. دقة OCR لكل حقل تحتاج OCR_ENDPOINT وحقائق مرجعية (غير مقاسة هنا). */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import * as F from "../../test/_forensic-synth.mjs";
import { analyzeImage, decideForensic, analyzeStructure } from "../../src/ccp/forensics/index.js";
import { compareNames } from "../../src/ccp/forensics/names.js";
import { parseReceipt } from "../../src/ccp/engine.js";
const argv = process.argv.slice(2), has = (k) => argv.includes("--" + k), val = (k, d) => (argv.includes("--" + k) ? argv[argv.indexOf("--" + k) + 1] : d);
const txt = `Reçu de l'opération\nVERSEMENT ESPCES X\nBénéficiare 0012345678/45 MR T\nVERSEMENT 1500,00\nTAXE 30,00\nTOTAL 1530,00\nRéférence 310072 Z001 2026 12 20 1105 00001 1500,00\nDonneur d'ordre KARIM BENALI\nAdresse B-741`;
const E = { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" };
function decideImage(u8) {
  const t0 = performance.now(), r = analyzeImage(u8), p = parseReceipt(txt, E), s = analyzeStructure(txt, p);
  const d = decideForensic({ order: { amount_minor: 150000 }, now: 2e9, sys: { ocr_min_confidence: 0.5, require_visual: true }, policy: "auto", ocr: { text: txt, confidence: 0.9 }, parsed: { ...p, date_at: 1.9e9 }, structure: s, donor: "KARIM BENALI", expectedName: "Karim Benali", codeMatch: { level: "exact" }, cross: { available: true, fields: {}, agree: ["amount", "donor", "ccp_number", "date", "code"], disagree: [] }, img: { error: r.img.error ?? null, flags: [], exif_at: null }, tamper: r.tamper, meta: r.meta, stamp: r.stamp, startAt: 1.8e9, replay: {}, prior: [] });
  return { verdict: d.verdict, reasons: d.reasons, ms: performance.now() - t0, decodable: !r.img.error };
}
const pct = (a, b) => (b ? +(100 * a / b).toFixed(1) : null), p95 = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.95))] : null);
const out = { engine: "ccp-forensics", generated_at: new Date().toISOString(), caveat: "synthetic numbers do not generalize to real photos; not a production-readiness claim" };
const rows = [];
if (has("synthetic")) {
  const n = +val("n", 6), REC = (s) => F.renderReceipt({ seed: s }), cases = [];
  for (let k = 0; k < n; k++) {
    const rec = REC(1 + k), B = rec.boxes, g = F.capture(rec, { seed: 100 + k });
    cases.push(["genuine", "camera", g], ["genuine", "messenger", F.whatsapp(g)], ["genuine", "low_light", F.capture(rec, { seed: 200 + k, noise: 4.5, light: 0.18, quality: 85 })], ["genuine", "low_noise", F.capture(rec, { seed: 300 + k, noise: 0.9 })], ["genuine", "jpeg_q75", F.capture(rec, { seed: 400 + k, quality: 75 })]);
    cases.push(["forged", "copy_paste", F.copyMove(g, { x: 300, y: 150, w: 200, h: 44 }, { x: 300, y: 270, w: 200, h: 44 })], ["forged", "stamp_moved", F.moveStamp(g, B.stamp, -300, 30)], ["forged", "donor_overwritten", F.editField(g, B.donor, "MOHAMED ALI")], ["forged", "amount_overwritten", F.editField(g, B.amount, "9000,00")], ["forged", "amount_overwritten_noise_matched", F.editField(g, B.amount, "9000,00", { noiseMatch: 2.4 })], ["forged", "code_typed_digitally", F.addDigitalCode(g, B.code)], ["forged", "paste_foreign_patch", F.pasteForeign(g, F.capture(rec, { seed: 500 + k, noise: 3.5 }), { x: 280, y: 150, w: 260, h: 50 })], ["forged", "edit_software_exif", F.withExif(g, { software: "Adobe Photoshop 25.0" })], ["forged", "tampered_then_messenger", F.whatsapp(F.editField(g, B.donor, "MOHAMED ALI"))], ["recapture", "screen_photo", F.screenRecapture(g)]);
  }
  for (const [truth, type, jpg] of cases) rows.push({ truth, type, ...decideImage(jpg) });
}
if (has("dataset")) {
  const ds = resolve(val("dataset")), mf = join(ds, "manifest.jsonl"); if (!existsSync(mf)) { console.error("لا يوجد manifest.jsonl"); process.exit(2); }
  for (const l of readFileSync(mf, "utf8").split("\n").filter(Boolean)) { const m = JSON.parse(l), buf = new Uint8Array(readFileSync(join(ds, "work", m.file)));
    const orig = createHash("sha256").update(readFileSync(join(ds, "originals", m.file))).digest("hex"); if (orig !== m.sha256) { console.error(`✗ تغيّر الأصل ${m.id} (البصمة لا تطابق)`); process.exit(3); }
    rows.push({ split: m.split ?? "tune", truth: m.label, type: m.kind === "real" ? "real:" + (m.office ?? "office?") : m.type, real: true, label_confidence: m.label_confidence, id: m.id, ...decideImage(buf) });
    // --derive-tampered: تلاعبات رقمية مسجّلة النوع على نسخ عمل من الصور الحقيقية الأصلية (الموضع تقريبي نسبةً لأبعاد الصورة؛ التصنيف مؤكد لأننا صنعناه)
    if (has("derive-tampered") && m.label === "genuine") { const a = analyzeImage(buf), W = a.img.w, H = a.img.h; if (W) { const R = (x, y, w, h) => ({ x: Math.round(x * W), y: Math.round(y * H), w: Math.round(w * W), h: Math.round(h * H) }), A = R(.18, .40, .34, .07), Bx = R(.18, .62, .34, .07), C = R(.20, .30, .40, .06);
      const D = { "genuine/derived:messenger_recompress": () => F.whatsapp(buf), "forged/derived:copy_paste": () => F.copyMove(buf, A, Bx), "forged/derived:overwrite_text": () => F.editField(buf, C, "9000,00"), "forged/derived:overwrite_noise_matched": () => F.editField(buf, C, "9000,00", { noiseMatch: 2.4 }), "forged/derived:blur_region": () => F.blurRegion(buf, C), "forged/derived:overwrite_then_messenger": () => F.whatsapp(F.editField(buf, C, "9000,00")), "forged/derived:overwrite_then_recompress_q75": () => F.cropShiftRecompress(F.editField(buf, C, "9000,00"), { dx: 0, dy: 0, quality: 75 }) };
      for (const [k, fn] of Object.entries(D)) { try { const [truth, type] = k.split("/"); rows.push({ split: m.split ?? "tune", truth, type, real: true, derived: true, id: m.id, ...decideImage(fn()) }); } catch { /* حالة لا تنطبق على هذه الصورة */ } } } } }
}
/* التقسيم: tune = صور استُعملت لضبط العتبات (القياس عليها داخل العينة ويُبالغ في تقدير الأداء)؛ holdout = صور لم تُستعمل في أي ضبط (القياس المستقل الوحيد). المانفست بلا حقل split يُعدّ tune. */
const splitOnly = val("split"); if (splitOnly) { for (let i = rows.length - 1; i >= 0; i--) if (rows[i].split && rows[i].split !== splitOnly) rows.splice(i, 1); }
const set = (f) => rows.filter(f), G = set((r) => r.truth === "genuine"), Fg = set((r) => r.truth === "forged"), R = set((r) => r.truth === "recapture");
const bad = (r) => r.verdict !== "VERIFIED", REJ = (r) => r.verdict.startsWith("REJECTED_");
out.counts = { total: rows.length, genuine: G.length, forged: Fg.length, recapture_cases: R.length };
out.metrics = {
  forgery_recall_blocked_pct: pct(Fg.filter(bad).length, Fg.length), forgery_recall_rejected_or_review_pct: pct(Fg.filter((r) => REJ(r) || r.verdict === "REVIEW_REQUIRED").length, Fg.length),
  false_acceptance_rate_pct: pct(Fg.filter((r) => !bad(r)).length, Fg.length), false_rejection_rate_pct: pct(G.filter(bad).length, G.length), false_hard_rejection_of_genuine_pct: pct(G.filter(REJ).length, G.length),
  undecided_rate_pct: pct(rows.filter((r) => ["RECAPTURE_REQUIRED", "REVIEW_REQUIRED"].includes(r.verdict)).length, rows.length), recapture_handled_pct: pct(R.filter((r) => r.verdict === "RECAPTURE_REQUIRED").length, R.length),
  latency_ms: { mean: rows.length ? Math.round(rows.reduce((a, r) => a + r.ms, 0) / rows.length) : null, p95: p95(rows.map((r) => r.ms)) && Math.round(p95(rows.map((r) => r.ms))) }, external_cost_per_op: "0 (local analysis; OCR/Vision provider cost not measured)",
  ocr_field_accuracy: "not measured (needs OCR_ENDPOINT + reference field truth)" };
{ const sm = (rs) => { const g = rs.filter((r) => r.truth === "genuine"), f = rs.filter((r) => r.truth === "forged"); return { n: rs.length, genuine: g.length, forged: f.length, false_rejection_rate_pct: pct(g.filter(bad).length, g.length), false_hard_rejection_pct: pct(g.filter(REJ).length, g.length), false_acceptance_rate_pct: pct(f.filter((r) => !bad(r)).length, f.length), undecided_pct: pct(rs.filter((r) => ["RECAPTURE_REQUIRED", "REVIEW_REQUIRED"].includes(r.verdict)).length, rs.length) }; };
  const real = rows.filter((r) => r.real && !r.derived); out.by_split = { tune: sm(real.filter((r) => (r.split ?? "tune") === "tune")), holdout: sm(real.filter((r) => r.split === "holdout")) };
  out.holdout_warning = out.by_split.holdout.n ? null : "لا توجد صور holdout: كل ما قيس مضبوط عليه (داخل العينة) ولا يصلح دليل تعميم"; if (has("dataset") && out.holdout_warning) console.error("تحذير: " + out.holdout_warning); }
const byType = {}; for (const r of rows) { const k = `${r.truth}/${r.type}`; (byType[k] ??= { n: 0, VERIFIED: 0, REJECTED: 0, REVIEW_REQUIRED: 0, RECAPTURE_REQUIRED: 0 }); byType[k].n++; byType[k][REJ(r) ? "REJECTED" : r.verdict]++; }
out.by_type = byType;
// الطرف الثالث: دقة قرار الاسم (فاصل صارم؛ لا تقريب مقبول)
const same = [["KARIM BENALI", "Karim Benali"], ["Karim  BENALI", "karim benali"], ["BENALI KARIM", "Karim Benali"], ["KARIM BENALY", "Karim Benali"], ["KÂRIM BENALI", "Karim Benali"], ["MOHAMED AMINE", "Mohammed Amine"], ["كريم بن علي", "كريم بن علي"], ["ABDELKADER BENALI", "Abd El Kader Benali"]];
const diff = [["OMAR HADDAD", "Karim Benali"], ["KARIM", "Karim Benali"], ["KARIM BENALI EL AMINE", "Karim Benali"], ["KARIM BENAMI", "Karim Benali"], ["KAMEL BENALI", "Karim Benali"], ["SALIM BENALI", "Karim Benali"], ["BENALI", "Karim Benali"], ["KARIM B", "Karim Benali"], ["0MAR HADDAD", "Omar Haddad"], ["FATIMA ZOHRA", "Zohra Fatima Benali"]];
out.third_party = { same_person_accepted_pct: pct(same.filter(([a, b]) => compareNames(b, a).level === "exact").length, same.length), different_person_rejected_pct: pct(diff.filter(([a, b]) => compareNames(b, a).level !== "exact").length, diff.length), n_same: same.length, n_diff: diff.length, note: "small hand-written set; real-world name variety is larger" };
const lines = [`# CCP Forensics — benchmark (${out.generated_at})`, "", `> ${out.caveat}`, "", `Cases: ${out.counts.total} (genuine ${G.length}, forged ${Fg.length}, recapture ${R.length})`, "", "| metric | value |", "|---|---|", ...Object.entries(out.metrics).map(([k, v]) => `| ${k} | ${typeof v === "object" ? JSON.stringify(v) : v} |`), "", "| truth/type | n | VERIFIED | REJECTED | REVIEW | RECAPTURE |", "|---|---|---|---|---|---|", ...Object.entries(byType).map(([k, v]) => `| ${k} | ${v.n} | ${v.VERIFIED} | ${v.REJECTED} | ${v.REVIEW_REQUIRED} | ${v.RECAPTURE_REQUIRED} |`), "", `third party: same-person accepted ${out.third_party.same_person_accepted_pct}% (n=${same.length}), different-person rejected ${out.third_party.different_person_rejected_pct}% (n=${diff.length})`];
console.log(lines.join("\n")); if (val("json")) writeFileSync(val("json"), JSON.stringify(out, null, 2));
