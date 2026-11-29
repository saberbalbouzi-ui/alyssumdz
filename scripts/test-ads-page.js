/* صفحة «الحملات الإعلانية» المستقلة: رأس، زر «إضافة حملة جديدة»، كل حملة تبويب يُفتح ويُغلق، الحفظ/التعطيل/الحذف تعمل، وخلو صفحة المخزون والأرباح من زر الحملة. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; window.confirm = () => true; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3500));
    try { Priv.set = async () => { }; } catch (e) { }
    const mkp = (i, price) => ({ slug: "ad" + i, title: "منتج حملة " + i, price, stock: 10, active: true, cat: "x", offers: [{ qty: 1, price }], images: [] });
    Admin.products = [mkp(1, 1800), mkp(2, 4200)]; Admin.fin.ads = { ad1: { method: "spend", a: 5000, n: 0, m: 1, from: "2026-11-01", name: "حملة تجريبية" } }; Admin._adSig = null;
    const o = {}; const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    o.navBtn = !!$$(".nav-btn").find(x => /tab\('ads'/.test(x.getAttribute("onclick") || ""));
    Admin.tab("ads"); await new Promise(r => setTimeout(r, 1200));
    o.shown = !$("#tab-ads").classList.contains("hidden") && $("#tab-finance").classList.contains("hidden");
    o.sum = { hero: !!$("#ad-sum .ads-hero"), chips: $$("#ad-sum .ads-ch").length, dates: $$("#ad-sum .ads-cal input[type=date]").length, cards: $$("#ad-sum .ads-card").length, tl: $$("#ad-sum .ads-tr").length, total: Admin.adSummary({ from: 0, to: 0 }).tot.spend };
    Admin.adRange("preset", "7"); o.sum.p7 = Admin.adSummary(Admin.adRangeMs()).tot.spend; o.sum.p7cards = $$("#ad-sum .ads-card").length;
    Admin.adRange("from", "2025-01-01"); Admin.adRange("to", "2025-01-31"); o.sum.past = /لا توجد حملات ضمن هذه الفترة/.test(txt($("#ad-sum")));
    Admin.adRange("preset", "all"); o.sum.back = $$("#ad-sum .ads-card").length === 1;
    o.head = txt($("#tab-ads .ord-head h2")); o.addBtn = txt($("#tab-ads .ad-new")); o.cards = $$("#fin-ads-rows details.ad-camp").length; o.firstClosed = !$("#fin-ads-rows details.ad-camp").open;
    o.title = txt($("#fin-ads-rows details.ad-camp .ad-t b"));
    $("#fin-ads-rows details.ad-camp > summary").click(); await new Promise(r => setTimeout(r, 300)); o.opens = $("#fin-ads-rows details.ad-camp").open && !!$("#fin-p0-spend");
    $("#fin-ads-rows details.ad-camp > summary").click(); await new Promise(r => setTimeout(r, 300)); o.closes = !$("#fin-ads-rows details.ad-camp").open;
    Admin.addAdRow(); await new Promise(r => setTimeout(r, 500)); o.cards2 = $$("#fin-ads-rows details.ad-camp").length; o.newOpen = $$("#fin-ads-rows details.ad-camp")[1].open;
    $("#fin-p1-prod").value = "ad2"; $("#fin-p1-name").value = "حملة ثانية"; $("#fin-p1-spend").value = "3000"; await Admin.saveAdRow(1, true); await new Promise(r => setTimeout(r, 400));
    o.saved = Object.keys(Admin.fin.ads).sort().join(",") === "ad1,ad2" && Admin.fin.ads.ad2.a === 3000;
    await Admin.toggleAdRow(1); o.disabled = !!Admin.fin.ads.ad2.off; await Admin.toggleAdRow(1);
    await Admin.delAdRow(1); await new Promise(r => setTimeout(r, 300)); o.deleted = !Admin.fin.ads.ad2 && $$("#fin-ads-rows details.ad-camp").length === 1;
    Admin.tab("finance"); await new Promise(r => setTimeout(r, 1200)); Admin.renderFinance(true); await new Promise(r => setTimeout(r, 400));
    o.noFinAd = !$("#tab-finance .fx-ad") && !$("#fp-2") && !$("#tab-finance #fin-ads-rows") && !$$("#fp-tabs button").some(x => /الحملة الإعلانية/.test(txt(x)));
    o.noOver = document.documentElement.scrollWidth <= innerWidth + 1;
    return o;
  });
  t("زر الصفحة في القائمة وفتحها (بدل صفحة المخزون)", r.navBtn && r.shown, r);
  t("أعلى الصفحة: رزنامة الفترة (4 اختصارات + من/إلى) وبطاقة المجموع والخط الزمني وبطاقة لكل حملة، والفلتر يقلّص الحصيلة", r.sum.hero && r.sum.chips === 4 && r.sum.dates === 2 && r.sum.cards === 1 && r.sum.tl === 1 && r.sum.total === 5000 && r.sum.p7 > 0 && r.sum.p7 < 5000 && r.sum.past && r.sum.back, r.sum);
  t("الرأس وزر «إضافة حملة جديدة» وحملة واحدة مغلقة باسمها", r.head === "الحملات الإعلانية" && r.addBtn === "إضافة حملة جديدة" && r.cards === 1 && r.firstClosed && r.title === "حملة تجريبية", r);
  t("كل حملة تبويب يُفتح (حقولها تظهر) ويُغلق", r.opens && r.closes, r);
  t("إضافة حملة جديدة تفتح بطاقة مفتوحة، وتُحفظ، وتُعطَّل وتُفعَّل، وتُحذف", r.cards2 === 2 && r.newOpen && r.saved && r.disabled && r.deleted, r);
  t("صفحة المخزون والأرباح خالية من زر الحملة وتبويبها وجدولها", r.noFinAd, r);
  t("بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close(); process.exit(bad ? 1 : 0);
})();
