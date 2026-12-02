/* حارس التمرير: إعادة رسم صفحة التنبيهات وقوائم أخرى بـinnerHTML لا تحرّك الصفحة، ولا يعارض التمرير المقصود. NODE_PATH=/opt/node-tools/node_modules node scripts/test-scroll-guard.js [off] */
const { chromium, devices } = require("playwright");
(async () => {
  const off = process.argv[2] === "off", b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(o => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } if (o) window.__scrollGuard = 1; }, off);
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)); document.documentElement.style.overflowAnchor = "none"; document.body.style.overflowAnchor = "none"; document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; const A = Admin, o = {};
    const mk = i => ({ id: "A" + i, date: new Date().toISOString(), name: "زبون" + i, phone: "0550123" + String(i).padStart(3, "0"), wilaya: "Alger", commune: "Bab Ezzouar", dtype: "desk", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: "expediee", note: "🚚yalidine:yal-" + i, extra: {} });
    A.orders = Array.from({ length: 30 }, (_, i) => mk(i)); A.orders.forEach((x, i) => A.setShipRaw(x.id, i % 2 ? "En attente du client" : "Tentative échouée"));
    await AdminDlvAlerts.load(); await W(800); AdminDlvAlerts.tick(); await W(300); AdminDlvAlerts.D.cfg.on = true;
    document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); A.tab("alerts"); await W(900);
    const maxY = document.documentElement.scrollHeight - innerHeight; window.scrollTo(0, Math.min(1500, maxY - 200)); await W(500); const y0 = Math.round(scrollY); o.y0 = y0; o.rows = document.querySelectorAll("#dlv-alerts-p .dla-row").length;
    const tr = []; let on = true; const loop = () => { tr.push(Math.round(scrollY)); if (on) requestAnimationFrame(loop); }; loop();
    for (let i = 0; i < 4; i++) { AdminDlvAlerts.tick(); await W(150); } AdminDlvAlerts.draw(); await W(600); on = false; o.trace = [...new Set(tr)];
    // تمرير مقصود بعد إعادة الرسم لا يُعارَض
    const host = document.getElementById("dlv-alerts-p"); host.innerHTML = host.innerHTML; window.scrollTo(0, 0); await W(700); o.prog = Math.round(scrollY);
    return o; });
  console.log(JSON.stringify(R));
  t("صفحة التنبيهات لا تقفز عند التحديث الدوري", R.rows >= 20 && R.trace.every(v => Math.abs(v - R.y0) <= 2), R);
  t("تمرير مقصود إلى الأعلى بعد الرسم لا يُعارَض", R.prog === 0, R);
  t("بلا أخطاء JS", errs.filter(e => !/serviceWorker/.test(e)).length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
