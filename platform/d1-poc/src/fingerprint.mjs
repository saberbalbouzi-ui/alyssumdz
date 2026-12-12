/* بصمة المخطط وبصمة البيانات — تعمل على أي كائن شبيه بـD1 (D1 المحلي أو node:sqlite) عبر الـadapter. */
import crypto from "node:crypto"; import { PdoD1 } from "./pdo-d1.mjs";
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const q = async (pdo, sql, p = []) => (await pdo.query(sql, p)).fetchAll();

/** بصمة المخطط: لكل جدول الأعمدة (الاسم، النوع، notnull، الافتراضي، pk) + الفهارس (الاسم، فريد، جزئي، الأعمدة) + المفاتيح الأجنبية */
export async function schemaFingerprint(d1) {
  const pdo = new PdoD1(d1); const out = {};
  const tables = (await q(pdo, "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE '_cf_%' ORDER BY name"));
  for (const { name, sql } of tables) {
    const cols = (await q(pdo, `PRAGMA table_info("${name}")`)).map((c) => `${c.name}|${(c.type || "").toUpperCase()}|nn${c.notnull}|d${c.dflt_value ?? ""}|pk${c.pk}`);
    const idx = [];
    for (const i of await q(pdo, `PRAGMA index_list("${name}")`)) { const ic = (await q(pdo, `PRAGMA index_info("${i.name}")`)).map((x) => x.name).join(","); const isql = (await q(pdo, "SELECT sql FROM sqlite_master WHERE type='index' AND name=?", [i.name]))[0]?.sql || ""; idx.push(`${i.origin === "c" ? i.name : "auto(" + ic + ")"}|u${i.unique}|p${i.partial}|${ic}|${/ WHERE (.*)$/i.exec(isql)?.[1] ?? ""}`); }
    const fks = (await q(pdo, `PRAGMA foreign_key_list("${name}")`)).map((f) => `${f.from}->${f.table}.${f.to}|${f.on_delete}`);
    out[name] = { cols, idx: idx.sort(), fks: fks.sort(), autoinc: /AUTOINCREMENT/i.test(sql || "") };
  }
  return out;
}
export function diffFingerprints(a, b) {
  const diffs = []; const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const n of names) { if (!a[n] || !b[n]) { diffs.push(`جدول ${n}: موجود في ${a[n] ? "الأول" : "الثاني"} فقط`); continue; } for (const k of ["cols", "idx", "fks"]) if (JSON.stringify(a[n][k]) !== JSON.stringify(b[n][k])) diffs.push(`${n}.${k}: ${JSON.stringify(a[n][k])} ≠ ${JSON.stringify(b[n][k])}`); if (a[n].autoinc !== b[n].autoinc) diffs.push(`${n}: AUTOINCREMENT مختلف`); }
  return diffs;
}

/* قيمة قانونية لصف: نوع+قيمة (REAL مقابل INTEGER لا يُفرَّق في JS ← يُفحص بإحصاء typeof() منفصلاً) */
const canon = (v) => (v === null ? "N" : typeof v === "number" ? "n:" + String(v) : typeof v === "string" ? "s:" + v : "x:" + String(v));
/** بصمة بيانات جدول: العدد + مجموع تحقق مستقل عن الترتيب (sha256 لكل صف ثم لقائمتها المرتّبة) + إحصاء typeof لكل عمود */
export async function tableChecksum(d1, table, { pageSize = 5000 } = {}) {
  const pdo = new PdoD1(d1); const cols = (await q(pdo, `PRAGMA table_info("${table}")`)).map((c) => c.name);
  const hashes = []; let last = -1, n = 0;
  for (;;) { // تصفّح بـrowid (يعمل بلا OFFSET: مفتاحي)
    const rows = await q(pdo, `SELECT rowid AS __r, ${cols.map((c) => `"${c}"`).join(",")} FROM "${table}" WHERE rowid > ? ORDER BY rowid LIMIT ${pageSize}`, [last]);
    if (!rows.length) break; for (const r of rows) { hashes.push(sha(cols.map((c) => canon(r[c])).join("\u0001"))); last = r.__r; n++; } if (rows.length < pageSize) break;
  }
  hashes.sort();
  const types = {}; for (const c of cols) { const t = await q(pdo, `SELECT typeof("${c}") t, COUNT(*) c FROM "${table}" GROUP BY 1 ORDER BY 1`); types[c] = t.map((x) => `${x.t}:${x.c}`).join(","); }
  return { rows: n, sum: sha(hashes.join("")), types };
}
export async function allUserTables(d1) { const pdo = new PdoD1(d1); return (await q(pdo, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE '_cf_%' ORDER BY name")).map((r) => r.name); }
export async function sequences(d1) { const pdo = new PdoD1(d1); try { return Object.fromEntries((await q(pdo, "SELECT name, seq FROM sqlite_sequence ORDER BY name")).map((r) => [r.name, r.seq])); } catch { return {}; } }
