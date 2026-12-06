/* طلب مستورد من الشركة يُحذف إلى السلة: لا يعود طرداً «خارجياً» ولا يُنشأ له طلب تلقائياً من جديد؛ والإنشاء اليدوي والاستعادة يلغيان التجاهل. NODE_PATH=/opt/node-tools/node_modules node scripts/test-ext-ignore.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_ext_parcels"); localStorage.removeItem("alyssum_ext_ign"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const A = Admin, o = {}, KEY = "ecomdelivery"; document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; window.confirm = () => true; window.__sn = A.showNotice; A.showNotice = (t, h) => { o.notice = String(t) + "|" + String(h); };
    A.saveTracking = (ord, k, tr) => { ord.note = (ord.note || "") + " 🚚" + k + ":" + tr; }; A.setShipRaw = () => { }; let seq = 0; API.addOrder = async () => ({ ok: true, id: "N" + (++seq) }); API.updateOrder = () => { }; A.renderStats = A.renderOrders = A.renderShipped = A.refreshTrash = () => { }; A.syncStockForOrder = () => { }; A.products = [];
    A.orders = []; A.trash = []; A.courierFetch = async () => ({ ok: true, status: 200, text: "{}" });
    const row = { tracking: "EC-X1", phone: "0556325698", amount: 2500, client: "نوال", commune: "Adrar", status: "Commande Confirmée", date: new Date().toISOString().slice(0, 19).replace("T", " ") };
    let im = A.importCompanyRows(KEY, [row], { create: true }); await im.created; o.made = A.orders.length;
    const ord = A.orders[0]; o.hasTrk = !!(A.trackingOf(ord) || {}).tracking;
    await A.deleteOrders([ord], { silent: true }); o.afterDel = A.orders.length; o.ign = A.extIgnored(KEY, "EC-X1");
    im = A.importCompanyRows(KEY, [row], { create: true }); await im.created; await A.coAutoCreate(KEY);
    o.afterReimport = A.orders.length; o.ext = (A.extAll()[KEY] || []).length;
    /* إنشاء يدوي صريح يلغي التجاهل */
    A.extSave(KEY, Object.assign({ at: Date.now() }, row)); o.extHidden = (A.extAll()[KEY] || []).length;
    A.coRows = () => [Object.assign({}, row)]; o.ok2 = await A.coCreateOrder(KEY, "EC-X1", false); o.manual = A.orders.length; o.unign = !A.extIgnored(KEY, "EC-X1");
    return o; });
  t("الاستيراد الأول ينشئ الطلب بتتبعه", R.made === 1 && R.hasTrk, R);
  t("الحذف إلى السلة يسجّل الطرد في قائمة التجاهل", R.afterDel === 0 && R.ign === true, R);
  t("إعادة الاستيراد/الإنشاء التلقائي لا تُعيد الطلب ولا الطرد الخارجي", R.afterReimport === 0 && R.ext === 0, R);
  t("طرد مُتجاهَل لا يظهر في قائمة الخارجية حتى لو حُفظ", R.extHidden === 0, R);
  t("الإنشاء اليدوي الصريح يعمل ويلغي التجاهل", R.manual === 1 && R.unign, R);
  const F = await p.evaluate(async () => { const A = Admin; A.showNotice = window.__sn; A.orders = []; A.courierFetch = async () => ({ ok: true, text: "{}" }); const co = A.allDeliveryCompanies().ecomdelivery; const keep = co.cancelRequest; delete co.cancelRequest;
    A.orders = [{ id: "Z1", name: "x", phone: "0555", status: "confirmee", note: "🚚ecomdelivery:EC-Z1", items: "a ×1 = 1 DA", extra: {}, date: new Date().toISOString() }]; await AdminI18n.set("fr", true); await A.deleteOrders([A.orders[0]], {}); await new Promise(r => setTimeout(r, 400)); const el = document.getElementById("notice-modal-bg"); const txt = el ? el.textContent : ""; co.cancelRequest = keep; await AdminI18n.set("ar", true); return { txt: txt.replace(/\s+/g, " ").slice(0, 300), ar: /[\u0600-\u06ff]/.test(txt) }; });
  t("إشعار «ألغِ الطرد عند الشركة» بالفرنسية بلا عربية", /Annulez/.test(F.txt) && !F.ar, F);
  t("لا أخطاء JS", errs.length === 0, errs);
  console.log(bad ? "FAILED " + bad : "ALL OK"); await b.close(); process.exit(bad ? 1 : 0);
})();
