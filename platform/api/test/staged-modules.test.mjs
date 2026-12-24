/* وحدات مرحلية (src/staged.js) + ترحيل منفرد (tools/migrate-plan.mjs) + اختبار التراجع بعد عزل النطاق.
   «قاعدة قديمة» = schema.sql بعد حذف جداول الوحدات المرحلية وbeta وpf_meta، أي ما يماثل D1 الإنتاج الحالية (77 جدولاً، مقاسة بقراءة sqlite_master). */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
import { STAGED, readyStaged } from "../src/staged.js";
import { planMigration } from "../tools/migrate-plan.mjs";
import { Tally } from "./_harness.mjs";
const { ok, done } = Tally();
const SCHEMA = readFileSync(new URL("../schema.sql", import.meta.url), "utf8"), M5 = readFileSync(new URL("../migrations/0005_product_packs.sql", import.meta.url), "utf8");
const tables = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((x) => x.name);
const DROP_ORDER = ["pv_fin_log", "pv_entitlements", "pv_events", "pv_orders", "pv_catalog", "pv_links", "pk_entitlement_log", "pk_purchases", "pk_pack_versions", "pk_packs", "pk_study_versions", "pk_studies", "lr_pending", "lr_conv", "sc_saved", "sc_activity", "sc_items", "sc_market", "sc_runs", "sc_cfg", "sc_alerts",
  "sd_aff_items", "sd_aff_clicks", "sd_aff_conversions", "sd_suppliers", "sd_sup_offers", "sd_sup_leads", "sd_sup_commissions", "beta_invites", "beta_feedback", "beta_usage", "pf_meta"];
const legacy = (db) => { db.exec(SCHEMA); for (const t of DROP_ORDER) db.exec("DROP TABLE IF EXISTS " + t); };
function mkD1(prep) {
  const db = new DatabaseSync(":memory:"); db.exec("PRAGMA foreign_keys = ON"); prep(db); const nz = (a) => a.map((v) => (v === undefined ? null : v));
  const d1 = { prepare: (sql) => ({ bind: (...a) => ({ __sql: sql, __a: a, first: async () => db.prepare(sql).get(...nz(a)) ?? null, all: async () => ({ results: db.prepare(sql).all(...nz(a)) }), run: async () => { const r = db.prepare(sql).run(...nz(a)); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; } }) }),
    batch: async (stmts) => { db.exec("BEGIN"); try { const out = []; for (const s of stmts) { const r = db.prepare(s.__sql).run(...nz(s.__a)); out.push({ meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }); } db.exec("COMMIT"); return out; } catch (e) { try { db.exec("ROLLBACK"); } catch { } throw e; } } };
  return { db, d1 };
}

const env = (D, extra = {}) => ({ DB: D.d1, PLATFORM_SECRET: "prod-platform-secret-0123456789", ADMIN_TOKEN: "prod-admin-token-0123456789abcdef", APP_ENCRYPTION_KEY: Buffer.from(new Uint8Array(32).fill(7)).toString("base64"), PUBLIC_URL: "https://api.alyssumhub.fyi", ...extra });
const get = async (e, path, tok) => { const r = await worker.fetch(new Request("https://x.test" + path, { headers: tok ? { authorization: "Bearer " + tok } : {} }), e); let j = {}; try { j = await r.json(); } catch { } return [r.status, j]; };
const modulesOf = async (e) => (await get(e, "/health"))[1].modules ?? [];

/* 1) ثبات: جداول STAGED تطابق schema.sql بالبادئات، وكل وحدة مرحلية في الكود لها إدخال */
const schemaTables = [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z0-9_]+)/g)].map((m) => m[1]);
const pref = { sourcing: /^sc_(items|market|runs|cfg|alerts)$/, "scout-ws": /^sc_(saved|activity)$/, "scout-deals": /^sd_/, packs: /^pk_/, laura: /^lr_/, verify: /^pv_/ };
for (const [id, re] of Object.entries(pref)) ok(`STAGED.${id} = كل جداول ${re} في schema.sql`, JSON.stringify([...STAGED[id]].sort()) === JSON.stringify(schemaTables.filter((t) => re.test(t)).sort()), schemaTables.filter((t) => re.test(t)));
ok("الجداول المرحلية الستة + pf_meta + beta = 32 = ما ينقص D1 الإنتاج", Object.values(STAGED).flat().length + 1 + 3 === 32);

