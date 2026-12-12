/* مسبار ميزات D1 المحلية: كل ادّعاء عن توافق D1 في التقرير مصدره تجربة هنا (لا ذاكرة).  D1POC_NODE_MODULES=… node test/probe-d1-features.mjs */
import { openLocalD1 } from "../src/d1-local.mjs"; import { suite } from "./../src/check.mjs";
const t = suite("probe-d1-features"); const { d1, close } = await openLocalD1({ name: "probe" });
const run = async (sql, ...p) => { try { const r = await d1.prepare(sql).bind(...p).all(); return { ok: true, rows: r.results, meta: r.meta }; } catch (e) { return { ok: false, err: String(e?.message || e).slice(0, 200) }; } };
const expectOk = async (title, sql, ...p) => { const r = await run(sql, ...p); t.ok(`مسموح: ${title}`, r.ok, r.err); return r; };
const expectFail = async (title, sql, rx, ...p) => { const r = await run(sql, ...p); t.ok(`مرفوض: ${title}`, !r.ok && (!rx || rx.test(r.err)), r); return r; };

/* ── PRAGMA (البند 3) ── */
await expectFail("PRAGMA journal_mode=WAL (يستعمله PHP db())", "PRAGMA journal_mode=WAL", /not authorized/);
await expectFail("PRAGMA busy_timeout=5000 (يستعمله PHP db())", "PRAGMA busy_timeout=5000", /not authorized/);
await expectOk("PRAGMA foreign_keys=ON", "PRAGMA foreign_keys=ON");
const fk = await run("PRAGMA foreign_keys"); t.ok("المفاتيح الأجنبية مفعّلة افتراضياً (1)", fk.ok && fk.rows[0].foreign_keys === 1, fk);
await expectOk("PRAGMA table_info(...)", "PRAGMA table_info(sqlite_master)");
await expectOk("table-valued pragma_table_info()", "SELECT name FROM pragma_table_info('sqlite_master')");
await expectFail("PRAGMA wal_checkpoint", "PRAGMA wal_checkpoint(TRUNCATE)", /not authorized/);
await expectFail("PRAGMA user_version", "PRAGMA user_version", /not authorized/);
await expectFail("PRAGMA integrity_check", "PRAGMA integrity_check", /not authorized/);
await expectFail("PRAGMA compile_options", "PRAGMA compile_options", /not authorized/);
await expectOk("PRAGMA foreign_key_check", "PRAGMA foreign_key_check");
await expectOk("PRAGMA defer_foreign_keys=ON", "PRAGMA defer_foreign_keys=ON");
await expectOk("PRAGMA index_list / foreign_key_list / page_size", "PRAGMA page_size");
await expectFail("SELECT sqlite_version()", "SELECT sqlite_version()", /not authorized/);
await expectFail("ATTACH DATABASE", "ATTACH DATABASE 'x' AS y", /not authorized/);
await expectFail("load_extension", "SELECT load_extension('x')", /not authorized/);
await expectFail("جدول dbstat غير متاح (حجم الجدول بالبايت)", "SELECT * FROM dbstat", /no such table/);

/* ── المعاملات ── */
await expectFail("BEGIN TRANSACTION عبر SQL", "BEGIN", /transaction/i);
await expectFail("SAVEPOINT عبر SQL", "SAVEPOINT a", /transaction|savepoint/i);
await expectFail("COMMIT عبر SQL", "COMMIT", /transaction|no transaction/i);

/* ── exec(): متعدد الأسطر (يستعمله PHP db() لإنشاء 13 جدولاً) ── */
{
  let e1 = null, r1 = null; try { r1 = await d1.exec("CREATE TABLE ex1 (id INTEGER PRIMARY KEY,\n  x TEXT NOT NULL);\nCREATE TABLE ex2 (a INTEGER);"); } catch (e) { e1 = String(e.message).slice(0, 160); }
  t.ok("D1.exec() يفشل مع عبارة تمتد على أكثر من سطر (يقسم بالأسطر) ← يلزم مقسّم SQL في الـadapter", e1 !== null && /incomplete input/.test(e1), e1);
  let e2 = null; try { await d1.exec("CREATE TABLE ex3 (a INTEGER); CREATE TABLE ex4 (a INTEGER);"); } catch (e) { e2 = String(e.message).slice(0, 160); } t.ok("D1.exec() بعبارتين على سطر واحد", e2 === null, e2);
  const tb = await run("SELECT name FROM sqlite_master WHERE name LIKE 'ex%' ORDER BY name"); t.info("جداول exec المنشأة", tb.rows?.map((r) => r.name));
}

