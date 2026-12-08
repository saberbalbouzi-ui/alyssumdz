const { open, OUT, STORE, PW, CODE } = require("./lib");
(async () => {
  const { b, ctx, pg, external, errs } = await open();
  // 1) التثبيت (إنشاء مالك المتجر بكلمة مرور)
  await pg.goto(STORE + "/install.php");
  await pg.screenshot({ path: OUT + "/screens/03-install-form.png" });
  await pg.fill('input[name=code]', CODE);
  await pg.fill('input[name=name]', "Boutique Test Marchand");
  await pg.fill('input[name=wa]', "213550000000");
  await pg.fill('input[name=pw]', PW);
  await pg.fill('input[name=pw2]', PW);
  await pg.click('button[type=submit]');
  await pg.waitForLoadState("load");
  const done = await pg.evaluate(() => document.body.innerText.slice(0, 200));
  console.log("install:", done.replace(/\s+/g, " "));
  await pg.screenshot({ path: OUT + "/screens/04-install-done.png" });
  // 2) فتح اللوحة قبل الدخول
  await pg.goto(STORE + "/admin.html");
  await pg.waitForTimeout(2500);
  await pg.screenshot({ path: OUT + "/screens/05-admin-login.png" });
  const loginState = await pg.evaluate(() => ({ box: !document.getElementById("login-box")?.classList.contains("hidden"), hint: document.getElementById("login-hint")?.innerText, email: !document.getElementById("login-email")?.classList.contains("hidden") && getComputedStyle(document.getElementById("login-email")).display !== "none", text: document.getElementById("login-box")?.innerText.replace(/\s+/g, " ") }));
  console.log("login box:", JSON.stringify(loginState));
  // 3) كلمة مرور خاطئة
  await pg.fill("#login-pass", "wrong-password-123");
  await pg.click("#login-btn"); await pg.waitForTimeout(1500);
  const bad = await pg.evaluate(() => ({ app: !document.getElementById("app")?.classList.contains("hidden"), toast: document.querySelector(".toast,#toast")?.innerText }));
  console.log("wrong pw:", JSON.stringify(bad));
  await pg.screenshot({ path: OUT + "/screens/06-admin-login-wrong.png" });
  // 4) كلمة المرور الصحيحة
  await pg.fill("#login-pass", PW);
  await pg.click("#login-btn"); await pg.waitForTimeout(4000);
  const ok = await pg.evaluate(() => ({ appVisible: !document.getElementById("app")?.classList.contains("hidden"), loginHidden: document.getElementById("login-box")?.classList.contains("hidden"), who: (document.body.innerText.match(/مالك|مدير|owner/) || [])[0], tabs: [...document.querySelectorAll("[data-tab],nav button")].slice(0, 5).map(x => x.innerText.trim().slice(0, 20)) }));
  console.log("right pw:", JSON.stringify(ok));
  await pg.screenshot({ path: OUT + "/screens/07-admin-in.png" });
  await ctx.storageState({ path: "/tmp/mj-state.json" });
  console.log("external blocked:", [...new Set(external)].slice(0, 12));
  console.log("errs:", errs.slice(0, 8));
  await b.close();
})();
