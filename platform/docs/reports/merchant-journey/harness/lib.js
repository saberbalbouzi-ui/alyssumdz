const { chromium } = require("playwright");
const OUT = "/home/user/alyssumdz/.claude/worktrees/agent-a26c94f202e244703/platform/docs/reports/merchant-journey";
const STORE = "http://127.0.0.1:8791";
const PW = process.env.MJ_PW || "CHANGE-ME-test-password";
const CODE = process.env.MJ_CODE || "XXXX-XXXX-XXXX-XXXX";
async function open(opts = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: opts.vp || { width: 1280, height: 860 }, deviceScaleFactor: 1, storageState: opts.state });
  const external = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { external.push(r.request().method() + " " + r.request().url().slice(0, 110)); r.abort(); });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", e => errs.push("pageerror: " + e.message.slice(0, 160)));
  pg.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 160)); });
  return { b, ctx, pg, external, errs };
}
module.exports = { open, OUT, STORE, PW, CODE };
