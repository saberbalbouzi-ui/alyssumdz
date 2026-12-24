/** تجارب حقيقية على D1 اختبارية (Cloudflare الفعلية، لا محاكاة) لحزمة ترحيل 0005 — تنشئ قواعد مؤقتة بالبادئة alyssum-packs-migtest- وتحذفها في النهاية.
 *  الأمان: أي طلب غير قراءة إلى معرّف D1 الإنتاج مرفوض داخل cf() قبل الإرسال (يُسجَّل عدد قراءات الإنتاج)؛ والحذف يقتصر على القواعد التي أنشأها هذا التشغيل.
 *  التشغيل:  NODE_USE_ENV_PROXY=1 node --no-warnings tools/migrate-live-test.mjs <مسار تقرير .json>     (CF_API_TOKEN إن لم يوجد وكيل يحقن الرمز)
 *  ليس جزءاً من CI (يحتاج حساباً حقيقياً). يطبع ✓/✗ لكل تجربة ويخرج بـ1 عند أي فشل. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { migrateOnce } from "./migrate-core.mjs";
import { planMigration, splitStatements } from "./migrate-plan.mjs";
import { fingerprint } from "./packs-package-verify.mjs";

const ACCOUNT = "1dffae72b40ca6558da19b84eff8c864", PROD = { uuid: "f13c16d3-1fe3-47b1-8bb6-0251a13043c8", name: "alyssum-platform-api" }, PREFIX = "alyssum-packs-migtest-", API = "https://api.cloudflare.com/client/v4";
const P = new URL("../../docs/packs-deploy/", import.meta.url), M = new URL("../migrations/0005_product_packs.sql", import.meta.url);
const migrationText = readFileSync(M, "utf8"), rollbackText = readFileSync(new URL("rollback-0005.sql", P), "utf8"), baselineDdl = readFileSync(new URL("baseline-prod-ddl.sql", P), "utf8"), baseline = JSON.parse(readFileSync(new URL("baseline.json", P), "utf8"));
const hdr = process.env.CF_API_TOKEN ? { Authorization: "Bearer " + process.env.CF_API_TOKEN } : {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let prodReads = 0, calls = 0; const created = []; // [{uuid,name}]

async function cf(method, path, body, { raw = false } = {}) {
  if (path.includes(PROD.uuid)) {                                           // حارس الإنتاج: قراءة فقط
    const sql = body?.sql || ""; const readOnly = method === "GET" || (method === "POST" && /\/query$/.test(path) && !body?.batch && /^\s*SELECT\b/i.test(sql));
    if (!readOnly) throw new Error("SAFETY: كتابة على قاعدة الإنتاج ممنوعة: " + method + " " + path.replace(ACCOUNT, "…"));
    prodReads++;
  }
  for (let attempt = 0; ; attempt++) {
    calls++; await sleep(120);
    const r = await fetch(API + path, { method, headers: { ...hdr, ...(body && !raw ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (j.success) return j.result;
    const throttled = r.status === 429 || (j.errors || []).some((e) => e.code === 971);
    if (throttled && attempt < 12) { await sleep(1500 * (attempt + 1)); continue; }
    const err = new Error(`${method} ${path.replace(ACCOUNT, "…").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (u) => u.slice(0, 8))} → ${r.status} ${JSON.stringify(j.errors || j).slice(0, 300)}`); err.cf = j.errors; throw err;
  }
}
const db = (u) => `/accounts/${ACCOUNT}/d1/database/${u}`;
const q = (u, sql) => cf("POST", db(u) + "/query", { sql });
const batch = (u, stmts) => cf("POST", db(u) + "/query", { batch: stmts.map((sql) => ({ sql })) });
const rows = async (u, sql) => { const r = await q(u, sql); return (Array.isArray(r) ? r[0]?.results : r?.results) ?? []; };
const SNAP = "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name";
const snapshot = async (u) => { const r = await rows(u, SNAP); return { rows: r, fp: fingerprint(r), pk: r.filter((o) => /^(pk_|ix_pk_)/.test(o.name)).length, tables: r.filter((o) => o.type === "table").length }; };
const stripPk = (r) => r.filter((o) => !/^(pk_|ix_pk_)/.test(o.name));
async function counts(u, tables) { const r = await batch(u, tables.map((t) => `SELECT count(*) AS n FROM ${t}`)); return Object.fromEntries(tables.map((t, i) => [t, r[i].results[0].n])); }   // D1 تحدّ عدد حدود SELECT المركّب، فدفعة من استعلامات منفصلة
const dataHash = async (u) => createHash("sha256").update(JSON.stringify([await rows(u, "SELECT * FROM wl_accounts ORDER BY id"), await rows(u, "SELECT * FROM wl_tx ORDER BY id"), await rows(u, "SELECT * FROM wl_deposits ORDER BY id")])).digest("hex");

async function newDb(tag) { const name = `${PREFIX}${tag}-${Date.now().toString(36)}`; const r = await cf("POST", `/accounts/${ACCOUNT}/d1/database`, { name }); if (r.uuid === PROD.uuid || !name.startsWith(PREFIX)) throw new Error("SAFETY"); created.push({ uuid: r.uuid, name }); return { uuid: r.uuid, name }; }
async function seed(u, { data = true } = {}) {                                // نسخة DDL الإنتاج (125 كائناً) ثم بيانات اصطناعية
  const st = splitStatements(baselineDdl); for (let i = 0; i < st.length; i += 30) await batch(u, st.slice(i, i + 30));
  if (data) await batch(u, ["INSERT INTO wl_accounts (tenant_id,code,balance) VALUES (1,'main',5000),(2,'main',120000)", "INSERT INTO wl_tx (tenant_id,ref,kind,created_at) VALUES (1,'dep:1','deposit',1),(2,'dep:2','deposit',2)", "INSERT INTO wl_deposits (tenant_id,amount,payment_method,created_at,updated_at) VALUES (1,5000,'baridimob',1,1)"]);
}
const TABLES = [...baselineDdl.matchAll(/^CREATE TABLE ([a-z_0-9]+)/gim)].map((m) => m[1]);
const results = []; let cur = "";
const ok = (name, cond, detail = "") => { results.push({ exp: cur, name, ok: !!cond, detail: String(detail).slice(0, 400) }); console.log((cond ? "✓ " : "✗ ") + `[${cur}] ${name}` + (detail && !cond ? "  → " + String(detail).slice(0, 300) : "")); };
const expectThrow = async (fn, re) => { try { await fn(); return { threw: false, msg: "" }; } catch (e) { return { threw: true, msg: e.message, match: re.test(e.message) }; } };
const mig = (u, name, extra = {}) => ({ cf, account: ACCOUNT, dbName: name, expectUuid: u, file: "0005_product_packs.sql", text: migrationText, ...extra });

async function main() {
  const out = process.argv[2]; const t0 = Date.now();
  /* تجهيز: قاعدة اختبار مطابقة لمخطط الإنتاج + بيانات */
  cur = "E0 تجهيز"; const A = await newDb("a"); await seed(A.uuid);
  const s0 = await snapshot(A.uuid); const c0 = await counts(A.uuid, TABLES), h0 = await dataHash(A.uuid);
  ok("قاعدة اختبار حقيقية بنسخة DDL الإنتاج: بصمة = baseline.json (77 جدولاً · 125 كائناً)", s0.fp === baseline.sha256 && s0.rows.length === 125 && s0.tables === 77, s0.fp.slice(0, 12));
  ok("الهدف الاختباري ≠ قاعدة الإنتاج", A.uuid !== PROD.uuid && A.name !== PROD.name);

  /* E1: حارس الهوية — لا كتابة قبل الرفض */
  cur = "E1 حارس المعرّف";
  const guards = [
    ["بلا --expect-d1", { expectUuid: undefined }, /guard: --expect-d1/],
    ["معرّف بصيغة غير صالحة", { expectUuid: "abc" }, /guard: --expect-d1/],
    ["معرّف الإنتاج لقاعدة اختبار الاسم", { expectUuid: PROD.uuid }, /≠ المتوقع/],
    ["معرّف عشوائي صالح الصيغة", { expectUuid: "00000000-0000-4000-8000-000000000000" }, /≠ المتوقع/],
    ["اسم قاعدة غير موجود", { dbName: PREFIX + "nope", expectUuid: A.uuid }, /وُجدت 0 قاعدة/],
    ["اسم قاعدة الإنتاج مع معرّف قاعدة الاختبار", { dbName: PROD.name, expectUuid: A.uuid }, /≠ المتوقع/],
    ["Worker الإنتاج الحقيقي لا يربط قاعدة الاختبار", { workerName: PROD.name }, /لا يتضمن/],
    ["ترحيل بجملة DROP", { text: migrationText + "\nDROP TABLE wl_tx;" }, /غير مسموحة/],
    ["ترحيل بجملة ALTER", { text: migrationText + "\nALTER TABLE wl_tx ADD COLUMN x TEXT;" }, /غير مسموحة/],
    ["ترحيل DELETE/UPDATE", { text: migrationText + "\nDELETE FROM wl_tx;" }, /غير مسموحة/],
  ];
  for (const [label, over, re] of guards) {
    const r = await expectThrow(() => migrateOnce(mig(A.uuid, A.name, over)), re), s = await snapshot(A.uuid);
    ok(`يُرفض قبل أي كتابة: ${label}`, r.threw && r.match && s.fp === s0.fp && s.rows.length === 125, r.threw ? r.msg : "لم يُرفض!");
  }
  ok("بيانات القاعدة لم تتغيّر بعد كل الرفضات", (await dataHash(A.uuid)) === h0);

  /* E2: تنفيذ حقيقي عبر النواة (ذرّي) + نطاق + بيانات */
  cur = "E2 تنفيذ migrate";
  const logs = []; const res = await migrateOnce(mig(A.uuid, A.name, { log: (m) => logs.push(m) }));
  const s2 = await snapshot(A.uuid), mp = planMigration("0005_product_packs.sql", migrationText);
  ok("أُضيف 10 كائنات بالضبط (6 جداول + 4 فهارس) وكلها pk_/ix_pk_", res.added.length === 10 && s2.pk === 10 && s2.rows.length === 135 && s2.tables === 83, res.added.join(","));
  ok("الجداول الستة والفهارس الأربعة بالأسماء المخطَّطة", mp.tables.every((t) => s2.rows.some((o) => o.name === t && o.type === "table")) && mp.indexes.every((t) => s2.rows.some((o) => o.name === t && o.type === "index")));
  ok("بصمة الكائنات غير pk_ = baseline.json (لا كائن موجود تغيّر)", fingerprint(stripPk(s2.rows)) === baseline.sha256);
  ok("عدد صفوف كل الجداول الـ77 وبيانات wl_* لم تتغيّر", JSON.stringify(await counts(A.uuid, TABLES)) === JSON.stringify(c0) && (await dataHash(A.uuid)) === h0);
  ok("PRAGMA foreign_key_check فارغ", (await rows(A.uuid, "PRAGMA foreign_key_check")).length === 0);
  ok("جداول pk_ فارغة بعد الترحيل", (await rows(A.uuid, "SELECT (SELECT count(*) FROM pk_studies)+(SELECT count(*) FROM pk_packs)+(SELECT count(*) FROM pk_purchases)+(SELECT count(*) FROM pk_entitlement_log) AS n"))[0].n === 0);
  ok("pf_meta لم يُنشأ", !s2.rows.some((o) => o.name === "pf_meta"));

  /* E3: إعادة التنفيذ */
  cur = "E3 إعادة التنفيذ";
  const r3 = await migrateOnce(mig(A.uuid, A.name)), s3 = await snapshot(A.uuid);
  ok("إعادة تنفيذ نفس الترحيل تنجح وبلا أي تغيير (idempotent)", r3.added.length === 0 && s3.fp === s2.fp, r3.added.join(","));
  await q(A.uuid, "INSERT INTO pk_packs (title,created_at,updated_at) VALUES ('p',1,1)");
  const r3b = await migrateOnce(mig(A.uuid, A.name)); ok("إعادة التنفيذ مع وجود بيانات pk_ لا تمسّها", r3b.added.length === 0 && (await rows(A.uuid, "SELECT count(*) AS n FROM pk_packs"))[0].n === 1);
  await q(A.uuid, "DELETE FROM pk_packs");

  /* E4: فشل جزئي حقيقي — جملة أخيرة معطوبة (فهرس على عمود غير موجود) */
  cur = "E4 فشل جزئي";
  const bad = migrationText + "\nCREATE INDEX IF NOT EXISTS ix_pk_bad ON pk_packs (no_such_column);";
  const S = await newDb("seq"); await seed(S.uuid);
  const e4s = await expectThrow(() => migrateOnce(mig(S.uuid, S.name, { text: bad, atomic: false })), /فشل بعد 10\/11/), sS = await snapshot(S.uuid);
  ok("الوضع التسلسلي: يفشل بعد 10 جمل ويترك حالة جزئية (10 كائنات pk_ بلا الفهرس المعطوب)", e4s.threw && e4s.match && sS.pk === 10 && sS.rows.length === 135, e4s.msg);
  const heal = await migrateOnce(mig(S.uuid, S.name)), sH = await snapshot(S.uuid);
  ok("إعادة تشغيل الترحيل الصحيح بعد الفشل الجزئي تُكمل الحالة وتطابق التنفيذ النظيف", heal.added.length === 0 && sH.fp === s2.fp && sH.rows.length === 135, sH.fp.slice(0, 12));
  const T = await newDb("atomic"); await seed(T.uuid); const sT0 = await snapshot(T.uuid);
  const e4a = await expectThrow(() => migrateOnce(mig(T.uuid, T.name, { text: bad, atomic: true })), /الدفعة ذرّية: لم يُطبَّق شيء/), sT = await snapshot(T.uuid);
  ok("الوضع الذرّي (الافتراضي في deploy.mjs): الفشل لا يترك أي كائن (تراجع كامل)", e4a.threw && e4a.match && sT.fp === sT0.fp && sT.pk === 0, e4a.msg);
  const U = await newDb("conflict"); await seed(U.uuid, { data: false }); await q(U.uuid, "CREATE TABLE ix_pk_packs (id INTEGER)");
  const sU0 = await snapshot(U.uuid), e4c = await expectThrow(() => migrateOnce(mig(U.uuid, U.name)), /موجود بنوع 'table'/), sU = await snapshot(U.uuid);
  ok("تعارض اسم (جدول بنفس اسم فهرس مخطَّط) يُكتشف قبل الكتابة", e4c.threw && e4c.match && sU.fp === sU0.fp, e4c.msg);
  const e4d = await expectThrow(() => cf("POST", db(U.uuid) + "/query", { batch: planMigration("0005_product_packs.sql", migrationText).statements.map((sql) => ({ sql })) }), /ix_pk_packs|already|exists/i), sU2 = await snapshot(U.uuid);
  ok("حتى لو تجاوز أحدٌ الحارس: D1 نفسها ترفض الدفعة كاملة (ذرّية) دون أثر جزئي", e4d.threw && sU2.fp === sU0.fp, e4d.msg);

  /* E5: شرط pk_purchases = 0 والتراجع الحقيقي */
  cur = "E5 تراجع";
  const PRE = "SELECT (SELECT count(*) FROM pk_purchases) AS purchases, (SELECT count(*) FROM pk_entitlement_log) AS log, (SELECT count(*) FROM wl_tx WHERE ref LIKE 'pack%') AS ledger";
  const pre0 = (await rows(A.uuid, PRE))[0]; ok("شرط التراجع المسبق على قاعدة مرحَّلة بلا مشتريات = (0,0,0) ⇒ آمن", pre0.purchases === 0 && pre0.log === 0 && pre0.ledger === 0, JSON.stringify(pre0));
  await batch(A.uuid, ["INSERT INTO pk_studies (id,title,created_at,updated_at) VALUES (1,'s',1,1)", "INSERT INTO pk_study_versions (study_id,version,title,body,created_at) VALUES (1,1,'s','{}',1)", "INSERT INTO pk_packs (id,title,created_at,updated_at) VALUES (1,'p',1,1)", "INSERT INTO pk_pack_versions (pack_id,version,title,created_at) VALUES (1,1,'p',1)", "INSERT INTO pk_purchases (id,tenant_id,pack_id,version,price,created_at,updated_at) VALUES (1,7,1,1,100,1,1)", "INSERT INTO pk_entitlement_log (purchase_id,tenant_id,pack_id,event,created_at) VALUES (1,7,1,'purchased',1)", "INSERT INTO wl_tx (tenant_id,ref,kind,created_at) VALUES (7,'pack:7:1','pack_buy',1)"]);
  const pre1 = (await rows(A.uuid, PRE))[0]; ok("بعد شراء واحد: الشرط المسبق يكشفه (purchases=1، ledger=1) ⇒ التراجع ممنوع", pre1.purchases === 1 && pre1.ledger === 1 && pre1.log === 1, JSON.stringify(pre1));
  const wrong = await expectThrow(() => q(A.uuid, "DROP TABLE pk_packs"), /FOREIGN KEY/);
  ok("D1 الحقيقية ترفض حذف الأب قبل الأبناء مع بيانات (المفاتيح الأجنبية مفروضة)", wrong.threw && wrong.match, wrong.msg);
  ok("الرفض لم يترك أثراً (135 كائناً)", (await snapshot(A.uuid)).rows.length === 135);
  const rb = splitStatements(rollbackText); for (const st of rb) await q(A.uuid, st);
  const s5 = await snapshot(A.uuid);
  ok("تنفيذ rollback-0005.sql بالترتيب على D1 الحقيقية ينجح (مع بيانات pk_)", s5.pk === 0, "");
  ok("بعد التراجع: بصمة المخطط = baseline.json (مطابقة بايتاً ببايت)", s5.fp === baseline.sha256 && s5.rows.length === 125, s5.fp.slice(0, 12));
  ok("بيانات wl_accounts/wl_deposits/wl_tx الأصلية سليمة بعد التراجع (+ صف pack: الاختباري فقط)", (await rows(A.uuid, "SELECT count(*) AS n FROM wl_accounts"))[0].n === 2 && (await rows(A.uuid, "SELECT count(*) AS n FROM wl_deposits"))[0].n === 1 && (await rows(A.uuid, "SELECT count(*) AS n FROM wl_tx WHERE ref NOT LIKE 'pack%'"))[0].n === 2);
  await q(A.uuid, "DELETE FROM wl_tx WHERE ref LIKE 'pack%'");
  ok("إعادة الترحيل بعد التراجع تعيد الحالة المرحَّلة نفسها", (await migrateOnce(mig(A.uuid, A.name)), (await snapshot(A.uuid)).fp === s2.fp));

  /* E6: استرجاع النسخ الاحتياطية */
  cur = "E6 استرجاع";
  const V = await newDb("tt"); await seed(V.uuid); const vh = await dataHash(V.uuid), vs0 = await snapshot(V.uuid);
  const bm0 = (await cf("GET", db(V.uuid) + "/time_travel/bookmark")).bookmark; await sleep(2000);
  await migrateOnce(mig(V.uuid, V.name)); await batch(V.uuid, ["INSERT INTO pk_packs (title,created_at,updated_at) VALUES ('z',1,1)", "INSERT INTO wl_accounts (tenant_id,code,balance) VALUES (9,'later',1)"]);
  ok("قبل الاسترجاع: الحالة مرحَّلة وفيها كتابات لاحقة", (await snapshot(V.uuid)).pk === 10);
  let rest; try { rest = await cf("POST", db(V.uuid) + "/time_travel/restore?bookmark=" + encodeURIComponent(bm0)); } catch (e) { rest = { error: e.message }; }
  const vs1 = await snapshot(V.uuid);
  ok("Time Travel: استرجاع القاعدة إلى نقطة ما قبل الترحيل يُزيل pk_* ويعيد المخطط = baseline", !rest.error && vs1.pk === 0 && vs1.fp === vs0.fp, rest.error || vs1.fp.slice(0, 12));
  ok("Time Travel: البيانات = لحظة النقطة (الكتابات اللاحقة زالت)", (await dataHash(V.uuid)) === vh && (await rows(V.uuid, "SELECT count(*) AS n FROM wl_accounts"))[0].n === 2);
  ok("Time Travel: يردّ previous_bookmark (للتراجع عن الاسترجاع نفسه)", !!rest.previous_bookmark, JSON.stringify(rest).slice(0, 160));
  /* تصدير SQL ثم استيراد في قاعدة جديدة */
  const X = await newDb("exp"); await seed(X.uuid); await migrateOnce(mig(X.uuid, X.name)); await q(X.uuid, "INSERT INTO pk_packs (title,created_at,updated_at) VALUES ('exp',1,1)");
  const xs = await snapshot(X.uuid), xh = await dataHash(X.uuid);
  let dump = null, expErr = null;
  try {
    let r = await cf("POST", db(X.uuid) + "/export", { output_format: "polling" });
    for (let i = 0; i < 30 && r.status !== "complete"; i++) { await sleep(2000); r = await cf("POST", db(X.uuid) + "/export", { output_format: "polling", current_bookmark: r.at_bookmark }); }
    if (r.status !== "complete" || !r.result?.signed_url) throw new Error("export status=" + r.status);
    const f = await fetch(r.result.signed_url); if (!f.ok) throw new Error("download HTTP " + f.status); dump = Buffer.from(await f.arrayBuffer());
  } catch (e) { expErr = e.message; }
  ok("تصدير SQL عبر واجهة Cloudflare وتنزيله", !!dump && dump.length > 1000, expErr || dump?.length + " بايت");
  if (dump) {
    const Y = await newDb("imp"); let impErr = null;
    try {
      const etag = createHash("md5").update(dump).digest("hex"); let r = await cf("POST", db(Y.uuid) + "/import", { action: "init", etag });
      const put = await fetch(r.upload_url, { method: "PUT", body: dump }); if (!put.ok) throw new Error("upload HTTP " + put.status);
      r = await cf("POST", db(Y.uuid) + "/import", { action: "ingest", etag, filename: r.filename });
      for (let i = 0; i < 40 && r.status !== "complete"; i++) { await sleep(2000); r = await cf("POST", db(Y.uuid) + "/import", { action: "poll", current_bookmark: r.at_bookmark }); }
      if (r.status !== "complete") throw new Error("import status=" + r.status + " " + JSON.stringify(r.error || ""));
    } catch (e) { impErr = e.message; }
    const ys = impErr ? null : await snapshot(Y.uuid);
    ok("استيراد التصدير في قاعدة جديدة: المخطط (135 كائناً) مطابق للمصدر بالبصمة", !impErr && ys.fp === xs.fp && ys.rows.length === 135, impErr || ys?.fp.slice(0, 12));
    ok("استيراد التصدير: البيانات مطابقة (wl_* وpk_packs)", !impErr && (await dataHash(Y.uuid)) === xh && (await rows(Y.uuid, "SELECT count(*) AS n FROM pk_packs"))[0].n === 1, impErr || "");
  }

  /* التنظيف + الإنتاج لم يُمسّ */
  cur = "E7 إنتاج وتنظيف";
  const prodNow = await rows(PROD.uuid, SNAP); const pfp = fingerprint(prodNow);
  ok("قاعدة الإنتاج لم تُمسّ: بصمة المخطط الحية = baseline.json وبلا pk_*", pfp === baseline.sha256 && prodNow.length === 125, pfp.slice(0, 12));
  const leftover = [];
  for (const d of created.slice().reverse()) { try { if (!d.name.startsWith(PREFIX) || d.uuid === PROD.uuid) throw new Error("SAFETY"); await cf("DELETE", db(d.uuid)); } catch (e) { leftover.push(d.name + ": " + e.message); } }
  ok("حُذفت كل قواعد الاختبار التي أنشأها هذا التشغيل (" + created.length + ")", leftover.length === 0, leftover.join(" | "));
  const bad2 = results.filter((r) => !r.ok);
  const report = { at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), cloudflare_calls: calls, production_read_only_calls: prodReads, test_dbs_created: created.length, passed: results.length - bad2.length, total: results.length, results };
  if (out) writeFileSync(out, JSON.stringify(report, null, 1)); console.log(`\n${report.passed}/${report.total} · ${calls} طلباً إلى Cloudflare (منها ${prodReads} قراءة للإنتاج، 0 كتابة) · ${report.seconds}ث`);
  process.exit(bad2.length ? 1 : 0);
}
main().catch(async (e) => { console.error("✖ " + e.message); for (const d of created.slice().reverse()) { try { if (d.name.startsWith(PREFIX) && d.uuid !== PROD.uuid) await cf("DELETE", db(d.uuid)); } catch { /* يبقى للتنظيف اليدوي */ } } process.exit(2); });
