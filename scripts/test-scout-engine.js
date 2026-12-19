/* محرك تأهيل المنتجات (ScoutEngine): سلوك + اتساق مع حسابات الماسح الحالية + استقلال المنتجات + تشغيل بلا شبكة. */
const fs = require("fs"), path = require("path");
const AS = require("../assets/js/admin-sourcing.js"), T = AS._t, E = require("../assets/js/scout-engine.js");
E.useCalc(T.calc);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("✗ " + m); } else console.log("✓ " + m); };
const G = { target: 10000, goal: 100000, EUR: 278.5, USD: 255, AED: 63.5 };
const P = (o) => E.cleanProfile(Object.assign({}, E.DEFAULT_PROFILE(), o));
const it = (o) => Object.assign({ market: "FR", shipId: "porsay", buy: 84, weight: 200, sell: 52000, card: "redotpay" }, o);
const st = (item, prof, set) => E.evaluate(item, prof || P({}), set || E.DEFAULT_SETTINGS(), G);

/* 0) لا انجراف عن الماسح */
ok(JSON.stringify(E.DEFAULT_F()) === JSON.stringify(T.DEF_F()), "DEFAULT_F مطابق حرفياً لـ DEF_F في الماسح");
ok(JSON.stringify(E.DEFAULT_G()) === JSON.stringify(T.DEF_G()), "DEFAULT_G مطابق لـ DEF_G في الماسح");

/* 1) الاتساق: بلا تكاليف بيع مفعّلة، الربح والتكلفة = calc حرفياً (4050 حالة من اللقطة الذهبية) */
{
  let cnt = 0, diff = 0; const prof = P({ maxWeight: 0, minNetProfit: 0, packaging: 0, delivery: 0, ads: 0, returnsPct: 0 });
  for (const market of Object.keys(T.MARKETS)) for (const ship of T.MARKETS[market].ship.map(s => s.id)) for (const card of ["redotpay", "paypal_auto", "wise_paysera", "payoneer", "custom"])
    for (const buy of [12.5, 84, 389, 900]) for (const sell of [41000, 82000]) {
      const f = Object.assign(T.DEF_F(), { market, shipId: ship, card, buy, sell, weight: 300, customShip: 1200, customFee: 3.5 });
      const c = T.calc(f, G), r = E.evaluate({ f }, prof, E.DEFAULT_SETTINGS(), G); cnt++;
      if (r.figures.landed !== Math.round(c.landed) || r.figures.net !== Math.round(c.profit) || r.scout.verdict !== c.verdict) diff++;
    }
  ok(diff === 0, "التكلفة الواصلة والربح الصافي والحكم = calc() حرفياً في " + cnt + " حالة (بلا تكاليف بيع مفعّلة)");
}

/* 2) الوزن */
ok(st(it({ weight: 0 })).status === "needs_check" && st(it({ weight: 0 })).need.includes("weight"), "وزن مجهول مع حدّ أقصى مفعَّل ← يحتاج تحققاً (لا يُعتبر مؤهلاً)");
ok(st(it({ weight: 0 }), P({ maxWeight: 0 })).status === "qualified", "وزن مجهول بلا حدّ وزن ← لا يمنع التأهيل");
ok(st(it({ weight: 900 })).status === "rejected", "وزن فوق الحد ← غير مؤهل");
ok(st(it({ weight: 0, sell: 100 })).status === "rejected", "شرط فاشل (ربح) يغلب نقص الوزن: غير مؤهل وليس يحتاج تحققاً");
ok(st(it({ weight: 600 })).rules.find(r => r.id === "weight").state === "pass", "الوزن = الحد بالضبط ← ينجح");

/* 3) السعر والربح */
{
  const base = st(it({})), net = base.figures.net;
  ok(net != null && st(it({}), P({ minNetProfit: net })).status === "qualified", "ربح صافي = الحد الأدنى بالضبط ← مؤهل");
  ok(st(it({}), P({ minNetProfit: net + 1 })).status === "rejected", "ربح أقل بدينار واحد ← غير مؤهل");
  ok(st(it({ sell: 0 })).status === "needs_check" && st(it({ sell: 0 })).need.includes("net_profit"), "بلا سعر بيع مع شرط ربح ← يحتاج تحققاً");
  const t = st(it({ sell: 0 }), P({ targetSell: 52000 }));
  ok(t.status === "qualified" && t.figures.sellSrc === "estimated" && t.warnings.some(w => w.id === "sell_estimated"), "سعر البيع المستهدف يُستعمل كتقدير ويُوسَم estimated مع تنبيه");
  ok(st(it({ buy: 0 }), P({ minBuy: 1000 })).need.includes("buy_min"), "سعر شراء غير مُدخل مع حد أدنى للشراء ← يحتاج تحققاً");
  ok(st(it({}), P({ maxBuy: 1000 })).status === "rejected", "سعر الشراء فوق الحد الأقصى ← غير مؤهل");
  ok(st(it({}), P({ maxLanded: 100000 })).status === "qualified" && st(it({}), P({ maxLanded: 5000 })).status === "rejected", "حد التكلفة الواصلة يعمل في الاتجاهين");
  const m = st(it({}), P({ minMargin: 10, minNetProfit: 0 })); ok(m.figures.margin > 10 && m.status === "qualified", "هامش الربح % محسوب من سعر البيع ويُطبَّق");
  ok(st(it({}), P({ minMargin: 99, minNetProfit: 0 })).status === "rejected", "هامش أقل من المطلوب ← غير مؤهل");
}