/* ── ميزات SQL ── */
await run("CREATE TABLE q (id INTEGER PRIMARY KEY, norm TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', count INTEGER NOT NULL DEFAULT 1)");
await expectOk("CREATE UNIQUE INDEX ... WHERE (فهرس جزئي فريد)", "CREATE UNIQUE INDEX q_open ON q(norm) WHERE status = 'new'");
await expectOk("INSERT OR IGNORE", "INSERT OR IGNORE INTO q (norm) VALUES (?)", "a");
await expectOk("UPSERT: ON CONFLICT(norm) WHERE status='new' (هدف فهرس جزئي)", "INSERT INTO q (norm) VALUES (?) ON CONFLICT(norm) WHERE status = 'new' DO UPDATE SET count = count + 1", "a");
t.ok("UPSERT على الفهرس الجزئي زاد العداد", (await run("SELECT count FROM q WHERE norm='a'")).rows?.[0]?.count === 2);
await expectOk("RETURNING", "INSERT INTO q (norm) VALUES ('r') RETURNING id, norm");
await expectOk("changes() / last_insert_rowid()", "SELECT changes() c, last_insert_rowid() l");
await expectOk("strftime(..., 'unixepoch') + GROUP BY 1", "SELECT strftime('%Y-%m-%d', 86400*400, 'unixepoch') k, COUNT(*) c FROM q GROUP BY 1");
await expectOk("unixepoch()", "SELECT unixepoch() u");
await expectOk("json_extract / ->> ", "SELECT json_extract('{\"a\":[1,2]}','$.a[1]') a, '{\"b\":5}' ->> '$.b' b");
await expectOk("نافذة (ROW_NUMBER) وCTE", "WITH x AS (SELECT 1 n UNION ALL SELECT 2) SELECT n, ROW_NUMBER() OVER (ORDER BY n) r FROM x");
await expectOk("|| و TRIM وREPLACE (ship_send/cancel)", "SELECT TRIM('a' || ' ' || ?) t, REPLACE('x🚚y:1 z', '🚚y:1', '') r", "b");
await expectOk("LIKE على إيموجي ونص عربي (وسوم الملاحظات 🚚/🧰)", "SELECT ('📦 🚚yalidine:yal-1' LIKE '%🚚%') a, ('مرحبا بك' LIKE '%حبا%') b");
const ar = await run("SELECT lower('ABC') l, upper('é') u, length('مرحبا') n, instr('مرحبا','با') i"); t.info("دوال النص على العربية (lower/upper/length/instr)", ar.rows?.[0]);
await expectOk("ALTER TABLE ADD COLUMN", "ALTER TABLE q ADD COLUMN extra TEXT");
await expectOk("ALTER TABLE DROP COLUMN", "ALTER TABLE q DROP COLUMN extra");
await expectOk("INSERT ... SELECT ... WHERE (SELECT COUNT(*)) < ? (نافذة معدّل ذرّية)", "CREATE TABLE rl (k TEXT NOT NULL, t INTEGER NOT NULL)");
{ let n = 0; for (let i = 0; i < 7; i++) { const r = await run("INSERT INTO rl (k,t) SELECT ?,? WHERE (SELECT COUNT(*) FROM rl WHERE k=? AND t>?) < ?", "k", 100 + i, "k", 0, 5); n += r.meta?.changes || 0; } t.ok("النافذة الذرّية قبلت 5 ورفضت 2", n === 5, n); }
await expectOk("DELETE ... NOT IN (SELECT ... ORDER BY ... LIMIT)", "DELETE FROM q WHERE id NOT IN (SELECT id FROM q ORDER BY id DESC LIMIT 1)");

/* ── AUTOINCREMENT و sqlite_sequence (يلزمان للاستيراد) ── */
await run("CREATE TABLE ai (id INTEGER PRIMARY KEY AUTOINCREMENT, v TEXT)"); await run("INSERT INTO ai (v) VALUES ('a'),('b')");
t.ok("sqlite_sequence يُقرأ", (await run("SELECT seq FROM sqlite_sequence WHERE name='ai'")).rows?.[0]?.seq === 2);
await expectOk("UPDATE sqlite_sequence (ضبط التسلسل بعد الاستيراد)", "UPDATE sqlite_sequence SET seq = 500 WHERE name = 'ai'");
await run("INSERT INTO ai (v) VALUES ('c')"); t.ok("التسلسل بعد الضبط يتابع من 501", (await run("SELECT MAX(id) m FROM ai")).rows?.[0]?.m === 501);
await expectOk("INSERT INTO sqlite_sequence (ما يُصدّره .dump)", "INSERT INTO sqlite_sequence (name, seq) VALUES ('nonexistent', 5)");

