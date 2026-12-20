/** تحقق آلي من «حزمة نشر Product Packs» (platform/docs/packs-deploy): نقي بلا شبكة ولا كتابة.
 *  يفحص: (1) ترحيل 0005 إضافي فقط ومحصور في الجداول pk_* (2) ملف التراجع بترتيب يحترم المفاتيح الأجنبية
 *  (3) هدف النشر في سجل البيئات = الإنتاج بالاسم (4) بصمات SHA-256 في MANIFEST (5) بروفة على نسخة DDL من الإنتاج:
 *  لا تغيّر في كائن موجود، idempotent، وتراجع يعيد المخطط مطابقاً بايتاً ببايت.
 *  الاستعمال: node tools/packs-package-verify.mjs   (يخرج بـ1 إن فشل أي فحص). */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { planMigration, splitStatements } from "./migrate-plan.mjs";

export const EXPECT = {
  migration: "0005_product_packs.sql",
  tables: ["pk_studies", "pk_study_versions", "pk_packs", "pk_pack_versions", "pk_purchases", "pk_entitlement_log"],
  indexes: ["ix_pk_studies", "ix_pk_packs", "ix_pk_purchases", "ix_pk_entlog"],
  rollbackOrder: ["pk_entitlement_log", "pk_purchases", "pk_pack_versions", "pk_packs", "pk_study_versions", "pk_studies"],
  worker: "alyssum-platform-api", d1: "alyssum-platform-api", host: "api.alyssumhub.fyi",
  account: "1dffae72b40ca6558da19b84eff8c864", d1Uuid: "f13c16d3-1fe3-47b1-8bb6-0251a13043c8",
};
export const sha256 = (s) => createHash("sha256").update(s).digest("hex");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** بصمة كائنات المخطط (بلا sqlite_* و_cf_*): مرتبة بـ(النوع، الاسم). */
export const fingerprint = (rows) => sha256(JSON.stringify([...rows].sort((a, b) => cmp(a.type, b.type) || cmp(a.name, b.name)).map((r) => [r.type, r.name, r.sql])));
export const objects = (db) => db.prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name").all();
export const stripComments = (sql) => sql.replace(/--[^\n]*/g, "");

/** ما يُمنع في الترحيل بعد حذف التعليقات. الاستثناء الوحيد: عبارة قيد المفتاح الأجنبي «ON DELETE CASCADE» (ليست أمر DELETE). */
const FORBIDDEN = /\b(DROP|ALTER|DELETE|UPDATE|INSERT|REPLACE|PRAGMA|ATTACH|DETACH|VACUUM|TRIGGER|VIEW|TRUNCATE|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|WITH|SELECT)\b/i;
export function scanMigration(text) {
  const body = stripComments(text), fkClauses = (body.match(/ON\s+DELETE\s+CASCADE/gi) || []).length, rest = body.replace(/ON\s+DELETE\s+CASCADE/gi, "");
  const bad = FORBIDDEN.exec(rest);
  return { fkClauses, forbidden: bad ? bad[1].toUpperCase() : null };
}
/** الجداول التي يشير إليها REFERENCES داخل الترحيل. */
export const fkTargets = (text) => [...stripComments(text).matchAll(/REFERENCES\s+([a-z_][a-z0-9_]*)/gi)].map((m) => m[1]);
/** ترتيب التراجع صالح إن لم يُحذف جدول أب قبل ابنه: لكل REFERENCES (ابن→أب) يسبق الابنُ الأبَ. */
export function rollbackOrderOk(migration, order) {
  const parentOf = {}; let cur = null;
  for (const st of splitStatements(migration)) { const t = /^CREATE TABLE IF NOT EXISTS ([a-z_][a-z0-9_]*)/i.exec(st); if (!t) continue; cur = t[1]; parentOf[cur] = [...st.matchAll(/REFERENCES\s+([a-z_][a-z0-9_]*)/gi)].map((m) => m[1]); }
  return Object.entries(parentOf).every(([child, parents]) => parents.every((p) => order.indexOf(child) !== -1 && order.indexOf(p) !== -1 && order.indexOf(child) < order.indexOf(p)));
}
export function planRollback(text) {
  const out = [];
  for (const s of splitStatements(text)) { const m = /^DROP TABLE IF EXISTS ([a-z_][a-z0-9_]*)$/i.exec(s); if (!m) throw new Error("جملة غير مسموحة في ملف التراجع: " + s.slice(0, 60)); out.push(m[1]); }
  return out;
}
export function parseManifest(text) { const m = {}; for (const l of text.split("\n")) { const x = /^([0-9a-f]{64})\s+\*?(\S+)$/.exec(l.trim()); if (x) m[x[2]] = x[1]; } return m; }

