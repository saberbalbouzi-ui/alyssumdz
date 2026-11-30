/* بياناتك الخاصة (أسعار الشراء/الأرباح/الحملات): (1) خادم سليم ⟵ تُحمَّل بلا تنبيه؛ (2) فشل القراءة (جلسة/شبكة) والنسخة المحلية فارغة ⟵ تنبيه «تعذّر تحميل بياناتك» في الأرباح والرئيسية، ويُمنع أي حفظ فوق نسخة الخادم (لا طلب كتابة)، وبعد عودة الخادم وإعادة التحميل تُحمَّل البيانات ويزول التنبيه ويعمل الحفظ؛ (3) ترحيل مصاريف الشركات: يُثبَّت للشركات غير الافتراضية الإعداد العام الفعلي (توصيل 200 ثابت)، ويُصلَح الترحيل المعيب القديم (الافتراضيات 100٪). NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"] }), p = await c.newPage(); const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  const KV = {
    costs: { pack4: 1400, tarkiz: 600 }, adcfg: { tarkiz: { method: "spend", a: 6000, n: 0, m: 1, from: "2026-11-01", name: "a" } },
    finset: { ad: { a: 0, b: 0, m: 2, n: 0, method: "fixed" }, low: 5, delVal: 200, insVal: 0, retVal: 0, delMode: "val", insMode: "pct", profVal: 30, retMode: "val", useReal: true, profMode: "pct", packaging: 0 },
    s_delivery_cfg: JSON.stringify({ yalidine: { enabled: true, xPack: 0, xDel: 100, xIns: 0 }, wecan: { enabled: true, isDefault: true, codPct: 0, retFee: 0 }, dhd: { enabled: true } }),
  };
  let mode = "ok"; const writes = [];
  await p.route(/supabase\.co/, async r => {
    const req = r.request(), u = req.url(), m = u.match(/admin_kv\?key=eq\.([^&]+)/), H = { "access-control-allow-origin": "*", "content-type": "application/json" };
    if (req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: { ...H, "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (/admin_kv/.test(u) && req.method() === "POST") { try { const j = JSON.parse(req.postData() || "{}"); writes.push(j.key); if (mode === "ok") KV[j.key] = j.value; } catch (e) { } return r.fulfill({ status: 201, headers: H, body: "" }); }
    if (m) { if (mode === "down") return r.fulfill({ status: 401, headers: H, body: JSON.stringify({ message: "JWT expired" }) }); const k = decodeURIComponent(m[1]); return r.fulfill({ status: 200, headers: H, body: JSON.stringify(k in KV ? [{ value: KV[k] }] : []) }); }
    if (/rpc\/staff_me/.test(u)) return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ owner: true, role: "owner", perms: ["*"], email: "t@t" }) });
    if (/rpc\/is_admin/.test(u)) return r.fulfill({ status: 200, headers: H, body: "true" });
    return r.fulfill({ status: 200, headers: H, body: "[]" });
  });
  await p.route(/fonts\.|generativelanguage/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("alyssum_sb_session", JSON.stringify({ access_token: "x.y.z", refresh_token: "r", expires_at: Date.now() + 36e5, email: "t@t", user: { email: "t@t" } })); if (!localStorage.getItem("alyssum_delivery_cfg")) localStorage.setItem("alyssum_delivery_cfg", JSON.stringify({ yalidine: { enabled: true, xPack: 0, xDel: 100, xIns: 0 }, wecan: { enabled: true, isDefault: true, codPct: 0, retFee: 0 }, dhd: { enabled: true } })); } catch (e) { } });
  // (1) خادم سليم
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(11000);
  const A = await p.evaluate(async () => { window.toast = () => { }; return { costs: Object.keys(Admin.fin.costs).sort().join(), health: Priv.health(), y: (({ xPack, xDel, xDelMode, xIns }) => ({ xPack, xDel, xDelMode, xIns }))(Admin.deliveryCfg.yalidine || {}), w: Admin.deliveryCfg.wecan.xDel, d: Admin.deliveryCfg.dhd && Admin.deliveryCfg.dhd.xDel, yc: { cod: Admin.deliveryCfg.yalidine.codPct, ret: Admin.deliveryCfg.yalidine.retFee }, wc: { cod: Admin.deliveryCfg.wecan.codPct, ret: Admin.deliveryCfg.wecan.retFee } }; });
  t("خادم سليم: تُحمَّل الأسعار (pack4,tarkiz) بلا فشل", A.costs === "pack4,tarkiz" && A.health.length === 0, A);
  t("ترحيل المصاريف: ياليدين (كان معيباً بالافتراضيات 0/100٪/0) تُصلَح بالإعداد الفعلي: تغليف 0، توصيل 200 ثابت، تأمين 0؛ وDHD (بلا شيء) تأخذ الفعلي؛ وويكان الافتراضية لا تُمسّ", A.y.xPack === 0 && A.y.xDel === 200 && A.y.xDelMode === "val" && A.y.xIns === 0 && A.d === 200 && A.w === undefined && writes.includes("coexpmig2"), { A, writes });
  t("ترحيل COD/الإرجاع: ياليدين (كانت 0.75٪ و250 مثبَّتتين في الكود) تُكتب صراحةً في إعدادها، وويكان المضبوطة (0/0) لا تُمسّ، وعلَم coexpmig3 يُحفظ", A.yc.cod === 0.75 && A.yc.ret === 250 && A.wc.cod === 0 && A.wc.ret === 0 && writes.includes("coexpmig3"), { A, writes });
  // (2) فشل القراءة والنسخة المحلية فارغة
  mode = "down"; await p.evaluate(() => { try { Object.keys(localStorage).filter(k => /^alyssum_priv_/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) { } });
  const w0 = writes.length;
  const B = await p.evaluate(async () => {
    window.toast = () => { }; await Admin.loadFinance(); await new Promise(r => setTimeout(r, 300));
    const wait = ms => new Promise(r => setTimeout(r, ms)); Admin.products = [{ slug: "tarkiz", title: "عسل", price: 2000, stock: 9, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }];
    Admin.tab("home"); await wait(800); const g = document.querySelector('#ahome [data-go="finance"]'); if (g) g.click(); await wait(1800); Admin.renderFinance(true); await wait(300);
    const fe = document.getElementById("fin-loadfail"); AdminHome.render(); await wait(500);
    const ret = await Priv.set("costs", { tarkiz: 1 });
    return { health: Priv.health().sort().join(), banner: !!fe && !fe.hidden && /تعذّر تحميل بياناتك الخاصة/.test(fe.textContent), costs: Object.keys(Admin.fin.costs).length, home: /تعذّر تحميل أسعار الشراء/.test((document.getElementById("ahome") || {}).textContent || ""), setRet: ret };
  });
  t("فشل القراءة (401): الأسعار فارغة، تنبيه ظاهر في الأرباح وفي بطاقة الربح بالرئيسية، والمفاتيح الفاشلة مسجَّلة", B.costs === 0 && B.banner && B.home && /costs/.test(B.health) && /finset/.test(B.health), B);
  t("ومع الفشل: الحفظ ممنوع (Priv.set يعيد false) ولا طلب كتابة واحد إلى الخادم", B.setRet === false && writes.length === w0, { ret: B.setRet, before: w0, after: writes.length });
  // (3) عودة الخادم وإعادة التحميل
  mode = "ok";
  const C = await p.evaluate(async () => { window.toast = () => { }; await Admin.reloadPrivate(); await new Promise(r => setTimeout(r, 400)); Admin.renderFinance(true); const fe = document.getElementById("fin-loadfail"); const ret = await Priv.set("costs", { tarkiz: 600, pack4: 1400 }); return { health: Priv.health().length, costs: Object.keys(Admin.fin.costs).sort().join(), banner: fe && !fe.hidden, setRet: ret !== false }; });
  t("بعد عودة الخادم وزرّ «إعادة التحميل»: تُحمَّل الأسعار، يزول التنبيه، ويعمل الحفظ", C.health === 0 && C.costs === "pack4,tarkiz" && !C.banner && C.setRet, C);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
