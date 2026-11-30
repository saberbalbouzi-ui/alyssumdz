/* مصاريف خاصة بكل شركة توصيل: تغليف وتوصيل تقديري وتأمين تُضبط من «شركات التوصيل ← إعداد» وتُحسب بها طلبات تلك الشركة وحدها (ياليدين لا تتأثر بإعداد ويكان والعكس)، وفارغ = الإعداد العام. الأرباح (لكل شركة وللكل) والمدفوعات. الأرقام يدوية. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id), out = {};
    Admin.ydFees = null; Admin.ydActual = {};
    Admin.deliveryCfg = { yalidine: { enabled: true, codPct: 0.75, retFee: 250 }, wecan: { enabled: true, isDefault: true, codPct: 0, retFee: 0 } };
    Admin.products = [{ slug: "pe", title: "منتج", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }]; Admin.fin.costs = { pe: 600 }; Admin.fin.ads = {}; Admin.fin.adh = []; Admin.fin.oc = {};
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 50, delMode: "val", delVal: 200, retMode: "val", retVal: 0, insMode: "pct", insVal: 0, useReal: true, ad: { method: "fixed", a: 0 } });
    const mk = (id, co) => ({ id, date: new Date(Date.now() - 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: "livree", note: "🚚" + co + ":T" + id });
    Admin.orders = [mk("Y01", "yalidine"), mk("W01", "wecan")]; Admin.shipRaw = {};
    const K = co => Math.round(Admin.computeFinance(0, { co }).K.real);
    out.base = { y: K("yalidine"), w: K("wecan"), all: K("all"), cy: Admin.carrierCost(Admin.orders[0]), cw: Admin.carrierCost(Admin.orders[1]) };
    // مصاريف ياليدين الخاصة: تغليف 20، توصيل تقديري 300 ثابت، تأمين 1% — وويكان بلا إعداد خاص
    Object.assign(Admin.deliveryCfg.yalidine, { xPack: 20, xDel: 300, xDelMode: "val", xIns: 1, xInsMode: "pct" });
    out.own = { y: K("yalidine"), w: K("wecan"), all: K("all"), cy: Admin.carrierCost(Admin.orders[0]), cw: Admin.carrierCost(Admin.orders[1]), ey: Admin.coExp(Admin.orders[0]), ew: Admin.coExp(Admin.orders[1]) };
    // المدفوعات: توصيل كل شركة المقدَّر وتغليفها
    await AdminPayments.load(); AdminYd.S.rows = [{ tracking: "TY01" }];
    const it = AdminPayments.items().map(x => ({ co: x.co, st: AdminPayments.settle(x) })); out.pay = it.map(x => x.co + ":" + (x.st ? Math.round(x.st.del) : "-"));
    // الواجهة: حقول الإعداد تُملأ وتُحفظ من نافذة الشركة
    Admin.openDeliveryConfig("yalidine"); await wait(300);
    out.ui = { pack: $("dlv-xpack").value, del: $("dlv-xdel").value, delMode: $("dlv-xdelmode").value, ins: $("dlv-xins").value, insMode: $("dlv-xinsmode").value };
    $("dlv-xpack").value = ""; $("dlv-xdel").value = "250"; $("dlv-xdelmode").value = "val"; $("dlv-xins").value = ""; Admin.saveDeliveryConfig(); await wait(300);
    out.saved = (({ xPack, xDel, xDelMode, xIns, xInsMode }) => ({ xPack, xDel, xDelMode, xIns, xInsMode }))(Admin.deliveryCfg.yalidine || {});
    // ترحيل مرة واحدة: الشركات غير الافتراضية تُثبَّت لها المصاريف العامة الحالية
    const M = {}; const g0 = Priv.get, s0 = Priv.set; Priv.get = async (k, d) => (k in M ? M[k] : d); Priv.set = async (k, v) => { M[k] = v; };
    Admin.deliveryCfg = { yalidine: { enabled: true }, wecan: { enabled: true, isDefault: true }, dhd: { enabled: true } };
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 50, delMode: "pct", delVal: 100, insMode: "val", insVal: 7 });
    out.mig1 = await Admin.coExpMigrate(); out.mig = JSON.parse(JSON.stringify(Admin.deliveryCfg));
    Admin.fin.set.packaging = 90; out.mig2 = await Admin.coExpMigrate(); out.afterEdit = { y: Admin.coExp({ note: "🚚yalidine:T1" }).pack, w: Admin.coExp({ note: "🚚wecan:T2" }).pack };
    Priv.get = g0; Priv.set = s0;
    return out;
  });
  // بلا مصاريف خاصة: ياليدين = 2400 − 600 − (200 + 15 COD) − 50 = 1535 | ويكان = 2400 − 600 − 200 − 50 = 1550
  t("أساس بلا مصاريف خاصة: ياليدين 1 535 (COD 0.75٪ الافتراضي) وويكان 1 550 والكل 3 085", R.base.y === 1535 && R.base.w === 1550 && R.base.all === 3085 && R.base.cy === 200 && R.base.cw === 200, R.base);
  // ياليدين بمصاريفها: 2400 − 600 − (300 + 20 تأمين + 15) − 20 = 1445 | ويكان لا تتغير 1550
  t("مصاريف ياليدين الخاصة (تغليف 20، توصيل 300، تأمين 1٪): ياليدين 1 445 وويكان تبقى 1 550 والكل 2 995", R.own.y === 1445 && R.own.w === 1550 && R.own.all === 2995 && R.own.cy === 300 && R.own.cw === 200, R.own);
  t("coExp: ياليدين تأخذ خاصتها، وويكان (بلا إعداد خاص) تأخذ العام (تغليف 50، توصيل 200 ثابت)", R.own.ey.pack === 20 && R.own.ey.delMode === "val" && R.own.ey.delVal === 300 && R.own.ey.insMode === "pct" && R.own.ey.insVal === 1 && R.own.ew.pack === 50 && R.own.ew.delVal === 200 && R.own.ew.insVal === 0, R.own);
  t("المدفوعات: التوصيل المقدَّر لكل شركة من إعدادها (ياليدين 300 | ويكان 200)", R.pay.includes("yalidine:300") && R.pay.includes("wecan:200"), R.pay);
  t("نافذة إعداد الشركة: الحقول تُملأ (20/300/قيمة/1/نسبة) وتُحفظ (تفريغ التغليف والتأمين يعيدهما للعام، والتوصيل 250 ثابت)", R.ui.pack === "20" && R.ui.del === "300" && R.ui.delMode === "val" && R.ui.ins === "1" && R.ui.insMode === "pct" && R.saved.xPack === undefined && R.saved.xDel === 250 && R.saved.xDelMode === "val" && R.saved.xIns === undefined && R.saved.xInsMode === undefined, { ui: R.ui, saved: R.saved });
  t("ترحيل مرة واحدة: ياليدين وDHD تُثبَّت لهما المصاريف العامة الحالية (تغليف 50، توصيل 100٪، تأمين 7 ثابت) وويكان الافتراضية لا تُمسّ، ولا يتكرر، وتعديل التغليف العام إلى 90 يغيّر ويكان (90) ولا يغيّر ياليدين (50)", R.mig1 === true && R.mig.yalidine.xPack === 50 && R.mig.yalidine.xDel === 100 && R.mig.yalidine.xDelMode === undefined && R.mig.yalidine.xIns === 7 && R.mig.yalidine.xInsMode === "val" && R.mig.dhd.xPack === 50 && R.mig.wecan.xPack === undefined && R.mig2 === false && R.afterEdit.y === 50 && R.afterEdit.w === 90, { mig: R.mig, mig2: R.mig2, after: R.afterEdit });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
