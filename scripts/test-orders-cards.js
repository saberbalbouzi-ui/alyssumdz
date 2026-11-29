/* بطاقات صفحة الطلبات العلوية أزرار: «طلبات اليوم» تعرض بالضبط ما تعدّه (حتى المسجَّل منها)، و«في انتظار التأكيد»، و«إجمالي الطلبات»؛ وفلتر التاريخ يقرأ اليوم المحلي. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3500));
    const now = Date.now(), mk = (id, st, hoursAgo, note) => ({ id, date: new Date(now - hoursAgo * 36e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: st, note: note || "" });
    const h = new Date().getHours() + 0.2;      // طلبات «اليوم» ضمن ساعات اليوم المحلي
    Admin.orders = [mk("T1", "nouvelle", 0.1), mk("T2", "confirmee", Math.min(h, 1)), mk("T3", "expediee", Math.min(h, 0.5), "🚚wecan:WC3"), mk("T4", "livree", Math.min(h, 0.3), "🚚wecan:WC4"), mk("O1", "confirmee", 72), mk("O2", "nouvelle", 96)];
    Admin.tab("orders"); await new Promise(r => setTimeout(r, 1800));
    const $ = s => document.querySelector(s), val = id => +document.getElementById(id).textContent, lab = () => document.getElementById("orders-count-label").textContent;
    const o = { today: val("os-today"), total: val("os-total"), wait: val("os-wait") };
    const cards = [...document.querySelectorAll("#ord-stats .os")]; o.btns = cards.map(e => e.dataset.k).join();
    cards[1].click(); await new Promise(r => setTimeout(r, 500)); o.todayLab = lab(); o.todayRows = Admin.getFilteredOrders().length;
    cards[2].click(); await new Promise(r => setTimeout(r, 500)); o.waitLab = lab(); o.waitRows = Admin.getFilteredOrders().length;
    cards[0].click(); await new Promise(r => setTimeout(r, 500)); o.allLab = lab(); o.allRows = Admin.getFilteredOrders().length;
    o.noOver = document.documentElement.scrollWidth <= innerWidth + 1; return o;
  });
  t("البطاقات الأربع أزرار (الكل/اليوم/الانتظار/الطريق)", r.btns === "all,today,wait,way", r);
  t("الضغط على «طلبات اليوم» يعرض القائمة بعدد ما تعدّه البطاقة (حتى المسجَّل والمُسلَّم منها)", r.today === 4 && r.todayRows === r.today && new RegExp("^" + r.today + " من").test(r.todayLab.trim()), r);
  t("«في انتظار التأكيد» تعرض ما تعدّه، و«إجمالي الطلبات» تعرض الكل", r.waitRows === r.wait && r.allRows === r.total, r);
  t("بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close(); process.exit(bad ? 1 : 0);
})();
