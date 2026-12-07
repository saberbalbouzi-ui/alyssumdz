/* إعادة تفعيل حملة معطَّلة تبدأ من اليوم (لا تُحتسب فترة التعطيل) والفترة الفعّالة السابقة تُؤرشف. NODE_PATH=/opt/node-tools/node_modules node scripts/test-ad-reactivate.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 900 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, out = {}; window.toast = () => { }; const saved = {}; Priv.set = async (k, v) => { saved[k] = JSON.parse(JSON.stringify(v)); };
    A.renderFinance = () => { }; A.renderAds = () => { }; A.products = [{ slug: "pk", title: "الباقة", price: 2000, active: true }];
    let day = "2026-11-10"; A.isoDay = () => day;
    A.fin = A.fin || {}; A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-10-28", name: "الباقة العلاجية" } };
    // 1) تعطيل ثم تفعيل بعد أيام (من الرئيسية)
    await A.toggleAdSlug("pk"); out.off = A.fin.ads.pk.off === true && A.fin.ads.pk.offAt === "2026-11-10";
    day = "2026-11-20"; await A.toggleAdSlug("pk"); const c = A.fin.ads.pk, h = A.fin.adh[0];
    out.on = { off: c.off, offAt: c.offAt, from: c.from, to: c.to, a: c.a, daily: c.daily }; out.hist = h && { from: h.from, to: h.to, a: h.cfg.a, daily: h.cfg.daily, slug: h.slug };
    const camps = A.adAllCamps(); out.cur = camps.find(x => x.cur); out.curF = out.cur && new Date(out.cur.win.f).toISOString().slice(0, 10);
    // 2) تعطيل وتفعيل في اليوم نفسه
    A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-10-28" } }; day = "2026-11-10"; await A.toggleAdSlug("pk"); await A.toggleAdSlug("pk");
    out.same = { from: A.fin.ads.pk.from, off: A.fin.ads.pk.off, hist: A.fin.adh.length };
    // 3) حملة معطَّلة قديمة بلا تاريخ تعطيل
    A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-10-28", off: true } }; day = "2026-11-20"; await A.toggleAdSlug("pk");
    out.legacy = { from: A.fin.ads.pk.from, off: A.fin.ads.pk.off, hist: A.fin.adh.length };
    // 4) مبلغ كلي (غير يومي): الجديدة تبدأ بمبلغ فارغ والقديم يُؤرشف بمبلغه
    A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 8000, n: 20, m: 1, from: "2026-10-28" } }; day = "2026-11-10"; await A.toggleAdSlug("pk"); day = "2026-11-20"; await A.toggleAdSlug("pk");
    out.total = { a: A.fin.ads.pk.a, n: A.fin.ads.pk.n, from: A.fin.ads.pk.from, hist: A.fin.adh[0] && A.fin.adh[0].cfg.a };
    // 5) من صفحة الحملات (toggleAdRow)
    A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-10-28" } }; A._adSig = null; A.adRowsInit(); day = "2026-11-10"; await A.toggleAdRow(0);
    out.rowOff = A._adRows[0].cfg.off === true && A.fin.ads.pk.offAt === "2026-11-10"; A._adSig = null; A.adRowsInit(); day = "2026-11-20"; await A.toggleAdRow(0);
    out.row = { from: A.fin.ads.pk.from, off: A.fin.ads.pk.off, offAt: A.fin.ads.pk.offAt, hist: A.fin.adh.length, histTo: A.fin.adh[0] && A.fin.adh[0].to };
    // 6) معطَّلة بتاريخ تعطيل: فترتها الفعّالة (من ← offAt) تبقى محتسبة كفترة منتهية، وبلا تاريخ تعطيل تبقى صفراً
    A.fin.adh = []; A.fin.ads = { pk: { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-10-28", off: true, offAt: "2026-12-04" }, "pk#2": { method: "spend", a: 3120, n: 0, m: 1, daily: true, from: "2026-11-15", off: true } };
    const L6 = A.adAllCamps(), pre = L6.find(x => x.id === "pk#pre"); out.pre = { has: !!pre, cur: pre && pre.cur, off: pre && pre.cfg.off, to: pre && pre.cfg.to, noPre2: !L6.some(x => x.id === "pk#2#pre"), effPre: A.adCampsEff().some(x => x.id === "pk#pre") };
    return out; } catch (e) { return { fatal: String(e) }; } });
  t("التعطيل يسجّل تاريخه offAt", R.off === true, R);
  t("إعادة التفعيل: تبدأ من اليوم (2026-11-20) بلا to ولا off", R.on && R.on.from === "2026-11-20" && !R.on.off && !R.on.offAt && !R.on.to && R.on.a === 3120 && R.on.daily === true, R.on);
  t("الفترة الفعّالة السابقة 10-28 ← 11-10 تُؤرشف بمبلغها اليومي", R.hist && R.hist.from === "2026-10-28" && R.hist.to === "2026-11-10" && R.hist.a === 3120 && R.hist.daily === true && R.hist.slug === "pk", R.hist);
  t("نافذة الحملة الحالية تبدأ من يوم التفعيل لا من البداية القديمة", R.curF === "2026-11-20", R.curF);
  t("تعطيل وتفعيل في اليوم نفسه: لا تغيير في البداية ولا أرشفة", R.same && R.same.from === "2026-10-28" && !R.same.off && R.same.hist === 0, R.same);
  t("حملة معطَّلة سابقاً بلا تاريخ تعطيل: تبدأ من اليوم بلا أرشفة", R.legacy && R.legacy.from === "2026-11-20" && !R.legacy.off && R.legacy.hist === 0, R.legacy);
  t("مبلغ كلي: الجديدة بمبلغ فارغ والقديم يُؤرشف بـ8000", R.total && R.total.a === 0 && R.total.n === 0 && R.total.from === "2026-11-20" && R.total.hist === 8000, R.total);
  t("من صفحة الحملات (toggleAdRow): نفس السلوك", R.rowOff && R.row && R.row.from === "2026-11-20" && !R.row.off && !R.row.offAt && R.row.hist === 1 && R.row.histTo === "2026-11-10", R);
  t("معطَّلة بـoffAt: فترتها السابقة تُحتسب (pk#pre تنتهي 12-04) وبلا offAt لا شيء", R.pre && R.pre.has && R.pre.cur === false && !R.pre.off && R.pre.to === "2026-12-04" && R.pre.noPre2 && R.pre.effPre, R.pre);
  t("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); await b.close(); process.exit(bad ? 1 : 0);
})();
