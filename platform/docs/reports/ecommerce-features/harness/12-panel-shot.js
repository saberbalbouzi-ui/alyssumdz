const { open, OUT, STORE } = require("./lib");
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, pg } = await open({ state: "/tmp/ev-state.json", vp: { width: 1280, height: 1300 }, dsf: 1 });
  pg.on("dialog", d => d.accept());
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(800); } catch (e) {}
  await pg.evaluate(() => Admin.tab("orders")); await sleep(3500);
  await pg.evaluate(() => window.scrollTo(0, 560)); await sleep(800);
  await pg.screenshot({ path: OUT + "/shots/50-panel-landing-order.png" });
  await b.close();
})();