/* 2) ترحيل منفرد: 0005 = 6 جداول و4 فهارس فقط، ويطابق جداول packs في STAGED */
const mp = planMigration("0005_product_packs.sql", M5);
ok("0005 ينشئ جداول pk_* الستة فقط", JSON.stringify([...mp.tables].sort()) === JSON.stringify([...STAGED.packs].sort()) && mp.indexes.length === 4, mp.tables);
const M7 = readFileSync(new URL("../migrations/0007_verify.sql", import.meta.url), "utf8"), mv = planMigration("0007_verify.sql", M7);
ok("0007 (SABYOR Verify) ينشئ جداول pv_* الستة + 4 فهارس + مُشغِّلي سجلّ-لا-يُعدَّل فقط", JSON.stringify([...mv.tables].sort()) === JSON.stringify([...STAGED.verify].sort()) && mv.indexes.length === 4 && JSON.stringify(mv.triggers) === JSON.stringify(["pv_fin_no_update", "pv_fin_no_delete"]), mv);
for (const [t, why] of [["CREATE TABLE IF NOT EXISTS a (id INTEGER);\nCREATE TRIGGER IF NOT EXISTS t1 BEFORE UPDATE ON a BEGIN DELETE FROM a; END;", "مُشغِّل بجسم غير RAISE(ABORT)"], ["CREATE TABLE IF NOT EXISTS a (id INTEGER);\nCREATE TRIGGER IF NOT EXISTS t1 BEFORE UPDATE ON b BEGIN SELECT RAISE(ABORT, 'x'); END;", "مُشغِّل على جدول خارج الترحيل"], ["CREATE TABLE IF NOT EXISTS a (id INTEGER);\nCREATE TRIGGER IF NOT EXISTS t1 AFTER INSERT ON a BEGIN SELECT RAISE(ABORT, 'x'); END;", "مُشغِّل AFTER INSERT"]]) {
  let rej = false; try { planMigration("0009_x.sql", t); } catch { rej = true; } ok("الترحيل المنفرد يرفض: " + why, rej);
}
for (const [f, t, why] of [["0009_x.sql", "DROP TABLE pk_packs;", "حذف"], ["0009_x.sql", "CREATE TABLE IF NOT EXISTS a (id INTEGER);\nALTER TABLE a ADD COLUMN b TEXT;", "تعديل جدول"], ["0009_x.sql", "INSERT INTO pf_meta (k,v,at) VALUES ('a','b','c');", "كتابة بيانات"], ["../evil.sql", "CREATE TABLE IF NOT EXISTS a (id INTEGER);", "اسم بمسار"], ["0009_x.sql", "CREATE INDEX IF NOT EXISTS ix ON other_tbl (id);", "فهرس خارج الترحيل"], ["0009_x.sql", "", "فارغ"]]) {
  let rej = false; try { planMigration(f, t); } catch { rej = true; } ok("الترحيل المنفرد يرفض: " + why, rej);
}

/* 3) قاعدة تماثل الإنتاج الحالية: لا وحدات مرحلية، وسلوكها كما هو (22 وحدة) */
const L = mkD1(legacy); const T0 = tables(L.db);
ok("القاعدة القديمة المحاكاة: 77 جدولاً بلا pk_/sd_/sc_/lr_/beta_/pf_meta", T0.length === 77 && !T0.some((t) => /^(pk|sd|sc|lr|beta)_|^pf_meta$/.test(t)), T0.length);
const ml = await modulesOf(env(L)); ok("الإنتاج الحالي بعد نشر الكود: 22 وحدة تماماً (نفس القائمة الحية)", ml.length === 22 && !ml.some((m) => ["sourcing", "scout-deals", "scout-ws", "packs", "laura", "verify"].includes(m)), ml);
ok("مسار إدارة الحزم غير مسجَّل: توكن الإدارة لا يفتحه (401 لا 200 ولا 5xx)", (await get(env(L), "/admin/packs", "prod-admin-token-0123456789abcdef"))[0] === 401);
ok("بقية الخدمة تعمل على القاعدة القديمة (/v1/wallet بلا مفتاح ← 401)", (await get(env(L), "/v1/wallet"))[0] === 401);

