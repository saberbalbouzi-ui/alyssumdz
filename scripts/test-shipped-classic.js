/* «الطلبات المسجلة»: القائمة القديمة (الأعمدة: Tracking/الحالة/الاسم/البلدية/الولاية/Stop Desk/Action) هي الافتراضية، واسم شركة التوصيل تحت التتبع دائماً وشارة SD بجانب الاسم. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => { document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.getElementById("login-box") && document.getElementById("login-box").classList.add("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const mk = (id, st, co, trk, name, w, dt) => ({ id, date: new Date().toISOString(), name, phone: "0550000" + id.slice(-3), wilaya: w, commune: "x", dtype: dt, desk: dt === "stop" ? "مكتب" : "", items: "عسل ×1", subtotal: 2000, fee: 0, total: 2000, status: st, note: "🚚" + co + ":" + trk });
    Admin.orders = [mk("S1", "expediee", "yalidine", "yal-1", "علي", "Alger", "stop"), mk("S2", "expediee", "yalidine", "yal-2", "سمير", "Oran", "home")]; Admin.orders[1].extra = { "🚚 الناقل": "ZR" };
    Admin.tab("shipped"); await new Promise(r => setTimeout(r, 800)); Admin.tab("shipped"); await new Promise(r => setTimeout(r, 1500));
    const cosFold = { closed: getComputedStyle(document.getElementById("sh-chips")).display === "none", n: (document.getElementById("sh-cn") || {}).textContent }; document.querySelector("#sh-soft .sh-cosh").click(); await new Promise(r => setTimeout(r, 200)); cosFold.open = getComputedStyle(document.getElementById("sh-chips")).display !== "none"; const soft = !!document.getElementById("sh-soft"), shRows = [...document.querySelectorAll("#sh-body tr")].map(x => ({ co: (x.querySelector("td.trk small.co") || {}).textContent || "", sd: !!x.querySelector("td.cu em.sd"), name: (x.querySelector("td.cu b") || {}).textContent || "" })); Admin.tab("orders"); await new Promise(r => setTimeout(r, 800)); const sc = document.getElementById("order-show-shipped"); if (sc) sc.checked = true; try { Admin.applyOrderFilters(); } catch (e) { } await new Promise(r => setTimeout(r, 600));
    const rows = [...document.querySelectorAll("#orders-table tr")].filter(x => x.querySelector(".nm"));
    let prev = ""; try { Admin.openOrderPreview(Admin.orders.findIndex(o => o.id === "S2")); await new Promise(r => setTimeout(r, 500)); prev = (document.getElementById("ord-prev-b") || {}).textContent || ""; } catch (e) { prev = "ERR " + e.message; }
    return { cosFold, shRows, prev: /شركة التوصيل/.test(prev) && /Yalidine · ZR/.test(prev), soft, rows: rows.length, co: rows.map(x => (x.querySelector(".o-src.co") || {}).textContent || ""), sd: rows.map(x => !!x.querySelector(".o-src.sd")), names: rows.map(x => x.querySelector(".nm b").textContent) };
  });
  t("صف «شركات التوصيل» في الطلبات المسجلة مطوي افتراضياً بعدّاد ويُفتح بالنقر", r.cosFold.closed && r.cosFold.open && Number(r.cosFold.n) >= 1, r.cosFold);
  const h1 = r.shRows.find(x => /علي/.test(x.name)), h2 = r.shRows.find(x => /سمير/.test(x.name));
  t("«الطلبات المسجلة»: التصميم الحالي مفعَّل، وكل صف يحمل اسم الشركة (والناقل) تحت التتبع وSD لطلب المكتب فقط", r.soft && h1 && h2 && /Yalidine/.test(h1.co) && /Yalidine · ZR/.test(h2.co) && h1.sd && !h2.sd, r);
  const i1 = r.names.indexOf("علي"), i2 = r.names.indexOf("سمير");
  t("الطلب يحمل اسم شركة التوصيل والناقل المختار في نموذجه (قائمة الطلبات + معاينة الطلب)، وSD لطلب المكتب فقط", i1 >= 0 && i2 >= 0 && /Yalidine/.test(r.co[i1]) && /Yalidine · ZR/.test(r.co[i2]) && r.sd[i1] && !r.sd[i2] && r.prev, r);
  await b.close(); process.exit(bad ? 1 : 0);
})();
