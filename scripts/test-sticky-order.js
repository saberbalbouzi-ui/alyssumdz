/* زر الطلب الثابت: إعداد المتجر (checkout.json stk/stkt) في صفحة المنتج + «حسب المتجر/مفعّل/معطّل» في عنصر «نموذج الطلب» لصفحات الهبوط.
   python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-sticky-order.js */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : "  " + JSON.stringify(x))); };
  async function prod(co) {
    const c = await b.newContext({ ...devices["iPhone 13"] }), p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(String(e)));
    await p.route(/supabase\.co|script\.google\.com|\/functions\/v1\/|googletagmanager|facebook|tiktok/, r => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await p.route(/assets\/data\/checkout\.json/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(co) }));
    await p.addInitScript(() => { try { Object.defineProperty(navigator, "webdriver", { get: () => false }); } catch (e) {} });
    await p.goto("http://localhost:8765/p/rose-water/", { waitUntil: "load" }); await p.waitForTimeout(2500);
    await p.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); }); p._errs = errs; p._c = c; return p;
  }
  const vis = p => p.evaluate(() => { const e = document.querySelector(".sticky-cta"); return !!e && getComputedStyle(e).display !== "none"; });
  const label = p => p.evaluate(() => (document.querySelector(".sticky-cta a") || {}).textContent);
  let p = await prod({ waNumber: "213550000000" });
  ok("بلا إعداد: الشريط الثابت ظاهر كما كان", await vis(p)); const orig = await label(p); ok("بلا إعداد: النص الأصلي", /اطلب الآن/.test(orig), orig); await p._c.close();
  p = await prod({ waNumber: "213550000000", stk: false });
  ok("معطّل: الشريط مخفي", !(await vis(p))); ok("لا أخطاء JS", p._errs.length === 0, p._errs); await p._c.close();
  p = await prod({ waNumber: "213550000000", stk: true, stkt: "اطلب الآن بسرعة" });
  ok("مفعّل بنص مخصّص: ظاهر بالنص الجديد", (await vis(p)) && (await label(p)) === "اطلب الآن بسرعة", await label(p));
  ok("السعر في الشريط بقي", /\d/.test(await p.evaluate(() => (document.getElementById("sticky-price") || {}).textContent || ""))); await p._c.close();

  /* عنصر «نموذج الطلب» في المطوّر: حسب المتجر / مفعّل / معطّل (صفحات الهبوط) */
  const ap = await b.newPage(); const errs = []; ap.on("pageerror", e => errs.push(String(e)));
  await ap.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await ap.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await ap.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await ap.waitForTimeout(6500);
  const R = await ap.evaluate(() => {
    const W = PB.WIDGETS.orderorig, ctx = { products: [], base: "", edit: false }, h = (s, ck) => { Admin.checkout = ck; return W.html(Object.assign({ prod: "p1" }, s), "i", ctx); }, has = x => /data-pbofs/.test(x);
    const o = {}; o.ctl = W.ctl.find(c => c.k === "stk"); o.def = W.def.stk;
    o.inherit_off = has(h({ stk: "" }, { stk: false })); o.inherit_on = h({ stk: "" }, { stk: true, stkt: "اطلب الآن" });
    o.off_page = has(h({ stk: "0" }, { stk: true })); o.on_page = h({ stk: "1", stkt: "نص الصفحة" }, { stk: false });
    o.legacy_true_raw = has(h({ stk: true }, { stk: false })); o.legacy_false_global = has(h({ stk: false }, { stk: true }));
    const w = { type: "orderorig", set: { prod: "p", stk: true } }, w2 = { type: "orderorig", set: { prod: "p", stk: false } };
    const pg = PB.normalize ? PB.normalize({ sections: [{ cols: [{ widgets: [w, w2] }], set: {} }] }) : null; o.norm = [w.set.stk, w2.set.stk];
    return o; });
  ok("عنصر المحرّر: select بثلاث قيم (حسب المتجر/مفعّل/معطّل)", R.ctl && R.ctl.t === "select" && R.ctl.o.map(x => x[0]).join() === ",1,0", R.ctl);
  ok("الافتراضي للعنصر الجديد = حسب المتجر", R.def === "", R.def);
  ok("حسب المتجر والمتجر معطّل: لا زر", R.inherit_off === false);
  ok("حسب المتجر والمتجر مفعّل: زر بنص المتجر", /data-pbofs/.test(R.inherit_on) && /اطلب الآن/.test(R.inherit_on), R.inherit_on);
  ok("معطّل في الصفحة يتقدّم على المتجر", R.off_page === false);
  ok("مفعّل في الصفحة ولو عطّله المتجر، بنص الصفحة", /data-pbofs/.test(R.on_page) && /نص الصفحة/.test(R.on_page), R.on_page);
  ok("القديم true يبقى مفعّلاً", R.legacy_true_raw === true);
  ok("القديم false يتبع المتجر", R.legacy_false_global === true);
  ok("لا أخطاء JS في اللوحة", errs.length === 0, errs.slice(0, 3));
  console.log(`\nPASS=${pass} FAIL=${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})();
