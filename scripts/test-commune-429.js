/* 429 من شركة التوصيل عند جلب البلديات: إعادة محاولة، وإن استمر لا يُمنع الإرسال */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 900 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, out = {}; const co = A.allDeliveryCompanies().wecan; const cfg = { apiKey: "k", apiSecret: "s" };
    const orig = A.courierFetch; let n = 0;
    A.courierFetch = async () => { n++; return n === 1 ? { ok: false, status: 429, text: "" } : { ok: true, status: 200, text: JSON.stringify({ data: [{ name: "Béchar" }], next: null }) }; };
    A._communesCache = {}; A._communesNeg = {}; A._communesFlight = {}; try { localStorage.clear(); } catch (e) { }
    try { await A.companyCommunes(co, cfg, 8); out.retryCalls = n; } catch (e) { out.retryErr = String(e.message); }
    A.courierFetch = async () => ({ ok: false, status: 429, text: "" });
    A._communesCache = {}; A._communesNeg = {}; A._communesFlight = {}; A.wCo = () => ({ id: 8 }); const origCC = A.companyCommunes;
    A.companyCommunes = async () => { const e = new Error("x"); e.status = 429; throw e; };
    out.fallback = await A.resolveCommune(co, cfg, { id: "o1", wilaya: "Béchar", commune: "Béchar" });
    A.companyCommunes = async () => { const e = new Error("x"); e.status = 500; throw e; };
    try { await A.resolveCommune(co, cfg, { id: "o1", wilaya: "Béchar", commune: "Béchar" }); out.other = "no-throw"; } catch (e) { out.other = "throws"; }
    A.companyCommunes = origCC; A._communesCache = {}; A._communesNeg = {}; A._communesFlight = {}; try { localStorage.clear(); } catch (e) { }
    let m = 0; A.courierFetch = async () => { m++; return { ok: true, status: 200, text: JSON.stringify({ data: [{ name: "Béchar" }], next: null }) }; };
    await A.companyCommunes(co, cfg, 8); await A.companyCommunes(co, cfg, 8); A._communesCache = {}; A._communesFlight = {}; await A.companyCommunes(co, cfg, 8); out.once = m;
    A._communesCache = {}; A._communesNeg = {}; A._communesFlight = {}; try { localStorage.clear(); } catch (e) { } n = 0; A.courierFetch = async () => { n++; return { ok: false, status: 429, text: "" }; }; const t0 = Date.now();
    A._wait = 0; const sT = window.setTimeout; window.setTimeout = (f, d) => sT(f, 0);
    try { await A.companyCommunes(co, cfg, 9); } catch (e) { } const n1 = n; try { await A.companyCommunes(co, cfg, 9); } catch (e) { } out.negOnce = n1 === n; window.setTimeout = sT;
    A.courierFetch = orig; A.companyCommunes = origCC;
    return out; } catch (e) { return { fatal: String(e) }; } });
  t("429 مرة واحدة: يُعاد الطلب فينجح (طلبان)", R.retryCalls === 2 && !R.retryErr, R);
  t("429 مستمر: الإرسال لا يُمنع ويُرسل اسم البلدية كما هو", R.fallback && R.fallback.ok === true && R.fallback.name === "Béchar", R);
  t("خطأ آخر (500) يبقى خطأ", R.other === "throws", R);
  t("القائمة تُجلب مرة واحدة (تُحفظ ولا تُعاد)، والفشل 429 لا يُعاد قبل 20 دقيقة", R.once === 1 && R.negOnce === true, R);
  t("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
