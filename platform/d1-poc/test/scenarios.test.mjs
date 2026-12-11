/* البند 9 (أ): سيناريوهات العمليات الأساسية بالاستعلامات الحقيقية المستخرجة من api/index.php (الكتالوج: inventory/sql-catalog.json)
   تُشغَّل بالتطابق على: (1) D1 المحلي (workerd) عبر PdoD1  (2) node:sqlite عبر PdoD1  (3) PHP PDO الأصلي (oracle.php = محرك الحزمة الحقيقي)
   وتُقارَن النتائج خطوة بخطوة (الصفوف، changes، lastInsertId، وقوع خطأ UNIQUE/FK). */
import { openLocalD1 } from "../src/d1-local.mjs"; import { openNodeSqlite } from "../src/d1-shim-nodesqlite.mjs"; import { PdoD1, migrate } from "../src/pdo-d1.mjs"; import { loadMigrations } from "../src/schema.mjs"; import { suite } from "../src/check.mjs";
import { step, derived, runOnPdo, runOnPhp, compareEngines, resetAll } from "./lib/steps.mjs";
const t = suite("scenarios"); const I = "php-edition/api/index.php", S1 = "php-edition/shipping/src/ShippingService.php", CR = "php-edition/shipping/src/ConnectionRepository.php", INT = "php-edition/shipping/integration.php";
const L = (n, k = 0) => [I, n, k];
const { d1, close } = await openLocalD1({ name: "scenarios" }); const pD1 = new PdoD1(d1); await migrate(pD1, loadMigrations());
const nd = openNodeSqlite(); const pNode = new PdoD1(nd); await migrate(pNode, loadMigrations());
const engines = { d1_local: async (s) => { await resetAll(pD1); return runOnPdo(pD1, s); }, node_sqlite: async (s) => { await resetAll(pNode); return runOnPdo(pNode, s); }, php_pdo: (s) => runOnPhp(s) };
const NOW = 1_800_000_000, DAY = 86400;
const AR = ["محمد بن علي", "فاطمة الزهراء", "عبد الرحمن", "أمينة", "يوسف", "خديجة", "إبراهيم", "سلمى"], WIL = ["16 الجزائر", "31 وهران", "25 قسنطينة", "09 البليدة", "19 سطيف"];
const ph = (i) => "05" + String(50000000 + (i % 40) * 1117).padStart(8, "0");

