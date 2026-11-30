/* فصل ويكان عن ياليدين في حساب الأرباح: تعريفة ياليدين الرسمية لطلبات ياليدين فقط، نسبة COD وعمولة الإرجاع من إعداد كل شركة، وتصفية الأرباح بشركة واحدة (المالية والربح الحقيقي). NODE_PATH=/opt/node-tools/node_modules */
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
    try { Priv.set = async () => { }; } catch (e) { }
    const ks = Object.keys(Admin.allDeliveryCompanies()), yk = "yalidine", wk = ks.find(k => k === "wecan") || ks.find(k => k !== yk);
    Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { [yk]: { enabled: true, isDefault: false, codPct: 0.75, retFee: 250 }, [wk]: { enabled: true, isDefault: true, codPct: 0, retFee: 0 } });
    Admin.products = [{ slug: "cp1", title: "منتج شركات", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }]; Admin.fin.costs = { cp1: 500 }; Admin.fin.ads = {};
    const w = Admin.wCo("Alger"); Admin.ydFees = { [Admin.fromWilayaId() + "-" + w.id]: { pc: { x: { h: 600, d: 400 } }, retour: 250, cod: 1, ins: 0.5 } };
    const mk = (i, st, co) => ({ id: "C" + i, date: new Date().toISOString(), name: "ز" + i, phone: "0550000" + i, wilaya: "Alger", commune: "x", dtype: "home", items: "منتج شركات ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: st, note: "🚚" + co + ":T" + i });
    Admin.orders = [mk(1, "livree", yk), mk(2, "livree", wk), mk(3, "echec", wk), mk(4, "echec", yk)];
    const o = {}; o.rfY = !!Admin.realFees(Admin.orders[0]); o.rfW = Admin.realFees(Admin.orders[1]) === null;
    o.cod = Admin.coCodPct(Admin.orders[1]) === 0 && Admin.coCodPct(Admin.orders[0]) > 0;
    const all = Admin.computeFinance(0, { co: "all" }).K, y = Admin.computeFinance(0, { co: yk }).K, wc = Admin.computeFinance(0, { co: wk }).K;
    o.nums = { all: all.delivered + "/" + all.failed, y: y.delivered + "/" + y.failed, w: wc.delivered + "/" + wc.failed, sum: Math.round(y.real + wc.real) === Math.round(all.real) };
    Admin.fin.set.retVal = 250; Admin.fin.set.retMode = "val"; o.retW = Admin.retCost(0, Admin.orders[2]) === 0 && Admin.retCost(0, Admin.orders[3]) === 250;      // ويكان: عمولة الإرجاع المضبوطة 0 تُحترم؛ ياليدين بلا إعداد تأخذ قيمة الإعدادات
    Admin.tab("finance"); await new Promise(r => setTimeout(r, 1500)); Admin.renderFinance(true); await new Promise(r => setTimeout(r, 300));
    const sel = document.getElementById("fin-co"); o.sel = sel ? [...sel.options].map(x => x.value) : [];
    sel.value = wk; sel.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); o.finWe = document.getElementById("fin-more").textContent.replace(/\s+/g, " ");
    Admin.openProfit(); await new Promise(r => setTimeout(r, 1500)); const pc = document.getElementById("pf-co"); o.pf = !!pc;
    if (pc) { pc.value = yk; pc.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); o.pfTitle = (document.querySelector("#pf-app h3") || {}).textContent; }
    return o;
  });
  t("تعريفة ياليدين الرسمية لطلب ياليدين فقط (لا لويكان)، ونسبة COD من إعداد كل شركة", r.rfY && r.rfW && r.cod, r);
  t("تصفية الأرباح بشركة: لكل شركة طلباتها ومجموعهما يساوي الكل", r.nums.all === "2/2" && r.nums.y === "1/1" && r.nums.w === "1/1" && r.nums.sum, r.nums);
  t("رسم الإرجاع يُقرأ من إعداد كل شركة: ويكان 0 (كما ضُبط) وياليدين بلا إعداد تأخذ قيمة إعدادات الأرباح", r.retW, r);
  t("قائمة الشركات في صفحة الأرباح (الكل + المفعّلة) وفي الربح الحقيقي، وعنوان البطاقة باسم الشركة", r.sel[0] === "all" && r.sel.length >= 3 && r.pf && /Yalidine|ياليدين|كل|WeCan/.test(r.pfTitle || ""), { sel: r.sel, pf: r.pf, title: r.pfTitle });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
