/* الأرباح: موثوقية الربح (أرقام فعلية/تقديري) في البطاقة الرئيسية وتفصيل «من أين جاء الربح»، والبنود غير المحققة منفصلة، وبطاقة نقطة التعادل بحالتها، وتنبيه «منتجات بلا سعر شراء» مع فلتر. نفس بيانات test-home-profit (الأرقام محسوبة يدوياً هناك). NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1700 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), nz = s => String(s == null ? "" : s).replace(/[\s  ]+/g, " ").trim(), $ = id => document.getElementById(id);
    Admin.deliveryCfg = { yalidine: { enabled: true, codPct: 0.75, retFee: 250 } }; Admin.ydFees = null; Admin.ydActual = {};
    Admin.products = [{ slug: "pa", title: "منتج بسعر شراء", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }, { slug: "pb", title: "منتج بلا سعر شراء", price: 3000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 3000 }], images: [] }, { slug: "pc", title: "منتج بلا سعر ولا مبيعات", price: 1000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 1000 }], images: [] }];
    Admin.fin.costs = { pa: 600 }; Admin.fin.ads = {}; Admin.fin.adh = []; Admin.fin.oc = {};
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 50, delMode: "val", delVal: 200, retMode: "val", retVal: 250, insMode: "val", insVal: 0, useReal: true, ad: { method: "fixed", a: 0 } });
    const mk = (id, st, slug, price) => ({ id, date: new Date(Date.now() - 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: (slug === "pa" ? "منتج بسعر شراء" : "منتج بلا سعر شراء") + " ×1 = " + price + " DA", subtotal: price, fee: 400, total: price + 400, status: st, note: "" });
    Admin.orders = [mk("A1", "livree", "pa", 2000), mk("A2", "livree", "pa", 2000), mk("B1", "livree", "pb", 3000), mk("A3", "echec", "pa", 2000), mk("A4", "expediee", "pa", 2000), mk("B2", "confirmee", "pb", 3000)]; Admin.shipRaw = {};
    const grab = async () => { Admin.renderFinance(true); await wait(300); const own = e => e ? nz(e.textContent) : ""; return { hero: own(document.querySelector("#fin-hero .fx-net")), badge: own(document.querySelector("#fin-hero .fx-net .fx-rel")), more: own($("fin-more")), why: own($("fin-why")), whyBadge: own(document.querySelector("#fin-why summary .fx-rel")), be: own($("fin-be")), beOk: !!document.querySelector("#fin-be b.ok"), unp: own($("fin-unp")), unpHidden: $("fin-unp").hidden, rows: document.querySelectorAll("#fin-table tr:not(.hd)").length, K: (({ real, exp }) => ({ real, exp }))(Admin.computeFinance(30).K) }; };
    const A = await grab();
    Admin.finUnpFilter(); await wait(300); const filt = { rows: document.querySelectorAll("#fin-table tr:not(.hd)").length, names: [...document.querySelectorAll("#fin-table tr:not(.hd) .fx-pn b")].map(x => x.textContent.trim()).join("|"), btn: nz(document.querySelector("#fin-unp button").textContent) }; Admin.finUnpFilter(); await wait(200);
    Admin.fin.set = Object.assign({}, Admin.fin.set, { ad: { method: "fixed", a: 100 } }); const A2 = await grab();
    Admin.fin.set = Object.assign({}, Admin.fin.set, { ad: { method: "fixed", a: 0 } });
    Admin.fin.costs = { pa: 600, pb: 1000, pc: 300 }; Admin.orders.forEach(o => { Admin.shipRaw[o.id] = { fin: { fee: 200, price: o.subtotal, tp: 0.75, tr: 250 } }; });
    const B = await grab();
    return { A, filt, A2, B };
  });
  // يدوياً (كما في test-home-profit): محقق 5 897 | متوقع 4 662 (قيد التوصيل 2: A4 + B2)
  t("منتج بلا سعر شراء مبيع: الشارة «تقديري» على بطاقة الصافي وفي تفصيل الربح، ورقم الصافي 5 897 باقٍ", R.A.badge === "تقديري" && R.A.whyBadge === "تقديري" && /5 897 دج/.test(R.A.hero), R.A);
  t("شريط «الرقم تقديري: 1 منتج مباع بلا سعر شراء» ولا يعدّ المنتج بلا سعر ولا مبيعات (pc)", /الرقم تقديري: 1 منتج مباع بلا سعر شراء/.test(R.A.more) && !/نهائي/.test(R.A.more), R.A.more);
  t("تفصيل الربح: صف «ربح متوقع قيد التوصيل (2 طلب) … 4 662» منفصل وبعد الصافي (لا يدخل فيه)", /= صافي الربح المحقق\s*5 897 دج/.test(R.A.why) && /ربح متوقع قيد التوصيل \(2 طلب\) — غير محقق ولا يدخل في الصافي\s*4 662 دج/.test(R.A.why) && R.A.why.indexOf("= صافي الربح المحقق") < R.A.why.indexOf("ربح متوقع قيد التوصيل"), R.A.why);
  t("تنبيه المنتجات بلا سعر: «2 منتج بلا سعر شراء (منها 1 بيعت…)» والفلتر يعرض pb وpc فقط ثم يعود", !R.A.unpHidden && /2 منتج بلا سعر شراء/.test(R.A.unp) && /منها 1 بيعت/.test(R.A.unp) && R.filt.rows === 2 && /منتج بلا سعر شراء/.test(R.filt.names) && /عرض كل المنتجات/.test(R.filt.btn) && R.A.rows >= 3, { unp: R.A.unp, filt: R.filt, rows: R.A.rows });
  t("نقطة التعادل: بلا إنفاق إعلاني ⟵ «لا إنفاق إعلاني محتسب»، ومع إنفاق ⟵ يذكر مبلغه وإما «ينقصك» أو «بلغتها» وشارة «تقديري» ما دام الصافي تقديرياً", /لا إنفاق إعلاني محتسب/.test(R.A.be) && /الإنفاق [\d ]+ دج/.test(R.A2.be) && /ينقصك|بلغتها/.test(R.A2.be) && /تقديري/.test(R.A2.be), { a: R.A.be, a2: R.A2.be });
  // الحالة 2 (كل المنتجات مسعَّرة + أرقام الشركة): محقق 4 897 | متوقع 3 662
  t("كل المنتجات لها سعر وبأرقام الشركة: «أرقام فعلية» و«الرقم نهائي» والتنبيه مخفي والصافي 4 897", R.B.badge === "أرقام فعلية" && /الرقم نهائي/.test(R.B.more) && R.B.unpHidden && /4 897 دج/.test(R.B.hero) && /ربح متوقع قيد التوصيل \(2 طلب\) — غير محقق ولا يدخل في الصافي\s*3 662 دج/.test(R.B.why), R.B);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
