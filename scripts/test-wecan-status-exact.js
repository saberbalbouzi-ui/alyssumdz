/* حالات WeCan في اللوحة = حالات الشركة نفسها: المفردات مفتوحة (آخر حدث حالة بنصّ الشركة)، و«failed» العام يُحسم من السجلّ الزمني، ومحاولات الاتصال لا تُعدّ. NODE_PATH=/opt/node-tools/node_modules node scripts/test-wecan-status-exact.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; const A = Admin, W = A.allDeliveryCompanies().wecan, o = {};
    const ev = (s, ts, type) => ({ status: s, timestamp: ts, type }), tlj = tl => ({ data: { attributes: { timeline: tl } } });
    o.u = {
      attempt: W.parseTimeline(tlj([ev("order_created", "2026-11-20T10:00:00+01:00"), ev("out-for-delivery", "2026-11-21T09:00:00+01:00"), ev("Tentative échouée", "2026-11-21T15:00:00+01:00", "delivery_attempt")])),
      call: W.parseTimeline(tlj([ev("at-hub", "2026-11-21T09:00:00+01:00"), ev("Appel téléphonique", "2026-11-21T10:00:00+01:00", "delivery_attempt")])),
      unknown: W.parseTimeline(tlj([ev("at-hub", "2026-11-21T09:00:00+01:00"), ev("client-absent", "2026-11-21T10:00:00+01:00")])),
      created: W.parseTimeline(tlj([ev("order_created", "2026-11-21T09:00:00+01:00")])),
      waiting: W.parseTimeline(tlj([ev("out-for-delivery", "2026-11-21T09:00:00+01:00"), ev("En attente du client", "2026-11-21T11:00:00+01:00")]))
    };
    A.deliveryCfg = Object.assign({}, A.deliveryCfg, { wecan: { enabled: true, apiKey: "k", apiSecret: "s" } });
    const mk = (id, trk) => ({ id, date: new Date().toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "x ×1 = 1 DA", total: 1000, status: "expediee", note: "🚚wecan:" + trk });
    A.orders = [mk("F1", "TFAIL"), mk("F2", "TUNK"), mk("F3", "TCALL")];
    const TL = { TFAIL: [ev("out-for-delivery", "2026-11-21T09:00:00+01:00"), ev("Tentative échouée", "2026-11-21T15:00:00+01:00", "delivery_attempt")], TUNK: [ev("at-hub", "2026-11-21T09:00:00+01:00"), ev("client-absent", "2026-11-21T10:00:00+01:00")], TCALL: [ev("at-hub", "2026-11-21T09:00:00+01:00"), ev("Appel téléphonique", "2026-11-21T10:00:00+01:00", "delivery_attempt")] };
    A.courierFetch = async req => { const u = String(req.url);
      if (/\/orders\/track\//.test(u)) { const k = decodeURIComponent(u.split("/orders/track/")[1] || ""); return { ok: true, status: 200, text: JSON.stringify(tlj(TL[k] || [])) }; }
      if (/\/orders\?/.test(u)) return { ok: true, status: 200, text: JSON.stringify({ data: [] }) };
      const trk = (u.match(/parcels\/([^/?]+)/) || [])[1] || ""; return { ok: true, status: 200, text: JSON.stringify([{ tracking: trk, last_status: trk === "TFAIL" ? "failed" : "Expédié" }]) }; };
    await A.syncShipping({ silent: true }); await new Promise(r => setTimeout(r, 600));
    o.raw = { F1: (A.shipRaw.F1 || {}).raw, F2: (A.shipRaw.F2 || {}).raw, F3: (A.shipRaw.F3 || {}).raw }; o.st = { F1: A.orders[0].status };
    return o; });
  t("«Tentative échouée» (حتى لو من نوع delivery_attempt) تُعدّ حالة الشركة", R.u.attempt === "Tentative échouée", R.u);
  t("محاولة الاتصال لا تُعدّ ويبقى آخر حدث حالة (Centre)", R.u.call === "Centre", R.u);
  t("اسم حالة جديد من الشركة يظهر بنصّه لا يُتجاهل", R.u.unknown === "Client absent", R.u);
  t("إنشاء الطلب ليس حالة", R.u.created === "", R.u);
  t("«En attente du client» من السجلّ", R.u.waiting === "En attente du client", R.u);
  t("المزامنة: «failed» العام يُحسم من السجلّ ← «Tentative échouée» لا «Échec de livraison»", /Tentative/i.test(R.raw.F1 || "") && R.st.F1 !== "echec", R);
  t("المزامنة: حالة جديدة غير معروفة تظهر كما سمّتها الشركة", R.raw.F2 === "Client absent", R);
  t("المزامنة: محاولة الاتصال لا تطمس الحالة (Centre)", R.raw.F3 === "Centre", R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
