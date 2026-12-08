/* واجهة FUTURE OS: صلاحيات الأدوار على الرئيسية والغلاف، التنقل، سلامة الأرقام المالية، حالات الفراغ/الخطأ/البيانات التالفة، الهاتف (اللمس/التمرير/الخط)، وعدم تفعيل الغلاف داخل الإطارات.
   التشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-future-os.js   (PORT=… لتغيير المنفذ) */
const { chromium, devices } = require("playwright");
const PORT = process.env.PORT || 8765;
let bad = 0, total = 0; const t = (n, ok, x) => { total++; console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
const IGNORE = /sandboxed|allow-same-origin|ResizeObserver/;

async function open(ctxOpts, theme, lang, url) {
  const b = await chromium.launch(), c = await b.newContext({ ...ctxOpts, colorScheme: theme === "glass" ? "dark" : "light" }), p = await c.newPage(); const errs = [];
  p.on("pageerror", e => { const m = String(e); if (!IGNORE.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(([th, l]) => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", th); if (l === "fr") localStorage.setItem("alyssum_lang", "fr"); } catch (e) { } }, [theme, lang || "ar"]);
  await p.goto("http://localhost:" + PORT + (url || "/admin.html"), { waitUntil: "commit" }); await p.waitForTimeout(7000);
  return { b, p, errs };
}
/* بيانات اختبار داخل الصفحة فقط (لا خادم ولا بيانات حقيقية) */
const SEED = () => {
  document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.dispatchEvent(new Event("pointerdown"));
  return new Promise(res => setTimeout(() => {
    try { Priv.set = async () => { }; } catch (e) { }
    const wil = ["Alger", "Oran", "Biskra"], st = ["livree", "livree", "echec", "expediee", "confirmee", "nouvelle"], os = [];
    for (let i = 0; i < 40; i++) os.push({ id: "S" + i, date: new Date(Date.now() - (i % 6) * 864e5 - 36e5).toISOString(), name: "ز" + i, phone: "0550000" + (100 + i), wilaya: wil[i % 3], commune: "x", dtype: "home", items: (i % 2 ? "عسل" : "زيت") + " ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: st[i % 6], note: ["livree", "echec", "expediee"].includes(st[i % 6]) ? "🚚wecan:T" + i : "" });
    Admin.orders = os; Admin.products = [{ slug: "s1", title: "عسل", price: 2000, stock: 3, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }, { slug: "s2", title: "زيت", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }];
    Admin.fin.costs = { s1: 700, s2: 800 }; Admin.fin.ads = { s1: { method: "spend", a: 5000, n: 0, m: 1, from: "2026-11-01", name: "حملة اختبار" } };
    Admin.tab("home"); setTimeout(() => { try { AdminHome.render(); } catch (e) { } setTimeout(res, 700); }, 1500);
  }, 3500));
}
const MAP = { orders: "orders", "orders-new": "orders", merge: "orders", neword: "orders", presend: "orders", sent: "orders", newp: "products", products: "products", pack: "pack", customers: "customers", finance: "finance", payments: "payments", returns: "returns", ads: "ads", inventory: "inventory", callcenter: "callcenter", delivery: "delivery", shipped: "shipped" };

(async () => {
  /* ═══ 1) الصلاحيات: لا رابط ولا زر غلاف ولا رقم مالي لدور لا يملكها (سطح المكتب، داكن) ═══ */
  {
    const { b, p, errs } = await open({ viewport: { width: 1366, height: 900 } }, "glass", "ar");
    await p.evaluate(SEED);
    const R = await p.evaluate(async MAPX => {
      const AR = AdminRoles, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)), T = document.documentElement;
      const tabOf = el => { const m = /fo-p-(\w+)/.exec(el.className); return m ? m[1] : null; };
      for (const role of Object.keys(AR.ROLES)) {
        const me = { owner: role === "owner", role, perms: AR.ROLES[role].perms, email: "q@x" }; AR.state.me = me; AR.apply(); await wait(300); AdminHome.render(); try { AdminFuture.sync(); } catch (e) { } await wait(400);
        const homeGo = [...new Set([...document.querySelectorAll("#ahome [data-go]")].map(e => e.dataset.go))];
        const badGo = homeGo.filter(g => MAPX[g] && !AR.tabAllowed(me, MAPX[g]));
        const pins = [...document.querySelectorAll(".fo-pin")].filter(e => e.offsetParent !== null);
        const badPin = pins.filter(e => { const k = tabOf(e); return k && k !== "help" && !AR.tabAllowed(me, k); }).map(tabOf);
        const txt = document.getElementById("ahome").textContent.replace(/\s+/g, " ");
        const finOk = AR.tabAllowed(me, "finance");
        out[role] = { badGo, badPin, pins: pins.length, kpis: document.querySelectorAll("#ahome .fo-kpis .kpi").length, profitKpi: /الأرباح الصافية/.test(txt) && !!document.querySelector("#ahome .fo-kpis .ic"), profitCard: /الربح الصافي المحقق/.test(txt), pay: /صافي شركات التوصيل/.test(txt) && !!document.querySelector("#ahome [data-go=payments]"), finOk };
      }
      return out;
    }, MAP);
    const roles = Object.keys(R);
    t("الصلاحيات: لا رابط في الرئيسية ولا زر في الغلاف يقود إلى قسم غير مسموح لأي دور (" + roles.join("/") + ")", roles.every(r => !R[r].badGo.length && !R[r].badPin.length), Object.fromEntries(roles.map(r => [r, { go: R[r].badGo, pin: R[r].badPin }])));
    t("الصلاحيات: بطاقة الربح وبطاقة الربح الصافي المحقق تظهران لمن يملك المالية فقط (لا تسرّب لأرقام الأرباح)", roles.every(r => (R[r].profitCard === R[r].finOk) && (!R[r].finOk ? !R[r].profitKpi : true)), Object.fromEntries(roles.map(r => [r, { fin: R[r].finOk, card: R[r].profitCard, kpi: R[r].profitKpi }])));
    t("الصلاحيات: الرئيسية تظهر 4 بطاقات ملخص لكل دور وبلا أخطاء JS", roles.every(r => R[r].kpis >= 4) && errs.length === 0, { k: Object.fromEntries(roles.map(r => [r, R[r].kpis])), errs });
    await b.close();
  }

  /* ═══ 2) التنقل والأرقام المالية (مالك، سطح المكتب، فاتح) ═══ */
  {
    const { b, p, errs } = await open({ viewport: { width: 1366, height: 900 } }, "white", "ar");
    await p.evaluate(SEED);
    const R = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], o = { pins: {}, fin: {} };
      const shown = () => $$('[id^="tab-"]').filter(x => !x.classList.contains("hidden") && x.offsetParent !== null).map(x => x.id);
      for (const el of $$(".fo-pin").filter(e => e.offsetParent !== null && !/fo-p-help/.test(e.className))) {   /* «مساعدة» تفتح لوحة اسألني لا قسماً */
        Admin.tab("home"); await wait(400); const k = (/fo-p-(\w+)/.exec(el.className) || [])[1]; el.click(); await wait(900);
        o.pins[k] = { open: shown().join("|"), active: el.classList.contains("on") || el.getAttribute("aria-current") === "page" || el.classList.contains("act") };
      }
      Admin.tab("home"); await wait(500); AdminHome.S.days = 7; AdminHome.render(); await wait(500);
      const kp = $$("#ahome .fo-kpis .kpi").find(k => /الأرباح الصافية/.test(k.textContent)); const num = s => (String(s).replace(/[^\d−-]/g, "").replace("−", "-"));
      const K = Admin.computeFinance(7).K || {}; const f = AdminHome.span ? null : null;
      const kv = kp ? kp.querySelector(".v").textContent : ""; o.fin.kpi = num(kv); o.fin.cf = String(Math.round(K.real || 0));
      const card = $$("#ahs3 .ah-card").find(c => /الربح الصافي المحقق/.test(c.textContent)); o.fin.card = card ? num(card.querySelector("strong, .v, .big") ? card.querySelector("strong, .v, .big").textContent : "") : null;
      Admin.tab("finance"); await wait(900); o.fin.hero = num(($("#fin-hero .fx-net") || {}).textContent || "");
      return o;
    });
    const keys = Object.keys(R.pins);
    t("التنقل: كل زر مرئي في الغلاف يفتح صفحته فعلاً (" + keys.length + " زراً: " + keys.join(",") + ")", keys.length >= 7 && keys.every(k => new RegExp("tab-" + k).test(R.pins[k].open)), R.pins);
    t("المالية: مؤشر الأرباح في الرئيسية = حساب الأرباح نفسه (computeFinance) بلا تقريب مختلف", R.fin.kpi !== "" && Math.abs(+R.fin.kpi - +R.fin.cf) <= 1, R.fin);
    t("المالية: بلا أخطاء JS أثناء التنقل", errs.length === 0, errs);
    await b.close();
  }

  /* ═══ 3) حالات الفراغ والخطأ والبيانات التالفة ═══ */
  {
    const { b, p, errs } = await open({ viewport: { width: 1366, height: 900 } }, "glass", "ar");
    await p.evaluate(SEED);
    const R = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), txt = () => document.getElementById("ahome").textContent.replace(/\s+/g, " "), o = {};
      const junk = s => (s.match(/NaN|undefined|null|Infinity|Invalid Date|\[object/g) || []);
      const render = async () => { AdminHome.render(); await wait(500); return txt(); };
      const save = { orders: Admin.orders, products: Admin.products, cf: Admin.computeFinance, ac: Admin.adAllCamps, as: Admin.adSummary, fin: Admin.fin };
      Admin.orders = []; Admin.products = []; let s = await render(); o.empty = { junk: junk(s), msg: /لا طلبات/.test(s), n: document.querySelectorAll("#ahome .fo-kpis .kpi").length };
      Admin.orders = null; Admin.products = undefined; s = await render(); o.nullData = { junk: junk(s), n: document.querySelectorAll("#ahome .fo-kpis .kpi").length };
      Admin.orders = save.orders; Admin.products = save.products;
      Admin.computeFinance = () => { throw new Error("boom"); }; s = await render(); o.finThrows = { junk: junk(s), n: document.querySelectorAll("#ahome .fo-kpis .kpi").length, profitCard: /الربح الصافي المحقق/.test(s) }; Admin.computeFinance = save.cf;
      Admin.adAllCamps = () => { throw new Error("boom"); }; s = await render(); o.adThrows = { junk: junk(s), n: document.querySelectorAll("#ahome .fo-kpis .kpi").length }; Admin.adAllCamps = save.ac;
      Admin.orders = [{ id: "B1" }, { id: "B2", date: "not-a-date", total: "abc", items: null, phone: 123, status: "??" }, { id: "B3", date: new Date().toISOString(), total: NaN, subtotal: undefined, items: 5, name: null, status: "livree" }, null].concat(save.orders.slice(0, 5));
      s = await render(); o.corrupt = { junk: junk(s), n: document.querySelectorAll("#ahome .fo-kpis .kpi").length };
      Admin.orders = save.orders; s = await render(); o.restored = { junk: junk(s), n: document.querySelectorAll("#ahome .fo-kpis .kpi").length };
      return o;
    });
    t("الحالات: فارغ (بلا طلبات ولا منتجات) يعرض رسائل فراغ واضحة بلا NaN/undefined", R.empty.junk.length === 0 && R.empty.msg && R.empty.n >= 4, R.empty);
    t("الحالات: بيانات لم تُحمَّل بعد (null/undefined) لا تكسر الرئيسية", R.nullData.junk.length === 0 && R.nullData.n >= 4, R.nullData);
    t("الحالات: فشل حساب الأرباح أو الحملات لا يُسقط الصفحة ولا يُظهر رقماً مزيفاً", R.finThrows.junk.length === 0 && R.finThrows.n >= 4 && !R.finThrows.profitCard && R.adThrows.junk.length === 0 && R.adThrows.n >= 4, { fin: R.finThrows, ad: R.adThrows });
    t("الحالات: طلبات تالفة (حقول ناقصة/نصوص بدل أرقام/null) لا تنتج NaN ولا تكسر العرض، وتعود الصفحة سليمة", R.corrupt.junk.length === 0 && R.corrupt.n >= 4 && R.restored.junk.length === 0, { c: R.corrupt, r: R.restored });
    t("الحالات: بلا أخطاء JS غير ملتقطة", errs.length === 0, errs);
    await b.close();
  }

  /* ═══ 4) الهاتف: لمس، تنقل، عدم تمرير أفقي، حجم الخط، أهداف اللمس (مظهران × لغتان) ═══ */
  for (const [theme, lang] of [["glass", "ar"], ["white", "ar"], ["white", "fr"]]) {
    const { b, p, errs } = await open(devices["iPhone 13"], theme, lang);
    await p.evaluate(SEED);
    const R = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], o = {};
      if (document.documentElement.lang && typeof AdminI18n !== "undefined" && localStorage.getItem("alyssum_lang") === "fr") { try { await AdminI18n.set("fr"); } catch (e) { } await wait(600); }
      const shown = () => $$('[id^="tab-"]').filter(x => !x.classList.contains("hidden") && x.offsetParent !== null).map(x => x.id);
      o.noHScroll = document.documentElement.scrollWidth <= innerWidth + 1;
      o.small = $$("#ahome *").filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && e.offsetParent !== null && parseFloat(getComputedStyle(e).fontSize) < 12.49).map(e => e.tagName + "." + String(e.className).slice(0, 16) + ":" + getComputedStyle(e).fontSize).slice(0, 6);
      const tgt = $$("#fo-bar .fo-bt, .top button, #ahome .ah-btn, #ahome .ah-nc, #ahome .fo-pill, #ahome .fo-sel").filter(e => { const r = e.getBoundingClientRect(); return e.offsetParent !== null && r.width > 0; });
      o.tiny = tgt.filter(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) < 36; }).map(e => (e.id || e.className.toString().slice(0, 18)) + ":" + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height)).slice(0, 8);
      o.bar = !!$("#fo-bar") && getComputedStyle($("#fo-bar")).display !== "none" && $("#fo-bar").getBoundingClientRect().height > 0; const bts = $$("#fo-bar .fo-bt"); o.barN = bts.length;
      o.bartab = {};
      for (const el of bts) { Admin.tab("home"); await wait(400); el.click(); await wait(800); o.bartab[(el.textContent || "").trim().slice(0, 12)] = shown().join("|"); }
      Admin.tab("home"); await wait(500);
      const pill = $("#ahome .fo-pill"); if (pill) { pill.click(); await wait(300); o.menuOpen = !!$("#ahome .fo-menu.on"); const it = $('#ahome .fo-menu [data-d="30"]'); if (it) { it.click(); await wait(500); } o.period30 = AdminHome.S.days === 30; AdminHome.S.days = 7; AdminHome.render(); await wait(400); }
      const hm = $("#top-home"); if (hm) { hm.click(); await wait(600); const sr = $(".side-nav").getBoundingClientRect(); o.drawer = document.body.classList.contains("nav-open") && sr.right > 0 && sr.left < innerWidth; document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await wait(400); o.drawerClosed = !document.body.classList.contains("nav-open"); }
      const ex = $("#top-menu"); if (ex) { ex.click(); await wait(600); o.extra = document.body.classList.contains("nx-open"); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await wait(400); o.extraClosed = !document.body.classList.contains("nx-open"); }
      const row = $("#ahome tr[data-o]"); o.rows = $$("#ahome tr[data-o]").length;
      o.cardsFit = $$("#ahome .ah-card").every(c => { const r = c.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; });
      o.noHScroll2 = document.documentElement.scrollWidth <= innerWidth + 1; return o;
    });
    const tag = "هاتف/" + theme + "/" + lang;
    t(tag + ": لا تمرير أفقي ولا بطاقة تتجاوز الشاشة ولا نص أصغر من 12.5px", R.noHScroll && R.noHScroll2 && R.cardsFit && R.small.length === 0, { h: R.noHScroll, h2: R.noHScroll2, fit: R.cardsFit, small: R.small });
    t(tag + ": أهداف اللمس (الشريط السفلي والأزرار وقائمة المقياس) ≥ 36px", R.tiny.length === 0, R.tiny);
    t(tag + ": الشريط السفلي بخمس خانات ويفتح كل منها صفحته", R.bar && R.barN === 5 && Object.values(R.bartab).every(v => /tab-/.test(v)) && new Set(Object.values(R.bartab)).size >= 4, { n: R.barN, tabs: R.bartab });
    t(tag + ": قائمة الفترة تُفتح وتغيّر الفترة، والقائمة الجانبية ودرج الإعدادات يُفتحان ويُغلقان، وصفوف الطلبات موجودة", R.menuOpen && R.period30 && R.drawer && R.drawerClosed && R.extra && R.extraClosed && R.rows >= 1, { m: R.menuOpen, p: R.period30, d: R.drawer, dc: R.drawerClosed, x: R.extra, xc: R.extraClosed, rows: R.rows });
    t(tag + ": بلا أخطاء JS", errs.length === 0, errs);
    await b.close();
  }

  /* ═══ 5) الغلاف لا يعمل داخل الإطارات (Spatial/embed) ═══ */
  {
    const { b, p, errs } = await open({ viewport: { width: 1200, height: 800 } }, "glass", "ar", "/admin.html?embed=1");
    const r = await p.evaluate(() => ({ fo: document.documentElement.classList.contains("fo-on"), bar: !!document.getElementById("fo-bar"), pins: document.querySelectorAll(".fo-pin").length }));
    t("embed: لا صنف fo-on ولا شريط سفلي ولا أزرار غلاف داخل ?embed=", !r.fo && !r.bar && r.pins === 0, r);
    await b.close();
  }
  console.log(`\n${total - bad}/${total} ✓`); process.exit(bad ? 1 : 0);
})();
