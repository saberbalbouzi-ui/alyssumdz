/* شرائح حالات الطرود شفافة (لا تعبئة صلبة) في المظهرين. NODE_PATH=/opt/node-tools/node_modules node scripts/test-chip-transparent.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  for (const th of ["white", "glass"]) {
    const R = await p.evaluate(async th => {
      document.documentElement.classList.remove("white", "glass"); document.documentElement.classList.add(th); const h = document.createElement("div"); h.id = "cop-card"; document.body.appendChild(h);
      AdminCoP.draw(h, { chips: true, key: "wecan_test", title: "x", rows: ["Livré", "Sorti en livraison", "Retourné au vendeur", "Tentative échouée", "Pré-expédié"].map((s, i) => ({ tracking: "T" + i, status: s })), order: [] });
      const out = [...h.querySelectorAll(".cop-chip")].filter(c => c.dataset.copSt).map(c => { const cs = getComputedStyle(c), m = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor), a = m ? (m[1].split(",").length > 3 ? parseFloat(m[1].split(",")[3]) : 1) : 0; return { s: c.dataset.copSt, a }; });
      h.remove(); return out; }, th);
    t(th + ": كل الشرائح بخلفية شفافة (ألفا ≤ .3)", R.length >= 4 && R.every(x => x.a <= 0.3), R);
  }
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