/* 4) تكاليف البيع تُخصم من الربح الصافي بدقة */
{
  const a = st(it({}), P({ minNetProfit: 0 })), b = st(it({}), P({ minNetProfit: 0, packaging: 300, delivery: 600, ads: 1500, returnsPct: 5 }));
  const expect = a.figures.net - (300 + 600 + 1500 + Math.round(52000 * 0.05));
  ok(Math.abs(b.figures.net - expect) <= 1, "الربح الصافي = الربح قبل التكاليف − (تغليف + توصيل + إعلان + مرتجعات 5%): " + b.figures.net + " ≈ " + expect);
  ok(b.figures.landedBase === a.figures.landedBase && b.figures.landed > a.figures.landed, "التكلفة الأساسية لا تتغير وتكاليف البيع تُضاف على حدة");
}

/* 5) الجمارك التقديرية: قابلة للتعديل ولا توقف الحساب */
{
  const big = it({ market: "CN", shipId: "free", buy: 300 }), off = st(big, P({ minNetProfit: 0 }));
  ok(off.figures.customs.rule === null && off.warnings.some(w => w.id === "customs_unverified") && off.status === "qualified", "قيمة عالية بلا قاعدة جمركية ← تنبيه غير مانع، والحساب والتأهيل يستمران");
  const S = E.cleanSettings({ customsRules: [{ id: "x", on: true, market: "CN", ship: "*", cat: "*", minValue: 50000, pct: 20 }] }), on = st(big, P({ minNetProfit: 0 }), S);
  ok(on.figures.customs.rule === "x" && on.figures.extras.customs === Math.round(on.figures.base * 0.2) && on.figures.customs.src === "estimated", "قاعدة جمركية مفعّلة تُحتسب (20% من قيمة الشراء) وتُوسَم estimated");
  ok(on.figures.net === off.figures.net - on.figures.extras.customs, "الجمارك تخفض الربح الصافي بمقدارها بالضبط");
  const S2 = E.cleanSettings({ customsRules: [{ id: "y", on: true, market: "CN", ship: "*", cat: "ساعات", minValue: 0, pct: 10 }] });
  ok(st(Object.assign({}, big, { cat: "هواتف" }), P({ minNetProfit: 0 }), S2).figures.customs.rule === null && st(Object.assign({}, big, { cat: "ساعات" }), P({ minNetProfit: 0 }), S2).figures.customs.rule === "y", "القاعدة حسب فئة المنتج تطابق فئتها فقط");
  ok(st(it({ market: "FR", shipId: "porsay" }), P({ minNetProfit: 0 }), S).figures.customs.rule === null, "القاعدة حسب السوق لا تُطبَّق على سوق آخر");
  ok(E.DEFAULT_SETTINGS().customsRules.every(r => r.on === false), "القاعدة الافتراضية القديمة (30%) معطّلة افتراضياً كي لا تتغير الأرقام الحالية");
}

/* 6) وسائل الدفع المخصصة */
{
  const S = E.cleanSettings({ customCards: [{ id: "bk", label: "بطاقة مخصصة", feePct: 2, fixed: 250 }] });
  const r = st(it({ pay: "bk" }), P({ minNetProfit: 0 }), S), ref = T.calc(Object.assign(T.DEF_F(), it({}), { card: "custom", customFee: 2 }), G);
  ok(Math.abs(r.figures.landed - Math.round(ref.landed + 250)) <= 1 && r.figures.extras.payFixed === 250 && r.figures.cardPct === 2, "وسيلة دفع مخصصة: نسبة 2% عبر calc + رسم ثابت 250 دج كتكلفة بيع");
  ok(st(it({ pay: "غير-موجودة" })).figures.cardPct === T.cardPct("redotpay", "EUR"), "وسيلة دفع غير معرّفة تعود للبطاقة الحالية بلا خطأ");
}

/* 7) شحن مخصص بلا قيمة */
ok(st(it({ shipId: "custom", customShip: 0 })).status === "needs_check" && st(it({ shipId: "custom", customShip: 0 })).need.includes("shipping"), "شحن «مخصص» بلا تكلفة ← يحتاج تحققاً");
ok(st(it({ shipId: "custom", customShip: 1500 })).status === "qualified", "شحن مخصص بتكلفة مُدخلة ← لا مانع");

