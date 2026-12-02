/* «تحديد الكل» في الطلبات المسجلة (وكل الجداول العامة) ظاهر على المظهر الفاتح: صفوف مظلَّلة بوضوح ومربّعات داكنة. NODE_PATH=/opt/node-tools/node_modules node scripts/test-tablesel-visible.js */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 160)); });
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)); document.querySelectorAll("#login,#login-box,.login").forEach(e => e.remove()); document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; const A = Admin, o = {};
    const mk = i => ({ id: "R" + i, date: new Date().toISOString(), name: "زبون" + i, phone: "0550123" + String(i).padStart(3, "0"), wilaya: "Alger", commune: "Bab", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: "expediee", note: "🚚yalidine:yal-" + i, extra: {} });
    A.orders = Array.from({ length: 8 }, (_, i) => mk(i)); A.orders.forEach(x => A.setShipRaw(x.id, "En livraison"));
    document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); document.documentElement.classList.add("white"); A.tab("shipped"); await W(5000);
    const bar = document.querySelector('.ts-bar[data-ts-for="#ship-table"]'); bar.querySelector("[data-barall]").click(); await W(500);
    const t = document.getElementById("ship-table"), cks = [...t.querySelectorAll("input.ts-ck[data-k]")], td = t.querySelector("tr.ts-sel>td:nth-child(2)");
    o.n = cks.length; o.checked = cks.filter(x => x.checked).length; o.sel = t.querySelectorAll("tr.ts-sel").length; o.shadow = td ? getComputedStyle(td).boxShadow : ""; o.ac = cks[0] ? getComputedStyle(cks[0]).accentColor : "";
    return o; });
  t("تحديد الكل يحدّد كل الصفوف", R.n === 8 && R.checked === 8 && R.sel === 8, R);
  t("التحديد ظاهر: تظليل واضح للصف ومربّع داكن على المظهر الفاتح", /inset/.test(R.shadow) && R.ac === "rgb(21, 128, 61)", R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
