/* رسم الإرجاع يتبع الإعدادات في كل الحالات: ويكان 0 (رغم أن الطرد يحمل taxe_retour = 3) وياليدين 250 من إعدادها، وشركة بلا ضبط تأخذ الإعداد العام (0) لا رقم الطرد. الأرباح («خسارة المرتجعات») والمدفوعات. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    Admin.ydFees = null; Admin.ydActual = {};
    Admin.products = [{ slug: "pr", title: "منتج", price: 2000, stock: 9, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }]; Admin.fin.costs = { pr: 600 }; Admin.fin.ads = {}; Admin.fin.adh = []; Admin.fin.oc = {};
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 0, retPack: 0, delMode: "val", delVal: 200, retMode: "val", retVal: 0, insMode: "pct", insVal: 0, useReal: true, ad: { method: "fixed", a: 0 } });
    const mk = (id, co) => ({ id, date: new Date(Date.now() - 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: "echec", note: "🚚" + co + ":T" + id });
    Admin.orders = [mk("W1", "wecan"), mk("Y1", "yalidine")]; Admin.shipRaw = { W1: { raw: "failed", fin: { fee: 0, price: 2000, tp: 0, tr: 3 } }, Y1: { raw: "Retourné au vendeur", fin: { fee: 0, price: 2000, tp: 0.75, tr: 250 } } };
    const ret = co => Math.round(Admin.computeFinance(0, { co }).K.parts.retLoss);
    const out = { set: {}, unset: {} };
    Admin.deliveryCfg = { yalidine: { enabled: true, retFee: 250 }, wecan: { enabled: true, isDefault: true, retFee: 0 } };
    out.set = { w: ret("wecan"), y: ret("yalidine"), all: ret("all"), fee: Admin.retFeeSet(Admin.orders[0]), feeY: Admin.retFeeSet(Admin.orders[1]) };
    AdminYd.S.rows = [{ tracking: "TY1" }]; await AdminPayments.load(); const st = x => { const it = AdminPayments.items().find(i => String(i.id) === x); return it ? AdminPayments.settle(it) : null; };
    const sw = st("W1"), sy = st("Y1"); out.pay = { w: sw ? Math.round(sw.ret) : "-", y: sy ? Math.round(sy.ret) : "-" };
    Admin.deliveryCfg = { yalidine: { enabled: true, retFee: 250 }, wecan: { enabled: true, isDefault: true } };
    out.unset = { w: ret("wecan"), fee: Admin.retFeeSet(Admin.orders[0]) };
    return out;
  });
  t("ويكان بإرجاع مضبوط 0: «خسارة المرتجعات» 0 رغم أن الطرد يحمل taxe_retour = 3؛ وياليدين (مضبوطة 250) 250؛ والكل 250", R.set.w === 0 && R.set.y === 250 && R.set.all === 250 && R.set.fee === 0 && R.set.feeY === 250, R.set);
  t("المدفوعات: رسم إرجاع ويكان 0 وياليدين 250", R.pay.w === 0 && R.pay.y === 250, R.pay);
  t("ويكان بلا ضبط لرسم الإرجاع: يتبع الإعداد العام (0) لا رقم الطرد (3)", R.unset.w === 0 && R.unset.fee === null, R.unset);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
