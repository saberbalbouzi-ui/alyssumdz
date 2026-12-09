const { open, OUT, STORE } = require("./lib");
(async () => {
  const { b, ctx, pg, external, errs } = await open({ vp: { width: 390, height: 844 }, mobile: true, dsf: 2 });
  await pg.goto(STORE + "/p/demo/", { waitUntil: "load" }); await pg.waitForTimeout(2500);
  console.log("title:", await pg.title());
  const info = await pg.evaluate(() => ({
    forms: [...document.querySelectorAll("form")].map(f => ({ id: f.id, cls: f.className.slice(0, 40), fields: [...f.elements].map(e => e.name || e.id).filter(Boolean).slice(0, 24) })),
    body: document.body.innerText.slice(0, 900).replace(/\s+/g, " "),
    ids: [...document.querySelectorAll("[id]")].map(e => e.id).filter(i => /order|form|qty|name|phone|wil|comm|deliv|total|sum/i.test(i)).slice(0, 40),
  }));
  console.log(JSON.stringify(info, null, 1).slice(0, 3000));
  await pg.screenshot({ path: OUT + "/shots/probe-product-phone.png", fullPage: true });
  console.log("errs:", errs.filter(e => !/404|401/.test(e)).slice(0, 6));
  await b.close();
})();
