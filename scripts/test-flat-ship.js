/* سعر التوصيل الموحّد: خيار في إعدادات نموذج الطلب (يُنشر ويطبَّق في المتجر) وفي نموذج الطلب اليدوي؛ وزرّا «تطبيق سعر موحّد/قالب المناطق» محذوفان. NODE_PATH=/opt/node-tools/node_modules node scripts/test-flat-ship.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), errs = [], port = process.env.PORT || 8765;
  const route = p => p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  // 1) المتجر
  const s = await b.newPage(); s.on("pageerror", e => errs.push(String(e).slice(0, 200))); await route(s);
  await s.goto("http://localhost:" + port + "/index.html", { waitUntil: "commit" }); await s.waitForTimeout(5000);
  const S = await s.evaluate(() => { try { const w = { id: 16, name: "Alger", home: 600, stop: 400 }, o = {};
    applyCheckout({ flatShip: { on: false, home: 700, stop: 450 } }); o.off = shipQuote(w, "", "home", 0).fee;
    applyCheckout({ flatShip: { on: true, home: 700, stop: 450 } }); o.homeF = shipQuote(w, "", "home", 0).fee; o.stopF = shipQuote(w, "", "stop", 0).fee;
    o.freeKeeps = shipQuote(Object.assign({ fh: true }, w), "", "home", 0).fee;
    o.freeProduct = shipQuote(w, "", "home", 0, "free", { home: 0, stop: 0 }).fee;
    applyCheckout({ flatShip: { on: true, home: 700 } }); o.stopFallback = shipQuote(w, "", "stop", 0).fee;
    applyCheckout({}); o.cleared = shipQuote(w, "", "home", 0).fee; return o; } catch (e) { return { fatal: String(e) }; } });
  t("مطفأ: لا يتغيّر السعر (يبقى سعر الشركة/الولاية الأصلي لا 700)", S.off !== 700 && S.off > 0, S);
  t("مفعّل: منزل 700 ومكتب 450", S.homeF === 700 && S.stopF === 450, S);
  t("التوصيل المجاني بالولاية يبقى 0", S.freeKeeps === 0, S);
  t("سعر المنتج الثابت (free) يتقدّم على الموحّد", S.freeProduct === 0, S);
  t("مكتب غير مضبوط ⟵ يأخذ سعر المنزل", S.stopFallback === 700, S);
  t("إزالة الإعداد ⟵ عودة للسعر الأصلي نفسه", S.cleared === S.off, S);
  // 2) اللوحة
  const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); }); await route(p);
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + port + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, o = {}, wait = ms => new Promise(r => setTimeout(r, ms)); const toasts = []; window.toast = m => toasts.push(String(m));
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    // الإعدادات: تحميل ونشر
    A.checkout = { flatShip: { on: true, home: 650, stop: 350 } }; A.fillCheckoutForm ? A.fillCheckoutForm() : null;
    const fn = Object.keys(A).find(k => typeof A[k] === "function" && /fillCheckout|loadCheckoutForm|checkoutFill/i.test(k)); o.fn = fn || null;
    o.cfg = A.flatShipCfg(); A.checkout = {}; o.none = A.flatShipCfg(); A.checkout = { flatShip: { on: false, home: 650 } }; o.partial = A.flatShipCfg();
    A.checkout = { flatShip: { on: true, home: 650, stop: 350 } };
    const w = { id: 16, name: "Alger", home: 600, stop: 400 };
    o.fee = [A.shipFeeFor(w, "", "home", "flat").fee, A.shipFeeFor(w, "", "stop", "flat").fee, A.shipFeeFor(w, "", "home", true).fee];
    // الطلب اليدوي
    A.products = [{ slug: "pk", title: "منتج", price: 2000, active: true, offers: [], images: [] }]; A.renderStats = () => { }; A.renderOrders = () => { };
    ManualOrder.open({ mode: "new" }); await wait(700); const sel = document.getElementById("mo-ps"); o.ps = sel ? { vals: [...sel.options].map(x => x.value), cur: sel.value } : null;
    const wil = document.getElementById("mo-wil"); if (wil) { const v = [...wil.options].find(x => /16|Alger|الجزائر/.test(x.textContent)); if (v) { wil.value = v.value; wil.dispatchEvent(new Event("change")); } } await wait(500);
    o.moFee = document.getElementById("mo-fee") ? document.getElementById("mo-fee").value : null;
    // نموذج الإعدادات: تعبئة ونشر
    A.checkout = { waNumber: "213550000000", flatShip: { on: true, home: 650, stop: 350 } }; A.renderCheckoutSettings(); await wait(300);
    o.form = { on: $f("co-flat-on").checked, h: $f("co-flat-home").value, s: $f("co-flat-stop").value };
    let sent = null; const gc = GH.cfg; GH.cfg = () => ({ token: "x", repo: "a/b", branch: "main" }); GH.putFile = async (path, b64) => { sent = JSON.parse(decodeURIComponent(escape(atob(b64)))); return { content: { sha: "z" } }; };
    $f("co-flat-home").value = "700"; $f("co-flat-stop").value = ""; await A.publishCheckout(); o.sent = sent && sent.flatShip;
    $f("co-flat-on").checked = true; $f("co-flat-home").value = ""; $f("co-flat-stop").value = ""; sent = null; await A.publishCheckout(); o.blocked = sent === null && toasts.some(x => /السعر الموحّد/.test(x));
    $f("co-flat-on").checked = false; $f("co-flat-home").value = ""; await A.publishCheckout(); o.cleared = sent && sent.flatShip === undefined;
    // زرّا المناطق محذوفان
    o.btns = !!document.querySelector("[data-zio-flat],[data-zio-three]");
    return o; } catch (e) { return { fatal: String(e) }; } });
  t("flatShipCfg: يقرأ {on,home,stop} ويكمّل الناقص ويُرجع null بلا إعداد", R.cfg && R.cfg.on && R.cfg.home === 650 && R.cfg.stop === 350 && R.none === null && R.partial && R.partial.on === false && R.partial.stop === 650, R);
  t("shipFeeFor(..., 'flat'): 650/350 ومصدر المناطق يبقى سعر الولاية 600", R.fee && R.fee[0] === 650 && R.fee[1] === 350 && R.fee[2] === 600, R.fee);
  t("نموذج الإعدادات يعرض القيم المحفوظة", R.form && R.form.on === true && R.form.h === "650" && R.form.s === "350", R.form);
  t("النشر: flatShip={on,home:700} بلا مكتب", R.sent && R.sent.on === true && R.sent.home === 700 && R.sent.stop === undefined, R.sent);
  t("تفعيله بلا أي سعر يُمنع برسالة", R.blocked === true, R);
  t("إلغاء القيم ⟵ يُحذف flatShip من الملف", R.cleared === true, R);
  t("الطلب اليدوي: خيار «سعر التوصيل الموحّد» موجود ومختار افتراضياً حين يكون الموحّد مفعّلاً", R.ps && R.ps.vals.includes("flat") && R.ps.cur === "flat", R.ps);
  t("الطلب اليدوي: رسم الجزائر يُحسب 650 بالموحّد", String(R.moFee) === "650", R.moFee);
  t("لا زر «تطبيق سعر موحّد/قالب المناطق» في الواجهة", R.btns === false, R);
  const src = require("fs").readFileSync("assets/js/admin-zones-io.js", "utf8"); t("الكود: لا نص «تطبيق قالب المناطق» ولا «تطبيق سعر موحّد»", !/تطبيق قالب المناطق|تطبيق سعر موحّد/.test(src), 0);
  t("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
