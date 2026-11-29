/* الرئيسية: حسابات كل شركة مفصولة. (1) نسب التسليم والإرجاع لكل شركة على حدة مع سطر «لم تُرسَل بعد»؛ (2) إحصائيات اليوم لكل شركة (عدد/سعر/توصيل/صافي)؛ وبشركة واحدة لا جداول. الأرقام يدوية. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1600 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), nz = s => String(s == null ? "" : s).replace(/[\s  ]+/g, " ").trim(), out = {};
    Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true }, dhd: { enabled: true } };
    Admin.products = [{ slug: "pc", title: "منتج", price: 2000, stock: 9, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }];
    const mk = (id, st, co) => ({ id, date: new Date().toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: st, note: co ? "🚚" + co + ":T" + id : "" });
    // ويكان: 4 مؤكَّدة (2 مسلَّم، 1 مرتجع، 1 في الطريق) | DHD: 2 مؤكَّدة (1 مسلَّم، 1 في الطريق) | 1 مؤكَّدة لم تُرسَل
    Admin.orders = [mk("W1", "livree", "wecan"), mk("W2", "livree", "wecan"), mk("W3", "echec", "wecan"), mk("W4", "expediee", "wecan"), mk("D1", "livree", "dhd"), mk("D2", "expediee", "dhd"), mk("U1", "confirmee", "")]; Admin.shipRaw = {};
    // إرسال اليوم: ويكان 2 (2400+2400 − توصيل 400+400) | DHD 1
    const now = Date.now(), log = { TW1: { id: "W1", co: "wecan", at: now }, TW2: { id: "W2", co: "wecan", at: now }, TD1: { id: "D1", co: "dhd", at: now } };
    if (typeof AdminYd !== "undefined") AdminYd.sentLog = () => log; Admin.carrierFee = () => 400;
    AdminHome.S.days = 30; Admin.tab("home"); await wait(800); AdminHome.render(); await wait(800);
    const rc = [...document.querySelectorAll("#ahs4 .ah-card")].find(c => /نسب التسليم والإرجاع/.test(c.textContent)), tc = [...document.querySelectorAll("#ahs1 .ah-card")].find(c => /إحصائيات اليوم/.test(c.textContent));
    const rows = e => e ? [...e.querySelectorAll(".ah-cot tbody tr")].map(r => [...r.children].map(td => nz(td.textContent)).join(" ")) : null;
    out.rates = rows(rc); out.today = rows(tc);
    // شركة واحدة فقط: لا جدول
    Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true } }; Admin.orders = Admin.orders.filter(o => !/dhd/.test(o.note)); AdminHome.render(); await wait(600);
    out.one = document.querySelectorAll("#ahome .ah-cot").length;
    return out;
  });
  // ويكان: 4 مؤكَّدة: تسليم 50% إرجاع 25% في الطريق 25% | DHD: 2: 50% 0% 50% | لم تُرسَل: 1: 0 0 100%
  t("نسب كل شركة منفصلة: ويكان 4 مؤكَّدة 50% تسليم 25% إرجاع 25% في الطريق | DHD 2: 50% 0% 50% | «لم تُرسَل بعد» 1", R.rates && R.rates.length === 3 && /wecan/i.test(R.rates[0]) && /4 50% 25% 25%/.test(R.rates[0]) && /dhd/i.test(R.rates[1]) && /2 50% 0% 50%/.test(R.rates[1]) && /لم تُرسَل بعد 1 0% 0% 100%/.test(R.rates[2]), R.rates);
  t("إحصائيات اليوم لكل شركة: ويكان 2 · 4 800 · 800 · 4 000 | DHD 1 · 2 400 · 400 · 2 000", R.today && R.today.length === 2 && /wecan/i.test(R.today[0]) && /2 4 800 دج 800 دج 4 000 دج/.test(R.today[0]) && /dhd/i.test(R.today[1]) && /1 2 400 دج 400 دج 2 000 دج/.test(R.today[1]), R.today);
  t("بشركة واحدة فقط لا تظهر جداول الفصل", R.one === 0, R.one);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
