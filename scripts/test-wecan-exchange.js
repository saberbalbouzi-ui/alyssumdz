/* استبدال WeCan: (1) نموذج الطلب اليدوي يعرض «الطلب الأصلي المُسلَّم» ويملأ الزبون منه ويشترطه؛ (2) الإرسال إلى WeCan لا يرسل has_exchange بلا طلب أصلي بل يعرض ملخصاً للنسخ؛ (3) طلب WeCan عادي بلا تغيير. NODE_PATH=/opt/node-tools/node_modules + خادم 8765 */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "dark" }), p = await c.newPage();
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  p.on("pageerror", e => console.log("pageerror", String(e).slice(0, 200)));
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const sl = ms => new Promise(r => setTimeout(r, ms)), out = {}, N = [];
    window.toast = () => { }; Admin.showNotice = (ti, h) => N.push({ ti, h }); Admin.renderOrders = () => { };
    const mk = (id, st, ex) => ({ id, date: new Date().toISOString(), name: "عبد الغني", phone: "0659073414", wilaya: "Alger", commune: "Bab El Oued", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 500, total: 2500, status: st, extra: ex || {} });
    Admin.orders = [mk("D1", "livree"), mk("D2", "livree"), mk("N3", "confirmee", { "🔄 استبدال": "عسل قديم", "🔄 الطلب الأصلي": "WS-ALY-jGne2EBV" }), mk("N4", "confirmee")];
    Admin.trackingOf = o => o.id === "D1" ? { company: "wecan", tracking: "WS-ALY-jGne2EBV" } : o.id === "D2" ? { company: "yalidine", tracking: "YAL1" } : null;
    Admin.activeCompanyKey = () => "wecan"; Admin.enabledCompanyKeys = () => ["wecan"];
    /* 1) النموذج */
    ManualOrder.open({ mode: "copy", order: Admin.orders[3] }); await sl(800);
    const $ = id => document.getElementById(id), xch = $("mo-xch"); out.hasXch = !!xch;
    if (xch) { xch.checked = true; xch.onchange(); }
    const sel = $("mo-xcho"); out.sel = !!sel; out.opts = sel ? [...sel.options].map(o => o.textContent) : [];
    if (sel) { sel.value = "D1"; sel.onchange(); await sl(600); out.filled = { name: $("mo-name").value, phone: $("mo-phone").value, wil: $("mo-wil").value, com: $("mo-com").value, xcht: $("mo-xcht").value }; }
    /* الحفظ بلا اختيار أصلي مرفوض */
    if (sel) { sel.value = ""; $("mo-xcht").value = "قطعة"; await sl(300); $("mo-save").click(); await sl(600); out.err = ($("mo-err") || {}).textContent || ""; }
    const bgm = document.querySelector(".modal-bg.open"); if (bgm) bgm.remove();
    /* 2) الإرسال: استبدال WeCan لا يُرسل */
    let calls = 0; Admin.courierFetch = async () => { calls++; return { ok: true, status: 200, text: "{}" }; };
    Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { wecan: Object.assign({}, (Admin.deliveryCfg || {}).wecan, { enabled: true }) });
    N.length = 0; out.sendX = await Admin._sendOrderToDelivery(2, "wecan"); out.callsX = calls; out.noticeX = N[0] || null;
    /* 3) طلب عادي لا يُمنع بسبب الاستبدال (لا يصل لحاجز الاستبدال) */
    N.length = 0; calls = 0; try { await Admin._sendOrderToDelivery(3, "wecan"); } catch (e) { } out.normalNoticeIsXch = N.some(n => /استبدال WeCan/.test(n.ti));
    return out;
  });
  t("خانة استبدال WeCan تعرض قائمة «الطلب الأصلي» بالمُسلَّمة عبر WeCan فقط (لا ياليدين)", r.hasXch && r.sel && r.opts.length === 2 && /WS-ALY-jGne2EBV/.test(r.opts[1]), r.opts);
  t("اختيار الأصلي يملأ الاسم والهاتف والولاية ويقترح القطعة المرتجعة", r.filled && r.filled.name === "عبد الغني" && r.filled.phone === "0659073414" && r.filled.wil === "Alger" && /عسل/.test(r.filled.xcht), r.filled);
  t("الحفظ بلا طلب أصلي مرفوض برسالة واضحة", /اختر الطلب الأصلي/.test(r.err || ""), r.err);
  t("إرسال استبدال WeCan: لا طلب إلى الشركة، يُعرض ملخص للنسخ باسم الأصلي والقطعة المرتجعة", r.sendX === false && r.callsX === 0 && r.noticeX && /استبدال WeCan/.test(r.noticeX.ti) && /WS-ALY-jGne2EBV/.test(r.noticeX.h) && /عسل قديم/.test(r.noticeX.h) && /ECH-ALY/.test(r.noticeX.h) && !/NaN/.test(r.noticeX.h), r.noticeX);
  t("الطلب العادي لا يُحجب بحاجز الاستبدال", r.normalNoticeIsXch === false, r);
  await b.close(); process.exit(bad ? 1 : 0);
})();
