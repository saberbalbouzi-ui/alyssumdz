/* إعدادات الحظر بحسب التصميم: رأس بأيقونة، تبويبات (الإعدادات/المحظورون/سجل المرتجعات)، بطاقة الحظر التلقائي بمفتاح وثلاثة حقول، ثلاثة صفوف خيارات، بطاقة شركات التوصيل وزر الفحص؛ وحفظ الإعدادات. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 140)); });
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3500));
    const keys = Object.keys(Admin.allDeliveryCompanies()), cfg = {}; keys.slice(0, 6).forEach(k => { cfg[k] = { enabled: true }; }); Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, cfg);
    Admin.tab("blacklist"); Admin.renderBlRule(); Admin.blTab("set"); await new Promise(r => setTimeout(r, 900));
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    const o = { title: txt($("#bl-title")), sub: txt($(".blx-head p")), tabs: $$("#tab-blacklist .blx-tabs button").map(txt), activeTab: $$("#tab-blacklist .blx-tabs button:not(.gray)").map(txt), head: $$("#bl-rule .blx-card").length, rows: $$("#bl-rule .blx-row>.blx-tx b").map(txt), fields: $$("#bl-rule .blx-l").map(txt), ids: ["bl-r-on", "bl-r-th", "bl-r-days", "bl-r-mode", "bl-r-ca", "bl-r-names", "bl-r-ip"].map(i => !!document.getElementById(i)), cos: $$("#bl-rule .blx-co").length, note: txt($("#bl-rule .blx-note")), scan: txt($("#bl-rule .blx-scan")), swOn: $("#bl-r-on").checked };
    o.tabX = $$("#tab-blacklist .blx-tabs button").map(x => Math.round(x.getBoundingClientRect().right)); o.tabsInView = $$("#tab-blacklist .blx-tabs button").every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; });
    $("#bl-r-ca").click(); await new Promise(r => setTimeout(r, 400)); o.caSaved = Admin.blRule.cancelled;
    $("#bl-r-ca").click(); await new Promise(r => setTimeout(r, 400)); o.caOff = Admin.blRule.cancelled === false;
    const first = $(".bl-r-co"); first.click(); await new Promise(r => setTimeout(r, 400)); o.coSaved = Admin.blRule.companies.length === 1; $(".bl-r-co").click(); await new Promise(r => setTimeout(r, 400));
    o.setShownByDefault = !$("#bl-p-set").classList.contains("hidden"); Admin.blTab("led"); o.ledShown = !$("#bl-p-led").classList.contains("hidden"); o.ledTitle = txt($("#bl-title")); Admin.blTab("list"); o.listShown = !$("#bl-p-list").classList.contains("hidden");
    $("#tab-blacklist .blx-back").click(); await new Promise(r => setTimeout(r, 800)); o.backToReturns = !!document.querySelector("#rt") && !document.getElementById("tab-returns").classList.contains("hidden");
    o.noOver = document.documentElement.scrollWidth <= innerWidth + 1; return o;
  });
  t("الرأس والعنوان الفرعي", r.title === "إعدادات الحظر" && /لحماية متجرك/.test(r.sub), r);
  t("ثلاثة تبويبات (الإعدادات/المحظورون/الزبائن المرتجعون) باسم مختلف عن قائمة المرتجعات، والإعدادات الافتراضية، وتظهر دون قصّ", r.tabs.join("|") === "الإعدادات|المحظورون|الزبائن المرتجعون" && r.tabsInView && r.setShownByDefault && r.ledShown && r.ledTitle === "الزبائن المرتجعون", { tabs: r.tabs, def: r.setShownByDefault, led: r.ledShown, lt: r.ledTitle });
  t("بطاقة الحظر التلقائي بمفتاحها وثلاثة حقول بترتيبها", /الحظر التلقائي حسب الطلبات الفاشلة/.test(r.rows[0]) && r.fields.join("|") === "عدد الإرجاعات/الطلبات الفاشلة|المدة المحتسبة|عند بلوغ الحدّ" && r.ids.every(Boolean), r);
  t("ثلاثة صفوف خيارات (الملغاة/الاسم الكامل/IP) وبطاقة الشركات", r.rows.slice(1, 4).join("|") === "احتساب أيضاً الطلبات الملغاة (إلغاء الزبون)|حظر الاسم الكامل أيضاً|حظر عنوان الشبكة (IP)" && /احتساب فشل شركات التوصيل/.test(r.rows[4]) && r.cos === 6, r);
  t("مربع «فشل التوصيل» وزر «فحص الطلبات الحالية الآن»", /^فشل التوصيل:/.test(r.note) && r.scan === "فحص الطلبات الحالية الآن", r);
  t("تغيير الخيارات يحفظ في القاعدة (الملغاة/الشركات) والتبويبات الأخرى تعمل", r.caSaved === true && r.caOff && r.coSaved && r.listShown, r);
  t("زر «رجوع» في إعدادات الحظر يعيد إلى صفحة المرتجعات", r.backToReturns, r);
  t("بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close(); process.exit(bad ? 1 : 0);
})();
