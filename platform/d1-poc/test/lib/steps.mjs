/* تشغيل «خطوات SQL» على ثلاثة محركات: D1 المحلي (عبر الـadapter)، node:sqlite (عبر الـadapter)، وPHP PDO الأصلي (oracle.php) ثم تطبيع النتائج للمقارنة. */
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { PdoD1 } from "../../src/pdo-d1.mjs"; import { openNodeSqlite } from "../../src/d1-shim-nodesqlite.mjs"; import { migrate } from "../../src/pdo-d1.mjs"; import { loadMigrations } from "../../src/schema.mjs";
const CATALOG = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../inventory/sql-catalog.json"), "utf8")).statements;
/** يجلب نص SQL الحرفي كما استخرجه sql-extract من ملف PHP (file يُطابَق بنهاية المسار) — لا نص مكتوب باليد */
export function at(fileSuffix, line, nth = 0) {
  const m = CATALOG.filter((s) => s.file.endsWith(fileSuffix) && s.line === line); const s = m[nth]; if (!s) throw new Error(`لا عبارة عند ${fileSuffix}:${line}#${nth}`);
  return { sql: s.sql, kind: s.kind, nparams: s.params, ref: `${fileSuffix.replace(/^.*\//, "")}:${line}${nth ? "#" + nth : ""}` };
}
export const IDX = "api/index.php";
/** خطوة: step(ref, params, {mode}) ← الـSQL من الكتالوج مع فحص عدد المتغيرات؛ derived(prefixRef, sql) لعبارة ديناميكية تبدأ بنص ثابت من الكتالوج */
export function step(ref, params = [], opts = {}) { const a = ref.sql ? ref : at(...ref); if (a.kind === "static" && a.nparams !== params.length) throw new Error(`${a.ref}: ${a.nparams} متغيراً مطلوباً و${params.length} مُعطى`); return { ref: a.ref, sql: a.sql, params, mode: opts.mode || (/^\s*(SELECT|PRAGMA|WITH)/i.test(a.sql) ? "all" : "run"), expectError: opts.expectError || null, skipChanges: !!opts.skipChanges }; }
export function derived(ref, sql, params = [], opts = {}) {
  const a = at(...ref); const staticPrefix = a.sql.split("‹")[0].trim().slice(0, 40); if (!sql.replace(/\s+/g, " ").startsWith(staticPrefix.replace(/\s+/g, " "))) throw new Error(`${a.ref}: العبارة المشتقة لا تبدأ بنص الكتالوج`);
  return { ref: a.ref + "*", sql: sql.replace(/\s+/g, " ").trim(), params, mode: /^\s*(SELECT|PRAGMA|WITH)/i.test(sql) ? "all" : "run", expectError: opts.expectError || null };
}
const num = (v) => (typeof v === "number" ? Number(v) : v);
const normRow = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, num(v)]));
export function normalize(step, r) {
  if (r.ok === false) return { ok: false, unique: !!r.unique, fk: !!r.fk };
  const o = { ok: true, rawChanges: r.changes, rows: (r.rows || []).map(normRow) }; if (step.mode === "run") { if (!step.skipChanges && /^\s*(INSERT|UPDATE|DELETE|REPLACE)/i.test(step.sql)) o.changes = r.changes; if (/^\s*INSERT/i.test(step.sql)) o.last = r.last; } return o;
}
/** على الـadapter (D1 أو node:sqlite) */
export async function runOnPdo(pdo, steps) {
  const out = [];
  for (const s of steps) {
    try { const st = await pdo.query(s.sql, s.params); out.push(normalize(s, { ok: true, rows: s.mode === "all" ? st.fetchAll() : [], changes: st.changes, last: st.lastInsertId })); }
    catch (e) { out.push(normalize(s, { ok: false, unique: e.isUnique, fk: e.isForeignKey })); }
  }
  return out;
}
/** على PHP PDO الأصلي: يبني ملف sqlite بنفس الهجرات (عبر node:sqlite) ثم يشغّل oracle.php */
export async function runOnPhp(steps, { dbFile = null, init = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "d1poc-php-")); const f = dbFile || path.join(dir, "o.sqlite");
  if (init) { const d = openNodeSqlite(f); await migrate(new PdoD1(d), loadMigrations()); d.close(); }
  fs.writeFileSync(path.join(dir, "steps.json"), JSON.stringify(steps.map((s) => ({ sql: s.sql, params: s.params, mode: s.mode }))));
  const r = spawnSync("php", [path.join(import.meta.dirname, "oracle.php"), f, path.join(dir, "steps.json")], { encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error("oracle.php: " + r.stderr.slice(0, 400));
  fs.rmSync(dir, { recursive: true, force: true }); return JSON.parse(r.stdout).map((x, i) => normalize(steps[i], x));
}
const strip = (x) => JSON.stringify(x, (k, v) => (k === "rawChanges" ? undefined : v));
export const same = (a, b) => strip(a) === strip(b);
/** تفريغ كل الجداول بين السيناريوهات (D1 المحلي لا يدعم حذف الملف) + تصفير sqlite_sequence */
export async function resetAll(pdo) {
  const names = (await pdo.query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE '_cf_%'")).fetchAll("column");
  await pdo.batch([...names.filter((n) => n !== "user_carriers").map((n) => [`DELETE FROM ${n}`]), ["DELETE FROM user_carriers"], ["DELETE FROM sqlite_sequence"]]);
}
/** يشغّل السيناريو على المحركات الثلاثة ويقارن خطوة بخطوة: يعيد {diffs:[{i,ref,a,b}], results} */
export async function compareEngines(t, title, steps, engines) {
  const res = {}; for (const [name, run] of Object.entries(engines)) res[name] = await run(steps);
  const names = Object.keys(res), base = res[names[0]], diffs = [];
  steps.forEach((s, i) => { for (const n of names.slice(1)) if (!same(base[i], res[n][i])) diffs.push({ i, ref: s.ref, engines: `${names[0]} vs ${n}`, a: JSON.stringify(base[i]).slice(0, 200), b: JSON.stringify(res[n][i]).slice(0, 200) }); });
  const expectFail = steps.filter((s, i) => s.expectError && !(base[i].ok === false)).map((s) => s.ref);
  t.ok(`${title}: ${steps.length} خطوة، نتائج متطابقة على ${names.join(" / ")}`, diffs.length === 0, diffs.slice(0, 3));
  return { res, diffs, expectFail };
}
