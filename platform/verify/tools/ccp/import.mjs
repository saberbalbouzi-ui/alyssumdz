#!/usr/bin/env node
/* استيراد صور مرجعية حقيقية لوصولات CCP إلى مجموعة بيانات خاصة (خارج المستودع).
 *   node tools/ccp/import.mjs <مجلد-أو-ملفات...> --dataset <دليل> --label genuine|forged|unknown --source "<من أين>" [--confidence high|medium|low] [--split holdout|tune] [--office "<رمز المكتب>"] [--note "..."]
 * - لا يعدّل الأصول: تُنسخ إلى originals/ للقراءة فقط (chmod 444) وتُسجَّل بصمة SHA-256 في manifest.jsonl؛ وتُنشأ نسخة عمل في work/.
 * - لا يُسجَّل اسم ولا رقم حساب ولا أي بيانات شخصية في المانفست؛ التسمية بالبصمة.
 * - مصدر التصنيف ودرجة موثوقيته إلزاميان: لا تُصنَّف صورة أصلية لمجرد أنها تبدو مقنعة.
 * - لا تُرسل أي صورة إلى أي خدمة خارجية، ولا تُستعمل في تدريب نموذج خارجي دون إذن صريح. */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, chmodSync, existsSync, readdirSync, statSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, extname } from "node:path";
const argv = process.argv.slice(2), opt = {}, files = [];
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith("--")) opt[argv[i].slice(2)] = argv[++i]; else files.push(argv[i]); }
const need = (k) => { if (!opt[k]) { console.error(`مطلوب --${k}`); process.exit(2); } return opt[k]; };
const ds = resolve(need("dataset")), label = need("label"), source = need("source"), confidence = opt.confidence ?? "medium";
if (!["genuine", "forged", "unknown"].includes(label)) { console.error("--label: genuine|forged|unknown"); process.exit(2); }
const split = opt.split ?? "holdout"; if (!["holdout", "tune"].includes(split)) { console.error("--split: holdout|tune (الافتراضي holdout: لا تُضبط العتبات عليها)"); process.exit(2); }
if (!["high", "medium", "low"].includes(confidence)) { console.error("--confidence: high|medium|low"); process.exit(2); }
if (ds.startsWith(resolve(new URL("../..", import.meta.url).pathname))) { console.error("مجموعة البيانات يجب أن تكون خارج مستودع المشروع (بيانات شخصية)"); process.exit(2); }
for (const d of ["originals", "work"]) mkdirSync(join(ds, d), { recursive: true });
const list = files.flatMap((f) => (statSync(f).isDirectory() ? readdirSync(f).map((x) => join(f, x)) : [f])).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
const mf = join(ds, "manifest.jsonl"), known = new Set(existsSync(mf) ? readFileSync(mf, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).sha256) : []);
let added = 0, skipped = 0;
for (const f of list) {
  const buf = readFileSync(f), sha = createHash("sha256").update(buf).digest("hex"); if (known.has(sha)) { skipped++; continue; }
  const name = sha.slice(0, 16) + extname(f).toLowerCase(), orig = join(ds, "originals", name); copyFileSync(f, orig); chmodSync(orig, 0o444); copyFileSync(f, join(ds, "work", name));
  appendFileSync(mf, JSON.stringify({ id: sha.slice(0, 16), file: name, sha256: sha, bytes: buf.length, label, label_source: source, label_confidence: confidence, split, office: opt.office ?? null, note: opt.note ?? null, kind: "real", added_at: new Date().toISOString() }) + "\n"); known.add(sha); added++;
}
console.log(`أُضيفت ${added} صورة، وتُجوهلت ${skipped} مكررة. الأصول للقراءة فقط في ${join(ds, "originals")}`);
