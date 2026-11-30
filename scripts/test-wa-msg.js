/* رسالة الطلب على واتساب: (1) الصيغة الافتراضية بلا إعدادات تبقى كما كانت وسطر الكمية مع قطعة مجانية يطابق الإجمالي؛ (2) نصوص «نموذج الطلب» المخصّصة (تحية/مقدّمة/سطر أخير/إخفاء السعر الأصلي، و{الموقع}) تظهر في الرسالة الحقيقية المفتوحة بعد الطلب؛ (3) اللوحة: الحقول تُحفظ في إعداد النموذج وتُحمَّل ثانيةً والمعاينة تتبعها. NODE_PATH=/opt/node-tools/node_modules  (خادم: python3 -m http.server 8765) */
const { chromium, devices } = require("playwright"), declareProtect = require("../tests/_declared-protect");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const PORT = process.env.PORT || 8765, b = await chromium.launch(), errs = [];
  let CK = {};
  const runOrder = async (ckCfg) => {
    CK = ckCfg; const c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }); await declareProtect(c); const p = await c.newPage();
    p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
    await p.route(/supabase\.co|fonts\.|generativelanguage|facebook|google|tiktok/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
    await p.route(/assets\/data\/checkout\.json/, r => r.fulfill({ status: 200, headers: { "content-type": "application/json" }, body: JSON.stringify(CK) }));
    await p.addInitScript(() => { window.__opened = []; window.open = u => { window.__opened.push(String(u || "")); return { location: { set href(v) { window.__opened.push(String(v)); } }, close() { } }; }; });
    await p.goto("http://localhost:" + PORT + "/p/anti-acne/", { waitUntil: "load" });
    await p.waitForFunction(() => { const w = document.getElementById("wilaya"), o = document.querySelector("#offers .offer"); return w && w.options.length > 1 && o; }, null, { timeout: 25000 });
    await p.waitForTimeout(600);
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
    await c.close(); return { url, msg };
  };
  // (1) الافتراضي
  const A = await runOrder({ waAuto: true, waNumber: "213541138189" });
  t("الافتراضي: التحية والمقدّمة والسطر الأخير كما كانت", /^السلام عليكم .+،\nأريد طلب:\n/.test(A.msg) && /💵 الدفع عند الاستلام\s*$/.test(A.msg), A.msg);
  const qm = A.msg.match(/الكمية: (\d+) \((\d+) مدفوعة × ([\d\s ,.]+?) دج \+ (\d+) مجانية\) = ([\d\s ,.]+?) دج/) || [];
  const num = s => Number(String(s || "").replace(/[^\d]/g, ""));
  t("مع قطعة مجانية: «الكمية: 3 (2 مدفوعة × سعر + 1 مجانية) = الإجمالي» والحساب يطابق", qm.length && num(qm[1]) === num(qm[2]) + num(qm[4]) && num(qm[2]) * num(qm[3]) === num(qm[5]), { qm: qm.slice(1), msg: A.msg });
  // (2) مخصَّص
  const B = await runOrder({ waAuto: true, waNumber: "213541138189", waGreet: "أهلاً {الموقع}!", waIntro: "طلب جديد من الموقع:", waPay: "الدفع كاش عند التسليم", waShowOld: false });
  t("مخصَّص: التحية ({الموقع} ← الاسم) والمقدّمة والسطر الأخير تظهر والسعر الأصلي مخفي", /^أهلاً [^{}\n]+!\nطلب جديد من الموقع:\n/.test(B.msg) && /الدفع كاش عند التسليم\s*$/.test(B.msg) && !/السعر الأصلي/.test(B.msg) && !/الدفع عند الاستلام/.test(B.msg) && !/\{الموقع\}/.test(B.msg), B.msg);
  t("باقي الرسالة لم تتغيّر (المنتج والإجمالي والاسم والهاتف)", /كريمة ضد حب الشباب/.test(B.msg) && /\*الإجمالي: /.test(B.msg) && /الاسم: اختبار\nالهاتف: 0555123456/.test(B.msg), B.msg);
  // (3) اللوحة
  const pc = await b.newContext({ ...devices["iPhone 13"] }), pp = await pc.newPage();
  pp.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await pp.route(/supabase\.co/, r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: "[]" }));
  await pp.route(/fonts\.|generativelanguage/, r => r.abort());
  await pp.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await pp.goto("http://localhost:" + PORT + "/admin.html", { waitUntil: "commit" }); await pp.waitForTimeout(9000);
  const P = await pp.evaluate(async () => {
    const out = {}; window.toast = () => { };
    const g = id => document.getElementById(id);
    Admin.checkout = { waNumber: "213541138189" }; Admin.tab("checkout"); await new Promise(r => setTimeout(r, 500)); Admin.renderCheckoutSettings();
    out.def = [g("co-wa-greet").value, g("co-wa-intro").value, g("co-wa-pay").value, g("co-wa-showold").checked];
    let sv0 = null; const o0 = GH.putFile, c0 = GH.cfg, p0 = Priv.set; GH.cfg = () => ({ token: "x" }); Priv.set = async () => true; GH.putFile = async (path, c) => { if (/checkout\.json/.test(path)) sv0 = JSON.parse(decodeURIComponent(escape(atob(c)))); return { content: { sha: "x" } }; };
    await Admin.publishCheckout(); GH.putFile = o0; GH.cfg = c0; Priv.set = p0; out.defSaved = sv0 && [sv0.waGreet, sv0.waIntro, sv0.waPay];
    g("co-wa-greet").value = "أهلاً"; g("co-wa-intro").value = "x"; g("co-wa-pay").value = "y"; Admin.waMsgReset(); out.reset = [g("co-wa-greet").value, g("co-wa-intro").value, g("co-wa-pay").value];
    Admin.checkout = { waNumber: "213541138189", waGreet: "أهلاً {الموقع}!", waIntro: "طلب جديد:", waPay: "كاش", waShowOld: false };
    Admin.tab("checkout"); await new Promise(r => setTimeout(r, 500)); Admin.renderCheckoutSettings();
    const f = id => document.getElementById(id);
    out.bg = Array.from(document.querySelectorAll("#tab-checkout label")).filter(l => l.querySelector("input[type=checkbox]")).map(l => getComputedStyle(l).backgroundColor); out.vals = [f("co-wa-greet").value, f("co-wa-intro").value, f("co-wa-pay").value, f("co-wa-showold").checked];
    out.prev = f("co-wa-prev").textContent;
    f("co-wa-showold").checked = true; f("co-wa-greet").value = ""; f("co-wa-greet").dispatchEvent(new Event("input", { bubbles: true }));
    out.prev2 = f("co-wa-prev").textContent;
    let saved = null; const orig = GH.putFile, oc = GH.cfg, ops = Priv.set; GH.cfg = () => ({ token: "x" }); Priv.set = async () => true; GH.putFile = async (path, c) => { if (/checkout\.json/.test(path)) saved = JSON.parse(decodeURIComponent(escape(atob(c)))); return { content: { sha: "x" } }; };
    try { await Admin.publishCheckout(); } catch (e) { out.err = String(e).slice(0, 120); }
    GH.putFile = orig; GH.cfg = oc; Priv.set = ops; out.saved = saved && { g: saved.waGreet, i: saved.waIntro, p: saved.waPay, o: saved.waShowOld, n: saved.waNumber };
    return out;
  });
  t("اللوحة: النص الافتراضي يظهر في الحقول قابلاً للتعديل (بلا إعداد محفوظ)، وحفظه كما هو يُخزَّن فارغاً (يتبع الافتراضي)، وزر الاسترجاع يعيده", JSON.stringify(P.def) === JSON.stringify(["السلام عليكم {الموقع}،", "أريد طلب:", "💵 الدفع عند الاستلام", true]) && JSON.stringify(P.defSaved) === JSON.stringify(["", "", ""]) && JSON.stringify(P.reset) === JSON.stringify(["السلام عليكم {الموقع}،", "أريد طلب:", "💵 الدفع عند الاستلام"]), P);
  t("اللوحة: الحقول تُحمَّل من إعداد النموذج وتظهر في المعاينة (تحية مخصّصة بالاسم، مقدّمة، سطر أخير، بلا سعر أصلي)", P.vals[0] === "أهلاً {الموقع}!" && P.vals[1] === "طلب جديد:" && P.vals[2] === "كاش" && P.vals[3] === false && /^أهلاً .+!\nطلب جديد:/.test(P.prev) && /كاش\s*$/.test(P.prev) && !/السعر الأصلي/.test(P.prev), P);
  t("إعدادات نموذج الطلب: صفوف خانات الاختيار نصوص عادية بلا خلفية ليمونية (لا تُعامَل كأزرار)", P.bg.length >= 8 && P.bg.every(c => c === "rgba(0, 0, 0, 0)" || c === "transparent"), P.bg);
  t("اللوحة: تفريغ التحية يعيد الافتراضي في المعاينة وتفعيل السعر الأصلي يُظهره", /^السلام عليكم .+،\n/.test(P.prev2) && /السعر الأصلي/.test(P.prev2), P.prev2);
  t("اللوحة: «حفظ ونشر» يكتب الحقول الأربعة في الإعداد ويُبقي الرقم", P.saved && P.saved.g === "" && P.saved.i === "طلب جديد:" && P.saved.p === "كاش" && P.saved.o === true && P.saved.n === "213541138189", P);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
