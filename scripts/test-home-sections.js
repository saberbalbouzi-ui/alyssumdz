/* الصفحة الرئيسية بستة أقسام مستقلة: ترتيبها وعناوينها، شريط التنقل بينها، المؤشرات قابلة للضغط، شارة موثوقية الربح، بلا فيضان أفقي (هاتف وحاسوب، الفاتح والداكن) وبلا أخطاء. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
const SECS = ["اليوم والمتابعة", "صافي شركات التوصيل والتسويات", "مؤشرات المتجر والحملات الإعلانية", "نسب التسليم والإرجاع وتحليل الولايات", "الأرباح والمبيعات وتوزيع الطلبات", "آخر الطلبات غير المسلَّمة والتنبيهات والمخزون"];
let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
async function run(kind, ctxOpts, theme) {
  const b = await chromium.launch(), c = await b.newContext({ ...ctxOpts, colorScheme: theme === "glass" ? "dark" : "light" }), p = await c.newPage(); const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(th => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", th); } catch (e) { } }, theme);
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3500)); try { Priv.set = async () => { }; } catch (e) { }
    const wil = ["Alger", "Oran", "Biskra"], st = ["livree", "livree", "echec", "expediee", "confirmee", "nouvelle"], os = [];
    for (let i = 0; i < 30; i++) os.push({ id: "S" + i, date: new Date(Date.now() - (i % 6) * 864e5).toISOString(), name: "ز" + i, phone: "0550000" + (100 + i), wilaya: wil[i % 3], commune: "x", dtype: "home", items: (i % 2 ? "عسل" : "منتج ثانٍ") + " ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: st[i % 6], note: ["livree", "echec", "expediee"].includes(st[i % 6]) ? "🚚wecan:T" + i : "" });
    Admin.orders = os; Admin.products = [{ slug: "s1", title: "منتج أول", price: 2000, stock: 2, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }, { slug: "s2", title: "منتج ثانٍ", price: 3000, stock: 0, active: true, cat: "x", offers: [{ qty: 1, price: 3000 }], images: [] }]; Admin.fin.costs = { s1: 500 };
    Admin.tab("home"); await new Promise(r => setTimeout(r, 2500)); AdminHome.render(); await new Promise(r => setTimeout(r, 800));
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "", o = {};
    o.secs = $$("#ahome .ah-sec").map(s => txt(s.querySelector(".ah-st"))); o.nums = $$("#ahome .ah-sn").map(txt).join("");
    o.order = $$("#ahome .ah-sec").every((s, i, a) => !i || a[i - 1].getBoundingClientRect().top < s.getBoundingClientRect().top);
    o.nav = $$("#ahome .ah-nc").length; const c3 = $$("#ahome .ah-nc")[2]; const y0 = scrollY; c3.click(); await new Promise(r => setTimeout(r, 900)); o.navScroll = Math.abs(document.getElementById("ahs3").getBoundingClientRect().top) < 260 && scrollY !== y0;
    o.clk = $$("#ahome .ah-clk").length; $$("#ahome .ah-clk")[0].click(); await new Promise(r => setTimeout(r, 600)); o.kpiGo = !document.getElementById("tab-orders").classList.contains("hidden"); Admin.tab("home"); await new Promise(r => setTimeout(r, 800));
    o.rel = !!$("#ahome .ah-rel"); o.relTxt = txt($("#ahome .ah-rel")); o.links = $$("#ahome .ah-ml").map(e => e.dataset.go).join(",");
    o.ruqyaLeak = /الرقية/.test(txt($("#ahome")).replace(/مواعيد الرقية.*$/, "")) && !document.querySelector("#ahome .ah-rqs");
    o.stock = $$("#ahome .sk .r").length >= 2; o.noOver = document.documentElement.scrollWidth <= innerWidth + 1; return o;
  });
  t(kind + "/" + theme + ": ستة أقسام بترتيبها وعناوينها (1-6)", r.secs.join("|") === SECS.join("|") && r.nums === "123456" && r.order, r);
  t(kind + "/" + theme + ": شريط التنقل بستة أزرار ينقل إلى القسم، والمؤشرات الأربعة تفتح الطلبات", r.nav === 6 && r.navScroll && r.clk === 4 && r.kpiGo, { nav: r.nav, scroll: r.navScroll, clk: r.clk, go: r.kpiGo });
  t(kind + "/" + theme + ": شارة موثوقية الربح «تقديري» (منتج بلا سعر شراء)، وروابط الأقسام، وبطاقة المخزون، بلا تسرّب للرقية", r.rel && r.relTxt === "تقديري" && /payments/.test(r.links) && /finance/.test(r.links) && r.stock && !r.ruqyaLeak, r);
  t(kind + "/" + theme + ": بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close();
}
(async () => { await run("phone", devices["iPhone 13"], "white"); await run("desktop", { viewport: { width: 1366, height: 900 } }, "white"); await run("phone", devices["iPhone 13"], "glass"); process.exit(bad ? 1 : 0); })();
