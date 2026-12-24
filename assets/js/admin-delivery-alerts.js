/* «تنبيهات التسليم»: تنبّه قبل فشل التوصيل عندما (1) يصل الطرد إلى المكتب/نقطة الاستلام وينتظر الزبون (En attente du client)، أو (2) «Tentative échouée» أو تعذّر الاتصال بالزبون: محاولة تسليم فاشلة (لنراسله أو نتصل به قبل أن يفشل التسليم نهائياً).
   المصدر: حالة الطرد عند شركة التوصيل كما تحفظها اللوحة (Admin.shipRaw) وتتحدّث بالمزامنة التلقائية وبزرّ «تحديث الحالة»؛ يُصنَّف نصّها (فرنسي/عربي/إنجليزي) في stageOf().
   الحالة في Priv("dlv_alerts") = { seen:{id:{st,raw,since,notified}}, done:{id:{st,since,at}}, snooze:{id:ms}, cx:{id:{how,at}}, cfg:{on,sound,notif,deskDays,msgDesk,msgNoans} }.
   تظهر البطاقة أعلى «الطلبات المسجلة» ومعها شارة على القائمة وتنبيه صوتي/إشعار متصفح عند ظهور تنبيه جديد. لا شيء خاص بمتجر. */
const AdminDlvAlerts = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const A = () => (typeof Admin !== "undefined" ? Admin : null);
  const KEY = "dlv_alerts", FINAL = /^(livree|echec|annulee)$/;
  /* رسائل الزبون منظَّمة بأسطر (لا كتلة واحدة): السطر الذي يحوي متغيّراً فارغاً (مكتب/عنوان/مبلغ) يُحذف تلقائياً */
  const DEF_AR = {
    desk: "السلام عليكم {name}،\n\nطلبك وصل إلى المكتب وينتظر استلامك.\n\n• المنتج: {product}\n• المبلغ الإجمالي: {total}\n• المكتب: {office}\n• العنوان: {address}\n• رقم التتبع: {tracking}\n\nالمرجو التوجّه لاستلامه في أقرب وقت ومعك بطاقة الهوية.\nشكراً لثقتك.",
    out: "السلام عليكم {name}،\n\nطلبك خرج للتوصيل وسيصلك اليوم بإذن الله.\n\n• المنتج: {product}\n• المبلغ الإجمالي: {total}\n• العنوان: {address}\n• رقم التتبع: {tracking}\n\nالمرجو أن يكون هاتفك مفتوحاً للردّ على الموزّع\nشكراً لثقتك.",
    att: "السلام عليكم {name}،\n\nحاول الموزّع تسليم طلبك. لكنك لم ترد على الهاتف\n\n• المنتج: {product}\n• المبلغ الإجمالي: {total}\n• العنوان: {address}\n• رقم التتبع: {tracking}\n\nالمرجو الاتصال بالموزع لتحديد موعد جديد للتسليم.\nشكراً لثقتك."
  }, DEF_FR = {
    desk: "Bonjour {name},\n\nVotre commande est arrivée au bureau et attend votre retrait.\n\n• Produit : {product}\n• Montant total : {total}\n• Bureau : {office}\n• Adresse : {address}\n• N° de suivi : {tracking}\n\nMerci de passer la retirer au plus vite avec votre pièce d'identité.\nMerci de votre confiance.",
    out: "Bonjour {name},\n\nVotre commande est en cours de livraison et vous sera livrée aujourd'hui, inch'Allah.\n\n• Produit : {product}\n• Montant total : {total}\n• Adresse : {address}\n• N° de suivi : {tracking}\n\nMerci de garder votre téléphone allumé pour répondre au livreur.\nMerci de votre confiance.",
    att: "Bonjour {name},\n\nLe livreur a tenté de livrer votre commande mais vous n'avez pas répondu au téléphone.\n\n• Produit : {product}\n• Montant total : {total}\n• Adresse : {address}\n• N° de suivi : {tracking}\n\nMerci d'appeler le livreur pour fixer une nouvelle date de livraison.\nMerci de votre confiance."
  };
  const D = { seen: {}, done: {}, snooze: {}, cx: {}, cfg: {}, info: {} }; let loaded = false, tm = 0, busyScan = false, open = false, ptab = "list";
  const siteFr = () => { try { return typeof STORE_ADMIN !== "undefined" && STORE_ADMIN && STORE_ADMIN.lang === "fr"; } catch (e) { return false; } };
  const cfg = () => Object.assign({ on: true, sound: true, notif: false, deskDays: 2, msgDesk: "", msgOut: "", msgAtt: "" }, D.cfg || {});
  const msgTpl = st => { const c = cfg(), def = siteFr() ? DEF_FR : DEF_AR; const k = st === "desk" ? "desk" : st === "out" ? "out" : "att"; return c["msg" + k[0].toUpperCase() + k.slice(1)] || def[k]; };
  async function load() {
    if (loaded) return; loaded = true;
    try { const v = (typeof Priv !== "undefined" && Priv.get) ? await Priv.get(KEY, null) : null; const l = v || (Priv && Priv.loc ? Priv.loc(KEY, null) : null); if (l && typeof l === "object") { ["seen", "done", "snooze", "cx", "cfg", "info"].forEach(k => { D[k] = l[k] && typeof l[k] === "object" ? l[k] : {}; }); ["seen", "done", "cx"].forEach(k => Object.keys(D[k]).forEach(id => { if (D[k][id] && D[k][id].st === "noans") D[k][id].st = "att"; }));      /* ترحيل: «لم يردّ على الموزّع» صارت «محاولة تسليم فاشلة» */ } } catch (e) { }
  }
  let saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { if (typeof Priv !== "undefined" && Priv.set) Priv.set(KEY, D); } catch (e) { } }, 600); }
  function saveNow() { clearTimeout(saveT); try { if (typeof Priv !== "undefined" && Priv.set) return Priv.set(KEY, D); } catch (e) { } }
  /* لا تضيع الكتابة إن أُغلقت الصفحة قبل انقضاء مهلة الحفظ */
  window.addEventListener("pagehide", () => { if (saveT) saveNow(); }); document.addEventListener("visibilitychange", () => { if (document.hidden && saveT) saveNow(); });

  /* تصنيف حالة الطرد: desk = وصل المكتب وينتظر الزبون، noans = حاول الموزّع الاتصال فلم يُجب، "" = غير ذلك */
  const fold = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();
  const FAIL = /(retour|returned|echec|echoue definitiv|annul|refus|cancel|rejet|livre\b|delivered|مرتجع|ملغ|رفض)/;
  const NOANS = /(tentative|ne repond (pas|plus)|pas de reponse|n a pas repondu|injoignable|client absent|absent|unreachable|no answer|not answered|failed attempt|attempt failed|لم يرد|لا يرد|لا يجيب|بدون رد|غير متاح|تعذر الاتصال|محاولة)/;
  const DESK = /(en attente du client|attente (de )?(retrait|recuperation|client)|pret(e)? (a|pour) (etre )?(retire|retrait|recup)|disponible (au|en|dans|a) (le )?(bureau|stop ?desk|agence|point)|arrive(e)? (au|a l|en|a la) ?(bureau|agence|stop ?desk|point relais)|ready (for|to) (pick|collect)|awaiting (customer|pick)|waiting (for )?(customer|pick)|at (the )?(desk|office|pickup)|وصل.{0,12}المكتب|في المكتب|بانتظار (العميل|الزبون|الاستلام)|في انتظار (العميل|الزبون|الاستلام))/;
  const ATT = /(tentative.{0,14}(echou|echec)|(echou|echec).{0,12}tentative|failed attempt|attempt failed|delivery attempt failed|محاولة (توصيل |تسليم )?فاشلة)/;
  const OUT = /(sorti(e)? (en|pour la) livraison|en cours de livraison|en livraison|en cours de distribution|out for delivery|with (the )?courier|خرج (للتوصيل|للتسليم|للتوزيع)|خرج في التوصيل|قيد التوصيل|في طريقه (للتسليم|إليك)|مع الموزع)/;
  function stageOf(raw) {
    const s = fold(raw); if (!s) return "";
    if (ATT.test(s) && !/retour|returned|refus|annul/.test(s)) return "att";
    if (FAIL.test(s) && !NOANS.test(s)) return "";
    if (NOANS.test(s) && !/retour|returned/.test(s)) return "att";      /* «لم يردّ على الموزّع» دُمجت في «محاولة تسليم فاشلة» */
    if (DESK.test(s)) return "desk";
    if (OUT.test(s)) return "out";      /* خرج للتوصيل: يُنبَّه الزبون ليبقى هاتفه مفتوحاً */
    return "";
  }
  const isFr = () => { try { return typeof AdminI18n !== "undefined" && AdminI18n.lang === "fr"; } catch (e) { return false; } };
  const rel = ms => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)), f = isFr(); if (m < 60) return m < 2 ? (f ? "à l'instant" : "قبل لحظات") : (f ? "il y a " + m + " min" : "قبل " + m + " دقيقة"); const h = Math.round(m / 60); if (h < 36) return f ? "il y a " + h + " h" : "قبل " + h + " ساعة"; return f ? "il y a " + Math.round(h / 24) + " j" : "قبل " + Math.round(h / 24) + " يوماً"; };      /* النص النسبي يُبنى بلغة اللوحة ويُحاط بـdata-i18n-skip */
  const sk = t => `<span data-i18n-skip="1">${esc(t)}</span>`;
  const days = ms => (Date.now() - ms) / 864e5;
  const prodOf = o => { const t = String(o.items_text || o.items || "").split(/\n|،|,|\+/)[0].replace(/[×x]\s*\d+.*$/i, "").replace(/=\s*[\d\s.,]+.*$/, "").trim(); return t.slice(0, 40) || "طلبك"; };
  const coName = (t) => { try { const c = A().allDeliveryCompanies()[t.company]; return (c && c.name) || t.company || ""; } catch (e) { return (t && t.company) || ""; } };

  /* مسح الطلبات: يحدّث seen ويعيد قائمة التنبيهات الجديدة */
  function scan() {
    const a = A(); if (!a || !a.orders || !loaded || busyScan) return []; busyScan = true; const fresh = [];
    try {
      const raws = a.shipRaw || {}, now = Date.now(), alive = new Set();
      a.orders.forEach(o => {
        if (!o || /^(livree|annulee)$/.test(String(o.status || ""))) return; const t = a.trackingOf ? a.trackingOf(o) : null; if (!t) return;
        const r = raws[o.id], st = stageOf(r && r.raw); if (o.status === "echec" && st !== "att") return;      /* «Tentative échouée» محاولة لا فشل نهائي: تُنبَّه حتى لو سُجّل الطلب فاشلاً */ const id = String(o.id); alive.add(id);
        const cur = D.seen[id];
        if (!st) { if (cur) delete D.seen[id]; return; }
        if (!cur || cur.st !== st) { D.seen[id] = { st, raw: String(r.raw), since: now, notified: 0 }; fresh.push(o); }
        else if (cur.raw !== String(r.raw)) cur.raw = String(r.raw);
      });
      Object.keys(D.seen).forEach(id => { if (!alive.has(id)) delete D.seen[id]; });
    } finally { busyScan = false; }
    if (fresh.length) save(); return fresh;
  }
  /* التنبيهات الظاهرة (غير المعالَجة وغير المؤجَّلة) */
  function active() {
    const a = A(); if (!a || !a.orders) return []; const now = Date.now(), out = [];
    a.orders.forEach(o => {
      const s = o && D.seen[String(o.id)]; if (!s) return; const dn = D.done[String(o.id)];
      if (dn && dn.st === s.st && dn.since === s.since) return; if ((D.snooze[String(o.id)] || 0) > now) return;
      const t = a.trackingOf ? a.trackingOf(o) : null; if (!t) return; out.push({ o, s, t });
    });
    const PR = { att: 0, out: 1, desk: 2 }; out.sort((x, y) => (x.s.st === y.s.st ? x.s.since - y.s.since : (PR[x.s.st] - PR[y.s.st])));
    return out;
  }
  function notify(fresh) {
    const c = cfg(); if (!c.on || !fresh.length) return; const L = fresh.filter(o => D.seen[String(o.id)] && !D.seen[String(o.id)].notified);
    if (!L.length) return; L.forEach(o => { D.seen[String(o.id)].notified = 1; });
    const cnt = k => L.filter(o => D.seen[String(o.id)].st === k).length, nd = cnt("desk"), na = cnt("att"), no = cnt("out");
    const f = isFr(), parts = [];
    if (nd) parts.push("📍 " + nd + (f ? " commande(s) arrivée(s) au bureau, le client doit la retirer" : " طلب وصل إلى المكتب وينتظر الزبون"));
    if (no) parts.push("🚚 " + no + (f ? " commande(s) sortie(s) en livraison" : " طلب خرج للتوصيل"));
    if (na) parts.push("⚠ " + na + (f ? " tentative(s) de livraison échouée(s)" : " محاولة تسليم فاشلة"));
    const msg = parts.join(" · ");
    try { if (typeof toast === "function") toast(msg); } catch (e) { }
    if (c.sound) { try { A().beep(); } catch (e) { } }
    if (c.notif && document.hidden && "Notification" in window && Notification.permission === "granted") { try { new Notification(f ? "Alerte de livraison" : "تنبيه التسليم", { body: msg }); } catch (e) { } }
    save();
  }

  /* ── بيانات المكتب والناقل من الشركة نفسها لا من المنصة (طلب صاحب المتجر): مكتب الزبون في طلبنا قد يخالف ما سجّلته الشركة فعلاً (ناقل آخر/مكتب آخر)، فنقرأ ردّ الطرد عندها ونستخرج منه الناقل واسم المكتب وعنوانه. لا يُذكر مكتب أو عنوان في رسالة الزبون إلا من هذا المصدر. ── */
  const kf = k => String(k || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const ID = /(uuid|id$|^id|code|lat|lng|long|phone|tel|fee|price|cost|date|at$|status)/;
  function extract(json) {
    const out = { carrier: "", desk: "", address: "" };
    const str = v => (typeof v === "string" || typeof v === "number") ? String(v).trim() : "";
    const nameOf = o => { for (const k of ["name", "label", "title", "nom", "designation"]) if (o && str(o[k])) return str(o[k]); return ""; };
    const addrOf = o => { for (const k of ["address", "adresse", "full_address", "street"]) if (o && str(o[k])) return str(o[k]); return ""; };
    const walk = (o, d) => {
      if (!o || typeof o !== "object" || d > 6) return;
      if (Array.isArray(o)) { o.forEach(x => walk(x, d + 1)); return; }
      Object.keys(o).forEach(k => {
        const key = kf(k), v = o[k];
        if (/(carrier|transporteur|courier|livreur|shippingcompany|deliverycompany|partner)/.test(key) && !ID.test(key)) {
          const n = v && typeof v === "object" ? nameOf(v) : str(v); if (n && !out.carrier) out.carrier = n;
        }
        if (/(stopdesk|pickuppoint|relaypoint|relais|bureau|agence|agency|office|center|centre|pickuplocation|deskname|point)/.test(key) && !ID.test(key.replace(/(address|adresse)/, ""))) {
          if (v && typeof v === "object" && !Array.isArray(v)) { const n = nameOf(v), a = addrOf(v); if (n && !out.desk) out.desk = n; if (a && !out.address) out.address = a; }
          else if (/(address|adresse)/.test(key)) { if (str(v) && !out.address) out.address = str(v); }
          else if (str(v) && !/^(0|1|true|false|null|undefined)$/i.test(str(v)) && !out.desk) out.desk = str(v);
        }
        if (/(officeaddress|deskaddress|centeraddress|centreaddress|stopdeskaddress|pickupaddress|agenceaddress|agencyaddress)/.test(key) && str(v) && !out.address) out.address = str(v);
        walk(v, d + 1);
      });
    };
    walk(json, 0); return out;
  }
  const infoOf = id => { const x = D.info && D.info[String(id)]; return x && (x.desk || x.address || x.carrier) ? x : null; };
  let enriching = false;
  async function enrich(L) {
    if (enriching) return; const a = A(); if (!a || !a.courierFetch) return;
    if (a.coBgOK) L = L.filter(x => a.coBgOK(x.t.company));      /* جلب تفاصيل الطرود تلقائي: للشركة الافتراضية النشطة وخارج فترة التوقف فقط */
    if (!L.length) return; enriching = true;
    try {
      let n = 0;
      for (const x of L) {
        if (n >= 6) break; const id = String(x.o.id), cur = D.info[id]; if (cur && Date.now() - cur.at < 864e5) continue; n++;
        const co = a.allDeliveryCompanies()[x.t.company], cfg = a.deliveryCfg[x.t.company] || {}, acc = { carrier: "", desk: "", address: "", raw: "", at: Date.now() };
        if (!co) continue;
        for (const mk of ["trackRequest", "timelineRequest", "infoRequest"]) {
          if (typeof co[mk] !== "function") continue;
          try { const r = await a.courierFetch(co[mk](cfg, x.t.tracking)); if (r && r.ok) { acc.raw = (acc.raw + "\n" + mk + ": " + String(r.text || "").replace(/\s+/g, " ")).slice(0, 5000); const e = extract(JSON.parse(r.text)); ["carrier", "desk", "address"].forEach(k => { if (!acc[k] && e[k]) acc[k] = e[k]; }); } } catch (e) { }
          await new Promise(r => setTimeout(r, 120));
        }
        if (acc.desk || acc.address) acc.raw = "";      /* الردّ الخام يُحفظ فقط حين لا نجد المكتب (لزرّ «نسخ ردّ الشركة» للتشخيص) */
        D.info[id] = acc; save();
      }
    } finally { enriching = false; }
    try { draw(); } catch (e) { }
  }

  /* ── الواجهة ── */
  function css() {
    if ($("dla-css")) return; const st = document.createElement("style"); st.id = "dla-css";
    st.textContent = `#dlv-alerts{margin:.4rem 0 .8rem}.dla-box{border-radius:16px;border:1px solid rgba(var(--g-amber-rgb),.55);background:rgba(var(--g-amber-rgb),.08);padding:.7rem .9rem}.dla-box.empty{border-color:rgba(255,255,255,.14);background:rgba(255,255,255,.03)}
.dla-h{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;cursor:pointer}.dla-h b{font-size:1rem}.dla-n{display:inline-block;min-width:22px;padding:0 .45rem;border-radius:99px;background:rgb(var(--g-amber-rgb));color:#1f2123;font-weight:900;text-align:center}.dla-h .dla-sp{flex:1}
.dla-list{display:grid;gap:.55rem;margin-top:.6rem}.dla-row{display:grid;gap:.3rem;padding:.6rem .7rem;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05)}.dla-row.noans{border-color:rgba(var(--g-rose-rgb),.6)}.dla-row.desk{border-color:rgba(var(--g-mint-rgb),.55)}.dla-row.att{border-color:rgba(var(--g-amber-rgb),.75)}.dla-row.out{border-color:rgba(var(--g-blue-rgb),.6)}.dla-warn{color:rgb(var(--g-amber-rgb));font-weight:700}.dla-gh{display:flex;align-items:center;gap:.5rem;margin:.7rem 0 .1rem;font-weight:900;font-size:.95rem}.dla-gh .dla-n{font-size:.8rem}.dla-sec{display:flex;align-items:center;gap:.5rem;margin:1.1rem 0 .2rem;padding:.55rem .8rem;border-radius:12px;font-weight:900;font-size:1.08rem;color:#fff;background:linear-gradient(135deg,#0f6b3a,#0b4d2b)}.dla-sec.home{background:linear-gradient(135deg,#1d4ed8,#1e3a8a)}.dla-sec .dla-n{background:#fff;color:#111;font-size:.82rem}html body .dla-sec:not(#_),html body .dla-sec:not(#_) span:not(.dla-n){color:#fff!important;-webkit-text-fill-color:#fff!important;text-shadow:none!important}html body .dla-sec .dla-n:not(#_){color:#111!important;-webkit-text-fill-color:#111!important}.dla-sec:first-child{margin-top:.4rem}.dla-gh{padding:.35rem .7rem;border-radius:10px;border-inline-start:4px solid currentColor;background:rgba(128,140,150,.12);font-size:1rem}.dla-gh.att{color:rgb(var(--g-amber-rgb))}.dla-gh.out{color:rgb(var(--g-blue-rgb))}.dla-gh.desk{color:rgb(var(--g-mint-rgb))}.dla-gh.att .dla-n{background:rgb(var(--g-amber-rgb))}.dla-gh.out .dla-n{background:rgb(var(--g-blue-rgb));color:#fff}.dla-gh.desk .dla-n{background:rgb(var(--g-mint-rgb))}.dla-t>span:nth-child(2){color:rgb(var(--g-mint-rgb))}.dla-sm b{color:rgb(var(--g-mint-rgb));font-size:1.02rem}html.white .dla-gh.att{color:#b45309}html.white .dla-gh.out{color:#1d4ed8}html.white .dla-gh.desk,html.white .dla-t>span:nth-child(2),html.white .dla-sm b{color:#166534}html.white .dla-gh .dla-n{color:#fff}html.white .dla-gh.att .dla-n{background:#b45309}html.white .dla-gh.desk .dla-n{background:#166534}html.white .dla-gh.out .dla-n{background:#1d4ed8}.dla-row.late{box-shadow:inset 0 0 0 2px rgba(var(--g-rose-rgb),.7)}
.dla-t{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;font-weight:800}.dla-chip{display:inline-block;padding:.05rem .55rem;border-radius:99px;font-size:.74rem;font-weight:800;border:1px solid currentColor}.dla-m{font-size:.8rem;opacity:.85}.dla-act{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.15rem}
.dla-ok{font-weight:800;font-size:.8rem;color:rgb(var(--g-mint-rgb))}html.white .dla-ok{color:#0b6034}
.dla-tabs{display:flex;gap:.4rem;margin:.2rem 0 .8rem;padding:.25rem;border-radius:16px;background:rgba(128,140,150,.12)}.dla-tab{flex:1;min-height:46px;border:0;border-radius:12px;background:transparent;color:inherit;font:inherit;font-weight:800;font-size:1rem;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;cursor:pointer;box-shadow:none}.dla-tab.on{background:linear-gradient(135deg,#effe17,#e2fe17);color:#1f2123}.dla-tab .dla-n{background:rgb(var(--g-rose-rgb));color:#fff}.dla-bar{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin:0 0 .7rem}.dla-bar .dla-sp{flex:1}.dla-act a.small,.dla-act button.small{text-decoration:none;display:inline-flex;align-items:center}.dla-cx{font-size:.76rem;color:rgb(var(--g-mint-rgb))}.dla-set{margin-top:.7rem;display:grid;gap:.8rem}.dla-sg{border:1px solid rgba(128,140,150,.3);border-radius:18px;padding:.3rem .9rem;background:rgba(128,140,150,.06)}.dla-sr{display:flex;align-items:center;justify-content:space-between;gap:.8rem;min-height:56px;padding:.5rem 0}.dla-sr+.dla-sr{border-top:1px solid rgba(128,140,150,.25)}.dla-st{flex:1;min-width:0;font-weight:800;line-height:1.5}.dla-num{display:inline-flex;align-items:center;gap:.4rem;flex:none;font-weight:800}.dla-num input{width:76px!important;min-height:44px;text-align:center;border-radius:12px}.dla-sw{flex:none}.dla-sm{display:grid;gap:.5rem;padding:.7rem 0}.dla-sm+.dla-sm{border-top:1px solid rgba(128,140,150,.25)}.dla-sm b{font-size:.95rem}.dla-vars{display:flex;flex-wrap:wrap;gap:.35rem}.dla-vars code{padding:.1rem .5rem;border-radius:8px;background:rgba(128,140,150,.18);font-size:.8rem}.dla-set textarea{width:100%;min-height:96px;border-radius:14px;padding:.6rem .7rem;font:inherit;line-height:1.6;overflow:hidden;resize:none}`;
    document.head.appendChild(st);
  }
  /* القائمة مجمَّعة بعناوين: Tentative échouée، لم يردّ على الموزّع، En attente du client (وصل المكتب) */
  function listHtml(L) {
    if (!L.length) return ""; const G = [["att", "⚠ محاولة تسليم فاشلة (Tentative échouée)"], ["out", "🚚 خرج للتوصيل (Sorti en livraison)"], ["desk", "📍 تنتظر الزبون في المكتب (En attente du client)"]];
    /* التوصيل إلى المكتب (Stop desk) يُفصل عن التوصيل إلى المنزل في قسمين مستقلين، وداخل كل قسم المجموعات حسب المرحلة */
    const SEC = [["stop", "🏢 التوصيل إلى المكتب (Stop desk)", x => x.o.dtype === "stop"], ["home", "🏠 التوصيل إلى المنزل", x => x.o.dtype !== "stop"]];
    return '<div class="dla-list">' + SEC.map(([sk0, st, f]) => { const part = L.filter(f); if (!part.length) return ""; return `<div class="dla-sec ${sk0}"><span>${st}</span><span class="dla-n">${part.length}</span></div>` + G.map(([k, t]) => { const a = part.filter(x => x.s.st === k); return a.length ? `<div class="dla-gh ${k}"><span>${t}</span><span class="dla-n">${a.length}</span></div>` + a.map(rowHtml).join("") : ""; }).join(""); }).join("") + "</div>";
  }
  function rowHtml(x) {
    const a = A(), { o, s, t } = x, desk = s.st === "desk", dn = days(s.since), late = desk && dn >= (+cfg().deskDays || 2), ph = String(o.phone || "").replace(/\D/g, "");
    const intl = a.chatIntl ? a.chatIntl(o.phone) : "", cxx = D.cx[String(o.id)], cx = cxx && cxx.st === s.st && cxx.since === s.since ? cxx : null;
    const label = (() => { try { return a.coStatusLabel(t.company, s.raw); } catch (e) { return s.raw; } })();
    const where = [o.wilaya, o.commune].filter(Boolean).join(" · ");
    return `<div class="dla-row ${s.st} ${late ? "late" : ""}" data-id="${esc(o.id)}"><div class="dla-t"><span class="dla-chip" style="color:rgb(var(${desk ? "--g-mint-rgb" : s.st === "out" ? "--g-blue-rgb" : "--g-amber-rgb"}))">${desk ? "📍 وصل إلى المكتب" : s.st === "out" ? "🚚 خرج للتوصيل" : "⚠ محاولة تسليم فاشلة"}</span><span>${esc(o.name || "—")}</span><span dir="ltr">${esc(o.phone || "")}</span>${late ? `<span class="dla-chip" style="color:rgb(var(--g-rose-rgb))">⚠ تجاوز ${Math.floor(dn)} يوم</span>` : ""}</div>
<div class="dla-m">${esc(where)}${where ? " · " : ""}${esc(infoOf(o.id) && infoOf(o.id).carrier ? infoOf(o.id).carrier + " (" + coName(t) + ")" : coName(t))} · <span>الحالة:</span> <b>${esc(label)}</b> · <span>رُصدت</span> ${sk(rel(s.since))} · <span dir="ltr">${esc(t.tracking || "")}</span></div>${cx ? `<div class="dla-cx">✓ <span>${cx.how === "call" ? "جرى الاتصال" : "أُرسلت رسالة"}</span> ${sk(rel(cx.at))}</div>` : ""}
${o.dtype === "stop" ? (infoOf(o.id) && (infoOf(o.id).desk || infoOf(o.id).address) ? `<div class="dla-m"><span>المكتب (من الشركة):</span> <b>${esc([infoOf(o.id).desk, infoOf(o.id).address].filter(Boolean).join(" — "))}</b></div>` : `<div class="dla-m dla-warn">⚠ <span>لم تصل بيانات المكتب من الشركة — لن يُذكر المكتب وعنوانه في الرسالة</span> <button type="button" class="small gray" data-dla="raw" data-id="${esc(o.id)}">نسخ ردّ الشركة</button></div>`) : ""}
<div class="dla-act">${ph.length >= 9 ? `<a class="small" data-dla="call" data-id="${esc(o.id)}" href="tel:+${esc(intl)}">📞 اتصال</a>` : ""}${intl ? `<a class="small" data-dla="wa" data-id="${esc(o.id)}" href="${esc(waUrl(o, s, t, intl))}" target="_blank" rel="noopener">💬 واتساب</a>` : ""}<button type="button" class="small gray" data-dla="snooze" data-id="${esc(o.id)}">⏰ لاحقاً (3 س)</button><button type="button" class="small gray" data-dla="done" data-id="${esc(o.id)}">✓ تمّت المعالجة</button></div></div>`;
  }
  /* مبلغ بلا فاصل آلاف (فاصل الآلاف يعكس الأرقام في واتساب) */
  const money = n => { const v = Math.round(Number(n) || 0); return v > 0 ? v + " " + (siteFr() ? "DA" : (window.__STORE_CUR || "دج")) : ""; };
  function fill(tpl, o, s, t) {
    const where = [o.commune, o.wilaya].filter(Boolean).join("، "), inf = infoOf(o.id) || {}; let addr = inf.address || "";
    if (!addr && o.dtype !== "stop") addr = [o.address, o.commune, o.wilaya].filter(Boolean).join("، ");      /* التوصيل للمنزل: عنوان الزبون نفسه؛ أما المكتب فمن الشركة فقط */
    const V = { name: o.name || "", product: prodOf(o), company: (inf.carrier && inf.carrier.toLowerCase() !== coName(t).toLowerCase() ? inf.carrier + " (" + coName(t) + ")" : coName(t)), commune: o.commune || "", wilaya: o.wilaya || "", where: where ? " (" + where + ")" : "", tracking: (t && t.tracking) || "", days: String(Math.max(0, Math.floor(days(s.since)))), office: o.dtype === "stop" ? String(inf.desk || "") : "", address: addr, total: money(o.total) };
    return String(tpl).split("\n").map(line => { let drop = false; const out = line.replace(/\{(\w+)\}/g, (m, k) => { if (!(k in V)) return m; if (V[k] === "" && /^(office|address|total|tracking)$/.test(k)) drop = true; return V[k]; }); return drop ? null : out; }).filter(l => l !== null).join("\n").replace(/\n{3,}/g, "\n\n");
  }
  const waUrl = (o, s, t, intl) => "https://wa.me/" + intl + "?text=" + encodeURIComponent(fill(msgTpl(s.st), o, s, t));
  function settingsHtml() {
    const c = cfg(), D = siteFr() ? DEF_FR : DEF_AR, sw = (k, on) => `<label class="dlv-sw dla-sw"><input type="checkbox" data-dlas="${k}" ${on ? "checked" : ""}><i></i></label>`, row = (k, on, t) => `<div class="dla-sr"><span class="dla-st">${t}</span>${sw(k, on)}</div>`,
      vars = '<div class="dla-vars" dir="ltr"><code>{name}</code><code>{product}</code><code>{total}</code><code>{office}</code><code>{address}</code><code>{company}</code><code>{where}</code><code>{tracking}</code></div>';
    return `<div class="dla-set"><div class="dla-sg">${row("on", c.on, "تفعيل تنبيهات التسليم")}${row("sound", c.sound, "صوت عند ظهور تنبيه جديد")}${row("notif", c.notif, "إشعار المتصفح عندما تكون اللوحة في الخلفية")}
<div class="dla-sr"><span class="dla-st">اعتبر التأخّر في المكتب متجاوزاً بعد</span><span class="dla-num"><input type="number" min="1" max="30" data-dlas="deskDays" value="${esc(c.deskDays)}"><span>يوم</span></span></div></div>
<div class="dla-sg"><div class="dla-sm"><b>رسالة «وصل إلى المكتب»</b>${vars}<textarea data-dlas="msgDesk">${esc(c.msgDesk || D.desk)}</textarea><div><button type="button" class="small" data-dla="msgsave" data-k="msgDesk">حفظ الرسالة</button> <button type="button" class="small gray" data-dla="msgreset" data-k="msgDesk">↺ استرجاع النص الافتراضي</button> <span class="dla-ok" data-ok="msgDesk"></span></div></div>
<div class="dla-sm"><b>رسالة «خرج للتوصيل»</b>${vars}<textarea data-dlas="msgOut">${esc(c.msgOut || D.out)}</textarea><div><button type="button" class="small" data-dla="msgsave" data-k="msgOut">حفظ الرسالة</button> <button type="button" class="small gray" data-dla="msgreset" data-k="msgOut">↺ استرجاع النص الافتراضي</button> <span class="dla-ok" data-ok="msgOut"></span></div></div>
<div class="dla-sm"><b>رسالة «محاولة تسليم فاشلة»</b>${vars}<textarea data-dlas="msgAtt">${esc(c.msgAtt || D.att)}</textarea><div><button type="button" class="small" data-dla="msgsave" data-k="msgAtt">حفظ الرسالة</button> <button type="button" class="small gray" data-dla="msgreset" data-k="msgAtt">↺ استرجاع النص الافتراضي</button> <span class="dla-ok" data-ok="msgAtt"></span></div></div>
<div class="dla-m">النصّ الظاهر هو الافتراضي وتعدّله كما تشاء؛ وتُحفظ تعديلاتك تلقائياً أثناء الكتابة (تظهر «✓ حُفظ» بجانب الرسالة)، ويمكنك الضغط على «حفظ الرسالة» للتأكيد، وزر «استرجاع النص الافتراضي» يعيده. الحالات تتحدّث مع مزامنة الشركات (كل 15 دقيقة) وبزرّ «تحديث الحالة».</div></div></div>`;
  }
  function draw() {
    const a = A(); if (!a) return; const host = ensureHost(); if (!host) return; css();
    const L = active(), c = cfg(); const nb = $("nb-dlv"); if (nb) { nb.textContent = L.length > 99 ? "99+" : L.length; nb.classList.toggle("hidden", !(L.length > 0 && c.on)); }
    try { bell(L, c.on); } catch (e) { }
    const pg = pageHost();
    /* لا نستبدل DOM بمحتوى مطابق؛ وإن اختلفت النصوص النسبية وحدها («قبل 16 دقيقة») نحدّثها في مكانها دون استبدال، وأي استبدال حقيقي يمرّ عبر AdminKeep (يحفظ موضع التمرير ويثبّت الصف الظاهر) فلا تقفز الصفحة عند كل مزامنة أو دقيقة */
    const setH = (el, h) => {
      if (!el || el._dh === h) return false;
      const sig = h.replace(/<span data-i18n-skip="1">[^<]*<\/span>/g, "<t>");
      if (el._sg === sig) { const tmp = document.createElement("div"); tmp.innerHTML = h; const nw = tmp.querySelectorAll('[data-i18n-skip="1"]'), old = el.querySelectorAll('[data-i18n-skip="1"]'); if (nw.length === old.length) { nw.forEach((n, i) => { if (old[i].textContent !== n.textContent) old[i].textContent = n.textContent; }); el._dh = h; return false; } }
      el._dh = h; el._sg = sig; const put = () => { el.innerHTML = h; }; if (window.AdminKeep && AdminKeep.run) AdminKeep.run(el, put); else put(); return true;
    };
    /* أثناء الكتابة في خانة إعدادات لا نعيد رسم القسم (كان يُفقد المؤشر والتركيز) */
    const typing = el => { const ae = document.activeElement; return !!(el && ae && el.contains(ae) && /^(TEXTAREA|INPUT)$/.test(ae.tagName)); };
    if (!typing(pg) && setH(pg, pageHtml(L, c))) growSoon();
    /* في «الطلبات المسجلة» تبقى البطاقة قابلة للطيّ؛ صفحة الجرس لها تبويبان (التنبيهات ثم الإعدادات في الآخر) */
    const OPEN = open ? settingsHtml() : "", T = ' data-dla="toggle"';
    if (typing(host)) return;
    if (!c.on) { setH(host, `<div class="dla-box empty"><div class="dla-h"${T}><b>🔔 تنبيهات التسليم</b><span class="dla-sp"></span><span class="dla-m">مطفأة</span></div>${OPEN}</div>`); return; }
    setH(host, `<div class="dla-box ${L.length ? "" : "empty"}"><div class="dla-h"${T}><b>🔔 تنبيهات التسليم</b>${L.length ? `<span class="dla-n">${L.length}</span>` : ""}<span class="dla-m">${L.length ? "اتّخذ إجراءً قبل فشل التوصيل" : "لا تنبيهات حالياً: لا طرد ينتظر الزبون في مكتب ولا محاولة تسليم فاشلة"}</span><span class="dla-sp"></span><span class="dla-m">${open ? "▲" : "⚙ الإعدادات ▼"}</span></div>${listHtml(L)}${OPEN}</div>`);
  }
  /* صفحة الجرس: تبويب «التنبيهات» (القائمة الفعلية) يفتح أولاً، وتبويب «الإعدادات» آخراً */
  /* مربع الرسالة يكبر بحسب نصّه فتظهر الرسالة كاملة دون سحب (والنص الافتراضي المعروض كمثال يُقاس أيضاً) */
  function grow(root) {
    try {
      const y = window.scrollY, x = window.scrollX;      /* تصغير المربع لقياسه يقصّر الصفحة لحظة فيقفز التمرير: نعيده في الدورة نفسها قبل الرسم */
      (root || document).querySelectorAll(".dla-set textarea").forEach(t => {
        if (!t.offsetParent) return; const empty = !t.value; if (empty) t.value = t.placeholder || "";
        t.style.height = "auto"; t.style.height = (t.scrollHeight + 4) + "px"; if (empty) t.value = "";
      });
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo(x, y);
    } catch (e) { }
  }
  function growSoon() { grow(); setTimeout(grow, 250); }
  function pageHtml(L, c) {
    const tb = (k, t, n) => `<button type="button" role="tab" aria-selected="${ptab === k}" class="dla-tab${ptab === k ? " on" : ""}" data-dla="pt" data-t="${k}">${t}${n ? `<span class="dla-n">${n}</span>` : ""}</button>`;
    const tabs = `<div class="dla-tabs" role="tablist">${tb("list", "التنبيهات", c.on ? L.length : 0)}${tb("set", "الإعدادات", 0)}</div>`;
    if (ptab === "set") return tabs + settingsHtml();
    const bar = `<div class="dla-bar"><span class="dla-m">${c.on ? (L.length ? "اتّخذ إجراءً قبل فشل التوصيل" : "لا تنبيهات حالياً: لا طرد ينتظر الزبون في مكتب ولا محاولة تسليم فاشلة") : "التنبيهات مطفأة. فعّلها من تبويب «الإعدادات»."}</span><span class="dla-sp"></span>${(A() && A()._lastShipSync) ? `<span class="dla-m"><span>آخر مزامنة للحالات</span> ${sk(rel(A()._lastShipSync))}</span>` : ""}<button type="button" class="small gray" data-dla="refresh">🔄 تحديث الحالة</button></div>`;
    return tabs + bar + (c.on ? listHtml(L) : "");
  }
  /* جرس التنبيهات في الشريط العلوي: عدد بالأحمر ويفتح صفحة «التنبيهات» (البطاقة نفسها بكل التنبيهات والإجراءات) */
  function bell(L, on) {
    const n = $("bell-n"); if (!n) return; const k = on ? L.length : 0; n.textContent = k > 99 ? "99+" : k; n.classList.toggle("hidden", !k);
    const b = $("bell-btn"); if (b) b.classList.toggle("has", !!k);
  }
  function pageHost() {
    const h = $("dlv-alerts-p"); if (h && !h._dla) { h._dla = 1; h.addEventListener("click", onClick); h.addEventListener("change", onChange); h.addEventListener("input", onInput); } return h;
  }
  function ensureHost() {
    let h = $("dlv-alerts"); if (h) return h; const b = $("ship-banner"); if (!b || !b.parentNode) return null;
    h = document.createElement("div"); h.id = "dlv-alerts"; b.parentNode.insertBefore(h, b.nextSibling); h.addEventListener("click", onClick); h.addEventListener("change", onChange); h.addEventListener("input", onInput); return h;
  }
  function onInput(e) { const t = e.target; if (t && t.tagName === "TEXTAREA" && t.dataset && t.dataset.dlas) { grow(t.parentNode); const k = applyCfg(t); if (k) { save(); clearTimeout(t._ok); t._ok = setTimeout(() => okMark(k), 700); } } }
  window.addEventListener("resize", () => grow());
  function applyCfg(t) {
    const k = t && t.dataset && t.dataset.dlas; if (!k) return ""; D.cfg = D.cfg || {};
    if (t.type === "checkbox") { D.cfg[k] = t.checked; if (k === "notif" && t.checked && "Notification" in window && Notification.permission === "default") { try { Notification.requestPermission(); } catch (x) { } } }
    else if (t.type === "number") D.cfg[k] = Math.max(1, Math.min(30, +t.value || 2)); else { const v = t.value.trim(), dk = k === "msgDesk" ? "desk" : k === "msgOut" ? "out" : k === "msgAtt" ? "att" : "", def = dk ? (siteFr() ? DEF_FR : DEF_AR)[dk] : ""; D.cfg[k] = (dk && v === def.trim()) ? "" : v; }      /* مطابق للافتراضي ← يُحفظ فارغاً فيتبع أي تحسين لاحق للنص الافتراضي */
    return k;
  }
  const okMark = (k, now) => { try { const el = document.querySelector('#dlv-alerts-p [data-ok="' + k + '"], #dlv-alerts [data-ok="' + k + '"]'); if (!el) return; el.textContent = "✓ حُفظ"; clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ""; }, 2500); } catch (x) { } };
  function onChange(e) {
    const t = e.target, k = applyCfg(t); if (!k) return;
    save(); if (/^msg/.test(k)) okMark(k); if (k === "on" || k === "deskDays") draw(); else grow();
  }
  function onClick(e) {
    const b = e.target.closest("[data-dla]"); if (!b) return; const k = b.dataset.dla, id = b.dataset.id, s = id && D.seen[id];
    if (k === "pt") { ptab = b.dataset.t === "set" ? "set" : "list"; draw(); try { const tb = document.querySelector("#dlv-alerts-p .dla-tabs"); if (tb && tb.getBoundingClientRect().top < 0) tb.scrollIntoView({ block: "start" }); } catch (x) { } return; }
    if (k === "msgsave") { const kk = b.dataset.k, ta = b.closest(".dla-sm") && b.closest(".dla-sm").querySelector("textarea"); if (ta) applyCfg(ta); saveNow(); okMark(kk); try { if (typeof toast === "function") toast("✅ حُفظت الرسالة"); } catch (x) { } return; }
    if (k === "msgreset") { const kk = b.dataset.k; D.cfg = D.cfg || {}; D.cfg[kk] = ""; save(); const pgh = $("dlv-alerts-p"); if (pgh) { pgh._dh = null; pgh._sg = null; } draw(); try { growSoon(); } catch (x) { } return; }
    if (k === "raw") { const r = D.info && D.info[id] && D.info[id].raw; try { navigator.clipboard.writeText(r || "لا ردّ محفوظ بعد — حدّث الحالة ثم أعد المحاولة"); if (typeof toast === "function") toast(r ? "✅ نُسخ ردّ الشركة" : "ℹ️ لا ردّ محفوظ بعد"); } catch (x) { } return; }
    if (k === "refresh") { try { A().refreshShipped(); } catch (x) { } return; }
    if (k === "toggle") { if (e.target.closest("a,button,input,label")) return; open = !open; draw(); return; }
    if (!s) return;
    if (k === "call" || k === "wa") { D.cx[id] = { how: k, at: Date.now(), st: s.st, since: s.since }; save(); setTimeout(draw, 300); return; }
    if (k === "done") { D.done[id] = { st: s.st, since: s.since, at: Date.now() }; save(); draw(); }
    else if (k === "snooze") { D.snooze[id] = Date.now() + 3 * 36e5; save(); draw(); }
  }
  document.addEventListener("alyssum:lang", () => setTimeout(() => { try { draw(); } catch (e) { } }, 150));
  function tick() { try { if (!loaded) return; const f = scan(); notify(f); draw(); enrich(active()); } catch (e) { console.warn("dlv-alerts", e); } }
  function sched() { clearTimeout(tm); tm = setTimeout(tick, 400); }
  function init() {
    if (typeof CONFIG !== "undefined" && CONFIG.COMMERCE === false) return;   /* TASK01: موقع ويب بلا تجارة */
    const w = () => {
      const a = A(); if (!a || !a.setShipRaw || a._dlvW) return; a._dlvW = 1; const o = a.setShipRaw;
      a.setShipRaw = function () { const r = o.apply(this, arguments); sched(); return r; };
      const rs = a.renderShipped; if (rs) a.renderShipped = function () { const r = rs.apply(this, arguments); try { draw(); } catch (e) { } return r; };
      const nbtn = document.querySelector('.nav-btn[onclick*="\'shipped\'"] b'); if (nbtn && !$("nb-dlv")) { const sp = document.createElement("span"); sp.className = "nb hidden"; sp.id = "nb-dlv"; sp.title = "تنبيهات التسليم"; nbtn.appendChild(sp); }
      const bb = $("bell-btn"); if (bb && !bb._dla) { bb._dla = 1; bb.addEventListener("click", () => { ptab = "list"; try { tick(); } catch (x) { } setTimeout(() => { try { A() && A().autoSyncShipped && A().autoSyncShipped(); } catch (x) { } }, 1500); });      /* بعد الضغطة لا فيها: كان يُظهر شريط «جارٍ التحديث» فوق أزرار الأعلى */ }
      load().then(() => { setTimeout(tick, 3000); setInterval(tick, 60000); });
    };
    w(); let k = 0; const t = setInterval(() => { w(); if ((A() && A()._dlvW) || ++k > 40) clearInterval(t); }, 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { stageOf, scan, active, draw, tick, D, fill, load, extract };
})();
window.AdminDlvAlerts = AdminDlvAlerts;
