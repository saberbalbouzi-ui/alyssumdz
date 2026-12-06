/* صفحة التعديلات الجماعية تطابق تصميم صاحب المتجر (ترتيب العناصر وصف الخطوات الواحد). NODE_PATH=/opt/node-tools/node_modules node scripts/test-bulk-design.js */
const { chromium } = require("playwright"); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : "  " + JSON.stringify(x))); if (!ok) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 700, height: 1700 } }); const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis|fonts\.gstatic/, r => r.abort()); await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const A = Admin, wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id), out = {};
    A.products = Array.from({ length: 40 }, (_, i) => ({ slug: "p" + i, title: "منتج " + i, price: 1000, cat: "honey", stock: 3, tags: [], active: true })); A.categories = { honey: "عسل" }; A.renderAll && A.renderAll();
    document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("glass"); document.documentElement.classList.add("white");
    A.tab("bulkp", null); AdminBulkProducts.render(); await wait(500);
    document.querySelectorAll("[id^=tab-]").forEach(d => d.id !== "tab-bulkp" && d.classList.add("hidden")); $("tab-bulkp").classList.remove("hidden");
    const on = k => { const e = $("bp-on-" + k); e.checked = true; e.dispatchEvent(new Event("change", { bubbles: true })); }; on("price"); on("disc"); await wait(300);
    const q = s => document.querySelector("#bulk-products-app " + s), top = e => Math.round(e.getBoundingClientRect().top), x = e => e.getBoundingClientRect().left;
    const st = [...document.querySelectorAll("#bulk-products-app .bpx-st")]; out.stepRow = new Set(st.map(top)).size; out.stepOrder = st[0] && st[2] ? x(st[0]) > x(st[2]) : false;
    const hero = q(".bpx-hero"); out.heroArt = x(hero.querySelector(".bpx-art")) < x(hero.querySelector("ul")); out.heroChecks = hero.querySelectorAll(".bpx-cc").length;
    const rv = q(".bpx-rv"); out.pvFirst = rv.firstElementChild.classList.contains("bpx-pvc") && x(rv.firstElementChild) > x(rv.lastElementChild);
    const res = q(".bpx-res"); out.rcLast = res.lastElementChild.classList.contains("bpx-rc"); out.clrFirst = !res.querySelector(".bpx-clr") || res.firstElementChild.classList.contains("bpx-clr");
    out.note3 = [...document.querySelectorAll("#bulk-products-app .bpx-note li")].map(l => l.textContent.trim())[2];
    const price = q('[data-op="price"]'), ctl = price.querySelector(".bpx-ctl"), pv = $("bp-pv"); const cy = [...price.querySelectorAll("select,input#bp-pv,.bpx-u")].map(e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }); out.priceOneLine = Math.max(...cy) - Math.min(...cy) < 3; out.cy = cy; out.ctl = [ctl.children.length, Math.round(ctl.getBoundingClientRect().top) + '/' + Math.round(ctl.getBoundingClientRect().height), getComputedStyle(ctl).alignItems, [...ctl.children].map(c => c.tagName + (c.hidden ? 'H' : '')).join()]; out.rc = [...price.querySelectorAll('select,input#bp-pv,.bpx-u')].map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return Math.round(r.top) + '/' + Math.round(r.height) + ' mt' + c.marginTop + ' ' + c.position + ' ' + c.transform; }); out.pvLtr = getComputedStyle(pv).direction === "ltr";
    out.unitSq = !!price.querySelector(".bpx-u"); out.search = !!q(".bpx-qw svg"); out.ofnote = !!q('[data-op="offers"] .bpx-ofnote');
    return out;
  });
  t("الخطوات الثلاث في سطر واحد والأولى يميناً", R.stepRow === 1 && R.stepOrder, [R.stepRow, R.stepOrder]);
  t("الهيرو: النص يميناً والرسم يساراً وأيقونتا تأشير", R.heroArt && R.heroChecks === 2, [R.heroArt, R.heroChecks]);
  t("المراجعة: «معاينة التغييرات» أول (يميناً) ثم الملخص", R.pvFirst, R.pvFirst);
  t("صف النتيجة: «إلغاء الفلاتر» أولاً وشارة «النتيجة» آخراً", R.rcLast && R.clrFirst, [R.rcLast, R.clrFirst]);
  t("ملاحظة التراجع بنص التصميم", /^لا يمكن التراجع بعد التنفيذ، لذا يُنصح بالمراجعة أولاً\.$/.test(R.note3), R.note3);
  t("صف السعر: القائمة والقيمة والوحدة في سطر واحد والقيمة LTR", R.priceOneLine && R.pvLtr && R.unitSq, [R.priceOneLine, R.pvLtr, R.unitSq, R.cy, R.rc, R.ctl]);
  t("بحث بأيقونة وشرح العروض داخل صفه", R.search && R.ofnote, [R.search, R.ofnote]);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAILED " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
