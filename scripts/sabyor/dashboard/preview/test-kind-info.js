// يختبر SBD.kindInfo (عرض نوع الموقع في لوحة المدير) بمعزل عن المتصفح: يطابق قواعد منصة/tools/resolve-site-kind.py للحالات الأربع.
const fs = require("fs"), src = fs.readFileSync(__dirname + "/../dash-views-a.js", "utf8");
const i = src.indexOf("var KINDS = "), j = src.indexOf("function kindLabel"); if (i < 0 || j < 0) { console.log("✗ لم يوجد kindInfo"); process.exit(1); }
const SBD = {}; new Function("SBD", src.slice(i, j))(SBD);
let n = 0, f = 0; const ok = (m, c) => { n++; if (!c) { f++; console.log("✗", m); } else console.log("✓", m); };
const S = "s1", site = (st = "active") => ({ id: S, status: st });
const tk = (k, o = {}) => Object.assign({ site_id: S, kind: "site_create", status: "new", created_at: "2026-12-20T10:00:00Z", num: 1, payload: { new: { kind: k } } }, o);
const run = (t, st) => SBD.kindInfo(site(st), t);
for (const k of ["web", "physical", "digital", "ask"]) { const r = run([tk(k)]); ok(k + " مسجَّل ⇒ ok", r.state === "ok" && r.kind === k); }
ok("لا تذكرة ⇒ missing", run([]).state === "missing" && run([]).kind === null);
ok("كل التذاكر مرفوضة ⇒ missing", run([tk("web", { status: "rejected" })]).state === "missing");
ok("تذكرة لموقع آخر لا تُحتسب ⇒ missing", run([tk("web", { site_id: "other" })]).state === "missing");
ok("تذكرة غير site_create لا تُحتسب ⇒ missing", run([tk("web", { kind: "support" })]).state === "missing");
ok("نوع مفقود ⇒ missing", run([tk(null, { payload: { new: { name: "x" } } })]).state === "missing");
ok("نوع غير صالح shop ⇒ missing ولا يُخمَّن", run([tk("shop")]).state === "missing" && run([tk("shop")]).kind === null);
ok("حمولة نصية تالفة ⇒ missing", run([tk("web", { payload: "x" })]).state === "missing");
ok("WEB بأحرف كبيرة ⇒ normalize (يحتاج تثبيتاً) لا ok", run([tk("WEB")]).state === "normalize" && run([tk("WEB")]).kind === "web");
ok(" web بمسافات ⇒ normalize", run([tk(" web ")]).state === "normalize");
ok("تذكرتان بنوعين صالحين مختلفين ⇒ conflict", run([tk("web", { created_at: "2026-12-21T00:00:00Z", num: 2 }), tk("physical")]).state === "conflict");
ok("تذكرتان بالنوع نفسه ⇒ ok", run([tk("web", { created_at: "2026-12-21T00:00:00Z", num: 2 }), tk("web")]).state === "ok");
ok("الأحدث صالح والأقدم تالف ⇒ conflict (لا نختار بالتخمين)", run([tk("web", { created_at: "2026-12-21T00:00:00Z", num: 2 }), tk(null, { payload: {} })]).state === "conflict");
ok("المرفوضة لا تُدخَل في التعارض", run([tk("web", { created_at: "2026-12-21T00:00:00Z" }), tk("physical", { status: "rejected" })]).state === "ok");
for (const st of ["suspended", "deleting", "deleted"]) ok("حالة " + st + " ⇒ blocked", run([tk("web")], st).blocked === true);
ok("active ⇒ ليس blocked", run([tk("web")]).blocked === false);
console.log(`\n${n} فحصاً، ${f} فشل`); process.exit(f ? 1 : 0);
