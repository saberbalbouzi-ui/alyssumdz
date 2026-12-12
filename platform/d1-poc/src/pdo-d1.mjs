/* PdoD1: طبقة Database Adapter فوق D1 تحاكي استعمال PDO في api/index.php (prepare/execute/fetch/fetchAll/fetchColumn/rowCount/lastInsertId/query/exec)
   مع ما لا يمكن محاكاته بالتطابق منصوصاً عليه صراحةً:
     - كل شيء async (D1 عن بُعد) ← لا بد من await في كل استدعاء.
     - لا معاملات تفاعلية (BEGIN…COMMIT مع منطق بينهما): بدلها batch() الذرّي أو أنماط CAS (انظر README/التقرير).
     - PRAGMA journal_mode/busy_timeout/wal_checkpoint محظورة في D1 ← تُتجاهل بصمت في exec()/query() (قائمة PRAGMA_NOOP).
     - lastInsertId() حالة على مستوى الـadapter: أنشئ نسخة جديدة لكل طلب HTTP (رخيص) أو اقرأ stmt.lastInsertId من العبارة نفسها.
   الواجهة تقبل أي كائن «شبيه بـD1» (prepare().bind().all() + batch()) فتعمل بلا تعديل فوق D1 الحقيقي (Worker) وفوق D1 المحلي وفوق shim على node:sqlite. */
import { splitSql } from "./sql-split.mjs";

export class PdoException extends Error {
  constructor(message, { code = "HY000", sqlState = null, cause = null } = {}) { super(message); this.name = "PdoException"; this.code = code; this.sqlState = sqlState; this.cause = cause; }
  get isUnique() { return /UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE|SQLITE_CONSTRAINT_PRIMARYKEY/i.test(this.message); }
  get isForeignKey() { return /FOREIGN KEY constraint failed/i.test(this.message); }
}
/* PRAGMA التي ينفّذها PHP عند الإقلاع وترفضها D1 (جُرِّب: not authorized) ← no-op في الـadapter */
const PRAGMA_NOOP = /^\s*PRAGMA\s+(journal_mode|busy_timeout|wal_checkpoint|synchronous|locking_mode|temp_store|cache_size|user_version|integrity_check|optimize)\b/i;
const PRAGMA_FK = /^\s*PRAGMA\s+foreign_keys\s*=\s*(ON|1|TRUE)\s*$/i;      // مفعّلة دائماً في D1 ← نتجاوزها بلا خطأ
const norm = (v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "number" && !Number.isFinite(v) ? null : v);
const wrap = (e) => (e instanceof PdoException ? e : new PdoException(String(e?.message || e).replace(/^D1_(EXEC_)?ERROR:\s*/, ""), { code: /constraint/i.test(String(e?.message)) ? "23000" : "HY000", cause: e }));

export class PdoStatement {
  constructor(pdo, sql) { this.pdo = pdo; this.sql = sql; this.rows = []; this.cursor = 0; this.changes = 0; this.lastInsertId = 0; this.meta = null; }
  /** كـ PDOStatement::execute(array). يعيد this (لا bool) لتسهيل التسلسل. */
  async execute(params = []) {
    if (PRAGMA_NOOP.test(this.sql) || PRAGMA_FK.test(this.sql)) { this.rows = []; return this; }
    try { const r = await this.pdo.d1.prepare(this.sql).bind(...params.map(norm)).all(); this.rows = r.results ?? []; this.cursor = 0; this.meta = r.meta ?? {}; this.changes = this.meta.changes ?? 0; this.lastInsertId = this.meta.last_row_id ?? 0; this.pdo._last = this.lastInsertId; this.pdo.stats.queries++; this.pdo.stats.rowsRead += this.meta.rows_read ?? 0; this.pdo.stats.rowsWritten += this.meta.rows_written ?? 0; }
    catch (e) { throw wrap(e); }
    return this;
  }
  rowCount() { return this.changes; }                 // PDO: عدد الصفوف المتأثرة بـUPDATE/DELETE/INSERT
  fetch() { return this.cursor < this.rows.length ? this.rows[this.cursor++] : false; }          // FETCH_ASSOC
  fetchNum() { const r = this.fetch(); return r === false ? false : Object.values(r); }
  fetchAll(mode = "assoc") { const r = this.rows.slice(this.cursor); this.cursor = this.rows.length; return mode === "column" ? r.map((x) => Object.values(x)[0]) : mode === "num" ? r.map((x) => Object.values(x)) : r; }
  fetchColumn(i = 0) { const r = this.fetch(); return r === false ? false : Object.values(r)[i]; }
}

