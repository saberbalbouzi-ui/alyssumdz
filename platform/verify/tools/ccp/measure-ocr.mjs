#!/usr/bin/env node
/* دقة القراءة لكل حقل على صور حقيقية: يشغّل قارئي Tesseract (المسار A وB) ويقارن بحقائق <dataset>/truth.json (خاصة، خارج المستودع).
 *   node tools/ccp/measure-ocr.mjs --dataset <دليل>
 * truth.json: { "<file>": { kind:"deposit|withdrawal", amount_minor, donor|null, op_ref|null, ccp_number|null } }  — الحقل null = غير معروف/غير موجود فلا يُقاس.
 * تُطبع نسب فقط (لا أسماء ولا أرقام). */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { parseReceipt } from "../../src/ccp/engine.js";
import { analyzeStructure } from "../../src/ccp/forensics/index.js";
import { compareNames } from "../../src/ccp/forensics/names.js";
const argv = process.argv.slice(2), ds = resolve(argv[argv.indexOf("--dataset") + 1]), truth = JSON.parse(readFileSync(join(ds, "truth.json"), "utf8"));
const read = (file, mode) => JSON.parse(execFileSync("python3", [new URL("./reader/read.py", import.meta.url).pathname, join(ds, "work", file), mode], { encoding: "utf8", timeout: 240000 }));
const extract = (text, t) => { const p = parseReceipt(text, { amount_minor: null, ccp_number: t.ccp_number ?? "00000000", ccp_key: "89" }), s = analyzeStructure(text, p); return { amount_minor: p.amount_minor, donor: s.donor, op_ref: p.op_ref, ccp_number: p.ccp_number_found ? t.ccp_number : null, kind: s.kind, template: s.template }; };
const F = ["amount_minor", "donor", "op_ref", "ccp_number"], eq = { amount_minor: (a, b) => a === b, donor: (a, b) => !!a && compareNames(b, a).level === "exact", op_ref: (a, b) => a === b, ccp_number: (a, b) => a === b };
const acc = { R: {}, A: {}, B: {}, both: {} }; for (const m of ["R", "A", "B", "both"]) for (const f of F) acc[m][f] = { n: 0, ok: 0, agreeN: 0, agreeOk: 0 };
const kindOk = { R: 0, A: 0, B: 0, n: 0 }, conf = { R: [], A: [], B: [] }, ms = [], rot = [];
for (const [file, t] of Object.entries(truth)) {
  const R = {}; for (const m of ["R", "A", "B"]) { const r = read(file, m); R[m] = { ...extract(r.text, t), conf: r.confidence }; conf[m].push(r.confidence); ms.push(r.ms); if (m === "R") rot.push(r.rotation); }
  kindOk.n++; for (const m of ["R", "A", "B"]) if (R[m].kind === t.kind) kindOk[m]++;
  if (t.kind !== "deposit") continue;
  for (const f of F) { if (t[f] == null) continue; for (const m of ["R", "A", "B"]) { acc[m][f].n++; if (eq[f](R[m][f], t[f])) acc[m][f].ok++; }
    // اتفاق القارئين: عندما يتفقان على قيمة غير فارغة، هل هي صحيحة؟ (هذا ما يحتاجه VERIFIED)
    acc.both[f].n++; const a = R.R[f], b = R.A[f]; /* القارئان المستقلان: PaddleOCR (R) مقابل Tesseract (A) */ if (a != null && b != null && (f === "donor" ? compareNames(a, b).level === "exact" : a === b)) { acc.both[f].agreeN++; if (eq[f](a, t[f])) acc.both[f].agreeOk++; } }
}
const pct = (a, b) => (b ? Math.round(100 * a / b) + "%" : "n/a");
console.log("| field | R (PaddleOCR) | A (Tesseract) | B (Tesseract-binarised) | R+A agree: coverage | R+A agree: correct |\n|---|---|---|---|---|---|");
for (const f of F) console.log(`| ${f} | ${pct(acc.R[f].ok, acc.R[f].n)} (${acc.R[f].ok}/${acc.R[f].n}) | ${pct(acc.A[f].ok, acc.A[f].n)} (${acc.A[f].ok}/${acc.A[f].n}) | ${pct(acc.B[f].ok, acc.B[f].n)} (${acc.B[f].ok}/${acc.B[f].n}) | ${pct(acc.both[f].agreeN, acc.both[f].n)} | ${pct(acc.both[f].agreeOk, acc.both[f].agreeN)} |`);
console.log(`slip type recognised: R ${pct(kindOk.R, kindOk.n)}, A ${pct(kindOk.A, kindOk.n)}; mean confidence R ${(conf.R.reduce((a, b) => a + b, 0) / conf.R.length).toFixed(2)} A ${(conf.A.reduce((a, b) => a + b, 0) / conf.A.length).toFixed(2)}; mean ${Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)} ms/read; orientations used: ${[...new Set(rot)].join(",")}`);
