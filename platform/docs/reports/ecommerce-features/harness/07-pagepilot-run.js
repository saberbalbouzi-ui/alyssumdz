const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1200)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, ctx, pg, external, errs } = await open({ state: "/tmp/ev-state.json", vp: { width: 1280, height: 900 }, dsf: 1 });
  const ext = []; pg.on("request", r => { if (!/127\.0\.0\.1/.test(r.url())) ext.push(r.method() + " " + r.url().slice(0, 90)); });
  pg.on("dialog", d => { log("dialog", d.message().slice(0, 250)); d.accept(); });
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof PagePilot !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(1000); } catch (e) {}
  await pg.evaluate(() => PagePilot.open()); await sleep(2000);
  log("products", await pg.evaluate(() => [...document.querySelectorAll("#pp-prod option")].map(o => o.value + ":" + o.text)));
  await pg.selectOption("#pp-prod", "demo").catch(e => log("selErr", String(e).slice(0, 120))); await sleep(1500);
  log("name", await pg.evaluate(() => document.getElementById("pp-name")?.value));
  await pg.screenshot({ path: OUT + "/shots/31-pagepilot-product-selected.png" });
  const before = await pg.evaluate(async () => { try { const r = await fetch("api/index.php?r=kv&k=pb_pages", { credentials: "include" }); return (await r.text()).length; } catch (e) { return -1; } });
  log("pagesBefore", before);
  await pg.click('[data-pp="go"]'); await sleep(6000);
  log("ppStatus", await pg.evaluate(() => [...document.querySelectorAll("#pp-st,#pp-msg,#pp-say,[id^=pp-]")].filter(e => e.innerText && e.innerText.trim() && !["pp-prod","pp-lang","pp-dia","pp-tone"].includes(e.id) && e.innerText.length<300).map(e => e.id+": "+e.innerText.trim().replace(/\s+/g," ").slice(0,160)).slice(0,12)));
  log("afterClick", (await pg.evaluate(() => [...document.querySelectorAll("#toast,.toast,#pp-rep,.pp-err,[role=alert]")].map(e => e.innerText.trim()).filter(Boolean).join(" | "))).replace(/\s+/g, " "));
  log("repText", await pg.evaluate(() => document.getElementById("pp-rep")?.innerText || ""));
  await pg.screenshot({ path: OUT + "/shots/32-pagepilot-after-click.png" });
  log("pagesAfter", await pg.evaluate(async () => { try { const r = await fetch("api/index.php?r=kv&k=pb_pages", { credentials: "include" }); return (await r.text()).slice(0, 200); } catch (e) { return String(e); } }));
  log("externalCalls", ext.filter(x => !/fonts\.googleapis/.test(x)).slice(0, 8));
  fs.writeFileSync(OUT + "/evidence-pagepilot.json", JSON.stringify(R, null, 1));
  await b.close();
})();
