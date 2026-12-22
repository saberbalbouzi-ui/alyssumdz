/** نواة «ترحيل منفرد» لـD1 (تُستعمل في deploy.mjs migrate وفي تجارب D1 الاختبارية): حارس هوية القاعدة + تطبيق ذرّي + تحقق نطاق.
 *  لا تعرف شيئاً عن البيئات: يمرّر المستدعي cf (واجهة Cloudflare) واسم القاعدة والحساب. أي فشل في الحارس يحدث قبل أي كتابة.
 *  الحارس: --expect-d1 <uuid> إلزامي؛ يُرفض الترحيل إن لم يطابق معرّف القاعدة الموجودة بالاسم (أو لم يوجد/تكرّر الاسم)،
 *  وإن لم يطابقه الاسم المُرجَع من GET، وإن لم يشر ربط D1 في Worker المسمّى (إن مُرِّر) إلى المعرّف نفسه. */
import { planMigration } from "./migrate-plan.mjs";
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SNAP = "SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name";
const rowsOf = (r) => (Array.isArray(r) ? r[0]?.results : r?.results) ?? [];
export async function migrateOnce({ cf, account, dbName, expectUuid, file, text, workerName = null, atomic = true, log = () => {} }) {
  if (!UUID.test(String(expectUuid || ""))) throw new Error("guard: --expect-d1 <معرّف D1> إلزامي وبصيغة uuid — لا ترحيل بلا معرّف مستهدف صريح");
  const mp = planMigration(file, text);                                   // يرفض أي جملة غير CREATE … IF NOT EXISTS قبل أي اتصال
  const hits = ((await cf("GET", `/accounts/${account}/d1/database?name=${encodeURIComponent(dbName)}`)) || []).filter((d) => d.name === dbName);
  if (hits.length !== 1) throw new Error(`guard: وُجدت ${hits.length} قاعدة باسم '${dbName}' (المطلوب واحدة بالضبط) — أُوقف قبل أي كتابة`);
  if (hits[0].uuid !== expectUuid) throw new Error(`guard: معرّف القاعدة '${dbName}' هو ${hits[0].uuid} ≠ المتوقع ${expectUuid} — أُوقف قبل أي كتابة`);
  const info = await cf("GET", `/accounts/${account}/d1/database/${expectUuid}`);
  if (info?.uuid !== expectUuid || info?.name !== dbName) throw new Error(`guard: GET للمعرّف يردّ '${info?.name}' (${info?.uuid}) ≠ '${dbName}' (${expectUuid}) — أُوقف قبل أي كتابة`);
  if (workerName) {
    const st = await cf("GET", `/accounts/${account}/workers/scripts/${workerName}/settings`);
    const ids = (st?.bindings || []).filter((b) => b.type === "d1").map((b) => b.id);
    if (!ids.includes(expectUuid)) throw new Error(`guard: ربط D1 في Worker '${workerName}' = [${ids.join(",")}] لا يتضمن ${expectUuid} — أُوقف قبل أي كتابة`);
  }
  const q = (sql) => cf("POST", `/accounts/${account}/d1/database/${expectUuid}/query`, { sql });
  const before = rowsOf(await q(SNAP)), byName = new Map(before.map((o) => [o.name, o]));
  /* تعارض نوع الكائن (مثلاً جدول بنفس اسم فهرس مخطَّط) يُكتشف قبل الكتابة */
  const planned = [...mp.tables.map((n) => [n, "table"]), ...mp.indexes.map((n) => [n, "index"]), ...(mp.triggers || []).map((n) => [n, "trigger"])];
  for (const [n, type] of planned) if (byName.has(n) && byName.get(n).type !== type) throw new Error(`guard: الكائن '${n}' موجود بنوع '${byName.get(n).type}' ≠ '${type}' — أُوقف قبل أي كتابة`);
  log(`ترحيل ${mp.file} · sha256 ${mp.sha256.slice(0, 12)} · ${mp.tables.length} جدول · ${mp.indexes.length} فهرس · ${(mp.triggers || []).length} مُشغِّل · القاعدة ${dbName} (${expectUuid}) · ${atomic ? "دفعة ذرّية" : "تسلسلي"}`);
  let applied = 0;
  try {
    if (atomic) { await cf("POST", `/accounts/${account}/d1/database/${expectUuid}/query`, { batch: mp.statements.map((sql) => ({ sql })) }); applied = mp.statements.length; }
    else for (const st of mp.statements) { await q(st); applied++; }
  } catch (e) { throw new Error(`migrate: فشل بعد ${applied}/${mp.statements.length} جملة مطبَّقة (${atomic ? "الدفعة ذرّية: لم يُطبَّق شيء" : "تسلسلي: ما قبل الفشل طُبِّق"}): ${e.message}`); }
  const after = rowsOf(await q(SNAP)), now = new Map(after.map((o) => [o.name, o]));
  const changed = before.filter((o) => now.get(o.name)?.sql !== o.sql).map((o) => o.name), plannedNames = new Set(planned.map(([n]) => n));
  const added = after.filter((o) => !byName.has(o.name)).map((o) => o.name), stray = added.filter((n) => !plannedNames.has(n)), missing = [...plannedNames].filter((n) => !now.has(n));
  if (changed.length || stray.length || missing.length) throw new Error(`migrate: تحقق النطاق فشل — تغيّر/حُذف: [${changed}] · كائنات غير مخطَّطة: [${stray}] · ناقصة: [${missing}] — نفِّذ التراجع (RUNBOOK §7)`);
  log(`تحقق النطاق ✓ — أُضيف ${added.length} كائن، ولم يتغيّر أي كائن موجود (${before.length})`);
  return { applied, added, before: before.length, after: after.length };
}
