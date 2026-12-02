/* الأكثر مبيعاً: منتج واحد بعدة أسماء (إعادة تسمية/عناوين صفحات) يُجمَع تحت اسمه الحالي. NODE_PATH=/opt/node-tools/node_modules node scripts/test-bestsellers-canon.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(() => {
    const A = Admin; A.products = [{ slug: "tarkiz", title: "عسل التركيز و تنشيط الذاكرة" }, { slug: "memory-drops", title: "قطرات التركيز" }];
    const mk = (id, items, lines) => ({ id, status: "confirmee", date: new Date().toISOString(), items, lines });
    A.orders = [
      mk("1", "التركيز  و الذاكرة ألبسوم ×3 = 4200 DA", [{ slug: "tarkiz", title: "التركيز  و الذاكرة ألبسوم", qty: 3 }]),
      mk("2", "عسل التركيز و تنشيط الذاكرة ×2 = 5000 DA", [{ slug: "tarkiz", title: "عسل التركيز و تنشيط الذاكرة", qty: 2 }]),
      mk("3", "عسل التركيز ×4 = 8000 DA", null),
      mk("4", "قطرات التركيز ×1 = 1500 DA", null)];
    return A.analyticsBestsellers(5); });
  t("الأسماء الثلاثة لمنتج واحد تُجمَع تحت اسمه الحالي (3+2+4 = 9)", R.length === 2 && R[0][0] === "عسل التركيز و تنشيط الذاكرة" && R[0][1] === 9, R);
  t("المنتج المختلف (قطرات التركيز) يبقى منفصلاً", R.some(x => x[0] === "قطرات التركيز" && x[1] === 1), R);
  const C = await p.evaluate(async () => { const A = Admin; A.products = [{ slug: "tarkiz", title: "عسل التركيز", route: "tarkiz" }]; A._pageAliases = { "lp/honey-focus-copy": "lp/tarkiz", "lp/tarkiz2": "lp/tarkiz", "p/tarkiz": "lp/tarkiz" };
    const box = document.getElementById("analytics-src");
    const mk = (id, src) => ({ id, status: "confirmee", total: 1000, items: "عسل التركيز ×1 = 1000 DA", lines: [{ slug: "tarkiz", title: "عسل التركيز", qty: 1 }], extra: { "📄 الصفحة": src } });
    A.orders = [mk("a", "lp/honey-focus-copy"), mk("b", "lp/tarkiz"), mk("c", "lp/tarkiz2"), mk("d", "p/tarkiz")]; A.renderSrcCompare(); return box.querySelectorAll("tr").length - 1; });
  t("مقارنة الصفحات: المصادر القديمة تُدمَج في صفّ واحد (lp/tarkiz)", C === 1, C);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
