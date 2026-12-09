const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1800)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, ctx, pg, errs } = await open({ state: "/tmp/ev-state.json", vp: { width: 1280, height: 1000 }, dsf: 1 });
  pg.on("dialog", d => d.accept());
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(1000); } catch (e) {}
  const api = await pg.evaluate(async () => { const r = await fetch("api/index.php?r=orders", { credentials: "include" }); const j = await r.json(); const a = j.orders || j.data || j; return (Array.isArray(a) ? a : []).map(o => ({ id: o.id, name: o.name, wilaya: o.wilaya, commune: o.commune, items: o.items || o.items_txt, subtotal: o.subtotal, fee: o.fee, total: o.total, status: o.status, page: JSON.stringify(o.extra || o.notes || "").slice(0, 160) })); });
  log("orders", api);
  await pg.evaluate(() => Admin.tab("orders")); await sleep(3500);
  const row = pg.locator("text=Client Landing").first();
  log("rowVisible", await row.count());
  const card = pg.locator("xpath=(//*[contains(normalize-space(.),'Client Landing')][.//*[contains(.,'5 650') or contains(.,'5650')]])[last()]");
  try { await row.scrollIntoViewIfNeeded(); await sleep(500); await pg.screenshot({ path: OUT + "/shots/50-panel-landing-order.png" }); } catch (e) { log("scrErr", String(e).slice(0, 120)); }
  log("ordersTab", (await pg.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 900));
  log("stats", await pg.evaluate(() => [...document.querySelectorAll(".stat,.card .big,.kpi")].map(e => e.innerText.replace(/\s+/g, " ")).slice(0, 8)));
  log("mainRoute", await pg.evaluate(async () => { const r = await fetch("p/demo/?nor=1", { cache: "no-store" }); const t = await r.text(); return [r.status, /demo-lp/.test(t)]; }));
  fs.writeFileSync(OUT + "/evidence-panel-orders.json", JSON.stringify(R, null, 1));
  await b.close();
})();
