/* الإرسال إلى شركة لها فحص وصول (WeCan): الحالة «بانتظار التحقق من الشركة» ثم مزامنة تلقائية وتنبيه صريح بما لم يصل. NODE_PATH=/opt/node-tools/node_modules + خادم 8765 */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "dark" }), p = await c.newPage();
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "dark"); } catch (e) { } });
  p.on("pageerror", e => console.log("pageerror", String(e).slice(0, 160)));
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const sl = ms => new Promise(r => setTimeout(r, ms)), out = {}, N = [];
    const mk = (id, st) => ({ id, date: new Date().toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: st });
    Admin.orders = [mk("A1", "expediee"), mk("B2", "expediee"), mk("C3", "expediee"), mk("D4", "expediee")];
    window.toast = () => { }; Admin.showNotice = (ti, h) => N.push({ ti, h }); Admin.renderOrders = () => { };
    Admin.trackingOf = o => ({ company: "wecan", tracking: "T" + o.id }); Admin.shipRaw = {};
    const mkRaw = (id, raw) => { Admin.shipRaw[id] = { raw, ts: Date.now() }; };
    Admin._pvDelay = 60; Admin._pvDelay2 = 150; Admin._pvRetry = 80;
    /* 1) أُرسل ولم يصل (محذوف عند الشركة) → تنبيه صريح باسم الطلب */
    let sc = 0; Admin.syncShipping = async () => { sc++; Admin._shipSync = { gone: ["A1"] }; };
    mkRaw("A1", "بانتظار التحقق من الشركة"); Admin.queueVerify("A1"); await sl(500);
    out.gone = { sc, n: N.length, ti: (N[0] || {}).ti, hasName: /زA1/.test((N[0] || {}).h || ""), hint: /إعادة/.test((N[0] || {}).h || "") };
    /* 2) وصلت الحالة الحقيقية → بلا تنبيه */
    N.length = 0; sc = 0; Admin.syncShipping = async () => { sc++; Admin._shipSync = { gone: [] }; mkRaw("B2", "En préparation"); };
    mkRaw("B2", "بانتظار التحقق من الشركة"); Admin.queueVerify("B2"); await sl(500); out.arrived = { sc, n: N.length };
    /* 3) لا حالة بعد: مراجعة ثانية ثم تنبيه «لم تُرجع الشركة حالته» (مرة واحدة) */
    N.length = 0; sc = 0; Admin.syncShipping = async () => { sc++; Admin._shipSync = { gone: [] }; };
    mkRaw("C3", "بانتظار التحقق من الشركة"); Admin.queueVerify("C3"); await sl(120); out.pend1 = { sc, n: N.length }; await sl(600); out.pend2 = { sc, n: N.length, ti: (N[0] || {}).ti };
    /* 4) مزامنة جارية: تنتظر ثم تعمل */
    N.length = 0; sc = 0; Admin._syncing = true; Admin.syncShipping = async () => { sc++; Admin._shipSync = { gone: [] }; mkRaw("D4", "Livré"); };
    mkRaw("D4", "بانتظار التحقق من الشركة"); Admin.queueVerify("D4"); await sl(300); out.busy1 = sc; Admin._syncing = false; await sl(400); out.busy2 = { sc, n: N.length };
    /* 5) تجميع عدّة طلبات في فحص واحد */
    N.length = 0; sc = 0; Admin.syncShipping = async () => { sc++; Admin._shipSync = { gone: ["A1", "C3"] }; };
    ["A1", "C3", "B2"].forEach(i => { mkRaw(i, "بانتظار التحقق من الشركة"); Admin.queueVerify(i); }); await sl(110); const sc1 = sc; await sl(500); out.batch = { sc1, gone: /زA1/.test((N[0] || {}).h || "") && /زC3/.test((N[0] || {}).h || "") && !/زB2/.test((N[0] || {}).h || "") };
    /* 6) النصّان المحليان = «بلا حالة»: isDraft وcoStale */
    const draft = Admin.allDeliveryCompanies(); out.draft = Object.keys(draft).filter(k => draft[k].isDraft).map(k => [draft[k].isDraft("بانتظار التحقق من الشركة"), draft[k].isDraft("تم الإرسال للشركة"), draft[k].isDraft("En préparation")].join());
    Admin._ns = { A1: Date.now() - 40 * 60000 }; Admin.shipRaw.A1 = { raw: "بانتظار التحقق من الشركة" }; out.stale = [Admin.coStale(Admin.orders[0]), (Admin.shipRaw.A1 = { raw: "En préparation" }, Admin.coStale(Admin.orders[0]))];
    return out;
  });
  t("أُرسل ولم يصل (محذوف): مزامنة واحدة + تنبيه «لم تصل» باسم الطلب وإرشاد الإعادة", r.gone.sc === 1 && r.gone.n === 1 && /لم تصل/.test(r.gone.ti) && r.gone.hasName && r.gone.hint, r.gone);
  t("وصلت الحالة الحقيقية: بلا أي تنبيه", r.arrived.sc === 1 && r.arrived.n === 0, r.arrived);
  t("لا حالة بعد: لا تنبيه في المرة الأولى، ثم مراجعة ثانية وتنبيه واحد «لم تُرجع الشركة حالته»", r.pend1.sc === 1 && r.pend1.n === 0 && r.pend2.sc === 2 && r.pend2.n === 1 && /لم تُرجع الشركة حالته/.test(r.pend2.ti), [r.pend1, r.pend2]);
  t("مزامنة جارية: تنتظر ولا تعمل ثم تعمل عند فراغها", r.busy1 === 0 && r.busy2.sc === 1 && r.busy2.n === 0, [r.busy1, r.busy2]);
  t("عدّة طلبات تُجمَّع في مزامنة واحدة والتنبيه يذكر ما لم يصل فقط", r.batch.sc1 === 1 && r.batch.gone === true, r.batch);
  t("النصّان المحليان يُعدّان «لم يُصدَّق/بلا حالة» (isDraft) ويُنبَّه بعد 30 دقيقة (coStale)", r.draft.includes("true,true,false") && r.stale[0] === true && r.stale[1] === false, [r.draft, r.stale]);
  /* مسار الإرسال الحقيقي (_sendOrderToDelivery) بشركة وهمية: مع فحص وصول ← «بانتظار التحقق» + يدخل الطابور؛ بلا فحص ← السلوك القديم */
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const q = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    window.toast = () => { }; Admin.showNotice = () => { }; Admin.renderOrders = () => { };
    const o = { id: "S1", date: new Date().toISOString(), name: "زS1", phone: "0550000001", wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: "confirmee" };
    Admin.orders = [o]; Admin.saveTracking = (ord, ck, tr) => { Admin.orders[0].__trk = tr; }; Admin.trackingOf = x => x.__trk ? { company: "fake", tracking: x.__trk } : null;
    let withV = true; const mkCo = v => Object.assign({ name: "Fake", buildRequest: () => ({ url: "https://fake.test/o", method: "POST", headers: {}, body: "{}" }), parseSent: () => "TRK9", mapStatus: x => x }, v ? { verifyCreated: async () => ({ exists: true }) } : {});
    const all0 = Admin.allDeliveryCompanies.bind(Admin); Admin.allDeliveryCompanies = () => Object.assign({}, all0(), { fake: mkCo(withV) });
    Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { fake: { enabled: true } }); Admin.courierFetch = async () => ({ ok: true, status: 200, text: '{"id":1}' });
    Admin.queueVerify = id => { Admin.__q = (Admin.__q || []).concat(id); }; const out = {};
    out.ok1 = await Admin._sendOrderToDelivery(0, "fake"); out.raw1 = (Admin.shipRaw.S1 || {}).raw; out.q1 = (Admin.__q || []).slice();
    Admin.__q = []; Admin.orders[0].__trk = ""; withV = false; out.ok2 = await Admin._sendOrderToDelivery(0, "fake"); out.raw2 = (Admin.shipRaw.S1 || {}).raw; out.q2 = (Admin.__q || []).slice(); return out;
  });
  t("الإرسال إلى شركة لها فحص وصول: «بانتظار التحقق من الشركة» ويدخل طابور التحقق", q.ok1 === true && q.raw1 === "بانتظار التحقق من الشركة" && q.q1.join() === "S1", q);
  t("شركة بلا فحص وصول: السلوك القديم «تم الإرسال للشركة» بلا طابور", q.ok2 === true && q.raw2 === "تم الإرسال للشركة" && q.q2.length === 0, q);
  await b.close(); process.exit(bad ? 1 : 0);
})();
