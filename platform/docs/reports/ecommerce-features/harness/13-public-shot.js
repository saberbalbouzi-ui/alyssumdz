const { open, OUT, STORE } = require("./lib");
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, pg } = await open({ vp: { width: 390, height: 844 }, mobile: true, dsf: 2 });
  await pg.goto(STORE + "/p/demo/?noroute=1", { waitUntil: "load" }); await sleep(3000);
  for (let y = 0; y < 2400; y += 400) { await pg.evaluate(y => window.scrollTo(0, y), y); await sleep(350); }
  await pg.locator("#order-form").scrollIntoViewIfNeeded(); await sleep(900);
  await pg.fill("#name", "أحمد بن علي"); await pg.fill("#phone", "0550123456");
  await pg.selectOption("#wilaya", "16"); await sleep(700); await pg.locator("#commune").selectOption({ index: 2 }); await sleep(900);
  await pg.evaluate(() => { const e = document.getElementById("order-form"); const y = e.getBoundingClientRect().top + scrollY - 70; window.scrollTo(0, y); }); await sleep(1200);
  await pg.addStyleTag({ content: "#lang-sw,.lang-sw,.lsw,[class*=lang-fab],[id*=lang]{display:none!important}" });
  await pg.screenshot({ path: OUT + "/shots/60-public-order-form.png" });
  await b.close();
})();
