/* اختبار: المزامنة التلقائية تحدّث طرود الشركة الافتراضية وكل شركة لها طلبات جارية، ولا تسأل شركة بلا طلبات: node scripts/test-sync-companies.js */
const { chromium } = require("playwright");
let bad = 0; const ok = (n, c, x) => { if (!c) { bad++; console.log("✗", n, x === undefined ? "" : JSON.stringify(x)); } else console.log("✓", n); };
(async () => {
  const b = await chromium.launch(), pg = await b.newPage();
  pg.on("pageerror", e => console.log("PAGEERR", e.message.slice(0, 120)));
  await pg.goto("http://localhost:8765/admin.html"); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(async () => {
    const a = Admin, asked = [];
    a.key = "k"; API.updateOrder = () => {}; API.updateOrderFields = async () => true;
    a.deliveryCfg = { yalidine: { enabled: true, isDefault: true, apiId: "1", apiToken: "2" }, noest: { enabled: false, apiId: "1", apiToken: "2" }, dhd: { enabled: true, apiId: "1", apiToken: "2" } };
    a.enabledCompanyKeys = () => ["yalidine", "dhd"]; a.coPaused = () => false;
    a.courierFetch = async q => { asked.push(q.url.split("/")[2] + (q.url.match(/tracking=([^&]+)/) || q.url.match(/\/(?:parcels|colis)\/([^/?]+)/) || [])[1]); return { ok: true, status: 200, text: JSON.stringify({ data: [{ tracking: "x", last_status: "En préparation" }] }) }; };
    const mk = (id, co, tr, st) => ({ id, status: st || "expediee", date: new Date().toISOString(), note: "🚚" + co + ":" + tr, phone: "0550", name: "n", items: "[]" });
    a.orders = [mk("O1", "yalidine", "YAL111"), mk("O2", "noest", "NOE222"), mk("O3", "dhd", "DHD333", "livree")];
    a._shipSync = null; a._lastShipSync = 0;
    await a.syncShipping({ silent: true, auto: true, now: true });
    return { asked, noestCalled: asked.some(x => /NOE222/.test(x) || /noest/i.test(x)) };
  });
  ok("الافتراضية (ياليدين) فُحصت", r.asked.some(x => /YAL111/.test(x)), r.asked);
  ok("شركة غير افتراضية لها طلب جارٍ (Noest) فُحصت", r.noestCalled, r.asked);
  ok("طلب مسلَّم لشركة غير افتراضية (DHD) لم يُفحص تلقائياً", !r.asked.some(x => /DHD333/.test(x)), r.asked);
  await b.close(); console.log(bad ? "FAIL " + bad : "OK sync-companies"); process.exit(bad ? 1 : 0);
})();
