/* ملتقِط الصفحة (assets/js/src-grab.js) على صفحات اصطناعية بهيكل المواقع المعروف (لا نداء لأي موقع حقيقي).
   تشغيل: NODE_PATH=/opt/node-tools/node_modules node scripts/test-src-grab.js */
const { chromium } = require("playwright"); const fs = require("fs");
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext()).newPage(); let bad = 0;
  const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const src = fs.readFileSync("assets/js/src-grab.js", "utf8");
  const run = async (html, url) => { await p.goto("about:blank"); await p.setContent(html); return p.evaluate(([s, u]) => { const f = new Function(s + "; return srcGrab;")(), L = new URL(u); return f(document, L); }, [src, url]); };
  const ali1 = await run(`<html><head><title>x</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Wireless Mic 2.4G","offers":{"@type":"Offer","price":"12.34","priceCurrency":"USD"},"aggregateRating":{"ratingValue":"4.8","reviewCount":"1,250"}}</script></head><body><h1>Wireless Mic</h1><div>1.2k sold</div><div>Weight: 120 g</div><div>98% positive feedback</div></body></html>`, "https://fr.aliexpress.com/item/100500.html?x=1#h");
  t("AliExpress JSON-LD: اسم وسعر وعملة", ali1.name === "Wireless Mic 2.4G" && ali1.price === 12.34 && ali1.cur === "USD", ali1);
  t("AliExpress: تقييم ومبيعات ووزن وتقييم متجر", ali1.rating === 4.8 && ali1.sales === 1250 && ali1.weight === 120 && ali1.feedback === 98 && ali1.t === "product", ali1);
  t("الرابط بلا hash", ali1.url === "https://fr.aliexpress.com/item/100500.html?x=1");
  const ali2 = await run(`<html><head><title>t</title></head><body><h1>Smart Watch</h1><div class="price-default--current--F8OlYIo">US $24.99</div><div class="reviewer--rating--x"><strong>4.7</strong></div><span>3.4K+ sold</span></body></html>`, "https://www.aliexpress.com/item/1.html");
  t("AliExpress بلا JSON-LD: السعر من العنصر والمبيعات 3400", ali2.price === 24.99 && ali2.cur === "USD" && ali2.rating === 4.7 && ali2.sales === 3400 && ali2.miss.includes("weight"), ali2);
  const am = await run(`<html><body><span id="productTitle"> Anker Charger 65W </span><div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">29,99 €</span></span></div><span id="acrPopover" title="4,6 sur 5 étoiles"></span><span id="acrCustomerReviewText">(2 345)</span><div id="detailBullets_feature_div">Poids de l'article : 180 g</div></body></html>`, "https://www.amazon.fr/dp/B0");
  t("Amazon: اسم/سعر يورو/تقييم/عدد تقييمات/وزن", am.name === "Anker Charger 65W" && am.price === 29.99 && am.cur === "EUR" && am.rating === 4.6 && am.sales === 2345 && am.weight === 180, am);
  const am2 = await run(`<html><body><span id="productTitle">X</span><span class="a-price"><span class="a-offscreen">$1,234.50</span></span></body></html>`, "https://www.amazon.com/dp/1");
  t("Amazon: 1,234.50 دولار", am2.price === 1234.5 && am2.cur === "USD", am2);
  const ok = await run(`<html><body><h1>Resultats</h1>${["12 000 DA", "9 500 DA", "15 000 DA", "8 700 DA", "1 200 Millions", "50 DA", "Prix à débattre"].map(x => `<div class="card"><span>${x}</span></div>`).join("")}</body></html>`, "https://www.ouedkniss.com/s/1?keywords=micro+sans+fil");
  t("Ouedkniss: أسعار الدينار فقط (بلا Millions ولا < 200)", ok.t === "market" && JSON.stringify(ok.prices) === "[12000,9500,15000,8700]" && ok.n === 4, ok);
  t("Ouedkniss: كلمات البحث من الرابط", ok.q === "micro sans fil", ok);
  const em = await run(`<html><body><h1>Rien</h1></body></html>`, "https://example.com/p");
  t("صفحة بلا بيانات: تُرجع miss ولا ترمي", Array.isArray(em.miss) && em.miss.includes("price") && em.name === "Rien", em);
  const big = await run(`<html><body><h1>${"x".repeat(500)}</h1></body></html>`, "https://example.com/");
  t("الاسم يقصّ إلى 160", big.name.length === 160);
  const same = fs.readFileSync("extensions/product-grabber/grab.js", "utf8") === src;
  t("نسخة الإضافة grab.js مطابقة لـ src-grab.js (شغّل scripts/build-src-extension.py)", same);
  const zip = require("child_process").execSync("unzip -p assets/downloads/product-grabber.zip product-grabber/grab.js").toString();
  t("الملف المضغوط محدَّث", zip === src);
  await b.close(); console.log(bad ? "FAIL " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
