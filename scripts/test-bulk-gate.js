/* التعديل الجماعي: لا تعديل قبل اختيار المنتجات، استثناء المنتجات، عرضان (2 و3) بإعدادات مستقلة، والمراجعة قبل التطبيق، وخط الحقول ≥12.5px على الهاتف. NODE_PATH=/opt/node-tools/node_modules node scripts/test-bulk-gate.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), errs = [], port = process.env.PORT || 8765;
  const p = await b.newPage({ viewport: { width: 420, height: 900 } }); p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage|fonts\.g/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + port + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, o = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = m => { (o.toasts = o.toasts || []).push(String(m)); };
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    const mk = (slug, price) => ({ slug, title: "منتج " + slug, price, cat: "skin", active: true, stock: 10, offers: [{ qty: 1, price }], images: [] });
    A.products = [mk("a", 2000), mk("b", 1000), mk("c", 1500)];
    const AB = AdminBulkProducts; AB.undo(); A.tab("bulkp", document.querySelector('[onclick*="\'bulkp\'"]')); A.renderAll && A.renderAll(); await wait(500);
    AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.state.chosen = false; AB.state.exc.clear(); AB.render(); await wait(200);
    const host = document.getElementById("bulk-products-app"), q = s => host.querySelector(s), fire = (e, ev) => e.dispatchEvent(new Event(ev || "change", { bubbles: true }));
    const set = (id, v) => { const e = q(id); if (e.type === "checkbox") e.checked = v; else e.value = v; fire(e); };
    o.t0 = AB.targets().length; o.hasExc = !!q('[data-ddk="exc"]');
    set("#bp-ofe2", "set"); set("#bp-ofe3", "set"); const on = q("#bp-on-offers"); on.checked = true; fire(on);
    o.ops = AB.readOps().map(x => [x.n, x.act, x.q]);
    const btn = a => q('[data-act="' + a + '"]');
    o.applyDisabled0 = btn("apply").disabled; o.reviewDisabled0 = btn("review").disabled;
    // اختيار «كل المنتجات» صراحةً
    const all = q('[data-ddall="pick"]'); all.checked = true; fire(all); o.t1 = AB.targets().length;
    // استثناء منتج
    const ex = q('[data-dd="exc"][value="b"]'); ex.checked = true; fire(ex); o.t2 = AB.targets().map(x => x.slug).join(",");
    o.applyDisabled1 = btn("apply").disabled; o.hint = (q(".bpx-hint") || {}).innerText || "";
    // مراجعة ثم اعتماد
    btn("review").click(); await wait(250); const ap = document.querySelector('[data-act="approve-review"]'); o.hasApprove = !!ap; ap && ap.click(); await wait(200);
    o.applyDisabled2 = btn("apply").disabled;
    // تعديل بعد المراجعة يُسقط الاعتماد
    set("#bp-ofq2", "3"); o.applyDisabled3 = btn("apply").disabled;
    set("#bp-ofq2", "2");
    const R = AB.buildReview(); const ra = R.rows.find(r => r.slug === "a"); o.aOffers = ra && ra.n.offers.map(x => [x.qty, x.price]); o.hasB = R.rows.some(r => r.slug === "b");
    // خطوط الحقول
    const small = []; host.querySelectorAll(".bpx-fl select,.bpx-fl input,.bpx-fl label,.bpx-ddb,.bpx-ctl select,.bp-ofgrid label,.bp-ofgrid select").forEach(e => { if (e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 12.4) small.push(e.className + e.id); }); o.small = small.slice(0, 6);
    return o; } catch (e) { return { fatal: String(e), st: e.stack && e.stack.slice(0, 300) }; } });
  t("لا منتج مختار افتراضياً: لا تعديل", R.t0 === 0 && R.applyDisabled0 === true && R.reviewDisabled0 === true, R);
  t("قائمة «استثناء المنتجات» موجودة", R.hasExc === true, R);
  t("العرضان الثاني والثالث: عمليتان مستقلتان", JSON.stringify(R.ops) === JSON.stringify([[2, "set", 3], [3, "set", 4]]), R.ops);
  t("اختيار كل المنتجات صراحةً ثم استثناء b", R.t1 === 3 && R.t2 === "a,c", [R.t1, R.t2]);
  t("التطبيق معطَّل قبل المراجعة مع تلميح", R.applyDisabled1 === true && /معاينة/.test(R.hint), [R.applyDisabled1, R.hint]);
  t("بعد اعتماد المراجعة يُفعَّل التطبيق، وأي تعديل بعدها يعطّله", R.hasApprove === true && R.applyDisabled2 === false && R.applyDisabled3 === true, R);
  t("نتيجة المنتج a: عروض 1 و2(3 قطع) و3(4 قطع) ولا يُمسّ المستثنى b", R.aOffers && R.aOffers.length === 3 && R.aOffers[1][0] === 3 && R.aOffers[2][0] === 4 && R.hasB === false, [R.aOffers, R.hasB]);
  t("خط حقول التعديل الجماعي ≥ 12.5px", Array.isArray(R.small) && R.small.length === 0, R.small);
  t("بلا أخطاء JS", errs.length === 0 && !R.fatal, [errs.slice(0, 3), R.fatal]);
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
