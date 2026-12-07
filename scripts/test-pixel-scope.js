/* نطاق البكسل: أسماء المنتجات/الصفحات في الجدول، واختيار صفحات هبوط (lp/<slug>) وحفظها. NODE_PATH=/opt/node-tools/node_modules node scripts/test-pixel-scope.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 900 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, o = {}; window.toast = m => { o.toast = m; }; A.publishPixels = async () => { };
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    A.products = [{ slug: "tarkiz", title: "عسل التركيز", price: 1, active: true }, { slug: "x", title: "منتج ثانٍ", price: 1, active: true }];
    A.pixels = [{ id: "px1", platform: "facebook", label: "FB", pixelId: "123", scope: ["tarkiz"], active: true }, { id: "px2", platform: "facebook", label: "FB2", pixelId: "456", scope: ["lp/tarkiz"], active: true }];
    A.renderPixels(); await new Promise(r => setTimeout(r, 1200)); A.renderPixels();
    const cells = [...document.querySelectorAll("#pixels-table tr")].slice(1).map(r => r.children[3].textContent); o.cells = cells;
    A.editPixel("px2"); await new Promise(r => setTimeout(r, 800));
    const boxes = [...document.querySelectorAll("#px-scope-products input")]; o.lpBoxes = boxes.filter(x => x.value.indexOf("lp/") === 0).length; o.checked = boxes.filter(x => x.checked).map(x => x.value);
    await A.savePixel(); o.saved = A.pixels.find(x => x.id === "px2").scope;
    return o; } catch (e) { return { fatal: String(e) }; } });
  console.log(JSON.stringify(R).slice(0, 700));
  t("الجدول يسمّي المنتج ويذكر شمول صفحات الهبوط", R.cells && /عسل التركيز/.test(R.cells[0]) && /صفحات الهبوط/.test(R.cells[0]), R.cells);
  t("بكسل صفحة هبوط محدَّدة يظهر باسمها", R.cells && /صفحة هبوط: ALYSSUM MEMORY/.test(R.cells[1]), R.cells);
  t("نافذة التعديل تعرض صفحات الهبوط وتؤشّر المحدَّدة", R.lpBoxes >= 1 && R.checked && R.checked.includes("lp/tarkiz"), R);
  t("الحفظ يُبقي نطاق lp/ ولا يُسقطه", R.saved && R.saved.includes("lp/tarkiz"), R.saved);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); process.exit(bad ? 1 : 0);
})();