/* 8) استقلال المنتجات وإعادة التصفية */
{
  const items = [it({ id: 1 }), it({ id: 2, weight: 900 }), it({ id: 3, weight: 0 }), it({ id: 4, sell: 5000 })];
  const all = E.evaluateAll(items, P({}), E.DEFAULT_SETTINGS(), G);
  ok(all.results.every((r, i) => JSON.stringify(r.res) === JSON.stringify(st(items[i]))), "نتيجة كل منتج في القائمة = نتيجته منفرداً (لا تأثير متبادل)");
  ok(all.counts.qualified === 1 && all.counts.rejected === 2 && all.counts.needs_check === 1 && all.counts.total === 4, "العدّادات: 1 مؤهل · 2 غير مؤهل · 1 يحتاج تحققاً");
  const re = E.evaluateAll(items, P({ maxWeight: 1000 }), E.DEFAULT_SETTINGS(), G); ok(re.results[1].res.status !== "rejected" || re.results[1].res.rules.find(r => r.id === "weight").state === "pass", "تعديل الشروط ثم إعادة التقييم يغيّر النتائج (900 غ تنجح عند حد 1000)");
  ok(JSON.stringify(items[0]) === JSON.stringify(it({ id: 1 })), "التقييم لا يغيّر المنتج الأصلي");
  const saved = { id: 9, name: "x", f: Object.assign(T.DEF_F(), { buy: 84, sell: 52000, weight: 200 }) }; ok(st(saved).status === "qualified", "منتج محفوظ من الماسح (شكل alyssum_src_saved: {f}) يُقيَّم مباشرة");
}

/* 9) الحالة المحفوظة: ملفات متعددة */
{
  const mem = {}, store = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  let s = E.loadState(store); ok(s.profiles.length === 1 && s.active === s.profiles[0].id, "بلا حالة محفوظة: ملف أساسي واحد نشط");
  s.profiles.push(E.cleanProfile({ id: "cheap", name: "ميزانية صغيرة", maxWeight: 300, maxBuy: 20000, minNetProfit: 5000 })); s.active = "cheap";
  ok(E.saveState(store, s), "حفظ الحالة"); const s2 = E.loadState(store);
  ok(s2.profiles.length === 2 && s2.active === "cheap" && s2.profiles[1].maxBuy === 20000, "أكثر من ملف شروط يُحفظ ويُستعاد مع الملف النشط");
  mem[E.KEY] = "{مكسور"; const s3 = E.loadState(store); ok(s3.profiles.length === 1, "تخزين تالف ← يعود للافتراضي بلا استثناء");
  mem[E.KEY] = JSON.stringify({ active: "zz", profiles: [{ id: "a", maxWeight: -5, minNetProfit: "abc" }, { id: "a" }] }); const s4 = E.loadState(store);
  ok(s4.profiles[0].maxWeight === 0 && s4.profiles[0].minNetProfit === 0 && new Set(s4.profiles.map(p => p.id)).size === 2 && s4.active === s4.profiles[0].id, "قيم شاذة تُنقّى، المعرّفات المكررة تُفكّ، ملف نشط غير موجود يعود للأول");
}

/* 9ب) منتج محلي (مورد جزائري بالدينار) */
{
  const loc = (o) => Object.assign({ local: true, buy: 30000, ship: 0, weight: 300, sell: 52000 }, o), P2 = P({ minNetProfit: 10000 });
  const r = st(loc({}), P2); ok(r.figures.landed === 30000 && r.figures.net === 22000 && r.figures.cardPct === 0 && r.figures.extras.customs === 0 && r.status === "qualified" && r.scout === null, "منتج محلي: بلا صرف ولا عمولة بطاقة ولا جمارك؛ الربح = بيع − شراء");
  ok(st(loc({ ship: 1500 }), P2).figures.net === 20500, "شحن المورد المُدخل يُضاف للتكلفة");
  ok(st(loc({ sell: 0 }), P2).status === "needs_check", "محلي بلا سعر بيع ← يحتاج تحققاً (لا نخمّن هامش التاجر)");
  ok(st(loc({ weight: 0 }), P2).need.includes("weight"), "محلي بوزن مجهول وحدّ وزن ← يحتاج تحققاً");
  const S = E.cleanSettings({ customsRules: [{ id: "z", on: true, market: "*", ship: "*", cat: "*", minValue: 0, pct: 50 }] });
  ok(st(loc({}), P2, S).figures.extras.customs === Math.round(30000 * 0.5), "قاعدة جمارك عامة (*) تنطبق على المحلي إن فُعِّلت صراحةً (قرار المستخدم)");
  const pk = P({ minNetProfit: 0, packaging: 500, delivery: 700, returnsPct: 2 }); const q = st(loc({}), pk);
  ok(q.figures.net === 52000 - 30000 - 500 - 700 - 1040, "تكاليف البيع نفسها تُخصم من المحلي بالطريقة نفسها");
}

/* 10) بلا شبكة ولا DOM */
{
  const src = fs.readFileSync(path.join(__dirname, "..", "assets/js/scout-engine.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok(!/\bfetch\b|XMLHttpRequest|document\.|localStorage|WebSocket|navigator\./.test(src), "المحرك نقي: لا fetch ولا DOM ولا localStorage مباشرة (التخزين يُحقَن)");
}
console.log(bad ? "\nFAILED " + bad + "/" + n : "\nALL OK " + n); process.exit(bad ? 1 : 0);
