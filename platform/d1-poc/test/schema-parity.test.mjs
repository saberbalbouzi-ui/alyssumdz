/* مطابقة المخطط: هجرات D1 المولَّدة من كود PHP ≡ القاعدتان اللتان أقلعتهما حزمة PHP الحقيقية (store.db + shipping.sqlite).
   يحتاج: D1POC_NODE_MODULES و D1POC_PHP_SITE (مجلد موقع أنشأه seed/make-php-store.sh)  */
import path from "node:path"; import { openLocalD1 } from "../src/d1-local.mjs"; import { openNodeSqlite } from "../src/d1-shim-nodesqlite.mjs"; import { PdoD1, migrate } from "../src/pdo-d1.mjs";
import { loadMigrations } from "../src/schema.mjs"; import { schemaFingerprint, diffFingerprints } from "../src/fingerprint.mjs"; import { suite } from "../src/check.mjs";
const t = suite("schema-parity"); const site = process.env.D1POC_PHP_SITE; if (!site) throw new Error("D1POC_PHP_SITE مطلوب");
const phpStore = openNodeSqlite(path.join(site, "api/_data/store.db")), phpShip = openNodeSqlite(path.join(site, "api/_data/shipping.sqlite"));
const fpStore = await schemaFingerprint(phpStore), fpShip = await schemaFingerprint(phpShip);
const { d1, close } = await openLocalD1({ name: "parity" }); const pdo = new PdoD1(d1);
const applied = await migrate(pdo, loadMigrations()); t.ok("طُبِّقت 6 هجرات على D1 المحلي", applied.length === 6, applied);
const fpD1 = await schemaFingerprint(d1);
const expected = { ...fpStore, ...fpShip };
const diffs = diffFingerprints(expected, fpD1); t.ok(`مخطط D1 بعد الهجرات ≡ مخطط حزمة PHP الحقيقية (${Object.keys(expected).length} جدولاً)`, diffs.length === 0, diffs);
t.info("الجداول", Object.keys(fpD1));
t.ok("إعادة تطبيق الهجرات idempotent (لا شيء جديد)", (await migrate(pdo, loadMigrations())).length === 0);
// نفس الهجرات على محرك SQLite الأصلي
const ref = openNodeSqlite(); const pr = new PdoD1(ref); await migrate(pr, loadMigrations()); const d2 = diffFingerprints(fpD1, await schemaFingerprint(ref));
t.ok("مخطط D1 ≡ مخطط node:sqlite بعد نفس الهجرات", d2.length === 0, d2);
// الفهرس الجزئي الفريد ما زال يعمل
await pdo.exec("INSERT INTO promo_codes (code,phone,type,expires,created,kind) VALUES ('A','0550','percent',1,1,'reg')");
let dup = null; try { await pdo.exec("INSERT INTO promo_codes (code,phone,type,expires,created,kind) VALUES ('B','0550','percent',1,1,'reg')"); } catch (e) { dup = e; } t.ok("promo_kind_uq (فريد جزئي) يمنع هدية ثانية من نفس النوع", dup?.isUnique === true, dup?.message);
await pdo.exec("INSERT INTO promo_codes (code,phone,type,expires,created) VALUES ('C','0550','percent',1,1); INSERT INTO promo_codes (code,phone,type,expires,created) VALUES ('D','0550','percent',1,1)"); t.ok("... وكودان بلا kind (NULL) لنفس الهاتف مسموحان", true);
await close(); process.exit(t.done());
