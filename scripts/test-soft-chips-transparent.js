/* حالات «الطلبات المسجلة» (شرائح الحالة وشارات الجدول) شفافة لا تعبئة صلبة في المظهرين. NODE_PATH=/opt/node-tools/node_modules node scripts/test-soft-chips-transparent.js */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 160)); });
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  for (const th of ["white", "glass"]) {
    const R = await p.evaluate(async th => {
      const W = ms => new Promise(r => setTimeout(r, ms)); document.querySelectorAll("#login,#login-box,.login").forEach(e => e.remove()); document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; const A = Admin; document.documentElement.classList.remove("white", "glass"); document.documentElement.classList.add(th);
      const raws = ["Livré", "Sorti en livraison", "Retourné au vendeur", "Tentative échouée", "Pré-expédié", "Retour entrepôt"];
      A.orders = raws.map((r, i) => ({ id: "C" + i, date: new Date().toISOString(), name: "ز" + i, phone: "0550123" + i + "00", wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 1000 DA", total: 1000, status: "expediee", note: "🚚yalidine:yal-" + i, extra: {} })); raws.forEach((r, i) => A.setShipRaw("C" + i, r));
      document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); A.tab("shipped"); await W(2000); document.getElementById("tab-shipped").classList.remove("hidden"); AdminShippedSoft.draw(); await W(800);
      const al = c => { const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(c).backgroundColor); return m ? (m[1].split(",").length > 3 ? parseFloat(m[1].split(",")[3]) : 1) : 0; };
      const cls = /sy-(liv|exp|ret|ret2|try|part)/, chips = [...document.querySelectorAll("#sh-soft .sh-stc button")].filter(x => cls.test(x.className)), st = [...document.querySelectorAll("#sh-soft .sh-t .st")].filter(x => cls.test(x.className));
      const pl = ["st-nouvelle", "st-confirmee", "st-expediee", "st-livree", "st-annulee", "st-echec"].map(k => { const e = document.createElement("span"); e.className = "pill " + k; e.textContent = k; document.body.appendChild(e); const r = [k, al(e)]; e.remove(); return r; });
      return { pills: pl, chips: chips.map(x => [x.className, al(x)]), st: st.map(x => [x.className, al(x)]) }; }, th);
    t(th + ": شرائح الحالة بخلفية شفافة (ألفا ≤ .3)", R.chips.length >= 3 && R.chips.every(x => x[1] <= 0.3), R.chips);
    t(th + ": حالات الطلبات (pill) شفافة في كل الصفحات", R.pills.every(x => x[1] <= 0.3), R.pills);
    t(th + ": شارات الحالة في الجدول شفافة", R.st.length >= 3 && R.st.every(x => x[1] <= 0.3), R.st);
  }
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
