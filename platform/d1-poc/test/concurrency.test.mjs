/* البند 9 (ب): التزامن (race) وذرّية batch. كل سيناريو: نمط «القراءة ثم الكتابة» الذي يستعمله PHP/اللوحة اليوم مقابل البديل الذرّي المقترح لـD1.
   يُشغَّل على D1 المحلي وعلى node:sqlite (نفس الـadapter). تنبيه صريح: D1 المحلي وحدة workerd واحدة؛ التزامن هنا = تداخل طلبات async متزامنة، وليس
   تعدد مناطق/نسخ القراءة في D1 الحي (غير مجرَّب). */
import { openLocalD1 } from "../src/d1-local.mjs"; import { openNodeSqlite } from "../src/d1-shim-nodesqlite.mjs"; import { PdoD1, migrate } from "../src/pdo-d1.mjs"; import { loadMigrations } from "../src/schema.mjs"; import { suite } from "../src/check.mjs";
import { resetAll } from "./lib/steps.mjs";
const t = suite("concurrency"); const NOW = 1_800_000_000; const mig = loadMigrations();
const targets = []; { const L = await openLocalD1({ name: "conc" }); const p = new PdoD1(L.d1); await migrate(p, mig); targets.push(["D1-local", p, L.close]); }
{ const n = openNodeSqlite(); const p = new PdoD1(n); await migrate(p, mig); targets.push(["node:sqlite", p, async () => n.close()]); }
const all = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
const tolerant = async (f) => { try { return await f(); } catch (e) { return e; } };

