/* نواة الترحيل المنفرد (tools/migrate-core.mjs) + ربط deploy.mjs بها: حارس المعرّف قبل أي كتابة، ذرّية الدفعة، تحقق النطاق.
   عميل Cloudflare هنا وهمي فوق SQLite محلي (محاكاة) — التجربة الحقيقية على D1 اختبارية: tools/migrate-live-test.mjs (يدوية، ليست CI). */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Tally } from "./_harness.mjs";
import { migrateOnce } from "../tools/migrate-core.mjs";
const { ok, done } = Tally();
const TEXT = readFileSync(new URL("../migrations/0005_product_packs.sql", import.meta.url), "utf8"), DEPLOY = readFileSync(new URL("../tools/deploy.mjs", import.meta.url), "utf8");
const BASE = "CREATE TABLE tenants (id INTEGER PRIMARY KEY, name TEXT); CREATE INDEX ix_t ON tenants (name);";
const PROD = "f13c16d3-1fe3-47b1-8bb6-0251a13043c8", OTHER = "11111111-2222-4333-8444-555555555555";
function world({ uuid = PROD, name = "alyssum-platform-api", binding = PROD, mutate = null } = {}) {
  const db = new DatabaseSync(":memory:"); db.exec("PRAGMA foreign_keys = ON"); db.exec(BASE); const log = [];
  const run = (sql) => { const st = db.prepare(sql); return /^\s*(SELECT|PRAGMA)/i.test(sql) ? { results: st.all() } : (st.run(), { results: [] }); };
  const cf = async (method, path, body) => {
    log.push(method + " " + path.replace(/^\/accounts\/[0-9a-f]+/, ""));
    if (method === "GET" && /\/d1\/database\?name=/.test(path)) return [{ name, uuid }];
    if (method === "GET" && /\/d1\/database\/[0-9a-f-]{36}$/.test(path)) return { name, uuid };
    if (method === "GET" && /\/workers\/scripts\/.+\/settings$/.test(path)) return { bindings: [{ type: "d1", name: "DB", id: binding }] };
    if (method === "POST" && /\/query$/.test(path)) {
      if (body.batch) { db.exec("BEGIN"); try { const out = body.batch.map((b) => run(b.sql)); if (mutate) db.exec(mutate); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw new Error(e.message); } }
      try { return [run(body.sql)]; } catch (e) { throw new Error(e.message); }
    }
    throw new Error("unexpected " + method + " " + path);
  };
  return { cf, db, log, writes: () => log.filter((l) => /POST .*\/query/.test(l)).length };
}
const args = (w, over = {}) => ({ cf: w.cf, account: "acc", dbName: "alyssum-platform-api", expectUuid: PROD, file: "0005_product_packs.sql", text: TEXT, ...over });
const objs = (db) => db.prepare("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all().map((x) => x.name);
const rej = async (fn, re) => { try { await fn(); return false; } catch (e) { return re.test(e.message); } };

let w = world(); ok("بلا --expect-d1 ← يُرفض قبل أي اتصال", await rej(() => migrateOnce(args(w, { expectUuid: undefined })), /guard: --expect-d1/) && w.log.length === 0);
w = world(); ok("معرّف بصيغة غير صالحة ← يُرفض قبل أي اتصال", await rej(() => migrateOnce(args(w, { expectUuid: "f13c16d3" })), /guard: --expect-d1/) && w.log.length === 0);
w = world({ uuid: OTHER }); ok("معرّف القاعدة بالاسم ≠ المتوقع ← يُرفض بلا أي استعلام كتابة", await rej(() => migrateOnce(args(w)), /≠ المتوقع/) && w.writes() === 0 && !objs(w.db).includes("pk_packs"));
w = world(); ok("GET بالمعرّف يردّ اسماً مخالفاً ← يُرفض بلا كتابة", await (async () => { const cf = w.cf; w.cf = async (m, p, b) => (m === "GET" && /database\/[0-9a-f-]{36}$/.test(p) ? { name: "other", uuid: PROD } : cf(m, p, b)); return rej(() => migrateOnce(args(w)), /GET للمعرّف/); })() && w.writes() === 0);
w = world({ binding: OTHER }); ok("ربط D1 في Worker يشير لمعرّف آخر ← يُرفض بلا كتابة", await rej(() => migrateOnce(args(w, { workerName: "alyssum-platform-api" })), /ربط D1 في Worker/) && w.writes() === 0);
w = world(); ok("ترحيل بجملة DROP ← يُرفض قبل أي اتصال", await rej(() => migrateOnce(args(w, { text: TEXT + "\nDROP TABLE tenants;" })), /غير مسموحة/) && w.log.length === 0);
w = world(); w.db.exec("CREATE TABLE ix_pk_packs (id INTEGER)"); ok("تعارض نوع الكائن (جدول باسم فهرس مخطَّط) ← يُرفض قبل الكتابة", await rej(() => migrateOnce(args(w)), /موجود بنوع 'table'/) && w.writes() === 1 /* لقطة القراءة فقط */ && !objs(w.db).includes("pk_studies"));

w = world(); const r = await migrateOnce(args(w, { workerName: "alyssum-platform-api" }));
ok("التنفيذ الصحيح: 10 كائنات مضافة وربط Worker محقَّق", r.added.length === 10 && objs(w.db).includes("pk_purchases") && w.log.some((l) => /workers\/scripts\/alyssum-platform-api\/settings/.test(l)));
ok("لم يتغيّر الجدول الموجود (tenants) ولا فهرسه", objs(w.db).includes("tenants") && objs(w.db).includes("ix_t"));
const r2 = await migrateOnce(args(w)); ok("إعادة التنفيذ idempotent: لا إضافة", r2.added.length === 0);
w = world(); await migrateOnce(args(w)); ok("الدفعة الذرّية: استعلام كتابة واحد (batch) لا عشر استعلامات", w.log.filter((l) => /POST .*\/query/.test(l)).length === 3 /* لقطة قبل + دفعة + لقطة بعد */);
w = world(); ok("فشل جملة أخيرة ← الدفعة كلها تُلغى (لا أثر جزئي)", await rej(() => migrateOnce(args(w, { text: TEXT + "\nCREATE INDEX IF NOT EXISTS ix_bad ON pk_packs (nope);" })), /الدفعة ذرّية: لم يُطبَّق شيء/) && objs(w.db).length === 2);
w = world(); ok("الوضع التسلسلي: يفشل بعد 10 جمل ويُبقي الجزئي (لهذا الافتراضي ذرّي)", await rej(() => migrateOnce(args(w, { atomic: false, text: TEXT + "\nCREATE INDEX IF NOT EXISTS ix_bad ON pk_packs (nope);" })), /فشل بعد 10\/11/) && objs(w.db).filter((n) => /pk_/.test(n)).length === 10);
w = world({ mutate: "DROP INDEX ix_t" }); ok("تحقق النطاق: تغيّر/حذف كائن موجود أثناء التنفيذ ← يُكشف ويُبلَّغ بالتراجع", await rej(() => migrateOnce(args(w)), /تحقق النطاق فشل[\s\S]*ix_t/));
w = world({ mutate: "CREATE TABLE intruder (id INTEGER)" }); ok("تحقق النطاق: كائن غير مخطَّط ظهر ← يُكشف", await rej(() => migrateOnce(args(w)), /غير مخطَّطة: \[intruder\]/));
ok("deploy.mjs: يستدعي النواة ويمرّر --expect-d1 واسم الـWorker ووضع ذرّي", /import \{ migrateOnce \} from "\.\/migrate-core\.mjs"/.test(DEPLOY) && /opt\("--expect-d1"\)/.test(DEPLOY) && /workerName: NAME, atomic: true/.test(DEPLOY));
ok("deploy.mjs: الوضع التجريبي لا يتصل (DRY يعود قبل النواة)", /if \(DRY\) \{[\s\S]*?return; \}\n\s*await migrateOnce/.test(DEPLOY));
done();
