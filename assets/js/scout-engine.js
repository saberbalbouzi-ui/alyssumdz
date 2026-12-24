/* ScoutEngine — محرك تأهيل المنتجات (Product Qualification Engine) لـ«ماسح المنتجات المربحة».
   دوال نقية بلا شبكة ولا DOM: يعمل في المتصفح وفي Node. لا يكرّر حسابات الماسح: التكلفة الأساسية تأتي من calc() نفسها
   (AdminSourcing._t.calc) وتُحقَن، ثم يُضيف المحرك تكاليف البيع الاختيارية (جمارك تقديرية، تغليف، توصيل، إعلان، مرتجعات، رسم دفع ثابت)
   وقيمها الافتراضية صفر، فيتطابق الربح الصافي مع calc().profit تماماً عندما لا تُفعَّل.
   القرار ثلاثي: qualified (مؤهل) · rejected (غير مؤهل) · needs_check (يحتاج تحققاً: نقصت بيانات أساسية لشرط مفعَّل).
   أي شرط فاشل يعني rejected مهما نقص غيره. المحرك لا يُنتج نصوصاً: يُعيد معرّفات قواعد وقيماً ليُرسمها كل واجهة بلغتها.
   كل قيمة تحمل أصلها: entered (أدخلها المستخدم/التُقطت) · actual (مؤكَّدة من مصدر فحص) · estimated (تقدير) · default (افتراض قابل للتعديل). */
