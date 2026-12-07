/* تحديثات شركات التوصيل التلقائية: للشركة الافتراضية النشطة فقط، وتتوقف 22:00-08:00، وصامتة، وتبدأ فور تحويل شركة إلى افتراضية */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 900 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const W = m => new Promise(r => setTimeout(r, m)), A = Admin, out = {}, toasts = []; window.toast = m => toasts.push(String(m));
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    const stale = Date.now() - 10 * 864e5;
    A.deliveryCfg = { yalidine: { enabled: true, isDefault: true, apiId: "a", apiToken: "b", prices: { 1: { home: 500, stop: 400 } }, pricesAt: stale, pricesSrc: "api" }, zrexpress_app: { enabled: true, apiKey: "k", tenant: "t", prices: { 1: { home: 600, stop: 450 } }, pricesAt: stale, pricesSrc: "api" } };
    A.saveDeliveryCfgToStorage = () => { }; A.publishShipCo = async () => { }; A.renderDelivery = () => { };
    const realHour = A.coHour, hr = h => { A.coHour = () => h; };
    // 1) نافذة التوقف
    out.paused = [22, 23, 0, 3, 7].map(h => { hr(h); return A.coPaused(); }); out.open = [8, 12, 21].map(h => { hr(h); return A.coPaused(); });
    hr(12); out.okDefault = A.coBgOK("yalidine"); out.okOther = A.coBgOK("zrexpress_app"); hr(23); out.okNight = A.coBgOK("yalidine");
    // 2) تحديث الأسعار: الافتراضية فقط
    const priced = []; A.fetchCompanyPrices = async k => { priced.push(k); }; A.deliveryCfg.yalidine.pricesTry = 0;
    hr(12); await A.refreshStalePrices(); out.pricedDay = priced.slice(); priced.length = 0; hr(23); await A.refreshStalePrices(); out.pricedNight = priced.slice();
    // 3) حالات الطلبات
    const asked = []; A.courierFetch = async req => { asked.push(JSON.stringify(req)); return { ok: false, status: 500, text: "" }; };
    const d = n => new Date(Date.now() - n * 864e5).toISOString(), o = (id, trk) => ({ id, name: "x", phone: "0550000001", wilaya: "Alger", commune: "x", dtype: "home", items: "a ×1 = 1000 DA", subtotal: 1000, fee: 0, total: 1000, status: "expediee", date: d(2), note: trk });
    A.orders = [o("o1", "🚚yalidine:YAL111"), o("o2", "🚚zrexpress_app:ZRR222")]; A.shipRaw = {};
    const dirty = () => { A._syncing = false; A._shipSync = null; asked.length = 0; };
    const sb = document.getElementById("sync-btn"), btn0 = sb ? sb.textContent : null; toasts.length = 0;
    hr(12); dirty(); await A.syncShipping({ silent: true, bg: true }); out.bgDay = { y: asked.some(x => /YAL111/.test(x)), z: asked.some(x => /ZRR222/.test(x)) }; out.btnSame = !sb || sb.textContent === btn0; out.bgToasts = toasts.length;
    hr(23); dirty(); await A.syncShipping({ silent: true, bg: true }); out.bgNight = asked.length;
    hr(23); dirty(); await A.syncShipping({ silent: true, auto: true }); out.autoNight = asked.length;
    hr(23); dirty(); await A.syncShipping({ silent: true }); out.manualNight = { y: asked.some(x => /YAL111/.test(x)), z: asked.some(x => /ZRR222/.test(x)) };
    hr(12); dirty(); await A.syncShipping({ silent: true, auto: true }); out.autoDay = { y: asked.some(x => /YAL111/.test(x)), z: asked.some(x => /ZRR222/.test(x)) };
    // 4) تحويل شركة إلى افتراضية يبدأ كل تحديثاتها فوراً (ولو ليلاً)
    const realSw = A.coSwitchRefresh, sw = []; A.coSwitchRefresh = async k => { sw.push(k); }; A.renderOrders = () => { }; A.renderStats = () => { };
    A.setDefaultCompany("zrexpress_app", true); await W(1800); out.switched = sw.slice(); sw.length = 0; A.setDefaultCompany("zrexpress_app", true); await W(1800); out.same = sw.slice();
    out.nowDefault = A.activeCompanyKey();
    // 5) coSwitchRefresh الفعلي: كل تحديثات الشركة الجديدة فوراً (ولو ليلاً) وبصمت، وبدون شركة أخرى
    A.coSwitchRefresh = realSw; const seq = []; toasts.length = 0; hr(23);
    A.fetchCompanyPrices = async k => { seq.push("prices:" + k); }; A.fetchCommuneFees = async () => { seq.push("communes"); }; A.calibrateCompany = async k => { seq.push("calibrate:" + k); }; A.syncDesksFromCompany = async (k, op) => { seq.push("desks:" + k + (op && op.bg ? ":bg" : "")); };
    A.checkCompanyKeys = async k => { seq.push("keys:" + k); }; A.syncShipping = async op => { seq.push("status" + (op && op.now ? ":now" : "")); };
    await A.coSwitchRefresh("zrexpress_app"); out.seq = seq.slice(); out.swToasts = toasts.length;
    seq.length = 0; await A.coSwitchRefresh("yalidine"); out.seqOther = seq.slice();
    out.hourOk = (() => { A.coHour = realHour; const h = A.coHour(); return Number.isInteger(h) && h >= 0 && h < 24; })();
    return out;
  } catch (e) { return { err: String(e && e.stack || e).slice(0, 400) }; } });
  console.log(JSON.stringify(R));
  if (R.err) bad++; else {
    t("نافذة التوقف 22:00 → 08:00", R.paused.every(Boolean) && R.open.every(x => !x), [R.paused, R.open]);
    t("التحديث للافتراضية النشطة نهاراً فقط", R.okDefault === true && R.okOther === false && R.okNight === false, [R.okDefault, R.okOther, R.okNight]);
    t("تجديد الأسعار: الافتراضية فقط، ولا شيء ليلاً", JSON.stringify(R.pricedDay) === '["yalidine"]' && R.pricedNight.length === 0, [R.pricedDay, R.pricedNight]);
    t("حالات الطلبات الخلفية: شركة الافتراضية فقط", R.bgDay.y === true && R.bgDay.z === false, R.bgDay);
    t("صامتة: لا إشعار ولا تغيير في زر التحديث", R.bgToasts === 0 && R.btnSame, [R.bgToasts, R.btnSame]);
    t("ليلاً: لا مزامنة تلقائية (خلفية أو عند فتح الصفحة)", R.bgNight === 0 && R.autoNight === 0, [R.bgNight, R.autoNight]);
    t("الزر اليدوي يعمل ليلاً ولكل الشركات", R.manualNight.y && R.manualNight.z, R.manualNight);
    t("عند فتح الصفحة نهاراً: الافتراضية فقط", R.autoDay.y && !R.autoDay.z, R.autoDay);
    t("تحويل شركة: أسعار + ولايات وبلديات + مكاتب + مفاتيح + حالات فوراً وبصمت", R.seq.join() === "prices:zrexpress_app,calibrate:zrexpress_app,desks:zrexpress_app:bg,keys:zrexpress_app,status:now" && R.swToasts === 0 && R.seqOther.length === 0 && R.hourOk, [R.seq, R.swToasts, R.seqOther, R.hourOk]);
    t("تحويل شركة إلى افتراضية يطلق تحديثاتها مرة واحدة", JSON.stringify(R.switched) === '["zrexpress_app"]' && R.same.length === 0 && R.nowDefault === "zrexpress_app", [R.switched, R.same, R.nowDefault]);
  }
  t("بلا أخطاء JS", errs.length === 0, errs); await b.close(); console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); process.exit(bad ? 1 : 0);
})();
