/* نافذة تعديل المنتج المبوّبة: ستة تبويبات (واحد ظاهر)، العروض في مكان واحد مع تكلفتها، التحقق يفتح التبويب المعنيّ، لا تمرير أفقي على الهاتف. */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : " " + JSON.stringify(x))); };
  for (const [name, w, h] of [["حاسوب", 1280, 900], ["هاتف", 390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
    await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
    await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
    await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
    const R = await p.evaluate(async () => {
      const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = m => { (window.__t = window.__t || []).push(String(m)); };
      if (!(A.products || []).length && typeof PRODUCTS !== "undefined") A.products = JSON.parse(JSON.stringify(PRODUCTS));
      const pr = A.products.find(x => (x.type || "simple") === "simple" && (x.offers || []).length > 1 && !(x.offersOff || []).length) || A.products[0];
      A.editProduct(pr.slug); await wait(600);
      const m = document.getElementById("prod-modal-bg"), vis = () => [...m.querySelectorAll(".pm-pane")].filter(x => !x.hidden).map(x => x.dataset.pane);
      out.tabs = m.querySelectorAll("#pm-tabs .pm-tab").length; out.v0 = vis();
      out.ids = ["f-slug", "f-title", "f-titlefr", "f-bord", "f-type", "f-price", "f-old", "f-cat", "f-active", "f-stock", "f-cost", "f-ocost", "f-desc", "f-mednote", "f-keywords", "f-shipco", "f-freeship", "f-official", "f-route", "f-abb", "f-tags-grid", "f-offers", "f-attrs", "f-seo-box", "f-cover"].filter(i => !document.getElementById(i));
      out.dupTitles = [...m.querySelectorAll(".section-title")].map(x => x.textContent.trim()).filter((t, i, a) => a.indexOf(t) !== i);
      const per = {}; ["basic", "price", "ship", "pages", "seo", "types"].forEach(t => { A.prodTab(t); per[t] = vis().join(",") + "|" + (document.documentElement.scrollWidth <= innerWidth + 1); }); out.per = per;
      A.prodTab("price"); A.addOfferRow(); await wait(150);
      const rows = () => [...document.querySelectorAll("#f-ocost .oc-row")].map(r => r.dataset.q);
      out.ocRows = rows(); const r1 = document.querySelector("#f-ocost .oc-row .oc-c"); r1.value = "777";
      const last = document.querySelector("#f-offers .offer-row:last-child"); last.querySelector(".of-qty").value = "9"; last.querySelector(".of-qty").dispatchEvent(new Event("change", { bubbles: true })); await wait(150);
      out.ocAfter = rows(); out.ocKept = document.querySelector("#f-ocost .oc-row .oc-c").value;
      const row = document.querySelector("#f-offers .offer-row"); out.rowOv = row.scrollWidth <= row.clientWidth + 2; out.lbl = [...row.querySelectorAll(".fl span")].map(x => x.textContent);
      out.bad = [...m.querySelectorAll("input,select,textarea")].filter(e => !["checkbox", "file", "hidden"].includes(e.type) && e.offsetParent !== null && !e.closest("label") && !(e.id && m.querySelector('label[for="' + e.id + '"]')) && !e.getAttribute("aria-label")).map(e => e.id || e.className).filter(x => x !== "f-cover" && !/^(sb|fsb)/.test(x));
      // تفعيل/تعطيل العروض: العرض المعطَّل لا يدخل offers ويُحفظ في offersOff بموضعه ويعود معطَّلاً عند إعادة الفتح
      { A.closeModal(); A.editProduct(pr.slug); await wait(300); A.prodTab("price"); const rs = () => [...document.querySelectorAll("#f-offers .offer-row")];
        out.onN = rs().filter(r => r.querySelector(".of-on").checked).length === rs().length;
        const tgt = rs()[1]; const q = Number(tgt.querySelector(".of-qty").value), pz = Number(tgt.querySelector(".of-price").value); const on = tgt.querySelector(".of-on"); on.checked = false; on.dispatchEvent(new Event("change", { bubbles: true }));
        out.dim = tgt.classList.contains("off"); const f = A.collectProductForm();
        out.split = { inOffers: f.offers.some(o => o.qty === q && o.price === pz), off: (f.offersOff || []).length === 1 && f.offersOff[0].qty === q && f.offersOff[0].at === 1, total: f.offers.length + (f.offersOff || []).length === rs().length };
        const saved = Object.assign({}, pr, { offers: f.offers, offersOff: f.offersOff }); A.closeModal(); A.products = A.products.map(x => x.slug === pr.slug ? saved : x); A.editProduct(pr.slug); await wait(300); A.prodTab("price");
        const r2 = rs(); out.back = r2.length === rs().length && !r2[1].querySelector(".of-on").checked && r2[1].classList.contains("off") && Number(r2[1].querySelector(".of-qty").value) === q && r2.filter((r, i) => i !== 1).every(r => r.querySelector(".of-on").checked);
        r2[1].querySelector(".of-on").checked = true; const f2 = A.collectProductForm(); out.re = !f2.offersOff && f2.offers.length === r2.length;
        A.products = A.products.map(x => x.slug === pr.slug ? pr : x); }
      // التحقق: اسم فارغ ← تبويب «الأساسي»
      A.prodTab("types"); document.getElementById("f-title").value = ""; await A.publishProduct(); out.vTitle = vis().join(",");
      document.getElementById("f-title").value = "x"; document.getElementById("f-price").value = ""; A.prodTab("seo"); await A.publishProduct(); out.vPrice = vis().join(",");
      A.closeModal(); A.editProduct(pr.slug); await wait(300); out.reopen = vis().join(",");
      return out;
    });
    const t = " (" + name + ")";
    ok("ستة تبويبات والأساسي هو الظاهر عند الفتح" + t, R.tabs === 6 && R.v0.join() === "basic", [R.tabs, R.v0]);
    ok("كل الحقول بمعرّفاتها القديمة موجودة" + t, R.ids.length === 0, R.ids);
    ok("لا عنوان قسم مكرر داخل النافذة" + t, R.dupTitles.length === 0, R.dupTitles);
    ok("كل تبويب يُظهر لوحته وحدها بلا تمرير أفقي" + t, Object.entries(R.per).every(([k, v]) => v === k + "|true"), R.per);
    ok("«تكلفة العروض» تتبع العروض وتحفظ ما كُتب فيها" + t, R.ocRows.length >= 1 && R.ocAfter.includes("9") && R.ocKept === "777", [R.ocRows, R.ocAfter, R.ocKept]);
    ok("صف العرض بلا تمرير ومسمّياته" + t, R.rowOv && R.lbl.length === 2, [R.rowOv, R.lbl]);
    ok("كل العروض مفعّلة افتراضياً وكل صف فيه خانة «مفعّل»" + t, R.onN, R.onN);
    ok("تعطيل عرض: يخفت، ويخرج من offers ويُحفظ في offersOff بموضعه" + t, R.dim && R.split.inOffers === false && R.split.off && R.split.total, [R.dim, R.split]);
    ok("إعادة الفتح تُظهر العرض المعطَّل بمكانه، وتفعيله يُزيل offersOff" + t, R.back && R.re, [R.back, R.re]);
    ok("كل حقل ظاهر له وسم" + t, R.bad.length === 0, R.bad);
    ok("حفظ بلا اسم يفتح تبويب «الأساسي»، وبلا سعر يفتح «السعر والعروض»" + t, R.vTitle === "basic" && R.vPrice === "price", [R.vTitle, R.vPrice]);
    ok("إعادة الفتح تعود للتبويب الأول" + t, R.reopen === "basic", R.reopen);
    ok("بلا أخطاء JS" + t, errs.length === 0, errs); await p.close();
  }
  console.log(fail ? "فشل " + fail : "نجح " + pass + " من " + pass); await b.close(); process.exit(fail ? 1 : 0);
})();
