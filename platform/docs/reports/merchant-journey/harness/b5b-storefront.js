const { chromium } = require("playwright");
const { OUT, STORE } = require("./lib");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
(async () => {
  const b = await chromium.launch();
  for (const [nm, vp] of [["d", { width: 1360, height: 900 }], ["m", { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, userAgent: UA, isMobile: nm === "m", hasTouch: nm === "m" });
    await ctx.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const pg = await ctx.newPage();
    await pg.goto(STORE + "/index.html", { waitUntil: "load" }); await sleep(4000);
    const info = await pg.evaluate(() => ({ blocked: /الوصول الآلي/.test(document.body.innerText), h1: (document.querySelector("h1") || {}).innerText, brokenImgs: [...document.images].filter(i => i.complete && !i.naturalWidth).length, imgs: document.images.length, hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2 }));
    console.log(nm, JSON.stringify(info));
    await pg.screenshot({ path: OUT + `/screens/22-storefront-home-${nm}.png` });
    if (nm === "d") {
      await pg.screenshot({ path: OUT + "/screens/22-storefront-home-d-full.png", fullPage: true });
      await pg.goto(STORE + "/shop.html"); await sleep(3500);
      await pg.screenshot({ path: OUT + "/screens/23-storefront-shop-d.png" });
      console.log("shop blocked:", await pg.evaluate(() => /الوصول الآلي/.test(document.body.innerText)));
    }
    await ctx.close();
  }
  await b.close();
})();
