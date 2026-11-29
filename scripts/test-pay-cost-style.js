/* «المدفوعات» و«تكلفة المنتجات» بتصميم الصفحات الجديدة: رأس بأيقونة، تبويبات في سطر واحد، بطاقات باستيل 2×2 (المدفوعات)، بلا فيضان ولا أخطاء. NODE_PATH=/opt/node-tools/node_modules */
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
    const mko = (i, st) => ({ id: "P" + i, date: new Date().toISOString(), name: "ز" + i, phone: "0550000" + i, wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 1800 DA", subtotal: 1800, fee: 400, total: 2200, status: st, note: "🚚wecan:W" + i });
    Admin.orders = [mko(1, "livree"), mko(2, "livree"), mko(3, "confirmee")];
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "", o = {};
    Admin.tab("payments"); await new Promise(r => setTimeout(r, 2500));
    o.payHead = txt($("#pm .ord-head h2")); o.payIcon = !!$("#pm .ord-head .ord-ic svg"); o.payTabs = $$("#pm .pm-tabs button").length;
    const tb = $("#pm .pm-tabs"); o.payTabsOne = new Set($$("#pm .pm-tabs button").map(x => Math.round(x.getBoundingClientRect().top))).size === 1;
    const g = $$("#pm .pm-grid > .pm-stat"); o.payCards = g.length; o.payGrid = getComputedStyle($("#pm .pm-grid")).gridTemplateColumns.split(" ").length === 2; o.payBg = g.map(e => getComputedStyle(e).backgroundColor).filter((v, i, a) => a.indexOf(v) === i).length;
    Admin.tab("costs"); await new Promise(r => setTimeout(r, 1500));
    o.costHead = txt($("#tab-costs .ord-head h2")); o.costSegOne = new Set($$("#cc-seg button").map(x => Math.round(x.getBoundingClientRect().top))).size === 1; o.costCard = !!$("#fin-cc");
    o.noOver = document.documentElement.scrollWidth <= innerWidth + 1; return o;
  });
  t("المدفوعات: رأس بأيقونة، وثلاثة تبويبات في سطر واحد، و4 بطاقات باستيل بعمودين", r.payHead === "المدفوعات" && r.payIcon && r.payTabs === 3 && r.payTabsOne && r.payCards === 4 && r.payGrid && r.payBg === 4, r);
  t("تكلفة المنتجات: رأس بأيقونة وتبويبات في سطر واحد والبطاقة قائمة", r.costHead === "تكلفة المنتجات" && r.costSegOne && r.costCard, r);
  t("بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close(); process.exit(bad ? 1 : 0);
})();
