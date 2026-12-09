const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1100)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, ctx, pg, errs } = await open({ vp: { width: 390, height: 844 }, mobile: true, dsf: 2 });
  const posts = []; pg.on("request", r => { if (r.method() === "POST" && /127\.0\.0\.1/.test(r.url())) posts.push({ u: r.url().replace(STORE, ""), body: (r.postData() || "").slice(0, 700) }); });
  const resps = []; pg.on("response", async r => { if (r.request().method() === "POST" && /r=order/.test(r.url())) { try { resps.push({ s: r.status(), t: (await r.text()).slice(0, 200) }); } catch (e) {} } });
  await pg.goto(STORE + "/lp/demo-lp/", { waitUntil: "load" }); await sleep(3500);
  log("title", await pg.title());
  await pg.screenshot({ path: OUT + "/shots/41-landing-phone-top.png" });
  const fr = pg.frames().find(f => /order-embed/.test(f.url()));
  log("iframe", fr ? fr.url().replace(STORE, "") : null);
  if (fr) {
    await sleep(2500);
    await pg.locator("iframe.pb-ofr").scrollIntoViewIfNeeded(); await sleep(800);
    log("embedForm", await fr.evaluate(() => ({ offers: [...document.querySelectorAll("#offers > *")].map(e => e.innerText.replace(/\s+/g, " ").trim()), btn: document.getElementById("btn-total")?.innerText, fields: [...document.querySelectorAll("#order-form input,#order-form select")].map(e => e.id || e.name).slice(0, 12) })));
    await pg.screenshot({ path: OUT + "/shots/42-landing-phone-form.png" });
    await fr.fill("#name", "Client Landing"); await fr.fill("#phone", "0661234567");
    await fr.selectOption("#wilaya", "31"); await sleep(800);
    await fr.locator("#commune").selectOption({ index: 2 }); await sleep(600);
    log("totalBeforeSubmit", await fr.evaluate(() => ({ btn: document.getElementById("btn-total")?.innerText, box: document.querySelector(".total-box")?.innerText.replace(/\s+/g, " ").trim() })));
    await pg.screenshot({ path: OUT + "/shots/43-landing-phone-filled.png" });
    await fr.locator("#order-form .btn-order, #order-form button[type=submit]").first().click(); await sleep(5000);
    log("afterSubmit", await fr.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 300)).catch(e => String(e).slice(0, 100)));
    await pg.screenshot({ path: OUT + "/shots/44-landing-phone-after.png" });
  }
  log("posts", posts.filter(p => /r=order/.test(p.u)).map(p => ({ u: p.u, body: p.body.slice(0, 500) })));
  log("resps", resps);
  fs.writeFileSync(OUT + "/evidence-landing-page.json", JSON.stringify(R, null, 1));
  log("errs", errs.slice(0, 4)); await b.close();
})();
