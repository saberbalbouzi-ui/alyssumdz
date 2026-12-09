const { open, OUT, STORE } = require("./lib");
(async () => {
  const { b, ctx, pg, external, errs } = await open({ vp: { width: 390, height: 844 }, mobile: true, dsf: 2 });
  const net = []; pg.on("response", r => { if (r.status() >= 400 && /127\.0\.0\.1/.test(r.url())) net.push(r.status() + " " + r.url().replace(STORE, "")); });
  await pg.goto(STORE + "/p/demo/", { waitUntil: "load" }); await pg.waitForTimeout(3000);
  await pg.locator("#order-form").scrollIntoViewIfNeeded(); await pg.waitForTimeout(500);
  const st = await pg.evaluate(() => {
    const f = document.getElementById("order-form"); const o = {};
    o.wilayas = [...f.querySelector("#wilaya").options].length; o.firstW = [...f.querySelector("#wilaya").options].slice(0, 4).map(x => x.value + ":" + x.text);
    o.dtype = [...f.querySelectorAll("[name=dtype]")].map(x => x.value + (x.checked ? "*" : ""));
    o.btn = document.getElementById("btn-total")?.innerText; o.price = document.querySelector(".price,.p-price,#price")?.innerText;
    o.summary = f.innerText.replace(/\s+/g, " ").slice(0, 700);
    return o;
  });
  console.log(JSON.stringify(st, null, 1));
  await pg.screenshot({ path: OUT + "/shots/probe-form-viewport.png" });
  console.log("net errors:", net.slice(0, 10));
  await b.close();
})();
