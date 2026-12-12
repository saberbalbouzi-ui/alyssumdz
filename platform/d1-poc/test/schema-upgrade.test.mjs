/* البند 9 (ج): ترقية المخطط على قاعدة قائمة (ADD COLUMN عند الإقلاع). مقارنة ثلاثية:
   (1) منطق PHP الحقيقي (db()) على قاعدة «قديمة» فيها بيانات  (2) addColumnIfMissing (مكافئ حرفي) فوق D1 المحلي  (3) migrate() بهجرات مسجَّلة فوق D1 المحلي
   المعيار: مخطط/فهارس متطابقة، بيانات القديمة سليمة (مجموع تحقق)، الأعمدة الجديدة NULL، إعادة التشغيل لا تغيّر شيئاً. */
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { openLocalD1 } from "../src/d1-local.mjs"; import { openNodeSqlite } from "../src/d1-shim-nodesqlite.mjs"; import { PdoD1, migrate, addColumnIfMissing } from "../src/pdo-d1.mjs"; import { loadMigrations } from "../src/schema.mjs"; import { schemaFingerprint, diffFingerprints, tableChecksum } from "../src/fingerprint.mjs"; import { suite } from "../src/check.mjs";
const t = suite("schema-upgrade"); const site = process.env.D1POC_PHP_SITE; if (!site) throw new Error("D1POC_PHP_SITE مطلوب (قالب موقع PHP جاهز)");
const mig = loadMigrations(); const base = mig.filter((m) => m.id === "0001_store_base"); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "d1poc-upg-"));
/* قاعدة قديمة: المخطط الأصلي فقط (قبل ALTER) + بيانات */
const oldF = path.join(tmp, "old.sqlite"); const od = openNodeSqlite(oldF); const op = new PdoD1(od); await migrate(op, base);
for (let i = 0; i < 400; i++) await op.query("INSERT INTO orders (id, created_at, name, phone, items_text, items, subtotal, fee, total, extra) VALUES (?,?,?,?,?,?,?,?,?,?)", ["OLD-" + i, 1_700_000_000 + i, "زبون " + i, "0550" + i, "منتج", "[]", 1000 + i, 0, 1000 + i, "{}"]);
await op.query("INSERT INTO promo_codes (code, phone, type, value, min_order, expires, created) VALUES ('OLD1','0550',?,5,0,9999999999,1)", ["pct"]);
await op.query("INSERT INTO admin_kv VALUES ('k','v',1)"); od.close();
t.ok("القاعدة القديمة تفتقر للأعمدة الجديدة (customer_id, ip_hash, ship_raw, ship_at, kind, product)", await (async () => { const d = openNodeSqlite(oldF); const p = new PdoD1(d); const c = [...(await p.tableColumns("orders")), ...(await p.tableColumns("promo_codes"))]; d.close(); return !["customer_id", "ip_hash", "ship_raw", "ship_at", "kind", "product"].some((x) => c.includes(x)); })());
/* (1) PHP الحقيقي */
const php = path.join(tmp, "php-upgraded.sqlite"); const r = spawnSync("bash", [path.join(import.meta.dirname, "../tools/php-upgrade-oracle.sh"), oldF, site, php, String(8770 + Math.floor(Math.random() * 200))], { encoding: "utf8" }); t.ok("ترقية PHP الحقيقية نُفِّذت", r.status === 0 && fs.existsSync(php), r.stderr?.slice(0, 200));
const P = openNodeSqlite(php); t.ok("PHP الحقيقي أضاف فعلاً الأعمدة الجديدة (لا نجاح فارغ)", (await new PdoD1(P).tableColumns("orders")).includes("customer_id") && (await new PdoD1(P).tableColumns("promo_codes")).includes("kind"));
/* (2) addColumnIfMissing (حرفياً كما في db()) على D1 المحلي */
const L = await openLocalD1({ name: "upg" }); const pd = new PdoD1(L.d1);
{ const n = openNodeSqlite(oldF); const rows = (await n.prepare("SELECT * FROM orders").all()).results; const pk = (await n.prepare("SELECT * FROM promo_codes").all()).results; const kv = (await n.prepare("SELECT * FROM admin_kv").all()).results; n.close();
  await pd.exec(base[0].sql);   /* المخطط القديم على D1 */
  for (let i = 0; i < rows.length; i += 20) await pd.batch(rows.slice(i, i + 20).map((x) => ["INSERT INTO orders (id, created_at, name, phone, items_text, items, subtotal, fee, total, extra, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [x.id, x.created_at, x.name, x.phone, x.items_text, x.items, x.subtotal, x.fee, x.total, x.extra, x.status, x.note]]));
  await pd.query("INSERT INTO promo_codes (code, phone, type, value, min_order, expires, created) VALUES (?,?,?,?,?,?,?)", [pk[0].code, pk[0].phone, pk[0].type, pk[0].value, pk[0].min_order, pk[0].expires, pk[0].created]); await pd.query("INSERT INTO admin_kv VALUES (?,?,?)", [kv[0].k, kv[0].v, kv[0].updated]); }
const boot = async () => { /* مكافئ حرفي لكتل db() */
  const ch = []; ch.push(await addColumnIfMissing(pd, "orders", "customer_id", "ALTER TABLE orders ADD COLUMN customer_id INTEGER"));
  if (!(await pd.tableColumns("promo_codes")).includes("kind")) { await pd.exec("ALTER TABLE promo_codes ADD COLUMN kind TEXT; ALTER TABLE promo_codes ADD COLUMN product TEXT; CREATE UNIQUE INDEX IF NOT EXISTS promo_kind_uq ON promo_codes(phone, kind) WHERE kind IS NOT NULL"); ch.push(true); } else ch.push(false);
  if (!(await pd.tableColumns("orders")).includes("ip_hash")) { await pd.exec("ALTER TABLE orders ADD COLUMN ip_hash TEXT; CREATE INDEX IF NOT EXISTS orders_ip ON orders(ip_hash, created_at)"); ch.push(true); } else ch.push(false);
  if (!(await pd.tableColumns("orders")).includes("ship_raw")) { await pd.exec("ALTER TABLE orders ADD COLUMN ship_raw TEXT; ALTER TABLE orders ADD COLUMN ship_at INTEGER"); ch.push(true); } else ch.push(false); return ch; };
const c1 = await boot(); t.ok("addColumnIfMissing (مكافئ db()) طبّق 4 كتل ترقية على D1", c1.every(Boolean), c1);
const c2 = await boot(); t.ok("إعادة التشغيل: لا تغيير (idempotent)", c2.every((x) => !x), c2);
const fpP = await schemaFingerprint(P), fpD = await schemaFingerprint(L.d1);
const tablesStore = Object.keys(fpP).filter((k) => !k.startsWith("sqlite_")); const sub = (fp, keys) => Object.fromEntries(Object.entries(fp).filter(([k]) => keys.includes(k) || true));
const d = diffFingerprints(fpP, Object.fromEntries(Object.entries(fpD).filter(([k]) => k in fpP))); t.ok("مخطط وفهارس D1 بعد الترقية ≡ ما أنتجه PHP الحقيقي (الجداول الـ13)", d.length === 0, d.slice(0, 3));
for (const tb of ["orders", "promo_codes", "admin_kv"]) { const a = await tableChecksum(P, tb), b = await tableChecksum(L.d1, tb); t.ok(`بيانات ${tb} بعد الترقية متطابقة بين PHP وD1 (${a.rows} صفاً)`, a.rows === b.rows && a.sum === b.sum); }
const nul = (await pd.query("SELECT COUNT(*) FROM orders WHERE customer_id IS NULL AND ip_hash IS NULL AND ship_raw IS NULL AND ship_at IS NULL")).fetchColumn(); t.ok("الأعمدة المضافة NULL في الصفوف القديمة (400)", nul === 400, nul);
/* (3) migrate() بهجرات مسجَّلة */
const L2 = await openLocalD1({ name: "upg2" }); const pd2 = new PdoD1(L2.d1); await migrate(pd2, base);
{ const n = openNodeSqlite(oldF); const rows = (await n.prepare("SELECT * FROM orders").all()).results; n.close(); for (let i = 0; i < rows.length; i += 20) await pd2.batch(rows.slice(i, i + 20).map((x) => ["INSERT INTO orders (id, created_at, name, phone, items_text, items, subtotal, fee, total, extra, status, note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [x.id, x.created_at, x.name, x.phone, x.items_text, x.items, x.subtotal, x.fee, x.total, x.extra, x.status, x.note]])); }
const ap = await migrate(pd2, mig); t.ok(`migrate(): طُبِّقت ${ap.length} هجرات (0002..0006) بترتيبها`, ap.join() === mig.slice(1).map((m) => m.id).join(), ap);
t.ok("migrate() مرة ثانية: لا شيء يُطبَّق", (await migrate(pd2, mig)).length === 0);
const d2 = diffFingerprints(Object.fromEntries(Object.entries(fpP)), Object.fromEntries(Object.entries(await schemaFingerprint(L2.d1)).filter(([k]) => k in fpP))); t.ok("مخطط migrate() ≡ PHP الحقيقي", d2.length === 0, d2.slice(0, 3));
/* هجرة فاشلة في المنتصف: لا أثر (الذرّية) */
let ferr = null; try { await migrate(pd2, [{ id: "9999_bad", sql: "ALTER TABLE orders ADD COLUMN zz_tmp TEXT;\nALTER TABLE no_such_table ADD COLUMN x TEXT;" }]); } catch (e) { ferr = e; }
t.ok("هجرة فاشلة منتصفها (جدول غير موجود): استثناء + لا عمود zz_tmp + لا تسجيل", !!ferr && !(await pd2.tableColumns("orders")).includes("zz_tmp") && (await pd2.query("SELECT COUNT(*) FROM _migrations WHERE id='9999_bad'")).fetchColumn() === 0, ferr && ferr.message.slice(0, 80));
/* DROP COLUMN مسموح (SQLite 3.35+)؟ وإعادة تسمية */
const dc = await pd2.query("ALTER TABLE orders ADD COLUMN tmp_c TEXT").then(() => pd2.query("ALTER TABLE orders DROP COLUMN tmp_c")).then(() => "ok", (e) => e.message.slice(0, 80)); t.ok("ADD COLUMN ثم DROP COLUMN يعملان على D1", dc === "ok", dc);
await L.close(); await L2.close(); P.close(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(t.done());
