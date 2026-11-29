/* تجهيز الطلبات: انتهاء الجلسة. (1) فشل تجديد مؤقت والجلسة باقية ⟵ إعادة محاولة تلقائية تنجح بلا ظهور خطأ؛ (2) يفشل دائماً ⟵ رسالة «أعد المحاولة بعد لحظات» وزر إعادة المحاولة؛ (3) الجلسة مُسحت ⟵ «انتهت الجلسة — سجّل الدخول» وزر «تسجيل الدخول» (لا إعادة محاولة عقيمة). NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices["iPhone 13"] })).newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000));
    const wait = ms => new Promise(r => setTimeout(r, ms)), S = AdminPack._S, out = {}; const host = () => document.getElementById("tab-pack") || document.body;
    const tok0 = API.sb.token, ses0 = API.sb.session, en0 = API.sb.enabled, php0 = typeof PHPAPI !== "undefined" ? PHPAPI.on : null, f0 = window.fetch;
    if (php0) PHPAPI.on = () => false; API.sb.enabled = () => true; API.sb.session = () => ({ access_token: "x", refresh_token: "y", expires_at: 1 });
    window.fetch = async (u, o) => /rpc\/pack_orders/.test(String(u)) ? new Response("[]", { status: 200, headers: { "content-type": "application/json" } }) : f0(u, o);
    S.host = document.createElement("div"); document.body.appendChild(S.host); S.auto = 0;
    // 1) مؤقت: الأولى null ثم صالح
    let n = 0; API.sb.token = async () => (++n < 2 ? null : "tok"); await AdminPack.load(); await wait(2000);
    out.a = { n, err: S.err, busy: S.busy };
    // 2) يفشل دائماً والجلسة باقية
    n = 0; API.sb.token = async () => { n++; return null; }; S.auto = 0; await AdminPack.load(); await wait(6500);
    out.b = { n, err: S.err, gone: S.gone, btn: (S.host.querySelector('[data-pk="reload"]') || {}).textContent };
    // 3) جلسة مسحت
    API.sb.token = async () => { n++; API.sb.session = () => null; return null; }; n = 0; S.auto = 0; await AdminPack.load(); await wait(300);
    out.c = { n, err: S.err, gone: S.gone, btn: (S.host.querySelector('[data-pk="reload"]') || {}).textContent };
    API.sb.token = tok0; API.sb.session = ses0; API.sb.enabled = en0; if (php0) PHPAPI.on = php0; window.fetch = f0; return out;
  });
  t("مؤقت: إعادة محاولة تلقائية تنجح بلا خطأ", R.a.n >= 2 && !R.a.err, R.a);
  t("يفشل دائماً (الجلسة باقية): محاولات متعددة ثم رسالة «أعد المحاولة بعد لحظات» وزر «إعادة المحاولة»", R.b.n >= 3 && /أعد المحاولة بعد لحظات/.test(R.b.err) && !R.b.gone && R.b.btn === "إعادة المحاولة", R.b);
  t("الجلسة مُسحت: «انتهت الجلسة — سجّل الدخول من جديد» وزر «تسجيل الدخول» بلا محاولات إضافية", R.c.n >= 1 && /انتهت الجلسة — سجّل الدخول/.test(R.c.err) && R.c.gone && R.c.btn === "تسجيل الدخول", R.c);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
