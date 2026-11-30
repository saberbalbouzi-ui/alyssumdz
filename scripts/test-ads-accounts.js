/* ربط حسابات الإعلانات صار في صفحة «الحملات الإعلانية»: البطاقة موجودة وتُرسم بحساب مربوط وبزر «ربط يدوي»، وصفحة «الربح الحقيقي» لا تحوي قائمة الحسابات بل رابطاً إلى الحملات، والزر يفتح الحملات، ونموذج الربط يعمل من الحملات. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices["iPhone 13"] })).newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id), nz = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim(), out = {};
    const PF = AdminProfit, S = PF.S; Admin.orders = []; Admin.products = [];
    // مزوّد وهمي للبوابة: حسابان
    const f0 = window.fetch, J = d => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } }); API.sb.token = async () => "t";
    window.fetch = async (u, o) => { if (/platform-proxy/.test(String(u))) { const q = JSON.parse((o && o.body) || "{}"), pth = q.path || ""; const A = { accounts: [{ id: 1, provider: "meta", account_id: "123456789012", name: "حساب الاختبار", currency: "USD", fx: 245, status: "active", last_sync: null }] }; return J({ ok: true, status: 200, data: /\/v1\/ads\/accounts$/.test(pth) ? A : /\/v1\/ads\/oauth$/.test(pth) ? { configured: false, connections: [] } : /\/v1\/ads\/spend/.test(pth) ? { spend: [], total_dzd: 0 } : {} }); } return f0(u, o); };
    S.accT = 0; Admin.tab("home"); await wait(1200); { const g = document.querySelector('#ahome [data-go="ads"]'); if (g) g.click(); else Admin.tab("ads"); } await wait(1800); await PF.mountAccounts(true); await wait(600);
    const card = $("ads-acc-card"), app = $("pf-acc-app");
    out.card = { exists: !!card, visible: card && card.offsetParent !== null, open: card && card.open, inAds: !!document.querySelector("#tab-ads #ads-acc-card"), title: nz(card && card.querySelector("summary").textContent), accs: app ? app.querySelectorAll(".pf-acc").length : -1, accName: app ? nz(app.textContent).includes("حساب الاختبار") : false, manual: !!(app && app.querySelector('[data-pf="add"]')) };
    app.querySelector('[data-pf="add"]').click(); await wait(300); out.form = !!$("pf-form") && !!$("pf-tok");
    app.querySelector('[data-pf="cancel"]').click(); await wait(200); out.formClosed = !$("pf-form");
    // صفحة الربح الحقيقي: لا قائمة حسابات، رابط إلى الحملات
    Admin.tab("finance"); await wait(1000); Admin.finView("real"); await wait(1500);
    const pf = $("pf-app"); out.real = pf ? { accList: pf.querySelectorAll(".pf-acc").length, form: !!pf.querySelector("#pf-form"), link: !!pf.querySelector('[data-pf="goads"]'), camp: [...pf.querySelectorAll("h3")].some(h => /الحملات: ما أنفقته|أداء الحملات/.test(h.textContent)) } : null;
    Admin.tab("ads"); await wait(1200); await PF.mountAccounts(); await wait(500); const cp = $("pf-cp-app"); out.cp = { exists: !!cp, title: cp ? nz(cp.querySelector("h3").textContent) : "", chips: cp ? cp.querySelectorAll('[data-pf="days"]').length : 0, table: !!(cp && cp.querySelector("table")), hint: cp ? /اربط حساباً|الحملة/.test(nz(cp.textContent)) : false };
    window.fetch = f0; return out;
  });
  t("بطاقة «ربط حسابات الإعلانات» داخل صفحة الحملات، ظاهرة ومفتوحة، بعنوانها", R.card.exists && R.card.visible && R.card.open && R.card.inAds && /ربط حسابات الإعلانات/.test(R.card.title), R.card);
  t("تعرض الحساب المربوط وزر «ربط يدوي»، ويفتح نموذج الربط ويُغلق", R.card.accs === 1 && R.card.accName && R.card.manual && R.form && R.formClosed, { card: R.card, form: R.form, closed: R.formClosed });
  t("«الربح الحقيقي»: لا قائمة حسابات ولا نموذج ولا رابط ولا بطاقة «الحملات» (نُقلت كلها إلى صفحة الحملات الإعلانية)", R.real && R.real.accList === 0 && !R.real.form && !R.real.link && !R.real.camp, R.real);
  t("صفحة الحملات الإعلانية: بطاقة «أداء الحملات: الإنفاق مقابل صافي الطلبات» بأزرار 7/30/90 يوماً وجدولها وإرشاد الربط", R.cp.exists && /أداء الحملات/.test(R.cp.title) && R.cp.chips === 3 && R.cp.table && R.cp.hint, R.cp);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
