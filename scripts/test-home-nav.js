/* الرئيسية: كل زر ومؤشر وتنقّل يفتح الوجهة الصحيحة فعلاً (لا رابط شكلي): نضغط كل عنصر [data-go] و[data-sec] و[data-d] و[data-m] و[data-tb] و[data-adt] وصفوف الطلبات، ونتحقق من الصفحة المفتوحة ومحتواها. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3500)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
    const ks = Object.keys(Admin.allDeliveryCompanies()), wk = ks.find(k => k === "wecan") || ks[0]; Admin.deliveryCfg = { [wk]: { enabled: true, isDefault: true } };
    Admin.products = [{ slug: "n1", title: "منتج منخفض", price: 2000, stock: 2, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }, { slug: "n2", title: "منتج نافد", price: 3000, stock: 0, active: true, cat: "x", offers: [{ qty: 1, price: 3000 }], images: [] }, { slug: "n3", title: "منتج وفير", price: 1000, stock: 90, active: true, cat: "x", offers: [{ qty: 1, price: 1000 }], images: [] }];
    Admin.fin.costs = { n1: 500 }; Admin.fin.ads = { n1: { method: "spend", a: 5000, n: 0, m: 1, from: "2026-11-01", name: "حملة اختبار" } };
    const h = n => new Date(Date.now() - n * 36e5).toISOString(), mk = (id, st, ph, hAgo, note) => ({ id, date: h(hAgo), name: "زبون " + id, phone: ph, wilaya: "Alger", commune: "x", dtype: "home", items: "منتج منخفض ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: st, note: note || "" });
    Admin.orders = [mk("N1", "nouvelle", "0550000001", 80), mk("N2", "nouvelle", "0550000002", 2), mk("D1", "nouvelle", "0550000003", 3), mk("D2", "nouvelle", "0550000003", 2), mk("C1", "confirmee", "0550000004", 5), mk("E1", "expediee", "0550000005", 20, "🚚" + wk + ":TE1"), mk("L1", "livree", "0550000006", 30, "🚚" + wk + ":TL1"), mk("F1", "echec", "0550000007", 40, "🚚" + wk + ":TF1")];
    Admin.shipRaw = { F1: { raw: "Retour à récupérer" } };
    const calls = []; const stub = (obj, name, tag) => { if (!obj) return; obj[name] = function () { calls.push(tag + ":" + [...arguments].map(x => x && x.mode ? x.mode : x).join()); }; };
    stub(typeof ManualOrder !== "undefined" ? ManualOrder : null, "open", "neword"); stub(Admin, "editProduct", "newp"); stub(typeof AdminDup !== "undefined" ? AdminDup : null, "open", "dup"); stub(typeof AdminPreSend !== "undefined" ? AdminPreSend : null, "open", "presend"); stub(typeof AdminSent !== "undefined" ? AdminSent : null, "open", "sent");
    const home = async () => { Admin.tab("home"); await wait(500); AdminHome.render(); await wait(300); };
    await home();
    const out = { gos: [...new Set($$("#ahome [data-go]").map(e => e.dataset.go))], secs: $$("#ahome [data-sec]").length };
    const TAB = { orders: "tab-orders", "orders-new": "tab-orders", merge: "tab-orders", products: "tab-products", finance: "tab-finance", payments: "tab-payments", ads: "tab-ads", shipped: "tab-shipped", returns: "tab-returns", inventory: "tab-inventory", callcenter: "tab-callcenter", delivery: "tab-delivery", pack: "tab-pack", customers: "tab-customers", orphans: "tab-shipped" };
    const STUB = { neword: "neword", newp: "newp", presend: "presend", sent: "sent" };
    out.res = {};
    for (const g of out.gos) {
      await home(); calls.length = 0; const el = $('#ahome [data-go="' + g + '"]'); if (!el) { out.res[g] = "missing"; continue; }
      el.click(); await wait(700);
      if (STUB[g]) { out.res[g] = calls.some(x => x.indexOf(STUB[g]) === 0) ? "ok" : "no-call"; continue; }
      const want = TAB[g]; if (!want) { out.res[g] = "unmapped"; continue; }
      const open = $$('[id^="tab-"]').filter(x => !x.classList.contains("hidden") && x.offsetParent !== null).map(x => x.id);
      out.res[g] = open.includes(want) ? "ok" : "wrong:" + open.join("|");
    }
    // محتوى الوجهة
    await home(); $('#ahome [data-go="orders-new"]').click(); await wait(600); out.newFilter = $("#order-filter-status").value; out.newRows = Admin.getFilteredOrders().length; out.newExpect = Admin.orders.filter(o => o.status === "nouvelle").length;
    await home(); const kp = $$("#ahome .ah-clk"); out.kpiTargets = kp.map(k => k.dataset.go + (k.dataset.all ? ":all" : ""));
    kp.find(k => k.dataset.go === "orders" && k.dataset.all).click(); await wait(600); out.allRows = Admin.getFilteredOrders().length; out.allShip = $("#order-show-shipped").checked; out.allExpect = Admin.orders.length;
    await home(); $('#ahome [data-go="finance"]').click(); await wait(600); out.fin = !!$("#fin-hero .fx-net");
    await home(); $('#ahome [data-go="payments"]').click(); await wait(1500); out.pay = !!$("#pm .ord-head");
    await home(); $('#ahome [data-go="returns"]').click(); await wait(1200); out.ret = !!$("#rt .ord-head");
    await home(); $('#ahome [data-go="ads"]').click(); await wait(900); out.ads = !!$("#ad-sum") && $$("#fin-ads-rows details").length >= 1;
    await home(); $('#ahome [data-go="inventory"]').click(); await wait(1200); out.inv = !!$("#inventory-content");
    // صفوف الطلبات تفتح المعاينة
    await home(); window.__prev = []; const op = Admin.openOrderPreview; Admin.openOrderPreview = i => { window.__prev.push(i); }; const tr = $("#ahome tr[data-o]"); out.rowsN = $$("#ahome tr[data-o]").length; if (tr) { tr.click(); await wait(300); } out.rowOpen = window.__prev.length === 1 && Admin.orders[window.__prev[0]] === tr._o; Admin.openOrderPreview = op;
    // الفترة والمخطط والجدول والحملات
    await home(); const d1 = $('#ahome [data-d="30"]'); d1.click(); await wait(300); out.period = $('#ahome [data-d="30"]').classList.contains("on") && AdminHome.S.days === 30;
    const m1 = $('#ahome [data-msel]'); m1.value = "orders"; m1.dispatchEvent(new Event("change", { bubbles: true })); await wait(300); out.metric = AdminHome.S.metric === "orders" && /تطور الطلبات/.test($("#ahome .fo-ev").textContent);
    $('#ahome [data-tb]').click(); await wait(300); out.table = !!$("#ahome .fo-ev table"); $('#ahome [data-tb]').click(); await wait(200);
    const adt = $('#ahome [data-adt]'); out.adt = !!adt; if (adt) { const was = !!(Admin.fin.ads.n1 && Admin.fin.ads.n1.off); Admin.toggleAdSlug = async s => { window.__tog = s; }; adt.click(); await wait(300); out.adtCall = window.__tog === "n1"; }
    // التنقل بين الأقسام
    await home(); const ids = []; for (const b2 of $$("#ahome [data-sec]")) { b2.click(); await wait(700); const t2 = document.getElementById(b2.dataset.sec).getBoundingClientRect().top; ids.push(b2.dataset.sec + ":" + (t2 > -40 && t2 < 400)); } out.secNav = ids;
    await home(); calls.length = 0; const dp = $("#ahome [data-dup]"); out.dup = !!dp; if (dp) { dp.click(); await wait(200); out.dupCall = calls.some(x => x.indexOf("dup") === 0); }
    return out;
  });
  t("كل [data-go] في الرئيسية له وجهة صحيحة فتحت فعلاً (" + R.gos.length + " زراً: " + R.gos.join(",") + ")", Object.values(R.res).every(v => v === "ok"), R.res);
  t("«الطلبات الجديدة» تفتح الطلبات بفلتر «في انتظار التأكيد» وبعدد صفوف يساوي عددها", R.newFilter === "nouvelle" && R.newRows === R.newExpect && R.newRows > 0, { f: R.newFilter, rows: R.newRows, exp: R.newExpect });
  t("المؤشرات الأربعة: وجهاتها (طلبات/طلبات/انتظار/طلبات) والأول يعرض كل الطلبات حتى المسجَّلة", ["finance", "orders:all", "orders-new"].every(x => R.kpiTargets.includes(x)) && R.allShip && R.allRows === R.allExpect, { k: R.kpiTargets, rows: R.allRows, exp: R.allExpect, ship: R.allShip });
  t("الأرباح والمدفوعات والمرتجعات والحملات والمخزون: تفتح صفحاتها بمحتواها", R.fin && R.pay && R.ret && R.ads && R.inv, { fin: R.fin, pay: R.pay, ret: R.ret, ads: R.ads, inv: R.inv });
  t("صف الطلب غير المسلَّم يفتح معاينة الطلب نفسه", R.rowsN >= 1 && R.rowOpen, { n: R.rowsN, open: R.rowOpen });
  t("أزرار الفترة والمخطط/الطلبات وعرض الجدول وتفعيل الحملة تعمل", R.period && R.metric && R.table && R.adt && R.adtCall, { p: R.period, m: R.metric, t: R.table, a: R.adt, c: R.adtCall });
  t("أزرار شريط الأقسام الخمسة تنقل كل منها إلى قسمه", R.secNav.length === 5 && R.secNav.every(x => /true$/.test(x)), R.secNav);
  t("تنبيه «طلب مكرّر» يفتح مراجعة المكرَّرات", R.dup && R.dupCall, { dup: R.dup, call: R.dupCall });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
