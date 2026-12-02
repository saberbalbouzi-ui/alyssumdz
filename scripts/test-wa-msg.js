/* رسالة الطلب على واتساب = قالب كامل قابل للتعديل من «نموذج الطلب»: (1) الافتراضي مطابق حرفياً للرسالة القديمة (صفحة المنتج والسلة) وسطر الكمية مع القطعة المجانية يطابق الإجمالي؛ (2) قالب مخصّص كامل (عناصر {…} وسطر منتج) يظهر في الرسالة الحقيقية؛ (3) التحية/المقدّمة/السطر الأخير القديمة تُدمج في الافتراضي؛ (4) اللوحة: الحقول تعرض النص الافتراضي كاملاً قابلاً للتعديل ولا يُحفظ شيء إن لم يتغيّر، وأزرار العناصر تُدرج عند المؤشر، والمعاينة تتبع، والاسترجاع، وتطابق افتراضي اللوحة مع المتجر. NODE_PATH=/opt/node-tools/node_modules  (خادم: python3 -m http.server 8765) */
const { chromium, devices } = require("playwright"), declareProtect = require("../tests/_declared-protect");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const PORT = process.env.PORT || 8765, b = await chromium.launch(), errs = [], nz = s => String(s).replace(/[   ]/g, " ");
  let CK = {}, TPL = null;
  const runOrder = async (ckCfg) => {
    CK = ckCfg; const c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }); await declareProtect(c); const p = await c.newPage();
    p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
    await p.route(/supabase\.co|fonts\.|generativelanguage|facebook|google|tiktok/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
    await p.route(/assets\/data\/checkout\.json/, r => r.fulfill({ status: 200, headers: { "content-type": "application/json" }, body: JSON.stringify(CK) }));
    await p.addInitScript(() => { window.__opened = []; window.open = u => { window.__opened.push(String(u || "")); return { location: { set href(v) { window.__opened.push(String(v)); } }, close() { } }; }; });
    await p.goto("http://localhost:" + PORT + "/p/anti-acne/", { waitUntil: "load" });
    await p.waitForFunction(() => { const w = document.getElementById("wilaya"), o = document.querySelector("#offers .offer"); return w && w.options.length > 1 && o; }, null, { timeout: 25000 });
    await p.waitForTimeout(600); TPL = await p.evaluate(() => WA_TPL);
    const offs = await p.$$("#offers .offer"); await offs[offs.length - 1].click(); await p.waitForTimeout(300);
    await p.fill("#name", "اختبار"); await p.fill("#phone", "0555123456");
    await p.evaluate(() => { const w = document.getElementById("wilaya"); w.selectedIndex = 16; w.dispatchEvent(new Event("change", { bubbles: true })); });
    await p.waitForTimeout(700);
    await p.evaluate(() => { const m = document.getElementById("commune"); if (m && m.tagName === "SELECT" && m.options.length > 1) { m.selectedIndex = 1; m.dispatchEvent(new Event("change", { bubbles: true })); } });
    await p.waitForTimeout(300);
    await p.evaluate(() => { const f = document.getElementById("order-form"); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await p.waitForFunction(() => window.__opened.length > 0, null, { timeout: 15000 }).catch(() => { });
    const op = await p.evaluate(() => window.__opened.slice()), url = op.find(u => /wa\.me/.test(u)) || "";
    const msg = url ? decodeURIComponent(url.split("?text=")[1] || "") : "";
    const cart = await p.evaluate(() => { const v = { "الموقع": "ALYSSUM", "المنتجات": "• أ ×2 = 4800 دج", "المجموع": "4800 دج", "الخصم": "", "نوع_التوصيل": "للمنزل", "الولاية": "Alger", "البلدية": " / Alger Centre", "رسم_التوصيل": "540 دج", "الإجمالي": "5340 دج", "الاسم": "س", "الهاتف": "0555" }; return waFill(waTpl("c"), v); });
    await c.close(); return { url, msg, cart };
  };
  const EXP = "السلام عليكم ALYSSUM،\nأريد طلب:\n\n• كريمة ضد حب الشباب\n  العرض: اشترِ 2 واحصل على 1 مجاناً\n  السعر: 4800 دج\n  (السعر الأصلي للقطعة: 3400 دج ✂️)\n\nالتوصيل (إلى المنزل — Alger، Alger Centre): 540 دج\n*الإجمالي: 5340 دج*\n\nالاسم: اختبار\nالهاتف: 0555123456\n\n💵 الدفع عند الاستلام";
  // (1) الافتراضي
  const A = await runOrder({ waAuto: true, waNumber: "213541138189" });
  t("الافتراضي: الرسالة مطابقة حرفياً للصيغة القديمة (تحية، منتج، كمية بالقطعة المجانية، عرض، سعر أصلي، توصيل، إجمالي، بيانات، سطر أخير)", nz(A.msg) === EXP, A.msg);
  t("الافتراضي: رسالة السلة مطابقة للصيغة القديمة", nz(A.cart) === "السلام عليكم ALYSSUM، أريد تأكيد طلبي:\n\n• أ ×2 = 4800 دج\n\nالمجموع: 4800 دج\nالتوصيل (للمنزل - Alger / Alger Centre): 540 دج\n*الإجمالي: 5340 دج*\n\nالاسم: س\nالهاتف: 0555", A.cart);
  // (2) قالب مخصّص كامل
  const B = await runOrder({ waAuto: true, waTpl: "طلب جديد من {الاسم} ({الهاتف})\n{المنتجات}\nالمجموع: {الإجمالي}\nإلى {الولاية}", waTplL: "- {المنتج} × {الكمية}", waShowOld: false });
  t("قالب مخصّص كامل: النص كله من القالب، وسطر المنتج من قالبه، بلا بقية الصيغة القديمة", nz(B.msg) === "طلب جديد من اختبار (0555123456)\n- كريمة ضد حب الشباب × 3 (2 مدفوعة × 2400 دج + 1 مجانية)\nالمجموع: 5340 دج\nإلى Alger", B.msg);
  // (2ب) نص العرض المجاني المخصّص + مبالغ بلا فاصل آلاف (اتجاه سليم)
  const D2 = await runOrder({ waAuto: true, waOffer: "{n} علب + قارورة عسل مجاناً" });
  t("نص العرض المجاني قابل للتحرير: «العرض: 2 علب + قارورة عسل مجاناً» ثم «السعر: 4800 دج»", /\n  العرض: 2 علب \+ قارورة عسل مجاناً\n  السعر: 4800 دج\n/.test(D2.msg) && !/الكمية: 3/.test(D2.msg), D2.msg);
  t("مبالغ الرسالة بلا فاصل آلاف ولا مسافة ضيّقة/NBSP (لا يعكس واتساب ترتيب الأرقام)", !/[\u202f\u00a0]/.test(D2.msg) && !/\d \d{3} دج/.test(D2.msg), D2.msg);
  // (3) حقول قديمة (تحية/مقدّمة/سطر أخير) تُدمج في الافتراضي
  const C = await runOrder({ waAuto: true, waGreet: "أهلاً {الموقع}!", waIntro: "طلب جديد:", waPay: "كاش", waShowOld: false });
  t("الحقول القديمة (تحية/مقدّمة/سطر أخير) تُدمج في الافتراضي، وإخفاء السعر الأصلي يعمل", /^أهلاً ALYSSUM!\nطلب جديد:\n\n• /.test(nz(C.msg)) && /\n\nكاش$/.test(nz(C.msg)) && !/السعر الأصلي/.test(C.msg) && /\*الإجمالي: 5340 دج\*/.test(nz(C.msg)), C.msg);
  // (4) اللوحة
  const pc = await b.newContext({ ...devices["iPhone 13"] }), pp = await pc.newPage();
  pp.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await pp.route(/supabase\.co/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
  await pp.route(/fonts\.|generativelanguage/, r => r.abort());
  await pp.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await pp.goto("http://localhost:" + PORT + "/admin.html", { waitUntil: "commit" }); await pp.waitForTimeout(9000);
  const P = await pp.evaluate(async () => {
    const out = {}, g = id => document.getElementById(id); window.toast = () => { };
    Admin.checkout = { waNumber: "213541138189" }; Admin.tab("checkout"); await new Promise(r => setTimeout(r, 500)); Admin.renderCheckoutSettings();
    out.def = [g("co-wa-tpl").value, g("co-wa-line").value, g("co-wa-tplc").value]; out.defEq = JSON.stringify(out.def) === JSON.stringify([Admin.WA_TPL_DEF.o, Admin.WA_TPL_DEF.l, Admin.WA_TPL_DEF.c]);
    out.chips = ["co-wa-tpl", "co-wa-line", "co-wa-tplc"].map(id => document.querySelectorAll('#co-wamsg-card .wa-vars[data-for="' + id + '"] button').length);
    out.prev = g("co-wa-prev").textContent; out.tpl = Admin.WA_TPL_DEF;
    let sv = null; const o0 = GH.putFile, c0 = GH.cfg, p0 = Priv.set; GH.cfg = () => ({ token: "x" }); Priv.set = async () => true; GH.putFile = async (path, c) => { if (/checkout\.json/.test(path)) sv = JSON.parse(decodeURIComponent(escape(atob(c)))); return { content: { sha: "x" } }; };
    await Admin.publishCheckout(); out.saved0 = sv && ["waTpl", "waTplL", "waTplC", "waGreet", "waIntro", "waPay"].filter(k => k in sv); sv = null;
    const ta = g("co-wa-tpl"); ta.value = "مرحباً"; ta.setSelectionRange(6, 6); Admin.waIns("co-wa-tpl", "{الاسم}"); out.ins = ta.value; out.prev2 = g("co-wa-prev").textContent;
    g("co-wa-showold").checked = false; g("co-wa-line").value = "{المنتج}{السعر_الأصلي}"; Admin.waMsgPreview(); out.prev3 = g("co-wa-prev").textContent;
    await Admin.publishCheckout(); out.saved1 = sv && { o: sv.waTpl, l: sv.waTplL, c: sv.waTplC, old: sv.waShowOld }; sv = null;
    Admin.waMsgReset(); out.reset = [g("co-wa-tpl").value === Admin.WA_TPL_DEF.o, g("co-wa-line").value === Admin.WA_TPL_DEF.l, g("co-wa-showold").checked];
    Admin.checkout = { waNumber: "213541138189", waGreet: "أهلاً {الموقع}!", waIntro: "طلب جديد:", waPay: "كاش" }; Admin.renderCheckoutSettings(); out.legacy = g("co-wa-tpl").value.split("\n").slice(0, 2).concat(g("co-wa-tpl").value.split("\n").slice(-1));
    Admin.checkout = { waNumber: "213541138189", waTpl: "نص محفوظ {الاسم}" }; Admin.renderCheckoutSettings(); out.loaded = g("co-wa-tpl").value;
    out.bg = Array.from(document.querySelectorAll("#tab-checkout label")).filter(l => l.querySelector("input[type=checkbox]")).map(l => getComputedStyle(l).backgroundColor);
    GH.putFile = o0; GH.cfg = c0; Priv.set = p0; return out;
  });
  t("اللوحة: الرسالة كاملة بنصها الافتراضي قابلة للتعديل (ثلاثة قوالب)، وتطابق افتراضي المتجر حرفياً", P.defEq && JSON.stringify(P.tpl) === JSON.stringify(TPL), { defEq: P.defEq });
  t("اللوحة: أزرار العناصر لكل قالب (11 / 7 / 11)", JSON.stringify(P.chips) === "[11,7,11]", P.chips);
  t("اللوحة: المعاينة تعرض الرسالة كاملة بقيم تجريبية بلا أقواس متبقية", /^السلام عليكم .+،\nأريد طلب:\n\n• اسم المنتج\n  العرض: اشترِ 2 واحصل على 1 مجاناً\n  السعر: 3200 دج/.test(P.prev) && /\*الإجمالي: 3900 دج\*/.test(P.prev) && !/\{[^}]+\}/.test(P.prev), P.prev);
  t("اللوحة: حفظ النص كما هو لا يكتب أي قالب ولا حقولاً قديمة", Array.isArray(P.saved0) && P.saved0.length === 0, P.saved0);
  t("اللوحة: «إدراج عنصر» عند المؤشر، والمعاينة تتبع، وإخفاء السعر الأصلي يُفرغ {السعر_الأصلي}", P.ins === "مرحباً{الاسم}" && /^مرحباً الاسم الكامل$/.test(P.prev2.trim().replace("مرحباًالاسم الكامل", "مرحباً الاسم الكامل")) && !/السعر الأصلي/.test(P.prev3), { ins: P.ins, p2: P.prev2, p3: P.prev3 });
  t("اللوحة: الحفظ يكتب ما خالف الافتراضي فقط (رسالة المنتج وسطره دون رسالة السلة) مع علم السعر الأصلي", P.saved1 && P.saved1.o === "مرحباً{الاسم}" && P.saved1.l === "{المنتج}{السعر_الأصلي}" && !P.saved1.c && P.saved1.old === false, P.saved1);
  t("اللوحة: الاسترجاع يعيد الافتراضي، والحقول القديمة (تحية/مقدّمة/سطر أخير) تُدمج في المعروض، والمحفوظ يُحمَّل", P.reset.every(Boolean) && P.legacy[0] === "أهلاً {الموقع}!" && P.legacy[1] === "طلب جديد:" && P.legacy[2] === "كاش" && P.loaded === "نص محفوظ {الاسم}", { r: P.reset, l: P.legacy, ld: P.loaded });
  t("إعدادات نموذج الطلب: صفوف خانات الاختيار نصوص عادية بلا خلفية ليمونية (لا تُعامَل كأزرار)", P.bg.length >= 8 && P.bg.every(c => c === "rgba(0, 0, 0, 0)" || c === "transparent"), P.bg);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
