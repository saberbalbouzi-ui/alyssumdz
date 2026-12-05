/* ترويسة الهاتف في موقع أليسوم: الشعار في الوسط وزر القائمة يميناً وبقية الأزرار يساراً (RTL). NODE_PATH=/opt/node-tools/node_modules node scripts/test-header-mobile.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), errs = [];
  for (const u of ["/", "/shop.html", "/account.html", "/suivi/", "/p/anti-acne/", "/policy/terms/"]) {
    const p = await b.newPage({ viewport: { width: 390, height: 700 } }); p.on("pageerror", e => errs.push(String(e).slice(0, 120)));
    await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
    await p.goto("http://localhost:" + (process.env.PORT || 8765) + u, { waitUntil: "load" }); await p.waitForTimeout(2500);
    const R = await p.evaluate(() => { const g = s => { const e = document.querySelector(s); if (!e || !e.offsetWidth) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right) }; };
      return { w: innerWidth, logo: g("header.pb-hd .logo"), burger: g("header.pb-hd .mb-burger"), cart: g("header.pb-hd .cart-btn"), wa: g("header.pb-hd .hd-soc"), sw: document.documentElement.scrollWidth }; });
    const c = R.logo && (R.logo.l + R.logo.r) / 2;
    t(u + ": الشعار في الوسط، القائمة يميناً، السلة يساراً، بلا تمرير أفقي", R.logo && Math.abs(c - R.w / 2) <= 2 && R.burger && R.burger.l > R.w / 2 && R.cart && R.cart.r < R.w / 2 && !R.wa && R.sw <= R.w, R);
    await p.close();
  }
  t("بلا أخطاء JS", errs.filter(e => !/sandboxed|allow-same-origin/.test(e)).length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
