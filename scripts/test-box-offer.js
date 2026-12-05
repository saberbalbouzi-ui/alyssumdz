/* عرض «علبة واحدة» يتبع سعر المنتج تلقائياً في اللوحة والمتجر. NODE_PATH=/opt/node-tools/node_modules node scripts/test-box-offer.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), errs = [], port = process.env.PORT || 8765;
  const route = p => p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  const s = await b.newPage(); s.on("pageerror", e => errs.push(String(e).slice(0, 200))); await route(s);
  await s.goto("http://localhost:" + port + "/index.html", { waitUntil: "commit" }); await s.waitForTimeout(5000);
  const S = await s.evaluate(() => { const bad = PRODUCTS.filter(p => productType(p) === "simple" && (p.offers || []).some(o => (Number(o.qty) || 1) === 1 && !o.free && o.price !== p.price)).map(p => p.slug); const x = PRODUCTS.find(p => p.slug === "pack13"), y = PRODUCTS.find(p => p.slug === "tachouih-pack"); return { bad, pack13: x && x.offers.map(o => [o.qty, o.price]), tach: y && y.offers.map(o => [o.qty, o.price]), p13: x && x.price }; });
  t("المتجر: لا منتج بسيط يخالف عرض علبته الواحدة سعره", S.bad.length === 0, S);
  t("المتجر: العروض الأخرى لا تتغيّر (pack13: 2→28900، 3→30400)", S.pack13 && S.pack13[0][1] === S.p13 && S.pack13[1][1] === 28900 && S.pack13[2][1] === 30400, S);
  const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); }); await route(p);
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + port + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, o = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    o.load = A.products.filter(p => !p.type && (p.offers || []).some(x => (Number(x.qty) || 1) === 1 && !x.free && x.price !== p.price)).length;
    const L = [{ slug: "a", price: 3000, offers: [{ qty: 1, price: 2500 }, { qty: 2, price: 5000 }, { qty: 3, price: 6000, free: 1 }], offersOff: [{ qty: 1, price: 100, at: 0 }] }, { slug: "v", type: "variable", price: 900, offers: [{ qty: 1, price: 1 }] }, { slug: "g", type: "grouped", price: 800, offers: [{ qty: 1, price: 2 }] }];
    A.syncBoxOffers(L); o.a = L[0].offers.map(x => x.price); o.off = L[0].offersOff[0].price; o.v = L[1].offers[0].price; o.g = L[2].offers[0].price;
    A.products = [{ slug: "pk", title: "منتج", price: 2000, active: true, cat: "skin", offers: [{ qty: 1, price: 1500 }, { qty: 2, price: 3500 }], images: [] }]; A.editProduct("pk"); await wait(500);
    const rows = () => [...document.querySelectorAll("#f-offers .offer-row")].map(r => ({ q: r.querySelector(".of-qty").value, p: r.querySelector(".of-price").value, ro: r.querySelector(".of-price").readOnly }));
    o.open = rows(); const fp = document.getElementById("f-price"); fp.value = "2300"; fp.dispatchEvent(new Event("input", { bubbles: true })); o.typed = rows();
    o.collect = A.collectProductForm().offers.map(x => [x.qty, x.price]);
    return o; } catch (e) { return { fatal: String(e) }; } });
  t("اللوحة: عند التحميل لا منتج بسيط يخالف", R.load === 0, R);
  t("syncBoxOffers: علبة واحدة تتبع السعر فقط (والمعطَّلة)، والكميات الأخرى والمجانية كما هي، والمتنوّع/المجمّع لا يتأثران", R.a && R.a[0] === 3000 && R.a[1] === 5000 && R.a[2] === 6000 && R.off === 3000 && R.v === 1 && R.g === 2, R);
  t("نافذة المنتج: صف العلبة الواحدة يأخذ السعر 2000 ويُقفل (readOnly)", R.open && R.open[0].p === "2000" && R.open[0].ro === true && R.open[1].ro === false && R.open[1].p === "3500", R.open);
  t("تغيير سعر المنتج إلى 2300 يغيّر صف العلبة الواحدة فوراً", R.typed && R.typed[0].p === "2300" && R.typed[1].p === "3500", R.typed);
  t("الحفظ: عرض علبة واحدة 2300 والآخر 3500", R.collect && R.collect[0][1] === 2300 && R.collect[1][1] === 3500, R.collect);
  t("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