/** يشغّل كل الفحوص؛ يعيد [{name, ok, detail}] — لا يرمي. ملفات الحزمة تُمرَّر نصوصاً كي يستعملها الاختبار مع تعديلات سلبية. */
export function verifyPackage(P) {
  const R = []; const add = (name, ok, detail = "") => R.push({ name, ok: !!ok, detail });
  let mp = null;
  try { mp = planMigration(EXPECT.migration, P.migration); } catch (e) { add("الترحيل يُقبل من planMigration (CREATE … IF NOT EXISTS فقط)", false, e.message); }
  if (mp) {
    add("الترحيل يُقبل من planMigration (CREATE … IF NOT EXISTS فقط)", true, mp.statements.length + " جملة");
    add("6 جداول بالأسماء المتوقعة بالضبط", JSON.stringify([...mp.tables].sort()) === JSON.stringify([...EXPECT.tables].sort()), mp.tables.join(","));
    add("4 فهارس بالأسماء المتوقعة بالضبط", JSON.stringify([...mp.indexes].sort()) === JSON.stringify([...EXPECT.indexes].sort()), mp.indexes.join(","));
    add("كل جدول بادئته pk_ (لا وحدة أخرى)", mp.tables.every((t) => t.startsWith("pk_")));
    add("المفاتيح الأجنبية تشير إلى جداول pk_ داخل الترحيل فقط", fkTargets(P.migration).every((t) => EXPECT.tables.includes(t)), fkTargets(P.migration).join(","));
    add("الفهارس على جداول pk_ فقط", [...stripComments(P.migration).matchAll(/INDEX IF NOT EXISTS \S+ ON ([a-z_]+)/gi)].every((m) => EXPECT.tables.includes(m[1])));
  }
  const sc = scanMigration(P.migration);
  add("بلا DROP/ALTER/DELETE/UPDATE/INSERT/PRAGMA/ATTACH/TRIGGER/VIEW/SELECT (بعد حذف التعليقات)", sc.forbidden === null, sc.forbidden ? "وُجد " + sc.forbidden : "");
  add("«DELETE» الوحيدة المسموحة = عبارة ON DELETE CASCADE في قيد مفتاح أجنبي (عددها 3)", sc.fkClauses === 3, String(sc.fkClauses));
  let rb = null;
  try { rb = planRollback(P.rollback); } catch (e) { add("ملف التراجع: DROP TABLE IF EXISTS فقط", false, e.message); }
  if (rb) {
    add("ملف التراجع: DROP TABLE IF EXISTS فقط", true);
    add("التراجع يحذف الجداول الستة نفسها بالضبط", JSON.stringify([...rb].sort()) === JSON.stringify([...EXPECT.tables].sort()), rb.join(","));
    add("ترتيب التراجع = الأبناء قبل الآباء (قيود المفاتيح الأجنبية)", JSON.stringify(rb) === JSON.stringify(EXPECT.rollbackOrder) && rollbackOrderOk(P.migration, rb), rb.join(" → "));
  }
  /* هدف النشر */
  const E = P.registry.environments;
  add("سجل البيئات: production → Worker وD1 والمضيف المتوقعة", E.production?.cf_worker === EXPECT.worker && E.production?.cf_d1 === EXPECT.d1 && E.production?.api_host === EXPECT.host, `${E.production?.cf_worker} / ${E.production?.cf_d1} / ${E.production?.api_host}`);
  add("لا بيئة أخرى تشارك اسم Worker أو D1 الإنتاج", Object.entries(E).every(([k, v]) => k === "production" || (v.cf_worker !== EXPECT.worker && v.cf_d1 !== EXPECT.d1)), Object.keys(E).join(","));
  add("deploy.mjs يستمد الأسماء من السجل (plan.worker/plan.d1) لا من نص ثابت", /NAME = plan\.worker, DB_NAME = plan\.d1/.test(P.deploy) && !P.deploy.includes('"alyssum-platform-api"'));
  add("deploy.mjs: الحساب الافتراضي = حساب الإنتاج المتوقع ولا حساب آخر", [...P.deploy.matchAll(/account: "([0-9a-f]{32})"/g)].map((m) => m[1]).every((a) => a === EXPECT.account));
  add("deploy.mjs: النشر إلى الإنتاج يتطلب --production وALLOW_PRODUCTION_DEPLOY=yes (envguard)", /flags\.production/.test(P.envguard) && /ALLOW_PRODUCTION_DEPLOY/.test(P.envguard));
  add("خطوة migrate لا تنشئ قاعدة ولا تكتب pf_meta ولا تستعمل schema.sql", (() => { const f = (/async function stepMigrate\(\)[\s\S]*?\n}\n/.exec(P.deploy)?.[0] || "").split("\n").filter((l) => !/console\.log/.test(l)).join("\n"); return f && !/cf\("POST"/.test(f) && !/pf_meta/.test(f) && !/SCHEMA_TEXT/.test(f); })());
  add("deploy.mjs migrate يشترط --expect-d1 ويمرّر اسم Worker ووضعاً ذرّياً إلى النواة (لا يعمل بلا حارس الهوية)", /import \{ migrateOnce \} from "\.\/migrate-core\.mjs"/.test(P.deploy) && /opt\("--expect-d1"\)/.test(P.deploy) && /workerName: NAME, atomic: true/.test(P.deploy) && /guard: --expect-d1/.test(P.core) && /ربط D1 في Worker/.test(P.core) && /batch: mp\.statements/.test(P.core));
  /* MANIFEST */
  const man = parseManifest(P.manifest);
  for (const [name, text] of Object.entries(P.files)) add("SHA-256 في MANIFEST يطابق: " + name, man[name] === sha256(text), (man[name] || "غائب").slice(0, 12) + " / " + sha256(text).slice(0, 12));
  /* البروفة على نسخة DDL الإنتاج */
  if (mp && rb) {
    const db = new DatabaseSync(":memory:"); db.exec("PRAGMA foreign_keys = ON"); db.exec(P.baselineDdl);
    const before = objects(db), fp0 = fingerprint(before);
    add("نسخة DDL الإنتاج في الحزمة تطابق بصمة baseline.json (77 جدولاً · 125 كائناً)", fp0 === P.baseline.sha256 && before.length === P.baseline.objects && before.filter((o) => o.type === "table").length === P.baseline.tables, fp0.slice(0, 12));
    add("baseline: لا pk_* ولا pf_meta في الإنتاج الحالي", !before.some((o) => /^pk_/.test(o.name) || o.name === "pf_meta"));
    for (const s of mp.statements) db.exec(s);
    const after = objects(db), added = after.filter((o) => !before.some((b) => b.name === o.name)), changed = before.filter((b) => after.find((a) => a.name === b.name)?.sql !== b.sql);
    add("بعد الترحيل: +10 كائنات (6 جداول + 4 فهارس) كلها pk_/ix_pk_", added.length === 10 && added.every((o) => /^(pk_|ix_pk_)/.test(o.name)), added.length + " مضافة");
    add("بعد الترحيل: لا كائن موجود تغيّر أو حُذف", changed.length === 0 && after.length === before.length + 10);
    add("بعد الترحيل: بصمة الكائنات الموجودة سابقاً لم تتغيّر", fingerprint(after.filter((o) => before.some((b) => b.name === o.name))) === fp0);
    for (const s of mp.statements) db.exec(s);
    add("إعادة تطبيق الترحيل (idempotent) لا تغيّر شيئاً", objects(db).length === after.length && fingerprint(objects(db)) === fingerprint(after));
    add("PRAGMA foreign_key_check فارغ بعد الترحيل", db.prepare("PRAGMA foreign_key_check").all().length === 0);
    /* بيانات حقيقية الشكل ثم تراجع بالترتيب (D1 تفرض المفاتيح الأجنبية) */
    const now = 1;
    db.exec(`INSERT INTO pk_studies (title,created_at,updated_at) VALUES ('s',${now},${now}); INSERT INTO pk_study_versions (study_id,version,title,body,created_at) VALUES (1,1,'s','{}',${now});
      INSERT INTO pk_packs (title,created_at,updated_at) VALUES ('p',${now},${now}); INSERT INTO pk_pack_versions (pack_id,version,title,created_at) VALUES (1,1,'p',${now});
      INSERT INTO pk_purchases (tenant_id,pack_id,version,price,created_at,updated_at) VALUES (7,1,1,100,${now},${now}); INSERT INTO pk_entitlement_log (purchase_id,tenant_id,pack_id,event,created_at) VALUES (1,7,1,'purchased',${now})`);
    let wrong = false; try { db.exec("DROP TABLE pk_packs"); } catch { wrong = true; }
    add("حذف الجدول الأب قبل الأبناء مع بيانات ← مرفوض (لذا الترتيب إلزامي)", wrong);
    let okOrder = true; try { for (const s of splitStatements(P.rollback)) db.exec(s); } catch (e) { okOrder = false; add("تنفيذ ملف التراجع مع بيانات", false, e.message); }
    if (okOrder) add("تنفيذ ملف التراجع مع بيانات في الجداول الستة ينجح", true);
    const back = objects(db);
    add("بعد التراجع: المخطط مطابق بايتاً ببايت لما قبل الترحيل", fingerprint(back) === fp0 && back.length === before.length, fingerprint(back).slice(0, 12));
    db.close();
  }
  return R;
}
/** root = مجلد platform/ كـURL. */
export const load = (root) => {
  const rd = (p) => readFileSync(new URL(p, root), "utf8"), d = "docs/packs-deploy/", a = "api/";
  return {
    migration: rd(a + "migrations/" + EXPECT.migration), rollback: rd(d + "rollback-0005.sql"), manifest: rd(d + "MANIFEST.sha256"), baselineDdl: rd(d + "baseline-prod-ddl.sql"), baseline: JSON.parse(rd(d + "baseline.json")),
    registry: JSON.parse(rd("env/environments.json")), deploy: rd(a + "tools/deploy.mjs"), envguard: rd(a + "src/envguard.js"), core: rd(a + "tools/migrate-core.mjs"),
    files: MANIFEST_FILES.reduce((o, f) => ((o[f] = rd(f)), o), {}),
  };
};
export const MANIFEST_FILES = ["api/migrations/0005_product_packs.sql", "api/tools/migrate-plan.mjs", "docs/packs-deploy/rollback-0005.sql", "docs/packs-deploy/baseline-prod-ddl.sql", "api/tools/packs-fingerprint.mjs", "api/tools/migrate-core.mjs"];
if (import.meta.url === `file://${process.argv[1]}`) {
  const R = verifyPackage(load(new URL("../../", import.meta.url)));
  let bad = 0; for (const r of R) { console.log((r.ok ? "✓ " : "✗ ") + r.name + (r.detail ? "  [" + r.detail + "]" : "")); if (!r.ok) bad++; }
  console.log(`\n${R.length - bad}/${R.length} فحصاً ناجحاً`); process.exit(bad ? 1 : 0);
}
