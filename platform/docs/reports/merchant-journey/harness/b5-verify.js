const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1000)); };
(async () => {
  // واجهة المتجر للزائر (سياق نظيف بلا جلسة): سطح مكتب + هاتف
  for (const [nm, vp, mob] of [["d", { width: 1360, height: 900 }, false], ["m", { width: 390, height: 844 }, true]]) {
    const { b, ctx, pg, errs } = await open({ vp });
    const bad = []; pg.on("response", r => { if (r.status() >= 400 && r.url().startsWith("http://127.0.0.1")) bad.push(r.status() + " " + r.url().replace(STORE, "")); });
    await pg.goto(STORE + "/index.html", { waitUntil: "load" }); await sleep(3500);
    const info = await pg.evaluate(() => ({ title: document.title, h1: (document.querySelector("h1") || {}).innerText, sections: document.querySelectorAll("main section, body > section, [data-sec]").length, imgs: document.images.length, brokenImgs: [...document.images].filter(i => i.complete && !i.naturalWidth).length, hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2 }));
    await pg.screenshot({ path: OUT + `/screens/22-storefront-home-${nm}.png` });
    if (nm === "d") await pg.screenshot({ path: OUT + "/screens/22-storefront-home-d-full.png", fullPage: true });
    log("storefront-" + nm, { info, bad404: [...new Set(bad)].slice(0, 12), errs: errs.slice(0, 4) });
    if (nm === "d") {
      await pg.goto(STORE + "/shop.html"); await sleep(2500); await pg.screenshot({ path: OUT + "/screens/23-storefront-shop-d.png" });
      log("shop", await pg.evaluate(() => ({ title: document.title, cards: document.querySelectorAll(".card, .prod, .p-card, [data-slug]").length })));
    }
    await b.close();
  }
  // إعادة فتح المطوّر بعد تحميل جديد: هل الرئيسية المنشورة تُفتح بأقسامها وملفاتها؟
  const { b, ctx, pg } = await open({ state: "/tmp/mj-state.json", vp: { width: 1360, height: 900 } });
  pg.on("dialog", d => d.accept());
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof PBApp !== "undefined" && typeof PBConvert !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  await pg.evaluate(() => Admin.tab("builder")); await sleep(2500);
  await pg.screenshot({ path: OUT + "/screens/24-builder-pages-list.png" });
  const rows = await pg.evaluate(() => [...document.querySelectorAll("#tab-builder .pbx-pg, #tab-builder [data-slug], #tab-builder tr, #tab-builder .pbx-row")].slice(0, 10).map(e => e.innerText.replace(/\s+/g, " ").slice(0, 100)));
  log("pagesList", rows);
  await pg.evaluate(async () => { await PBConvert.edit("home"); }); await sleep(5000);
  const ed = await pg.evaluate(() => { const P = PBApp.E && PBApp.E.page; return P ? { skin: P.tplSkin, sections: P.sections.length, dirty: PBApp.E.dirty, hasSaved: !!P.tplSaved } : null; });
  log("reopenedHome", ed);
  await pg.screenshot({ path: OUT + "/screens/25-builder-reopened-home.png" });
  // تعديل بسيط يثبت أن التحرير حيّ: غيّر أول عنوان ثم احفظ مباشرة وتحقق من الملف
  const mark = "MJ-TEST-" + Date.now().toString(36);
  const ch = await pg.evaluate(mark => { let done = null; const walk = n => { if (done || !n) return; (n.widgets || []).concat(n.free || []).forEach(w => { if (!done && w.type === "heading" && w.set && typeof w.set.text === "string") { w.set.text = mark; done = w.id; } }); (n.cols || []).forEach(walk); }; PBApp.E.page.sections.forEach(walk); PBApp.E.dirty = true; PBApp.renderCanvas(); return done; }, mark);
  log("editedHeadingId", ch);
  await pg.locator("#pbx-pubb").click(); await sleep(1500);
  await pg.locator("button:visible", { hasText: "حفظ مباشر" }).first().click();
  await pg.waitForFunction(() => !(PBApp.E && PBApp.E.dirty), null, { timeout: 90000 }).catch(() => { }); await sleep(8000);
  const html = await (await fetch(STORE + "/index.html")).text();
  log("editPublished", { markInLiveHome: html.includes(mark) });
  await ctx.storageState({ path: "/tmp/mj-state.json" });
  await b.close();
  fs.writeFileSync(OUT + "/evidence-b-verify.json", JSON.stringify(R, null, 1));
})();
