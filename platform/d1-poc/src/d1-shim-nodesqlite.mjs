/* محرك مرجعي: كائن «شبيه بـD1» فوق node:sqlite (SQLite أصلي) — نفس واجهة D1 (prepare().bind().all()/run()/first() + batch() ذرّي + exec()).
   الغرض: تشغيل كود الـadapter نفسه على محرك SQLite الأصلي ومقارنة نتائجه بـD1 المحلي (الفروق = فروق المحرك لا فروق الـadapter).
   تنبيه: لا يفرض قيود D1 (PRAGMA المحظورة، حدّ 100 متغير...) ← تلك تُختبر على D1 المحلي. */
import { DatabaseSync } from "node:sqlite";
const returnsRows = (sql) => /^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(sql) || /\bRETURNING\b/i.test(sql);
export function openNodeSqlite(file = ":memory:") {
  const db = new DatabaseSync(file); db.exec("PRAGMA foreign_keys = ON");
  const meta = (r) => ({ changes: Number(r?.changes ?? 0), last_row_id: Number(r?.lastInsertRowid ?? 0), rows_read: 0, rows_written: 0 });
  const exec1 = (sql, p) => { const st = db.prepare(sql); if (returnsRows(sql)) { const rows = st.all(...p); return { results: rows.map((r) => ({ ...r })), meta: { changes: 0, last_row_id: 0 } }; } const r = st.run(...p); return { results: [], meta: meta(r) }; };
  const stmt = (sql, p = []) => ({ sql, params: p, bind: (...a) => stmt(sql, a), all: async () => exec1(sql, p), run: async () => exec1(sql, p), first: async () => exec1(sql, p).results[0] ?? null });
  return {
    raw: db, prepare: (sql) => stmt(sql), async exec(sql) { db.exec(sql); return { count: 1 }; },
    async batch(list) {
      db.exec("BEGIN"); try { const out = []; for (const s of list) out.push(exec1(s.sql, s.params)); db.exec("COMMIT"); return out; } catch (e) { try { db.exec("ROLLBACK"); } catch { } throw e; }
    },
    close: () => db.close(),
  };
}
