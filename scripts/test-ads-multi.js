/* الحملات الإعلانية: (1) الترتيب: نشطة ثم منتهية ثم معطَّلة؛ (2) تدقيق القيمة والفترة؛ (3) منتج بحملتين: تتبّع الطلبات بوسم اسم الحملة ⟵ ربحية كل حملة على طلباتها؛ تعذّر التتبع ⟵ مجموع الحملتين على كل الطلبات (حملة مجمَّعة)؛ نوافذ متباعدة ⟵ كل حملة على طلباتها. ربح الطلب قبل الإعلان = 2000 + 400 (توصيل مدفوع) − 600 (شراء) = 1800 (يُتحقق منه). NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" })).newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, DAY = 864e5, d = n => Admin.isoDay(new Date(Date.now() - n * DAY)), at = n => new Date(Date.now() - n * DAY).toISOString();
    Admin.deliveryCfg = {}; Admin.ydFees = null; Admin.ydActual = {};
    Admin.products = [{ slug: "ph", title: "عسل التركيز", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }];
    Admin.fin.costs = { ph: 600 }; Admin.fin.oc = {}; Admin.fin.adh = [];
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 0, delMode: "val", delVal: 0, retMode: "val", retVal: 0, insMode: "val", insVal: 0, useReal: true, ad: { method: "fixed", a: 0 } });
    const mk = (id, n, camp) => ({ id, date: at(n), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "عسل التركيز ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: "livree", note: "", extra: camp ? { "📣 الحملة": camp } : {} });
    const setO = list => { Admin.orders = list; Admin.shipRaw = {}; list.forEach(o => { Admin.shipRaw[o.id] = { fin: { fee: 0, price: 2000, tp: 0.001, tr: 0 } }; }); };
    const camp = (a, from, extra) => Object.assign({ method: "spend", a, n: 0, m: 1, from }, extra || {});
    const set = (ads, adh) => { Admin.fin.ads = ads; Admin.fin.adh = adh || []; Admin._adSig = null; Admin._adCampsC = null; };
    const sum = () => { Admin._adCampsC = null; const S = Admin.adSummary({ from: 0, to: 0 }); return { rows: S.rows.map(x => ({ nm: x.c.cfg.name || "", pooled: x.pooled, spend: x.spend, net: x.net, units: x.units, off: !!x.c.cfg.off, ended: x.ended })), K: Math.round(Admin.computeFinance(0).K.real), adT: Math.round(Admin.computeFinance(0).K.adTotal) }; };
    // أساس: طلب واحد بلا حملات
    set({}); setO([mk("B1", 5)]); out.base = Math.round(Admin.computeFinance(0).K.real);
    // أ) تعذّر التتبع: حملتان متداخلتان بلا وسم على الطلبات ⟵ مجمَّعة: 6000+2000 على 4 طلبات = 2000/طلب
    set({ ph: camp(6000, d(25), { name: "camp-a" }), "ph#2": camp(2000, d(18), { name: "camp-b" }) }); setO([mk("O1", 22), mk("O2", 15), mk("O3", 10), mk("O4", 4)]); out.pool = sum(); out.poolAu = Admin.adAudit();
    // ب) تتبع الطلبات بوسم اسم كل حملة: أ (6000) على طلبَيها (O1,O2) وب (2000) على طلبَيها (O3,O4)
    setO([mk("O1", 22, "camp-a"), mk("O2", 15, "camp-a"), mk("O3", 10, "camp-b"), mk("O4", 4, "camp-b")]); out.trk = sum(); out.trkAu = Admin.adAudit();
    // ج) نوافذ متباعدة: أ حتى قبل 12 يوماً (3000) وب بعدها (2000): O1 ⟵ أ، O2,O3,O4 ⟵ ب
    set({ ph: camp(3000, d(25), { name: "camp-a", to: d(13) }), "ph#2": camp(2000, d(12), { name: "camp-b" }) }); setO([mk("O1", 22), mk("O2", 10), mk("O3", 6), mk("O4", 2)]); out.sep = sum(); out.sepAu = Admin.adAudit();
    // ج2) مصدر الطلبات: حملة «يدوي/رابط» (6000) وحملة «موقع» (2000) لمنتج واحد بنافذة واحدة ولا وسم باسم الحملة: كل طلب يُنسب لحملة مصدره
    set({ ph: camp(6000, d(25), { name: "x-msg", src: "msg" }), "ph#2": camp(2000, d(25), { name: "x-site", src: "site" }) });
    { const man = (id, n) => Object.assign(mk(id, n), { source: "manual" }); setO([man("M1", 20), man("M2", 12), mk("S1", 9, "fb-ad"), mk("S2", 3, "fb-ad"), mk("L1", 2)]); }
    out.src = sum(); out.srcAu = Admin.adAudit();
    // د) الترتيب: معطَّلة + منتهية + نشطة (بهذا الترتيب في الحفظ)
    set({ ph: camp(1000, d(40), { name: "الجاري المعطّل", off: true }), "ph#2": camp(1500, d(60), { name: "المنتهية", to: d(35) }), "ph#3": camp(500, d(3), { name: "النشطة" }) }); setO([mk("O1", 2)]);
    out.order = sum().rows.map(x => x.nm); Admin._adRows = null; Admin.renderAds(true); await wait(300); out.listOrder = [...document.querySelectorAll("#fin-ads-rows details.ad-camp .ad-t b")].map(x => x.textContent.trim());
    // هـ) التدقيق: قيمة صفر + نهاية قبل البداية + بلا بداية
    set({ ph: camp(0, d(5), { name: "بلا قيمة" }), "ph#2": camp(900, d(2), { name: "نهاية قبل بداية", to: d(9) }), "ph#3": { method: "spend", a: 400, n: 0, m: 1, name: "بلا بداية" } }); out.au = Admin.adAudit().W;
    return out;
  });
  t("الأساس: ربح الطلب قبل الإعلان 1 800", R.base === 1800, R.base);
  const P = R.pool; t("تعذّر التتبع (حملتان متداخلتان بلا وسم): سطر واحد «مجمَّع» إنفاقه 8 000 على 4 طلبات، صافيه 4×1800 − 8000 = −800", P.rows.length === 1 && P.rows[0].pooled && P.rows[0].spend === 8000 && P.rows[0].units === 4 && P.rows[0].net === -800 && /camp-a \+ camp-b/.test(P.rows[0].nm) && P.K === -800 && P.adT === 8000, P);
  t("تدقيق التجميع: ملاحظة «تعذّر تتبع الطلبات… مجموع الحملات على كل طلبات المنتج» وتحذير على كل حملة", R.poolAu.notes.length === 1 && /حملتان متداخلتان/.test(R.poolAu.notes[0].t) && R.poolAu.notes[0].lv === "warn" && Object.values(R.poolAu.W).filter(a => a.some(w => /مجموع الحملات على كل طلبات المنتج/.test(w.t))).length === 2, R.poolAu);
  const T = R.trk; t("طلبات موسومة بأسماء الحملات: سطران، أ إنفاق 6 000 على طلبَيها (صافي 2×1800 − 6000 = −2 400) وب 2 000 على طلبَيها (2×1800 − 2000 = 1 600)، والمجموع −800", T.rows.length === 2 && !T.rows.some(x => x.pooled) && T.rows.find(x => x.nm === "camp-a").net === -2400 && T.rows.find(x => x.nm === "camp-a").units === 2 && T.rows.find(x => x.nm === "camp-b").net === 1600 && T.rows.find(x => x.nm === "camp-b").units === 2 && T.K === -800, T);
  t("تدقيق التتبع: ملاحظة معلوماتية «طلباتها موسومة… تُحسب ربحية كل حملة على طلباتها»", R.trkAu.notes.length === 1 && R.trkAu.notes[0].lv === "info" && /موسومة/.test(R.trkAu.notes[0].t), R.trkAu);
  const S = R.sep; t("نوافذ متباعدة بلا تداخل: أ 3 000 على طلب واحد (1800 − 3000 = −1 200) وب 2 000 على 3 طلبات (3×1800 − 2000 = 3 400 ±2 تقريب كلفة الطلب)، ولا ملاحظة تداخل", S.rows.length === 2 && S.rows.find(x => x.nm === "camp-a").net === -1200 && S.rows.find(x => x.nm === "camp-a").units === 1 && Math.abs(S.rows.find(x => x.nm === "camp-b").net - 3400) <= 2 && S.rows.find(x => x.nm === "camp-b").units === 3 && R.sepAu.notes.length === 0, { S, au: R.sepAu });
  t("الترتيب في الملخص: النشطة ثم المنتهية ثم المعطَّلة", R.order.join("|") === "النشطة|المنتهية|الجاري المعطّل", R.order);
  t("الترتيب في قائمة الحملات: النشطة ثم المنتهية ثم المعطَّلة", R.listOrder.join("|") === "النشطة|المنتهية|الجاري المعطّل", R.listOrder);
  const A = R.au; const txt = id => (A[id] || []).map(w => w.lv + ":" + w.t).join(" | ");
  t("تدقيق القيمة والفترة: «لا قيمة محدَّدة» و«النهاية قبل البداية» و«بلا تاريخ بداية»", /err:لا قيمة محدَّدة/.test(txt("ph#cur")) && /err:تاريخ النهاية قبل البداية/.test(txt("ph#2#cur")) && /warn:بلا تاريخ بداية/.test(txt("ph#3#cur")), A);
  const SR = R.src, sm = SR.rows.find(x => x.nm === "x-msg"), ss = SR.rows.find(x => x.nm === "x-site");
  t("مصدر الطلبات: حملتان بمصدرين مختلفين لا تُجمَّعان؛ «يدوي/رابط» ⟵ 3 طلبات (يدويان + رابط مباشر) إنفاق 6 000 وصافي 3×1800 − 6000 = −600، و«موقع» ⟵ طلبان إنفاق 2 000 وصافي 2×1800 − 2000 = 1 600", SR.rows.length === 2 && !SR.rows.some(x => x.pooled) && sm && ss && sm.units === 3 && sm.spend === 6000 && sm.net === -600 && ss.units === 2 && ss.spend === 2000 && ss.net === 1600, SR);
  t("تدقيق مصدر الطلبات: ملاحظة معلوماتية «مصدرها المحدَّد» لا تحذير تجميع", R.srcAu.notes.length === 1 && R.srcAu.notes[0].lv === "info" && /مصدرها المحدَّد/.test(R.srcAu.notes[0].t), R.srcAu);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
