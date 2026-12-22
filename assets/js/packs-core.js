/* PacksCore — منطق مشترك لواجهتي «حزم الدراسات» (التاجر + إدارة SABYOR الداخلية). نقي بلا شبكة ولا DOM (يعمل في Node للاختبار).
   الصدق: القيمة غير المتوفرة تُعرض «غير متوفر» لا تُخفى ولا تُختلق؛ كل رقم بوسم (مؤكَّد/تقدير)؛ لا وعد بمبيعات أو أرباح. */
(function (root, factory) { const C = factory(); if (typeof module !== "undefined" && module.exports) module.exports = C; if (root) root.PacksCore = C; })(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  /* داخل نافذة اللوحة: Escape في الإطار لا يصل النافذة الأم، فيُمرَّر إليها لتُغلق */
  try { if (typeof window !== "undefined" && window.parent !== window) document.addEventListener("keydown", function (e) { if (String(e.key || "") === "Escape") window.parent.postMessage({ scoutClose: true }, window.location.origin); }); } catch (x) { }
  const DAY = 86400;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const https = u => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || "")) ? String(u) : "");
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const money = n => Math.round(num(n)).toLocaleString("en-US").replace(/,/g, " ") + " دج";
  const dateOf = s => (s > 0 ? new Date(s * 1000).toISOString().slice(0, 10) : "");
  const secOf = d => { const t = Date.parse(String(d || "") + "T12:00:00Z"); return Number.isFinite(t) ? Math.floor(t / 1000) : 0; };
  const SECTIONS = ["buy", "shipping", "landed", "market", "sell", "profit", "demand", "competition"];
  const STATUSES = ["confirmed", "estimated", "unavailable"];
  const freshness = (at, now) => (!(at > 0) ? "unknown" : now - at <= 30 * DAY ? "fresh" : now - at <= 90 * DAY ? "aging" : "stale");

  const T = {
    confirmed: ["مؤكَّد", "Confirmé"], estimated: ["تقدير", "Estimé"], unavailable: ["غير متوفر", "Indisponible"],
    fresh: ["محدَّثة", "À jour"], aging: ["تقادمت", "Vieillissante"], stale: ["قديمة — راجعها", "Ancienne — à revoir"], unknown: ["تاريخ التحقق غير معروف", "Date de vérification inconnue"],
    high: ["مرتفع", "Élevé"], medium: ["متوسط", "Moyen"], low: ["منخفض", "Faible"],
    buy: ["سعر الشراء", "Prix d'achat"], shipping: ["الشحن", "Expédition"], landed: ["التكلفة الواصلة", "Coût rendu"], market: ["أسعار السوق الجزائري", "Prix du marché algérien"],
    sell: ["سعر البيع المقترح", "Prix de vente suggéré"], profit: ["الربح المتوقع", "Profit attendu"], demand: ["الطلب", "Demande"], competition: ["المنافسة", "Concurrence"],
    sec_buy: ["سعر شراء", "Prix d'achat"], sec_shipping: ["شحن", "Expédition"], sec_landed: ["تكلفة واصلة", "Coût rendu"], sec_market: ["مقارنة السوق", "Comparaison du marché"],
    sec_sell: ["سعر بيع", "Prix de vente"], sec_profit: ["ربح", "Profit"], sec_demand: ["الطلب", "Demande"], sec_competition: ["المنافسة", "Concurrence"],
    disclaimer: ["دراسة معلومات وتحليل؛ لا تضمن مبيعات ولا أرباحاً. الأرقام تعتمد افتراضاتها المعلنة وتاريخ تحققها.", "Étude d'information et d'analyse ; ne garantit ni ventes ni bénéfices. Les chiffres dépendent des hypothèses annoncées et de leur date de vérification."]
  };
  const LANG = { fr: false };
  const t = k => { const x = T[k]; return x ? esc(x[LANG.fr ? 1 : 0]) : esc(k); };
  const tx = k => { const x = T[k]; return x ? x[LANG.fr ? 1 : 0] : k; };

  /* ملخص التغطية قبل الشراء: كم دراسة تحوي كل قسماً (بلا أسماء ولا أرقام) */
  const coverage = o => SECTIONS.map(s => ({ section: s, n: (o && o[s]) | 0 })).filter(x => x.n > 0);

  /* دراسة فارغة بالأقسام «غير متوفر» افتراضياً (الصدق: لا قسم مُدّعى قبل أن يُملأ) */
  function emptyStudy() {
    const ds = {}; SECTIONS.forEach(s => (ds[s] = "unavailable"));
    return { name: "", category: "", summary: "", images: [], specs: [], source: { market: "", url: "", supplier: { name: "", url: "", verified: 0, verified_at: 0, note: "" } }, data_status: ds,
      buy: { price: 0, currency: "USD", at: 0 }, shipping: { cost_dzd: 0, method: "" }, landed: { dzd: 0 }, market: { compare: [] }, sell: { suggested_dzd: 0 },
      profit: { net_dzd: 0, margin_pct: 0, assumptions: [] }, demand: { level: "unknown", note: "" }, competition: { level: "unknown", note: "" },
      audience: "", marketing_idea: "", risks: { supply: "", shipping: "", quality: "" }, confidence: { level: "unknown", note: "" }, verified_at: 0, scout_ref: null };
  }

  /* مسودة دراسة من منتج مؤهَّل في Product Scout. كل ما يُشتق يوسَم «تقدير» (يعتمد المراجع «مؤكَّد» بعد تحقق يدوي)؛ لا طلب/منافسة مختلقة. */
  const MARKET_NAME = { CN: "AliExpress/الصين", FR: "فرنسا", UAE: "الإمارات", DZ: "السوق المحلي" };
  const CUR = { CN: "USD", FR: "EUR", UAE: "AED", DZ: "DZD" };
  function fromScout(item, res, card, now) {
    const s = emptyStudy(), f = (res && res.figures) || {}, it = item || {}, n = now || Math.floor(Date.now() / 1000);
    s.name = String(it.name || "").slice(0, 160); s.category = String(it.cat || "").slice(0, 40);
    s.source.market = MARKET_NAME[it.market] || (it.local ? MARKET_NAME.DZ : "");
    if (num(it.buy) > 0) { s.buy = { price: num(it.buy), currency: it.local ? "DZD" : (CUR[it.market] || "USD"), at: n }; s.data_status.buy = "estimated"; }
    if (f.ship > 0) { s.shipping = { cost_dzd: f.ship, method: f.shipSrc === "entered" ? "رسم مُدخل" : "تقدير الماسح" }; s.data_status.shipping = "estimated"; }
    if (f.landed > 0) { s.landed = { dzd: f.landed }; s.data_status.landed = "estimated"; }
    if (f.sell > 0) { s.sell = { suggested_dzd: f.sell }; s.data_status.sell = "estimated"; }
    if (f.sell > 0 && f.net != null) {
      const ex = f.extras || {}, as = [];
      as.push("سعر البيع " + f.sell + " دج (" + (f.sellSrc === "entered" ? "مُدخل" : "تقدير من سعر مستهدف") + ")");
      if (ex.packaging) as.push("تغليف " + ex.packaging + " دج/قطعة"); if (ex.delivery) as.push("توصيل " + ex.delivery + " دج/قطعة");
      if (ex.returns) as.push("مرتجعات " + ex.returns + " دج/قطعة"); if (ex.ads) as.push("إعلانات " + ex.ads + " دج/قطعة");
      if (f.customs && f.customs.rule) as.push("جمارك تقديرية " + (f.customs.pct || 0) + "%"); else as.push("الجمارك غير محتسبة");
      s.profit = { net_dzd: f.net, margin_pct: f.margin || 0, assumptions: as }; s.data_status.profit = "estimated";
    }
    if (card) { s.scout_ref = { decision: card.decision, status: card.status, confidence: card.confidence ? card.confidence.score : 0, evaluated_at: n, rules: (card.reasons || []).slice(0, 12).map(r => ({ id: r.id, state: r.state })) }; s.confidence = { level: card.confidence ? card.confidence.level : "unknown", note: "من تقييم Product Scout؛ راجعها يدوياً قبل الاعتماد" }; }
    return s;
  }

  /* تحقق مبكر في الواجهة (الخادم هو المرجع): أسماء الحقول الناقصة قبل «جاهزة» */
  function missing(s) { const m = []; if (!s.name) m.push("name"); if (!(s.source && s.source.market)) m.push("source"); if (!s.data_status || s.data_status.buy === "unavailable") m.push("buy"); if (!(s.verified_at > 0)) m.push("verified_at"); return m; }

  /* عرض دراسة لمشترٍ: HTML مهرَّب بالكامل. unavailable ⇒ «غير متوفر» ظاهرة (لا إخفاء) */
  function badge(st) { return '<span class="pk-bd ' + esc(st) + '">' + t(st) + "</span>"; }
  function row(sec, body, st) { return '<div class="pk-r"><span class="pk-k">' + t(sec) + " " + badge(st) + '</span><span class="pk-v">' + body + "</span></div>"; }
  const NA = '<span class="pk-na">' + "—" + "</span>";
  function studyHtml(s, now) {
    const ds = s.data_status || {}, n = now || Math.floor(Date.now() / 1000), fr = freshness(s.verified_at, n), sup = (s.source && s.source.supplier) || {};
    const val = (k, f) => (ds[k] && ds[k] !== "unavailable" ? f() : NA);
    const imgs = (s.images || []).map(https).filter(Boolean).slice(0, 3).map(u => '<img src="' + esc(u) + '" alt="" loading="lazy" referrerpolicy="no-referrer">').join("");
    const link = (u, label) => (https(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>" : esc(label));
    let h = '<article class="pk-study"><header><h3>' + esc(s.name) + '</h3><div class="pk-meta"><span class="pk-fr ' + fr + '">' + t(fr) + (s.verified_at > 0 ? " · " + esc(dateOf(s.verified_at)) : "") + '</span>' +
      (s.confidence && s.confidence.level && s.confidence.level !== "unknown" ? '<span class="pk-cf">' + (LANG.fr ? "Confiance : " : "الثقة: ") + t(s.confidence.level) + "</span>" : "") + "</div></header>";
    if (imgs) h += '<div class="pk-imgs">' + imgs + "</div>";
    if (s.summary) h += '<p class="pk-sum">' + esc(s.summary) + "</p>";
    h += '<div class="pk-rows">';
    h += '<div class="pk-r"><span class="pk-k">' + (LANG.fr ? "Source" : "المصدر") + '</span><span class="pk-v">' + link(s.source && s.source.url, (s.source && s.source.market) || "—") + "</span></div>";
    h += '<div class="pk-r"><span class="pk-k">' + (LANG.fr ? "Fournisseur" : "المورّد") + '</span><span class="pk-v">' + (sup.name ? link(sup.url, sup.name) + (sup.verified ? ' <span class="pk-bd confirmed">' + (LANG.fr ? "vérifié" : "موثَّق") + (sup.verified_at > 0 ? " " + esc(dateOf(sup.verified_at)) : "") + "</span>" : ' <span class="pk-bd unavailable">' + (LANG.fr ? "non vérifié" : "غير موثَّق") + "</span>") + (sup.note ? '<br><small>' + esc(sup.note) + "</small>" : "") : NA) + "</span></div>";
    h += row("buy", val("buy", () => esc((s.buy.price || 0) + " " + (s.buy.currency || "")) + (s.buy.at > 0 ? " <small>(" + esc(dateOf(s.buy.at)) + ")</small>" : "")), ds.buy || "unavailable");
    h += row("shipping", val("shipping", () => esc(money(s.shipping.cost_dzd)) + (s.shipping.method ? " <small>" + esc(s.shipping.method) + "</small>" : "")), ds.shipping || "unavailable");
    h += row("landed", val("landed", () => esc(money(s.landed.dzd))), ds.landed || "unavailable");
    h += row("market", val("market", () => ((s.market.compare || []).map(c => esc(c.source) + ": " + esc(money(c.price_dzd)) + (c.at > 0 ? " <small>(" + esc(dateOf(c.at)) + ")</small>" : "") + (https(c.url) ? ' <a href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">↗</a>' : "")).join("<br>") || NA)), ds.market || "unavailable");
    h += row("sell", val("sell", () => esc(money(s.sell.suggested_dzd))), ds.sell || "unavailable");
    h += row("profit", val("profit", () => esc(money(s.profit.net_dzd)) + " · " + esc(s.profit.margin_pct) + "%" + '<ul class="pk-as">' + (s.profit.assumptions || []).map(a => "<li>" + esc(a) + "</li>").join("") + "</ul>"), ds.profit || "unavailable");
    h += row("demand", val("demand", () => t(s.demand.level) + (s.demand.note ? " — " + esc(s.demand.note) : "")), ds.demand || "unavailable");
    h += row("competition", val("competition", () => t(s.competition.level) + (s.competition.note ? " — " + esc(s.competition.note) : "")), ds.competition || "unavailable");
    h += "</div>";
    if (s.audience) h += '<p><b>' + (LANG.fr ? "Public cible : " : "الجمهور المستهدف: ") + "</b>" + esc(s.audience) + "</p>";
    if (s.marketing_idea) h += '<p><b>' + (LANG.fr ? "Idée marketing : " : "فكرة تسويقية: ") + "</b>" + esc(s.marketing_idea) + "</p>";
    const rk = s.risks || {}, rs = [["supply", LANG.fr ? "Approvisionnement" : "التوريد"], ["shipping", LANG.fr ? "Expédition" : "الشحن"], ["quality", LANG.fr ? "Qualité" : "الجودة"]].filter(x => rk[x[0]]);
    if (rs.length) h += '<div class="pk-risk"><b>' + (LANG.fr ? "Risques" : "المخاطر") + "</b><ul>" + rs.map(x => "<li><b>" + esc(x[1]) + ":</b> " + esc(rk[x[0]]) + "</li>").join("") + "</ul></div>";
    if (s.confidence && s.confidence.note) h += '<p class="pk-note">' + esc(s.confidence.note) + "</p>";
    return h + "</article>";
  }

  return { esc, https, num, money, dateOf, secOf, SECTIONS, STATUSES, freshness, t, tx, T, LANG, coverage, emptyStudy, fromScout, missing, studyHtml, badge };
});
