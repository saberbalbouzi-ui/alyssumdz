/* الرئيسية ← القسم 2 «صافي شركات التوصيل والتسويات»: بيانات طلبات بأرقام الشركات الفعلية (shipRaw.fin) ومعدّلات كل شركة (codPct/retFee) والنتائج المتوقعة محسوبة يدوياً هنا (مستقلة عن الشيفرة): كل الشركات المفعّلة تظهر بمبالغها وحالاتها، والمعطَّلة لا تظهر، والمجموع صحيح، والسالب بالأحمر، والمسلَّم منفصل عن «في الطريق/المتوقع». NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1600 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const ks = Object.keys(Admin.allDeliveryCompanies()), pick = k => ks.find(x => x === k) || ks.find(x => x.indexOf(k.slice(0, 3)) === 0), yk = "yalidine", wk = pick("wecan"), zk = pick("zrexpress_app"), nk = pick("noest"), dk = pick("dhd"), ek = pick("ecom");
    Admin.deliveryCfg = { [yk]: { enabled: true, codPct: 0.75, retFee: 250 }, [wk]: { enabled: true, isDefault: true, codPct: 0.5, retFee: 0 }, [zk]: { enabled: true, codPct: 0.75, retFee: 100 }, [nk]: { enabled: true, retFee: 300 }, [dk]: { enabled: true }, [ek]: { enabled: false } };
    Admin.products = [{ slug: "pc1", title: "منتج", price: 2000, stock: 20, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }]; Admin.fin.costs = { pc1: 700 };
    const mk = (id, st, co, price, fee) => ({ id, date: new Date().toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = " + price + " DA", subtotal: price, fee: fee || 0, total: price + (fee || 0), status: st, note: "🚚" + co + ":T" + id });
    Admin.orders = [mk("Y01", "livree", yk, 2000, 500), mk("Y02", "echec", yk, 1800, 400), mk("Y03", "expediee", yk, 1500, 400),
      mk("W01", "livree", wk, 3000, 600), mk("W02", "livree", wk, 2000, 600), mk("W03", "echec", wk, 1500, 600), mk("W04", "expediee", wk, 1000, 500),
      mk("Z01", "livree", zk, 2500, 450), mk("Z02", "echec", zk, 1500, 450), mk("N01", "echec", nk, 1500, 400), mk("E01", "livree", ek, 1000, 300)];
    /* الحالة الفعلية تأتي من حالة الطرد عند الشركة (raw) متى وُجدت أرقام فعلية (fin): «Livré» ⟵ مسلَّم، «Retourné au vendeur» ⟵ مرتجع، غير ذلك ⟵ في الطريق */
    Admin.shipRaw = { Y01: { raw: "Livré", fin: { fee: 500, price: 2000, tp: 1, tr: 0 } }, Y02: { raw: "Retourné au vendeur", fin: { fee: 0, price: 1800, tp: 1, tr: 250 } }, Y03: { raw: "En livraison", fin: { fee: 400, price: 1500, tp: 1, tr: 0 } },
      W01: { raw: "Livré", fin: { fee: 600, price: 3000 } }, W02: { raw: "Livré", fin: { fee: 600, price: 2000, tp: 0.5 } }, W04: { raw: "En livraison", fin: { fee: 500, price: 1000 } }, Z01: { raw: "Livré", fin: { fee: 450, price: 2500, tp: 0.75 } } };
    /* مصدر بيانات ياليدين: قائمة طرودها المحمَّلة (طرد غير موجود فيها لا يدخل التسوية بتصميم الصفحة) */
    AdminYd.S.rows = ["TY01", "TY02", "TY03"].map(x => ({ tracking: x }));
    await AdminPayments.load(); AdminHome.S.days = 30; AdminHome.render(); await new Promise(r => setTimeout(r, 800));
    const cards = [...document.querySelectorAll("#ahs2 .ah-pc")].map(c => ({ name: c.querySelector("b").textContent.trim(), text: c.textContent.replace(/[\s  ]+/g, " ").trim(), red: !!c.querySelector('strong[style*="fca5a5"]') }));
    const head = document.querySelector("#ahs2 .ah-card h3").textContent.replace(/[\s  ]+/g, " ").trim();
    return { cards, head, names: { yk, wk, zk, nk, dk, ek }, sec: document.querySelector("#ahs2 .ah-st").textContent.trim(), btn: !!document.querySelector('#ahs2 [data-go="payments"]') };
  });
  const find = re => R.cards.find(c => re.test(c.name)) || { text: "", name: "", red: false };
  const Y = find(/yalidine/i), W = find(/wecan/i), Z = find(/zr/i), N = find(/noest/i), D = find(/dhd/i), E = find(/e-?com/i);
  const n = (v) => String(v).replace(/(\d)(?=(\d{3})+$)/g, "$1 ");      // 1730 -> "1 735"
  const has = (c, ...xs) => xs.every(x => c.text.includes(x));
  // الأرقام المتوقعة (يدوية): ياليدين (COD من الإعداد 0.75٪ لا من الطرد: 2000−500−15=1485 ثم −250) = 1735 | محصَّل 2500 | في الطريق 1 بـ1900 وصافيه 1485
  t("ياليدين: الصافي 1 735 (1 مسلَّم · 1 مرتجع)، المحصَّل 2 500، في الطريق 1 · 1 900، المتوقع 1 489 (COD 0.75٪ من الإعداد)", has(Y, "1 735", "1 مسلَّم", "1 مرتجع", "2 500", "في الطريق 1", "1 900", "الصافي المتوقع 1 489"), Y);
  // ويكان: (3600−600−15=2985)+(2600−600−10=1990)+0=4975 | محصَّل 6200 | في الطريق 1 بـ1500 وصافيه 1500−500−5=995 | رسم الإرجاع 0 كما ضُبط
  t("ويكان (COD 0.5٪، إرجاع 0): الصافي 4 975 (2 مسلَّم · 1 مرتجع)، المحصَّل 6 200، في الطريق 1 · 1 500، المتوقع 995", has(W, "4 975", "2 مسلَّم", "1 مرتجع", "6 200", "في الطريق 1", "1 500", "الصافي المتوقع 995"), W);
  // ZR: 2950−450−18.75=2481.25 ثم إرجاع 100 ⟵ 2381.25 | محصَّل 2950
  t("ZR Express (COD 0.75٪، إرجاع 100): الصافي 2 381 (1 مسلَّم · 1 مرتجع) والمحصَّل 2 950 بلا «في الطريق»", has(Z, "2 381", "1 مسلَّم", "1 مرتجع", "2 950") && !/في الطريق/.test(Z.text), Z);
  t("Noest (مرتجع واحد برسم 300): الصافي −300 بالأحمر (0 مسلَّم · 1 مرتجع)", /300/.test(N.text) && /-|−/.test(N.text) && N.red && has(N, "0 مسلَّم", "1 مرتجع"), N);
  t("DHD (مفعَّلة بلا طلبات) تظهر «لا مستحقات»، و«e-com» المعطَّلة لا تظهر ولو لها طلب", has(D, "لا مستحقات") && !E.name, { D, E });
  t("المجموع = 1735 + 4975 + 2381.25 − 300 = 8 791 (تُستثنى المعطَّلة)", /المجموع 8 791/.test(R.head), R.head);
  t("القسم 2: العنوان وزر «تفاصيل الدفع» بوجهة payments، وياليدين أولاً", R.sec === "صافي شركات التوصيل والتسويات" && R.btn && /yalidine/i.test(R.cards[0].name), { sec: R.sec, btn: R.btn, first: R.cards[0] && R.cards[0].name });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
