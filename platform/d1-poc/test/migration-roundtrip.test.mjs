/* البند 8: تصدير SQLite ← استيراد D1 محلي ← تحقق (عدد الصفوف، مجموع تحقق لكل جدول، FK، فهارس، AUTOINCREMENT، العربية وJSON).
   المسار B (متغيرات مربوطة) هو المعتمد في الاختبار؛ المسار A (.dump ثم wrangler d1 execute --file) يُقارَن إن وُجدت حالته: D1POC_ROUTE_A_STATE=<مجلد imp-A/state>.
   يحتاج: D1POC_NODE_MODULES و D1POC_PHP_SITE */
import path from "node:path"; import fs from "node:fs";
import { openLocalD1 } from "../src/d1-local.mjs"; import { openNodeSqlite } from "../src/d1-shim-nodesqlite.mjs"; import { PdoD1, migrate } from "../src/pdo-d1.mjs"; import { loadMigrations } from "../src/schema.mjs";
import { tableChecksum, allUserTables, sequences, schemaFingerprint, diffFingerprints } from "../src/fingerprint.mjs"; import { copyTables } from "../src/copy.mjs"; import { suite } from "../src/check.mjs";
const t = suite("migration-roundtrip"); const site = process.env.D1POC_PHP_SITE; const srcStore = path.join(site, "api/_data/store.db"), srcShip = path.join(site, "api/_data/shipping.sqlite");
const S1 = openNodeSqlite(srcStore), S2 = openNodeSqlite(srcShip); const { d1, close } = await openLocalD1({ name: "roundtrip" }); const pdo = new PdoD1(d1);
await migrate(pdo, loadMigrations());
/* ترتيب النسخ: الآباء أولاً */
const t0 = Date.now(); const r1 = await copyTables(S1, d1, (await allUserTables(S1)));
const shipOrder = ["user_carriers", "shipments", "shipment_events", "carrier_profiles"]; const r2 = await copyTables(S2, d1, shipOrder);
t.info("زمن النسخ المحلي (المسار B)", { seconds: ((Date.now() - t0) / 1000).toFixed(1), tables: Object.keys({ ...r1, ...r2 }).length, rows: Object.values({ ...r1, ...r2 }).reduce((a, x) => a + x.rows, 0) });
let tot = 0, bad = [];
for (const [src, names] of [[S1, Object.keys(r1)], [S2, shipOrder]]) for (const n of names) {
  const a = await tableChecksum(src, n), b = await tableChecksum(d1, n); tot += a.rows;
  const same = a.rows === b.rows && a.sum === b.sum && JSON.stringify(a.types) === JSON.stringify(b.types); if (!same) bad.push({ n, a, b });
  t.info(`جدول ${n}`, { rows: a.rows, d1_rows: b.rows, checksum_equal: a.sum === b.sum, types_equal: JSON.stringify(a.types) === JSON.stringify(b.types) });
}
t.ok(`عدد الصفوف ومجموع التحقق وتوزيع الأنواع (typeof) متطابقة لكل الجداول (${tot} صفاً)`, bad.length === 0, bad.slice(0, 2));
const fk = await pdo.query("PRAGMA foreign_key_check"); t.ok("PRAGMA foreign_key_check بلا مخالفات", fk.fetchAll().length === 0);
t.ok("المخطط/الفهارس بعد الاستيراد ≡ المصدر", diffFingerprints({ ...(await schemaFingerprint(S1)), ...(await schemaFingerprint(S2)) }, await schemaFingerprint(d1)).length === 0);
const sq = await sequences(d1), sq0 = await sequences(S2); t.ok("sqlite_sequence منقول (AUTOINCREMENT) ≡ المصدر", JSON.stringify(sq) === JSON.stringify(sq0), { d1: sq, src: sq0 });
const ins = await pdo.query("INSERT INTO shipments (connection_id,user_id,order_ref,carrier_code,tracking,status,cod_amount,created_at) VALUES (1,1,'NEW-REF','yalidine','trk-new','pending',0,'2026-01-01')"); t.ok("التسلسل التلقائي يتابع بعد الاستيراد (2501)", ins.lastInsertId === sq0.shipments + 1, ins.lastInsertId);
/* العربية وJSON والرموز */
const hz = (await pdo.query("SELECT * FROM orders WHERE id='HAZARD-1'")).fetch(), hs = (await S1.prepare("SELECT * FROM orders WHERE id='HAZARD-1'").all()).results[0];
t.ok("صف المخاطر (اقتباسات '\" وCRLF وإيموجي وتشكيل وشرطة معكوسة) متطابق حرفياً", JSON.stringify(hz) === JSON.stringify(hs));
{ const q = "SELECT COUNT(*) c FROM orders WHERE json_valid(items)=1 AND json_valid(extra)=1", bad = "SELECT id FROM orders WHERE json_valid(items)=0 OR json_valid(extra)=0 ORDER BY id";
  const vd = (await pdo.query(q)).fetchColumn(), vs = (await new PdoD1(S1).query(q)).fetchColumn(), nb = (await pdo.query(bad)).fetchAll().map((r) => r.id);
  t.ok("JSON العربي المخزَّن (items/extra): عدد الصالح في D1 = عدد الصالح في المصدر (الوحيد غير الصالح هو صف المخاطر المتعمَّد HAZARD-1)", vd === vs && JSON.stringify(nb) === '["HAZARD-1"]', { d1: vd, src: vs, invalid: nb }); }
