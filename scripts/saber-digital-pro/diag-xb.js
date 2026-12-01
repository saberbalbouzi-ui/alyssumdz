const pw = require("playwright"); const BT = process.env.SDP_BROWSER;
const B = "http://127.0.0.1:8765/lp/saber-digital-pro";
(async () => {
  const br = await pw[BT].launch(); const out = {};
  for (const [l, path] of [["en", "/"], ["fr", "/fr/"], ["ar", "/ar/"]]) {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage();
    await p.goto(B + path, { waitUntil: "networkidle" });
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 450) { window.scrollTo({ top: y, behavior: "instant" }); await new Promise(r => setTimeout(r, 40)); } window.scrollTo({ top: 0, behavior: "instant" }); }); await new Promise(r => setTimeout(r, 500));
    out[l] = await p.evaluate(() => { const cls = {}; document.querySelectorAll("main *, header *, footer *").forEach(e => { if (e.tagName === "BDI") return; const k = e.tagName + "." + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(/\s+/).filter(Boolean).sort().join("."); cls[k] = (cls[k] || 0) + 1; }); return cls; });
    await ctx.close();
  }
  const keys = new Set([...Object.keys(out.en), ...Object.keys(out.fr), ...Object.keys(out.ar)]);
  for (const k of [...keys].sort()) if (out.en[k] !== out.fr[k] || out.en[k] !== out.ar[k]) console.log("DIFF", BT, k, "en", out.en[k], "fr", out.fr[k], "ar", out.ar[k]);
  // FR 360 submit button geometry
  for (const l of ["fr", "en", "ar"]) { const ctx = await br.newContext({ viewport: { width: 360, height: 800 } }); const p = await ctx.newPage(); await p.goto(B + (l === "en" ? "/" : "/" + l + "/"), { waitUntil: "load" }); await p.evaluate(() => document.fonts.ready);
    console.log("BTN", BT, l, JSON.stringify(await p.evaluate(() => [...document.querySelectorAll(".btn")].filter(e => e.getBoundingClientRect().width > 0).map(e => [e.textContent.trim().slice(0, 24), e.scrollWidth, e.clientWidth, Math.round(e.getBoundingClientRect().width * 10) / 10]).filter(x => x[1] > x[2] - 0.5 || x[0].startsWith("Pr"))))); await ctx.close(); }
  await br.close();
})();
