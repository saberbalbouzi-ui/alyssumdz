/* تنبيه «بلا طرد عند الشركة» في تجهيز الطلبات: لا إنذار كاذب لطلب شركته غير ياليدين أو أقدم من قائمة الطرود المحمَّلة. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ serviceWorkers: "block" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6000);
  const r = await p.evaluate(() => {
    const now = Date.now(), d = k => new Date(now - k * 864e5).toISOString(), mk = (id, co, trk, k) => ({ id, date: d(k), name: "x", phone: "0550000000", wilaya: "Alger", commune: "x", items: "a", total: 1, status: "confirmee", note: co ? "🚚" + co + ":" + trk : "" });
    Admin.orders = [mk("W1", "wecan", "WS-1", 1), mk("Y1", "yalidine", "yal-1", 1), mk("Y2", "yalidine", "yal-2", 1), mk("YO", "yalidine", "yal-old", 30), mk("N1", "", "", 1)];
    AdminYd.S.rows = Array.from({ length: 25 }, (_, i) => ({ tracking: "yal-x" + i, date: d(6 + (i % 3)) })); AdminYd.S.raw = null; AdminYd.S.partial = false;
    return { wecan: AdminPack.noParcel({ id: "W1", tracking: "WS-1" }), ydRecent: AdminPack.noParcel({ id: "Y1", tracking: "yal-1" }), ydOld: AdminPack.noParcel({ id: "YO", tracking: "yal-old" }), none: AdminPack.noParcel({ id: "N1", tracking: "" }), found: AdminPack.noParcel({ id: "Y2", tracking: "yal-x3" }) };
  });
  t("طلب WeCan لا يُقارَن بقائمة ياليدين", r.wecan === "", r);
  t("طلب ياليدين حديث غير موجود في القائمة ينبَّه", /غير موجود/.test(r.ydRecent), r);
  t("طلب ياليدين أقدم من أقدم طرد محمَّل لا ينبَّه (القائمة جزئية)", r.ydOld === "", r);
  t("طلب بلا تتبع ينبَّه «لم يُرسل»", /لم يُرسل/.test(r.none) && r.found === "", r);
  await b.close(); process.exit(bad ? 1 : 0);
})();
