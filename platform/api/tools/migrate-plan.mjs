/** تخطيط ترحيل منفرد للنشر (خطوة migrate): إضافي فقط، اسم الملف مقيَّد، وكل جملة CREATE TABLE/INDEX IF NOT EXISTS. نقي بلا شبكة. */
import { createHash } from "node:crypto";
export const splitStatements = (sql) => sql.replace(/--[^\n]*/g, "").split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
const TABLE = /^CREATE TABLE IF NOT EXISTS ([a-z_][a-z0-9_]*)\s*\(/i, INDEX = /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS ([a-z_][a-z0-9_]*) ON ([a-z_][a-z0-9_]*)\s*\(/i;
/* مُشغِّل «سجلّ لا يُعدَّل» فقط: BEFORE UPDATE|DELETE على جدول من الترحيل نفسه ويُجهض بـRAISE(ABORT, '…') ولا شيء غير ذلك (يلزم ترحيل SABYOR Verify: pv_fin_log). */
const TRIGGER = /^CREATE TRIGGER IF NOT EXISTS ([a-z_][a-z0-9_]*) BEFORE (?:UPDATE|DELETE) ON ([a-z_][a-z0-9_]*) BEGIN SELECT RAISE\(ABORT, '[a-z_0-9 ]{1,60}'\); END$/i;
export function planMigration(file, text) {
  if (!/^[0-9]{4}_[a-z0-9_]+\.sql$/.test(String(file))) throw new Error("اسم ترحيل غير صالح: " + file);
  const statements = splitStatements(text), tables = [], indexes = [], triggers = [];
  if (!statements.length) throw new Error("ترحيل فارغ");
  for (const s of statements) {
    const t = TABLE.exec(s), i = INDEX.exec(s), g = TRIGGER.exec(s.replace(/\s+/g, " "));
    if (t) tables.push(t[1]); else if (i) indexes.push(i[1]); else if (g) triggers.push(g[1]); else throw new Error("جملة غير مسموحة في ترحيل منفرد (المسموح: CREATE TABLE/INDEX IF NOT EXISTS ومُشغِّل سجلّ-لا-يُعدَّل فقط): " + s.slice(0, 70));
  }
  for (const s of statements) { const i = INDEX.exec(s); if (i && !tables.includes(i[2])) throw new Error("فهرس على جدول خارج الترحيل: " + i[2]); const g = TRIGGER.exec(s.replace(/\s+/g, " ")); if (g && !tables.includes(g[2])) throw new Error("مُشغِّل على جدول خارج الترحيل: " + g[2]); }
  return { file, sha256: createHash("sha256").update(text).digest("hex"), statements, tables, indexes, triggers };
}