for (const [name, pdo, close] of targets) {
  /* جدول مخزون مقترح (في الكود الحالي المخزون JSON داخل admin_kv 'stockcfg' يقرؤه ويكتبه المتصفح بلا CAS) */
  const resetStock = async (q) => { await resetAll(pdo); await pdo.exec("CREATE TABLE IF NOT EXISTS stock (sku TEXT PRIMARY KEY, qty INTEGER NOT NULL CHECK (qty >= 0)); CREATE TABLE IF NOT EXISTS stock_orders (id TEXT PRIMARY KEY, sku TEXT NOT NULL, n INTEGER NOT NULL)"); await pdo.exec("DELETE FROM stock; DELETE FROM stock_orders"); await pdo.query("INSERT INTO stock (sku, qty) VALUES ('honey', ?)", [q]); };
  /* 1) SELECT ثم UPDATE (نمط RMW الحالي) ← بيع زائد متوقع */
  await resetStock(100);
  const naive = await all(150, async (i) => { const q = (await pdo.query("SELECT qty FROM stock WHERE sku='honey'")).fetchColumn(); if (q < 1) return false; await pdo.query("UPDATE stock SET qty = ? WHERE sku='honey'", [q - 1]); await pdo.query("INSERT INTO stock_orders VALUES (?,?,1)", ["N" + i, "honey"]); return true; });
  const nOk = naive.filter(Boolean).length, nFinal = (await pdo.query("SELECT qty FROM stock")).fetchColumn();
  t.info(`[${name}] SELECT→UPDATE (150 متزامناً على مخزون 100)`, { orders_accepted: nOk, final_qty: nFinal, oversold: nOk > 100 });
  t.ok(`[${name}] النمط الساذج يُظهر الخلل (بيع زائد/فقدان تحديث) كما هو متوقع`, nOk > 100 || nFinal !== 100 - nOk, { nOk, nFinal });
  /* 2) UPDATE مشروط واحد (CAS) + فحص changes ← مضبوط */
  await resetStock(100);
  const cas = await all(150, async (i) => { const ok = await pdo.casUpdate("UPDATE stock SET qty = qty - 1 WHERE sku='honey' AND qty >= 1", []); if (ok) await pdo.query("INSERT INTO stock_orders VALUES (?,?,1)", ["C" + i, "honey"]); return ok; });
  const cOk = cas.filter(Boolean).length; t.ok(`[${name}] UPDATE ... WHERE qty>=1 + فحص changes: قُبل 100 بالضبط ورُفض 50 والمخزون 0`, cOk === 100 && (await pdo.query("SELECT qty FROM stock")).fetchColumn() === 0 && (await pdo.query("SELECT COUNT(*) FROM stock_orders")).fetchColumn() === 100, { cOk });
  /* 3) batch ذرّي: خصم مشروط ثم إدراج الطلب فقط إن changes()>0 (نمط platform/api commerce.js) */
  await resetStock(100);
  const bt = await all(150, async (i) => { const r = await pdo.batch([["UPDATE stock SET qty = qty - 2 WHERE sku='honey' AND qty >= 2", []], ["INSERT INTO stock_orders (id, sku, n) SELECT ?, 'honey', 2 WHERE changes() > 0", ["B" + i]]]); return r[1].changes === 1; });
  const bOk = bt.filter(Boolean).length, rows = (await pdo.query("SELECT COUNT(*) FROM stock_orders")).fetchColumn(), q3 = (await pdo.query("SELECT qty FROM stock")).fetchColumn();
  t.ok(`[${name}] batch(خصم مشروط + INSERT ... WHERE changes()>0): 50 طلباً بالضبط (100/2) ولا طلب بلا خصم والمخزون 0`, bOk === 50 && rows === 50 && q3 === 0, { bOk, rows, q3 });
  /* 4) رمز خصم لمرة واحدة (index.php:566) بـ50 مستهلكاً متزامناً */
  await resetAll(pdo); await pdo.query("INSERT INTO promo_codes (code, phone, type, value, min_order, expires, created) VALUES ('P1','0551111111','pct',10,0,?,?)", [NOW + 99999, NOW]);
  const pr = await all(50, (i) => pdo.casUpdate("UPDATE promo_codes SET used_order = ?, used_at = ? WHERE code = ? AND used_order IS NULL AND expires > ? AND phone = ?", ["O" + i, NOW, "P1", NOW, "0551111111"]));
  t.ok(`[${name}] رمز الخصم (566) تحت 50 طلباً متزامناً: ناجح واحد بالضبط (CAS الحالي يصلح كما هو)`, pr.filter(Boolean).length === 1, pr.filter(Boolean).length);
  /* 5) تقييد المعدّل: SELECT COUNT ثم INSERT (rateLimit الحالي) مقابل INSERT ... SELECT ... WHERE (SELECT COUNT)<N */
  await resetAll(pdo);
  const rl1 = await all(60, async () => { const c = (await pdo.query("SELECT COUNT(*) FROM rl WHERE k = ? AND t > ?", ["ip1", NOW - 3600])).fetchColumn(); if (c >= 10) return false; await pdo.query("INSERT INTO rl (k, t) VALUES (?,?)", ["ip1", NOW]); return true; });
  const rl2 = await all(60, async () => (await pdo.query("INSERT INTO rl (k, t) SELECT ?, ? WHERE (SELECT COUNT(*) FROM rl WHERE k = ? AND t > ?) < ?", ["ip2", NOW, "ip2", NOW - 3600, 10])).changes === 1);
  t.info(`[${name}] تقييد المعدّل (حد 10، 60 متزامناً): الحالي(SELECT→INSERT) سمح بـ${rl1.filter(Boolean).length}`, { atomic_allowed: rl2.filter(Boolean).length });
  t.ok(`[${name}] تقييد المعدّل الذرّي (INSERT…SELECT…WHERE COUNT<10) يسمح بـ10 بالضبط`, rl2.filter(Boolean).length === 10 && (await pdo.query("SELECT COUNT(*) FROM rl WHERE k='ip2'")).fetchColumn() === 10);
  /* 6) تسجيل زبون مكرر: القيد UNIQUE يحسم السباق */
  await resetAll(pdo);
  const rg = await all(20, async (i) => { const ex = await pdo.query("SELECT 1 FROM customers WHERE phone = ?", ["0550000009"]); if (ex.fetch()) return "exists"; try { await pdo.query("INSERT INTO customers (phone, name, wilaya, commune, pass_hash, created_at) VALUES (?,?,?,?,?,?)", ["0550000009", "z" + i, "16", "x", "h", NOW]); return "ok"; } catch (e) { return e.isUnique ? "unique" : "other:" + e.message; } });
  const cnt = {}; rg.forEach((x) => (cnt[x] = (cnt[x] || 0) + 1));
  t.ok(`[${name}] تسجيل زبون مكرر ×20: صف واحد فقط، والباقي يُرفض بـUNIQUE (يُحوَّل إلى 409) أو «exists»`, (await pdo.query("SELECT COUNT(*) FROM customers")).fetchColumn() === 1 && !("other" in cnt) && !Object.keys(cnt).some((k) => k.startsWith("other")), cnt);
  /* 7) أسئلة (questions): UPSERT على الفهرس الجزئي بدل SELECT→UPDATE/INSERT */
  await resetAll(pdo);
  await all(40, (i) => pdo.query("INSERT INTO questions (question, norm, pages, lang, last_at) VALUES (?,?,?,?,?) ON CONFLICT(norm) WHERE status = 'new' DO UPDATE SET count = count + 1, last_at = excluded.last_at", ["كم السعر؟", "كم السعر", "[]", "ar", NOW + i]));
  const qq = (await pdo.query("SELECT COUNT(*) n, MAX(count) c FROM questions")).fetch(); t.ok(`[${name}] الأسئلة المكرَّرة ×40 عبر UPSERT على الفهرس الجزئي: صف واحد وcount=40`, qq.n === 1 && qq.c === 40, qq);
  /* 8) حجز شحنة (UNIQUE كقفل) */
  await resetAll(pdo); await pdo.query("INSERT INTO user_carriers (public_id,user_id,carrier_code,credentials_enc,key_id,webhook_token_hash,is_active,created_at,updated_at) VALUES ('c',1,'zr','e','k','h',1,'x','x')");
  const sh = await all(25, async () => { try { await pdo.query("INSERT INTO shipments (connection_id,user_id,order_ref,carrier_code,tracking,status,cod_amount,created_at) VALUES (1,1,'ORD','zr',NULL,'pending',0,'x')"); return true; } catch (e) { return e.isUnique ? false : "bad"; } });
  t.ok(`[${name}] قفل حجز الشحنة UNIQUE(connection_id, order_ref): واحد ينجح من 25`, sh.filter((x) => x === true).length === 1 && !sh.includes("bad"));
  /* 9) admin_kv: القراءة ثم الكتابة من المتصفح (stockcfg) ← فقدان تحديثات؛ وبديل عمود إصدار */
  await resetAll(pdo); await pdo.query("INSERT INTO admin_kv (k,v,updated) VALUES ('stockcfg','0',0)");
  await all(50, async () => { const v = Number((await pdo.query("SELECT v FROM admin_kv WHERE k='stockcfg'")).fetchColumn()); await pdo.query("UPDATE admin_kv SET v=? WHERE k='stockcfg'", [String(v + 1)]); });
  const lost = 50 - Number((await pdo.query("SELECT v FROM admin_kv WHERE k='stockcfg'")).fetchColumn());
  t.info(`[${name}] admin_kv القراءة→الكتابة (50 زيادة): تحديثات ضائعة`, { lost });
  await pdo.query("UPDATE admin_kv SET v='0', updated=0 WHERE k='stockcfg'");
  let retries = 0; await all(50, async () => { for (;;) { const r = (await pdo.query("SELECT v, updated FROM admin_kv WHERE k='stockcfg'")).fetch(); const ok = await pdo.casUpdate("UPDATE admin_kv SET v=?, updated=? WHERE k='stockcfg' AND updated=?", [String(Number(r.v) + 1), r.updated + 1, r.updated]); if (ok) return; retries++; } });
  t.ok(`[${name}] admin_kv مع CAS على عمود updated + إعادة المحاولة: 50 زيادة بلا فقدان (${retries} إعادة محاولة)`, Number((await pdo.query("SELECT v FROM admin_kv WHERE k='stockcfg'")).fetchColumn()) === 50);
  await close();
}