/* 4) بعد 0005 وحده: packs فقط، ولا أثر على الباقي */
L.db.exec(M5); const T1 = tables(L.db);
ok("بعد 0005: +6 جداول بالضبط", T1.length === 83 && STAGED.packs.every((t) => T1.includes(t)) && T0.every((t) => T1.includes(t)), T1.length);
const m1 = await modulesOf(env(L)); // ذاكرة الفحص 60ث: ربط جديد لضمان قراءة الحالة الجديدة
const L1 = mkD1((db) => { legacy(db); db.exec(M5); }); const m1b = await modulesOf(env(L1));
ok("بعد 0005: packs وحدها تُضاف (23 وحدة)", m1b.length === 23 && m1b.includes("packs") && !m1b.some((m) => ["sourcing", "scout-deals", "scout-ws", "laura", "verify"].includes(m)), m1b);
ok("مسارات packs مسجَّلة وحدها: 401 بلا مفتاح، وأي وحدة مرحلية أخرى غائبة من /health", (await get(env(L1), "/v1/packs"))[0] === 401 && !(await modulesOf(env(L1))).includes("laura"));
ok("إدارة الحزم تعمل بتوكن الإدارة (200) على القاعدة المرحَّلة بـ0005 فقط", (await get(env(L1), "/admin/packs", "prod-admin-token-0123456789abcdef"))[0] === 200);

/* 4ب) بعد 0007 وحده (SABYOR Verify): verify وحدها تُضاف، ومُشغِّلا سجلّ المال يمنعان التعديل والحذف */
const LV = mkD1((db) => { legacy(db); db.exec(M7); }); const mv1 = await modulesOf(env(LV));
ok("بعد 0007: verify وحدها تُضاف (23 وحدة) ولا وحدة مرحلية أخرى", mv1.length === 23 && mv1.includes("verify") && !mv1.some((m) => ["sourcing", "scout-deals", "scout-ws", "packs", "laura"].includes(m)), mv1);
LV.db.exec("INSERT INTO pv_fin_log (at,tenant_id,order_id,event) VALUES (1,1,'o1','e')");
let upd = false, del = false; try { LV.db.exec("UPDATE pv_fin_log SET event='x'"); } catch { upd = true; } try { LV.db.exec("DELETE FROM pv_fin_log"); } catch { del = true; }
ok("pv_fin_log: التعديل والحذف مرفوضان بعد ترحيل 0007", upd && del);

/* 5) فشل مُغلَق: خلل في فحص sqlite_master ← لا وحدات مرحلية والخدمة تعمل */
const broken = { prepare: (sql) => { if (/sqlite_master/.test(sql)) throw new Error("boom"); return L1.d1.prepare(sql); }, batch: L1.d1.batch };
ok("readyStaged عند الخلل = مجموعة فارغة ولا يرمي", (await readyStaged(broken)).size === 0);
const mb = await modulesOf(env({ d1: broken })); ok("خلل الفحص: 22 وحدة (فشل مُغلَق) والخدمة تقلع", mb.length === 22, mb.length);

/* 6) قاعدة كاملة (محلي/اختبار): كل الوحدات */
const F = mkD1((db) => db.exec(SCHEMA)); const mf = await modulesOf(env(F)); ok("القاعدة الكاملة: الوحدات الأربع كلها مسجّلة", ["sourcing", "scout-deals", "scout-ws", "packs", "laura", "verify"].every((m) => mf.includes(m)) && mf.length === 28, mf.length);

/* 7) التراجع بعد عزل النطاق: حذف pk_* يعيد القاعدة لحالتها الأولى حرفياً، والوحدة تختفي */
L1.db.exec("PRAGMA foreign_keys = ON"); for (const t of ["pk_entitlement_log", "pk_purchases", "pk_pack_versions", "pk_packs", "pk_study_versions", "pk_studies"]) L1.db.exec("DROP TABLE " + t);
const T2 = tables(L1.db); ok("بعد التراجع: القائمة مطابقة حرفياً لما قبل 0005 (77)", JSON.stringify(T2) === JSON.stringify(T0), T2.length);
const L2 = mkD1((db) => { db.exec(SCHEMA); }); for (const t of DROP_ORDER) L2.db.exec("DROP TABLE IF EXISTS " + t);
ok("وWorker بلا pk_*: يعود 22 وحدة", (await modulesOf(env(L2))).length === 22);
/* التراجع مع بيانات: حذف الجدول الأب أولاً يُرفض بقيد المفتاح الأجنبي (الترتيب إلزامي) */
const L3 = mkD1((db) => { legacy(db); db.exec(M5); }); L3.db.exec("INSERT INTO pk_packs (title,created_at,updated_at) VALUES ('x',1,1)"); L3.db.exec("INSERT INTO pk_purchases (tenant_id,pack_id,version,price,created_at,updated_at) VALUES (1,1,1,100,1,1)");
let blocked = false; try { L3.db.exec("DROP TABLE pk_packs"); } catch { blocked = true; } ok("حذف pk_packs قبل الأبناء مع وجود شراء ← مرفوض", blocked);
done();
