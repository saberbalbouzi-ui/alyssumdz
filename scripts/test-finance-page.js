/* «المخزون والأرباح» بحسب التصميم: رأس، تبويبات + فلتر الفترة، بطاقتا الربح، 4 بطاقات، إعدادات التكاليف (5 حقول)، نقطة التعادل وبطاقة الشرح، جدول المنتجات (7 أعمدة) والبحث، آخر الحركات، الأزرار السفلية. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3500));
    try { Priv.set = async () => { }; } catch (e) { }
    const mkp = (i, price, stock) => ({ slug: "fx" + i, title: "منتج اختبار " + i, price, stock, active: true, cat: "x", offers: [{ qty: 1, price }], images: [] });
    Admin.products = [mkp(1, 1800, 12), mkp(2, 4200, 41), mkp(3, 2400, 9)]; Admin.fin.costs = { fx1: 600, fx2: 1600 };
    const mko = (i, st) => ({ id: "F" + i, date: new Date().toISOString(), name: "ز" + i, phone: "0550000" + i, wilaya: "Alger", commune: "x", dtype: "home", items: "منتج اختبار 1 ×1 = 1800 DA", subtotal: 1800, fee: 400, total: 2200, status: st, note: "" });
    Admin.orders = [mko(1, "livree"), mko(2, "livree"), mko(3, "echec"), mko(4, "confirmee")];
    Admin.tab("finance"); await new Promise(r => setTimeout(r, 2500)); Admin.renderFinance(true); await new Promise(r => setTimeout(r, 500));
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    const o = { title: txt($("#tab-finance .ord-head h2")), sub: txt($("#tab-finance .ord-head p")), tabs: $$("#fin-seg button").map(txt), perSel: !!$("#fin-flt #fin-period") && !$("#fin-seg #fin-period"), perOpts: $$("#fin-period option").length,
      hero: $$("#fin-hero > div").map(e => txt(e.querySelector(".fx-nt span"))), stats: $$("#fin-kpi .fx-st span").map(txt), statCls: $$("#fin-kpi .fx-st").map(e => e.className.replace("fx-st ", "")),
      noCostCard: !$("#fin-cost-card") && !document.getElementById("fin-pack"), fields: $$("#fin-v-set .fs-t > b").map(txt), ids: ["fin-s-pack", "fin-s-del", "fin-s-del-mode", "fin-s-ret", "fin-s-ins", "fin-s-ins-mode", "fin-real", "fin-miss", "fin-note", "fin-example"].map(i => !!document.getElementById(i)),
      be: txt($("#fin-be")), helpBtn: txt($("#fin-help-btn")), th: $$("#fin-table tr.hd th").map(txt), rows: $$("#fin-table tr:not(.hd):not(.fx-bd)").length, stk: $$("#fin-table .fx-stk").length, noLog: !$("#fin-log") && !$("#fin-low"),
      bottom: $$(".fx-bottom button").map(txt), toolsSum: txt($(".fx-tools > summary")), copyBox: !!$("#cs-fin details"), hasPub: !!$$("#tab-finance button").find(b => /نشر المخزون/.test(txt(b))) };
    { const K = Admin.computeFinance(30).K, P = K.parts || {}, chk = (P.rev || 0) - (P.cogs || 0) - ((P.del || 0) + (P.pack || 0)) - (K.adTotal || 0) - (P.retLoss || 0) - (P.retPack || 0) - (K.refunds || 0); o.why = { rows: $$("#fin-why .fx-wr").length, title: /من أين جاء الربح/.test(txt($("#fin-why"))), balanced: Math.abs(chk - K.real) <= 2, shown: getComputedStyle($("#fin-why")).display !== "none" }; }
    { const pc = $$("#fin-table td.fx-pc")[0], bd = pc && pc.parentElement.nextElementSibling; const hidden0 = bd && getComputedStyle(bd).display === "none"; pc.click(); const t0 = bd ? txt(bd).replace(/[\s  ]/g, "") : ""; o.bd = { hidden0, shown: bd && getComputedStyle(bd).display !== "none", gross: /الربحقبلالمصاريف.*1200/.test(t0), sell: /سعرالبيع.*1800/.test(t0), buy: /سعرالشراء.*600/.test(t0), real: /الربحالحقيقيللقطعة/.test(t0) }; pc.click(); o.bd.hiddenAgain = bd && getComputedStyle(bd).display === "none"; }
    o.heroFirstIsExp = !!$("#fin-hero > div:first-child.fx-exp"); o.noOver = document.documentElement.scrollWidth <= innerWidth + 1;
    $("#fin-help-btn").click(); o.helpOpen = !$("#fin-help-box").classList.contains("hidden") && /الربح الصافي/.test(txt($("#fin-help-box")));
    $("#fin-search").value = "اختبار 2"; $("#fin-search").dispatchEvent(new Event("input")); await new Promise(r => setTimeout(r, 300)); o.searchRows = $$("#fin-table tr:not(.hd):not(.fx-bd)").length; $("#fin-search").value = ""; $("#fin-search").dispatchEvent(new Event("input")); await new Promise(r => setTimeout(r, 300));
    const ci = $$("#fin-table input.fx-num")[0]; ci.value = "700"; ci.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); o.costSaved = Admin.fin.costs.fx1 === 700 || Object.values(Admin.fin.costs).includes(700);
    $("#fin-seg [data-fv=set]").click(); await new Promise(r => setTimeout(r, 300)); $("#fin-s-pack").value = "50"; $("#fin-s-pack").dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 600)); o.packSaved = Admin.fin.set.packaging === 50;
    $("#fin-seg [data-fv=set]").click(); await new Promise(r => setTimeout(r, 300)); o.setView = !$("#fin-v-set").classList.contains("hidden") && $("#fin-v-prod").classList.contains("hidden") && !!$("#fin-real");
    { const sp = $("#fin-s-pack"); sp.value = "70"; sp.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); const sd = $("#fin-s-del-mode"); sd.value = "val"; sd.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 400)); const pm = $("#fin-s-pw-mode"); pm.value = "val"; $("#fin-s-pw").value = "250"; $("#fin-s-pw").dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500));
      o.setEdit = { rows: $$("#fin-v-set .fs-row").length, inputs: $$("#fin-v-set input, #fin-v-set select").length, pack: Admin.fin.set.packaging === 70 && $("#fin-s-pack").value === "70", mode: Admin.fin.set.delMode === "val" && $("#fin-s-del-mode").value === "val", pw: Admin.fin.set.profMode === "val" && Admin.fin.set.profVal === 250 }; }
    $("#fin-seg [data-fv=prod]").click(); await new Promise(r => setTimeout(r, 300));
    o.adBtn = !$("#fin-table .fx-ad") && !$("#fp-2");
    Admin.finOpen("fx1"); await new Promise(r => setTimeout(r, 600)); o.panelOpen = !$("#fin-panel").classList.contains("hidden") && $("#fin-list-card").classList.contains("hidden") && getComputedStyle($(".fx-bottom")).display === "none"; Admin.finClose(); await new Promise(r => setTimeout(r, 300)); o.backOk = !$("#fin-list-card").classList.contains("hidden") && getComputedStyle($(".fx-bottom")).display !== "none";
    $("#fin-seg [data-fv=real]").click(); await new Promise(r => setTimeout(r, 1500)); o.real = !$("#fin-v-real").classList.contains("hidden") && !!$("#pf-app") && $("#fin-hero").classList.contains("hidden");
    $("#fin-seg [data-fv=prod]").click(); await new Promise(r => setTimeout(r, 300));
    Admin.openProfit(); await new Promise(r => setTimeout(r, 1200)); o.profitRedirect = !$("#tab-finance").classList.contains("hidden") && !$("#fin-v-real").classList.contains("hidden") && !document.querySelector('.nav-btn[onclick*="\'profit\'"]');
    Admin.tab("inventory"); await new Promise(r => setTimeout(r, 1500)); o.inv = !!$("#inventory-content .inv-auto") && /نشر المخزون/.test(txt($("#inventory-content .inv-auto"))) && !!document.getElementById("nb-inventory");
    return o;
  });
  t("الرأس والعنوان الفرعي", r.title === "الأرباح" && /الربح الحقيقي/.test(r.sub), r);
  t("ثلاثة تبويبات (المنتجات | الربح الحقيقي | إعدادات التكاليف) وشريط مرشّحات (الفترة والشركة) تحتهما لا داخلهما (9 خيارات فترة)", r.tabs[0] === "المنتجات" && r.tabs[1] === "الربح الحقيقي" && r.tabs[2] === "إعدادات التكاليف" && r.perSel && r.perOpts === 9, { tabs: r.tabs, per: r.perSel });
  t("بطاقتا الربح: «الربح المتوقع» يمين و«صافي الربح المحقق» يسار", r.heroFirstIsExp && r.hero.join("|") === "الربح المتوقع|صافي الربح المحقق", r.hero);
  t("أربع بطاقات بترتيب التصميم وألوانها", r.stats.join("|") === "هامش الربح على المبيعات|إنفاق إعلاني محتسب|تكلفة المنتجات|منتجات بلا سعر" && r.statCls.join(",") === "green,blue,amber,pink", { s: r.stats, c: r.statCls });
  t("لا تكرار: بطاقة الإعدادات حُذفت من صفحة المنتجات، وكل الإعدادات (تغليف/سعر شراء/توصيل/إرجاع/تأمين) في تبويب «إعدادات التكاليف» وحدها بمعرّفاتها", r.noCostCard && /تكلفة التغليف/.test(r.fields[0]) && /سعر الشراء/.test(r.fields[1]) && /تكلفة التوصيل المدمجة/.test(r.fields[2]) && /تكلفة الإرجاع/.test(r.fields[3]) && /تغليف المرتجعات/.test(r.fields[4]) && /التأمين/.test(r.fields[5]) && r.ids.every(Boolean), { f: r.fields, ids: r.ids, nc: r.noCostCard });
  t("بطاقة «من أين جاء الربح؟»: المبيعات − المنتجات − التوصيل − الإعلان − المرتجعات = الصافي (ومتوازنة مع الحساب)", r.why.title && r.why.shown && r.why.rows >= 6 && r.why.balanced, r.why);
  t("الضغط على الربح/وحدة يفتح التفصيل: سعر البيع 1800 − الشراء 600 = 1200 قبل المصاريف ثم الخصومات إلى الربح الحقيقي، ويُغلق بالضغط ثانية", r.bd.hidden0 && r.bd.shown && r.bd.gross && r.bd.sell && r.bd.buy && r.bd.real && r.bd.hiddenAgain, r.bd);
  t("الإعدادات العامة قابلة للتعديل (تغليف/توصيل/إرجاع/تأمين/الفائدة المطلوبة/الأرقام الفعلية) وتُحفظ وتتزامن مع بطاقة المنتجات", r.setEdit.rows >= 7 && r.setEdit.inputs >= 9 && r.setEdit.pack && r.setEdit.mode && r.setEdit.pw, r.setEdit);
  t("نقطة التعادل وبطاقة «كيف يعمل الحساب» تفتح الشرح", /نقطة التعادل الإعلاني/.test(r.be) && /كيف يعمل الحساب/.test(r.helpBtn) && r.helpOpen, { be: r.be, h: r.helpOpen });
  t("جدول المنتجات: أعمدة الربح فقط (بلا مخزون ولا سجلّ مخزون) والبحث يصفّي", r.th.slice(-5).join("|") === "المنتج|سعر الشراء|سعر البيع|الربح / وحدة|هامش الربح" && r.rows === 3 && r.stk === 0 && r.noLog && r.searchRows === 1, { th: r.th, rows: r.rows, stk: r.stk, noLog: r.noLog, s: r.searchRows });
  t("الأزرار السفلية الثلاثة وصندوق النسخ وأدوات الاستيراد (بلا زر نشر المخزون)", r.bottom.join("|") === "إعدادات التكاليف|نسخ الإعدادات|مسح معلومات المنتجات المحددة" && r.copyBox && /أدوات النشر والاستيراد/.test(r.toolsSum) && !r.hasPub, { b: r.bottom, c: r.copyBox, pub: r.hasPub });
  t("الوظائف: حفظ سعر الشراء وتكلفة التغليف تلقائياً، وعرض الإعدادات العامة، وفتح المنتج والعودة", r.costSaved && r.packSaved && r.setView && r.panelOpen && r.backOk && r.adBtn, { ad: r.adBtn, cost: r.costSaved, pack: r.packSaved, set: r.setView, panel: r.panelOpen, back: r.backOk });
  t("«الربح الحقيقي» تبويب داخل الأرباح، وفتح صفحة profit القديمة يحوّل إليه، والمخزون التلقائي ونشره في صفحة المخزون", r.real && r.profitRedirect && r.inv, { real: r.real, redir: r.profitRedirect, inv: r.inv });
  t("بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close(); process.exit(bad ? 1 : 0);
})();