(function (root, factory) {
  const E = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = E;
  if (root) root.ScoutEngine = E;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function () {
  "use strict";
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const pos = v => { const n = num(v); return n > 0 ? n : 0; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, num(v)));
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
  const KEY = "alyssum_src_profiles";

  /* نسخة طبق الأصل من DEF_F في الماسح؛ اختبار التطابق يحرس الانجراف */
  const DEFAULT_F = () => ({ market: "FR", shipId: "porsay", customShip: 0, name: "", brand: "", buy: 0, buffer: 500, sell: 0, weight: 0, realDisc: "no", wholesaler: "medium", customs: "safe", storeType: "normal", feedback: 0, rating: 0, sales: 0, photo: false, card: "redotpay", customFee: 3 });
  const DEFAULT_G = () => ({ target: 10000, goal: 100000, EUR: 278.5, USD: 255, AED: 63.5 });

  /* ───────── ملف الشروط (Profile) ───────── */
  const DEFAULT_PROFILE = () => ({
    id: "default", name: "الملف الأساسي",
    maxWeight: 600,      /* غرام؛ 0 = بلا حد */
    minBuy: 0, maxBuy: 0, /* سعر الشراء بالدينار قبل العمولة والشحن؛ 0 = بلا حد */
    maxLanded: 0,        /* التكلفة الواصلة الكلية؛ 0 = بلا حد */
    minNetProfit: 10000, /* الربح الصافي الأدنى لكل عملية بيع (بعد تكاليف البيع المفعّلة)؛ 0 = بلا حد */
    minMargin: 0,        /* هامش الربح الأدنى % من سعر البيع؛ 0 = بلا حد */
    targetSell: 0,       /* سعر بيع مستهدف يُستعمل (كتقدير) إذا لم يُدخل المنتج سعر بيع؛ 0 = بلا */
    packaging: 0, delivery: 0, ads: 0, returnsPct: 0 /* تكاليف البيع لكل قطعة (دج) ونسبة احتياطي المرتجعات % من سعر البيع */
  });
  function cleanProfile(p) {
    const d = DEFAULT_PROFILE(), o = p && typeof p === "object" ? p : {};
    return {
      id: str(o.id || d.id, 40) || d.id, name: str(o.name || d.name, 60) || d.name,
      maxWeight: clamp(o.maxWeight == null ? d.maxWeight : o.maxWeight, 0, 100000), minBuy: clamp(o.minBuy, 0, 1e9), maxBuy: clamp(o.maxBuy, 0, 1e9), maxLanded: clamp(o.maxLanded, 0, 1e9),
      minNetProfit: clamp(o.minNetProfit == null ? d.minNetProfit : o.minNetProfit, 0, 1e9), minMargin: clamp(o.minMargin, 0, 100), targetSell: clamp(o.targetSell, 0, 1e9),
      packaging: clamp(o.packaging, 0, 1e7), delivery: clamp(o.delivery, 0, 1e7), ads: clamp(o.ads, 0, 1e7), returnsPct: clamp(o.returnsPct, 0, 100)
    };
  }

  /* ───────── الإعدادات المشتركة بين الملفات: قواعد الجمارك التقديرية + وسائل الدفع المخصصة ───────── */
  /* القاعدة الأولى = الافتراض القديم في «الجزائر × فرنسا» (30% فوق 50000 دج). مكتوبة هنا كإعداد قابل للتعديل لا كحساب، وهي معطَّلة افتراضياً. */
  const DEFAULT_SETTINGS = () => ({
    customsRules: [{ id: "dz-direct-50k", on: false, market: "CN", ship: "*", cat: "*", minValue: 50000, pct: 30, note: "تقدير قديم بلا مصدر قانوني" }],
    customCards: [], /* { id, label, feePct, fixed } — fixed بالدينار يُضاف لكل قطعة */
    G: {}            /* تجاوز اختياري لأسعار الصرف/الهدف: يغلب قيم الماسح */
  });
  function cleanSettings(s) {
    const d = DEFAULT_SETTINGS(), o = s && typeof s === "object" ? s : {};
    const rules = Array.isArray(o.customsRules) ? o.customsRules : d.customsRules;
    const cards = Array.isArray(o.customCards) ? o.customCards : [];
    const G = {}; ["EUR", "USD", "AED", "target", "goal"].forEach(k => { const v = pos(o.G && o.G[k]); if (v) G[k] = v; });
    return {
      customsRules: rules.slice(0, 40).map((r, i) => ({ id: str(r && r.id || "r" + i, 40), on: !!(r && r.on), market: str(r && r.market || "*", 12) || "*", ship: str(r && r.ship || "*", 20) || "*", cat: str(r && r.cat || "*", 40) || "*", minValue: clamp(r && r.minValue, 0, 1e9), pct: clamp(r && r.pct, 0, 200), note: str(r && r.note, 120) })),
      customCards: cards.slice(0, 20).map((c, i) => ({ id: str(c && c.id || "cc" + i, 40), label: str(c && c.label, 40), feePct: clamp(c && c.feePct, 0, 30), fixed: clamp(c && c.fixed, 0, 1e6) })).filter(c => c.label),
      G
    };
  }
  /* أول قاعدة مفعَّلة تطابق (السوق/الشحن/الفئة تقبل «*») */
  function customsFor(settings, f, cat, baseDzd) {
    for (const r of settings.customsRules) {
      if (!r.on) continue;
      if (r.market !== "*" && r.market !== f.market) continue;
      if (r.ship !== "*" && r.ship !== f.shipId) continue;
      if (r.cat !== "*" && r.cat !== cat) continue;
      if (baseDzd >= r.minValue) return { amount: baseDzd * r.pct / 100, rule: r.id, pct: r.pct };
    }
    return { amount: 0, rule: null, pct: 0 };
  }

  /* ───────── المنتج ───────── */
  /* يحوّل بيانات منتج (نموذج الماسح f أو منتج يدوي) إلى نموذج للحساب. لا يغيّر الأصل. */
  function toForm(item, settings) {
    const f = Object.assign(DEFAULT_F(), item && item.f ? item.f : item || {});
    let fixed = 0;
    const cc = item && item.pay && settings.customCards.find(c => c.id === item.pay);
    if (cc) { f.card = "custom"; f.customFee = cc.feePct; fixed = cc.fixed; }
    return { f, fixed };
  }

  let _calc = null;
  function useCalc(fn) { _calc = fn; }
  const getCalc = c => c || _calc || (typeof AdminSourcing !== "undefined" && AdminSourcing._t && AdminSourcing._t.calc) || null;

  /* التقييم الكامل لمنتج واحد؛ مستقل تماماً عن غيره */
  /* منتج محلي (مورد جزائري): السعر بالدينار مباشرة بلا صرف ولا عمولة بطاقة؛ التكلفة = سعر الشراء + شحن المورد المُدخل + هامش اختياري.
     نفس القواعد وتكاليف البيع تُطبَّق، فتتسق نتائج المورد المحلي والمستورد في بطاقة واحدة. */
  const localCalc = it => { const base = pos(it.buy), ship = pos(it.ship); return { base, fee: 0, ship, landed: base + ship + pos(it.buffer), over50: false, pct: 0, verdict: null, passed: null }; };
  function evaluate(item, profile, settings, G, calcFn) {
    const local = !!(item && item.local), calc = local ? null : getCalc(calcFn); if (!local && !calc) throw new Error("ScoutEngine: لا calc");
    const P = cleanProfile(profile), S = cleanSettings(settings), g = Object.assign(DEFAULT_G(), G || {}, S.G);
    const { f, fixed } = local ? { f: Object.assign(DEFAULT_F(), { market: "DZ", shipId: "local", buy: item.buy, weight: item.weight, sell: item.sell, buffer: pos(item.buffer) }), fixed: 0 } : toForm(item, S), src = (item && item.src) || {}, cat = str(item && item.cat || "", 40);
    const c = local ? localCalc(item) : calc(f, g);
    /* سعر البيع: المُدخل أولاً، ثم المستهدف في الملف (تقدير) */
    const entSell = pos(f.sell), sell = entSell || P.targetSell, sellSrc = entSell ? (src.sell || "entered") : (P.targetSell ? "estimated" : null);
    const cu = customsFor(S, f, cat, c.base);
    const returns = sell ? sell * P.returnsPct / 100 : 0;
    const extras = { customs: cu.amount, packaging: P.packaging, delivery: P.delivery, ads: P.ads, payFixed: fixed, returns };
    const extrasTotal = Object.keys(extras).reduce((a, k) => a + extras[k], 0);
    const landedAll = c.landed + extrasTotal;
    const net = sell ? sell - landedAll : null, margin = sell ? net / sell * 100 : null, roi = sell && landedAll > 0 ? net / landedAll * 100 : null;
    const w = pos(f.weight), weightSrc = w ? (src.weight || "entered") : null;
    const rules = [], need = [];
    const add = (id, enabled, state, v, limit, extra) => { if (enabled) { rules.push(Object.assign({ id, state, v, limit }, extra || {})); if (state === "unknown") need.push(id); } };
    add("weight", P.maxWeight > 0, w ? (w <= P.maxWeight ? "pass" : "fail") : "unknown", w || null, P.maxWeight, { src: weightSrc });
    const hasBuy = pos(f.buy) > 0;
    add("buy_min", P.minBuy > 0, hasBuy ? (c.base >= P.minBuy ? "pass" : "fail") : "unknown", hasBuy ? Math.round(c.base) : null, P.minBuy);
    add("buy_max", P.maxBuy > 0, hasBuy ? (c.base <= P.maxBuy ? "pass" : "fail") : "unknown", hasBuy ? Math.round(c.base) : null, P.maxBuy);
    add("landed_max", P.maxLanded > 0, hasBuy ? (landedAll <= P.maxLanded ? "pass" : "fail") : "unknown", hasBuy ? Math.round(landedAll) : null, P.maxLanded);
    const shipUnknown = !local && f.shipId === "custom" && !(pos(f.customShip) > 0);
    add("shipping", shipUnknown, "unknown", null, null);
    const canProfit = hasBuy && sell > 0;
    add("net_profit", P.minNetProfit > 0, canProfit ? (net >= P.minNetProfit ? "pass" : "fail") : "unknown", canProfit ? Math.round(net) : null, P.minNetProfit, { src: sellSrc });
    add("margin", P.minMargin > 0, canProfit ? (margin >= P.minMargin ? "pass" : "fail") : "unknown", canProfit ? Math.round(margin * 10) / 10 : null, P.minMargin, { src: sellSrc });
    const status = rules.some(r => r.state === "fail") ? "rejected" : (rules.some(r => r.state === "unknown") ? "needs_check" : "qualified");
    /* تنبيه غير مانع: قيمة عالية بلا قاعدة جمركية فعّالة → الجمارك غير مُحتسَبة (تقدير 0) */
    const warnings = [];
    if (c.over50 && !cu.rule) warnings.push({ id: "customs_unverified" });
    if (sellSrc === "estimated") warnings.push({ id: "sell_estimated" });
    if (src.weight === "estimated") warnings.push({ id: "weight_estimated" });
    return {
      status, rules, need, warnings,
      figures: {
        base: Math.round(c.base), fee: Math.round(c.fee), ship: Math.round(c.ship), buffer: Math.round(num(f.buffer)), extras: Object.keys(extras).reduce((o, k) => (o[k] = Math.round(extras[k]), o), {}), extrasTotal: Math.round(extrasTotal),
        landedBase: Math.round(c.landed), landed: Math.round(landedAll), sell: sell ? Math.round(sell) : null, sellSrc, net: net == null ? null : Math.round(net), margin: margin == null ? null : Math.round(margin * 10) / 10, roi: roi == null ? null : Math.round(roi * 10) / 10,
        customs: { rule: cu.rule, pct: cu.pct, src: cu.rule ? "estimated" : null }, cardPct: c.pct, weight: w || null, weightSrc, shipSrc: local ? (pos(item.ship) > 0 ? "entered" : null) : (f.shipId === "custom" ? (pos(f.customShip) > 0 ? "entered" : null) : "default"), market: f.market, shipId: f.shipId, cat, local
      },
      scout: local ? null : { verdict: c.verdict, passed: c.passed, profit: Math.round(c.profit), landed: Math.round(c.landed) } /* مرجع ماسح المنتجات نفسه للاتساق */
    };
  }
  function evaluateAll(items, profile, settings, G, calcFn) {
    const results = (items || []).map(it => ({ id: it && it.id, item: it, res: evaluate(it, profile, settings, G, calcFn) }));
    const counts = { qualified: 0, rejected: 0, needs_check: 0, total: results.length };
    results.forEach(r => { counts[r.res.status]++; });
    return { results, counts };
  }

  /* ───────── الحالة المحفوظة (ملفات متعددة + إعدادات): مفتاح واحد، يُحقَن التخزين ───────── */
  function loadState(storage) {
    let o = null; try { o = JSON.parse(storage.getItem(KEY) || "null"); } catch (e) { }
    const list = (o && Array.isArray(o.profiles) ? o.profiles : []).map(cleanProfile).slice(0, 30);
    if (!list.length) list.push(DEFAULT_PROFILE());
    const seen = new Set(); list.forEach((p, i) => { while (seen.has(p.id)) p.id = p.id + "_" + i; seen.add(p.id); });
    const active = list.some(p => p.id === (o && o.active)) ? o.active : list[0].id;
    return { profiles: list, active, settings: cleanSettings(o && o.settings), items: (o && Array.isArray(o.items) ? o.items : []).slice(0, 300) };
  }
  function saveState(storage, st) {
    const out = { v: 1, active: st.active, profiles: st.profiles.map(cleanProfile), settings: cleanSettings(st.settings), items: (st.items || []).slice(0, 300) };
    try { storage.setItem(KEY, JSON.stringify(out)); return true; } catch (e) { return false; }
  }


  /* بطاقة القرار التجاري: قرار + أسباب + ثقة (من أصل كل مدخل) + مصادر البيانات. لا نصوص: معرّفات وقيم تُترجَم في الواجهة. */
  const SRC_SCORE = { entered: 1, actual: 1, default: 0.6, estimated: 0.5 }, CONF_W = { buy: 0.3, sell: 0.3, weight: 0.2, shipping: 0.1, customs: 0.1 };
  function decisionCard(item, res, profile) {
    const f = res.figures, P = cleanProfile(profile);
    const parts = [
      { field: "buy", src: f.base > 0 ? "entered" : null, value: f.base },
      { field: "sell", src: f.sellSrc, value: f.sell },
      { field: "weight", src: f.weightSrc, value: f.weight },
      { field: "shipping", src: f.shipSrc, value: f.ship },
      { field: "customs", src: f.customs.rule ? "estimated" : "default", value: f.extras.customs }
    ];
    parts.forEach(p => { p.score = p.src ? SRC_SCORE[p.src] : 0; p.w = CONF_W[p.field]; });
    const score = Math.round(parts.reduce((a, p) => a + p.score * p.w, 0) * 100) / 100, level = score >= 0.8 ? "high" : score >= 0.55 ? "medium" : "low";
    const decision = res.status === "qualified" ? "go" : res.status === "needs_check" ? "check" : "skip";
    return { decision, status: res.status, reasons: res.rules.map(r => ({ id: r.id, state: r.state, v: r.v, limit: r.limit, src: r.src || null })), need: res.need.slice(), warnings: res.warnings.map(w => w.id),
      confidence: { score, level, parts }, sources: parts.filter(p => p.src).map(p => ({ field: p.field, src: p.src, value: p.value })), profile: P.id };
  }

  return { decisionCard, KEY, DEFAULT_F, DEFAULT_G, DEFAULT_PROFILE, cleanProfile, DEFAULT_SETTINGS, cleanSettings, customsFor, toForm, useCalc, evaluate, evaluateAll, loadState, saveState };
});
