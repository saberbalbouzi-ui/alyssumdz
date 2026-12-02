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
    // جدول الطرود: القائمة العامة تقول delivered/returned لكن «Expéditions» تعرض غير ذلك ← سجلّ كل الطرود هو المرجع، بميزانية 70 لكل جلب
    localStorage.removeItem("alyssum_tl_cache"); const calls = []; const GEN = i => (i % 3 === 0 ? "delivered" : i % 3 === 1 ? "returned" : "Sorti en livraison"), LAB = i => (i % 5 === 0 ? "Tentative échouée" : i % 5 === 1 ? "Retourné au centre" : i % 5 === 2 ? "En attente du client" : i % 5 === 3 ? "Livré" : "Retourné au vendeur");
    A.courierFetch = async req => { const u = String(req.url);
      if (/\/orders\/track\//.test(u)) { const k = decodeURIComponent(u.split("/orders/track/")[1] || ""); calls.push(k); const i = Number(k.slice(1)); return { ok: true, status: 200, text: JSON.stringify(tlj([ev("order_created", "2026-11-20T10:00:00+01:00"), ev(LAB(i), "2026-11-21T10:00:00+01:00"), ev("Paiement effectué", "2026-11-25T10:00:00+01:00")])) }; }
      if (/\/parcels\?/.test(u)) { const arr = Array.from({ length: 100 }, (_, i) => ({ tracking: "X" + i, last_status: GEN(i), date_expedition: "2026-11-20", order_id: "R" + i, price: 1000 + i })); return { ok: true, status: 200, text: JSON.stringify({ data: arr, has_more: false }) }; }
      return { ok: true, status: 200, text: "[]" }; };
    A.orders = []; const r1 = await A.companyListRows("wecan"); const n1 = calls.length; o.t1 = { n1, fine: r1.filter(x => x.fine).length, lab0: r1[0].status, lab1: r1[1].status, pay: r1.some(x => /paiement/i.test(x.status)) };
    const r2 = await A.companyListRows("wecan"); o.t2 = { n2: calls.length - n1, fine: r2.filter(x => x.fine).length, sameAsLab: r2.every((x, i) => x.status === LAB(i)) };
    const r3 = await A.companyListRows("wecan"); o.t3 = { n3: calls.length - n1 - o.t2.n2 };
    return o; });
  t("«Tentative échouée» (حتى لو من نوع delivery_attempt) تُعدّ حالة الشركة", R.u.attempt === "Tentative échouée", R.u);
  t("محاولة الاتصال لا تُعدّ ويبقى آخر حدث حالة (Centre)", R.u.call === "Centre", R.u);
  t("اسم حالة جديد من الشركة يظهر بنصّه لا يُتجاهل", R.u.unknown === "Client absent", R.u);
  t("إنشاء الطلب ليس حالة", R.u.created === "", R.u);
  t("«En attente du client» من السجلّ", R.u.waiting === "En attente du client", R.u);
  t("المزامنة: «failed» العام يُحسم من السجلّ ← «Tentative échouée» لا «Échec de livraison»", /Tentative/i.test(R.raw.F1 || "") && R.st.F1 !== "echec", R);
  t("المزامنة: حالة جديدة غير معروفة تظهر كما سمّتها الشركة", R.raw.F2 === "Client absent", R);
  t("المزامنة: محاولة الاتصال لا تطمس الحالة (Centre)", R.raw.F3 === "Centre", R);
  t("جدول الطرود: سجلّ كل الطرود (لا 25 فقط) بميزانية 70 لكل جلب، والحالة = آخر حدث («Paiement» ليس حالة)", R.t1.n1 === 70 && R.t1.fine === 70 && !R.t1.pay && R.t1.lab0 === "Tentative échouée", R.t1);
  t("الجلب الثاني يُكمل الباقي ويطابق حالات الشركة لكل الـ100", R.t2.n2 === 30 && R.t2.fine === 100 && R.t2.sameAsLab, R.t2);
  t("الجلب الثالث من المخبأ بلا طلبات", R.t3.n3 === 0, R.t3);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
