/* مؤشرات الربح (الرئيسية القسم 5 + صفحة الأرباح): منتج له سعر شراء وآخر بلا سعر؛ الربح المحقق (المسلَّم − المرتجع) منفصل عن المتوقع (المؤكَّد/في الطريق)، وشارة «تقديري/أرقام فعلية» تتبع الموثوقية. الأرقام المتوقعة محسوبة يدوياً هنا. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1600 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), nz = s => String(s).replace(/[\s  ]+/g, " ");
    Admin.deliveryCfg = { yalidine: { enabled: true, codPct: 0.75, retFee: 250 } }; Admin.ydFees = null; Admin.ydActual = {};
    Admin.products = [{ slug: "pa", title: "منتج بسعر شراء", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }, { slug: "pb", title: "منتج بلا سعر شراء", price: 3000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 3000 }], images: [] }];
    Admin.fin.costs = { pa: 600 }; Admin.fin.ads = {}; Admin.fin.adh = []; Admin.fin.oc = {};
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 50, delMode: "val", delVal: 200, retMode: "val", retVal: 250, insMode: "val", insVal: 0, useReal: true, ad: { method: "fixed", a: 0 } });
    const mk = (id, st, slug, price) => ({ id, date: new Date(Date.now() - 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: (slug === "pa" ? "منتج بسعر شراء" : "منتج بلا سعر شراء") + " ×1 = " + price + " DA", subtotal: price, fee: 400, total: price + 400, status: st, note: "" });
    Admin.orders = [mk("A1", "livree", "pa", 2000), mk("A2", "livree", "pa", 2000), mk("B1", "livree", "pb", 3000), mk("A3", "echec", "pa", 2000), mk("A4", "expediee", "pa", 2000), mk("B2", "confirmee", "pb", 3000)];
    Admin.shipRaw = {};
    const grab = async () => { Admin.renderFinance(true); await wait(300); AdminHome.S.days = 30; AdminHome.render(); await wait(500); const card = [...document.querySelectorAll("#ahs5 .ah-card")].find(c => /الربح الصافي المحقق/.test(c.textContent));
      return { home: nz(card ? card.textContent : ""), rel: card && card.querySelector(".ah-rel") ? card.querySelector(".ah-rel").textContent.trim() : "", heroReal: nz(document.querySelector("#fin-hero .fx-net").textContent), heroExp: nz(document.querySelector("#fin-hero .fx-exp").textContent), K: (({ real, exp, revenue, estN }) => ({ real, exp, revenue, estN }))(Admin.computeFinance(30).K) }; };
    const A = await grab();
    // الحالة 2: لكل المنتجات سعر شراء + أرقام الشركة الفعلية لكل طلب
    Admin.fin.costs = { pa: 600, pb: 1000 };
    Admin.orders.forEach(o => { Admin.shipRaw[o.id] = { fin: { fee: 200, price: o.subtotal, tp: 0.75, tr: 250 } }; });
    const B = await grab();
    return { A, B };
  });
  // الحالة 1 (يدوي): A1,A2 = 2400−600−(200+15)−50 = 1535 | B1 = 3400−0−(200+23)−50 = 3127 | A3 مرتجع = −(250+50) = −300 | محقق = 3070+3127−300 = 5897 | متوقع = A4 1535 + B2 3127 = 4662 | إيراد = 2400·2+3400 = 8200 ⟵ هامش 72٪
  t("الحالة 1 (منتج بلا سعر شراء): الربح المحقق 5 897 والمتوقع 4 662 منفصلان، والإيراد 8 200", Math.round(R.A.K.real) === 5897 && Math.round(R.A.K.exp) === 4662 && Math.round(R.A.K.revenue) === 8200, R.A.K);
  t("الحالة 1: بطاقة الرئيسية تعرض 5 897 محققاً و4 662 متوقعاً والهامش 72٪ وشارة «تقديري» وتنبيه «1 منتج بلا سعر شراء»", /5 897 دج/.test(R.A.home) && /ربح متوقع \(قيد التوصيل\)4 662 دج/.test(R.A.home) && /72%/.test(R.A.home) && R.A.rel === "تقديري" && /1 منتج بلا سعر شراء/.test(R.A.home), R.A);
  t("الحالة 1: صفحة الأرباح تفصل البطاقتين (المحقق 5 897 / المتوقع 4 662) وتطابق الرئيسية", /5 897/.test(R.A.heroReal) && /4 662/.test(R.A.heroExp) && !/4 662/.test(R.A.heroReal), { r: R.A.heroReal, e: R.A.heroExp });
  // الحالة 2 (يدوي): B1 = 3400−1000−223−50 = 2127 | محقق = 3070+2127−300 = 4897 | متوقع = 1535 + 2127 = 3662 | هامش = 4897/8200 = 59.7 ⟵ 60٪
  t("الحالة 2 (كل المنتجات لها سعر + أرقام الشركة): المحقق 4 897 والمتوقع 3 662 والإيراد 8 200 (يتغيّر فقط ما يخصّ المنتج المسعَّر)", Math.round(R.B.K.real) === 4897 && Math.round(R.B.K.exp) === 3662 && Math.round(R.B.K.revenue) === 8200 && R.B.K.estN === 0, R.B.K);
  t("الحالة 2: الشارة «أرقام فعلية» وبلا تنبيه «بلا سعر شراء» وبلا «تكلفة توصيل مقدَّرة»، والهامش 60٪", R.B.rel === "أرقام فعلية" && !/بلا سعر شراء:/.test(R.B.home) && !/مقدَّرة/.test(R.B.home) && /60%/.test(R.B.home) && /4 897 دج/.test(R.B.home), R.B);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
