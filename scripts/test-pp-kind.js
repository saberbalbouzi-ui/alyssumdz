/* منشئ الصفحات: خيار «صفحة هبوط ويب» أو «صفحة هبوط صورة ثم أقسام». NODE_PATH=/opt/node-tools/node_modules node scripts/test-pp-kind.js */
const { chromium } = require("playwright"); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : "  " + JSON.stringify(x))); if (!ok) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 420, height: 900 } }); const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis|fonts\.gstatic/, r => r.abort()); await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const w = m => new Promise(r => setTimeout(r, m)), o = {}; document.getElementById("app").classList.remove("hidden");
    PagePilot.open(); await w(300); o.kind = !!document.getElementById("pp-kind"); o.stillWeb = !!document.getElementById("pp-prod") && !!document.querySelector('[data-pp="go"],[data-pp="gen"],[data-pp="build"]') || !!document.getElementById("pp-name");
    o.txt = document.getElementById("pp-kind").textContent;
    document.querySelector('#pp-kind [data-pp="imgpage"]').click(); await w(600);
    o.closed = !document.getElementById("pp-bg"); o.gen = !document.getElementById("tab-pbgen").classList.contains("hidden");
    return o;
  });
  t("خياران ظاهران في منشئ الصفحات", R.kind && /صفحة هبوط ويب/.test(R.txt) && /صفحة هبوط صورة/.test(R.txt), R);
  t("نموذج منشئ الصفحات الحالي كما هو", R.stillWeb, R.stillWeb);
  t("اختيار «صورة ثم أقسام» يغلق النافذة ويفتح أداة صفحة الهبوط بالصورة", R.closed && R.gen, [R.closed, R.gen]);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAILED " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