const sk = (await pdo.query("SELECT length(v) l, json_valid(v) j FROM admin_kv WHERE k='stocklog'")).fetch(); t.ok("قيمة admin_kv الكبيرة (≈210KB) نُقلت كاملة وصالحة JSON (المتغير المربوط يتجاوز حدّ 100KB للعبارة)", sk && sk.l > 150000 && sk.j === 1, sk);
t.ok("payload المنسَّق بأسطر متعددة (webhook_log) محفوظ كما هو", (await pdo.query("SELECT payload FROM webhook_log WHERE tracking='yal-PRETTY'")).fetchColumn() === (await S1.prepare("SELECT payload FROM webhook_log WHERE tracking='yal-PRETTY'").all()).results[0].payload);
/* الفهارس تُستعمل فعلاً (EXPLAIN QUERY PLAN) */
for (const [sql, idx] of [["SELECT * FROM orders ORDER BY created_at DESC LIMIT 2000", "orders_created"], ["SELECT COUNT(*) FROM orders WHERE phone = '0550123456' AND created_at > 1", "orders_phone"], ["SELECT * FROM orders WHERE ip_hash = 'x' AND created_at > 1", "orders_ip"]]) {
  const plan = (await pdo.query("EXPLAIN QUERY PLAN " + sql)).fetchAll().map((r) => r.detail).join(" | "); t.ok(`الخطة تستعمل ${idx}`, plan.includes(idx), plan); }
/* المسار A (الرسمي: wrangler d1 execute --file) إن وُجدت حالته */
if (process.env.D1POC_ROUTE_A_STATE && fs.existsSync(process.env.D1POC_ROUTE_A_STATE)) {
  const A = await openLocalD1({ persist: path.dirname(process.env.D1POC_ROUTE_A_STATE), name: "poc", statePath: path.join(process.env.D1POC_ROUTE_A_STATE, "v3") }); /* wrangler CLI يكتب في state/v3 */ const names = await allUserTables(S1); const diff = [];
  for (const n of names.filter((x) => !["_cf_KV"].includes(x))) { const a = await tableChecksum(S1, n).catch(() => null), b = await tableChecksum(A.d1, n).catch((e) => ({ err: String(e.message).slice(0, 80) })); if (!a || a.rows !== b.rows || a.sum !== b.sum) diff.push({ n, src: a?.rows, routeA: b.rows ?? b.err }); }
  t.info("المسار A (.dump + wrangler d1 execute --file) مقابل المصدر: جداول مختلفة", diff); await A.close();
}
await close(); process.exit(t.done());
