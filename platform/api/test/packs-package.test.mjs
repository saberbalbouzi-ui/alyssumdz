/* حزمة نشر Product Packs (platform/docs/packs-deploy): الفحص الآلي ينجح على الحزمة الحالية ويرفض أي انحراف.
   نقي بلا شبكة ولا كتابة: لا يتصل بـCloudflare ولا بقاعدة حقيقية — البروفة على نسخة DDL مسجّلة. */
import { Tally } from "./_harness.mjs";
import { verifyPackage, load, scanMigration, rollbackOrderOk, EXPECT } from "../tools/packs-package-verify.mjs";
const { ok, done } = Tally();
const P = load(new URL("../../", import.meta.url));
const bad = (R) => R.filter((r) => !r.ok).map((r) => r.name);
const R0 = verifyPackage(P);
ok("الحزمة الحالية: كل الفحوص تنجح (" + R0.length + ")", bad(R0).length === 0 && R0.length >= 30);
const withMig = (extra) => ({ ...P, migration: P.migration + "\n" + extra });
ok("ALTER TABLE في الترحيل ← يُرفض", bad(verifyPackage(withMig("ALTER TABLE pk_packs ADD COLUMN x TEXT;"))).length > 0);
ok("DROP TABLE في الترحيل ← يُرفض", bad(verifyPackage(withMig("DROP TABLE pk_packs;"))).length > 0);
ok("DELETE FROM في الترحيل ← يُرفض", scanMigration(P.migration + "\nDELETE FROM pk_packs;").forbidden === "DELETE");
ok("UPDATE في الترحيل ← يُرفض", scanMigration(P.migration + "\nUPDATE pk_packs SET price=1;").forbidden === "UPDATE");
ok("INSERT في الترحيل ← يُرفض", scanMigration(P.migration + "\nINSERT INTO pf_meta VALUES (1);").forbidden === "INSERT");
ok("PRAGMA في الترحيل ← يُرفض", scanMigration(P.migration + "\nPRAGMA foreign_keys=OFF;").forbidden === "PRAGMA");
ok("«ON DELETE CASCADE» وحدها لا تُعدّ DELETE (3 قيود)", scanMigration(P.migration).forbidden === null && scanMigration(P.migration).fkClauses === 3);
ok("جدول من وحدة أخرى (sc_*) ← يُرفض", bad(verifyPackage(withMig("CREATE TABLE IF NOT EXISTS sc_items (id INTEGER PRIMARY KEY);"))).length > 0);
ok("فهرس على جدول موجود في الإنتاج (orders) ← يُرفض", bad(verifyPackage(withMig("CREATE INDEX IF NOT EXISTS ix_x ON orders (id);"))).length > 0);
ok("جدول سابع pk_ إضافي ← يُرفض (العدد ثابت 6)", bad(verifyPackage(withMig("CREATE TABLE IF NOT EXISTS pk_extra (id INTEGER PRIMARY KEY);"))).length > 0);
ok("ترتيب تراجع خاطئ (الأب أولاً) ← يُرفض", !rollbackOrderOk(P.migration, ["pk_studies", "pk_study_versions", "pk_packs", "pk_pack_versions", "pk_purchases", "pk_entitlement_log"]) && bad(verifyPackage({ ...P, rollback: P.rollback.replace("DROP TABLE IF EXISTS pk_entitlement_log;", "").replace("DROP TABLE IF EXISTS pk_studies;", "DROP TABLE IF EXISTS pk_studies;\nDROP TABLE IF EXISTS pk_entitlement_log;") })).length > 0);
ok("تراجع يحذف جدولاً خارج pk_ ← يُرفض", bad(verifyPackage({ ...P, rollback: P.rollback + "DROP TABLE IF EXISTS orders;\n" })).length > 0);
ok("تراجع بجملة DELETE ← يُرفض", bad(verifyPackage({ ...P, rollback: P.rollback + "DELETE FROM pk_packs;\n" })).length > 0);
ok("تعديل بايت واحد في الترحيل ← عدم تطابق MANIFEST", bad(verifyPackage({ ...P, files: { ...P.files, "api/migrations/0005_product_packs.sql": P.files["api/migrations/0005_product_packs.sql"] + " " } })).some((n) => /MANIFEST/.test(n)));
ok("سجل البيئات: Worker الإنتاج بغير الاسم المتوقع ← يُرفض", bad(verifyPackage({ ...P, registry: { environments: { ...P.registry.environments, production: { ...P.registry.environments.production, cf_worker: "other" } } } })).length > 0);
ok("سجل البيئات: بيئة أخرى بنفس D1 الإنتاج ← يُرفض", bad(verifyPackage({ ...P, registry: { environments: { ...P.registry.environments, local: { ...P.registry.environments.local, cf_d1: EXPECT.d1 } } } })).length > 0);
ok("baseline.json بصمة مختلفة ← يُرفض", bad(verifyPackage({ ...P, baseline: { ...P.baseline, sha256: "0".repeat(64) } })).length > 0);
ok("deploy.mjs بحساب Cloudflare آخر ← يُرفض", bad(verifyPackage({ ...P, deploy: P.deploy.replace(EXPECT.account, "0".repeat(32)) })).length > 0);
done();