/* ── الذرّية: فشل منتصف batch ⇒ لا أثر (طلب + audit + استهلاك رمز) ── */
for (const [name] of targets) { /* الأهداف أُغلقت؛ نعيد فتحها لهذا الجزء */ }
const T2 = []; { const L = await openLocalD1({ name: "atom" }); const p = new PdoD1(L.d1); await migrate(p, mig); T2.push(["D1-local", p, L.close]); } { const n = openNodeSqlite(); const p = new PdoD1(n); await migrate(p, mig); T2.push(["node:sqlite", p, async () => n.close()]); }
for (const [name, pdo, close] of T2) {
  await pdo.query("INSERT INTO promo_codes (code, phone, type, value, min_order, expires, created) VALUES ('PA','0551111111','pct',10,0,?,?)", [NOW + 999, NOW]);
  const ordIns = "INSERT INTO orders (id, created_at, name, phone, items_text, items, subtotal, fee, total, extra) VALUES (?,?,?,?,?,?,?,?,?,?)";
  const base = async () => ({ o: (await pdo.query("SELECT COUNT(*) FROM orders")).fetchColumn(), a: (await pdo.query("SELECT COUNT(*) FROM audit_log")).fetchColumn(), u: (await pdo.query("SELECT used_order FROM promo_codes WHERE code='PA'")).fetchColumn() });
  /* نجاح كامل */
  await pdo.batch([["UPDATE promo_codes SET used_order=?, used_at=? WHERE code=? AND used_order IS NULL AND expires>? AND phone=?", ["OK1", NOW, "PA", NOW, "0551111111"]], [ordIns, ["OK1", NOW, "زبون", "0551111111", "x", "[]", 1, 0, 1, "{}"]], ["INSERT INTO audit_log (at, actor, role, action, ref, detail) VALUES (?,?,?,?,?,?)", [NOW, "o", "o", "order.create", "OK1", "{}"]]]);
  t.ok(`[${name}] batch ناجح: الرمز مستهلك + طلب + audit معاً`, JSON.stringify(await base()) === JSON.stringify({ o: 1, a: 1, u: "OK1" }));
  await pdo.query("UPDATE promo_codes SET used_order=NULL, used_at=NULL WHERE code='PA'");
  /* فشل في منتصف الدفعة: INSERT طلب بمفتاح مكرر بعد استهلاك الرمز */
  const before = await base(); let err = null;
  try { await pdo.batch([["UPDATE promo_codes SET used_order=?, used_at=? WHERE code=?", ["FAIL1", NOW, "PA"]], [ordIns, ["OK1", NOW, "زبون", "0551111111", "x", "[]", 1, 0, 1, "{}"]], ["INSERT INTO audit_log (at, actor, role, action, ref, detail) VALUES (?,?,?,?,?,?)", [NOW, "o", "o", "order.create", "FAIL1", "{}"]]]); } catch (e) { err = e; }
  const after = await base(); t.ok(`[${name}] فشل منتصف الدفعة (UNIQUE على الطلب) ⇒ استثناء PdoException(23000) ولا أثر: الرمز لم يُستهلك ولا audit`, !!err && err.isUnique && JSON.stringify(before) === JSON.stringify(after), { err: err && err.message.slice(0, 80), before, after });
  /* فشل بقيد CHECK/NOT NULL في الدفعة الثالثة */
  let err2 = null; try { await pdo.batch([["INSERT INTO audit_log (at, actor, role, action) VALUES (?,?,?,?)", [NOW, "x", "r", "a1"]], ["INSERT INTO audit_log (at, actor, role, action) VALUES (?,?,?,?)", [NOW, null, "r", "a2"]]]); } catch (e) { err2 = e; }
  t.ok(`[${name}] فشل NOT NULL في العبارة الثانية يُلغي الأولى`, !!err2 && (await pdo.query("SELECT COUNT(*) FROM audit_log WHERE action IN ('a1','a2')")).fetchColumn() === 0, err2 && err2.message.slice(0, 80));
  /* exec() متعدد العبارات ذرّي أيضاً */
  let err3 = null; try { await pdo.exec("INSERT INTO rl (k,t) VALUES ('e1',1);\nINSERT INTO rl (k,t) VALUES ('e2',NULL);"); } catch (e) { err3 = e; }
  t.ok(`[${name}] PdoD1.exec متعدد العبارات (يُقسَّم ويُنفَّذ batch) ذرّي: فشل الثانية يُلغي الأولى`, !!err3 && (await pdo.query("SELECT COUNT(*) FROM rl WHERE k IN ('e1','e2')")).fetchColumn() === 0);
  /* حدّ 100 عبارة/50: تجربة حجم الدفعة */
  const big = Array.from({ length: 120 }, (_, i) => ["INSERT INTO rl (k,t) VALUES (?,?)", ["big" + i, i]]);
  let sz = null; try { await pdo.batch(big); sz = "120 عبارة قُبلت"; } catch (e) { sz = "رُفضت: " + e.message.slice(0, 80); }
  t.info(`[${name}] دفعة من 120 عبارة`, sz);
  await close();
}

