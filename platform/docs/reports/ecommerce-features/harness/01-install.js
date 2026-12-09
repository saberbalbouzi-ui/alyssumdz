const { open, OUT, STORE, PW, CODE } = require("./lib");
(async () => {
  const { b, ctx, pg, external, errs } = await open();
  await pg.goto(STORE + "/install.php");
  await pg.fill('input[name=code]', CODE); await pg.fill('input[name=name]', "Boutique Test"); await pg.fill('input[name=wa]', "213550000000");
  await pg.fill('input[name=pw]', PW); await pg.fill('input[name=pw2]', PW);
  await pg.click('button[type=submit]'); await pg.waitForLoadState("load");
  console.log("install:", (await pg.evaluate(() => document.body.innerText.slice(0, 160))).replace(/\s+/g, " "));
  await pg.goto(STORE + "/admin.html"); await pg.waitForTimeout(2500);
  await pg.fill("#login-pass", PW); await pg.click("#login-btn"); await pg.waitForTimeout(4000);
  console.log("app visible:", await pg.evaluate(() => !document.getElementById("app")?.classList.contains("hidden")));
  await ctx.storageState({ path: "/tmp/ev-state.json" });
  console.log("errs:", errs.slice(0, 6), "external:", [...new Set(external)].slice(0, 5));
  await b.close();
})();
