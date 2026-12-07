/* تعديل العروض جماعياً (تفعيل/تعطيل/تحديد بقاعدة سعر) والتعديل الفردي يعلو. NODE_PATH=/opt/node-tools/node_modules node scripts/test-bulk-offers.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), errs = [], port = process.env.PORT || 8765;
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + port + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, o = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = m => { (o.toasts = o.toasts || []).push(String(m)); };
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    const mk = (slug, price, extra) => Object.assign({ slug, title: "منتج " + slug, price, cat: "skin", active: true, stock: 10, offers: [{ qty: 1, price }, { qty: 2, price: price * 2 }], images: [] }, extra || {});
    A.products = [mk("a", 2000), mk("b", 1000, { offers: [{ qty: 1, price: 1000 }, { qty: 2, price: 1800, man: 1 }] }), mk("v", 900, { type: "variable" }), mk("c", 1500, { offers: [{ qty: 1, price: 1500 }] })];
    const AB = AdminBulkProducts; AB.undo(); document.querySelector('[onclick*="\'bulkp\'"]') && A.tab("bulkp", document.querySelector('[onclick*="\'bulkp\'"]')); A.renderAll && A.renderAll(); await wait(500);
    // نعيد تهيئة النسخة الأصلية داخل الأداة
    AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.render(); AB.state.chosen = true; await wait(200);
    const host = document.getElementById("bulk-products-app"), q = s => host.querySelector(s);
    o.panel = !!q("#bp-on-offers") && !!q("#bp-ofe2") && !!q("#bp-ofe3") && !!q("#bp-ofm2") && !!q("#bp-ofm3");
    0; await wait(200); // تحديد الكل
    const onOp = k => { const c = host.querySelector("#bp-on-" + k); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }, commit = () => { const R = AB.buildReview(); R.rows.filter(r => !r.none && !r.err).forEach(r => AB.changes.set(r.slug, r.merged)); document.querySelectorAll("[data-review]").forEach(e => e.remove()); };
    const set = (id, v) => { const e = host.querySelector(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); };
    set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe3", "set"); set("#bp-ofq3", "2"); set("#bp-off3", true); set("#bp-ofm3", "x");
    (onOp("offers"), q('[data-act="review"]').click()); await wait(300);
    o.prev1 = document.querySelector(".bp-overlay") ? document.querySelector(".bp-overlay").innerText.replace(/\s+/g, " ").slice(0, 600) : null;
    commit(); await wait(300);
    const ch = AB.changes; const cur = slug => { const b = AB.original.find(x => x.slug === slug), pt = ch.get(slug) || {}; return Object.assign({}, b, pt); };
    o.a3 = (cur("a").offers || []).map(x => [x.qty, x.price, x.free || 0]); o.c3 = (cur("c").offers || []).map(x => [x.qty, x.price, x.free || 0]); o.vch = ch.has("v");
    // قاعدة تتبع سعر المنتج
    const pa = JSON.parse(JSON.stringify(cur("a"))); pa.price = 2500; A.syncBoxOffers([pa]); o.follow = pa.offers.map(x => [x.qty, x.price]);
    // عرض ثانٍ معدَّل فردياً (b: man) يُتخطّى، ويُستبدل بخيار الاستبدال
    AB.undo(); AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.render(); await wait(150);
    0; await wait(150); set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe2", "set"); set("#bp-ofq2", "2"); set("#bp-off2", false); set("#bp-ofm2", "pct"); set("#bp-ofv2", "10"); (onOp("offers"), q('[data-act="review"]').click()); await wait(250);
    o.warn = (document.querySelector(".bp-overlay .bp-warning") || {}).innerText || ""; commit(); await wait(250);
    const ch2 = AB.changes; o.b2 = (ch2.get("b") ? ch2.get("b").offers : AB.original.find(x => x.slug === "b").offers).map(x => [x.qty, x.price]); o.a2 = (ch2.get("a").offers).map(x => [x.qty, x.price]);
    AB.undo(); AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.render(); await wait(150);
    0; await wait(150); set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe2", "set"); set("#bp-ofq2", "2"); set("#bp-off2", false); set("#bp-ofm2", "add"); set("#bp-ofv2", "700"); set("#bp-ofover", true); (onOp("offers"), q('[data-act="review"]').click()); await wait(250); commit(); await wait(250);
    o.b2over = (AB.changes.get("b").offers).map(x => [x.qty, x.price, x.man || 0]);
    // طرق السعر الجديدة: × رقم، علبة واحدة، + مبلغ، ونص «كيف يُحسب»
    AB.undo(); AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.render(); await wait(150);
    0; await wait(150); set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe2", "set"); set("#bp-ofq2", "2"); set("#bp-off2", false); set("#bp-ofm2", "mul"); set("#bp-ofv2", "1.8"); o.how = q("#bp-ofhow2").innerText; (onOp("offers"), q('[data-act="review"]').click()); await wait(250); commit(); await wait(250);
    o.mulA = (AB.changes.get("a").offers).map(x => [x.qty, x.price]);
    AB.undo(); AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.render(); await wait(150);
    0; await wait(150); set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe2", "set"); set("#bp-ofq2", "2"); set("#bp-off2", true); set("#bp-ofm2", "one"); o.order = (() => { const a = host.querySelector("#bp-on-offers"), t = host.querySelector("#bp-sheet-d"); return !!(a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); })(); (onOp("offers"), q('[data-act="review"]').click()); await wait(250); commit(); await wait(250);
    o.oneA = (AB.changes.get("a").offers).map(x => [x.qty, x.price, x.free || 0])
    // تعطيل وتفعيل
    AB.undo(); AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.render(); await wait(150);
    0; await wait(150); set("#bp-ofover", false); set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe2", "off"); (onOp("offers"), q('[data-act="review"]').click()); await wait(250); commit(); await wait(250);
    o.off = { a: AB.changes.get("a") && { on: AB.changes.get("a").offers.length, off: (AB.changes.get("a").offersOff || []).map(x => [x.qty, x.at]) }, bSkipped: !AB.changes.has("b") };
    // احفظ عبر buildNext ثم أعد التفعيل
    const next = AB.buildNext(AB.original, AB.changes); o.nextA = { offers: next.find(x => x.slug === "a").offers.length, offOff: (next.find(x => x.slug === "a").offersOff || []).length };
    A.products = next; AB.original.length = 0; A.products.forEach(x => AB.original.push(JSON.parse(JSON.stringify(x)))); AB.undo(); AB.render(); await wait(150);
    0; await wait(150); set("#bp-ofe2", "keep"); set("#bp-ofe3", "keep"); set("#bp-ofe2", "set"); set("#bp-ofq2", "2"); set("#bp-off2", false); set("#bp-ofm2", "mul"); set("#bp-ofv2", "2"); (onOp("offers"), q('[data-act="review"]').click()); await wait(250); commit(); await wait(250);
    o.on = AB.changes.get("a") && { on: AB.changes.get("a").offers.length, off: (AB.changes.get("a").offersOff || []).length };
    // نافذة المنتج: عرض بقاعدة؛ لو لم يُمسّ يتبع السعر الجديد ويحتفظ بقاعدته، ولو عُدّل يدوياً يسقط ويُوسَم man
    A.products = [{ slug: "pk", title: "منتج", price: 2000, active: true, cat: "skin", images: [], offers: [{ qty: 1, price: 2000 }, { qty: 3, price: 4000, free: 1, rule: { m: "x", paid: 2 } }] }];
    A.editProduct("pk"); await wait(500); const fp = document.getElementById("f-price"); fp.value = "2500"; fp.dispatchEvent(new Event("input", { bubbles: true }));
    const rows = () => [...document.querySelectorAll("#f-offers .offer-row")].map(r => r.querySelector(".of-price").value);
    o.m1 = rows(); o.c1 = A.collectProductForm().offers.map(x => [x.qty, x.price, !!x.rule, x.man || 0]);
    const pr = document.querySelectorAll("#f-offers .offer-row")[1].querySelector(".of-price"); pr.value = "4900"; pr.dispatchEvent(new Event("input", { bubbles: true }));
    o.c2 = A.collectProductForm().offers.map(x => [x.qty, x.price, !!x.rule, x.man || 0]);
    A.editProduct("pk"); await wait(400); A.addOfferRow(); const rr = document.querySelectorAll("#f-offers .offer-row"), nr = rr[rr.length - 1]; nr.querySelector(".of-qty").value = "4"; nr.querySelector(".of-price").value = "9000";
    o.c3m = A.collectProductForm().offers.map(x => [x.qty, x.price, !!x.rule, x.man || 0]);
    return o; } catch (e) { return { fatal: String(e), st: e.stack && e.stack.slice(0, 300) }; } });
  t("اللوحة: قسم «العروض» موجود في التعديل الجماعي", R.panel === true, R);
  t("تحديد الكل + العرض الثالث (3 قطع، علبة مجانية، ضعف السعر): a = 3 × 4000 🎁، c له عرض ثالث", R.a3 && R.a3[2] && R.a3[2][0] === 3 && R.a3[2][1] === 4000 && R.a3[2][2] === 1 && R.c3 && R.c3.length === 2 && R.c3[1][0] === 3 && R.c3[1][1] === 3000, R);
  t("ضعف/رقم: العرض الثاني = سعر العلبة × 1.8 (2000 ⟵ 3600) ونص الحساب ظاهر", R.mulA && R.mulA.find(x => x[0] === 2)[1] === 3600 && /× الرقم/.test(R.how) && /مثال/.test(R.how), [R.mulA, R.how]);
  t("«سعر علبة واحدة» مع علبة مجانية: الكمية 3 بسعر 2000", R.oneA && R.oneA.find(x => x[0] === 3 && x[1] === 2000 && x[2] === 1), R.oneA);
  t("قسم العروض قبل جدول اختيار المنتجات", R.order === true, R.order);
  t("المنتج المتنوّع لا يُعدَّل", R.vch === false, R);
  t("العرض المحدَّد يتبع سعر المنتج: السعر 2500 ⟵ العرض 3 = 5000 والثاني 5000 بقي", R.follow && R.follow[0][1] === 2500 && R.follow.find(x => x[0] === 3)[1] === 5000, R.follow);
  t("خصم 10% للعرض الثاني (قطعتان): a = 3600، وb المعدَّل فردياً لم يتغيّر (1800) مع تحذير تخطٍّ", R.a2 && R.a2[1][1] === 3600 && R.b2 && R.b2[1][1] === 1800 && /معدَّل فردياً/.test(R.warn), R);
  t("خيار «استبدال»: b ⟵ سعر العلبة + 700 = 1700 ويسقط وسم التعديل الفردي", R.b2over && R.b2over[1][1] === 1700 && R.b2over[1][2] === 0, R.b2over);
  t("تعطيل العرض الثاني: a يُنقل إلى المعطَّلة (offersOff) ويُلغى العرض الأول تلقائياً (لا عرض مفعَّل)، وb (فردي) يُتخطّى", R.off && R.off.a && R.off.a.on === 0 && R.off.a.off.length === 2 && R.off.a.off.some(x => x[0] === 2) && R.off.bSkipped === true, R.off);
  t("buildNext يحفظ offersOff ثم «تفعيل» يعيده", R.nextA && R.nextA.offers === 0 && R.nextA.offOff === 2 && R.on && R.on.on === 2 && R.on.off === 0, [R.nextA, R.on]);
  t("نافذة المنتج: عرض بقاعدة غير ممسوس يتبع السعر الجديد (2500 ⟵ 5000) ويحتفظ بقاعدته", R.m1 && R.m1[1] === "5000" && R.c1 && R.c1[1][1] === 5000 && R.c1[1][2] === true && R.c1[1][3] === 0, [R.m1, R.c1]);
  t("نافذة المنتج: تعديل سعره يدوياً (4900) ⟵ تسقط القاعدة ويُوسَم فردياً (man) ويبقى 4900", R.c2 && R.c2[1][1] === 4900 && R.c2[1][2] === false && R.c2[1][3] === 1, R.c2);
  t("نافذة المنتج: عرض جديد يُضاف يدوياً يُوسَم فردياً", R.c3m && R.c3m[R.c3m.length - 1][0] === 4 && R.c3m[R.c3m.length - 1][3] === 1, R.c3m);
  t("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
