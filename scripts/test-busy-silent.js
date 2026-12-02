/* المزامنة التلقائية الصامتة لا تُظهر شريط «جارٍ التحديث» (كان يغطّي أزرار الأعلى ويعطّل الفتح)، والضغطة اليدوية تُظهره. NODE_PATH=/opt/node-tools/node_modules node scripts/test-busy-silent.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; const A = Admin;
    // دالة syncShipping الملفوفة: نستبدل الأصل ببطيء لنرى الشريط
    A.deliveryCfg = Object.assign({}, A.deliveryCfg, { wecan: { enabled: true, apiKey: "k", apiSecret: "s" } }); A.orders = [{ id: "B1", date: new Date().toISOString(), name: "ز", phone: "0550000001", wilaya: "Alger", commune: "x", dtype: "home", items: "x ×1 = 1 DA", total: 1000, status: "expediee", note: "🚚wecan:WSLOW1" }]; A.courierFetch = async () => { await W(1200); return { ok: false, status: 500, text: "" }; }; const bar = () => !!document.getElementById("busy-box");
    const orig = A.syncShipping; o.wrapped = typeof orig === "function";
    // ضغطة يدوية تُظهر الشريط، ثم استدعاء صامت داخل ضغطة لا يُظهره
    const btn2 = document.createElement("button"); document.body.appendChild(btn2); btn2.addEventListener("click", () => { A.syncShipping(); }); btn2.click(); await W(400); o.manualBar = bar(); for (let i = 0; i < 60 && bar(); i++) await W(500); o.mid = bar();
    const btn = document.createElement("button"); btn.id = "tst"; document.body.appendChild(btn); btn.addEventListener("click", () => { A.syncShipping({ silent: true }); });
    btn.click(); await W(400); o.silentBar = bar(); for (let i = 0; i < 60 && A._shipBusyProbe; i++) await W(500); await W(500); o.after = bar();
    return o; });
  t("الدالة ملفوفة بالشريط", R.wrapped, R);
  t("مزامنة صامتة (silent:true) داخل ضغطة لا تُظهر الشريط", R.silentBar === false, R);
  t("المزامنة اليدوية تُظهره", R.manualBar === true, R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
