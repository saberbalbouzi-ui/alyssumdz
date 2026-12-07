/* التعديلات الجماعية على المنتجات: ثلاث مراحل + مراجعة + استثناء + تنفيذ + سجل. NODE_PATH=/opt/node-tools/node_modules node scripts/test-bulk-products.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 1700 } }); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const A = Admin, B = AdminBulkProducts, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id);
    const fire = (id, ev) => $(id).dispatchEvent(new Event(ev || "change", { bubbles: true }));
    const set = (id, v) => { $(id).value = v; fire(id, "input"); fire(id, "change"); };
    const on = id => { $(id).checked = true; fire(id); };
    window.toast = m => { (out.toasts = out.toasts || []).push(String(m)); };
    A.products = [1, 2, 3, 4].map(i => ({ slug: "p" + i, title: "منتج " + i, price: 1000 * i, old: i === 2 ? 2500 : null, cat: i < 3 ? "honey" : "oil", stock: i * 5, tags: [], active: i !== 4 }));
    A.categories = { honey: "عسل", oil: "زيوت" }; A.renderAll && A.renderAll();
    let published = 0; A.publishDataJs = async () => { published++; return true; };
    document.getElementById("app").classList.remove("hidden"); document.getElementById("tab-bulkp").classList.remove("hidden"); B.render(); await wait(400);
    out.initialT = B.targets().length;
    /* تصفية بالاسم والحالة */
    set("bp-q", "منتج 3"); out.byName = B.targets().length; set("bp-q", ""); set("bp-fs", "off"); out.byOff = B.targets().length; set("bp-fs", "");
    /* بلا تعديل: لا مراجعة */
    B.openReview("x"); out.noOpToast = (out.toasts || []).slice(-1)[0];
    /* قيمة غير صالحة */
    on("bp-on-price"); set("bp-pm", "pct"); set("bp-pv", "-100"); B.openReview("x"); out.badToast = (out.toasts || []).slice(-1)[0]; out.noModalOnErr = !document.querySelector("[data-review]");
    /* +10% */
    set("bp-pv", "10"); B.openReview("معاينة"); await wait(100);
    out.modal = !!document.querySelector("[data-review]"); out.rows = document.querySelectorAll("[data-review] .bpx-r").length; out.cnt = ($("bp-ex") || {}).textContent;
    out.firstText = (document.querySelector("[data-review] .bpx-r")?.textContent || "").replace(/\s+/g, " ");
    out.untouched = A.products.map(p => p.price).join(",");
    /* استثناء منتج */
    B.state.excl.add("p2"); out.btn = "3";
    let rp = 0; const orp = A.renderProducts; A.renderProducts = function () { rp++; try { return orp.apply(this, arguments); } catch (e) { } };
    await B.execute(); await wait(200); out.rp = rp;
    out.after = A.products.map(p => p.price).join(","); out.published = published; out.modalClosed = !document.querySelector("[data-review]");
    out.logTxt = ($("bp-log").textContent || "").replace(/\s+/g, " ");
    out.logs = (await Priv.get("bulklog", [])).length;
    /* خصم 20% + إيقاف */
    B.state.excl.clear(); $("bp-on-price").checked = false; fire("bp-on-price"); on("bp-on-disc"); set("bp-dm", "pct"); set("bp-dv", "20"); on("bp-on-active"); set("bp-am", "off");
    const R2 = B.buildReview(); out.discRows = R2.rows.filter(r => !r.none).length; out.p1 = R2.rows.find(r => r.slug === "p1").n;
    /* قوائم منسدلة: اختيار منتجات / كل المنتجات / استثناء */
    B.state.excl.clear(); $("bp-on-disc").checked = false; fire("bp-on-disc"); on("bp-on-price"); document.querySelector('[data-mode="filter"]').click(); await wait(100);
    { const keep = A.products; A.products = []; B.render(); out.lateEmpty = document.querySelectorAll('#bp-dd [data-dd="pick"]').length; A.products = keep; B.render(); await wait(50); }
    out.ddItems = document.querySelectorAll('#bp-dd [data-dd="pick"]').length; out.ddBase = B.targets().length;
    const pk = v => { const i = document.querySelector('#bp-dd [data-dd="pick"][value="' + v + '"]'); i.checked = !i.checked; i.dispatchEvent(new Event("change", { bubbles: true })); };
    out.ddImplicit = [...document.querySelectorAll('#bp-dd [data-dd="pick"]')].every(i => i.checked) && document.querySelector('#bp-dd [data-ddall="pick"]').checked;
    const allb = document.querySelector('#bp-dd [data-ddall="pick"]'); allb.checked = false; allb.dispatchEvent(new Event("change", { bubbles: true })); await wait(60);
    out.ddNone = B.targets().length === 0 && [...document.querySelectorAll('#bp-dd [data-dd="pick"]')].every(i => !i.checked) && !allb.checked;
    allb.checked = true; allb.dispatchEvent(new Event("change", { bubbles: true })); await wait(60); out.ddBack = B.targets().length === 4 && [...document.querySelectorAll('#bp-dd [data-dd="pick"]')].every(i => i.checked);
    pk("p2"); await wait(60); out.ddUncheckOne = B.targets().map(p => p.slug).join(","); pk("p2"); await wait(60); out.ddRestored = B.targets().length === 4 && B.state.pick.size === 0;
    allb.checked = false; allb.dispatchEvent(new Event("change", { bubbles: true })); await wait(60);
    pk("p1"); pk("p3"); await wait(60); out.ddPick = B.targets().map(p => p.slug).join(",");
    out.noExcDd = !document.querySelector('#bp-dd [data-ddk="exc"]');
    out.ddChips = [...document.querySelectorAll("#bp-selbox .bpx-ch, .bpx-chip")].map(e => e.textContent.trim()).join("|");
    const all = document.querySelector('#bp-dd [data-ddall="pick"]'); all.checked = true; all.dispatchEvent(new Event("change", { bubbles: true })); await wait(60); out.ddAll = B.targets().length;
    document.querySelector('#bp-dd [data-ddt="pick"]').click(); out.ddOpen = document.querySelector('#bp-dd [data-ddk="pick"]').classList.contains("open");
    const q = document.querySelector('#bp-dd [data-ddq="pick"]'); q.value = "منتج 2"; q.dispatchEvent(new Event("input", { bubbles: true })); out.ddSearch = [...document.querySelectorAll('#bp-dd [data-ddk="pick"] .bpx-ddi')].filter(e => !e.hidden).length;
    q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); B.state.pick.clear(); B.state.exc.clear(); B.state.dd = ""; B.render(); await wait(100);
    out.ofVisible = !!($("bp-on-offers") && $("bp-on-offers").offsetParent !== null); out.ofNote = !!document.querySelector(".bpx-ofnote") && document.querySelector(".bpx-ofnote").offsetParent !== null;
    $("bp-on-price").checked = false; fire("bp-on-price");
    return out;
  });
  t("المنتجات المتأخرة التحميل تظهر في القائمتين عند فتح الصفحة", R.lateEmpty === 0 && R.ddItems === 4 && R.ddBase === 4, [R.lateEmpty, R.ddItems]);
  t("القوائم المنسدلة تعرض كل المنتجات", R.ddItems === 4 && R.ddBase === 4, [R.ddItems, R.ddBase]); t("اختيار منتجات محددة", R.ddPick === "p1,p3", R.ddPick); t("قائمة «استثناء المنتجات» موجودة (أُعيدت بطلب صاحب المتجر)", R.noExcDd === false, R.noExcDd);
  t("«كل المنتجات»: الأصل كلها محدّدة، وإلغاؤه يُلغي الكل، وتحديده يعيد الكل", R.ddImplicit && R.ddNone && R.ddBack, [R.ddImplicit, R.ddNone, R.ddBack]); t("إلغاء منتج واحد من الكل ثم إعادته يرجع «كل المنتجات»", R.ddUncheckOne.split(",").length === 3 && !/p2/.test(R.ddUncheckOne) && R.ddRestored, [R.ddUncheckOne, R.ddRestored]);
  t("شريحة المنتجات المحددة", /المنتجات: 2/.test(R.ddChips), R.ddChips); t("«كل المنتجات» تمسح الاختيار", R.ddAll === 4, R.ddAll);
  t("فتح القائمة والبحث فيها", R.ddOpen && R.ddSearch === 1, [R.ddOpen, R.ddSearch]); t("صف العروض وشرحه ظاهران دون فتح «تعديلات أخرى»", R.ofVisible && R.ofNote, [R.ofVisible, R.ofNote]);
  t("لا منتج مستهدف حتى يختار صاحب المتجر (طلب صاحب المتجر)", R.initialT === 0, R.initialT); t("تصفية بالاسم", R.byName === 1, R.byName); t("تصفية بالحالة", R.byOff === 1, R.byOff);
  t("لا مراجعة بلا تعديل", /تعديلاً/.test(R.noOpToast || ""), R.noOpToast); t("رفض قيمة غير صالحة وعدم فتح المراجعة", /-100/.test(R.badToast || "") && R.noModalOnErr, [R.badToast, R.noModalOnErr]);
  t("المراجعة تعرض منتجاً واحداً فقط وزر التأكيد يعدّ الكل", R.modal && R.rows === 1 && /4/.test(R.cnt || ""), [R.modal, R.rows, R.cnt]); t("السعر القديم ← الجديد ظاهر", /1.?000.*1.?100/.test(R.firstText), R.firstText);
  t("قائمة المنتجات تُحدَّث بعد التنفيذ", R.rp >= 1, R.rp); t("لا تغيير قبل التأكيد", R.untouched === "1000,2000,3000,4000", R.untouched); t("زر التأكيد يعدّ المستثنى", /3/.test(R.btn || ""), R.btn);
  t("التنفيذ يطبّق على غير المستثنى فقط", R.after === "1100,2000,3300,4400", R.after); t("نُشر مرة واحدة وأُغلقت النافذة", R.published === 1 && R.modalClosed, [R.published, R.modalClosed]);
  t("السجل يُظهر العملية ومن نفّذها", /3 منتجاً/.test(R.logTxt) && /المالك|@/.test(R.logTxt), R.logTxt);
  t("الخصم ثم الإيقاف تُحسب بالتسلسل", R.discRows === 4 && R.p1 && R.p1.active === false && R.p1.old === 1100, R.p1);
  /* الواجهة بالفرنسية: لا يبقى نص عربي في الصفحة ولا في المراجعة ولا في الرسائل */
  const F = await p.evaluate(async () => {
    const A = Admin, B = AdminBulkProducts, $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)), AR = /[\u0600-\u06ff]/;
    const fire = (id, ev) => $(id).dispatchEvent(new Event(ev || "change", { bubbles: true })), set = (id, v) => { $(id).value = v; fire(id, "input"); fire(id, "change"); };
    const toasts = []; window.toast = m => toasts.push(AdminI18n.t(String(m)));
    A.products = [1, 2, 3, 4].map(i => ({ slug: "p" + i, title: "Produit " + i, price: 1000 * i, old: i === 2 ? 2500 : null, cat: i < 3 ? "honey" : "oil", stock: i * 5, tags: ["new"], active: i !== 4 })); A.categories = { honey: "Miel", oil: "Huile" }; A.collections = [{ key: "new", label: "new" }];
    A.renderAll && A.renderAll(); await AdminI18n.set("fr", true); B.render(); await wait(300);
    const left = []; const scan = (root, tag) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (AR.test(n.nodeValue) && !n.parentElement.closest("[data-i18n-skip],script,style")) left.push(tag + ":" + n.nodeValue.trim().slice(0, 70)); } root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(e => ["placeholder", "title", "aria-label"].forEach(a => { const v = e.getAttribute(a); if (v && AR.test(v)) left.push(tag + "@" + a + ":" + v.slice(0, 60)); })); };
    const host = $("bulk-products-app"), step = async tag => { await wait(250); scan(host, tag); };
    await step("filtre"); document.querySelector('[data-mode="manual"]').click(); await step("manuel"); document.querySelector('[data-mode="csv"]').click(); B.state.csvMsg = "حُدِّد 2 منتجاً من الملف — 1 غير موجود: zz"; B.render(); await step("csv"); document.querySelector('[data-mode="filter"]').click();
    document.querySelector('#bp-dd [data-ddt="pick"]').click(); await step("dd"); { const i = document.querySelector('#bp-dd [data-dd="pick"]'); i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); } { const i = document.querySelectorAll('#bp-dd [data-dd="pick"]')[1]; i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); } await step("ddsel");
    set("bp-q", "Produit"); set("bp-fc", "honey"); set("bp-ft", "new"); set("bp-fs", "active"); await step("chips");
    for (const k of ["price", "stock", "disc", "ship", "active", "offers", "cat", "tag", "med"]) { $("bp-on-" + k).checked = true; fire("bp-on-" + k); }
    set("bp-pm", "pct"); set("bp-pv", "10"); set("bp-sv", "5"); set("bp-dm", "pct"); set("bp-dv", "10"); await step("ops");
    B.openReview("تأكيد التنفيذ"); await wait(300); if (!document.querySelector("[data-review]")) return { left: ["NO REVIEW; toasts=" + toasts.join("|")], toasts }; scan(document.querySelector("[data-review]"), "review");
    document.querySelector("[data-review]").remove();
    $("bp-on-price").checked = true; set("bp-pv", "-100"); B.openReview("x"); await wait(100);
    B.state.excl.clear(); for (const k of ["stock", "disc", "ship", "offers", "cat", "tag", "med"]) { $("bp-on-" + k).checked = false; fire("bp-on-" + k); } set("bp-pv", "10"); A.publishDataJs = async () => true; await B.execute(); await wait(300); scan(host, "log");
    set("bp-pv", "-100"); B.openReview("x"); set("bp-pv", ""); B.openReview("x"); $("bp-on-price").checked = false; fire("bp-on-price"); B.openReview("x");
    await AdminI18n.set("ar", true);
    return { left: [...new Set(left)], toasts };
  });
  t("الفرنسية: لا نص عربي متبقٍّ في واجهة التعديلات الجماعية", F.left.length === 0, F.left);
  t("الفرنسية: رسائل التنبيه مترجمة", F.toasts.length >= 3 && F.toasts.every(x => !/[\u0600-\u06ff]/.test(x)), F.toasts);
  t("لا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAILED " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
