const { chromium } = require("playwright");
const path = require("path");
const OUT = path.resolve(__dirname, "..");
const STORE = process.env.EV_STORE || "http://127.0.0.1:8795";
const PW = process.env.EV_PW || "";
const CODE = process.env.EV_CODE || "";
async function open(opts = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: opts.vp || { width: 1280, height: 860 }, deviceScaleFactor: opts.dsf || 1, userAgent: opts.mobile ? "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36" : "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36", isMobile: !!opts.mobile, hasTouch: !!opts.mobile, storageState: opts.state });
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, "webdriver", { get: () => false }); } catch (e) {} });
  const external = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { external.push(r.request().method() + " " + r.request().url().slice(0, 110)); r.abort(); });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", e => errs.push("pageerror: " + e.message.slice(0, 160)));
  pg.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 160)); });
  return { b, ctx, pg, external, errs };
}
module.exports = { open, OUT, STORE, PW, CODE };