export class PdoD1 {
  /** @param d1 كائن D1Database أو شبيهه. @param {{log?:boolean}} opts */
  constructor(d1, opts = {}) { this.d1 = d1; this._last = 0; this.stats = { queries: 0, rowsRead: 0, rowsWritten: 0, batches: 0 }; this.opts = opts; }
  prepare(sql) { return new PdoStatement(this, sql); }
  async query(sql, params = []) { return this.prepare(sql).execute(params); }
  /** كـ PDO::exec: عدة عبارات في نص واحد (حتى متعددة الأسطر) ← تُقسَّم وتُنفَّذ ذرّياً (batch). تُرجع عدد العبارات المنفَّذة. */
  async exec(sql) {
    const list = splitSql(sql).filter((s) => !PRAGMA_NOOP.test(s) && !PRAGMA_FK.test(s)); if (!list.length) return 0;
    await this.batch(list.map((s) => [s, []])); return list.length;
  }
  lastInsertId() { return this._last; }
  /** معاملة ذرّية حقيقية: كل العبارات تُنفَّذ أو لا شيء (D1 batch). items = [[sql, params?], ...] → نتائج [{rows, changes, lastInsertId}] */
  async batch(items) {
    if (!items.length) return [];
    try {
      const out = []; this.stats.batches++;
      const res = await this.d1.batch(items.map(([sql, p = []]) => this.d1.prepare(sql).bind(...p.map(norm))));
      for (const r of res) { const meta = r.meta ?? {}; out.push({ rows: r.results ?? [], changes: meta.changes ?? 0, lastInsertId: meta.last_row_id ?? 0 }); this.stats.queries++; this.stats.rowsRead += meta.rows_read ?? 0; this.stats.rowsWritten += meta.rows_written ?? 0; if (meta.last_row_id) this._last = meta.last_row_id; }
      return out;
    } catch (e) { throw wrap(e); }
  }
  /** بديل «المعاملة التفاعلية»: builder(tx) متزامن يجمع العبارات (لا قراءة بينها) ثم تُنفَّذ ذرّياً. للقراءة-ثم-الكتابة استعمل CAS (انظر casUpdate) */
  async transaction(builder) { const list = []; const tx = { add: (sql, params = []) => (list.push([sql, params]), list.length - 1) }; builder(tx); return this.batch(list); }
  /** UPDATE مشروط (CAS): يُرجع true إن طُبِّق (changes>0) — النمط البديل لـ SELECT…ثم UPDATE داخل معاملة */
  async casUpdate(sql, params) { const s = await this.prepare(sql).execute(params); return s.changes > 0; }
  async tableColumns(table) { return (await this.query(`PRAGMA table_info(${String(table).replace(/[^A-Za-z0-9_]/g, "")})`)).fetchAll().map((r) => r.name); }
}

/* ── الترقية (المكافئ لكتل ALTER TABLE عند الإقلاع في db()): هجرات مسجَّلة بدل فحص PRAGMA table_info في كل طلب ── */
export async function migrate(pdo, migrations) {
  await pdo.exec("CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
  const done = new Set((await pdo.query("SELECT id FROM _migrations")).fetchAll("column")); const applied = [];
  for (const m of migrations) {
    if (done.has(m.id)) continue;
    const stmts = (m.statements ?? splitSql(m.sql)).map((s) => [s, []]);
    stmts.push(["INSERT INTO _migrations (id, applied_at) VALUES (?,?)", [m.id, Math.floor(Date.now() / 1000)]]);
    await pdo.batch(stmts);                             // الهجرة وتسجيلها في معاملة واحدة: فشل منتصفها لا يترك أثراً
    applied.push(m.id);
  }
  return applied;
}
/** المكافئ الحرفي لمنطق db() في PHP: يضيف العمود إن غاب (PRAGMA table_info مسموح في D1). للتحويل الأولي فقط؛ الأفضل migrate(). */
export async function addColumnIfMissing(pdo, table, column, ddl) {
  const cols = await pdo.tableColumns(table); if (cols.includes(column)) return false;
  await pdo.exec(ddl); return true;
}
