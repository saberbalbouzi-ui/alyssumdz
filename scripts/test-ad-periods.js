/* سجل التفعيل والتعطيل: فترات فعّالة ومعطَّلة بتواريخها وإنفاق كل فترة. NODE_PATH=/opt/node-tools/node_modules node scripts/test-ad-periods.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 900 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, o = {}; window.toast = m => { o.toast = m; }; Priv.set = async () => { };
    A.renderFinance = () => { }; A.renderAds = () => { }; A.products = [{ slug: "pk", title: "الباقة", price: 2000, active: true }]; A.orders = []; const iso0 = A.isoDay.bind(A); A.isoDay = d => d ? iso0(d) : "2026-12-05"; window.confirm = () => true;
    A.fin = A.fin || {}; A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-12-04", name: "حملة" } }; A._adSig = null; A.adRowsInit();
    o.h1 = A.adPeriods(A._adRows[0], 0).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const f = document.createElement("input"), t2 = document.createElement("input"); f.id = "fin-p0-pf"; t2.id = "fin-p0-pt"; f.value = "2026-10-28"; t2.value = "2026-11-30"; document.body.append(f, t2);
    A.adSync = () => { }; await A.adAddPeriod(0); o.n = A.fin.adh.length;
    o.h2 = A.adPeriods(A._adRows[0], 0).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    t2.value = "2026-12-04"; await A.adAddPeriod(0); o.reject = A.fin.adh.length === 1;
    await A.adDelPeriod.call(A, A.fin.adh[0].id) ; o.afterDel = A.fin.adh.length;
    return o; } catch (e) { return { fatal: String(e) }; } });
  console.log(JSON.stringify(R).slice(0, 900));
  t("الفترة الحالية تبدأ 2026-12-04 «الآن» بإنفاق يومين 6,240", R.h1 && /2026-12-04 الآن/.test(R.h1) && /6,240 دج/.test(R.h1), R.h1);
  t("إضافة فترة سابقة 28/10 ← 30/11 تُحفظ", R.n === 1, R);
  t("الفترة السابقة بإنفاق 34 يوماً (106,080) وبينهما فترة معطَّلة 1–3 ديسمبر", /2026-10-28 2026-11-30 34 106,080/.test(R.h2 || "") && /معطَّلة 2026-12-01 2026-12-03/.test(R.h2 || ""), R.h2);
  t("فترة متداخلة مع الحالية تُرفض", R.reject === true, R);
  t("حذف الفترة", R.afterDel === 0, R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); process.exit(bad ? 1 : 0);
})();
