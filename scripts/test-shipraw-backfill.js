/* رفع حالات الشركة المحفوظة محلياً إلى سجلّ الطلب (backfillShipRaw). NODE_PATH=/opt/node-tools/node_modules node scripts/test-shipraw-backfill.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage(), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(() => { try {
    const A = Admin, calls = []; API.updateOrderFields = (k, id, f) => { calls.push([id, f.ship_raw]); };
    A._shipPushed = {}; A.trackingOf = o => o.trk ? { company: "wecan", tracking: o.trk } : null;
    A.orders = [{ id: "a", status: "expediee", trk: "T1" }, { id: "b", status: "livree", trk: "T2" }, { id: "c", status: "expediee" }, { id: "d", status: "expediee", trk: "T4" }];
    A.shipRaw = { a: { raw: "Centre" }, b: { raw: "Livré" }, c: { raw: "Centre" }, d: { raw: "رُبط يدوياً" } };
    A.backfillShipRaw(); A.backfillShipRaw(); return calls; } catch (e) { return { fatal: String(e) }; } });
  t("يرفع الجارية ذات الترقيم فقط ومرة واحدة (a)", Array.isArray(R) && R.length === 1 && R[0][0] === "a" && R[0][1] === "Centre", R);
  t("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
