const { open, OUT, STORE } = require("./lib");
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, ctx, pg, external, errs } = await open({ state: "/tmp/mj-state.json" });
  pg.on("dialog", d => d.accept());
  await pg.goto(STORE + "/update.php"); await sleep(1500);
  await pg.screenshot({ path: OUT + "/screens/14b-update-php.png" });
  console.log("update.php:", (await pg.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 400));
  const btn = pg.locator("button[type=submit], input[type=submit]").first();
  if (await btn.count()) { await btn.click(); await sleep(3000); await pg.screenshot({ path: OUT + "/screens/14c-update-done.png" }); console.log("after:", (await pg.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 400)); }
  await ctx.storageState({ path: "/tmp/mj-state.json" });
  await b.close();
})();
