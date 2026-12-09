const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = JSON.parse(fs.readFileSync(OUT + "/evidence-order.json")); const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1400)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  // أ) هاتف غير صالح مع بقية الحقول صحيحة
  { const { b, pg } = await open({ vp: { width: 390, height: 844 }, mobile: true, dsf: 2 });
    const reqs = []; pg.on("request", r => { if (/r=order$/.test(r.url()) && r.method() === "POST") reqs.push(1); });
    await pg.goto(STORE + "/p/demo/", { waitUntil: "load" }); await sleep(3000);
    await pg.fill("#name", "Client Bad"); await pg.fill("#phone", "123"); await pg.selectOption("#wilaya", "16"); await sleep(600); await pg.locator("#commune").selectOption({ index: 2 });
    await pg.locator("#order-form .btn-order").first().click(); await sleep(1800);
    log("badPhoneFull", { reqs: reqs.length, text: await pg.evaluate(() => [...document.querySelectorAll("#toast,.toast,.err,.msg-err,.field-err,[role=alert]")].map(e => e.innerText.trim()).filter(Boolean)) });
    await pg.screenshot({ path: OUT + "/shots/13-bad-phone.png" });
    await b.close(); }
  // ب) لوحة التاجر: ظهور الطلب
  { const { b, ctx, pg, errs } = await open({ state: "/tmp/ev-state.json", vp: { width: 1280, height: 860 }, dsf: 1 });
    pg.on("dialog", d => d.accept());
    await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined", null, { timeout: 60000 }); await sleep(4000);
    try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(1000); } catch (e) {}
    const api = await pg.evaluate(async () => { const r = await fetch("api/index.php?r=orders", { credentials: "include" }); const t = await r.text(); return { s: r.status, t: t.slice(0, 1500) }; });
    log("ordersApi", api);
    await pg.evaluate(() => Admin.tab("orders")); await sleep(3500);
    log("ordersTab", (await pg.evaluate(() => document.body.innerText.slice(0, 900))).replace(/\s+/g, " "));
    await pg.screenshot({ path: OUT + "/shots/20-panel-orders.png" });
    log("errs", errs.filter(e => !/404|401|500/.test(e)).slice(0, 5));
    await b.close(); }
  fs.writeFileSync(OUT + "/evidence-order.json", JSON.stringify(R, null, 1));
})();
