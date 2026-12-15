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
    { const bs = [...document.querySelectorAll("#mo-xt [data-xt]")], card = $("mo-xchw"), nm = $("mo-name"), first = document.querySelector("#mo-bg .modal h3");
      out.ui = { btns: bs.map(b => b.dataset.xt), hiddenAtStart: card.classList.contains("hidden"), cardBeforeCustomer: !!(card.compareDocumentPosition(nm) & Node.DOCUMENT_POSITION_FOLLOWING), chooserBeforeCard: !!(document.getElementById("mo-xt").compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING), oldRowGone: !document.querySelector("#mo-bg [id=mo-xch][type=checkbox]:not([hidden])") };
      bs[1].click(); await sl(100); out.ui.afterX = { shown: !card.classList.contains("hidden"), on: bs[1].classList.contains("on") && !bs[0].classList.contains("on"), checked: xch.checked, ttl: first.textContent, prod: $("mo-prodt").textContent, selBeforeCustomer: !!($("mo-xcho").compareDocumentPosition(nm) & Node.DOCUMENT_POSITION_FOLLOWING) };
      bs[0].click(); await sl(100); out.ui.afterN = { hidden: card.classList.contains("hidden"), checked: xch.checked, ttl: first.textContent, prod: $("mo-prodt").textContent }; }
    if (xch) { xch.checked = true; xch.onchange(); }
    const sel = $("mo-xcho"); out.sel = !!sel; out.opts = sel ? [...sel.options].map(o => o.textContent) : [];
    if (sel) { sel.value = "D1"; sel.onchange(); await sl(600); out.filled = { name: $("mo-name").value, phone: $("mo-phone").value, wil: $("mo-wil").value, com: $("mo-com").value, xcht: $("mo-xcht").value, ph: $("mo-xcht").placeholder }; }
    /* الحفظ بلا اختيار أصلي مرفوض */
    if (sel) { sel.value = ""; $("mo-xcht").value = "قطعة"; await sl(300); $("mo-save").click(); await sl(600); out.err = ($("mo-err") || {}).textContent || ""; }
    const bgm = document.querySelector(".modal-bg.open"); if (bgm) bgm.remove();
    /* 2) الإرسال: إنشاء الاستبدال آلياً عبر الواجهة (بمحاكاة ردود WeCan) */
    const saved = []; Admin.saveTracking = (o, c, tk) => saved.push(c + ":" + tk); Admin.setShipRaw = () => { };
    let calls = 0, posts = [], mode = "ok"; const J = (o, st = 200) => ({ ok: st < 300, status: st, text: JSON.stringify(o) });
    Admin.courierFetch = async req => {
      calls++;
      if (req.method === "GET" && /filter%5Bsearch%5D/.test(req.url)) return mode === "noorig" ? J({ data: [] }) : J({ data: [{ id: "u-1", attributes: { uuid: "u-1", tracking_number: "WS-ALY-jGne2EBV" } }] });
      if (req.method === "GET" && /locations\/states/.test(req.url)) return J({ data: [{ id: 16, attributes: { code: "16", name: "Alger" } }, { id: 9, attributes: { code: "09", name: "Blida" } }] });
      if (req.method === "GET") return J({}, 404);
      if (req.method === "POST") { posts.push({ url: req.url, body: JSON.parse(req.body) }); if (mode === "flat") return J({ id: "n-2", type: "orders", attributes: { order_type: "exchange", original_order_id: 7, order_number: "WS-ALY-FLAT1", status: "confirmed" } }, 201); const at = mode === "ok" ? { order_type: "exchange", original_order_id: 7, order_number: "WS-ALY-NEW123" } : mode === "plain" ? { order_type: "normal", order_number: "WS-ALY-ZZZ" } : null; return mode === "reject" ? J({ message: "The product to collect field is required.", errors: { shipping_option: ["required"] } }, 422) : J({ data: { id: "n-1", attributes: at } }, 201); }
      return J({});
    };
    Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { wecan: Object.assign({}, (Admin.deliveryCfg || {}).wecan, { enabled: true, xchApi: "1" }) });
    const run = async m => { mode = m; N.length = 0; calls = 0; posts = []; saved.length = 0; const ok = await Admin._sendOrderToDelivery(2, "wecan"); return { ok, calls, posts: posts.slice(), saved: saved.slice(), n: N.map(x => x.ti + " | " + x.h).join(" ## ") }; };
    out.ok = await run("ok"); out.rej = await run("reject"); out.plain = await run("plain"); out.noorig = await run("noorig"); out.flat = await run("flat");
    /* بلا تفعيل الإعداد التجريبي: لا طلب إلى WeCan أبداً، يظهر الملخص اليدوي فقط */
    Admin.deliveryCfg.wecan.xchApi = ""; out.off = await run("ok"); Admin.deliveryCfg.wecan.xchApi = "1";
    out.sendX = out.ok.ok; out.callsX = out.ok.calls; out.noticeX = null;
    /* 3) طلب عادي لا يُمنع بسبب الاستبدال (لا يصل لحاجز الاستبدال) */
    N.length = 0; calls = 0; try { await Admin._sendOrderToDelivery(3, "wecan"); } catch (e) { } out.normalNoticeIsXch = N.some(n => /استبدال WeCan/.test(n.ti));
    return out;
  });
  t("خانة استبدال WeCan تعرض قائمة «الطلب الأصلي» بالمُسلَّمة عبر WeCan فقط (لا ياليدين)", r.hasXch && r.sel && r.opts.length === 2 && /WS-ALY-jGne2EBV/.test(r.opts[1]), r.opts);
  t("الشكل كواجهة WeCan: خياران «طلب جديد» و«طلب استبدال» في أعلى النموذج، وبطاقة الاستبدال (القائمة أولاً) قبل بيانات الزبون ومخفية افتراضياً", JSON.stringify(r.ui.btns) === '["new","xch"]' && r.ui.hiddenAtStart && r.ui.cardBeforeCustomer && r.ui.chooserBeforeCard && r.ui.oldRowGone, r.ui);
  t("اختيار «طلب استبدال» يُظهر البطاقة ويغيّر العنوان إلى «المنتج الجديد»، والرجوع لـ«طلب جديد» يخفيها ويعيد العناوين", r.ui.afterX.shown && r.ui.afterX.on && r.ui.afterX.checked && /استبدال/.test(r.ui.afterX.ttl) && r.ui.afterX.prod === "المنتج الجديد" && r.ui.afterX.selBeforeCustomer && r.ui.afterN.hidden && !r.ui.afterN.checked && !/استبدال/.test(r.ui.afterN.ttl) && r.ui.afterN.prod === "المنتجات", r.ui);
  t("اختيار الأصلي يملأ الاسم والهاتف والولاية، و«المنتجات المراد استرجاعها» اختيارية (تبقى فارغة ويظهر منتج الأصلي مقترحاً)", r.filled && r.filled.name === "عبد الغني" && r.filled.phone === "0659073414" && r.filled.wil === "Alger" && r.filled.xcht === "" && /عسل/.test(r.filled.ph), r.filled);
  t("الحفظ بلا طلب أصلي مرفوض برسالة واضحة", /اختر الطلب الأصلي/.test(r.err || ""), r.err);
  const okp = r.ok.posts[0] && r.ok.posts[0].body && r.ok.posts[0].body.data && r.ok.posts[0].body.data.attributes;
  t("نجاح: يبحث عن الأصلي ثم يرسل POST /orders بـorder_type=exchange وoriginal_order=UUID وproduct_to_collect", r.ok.ok === true && r.ok.posts.length === 1 && /\/orders$/.test(r.ok.posts[0].url) && okp && okp.order_type === "exchange" && okp.original_order === "u-1" && okp.product_to_collect === "عسل قديم" && okp.total_amount === 2000 && okp.commune_name === "Bab El Oued" && okp.wilaya_name === "Alger" && !("commune" in okp) && okp.wilaya_code === "16" && okp.payment_method === "cod", r.ok);
  t("نجاح: يربط رقم الطلب الجديد ولا يمرّ على /parcels", JSON.stringify(r.ok.saved) === '["wecan:WS-ALY-NEW123"]' && !r.ok.posts.some(x => /parcels/.test(x.url)), r.ok);
  t("رفض 422: لا يربط رقماً، ويعرض الردّ الخام مع الملخص اليدوي", r.rej.ok === false && r.rej.saved.length === 0 && /422/.test(r.rej.n) && /product to collect/.test(r.rej.n) && /كل أخطاء التحقق \(1\)/.test(r.rej.n) && /shipping_option/.test(r.rej.n) && /استبدال WeCan/.test(r.rej.n), r.rej);
  t("طلب أُنشئ لكنه ليس exchange: لا يُربط ويُحذَّر بحذفه", r.plain.ok === false && r.plain.saved.length === 0 && /احذفه/.test(r.plain.n), r.plain);
  t("ردّ بلا غلاف data ({id,type,attributes}) كما يعيده WeCan فعلاً: يُقرأ order_type من attributes ويُربط الرقم", r.flat.ok === true && JSON.stringify(r.flat.saved) === '["wecan:WS-ALY-FLAT1"]' && /order_type=(&quot;|")exchange/.test(r.flat.n), r.flat);
  t("الإنشاء الآلي معطَّل افتراضياً (xchApi فارغ): لا أي طلب إلى WeCan، ويظهر الملخص اليدوي للنسخ", r.off.ok === false && r.off.calls === 0 && r.off.posts.length === 0 && r.off.saved.length === 0 && /استبدال WeCan يُنشأ من لوحتهم|Ajouter une commande/.test(r.off.n), r.off);
  t("الأصل غير موجود عند WeCan: لا POST أبداً", r.noorig.ok === false && r.noorig.posts.length === 0 && /تعذّر العثور/.test(r.noorig.n), r.noorig);
  t("الطلب العادي لا يُحجب بحاجز الاستبدال", r.normalNoticeIsXch === false, r);
  await b.close(); process.exit(bad ? 1 : 0);
})();
