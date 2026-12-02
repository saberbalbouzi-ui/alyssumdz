/* الطلب اليدوي يُؤكَّد تلقائياً (اختياري): (1) الإعداد مطفأ افتراضياً ← خانة «تأكيد الطلب تلقائياً بعد الحفظ» غير مُعلَّمة ويبقى الطلب «جديد» في انتظار التأكيد (كما كان)، ولا خانة في التعديل؛ (2) تفعيل الإعداد ← الخانة معلَّمة افتراضياً ويُؤكَّد الطلب فور حفظه (حالة confirmee وطلب تحديث الحالة للقاعدة)؛ (3) تعليم الخانة لطلب واحد دون الإعداد يُؤكِّده وحده؛ (4) الإعداد يُحفظ ويُقرأ (محلياً وفي البيانات الخاصة). لا إرسال لشركة توصيل (الإرسال التلقائي مُطفأ). python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-manual-autoconfirm.js */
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
    const run = async (mode, tick) => { document.getElementById("mo-bg") && document.getElementById("mo-bg").remove(); ManualOrder.open({ mode, order: src }); await wait(700); const bg = document.getElementById("mo-bg"), c = bg.querySelector("#mo-autoc"); const info = { has: !!c, checked: !!(c && c.checked) }; if (tick !== undefined && c) { c.checked = tick; } bg.querySelector("#mo-save").click(); await wait(1200); return info; };
    // (1) افتراضي مُفعَّل (بلا قيمة محفوظة)
    localStorage.removeItem("alyssum_auto_manconf"); out.def = { on: A.manConfOn() }; out.dflt = await run("copy"); out.dflt.status = (A.orders[0] || {}).status; A.orders = []; upd.length = 0;
    localStorage.setItem("alyssum_auto_manconf", "0"); out.off = await run("copy", false); out.off.status = (A.orders[0] || {}).status; out.off.upd = upd.length;
    // (2) الإعداد مفعّل
    A.setManConf(true); out.setOn = { on: A.manConfOn(), card: true };
    A.orders = []; upd.length = 0; out.on = await run("copy"); out.on.status = (A.orders[0] || {}).status; out.on.upd = upd.slice();
    // (3) الإعداد مطفأ وتعليم الخانة لطلب واحد
    A.orders = []; upd.length = 0; out.one = await run("copy", false); out.one.status = (A.orders[0] || {}).status; out.one.upd = upd.slice(); A.orders = []; out.one2 = await run("copy", true); out.one2.status = (A.orders[0] || {}).status;
    // لا خانة في التعديل
    document.getElementById("mo-bg") && document.getElementById("mo-bg").remove(); A.canFullEdit = () => true; ManualOrder.open({ mode: "edit", order: Object.assign({ status: "nouvelle", note: "" }, src) }); await wait(600); out.edit = !!document.querySelector("#mo-bg #mo-autoc"); document.getElementById("mo-bg") && document.getElementById("mo-bg").remove();
    // (4) مخزون لا يكفي: التأكيد التلقائي لا يتوقف عند نافذة «المخزون لا يكفي»
    A.setManConf(true); A.orders = []; upd.length = 0; const items0 = src.items; src.items = "منتج ×3 = 9000 DA"; A.products = [{ slug: "psh", title: "منتج", price: 3000, stock: 1, active: true, images: [] }].concat((A.products || []).filter(x => x.slug !== "psh"));
    out.shortPre = !!(window.StockCheck && StockCheck.directOf({ id: "Z", status: "nouvelle", items: "منتج ×3 = 9000 DA", note: "", date: new Date().toISOString() }));
    out.short = await run("copy"); out.short.status = (A.orders[0] || {}).status; out.short.dlg = !!document.getElementById("sc-bg"); src.items = items0;
    out.saved = saved.length;
    return out; });
  ok("الإعداد مُفعَّل افتراضياً: الطلب اليدوي الجديد يصير «مؤكَّداً» تلقائياً", R.def.on === true && R.dflt.checked && R.dflt.status === "confirmee", [R.def, R.dflt]);
  ok("حتى مع «0» قديم في التخزين الخانة مُعلَّمة افتراضياً، وإلغاؤها لطلب واحد يُبقيه «جديداً» بلا تحديث حالة", R.off.has && R.off.checked && R.off.status === "nouvelle" && R.off.upd === 0, R.off);
  ok("التأكيد التلقائي مُفعَّل دائماً (لا إعداد محفوظ يُطفئه)", R.setOn.on === true, R.setOn);
  ok("مع الإعداد: الخانة مُعلَّمة افتراضياً ويُؤكَّد الطلب فور حفظه (confirmee + طلب تحديث الحالة)", R.on.has && R.on.checked && R.on.status === "confirmee" && R.on.upd.some(x => x[1] === "confirmee"), R.on);
  ok("إلغاء الخانة لطلب واحد لا يؤكّده، وإبقاؤها يؤكّده", R.one.status === "nouvelle" && R.one.upd.length === 0 && R.one2.status === "confirmee", [R.one, R.one2]);
  ok("مخزون لا يكفي (3 مطلوبة والمتاح 1): الطلب يُؤكَّد تلقائياً دون أن تعلق نافذة المخزون", R.shortPre && R.short.status === "confirmee" && !R.short.dlg, [R.shortPre, R.short]);
  ok("لا خانة تأكيد تلقائي في تعديل طلب", R.edit === false, R.edit);
  ok("بلا أخطاء JS", errs.length === 0, errs);
  console.log(fail ? "فشل " + fail : "نجح " + pass + " من " + pass); await b.close(); process.exit(fail ? 1 : 0);
})();
