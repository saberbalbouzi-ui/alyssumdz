/* المسار B للاستيراد: نسخ صفوف جداول من قاعدة SQLite المصدر إلى D1 بمتغيرات مربوطة (لا حدّ 100KB للعبارة ولا مشكلة اقتباس/إيموجي/أسطر).
   INSERT متعدد الصفوف بحدّ 100 متغير للعبارة (حدّ D1)، وعدة عبارات في batch ذرّي. الترتيب = ترتيب الجداول المعطى (الآباء أولاً: FK مفعّلة دائماً). */
import { PdoD1 } from "./pdo-d1.mjs";
export async function copyTables(srcD1, dstD1, tables, { maxVars = 100, stmtsPerBatch = 60, onTable = () => {} } = {}) {
  const src = new PdoD1(srcD1), dst = new PdoD1(dstD1), report = {};
  for (const t of tables) {
    const cols = (await src.query(`PRAGMA table_info("${t}")`)).fetchAll().map((c) => c.name); const per = Math.max(1, Math.floor(maxVars / cols.length));
    const colList = cols.map((c) => `"${c}"`).join(","); const one = `(${cols.map(() => "?").join(",")})`;
    let last = -1, n = 0, calls = 0;
    for (;;) {
      const rows = (await src.query(`SELECT rowid AS __r, ${colList} FROM "${t}" WHERE rowid > ? ORDER BY rowid LIMIT ${per * stmtsPerBatch}`, [last])).fetchAll(); if (!rows.length) break;
      const stmts = []; for (let i = 0; i < rows.length; i += per) { const part = rows.slice(i, i + per); stmts.push([`INSERT INTO "${t}" (${colList}) VALUES ${part.map(() => one).join(",")}`, part.flatMap((r) => cols.map((c) => r[c]))]); }
      await dst.batch(stmts); calls++; n += rows.length; last = rows[rows.length - 1].__r; if (rows.length < per * stmtsPerBatch) break;
    }
    report[t] = { rows: n, batches: calls }; onTable(t, report[t]);
  }
  /* AUTOINCREMENT: ينقل قيم sqlite_sequence (الإدراج يرفعها تلقائياً إلى max(id)، فنضبطها على قيمة المصدر إن كانت أكبر) */
  const seq = (await src.query("SELECT name, seq FROM sqlite_sequence").then((s) => s.fetchAll()).catch(() => []));
  for (const { name, seq: v } of seq) { const cur = await dst.query("SELECT seq FROM sqlite_sequence WHERE name=?", [name]); const c = cur.fetchColumn(); if (c === false) await dst.exec(`INSERT INTO sqlite_sequence (name, seq) VALUES ('${name}', ${v})`); else if (c < v) await dst.exec(`UPDATE sqlite_sequence SET seq=${v} WHERE name='${name}'`); }
  return report;
}
