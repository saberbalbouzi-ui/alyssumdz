/* إضافة Chrome (extensions/product-grabber) محمَّلة فعلاً في Chromium: صفحة منتج اصطناعية على نطاق AliExpress (تُخدَّم محلياً بلا اتصال بالموقع الحقيقي)
   ← زر «إلى الماسح» ← رابط اللوحة ← يملأ الفاحص. التشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-grab-extension.js */
const { chromium } = require("playwright"); const path = require("path"), fs = require("fs"), os = require("os");
(async () => {
  let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const ext = path.resolve("extensions/product-grabber"), ud = fs.mkdtempSync(path.join(os.tmpdir(), "pgx-"));
  const ctx = await chromium.launchPersistentContext(ud, { channel: "chromium", headless: true, args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext, "--no-sandbox"] });
  const html = `<html><head><title>x</title><script type="application/ld+json">{"@type":"Product","name":"Wireless Mic 2.4G","offers":{"price":"12.34","priceCurrency":"USD"},"aggregateRating":{"ratingValue":"4.8","reviewCount":"1250"}}</script></head><body><h1>Wireless Mic</h1></body></html>`;
  await ctx.route("https://fr.aliexpress.com/**", r => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html }));
  await ctx.route("https://shop.test/**", async r => { const u = new URL(r.request().url()); const resp = await fetch("http://localhost:8765" + u.pathname); const buf = Buffer.from(await resp.arrayBuffer()); r.fulfill({ status: resp.status, contentType: resp.headers.get("content-type") || "text/html", body: buf }); });
  await ctx.route(/supabase\.co|generativelanguage|fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await ctx.addInitScript(() => { if (location.hostname === "shop.test") { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } } });
  const p = await ctx.newPage();
  p.on("dialog", d => d.accept(d.type() === "prompt" ? "https://shop.test/admin.html" : undefined));
  await p.goto("https://fr.aliexpress.com/item/100500.html"); await p.waitForTimeout(1500);
  const btn = await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find(x => x.textContent === "إلى الماسح"); return b ? { w: b.offsetWidth, h: b.offsetHeight } : null; });
  t("الإضافة تحقن زر «إلى الماسح» في صفحة AliExpress", !!btn && btn.w > 40, btn);
  const [np] = await Promise.all([ctx.waitForEvent("page", { timeout: 15000 }), p.click("text=إلى الماسح")]);
  await np.waitForLoadState("commit"); await np.waitForTimeout(7000);
  await np.evaluate(() => { setInterval(() => { const a = document.getElementById("app"); if (a) a.classList.remove("hidden"); }, 150); });
  await np.waitForFunction(() => { const e = document.getElementById("tab-sourcing"); return e && !e.classList.contains("hidden"); }, null, { timeout: 20000 }).catch(() => { }); await np.waitForTimeout(800);
  const g = await np.evaluate(() => ({ hash: location.hash, F: typeof AdminSourcing !== "undefined" ? AdminSourcing.S.F : null }));
  t("اللوحة تفتح بالتبويب وتملأ الفاحص من الإضافة (دولار ← الصين، 12.34، 4.8)", g.F && g.F.market === "CN" && g.F.buy === 12.34 && g.F.rating === 4.8 && g.F.sales === 1250 && /Wireless Mic/.test(g.F.name) && g.hash === "", g);
  await ctx.close(); console.log(bad ? "FAIL" : "ALL OK"); process.exit(bad ? 1 : 0);
})();
