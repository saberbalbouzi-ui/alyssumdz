/* واجهة «تأهيل المنتجات» للتاجر (Product Scout v2): ملفات شروط متعددة، إعدادات قابلة للتعديل، قائمة منتجات بحكم مؤهل/يحتاج تحققاً/غير مؤهل،
   وعروض Affiliate والموردين منفصلة. كل الحساب من ScoutEngine (الذي يعتمد calc الماسح نفسه) فالأرقام تتطابق مع الماسح.
   لا شبكة لشيء محلي: يعمل بلا API؛ العروض فقط تحتاجها وتُظهر حالة صريحة إن غابت. القيم التقديرية تحمل وسم «تقدير». */
(function () {
  "use strict";
  const E = window.ScoutEngine, D = window.ScoutDeals;
  const ST = localStorage, root = document.getElementById("sc-root");
  const FR = (ST.getItem("alyssum_lang") || ST.getItem("store_lang")) === "fr";
  const L = {
    title: ["تأهيل المنتجات", "Qualification des produits"], back: ["رجوع للوحة", "Retour au panneau"],
    prof: ["ملف الشروط", "Profil de conditions"], new: ["ملف جديد", "Nouveau profil"], dup: ["نسخ", "Dupliquer"], del: ["حذف", "Supprimer"],
    pname: ["اسم الملف", "Nom du profil"], maxWeight: ["أقصى وزن (غ)", "Poids max (g)"], minBuy: ["أدنى سعر شراء (دج)", "Prix d'achat min (DA)"], maxBuy: ["أعلى سعر شراء (دج)", "Prix d'achat max (DA)"],
    maxLanded: ["أعلى تكلفة واصلة (دج)", "Coût rendu max (DA)"], minNetProfit: ["أدنى ربح صافٍ (دج)", "Bénéfice net min (DA)"], minMargin: ["أدنى هامش %", "Marge min %"],
    targetSell: ["سعر بيع مستهدف (تقدير)", "Prix de vente cible (estimé)"], packaging: ["تغليف/قطعة", "Emballage/pièce"], delivery: ["توصيل/قطعة", "Livraison/pièce"], ads: ["إعلان/قطعة", "Pub/pièce"], returnsPct: ["احتياطي مرتجعات %", "Réserve retours %"],
    zero: ["صفر = بلا حد", "0 = sans limite"], sellcosts: ["تكاليف البيع (اختيارية، تدخل في الربح الصافي)", "Coûts de vente (optionnels, inclus dans le net)"],
    cond: ["الشروط", "Conditions"], set: ["الإعدادات المشتركة", "Paramètres communs"], cards: ["وسائل دفع مخصصة", "Moyens de paiement personnalisés"],
    cardAdd: ["إضافة وسيلة", "Ajouter"], label: ["الاسم", "Nom"], fee: ["عمولة %", "Commission %"], fixed: ["رسم ثابت/قطعة", "Frais fixe/pièce"],
    customs: ["قواعد الجمارك (تقديرية — عدّلها بحسب فئتك)", "Règles douanières (estimées — à adapter)"], on: ["مفعّلة", "Active"], market: ["السوق", "Marché"], minValue: ["من قيمة (دج)", "À partir de (DA)"], pct: ["النسبة %", "Taux %"],
    customsNote: ["لا يوقف نقص بيانات الجمارك الحساب؛ القاعدة المعطّلة تعني جمارك صفراً مع تنبيه عند القيم العالية.", "L'absence de données douanières ne bloque pas le calcul; règle désactivée = douane 0 avec avertissement pour les valeurs élevées."],
    rates: ["أسعار الصرف (اتركها فارغة لقيم الماسح)", "Taux de change (vide = valeurs du scanner)"],
    items: ["المنتجات", "Produits"], import: ["استيراد من المنتجات المحفوظة في الماسح", "Importer depuis les produits enregistrés du scanner"],
    add: ["إضافة منتج", "Ajouter un produit"], name: ["الاسم", "Nom"], buy: ["سعر الشراء", "Prix d'achat"], weight: ["الوزن (غ)", "Poids (g)"], sell: ["سعر البيع (دج)", "Prix de vente (DA)"],
    ship: ["رسم الشحن (دج)", "Frais d'envoi (DA)"], shipAuto: ["شحن الماسح", "Envoi du scanner"], shipCustom: ["شحن مخصص", "Envoi personnalisé"], local: ["مورد محلي (دج)", "Fournisseur local (DA)"],
    q: ["مؤهل", "Qualifié"], n: ["يحتاج تحققاً", "À vérifier"], r: ["غير مؤهل", "Non qualifié"], all: ["الكل", "Tous"],
    landed: ["التكلفة الواصلة", "Coût rendu"], net: ["الربح الصافي", "Bénéfice net"], margin: ["الهامش", "Marge"], roi: ["العائد", "ROI"],
    entered: ["مُدخل", "saisi"], estimated: ["تقدير", "estimé"], actual: ["مؤكَّد", "confirmé"], dflt: ["افتراضي", "défaut"],
    matches: ["مطابق لحساب الماسح", "conforme au scanner"], mismatch: ["اختلاف عن الماسح", "écart avec le scanner"],
    rule_weight: ["الوزن", "Poids"], rule_buy_min: ["سعر الشراء الأدنى", "Achat min"], rule_buy_max: ["سعر الشراء الأعلى", "Achat max"], rule_landed_max: ["التكلفة الواصلة", "Coût rendu"],
    rule_shipping: ["رسم الشحن مجهول", "Frais d'envoi inconnus"], rule_net_profit: ["الربح الصافي", "Bénéfice net"], rule_margin: ["الهامش", "Marge"],
    w_customs: ["قيمة عالية والجمارك غير محتسبة: فعّل قاعدة جمارك في الإعدادات إن كانت تنطبق.", "Valeur élevée, douane non calculée : activez une règle douanière si applicable."],
    w_sell: ["سعر البيع مأخوذ من السعر المستهدف (تقدير).", "Prix de vente tiré de la cible (estimation)."], w_weight: ["الوزن تقديري.", "Poids estimé."],
    fixh: ["أكمل البيانات الناقصة:", "Complétez les données manquantes :"], fixsave: ["حفظ", "Enregistrer"], rm: ["حذف المنتج", "Supprimer le produit"],
    noitems: ["لا منتجات بعد. استورد من الماسح أو أضف منتجاً أو قيّم عرضاً من الأسفل.", "Aucun produit. Importez, ajoutez ou évaluez une offre."],
    offers: ["العروض", "Offres"], aff: ["عروض Affiliate", "Offres Affiliate"], sup: ["عروض الموردين", "Offres fournisseurs"],
    affNote: ["روابط شراكة: قد يتلقى المتجر عمولة عند الشراء منها دون أي زيادة عليك.", "Liens partenaires : la boutique peut toucher une commission sans surcoût pour vous."],
    supNote: ["موردون معتمدون فقط. الأسعار والشروط من المورد.", "Fournisseurs approuvés uniquement. Prix et conditions fournis par le fournisseur."],
    noaff: ["لا عروض Affiliate معتمدة حالياً.", "Aucune offre Affiliate approuvée pour le moment."], nosup: ["لا موردين معتمدين بعروض حالياً.", "Aucun fournisseur approuvé avec offres pour le moment."],
    off: ["خدمة العروض غير متاحة الآن؛ باقي الأداة تعمل كاملة.", "Service d'offres indisponible ; le reste de l'outil fonctionne."], err: ["تعذّر تحميل العروض.", "Chargement des offres impossible."],
    open: ["فتح العرض", "Ouvrir l'offre"], eval: ["قيّم", "Évaluer"], ask: ["اطلب العرض", "Demander l'offre"], asked: ["وصل طلبك للمورد", "Demande envoyée"], askFail: ["تعذّر الإرسال", "Envoi impossible"],
    min: ["أدنى كمية", "Qté min"], stock: ["المخزون", "Stock"], lead: ["مدة التجهيز (يوم)", "Délai (jours)"], devnote: ["تُحفظ ملفاتك على هذا الجهاز.", "Vos profils sont enregistrés sur cet appareil."],
    d_go: ["اشترِ", "Acheter"], d_check: ["تحقق أولاً", "Vérifier d'abord"], d_skip: ["تجاوزه", "Passer"], d_mixed: ["مختلط: اختر الأفضل", "Mixte : choisissez les meilleurs"], d_empty: ["لا اختيار", "Aucune sélection"],
    dcard: ["بطاقة القرار", "Fiche de décision"], conf: ["الثقة", "Confiance"], conf_high: ["عالية", "élevée"], conf_medium: ["متوسطة", "moyenne"], conf_low: ["منخفضة", "faible"], srcs: ["مصادر البيانات", "Sources des données"],
    f_buy: ["سعر الشراء", "Prix d'achat"], f_sell: ["سعر البيع", "Prix de vente"], f_weight: ["الوزن", "Poids"], f_shipping: ["الشحن", "Envoi"], f_customs: ["الجمارك", "Douane"],
    pRegex: ["", ""], saved: ["تم الحفظ", "Enregistré"], dz: ["دج", "DA"]
  };
  const t = k => (L[k] ? L[k][FR ? 1 : 0] : k);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const fmt = n => n == null ? "—" : (Math.round(n)).toLocaleString("en-US").replace(/,/g, " ") + "\u00a0" + t("dz");
  const T = () => (typeof AdminSourcing !== "undefined" && AdminSourcing._t) || null; /* const عام: ليس خاصية على window */
  const G = () => Object.assign({}, T() ? T().DEF_G() : E.DEFAULT_G(), {});
  let S = E.loadState(ST);
  if (!S.profiles.length) { S.profiles = [E.DEFAULT_PROFILE()]; S.active = S.profiles[0].id; }
  let filter = "all", offers = { state: "idle", affiliate: [], suppliers: [] }, offTab = "aff";
  const EMB = window.parent !== window;
  const save = () => { const r = E.saveState(ST, S); if (EMB) { try { window.parent.postMessage({ scoutSaved: true }, location.origin); } catch (x) { } } return r; };
  const prof = () => S.profiles.find(p => p.id === S.active) || S.profiles[0];
  const uid = p => p + Math.random().toString(36).slice(2, 8);
  const badge = src => src === "estimated" ? '<span class="sc-bd est">' + t("estimated") + "</span>" : src === "actual" ? '<span class="sc-bd">' + t("actual") + "</span>" : src === "default" ? '<span class="sc-bd def">' + t("dflt") + "</span>" : src ? '<span class="sc-bd">' + t("entered") + "</span>" : "";

  const evalAll = () => E.evaluateAll(S.items, prof(), S.settings, G(), T() && T().calc);

  /* ───── الرسم ───── */
  const pf = (k, label, v, step) => '<label class="sc-f">' + t(label) + '<input type="number" inputmode="decimal" min="0" step="' + (step || 1) + '" data-p="' + k + '" value="' + (v || "") + '" placeholder="0"></label>';
  function head() {
    return '<div class="sc-top"><h1>' + t("title") + '</h1>' + (EMB ? "" : '<a class="sc-btn sm" href="../../admin.html">' + t("back") + "</a>") + "</div>";
  }
  function profCard() {
    const p = prof();
    return '<div class="sc-card"><h2>' + t("prof") + '</h2><div class="sc-row"><select class="sc-in" id="sc-psel" style="max-width:260px">' + S.profiles.map(x => '<option value="' + esc(x.id) + '"' + (x.id === p.id ? " selected" : "") + ">" + esc(x.name) + "</option>").join("") + "</select>" +
      '<button class="sc-btn sm" id="sc-pnew">' + t("new") + '</button><button class="sc-btn sm" id="sc-pdup">' + t("dup") + '</button><button class="sc-btn sm red" id="sc-pdel"' + (S.profiles.length < 2 ? " disabled" : "") + ">" + t("del") + "</button></div>" +
      '<h3>' + t("cond") + '</h3><p class="sc-note">' + t("zero") + '</p><div class="sc-grid"><label class="sc-f">' + t("pname") + '<input type="text" data-p="name" value="' + esc(p.name) + '"></label>' +
      pf("maxWeight", "maxWeight", p.maxWeight) + pf("minBuy", "minBuy", p.minBuy) + pf("maxBuy", "maxBuy", p.maxBuy) + pf("maxLanded", "maxLanded", p.maxLanded) + pf("minNetProfit", "minNetProfit", p.minNetProfit) + pf("minMargin", "minMargin", p.minMargin, 0.1) + pf("targetSell", "targetSell", p.targetSell) + "</div>" +
      '<details class="sc-d"><summary>' + t("sellcosts") + '</summary><div class="sc-grid" style="margin-top:8px">' + pf("packaging", "packaging", p.packaging) + pf("delivery", "delivery", p.delivery) + pf("ads", "ads", p.ads) + pf("returnsPct", "returnsPct", p.returnsPct, 0.1) + "</div></details>" +
      '<p class="sc-note">' + t("devnote") + "</p></div>";
  }
  function setCard() {
    const s = S.settings, g = s.G || {};
    return '<div class="sc-card"><details class="sc-d" style="margin:0;border:0;padding:0"><summary><h2 style="margin:0">' + t("set") + "</h2></summary>" +
      "<h3>" + t("cards") + "</h3>" + (s.customCards.length ? '<div class="sc-scroll"><table class="sc-tbl"><tr><th>' + t("label") + "</th><th>" + t("fee") + "</th><th>" + t("fixed") + "</th><th></th></tr>" + s.customCards.map((c, i) => '<tr><td><input class="sc-in" data-cc="' + i + '" data-k="label" value="' + esc(c.label) + '"></td><td><input class="sc-in" type="number" step="0.1" data-cc="' + i + '" data-k="feePct" value="' + c.feePct + '"></td><td><input class="sc-in" type="number" data-cc="' + i + '" data-k="fixed" value="' + c.fixed + '"></td><td><button class="sc-btn sm red" data-ccdel="' + i + '">×</button></td></tr>').join("") + "</table></div>" : "") +
      '<div class="sc-row" style="margin-top:6px"><button class="sc-btn sm" id="sc-ccadd">' + t("cardAdd") + "</button></div>" +
      "<h3>" + t("customs") + '</h3><p class="sc-note">' + t("customsNote") + '</p><div class="sc-scroll"><table class="sc-tbl"><tr><th>' + t("on") + "</th><th>" + t("market") + "</th><th>" + t("minValue") + "</th><th>" + t("pct") + "</th></tr>" +
      s.customsRules.map((r, i) => '<tr><td><label class="sc-chk"><input type="checkbox" data-cr="' + i + '" data-k="on"' + (r.on ? " checked" : "") + '><span class="sc-bd est">' + t("estimated") + '</span></label></td><td><select class="sc-in" data-cr="' + i + '" data-k="market">' + ["*", "CN", "FR", "UAE"].map(m => '<option value="' + m + '"' + (r.market === m ? " selected" : "") + ">" + m + "</option>").join("") + '</select></td><td><input class="sc-in" type="number" data-cr="' + i + '" data-k="minValue" value="' + r.minValue + '"></td><td><input class="sc-in" type="number" step="0.1" data-cr="' + i + '" data-k="pct" value="' + r.pct + '"></td></tr>').join("") + "</table></div>" +
      "<h3>" + t("rates") + '</h3><div class="sc-grid">' + ["EUR", "USD", "AED"].map(k => '<label class="sc-f">' + k + '<input type="number" step="0.1" data-g="' + k + '" value="' + (g[k] || "") + '" placeholder="' + (G()[k] || "") + '"></label>').join("") + "</div></details></div>";
  }
  function addCard() {
    const M = T() ? T().MARKETS : { FR: { name: "FR" }, UAE: { name: "UAE" }, CN: { name: "CN" } };
    return '<details class="sc-d"><summary>' + t("add") + '</summary><div class="sc-grid" style="margin-top:8px"><label class="sc-f">' + t("name") + '<input id="sa-name" type="text"></label>' +
      '<label class="sc-f">' + t("market") + '<select id="sa-mk">' + Object.keys(M).map(k => '<option value="' + k + '">' + esc(M[k].name) + "</option>").join("") + '<option value="DZ">' + t("local") + "</option></select></label>" +
      '<label class="sc-f">' + t("buy") + '<input id="sa-buy" type="number" step="0.01" min="0"></label><label class="sc-f">' + t("weight") + '<input id="sa-w" type="number" min="0"></label><label class="sc-f">' + t("sell") + '<input id="sa-sell" type="number" min="0"></label>' +
      '<label class="sc-f">' + t("ship") + '<input id="sa-ship" type="number" min="0" placeholder="' + t("shipAuto") + '"></label></div><div class="sc-row" style="margin-top:8px"><button class="sc-btn pri sm" id="sa-go">' + t("add") + "</button></div></details>";
  }
  function figure(lbl, v, src) { return "<div>" + lbl + "<b>" + v + "</b>" + (src ? badge(src) : "") + "</div>"; }
  function itemCard(r) {
    const it = r.item, res = r.res, f = res.figures, cl = res.status === "qualified" ? "q" : res.status === "needs_check" ? "n" : "r", stl = cl === "q" ? t("q") : cl === "n" ? t("n") : t("r");
    const rules = res.rules.map(x => { const ic = x.state === "pass" ? "✓" : x.state === "fail" ? "✗" : "?"; const val = x.v == null ? "" : " — " + (x.id === "weight" ? x.v + " g" : x.id === "margin" ? x.v + "%" : fmt(x.v)) + (x.limit ? " / " + (x.id === "weight" ? x.limit + " g" : x.id === "margin" ? x.limit + "%" : fmt(x.limit)) : ""); return '<li class="' + x.state + '"><span>' + ic + "</span><span>" + t("rule_" + x.id) + val + badge(x.src === "estimated" ? "estimated" : "") + "</span></li>"; }).join("");
    const warns = res.warnings.map(w => '<div class="sc-warn">' + t(w.id === "customs_unverified" ? "w_customs" : w.id === "sell_estimated" ? "w_sell" : "w_weight") + "</div>").join("");
    const need = res.need.filter(n => n === "weight" || n === "net_profit" || n === "margin" || n === "shipping");
    let fix = "";
    if (need.length) {
      const fs = [];
      if (need.includes("weight")) fs.push('<label class="sc-f">' + t("weight") + '<input type="number" min="0" data-fx="weight" data-id="' + esc(it.id) + '"></label>');
      if (need.includes("net_profit") || need.includes("margin")) fs.push('<label class="sc-f">' + t("sell") + '<input type="number" min="0" data-fx="sell" data-id="' + esc(it.id) + '"></label>');
      if (need.includes("shipping")) fs.push('<label class="sc-f">' + t("ship") + '<input type="number" min="0" data-fx="customShip" data-id="' + esc(it.id) + '"></label>');
      fix = '<div class="sc-note" style="margin-top:8px">' + t("fixh") + '</div><div class="sc-fix">' + fs.join("") + '<button class="sc-btn pri sm" data-fxsave="' + esc(it.id) + '">' + t("fixsave") + "</button></div>";
    }
    const dc = E.decisionCard(it, res, prof()), cl2 = dc.confidence.level;
    const dcard = '<details class="sc-d"><summary>' + t("dcard") + ' — ' + t(dc.decision === "go" ? "d_go" : dc.decision === "check" ? "d_check" : "d_skip") + ' · ' + t("conf") + ' ' + t("conf_" + cl2) + ' (' + Math.round(dc.confidence.score * 100) + '%)</summary><p class="sc-note">' + t("srcs") + '</p><ul class="sc-rules">' + dc.confidence.parts.map(x => '<li><span>' + (x.src ? '·' : '?') + '</span><span>' + t("f_" + x.field) + ' — ' + (x.value == null ? "—" : (x.field === "weight" ? x.value + " g" : fmt(x.value))) + (x.src ? badge(x.src === "default" ? "default" : x.src) : '<span class="sc-bd est">?</span>') + '</span></li>').join("") + "</ul></details>";
    const same = res.scout ? (res.scout.landed === f.landedBase ? '<span class="sc-bd">' + t("matches") + "</span>" : '<span class="sc-bd est">' + t("mismatch") + "</span>") : "";
    return '<div class="sc-it ' + cl + '"><div class="sc-it-h"><b>' + esc(it.name || "—") + '</b><span class="sc-st ' + cl + '">' + stl + '</span><button class="sc-btn sm red" data-rm="' + esc(it.id) + '" aria-label="' + t("rm") + '">×</button></div>' +
      '<div class="sc-fig">' + figure(t("landed"), fmt(f.landed)) + figure(t("sell"), fmt(f.sell), f.sellSrc) + figure(t("net"), fmt(f.net)) + figure(t("margin"), f.margin == null ? "—" : f.margin + "%") + figure(t("roi"), f.roi == null ? "—" : f.roi + "%") + "</div>" +
      '<ul class="sc-rules">' + rules + "</ul>" + warns + same + dcard + fix + "</div>";
  }
  function itemsCard() {
    const ev = evalAll(), c = ev.counts;
    const tabs = [["all", t("all"), c.total], ["qualified", t("q"), c.qualified], ["needs_check", t("n"), c.needs_check], ["rejected", t("r"), c.rejected]];
    const list = ev.results.filter(r => filter === "all" || r.res.status === filter);
    return '<div class="sc-card" id="sc-items-card"><h2>' + t("items") + '</h2><div class="sc-row" style="margin-bottom:8px"><button class="sc-btn sm" id="sc-imp">' + t("import") + "</button></div>" + addCard() +
      '<div class="sc-tabs" style="margin-top:10px">' + tabs.map(x => '<button data-flt="' + x[0] + '"' + (filter === x[0] ? ' class="on"' : "") + ">" + x[1] + " (" + x[2] + ")</button>").join("") + "</div>" +
      (list.length ? '<div class="sc-items">' + list.map(itemCard).join("") + "</div>" : '<div class="sc-empty">' + t("noitems") + "</div>") + "</div>";
  }
  function offerCard(o, kind, sup) {
    if (kind === "aff") return '<div class="sc-of">' + (o.img ? '<img src="' + esc(o.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : "") + "<b>" + esc(o.title) + "</b><span>" + esc(o.price) + " " + esc(o.currency) + (o.weight_g ? " · " + o.weight_g + " g" : "") + '</span><span class="sc-note">' + esc(o.program) + '</span><div class="sc-row"><button class="sc-btn sm" data-aev="' + o.id + '">' + t("eval") + '</button><button class="sc-btn pri sm" data-aop="' + o.id + '">' + t("open") + "</button></div></div>";
    return '<div class="sc-of">' + (o.img ? '<img src="' + esc(o.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : "") + "<b>" + esc(o.title) + "</b><span>" + fmt(o.price_special) + (o.price_regular ? ' <s class="sc-note">' + fmt(o.price_regular) + "</s>" : "") + '</span><span class="sc-note">' + esc(sup.name) + " · " + t("min") + " " + o.min_qty + (o.stock != null ? " · " + t("stock") + " " + o.stock : "") + (o.lead_days ? " · " + t("lead") + " " + o.lead_days : "") + '</span><div class="sc-row"><button class="sc-btn sm" data-sev="' + sup.id + ":" + o.id + '">' + t("eval") + '</button><button class="sc-btn pri sm" data-slead="' + sup.id + ":" + o.id + '">' + t("ask") + "</button></div></div>";
  }
  function offersCard() {
    let body = "";
    if (offers.state === "off") body = '<div class="sc-empty">' + t("off") + "</div>";
    else if (offers.state === "error") body = '<div class="sc-empty">' + t("err") + "</div>";
    else if (offTab === "aff") body = '<p class="sc-note">' + t("affNote") + "</p>" + (offers.affiliate.length ? '<div class="sc-off">' + offers.affiliate.map(o => offerCard(o, "aff")).join("") + "</div>" : '<div class="sc-empty">' + t("noaff") + "</div>");
    else { const all = []; offers.suppliers.forEach(s => s.offers.forEach(o => all.push([o, s]))); body = '<p class="sc-note">' + t("supNote") + "</p>" + (all.length ? '<div class="sc-off">' + all.map(x => offerCard(x[0], "sup", x[1])).join("") + "</div>" : '<div class="sc-empty">' + t("nosup") + "</div>"); }
    return '<div class="sc-card"><h2>' + t("offers") + '</h2><div class="sc-tabs"><button data-otab="aff"' + (offTab === "aff" ? ' class="on"' : "") + ">" + t("aff") + '</button><button data-otab="sup"' + (offTab === "sup" ? ' class="on"' : "") + ">" + t("sup") + "</button></div>" + body + "</div>";
  }
  function draw(keep) {
    const act = document.activeElement, id = act && act.id, key = act && act.dataset && (act.dataset.p || act.dataset.g), pos = act && act.selectionStart;
    root.innerHTML = head() + profCard() + setCard() + itemsCard() + offersCard();
    if (keep) { const el = (id && document.getElementById(id)) || (key && root.querySelector('[data-p="' + key + '"],[data-g="' + key + '"]')); if (el && el.focus) { el.focus(); try { if (pos != null && el.setSelectionRange && el.type === "text") el.setSelectionRange(pos, pos); } catch (e) { } } }
  }
  /* تحديث النتائج فقط (أثناء الكتابة في الشروط) كي لا يفقد الحقل تركيزه */
  function swap(id, html) { const old = document.getElementById(id); if (!old) return false; const tmp = document.createElement("div"); tmp.innerHTML = html; old.replaceWith(tmp.firstChild); return true; }
  function refreshItems() { if (!swap("sc-items-card", itemsCard())) draw(); }

  /* ───── الأحداث ───── */
  const itemById = id => S.items.find(x => String(x.id) === String(id));
  root.addEventListener("input", e => {
    const el = e.target, p = prof();
    if (el.dataset.p) { p[el.dataset.p] = el.type === "number" ? num(el.value) : el.value; S.profiles[S.profiles.findIndex(x => x.id === p.id)] = E.cleanProfile(p); S.profiles = S.profiles.map(E.cleanProfile); save(); if (el.dataset.p === "name") { const o = root.querySelector("#sc-psel option:checked"); if (o) o.textContent = p.name; } refreshItems(); }
    else if (el.dataset.g) { const v = num(el.value); if (v > 0) S.settings.G[el.dataset.g] = v; else delete S.settings.G[el.dataset.g]; S.settings = E.cleanSettings(S.settings); save(); refreshItems(); }
    else if (el.dataset.cc != null && el.dataset.k) { const c = S.settings.customCards[+el.dataset.cc]; if (c) { c[el.dataset.k] = el.type === "number" ? num(el.value) : el.value; S.settings = E.cleanSettings(S.settings); save(); refreshItems(); } }
    else if (el.dataset.cr != null && el.dataset.k) { const r = S.settings.customsRules[+el.dataset.cr]; if (r) { r[el.dataset.k] = el.type === "checkbox" ? el.checked : el.type === "number" ? num(el.value) : el.value; S.settings = E.cleanSettings(S.settings); save(); refreshItems(); } }
  });
  root.addEventListener("change", e => {
    const el = e.target;
    if (el.id === "sc-psel") { S.active = el.value; save(); draw(); }
    else if (el.dataset.cr != null && el.type !== "number" && el.type !== "text") { const r = S.settings.customsRules[+el.dataset.cr]; if (r) { r[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; S.settings = E.cleanSettings(S.settings); save(); refreshItems(); } }
  });
  async function onClick(e) {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (b.id === "sc-pnew") { const p = E.cleanProfile(Object.assign(E.DEFAULT_PROFILE(), { id: uid("p"), name: t("new") + " " + (S.profiles.length + 1) })); S.profiles.push(p); S.active = p.id; save(); draw(); }
    else if (b.id === "sc-pdup") { const p = E.cleanProfile(Object.assign({}, prof(), { id: uid("p"), name: prof().name + " 2" })); S.profiles.push(p); S.active = p.id; save(); draw(); }
    else if (b.id === "sc-pdel") { if (S.profiles.length > 1) { S.profiles = S.profiles.filter(x => x.id !== S.active); S.active = S.profiles[0].id; save(); draw(); } }
    else if (b.id === "sc-ccadd") { S.settings.customCards.push({ id: uid("cc"), label: t("label"), feePct: 0, fixed: 0 }); S.settings = E.cleanSettings(S.settings); save(); draw(); }
    else if (d.ccdel != null) { S.settings.customCards.splice(+d.ccdel, 1); save(); draw(); }
    else if (b.id === "sc-imp") { let arr = []; try { arr = JSON.parse(ST.getItem("alyssum_src_saved") || "[]"); } catch (x) { } let n = 0; (Array.isArray(arr) ? arr : []).forEach(s => { if (s && s.f && !S.items.some(x => "s" + s.id === String(x.id))) { S.items.push({ id: "s" + s.id, name: s.name || (s.f && s.f.name) || "", f: Object.assign({}, s.f) }); n++; } }); save(); draw(); }
    else if (b.id === "sa-go") { const g = i => document.getElementById(i).value, mk = g("sa-mk"), buy = num(g("sa-buy")); if (!(buy > 0)) return; const w = num(g("sa-w")), sell = num(g("sa-sell")), sh = num(g("sa-ship")); const it = mk === "DZ" ? { id: uid("m"), name: g("sa-name"), local: true, buy, ship: sh, weight: w, sell } : { id: uid("m"), name: g("sa-name"), f: { market: mk, shipId: sh > 0 ? "custom" : (T().MARKETS[mk].ship[0].id), customShip: sh, buy, weight: w, sell } }; S.items.unshift(it); save(); draw(); }
    else if (d.flt) { filter = d.flt; draw(); }
    else if (d.rm) { S.items = S.items.filter(x => String(x.id) !== d.rm); save(); draw(); }
    else if (d.fxsave) { const it = itemById(d.fxsave); if (!it) return; root.querySelectorAll('[data-id="' + d.fxsave + '"]').forEach(inp => { const v = num(inp.value); if (!(v > 0)) return; const k = inp.dataset.fx; if (it.local) { if (k === "customShip") it.ship = v; else it[k] = v; } else { it.f = it.f || {}; if (k === "customShip") { it.f.shipId = "custom"; it.f.customShip = v; } else it.f[k] = v; } }); save(); draw(); }
    else if (d.otab) { offTab = d.otab; draw(); }
    else if (d.aev) { const o = offers.affiliate.find(x => x.id === +d.aev); if (o) { S.items.unshift(Object.assign(D.affItem(o, 0), { id: "aff" + o.id + "-" + uid("") })); save(); filter = "all"; draw(); } }
    else if (d.aop) { const l = await D.click(+d.aop); if (l) window.open(l, "_blank", "noopener,noreferrer"); }
    else if (d.sev) { const [sid, oid] = d.sev.split(":").map(Number), s = offers.suppliers.find(x => x.id === sid), o = s && s.offers.find(x => x.id === oid); if (o) { S.items.unshift(Object.assign(D.offerItem(s, o), { id: uid("o") })); save(); filter = "all"; draw(); } }
    else if (d.slead) { const [sid, oid] = d.slead.split(":").map(Number), ok = await D.lead(sid, oid, ""); b.textContent = ok ? t("asked") : t("askFail"); b.disabled = !!ok; }
  }
  root.addEventListener("click", e => { onClick(e).catch(() => { }); });
  draw();
  D.load().then(r => { offers = r; draw(true); }).catch(() => { offers = { state: "error", affiliate: [], suppliers: [] }; draw(true); });
  window.ScoutUI = { _state: () => S, _redraw: draw, _offers: () => offers };
})();
