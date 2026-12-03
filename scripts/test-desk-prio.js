/* قائمة «مكاتب Stop Desk المعروضة للزبون»: كل المكاتب / ZR Express (Hub) / WeCan Service (بدون ZR) — في إعدادات الشركة وفي نموذج الطلب. NODE_PATH=/opt/node-tools/node_modules node scripts/test-desk-prio.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const route = p => p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  { const p = await b.newPage(), errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160))); await route(p);
    await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
    await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
    const R = await p.evaluate(() => { const f = document.getElementById("dlv-dprio"); return { tag: f && f.tagName, opts: f ? [...f.options].map(o => o.value) : [] }; });
    t("الحقل قائمة منسدلة بثلاثة خيارات (كل المكاتب / ZR / WeCan)", R.tag === "SELECT" && JSON.stringify(R.opts) === JSON.stringify(["", "Hub, ZR", "!Hub"]), R);
    t("لوحة الإدارة بلا أخطاء JS", errs.length === 0, errs); await p.close(); }
  for (const [dp, want] of [["", "all"], ["Hub, ZR", "hub"], ["!Hub", "nohub"]]) {
    const p = await b.newPage({ viewport: { width: 390, height: 800 } }); await route(p);
    await p.route(/ship-co\.json/, async r => { const j = await (await r.fetch()).json(); j.dp = dp; j.dk = ""; r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(j) }); });
    await p.goto("http://localhost:8765/p/anti-acne/", { waitUntil: "load" }); await p.waitForTimeout(3000);
    const w = await p.evaluate(() => { const W = WILAYAS.find(x => (x.desks || []).some(d => /hub/i.test(d.name)) && (x.desks || []).some(d => !/hub/i.test(d.name))); return W ? { id: W.id, com: W.desks.filter(d => /hub/i.test(d.name))[0].commune, nh: W.desks.filter(d => !/hub/i.test(d.name) && d.commune === W.desks.filter(d => /hub/i.test(d.name))[0].commune).length } : null; });
    await p.selectOption("#wilaya", String(w.id), { force: true }); await p.waitForTimeout(500); await p.selectOption("#commune", w.com, { force: true }); await p.waitForTimeout(500);
    await p.evaluate(() => { const r = document.querySelector('input[name="dtype"][value="stop"]'); if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); } }); await p.waitForTimeout(500);
    const o = await p.evaluate(() => [...document.getElementById("desk").options].slice(1).map(x => x.textContent));
    const hub = o.filter(x => /hub/i.test(x)).length, non = o.length - hub;
    t("نموذج الطلب (" + (dp || "كل المكاتب") + "): " + o.length + " مكتب", want === "all" ? o.length >= 1 : want === "hub" ? hub >= 1 && non === 0 : (non === 0 ? w.nh === 0 : hub === 0), { o, w });
    await p.close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