/* ── 1) تسجيل طلب + قراءة مع تصفح وفلترة + تعديل حالة ── */
{
  const S = []; const N = 300;
  for (let i = 0; i < N; i++) S.push(step(L(572), [`S261211-${String(i).padStart(5, "0")}`, NOW - (N - i) * 600, AR[i % 8], ph(i), WIL[i % 5], "بلدية " + (i % 7), i % 3 ? "home" : "stop", i % 3 ? "" : "مكتب " + i, `منتج ${i % 9} ×${1 + (i % 3)}`, JSON.stringify([{ id: "p" + (i % 9), n: "عسل 🍯", q: 1 + (i % 3), p: 2500.5 }]), 2500.5 * (1 + (i % 3)), 400, 2900.5 + (i % 3) * 2500.5, "", 0, JSON.stringify({ src: "web", note: "ملاحظة \"مقتبسة\" و'مفردة'" }), i % 4 ? null : (i % 11) + 1, "iph" + (i % 25)]));
  S.push(step(L(552), [ph(7), NOW - 90 * DAY]));
  S.push(step(L(541), ["iph3", NOW - 90 * DAY])); S.push(step(L(533), ["iph3"]));
  S.push(step(L(789)));                                             /* orders: SELECT * ... LIMIT 2000 (كاملة) */
  S.push(step(L(610), [3]));                                        /* طلبات زبون */
  /* تصفح وفلترة (استعلامات مقترحة للـAPI الجديد، ليست في الكود الحالي ← الاسم proposed) */
  const P = (sql, params) => ({ ref: "proposed", sql, params, mode: "all", expectError: null });
  S.push(P("SELECT id, created_at, name, status FROM orders ORDER BY created_at DESC, id DESC LIMIT 25 OFFSET 50", []));
  S.push(P("SELECT id, created_at FROM orders WHERE (created_at < ? OR (created_at = ? AND id < ?)) ORDER BY created_at DESC, id DESC LIMIT 25", [NOW - 100 * 600, NOW - 100 * 600, "S261211-00200"]));
  S.push(P("SELECT COUNT(*) c, SUM(total) s FROM orders WHERE wilaya = ? AND dtype = ?", ["31 وهران", "home"]));
  S.push(P("SELECT id FROM orders WHERE name LIKE ? ORDER BY id LIMIT 30", ["%فاطمة%"]));
  S.push(P("SELECT json_extract(items,'$[0].n') n, COUNT(*) c FROM orders GROUP BY 1", []));
  /* تعديل الحالة: SELECT قديم + UPDATE ديناميكي (835) + audit (auditAs:211) */
  for (const [id, st] of [["S261211-00005", "confirmee"], ["S261211-00006", "annulee"], ["S261211-00007", "expediee"]]) {
    S.push(step(["php-edition/api/index.php", 822], [id])); S.push(derived(L(835), "UPDATE orders SET status = ?, note = ? WHERE id = ?", [st, "📞1 ❌سبب:غلط", id]));
    S.push(step(L(211), [NOW, "owner", "owner", "order.status", id, JSON.stringify({ from: "nouvelle", to: st })]));
  }
  S.push(step(L(761), ["livree", "S261211-00005"]));
  S.push(step(L(822), ["S261211-00005"])); S.push(step(L(822), ["NO-SUCH"]));
  S.push(step(L(848), ["S261211-00299"])); S.push(step(L(789)));
  const r = await compareEngines(t, "طلبات: تسجيل 300 + قراءة/تصفح/فلترة + تعديل الحالة + حذف", S, engines);
  const base = r.res.php_pdo; const tot = base[S.findIndex((s, i) => s.ref === "index.php:789")].rows.length;
  t.ok("طلبات: الاستعلام 789 يعيد 300 صفاً على المحركات الثلاثة", [r.res.d1_local, r.res.node_sqlite, base].every((x) => x[S.findIndex((s) => s.ref === "index.php:789")].rows.length === 300), tot);
  t.ok("طلبات: ترقيم OFFSET وkeyset يعيدان 25 صفاً", base[N + 5].rows.length === 25 && base[N + 6].rows.length === 25);
}
/* ── 2) رمز خصم: تطبيق (CAS) + زيادة العدّاد + هدية INSERT OR IGNORE + قيد UNIQUE الجزئي ── */
{
  const e = NOW + 30 * DAY, S = [];
  S.push(step(L(693), ["PROMO1", "0551111111", "pct", 10, 5000, e, NOW]));
  S.push(step(L(693), ["PROMO1", "0551111111", "pct", 10, 5000, e, NOW], { expectError: "unique" }));   /* مفتاح أساسي مكرَّر */
  S.push(step(L(693), ["OLD", "0551111111", "fixed", 500, 0, NOW - 10, NOW - DAY]));
  S.push(step(L(566), ["S1", NOW, "PROMO1", NOW, "0552222222"]));       /* هاتف خاطئ ← 0 */
  S.push(step(L(566), ["S1", NOW, "PROMO1", NOW, "0551111111"]));       /* ناجح ← 1 */
  S.push(step(L(566), ["S2", NOW, "PROMO1", NOW, "0551111111"]));       /* مستهلك ← 0 */
  S.push(step(L(566), ["S3", NOW, "OLD", NOW, "0551111111"]));          /* منتهٍ ← 0 */
  S.push(step(L(656), ["PROMO1", "0551111111"]));
  S.push(step(L(673), ["G1", "0553333333", "fixed", 300, 0, e, NOW, "gift", "p1"]));
  S.push(step(L(673), ["G2", "0553333333", "fixed", 300, 0, e, NOW, "gift", "p1"]));   /* نفس (phone,kind) ← يُتجاهل */
  S.push(step(L(673), ["G3", "0553333333", "fixed", 300, 0, e, NOW, "welcome", "p1"]));
  S.push(step(L(670), ["0553333333", "gift"])); S.push(step(L(682), ["0553333333"]));
  S.push(step(L(693), ["G4", "0553333333", "fixed", 1, 0, e, NOW]));      /* kind NULL يُسمح بتعددها */
  S.push(step(L(693), ["G5", "0553333333", "fixed", 1, 0, e, NOW]));
  const r = await compareEngines(t, "رمز خصم: تطبيق + استهلاك مرة واحدة + هدايا + فهرس جزئي", S, engines);
  const b = r.res.php_pdo; t.ok("رمز خصم: التطبيق الناجح changes=1 والمكرَّر/الخاطئ/المنتهي changes=0", [3, 4, 5, 6].map((i) => b[i].changes).join() === "0,1,0,0", [3, 4, 5, 6].map((i) => b[i].changes));
  t.ok("رمز خصم: INSERT OR IGNORE يتجاهل الهدية المكرَّرة (changes=0) والجدول يحوي 2 فقط بـkind", b[9].changes === 0 && b[12].rows.length === 2, [b[9].changes, b[12].rows.length]);
  t.ok("رمز خصم: خطأ المفتاح المكرَّر يُعرَّف UNIQUE على المحركات الثلاثة", [r.res.d1_local, r.res.node_sqlite, b].every((x) => x[1].ok === false && x[1].unique === true));
}
/* ── 3) المتجر: منتج/ملفات (data.js كجدول site_files مقترح) + admin_kv UPSERT بقيمة 300KB عربية + أسئلة + زبائن ── */
{
  const S = [], big = JSON.stringify(Array.from({ length: 1500 }, (_, i) => ({ k: i, n: "سجل مخزون عربي طويل " + i, d: "ملاحظة 🍯 \"x\" 'y' \\ \n سطر" }))); const e = NOW;
  S.push(step(L(783), ["stocklog", big, e])); S.push(step(L(783), ["stocklog", big + " ", e + 1])); S.push(step(L(777), ["stocklog"])); S.push(step(L(783), ["costs", '{"p1":1200}', e]));
  S.push(step(L(400), ["costs"])); S.push(step(L(777), ["costs"]));
  S.push(step(L(507), ["كم سعر العسل؟", "كم سعر العسل", '["/"]', "ar", e]));
  S.push(step(L(507), ["كم سعر العسل؟", "كم سعر العسل", '["/"]', "ar", e], { expectError: "unique" }));  /* فهرس جزئي questions_open */
  S.push(step(L(501), ["كم سعر العسل"])); S.push(step(L(505), ['["/","/p"]', e + 5, 1])); S.push(step(L(872)));
  S.push(step(L(878), [1])); S.push(step(L(507), ["كم سعر العسل؟", "كم سعر العسل", '["/"]', "ar", e + 9]));  /* بعد done يُسمح بمفتوح جديد */
  S.push(step(L(589), ["0550000001", "زبون", "16", "x", "hash", e])); S.push(step(L(589), ["0550000001", "زبون2", "16", "x", "hash", e], { expectError: "unique" })); S.push(step(L(587), ["0550000001"]));
  S.push(step(L(492), ["v1", "/", e])); S.push(step(L(492), ["v1", "/p", e + 3])); S.push(step(L(854), [e - 100]));
  for (let i = 0; i < 30; i++) S.push(step(L(485), ["/" + (i % 3 ? "p" : ""), "v" + (i % 7), i % 2, e - i * DAY]));
  S.push(step(L(863))); S.push(step(L(864))); S.push(step(L(866))); S.push(step(L(867), [e - 10 * DAY])); S.push(step(L(868), [e - 20 * DAY]));
  /* منتج جديد/تعديل: data.js ملف في الحزمة؛ في D1 يصير جدولاً بـCAS على sha (نموذج مقترح، يُنشأ هنا لتجربة النمط لا من الكود) */
  const C = (sql, p, mode = "run") => ({ ref: "proposed", sql, params: p, mode, expectError: null });
  S.push(C("CREATE TABLE IF NOT EXISTS site_files (path TEXT PRIMARY KEY, sha TEXT NOT NULL, content TEXT NOT NULL, updated INTEGER NOT NULL)", []));
  S.push(C("INSERT INTO site_files (path, sha, content, updated) VALUES (?,?,?,?) ON CONFLICT(path) DO NOTHING", ["assets/js/data.js", "sha0", "window.PRODUCTS=[{id:'p1',name:'عسل'}]", e]));
  S.push(C("UPDATE site_files SET content=?, sha=?, updated=? WHERE path=? AND sha=?", ["window.PRODUCTS=[{id:'p1',name:'عسل'},{id:'p2',name:'زيت'}]", "sha1", e + 1, "assets/js/data.js", "sha0"]));
  S.push(C("UPDATE site_files SET content=?, sha=?, updated=? WHERE path=? AND sha=?", ["window.PRODUCTS=[]", "sha2", e + 2, "assets/js/data.js", "sha0"]));   /* sha قديم ← 0 (تعارض مكتشَف) */
  S.push(C("SELECT sha, length(content) l FROM site_files WHERE path=?", ["assets/js/data.js"], "all"));
  const r = await compareEngines(t, "المتجر: kv 300KB UPSERT، أسئلة (فهرس جزئي)، زبائن UNIQUE، زيارات/تحليلات (strftime)، ملف منتجات CAS", S, engines);
  const b = r.res.php_pdo; t.ok("kv: قيمة 300KB عربية محفوظة كاملة بعد UPSERT مرتين على المحركات الثلاثة", [r.res.d1_local, r.res.node_sqlite, b].every((x) => x[2].rows[0].v.length === big.length + 1));
  const i = S.findIndex((s) => s.sql.startsWith("UPDATE site_files") && s.params[1] === "sha2"); t.ok("ملف المنتجات: CAS على sha يكتشف التعارض (changes=0) ويقبل المطابق (1)", b[i - 1].changes === 1 && b[i].changes === 0);
}
/* ── 4) الشحن (قاعدة shipping.sqlite → نفس قاعدة D1): FK، UNIQUE كقفل حجز، AUTOINCREMENT، تجميع JOIN ── */
{
  const S = [], e = "2026-12-11 10:00:00";
  S.push(step([CR, 37], ["pub1", 1, "yalidine", "enc", "k1", null, "h", e, e])); S.push(step([CR, 37], ["pub2", 1, "zr", "enc", "k1", null, "h", e, e]));
  S.push(step([CR, 37], ["pub3", 1, "zr", "enc", "k1", null, "h", e, e], { expectError: "unique" }));     /* UNIQUE(user_id,carrier_code) */
  S.push(step([S1, 22], [1, 1, "ORD1", "yalidine", "pending", 3000, e])); S.push(step([S1, 22], [1, 1, "ORD1", "yalidine", "pending", 3000, e], { expectError: "unique" }));  /* قفل الحجز */
  S.push(step([S1, 22], [99, 1, "ORD9", "yalidine", "pending", 3000, e], { expectError: "fk" }));
  S.push(step([S1, 33], ["trk1", 1])); S.push(step([S1, 25], [1, "ORD1"])); S.push(step([S1, 56], [1, "trk1"]));
  for (let k = 0; k < 6; k++) { S.push(step([S1, 62], [1, "raw" + k, k % 2 ? "delivered" : "in_transit", "h" + (k % 4), e])); }   /* h0..h3 ثم تكرار ← UNIQUE(event_hash) */
  S.push(step([S1, 66], ["delivered", "raw", e, 1])); S.push(step([S1, 74], [1, "delivered", "2000-01-01"]));
  S.push(step([CR, 59], [e, 1, "zr"])); S.push(step([CR, 45], [1, "zr"])); S.push(step([S1, 31], [1], { skipChanges: true })); S.push(step([S1, 22], [1, 1, "ORD2", "yalidine", "pending", 1, e]));
  const r = await compareEngines(t, "شحن: UNIQUE/FK/AUTOINCREMENT/JOIN+GROUP BY (ShippingService/ConnectionRepository)", S, engines);
  const b = r.res.php_pdo; t.ok("شحن: lastInsertId تسلسلي صحيح بعد حذف (AUTOINCREMENT لا يعيد الرقم) = نفس PHP", r.res.d1_local.at(-1).last === b.at(-1).last, b.at(-1));
  t.ok("شحن: أخطاء UNIQUE/FK ظهرت بنفس الشكل في المحركات الثلاثة", [4, 5].every((i) => [r.res.d1_local, r.res.node_sqlite, b].every((x) => x[i].ok === false)) && b[2].unique && b[5].fk);
}
/* ── 5) ملحق: العبارات المنفَّذة فعلياً مأخوذة من الكتالوج (لا مكتوبة بيد) ── */
t.info("العبارات المستعملة من الكتالوج حرفياً (file:line)", "راجع حقل ref في الخطوات؛ العبارات 'proposed' و'*' (مشتقة) مُعلَّمة صراحةً");
await close(); nd.close(); process.exit(t.done());