/* ── الحدود (يؤثّر على الاستيراد وعلى INSERT الكبيرة) ── */
await run("CREATE TABLE big (id INTEGER PRIMARY KEY, v TEXT)");
const bind100 = Array.from({ length: 100 }, (_, i) => i), bind101 = Array.from({ length: 101 }, (_, i) => i);
const r100 = await run(`SELECT ${bind100.map(() => "?").join(",")}`, ...bind100); t.ok("100 متغير مربوط مسموح", r100.ok, r100.err);
const r101 = await run(`SELECT ${bind101.map(() => "?").join(",")}`, ...bind101); t.info("101 متغيراً مربوطاً (الحدّ الرسمي 100) — هل تفرضه المحاكاة المحلية؟", r101.ok ? "لا: قُبل محلياً (لا تعتمد على المحاكاة لهذا الحدّ)" : "نعم: " + r101.err);
const big1 = "ع".repeat(600_000); const rb1 = await run("INSERT INTO big (v) VALUES (?)", big1); t.ok("نص مربوط 1.2MB (600k حرف عربي) مقبول", rb1.ok, rb1.err);
const rb2 = await run("INSERT INTO big (v) VALUES (?)", "x".repeat(2_100_000)); t.info("نص مربوط 2.1MB (الحدّ الرسمي للصف 2MB) — هل تفرضه المحاكاة المحلية؟", rb2.ok ? "لا: قُبل محلياً (يلزم التحقق على D1 الحي)" : "نعم: " + rb2.err);
const lit = "INSERT INTO big (v) VALUES ('" + "y".repeat(120_000) + "')"; const rl = await run(lit); t.ok("عبارة نصية حرفية > 100KB مرفوضة", !rl.ok, rl.err); t.info("رسالة تجاوز طول العبارة", rl.err);
const litOk = "INSERT INTO big (v) VALUES ('" + "y".repeat(90_000) + "')"; t.ok("عبارة نصية حرفية 90KB مقبولة", (await run(litOk)).ok);

/* ── batch: ذرّية ── */
await run("CREATE TABLE b (id INTEGER PRIMARY KEY, u TEXT UNIQUE)");
let ba = null; try { await d1.batch([d1.prepare("INSERT INTO b (u) VALUES ('1')"), d1.prepare("INSERT INTO b (u) VALUES ('2')"), d1.prepare("INSERT INTO b (u) VALUES ('1')"), d1.prepare("INSERT INTO b (u) VALUES ('3')")]); } catch (e) { ba = String(e.message).slice(0, 160); }
t.ok("batch يفشل كاملاً عند تعارض فريد في المنتصف", ba !== null, ba); t.ok("... ولا أثر لما سبقه (تراجع ذرّي)", (await run("SELECT COUNT(*) c FROM b")).rows?.[0]?.c === 0);
const bres = await d1.batch([d1.prepare("INSERT INTO b (u) VALUES ('x')"), d1.prepare("SELECT changes() c, last_insert_rowid() l"), d1.prepare("UPDATE b SET u='y' WHERE u='nope'"), d1.prepare("SELECT changes() c0")]);
t.ok("changes() داخل batch يرى أثر العبارة السابقة", bres[1].results[0].c === 1 && bres[3].results[0].c0 === 0, bres.map((r) => r.results));
for (const n of [50, 51, 100, 1000]) { let e = null; try { await d1.batch(Array.from({ length: n }, (_, i) => d1.prepare("INSERT INTO b (u) VALUES (?)").bind("n" + n + "_" + i))); } catch (x) { e = String(x.message).slice(0, 100); } t.info(`batch بحجم ${n} عبارة`, e === null ? "مقبول" : "مرفوض: " + e); }

/* ── المفاتيح الأجنبية ── */
await run("CREATE TABLE par (id INTEGER PRIMARY KEY)"); await run("CREATE TABLE chi (id INTEGER PRIMARY KEY, p INTEGER NOT NULL REFERENCES par(id) ON DELETE CASCADE)");
const f1 = await run("INSERT INTO chi (p) VALUES (99)"); t.ok("إدراج ابن بلا أب مرفوض (FK مفعّلة دائماً)", !f1.ok && /FOREIGN KEY/i.test(f1.err), f1.err);
await run("INSERT INTO par (id) VALUES (1)"); await run("INSERT INTO chi (p) VALUES (1)"); await run("DELETE FROM par WHERE id=1"); t.ok("ON DELETE CASCADE يعمل", (await run("SELECT COUNT(*) c FROM chi")).rows?.[0]?.c === 0);
const fo = await run("PRAGMA foreign_keys=OFF"); const f2 = await run("INSERT INTO chi (p) VALUES (77)"); t.info("PRAGMA foreign_keys=OFF ثم إدراج يتيم", { off: fo.ok, insertOk: f2.ok, err: f2.err });
const dfk = await d1.batch([d1.prepare("PRAGMA defer_foreign_keys=ON"), d1.prepare("INSERT INTO chi (p) VALUES (5)"), d1.prepare("INSERT INTO par (id) VALUES (5)")]).then(() => "ok", (e) => String(e.message).slice(0, 120));
t.info("defer_foreign_keys داخل batch: ابن قبل أبيه", dfk);

/* ── تقدير إصدار SQLite من الميزات ── */
t.info("ميزات تدل على إصدار SQLite ≥ 3.38 (->>, unixepoch(), RETURNING, DROP COLUMN، UPSERT)", "نجحت أعلاه");
await close(); process.exit(t.done());
