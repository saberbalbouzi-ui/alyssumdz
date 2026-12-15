/* رسم التوصيل في متجر صفحة المتابعة = رسم الموقع: المنتج الذي يحدّد مصدر تسعيره (shipCo: zones/free/شركة) يُطبَّق كما في app.js
   (cartShipCo/cartShipPf/cartShipAdj). يقارن كل الولايات مع القيم المتوقعة من ship-co.json وبيانات الولايات، بلا قاعدة بيانات.
   NODE_PATH=/opt/node-tools/node_modules node scripts/test-ruqya-ship.js */
const http = require("http"), fs = require("fs"), path = require("path"); const { chromium } = require("playwright");
const root = path.join(__dirname, ".."); let fails = 0, passes = 0;
const ok = (n, c, x) => { if (!c) { fails++; console.log("✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } else { passes++; console.log("✓", n); } };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json" };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); if (u === "/t") { r.writeHead(200, { "Content-Type": "text/html" }); return r.end('<!doctype html><meta charset=utf-8><script src="/assets/js/config.js"></script><script src="/assets/js/wilayas.js"></script><script src="/ruqya-followup/ship.js"></script>'); } const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + srv.address().port;
  const br = await chromium.launch(), pg = await br.newPage(), errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto(base + "/t"); await pg.evaluate(async (b) => { await RQShip.load(b + "/"); }, base);
  const R = await pg.evaluate(() => {
    const ws = RQShip.wilayas(), out = { n: ws.length, rows: [] };
    const PR = { pack4: { co: "zones" }, pack13: { co: "zones" }, "rose-water": { co: "" }, fr1: { co: "free", fh: 0, fs: 200 }, adj1: { co: "", adj: 100 } };
    RQShip.setProducts(PR); window.__PR = PR;
    ws.forEach((w) => out.rows.push({ id: w.id, home: w.home, stop: w.stop, def: RQShip.quote(w, "", "home", 3000, []).fee, defStop: RQShip.quote(w, "", "stop", 3000, []).fee, zones: RQShip.quote(w, "", "home", 3000, ["pack4"]).fee, zonesStop: RQShip.quote(w, "", "stop", 3000, ["pack13"]).fee, mixed: RQShip.quote(w, "", "home", 3000, ["pack4", "rose-water"]).fee, same: RQShip.quote(w, "", "home", 3000, ["pack4", "pack13"]).fee, free: RQShip.quote(w, "", "home", 500, ["fr1"]).fee, freeStop: RQShip.quote(w, "", "stop", 500, ["fr1"]).fee, adj: RQShip.quote(w, "", "home", 500, ["adj1"]).fee, blocked: !!RQShip.quote(w, "", "home", 3000, []).blocked }));
    return out;
  });
  const Z = await pg.evaluate(() => { RQShip.useZones(true); return RQShip.wilayas().map((w) => ({ id: w.id, home: w.home, stop: w.stop, a: RQShip.quote(w, "", "home", 3000, []).fee, b: RQShip.quote(w, "", "home", 3000, ["rose-water"]).fee, c: RQShip.quote(w, "", "home", 3000, ["pack4", "rose-water"]).fee, d: RQShip.quote(w, "", "stop", 3000, ["fr1"]).fee, e: RQShip.quote(w, "", "home", 500, ["adj1"]).fee, blocked: !!RQShip.quote(w, "", "home", 3000, []).blocked })); });
  const Zr = Z.filter((r) => !r.blocked);
  ok("useZones: كل السلال (فارغة/منتج عادي/مختلطة/free/adj) بسعر مناطق الولاية", Zr.every((r) => r.a === r.home && r.b === r.home && r.c === r.home && r.d === r.stop && r.e === r.home), Zr.filter((r) => r.a !== r.home || r.b !== r.home || r.c !== r.home).slice(0, 3));
  const zb = Z.find((r) => r.id == 5); ok("باتنة (05) بالمناطق: المنزل 700 والمكتب 500 (كما في صفحة الهبوط)", zb.a === 700 && zb.d === 500, zb);
  const CO = JSON.parse(fs.readFileSync(path.join(root, "assets/data/ship-co.json"), "utf8")), wc = CO.companies.wecan, adjW = (CO.companies[CO.def] || {}).adj || 0;
  const rows = R.rows.filter((r) => !r.blocked);
  ok("الولايات المحمَّلة (≥ 58)", R.n >= 58, R.n);
  ok("بلا سلة: تعريفة الشركة الافتراضية (WeCan) لكل ولاية", rows.every((r) => wc.prices[r.id] ? r.def === wc.prices[r.id].home - adjW && r.defStop === wc.prices[r.id].stop - adjW : true), rows.filter((r) => wc.prices[r.id] && r.def !== wc.prices[r.id].home).slice(0, 3));
  const b = R.rows.find((r) => r.id == 5); ok("باتنة (05) بلا سلة = 850 (تعريفة WeCan، كما في اللقطة)", b.def === 850, b);
  ok("منتج zones (باقتا الرقية): الرسم = سعر المناطق للولاية لا تعريفة الشركة", rows.every((r) => r.zones === r.home && r.zonesStop === r.stop), rows.filter((r) => r.zones !== r.home).slice(0, 3));
  ok("باتنة: باقة الأربعة بالمناطق = سعر المنطقة وليس 850", b.zones === b.home && b.zones !== 850, b);
  ok("سلة مختلطة (zones + منتج عادي) ← التسعير الافتراضي كما في الموقع", rows.every((r) => r.mixed === r.def), rows.filter((r) => r.mixed !== r.def).slice(0, 3));
  ok("منتجان بمصدر zones كلاهما ← zones", rows.every((r) => r.same === r.zones));
  ok("منتج free بأسعار حرّة: المنزل 0 والمكتب 200 (سعر المنتج)", rows.every((r) => r.free === 0 && r.freeStop === 200), rows.filter((r) => r.free !== 0).slice(0, 3));
  ok("خصم المنتج (adj) يُنقَص من السعر الافتراضي", rows.every((r) => !wc.prices[r.id] || r.adj === Math.max(0, wc.prices[r.id].home - 100)), rows.filter((r) => wc.prices[r.id] && r.adj !== wc.prices[r.id].home - 100).slice(0, 3));
  ok("لا أخطاء صفحة", errs.length === 0, errs);
  await br.close(); srv.close(); console.log(`\nPASS=${passes} FAIL=${fails}`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); srv.close(); process.exit(3); });
