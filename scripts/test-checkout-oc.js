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
  // (1) اللوحة: مرآة عنصر «نموذج الطلب» في المطوّر
  const pcx = await b.newContext({ ...devices["iPhone 13"] }), pp = await pcx.newPage();
  pp.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await pp.route(/supabase\.co/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
  await pp.route(/fonts\.|generativelanguage/, r => r.abort());
  await pp.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await pp.goto("http://localhost:" + PORT + "/admin.html", { waitUntil: "commit" }); await pp.waitForTimeout(9000);
  const P = await pp.evaluate(async () => {
    const out = {}, g = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    const spec = PB.WIDGETS.orderorig.ctl.filter(c => Admin.OF_SKIP.indexOf(c.k) < 0 && (c.tab === "c" || c.tab === "s") && ["text", "switch", "select", "color", "num"].indexOf(c.t) >= 0);
    Admin.checkout = { waNumber: "213541138189" };
    Admin.tab("checkout"); await wait(500); Admin.renderCheckoutSettings();
    const cnt = id => g(id).querySelectorAll("[data-of]").length, inputs = () => Array.from(document.querySelectorAll("#tab-checkout [data-of]"));
    out.counts = { a: cnt("co-of-a"), b: cnt("co-of-b"), s: cnt("co-of-s"), spec: spec.length };
    const byKey = k => document.querySelector('#tab-checkout [data-of="' + k + '"]');
    out.def = { txt: spec.filter(c => c.t === "text" && c.dvt).every(c => byKey(c.k) && byKey(c.k).value === c.ph), colors: spec.filter(c => c.t === "color").every(c => byKey(c.k) && byKey(c.k).value.toLowerCase() === c.dv.toLowerCase()), sw: spec.filter(c => c.t === "switch" && c.on).every(c => byKey(c.k) && byKey(c.k).checked), labels: spec.every(c => (g("tab-checkout").textContent || "").includes(String(c.l).slice(0, 14))), empty: spec.filter(c => c.t === "text" && c.dvt && !byKey(c.k).value.trim()).length };
    out.keys = { content: ["ottl", "obtn", "lnm", "lph", "lwl", "lcm", "lcp", "lwa", "lnt", "lap", "lac", "lgp", "lsw", "lsc", "lon", "lofr", "lou", "lov", "lof", "losp", "lobs", "lfe", "ldh", "lds"].every(k => g("co-of-a").querySelector('[data-of="' + k + '"]')), toggles: ["fcm", "fgp", "fdt", "fcp", "fwa", "fnt", "fbt", "fof", "foq", "fou", "fob"].every(k => g("co-of-b").querySelector('[data-of="' + k + '"]') || g("co-of-s").querySelector('[data-of="' + k + '"]')), ofw: !!byKey("ofw"), style: ["obg", "otc", "obd", "oac", "obt", "ofb", "otb", "ocb", "owb", "orad", "ofs", "oofl"].every(k => g("co-of-s").querySelector('[data-of="' + k + '"]')) };
    let sv = null; const o0 = GH.putFile, c0 = GH.cfg, p0 = Priv.set; GH.cfg = () => ({ token: "x" }); Priv.set = async () => true; GH.putFile = async (path, c) => { if (/checkout\.json/.test(path)) sv = JSON.parse(decodeURIComponent(escape(atob(c)))); return { content: { sha: "x" } }; };
    await Admin.publishCheckout(); out.saved0 = sv && { ofd: "ofd" in sv, oc: "oc" in sv, ty: "ty" in sv, wa: sv.showWhatsappBtn, of: sv.showOffers, btn: sv.orderBtnText, fl: sv.fieldLabels }; sv = null;
    // تعديل: نص، إخفاء خانة، لون، عرض الخانات، تدوير، إخفاء المبلغ من الزر وزر واتساب
    const setv = (k, v) => { const e = byKey(k); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); };
    setv("lnm", "اسمك الكريم"); setv("fgp", false); setv("obg", "#112233"); setv("ofw", "100"); setv("orad", "30"); setv("fbt", false); setv("fwa", false); setv("lwl", "ولايتك"); setv("fcm", false);
    out.showIf = (document.querySelector('#tab-checkout .of-row[data-ofk="lcm"]') || {}).style.display;
    const tyi = document.querySelector('#co-ty-texts input[data-ty="b"]'); tyi.value = "نص شكر جديد";
    await Admin.publishCheckout(); out.ofd = sv && sv.ofd; out.oc = sv && sv.oc; out.compat = sv && { wa: sv.showWhatsappBtn, fl: sv.fieldLabels, ty: sv.ty }; sv = null; tyi.value = tyi.getAttribute("data-def");
    // إعادة الافتراضي لقسم المحتوى فقط
    Admin.ofdReset("co-of-a"); out.reset = { lnm: byKey("lnm").value === byKey("lnm").getAttribute("data-def"), obgKept: byKey("obg").value.toLowerCase() === "#112233" };
    // إعداد قديم (oc) يُشتقّ منه الإعداد الجديد
    Admin.checkout = { waNumber: "213541138189", orderBtnText: "زر قديم", fieldLabels: { name: "اسم قديم", phone: "رقم الهاتف", commune: "البلدية" }, showOffers: false, oc: { t: "عنوان قديم", L: { ap: "طبّق" }, x: ["dt"], bg: "#abcdef", r: 20, w: "50" } }; Admin.renderCheckoutSettings();
    out.mig = { ttl: byKey("ottl").value, btn: byKey("obtn").value, nm: byKey("lnm").value, ph: byKey("lph").value === byKey("lph").getAttribute("data-def"), ap: byKey("lap").value, dt: byKey("fdt").checked, of: byKey("fof").checked, bg: byKey("obg").value, r: byKey("orad").value, w: byKey("ofw").value };
    // ofd محفوظ يُحمَّل
    Admin.checkout = { waNumber: "213541138189", ofd: { ottl: "عنوان محفوظ", fgp: false, obg: "#010203" } }; Admin.renderCheckoutSettings(); out.loaded = [byKey("ottl").value, byKey("fgp").checked, byKey("obg").value];
    const pane = id => { const e = g(id); const q = e && e.closest('[id^="co-pane-"]'); return q ? q.id.replace("co-pane-", "") : ""; }, vis = () => ["content", "style", "adv"].map(k => !g("co-pane-" + k).classList.contains("hidden"));
    out.seg = { btns: Array.from(document.querySelectorAll("#co-seg [data-co]")).map(b => b.textContent.trim()), v0: vis(), adv: ["co-antibot", "co-dup", "co-phonedz", "co-wa-number", "co-wa-auto"].map(pane), content: ["co-of-a", "co-of-b", "co-wa-tpl", "co-ty-texts", "co-extra-list", "co-show-cart", "co-steps"].map(pane), style: pane("co-of-s") };
    out.acc = { heads: Array.from(document.querySelectorAll("#co-pane-content .co-ach span")).map(x => x.textContent.trim()), aIn: !!g("co-of-a").closest('[data-acc="ct"]'), bIn: !!g("co-of-b").closest('[data-acc="co"]'), msgIn: !!g("co-wa-tpl").closest('[data-acc="msg"]') && !!g("co-ty-texts").closest('[data-acc="msg"]') };
    Admin.coAcc("co"); out.acc.coOpen = !document.querySelector('[data-acc="co"] .co-acb').classList.contains("hidden"); Admin.coAcc("co");
    Admin.coTab("style"); out.seg.v1 = vis(); Admin.coTab("adv"); out.seg.v2 = vis(); out.seg.first = (g("co-pane-adv").querySelector(".section-title") || {}).textContent; Admin.coTab("content"); out.seg.v3 = vis();
    // لا إعدادات فارغة: التعريف يتأخر ثم يجهز ← تُرسم التحكّمات (كانت تستسلم بعد 10 ثوانٍ على الهاتف)، وفتح الصفحة يرسمها إن كانت فارغة
    { const real = Admin.ofdSpec.bind(Admin); let n = 0; Admin.ofdSpec = () => (++n < 4 ? [] : real()); ["co-of-a", "co-of-b", "co-of-s"].forEach(i => { const e = document.getElementById(i); if (e) e.innerHTML = ""; }); Admin._ofdN = 0; Admin.renderCheckoutSettings();
      out.wait = !!document.querySelector("#co-of-a .co-wait"); await wait(2600); Admin.ofdSpec = real; out.late = document.querySelectorAll("#co-of-a [data-ofk],#co-of-b [data-ofk],#co-of-s [data-ofk]").length;
      out.reopen = out.late; }
    // المطوّر الحقيقي: المفتش يعرض إعداد المتجر العام (ofd) ويحفظ قرار الصفحة
    Admin.checkout = { waNumber: "213541138189", ofd: { ottl: "عنوان المتجر", lwl: "ولاية المتجر", lnm: "اسم المتجر", obtn: "زر المتجر", fgp: false, obg: "#123456" } };
    Admin.products = [{ slug: "pack4", title: "ب", price: 4200, offers: [], images: [], active: true, cat: "x", stock: 5 }];
    const pg = { v: 1, title: "t", slug: "oc", bg: "#fff", ff: "Cairo", header: false, footer: false, css: "", sections: [{ id: "s1", set: { cls: "t-sec", layout: "boxed" }, cols: [{ id: "c1", set: {}, widgets: [{ id: "o1", type: "orderorig", set: { prod: "pack4" } }] }] }] };
    try {
      PBApp.open(pg, "", true); await wait(2500); PBApp.E.sel = "o1"; PBApp.E.tab = "c"; PBApp.E.accT = { c: { ct: true, co: true } }; PBApp.renderInspectorNow(); await wait(500);
      const q = k => document.querySelector('[data-k="' + k + '"]'), cb = q("fgp");
      out.ed = { ttl: q("ottl") && q("ottl").value, wl: q("lwl") && q("lwl").value, nm: q("lnm") && q("lnm").value, btn: q("obtn") && q("obtn").value, gpOn: cb && cb.checked, noWa: !q("wag") && !q("wai") && !q("wap") && !q("fwo"), cmOn: q("fcm") && q("fcm").checked };
      if (cb) { cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true })); cb.dispatchEvent(new Event("input", { bubbles: true })); }
      await wait(400); out.edJson = PBApp.pageJson().match(/"fy":\[[^\]]*\]/);
      const wl = q("lwl"); if (wl) { wl.value = "ولاية الصفحة"; wl.dispatchEvent(new Event("input", { bubbles: true })); wl.dispatchEvent(new Event("change", { bubbles: true })); } await wait(400); out.edJson2 = /"lwl":"ولاية الصفحة"/.test(PBApp.pageJson());
    } catch (e) { out.edErr = String(e).slice(0, 200); }
    GH.putFile = o0; GH.cfg = c0; Priv.set = p0; return out;
  });
  t("اللوحة: تحكّمات إضافة النموذج هي نفسها تحكّمات عنصر المحرر (العدد يطابق تعريف العنصر نفسه) موزّعة على المحتوى وخيارات العرض والتنسيق", P.counts.a + P.counts.b + P.counts.s === P.counts.spec && P.counts.a >= 20 && P.counts.b >= 8 && P.counts.s >= 10, P.counts);
  t("اللوحة: كل نص يظهر بقيمته الافتراضية كما في المحرر (لا حقول فارغة)، وكل الألوان والخانات المفعّلة افتراضياً، والتسميات نفسها", P.def.txt && P.def.colors && P.def.sw && P.def.labels && P.def.empty === 0, P.def);
  t("اللوحة: فيها كل عناصر المحرر المطلوبة: كل النصوص، وإظهار/إخفاء كل الخانات (البلدية، الموقع، نوع التوصيل، كود الخصم، واتساب، الملاحظة، المبلغ في الزر، العروض وتفاصيلها)، وعرض الخانات، والألوان والتدوير وحجم النص وشكل العروض", P.keys.content && P.keys.toggles && P.keys.ofw && P.keys.style, P.keys);
  t("اللوحة: حفظ الافتراضي كما هو لا يكتب ofd ولا oc ولا ty، وتبقى مفاتيح الأزرار والتسميات القديمة بقيمها الافتراضية", P.saved0 && P.saved0.ofd === false && P.saved0.oc === false && P.saved0.ty === false && P.saved0.wa === true && P.saved0.of === true && P.saved0.btn === "✅ تأكيد الطلب" && P.saved0.fl.name === "الاسم الكامل", P.saved0);
  t("اللوحة: التعديل يُحفظ في ofd (مفاتيح العنصر) ويُشتقّ منه oc للمتجر (نص L، إخفاء x، لون، عرض الخانات، تدوير)، ويحدّث مفتاح واتساب القديم والتسميات ونص الشكر", P.ofd && P.ofd.lnm === "اسمك الكريم" && P.ofd.fgp === false && P.ofd.obg === "#112233" && P.ofd.ofw === "100" && P.ofd.orad === 30 && P.ofd.fbt === false && P.ofd.fwa === false && P.oc && P.oc.L && P.oc.L.nm === "اسمك الكريم" && P.oc.L.wl === "ولايتك" && P.oc.x.includes("gp") && P.oc.x.includes("cm") && P.oc.x.includes("bt") && P.oc.x.includes("wa") && P.oc.bg === "#112233" && P.oc.w === "100" && P.oc.r === 30 && P.compat.wa === false && P.compat.fl.name === "اسمك الكريم" && JSON.stringify(P.compat.ty) === '{"b":"نص شكر جديد"}', { ofd: P.ofd, oc: P.oc, compat: P.compat });
  t("اللوحة: إخفاء خانة البلدية يُخفي حقل «عنوان البلدية» التابع لها (showIf كما في المحرر)", P.showIf === "none", P.showIf);
  t("اللوحة: «استرجاع الافتراضي» يعيد قسمه فقط", P.reset.lnm && P.reset.obgKept, P.reset);
  t("اللوحة: الإعداد القديم (oc ومفاتيح الأزرار والتسميات والعروض) يُشتقّ منه الجديد بلا فقد", P.mig.ttl === "عنوان قديم" && P.mig.btn === "زر قديم" && P.mig.nm === "اسم قديم" && P.mig.ph && P.mig.ap === "طبّق" && P.mig.dt === false && P.mig.of === false && P.mig.bg === "#abcdef" && P.mig.r === "20" && P.mig.w === "50", P.mig);
  t("اللوحة: ofd المحفوظ يُحمَّل", P.loaded[0] === "عنوان محفوظ" && P.loaded[1] === false && P.loaded[2] === "#010203", P.loaded);
  t("اللوحة: ثلاثة أقسام مثل المحرر (محتوى / تنسيق / متقدم) والتبديل يعمل", JSON.stringify(P.seg.btns) === JSON.stringify(["محتوى", "تنسيق", "متقدم"]) && JSON.stringify(P.seg.v0) === "[true,false,false]" && JSON.stringify(P.seg.v1) === "[false,true,false]" && JSON.stringify(P.seg.v2) === "[false,false,true]" && JSON.stringify(P.seg.v3) === "[true,false,false]", P.seg);
  t("اللوحة: داخل «محتوى» مجموعات (المحتوى / الرسائل / خيارات العرض) والطيّ يعمل، والحماية أول ما في «متقدم»، والتنسيق في «تنسيق»", JSON.stringify(P.acc.heads) === JSON.stringify(["المحتوى", "الرسائل", "خيارات العرض"]) && P.acc.aIn && P.acc.bIn && P.acc.msgIn && P.acc.coOpen && P.seg.adv.every(x => x === "adv") && /الحماية/.test(P.seg.first) && P.seg.content.every(x => x === "content") && P.seg.style === "style", { acc: P.acc, seg: P.seg });
  t("المطوّر الحقيقي: المفتش يعرض إعداد المتجر العام (عنوان، ولاية، اسم، زر) افتراضياً، والموقع المخفي عاماً يظهر غير مفعّل مع تنبيه، وتفعيله يحفظ fy وتعديل النص يحفظ نص الصفحة، ولا حقول رسالة واتساب في المحرر", P.ed && P.ed.ttl === "عنوان المتجر" && P.ed.wl === "ولاية المتجر" && P.ed.nm === "اسم المتجر" && P.ed.btn === "زر المتجر" && P.ed.gpOn === false && P.ed.noWa === true && P.ed.cmOn === true && P.edJson && /gp/.test(P.edJson[0]) && P.edJson2 === true, P);
  t("إعدادات الإضافة لا تبقى فارغة: رسالة تحميل ثم رسم كامل عند جاهزية المحرر (بلا استسلام بعد 10 ثوانٍ)", P.wait && P.late >= 40 && P.reopen >= 40, P);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