/* ── سباق حقيقي على خادم PHP+SQLite الفعلي (مرجع الأساس) إن توفّر D1POC_PHP_URL ── */
const url = process.env.D1POC_PHP_URL;
if (url) {
  const jar = []; const call = async (route, body, method = "POST", cookie = "") => { const r = await fetch(`${url}/api/index.php?r=${route}`, { method, headers: { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/json", Cookie: cookie }, body: body ? JSON.stringify(body) : undefined }); return { r, j: await r.json().catch(() => ({})) }; };
  const lg = await call("login", { password: "TestPass12345" }); const ck = (lg.r.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
  const phone = "0559" + String(Math.floor(Math.random() * 1e6)).padStart(6, "0"); const pc = await call("promo_create", { phone, type: "percent", value: 10, days: 5 }, "POST", ck); const code = pc.j.code;
  const res = await Promise.all(Array.from({ length: 40 }, (_, i) => call("order", { order: { name: "اختبار " + i, phone, items: [{ id: "p1", n: "x", q: 1, p: 100 }], total: 100, subtotal: 100, promo: code, manual: true } }, "POST", ck)));
  const ok = res.filter((x) => x.r.status === 200).length; const bad = res.filter((x) => x.r.status !== 200).map((x) => ({ status: x.r.status, body: JSON.stringify(x.j).slice(0, 120) })); const ol = await call("orders", null, "GET", ck); const mine = (ol.j.orders || ol.j || []).filter?.((o) => o.phone === phone) || [];
  const used = mine.filter((o) => !(o.extra && o.extra.promo_invalid)).length;
  t.ok(`[PHP+SQLite الحقيقي عبر HTTP] 40 طلباً متزامناً بنفس رمز الخصم: ${ok} طلباً مقبولاً، ومنها بلا promo_invalid = 1 بالضبط`, used === 1 && ok === mine.length, { accepted: ok, rejected: bad, orders_found: mine.length, applied_without_flag: used });
} else t.info("سباق PHP الحقيقي عبر HTTP تخطّاه الاختبار", "لم يُضبط D1POC_PHP_URL");
process.exit(t.done());
