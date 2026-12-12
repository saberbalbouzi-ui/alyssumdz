/* يستورد مجموعة البيانات الاصطناعية إلى الـWorker عبر POST /admin/import (دفعات ≤100 عبارة، متغيرات مربوطة، ذرّية لكل دفعة، إعادة محاولة آمنة).
   البيئة: BASE_URL (مثلاً http://localhost:8787)، POC_TOKEN، اختيارياً BATCH (افتراضي 50، الحد 100)، CONC (تزامن داخل الجدول الواحد، افتراضي 3)، SCALE، ONLY=orders,visits.
   الجداول تُستورد بالترتيب (الآباء قبل الأبناء) ويُنتظر كل جدول قبل التالي لاحترام المفاتيح الأجنبية. في النهاية يقارن عدّ الصفوف في D1 بالمتوقَّع. */
import { buildDataset, toStatements } from "./gen-dataset.mjs";
const BASE = (process.env.BASE_URL || "").replace(/\/+$/, ""), TOKEN = process.env.POC_TOKEN || "";
if (!BASE || !TOKEN) { console.error("اضبط BASE_URL و POC_TOKEN"); process.exit(2); }
const BATCH = Math.min(100, Math.max(1, Number(process.env.BATCH || 50))), CONC = Math.max(1, Number(process.env.CONC || 3)), ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null, MAXB = 3_000_000;
const H = { authorization: "Bearer " + TOKEN, "content-type": "application/json" };
async function post(path, obj, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(BASE + path, { method: "POST", headers: H, body: JSON.stringify(obj), signal: AbortSignal.timeout(60000) });
      const meta = r.headers.get("x-d1-meta"); const j = await r.json().catch(() => ({}));
      if (r.ok) return { j, meta: meta ? JSON.parse(meta) : null }; last = new Error(`HTTP ${r.status} ${JSON.stringify(j)}`); if (r.status < 500 && r.status !== 429) throw last;
    } catch (e) { last = e; if (/^HTTP 4/.test(String(e.message)) && !/HTTP 429/.test(e.message)) throw e; }
    await new Promise((r) => setTimeout(r, 500 * 2 ** i));
  }
  throw last;
}
function chunks(stmts) {                       // يقسّم بالعدد والحجم التقريبي (stocklog وحده ≈210KB)
  const out = []; let cur = [], bytes = 0;
  for (const s of stmts) { const b = JSON.stringify(s).length; if (cur.length && (cur.length >= BATCH || bytes + b > MAXB)) { out.push(cur); cur = []; bytes = 0; } cur.push(s); bytes += b; }
  if (cur.length) out.push(cur); return out;
}
const ds = buildDataset(); const t0 = Date.now(); const tot = { stmts: 0, rows_read: 0, rows_written: 0, req: 0 }, per = {};
console.log(`استيراد ${ds.total} صفاً (scale=${ds.scale}) إلى ${BASE} — دفعة=${BATCH} تزامن=${CONC}`);
for (const t of ds.tables) {
  if (ONLY && !ONLY.has(t.table)) continue; const parts = chunks(toStatements(t)); let next = 0; const ts = Date.now(); let w = 0;
  await Promise.all(Array.from({ length: Math.min(CONC, parts.length) }, async () => { for (;;) { const i = next++; if (i >= parts.length) return; const { j, meta } = await post("/admin/import", { stmts: parts[i] }); tot.req++; tot.stmts += j.stmts; if (meta) { tot.rows_read += meta.rows_read; tot.rows_written += meta.rows_written; w += meta.rows_written; } } }));
  per[t.table] = { rows: t.rows.length, requests: parts.length, rows_written: w, ms: Date.now() - ts }; console.log(`  ${t.table.padEnd(18)} ${String(t.rows.length).padStart(6)} صفاً  ${String(parts.length).padStart(4)} طلباً  rows_written=${String(w).padStart(6)}  ${((Date.now() - ts) / 1000).toFixed(1)}s`);
}
const secs = (Date.now() - t0) / 1000; console.log(`انتهى الاستيراد: ${tot.stmts} عبارة في ${tot.req} طلباً، rows_written=${tot.rows_written}، ${secs.toFixed(1)}s`);
/* التحقق: عدّ الصفوف في D1 مقابل المتوقَّع */
const r = await fetch(BASE + "/admin/counts", { headers: H }); const c = (await r.json()).counts || {}; let bad = 0;
for (const t of ds.tables) { if (ONLY && !ONLY.has(t.table)) continue; const ok = c[t.table] === t.rows.length; if (!ok) bad++; console.log(`  ${ok ? "OK  " : "FAIL"} ${t.table.padEnd(18)} متوقَّع=${t.rows.length} في D1=${c[t.table]}`); }
if (process.env.IMPORT_OUT) (await import("node:fs")).writeFileSync(process.env.IMPORT_OUT, JSON.stringify({ at: new Date().toISOString(), total_rows: ds.total, ...tot, seconds: secs, per, mismatches: bad }, null, 1));
process.exit(bad ? 1 : 0);
