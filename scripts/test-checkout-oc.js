/* «نموذج الطلب» العام = نفس إعدادات عنصر «نموذج الطلب» في المطوّر: (1) اللوحة: كل نص افتراضي يظهر بقيمته (الأزرار والتسميات والنصوص الإضافية) والعناصر مفعّلة، وحفظها كما هي لا يكتب شيئاً (oc غائب)، وتعديل نص وإخفاء عنصر يُحفظان في oc فقط، وزر الاسترجاع يعيد؛ (2) صفحة المنتج: النصوص المخصّصة تظهر والعناصر المخفاة تختفي ويبقى زر التأكيد كما هو؛ (3) التضمين: العام يُدمج تحت إعداد الصفحة؛ (4) رسالة واتساب: إعداد الصفحة (wg/wi/wp/x:wo في oc) يتقدّم على العام. NODE_PATH=/opt/node-tools/node_modules  (خادم: python3 -m http.server 8765) */
const { chromium, devices } = require("playwright"), declareProtect = require("../tests/_declared-protect"), fs = require("fs"), path = require("path"), PBCODE = fs.readFileSync(path.join(__dirname, "pagebuilder.js"), "utf8");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const PORT = process.env.PORT || 8765, b = await chromium.launch(), errs = [];
  const OC = { t: "عنوان جديد للنموذج", L: { wl: "ولايتك", ds: "مكتب جديد", cp: "كود الهدية", obs: "الأفضل", nm: "اسمك الكريم" }, x: ["gp"] };
  const store = async (ck, qs, wait) => {
    const c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }); await declareProtect(c); const p = await c.newPage();
    p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
    await p.route(/supabase\.co|fonts\.|generativelanguage|facebook|google|tiktok/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
    await p.route(/assets\/data\/checkout\.json/, r => r.fulfill({ status: 200, headers: { "content-type": "application/json" }, body: JSON.stringify(ck) }));
    await p.addInitScript(() => { window.__opened = []; window.open = u => { window.__opened.push(String(u || "")); return { location: { set href(v) { window.__opened.push(String(v)); } }, close() { } }; }; });
    await p.goto("http://localhost:" + PORT + qs, { waitUntil: "load" });
    await p.waitForFunction(() => { const w = document.getElementById("wilaya"), o = document.querySelector("#offers .offer"); return w && w.options.length > 1 && o; }, null, { timeout: 25000 });
    await p.waitForTimeout(wait || 1800); return { c, p };
  };
  // (2) صفحة المنتج
  { const { c, p } = await store({ waAuto: true, orderBtnText: "✅ تأكيد الطلب", oc: OC }, "/p/anti-acne/");
    const R = await p.evaluate(() => { const vis = q => { const e = document.querySelector(q); return !!e && getComputedStyle(e).display !== "none"; }; const ds = document.querySelectorAll(".dtype label span"); return { h: (document.querySelector("#order-form h3, .order-wide h3") || {}).textContent, wl: (document.querySelector('label[for="wilaya"]') || {}).textContent, nm: (document.querySelector('label[for="name"]') || {}).textContent, cp: (document.getElementById("prod-coupon-input") || {}).placeholder, ds: ds[1] && ds[1].textContent, gp: vis(".gp"), dt: vis(".dtype"), btn: (document.querySelector(".btn-order") || {}).textContent, best: Array.from(document.querySelectorAll("#offers .offer .best")).map(e => e.textContent).join("|") }; });
    t("صفحة المنتج: العنوان والتسميات والنصوص المخصّصة تظهر (عنوان، ولاية، اسم، كود، مكتب، شارة العرض)", R.h && R.h.trim() === OC.t && /ولايتك/.test(R.wl) && /اسمك الكريم/.test(R.nm) && R.cp === "كود الهدية" && R.ds === "مكتب جديد" && /الأفضل/.test(R.best), R);
    t("صفحة المنتج: العنصر المُخفى (زر الموقع) يختفي وغيره (نوع التوصيل) يبقى، وزر التأكيد على صيغته الأصلية (يُكتب فيه الإجمالي مرة واحدة)", R.gp === false && R.dt === true && /^✅ تأكيد الطلب — الإجمالي: [\d\s\u00a0\u202f]+ دج$/.test(R.btn.trim()), R);
    await c.close(); }
  // بلا oc: لا شيء يتغيّر
  { const { c, p } = await store({ waAuto: true }, "/p/anti-acne/");
    const R = await p.evaluate(() => ({ h: (document.querySelector("#order-form h3, .order-wide h3") || {}).textContent, gp: !!document.querySelector(".gp") && getComputedStyle(document.querySelector(".gp")).display !== "none", wl: (document.querySelector('label[for="wilaya"]') || {}).textContent }));
    t("بلا إعداد oc: الأصل كما هو (عنوان النموذج والموقع وعنوان الولاية)", R.gp === true && /الولاية/.test(R.wl) && R.h.trim() !== OC.t, R);
    await c.close(); }
  // (3) التضمين: العام تحت الصفحة
  { const oc = encodeURIComponent(JSON.stringify({ L: { nm: "اسم الصفحة" } }));
    const { c, p } = await store({ waAuto: true, oc: OC }, "/order-embed.html?p=anti-acne&embed=1&oc=" + oc, 2600);
    const R = await p.evaluate(() => ({ nm: (document.querySelector('label[for="name"]') || {}).textContent, wl: (document.querySelector('label[for="wilaya"]') || {}).textContent, h: (document.querySelector("#order-form h3, .order-wide h3") || {}).textContent }));
    t("التضمين: إعداد الصفحة (الاسم) يتقدّم، والعام (الولاية والعنوان) يظهر معه", /اسم الصفحة/.test(R.nm) && /ولايتك/.test(R.wl) && R.h.trim() === OC.t, R);
    await c.close(); }
  // (4) رسالة واتساب: الصفحة فوق العام
  let LASTTHX = null;
  const order = async (ck, qs, retry) => {
    const { c, p } = await store(ck, qs);
    const offs = await p.$$("#offers .offer"); await offs[0].click(); await p.waitForTimeout(300);
    await p.fill("#name", "اختبار"); await p.fill("#phone", "0555123456");
    await p.evaluate(() => { const w = document.getElementById("wilaya"); w.selectedIndex = 16; w.dispatchEvent(new Event("change", { bubbles: true })); }); await p.waitForTimeout(700);
    await p.evaluate(() => { const m = document.getElementById("commune"); if (m && m.tagName === "SELECT" && m.options.length > 1) { m.selectedIndex = 1; m.dispatchEvent(new Event("change", { bubbles: true })); } }); await p.waitForTimeout(300);
    await p.evaluate(() => { const f = document.getElementById("order-form"); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await p.waitForFunction(() => window.__opened.length > 0, null, { timeout: 15000 }).catch(() => { });
    LASTTHX = await p.evaluate(() => { const e = document.getElementById("thx"); return e ? { h: e.querySelector("h2").textContent, p: e.querySelector("p").textContent, s: [...e.querySelectorAll(".thx-st span")].map(x => x.textContent).join("|"), acts: [...e.querySelectorAll(".thx-act a, .thx-act button")].map(x => x.textContent.trim()).join("|"), tot: (e.querySelector(".thx-tot span") || {}).textContent } : null; });
    const u = (await p.evaluate(() => window.__opened.slice())).find(x => /wa\.me/.test(x)) || ""; await c.close(); const m = decodeURIComponent(u.split("?text=")[1] || ""); if (!m && !retry) return order(ck, qs, true); return m;
  };
  const M1 = await order({ waAuto: true, waGreet: "تحية المتجر", waIntro: "مقدمة المتجر", waPay: "سطر المتجر" }, "/p/anti-acne/");
  t("رسالة واتساب: إعداد المتجر وحده يطبَّق", /^تحية المتجر\nمقدمة المتجر\n/.test(M1) && /سطر المتجر\s*$/.test(M1) && /السعر الأصلي/.test(M1), M1);
  { const { c, p } = await store({ waAuto: true, oc: { bg: "#112233", tc: "#ffeecc", ac: "#ff0066", r: 30, ol: "l" } }, "/p/anti-acne/");
    const R = await p.evaluate(() => { const f = document.querySelector("#order-form"), bo = document.querySelector(".btn-order"), cs = e => e ? getComputedStyle(e) : {}; return { bg: cs(f).backgroundColor, r: cs(f).borderTopLeftRadius, btn: cs(bo).backgroundColor, ol: document.documentElement.classList.contains("ol-l") }; });
    t("صفحة المنتج: تنسيق المتجر العام (خلفية، تدوير، لون التمييز، شكل العروض) يُطبَّق", R.bg === "rgb(17, 34, 51)" && R.r === "30px" && R.btn === "rgb(255, 0, 102)" && R.ol === true, R);
    await c.close(); }
  { const { c, p } = await store({ waAuto: true, oc: { ac: "#ff0066", wb: "#0000ff" } }, "/order-embed.html?p=anti-acne&embed=1&oc=" + encodeURIComponent(JSON.stringify({ ac: "#00aa00" })), 2600);
    const R = await p.evaluate(() => { const w = document.getElementById("pb-embed-wrap"), cs = getComputedStyle(w); return { ac: cs.getPropertyValue("--o-ac").trim(), wb: cs.getPropertyValue("--o-wb").trim() }; });
    t("التضمين: لون الصفحة (التمييز) يتقدّم، ولون المتجر العام (زر واتساب) يظهر لما لم تضبطه الصفحة", R.ac === "#00aa00" && R.wb === "#0000ff", R);
    await c.close(); }
  // (3b) التضمين: إخفاء العام (x) يسري على الهبوط إلا ما أظهرته الصفحة (y)، وعرض الخانات العام
  { const ock = { waAuto: true, oc: { x: ["gp", "cp"], w: "100" } }, y = encodeURIComponent(JSON.stringify({ y: ["gp"] }));
    const { c, p } = await store(ock, "/order-embed.html?p=anti-acne&embed=1&oc=" + y, 2600);
    const R = await p.evaluate(() => { const vis = q => { const e = document.querySelector("#pb-embed-wrap " + q); return !!e && getComputedStyle(e).display !== "none"; }; const fr = document.querySelector("#pb-embed-wrap .frow"); return { gp: vis(".gp"), cp: vis(".coupon-box"), dt: vis(".dtype"), nCp: document.querySelectorAll("#pb-embed-wrap .coupon-box").length, cols: fr ? getComputedStyle(fr).gridTemplateColumns.split(" ").length : -1 }; });
    t("التضمين: ما أخفاه العام (كود الخصم) مخفي، وما أظهرته الصفحة (الموقع) ظاهر، وغيره باقٍ، وعرض الخانات 100% من العام", R.cp === false && R.gp === true && R.dt === true && R.cols === 1, R);
    await c.close(); }
  { const { c, p } = await store({ waAuto: true, oc: { x: ["gp"], w: "100" } }, "/p/anti-acne/");
    const R = await p.evaluate(() => { const fr = document.querySelector("#order-form .frow"); return { gp: !!document.querySelector(".gp") && getComputedStyle(document.querySelector(".gp")).display !== "none", cols: fr ? getComputedStyle(fr).gridTemplateColumns.split(" ").length : -1 }; });
    t("صفحة المنتج: الإخفاء العام وعرض الخانات 100%", R.gp === false && R.cols === 1, R);
    await c.close(); }
  // (3c) المطوّر: عنصر النموذج يعرض إعداد المتجر العام افتراضياً، ونص الصفحة يتقدّم، والمخفي عاماً يظهر بقرار الصفحة (fy→y)
  { const c0 = await b.newContext(), p0 = await c0.newPage(); await p0.goto("about:blank");
    const R = await p0.evaluate(([code]) => {
      window.Admin = { checkout: { orderBtnText: "زر المتجر", fieldLabels: { name: "اسم المتجر" }, oc: { t: "عنوان المتجر", L: { wl: "ولاية المتجر" }, x: ["gp", "cp"], bg: "#123456" } }, products: [{ slug: "pack4", title: "ب", price: 4200, offers: [] }] };
      const PB = new Function(code + ";return PB;")(), pg = set => ({ v: 1, title: "t", slug: "oc", bg: "#fff", ff: "Cairo", header: false, footer: false, css: "", sections: [{ id: "s1", set: { cls: "t-sec", layout: "boxed" }, cols: [{ id: "c1", set: {}, widgets: [{ id: "o1", type: "orderorig", set: Object.assign({ prod: "pack4" }, set) }] }] }] });
      const mock = set => PB.fullHtml(pg(set), { base: "../../", edit: true, site: { name: "x", domain: "x.com", wa: "1" }, products: [{ slug: "pack4", title: "ب", price: 4200, offers: [] }], meta: { tabs: [], cats: {} } });
      const par = set => { const h = PB.fullHtml(pg(set), { base: "../../", site: { name: "x", domain: "x.com", wa: "1" }, products: [{ slug: "pack4", title: "ب", price: 4200, offers: [] }], meta: { tabs: [], cats: {} } }), m = h.match(/order-embed\.html\?[^"]*oc=([^"&]+)/); return m ? JSON.parse(decodeURIComponent(m[1])) : null; };
      const m1 = mock({}), m2 = mock({ lwl: "ولاية الصفحة", fy: ["gp"] });
      return { get: [PB.ocGet("ottl"), PB.ocGet("lwl"), PB.ocGet("lnm"), PB.ocGet("obtn"), PB.ocGet("lsw"), PB.ocGet("obg")], hid: PB.ocHidden(), tog: PB.OC_TOG.fgp, m1: [/عنوان المتجر/.test(m1), /ولاية المتجر/.test(m1), /زر المتجر/.test(m1), /اسم المتجر/.test(m1), /حدّد موقعك/.test(m1), /كود الخصم/.test(m1)], m2: [/ولاية الصفحة/.test(m2), !/ولاية المتجر/.test(m2), /حدّد موقعك/.test(m2)], p1: par({}), p2: par({ fy: ["gp"], lwl: "صفحتي" }) };
    }, [PBCODE]);
    t("المطوّر: القيم الافتراضية تُقرأ من إعداد المتجر العام (عنوان، ولاية، اسم، زر) والمخفي عاماً معروف", R.get[0] === "عنوان المتجر" && R.get[1] === "ولاية المتجر" && R.get[2] === "اسم المتجر" && R.get[3] === "زر المتجر" && R.get[4] === "" && R.get[5] === "#123456" && JSON.stringify(R.hid) === '["gp","cp"]' && R.tog === "gp", R);
    t("المطوّر: معاينة العنصر بلا ضبط تعرض نصوص المتجر وتخفي الموقع وكود الخصم، ونص الصفحة يتقدّم، وتفعيل الموقع في الصفحة (fy) يُظهره", R.m1[0] && R.m1[1] && R.m1[2] && R.m1[3] && !R.m1[4] && !R.m1[5] && R.m2[0] && R.m2[1] && R.m2[2], { m1: R.m1, m2: R.m2 });
    t("المطوّر: رابط الإطار يحمل y (ما أظهرته الصفحة) ونصها، ولا شيء بلا ضبط", R.p1 === null || (!R.p1.y && !R.p1.L), R.p1) ; t("المطوّر: fy → oc.y وlwl → oc.L.wl", R.p2 && JSON.stringify(R.p2.y) === '["gp"]' && R.p2.L && R.p2.L.wl === "صفحتي", R.p2);
    await c0.close(); }
  { await order({ waAuto: true }, "/p/anti-acne/"); const T = LASTTHX;
    t("رسالة الشكر الافتراضية كما كانت (عنوان باسم الزبون، نص، خطوات، إجمالي، أزرار)", T && /^شكراً لك اختبار، تم استلام طلبك$/.test(T.h) && /^طلبك مسجَّل لدينا/.test(T.p) && /سنؤكّد معك الطلب/.test(T.s) && /^الإجمالي \(الدفع عند الاستلام\)$/.test(T.tot) && T.acts === "متابعة التسوق|إرسال الطلب على واتساب|إغلاق", T);
    await order({ waAuto: true, ty: { t: "أهلاً {الاسم}!", b: "نصل إليك قريباً", s2: "نشحن خلال يومين", bw: "أرسل لنا واتساب", bk: "تابع التسوق" } }, "/p/anti-acne/"); const U = LASTTHX;
    t("رسالة الشكر المخصّصة من «نموذج الطلب»: العنوان باسم الزبون والنص والخطوة والأزرار، وما لم يُغيَّر يبقى الأصل", U && U.h === "أهلاً اختبار!" && U.p === "نصل إليك قريباً" && /نشحن خلال يومين/.test(U.s) && /سنؤكّد معك الطلب/.test(U.s) && U.acts === "تابع التسوق|أرسل لنا واتساب|إغلاق" && /^الإجمالي/.test(U.tot), U); }
  // (1) اللوحة
  const pcx = await b.newContext({ ...devices["iPhone 13"] }), pp = await pcx.newPage();
  pp.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await pp.route(/supabase\.co/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
  await pp.route(/fonts\.|generativelanguage/, r => r.abort());
  await pp.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await pp.goto("http://localhost:" + PORT + "/admin.html", { waitUntil: "commit" }); await pp.waitForTimeout(9000);
  const P = await pp.evaluate(async () => {
    const out = {}, g = id => document.getElementById(id); window.toast = () => { };
    Admin.checkout = { waNumber: "213541138189", orderBtnText: "", whatsappBtnText: "", cartBtnText: "", fieldLabels: { name: "", phone: "", commune: "" } };
    Admin.tab("checkout"); await new Promise(r => setTimeout(r, 500)); Admin.renderCheckoutSettings();
    out.btn = [g("co-order-btn-text").value, g("co-wa-btn-text").value, g("co-cart-btn-text").value]; out.lab = [g("co-label-name").value, g("co-label-phone").value, g("co-label-commune").value];
    const ins = Array.from(document.querySelectorAll("#co-oc-texts input[data-oc]")); out.n = ins.length; out.empty = ins.filter(i => !i.value.trim()).length; out.title = ins[0].value; out.tg = Array.from(document.querySelectorAll("#co-oc-toggles input")).map(i => i.checked);
    let sv = null; const o0 = GH.putFile, c0 = GH.cfg, p0 = Priv.set; GH.cfg = () => ({ token: "x" }); Priv.set = async () => true; GH.putFile = async (path, c) => { if (/checkout\.json/.test(path)) sv = JSON.parse(decodeURIComponent(escape(atob(c)))); return { content: { sha: "x" } }; };
    await Admin.publishCheckout(); out.saved0 = sv && ("oc" in sv) || (sv && ("ty" in sv)); sv = null;
    const gp = document.querySelector('#co-oc-texts input[data-oc="gp"]'); gp.value = "موقعي"; document.querySelector('#co-oc-toggles input[data-ocx="cm"]').checked = false;
    const tyi = document.querySelector('#co-ty-texts input[data-ty="b"]'); tyi.value = "نص شكر جديد";
    await Admin.publishCheckout(); out.oc = sv && sv.oc; out.tySaved = sv && sv.ty; sv = null; tyi.value = tyi.getAttribute("data-def");
    Admin.ocReset(); out.reset = [document.querySelector('#co-oc-texts input[data-oc="gp"]').value === document.querySelector('#co-oc-texts input[data-oc="gp"]').getAttribute("data-def"), document.querySelector('#co-oc-toggles input[data-ocx="cm"]').checked];
    Admin.checkout = { waNumber: "213541138189", oc: { t: "عنوان", L: { ap: "طبّق" }, x: ["dt"] } }; Admin.renderCheckoutSettings();
    out.reload = [document.querySelector('#co-oc-texts input[data-oc="t"]').value, document.querySelector('#co-oc-texts input[data-oc="ap"]').value, document.querySelector('#co-oc-toggles input[data-ocx="dt"]').checked, document.querySelector('#co-oc-toggles input[data-ocx="cm"]').checked];
    const pane = id => { const e = g(id); const q = e && e.closest('[id^="co-pane-"]'); return q ? q.id.replace("co-pane-", "") : ""; }, vis = () => ["content", "style", "adv"].map(k => !g("co-pane-" + k).classList.contains("hidden"));
    out.seg = { btns: Array.from(document.querySelectorAll("#co-seg [data-co]")).map(b => b.textContent.trim()), v0: vis(), adv: ["co-antibot", "co-dup", "co-phonedz", "co-wa-number", "co-wa-auto"].map(pane), content: ["co-show-wa", "co-show-cart", "co-show-offers", "co-order-btn-text", "co-label-name", "co-oc-texts", "co-wa-greet", "co-extra-list"].map(pane), style: pane("co-colors-groups") };
    out.acc = { heads: Array.from(document.querySelectorAll("#co-pane-content .co-ach span")).map(x => x.textContent.trim()), tgIn: pane("co-oc-toggles") === "content" && !!g("co-oc-toggles").closest('[data-acc="co"]'), txIn: !!g("co-oc-texts").closest('[data-acc="ct"]'), stepsIn: !!g("co-steps").closest('[data-acc="co"]') };
    Admin.coAcc("co"); out.acc.coOpen = !document.querySelector('[data-acc="co"] .co-acb').classList.contains("hidden"); Admin.coAcc("co");
    out.ty = { n: document.querySelectorAll("#co-ty-texts input[data-ty]").length, empty: Array.from(document.querySelectorAll("#co-ty-texts input")).filter(i => !i.value.trim()).length, inMsg: !!g("co-ty-texts").closest('[data-acc="msg"]') && !!g("co-wa-greet").closest('[data-acc="msg"]') };
    out.st = { n: document.querySelectorAll("#co-st-colors input[data-st]").length, vals: Array.from(document.querySelectorAll("#co-st-colors input[data-st]")).map(i => i.value).join(",") };
    Admin.coTab("style"); out.seg.v1 = vis(); Admin.coTab("adv"); out.seg.v2 = vis(); out.seg.first = (g("co-pane-adv").querySelector(".section-title") || {}).textContent; Admin.coTab("content"); out.seg.v3 = vis();
    // المطوّر الحقيقي: مفتش عنصر النموذج يعرض إعداد المتجر العام افتراضياً ويحفظ قرار الصفحة (fy)
    Admin.checkout = { waNumber: "213541138189", orderBtnText: "زر المتجر", fieldLabels: { name: "اسم المتجر" }, oc: { t: "عنوان المتجر", L: { wl: "ولاية المتجر" }, x: ["gp"] }, waGreet: "تحية المتجر" };
    Admin.products = [{ slug: "pack4", title: "ب", price: 4200, offers: [], images: [], active: true, cat: "x", stock: 5 }];
    const pg = { v: 1, title: "t", slug: "oc", bg: "#fff", ff: "Cairo", header: false, footer: false, css: "", sections: [{ id: "s1", set: { cls: "t-sec", layout: "boxed" }, cols: [{ id: "c1", set: {}, widgets: [{ id: "o1", type: "orderorig", set: { prod: "pack4" } }] }] }] };
    try {
      PBApp.open(pg, "", true); await new Promise(r => setTimeout(r, 2500)); PBApp.E.sel = "o1"; PBApp.E.tab = "c"; PBApp.E.accT = { c: { ct: true, co: true } }; PBApp.renderInspectorNow(); await new Promise(r => setTimeout(r, 500));
      const q = k => document.querySelector('[data-k="' + k + '"]'), cb = q("fgp");
      out.ed = { ttl: q("ottl") && q("ottl").value, wl: q("lwl") && q("lwl").value, nm: q("lnm") && q("lnm").value, btn: q("obtn") && q("obtn").value, gpOn: cb && cb.checked, note: !!(cb && cb.closest("div,label") && /مخفي في إعداد/.test((cb.parentElement.parentElement || {}).textContent || "")), cmOn: q("fcm") && q("fcm").checked, noWa: !q("wag") && !q("wai") && !q("wap") && !q("fwo") };
      if (cb) { cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); cb.dispatchEvent(new Event("input", { bubbles: true })); }
      await new Promise(r => setTimeout(r, 400)); out.edJson = PBApp.pageJson().match(/"fy":\[[^\]]*\]/);
      const wl = q("lwl"); if (wl) { wl.value = "ولاية الصفحة"; wl.dispatchEvent(new Event("input", { bubbles: true })); wl.dispatchEvent(new Event("change", { bubbles: true })); } await new Promise(r => setTimeout(r, 400)); out.edJson2 = /"lwl":"ولاية الصفحة"/.test(PBApp.pageJson());
    } catch (e) { out.edErr = String(e).slice(0, 200); }
    GH.putFile = o0; GH.cfg = c0; Priv.set = p0; return out;
  });
  t("اللوحة: الأزرار والتسميات تظهر بقيمها الافتراضية (لا حقول فارغة)", P.btn.every(Boolean) && P.lab.every(Boolean) && /تأكيد الطلب/.test(P.btn[0]) && /واتساب/.test(P.btn[1]) && /السلة/.test(P.btn[2]), P);
  t("اللوحة: كل النصوص الإضافية مملوءة بالافتراضي والعناصر الثمانية مفعّلة", P.n >= 20 && P.empty === 0 && /املأ معلوماتك/.test(P.title) && P.tg.length === 8 && P.tg.every(Boolean), P);
  t("اللوحة: حفظ الافتراضي كما هو لا يكتب oc، وتعديل نص وإخفاء عنصر يُحفظان فقط (L.gp وx:cm)", P.saved0 === false && P.oc && P.oc.L && P.oc.L.gp === "موقعي" && Object.keys(P.oc.L).length === 1 && JSON.stringify(P.oc.x) === '["cm"]' && !P.oc.t, P);
  t("اللوحة: زر الاسترجاع يعيد الافتراضي والعناصر، وإعداد محفوظ يُحمَّل ثانيةً", P.reset[0] === true && P.reset[1] === true && P.reload[0] === "عنوان" && P.reload[1] === "طبّق" && P.reload[2] === false && P.reload[3] === true, P);
  t("اللوحة: ثلاثة أقسام مثل المحرر (محتوى / تنسيق / متقدم) والمحتوى هو المفتوح، والتبديل يعمل", JSON.stringify(P.seg.btns) === JSON.stringify(["محتوى", "تنسيق", "متقدم"]) && JSON.stringify(P.seg.v0) === "[true,false,false]" && JSON.stringify(P.seg.v1) === "[false,true,false]" && JSON.stringify(P.seg.v2) === "[false,false,true]" && JSON.stringify(P.seg.v3) === "[true,false,false]", P.seg);
  t("اللوحة: داخل «محتوى» مجموعات (المحتوى / الرسائل / خيارات العرض)، النصوص في الأولى والعناصر والطلب بمراحل في الثانية، والطيّ يعمل", JSON.stringify(P.acc.heads) === JSON.stringify(["المحتوى", "الرسائل", "خيارات العرض"]) && P.acc.txIn && P.acc.tgIn && P.acc.stepsIn && P.acc.coOpen, P.acc);
  t("اللوحة: «الرسائل» مجموعة فيها رسالة واتساب ورسالة الشكر (تسعة نصوص بقيمها الحالية)، وحفظ الافتراضي لا يكتب ty، وتعديل نص يحفظه وحده", P.ty.n === 9 && P.ty.empty === 0 && P.ty.inMsg && JSON.stringify(P.tySaved) === '{"b":"نص شكر جديد"}', { ty: P.ty, saved: P.tySaved });
  t("اللوحة: «تنسيق» فيها الألوان التسعة بقيمها الافتراضية نفسها في المحرر", P.st.n === 9 && P.st.vals === "#ffffff,#1f2937,#e5e7eb,#16a34a,#ffffff,#f9fafb,#e5e7eb,#f9fafb,#25d366", P.st);
  t("اللوحة: الحماية من الطلبات الكاذبة أول ما في «إعدادات متقدمة» مع رقم واتساب وفتحه التلقائي؛ والنصوص والأزرار والرسالة والحقول الإضافية في «المحتوى»؛ والألوان في «المظهر»", P.seg.adv.every(x => x === "adv") && /الحماية/.test(P.seg.first) && P.seg.content.every(x => x === "content") && P.seg.style === "style", P.seg);
  t("المطوّر الحقيقي: المفتش يعرض إعداد المتجر العام افتراضياً (عنوان، ولاية، اسم، زر)، والموقع المخفي عاماً يظهر غير مفعّل مع تنبيه، وتفعيله يحفظ fy وتعديل النص يحفظ نص الصفحة، ولا حقول رسالة واتساب في المحرر (كما كان)", P.ed && P.ed.ttl === "عنوان المتجر" && P.ed.wl === "ولاية المتجر" && P.ed.nm === "اسم المتجر" && P.ed.btn === "زر المتجر" && P.ed.gpOn === false && P.ed.noWa === true && P.ed.cmOn === true && P.edJson && /gp/.test(P.edJson[0]) && P.edJson2 === true, P);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
