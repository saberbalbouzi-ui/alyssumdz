/* المدفوعات: كشف الدفع المستورد «المدفوع» لشركة غير ياليدين (ويكان) يُحسب «مبالغ مستلمة» لشركته (كان يظهر 0 عند تصفية ويكان لأن الكشوف كانت تُحسب لياليدين وحدها)، ولا تُحسب كشوف ويكان على ياليدين، والكشف «القادم» لا يُحسب مستلماً، والمعلَّم يدوياً غير المذكور في كشف يبقى مستلماً بلا عدّ مزدوج. الأرقام يدوية. + الرئيسية تعرض ما سُوّي بالكشوف. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1600 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    Admin.deliveryCfg = { yalidine: { enabled: true }, wecan: { enabled: true, isDefault: true }, dhd: { enabled: true } };
    Admin.products = [{ slug: "pw", title: "منتج", price: 2000, stock: 50, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }];
    const mk = (id, st, co, price) => ({ id, date: new Date().toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = " + price + " DA", subtotal: price, fee: 400, total: price + 400, status: st, note: "🚚" + co + ":T" + id });
    Admin.orders = [mk("W1", "livree", "wecan", 2000), mk("W2", "livree", "wecan", 3000), mk("W3", "livree", "wecan", 1000), mk("W4", "livree", "wecan", 1500), mk("Y1", "livree", "yalidine", 2000), mk("D1", "livree", "dhd", 1000)];
    Admin.shipRaw = {}; AdminYd.S.rows = [{ tracking: "TY1" }];
    const st = (co, net, pend) => ({ price: net + 500, del: 400, cod: 100, ret: 0, ins: 0, net, st: "Livré", co, ts: Date.now(), pend });
    Admin.ydActual = { TW1: st("wecan", 1600), TW2: st("wecan", 2600), TW4: st("wecan", 1100, "next"), TY1: st("yalidine", 1500), TD1: st("dhd", 700) };
    await AdminPayments.load();
    const T = c => AdminPayments.totals(c), C = AdminPayments.coStats().by;
    AdminHome.S.days = 30; AdminHome.render(); await new Promise(r => setTimeout(r, 600));
    const cards = [...document.querySelectorAll("#ahs2 .ah-pc")].map(c => c.textContent.replace(/[\s\u00a0\u202f]+/g, " ")), head = document.querySelector("#ahs2 .ah-card h3").textContent.replace(/[\s\u00a0\u202f]+/g, " ");
    return { cards, head, w: T("wecan").received, y: T("yalidine").received, all: T("all").received, cw: C.wecan && C.wecan.received, cwN: C.wecan && C.wecan.paidN, cy: C.yalidine && C.yalidine.received };
  });
  // ويكان: كشفان مدفوعان 1600+2600 = 4200 (TW4 «قادم» لا يُحسب، W3 بلا كشف) | ياليدين 1500 | الكل 5700
  t("ويكان: «المبالغ المستلمة» = صافي كشفيها المدفوعين 4 200 (الكشف القادم لا يُحسب)", R.w === 4200, R);
  t("ياليدين: المستلم 1 500 فقط (لا تدخل كشوف ويكان فيه)", R.y === 1500, R);
  t("الكل = 6 400 (4 200 ويكان + 1 500 ياليدين + 700 DHD) بلا عدّ مزدوج", R.all === 6400, R);
  t("جدول الشركات: ويكان مستلَم 4 200 (2 طرد) وياليدين 1 500", R.cw === 4200 && R.cwN === 2 && R.cy === 1500, R);
  const W = R.cards.find(c => /wecan/i.test(c)) || "", D = R.cards.find(c => /dhd/i.test(c)) || "";
  t("الرئيسية: بطاقة ويكان تُظهر «كشوف مدفوعة: 2 طرد · 4 200 دج»", /كشوف مدفوعة: 2 طرد · 4 200 دج/.test(W), W);
  t("الرئيسية: شركة كل مستحقاتها في كشف مدفوع (DHD) تُكتب «مُسوّى بالكشف» لا «لا مستحقات»، وعنوان البطاقة يجمع المسوّى 5 700+700 = 6 400", /مُسوّى بالكشف/.test(D) && !/لا مستحقات/.test(D) && /كشوف مدفوعة: 1 طرد · 700 دج/.test(D) && /مُسوّى بكشوف 6 400 دج/.test(R.head), { D, head: R.head });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
