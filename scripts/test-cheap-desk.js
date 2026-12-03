/* الأرخص فقط للزبون: حين يُفعَّل «اعتماد الأرخص بين الناقلين» تُنشر ship-co.json حقل cd (الناقل الأرخص مكتباً لكل ولاية) ويعرض المتجر مكاتبه وحدها دون كلمة «الأرخص». NODE_PATH=/opt/node-tools/node_modules node scripts/test-cheap-desk.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const route = p => p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  // 1) لوحة الإدارة: النشر
  { const p = await b.newPage(), errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160))); await route(p);
    await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
    await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
    const R = await p.evaluate(() => { const A = Admin; A.activeCompanyKey = () => "wecan"; A.enabledCompanyKeys = () => ["wecan"]; A.deliveryCfg = Object.assign({}, A.deliveryCfg, { wecan: { enabled: true, apiKey: "k", apiSecret: "s", optionsToStore: "1", optionsFix: "30=ZR:900/650, WeCanServices:900/750, EasyAndSpeed:850/600; 16=ZR:700/500" } }); const on = A.shipCoData(); A.deliveryCfg.wecan.optionsToStore = ""; const off = A.shipCoData(); return { on: on.cd, off: off.cd }; });
    t("«اعتماد الأرخص» مفعَّل: يُنشر لكل ولاية الناقل الأرخص مكتباً (30 ← easyandspeed، 16 ← zr)", R.on && R.on["30"] === "easyandspeed" && R.on["16"] === "zr", R);
    t("غير مفعَّل (فارغ): لا حقل cd (لا يتغيّر المتجر)", R.off === undefined, R);
    t("لوحة الإدارة بلا أخطاء JS", errs.length === 0, errs); await p.close(); }
  // 2) المتجر: ترشيح المكاتب
  { const p = await b.newPage(), errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160))); await route(p);
    await p.goto("http://localhost:8765/index.html", { waitUntil: "load" }); await p.waitForTimeout(2500);
    const R = await p.evaluate(() => { const L = [{ name: "Agence A [ZR]" }, { name: "Agence B [EasyAndSpeed]" }, { name: "Agence C [EasyAndSpeed]" }, { name: "Agence D [WeCanServices]" }], w = { id: 30 }; const r = {}; __SHIPDP = []; __SHIPCD = { "30": "easyandspeed" }; r.cheap = cheapDesks(L, w).map(d => d.name); __SHIPCD = { "30": "nonexistent" }; r.noMatch = cheapDesks(L, w).length; __SHIPCD = { "30": "zr" }; __SHIPDP = ["wecanservices"]; r.manual = cheapDesks(L, w).length; __SHIPDP = []; __SHIPCD = {}; r.none = cheapDesks(L, w).length; return r; });
    t("المتجر: يُعرض للزبون مكاتب الناقل الأرخص وحدها", JSON.stringify(R.cheap) === JSON.stringify(["Agence B [EasyAndSpeed]", "Agence C [EasyAndSpeed]"]), R);
    t("لا مكتب بهذا الناقل ← كل المكاتب؛ أولوية المدير اليدوية (dp) تسبق؛ بلا cd ← كل المكاتب", R.noMatch === 4 && R.manual === 4 && R.none === 4, R);
    t("المتجر بلا أخطاء JS", errs.length === 0, errs); await p.close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
