/* ربح القطعة (الجدول): «احتياطي المرتجعات» = رسوم الإرجاع فقط لكل طلب مسلَّم؛ بتكلفة إرجاع 0 يكون 0 ولا يُخصم تغليف/إعلان الطلبات الراجعة من ربح القطعة (يبقى في الربح المحقق). بتكلفة إرجاع 250 و4 مسلَّمة و2 راجعة: 250×2÷4 = 125. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    Admin.deliveryCfg = {}; Admin.ydFees = null; Admin.ydActual = {};
    const P = { slug: "pr", title: "منتج", price: 1800, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 1800 }], images: [] }; Admin.products = [P]; Admin.fin.costs = { pr: 600 }; Admin.fin.ads = {}; Admin.fin.adh = []; Admin.fin.oc = {};
    const mk = (id, st) => ({ id, date: new Date(Date.now() - 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = 1800 DA", subtotal: 1800, fee: 400, total: 2200, status: st, note: "" });
    Admin.orders = [mk("D1", "livree"), mk("D2", "livree"), mk("D3", "livree"), mk("D4", "livree"), mk("F1", "echec"), mk("F2", "echec")]; Admin.shipRaw = {};
    const run = rv => { Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 50, delMode: "val", delVal: 200, retMode: "val", retVal: rv, insMode: "val", insVal: 0, useReal: true, ad: { method: "fixed", a: 100 } }); Admin._adCampsC = null; const { per, K } = Admin.computeFinance(0); const sg = Admin.suggestPrice(P, per.pr, K); return { risk: sg.parts.risk, retFee: K.retFeeTotal || 0, loss: Math.round(K.lossTotal || 0), real: Admin.realUnitProfit(P, sg), retLoss: K.parts.retLoss, pack: K.parts.pack, kreal: Math.round(K.real) }; };
    const A = run(0), B = run(250); return { A, B };
  });
  t("تكلفة الإرجاع 0: احتياطي المرتجعات 0 (رغم أن الراجعَين خسّرا تغليفاً وإعلاناً) ولا يدخل في ربح القطعة", R.A.risk === 0 && R.A.retFee === 0 && R.A.loss > 0, R.A);
  t("تكلفة الإرجاع 250 و4 مسلَّمة و2 راجعة: الاحتياطي = 250×2÷4 = 125", R.B.risk === 125 && R.B.retFee === 500, R.B);
  t("ربح القطعة يزيد بفرق الاحتياطي بالضبط (125) عند تصفير تكلفة الإرجاع", R.A.real - R.B.real === 125, { a: R.A.real, b: R.B.real });
  t("«خسارة المرتجعات» في تفصيل الربح = رسوم الإرجاع فقط: 0 بتكلفة إرجاع 0 (وتغليف الراجعَين 2×50 ضمن «التغليف» = 6×50 = 300)، و500 بتكلفة 250؛ والصافي المحقق لا يتغير بنقل التغليف: الفرق بين الحالتين 500 بالضبط", R.A.retLoss === 0 && R.A.pack === 300 && R.B.retLoss === 500 && R.B.pack === 300 && R.A.kreal - R.B.kreal === 500, { a: R.A, b: R.B });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
