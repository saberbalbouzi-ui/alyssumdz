/* تكلفة المنتجات: حفظ تلقائي عند التعديل بلا زر 💾. NODE_PATH=/opt/node-tools/node_modules node scripts/test-costs-auto.js */
const { chromium } = require("playwright"); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : "  " + JSON.stringify(x))); if (!ok) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 700, height: 1200 } }); const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis|fonts\.gstatic/, r => r.abort()); await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const A = Admin, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}; const sets = [];
    const og = Priv.set.bind(Priv); Priv.set = (k, v) => { sets.push(k); return og(k, v); };
    A.products = [{ slug: "a1", title: "منتج أ", price: 1000, active: true }, { slug: "b2", title: "منتج ب", price: 900, active: true }]; A.fin = A.fin || {}; A.fin.costs = {}; A.fin.cc = {}; A.fin.rcp = A.fin.rcp || {};
    document.getElementById("app").classList.remove("hidden"); A.tab("costs", null); await wait(600);
    A._ccPend = { a1: "bought", b2: "bought" }; A.renderCostCalc(true); await wait(200);
    const inp = document.getElementById("cc0-buy"); out.hasInput = !!inp; if (!inp) return out;
    inp.value = "350"; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); await wait(800);
    out.cost = A.fin.costs.a1; out.saved = sets.includes("costs") && sets.includes("costcalc"); out.mode = (A.fin.cc.a1 || {}).mode;
    out.okMark = (document.getElementById("cc0-ok") || {}).textContent;
    const i2 = document.getElementById("cc1-buy"); i2.value = ""; i2.dispatchEvent(new Event("change", { bubbles: true })); await wait(700); out.emptyKeeps = A.fin.costs.b2 === undefined && !("b2" in A.fin.cc);
    inp.value = "abc"; inp.dispatchEvent(new Event("change", { bubbles: true })); await wait(700); out.badKeeps = A.fin.costs.a1 === 350;
    A.tab("orders", null); await wait(200); A.tab("costs", null); await wait(600); A._ccPend = { a1: "bought" }; A.renderCostCalc(true); await wait(200); out.after = (document.getElementById("cc0-buy") || {}).value;
    return out;
  });
  t("خانة سعر الشراء موجودة", R.hasInput, R);
  t("التعديل يُحفظ تلقائياً (350) في التكلفة والبيانات", R.cost === 350 && R.saved && R.mode === "bought", [R.cost, R.saved, R.mode]);
  t("يظهر «تم الحفظ»", /تم الحفظ/.test(R.okMark || ""), R.okMark);
  t("الخانة الفارغة والقيمة الخاطئة لا تمسح ولا تحفظ تلقائياً", R.emptyKeeps && R.badKeeps, [R.emptyKeeps, R.badKeeps]);
  t("بعد مغادرة الصفحة والعودة يبقى السعر", R.after === "350", R.after);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAILED " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
