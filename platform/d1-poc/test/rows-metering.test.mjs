/* يقيس rows_read / rows_written التي يُبلِّغ عنها D1 المحلي (meta) لعمليات المتجر الأساسية على قاعدة بحجم «نموذجي» (5000 طلب، 150k زيارة).
   هذه هي وحدات الفوترة (rows read/written) ← مدخل نموذج التكلفة. تنبيه: قيمة meta المحلية تتبع قاعدة SQLite نفسها؛ احتسابها الفعلي في D1 الحي لم يُتحقَّق منه. */
import { openLocalD1 } from "../src/d1-local.mjs"; import { PdoD1, migrate } from "../src/pdo-d1.mjs"; import { loadMigrations } from "../src/schema.mjs"; import { suite } from "../src/check.mjs"; import fs from "node:fs";
const t = suite("rows-metering"); const NOW = 1_800_000_000; const { d1, close } = await openLocalD1({ name: "meter" }); const pdo = new PdoD1(d1); await migrate(pdo, loadMigrations());
const ins = "INSERT INTO orders (id, created_at, name, phone, wilaya, commune, dtype, desk, items_text, items, subtotal, fee, total, coupon, discount, extra, customer_id, ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)";
for (let i = 0; i < 5000; i += 25) await pdo.batch(Array.from({ length: 25 }, (_, k) => [ins, ["S-" + (i + k), NOW - (5000 - i - k) * 300, "زبون", "05" + String(50000000 + ((i + k) % 900)), "16", "x", "home", "", "منتج", "[]", 2500, 400, 2900, "", 0, "{}", null, "ip" + ((i + k) % 300)]]));
for (let i = 0; i < 150000; i += 60) await pdo.batch(Array.from({ length: 60 }, (_, k) => ["INSERT INTO visits (page, vid, is_new, created_at) VALUES (?,?,?,?)", ["/", "v" + ((i + k) % 5000), 0, NOW - (150000 - i - k) * 20]]));
await pdo.query("INSERT INTO promo_codes (code, phone, type, value, min_order, expires, created) VALUES ('P','0550000001','pct',5,0,?,?)", [NOW + 9999, NOW]);
const ops = [
  ["hit: INSERT visits (+فهرس created)", "INSERT INTO visits (page, vid, is_new, created_at) VALUES (?,?,?,?)", ["/", "vx", 0, NOW]],
  ["presence heartbeat: UPSERT (492)", "INSERT INTO presence (vid, page, seen_at) VALUES (?, ?, ?) ON CONFLICT(vid) DO UPDATE SET page = excluded.page, seen_at = excluded.seen_at", ["vx", "/", NOW]],
  ["طلب جديد: INSERT orders (3 فهارس)", ins, ["NEW-1", NOW, "زبون", "0550000001", "16", "x", "home", "", "منتج", "[]", 2500, 400, 2900, "", 0, "{}", null, "ip5"]],
  ["طلب: عدّ حسب الهاتف (552، فهرس orders_phone)", "SELECT COUNT(*) FROM orders WHERE phone = ? AND created_at > ?", ["0550000001", NOW - 86400]],
  ["طلب: عدّ حسب IP (541)", "SELECT COUNT(*) FROM orders WHERE ip_hash = ? AND created_at > ?", ["ip5", NOW - 86400]],
  ["استهلاك رمز خصم (566، مفتاح أساسي)", "UPDATE promo_codes SET used_order = ?, used_at = ? WHERE code = ? AND used_order IS NULL AND expires > ? AND phone = ?", ["NEW-1", NOW, "P", NOW, "0550000001"]],
  ["audit_log INSERT (211)", "INSERT INTO audit_log (at, actor, role, action, ref, detail) VALUES (?,?,?,?,?,?)", [NOW, "o", "o", "order.status", "S-1", "{}"]],
  ["تعديل حالة طلب (761)", "UPDATE orders SET status = ? WHERE id = ?", ["confirmee", "S-10"]],
  ["لوحة الإدارة: قائمة الطلبات SELECT * LIMIT 2000 (789)", "SELECT * FROM orders ORDER BY created_at DESC LIMIT 2000", []],
  ["لوحة: صفحة 25 طلباً (مقترح)", "SELECT id, created_at, name, status FROM orders ORDER BY created_at DESC LIMIT 25", []],
  ["تحليلات: GROUP BY page على كل الزيارات (866)", "SELECT page k, COUNT(*) c FROM visits GROUP BY page", []],
  ["تحليلات: strftime GROUP BY آخر 30 يوماً (868)", "SELECT strftime('%Y-%m-%d', created_at, 'unixepoch') k, COUNT(*) c FROM visits WHERE created_at > ? GROUP BY 1", [NOW - 30 * 86400]],
  ["تحليلات: COUNT(*) visits (863)", "SELECT COUNT(*) FROM visits", []],
  ["حذف قديم: DELETE webhook_log NOT IN (767)", "DELETE FROM webhook_log WHERE id NOT IN (SELECT id FROM webhook_log ORDER BY id DESC LIMIT 100)", []],
];
const out = [];
for (const [n, sql, p] of ops) { const s = await pdo.query(sql, p); const m = s.meta || {}; out.push({ op: n, rows_read: m.rows_read ?? null, rows_written: m.rows_written ?? null }); t.info(n, { rows_read: m.rows_read, rows_written: m.rows_written }); }
t.ok("D1 المحلي يُبلغ rows_read/rows_written في meta لكل العمليات", out.every((o) => o.rows_read !== null && o.rows_written !== null));
if (process.env.D1POC_METER_OUT) fs.writeFileSync(process.env.D1POC_METER_OUT, JSON.stringify(out, null, 1));
await close(); process.exit(t.done());
