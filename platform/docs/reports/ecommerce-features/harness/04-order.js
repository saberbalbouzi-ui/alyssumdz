const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 900)); };
(async () => {
  const { b, ctx, pg, external, errs } = await open({ vp: { width: 390, height: 844 }, mobile: true, dsf: 2 });
  const reqs = []; pg.on("request", r => { if (/api\/index\.php\?r=order\b|r=order$|r=order&/.test(r.url()) && r.method() === "POST") reqs.push({ url: r.url().replace(STORE, ""), body: r.postData() }); });
  const resps = []; pg.on("response", async r => { if (/r=order(&|$)/.test(r.url()) && r.request().method() === "POST") { try { resps.push({ s: r.status(), t: (await r.text()).slice(0, 400) }); } catch (e) {} } });
  await pg.goto(STORE + "/p/demo/", { waitUntil: "load" }); await pg.waitForTimeout(3500);
  const offers = await pg.evaluate(() => [...document.querySelectorAll("#offers > *")].map(e => e.innerText.replace(/\s+/g, " ").trim()));
  log("offers", offers);
  const tot = async () => pg.evaluate(() => ({ btn: document.getElementById("btn-total")?.innerText, box: document.querySelector(".total-box")?.innerText.replace(/\s+/g, " ").trim() }));
  log("initialTotal", await tot());
  await pg.locator("#order-form").scrollIntoViewIfNeeded();
  // 1) إرسال فارغ
  await pg.locator("#order-form .btn-order, #order-form button[type=submit]").first().click(); await pg.waitForTimeout(900);
  log("emptySubmit", { reqs: reqs.length, invalid: await pg.evaluate(() => [...document.querySelectorAll("#order-form :invalid")].map(e => e.id || e.name)), toast: await pg.evaluate(() => (document.querySelector("#toast,.toast,.msg-err,#order-msg")?.innerText || "")) });
  await pg.screenshot({ path: OUT + "/shots/10-validation-empty.png" });
  // 2) هاتف غير صالح
  await pg.fill("#name", "Client Test"); await pg.fill("#phone", "123");
  await pg.locator("#order-form .btn-order, #order-form button[type=submit]").first().click(); await pg.waitForTimeout(900);
  log("badPhone", { reqs: reqs.length, toast: await pg.evaluate(() => (document.querySelector("#toast,.toast,.msg-err,#order-msg")?.innerText || "")), invalid: await pg.evaluate(() => [...document.querySelectorAll("#order-form :invalid")].map(e => e.id || e.name)) });
  // 3) تعبئة صحيحة
  await pg.fill("#phone", "0550123456");
  await pg.selectOption("#wilaya", "16"); await pg.waitForTimeout(800);
  const communes = await pg.evaluate(() => [...document.querySelectorAll("#commune option")].map(o => o.value + ":" + o.text).slice(0, 5));
  log("communes", { n: await pg.evaluate(() => document.querySelectorAll("#commune option").length), first: communes });
  const dHome = await tot(); log("afterWilayaHome", dHome);
  await pg.locator("#commune").selectOption({ index: 2 }); await pg.waitForTimeout(600);
  log("afterCommuneHome", await tot());
  await pg.locator("[name=dtype][value=stop]").check({ force: true }).catch(async () => { await pg.locator("label:has([name=dtype][value=stop])").click(); }); await pg.waitForTimeout(800);
  log("afterStop", await tot());
  await pg.locator("[name=dtype][value=home]").check({ force: true }).catch(async () => { await pg.locator("label:has([name=dtype][value=home])").click(); }); await pg.waitForTimeout(800);
  log("backHome", await tot());
  // 4) العرض: القطعتان
  const cards = pg.locator("#offers > *"); const n = await cards.count();
  if (n > 1) { await cards.nth(1).click(); await pg.waitForTimeout(800); log("afterOffer2", await tot()); }
  await pg.locator("#order-form").scrollIntoViewIfNeeded();
  await pg.screenshot({ path: OUT + "/shots/11-form-filled.png" });
  // 5) الإرسال
  await pg.locator("#order-form .btn-order, #order-form button[type=submit]").first().click(); await pg.waitForTimeout(5000);
  log("reqs", reqs); log("resps", resps);
  log("afterSubmitUrl", pg.url().replace(STORE, ""));
  log("afterSubmitText", (await pg.evaluate(() => document.body.innerText.slice(0, 500))).replace(/\s+/g, " "));
  await pg.screenshot({ path: OUT + "/shots/12-after-submit.png" });
  fs.writeFileSync(OUT + "/evidence-order.json", JSON.stringify(R, null, 1));
  log("errs", errs.filter(e => !/404|401|500/.test(e)).slice(0, 6));
  await b.close();
})();
