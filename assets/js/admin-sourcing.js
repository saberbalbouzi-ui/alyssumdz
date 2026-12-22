/* «ماسح المنتجات المربحة» — إضافة للمالك: فحص ربحية المنتج بسبعة فلاتر مع تكلفة البطاقة والشحن، ومقارنة AliExpress فرنسا بالجزائر المباشر،
   وتجميع الطرود وصياغة إعلان الاختبار، وجدول المنتجات المحفوظة مع هدف الشهر، وتبويب «الاكتشاف التلقائي» الذي يقرأ من الخادم
   (/v1/sourcing/*: منتجات مخفّضة وسعر السوق الجزائري وفلتر الربح والتنبيهات).
   الحسابات دوال نقية (تُختبر بـ _t)؛ الحالة تُحفظ بالمفاتيح alyssum_src_* (تُزامَن عبر PrivSync). استخراج بيانات المنتج من لقطة أو نص
   يمرّ بالخدمة الذكية الموجودة (AiProxy) فلا مفتاح في المتصفح. كل نص ثابت عربي ليُترجَم بالقاموس. */
const AdminSourcing = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tr = s => { try { return typeof AdminI18n !== "undefined" && AdminI18n.t ? AdminI18n.t(s) : s; } catch (e) { return s; } };
  const toast = t => { try { if (typeof Admin !== "undefined" && Admin.toast) return Admin.toast(tr(t)); } catch (e) { } try { alert(tr(t)); } catch (e) { } };
  const K = { SET: "alyssum_src_set", SAVED: "alyssum_src_saved", PARCEL: "alyssum_src_parcel", SALES: "alyssum_src_sales", IN: "alyssum_src_inbox" };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

  /* ───────── 1) الثوابت: الأسواق والبطاقات ───────── */
  const MARKETS = {
    FR: { name: "فرنسا", cur: "EUR", sym: "€", ship: [{ id: "porsay", label: "Porsay / Colissimo", sub: "7500 دج (بريد رسمي)", cost: 7500 }, { id: "carrier", label: "ناقل / مسافر", sub: "1500 دج (تقديري)", cost: 1500 }, { id: "custom", label: "مخصص", sub: "أدخل التكلفة يدوياً", cost: 0 }] },
    UAE: { name: "الإمارات", cur: "AED", sym: "د.إ", ship: [{ id: "cargo", label: "شحن جوي Cargo", sub: "3500 دج (تقديري)", cost: 3500 }, { id: "traveler", label: "مسافر دبي", sub: "1500 دج (تقديري)", cost: 1500 }, { id: "custom", label: "مخصص", sub: "أدخل التكلفة يدوياً", cost: 0 }] },
    CN: { name: "الصين/مباشر", cur: "USD", sym: "$", ship: [{ id: "free", label: "شحن مباشر مجاني", sub: "0 دج", cost: 0 }, { id: "paid", label: "شحن مباشر مدفوع", sub: "1500 دج (تقديري)", cost: 1500 }, { id: "custom", label: "مخصص", sub: "أدخل التكلفة يدوياً", cost: 0 }] },
  };
  /* عمولة كل بطاقة بحسب عملة الشراء؛ custom وpayoneer تأخذ النسبة المُدخلة */
  const CARDS = {
    redotpay: { label: "RedotPay (USD)", fee: (c) => c === "USD" ? 1 : 2.2, note: (c) => c === "USD" ? ["ok", "ممتاز للدولار: عمولة 1.0% فقط."] : ["info", "عمولة RedotPay الإجمالية 2.2% عند الدفع بغير الدولار."] },
    paypal_redotpay: { label: "PayPal + RedotPay (عملة البائع)", fee: (c) => c === "USD" ? 1 : 2.2, note: () => ["ok", "نفس عمولة RedotPay مع حماية المشتري من PayPal."] },
    paypal_auto: { label: "PayPal (تحويل تلقائي)", fee: () => 4, note: () => ["warn", "تحذير: التحويل التلقائي في PayPal يقتطع نحو 4.0%؛ اختر الدفع بعملة البائع."] },
    wise_paysera: { label: "Wise / Paysera (EUR)", fee: (c) => c === "EUR" ? 0 : 0.6, note: (c) => c === "EUR" ? ["ok", "الأرخص لفرنسا وأوروبا: عمولة 0% عند الدفع باليورو."] : ["ok", "عمولة تحويل منخفضة نحو 0.6% للدولار والدرهم."] },
    payoneer: { label: "Payoneer (USD/EUR)", fee: (c, x) => (x != null && x !== "" ? +x : 3) || 0, note: () => ["info", "عمولة Payoneer الافتراضية 3.0% عند اختلاف العملة؛ ضع 0% إن طابقت عملة البطاقة."] },
    dz_bank: { label: "بطاقة بنكية جزائرية", fee: () => 2.8, note: () => ["info", "بطاقات البنوك الجزائرية تقتطع عادةً نحو 2.8% عمولة صرف."] },
    custom: { label: "عمولة مخصصة", fee: (c, x) => +x || 0, note: () => ["info", "يُحسب الربح بنسبة العمولة التي أدخلتها."] },
  };
  const PRESETS = {
    unit: { market: "FR", shipId: "porsay", name: "كاميرا حرارية UNI-T UTi120S", brand: "UNI-T", buy: 163, sell: 72000, weight: 550, realDisc: "yes", wholesaler: "high", customs: "safe", storeType: "official", feedback: 98, rating: 4.9, sales: 350 },
    rode: { market: "FR", shipId: "carrier", name: "ميكروفون RØDE Wireless Micro", brand: "RØDE", buy: 84, sell: 41000, weight: 200, realDisc: "yes", wholesaler: "high", customs: "safe", storeType: "choice", feedback: 99, rating: 4.8, sales: 500 },
    outin: { market: "FR", shipId: "carrier", name: "آلة إسبريسو OutIn Nano", brand: "OutIn", buy: 124, sell: 54000, weight: 670, realDisc: "yes", wholesaler: "high", customs: "safe", storeType: "official", feedback: 97, rating: 4.9, sales: 1200 },
    pixel: { market: "FR", shipId: "porsay", name: "هاتف Google Pixel 9a (128GB)", brand: "Google", buy: 389, sell: 82000, weight: 185, realDisc: "yes", wholesaler: "low", customs: "risky", storeType: "choice", feedback: 98, rating: 4.8, sales: 400 },
  };

  /* ───────── 2) الحالة ───────── */
  const DEF_G = () => ({ target: 10000, goal: 100000, EUR: 278.5, USD: 255, AED: 63.5 });
  const DEF_F = () => ({ market: "FR", shipId: "porsay", customShip: 0, name: "", brand: "", buy: 0, buffer: 500, sell: 0, weight: 0, realDisc: "no", wholesaler: "medium", customs: "safe", storeType: "normal", feedback: 0, rating: 0, sales: 0, photo: false, card: "redotpay", customFee: 3 });
  const DEF_C = () => ({ sell: 0, buffer: 500, card: "redotpay", customFee: 3, frPrice: 0, frFee: 0, frShip: "porsay", frCustom: 0, dzCur: "USD", dzPrice: 0, dzShip: 0 });
  const S = { tab: "scan", G: DEF_G(), F: DEF_F(), C: DEF_C(), M: { name: "", qty: 1, weight: 0, buy: 0, sell: 0 }, X: { name: "", buy: 0, sell: 0 }, P: { items: [], box: 0, split: "weight", lang: "ar" }, saved: [], sales: [], ex: { mode: "shot", img: null, mime: "image/png", text: "", busy: false, res: null }, calc: null };
  const A = { loaded: false, loading: false, off: false, err: "", st: null, cfg: null, feed: [], total: 0, all: false, alerts: [], unseen: 0, busy: "", pick: {} };

  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const rate = (G, cur) => num(G[cur]) || 0;
  const group = n => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  /* الإشارة لا تُعتمد داخل نص عربي (تنعكس)؛ العجز يُكتب كلمة */
  const money = n => (n < 0 ? "عجز " : "") + group(n) + " دج";

  /* ───────── 3) الحسابات النقية ───────── */
  function cardPct(cardId, cur, customFee) { const c = CARDS[cardId] || CARDS.redotpay; return c.fee(cur, customFee); }
  /* حساب فاحص المنتج: التكلفة واصلةً، الربح، العائد، والفلاتر السبعة والحكم */
  function calc(f, G) {
    const mk = MARKETS[f.market] || MARKETS.FR, r = rate(G, mk.cur), buy = num(f.buy), buffer = num(f.buffer), sell = num(f.sell), weight = num(f.weight);
    const pct = cardPct(f.card, mk.cur, f.customFee), base = buy * r, fee = base * pct / 100;
    const so = mk.ship.find(s => s.id === f.shipId) || mk.ship[0], ship = f.shipId === "custom" ? num(f.customShip) : so.cost;
    const landed = base + fee + ship + buffer, profit = sell - landed, roi = landed > 0 ? profit / landed * 100 : 0;
    const units = profit > 0 ? Math.ceil(num(G.goal) / profit) : null, target = num(G.target);
    const over50 = ((f.market === "FR" && f.shipId === "porsay") || f.market === "CN") && base > 50000;
    const fb = num(f.feedback), rt = num(f.rating), sl = Math.round(num(f.sales));
    const fl = [];
    fl.push({ t: "1. التكلفة الحقيقية الكاملة", s: buy > 0 ? "pass" : "fail", d: buy > 0 ? "التكلفة واصلة: " + money(landed) + " (البطاقة: " + money(fee) + " • الشحن: " + money(ship) + ")." : "أدخل سعر الشراء." });
    fl.push({ t: "2. هامش الربح الصافي (المستهدف: " + money(target) + " فأكثر)", s: profit >= target ? "pass" : (profit >= target * 0.5 ? "warn" : "fail"), d: profit >= target ? "صافي الربح " + money(profit) + " يحقق هدفك." : "الربح (" + money(profit) + ") أقل من هدفك (" + money(target) + ")." });
    fl.push({ t: "3. مقاومة تجار الجملة", s: f.wholesaler === "high" ? "pass" : (f.wholesaler === "medium" ? "warn" : "fail"), d: f.wholesaler === "high" ? "منتج متخصص بعيد عن حرق الأسعار." : (f.wholesaler === "medium" ? "منافسة متوسطة." : "متوفر بكثرة لدى تجار الجملة.") });
    fl.push({ t: "4. حقيقة التخفيض", s: f.realDisc === "yes" ? "pass" : "warn", d: f.realDisc === "yes" ? "تخفيض حقيقي مناسب." : "تحقق من سجل السعر قبل الاعتماد على التخفيض." });
    fl.push({ t: "5. الوزن والحجم (600 غرام فأقل مثالي)", s: weight > 0 && weight <= 600 ? "pass" : (weight > 0 && weight <= 1000 ? "warn" : "fail"), d: weight > 0 ? "الوزن: " + group(weight) + " غرام." : "أدخل الوزن." });
    fl.push({ t: "6. أمان الجمارك والشحن", s: f.customs === "risky" ? "fail" : ((over50 || f.customs === "caution") ? "warn" : "pass"), d: f.customs === "risky" ? "مخاطرة جمركية عالية." : ((over50 || f.customs === "caution") ? "قيمة مرتفعة (فوق 50000 دج) مع البريد — الأفضل ناقل." : "آمن للطلبات العادية.") });
    const iss = []; if (fb < 95) iss.push("تقييم المتجر " + fb + "%"); if (rt < 4.7) iss.push("النجوم " + rt); if (sl < 50 && f.storeType === "normal") iss.push("مبيعات قليلة (" + sl + ")"); if (!f.photo) iss.push("لم تُفحص صور المشترين");
    const s7 = (fb < 90 || rt < 4.3 || (f.storeType === "normal" && sl < 10)) ? "fail" : (iss.length ? "warn" : "pass");
    fl.push({ t: "7. فحص البائع والمتجر", s: s7, d: s7 === "pass" ? "بائع موثوق (" + fb + "% • " + rt + " نجوم • " + sl + " مبيعة)." : iss.join(" • ") });
    const passed = fl.filter(x => x.s === "pass").length;
    let v = "stop";
    if (profit >= target && passed >= 6 && fl[2].s !== "fail" && fl[5].s !== "fail" && fl[6].s !== "fail") v = "go"; else if (profit >= target * 0.5 && passed >= 4 && fl[2].s !== "fail") v = "caution";
    return { cur: mk.cur, sym: mk.sym, marketName: mk.name, rate: r, pct, base, fee, ship, landed, profit, roi, units, over50, filters: fl, passed, verdict: v, target };
  }
  /* مقارنة: AliExpress فرنسا (يورو) مقابل الجزائر المباشر مع رسم جمركي بحسب قيمة المنتج */
  function cmp(c, G) {
    const sell = num(c.sell), buffer = num(c.buffer);
    const frShip = c.frShip === "porsay" ? 7500 : (c.frShip === "carrier" ? 1500 : num(c.frCustom));
    const frBase = (num(c.frPrice) + num(c.frFee)) * rate(G, "EUR"), frFeeD = frBase * cardPct(c.card, "EUR", c.customFee) / 100;
    const frLanded = frBase + frFeeD + frShip + buffer, frProfit = sell - frLanded;
    const frRisk = c.frShip === "porsay" && frBase > 50000 ? "warn" : "ok";
    const dzR = rate(G, c.dzCur), dzProd = num(c.dzPrice) * dzR, dzTot = (num(c.dzPrice) + num(c.dzShip)) * dzR;
    const dzFee = dzTot * cardPct(c.card, c.dzCur, c.customFee) / 100;
    let duty = 0, dzRisk = "ok"; if (dzProd >= 50000) { duty = dzProd * 0.3; dzRisk = dzProd <= 100000 ? "warn" : "bad"; }
    const dzLanded = dzTot + dzFee + duty + buffer, dzProfit = sell - dzLanded;
    return { fr: { base: frBase, fee: frFeeD, ship: frShip, landed: frLanded, profit: frProfit, risk: frRisk }, dz: { prod: dzProd, fee: dzFee, duty, landed: dzLanded, profit: dzProfit, risk: dzRisk }, winner: frProfit >= dzProfit ? "fr" : "dz", diff: Math.abs(frProfit - dzProfit) };
  }
  /* الطرد: تقسيم شحن الصندوق بالوزن أو بالعدد؛ ربح الوحدة = البيع − (الشراء×1.022 + الحصة + 1500) */
  function parcel(items, box, split, target) {
    const tw = items.reduce((a, b) => a + b.weight * b.qty, 0), tu = items.reduce((a, b) => a + b.qty, 0), tv = items.reduce((a, b) => a + b.buy * b.qty, 0);
    const dup = items.length ? Math.max(...items.map(x => x.qty)) : 0; let gp = 0;
    const rows = items.map(it => {
      const share = split === "weight" ? (tw > 0 ? it.weight / tw * box : 0) : (tu > 0 ? box / tu : 0);
      const unit = it.sell - (it.buy * 1.022 + share + 1500), row = unit * it.qty; gp += row; return { it, share, unit, row, ok: unit >= target };
    });
    return { rows, tw, tu, tv, dup, gp, risky: tv > 50000 || dup >= 3 };
  }
  /* نص إعلان الاختبار (بلا رموز تعبيرية) */
  function adText(lang, name, brand, price) {
    const p = money(price), b = brand ? " (" + brand + ")" : "";
    if (lang === "fr") return {
      oued: name + b + " — 100% Original, Neuf\n- Disponible sur commande (prochain arrivage imminent)\n- Prix : " + p + "\n- Livraison 58 wilayas (paiement à la livraison)\n- Contactez-nous pour réserver votre exemplaire.",
      fb: "Nouveauté en Algérie : " + name + b + "\nProduit original disponible sur commande.\nPrix : " + p + "\nLivraison 58 wilayas — Paiement à la livraison.\nEnvoyez un message privé pour réserver !",
    };
    return {
      oued: name + b + " — أصلي 100% جديد في علبته\n- متوفر بالطلب (الدفعة القادمة تصل خلال أيام قليلة)\n- السعر: " + p + "\n- التوصيل متوفر لـ 58 ولاية مع الدفع عند الاستلام\n- تواصل معنا لحجز نسختك من الدفعة القادمة.",
      fb: "جديد في الجزائر: " + name + b + "\nمنتج أصلي عالي الجودة، متوفر بالطلب (يصل خلال أيام).\nالسعر: " + p + "\nتوصيل 58 ولاية — الدفع عند الاستلام.\nأرسل رسالة على الخاص لحجز قطعتك!",
    };
  }
  const csvOf = list => {
    const q = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
    const head = ["المنتج", "السوق", "البطاقة", "سعر الشراء", "التكلفة النهائية (دج)", "سعر الجزائر (دج)", "الربح الصافي (دج)", "الفلاتر"];
    return "\uFEFF" + [head.join(",")].concat(list.map(i => [q(i.name), q(i.marketName), q(i.cardLabel), q(i.buy + " " + i.sym), Math.round(i.landed), Math.round(i.sell), Math.round(i.profit), q(i.passed + "/7")].join(","))).join("\n");
  };

  /* ───────── 4) الحفظ ───────── */
  function load() {
    const o = lsGet(K.SET, null);
    if (o && typeof o === "object") { S.G = Object.assign(DEF_G(), o.G || {}); S.F = Object.assign(DEF_F(), o.F || {}); S.C = Object.assign(DEF_C(), o.C || {}); }
    const p = lsGet(K.PARCEL, null); if (p && typeof p === "object") S.P = Object.assign(S.P, { items: Array.isArray(p.items) ? p.items : [], box: num(p.box), split: p.split === "units" ? "units" : "weight" });
    const sv = lsGet(K.SAVED, []); S.saved = Array.isArray(sv) ? sv : []; const sl = lsGet(K.SALES, []); S.sales = Array.isArray(sl) ? sl : [];
  }
  const saveSet = () => lsSet(K.SET, { G: S.G, F: S.F, C: S.C });
  const saveParcel = () => lsSet(K.PARCEL, { items: S.P.items, box: S.P.box, split: S.P.split });


  /* ───────── 4ب) الالتقاط من صفحة مفتوحة (زر المفضلة / إضافة Chrome) ─────────
     الزر يقرأ DOM الصفحة التي فتحتَها أنت (assets/js/src-grab.js) ويفتح هذه اللوحة بـ #src=<base64 JSON>. الجزء بعد # لا يصل أي خادم؛
     يُقرأ هنا عند الإقلاع، يُنقَّى ويُحفظ في وارد محلي ثم يُمسح من الرابط، ويُطبَّق على الفاحص عند فتح التبويب. */
  const cl = (v, hi) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? Math.min(n, hi) : 0; };
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
  function cleanGrab(o) {
    if (!o || typeof o !== "object" || o.v !== 1) return null;
    if (o.t === "market") return { t: "market", host: str(o.host, 80), q: str(o.q, 80), prices: (Array.isArray(o.prices) ? o.prices : []).map(x => cl(x, 5e8)).filter(Boolean).slice(0, 40), n: Math.round(cl(o.n, 1e5)) };
    if (o.t !== "product") return null;
    return { t: "product", host: str(o.host, 80), url: /^https?:\/\//i.test(o.url || "") ? str(o.url, 300) : "", name: str(o.name, 160), price: cl(o.price, 1e7), cur: /^(USD|EUR|AED|DZD)$/.test(o.cur) ? o.cur : "", rating: Math.min(5, cl(o.rating, 5)), sales: Math.round(cl(o.sales, 1e9)), weight: Math.round(cl(o.weight, 1e6)), feedback: Math.min(100, cl(o.feedback, 100)) };
  }
  function takeHash() {
    try {
      const m = /[#&]src=([^&]+)/.exec(location.hash || ""); if (!m) return false;
      const bin = atob(decodeURIComponent(m[1])), j = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))), o = cleanGrab(JSON.parse(j));
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { }
      if (o) { lsSet(K.IN, o); return true; }
    } catch (e) { }
    return false;
  }
  /* متوسط أرخص 3 أسعار بعد حذف القيم الشاذة (< 30% من الوسيط) — المنطق نفسه في الخادم */
  function cheap3(prices) {
    const a = (prices || []).filter(x => x > 0).sort((x, y) => x - y); if (!a.length) return { avg3: 0, n: 0 };
    const med = a[Math.floor(a.length / 2)], k = a.filter(x => x >= med * 0.3).slice(0, 3); return { avg3: Math.round(k.reduce((s, x) => s + x, 0) / k.length), n: a.length };
  }
  const MK = { USD: "CN", EUR: "FR", AED: "UAE" };
  function applyGrab(o) {
    const F = S.F;
    if (o.t === "market") {
      const r = cheap3(o.prices); if (!r.avg3) { S.ex.res = "لم تُلتقط أسعار بالدينار من هذه الصفحة؛ افتح صفحة نتائج البحث في Ouedkniss وأعد المحاولة."; return; }
      F.sell = Math.round(r.avg3 / 500) * 500 || r.avg3; S.ex.res = "من Ouedkniss" + (o.q ? " («" + o.q + "»)" : "") + ": متوسط أرخص 3 أسعار " + money(r.avg3) + " من " + r.n + " إعلان — وُضع كسعر بيع؛ تأكد أن النتائج تخص المنتج نفسه.";
      return;
    }
    if (MK[o.cur]) { F.market = MK[o.cur]; F.shipId = MARKETS[F.market].ship[0].id; }
    if (o.name) F.name = o.name; if (o.price) F.buy = o.price; if (o.rating) F.rating = o.rating; if (o.sales) F.sales = o.sales; if (o.weight) F.weight = o.weight; if (o.feedback) F.feedback = o.feedback;
    const miss = [!o.price && "السعر", !o.weight && "الوزن", !o.rating && "التقييم", !o.sales && "المبيعات"].filter(Boolean);
    S.ex.res = "التُقط من الصفحة (" + (o.host || "") + ")" + (o.cur ? " بعملة " + o.cur : "") + (miss.length ? " — ناقص: " + miss.join("، ") + " فأكمله يدوياً" : "") + ". راجع البيانات قبل الاعتماد.";
  }
  function consumeInbox() { const o = lsGet(K.IN, null); if (!o) return false; try { localStorage.removeItem(K.IN); } catch (e) { } applyGrab(o); S.tab = "scan"; saveSet(); return true; }
  /* كود زر المفضلة: دالة الالتقاط نفسها + فتح اللوحة؛ الأصل (origin) يُؤخذ من هذه الصفحة */
  function bookmarklet() {
    if (typeof srcGrab === "undefined") return "";
    const code = "(function(){var g=" + srcGrab.toString() + ";try{var o=g(document,location),b=btoa(unescape(encodeURIComponent(JSON.stringify(o))));window.open('" + location.origin + location.pathname + "#src='+encodeURIComponent(b),'_blank');}catch(e){alert('تعذّر التقاط الصفحة');}})();";
    return "javascript:" + encodeURIComponent(code);
  }
  function openSoon() {
    let n = 0; const iv = setInterval(() => {
      n++; const app = $("app"), btn = document.querySelector('.nav-btn[onclick*="\'sourcing\'"]');
      if (app && !app.classList.contains("hidden") && btn && typeof Admin !== "undefined" && Admin.tab) { clearInterval(iv); setTimeout(() => { try { if (typeof AdminNav !== "undefined" && AdminNav.group) AdminNav.group("apps"); Admin.tab("sourcing", btn); } catch (e) { } }, 1200); }
      else if (n > 80) clearInterval(iv);
    }, 400);
  }

  /* ───────── 5) واجهة: أدوات صغيرة ───────── */
  const CSS = `#src-app{max-width:1100px;margin:0 auto;padding:.2rem 0 2rem;color:var(--text,inherit)}
#src-app *{box-sizing:border-box}
#src-app .sr-h{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap;margin-bottom:.7rem}
#src-app .sr-h h2{margin:0;font-size:1.15rem}
#src-app .sr-h p{margin:.15rem 0 0;font-size:.82rem;opacity:.75}
#src-app .sr-glob{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.55rem;margin-bottom:.8rem}
#src-app .sr-glob label,#src-app .sr-f label{display:flex;flex-direction:column;gap:.25rem;font-size:.78rem;font-weight:700}
#src-app input,#src-app select,#src-app textarea{width:100%;min-height:40px;font-size:14px}
#src-app textarea{min-height:90px;resize:vertical}
#src-app .sr-tabs{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.8rem}
#src-app .sr-tabs button{border:1px solid color-mix(in srgb,currentColor 18%,transparent);background:color-mix(in srgb,currentColor 6%,transparent);color:inherit;border-radius:12px;padding:.5rem .85rem;font-weight:800;font-size:.84rem;cursor:pointer;min-height:40px}
#src-app .sr-tabs button.on{background:var(--g-mint,var(--ac));color:#1f2123;border-color:transparent}
#src-app .sr-grid{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}
#src-app .sr-col{display:flex;flex-direction:column;gap:.7rem;min-width:0}
@media(max-width:860px){#src-app .sr-grid{grid-template-columns:1fr}}
#src-app .sr-f{display:grid;grid-template-columns:repeat(2,1fr);gap:.55rem}
#src-app .sr-f .w2{grid-column:1/-1}
#src-app .sr-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:.4rem}
#src-app .sr-seg button{border:1px solid color-mix(in srgb,currentColor 20%,transparent);background:color-mix(in srgb,currentColor 5%,transparent);color:inherit;border-radius:12px;padding:.5rem .4rem;font-weight:800;font-size:.8rem;cursor:pointer;text-align:center;min-height:44px}
#src-app .sr-seg button small{display:block;font-weight:500;opacity:.75;font-size:.7rem}
#src-app .sr-seg button.on{border-color:var(--g-mint,var(--ac));background:rgba(var(--g-mint-rgb,226,254,23),.16)}
#src-app .sr-note{padding:.55rem .7rem;border-radius:11px;font-size:.78rem;line-height:1.6;border:1px solid color-mix(in srgb,currentColor 16%,transparent);background:color-mix(in srgb,currentColor 5%,transparent)}
#src-app .sr-note.ok{border-color:rgba(34,197,94,.45);background:rgba(34,197,94,.1)}
#src-app .sr-note.warn{border-color:rgba(245,158,11,.5);background:rgba(245,158,11,.11)}
#src-app .sr-note.bad{border-color:rgba(239,68,68,.5);background:rgba(239,68,68,.1)}
#src-app .sr-kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:.5rem}
#src-app .sr-kpi{padding:.55rem .7rem;border-radius:12px;border:1px solid color-mix(in srgb,currentColor 14%,transparent);background:color-mix(in srgb,currentColor 5%,transparent)}
#src-app .sr-kpi small{display:block;font-size:.72rem;opacity:.75}
#src-app .sr-kpi b{font-size:1.02rem}
#src-app .sr-pos{color:var(--g-ok,#15803d)}#src-app .sr-mid{color:var(--g-warn,#b45309)}#src-app .sr-neg{color:var(--g-err,#b91c1c)}
#src-app .sr-verdict{display:flex;align-items:center;gap:.8rem;padding:.8rem;border-radius:14px;border:1px solid}
#src-app .sr-verdict.go{border-color:rgba(34,197,94,.5);background:rgba(34,197,94,.1)}
#src-app .sr-verdict.caution{border-color:rgba(245,158,11,.5);background:rgba(245,158,11,.11)}
#src-app .sr-verdict.stop{border-color:rgba(239,68,68,.5);background:rgba(239,68,68,.1)}
#src-app .sr-score{font-size:1.5rem;font-weight:900;min-width:64px;text-align:center}
#src-app .sr-fl{display:flex;flex-direction:column;gap:.4rem}
#src-app .sr-fi{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem;padding:.55rem .7rem;border-radius:11px;border:1px solid color-mix(in srgb,currentColor 14%,transparent)}
#src-app .sr-fi b{font-size:.82rem}#src-app .sr-fi p{margin:.15rem 0 0;font-size:.76rem;opacity:.8}
#src-app .sr-chip{flex:none;font-size:.7rem;font-weight:800;padding:.15rem .55rem;border-radius:99px;border:1px solid}
#src-app .sr-chip.pass{border-color:rgba(34,197,94,.5);background:rgba(34,197,94,.14)}
#src-app .sr-chip.warn{border-color:rgba(245,158,11,.55);background:rgba(245,158,11,.15)}
#src-app .sr-chip.fail{border-color:rgba(239,68,68,.55);background:rgba(239,68,68,.15)}
#src-app .sr-row{display:flex;gap:.45rem;flex-wrap:wrap;align-items:center}
#src-app .sr-links{display:flex;gap:.4rem;flex-wrap:wrap}
#src-app .sr-links a{font-size:.76rem;font-weight:700;text-decoration:underline}
#src-app .sr-tw{overflow:auto;border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:12px}
#src-app table{border-collapse:collapse;width:max-content;min-width:100%;font-size:.8rem}
#src-app th,#src-app td{padding:.5rem .6rem;white-space:nowrap;text-align:right;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent)}
#src-app .sr-bar{height:12px;border-radius:99px;background:color-mix(in srgb,currentColor 12%,transparent);overflow:hidden}
#src-app .sr-bar i{display:block;height:100%;background:var(--g-mint,var(--ac))}
#src-app .sr-feed{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:.7rem}
#src-app .sr-it{display:flex;flex-direction:column;gap:.5rem;padding:.7rem;border-radius:14px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);background:color-mix(in srgb,currentColor 4%,transparent)}
#src-app .sr-it img{width:100%;height:150px;object-fit:contain;border-radius:10px;background:color-mix(in srgb,currentColor 6%,transparent)}
#src-app .sr-it h4{margin:0;font-size:.84rem;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#src-app .sr-it .m{display:flex;justify-content:space-between;gap:.4rem;font-size:.78rem}
#src-app .sr-empty{padding:1.4rem;text-align:center;opacity:.75;font-size:.85rem}
#src-app .sr-status{display:flex;gap:.4rem;flex-wrap:wrap}
#src-app .sr-status span{font-size:.76rem;padding:.25rem .65rem;border-radius:99px;border:1px solid color-mix(in srgb,currentColor 18%,transparent)}
#src-app .sr-chk{display:flex;align-items:center;gap:.5rem;font-size:.84rem;font-weight:700}
#src-app .sr-chk input{width:auto;min-height:0}
#src-app .sr-f label.sr-chk{flex-direction:row;align-items:center}`;
  const field = (lab, key, o = {}) => {
    let v = o.val != null ? o.val : (o.sc ? S[o.sc][key] : ""); if (v === 0) v = ""; const t = o.type || "number";
    return `<label class="${o.w2 ? "w2" : ""}"><span>${esc(lab)}</span><input type="${t}" ${t === "number" ? 'inputmode="decimal" step="any"' : ""} data-k="${o.sc}.${key}" ${t === "number" ? 'data-n="1"' : ""} value="${esc(v)}"${o.ph ? ' placeholder="' + esc(o.ph) + '"' : ""}></label>`;
  };
  const sel = (lab, sc, key, opts, o = {}) => `<label class="${o.w2 ? "w2" : ""}"><span>${esc(lab)}</span><select data-k="${sc}.${key}"${o.rr ? ' data-rr="1"' : ""}>${opts.map(([v, t]) => `<option value="${esc(v)}"${String(S[sc][key]) === String(v) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const cardSel = (sc, key, cmpMode) => sel("بطاقة الدفع", sc, key, Object.keys(CARDS).map(k => [k, CARDS[k].label]), { w2: true, rr: true });
  const cls = n => n > 0 ? "sr-pos" : n < 0 ? "sr-neg" : "";
  const kpi = (lab, val, c) => `<div class="sr-kpi"><small>${esc(lab)}</small><b class="${c || ""}">${val}</b></div>`;
  const note = (type, txt) => `<div class="sr-note ${type}">${esc(txt)}</div>`;
  const safeUrl = u => /^https:\/\/[^\s"<>]+$/i.test(String(u || "")) ? String(u) : "";
  const enc = s => encodeURIComponent(String(s || "").trim() || "electronique");
  const verifyLinks = name => {
    const q = enc(name);
    return `<div class="sr-links"><a href="https://www.ouedkniss.com/s/1?keywords=${q}" target="_blank" rel="noopener">Ouedkniss</a><a href="https://www.facebook.com/marketplace/algiers/search/?query=${q}" target="_blank" rel="noopener">Marketplace</a><a href="https://www.idealo.fr/prechcat.html?q=${q}" target="_blank" rel="noopener">Idealo</a><a href="https://www.aliprice.com/s?q=${q}" target="_blank" rel="noopener">AliPrice</a><a href="https://keepa.com/#!search/4-${q}" target="_blank" rel="noopener">Keepa</a><a href="https://www.amazon.ae/s?k=${q}" target="_blank" rel="noopener">Amazon AE</a><a href="https://uae.microless.com/search/?query=${q}" target="_blank" rel="noopener">Microless</a></div>`;
  };

  /* ───────── 6) التبويب 1: الفاحص ───────── */
  function scanForm() {
    const F = S.F, mk = MARKETS[F.market];
    const x = S.ex;
    return `    <div class="card sr-col"><b>الالتقاط من صفحة مفتوحة</b>
      <div class="hint" style="margin:0">افتح المنتج في AliExpress أو Amazon (أو نتائج البحث في Ouedkniss) ثم اضغط الزر؛ يقرأ بيانات الصفحة من متصفحك ويرسلها هنا، بلا حجب.</div>
      <div class="sr-row"><a id="src-bm" class="small" href="#" draggable="true" data-a="bmhint" style="text-decoration:none;padding:.5rem .8rem;border-radius:14px">إلى الماسح</a><button type="button" class="small gray" data-a="bmcopy">نسخ كود الزر</button><a class="small gray" href="assets/downloads/product-grabber.zip" download style="text-decoration:none;padding:.5rem .8rem;border-radius:14px">تنزيل إضافة Chrome</a></div>
      <div class="sr-note">زر المفضلة: اسحب «إلى الماسح» إلى شريط المفضلة (أو أنشئ مفضلة والصق الكود في خانة العنوان). الإضافة: فكّ الضغط ثم chrome://extensions ← وضع المطوّر ← تحميل إضافة غير مضغوطة.</div>${(typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches) ? `<div class="sr-note">على الهاتف: متصفحات الهاتف لا تدعم الإضافات غالباً؛ استعمل «استخراج بيانات المنتج» أدناه (لقطة شاشة أو لصق نص الصفحة).</div>` : ""}</div>
    <div class="card sr-col">
      <div class="sr-row"><b>استخراج بيانات المنتج</b><span class="hint" style="margin:0">من لقطة شاشة أو نص صفحة المنتج، عبر الخدمة الذكية</span></div>
      <div class="sr-row"><button type="button" class="small${x.mode === "shot" ? "" : " gray"}" data-a="exmode" data-v="shot">لقطة شاشة</button><button type="button" class="small${x.mode === "text" ? "" : " gray"}" data-a="exmode" data-v="text">نص الصفحة</button></div>
      ${x.mode === "shot" ? `<input type="file" id="src-file" accept="image/*"><div class="hint" style="margin:0">${x.img ? "تم تحميل اللقطة — اضغط «استخرج»." : "اختر صورة أو الصقها (Ctrl+V) في هذه الصفحة."}</div>` : `<textarea data-k="ex.text" placeholder="الصق نص صفحة المنتج هنا">${esc(x.text)}</textarea>`}
      <div class="sr-row"><button type="button" class="small" data-a="extract"${x.busy ? " disabled" : ""}>${x.busy ? "جارٍ الاستخراج..." : "استخرج البيانات"}</button><span class="hint" style="margin:0">أو جرّب مثالاً:</span>
        ${Object.keys(PRESETS).map(k => `<button type="button" class="small gray" data-a="preset" data-v="${k}">${esc(PRESETS[k].brand)}</button>`).join("")}</div>
      ${x.res ? note("ok", x.res) : ""}
    </div>
    <div class="card sr-col"><b>بيانات المنتج</b>
      <div class="sr-f">${field("اسم المنتج والموديل", "name", { sc: "F", type: "text", w2: true })}${field("العلامة", "brand", { sc: "F", type: "text", w2: true })}</div>
      <div class="sr-seg">${Object.keys(MARKETS).map(k => `<button type="button" data-a="mkt" data-v="${k}" class="${F.market === k ? "on" : ""}">${esc(MARKETS[k].name)}<small>${esc(MARKETS[k].cur)}</small></button>`).join("")}</div>
      <div class="sr-f">${field("سعر الشراء (" + mk.sym + ")", "buy", { sc: "F" })}${field("هامش احتياطي (دج)", "buffer", { sc: "F" })}${field("سعر البيع في الجزائر (دج)", "sell", { sc: "F" })}${field("الوزن (غرام)", "weight", { sc: "F" })}</div>
      <b style="font-size:.84rem">طريقة الشحن</b>
      <div class="sr-seg">${mk.ship.map(s => `<button type="button" data-a="ship" data-v="${s.id}" class="${F.shipId === s.id ? "on" : ""}">${esc(s.label)}<small>${esc(s.sub)}</small></button>`).join("")}</div>
      ${F.shipId === "custom" ? `<div class="sr-f">${field("تكلفة الشحن (دج)", "customShip", { sc: "F", w2: true })}</div>` : ""}
      <div class="sr-f">${cardSel("F", "card")}${(F.card === "custom" || F.card === "payoneer") ? field("نسبة العمولة %", "customFee", { sc: "F", w2: true }) : ""}</div>
    </div>
    <div class="card sr-col"><b>الفحص والبائع</b>
      <div class="sr-f">${sel("هل التخفيض حقيقي؟", "F", "realDisc", [["yes", "نعم"], ["no", "لا أو غير متأكد"]])}${sel("مقاومة تجار الجملة", "F", "wholesaler", [["high", "عالية (منتج متخصص)"], ["medium", "متوسطة"], ["low", "ضعيفة (متوفر بكثرة)"]])}
      ${sel("الأمان الجمركي", "F", "customs", [["safe", "آمن"], ["caution", "حذر"], ["risky", "خطر"]])}${sel("نوع المتجر", "F", "storeType", [["official", "رسمي"], ["choice", "Choice"], ["normal", "عادي"]])}
      ${field("تقييم المتجر %", "feedback", { sc: "F" })}${field("نجوم المنتج", "rating", { sc: "F" })}${field("عدد المبيعات", "sales", { sc: "F" })}
      <label class="sr-chk" style="align-self:end"><input type="checkbox" data-k="F.photo"${F.photo ? " checked" : ""}> فحصت صور المشترين</label></div>
      <div class="sr-note">راجع السعر في الأسواق ثم عدّل سعر البيع:</div>${verifyLinks(F.name)}
    </div>`;
  }
  function scanOut() {
    const F = S.F, c = calc(F, S.G); S.calc = c;
    const v = c.verdict, VT = { go: ["ممتاز — انتقل لاختبار الطلب", "يحقق الربح المستهدف والأمان. انسخ إعلان اختبار الطلب من تبويب «الطرود والإعلانات»."], caution: ["مقبول بحذر — راجع التحذيرات", "منتج واعد لكن يحتاج خفض الشحن أو تغيير البطاقة لبلوغ هدفك."], stop: ["توقف — منتج غير مناسب", "لا يحقق الربح المستهدف أو به مخاطرة عالية."] }[v];
    const cd = CARDS[F.card] || CARDS.redotpay, cn = cd.note(c.cur, F.customFee), wise = c.base * cardPct("wise_paysera", c.cur) / 100, dv = c.fee - wise;
    return `<div class="sr-verdict ${v}"><div class="sr-score">${c.passed}/7</div><div><b>${esc(VT[0])}</b><div style="font-size:.8rem;margin-top:.15rem">${esc(VT[1])}</div></div></div>
      <div class="sr-kpis">${kpi("التكلفة واصلة", money(c.landed))}${kpi("عمولة البطاقة (" + c.pct.toFixed(1) + "%)", money(c.fee))}${kpi("صافي الربح", money(c.profit), c.profit >= c.target ? "sr-pos" : (c.profit > 0 ? "sr-mid" : "sr-neg"))}${kpi("العائد • قطع الهدف", c.roi.toFixed(1) + "% • " + (c.units ? c.units + " قطعة" : "غير متاح"))}</div>
      ${note(cn[0] === "warn" ? "warn" : (cn[0] === "ok" ? "ok" : ""), cn[1])}
      ${note("", dv > 10 ? "تزيد " + money(dv) + " عن Wise/Paysera (" + money(wise) + ")." : "أفضل تكلفة عمولة متاحة لهذا السوق.")}
      ${c.over50 ? note("warn", "قيمة السلعة تتجاوز 50000 دج (" + money(c.base) + ") عبر البريد: خطر جمركي — الأفضل ناقل.") : ""}
      <div class="sr-fl">${c.filters.map(f => `<div class="sr-fi"><div><b>${esc(f.t)}</b><p>${esc(f.d)}</p></div><span class="sr-chip ${f.s}">${f.s === "pass" ? "ناجح" : f.s === "warn" ? "تحذير" : "راسب"}</span></div>`).join("")}</div>
      <div class="sr-row"><button type="button" class="small" data-a="save">حفظ في المقارنة</button><button type="button" class="small gray" data-a="toparcel">إضافة للطرد</button><button type="button" class="small gray" data-a="tocmp">أرسل للمقارنة</button><button type="button" class="small gray" data-a="reset">إفراغ النموذج</button></div>`;
  }

  /* ───────── 7) التبويب 2: فرنسا × الجزائر ───────── */
  function cmpForm() {
    const C = S.C;
    return `<div class="card sr-col"><b>المقارنة العامة</b><div class="sr-f">${field("سعر البيع في الجزائر (دج)", "sell", { sc: "C" })}${field("هامش احتياطي (دج)", "buffer", { sc: "C" })}${cardSel("C", "card")}${(C.card === "custom" || C.card === "payoneer") ? field("نسبة العمولة %", "customFee", { sc: "C", w2: true }) : ""}</div></div>
    <div class="sr-grid"><div class="card sr-col"><b>AliExpress فرنسا (يورو)</b><div class="sr-f">${field("سعر المنتج (€)", "frPrice", { sc: "C" })}${field("رسوم أوروبية (€)", "frFee", { sc: "C" })}${sel("الشحن إلى الجزائر", "C", "frShip", [["porsay", "Porsay (7500 دج)"], ["carrier", "ناقل (1500 دج)"], ["custom", "مخصص"]], { w2: true, rr: true })}${C.frShip === "custom" ? field("تكلفة الشحن (دج)", "frCustom", { sc: "C", w2: true }) : ""}</div></div>
    <div class="card sr-col"><b>AliExpress الجزائر المباشر</b><div class="sr-f">${sel("عملة الدفع", "C", "dzCur", [["USD", "دولار"], ["EUR", "يورو"], ["AED", "درهم"]], { w2: true })}${field("سعر المنتج", "dzPrice", { sc: "C" })}${field("الشحن", "dzShip", { sc: "C" })}</div></div></div>`;
  }
  function cmpOut() {
    const r = cmp(S.C, S.G), f = r.fr, d = r.dz, win = r.winner === "fr" ? "AliExpress فرنسا" : "AliExpress الجزائر المباشر";
    const col = (tt, o, extra, risk, rtxt, win2) => `<div class="card sr-col" style="${win2 ? "border-color:var(--g-mint,var(--ac))" : ""}"><b>${esc(tt)}</b><div class="sr-kpis">${extra}${kpi("التكلفة واصلة", money(o.landed))}${kpi("صافي الربح", money(o.profit), cls(o.profit))}</div>${note(risk === "ok" ? "ok" : (risk === "warn" ? "warn" : "bad"), rtxt)}</div>`;
    const frTxt = f.risk === "warn" ? "خطر جمركي متوسط (Porsay): القيمة تتجاوز 50000 دج عبر البريد الرسمي." : "وضع جمركي جيد (شامل الضريبة الفرنسية 20%، وصول سريع).";
    const dzTxt = d.risk === "ok" ? "معفى جمركياً: قيمة المنتج أقل من سقف 50000 دج للاستعمال الشخصي." : d.risk === "warn" ? "رسم جمركي جزافي 30%: القيمة بين 50000 و100000 دج عبر البريد." : "خطر حجز مرتفع: القيمة فوق 100000 دج، عرضة للرسوم الكاملة.";
    return `<div class="sr-note ok"><b>الفائز: ${esc(win)}</b> — أوفر بمقدار ${money(r.diff)}</div><div class="sr-grid">
      ${col("فرنسا", f, kpi("عمولة البطاقة", money(f.fee)) + kpi("الشحن", money(f.ship)), f.risk, frTxt, r.winner === "fr")}
      ${col("الجزائر المباشر", d, kpi("عمولة البطاقة", money(d.fee)) + kpi("الرسم الجمركي", money(d.duty)), d.risk, dzTxt, r.winner === "dz")}</div>`;
  }

  /* ───────── 8) التبويب 3: الطرود والإعلانات ───────── */
  function parcelForm() {
    const M = S.M, P = S.P;
    return `<div class="sr-grid"><div class="card sr-col"><b>إضافة منتج للطرد</b>
      <div class="sr-f">${field("اسم المنتج", "name", { sc: "M", type: "text", w2: true })}${field("الكمية", "qty", { sc: "M" })}${field("الوزن (غرام)", "weight", { sc: "M" })}${field("سعر الشراء (دج)", "buy", { sc: "M" })}${field("سعر البيع (دج)", "sell", { sc: "M" })}</div>
      <div class="sr-row"><button type="button" class="small" data-a="padd">إضافة للطرد</button><button type="button" class="small gray" data-a="pfromsaved">من المحفوظ</button></div></div>
    <div class="card sr-col"><b>إعدادات الطرد</b><div class="sr-f">${field("شحن الصندوق كاملاً (دج)", "box", { sc: "P", w2: true })}${sel("تقسيم الشحن", "P", "split", [["weight", "بحسب الوزن"], ["units", "بحسب عدد القطع"]], { w2: true })}</div></div></div>`;
  }
  function parcelOut() {
    const P = S.P, r = parcel(P.items, num(P.box), P.split, num(S.G.target));
    const rows = r.rows.length ? r.rows.map(x => `<tr><td><b>${esc(x.it.name)}</b></td><td>${x.it.qty}</td><td>${group(x.it.weight * x.it.qty)} غ</td><td>${money(x.share)}</td><td class="${x.ok ? "sr-pos" : ""}">${money(x.unit)}</td><td class="${cls(x.row)}">${money(x.row)}</td><td><button type="button" class="small gray" data-a="pdel" data-v="${x.it.id}">حذف</button></td></tr>`).join("") : `<tr><td colspan="7" class="sr-empty">الطرد فارغ. أضف منتجين أو أكثر لحساب تقسيم الشحن.</td></tr>`;
    const ad = adText(P.lang, S.F.name || "اسم المنتج", S.F.brand, num(S.F.sell));
    return `<div class="sr-kpis">${kpi("الوزن الكلي", group(r.tw) + " غ")}${kpi("قيمة الشراء", money(r.tv))}${kpi("ربح الطرد", money(r.gp), cls(r.gp))}${kpi("عدد القطع", String(r.tu))}</div>
      <div class="sr-tw"><table><thead><tr><th>المنتج</th><th>الكمية</th><th>الوزن</th><th>حصة الشحن</th><th>ربح الوحدة</th><th>ربح الصف</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      ${!P.items.length ? "" : (r.risky ? note("bad", "خطر جمركي مرتفع: قيمة الطرد (" + money(r.tv) + ") تتجاوز سقف 50000 دج أو يحوي 3 قطع متطابقة فأكثر؛ وزّع على أكثر من طرد.") : note("ok", "وضع جمركي آمن نسبياً: القيمة (" + money(r.tv) + ") ضمن سقف 50000 دج والقطع متنوعة."))}
      ${P.items.length ? `<div class="sr-row"><button type="button" class="small gray" data-a="pclear">مسح الطرد</button></div>` : ""}
      <div class="card sr-col"><div class="sr-row"><b>إعلان اختبار الطلب</b><button type="button" class="small${P.lang === "ar" ? "" : " gray"}" data-a="adlang" data-v="ar">العربية</button><button type="button" class="small${P.lang === "fr" ? "" : " gray"}" data-a="adlang" data-v="fr">Français</button></div>
      <span class="hint" style="margin:0">من منتج الفاحص الحالي (${esc(S.F.name || "بلا اسم")}).</span>
      <label><span style="font-size:.78rem;font-weight:700">نص Ouedkniss</span><textarea id="src-ad1" readonly>${esc(ad.oued)}</textarea></label><button type="button" class="small gray" data-a="adcopy" data-v="src-ad1">نسخ</button>
      <label><span style="font-size:.78rem;font-weight:700">نص Facebook</span><textarea id="src-ad2" readonly>${esc(ad.fb)}</textarea></label><button type="button" class="small gray" data-a="adcopy" data-v="src-ad2">نسخ</button></div>`;
  }

  /* ───────── 9) التبويب 4: المقارنة والهدف ───────── */
  function savedForm() {
    const X = S.X;
    return `<div class="card sr-col"><b>تسجيل بيعة</b><div class="sr-f">${field("اسم المنتج المباع", "name", { sc: "X", type: "text", w2: true })}${field("سعر الشراء (دج)", "buy", { sc: "X" })}${field("سعر البيع (دج)", "sell", { sc: "X" })}</div><div class="sr-row"><button type="button" class="small" data-a="sadd">تسجيل البيعة</button></div></div>`;
  }
  function savedOut() {
    const goal = num(S.G.goal), real = S.sales.reduce((a, b) => a + b.profit, 0), pct = Math.min(100, goal > 0 ? real / goal * 100 : 0);
    const sRows = S.sales.length ? S.sales.map(s => `<tr><td>${esc(s.date)}</td><td><b>${esc(s.name)}</b></td><td>${money(s.buy)}</td><td>${money(s.sell)}</td><td class="${cls(s.profit)}">${money(s.profit)}</td><td><button type="button" class="small gray" data-a="sdel" data-v="${s.id}">حذف</button></td></tr>`).join("") : `<tr><td colspan="6" class="sr-empty">لا توجد مبيعات مسجلة هذا الشهر بعد.</td></tr>`;
    const vRows = S.saved.length ? S.saved.map(i => `<tr><td><b>${esc(i.name)}</b></td><td>${esc(i.marketName)}</td><td>${esc(i.cardLabel)}</td><td>${money(i.landed)}</td><td>${money(i.sell)}</td><td class="${cls(i.profit)}">${money(i.profit)}</td><td>${i.passed}/7</td><td><button type="button" class="small gray" data-a="sload" data-v="${i.id}">فتح</button> <button type="button" class="small gray" data-a="sdelp" data-v="${i.id}">حذف</button></td></tr>`).join("") : `<tr><td colspan="8" class="sr-empty">لا منتجات محفوظة. احفظ نتيجة الفاحص لتظهر هنا.</td></tr>`;
    return `<div class="card sr-col"><div class="sr-row" style="justify-content:space-between"><b>هدف الشهر: ${money(goal)}</b><b>${pct.toFixed(1)}%</b></div><div class="sr-bar"><i style="width:${pct}%"></i></div>
      <div class="sr-kpis">${kpi("المحقق", money(real), cls(real))}${kpi("المتبقي", money(Math.max(0, goal - real)))}${kpi("عدد المبيعات", String(S.sales.length))}${kpi("متوسط الربح", money(S.sales.length ? real / S.sales.length : 0))}</div></div>
      <div class="sr-tw"><table><thead><tr><th>التاريخ</th><th>المنتج</th><th>الشراء</th><th>البيع</th><th>الربح</th><th></th></tr></thead><tbody>${sRows}</tbody></table></div>
      ${S.sales.length ? `<div class="sr-row"><button type="button" class="small gray" data-a="sreset">تصفير مبيعات الشهر</button></div>` : ""}
      <div class="sr-row" style="justify-content:space-between"><b>جدول المقارنة المحفوظ</b><span class="sr-row"><button type="button" class="small" data-a="csv"${S.saved.length ? "" : " disabled"}>تصدير CSV</button><button type="button" class="small gray" data-a="sclear"${S.saved.length ? "" : " disabled"}>مسح الكل</button></span></div>
      <div class="sr-tw"><table><thead><tr><th>المنتج</th><th>السوق</th><th>البطاقة</th><th>التكلفة</th><th>سعر الجزائر</th><th>الربح</th><th>الفلاتر</th><th></th></tr></thead><tbody>${vRows}</tbody></table></div>`;
  }

  /* ───────── 10) التبويب 5: الاكتشاف التلقائي (الخادم) ───────── */
  async function call(method, path, body, query) {
    try {
      if (typeof API === "undefined" || !API.sb || !API.sb.token) return { ok: false, off: true };
      const t = await API.sb.token(); if (!t) return { ok: false, st: 401 };
      const r = await fetch(API.sb.url("/functions/v1/platform-proxy"), { method: "POST", headers: API.sb.headers(t), body: JSON.stringify({ method, path, body, query }) });
      if (r.status === 404) return { ok: false, off: true };
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) return { ok: false, st: r.status, j };
      return { ok: j.status >= 200 && j.status < 300, st: j.status, j: j.data || {} };
    } catch (e) { return { ok: false, st: 0 }; }
  }
  const ERRS = { provider_not_configured: "جلب AliExpress غير مفعّل بعد على الخادم", rate_limited: "طلبات كثيرة، أعد المحاولة بعد قليل", validation_error: "تحقق من الحقول المُدخلة" };
  const errOf = r => (r && r.j && r.j.error && (ERRS[r.j.error.code] || r.j.error.message)) || (r && r.st === 429 ? ERRS.rate_limited : "تعذّر تنفيذ الطلب");
  async function autoLoad(force) {
    if (A.loading || (A.loaded && !force)) return; A.loading = true; A.err = ""; drawAuto();
    const [st, cf, fd, al] = await Promise.all([call("GET", "/v1/sourcing/status"), call("GET", "/v1/sourcing/config"), call("GET", "/v1/sourcing/feed", null, { all: A.all ? 1 : 0, limit: 60 }), call("GET", "/v1/sourcing/alerts")]);
    A.loading = false; A.loaded = true;
    if (st.off || cf.off) { A.off = true; drawAuto(); return; }
    A.off = false; if (!st.ok) { A.err = errOf(st); drawAuto(); return; }
    A.st = st.j; A.cfg = Object.assign({}, cf.j.config || {}); if (!A.edit) A.edit = Object.assign({}, A.cfg, { keywords: (A.cfg.keywords || []).join("، ") });
    A.feed = fd.ok ? (fd.j.items || []) : []; A.total = fd.ok ? (fd.j.total || 0) : 0; A.alerts = al.ok ? (al.j.alerts || []) : []; A.unseen = al.ok ? (al.j.unseen || 0) : 0;
    drawAuto();
  }
  const ago = ts => { if (!ts) return "لم يُجلب بعد"; const m = Math.max(0, Math.round((Date.now() / 1000 - ts) / 60)); return m < 1 ? "الآن" : m < 90 ? "منذ " + m + " دقيقة" : m < 2880 ? "منذ " + Math.round(m / 60) + " ساعة" : "منذ " + Math.round(m / 1440) + " يوماً"; };
  function itemCard(it) {
    const usd = rate(S.G, "USD") || 255, mk = it.market, have = mk && (mk.status === "ok" || mk.status === "few") && mk.avg3 > 0;
    const w = it.w_g > 0 ? group(it.w_g) + " غ" + (it.w_src ? " (تقديري)" : "") : "الوزن غير معروف";
    const tr2 = it.truth === "confirmed" ? "تخفيض مؤكَّد بسجل الأسعار" : it.truth === "steady" ? "سعر مستقر مؤخراً" : "سجل الأسعار غير كافٍ بعد";
    const mtxt = !mk ? "لم يُفحص سعر السوق بعد" : mk.status === "blocked" ? "تعذّر فحص السوق (حجب مؤقت)" : mk.status === "error" ? "تعذّر فحص السوق" : mk.status === "none" ? "لا إعلانات مطابقة في السوق" : have ? "متوسط أرخص " + (mk.n || 3) + " أسعار: " + money(mk.avg3) + (mk.status === "few" ? " (عيّنة قليلة)" : "") : "غير محدد";
    const chip = it.hit ? "pass" : (it.pass ? "warn" : "fail");
    return `<div class="sr-it">${safeUrl(it.img) ? `<img src="${esc(safeUrl(it.img))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<h4>${esc(it.title)}</h4>
      <div class="m"><span>السعر: <b>${group(it.price * usd)} دج</b> (${it.price} $)</span><span>تخفيض ${it.discount}%</span></div>
      <div class="m"><span>التقييم ${it.rating} نجمة</span><span>${group(it.volume)} مبيعة</span></div>
      <div class="m"><span>${esc(w)}</span><span>${esc(tr2)}</span></div>
      <div class="sr-note ${have ? (it.profit >= num(S.G.target) ? "ok" : "") : ""}">${esc(mtxt)}${have ? `<br>التكلفة واصلة: <b>${money(it.landed)}</b> • الربح المتوقع: <b class="${cls(it.profit)}">${money(it.profit)}</b>${it.roi != null ? " • عائد " + it.roi + "%" : ""}` : ""}</div>
      <span class="sr-chip ${chip}" style="align-self:flex-start">${it.hit ? "فرصة تحقق هدفك" : it.pass ? "يمر الفلاتر وينتظر السعر" : "لا يمر الفلاتر"}</span>
      <div class="sr-row"><input type="text" data-pk="${esc(it.pid)}" value="${esc(A.pick[it.pid] != null ? A.pick[it.pid] : (it.q || ""))}" placeholder="كلمات البحث في السوق" style="flex:1;min-width:140px"><button type="button" class="small" data-a="chk" data-v="${esc(it.pid)}"${A.busy ? " disabled" : ""}>فحص السوق</button></div>
      <div class="sr-row"><button type="button" class="small gray" data-a="tofilter" data-v="${esc(it.pid)}">أرسل للفاحص</button>${safeUrl(it.url) ? `<a class="small gray" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener" style="text-decoration:none;padding:.5rem .7rem;border-radius:14px">فتح المنتج</a>` : ""}<a class="small gray" href="https://www.ouedkniss.com/s/1?keywords=${enc(A.pick[it.pid] != null ? A.pick[it.pid] : (it.q || it.title))}" target="_blank" rel="noopener" style="text-decoration:none;padding:.5rem .7rem;border-radius:14px">Ouedkniss</a></div></div>`;
  }
  function autoHtml() {
    if (A.loading && !A.st) return `<div class="sr-empty">جارٍ التحميل...</div>`;
    if (A.off) return note("warn", "خدمة الاكتشاف التلقائي غير متاحة على هذا الموقع بعد. يمكنك استعمال بقية التبويبات يدوياً.");
    if (A.err) return note("bad", A.err) + `<div class="sr-row"><button type="button" class="small" data-a="areload">إعادة المحاولة</button></div>`;
    const st = A.st || {}, e = A.edit || {};
    const ck = (k, lab) => `<label class="sr-chk"><input type="checkbox" data-k="CF.${k}"${e[k] ? " checked" : ""}> ${esc(lab)}</label>`;
    const cf = (k, lab) => `<label><span>${esc(lab)}</span><input type="number" inputmode="decimal" step="any" data-k="CF.${k}" data-n="1" value="${esc(e[k] == null ? "" : e[k])}"></label>`;
    return `<div class="sr-status"><span>${st.configured ? "الربط بالمصدر: جاهز" : "الربط بالمصدر: غير مضبوط على الخادم"}</span><span>آخر جلب: ${esc(ago(st.last_scan && st.last_scan.at))}</span><span>منتجات في القائمة: ${group(st.items || 0)}</span><span>بانتظار فحص السوق: ${group(st.pending_checks || 0)}</span></div>
      ${!st.configured ? note("warn", "الجلب التلقائي من AliExpress يحتاج تفعيل الربط على الخادم أولاً؛ حتى ذلك الحين تعمل هذه الصفحة بما هو محفوظ وبفحص السوق اليدوي.") : ""}
      ${st.last_scan && !st.last_scan.ok && st.last_scan.error ? note("bad", "آخر جلب فشل: " + st.last_scan.error) : ""}
      <div class="card sr-col"><b>الإعدادات</b>
        <div class="sr-row">${ck("enabled", "تفعيل الجلب اليومي وفحص السوق")}${ck("alerts", "تنبيهي عند ظهور فرصة")}</div>
        <div class="sr-f">${cf("minDiscount", "أقل تخفيض %")}${cf("minRating", "أقل تقييم (نجوم)")}${cf("minSales", "أقل عدد مبيعات")}${cf("maxWeight", "أقصى وزن (غرام)")}${cf("minPriceUsd", "أقل سعر ($)")}${cf("maxPriceUsd", "أعلى سعر ($)")}${cf("shipDzd", "الشحن (دج)")}${cf("bufferDzd", "هامش احتياطي (دج)")}${cf("cardFeePct", "عمولة البطاقة %")}</div>
        <label><span style="font-size:.78rem;font-weight:700">كلمات البحث في AliExpress (اختياري، مفصولة بفاصلة)</span><textarea data-k="CF.keywords" placeholder="مثال: ميكروفون، كاميرا مراقبة">${esc(e.keywords || "")}</textarea></label>
        <div class="sr-note">الربح المستهدف وسعر الدولار يؤخذان من الشريط العلوي: ${money(num(S.G.target))} و${S.G.USD} دج.</div>
        <div class="sr-row"><button type="button" class="small" data-a="acfg"${A.busy ? " disabled" : ""}>حفظ الإعدادات</button><button type="button" class="small gray" data-a="ascan"${A.busy || !st.configured ? " disabled" : ""}>جلب الآن</button><button type="button" class="small gray" data-a="areload"${A.busy ? " disabled" : ""}>تحديث القائمة</button></div></div>
      <div class="card sr-col"><div class="sr-row" style="justify-content:space-between"><b>تنبيهات الفرص${A.unseen ? " (" + A.unseen + " جديد)" : ""}</b>${A.unseen ? `<button type="button" class="small gray" data-a="aseen">تعليم الكل كمقروء</button>` : ""}</div>
        ${A.alerts.length ? A.alerts.slice(0, 12).map(a => `<div class="sr-fi"><div><b>${esc(a.title || a.pid)}</b><p>ربح متوقع ${money(a.profit)}${a.seen ? "" : " — جديد"}</p></div>${safeUrl(a.url) ? `<a href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener" class="small gray" style="text-decoration:none;padding:.4rem .7rem;border-radius:14px">فتح</a>` : ""}</div>`).join("") : `<div class="sr-empty">لا تنبيهات بعد.</div>`}</div>
      <div class="sr-row" style="justify-content:space-between"><b>المنتجات (${A.feed.length}${A.total > A.feed.length ? " من " + A.total : ""})</b><label class="sr-chk"><input type="checkbox" data-a="aall"${A.all ? " checked" : ""}> إظهار ما لم يبلغ هدف الربح أيضاً</label></div>
      ${A.feed.length ? `<div class="sr-feed">${A.feed.map(itemCard).join("")}</div>` : `<div class="sr-empty">لا منتجات تحقق الشروط الآن. اترك الجلب يعمل أو فعّل «إظهار ما لم يبلغ هدف الربح».</div>`}`;
  }
  function drawAuto() { const b = $("src-auto"); if (b) b.innerHTML = autoHtml(); }

  /* ───────── 11) الرسم والأحداث ───────── */
  const TABS = [["scan", "الفاحص"], ["cmp", "الجزائر × فرنسا"], ["parcel", "الطرود والإعلانات"], ["saved", "المقارنة والهدف"], ["auto", "الاكتشاف التلقائي"]];
  const FORM = { scan: scanForm, cmp: cmpForm, parcel: parcelForm, saved: savedForm };
  const OUT = { scan: scanOut, cmp: cmpOut, parcel: parcelOut, saved: savedOut };
  function head() {
    const g = S.G, f = (k, l) => `<label><span>${esc(l)}</span><input type="number" inputmode="decimal" step="any" data-k="G.${k}" data-n="1" value="${esc(g[k])}"></label>`;
    return `<div class="sr-h"><div><h2>ماسح المنتجات المربحة</h2><p>افحص ربحية أي منتج قبل الشراء: التكلفة واصلةً، مقارنة المصادر، وفلتر السوق الجزائري.</p></div><button type="button" class="small" data-a="scoutq">تأهيل المنتجات والمجموعات</button><button type="button" class="small" data-a="packsq">حزم الدراسات</button>${typeof CONFIG !== "undefined" && CONFIG.SELLER ? '<button type="button" class="small gray" data-a="packsa">إدارة الحزم (داخلي)</button>' : ""}</div>
      <div class="sr-glob card">${f("target", "الربح المستهدف (دج)")}${f("goal", "هدف الشهر (دج)")}${f("EUR", "اليورو (دج)")}${f("USD", "الدولار (دج)")}${f("AED", "الدرهم (دج)")}</div>
      <div class="sr-tabs">${TABS.map(([k, t]) => `<button type="button" data-a="tab" data-v="${k}" class="${S.tab === k ? "on" : ""}">${esc(t)}${k === "auto" && A.unseen ? " (" + A.unseen + ")" : ""}</button>`).join("")}</div>`;
  }
  function draw() {
    const host = $("src-content"); if (!host) return; const r = $("src-app");
    if (!r) return; const body = $("src-body"); if (!body) return;
    const keep = r.querySelector(":focus"); const kk = keep && keep.dataset ? keep.dataset.k : null;
    r.querySelector(".sr-top").innerHTML = head();
    if (S.tab === "auto") { body.innerHTML = `<div id="src-auto"></div>`; autoLoad(false); drawAuto(); return; }
    body.innerHTML = S.tab === "scan" ? `<div class="sr-grid" style="align-items:start"><div class="sr-col">${FORM[S.tab]()}</div><div class="sr-col" id="src-out">${OUT[S.tab]()}</div></div>` : `<div class="sr-col">${FORM[S.tab]()}</div><div class="sr-col" id="src-out" style="margin-top:.8rem">${OUT[S.tab]()}</div>`;
    const bm = $("src-bm"); if (bm) { const c = bookmarklet(); if (c) bm.setAttribute("href", c); }
    if (kk) { const el = r.querySelector('[data-k="' + kk + '"]'); if (el && el.focus) el.focus(); }
  }
  function redrawOut() {
    const o = $("src-out"); if (o && OUT[S.tab]) o.innerHTML = OUT[S.tab]();
    const t = $("src-app"); if (t) { const b = t.querySelector('.sr-tabs button[data-v="auto"]'); if (b) b.textContent = tr("الاكتشاف التلقائي") + (A.unseen ? " (" + A.unseen + ")" : ""); }
  }
  const SC = { get G() { return S.G; }, get F() { return S.F; }, get C() { return S.C; }, get M() { return S.M; }, get X() { return S.X; }, get P() { return S.P; }, get ex() { return S.ex; }, get CF() { return A.edit || (A.edit = {}); } };
  function onInput(e) {
    const t = e.target;
    if (t.dataset && t.dataset.pk) { A.pick[t.dataset.pk] = t.value; return; }
    if (!t.dataset || !t.dataset.k) return; const [sc, key] = t.dataset.k.split("."), o = SC[sc]; if (!o) return;
    o[key] = t.type === "checkbox" ? t.checked : (t.dataset.n ? (t.value === "" ? "" : parseFloat(t.value)) : t.value);
    if (sc === "G" || sc === "F" || sc === "C") saveSet(); if (sc === "P") saveParcel();
    if (t.dataset.rr && e.type === "change") { draw(); return; }
    if (sc === "CF" || sc === "ex") return;
    redrawOut();
  }
  const newId = () => Date.now() + Math.floor(Math.random() * 1000);
  async function onClick(e) {
    const b = e.target.closest ? e.target.closest("[data-a]") : null; if (!b) return; const a = b.dataset.a, v = b.dataset.v;
    if (a === "aall") { A.all = b.checked; A.loaded = false; autoLoad(true); return; }
    if (b.tagName === "INPUT") return;
    if (a === "tab") { S.tab = v; draw(); }
    else if (a === "scoutq") openScout();
    else if (a === "packsq") openScout("packs", "حزم الدراسات");
    else if (a === "packsa") openScout("packs-admin", "إدارة حزم الدراسات");
    else if (a === "mkt") { S.F.market = v; S.F.shipId = MARKETS[v].ship[0].id; saveSet(); draw(); }
    else if (a === "ship") { S.F.shipId = v; saveSet(); draw(); }
    else if (a === "preset") { const p = PRESETS[v]; if (p) { Object.assign(S.F, DEF_F(), p, { photo: true }); saveSet(); S.ex.res = null; draw(); toast("تم تحميل مثال: " + p.name); } }
    else if (a === "exmode") { S.ex.mode = v; draw(); }
    else if (a === "extract") extract();
    else if (a === "bmhint") { e.preventDefault(); toast("اسحب هذا الزر إلى شريط المفضلة بدل الضغط عليه"); }
    else if (a === "bmcopy") { const c = bookmarklet(); try { await navigator.clipboard.writeText(c); toast("تم نسخ كود الزر"); } catch (x) { toast("تعذّر النسخ؛ اسحب الزر إلى المفضلة"); } }
    else if (a === "save") saveCurrent();
    else if (a === "toparcel") toParcel();
    else if (a === "tocmp") { const c = calc(S.F, S.G); Object.assign(S.C, { sell: num(S.F.sell), buffer: num(S.F.buffer), card: S.F.card, customFee: S.F.customFee, frPrice: S.F.market === "FR" ? num(S.F.buy) : S.C.frPrice, dzCur: MARKETS[S.F.market].cur, dzPrice: S.F.market !== "FR" ? num(S.F.buy) : S.C.dzPrice }); saveSet(); S.tab = "cmp"; draw(); }
    else if (a === "reset") { S.F = DEF_F(); S.ex.res = null; saveSet(); draw(); }
    else if (a === "padd") addParcelManual();
    else if (a === "pfromsaved") fromSaved();
    else if (a === "pdel") { S.P.items = S.P.items.filter(x => String(x.id) !== String(v)); saveParcel(); redrawOut(); }
    else if (a === "pclear") { S.P.items = []; saveParcel(); redrawOut(); toast("تم مسح الطرد"); }
    else if (a === "adlang") { S.P.lang = v; redrawOut(); }
    else if (a === "adcopy") { const ta = $(v); if (ta) { ta.select(); ta.setSelectionRange(0, 99999); try { document.execCommand("copy"); toast("تم نسخ الإعلان"); } catch (x) { toast("انسخ النص يدوياً"); } } }
    else if (a === "sadd") addSale();
    else if (a === "sdel") { S.sales = S.sales.filter(x => String(x.id) !== String(v)); lsSet(K.SALES, S.sales); redrawOut(); }
    else if (a === "sreset") { if (confirm(tr("تصفير مبيعات الشهر؟"))) { S.sales = []; lsSet(K.SALES, S.sales); redrawOut(); } }
    else if (a === "sload") loadSaved(v);
    else if (a === "sdelp") { S.saved = S.saved.filter(x => String(x.id) !== String(v)); lsSet(K.SAVED, S.saved); redrawOut(); }
    else if (a === "sclear") { if (confirm(tr("مسح كل المنتجات المحفوظة؟"))) { S.saved = []; lsSet(K.SAVED, S.saved); redrawOut(); } }
    else if (a === "csv") exportCsv();
    else if (a === "areload") { A.loaded = false; autoLoad(true); }
    else if (a === "acfg") saveCfg();
    else if (a === "ascan") scanNow();
    else if (a === "aseen") { const r = await call("POST", "/v1/sourcing/alerts/seen", {}); if (r.ok) { A.alerts.forEach(x => x.seen = 1); A.unseen = 0; drawAuto(); redrawOut(); } }
    else if (a === "chk") checkMarket(v);
    else if (a === "tofilter") toFilter(v);
  }
  function saveCurrent() {
    const c = calc(S.F, S.G); if (!(num(S.F.buy) > 0)) return toast("أدخل سعر الشراء أولاً");
    S.saved.unshift({ id: newId(), name: S.F.name || "منتج بدون اسم", marketName: c.marketName, cardLabel: (CARDS[S.F.card] || CARDS.redotpay).label, buy: num(S.F.buy), sym: c.sym, landed: c.landed, sell: num(S.F.sell), profit: c.profit, passed: c.passed, f: Object.assign({}, S.F) });
    S.saved = S.saved.slice(0, 200); lsSet(K.SAVED, S.saved); toast("تم حفظ المنتج في جدول المقارنة");
  }
  function loadSaved(id) { const it = S.saved.find(x => String(x.id) === String(id)); if (!it || !it.f) return; S.F = Object.assign(DEF_F(), it.f); saveSet(); S.tab = "scan"; draw(); toast("تم فتح المنتج المحفوظ"); }
  function toParcel() {
    const c = calc(S.F, S.G); if (!(num(S.F.buy) > 0)) return toast("أدخل سعر الشراء أولاً");
    S.P.items.push({ id: newId(), name: S.F.name || "منتج", qty: 1, weight: num(S.F.weight), buy: Math.round(c.base), sell: num(S.F.sell) }); saveParcel(); S.tab = "parcel"; draw(); toast("أُضيف إلى الطرد");
  }
  function addParcelManual() {
    const m = S.M; if (!(num(m.buy) > 0)) return toast("أدخل سعر الشراء");
    S.P.items.push({ id: newId(), name: m.name || "منتج", qty: Math.max(1, Math.round(num(m.qty) || 1)), weight: num(m.weight), buy: num(m.buy), sell: num(m.sell) }); S.M = { name: "", qty: 1, weight: 0, buy: 0, sell: 0 }; saveParcel(); draw();
  }
  function fromSaved() {
    const it = S.saved[0]; if (!it) return toast("لا منتجات محفوظة بعد");
    const f = it.f || {}, mk = MARKETS[f.market] || MARKETS.FR;
    S.P.items.push({ id: newId(), name: it.name, qty: 1, weight: num(f.weight), buy: Math.round(num(f.buy) * rate(S.G, mk.cur)), sell: it.sell }); saveParcel(); redrawOut(); toast("أُضيف آخر منتج محفوظ");
  }
  function addSale() {
    const x = S.X, buy = num(x.buy), sell = num(x.sell); if (!(sell > 0)) return toast("أدخل سعر البيع");
    S.sales.unshift({ id: newId(), date: new Date().toLocaleDateString("fr-DZ"), name: x.name || "منتج مباع", buy, sell, profit: Math.round(sell - buy) }); S.X = { name: "", buy: 0, sell: 0 }; lsSet(K.SALES, S.sales); draw(); toast("تم تسجيل البيعة");
  }
  function exportCsv() {
    if (!S.saved.length) return; const blob = new Blob([csvOf(S.saved)], { type: "text/csv;charset=utf-8;" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "products-profit.csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast("تم تصدير الملف");
  }

  /* استخراج بيانات المنتج: لقطة/نص ← الخدمة الذكية ← JSON يملأ النموذج (لا وضع رابط: المواقع تحجب القراءة من الخوادم) */
  const EX_PROMPT = `أنت خبير تجارة إلكترونية في الجزائر. استخرج بيانات المنتج والبائع وأعد JSON صالحاً فقط بالمفاتيح التالية:
{"productName":"الاسم والموديل","brand":"العلامة","market":"FR أو UAE أو CN","sourcePlatform":"اسم المنصة","buyPrice":0,"weightGrams":350,"estimatedAlgeriaPriceDzd":0,"isRealDiscount":true,"wholesalerResistance":"high أو medium أو low","customsSafety":"safe أو caution أو risky","storeType":"official أو choice أو normal","storeFeedback":97,"productRating":4.8,"salesCount":120,"hasPhotoReviews":true,"aiSummary":"ملخص وتوصية قصيرة بالعربية"}
لا تختلق أرقاماً غير ظاهرة؛ ضع 0 لما لا تعرفه.`;
  const gkey = () => { try { return (localStorage.getItem("alyssum_gp_gkey") || "").trim(); } catch (e) { return ""; } };
  /* تكلفة الاستخراج الذكي بالرصيد (ملف platform/docs/ai-costs.md): 0.5 رصيد = 0.025$ مقابل ≈0.002–0.007$ عند المزوّد (هامش ≥3.5× حتى بعد رفع السعر في 2027 وتغطية محاولات الفشل) */
  const EXTRACT_COST = 0.5;
  async function extract() {
    const x = S.ex; if (x.busy) return;
    if (x.mode === "shot" && !x.img) return toast("ارفع لقطة شاشة أو الصقها أولاً");
    if (x.mode === "text" && !String(x.text || "").trim()) return toast("الصق نص الصفحة أولاً");
    const key = gkey(); if (!key) { x.res = "الخدمة الذكية غير مفعّلة لموقعك — تواصل مع الدعم."; draw(); return; }
    const parts = x.mode === "shot" ? [{ text: EX_PROMPT }, { inlineData: { mimeType: x.mime, data: x.img } }] : [{ text: EX_PROMPT + "\n\nالنص:\n" + String(x.text).slice(0, 12000) }];
    let cr = null; try { cr = (typeof Credits !== "undefined" && Credits.take) ? Credits.take("text", { n: EXTRACT_COST, label: "فحص منتج", pending: true }) : null; } catch (e) { x.res = "⛔ " + (e.message || "رصيدك لا يكفي"); draw(); return; }
    x.busy = true; x.res = null; draw(); let okX = false;
    try {
      const models = await (typeof ImgGen !== "undefined" && ImgGen.textModels ? ImgGen.textModels(key) : Promise.resolve(["gemini-flash-latest", "gemini-2.5-flash"])); let last = null, d = null;
      for (const m of models) {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: .2 } }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) { const raw = (((((j.candidates || [])[0] || {}).content || {}).parts) || []).map(p => p.text || "").join(""), mm = raw.match(/\{[\s\S]*\}/); if (mm) { d = JSON.parse(mm[0]); break; } last = new Error("ردّ غير مفهوم"); continue; }
        last = new Error((j.error && j.error.message) || "HTTP " + r.status); if (r.status !== 404 && r.status !== 503) break;
      }
      if (!d) throw last || new Error("تعذّر الاستخراج");
      applyExtract(d); okX = true; x.res = (d.sourcePlatform ? d.sourcePlatform + " — " : "") + (d.aiSummary || "تم استخراج البيانات؛ راجعها قبل الاعتماد.");
    } catch (e) { x.res = "تعذّر الاستخراج. تأكد من الاتصال وجرّب لقطة أوضح أو الصق النص."; }
    try { if (cr) { if (okX) { if (cr.commit) cr.commit(); } else cr.refund(); } } catch (e) { }
    x.busy = false; saveSet(); draw();
  }
  function applyExtract(d) {
    const F = S.F; if (MARKETS[d.market]) { F.market = d.market; F.shipId = MARKETS[d.market].ship[0].id; }
    if (d.productName) F.name = String(d.productName).slice(0, 120); if (d.brand) F.brand = String(d.brand).slice(0, 60);
    if (num(d.buyPrice) > 0) F.buy = num(d.buyPrice); if (num(d.weightGrams) > 0) F.weight = Math.round(num(d.weightGrams));
    if (num(d.estimatedAlgeriaPriceDzd) > 0) F.sell = Math.round(num(d.estimatedAlgeriaPriceDzd) / 500) * 500;
    F.realDisc = d.isRealDiscount ? "yes" : "no"; if (["high", "medium", "low"].includes(d.wholesalerResistance)) F.wholesaler = d.wholesalerResistance;
    if (["safe", "caution", "risky"].includes(d.customsSafety)) F.customs = d.customsSafety; if (["official", "choice", "normal"].includes(d.storeType)) F.storeType = d.storeType;
    if (num(d.storeFeedback) > 0) F.feedback = num(d.storeFeedback); if (num(d.productRating) > 0) F.rating = num(d.productRating); if (num(d.salesCount) >= 0) F.sales = Math.round(num(d.salesCount));
    if (typeof d.hasPhotoReviews === "boolean") F.photo = d.hasPhotoReviews;
  }
  function pickFile(file) {
    if (!file || !/^image\//.test(file.type || "")) return; const rd = new FileReader();
    rd.onload = () => { const s = String(rd.result || ""), i = s.indexOf(","); S.ex.img = i >= 0 ? s.slice(i + 1) : null; S.ex.mime = file.type || "image/png"; S.ex.mode = "shot"; draw(); };
    rd.readAsDataURL(file);
  }

  /* أفعال الخادم */
  async function saveCfg() {
    const e = A.edit || {}, body = { enabled: !!e.enabled, alerts: e.alerts !== false && !!e.alerts, targetProfit: num(S.G.target), rateUSD: num(S.G.USD), keywords: String(e.keywords || "").split(/[,،\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 12) };
    ["minDiscount", "minRating", "minSales", "maxWeight", "minPriceUsd", "maxPriceUsd", "shipDzd", "bufferDzd", "cardFeePct"].forEach(k => { if (e[k] !== "" && e[k] != null) body[k] = num(e[k]); });
    A.busy = "cfg"; drawAuto(); const r = await call("PUT", "/v1/sourcing/config", body); A.busy = "";
    if (!r.ok) { drawAuto(); return toast(errOf(r)); }
    A.cfg = r.j.config || body; A.edit = Object.assign({}, A.cfg, { keywords: (A.cfg.keywords || []).join("، ") }); toast("تم حفظ الإعدادات"); A.loaded = false; autoLoad(true);
  }
  async function scanNow() {
    A.busy = "scan"; drawAuto(); const r = await call("POST", "/v1/sourcing/scan", {}); A.busy = "";
    if (!r.ok) { drawAuto(); return toast(errOf(r)); }
    toast(r.j.error ? "فشل الجلب: " + r.j.error : "تم الجلب: " + (r.j.added || 0) + " منتج جديد"); A.loaded = false; autoLoad(true);
  }
  async function checkMarket(pid) {
    const it = A.feed.find(x => String(x.pid) === String(pid)); if (!it) return; const q = String(A.pick[pid] != null ? A.pick[pid] : (it.q || "")).trim();
    if (q.length < 2) return toast("اكتب كلمات البحث في السوق أولاً");
    A.busy = "chk"; drawAuto(); const r = await call("POST", "/v1/sourcing/check", { q, pid }); A.busy = "";
    if (!r.ok) { drawAuto(); return toast(errOf(r)); }
    const m = r.j.market || {}; toast(m.status === "ok" ? "تم فحص السوق: متوسط " + money(m.avg3 || 0) : m.status === "few" ? "تم الفحص: عيّنة قليلة" : m.status === "none" ? "لا إعلانات مطابقة؛ جرّب كلمات أخرى" : "تعذّر فحص السوق الآن؛ سيُعاد لاحقاً");
    A.loaded = false; autoLoad(true);
  }
  function toFilter(pid) {
    const it = A.feed.find(x => String(x.pid) === String(pid)); if (!it) return; const have = it.market && it.market.avg3 > 0;
    Object.assign(S.F, DEF_F(), { market: "CN", shipId: "free", name: String(it.title || "").slice(0, 120), buy: it.price, weight: it.w_g > 0 ? it.w_g : 0, sell: have ? Math.round(it.market.avg3 / 500) * 500 : 0, realDisc: it.truth === "confirmed" ? "yes" : "no", rating: it.rating, sales: it.volume, storeType: "normal", card: "redotpay" });
    saveSet(); S.tab = "scan"; draw(); toast("أُرسل المنتج للفاحص؛ أكمل بيانات البائع");
  }

  /* ───────── 12) التركيب ───────── */
  /* ───────── «تأهيل المنتجات والمجموعات» (Product Scout v2): الصفحة المستقلة داخل نافذة + جسر للعروض + مزامنة ملفات الشروط ─────────
     الصفحة assets/tools/product-scout.html لا تستورد شيئاً من اللوحة؛ تتشارك معها localStorage (نفس الأصل) وتطلب العروض عبر postMessage
     فتمرّ بجلسة اللوحة نفسها. الجسر يقبل مسارات /v1/deals/* فقط من إطار هذه النافذة وبنفس الأصل. */
  let scoutBg = null, scoutKey = null;
  const SC_OK = [["GET", /^\/v1\/deals\/(affiliate|suppliers)$/], ["POST", /^\/v1\/deals\/(affiliate\/\d+\/click|suppliers\/\d+\/lead)$/],
    /* حزم الدراسات (شراء التاجر وقراءته فقط؛ /admin/packs/* لا يمرّ من هنا أبداً) */
    ["GET", /^\/v1\/packs$/], ["GET", /^\/v1\/packs\/mine$/], ["GET", /^\/v1\/packs\/mine\/\d+$/], ["POST", /^\/v1\/packs\/\d+\/buy$/]];
  function scoutMsg(e) {
    if (!scoutBg || e.origin !== location.origin) return;
    const fr = scoutBg.querySelector("iframe"); if (!fr || e.source !== fr.contentWindow) return;
    if (e.data && e.data.scoutClose) { closeScout(); return; }
    if (e.data && e.data.scoutSaved) { try { const v = localStorage.getItem("alyssum_src_profiles"); if (v != null) localStorage.setItem("alyssum_src_profiles", v); } catch (x) { } return; }
    const m = e.data && e.data.scoutCall; if (!m || typeof m.id !== "string") return;
    const reply = result => { try { fr.contentWindow.postMessage({ scoutCallId: m.id, result }, location.origin); } catch (x) { } };
    if (!SC_OK.some(r => r[0] === m.method && r[1].test(String(m.path || "")))) return reply({ ok: false, st: 403 });
    call(m.method, m.path, m.body && typeof m.body === "object" ? m.body : undefined, m.query && typeof m.query === "object" ? m.query : undefined).then(reply, () => reply({ ok: false, st: 0 }));
  }
  function closeScout() { if (!scoutBg) return; scoutBg.remove(); scoutBg = null; document.body.classList.remove("scq-on"); if (scoutKey) window.removeEventListener("keydown", scoutKey, true); scoutKey = null; }
  function openScout(page, title) {
    if (scoutBg) return;
    page = page === "packs" ? "product-packs.html?embed=1" : page === "packs-admin" ? "product-packs-admin.html?embed=1" : "product-scout.html?embed=1"; title = title || "تأهيل المنتجات والمجموعات";
    if (!$("scq-css")) { const st = document.createElement("style"); st.id = "scq-css"; st.textContent = "#scq{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;background:#07130d}#scq .scq-h{flex:none;height:46px;display:flex;align-items:center;gap:10px;padding:0 14px;color:#f1f5ee;border-bottom:1px solid rgba(255,255,255,.16)}#scq .scq-h b{flex:1}#scq iframe{flex:1;border:0;width:100%;background:#07130d}body.scq-on{overflow:hidden}"; document.head.appendChild(st); }
    scoutBg = document.createElement("div"); scoutBg.id = "scq";
    scoutBg.innerHTML = '<div class="scq-h"><b>' + esc(tr(title)) + '</b><button type="button" class="small gray scq-x">' + esc(tr("إغلاق")) + '</button></div><iframe title="Product Scout" src="assets/tools/' + page + '"></iframe>';
    document.body.appendChild(scoutBg); document.body.classList.add("scq-on");
    scoutBg.querySelector(".scq-x").onclick = closeScout;
    scoutKey = e => { if (String(e.key || "") === "Escape") { e.stopPropagation(); closeScout(); } }; window.addEventListener("keydown", scoutKey, true);
  }
  if (typeof window !== "undefined" && !window._scoutBridge) { window._scoutBridge = true; window.addEventListener("message", scoutMsg); }

  function render() {
    const host = $("src-content"); if (!host) return;
    if (!$("src-css")) { const st = document.createElement("style"); st.id = "src-css"; st.textContent = CSS; document.head.appendChild(st); }
    let r = $("src-app");
    if (!r) {
      load(); consumeInbox(); r = document.createElement("div"); r.id = "src-app"; r.innerHTML = `<div class="sr-top"></div><div id="src-body"></div>`; host.innerHTML = ""; host.appendChild(r);
      r.addEventListener("input", onInput); r.addEventListener("change", e => { if (e.target && e.target.id === "src-file") { pickFile(e.target.files && e.target.files[0]); return; } onInput(e); });
      r.addEventListener("click", onClick);
      document.addEventListener("paste", e => { if (!$("src-app") || $("tab-sourcing") && $("tab-sourcing").classList.contains("hidden")) return; const it = Array.from((e.clipboardData && e.clipboardData.items) || []).find(x => /^image\//.test(x.type)); if (it) pickFile(it.getAsFile()); });
    }
    if (r && lsGet(K.IN, null)) { consumeInbox(); }
    draw();
  }
  (function hook() {
    const w = () => { if (typeof Admin === "undefined" || !Admin.tab || Admin._srcWrapped) return; const orig = Admin.tab;
      Admin.tab = function (t, btn) { const r = orig.call(this, t, btn), el = $("tab-sourcing"); if (el) el.classList.toggle("hidden", t !== "sourcing"); if (t === "sourcing") render(); return r; };
      Admin._srcWrapped = true; };
    if (typeof document !== "undefined") { w(); setTimeout(w, 500); setTimeout(w, 1500); if (takeHash()) openSoon(); }
  })();

  return { render, S, A, _t: { cleanGrab, applyGrab, cheap3, bookmarklet, calc, cmp, parcel, adText, csvOf, cardPct, money, MARKETS, CARDS, applyExtract, DEF_F, DEF_G } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = AdminSourcing;
