const { open, OUT, STORE } = require("./lib");
const fs = require("fs");
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1500)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { b, ctx, pg, errs } = await open({ state: "/tmp/ev-state.json", vp: { width: 1280, height: 900 }, dsf: 1 });
  await ctx.addInitScript(() => {
    window.__queue = []; window.__spoken = [];
    class F { constructor() { window.__rec = this; } start() { setTimeout(() => this.onstart && this.onstart(), 5); } abort() { } stop() { } }
    window.SpeechRecognition = F; window.webkitSpeechRecognition = F;
    Object.defineProperty(window, "speechSynthesis", { value: { speak(u) { window.__spoken.push(u.text); }, cancel() { }, getVoices() { return []; } }, configurable: true }); window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  });
  pg.on("dialog", d => { log("dialog", d.message().slice(0, 200)); d.accept(); });
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminVoice !== "undefined" && typeof PBApp !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(800); } catch (e) {}
  log("hand", await pg.evaluate(() => typeof AdminHand !== "undefined" ? AdminHand.enabled() : "noHand"));
  const out = () => pg.evaluate(() => (document.getElementById("av-out")?.textContent || "") + " || " + (document.getElementById("ah-m")?.textContent || ""));
  const say = async t => { await pg.waitForFunction(() => !AdminVoice.busy() && AdminVoice.quiet(), null, { timeout: 20000 }); await pg.evaluate(t => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true, length: 1 })] }), t); await sleep(600); await pg.waitForFunction(() => !AdminVoice.busy(), null, { timeout: 30000 }).catch(() => {}); await sleep(300); };
  await pg.evaluate(() => { window.confirm = () => true; localStorage.setItem("alyssum_voice_enrolled","1"); localStorage.setItem("store_voice_enrolled","1"); AdminVoice.toggleMic(); }); await sleep(1500);
  log("rec", await pg.evaluate(() => typeof window.__rec));
  log("prods", await pg.evaluate(() => (Admin.products||[]).map(p=>[p.slug,p.title,p.active])));
  await say("hi mystore انشئ صفحة هبوط لمنتج تجريبي"); log("out1", (await out()).slice(0, 300));
  await say("تجريبي"); log("outP", (await out()).slice(0, 200)); await say("نموذج الطلب"); log("outE", (await out()).slice(0, 200)); await say("نعم"); log("out2", (await out()).slice(0, 300));
  log("out3", (await out()).slice(0, 300));
  await pg.evaluate(() => [...document.querySelectorAll("#av-bt button, .ah-panel button")].find(b => b.textContent === "نعم")?.click());
  await pg.waitForFunction(() => document.querySelector("#pb-app.on"), null, { timeout: 30000 }).catch(() => {});
  await pg.waitForFunction(() => !AdminVoice.busy(), null, { timeout: 90000 }).catch(() => {}); await sleep(1500);
  log("lp", await pg.evaluate(() => { const j = PBApp.pageJson(), c = t => (j.match(new RegExp('"type":"' + t + '"', "g")) || []).length; return { open: !!document.querySelector("#pb-app.on"), prod: PBApp.E.page.product, slug: PBApp.E.page.slug, form: c("orderorig"), img: c("image"), hd: c("heading") }; }));
  
  await pg.screenshot({ path: OUT + "/shots/40-landing-hand-builder.png" });
  const pubBefore = await pg.evaluate(() => { try { return PBApp.E.page.slug; } catch (e) { return null; } });
  await pg.evaluate(() => { window.confirm = () => true; PBApp.publish(); }); await sleep(7000);
  log("afterPublish", await pg.evaluate(() => ({ toast: [...document.querySelectorAll("#toast,.toast")].map(e => e.innerText).join("|").slice(0, 200), slug: (PBApp.E.page || {}).slug, list: (typeof PBAdmin !== "undefined" && PBAdmin.list || []).map(x => x.slug + ":" + (x.published ?? x.status ?? "")).slice(0, 8), mr: PBApp.E.mr })));
  const urls = ["/demo-lp/", "/p/demo-lp/", "/p/demo-lp/index.html"]; const probe = {};
  for (const u of urls) { try { const r = await pg.evaluate(async u => { const r = await fetch(u, { cache: "no-store" }); const t = await r.text(); return [r.status, t.length, /order-form|orderorig|data-orderform|btn-total/.test(t)]; }, u); probe[u] = r; } catch (e) { probe[u] = String(e).slice(0, 80); } }
  log("probe", probe);
  log("productRoute", await pg.evaluate(async () => { try { const r = await fetch("p/demo/", { cache: "no-store" }); const t = await r.text(); return [r.status, t.length, /demo-lp/.test(t), t.slice(0, 160).replace(/\s+/g, " ")]; } catch (e) { return String(e); } }));
  log("errs", errs.slice(0, 5));
  fs.writeFileSync(OUT + "/evidence-landing-hand.json", JSON.stringify(R, null, 1));
  await b.close();
})();
