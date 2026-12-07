/* مركز فحص جودة المنتجات: قواعد واضحة + تحقق فعلي + للقراءة فقط + تصفية + تحديد + الفرنسية. NODE_PATH=/opt/node-tools/node_modules node scripts/test-audit.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 390, height: 1700 }, serviceWorkers: "block" }), p = await cx.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.route(/\/p\/(ok-one|bad-three|bad-five)\//, r => r.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" }));
  await p.route(/\/p\/gone-two\//, r => r.fulfill({ status: 404, contentType: "text/html", body: "nf" }));
  await p.route(/\/p\/flaky-four\//, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const A = Admin, U = AdminAudit, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id);
    const img = c => "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="' + c + '"/></svg>');
    const full = { cat: "c", tags: ["a"], active: true, stock: 5, cover: img("#111"), images: [img("#111"), img("#222"), img("#333")], desc: "x".repeat(100) };
    A.products = [{ ...full, slug: "ok-one", title: "سليم", price: 1000 }, { ...full, slug: "gone-two", title: "رابط", price: 1000 }, { ...full, slug: "bad-three", title: "بلا غلاف", price: 1000, cover: "", images: [] }, { ...full, slug: "flaky-four", title: "شبكة", price: 1000 }, { ...full, slug: "bad-five", title: "سعر", price: "" }];
    A.categories = { c: "c" }; A.renderAll && A.renderAll(); const snap = JSON.stringify(A.products);
    document.getElementById("app").classList.remove("hidden"); document.getElementById("tab-audit").classList.remove("hidden");
    window.toast = m => { (out.toasts = out.toasts || []).push(String(m)); }; await U.scan(true); await wait(300);
    const g = s => U.state.products.find(x => x.slug === s), codes = s => g(s).issues.map(i => i.code).join(",");
    out.ok = [g("ok-one").score, g("ok-one").grade, codes("ok-one")]; out.gone = codes("gone-two"); out.flaky = [codes("flaky-four"), g("flaky-four").link]; out.nocover = [codes("bad-three"), g("bad-three").grade]; out.price = codes("bad-five");
    out.order = U.shown().map(x => x.slug).join(","); out.readonly = JSON.stringify(A.products) === snap;
    out.tiles = [...document.querySelectorAll("#aa .aq-ty")].map(e => e.dataset.type + ":" + e.querySelector("b").textContent).join(" ");
    out.gauge = $("aa").querySelector(".aq-ring b").textContent;
    /* تصفية */
    document.querySelector('[data-grade="critical"]').click(); out.critical = U.shown().map(x => x.slug).join(","); document.querySelector('[data-grade="all"]').click();
    document.querySelector('[data-type="price"]').click(); out.typePrice = U.shown().map(x => x.slug).join(","); document.querySelector('[data-act="clear"]').click();
    const qi = $("aq-q"); qi.value = "رابط"; qi.dispatchEvent(new Event("input", { bubbles: true })); out.search = U.shown().length; const qj = $("aq-q"); qj.value = ""; qj.dispatchEvent(new Event("input", { bubbles: true }));
    /* تحديد + تعديل جماعي */
    const c1 = document.querySelector('[data-pick="gone-two"]'); c1.checked = true; c1.dispatchEvent(new Event("change", { bubbles: true })); const c2 = document.querySelector('[data-pick="bad-five"]'); c2.checked = true; c2.dispatchEvent(new Event("change", { bubbles: true }));
    out.bar = $("aq-bar").textContent.replace(/\s+/g, " ");
    let tabbed = ""; const oldTab = A.tab; A.tab = function (x) { tabbed = x; }; document.querySelector('[data-act="bulk"]').click(); A.tab = oldTab; out.bulkTab = tabbed;
    out.bulkSel = AdminBulkProducts.targets().map(x => x.slug).sort().join(",");
    let edited = ""; const oe = A.editProduct; A.editProduct = s => { edited = s; }; document.querySelector('[data-edit="bad-five"]').click(); A.editProduct = oe; out.edit = edited;
    /* تقرير وCSV */
    const html = U.reportHtml(); out.report = [/جودة المنتجات/.test(html), /رابط/.test(html), /كيف تُحسب الدرجة/.test(html), !/سليم<\/b>/.test(html.split("المنتجات التي تحتاج")[1] || "")];
    /* إصلاح ثم إعادة الفحص */
    A.products.find(x => x.slug === "bad-five").price = 900; await U.rescan(); await wait(200); out.afterFix = codes("bad-five");
    /* تحديث تلقائي بلا إعادة فحص الجميع */
    const refOk = g("ok-one"), nBefore = U.state.products.length; A.products.find(x => x.slug === "gone-two").price = 0;
    A.products.push({ ...full, slug: "new-six", title: "سليم", price: 500 }); await U.sync(); await wait(200);
    out.syncSame = g("ok-one") === refOk; out.syncEdit = codes("gone-two"); out.syncNew = !!g("new-six"); out.syncDup = [codes("ok-one"), codes("new-six")].map(x => /duplicate-title/.test(x));
    A.products = A.products.filter(x => x.slug !== "new-six"); await U.sync(); await wait(100); out.syncDel = !g("new-six") && U.state.products.length === nBefore; out.syncDupGone = !/duplicate-title/.test(codes("ok-one"));
    U.state.products = []; U.state.sig = ""; await U.render(); await wait(300); out.cacheLoad = [U.state.products.length === nBefore, !U.state.busy, !!g("ok-one")];
    /* بيانات شاذة (بلا رابط/رابط مكرر) لا تسبب إعادة رسم متكررة تقفز بالصفحة */
    A.products.push({ ...full, slug: "", title: "بلا رابط", price: 1 }, { ...full, slug: "ok-one", title: "نسخة", price: 2 }); await U.sync(); await wait(200);
    let muts = 0; const mo = new MutationObserver(l => { muts += l.length; }); mo.observe($("aq-list"), { childList: true, subtree: true });
    await U.sync(); await U.sync(); await wait(300); mo.disconnect(); out.noRedraw = muts;
    const cb = document.querySelector("[data-pick]"); let m2 = 0; const mo2 = new MutationObserver(l => { m2 += l.length; }); mo2.observe($("aq-list"), { childList: true, subtree: true }); cb.checked = !cb.checked; cb.dispatchEvent(new Event("change", { bubbles: true })); await wait(100); mo2.disconnect(); out.pickNoListRedraw = m2;
    A.products = A.products.filter(x => x.slug && x.title !== "نسخة"); await U.sync(); cb.checked = false;
    /* الفرنسية */
    await AdminI18n.set("fr", true); U.render && await U.render(); await wait(500);
    const AR = /[؀-ۿ]/, left = []; const w = document.createTreeWalker(document.getElementById("admin-audit-app"), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (AR.test(n.nodeValue)) left.push(n.nodeValue.trim().slice(0, 60)); }
    document.getElementById("admin-audit-app").querySelectorAll("[placeholder],[aria-label],[title]").forEach(e => ["placeholder", "aria-label", "title"].forEach(a => { const v = e.getAttribute(a); if (v && AR.test(v)) left.push("@" + a + ":" + v); }));
    out.left = [...new Set(left)].filter(x => !/^(سليم|رابط|بلا غلاف|شبكة|سعر)$/.test(x));
    const frHtml = U.reportHtml(); out.frReport = (frHtml.replace(/<td><b>[^<]*<\/b>/g, "").match(/[\u0600-\u06ff][^<]{0,40}/g) || []).join("|") || true;
    await AdminI18n.set("ar", true); return out;
  });
  t("سليم: 100 ناقص WebP فقط ← سليم (الصور SVG ليست WebP فتُحتسب طفيفة)", R.ok[1] === "healthy" && /^not-webp$/.test(R.ok[2]) && R.ok[0] === 95, R.ok);
  t("الرابط 404 يُحتسب بعد التحقق الفعلي", /link/.test(R.gone), R.gone);
  t("تعذّر الاتصال بالصفحة لا يُحتسب مشكلة (غير متحقَّق)", !/link/.test(R.flaky[0]) && R.flaky[1] === null, R.flaky);
  t("غلاف مفقود ← حرج", /cover/.test(R.nocover[0]) && R.nocover[1] === "critical", R.nocover);
  t("سعر مفقود ← سعر غير صالح", /bad-price/.test(R.price), R.price);
  t("الفحص للقراءة فقط (المنتجات لم تتغيّر)", R.readonly, R.readonly);
  t("الترتيب بالأولوية: الأدنى درجة أولاً", /^[^,]+,/.test(R.order) && /ok-one/.test(R.order.split(",").slice(-2).join()), R.order);
  t("بطاقات أنواع المشكلات بأعداد صحيحة", /images:5/.test(R.tiles) && /cover:1/.test(R.tiles) && /price:1/.test(R.tiles) && /link:1/.test(R.tiles), R.tiles);
  t("مؤشر جودة المتجر متوسط الدرجات", /%$/.test(R.gauge), R.gauge);
  t("تصفية حرجة وبنوع المشكلة وبالبحث", /bad-three/.test(R.critical) && !/ok-one/.test(R.critical) && R.typePrice === "bad-five" && R.search === 1, [R.critical, R.typePrice, R.search]);
  t("شريط التحديد يعدّ المحدد", /محدد 2/.test(R.bar), R.bar);
  t("التعديل الجماعي ينقل المحدد إلى صفحة التعديلات الجماعية", R.bulkTab === "bulkp" && R.bulkSel === "bad-five,gone-two", [R.bulkTab, R.bulkSel]);
  t("زر تعديل يفتح المنتج", R.edit === "bad-five", R.edit);
  t("التقرير المفصل يحوي الملخص والمشكلات والقواعد", R.report[0] && R.report[1] && R.report[2], R.report);
  t("إعادة الفحص بعد الإصلاح تزيل المشكلة", !/bad-price/.test(R.afterFix), R.afterFix);
  t("تحديث تلقائي: غير المعدَّل لا يُعاد فحصه", R.syncSame, R.syncSame);
  t("تحديث تلقائي: المعدَّل يُحدَّث والجديد يظهر والمحذوف يختفي", /zero-price/.test(R.syncEdit) && R.syncNew && R.syncDel, [R.syncEdit, R.syncNew, R.syncDel]);
  t("تحديث تلقائي: العنوان المكرر يُضاف ويُزال", R.syncDup[0] && R.syncDup[1] && R.syncDupGone, [R.syncDup, R.syncDupGone]);
  t("فتح الصفحة لاحقاً يعرض النتائج المحفوظة بلا فحص", R.cacheLoad.every(Boolean), R.cacheLoad);
  t("مزامنة بلا تغيير = لا إعادة رسم (لا قفز)", R.noRedraw === 0, R.noRedraw);
  t("تحديد منتج لا يعيد رسم القائمة", R.pickNoListRedraw === 0, R.pickNoListRedraw);
  t("الفرنسية: لا نص عربي متبقٍّ في الصفحة", R.left.length === 0, R.left);
  t("الفرنسية: التقرير مترجم", R.frReport === true, R.frReport);
  const realErrs = errs.filter(e => !/serviceWorker/.test(e)); t("بلا أخطاء JS", realErrs.length === 0, realErrs);
  await b.close(); console.log(bad ? "FAILED " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
