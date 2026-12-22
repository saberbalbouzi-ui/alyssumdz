/* حزم الدراسات — واجهة التاجر: تصفّح الحزم المنشورة ووصف محتواها قبل الشراء، الشراء من رصيد المحفظة، فتح الدراسات المشتراة، سجل المشتريات.
   كل بيانات الخادم تُهرَّب قبل العرض. لا مفتاح ولا توكن هنا: النداءات عبر ScoutDeals.call (جلسة اللوحة أو جسر الإطار) والخادم يفرض الصلاحيات. */
(function () {
  "use strict";
  const C = window.PacksCore, root = document.getElementById("pk-root"), esc = C.esc, ST = localStorage;
  const FR = (ST.getItem("alyssum_lang") || ST.getItem("store_lang")) === "fr"; C.LANG.fr = FR;
  const L = {
    title: ["حزم الدراسات", "Packs d'études"], store: ["الحزم المتاحة", "Packs disponibles"], mine: ["مشترياتي", "Mes achats"],
    sub: ["دراسات منتجات مستقلة جرى بحثها والتحقق منها، تبيعها SABYOR بسعر واحد. معلومات وتحليل — لا ضمان مبيعات ولا أرباح.", "Études de produits indépendantes, recherchées et vérifiées, vendues par SABYOR à prix unique. Information et analyse — aucune garantie de ventes ou de bénéfices."],
    count: ["دراسات", "études"], covers: ["ما تغطيه الدراسات:", "Ce que couvrent les études :"], of: ["من", "sur"],
    buy: ["شراء الحزمة", "Acheter le pack"], open: ["فتح الدراسات", "Ouvrir les études"], owned: ["مملوكة", "Possédé"], confirmBuy: ["سيُخصم المبلغ من رصيد محفظتك فوراً، ولا يُسترد. تأكيد الشراء؟", "Le montant sera débité de votre portefeuille immédiatement, sans remboursement. Confirmer l'achat ?"],
    yes: ["تأكيد الشراء", "Confirmer l'achat"], no: ["إلغاء", "Annuler"], back: ["رجوع للحزم", "Retour aux packs"], retry: ["إعادة المحاولة", "Réessayer"],
    none: ["لا حزم منشورة الآن. تظهر هنا فور نشرها.", "Aucun pack publié pour le moment. Ils apparaîtront ici dès leur publication."], nobuy: ["لم تشترِ أي حزمة بعد.", "Aucun achat pour le moment."],
    off: ["خدمة الحزم غير متاحة الآن.", "Service de packs indisponible pour le moment."], err: ["تعذّر التحميل.", "Chargement impossible."],
    ok: ["تم الشراء. الدراسات متاحة في «مشترياتي».", "Achat effectué. Les études sont dans « Mes achats »."], funds: ["رصيد المحفظة لا يكفي. اشحن المحفظة ثم أعد المحاولة.", "Solde insuffisant. Rechargez le portefeuille puis réessayez."],
    owned2: ["اشتريت هذه الحزمة من قبل.", "Vous avez déjà acheté ce pack."], unavail: ["الحزمة غير متاحة للشراء الآن.", "Pack indisponible à l'achat."], fail: ["تعذّر الشراء. لم يُخصم شيء.", "Achat impossible. Rien n'a été débité."],
    version: ["النسخة", "Version"], upd: ["تحديث متاح (النسخة {v}). ما اشتريته يبقى كما هو.", "Mise à jour disponible (version {v}). Votre achat reste inchangé."], expired: ["انتهت صلاحية الحزمة للبيع؛ ما اشتريته يبقى متاحاً.", "Le pack n'est plus en vente ; votre achat reste accessible."],
    until: ["صالحة حتى", "Valable jusqu'au"], paid: ["دُفع", "Payé"], at: ["بتاريخ", "le"], verified: ["آخر تحقق", "Dernière vérification"], reviewed: ["آخر مراجعة", "Dernière revue"], freshs: ["حالة البيانات", "État des données"]
  };
  const t = k => esc(L[k][FR ? 1 : 0]), tr = k => L[k][FR ? 1 : 0];
  const S = { tab: "store", packs: null, mine: null, open: null, msg: null, confirm: 0, busy: false, state: "ok" };
  const now = () => Math.floor(Date.now() / 1000);

  async function load() {
    const [a, b] = await Promise.all([ScoutDeals.call("GET", "/v1/packs"), ScoutDeals.call("GET", "/v1/packs/mine")]);
    if ((a && a.off) || (b && b.off)) { S.state = "off"; return; }
    if (!(a && a.ok) && !(b && b.ok)) { S.state = "error"; return; }
    S.state = "ok"; S.packs = a.ok ? (a.j.packs || []) : []; S.mine = b.ok ? (b.j.purchases || []) : [];
  }
  function card(p) {
    const cov = C.coverage(p.outline).map(x => "<li>" + C.t("sec_" + x.section) + " (" + x.n + " " + t("of") + " " + p.count + ")</li>").join("");
    const own = p.owned, exp = p.expired;
    return '<div class="pk-pack' + (own ? " own" : "") + '" data-p="' + (p.id | 0) + '"><h3>' + esc(p.title) + "</h3>" +
      '<div class="pk-chips"><span class="pk-chip">' + (p.count | 0) + " " + t("count") + "</span>" + (p.categories || []).map(c => '<span class="pk-chip">' + esc(c) + "</span>").join("") + "</div>" +
      '<p class="sc-note">' + esc(p.description) + "</p>" +
      (cov ? '<div class="sc-note">' + t("covers") + '</div><ul class="pk-cov">' + cov + "</ul>" : "") +
      '<div class="pk-chips"><span class="pk-fr ' + esc(p.freshness) + '">' + t("freshs") + ": " + C.t(p.freshness) + "</span>" + (p.verified_at ? '<span class="pk-chip">' + t("verified") + " " + esc(C.dateOf(p.verified_at)) + "</span>" : "") + (p.valid_until ? '<span class="pk-chip">' + t("until") + " " + esc(C.dateOf(p.valid_until)) + "</span>" : "") + '<span class="pk-chip">' + t("version") + " " + (p.version | 0) + "</span></div>" +
      (exp ? '<div class="pk-banner">' + t("expired") + "</div>" : "") + (own && p.update_available ? '<div class="pk-banner">' + esc(tr("upd").replace("{v}", p.version | 0)) + "</div>" : "") +
      '<div class="pk-price">' + esc(C.money(p.price)) + "</div>" +
      (own ? '<button class="sc-btn pri" data-a="open" data-id="' + (p.id | 0) + '">' + t("open") + "</button>" :
        (S.confirm === p.id ? '<div class="pk-confirm"><div>' + t("confirmBuy") + '</div><div class="sc-row" style="margin-top:8px"><button class="sc-btn pri" data-a="buy" data-id="' + (p.id | 0) + '"' + (S.busy ? " disabled" : "") + ">" + t("yes") + '</button><button class="sc-btn" data-a="cancel">' + t("no") + "</button></div></div>" :
          '<button class="sc-btn pri" data-a="ask" data-id="' + (p.id | 0) + '"' + (exp ? " disabled" : "") + ">" + t("buy") + "</button>")) + "</div>";
  }
  function storeView() { const l = (S.packs || []); return l.length ? '<div class="pk-grid">' + l.map(card).join("") + "</div>" : '<div class="sc-empty">' + t("none") + "</div>"; }
  function mineView() {
    const l = S.mine || []; if (!l.length) return '<div class="sc-empty">' + t("nobuy") + "</div>";
    return '<div class="pk-list">' + l.map(u => '<div class="pk-li"><b>' + esc(u.title) + '</b><span class="pk-chip">' + (u.count | 0) + " " + t("count") + '</span><span class="pk-chip">' + t("version") + " " + (u.version | 0) + "</span>" + (u.update_available ? '<span class="pk-bd estimated">' + esc(tr("upd").replace("{v}", u.latest_version | 0)) + "</span>" : "") +
      '<span class="pk-fr ' + esc(u.freshness) + '">' + C.t(u.freshness) + '</span><span class="pk-chip">' + t("paid") + " " + esc(C.money(u.price_paid)) + " " + t("at") + " " + esc(C.dateOf(u.purchased_at)) + '</span><button class="sc-btn sm pri" data-a="open" data-id="' + (u.pack_id | 0) + '">' + t("open") + "</button></div>").join("") + "</div>";
  }
  function openView() {
    const o = S.open; if (!o) return ""; if (o.loading) return '<div class="sc-empty">...</div>'; if (o.error) return '<div class="pk-banner bad">' + t("err") + '</div><button class="sc-btn" data-a="back">' + t("back") + "</button>";
    const p = o.pack;
    return '<div class="sc-row"><button class="sc-btn" data-a="back">' + t("back") + '</button><h2 style="margin:0;flex:1">' + esc(p.title) + '</h2><span class="pk-chip">' + t("version") + " " + (p.version | 0) + "</span></div>" +
      (p.update_available ? '<div class="pk-banner">' + esc(tr("upd").replace("{v}", p.latest_version | 0)) + (p.update_note ? " — " + esc(p.update_note) : "") + "</div>" : "") + (p.expired ? '<div class="pk-banner">' + t("expired") + "</div>" : "") +
      '<p class="sc-note">' + esc(p.description) + '</p><p class="pk-disc">' + esc(C.tx("disclaimer")) + "</p>" + o.studies.map(s => C.studyHtml(s, now())).join("");
  }
  function render() {
    const msg = S.msg ? '<div class="pk-banner ' + esc(S.msg.k) + '">' + esc(S.msg.t) + "</div>" : "";
    let body;
    if (S.state === "off") body = '<div class="sc-empty">' + t("off") + "</div>";
    else if (S.state === "error") body = '<div class="sc-empty">' + t("err") + '<br><button class="sc-btn" data-a="retry">' + t("retry") + "</button></div>";
    else if (S.open) body = openView();
    else body = '<div class="sc-tabs"><button data-a="tab" data-t="store" class="' + (S.tab === "store" ? "on" : "") + '">' + t("store") + '</button><button data-a="tab" data-t="mine" class="' + (S.tab === "mine" ? "on" : "") + '">' + t("mine") + (S.mine && S.mine.length ? " (" + S.mine.length + ")" : "") + "</button></div>" + (S.tab === "store" ? storeView() : mineView());
    root.innerHTML = '<div class="sc-top"><h1>' + t("title") + "</h1></div>" + (S.open ? "" : '<p class="sc-note">' + t("sub") + "</p>") + msg + body;
  }
  async function openPack(id) {
    S.open = { loading: true }; S.msg = null; render();
    const r = await ScoutDeals.call("GET", "/v1/packs/mine/" + (id | 0));
    S.open = r && r.ok ? { pack: r.j.pack, studies: r.j.studies || [] } : { error: true }; render(); window.scrollTo && window.scrollTo(0, 0);
  }
  async function buy(id) {
    if (S.busy) return; S.busy = true; render();
    const r = await ScoutDeals.call("POST", "/v1/packs/" + (id | 0) + "/buy", {});
    S.busy = false; S.confirm = 0;
    if (r && r.ok) { S.msg = { k: "ok", t: tr("ok") }; S.tab = "mine"; await load(); }
    else { const code = r && r.j && r.j.error && r.j.error.code; S.msg = { k: "bad", t: tr(code === "insufficient_funds" ? "funds" : code === "already_owned" ? "owned2" : code === "pack_unavailable" ? "unavail" : "fail") }; if (code === "already_owned" || code === "pack_unavailable") await load(); }
    render();
  }
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a, id = +b.dataset.id || 0;
    if (a === "tab") { S.tab = b.dataset.t; S.msg = null; S.confirm = 0; render(); }
    else if (a === "ask") { S.confirm = id; S.msg = null; render(); } else if (a === "cancel") { S.confirm = 0; render(); }
    else if (a === "buy") buy(id); else if (a === "open") openPack(id);
    else if (a === "back") { S.open = null; render(); } else if (a === "retry") { root.innerHTML = '<div class="sc-empty">...</div>'; load().then(render); }
  });
  load().then(render);
  window.PacksUI = { _state: S };
})();
