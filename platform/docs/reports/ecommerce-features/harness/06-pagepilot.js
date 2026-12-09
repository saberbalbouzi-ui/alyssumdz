const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1200)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, ctx, pg, external, errs } = await open({ state: "/tmp/ev-state.json", vp: { width: 1280, height: 900 }, dsf: 1 });
  const calls = []; pg.on("request", r => { if (!/127\.0\.0\.1/.test(r.url())) calls.push(r.method() + " " + r.url().slice(0, 100)); });
  pg.on("dialog", d => { log("dialog", d.message().slice(0, 200)); d.accept(); });
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(1000); } catch (e) {}
  log("hasPagePilot", await pg.evaluate(() => ({ PagePilot: typeof PagePilot, PBApp: typeof PBApp, Credits: typeof Credits, aiOn: typeof PBGen !== "undefined" ? !!(PBGen.aiOn && PBGen.aiOn()) : null, aiKeyCfg: (typeof CONFIG !== "undefined") ? { AI_TOKEN: !!CONFIG.AI_TOKEN, AI_URL: CONFIG.AI_URL || CONFIG.ALYSSUM_API || "" } : null })));
  await pg.evaluate(() => PagePilot.open()); await sleep(2500);
  await pg.screenshot({ path: OUT + "/shots/30-pagepilot-open.png" });
  log("pagepilotText", (await pg.evaluate(() => (document.querySelector("#pp-modal,.pp-dlg,[id^=pp-]")?.closest("div")?.innerText || document.body.innerText).slice(0, 1200))).replace(/\s+/g, " "));
  const ids = await pg.evaluate(() => [...document.querySelectorAll("[id^=pp-]")].map(e => e.id + ":" + e.tagName).slice(0, 40)); log("ppIds", ids);
  log("externalCalls", calls.slice(0, 8));
  log("errs", errs.filter(e => !/404|401|500/.test(e)).slice(0, 5));
  fs.writeFileSync(OUT + "/evidence-pagepilot.json", JSON.stringify(R, null, 1));
  await b.close();
})();
