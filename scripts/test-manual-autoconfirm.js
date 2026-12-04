/* الطلب اليدوي الجديد يُؤكَّد دائماً بالكود: لا خانة ولا إعداد ولا تلميح؛ يمرّ إلى «مؤكَّد» حتى مع مخزون لا يكفي؛ ولا تأكيد في التعديل. */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 1200 } }); let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : " " + JSON.stringify(x || ""))); };
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("alyssum_auto_send", "0"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => {
    const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    A.deliveryCfg = { wecan: { enabled: true, isDefault: true, prices: {} } }; A.renderStats = () => { }; A.renderOrders = () => { }; A.refreshAlerts = () => { };
    A.orders = []; const saved = [], upd = []; API.addOrder = async o => { saved.push(o); return { ok: true, id: "MAC" + saved.length }; }; API.updateOrder = async (k, id, st) => { upd.push([id, st]); return true; };
    const src = { id: "S1", name: "زبون تجريبي", phone: "0550123456", wilaya: "Ouargla", commune: "Ouargla", dtype: "home", items: "منتج ×1 = 3000 DA", subtotal: 3000, fee: 800, total: 3800, extra: {} };
    const run = async (mode, tick) => { document.getElementById("mo-bg") && document.getElementById("mo-bg").remove(); ManualOrder.open({ mode, order: src }); await wait(700); const bg = document.getElementById("mo-bg"); const info = { has: !!bg.querySelector("#mo-autoc") }; bg.querySelector("#mo-save").click(); await wait(1200); return info; };
    out.noCfg = { fn: typeof A.manConfOn === "undefined" };
    out.on = await run("copy"); out.on.status = (A.orders[0] || {}).status; out.on.upd = upd.slice(); A.orders = []; upd.length = 0;
    out.card = !!document.getElementById("auto-reg-card") && /يُؤكَّد تلقائياً بعد إدخاله/.test(document.getElementById("auto-reg-card").textContent);
    // لا خانة في التعديل
    document.getElementById("mo-bg") && document.getElementById("mo-bg").remove(); A.canFullEdit = () => true; ManualOrder.open({ mode: "edit", order: Object.assign({ status: "nouvelle", note: "" }, src) }); await wait(600); out.edit = !!document.querySelector("#mo-bg #mo-autoc"); document.getElementById("mo-bg") && document.getElementById("mo-bg").remove();
    // (4) مخزون لا يكفي: التأكيد التلقائي لا يتوقف عند نافذة «المخزون لا يكفي»
    A.orders = []; upd.length = 0; const items0 = src.items; src.items = "منتج ×3 = 9000 DA"; A.products = [{ slug: "psh", title: "منتج", price: 3000, stock: 1, active: true, images: [] }].concat((A.products || []).filter(x => x.slug !== "psh"));
    out.shortPre = !!(window.StockCheck && StockCheck.directOf({ id: "Z", status: "nouvelle", items: "منتج ×3 = 9000 DA", note: "", date: new Date().toISOString() }));
    out.short = await run("copy"); out.short.status = (A.orders[0] || {}).status; out.short.dlg = !!document.getElementById("sc-bg"); src.items = items0;
    out.saved = saved.length;
    return out; });
  ok("الطلب اليدوي الجديد يُؤكَّد دائماً بالكود (confirmee + طلب تحديث الحالة) بلا خانة", !R.on.has && R.on.status === "confirmee" && R.on.upd.some(x => x[1] === "confirmee"), R.on);
  ok("لا إعداد ولا خانة ولا تلميح في أي مكان", R.noCfg.fn && !R.card, [R.noCfg, R.card]);
  ok("مخزون لا يكفي (3 مطلوبة والمتاح 1): الطلب يُؤكَّد تلقائياً دون أن تعلق نافذة المخزون", R.shortPre && R.short.status === "confirmee" && !R.short.dlg, [R.shortPre, R.short]);
  ok("لا خانة تأكيد تلقائي في تعديل طلب", R.edit === false, R.edit);
  ok("بلا أخطاء JS", errs.length === 0, errs);
  console.log(fail ? "فشل " + fail : "نجح " + pass + " من " + pass); await b.close(); process.exit(fail ? 1 : 0);
})();
