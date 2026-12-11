/* إعدادات الموقع + التنقل بين المواقع (لوحات التحكم).
   - assets/data/store.json (عام): الاسم، الاتصال، الدومين، اللغة والتوقيت، العملة، وضع الصيانة — يطبّقه الموقع عبر applyStore في app.js.
   - قائمة «مواقعي» تُحفظ في هذا المتصفح (alyssum_stores) وتتزامن بين أجهزتك: كل موقع له لوحة تحكم على عنوانه نفسه. */
const AdminStores = (() => {
  const PATH = "assets/data/store.json", LOCAL = "alyssum_store_cfg", LSK = "alyssum_stores", $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SITE = () => (typeof CONFIG !== "undefined" && CONFIG.SITE) || {};
  const PLATFORM = () => (typeof CONFIG !== "undefined" && CONFIG.PLATFORM_DOMAIN) || "alyssumdz.com";
  /* ── قوائم مرجعية (من ذاكرة المتصفح نفسها: كل الدول والعملات والمناطق الزمنية) ── */
  const CC = "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW".split(" ");
  /* اقتراحات تلقائية عند اختيار الدولة: العملة والمنطقة الزمنية (يمكن تعديلهما بعدها) */
  const CSUG = { DZ: ["DZD", "Africa/Algiers", "دج"], MA: ["MAD", "Africa/Casablanca", "د.م."], TN: ["TND", "Africa/Tunis", "د.ت"], LY: ["LYD", "Africa/Tripoli", "د.ل"], EG: ["EGP", "Africa/Cairo", "ج.م"], MR: ["MRU", "Africa/Nouakchott", "أوقية"], SA: ["SAR", "Asia/Riyadh", "ر.س"], AE: ["AED", "Asia/Dubai", "د.إ"], QA: ["QAR", "Asia/Qatar", "ر.ق"], KW: ["KWD", "Asia/Kuwait", "د.ك"], BH: ["BHD", "Asia/Bahrain", "د.ب"], OM: ["OMR", "Asia/Muscat", "ر.ع"], IQ: ["IQD", "Asia/Baghdad", "د.ع"], JO: ["JOD", "Asia/Amman", "د.أ"], LB: ["LBP", "Asia/Beirut", "ل.ل"], SY: ["SYP", "Asia/Damascus", "ل.س"], PS: ["ILS", "Asia/Hebron", "₪"], YE: ["YER", "Asia/Aden", "ر.ي"], SD: ["SDG", "Africa/Khartoum", "ج.س"], FR: ["EUR", "Europe/Paris", "€"], ES: ["EUR", "Europe/Madrid", "€"], IT: ["EUR", "Europe/Rome", "€"], DE: ["EUR", "Europe/Berlin", "€"], BE: ["EUR", "Europe/Brussels", "€"], NL: ["EUR", "Europe/Amsterdam", "€"], PT: ["EUR", "Europe/Lisbon", "€"], GB: ["GBP", "Europe/London", "£"], CH: ["CHF", "Europe/Zurich", "CHF"], TR: ["TRY", "Europe/Istanbul", "₺"], CA: ["CAD", "America/Toronto", "$"], US: ["USD", "America/New_York", "$"], SN: ["XOF", "Africa/Dakar", "FCFA"], CI: ["XOF", "Africa/Abidjan", "FCFA"], ML: ["XOF", "Africa/Bamako", "FCFA"] };
  /* الأسماء العربية المألوفة للمناطق الشائعة */
  const TZAR = { "Africa/Algiers": "الجزائر", "Africa/Tunis": "تونس", "Africa/Casablanca": "الدار البيضاء (المغرب)", "Africa/Tripoli": "طرابلس (ليبيا)", "Africa/Cairo": "القاهرة", "Africa/Nouakchott": "نواكشوط", "Asia/Riyadh": "الرياض", "Asia/Dubai": "دبي", "Asia/Qatar": "الدوحة", "Asia/Kuwait": "الكويت", "Asia/Baghdad": "بغداد", "Asia/Amman": "عمّان", "Asia/Beirut": "بيروت", "Europe/Paris": "باريس", "Europe/Madrid": "مدريد", "Europe/London": "لندن", "Europe/Istanbul": "إسطنبول", "America/Montreal": "مونتريال", "America/New_York": "نيويورك", "UTC": "التوقيت العالمي" };
  const LANGS = [["ar", "العربية"], ["fr", "Français"]];   /* لغات الموقع المترجمة فعلاً فقط؛ تُضاف لغة هنا بعد توفّر قاموسها assets/data/site-i18n-<lang>.json */
  const TLDS = ["com", "net", "org", "shop", "store", "online", "site", "info", "fr", "pro", "xyz", "app", "tech", "club", "dz", "com.dz", "ma", "tn", "co", "io"];
  const dn = (type, code) => { try { return new Intl.DisplayNames(["ar"], { type }).of(code) || code; } catch (e) { return code; } };
  let _tzl = null;
  function tzList() {
    if (_tzl) return _tzl;
    let ids = []; try { ids = Intl.supportedValuesOf("timeZone"); } catch (e) { ids = Object.keys(TZAR); }
    const off = z => { try { const p = new Intl.DateTimeFormat("en", { timeZone: z, timeZoneName: "longOffset" }).formatToParts(new Date()).find(x => x.type === "timeZoneName"); const v = (p && p.value) || "GMT"; return v === "GMT" ? "GMT+00:00" : v; } catch (e) { return "GMT"; } };
    const val = o => { const m = /GMT([+-])(\d\d):(\d\d)/.exec(o); return m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; };
    if (ids.indexOf("UTC") < 0) ids.push("UTC");
    _tzl = ids.map(z => { const o = off(z); return { id: z, o, v: val(o), l: "(" + o + ") " + (TZAR[z] ? TZAR[z] + " — " : "") + z.replace(/_/g, " ") }; }).sort((x, y) => x.v - y.v || x.id.localeCompare(y.id));
    return _tzl;
  }
  /* قائمة المناطق الزمنية الكاملة (400+ منطقة، حساب كل واحدة مكلف على الهاتف) لا تُبنى عند فتح اللوحة: يُعرض الأكثر استعمالاً مع المنطقة الحالية فقط، وتُستبدل بالكاملة عند أول لمس للقائمة */
  const tzOne = z => { const L0 = (_tzl || []).find(x => x.id === z); if (L0) return L0; let o = "GMT"; try { const p = new Intl.DateTimeFormat("en", { timeZone: z, timeZoneName: "longOffset" }).formatToParts(new Date()).find(x => x.type === "timeZoneName"); o = (p && p.value) || "GMT"; if (o === "GMT") o = "GMT+00:00"; } catch (e) { return null; } return { id: z, o, l: "(" + o + ") " + (TZAR[z] ? TZAR[z] + " — " : "") + z.replace(/_/g, " ") }; };
  const tzOptOne = (x, cur) => '<option value="' + esc(x.id) + '"' + (x.id === cur ? " selected" : "") + '>' + esc(x.l) + '</option>';
  function tzOpts(cur) {
    const common = Object.keys(TZAR).map(tzOne).filter(Boolean); if (cur && !common.some(x => x.id === cur)) { const c = tzOne(cur); if (c) common.push(c); }
    return '<optgroup label="الأكثر استعمالاً">' + common.map(x => tzOptOne(x, cur)).join("") + '</optgroup>';
  }
  function tzFull(sel) {
    if (!sel || sel.dataset.full) return; sel.dataset.full = "1"; const cur = sel.value, L = tzList(), common = Object.keys(TZAR).map(z => L.find(x => x.id === z)).filter(Boolean);
    sel.innerHTML = '<optgroup label="الأكثر استعمالاً">' + common.map(x => tzOptOne(x, cur)).join("") + '</optgroup><optgroup label="كل المناطق الزمنية">' + L.map(x => tzOptOne(x, cur)).join("") + '</optgroup>'; sel.value = cur;
  }
  let _cl = null;
  function curList() {
    if (_cl) return _cl;
    let codes = []; try { codes = Intl.supportedValuesOf("currency"); } catch (e) { codes = ["DZD", "EUR", "USD", "MAD", "TND", "SAR", "AED", "GBP"]; }
    _cl = codes.map(c => ({ c, n: dn("currency", c) })).sort((a, b) => a.n.localeCompare(b.n, "ar"));
    return _cl;
  }
  function curSym(code) { if (code === "DZD") return "دج"; for (const k in CSUG) if (CSUG[k][0] === code) return CSUG[k][2]; try { const p = new Intl.NumberFormat("ar", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(1).find(x => x.type === "currency"); return (p && p.value) || code; } catch (e) { return code; } }
  function curOpts(cur) { return curList().map(x => '<option value="' + x.c + '"' + (x.c === cur ? " selected" : "") + '>' + esc(x.c + " — " + x.n) + '</option>').join(""); }
  function countryOpts(cur) { const L = CC.map(c => ({ c, n: dn("region", c) })).sort((a, b) => a.n.localeCompare(b.n, "ar")); return '<option value="">— اختر الدولة —</option>' + L.map(x => '<option value="' + x.c + '"' + (x.c === cur ? " selected" : "") + '>' + esc(x.n) + '</option>').join(""); }
  /* حسابات التواصل المهمة: يكتب البائع اسم الحساب أو رابطه فيُحفظ رابطاً كاملاً */
  const ACCTS = [["instagram", "انستغرام", "username"], ["facebook", "فيسبوك", "اسم الصفحة"], ["tiktok", "تيك توك", "username"], ["youtube", "يوتيوب", "اسم القناة"], ["telegram", "تيليغرام", "username"], ["x", "إكس (تويتر)", "username"], ["snapchat", "سناب شات", "username"], ["linkedin", "لينكدإن", "اسم الصفحة"], ["pinterest", "بنترست", "username"], ["threads", "ثريدز", "username"]];
  const ABASE = { instagram: "https://instagram.com/", facebook: "https://facebook.com/", tiktok: "https://www.tiktok.com/@", youtube: "https://www.youtube.com/@", telegram: "https://t.me/", x: "https://x.com/", snapchat: "https://www.snapchat.com/add/", linkedin: "https://www.linkedin.com/company/", pinterest: "https://www.pinterest.com/", threads: "https://www.threads.net/@" };
  function acctUrl(id, v) { v = String(v || "").trim(); if (!v) return ""; if (/^https?:\/\//i.test(v)) return v; if (/^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(v)) return "https://" + v; return (ABASE[id] || "https://") + v.replace(/^@/, ""); }
  const handleOf = u => { try { return decodeURIComponent(new URL(u).pathname.split("/").filter(Boolean).pop() || "").replace(/^@/, ""); } catch (e) { return ""; } };
  const defaults = () => ({ name: SITE().name || "", tagline: "", email: "", phone: "", wa: SITE().waNumber || "", instagram: SITE().instagram || "", social: {}, address: "", country: "DZ", lang: "ar", langSwitch: true, tz: "Africa/Algiers", dateFmt: "DD/MM/YYYY", timeFmt: "24", weekStart: "sat", currency: "دج", currencyCode: "DZD", maintenance: false, maintMsg: "", kind: "", kindAsk: false, deletion: null, domain: { mode: "own", value: SITE().domain || "", status: "", at: "", requests: [] } });
  const S = { d: defaults(), sha: null, loaded: false, localOnly: false, err: "", clock: 0 };
  const dec = raw => JSON.parse(decodeURIComponent(escape(atob(String(raw || "").replace(/\s/g, "")))));
  const enc = v => btoa(unescape(encodeURIComponent(JSON.stringify(v, null, 2))));
  const norm = x => { const d = defaults(), o = x && typeof x === "object" ? x : {}; const r = Object.assign(d, o); r.social = Object.assign({}, o.social || {}); if (r.instagram && !r.social.instagram) r.social.instagram = acctUrl("instagram", r.instagram); r.kind = r.kind === "digital" ? "digital" : (r.kind === "physical" ? "physical" : ""); r.domain = Object.assign(defaults().domain, o.domain || {}); if (!Array.isArray(r.domain.requests)) r.domain.requests = []; return r; };
  const canRemote = () => (typeof PHPAPI !== "undefined" && PHPAPI.on && PHPAPI.on()) || (typeof GH !== "undefined" && GH.cfg && GH.cfg() && GH.cfg().token);
  const toast = m => (typeof window.toast === "function" ? window.toast(m) : null);

  /* ── قائمة المواقع ── */
  function stores() { try { const a = JSON.parse(localStorage.getItem(LSK) || "[]"); return Array.isArray(a) ? a.filter(s => s && s.url) : []; } catch (e) { return []; } }
  function saveStores(a) { try { localStorage.setItem(LSK, JSON.stringify(a)); } catch (e) { } }
  function adminUrl(raw) {
    let u = String(raw || "").trim(); if (!u) return "";
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    try { const x = new URL(u); if (!/\/admin\.html$/i.test(x.pathname)) x.pathname = x.pathname.replace(/\/+$/, "") + "/admin.html"; x.search = ""; x.hash = ""; return x.href; } catch (e) { return ""; }
  }
  const here = () => location.origin + location.pathname.replace(/[^/]*$/, "");
  const curName = () => S.d.name || SITE().name || location.hostname;
  function renameStore(id) { const a = stores(), s = a.find(x => x.id === id); if (!s) return; const n = prompt("اسم الموقع في قائمتك:", s.name); if (n && n.trim()) { s.name = n.trim(); saveStores(a); renderAll(); } }
  /* فتح لوحة موقع آخر: إن كان في مرحلة الحذف يُسأل المستخدم عن إلغاء الحذف أولاً؛ وإن كان قيد التفعيل يُتحقق من جاهزيته */
  async function open(id) {
    const a = stores(), s = a.find(x => x.id === id); if (!s) return;
    if (s.del) {
      if (!confirm("«" + s.name + "» في مرحلة الحذف.\n\nهل تريد إلغاء الحذف وفتح لوحة التحكم؟")) return;
      delete s.del; saveStores(a); notify("إلغاء طلب حذف الموقع: " + s.name, "site_delete_cancel", { target_name: s.name, target_origin: orig(s.url) }, "إلغاء حذف الموقع: " + s.name); renderAll();
    }
    if (s.pending && !(await live(s.url))) return toast("⏳ «" + s.name + "» قيد التفعيل لدى المنصة — سيفتح هنا فور جاهزيته");
    if (s.pending) { s.pending = false; saveStores(a); }
    location.href = s.url;
  }
  /* هل الموقع على هذا العنوان يعمل؟ (قراءة ملف الإصدار؛ تفشل إن لم يوجد الموقع بعد) */
  async function live(url) {
    try { const o = new URL(url).origin, c = new AbortController(), t = setTimeout(() => c.abort(), 7000); const r = await fetch(o + "/VERSION?t=" + Date.now(), { cache: "no-store", signal: c.signal }); clearTimeout(t); return r.ok && /^\s*\d+\.\d+/.test(await r.text()); } catch (e) { return false; }
  }

  /* مفتاح التنقل في الشريط العلوي */
  function mountSwitch() {
    const old = $("store-sw"); if (old) old.remove();   /* لا مفتاح مواقع في الشريط العلوي (التنقل من «إعدادات الموقع ← مواقعي») */
    return;
    let sw = $("store-sw");
    if (!sw) { const host = $("as-btn") || $("theme-sw"); if (!host) return; sw = document.createElement("div"); sw.id = "store-sw"; sw.className = "ssw"; host.parentNode.insertBefore(sw, host); }
    const list = stores();
    sw.innerHTML = '<button type="button" class="small ssw-b" onclick="AdminStores.menu()" title="التنقل بين مواقعك">مواقعي ▾</button>' +
      '<div class="ssw-m" id="ssw-m" hidden><div class="ssw-i on">' + esc("لوحة تحكم " + curName()) + '<small>الحالي</small></div>' +
      list.map(s => '<button type="button" class="ssw-i" onclick="AdminStores.open(\'' + s.id + '\')">' + esc("لوحة تحكم " + s.name) + '<small dir="ltr">' + esc(s.url.replace(/^https?:\/\//, "").replace(/\/admin\.html$/, "")) + '</small></button>').join("") +
      '<button type="button" class="ssw-i add" onclick="AdminStores.go()">＋ إضافة موقع / إدارة مواقعي</button></div>';
  }
  function menu() { const m = $("ssw-m"); if (!m) return; if (!stores().length) return go(); m.hidden = !m.hidden; }
  function go() { const m = $("ssw-m"); if (m) m.hidden = true; const b = document.querySelector('.nav-btn[onclick*="\'store\'"]'); if (typeof Admin !== "undefined") Admin.tab("store", b); }
  /* «لغة الموقع» في الإعدادات تبدّل لغة اللوحة (وإضافاتها) فوراً: الفرنسية ← Français، وغيرها ← العربية (اللوحة تدعم لغتين)؛ وزرّ FR/ع في الشريط العلوي يبدّل اللوحة وحدها */
  document.addEventListener("change", e => { const t = e.target; if (t && t.id === "stp-lang" && typeof AdminI18n !== "undefined") { try { AdminI18n.set(t.value === "fr" ? "fr" : "ar"); } catch (x) { } } });
  document.addEventListener("click", e => { const m = $("ssw-m"); if (m && !m.hidden && !e.target.closest("#store-sw")) m.hidden = true; });

  /* ── التحميل والحفظ ── */
  async function load() {
    let remote = null;
    try { const r = await fetch(PATH + "?t=" + Date.now(), { cache: "no-store" }); if (r.ok) remote = await r.json(); } catch (e) { }
    if (canRemote() && typeof GH !== "undefined") { try { const f = await GH.getFile(PATH); S.sha = f.sha; remote = dec(f.content); } catch (e) { } }
    let loc = null; try { loc = JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { }
    S.d = norm(loc && (!remote || String(loc.updatedAt || "") > String(remote.updatedAt || "")) ? loc : remote);
    S.localOnly = !remote && !!loc; S.loaded = true; window.STORE_ADMIN = S.d;
    syncTitle(); mountSwitch(); renderAll(); try { if (typeof AdminKind !== "undefined") AdminKind.sync(); } catch (e) { }
  }
  /* تعديل حقول محدّدة وحفظها (يستعملها اختيار نوع المتجر) */
  function patch(o) { Object.assign(S.d, o || {}); if (o && (o.kind === "digital" || o.kind === "physical") && $("stp-kind")) $("stp-kind").value = o.kind; return save(); }      /* collect() يقرأ خانة النوع من النموذج المعروض: تُحدَّث معه وإلا يعيد القيمة القديمة */
  async function save() {
    if (S.saving) return; S.saving = true; document.querySelectorAll(".mys-savebtn").forEach(x => { x.disabled = true; });
    try { await save0(); } finally { S.saving = false; document.querySelectorAll(".mys-savebtn").forEach(x => { x.disabled = false; }); }
  }
  async function save0() {
    collect(); seoCollect(); S.dirty = false; const d = S.d; d.updatedAt = new Date().toISOString();
    try { localStorage.setItem(LOCAL, JSON.stringify(d)); } catch (e) { }
    if (!canRemote()) { S.localOnly = true; toast("💾 حُفظت محلياً — اربط النشر ليظهر على موقعك"); syncTitle(); return renderAll(); }
    await logoPublish(); await robotsPublish(); await homeMetaPublish();
    try {
      if (typeof GH === "undefined") throw new Error("غير متاح");
      if (!S.sha) { try { S.sha = (await GH.getFile(PATH)).sha; } catch (e) { S.sha = undefined; } }
      const r = await GH.putFile(PATH, enc(d), S.sha, "إعدادات الموقع"); S.sha = (r && r.content && r.content.sha) || S.sha; S.localOnly = false; S.err = "";
      toast("✅ حُفظت إعدادات الموقع ونُشرت");
    } catch (e) { S.localOnly = true; S.err = "تعذّر النشر: " + (e.message || ""); toast("⚠️ " + S.err); }
    syncTitle(); mountSwitch(); renderAll(); try { if (typeof AdminKind !== "undefined") AdminKind.apply(); } catch (e) { }
  }
  function syncTitle() {
    const n = curName();
    document.querySelectorAll(".top h1,#login-box h1").forEach(h => { const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) if (/لوحة تحكم/.test(t.data)) { t.data = " لوحة تحكم " + n; break; } });
    document.title = "لوحة تحكم " + n;
  }
  function collect() {
    if (!$("stp-name")) return;
    const g = id => { const e = $(id); return e ? e.value.trim() : null; }, d = S.d, set = (k, id) => { const v = g(id); if (v !== null) d[k] = v; };
    ["name", "tagline", "email", "address", "currency", "maintMsg", "country", "lang", "tz", "dateFmt", "timeFmt", "weekStart", "currencyCode"].forEach(k => set(k, "stp-" + k));
    const ph = g("stp-phone"), wa = g("stp-wa"); d.phone = (ph || "").replace(/[^\d+]/g, ""); d.wa = (wa || "").replace(/[^\d]/g, ""); d.social = {}; ACCTS.forEach(a => { const u = acctUrl(a[0], g("stp-soc-" + a[0])); if (u) d.social[a[0]] = u; }); d.instagram = d.social.instagram ? handleOf(d.social.instagram) : "";
    if ($("stp-langSwitch")) d.langSwitch = !!$("stp-langSwitch").checked; d.maintenance = !!($("stp-maintenance") || {}).checked; const kk = g("stp-kind"); if (kk === "digital" || kk === "physical") { d.kind = kk; d.kindAsk = false; }
    if (typeof AdminEdition !== "undefined") { const ee = AdminEdition.picked(); if (ee) d.edition = ee; }
    const m = (document.querySelector('input[name="stp-dm"]:checked') || {}).value || "own";
    d.domain.mode = m; if (m !== "request") d.domain.value = g("stp-dv-" + m) || "";
  }
  /* ── إرسال طلب إلى الدعم (واتساب أو نسخ النص) ── */
  const orig = u => { try { return new URL(u).origin; } catch (e) { return ""; } };
  /* الطلب يصل إلى لوحة الدعم مباشرة (ويتابعه المستخدم في «طلبات الدعم»)؛ وإن تعذّر الاتصال يُرسل بواتساب كاحتياط */
  async function notify(txt, kind, payload, subject) {
    const SC = window.SaasClient;
    if (SC && SC.on()) {
      const r = await SC.send({ kind: kind || "support", subject: subject || String(txt).split("\n")[0], body: txt, payload: payload || {}, contact: { name: curName(), email: S.d.email, phone: S.d.phone || S.d.wa }, site: { name: curName() } });
      if (r.ok) { toast("✅ وصل طلبك إلى فريق الدعم — رقم #" + r.num + " (تتابعه في «طلبات الدعم»)"); S.sup = null; supLoad(); return r; }
      if (r.err === "rate") { toast("⚠️ أرسلت طلبات كثيرة، حاول لاحقاً"); return false; }
    }
    const wa = (typeof CONFIG !== "undefined" && CONFIG.SUPPORT_WA) || "";
    if (wa) window.open("https://wa.me/" + String(wa).replace(/\D/g, "") + "?text=" + encodeURIComponent(txt), "_blank", "noopener");
    else { try { navigator.clipboard.writeText(txt); } catch (e) { } toast("📋 نُسخ نص الطلب — أرسله إلى الدعم"); }
  }
  function request(kind) {
    collect(); const d = S.d, m = d.domain.mode; let txt;
    if (kind === "site") {
      const n = (($("stp-new-n") || {}).value || "").trim(); if (!n) return toast("⚠️ اكتب اسم المتجر الجديد");
      txt = "طلب موقع جديد\nاسم المتجر: " + n + "\nالدومين المطلوب: " + ((($("stp-new-d") || {}).value || "").trim() || "دومين المنصة") + "\nمن موقع: " + curName();
    } else {
      if (m === "own" && !d.domain.value) return toast("⚠️ اكتب الدومين الذي تملكه");
      if (m === "platform" && !d.domain.value) return toast("⚠️ اكتب العنوان المطلوب");
      txt = (m === "own" ? "طلب ربط دومين موجود" : "طلب عنوان على دومين المنصة") + "\nالدومين: " + (m === "platform" ? d.domain.value + "." + PLATFORM() : d.domain.value) + "\nالموقع: " + curName();
      d.domain.status = "requested"; d.domain.at = new Date().toISOString();
    }
    notify(txt, "domain_link", { domain: d.domain.value, mode: m, target_origin: location.origin }, (m === "own" ? "طلب ربط دومين: " : "طلب عنوان على المنصة: ") + (m === "platform" ? d.domain.value + "." + PLATFORM() : d.domain.value)); if (kind !== "site") save();
  }

  /* ── اسم الموقع على دومين المنصة: توفّر + اقتراحات ── */
  const RESERVED = ["www", "admin", "api", "app", "mail", "ftp", "shop", "store", "blog", "support", "help", "dashboard", "panel", "test", "demo", "cdn", "static", "assets", "login", "account", "alyssum", "alyssumdz", "platform"];
  let _wild = null;
  async function dohHas(host) { const r = await fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(host) + "&type=A", { headers: { accept: "application/dns-json" } }); const j = await r.json(); return j.Status === 0 && (j.Answer || []).length > 0; }
  async function subAvail(n) {
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(n)) return "bad";
    if (RESERVED.indexOf(n) >= 0) return "taken";
    if (stores().some(x => x.sub === n)) return "taken";
    try { const r = await fetch("assets/data/platform-sites.json?t=" + Date.now(), { cache: "no-store" }); if (r.ok) { const j = await r.json(); if ((j.taken || []).indexOf(n) >= 0) return "taken"; } } catch (e) { }
    try { if (_wild === null) _wild = await dohHas("zz-probe-" + Math.random().toString(36).slice(2, 8) + "." + PLATFORM()); if (!_wild && await dohHas(n + "." + PLATFORM())) return "taken"; } catch (e) { return "free?"; }
    return "free";
  }
  async function subSuggest(n) {
    const c = [n + "-dz", "my" + n, n + "-shop", "la" + n, n + "-store", n + "1", "bio-" + n, n + "-officiel"].filter(x => x.length <= 30), out = [];
    for (const x of c) { if (out.length >= 2) break; if ((await subAvail(x)) === "free") out.push(x); }
    return out;
  }
  const cleanSub = v => String(v || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9-]/g, "").replace(/^-+/, "").slice(0, 30);
  let _nwT = 0;
  function nwIn() {
    const e = $("stp-nw-n"); if (!e) return; const n = cleanSub(e.value); if (e.value !== n) e.value = n;
    S.nw = S.nw || {}; S.nw.n = n; const d = $("stp-nw-d"); if (d) d.textContent = (n || "name") + "." + PLATFORM();
    clearTimeout(_nwT); const r = $("stp-nw-res"); if (!n) { if (r) r.innerHTML = ""; S.nw.s = ""; return; } if (r) r.innerHTML = '<span class="stp-b mid">جارٍ التحقق…</span>';
    _nwT = setTimeout(() => nwCheck(n), 450);
  }
  async function nwCheck(n) {
    const st = await subAvail(n); if (!S.nw || S.nw.n !== n) return; S.nw.s = st; const r = $("stp-nw-res"); if (!r) return;
    if (st === "free" || st === "free?") { r.innerHTML = '<span class="stp-b ok">✔ العنوان متوفر</span>' + (st === "free?" ? ' <small>(سيؤكد الدعم توفّره عند الإنشاء)</small>' : ''); return; }
    if (st === "bad") { r.innerHTML = '<span class="stp-b mid">اكتب 3 أحرف على الأقل: حروف لاتينية وأرقام وشرطة</span>'; return; }
    r.innerHTML = '<span class="stp-b no">✖ هذا الاسم غير متوفر</span> <small>جارٍ اقتراح أسماء قريبة…</small>';
    const sug = await subSuggest(n); if (!S.nw || S.nw.n !== n) return;
    r.innerHTML = '<span class="stp-b no">✖ هذا الاسم غير متوفر</span> ' + (sug.length ? '<span style="margin-inline-start:.5rem">جرّب:</span> ' + sug.map(x => '<button type="button" class="small stp-chip" dir="ltr" onclick="AdminStores.nwPick(\'' + x + '\')">' + esc(x + "." + PLATFORM()) + '</button>').join("") : '<small>جرّب اسماً آخر</small>');
  }
  function nwPick(x) { const e = $("stp-nw-n"); if (e) { e.value = x; nwIn(); } }
  function nwKind(k) { S.nw = Object.assign(S.nw || {}, { k: k === "digital" ? "digital" : "physical" }); }
  /* من لوحة المتجر الرقمي/المادي: افتح بطاقة الإضافة بالنوع المطلوب */
  function newKind(k) { S.nw = Object.assign(S.nw || {}, { k: k === "digital" ? "digital" : "physical" }); MY.add = true; try { Admin.tab("store", [...document.querySelectorAll(".nav-btn")].find(b => /'store'/.test(b.getAttribute("onclick") || ""))); } catch (e) { } renderAll(); setTimeout(() => { const i = $("stp-nw-n"); if (i) { i.scrollIntoView({ block: "center" }); i.focus(); } }, 150); }
  function nwOwn() { const b = $("stp-nw-own"); if (b) { b.hidden = !b.hidden; if (!b.hidden) { const i = $("stp-nw-ownv"); if (i) i.focus(); } } }
  function nwRequest() { if (!cleanSub(($("stp-nw-n") || {}).value)) return toast("⚠️ اكتب اسم الموقع أولاً"); S.nw = Object.assign(S.nw || {}, { n: cleanSub($("stp-nw-n").value) }); domainDlg([S.nw.n], "new"); }
  /* إنشاء موقع في قائمتي: على دومين المنصة، أو بدومين خاص، أو بطلب دومين جديد؛ ويظهر مباشرة في القائمة وإعداداته */
  function createSite(mode, rq) {
    const kd = ((document.querySelector('input[name="stp-nw-k"]:checked') || {}).value) === "digital" || (S.nw && S.nw.k === "digital") ? "digital" : "physical", n = cleanSub(($("stp-nw-n") || {}).value || (S.nw && S.nw.n)), lab = (($("stp-nw-l") || {}).value || (S.nw && S.nw.l) || "").trim();
    if (!n) return toast("⚠️ اكتب اسم الموقع");
    let url = "", dom;
    if (mode === "platform") {
      if (S.nw && S.nw.s && S.nw.s !== "free" && S.nw.s !== "free?") return toast("⚠️ هذا العنوان غير متاح — اختر اسماً آخر");
      if (!S.nw || !S.nw.s) return toast("⏳ انتظر نتيجة التحقق من العنوان");
      dom = { mode: "platform", value: n, status: "requested", requests: [] }; url = "https://" + n + "." + PLATFORM() + "/admin.html";
    } else if (mode === "own") {
      const own = String(($("stp-nw-ownv") || {}).value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(own)) return toast("⚠️ اكتب اسم دومين صحيحاً مثل example.com");
      dom = { mode: "own", value: own, status: "requested", requests: [] }; url = "https://" + own + "/admin.html";
    } else { dom = { mode: "request", value: "", status: "requested", requests: rq ? [rq] : [] }; url = "https://" + n + "." + PLATFORM() + "/admin.html"; }
    const a = stores(), e = { id: "s" + Date.now().toString(36), name: lab || n, sub: n, url, kind: kd, domain: dom, created: new Date().toISOString(), pending: true };
    if (mode === "platform") {
      e.pending = false; a.push(e); saveStores(a); S.nw = null; toast("⏳ جارٍ إنشاء الموقع وفتح لوحة التحكم…");
      return live(url).then(ok => {
        if (ok) { location.href = url + "#kind=" + kd; return; }
        const b = stores(), x = b.find(z => z.id === e.id); if (x) { x.pending = true; saveStores(b); } S.open = e.id;
        notify("طلب موقع جديد\nاسم الموقع: " + n + (lab ? "\nاسم المتجر: " + lab : "") + "\nنوع المتجر: " + (kd === "digital" ? "رقمي (بلا توصيل)" : "مادي") + "\nالعنوان: " + n + "." + PLATFORM() + "\nمن موقع: " + curName(), "site_create", { new: { name: lab || n, sub: n, url, mode: "platform", kind: kd } }, "طلب موقع جديد: " + n);
        renderAll(); toast("✅ أُضيف الموقع — العنوان قيد التفعيل وسيفتح لوحة التحكم فور جاهزيته");
      });
    }
    a.push(e); saveStores(a); S.open = e.id; S.nw = null;
    notify("طلب موقع جديد\nاسم الموقع: " + n + (lab ? "\nاسم المتجر: " + lab : "") + "\nنوع المتجر: " + (kd === "digital" ? "رقمي (بلا توصيل)" : "مادي") + "\n" + (mode === "platform" ? "العنوان: " + n + "." + PLATFORM() : mode === "own" ? "دومين خاص: " + dom.value : "طلب دومين جديد:\n" + (dom.requests[0] ? dom.requests[0].items.map(i => "• " + i.d + " — " + (ST[i.s] || ["؟"])[0]).join("\n") : "—")) + "\nمن موقع: " + curName(), "site_create", { new: { name: lab || n, sub: n, url, mode: dom.mode, kind: kd, domain: dom.value || undefined }, items: dom.requests[0] ? dom.requests[0].items : undefined }, "طلب موقع جديد: " + n);
    renderAll(); toast(mode === "own" ? "✅ أُضيف الدومين — أدخل إعدادات DNS الموضّحة ثم اضغط «تحقق من الدومين»" : "✅ أُضيف الموقع إلى قائمتك — طلب الدومين وصل إلى الدعم");
  }
  /* الحذف الفعلي مجدول: المنصة تحذف بيانات الموقع بعد 14 يوماً ويمكن الإلغاء قبلها */
  const DEL_DAYS = 14, DAY = 864e5;
  const daysLeft = iso => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / DAY));
  /* ── ربط دومين خاص: إعدادات DNS المطلوبة + تحقق فعلي ── */
  const DNS_IPS = () => (typeof CONFIG !== "undefined" && CONFIG.PLATFORM_DNS && CONFIG.PLATFORM_DNS.a) || ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"];
  const DNS_CN = () => (typeof CONFIG !== "undefined" && CONFIG.PLATFORM_DNS && CONFIG.PLATFORM_DNS.cname) || PLATFORM();
  const isApex = d => { const p = String(d).split("."); return p.length === 2 || (p.length === 3 && p[2].length === 2 && /^(com|co|org|net|gov|edu|ac)$/.test(p[1])); };
  async function doh(name, type) { try { const r = await fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(name) + "&type=" + type, { headers: { accept: "application/dns-json" } }); const j = await r.json(); return { ok: true, ans: (j.Answer || []).filter(x => x.type === (type === "A" ? 1 : 5)).map(x => String(x.data).replace(/\.$/, "")) }; } catch (e) { return { ok: false, ans: [] }; } }
  const domRef = key => { if (key === "cur") return { dm: S.d.domain, save: () => save() }; const a = stores(), s = a.find(x => x.id === key); return s ? { dm: s.domain = s.domain || {}, save: () => { saveStores(a); renderAll(); } } : null; };
  const dnsRows = d => isApex(d)
    ? [["A", "@", DNS_IPS()[0]], ["A", "@", DNS_IPS()[1]], ["A", "@", DNS_IPS()[2]], ["A", "@", DNS_IPS()[3]], ["CNAME", "www", DNS_CN()]]
    : [["CNAME", d.split(".")[0], DNS_CN()]];
  const copyTxt = t => { try { navigator.clipboard.writeText(t); toast("📋 نُسخ"); } catch (e) { } };
  const DS = { ok: ["ok", "✔ صحيح"], part: ["mid", "⚠ ناقص"], bad: ["no", "✖ يشير لجهة أخرى"], none: ["no", "✖ غير موجود"], err: ["mid", "تعذّر الفحص"] };
  function dnsHtml(key, dm) {
    const d = String(dm.value || "").toLowerCase(); if (!d) return "";
    const rows = dnsRows(d), r = dm.dns, bd = k => '<span class="stp-b ' + (DS[k] || DS.err)[0] + '">' + (DS[k] || DS.err)[1] + '</span>';
    return '<div class="stp-dns"><label class="f">إعدادات DNS لربط <b dir="ltr">' + esc(d) + '</b></label><div class="hint">ادخل إلى لوحة مزوّد الدومين (حيث اشتريته) ← إدارة DNS، ثم أضف السجلات التالية واحذف أي سجلات A أو CNAME قديمة لنفس الاسم. إن كان الدومين خلف حماية/وكيل (سحابة برتقالية) فاجعله «DNS فقط».</div>' +
      '<table class="stp-rt" dir="ltr"><tr><td><b>Type</b></td><td><b>Host / Name</b></td><td><b>Value / Target</b></td><td></td></tr>' + rows.map(x => '<tr><td>' + x[0] + '</td><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td><td><button type="button" class="small gray" onclick="AdminStores.copy(\'' + esc(x[2]) + '\')">نسخ</button></td></tr>').join("") + '</table>' +
      '<div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin-top:.5rem"><button type="button" class="small gold" onclick="AdminStores.dnsCheck(\'' + key + '\')">🔍 تحقق من الدومين</button>' +
      (r ? '<span class="stp-b ' + (r.ok ? "ok" : "mid") + '">' + (r.ok ? "✔ الدومين مربوط ويعمل" : r.dnsOk ? "DNS صحيح — بانتظار تفعيل الدومين لدى المنصة" : "لم يكتمل الربط بعد") + '</span> <small>آخر فحص: ' + esc(String(r.at).slice(0, 16).replace("T", " ")) + '</small>' : "") + '</div>' +
      (r ? '<div class="stp-dnsr" style="margin-top:.5rem">' + (isApex(d) ? '<div>الدومين الرئيسي (A): ' + bd(r.a) + (r.found && r.found.length ? ' <small dir="ltr">' + esc(r.found.join(" , ")) + '</small>' : '') + '</div><div>www (CNAME): ' + bd(r.w) + '</div>' : '<div>' + esc(d.split(".")[0]) + ' (CNAME): ' + bd(r.a) + '</div>') + '<div>تشغيل الموقع على الدومين: ' + (r.live ? bd("ok") : '<span class="stp-b mid">لم يعمل بعد</span>') + '</div></div>' : "") +
      '<div class="hint" style="margin-top:.4rem">قد يستغرق انتشار DNS من دقائق إلى 24 ساعة. بعد صحة السجلات تُفعِّل المنصة الدومين لموقعك وتُصدر له شهادة الأمان (https) تلقائياً — يمكنك إبلاغ الدعم بزر «أبلغ الدعم».</div>' +
      (r && r.dnsOk && !r.ok ? '<button type="button" class="small" onclick="AdminStores.dnsTell(\'' + key + '\')">أبلغ الدعم بجاهزية DNS</button>' : '') + '</div>';
  }
  async function dnsCheck(key) {
    const ref = domRef(key); if (!ref) return; const dm = ref.dm, d = String(dm.value || "").toLowerCase(); if (!d) return toast("⚠️ اكتب الدومين أولاً");
    toast("🔍 جارٍ فحص الدومين…");
    const ips = DNS_IPS(), cn = DNS_CN().toLowerCase(), r = { at: new Date().toISOString() };
    const grade = (found, okFn) => !found.length ? "none" : found.every(okFn) ? "ok" : found.some(okFn) ? "part" : "bad";
    if (isApex(d)) {
      const A = await doh(d, "A"), W = await doh("www." + d, "CNAME"), WA = await doh("www." + d, "A");
      r.found = A.ans; r.a = !A.ok ? "err" : grade(A.ans, x => ips.indexOf(x) >= 0);
      r.w = !W.ok ? "err" : W.ans.length ? (W.ans.some(x => x.toLowerCase() === cn || x.toLowerCase() === d) ? "ok" : "bad") : (WA.ans.length && WA.ans.every(x => ips.indexOf(x) >= 0) ? "ok" : WA.ans.length ? "bad" : "none");
      r.dnsOk = r.a === "ok";
    } else {
      const C = await doh(d, "CNAME"), A = await doh(d, "A");
      r.found = C.ans.concat(A.ans); r.a = !C.ok ? "err" : C.ans.length ? (C.ans.some(x => x.toLowerCase() === cn) ? "ok" : "bad") : (A.ans.length && A.ans.every(x => ips.indexOf(x) >= 0) ? "ok" : A.ans.length ? "bad" : "none");
      r.dnsOk = r.a === "ok";
    }
    r.live = r.dnsOk ? await live("https://" + d + "/") : false; r.ok = r.dnsOk && r.live;
    dm.dns = r; if (r.ok) dm.status = "connected"; ref.save(); toast(r.ok ? "✅ الدومين مربوط ويعمل" : r.dnsOk ? "✔ DNS صحيح — بانتظار التفعيل لدى المنصة" : "⚠️ إعدادات DNS لم تكتمل بعد");
  }
  function dnsTell(key) { const ref = domRef(key); if (!ref) return; notify("DNS جاهز لدومين خاص\nالدومين: " + ref.dm.value + "\nالموقع: " + (key === "cur" ? curName() : ((stores().find(x => x.id === key) || {}).name || "")) + "\nمن موقع: " + curName() + "\nنرجو تفعيل الدومين وإصدار شهادة الأمان.", "domain_dns", { domain: ref.dm.value, mode: "own", dns: ref.dm.dns ? { apex: ref.dm.dns.a, www: ref.dm.dns.w, live: ref.dm.dns.live, found: ref.dm.dns.found } : undefined, target_origin: key === "cur" ? location.origin : orig((stores().find(x => x.id === key) || {}).url) }, "DNS جاهز: " + ref.dm.value); }

  /* ── اشتراك الموقع (الخطة وموعد الإغلاق عند عدم الاستعمال) ── */
  function subInner() {
    const st = S.sub; if (!st || !st.known) return "";
    const days = st.days_left, dl = st.deadline ? new Date(st.deadline).toLocaleDateString("ar-DZ", { dateStyle: "medium" }) : "";
    const sm = { active: ["نشط", "ok"], provisioning: ["قيد التجهيز", "mid"], suspended: ["متوقف", "no"], deleting: ["جارٍ الحذف", "no"], requested: ["قيد الإنشاء", "mid"] }[st.status] || [st.status, "mid"];
    return '<h3>اشتراك الموقع</h3><div class="row"><div><label class="f">نوع الاشتراك</label><b>' + esc(st.plan_label || "عام") + '</b></div><div><label class="f">حالة الموقع</label><span class="stp-b ' + sm[1] + '">' + sm[0] + '</span></div>' + (st.sub_ends_at ? '<div><label class="f">ينتهي الاشتراك</label><b>' + esc(new Date(st.sub_ends_at).toLocaleDateString("ar-DZ", { dateStyle: "medium" })) + '</b></div>' : '') + '</div>' +
      (st.status === "suspended" ? '<div class="hint" style="margin-top:.5rem;color:#fca5a5">موقعك متوقف' + ({ inactive: " لعدم استعماله خلال المدة المحددة", expired: " لانتهاء الاشتراك" }[st.closed_reason] || "") + '. تواصل مع الدعم من «طلبات الدعم» أدناه لإعادة تفعيله.</div>' : dl && days != null ? '<div class="hint" style="margin-top:.5rem">في الفترة التجريبية يُغلق الموقع تلقائياً إن لم يُستعمل قبل <b>' + esc(dl) + '</b> (بعد ' + days + ' يوماً)، وتتجدّد المهلة كلما دخلت إلى لوحة التحكم. تصلك تنبيهات مسبقة بالبريد وواتساب.</div>' : '');
  }
  const subCard = () => window.SaasClient && window.SaasClient.on() ? '<div class="card" id="stp-sub"' + (subInner() ? '' : ' hidden') + '>' + subInner() + '</div>' : '';
  async function subLoad() { const SC = window.SaasClient; if (!SC || !SC.on()) return; const r = await SC.status(); if (r) S.sub = r; const e = $("stp-sub"); if (e) { e.innerHTML = subInner(); e.hidden = !e.innerHTML; } }
  /* ── طلبات الدعم (تصل إلى فريق المنصة مباشرة ويصلك ردّه هنا) ── */
  const SUPK = { site_create: "طلب موقع جديد", site_delete: "طلب حذف موقع", site_delete_cancel: "إلغاء حذف", domain_request: "طلب دومين", domain_link: "ربط دومين", domain_dns: "تفعيل دومين", support: "دعم فني", billing: "الاشتراك", other: "أخرى" };
  const SUPS = { new: ["تم الاستلام", "mid"], open: ["قيد المعالجة", "mid"], waiting: ["بانتظار ردّك", "no"], resolved: ["تم الحل", "ok"], rejected: ["مرفوض", "no"] };
  const adm = t => (t.messages || []).filter(m => m.author === "admin").length;
  const when = iso => { try { return new Date(iso).toLocaleString("ar-DZ", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return ""; } };
  function supInner() {
    const SC = window.SaasClient, L = S.sup === undefined ? null : S.sup, un = L ? SC.unseen(L).length : 0;
    let h = '<h3>طلبات الدعم' + (un ? ' <span class="stp-b no">' + un + ' رد جديد</span>' : '') + '</h3><div class="hint">كل طلباتك (إنشاء موقع، حذف، دومين…) تصل إلى فريق المنصة هنا، ويصلك الرد في هذه الصفحة مع إشعار. يمكنك أيضاً كتابة طلب دعم جديد.</div>' +
      '<div class="stp-nwo"><label class="f">موضوع الطلب</label><input id="stp-sup-s" maxlength="150" placeholder="مثال: لا أستطيع تعديل منتج"><label class="f">التفاصيل</label><textarea id="stp-sup-b" rows="3" placeholder="اشرح ما تحتاجه"></textarea><div style="margin-top:.4rem"><button class="small" type="button" onclick="AdminStores.supNew()">إرسال إلى الدعم</button> <button class="small gray" type="button" onclick="AdminStores.supLoad(true)">تحديث</button></div></div>';
    if (L === null) return h + '<div class="hint" style="margin-top:.5rem">جارٍ تحميل طلباتك…</div>';
    if (L === false) return h + '<div class="hint" style="margin-top:.5rem">تعذّر تحميل حالة الطلبات الآن.</div>';
    if (!L.length) return h + '<div class="hint" style="margin-top:.5rem">لا طلبات سابقة.</div>';
    return h + '<div style="margin-top:.6rem">' + L.map(t => { const st = SUPS[t.status] || ["؟", "mid"], op = S.supOpen === t.id, nu = SC.unseen([t]).length;
      return '<div class="stp-rq" style="display:block"><div style="display:flex;gap:.6rem;justify-content:space-between;align-items:center;flex-wrap:wrap;cursor:pointer" onclick="AdminStores.supTog(\'' + esc(t.id) + '\')"><div><b>#' + t.num + ' ' + esc(t.subject) + '</b> <span class="stp-b ' + st[1] + '">' + st[0] + '</span>' + (nu ? ' <span class="stp-b no">رد جديد</span>' : '') + '<br><small>' + esc(SUPK[t.kind] || t.kind) + ' · ' + esc(when(t.created_at)) + '</small></div><span class="stp-car" style="display:grid">' + CAR + '</span></div>' +
        (op ? '<div style="margin-top:.6rem;display:grid;gap:6px">' + (t.messages || []).map(m => '<div style="padding:.45rem .7rem;border-radius:12px;border:1px solid rgba(128,140,150,.35);white-space:pre-wrap;' + (m.author === "admin" ? 'background:rgba(170,220,10,.12);margin-inline-start:2rem' : m.author === "system" ? 'opacity:.7;font-size:.8rem' : 'margin-inline-end:2rem') + '">' + esc(m.body) + '<small style="display:block;opacity:.7">' + (m.author === "admin" ? "فريق الدعم" : m.author === "system" ? "النظام" : "أنت") + ' · ' + esc(when(m.at)) + '</small></div>').join("") + '<textarea id="stp-sup-r" rows="2" placeholder="اكتب رداً…"></textarea><div><button class="small" type="button" onclick="AdminStores.supReply(\'' + esc(t.id) + '\')">إرسال الرد</button></div></div>' : '') + '</div>'; }).join("") + '</div>';
  }
  const backupCard = () => '<div class="card" id="stp-bk"><h3>💾 نسخة احتياطية</h3><div class="hint">نزّل ملفاً بطلباتك ومنتجاتك وتكاليفك وإعداداتك (بلا أي مفاتيح أو رموز). احتفظ به في مكان آمن لأنه يحوي بيانات زبائنك، وكرّر ذلك أسبوعياً.</div><div class="action-bar"><button type="button" class="small green" onclick="Admin.backupNow()">⬇️ تنزيل نسخة احتياطية الآن</button></div></div>';
  const supCard = () => window.SaasClient && window.SaasClient.on() ? '<div class="card" id="stp-sup">' + supInner() + '</div>' : '';
  function supDraw() { const e = $("stp-sup"); if (!e) return; if (document.activeElement && e.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.value) return; e.innerHTML = supInner(); }
  async function supLoad(manual) {
    const SC = window.SaasClient; if (!SC || !SC.on()) return; if (manual) { S.sup = null; supDraw(); }
    const r = await SC.list(); S.sup = r === null ? (S.sup || false) : r; if (S.supOpen && Array.isArray(S.sup)) SC.markSeen(S.sup.filter(t => t.id === S.supOpen)); supDraw();
  }
  function supTog(id) { S.supOpen = S.supOpen === id ? "" : id; if (S.supOpen && Array.isArray(S.sup)) window.SaasClient.markSeen(S.sup.filter(t => t.id === id)); const e = $("stp-sup"); if (e) e.innerHTML = supInner(); }
  async function supNew() {
    const sj = ($("stp-sup-s") || {}).value.trim(), bd = ($("stp-sup-b") || {}).value.trim(); if (!sj) return toast("⚠️ اكتب موضوع الطلب");
    await notify(sj + (bd ? "\n\n" + bd : ""), "support", {}, sj);
  }
  async function supReply(id) {
    const e = $("stp-sup-r"), b = e && e.value.trim(); if (!b) return toast("⚠️ اكتب الرد أولاً");
    const r = await window.SaasClient.reply(id, b); if (!r.ok) return toast("⚠️ تعذّر إرسال الرد"); e.value = ""; toast("✅ وصل ردّك إلى فريق الدعم"); supLoad();
  }
  function supWatch() {
    const SC = window.SaasClient; if (!SC || !SC.on()) return; const v = (document.querySelector('meta[name="admin-version"]') || {}).content || ""; SC.ping(v); S.tn = S.tn || {};
    SC.watch((u, all) => { u.forEach(t => { const k = t.id + "|" + adm(t); if (!S.tn[k]) { S.tn[k] = 1; toast("💬 ردّ فريق الدعم على طلبك #" + t.num); } }); S.sup = all; supDraw(); });
  }

  /* ── حذف مجدول بعد 14 يوماً (قابل للإلغاء) ── */
  function delSite(id) {
    const cur = id === "cur", a = stores(), s = cur ? null : a.find(x => x.id === id), nm = cur ? curName() : (s && s.name); if (!cur && !s) return;
    const dl = cur ? S.d.deletion : s.del;
    if (dl && dl.at) {
      if (!confirm("إلغاء حذف «" + nm + "»؟ سيبقى الموقع وبياناته كما هي.")) return;
      if (cur) { S.d.deletion = null; collect(); save(); } else { delete s.del; saveStores(a); renderAll(); }
      notify("إلغاء طلب حذف الموقع: " + nm, "site_delete_cancel", { target_name: nm, target_origin: cur ? location.origin : orig(s.url) }, "إلغاء حذف الموقع: " + nm); toast("✅ أُلغي طلب الحذف"); return;
    }
    if (!confirm("حذف «" + nm + "»؟\n\nتنبيه: سيتم حذف جميع بيانات هذا الموقع من المنصة نهائياً (المنتجات، الطلبات، الصفحات، الإعدادات…) بعد " + DEL_DAYS + " يوماً من الآن.\nيمكنك إلغاء الحذف في أي وقت قبل انتهاء هذه المدة من الزر نفسه.\n\nهل تريد المتابعة؟")) return;
    const now = new Date(), obj = { req: now.toISOString(), at: new Date(now.getTime() + DEL_DAYS * DAY).toISOString() };
    if (cur) { collect(); S.d.deletion = obj; save(); } else { s.del = obj; saveStores(a); renderAll(); }
    notify("طلب حذف الموقع: " + nm + "\nيُحذف نهائياً بتاريخ: " + obj.at.slice(0, 10), "site_delete", { target_name: nm, target_origin: cur ? location.origin : orig(s.url), at: obj.at }, "طلب حذف الموقع: " + nm); toast("🗑️ جُدول حذف الموقع بعد " + DEL_DAYS + " يوماً — يمكنك الإلغاء قبلها");
  }
  /* حذف نهائي فوري لموقع في قائمتك كان في مرحلة الحذف المجدول: يُشطب من القائمة الآن ويصل الدعم طلب حذف بياناته دون انتظار المدة؛ لا رجعة فيه ويُطلب كتابة اسمه للتأكيد */
  function purgeSite(id) {
    const a = stores(), s = a.find(x => x.id === id); if (!s || id === "cur") return; const nm = s.name || "";
    const T = x => (typeof AdminI18n !== "undefined" && AdminI18n.t ? AdminI18n.t(x) : x);
    const t = prompt(T("حذف نهائي للموقع") + " «" + nm + "»\n\n" + T("سيُشطب من قائمتك الآن ويُطلب من المنصة حذف جميع بياناته (المنتجات، الطلبات، الصفحات، الإعدادات…) ولا يمكن التراجع.") + "\n\n" + T("للتأكيد اكتب اسم الموقع كما هو:") + " " + nm);
    if (t === null) return; if (String(t).trim().toLowerCase() !== nm.trim().toLowerCase()) { toast(T("⚠️ الاسم غير مطابق — لم يُحذف شيء")); return; }
    saveStores(a.filter(x => x.id !== id)); if (S.open === id) S.open = "";
    notify("طلب حذف نهائي فوري للموقع: " + nm + "\nبلا انتظار مدة الحذف المجدول.", "site_delete", { target_name: nm, target_origin: orig(s.url), now: true, permanent: true }, "حذف نهائي فوري للموقع: " + nm);
    renderAll(); toast(T("🗑️ حُذف الموقع نهائياً من قائمتك وطُلب حذف بياناته") + ": " + nm);
  }
  const delBtn = (id, dl) => dl && dl.at
    ? '<div class="stp-delb"><button class="small warn stp-deling" type="button" onclick="AdminStores.delSite(\'' + id + '\')" title="اضغط لإلغاء الحذف">جارٍ الحذف <span class="stp-cnt">' + (daysLeft(dl.at) > 0 ? daysLeft(dl.at) + ' يوم' : 'اليوم') + '</span> · إلغاء</button>' + (id !== "cur" ? '<button class="small gray stp-purge" type="button" onclick="AdminStores.purgeSite(\'' + id + '\')" title="حذف الموقع وبياناته الآن دون انتظار المدة">حذف نهائي</button>' : '') + '</div>'
    : '<button class="small warn" type="button" onclick="AdminStores.delSite(\'' + id + '\')">حذف</button>';

  /* ── البحث عن توفّر الدومين (استعلام حقيقي لدى سجلّ كل امتداد) ── */
  let RB = null;
  const rdapBase = async tld => {
    if (!RB) RB = fetch("https://data.iana.org/rdap/dns.json").then(r => r.json()).then(j => { const m = {}; (j.services || []).forEach(sv => sv[0].forEach(t => { m[t] = sv[1][0]; })); return m; }).catch(e => { RB = null; throw e; });
    return (await RB)[tld] || null;
  };
  async function checkDomain(name, tld) {
    try {
      const base = await rdapBase(tld); if (!base) return "manual";
      const r = await fetch(base.replace(/\/?$/, "/") + "domain/" + name + "." + tld, { headers: { Accept: "application/rdap+json" } });
      return r.status === 404 ? "free" : r.status === 200 ? "taken" : "unknown";
    } catch (e) { return "unknown"; }
  }
  const clean = v => String(v || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "");
  const ST = { free: ["متوفر", "ok"], taken: ["غير متوفر", "no"], manual: ["يتحقق منه الدعم", "mid"], unknown: ["تعذّر التحقق الآن", "mid"] };
  function modal(html) {
    let m = $("stp-mod"); if (!m) { m = document.createElement("div"); m.id = "stp-mod"; m.className = "stp-modbg"; m.onclick = e => { if (e.target === m) closeModal(); }; document.body.appendChild(m); }
    m.innerHTML = '<div class="stp-mod">' + html + '</div>'; m.style.display = "flex";
  }
  const closeModal = () => { const m = $("stp-mod"); if (m) m.style.display = "none"; };
  function domainDlg(prefill, ctx) {
    S.dctx = ctx === "new" ? "new" : "cur"; const pf = Array.isArray(prefill) ? prefill : [];
    modal('<div class="stp-mh"><h3>طلب دومين جديد</h3><button type="button" class="small gray" onclick="AdminStores.closeDlg()">إغلاق</button></div>' +
      '<div class="hint">اكتب حتى ثلاثة أسماء (حروف لاتينية وأرقام وشرطة) واختر الامتدادات، ثم ابحث عن التوفّر. اختر ما تريده وأرسل الطلب.</div>' +
      '<div class="stp-nm">' + [0, 1, 2].map(i => '<input id="stp-dn' + i + '" dir="ltr" placeholder="الاسم ' + (i + 1) + (i ? " (اختياري)" : "") + '" value="' + esc(pf[i] || "") + '">').join("") + '</div>' +
      '<label class="f" style="margin-top:.5rem">الامتدادات</label><div class="stp-tl">' + TLDS.map((t, i) => '<label class="stp-tc"><input type="checkbox" class="stp-tld" value="' + t + '"' + (i < 3 ? " checked" : "") + '><span dir="ltr">.' + t + '</span></label>').join("") + '</div>' +
      '<div style="margin:.7rem 0"><button class="small" type="button" id="stp-srch" onclick="AdminStores.search()">🔍 ابحث عن التوفّر</button></div><div id="stp-res"></div>');
  }
  async function search() {
    const names = [0, 1, 2].map(i => clean(($("stp-dn" + i) || {}).value)).filter(Boolean), tlds = [...document.querySelectorAll(".stp-tld:checked")].map(x => x.value), res = $("stp-res");
    if (!names.length) return (res.innerHTML = '<div class="hint">اكتب اسماً واحداً على الأقل بحروف لاتينية.</div>');
    if (!tlds.length) return (res.innerHTML = '<div class="hint">اختر امتداداً واحداً على الأقل.</div>');
    const jobs = []; names.forEach(n => tlds.forEach(t => jobs.push({ n, t, s: "…" }))); S.jobs = jobs;
    const draw = () => { res.innerHTML = '<table class="stp-rt"><tbody>' + jobs.map((j, i) => { const st = ST[j.s] || ["جارٍ البحث…", "mid"]; return '<tr><td dir="ltr"><b>' + esc(j.n + "." + j.t) + '</b></td><td><span class="stp-b ' + st[1] + '">' + st[0] + '</span></td><td>' + (j.s === "free" || j.s === "manual" || j.s === "unknown" ? '<label class="stp-tc"><input type="checkbox" class="stp-pick" value="' + i + '"' + (j.s === "free" ? " checked" : "") + '> اختيار</label>' : "") + '</td></tr>'; }).join("") + '</tbody></table><div style="margin-top:.7rem"><button class="small gold" type="button" onclick="AdminStores.sendDomain()">إرسال الطلب</button></div>'; };
    draw(); const bt = $("stp-srch"); if (bt) bt.disabled = true;
    let k = 0; await Promise.all(Array.from({ length: 5 }, async () => { while (k < jobs.length) { const j = jobs[k++]; j.s = await checkDomain(j.n, j.t); if ($("stp-res")) { const keep = [...document.querySelectorAll(".stp-pick:checked")].map(x => x.value); draw(); keep.forEach(v => { const c = document.querySelector('.stp-pick[value="' + v + '"]'); if (c) c.checked = true; }); } } }));
    if (bt) bt.disabled = false; draw();
  }
  function sendDomain() {
    const picks = [...document.querySelectorAll(".stp-pick:checked")].map(x => S.jobs[+x.value]).filter(Boolean);
    if (!picks.length) return toast("⚠️ اختر اسماً من النتائج أولاً");
    const rq = { id: "d" + Date.now().toString(36), at: new Date().toISOString(), items: picks.map(j => ({ d: j.n + "." + j.t, s: j.s })), status: picks.some(j => j.s === "free") ? "available" : "pending" };
    if (S.dctx === "new") { closeModal(); return createSite("request", rq); }
    collect();
    S.d.domain.requests.unshift(rq); S.d.domain.status = "requested"; S.d.domain.at = rq.at;
    notify("طلب تسجيل دومين جديد\nالموقع: " + curName() + "\n" + rq.items.map(i => "• " + i.d + " — " + (ST[i.s] || ["؟"])[0]).join("\n"), "domain_request", { items: rq.items, target_origin: location.origin }, "طلب تسجيل دومين جديد");
    closeModal(); S.open = "cur"; save();
  }
  async function recheck(id) {
    const rq = S.d.domain.requests.find(x => x.id === id); if (!rq) return; toast("⏳ جارٍ التحقق من التوفّر…");
    for (const it of rq.items) { const m = /^([^.]+)\.(.+)$/.exec(it.d); if (m) it.s = await checkDomain(m[1], m[2]); }
    rq.status = rq.items.some(i => i.s === "free") ? "available" : rq.items.every(i => i.s === "taken") ? "taken" : "pending"; collect(); save();
  }
  function rmReq(id) { S.d.domain.requests = S.d.domain.requests.filter(x => x.id !== id); collect(); save(); }
  function reqHtml(rq) {
    const msg = rq.status === "available" ? '<span class="stp-b ok">✔ الاسم متوفر — سنكمل إجراءات إنشاء الدومين ونُعلمك</span>' : rq.status === "taken" ? '<span class="stp-b no">✖ هذا الاسم غير متوفر، يرجى اختيار اسم آخر</span>' : '<span class="stp-b mid">قيد الدراسة لدى الدعم</span>';
    return '<div class="stp-rq"><div>' + rq.items.map(i => '<b dir="ltr" class="stp-dn">' + esc(i.d) + '</b> <span class="stp-b ' + (ST[i.s] || ["", "mid"])[1] + '">' + (ST[i.s] || ["؟"])[0] + '</span>').join("<br>") + '<br>' + msg + '</div><div><small>' + esc(String(rq.at).slice(0, 10)) + '</small> ' + (rq.status === "taken" ? '<button class="small" type="button" onclick="AdminStores.domainDlg()">اختيار اسم آخر</button>' : '<button class="small gray" type="button" onclick="AdminStores.recheck(\'' + rq.id + '\')">إعادة التحقق</button>') + '<button class="small warn" type="button" onclick="AdminStores.rmReq(\'' + rq.id + '\')">✕</button></div></div>';
  }

  /* ── الواجهة ── */
  function tzNow(tz) { try { return new Intl.DateTimeFormat("ar-DZ", { timeZone: tz, dateStyle: "full", timeStyle: "medium" }).format(new Date()); } catch (e) { return ""; } }
  function tick() { const e = $("stp-clock"), t = $("stp-tz"); if (e && t) e.textContent = tzNow(t.value); }
  function sel(id, opts, cur) { return '<select id="' + id + '">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? " selected" : "") + '>' + esc(o[1]) + '</option>').join("") + '</select>'; }
  const CSS = '<style>.stp-savebar{position:sticky;bottom:10px;z-index:6;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;padding:.6rem .8rem;border-radius:16px;background:rgba(10,18,15,.97);border:1px solid rgba(226,254,23,.35);box-shadow:0 8px 28px rgba(0,0,0,.4)}html.white .stp-savebar{background:rgba(255,255,255,.98);border-color:rgba(0,0,0,.18)}.stp-dirty{font-size:.78rem;font-weight:800;color:#f5b04a}.stp{display:grid;gap:14px}.stp h3{margin:0 0 .3rem}.stp .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:.7rem}.stp label.f{display:block;font-size:.8rem;font-weight:800;margin-bottom:.15rem}.stp input,.stp select,.stp textarea{margin-bottom:.3rem}.stp-r{display:flex;gap:.5rem;align-items:center;margin:.5rem 0 .2rem;cursor:pointer}.stp-r input{width:auto;margin:0}.stp-dv{padding:.4rem 1.6rem}' +
    '.stp-site{border:1px solid rgba(128,140,150,.35);border-radius:14px;margin:.5rem 0;overflow:clip}.stp-sh{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;justify-content:space-between;padding:.7rem .9rem}.stp-sn{display:flex;gap:.7rem;align-items:center;min-width:0}.stp-sn small{opacity:.7}.stp-car{flex:none;width:34px;height:34px;border-radius:10px;border:1px solid rgba(128,140,150,.45);background:rgba(128,140,150,.12);color:inherit;display:grid;place-items:center;cursor:pointer;padding:0}.stp-car svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s}.stp-site.on .stp-car svg{transform:rotate(180deg)}.stp-sb{padding:.2rem .9rem 1rem;border-top:1px solid rgba(128,140,150,.25);display:grid;gap:12px}.stp-sb[hidden]{display:none}' +
    '.stp-deling .stp-cnt{display:inline-block;margin:0 .25rem;padding:0 .45rem;border-radius:999px;background:rgba(255,255,255,.22);font-size:.72rem}.stp-badge{font-size:.7rem;font-weight:800;padding:.1rem .55rem;border-radius:999px;background:rgba(226,254,23,.18);color:var(--g-mint,#16a34a)}.stp-st{font-size:.78rem;font-weight:800}' +
    '.stp-b{display:inline-block;font-size:.75rem;font-weight:800;padding:.1rem .6rem;border-radius:999px;border:1px solid rgba(128,140,150,.4)}.stp-b.ok{background:rgba(170,220,10,.18);border-color:rgba(170,220,10,.6);color:#22c55e}.stp-b.no{background:rgba(239,68,68,.16);border-color:rgba(239,68,68,.6);color:#ef4444}.stp-b.mid{background:rgba(245,158,11,.16);border-color:rgba(245,158,11,.6);color:#f59e0b}' +
    '.stp-rq{display:flex;gap:.8rem;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:.6rem .8rem;border:1px solid rgba(128,140,150,.35);border-radius:12px;margin:.4rem 0}.stp-dn{margin-inline-end:.3rem}' +
    '.stp-delb{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center}.stp-purge{border:1px solid rgba(220,38,38,.6)!important;color:#dc2626!important;background:transparent!important}.stp-nwa{margin-top:.5rem}.stp-nwd{display:inline-block;padding:.45rem .8rem;border-radius:10px;border:1px dashed rgba(128,140,150,.5);font-size:1.05rem}.stp-nwr{margin-top:.4rem;min-height:1.6rem}.stp-nwb{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem}.stp-nwo{margin-top:.7rem;padding:.7rem;border:1px solid rgba(128,140,150,.35);border-radius:12px}.stp-chip{cursor:pointer;margin-inline-end:.4rem}.stp-modbg{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.72);backdrop-filter:blur(4px);display:none;align-items:center;justify-content:center;padding:14px}.stp-mod{width:min(720px,100%);max-height:92vh;overflow:auto;border-radius:18px;padding:1.2rem;background:rgba(9,24,18,.985);color:#e8f5ee;border:1px solid rgba(255,255,255,.18);box-shadow:0 24px 70px rgba(0,0,0,.6)}html.white .stp-mod{background:#fff;color:#0f172a;border-color:#d2d9e3}.stp-mh{display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:.4rem}.stp-mh h3{margin:0}.stp-nm{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.5rem;margin-top:.6rem}.stp-tl{display:flex;flex-wrap:wrap;gap:.4rem}.stp-tc{display:inline-flex;gap:.35rem;align-items:center;padding:.25rem .65rem;border:1px solid rgba(128,140,150,.4);border-radius:999px;cursor:pointer;font-weight:700;font-size:.85rem}.stp-tc input{width:auto;margin:0}.stp-rt{width:100%;border-collapse:collapse}.stp-rt td{padding:.4rem .5rem;border-bottom:1px solid rgba(128,140,150,.25)}</style>';
  const acctIcon = id => { try { return window.SocialIcons ? '<span style="display:inline-flex;vertical-align:middle;margin-inline-end:.35rem">' + SocialIcons.icon(id, { size: 15, style: "brand", shape: "round" }) + '</span>' : ""; } catch (e) { return ""; } };
  /* ── شعار الموقع (هوية الموقع): يُحفظ في theme.json (theme.logo = {url,width,height}) فيظهر في رأس المتجر وفي شريط اللوحة؛ الصورة تُحوَّل تلقائياً إلى WebP وتُصغَّر إن زادت عن 1000px ── */
  const LG = { nat: null };
  const lgCur = () => { const A = typeof Admin !== "undefined" ? Admin : null; return (A && A.theme && A.theme.logo) || {}; };
  const lgPx = v => { const n = parseInt(String(v == null ? "" : v).replace(/[^\d]/g, ""), 10); return n > 0 ? n : 0; };
  function logoSizes() {
    const l = lgCur();
    return '<div class="stp-lg" id="stp-lg">' +
      '<div class="hint">الأفضل: عرض 600px وارتفاع 150–200px، بخلفية شفافة. يُحوَّل تلقائياً إلى WebP ويُصغَّر إن زاد عن 1000px. يظهر في رأس المتجر وفي شريط لوحة التحكم، وإن لم تضفه يظهر اسم المتجر.</div>' +
      '<div class="row"><div><label class="f">ارتفاع الشعار (px)</label><input id="stp-lg-h" type="number" min="20" max="140" dir="ltr" value="' + (lgPx(l.height) || 46) + '" oninput="AdminStores.logoSize()"></div><div><label class="f">عرض الشعار (px)</label><input id="stp-lg-w" type="number" min="40" max="400" dir="ltr" value="' + (lgPx(l.width) || 150) + '" oninput="AdminStores.logoSize()"></div></div>' +
      '<div style="margin-top:.4rem"><button class="small gray" type="button" onclick="AdminStores.logoFit()">ضبط العرض حسب نسبة الصورة</button></div><div class="hint" id="stp-lg-info"></div></div>';
  }
  function logoPaint() {
    const pv = $("stp-lg-prev"); if (!pv) return; const l = lgCur(), w = lgPx($("stp-lg-w") && $("stp-lg-w").value) || lgPx(l.width) || 150, h = lgPx($("stp-lg-h") && $("stp-lg-h").value) || lgPx(l.height) || 46;
    { const old = pv.querySelector("img,.mys-ph"); if (old) old.remove(); pv.insertAdjacentHTML("afterbegin", logoInner()); }
    const inf = $("stp-lg-info"); if (!inf) return; const n = LG.nat;
    if (!l.url || !n) { inf.innerHTML = ""; return; } const r = n[0] / n[1];
    inf.innerHTML = '<span>الصورة</span> <b dir="ltr">' + n[0] + '×' + n[1] + '</b> · <span>النسبة</span> <b dir="ltr">' + r.toFixed(1) + ':1</b> ' + (r > 5 ? '<span class="stp-b mid">عريض جداً: قلّل العرض أو زد الارتفاع</span>' : r < 1.2 ? '<span class="stp-b mid">مربّع تقريباً: قد يبدو صغيراً في الرأس</span>' : '<span class="stp-b ok">النسبة مناسبة</span>');
  }
  function logoMark() { S.dirty = true; S.lgDirty = true; const dd = $("stp-dirty"); if (dd) dd.hidden = false; }
  function logoSize() {
    const A = Admin; A.theme = A.theme || {}; const w = lgPx($("stp-lg-w").value), h = lgPx($("stp-lg-h").value);
    A.theme.logo = Object.assign({}, A.theme.logo, { width: (Math.max(40, Math.min(400, w || 150))) + "px", height: (Math.max(20, Math.min(140, h || 46))) + "px" });
    logoMark(); logoPaint(); try { A.renderTheme(); } catch (e) { }
  }
  function logoFit() { const n = LG.nat; if (!n) return toast("⚠️ ارفع الشعار أولاً"); const h = lgPx($("stp-lg-h").value) || 46; $("stp-lg-w").value = Math.max(40, Math.min(400, Math.round(h * n[0] / n[1]))); logoSize(); }
  /* قصّ الهوامش الفارغة (شفافة/بيضاء) قبل رفع الشعار: صورة مربّعة بهوامش كبيرة كانت تُظهر الشعار صغيراً في الرأس */
  async function trimFile(f) {
    try {
      const bm = await createImageBitmap(f), W = bm.width, H = bm.height; if (W * H > 16e6) return f; const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(bm, 0, 0); const d = cx.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] > 24 && (d[i] < 238 || d[i + 1] < 238 || d[i + 2] < 238)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 < 0) return f; const pad = Math.round(Math.max(x1 - x0, y1 - y0) * .03); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad); const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w * h > W * H * .85) return f;
      const o = document.createElement("canvas"); o.width = w; o.height = h; o.getContext("2d").drawImage(cv, x0, y0, w, h, 0, 0, w, h); const blob = await new Promise(r => o.toBlob(r, "image/png")); return blob ? new File([blob], String(f.name || "logo").replace(/\.\w+$/, "") + ".png", { type: "image/png" }) : f;
    } catch (e) { return f; }
  }
  async function logoFile(inp) {
    const f0 = inp.files && inp.files[0]; if (!f0) return; const A = Admin; let f = f0;
    try {
      const cfg = typeof GH !== "undefined" && GH.cfg(); if (!cfg || !cfg.token) { toast("⚠️ اربط النشر أولاً"); try { A.openGhSettings(); } catch (e) { } inp.value = ""; return; }
      toast("⏳ جارِ رفع الشعار وتحويله إلى WebP…"); f = await trimFile(f0);
      const nat = await new Promise(res => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { res([im.naturalWidth, im.naturalHeight]); URL.revokeObjectURL(u); }; im.onerror = () => { res(null); URL.revokeObjectURL(u); }; im.src = u; });
      const path = await A.uploadImageFile(f, "assets/img/logo", "logo-", { max: 1000, q: .92, noVariants: true }); LOCALIMG[path] = URL.createObjectURL(f);
      LG.nat = nat; const h = lgPx(($("stp-lg-h") || {}).value) || 46, w = nat ? Math.max(40, Math.min(400, Math.round(h * nat[0] / nat[1]))) : (lgPx(($("stp-lg-w") || {}).value) || 150);
      A.theme = A.theme || {}; A.theme.logo = Object.assign({}, A.theme.logo, { url: path, width: w + "px", height: h + "px" });
      if ($("stp-lg-w")) $("stp-lg-w").value = w; logoMark(); logoPaint(); try { A.renderTheme(); } catch (e) { }
      toast("✅ رُفع الشعار وحُوِّل إلى WebP — اضغط «حفظ إعدادات الموقع» لنشره");
    } catch (e) { console.error(e); toast("❌ " + (e.message || e)); }
    inp.value = "";
  }
  function logoClear() { const A = Admin; A.theme = A.theme || {}; delete A.theme.logo; LG.nat = null; logoMark(); logoPaint(); try { A.renderTheme(); } catch (e) { } toast("تمت إزالة الشعار — اضغط «حفظ إعدادات الموقع» لتفعيل ذلك"); }
  /* نشر الشعار في theme.json دون المساس ببقية المظهر (الخطوط والألوان) */
  async function logoPublish() {
    if (!S.lgDirty) return; const A = Admin;
    try { await A.themeUpdate(A.theme || {}, "شعار الموقع"); S.lgDirty = false; toast("✅ نُشر شعار الموقع"); }
    catch (e) { toast("⚠️ تعذّر نشر الشعار: " + (e.message || "")); }
  }
  /* ═══════════ مواقعي (v1.89.1588): رأس موحّد + بطاقة الموقع الحالي + أربعة تبويبات (الهوية، الدومين، SEO، المتقدمة)؛ محتوى واحد للتبويب النشط ═══════════ */
  const MY = { tab: (() => { try { const v = localStorage.getItem("alyssum_mys_tab"); return v === "dom" ? "dom" : "id"; } catch (e) { return "id"; } })(), list: false, add: false, ogDef: undefined, dev: "m", prev: true };
  const ic = (d, n) => '<svg viewBox="0 0 24 24" width="' + (n || 20) + '" height="' + (n || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>',
    store: '<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9"/><path d="M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3"/><path d="M9 20v-5h6v5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', plus: '<path d="M12 5v14M5 12h14"/>', chev: '<path d="M6 9l6 6 6-6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>', trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/>', link: '<path d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1"/><path d="M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/>',
    layers: '<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    refresh: '<path d="M21 12a9 9 0 01-15.5 6.3L3 16M3 12a9 9 0 0115.5-6.3L21 8M21 3v5h-5M3 21v-5h5"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>', phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    desk: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>', speed: '<path d="M12 14l4-5"/><path d="M3.3 17a9 9 0 1117.4 0"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/>'
  };
  const REL0 = () => (typeof REL !== "undefined" ? REL : "");
  /* صورة رُفعت للتوّ تكون في المستودع لكنها لا تُخدَّم من الموقع قبل اكتمال النشر (دقيقة تقريباً): نعرض نسخة محلية فوراً، وإن فشل التحميل نعرض «ستظهر بعد النشر» بدل أيقونة مكسورة */
  const LOCALIMG = {}, imgSrc = p => LOCALIMG[p] || (/^(https?:|data:|blob:)/.test(p) ? p : REL0() + p);
  const imgTag = p => '<img alt="" src="' + esc(imgSrc(p)) + '" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'mys-ph\',textContent:\'ستظهر بعد النشر\'}))">';
  const siteHost = () => { const dm = S.d.domain || {}; return String((dm.mode === "request" ? "" : dm.value) || SITE().domain || location.hostname).replace(/^https?:\/\//, "").replace(/\/.*$/, ""); };
  const mySites = () => 1 + stores().length;
  const tabBtn = (id, label, icon) => '<button type="button" class="mys-tab' + (MY.tab === id ? " on" : "") + '" data-mt="' + id + '" onclick="AdminStores.tab(\'' + id + '\')" aria-pressed="' + (MY.tab === id) + '">' + ic(IC[icon], 18) + '<span>' + label + '</span></button>';
  const secHead = (icon, t, sub, extra) => '<div class="mys-hd"><span class="mys-ic">' + ic(IC[icon], 24) + '</span><div class="mys-ht"><b>' + t + '</b><small>' + sub + '</small></div>' + (extra || "") + '</div>';
  const swt = (id, on, attrs) => '<label class="dlv-sw mys-sw"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + (attrs || "") + '><i></i></label>';
  const saveRow = lab => '<div class="mys-save"><button type="button" class="small mys-savebtn" onclick="AdminStores.save()">' + ic(IC.ok, 20) + '<span>' + lab + '</span></button></div>';
  /* ── حالات الدومين الفعلية: لا «مفعّل» لمجرد كتابة الدومين ── */
  function domState() {
    const dm = S.d.domain || {}, v = String(dm.value || "").toLowerCase(), r = dm.dns || null, here0 = location.hostname.toLowerCase(), cur = siteHost().toLowerCase(), onIt = !!cur && (cur === here0 || cur === "www." + here0 || here0 === "www." + cur);
    const link = (onIt || dm.status === "connected" || (r && r.ok)) ? "ok" : (dm.status === "requested" || (v && dm.mode !== "request")) ? "wait" : "none";
    /* الدومين الذي تُخدَّم منه هذه الصفحة الآن دليل فعلي على ربطه وعمل DNS وSSL (وإلا فحالة آخر فحص) */
    const dns = onIt ? "ok" : dm.mode === "platform" ? (link === "ok" ? "ok" : "unk") : r ? (r.dnsOk ? "ok" : "bad") : "unk";
    const ssl = onIt ? (location.protocol === "https:" ? "ok" : "bad") : r ? (r.live ? "ok" : r.dnsOk ? "wait" : "bad") : "unk";
    return { link, dns, ssl, v, onIt, r };
  }
  const STL = { ok: ["ok", "مفعّل"], wait: ["mid", "بانتظار التفعيل"], bad: ["no", "غير مكتمل"], unk: ["unk", "لم يُفحص"], none: ["unk", "غير مربوط"] };
  const stCol = (icon, t, k, okTxt) => { const x = STL[k] || STL.unk; return '<div class="mys-sc"><span class="mys-sct">' + ic(IC[icon], 20) + '<b>' + t + '</b></span><span class="mys-sv ' + x[0] + '">' + (x[0] === "ok" ? ic(IC.ok, 18) : "") + '<span>' + (k === "ok" && okTxt ? okTxt : x[1]) + '</span></span></div>'; };
  /* ── بطاقة الموقع الحالي + أزرار القائمة والإنشاء ── */
  function headHtml() {
    const d = S.d, h = siteHost(), ini = (d.name || curName() || "؟").trim().charAt(0).toUpperCase();
    return '<div class="mys-top">' + secHead("globe", "مواقعي", "إدارة مواقع متجرك، الدومين، والهوية.") + '</div>' +
      '<div class="mys-site"><div class="mys-av"><img alt="" src="' + REL0() + 'assets/img/favicon.png" onerror="this.replaceWith(Object.assign(document.createElement(\'b\'),{textContent:\'' + esc(ini) + '\'}))"></div>' +
      '<div class="mys-sn"><div class="mys-sn1"><b>' + esc(curName()) + '</b><span class="stp-badge ok">الحالي</span></div><div class="mys-sn2"><span dir="ltr">' + esc(h) + '</span><i class="mys-dot" id="mys-dot" data-s="' + (d.maintenance ? "maint" : "chk") + '" title=""></i></div></div>' +
      '<button type="button" class="mys-car" onclick="AdminStores.list()" aria-label="مواقعي" aria-expanded="' + MY.list + '">' + ic(IC.chev, 22) + '</button></div>' +
      '<div class="mys-acts"><button type="button" class="mys-b2" onclick="AdminStores.list()" aria-expanded="' + MY.list + '">' + ic(IC.list, 20) + '<span>مواقعي (' + mySites() + ')</span></button><button type="button" class="small mys-new" onclick="AdminStores.newSite()">' + ic(IC.plus, 20) + '<span>إنشاء موقع جديد</span></button></div>';
  }
  const tabsHtml = () => '<div class="mys-tabs" role="tablist">' + tabBtn("id", "الهوية", "store") + tabBtn("dom", "الدومين", "globe") + '</div>' +
    '<div class="mys-state"><span class="stp-dirty" id="stp-dirty" hidden>● تعديلات غير محفوظة</span>' + (S.localOnly ? '<span class="stp-st" style="color:#f5b04a">محفوظة في هذا المتصفح فقط — اربط النشر لتصل إلى موقعك</span><button class="small" type="button" onclick="Admin.openGhSettings()">ربط النشر الآن</button>' : "") + (S.err ? '<span class="stp-st" style="color:#f87171">' + esc(S.err) + '</span>' : "") + '</div>';
  /* ── صور الهوية (شعار، أيقونة، مشاركة) ── */
  const imgTile = (title, inner, edit, del, id) => '<div class="mys-it"><span class="mys-itl">' + title + '</span><div class="mys-img" id="' + id + '">' + inner + '<span class="mys-ib">' + (edit ? '<label class="mys-ibt" title="تغيير الصورة" aria-label="تغيير الصورة">' + ic(IC.edit, 16) + '<input type="file" accept="image/*" hidden onchange="' + edit + '"></label>' : "") + (del ? '<button type="button" class="mys-ibt del" title="حذف الصورة" aria-label="حذف الصورة" onclick="' + del + '">' + ic(IC.trash, 16) + '</button>' : "") + '</span></div></div>';
  const ogUrl = () => { const A = typeof Admin !== "undefined" ? Admin : null, o = A && A.theme && A.theme.ogImage; return o ? o : (MY.ogDef ? MY.ogDef : ""); };
  const logoInner = () => { const l = lgCur(); return l.url ? imgTag(l.url) : '<span class="mys-ph">' + esc(S.d.name || "") + '</span>'; };
  const ogInner = () => { const u = ogUrl(); return u ? imgTag(u) : '<span class="mys-ph">1200×630</span>'; };
  function paneId() {
    const d = S.d, nm = (d.tagline || "").length;
    return '<details class="mys-card mys-fold" open><summary>' + secHead("store", "هوية الموقع", "معلومات المتجر التي تظهر لزوار موقعك.", '<span class="mys-fc">' + ic(IC.chev, 22) + '</span>') + '</summary><div class="mys-body">' +
      '<label class="f">اسم المتجر <b class="mys-req">*</b></label><input id="stp-name" value="' + esc(d.name) + '" required>' +
      '<label class="f">وصف مختصر للمتجر</label><input id="stp-tagline" value="' + esc(d.tagline) + '" placeholder="جملة قصيرة تعرّف متجرك" oninput="AdminStores.tgCount()"><div class="mys-cnt" id="stp-tg-n" dir="ltr">' + nm + ' / 160</div>' +
      '<div class="mys-imgs">' + imgTile("شعار المتجر", logoInner(), "AdminStores.logoFile(this)", "AdminStores.logoClear()", "stp-lg-prev") + imgTile("أيقونة الموقع (Favicon)", '<img alt="" id="stp-fav-i" src="' + REL0() + 'assets/img/favicon.png?t=' + (MY.favT || 0) + '">', "AdminStores.favFile(this)", "", "stp-fav") + imgTile("صورة المشاركة (OG)", ogInner(), "AdminStores.ogFile(this)", "AdminStores.ogClear()", "stp-og-prev-i") + '</div>' +
      logoSizes() + '</div></details>' + ('<div class="card"><h3>الاتصال بالمتجر</h3><div class="row"><div><label class="f">البريد الإلكتروني للمتجر</label><input id="stp-email" type="email" dir="ltr" value="' + esc(d.email) + '"></div><div><label class="f">رقم الهاتف</label><input id="stp-phone" dir="ltr" value="' + esc(d.phone) + '" placeholder="0550000000"></div><div><label class="f">رقم واتساب (بالصيغة الدولية)</label><input id="stp-wa" dir="ltr" value="' + esc(d.wa) + '" placeholder="213550000000"></div></div><label class="f">العنوان</label><input id="stp-address" value="' + esc(d.address) + '" placeholder="الولاية، البلدية، الشارع"></div>') + ('<div class="card"><h3>حسابات التواصل الاجتماعي</h3><div class="hint">اكتب اسم الحساب أو رابطه. يستعين بها <b>الوكيل الذكي</b> للإجابة عندما يسأل الزائر عن صفحاتك وحساباتك، وتصبح متاحة تلقائياً في إعدادات <b>الهيدر</b> و<b>الفوتر</b> لتختار أيّها يظهر في موقعك وأين.</div><div class="row" style="margin-top:.5rem">' + ACCTS.map(a => '<div><label class="f">' + acctIcon(a[0]) + esc(a[1]) + '</label><input id="stp-soc-' + a[0] + '" dir="ltr" value="' + esc((d.social || {})[a[0]] || "") + '" placeholder="' + esc(a[2]) + '"></div>').join("") + '</div></div>') +
      ('<div class="card"><h3>الدولة واللغة والعملة والتوقيت</h3><div class="row"><div><label class="f">الدولة</label><select id="stp-country" onchange="AdminStores.country()">' + countryOpts(d.country) + '</select></div><div><label class="f">لغة الموقع</label>' + sel("stp-lang", LANGS, d.lang) + '<label style="display:flex;gap:.5rem;align-items:center;font-weight:700;margin-top:.55rem"><input type="checkbox" id="stp-langSwitch" style="width:auto;margin:0"' + (d.langSwitch === false ? "" : " checked") + '> إظهار زر «ع | FR» للزائر ليختار لغته بنفسه</label></div>' + '<div><label class="f">العملة</label><select id="stp-currencyCode" onchange="AdminStores.cur()">' + curOpts(d.currencyCode) + '</select></div><div><label class="f">رمز العملة المعروض</label><input id="stp-currency" value="' + esc(d.currency) + '"></div>' + '<div><label class="f">المنطقة الزمنية</label><select id="stp-tz">' + tzOpts(d.tz) + '</select><div class="hint" id="stp-clock"></div></div></div>' + '<div class="row" style="margin-top:.4rem"><div><label class="f">صيغة التاريخ</label>' + sel("stp-dateFmt", [["DD/MM/YYYY", "31/12/2026"], ["YYYY-MM-DD", "2026-12-31"], ["D MMMM YYYY", "31 ديسمبر 2026"]], d.dateFmt) + '</div><div><label class="f">صيغة الوقت</label>' + sel("stp-timeFmt", [["24", "24 ساعة"], ["12", "12 ساعة"]], d.timeFmt) + '</div><div><label class="f">بداية الأسبوع</label>' + sel("stp-weekStart", [["sat", "السبت"], ["sun", "الأحد"], ["mon", "الاثنين"]], d.weekStart) + '</div></div></div>') + ((typeof AdminEdition !== "undefined" && AdminEdition.edition() === "design" ? '' : '<div class="card"><h3>نوع المتجر</h3><div class="hint">«رقمي» لمفاتيح وحسابات واشتراكات وملفات تُسلَّم بعد الدفع بلا توصيل؛ «مادي» لمنتجات تُشحن. يغيّر هذا ما يظهر في لوحة التحكم هذه فقط، ولإنشاء موقع آخر من النوع الثاني استعمل «إضافة موقع جديد» أدناه.</div><div style="max-width:320px;margin-top:.4rem">' + sel("stp-kind", [["physical", "🛍️ متجر منتجات مادية"], ["digital", "💾 متجر منتجات رقمية"]], d.kind || "physical") + '</div></div>')) + saveRow("حفظ الهوية");
  }
  function paneDom() {
    const d = S.d, dm = d.domain, reqs = dm.requests || [], st = domState(), val = st.v || siteHost(), own = dm.mode === "own" && st.v;
    const rad = (v, t) => '<label class="mys-rad' + (dm.mode === v ? " on" : "") + '" onclick="AdminStores.dm(1)"><input type="radio" name="stp-dm" value="' + v + '"' + (dm.mode === v ? " checked" : "") + ' onchange="AdminStores.dm(1)"><span class="mys-rt">' + t + '</span><i></i></label>';
    const showB = MY.dmOpen || dm.mode !== "own" || st.link !== "ok", body = (v, html) => '<div class="stp-dv" id="stp-dvb-' + v + '"' + (dm.mode === v && showB ? "" : " hidden") + '>' + html + '</div>';
    const rows = own ? dnsRows(st.v) : [], r = st.r;
    return '<div class="mys-card">' + secHead("globe", "إعدادات الدومين", "إدارة عنوان موقع متجرك وربطه.") +
      '<div class="mys-rads">' + rad("own", "لدي دومين خاص بي") + rad("request", "أريد دومين جديداً") + rad("platform", "استعمال دومين المنصة") + '</div>' +
      body("own", '<label class="f">اسم الدومين</label><input id="stp-dv-own" dir="ltr" placeholder="example.com" value="' + esc(dm.mode === "own" ? dm.value : "") + '" oninput="AdminStores.domCheck(this)"><div class="mys-cnt err" id="stp-dv-err" hidden>صيغة الدومين غير صحيحة</div><button class="small mys-wide" type="button" onclick="AdminStores.request(\'domain\')">طلب ربط الدومين</button>') +
      body("request", '<button class="small mys-wide" type="button" onclick="AdminStores.domainDlg()">' + ic(IC.search, 20) + '<span>البحث عن اسم وطلب دومين جديد</span></button>' + (reqs.length ? '<div style="margin-top:.6rem">' + reqs.map(reqHtml).join("") + '</div>' : '')) +
      body("platform", '<label class="f">العنوان على المنصة</label><div class="mys-pf"><input id="stp-dv-platform" dir="ltr" placeholder="mystore" value="' + esc(dm.mode === "platform" ? dm.value : "") + '"><b dir="ltr">.' + esc(PLATFORM()) + '</b></div><button class="small mys-wide" type="button" onclick="AdminStores.request(\'domain\')">طلب هذا العنوان</button>') +
      '<div class="mys-cur ' + (st.link === "ok" ? "ok" : "") + '"><a class="mys-ext" href="https://' + esc(val) + '" target="_blank" rel="noopener" aria-label="فتح الموقع">' + ic(IC.ext, 20) + '</a><div class="mys-curt"><small>الدومين الحالي</small><b dir="ltr">' + ic(IC.link, 18) + '<span>' + esc(val) + '</span></b></div><span class="mys-pill ' + (st.link === "ok" ? "ok" : "mid") + '">' + (st.link === "ok" ? ic(IC.ok, 18) + '<span>متصل</span>' : '<span>' + (st.link === "wait" ? "بانتظار الربط" : "غير مربوط") + '</span>') + '</span></div>' +
      '<div class="mys-scs">' + stCol("link", "حالة الربط", st.link, "مربوط") + stCol("layers", "DNS", st.dns) + stCol("lock", "SSL", st.ssl) + '</div>' +
      (own ? '<div class="mys-dns"><div class="mys-dh"><span title="أضف السجلات لدى مزوّد الدومين ثم اضغط «تحقق من الربط»">' + ic(IC.info, 22) + '</span><b>إعدادات DNS</b></div><small>تأكد من إضافة سجلات DNS التالية لدى مزود الدومين.</small>' +
        '<div class="mys-tb"><div class="mys-tr h"><span>النوع</span><span>الاسم</span><span>القيمة</span><span></span></div>' + rows.map(x => '<div class="mys-tr"><span class="ty"><i>' + esc(x[0]) + '</i></span><span dir="ltr">' + esc(x[1]) + '</span><span class="v" dir="ltr">' + esc(x[2]) + '</span><button type="button" class="mys-cp" aria-label="نسخ" onclick="AdminStores.copy(\'' + esc(x[2]) + '\')">' + ic(IC.copy, 18) + '</button></div>').join("") + '</div>' +
        (r ? '<div class="mys-chk"><span>آخر فحص:</span> <span dir="ltr">' + esc(String(r.at).slice(0, 16).replace("T", " ")) + '</span>' + (r.dnsOk && !r.ok ? ' <button type="button" class="small gray" onclick="AdminStores.dnsTell(\'cur\')">أبلغ الدعم بجاهزية DNS</button>' : '') + '</div>' : '') + '</div>' : '') +
      '<div class="mys-save two"><button type="button" class="small mys-savebtn" onclick="AdminStores.save()">' + ic(IC.ok, 20) + '<span>حفظ الإعدادات</span></button>' + (own ? '<button type="button" class="mys-b2" onclick="AdminStores.dnsCheck(\'cur\')">' + ic(IC.refresh, 20) + '<span>تحقق من الربط</span></button>' : '') + '</div></div>';
  }
  function paneSeo() {
    const A = typeof Admin !== "undefined" ? Admin : null, t = (A && A.theme) || {}, d = S.d, idx = t.noindex !== true;
    return '<div class="mys-card">' + secHead("search", "إعدادات تحسين الظهور (SEO)", "تحكم في كيفية ظهور موقعك في نتائج البحث والمشاركة.") +
      '<div class="mys-prev"><div class="mys-pc"><button type="button" class="mys-pv" onclick="AdminStores.seoPrev()" aria-expanded="' + MY.prev + '">' + ic(IC.eye, 20) + '<span>معاينة نتيجة البحث</span></button><div class="mys-dev"><button type="button" data-dv="d" class="' + (MY.dev === "d" ? "on" : "") + '" onclick="AdminStores.seoDev(\'d\')" aria-label="الحاسوب">' + ic(IC.desk, 22) + '</button><button type="button" data-dv="m" class="' + (MY.dev === "m" ? "on" : "") + '" onclick="AdminStores.seoDev(\'m\')" aria-label="الهاتف">' + ic(IC.phone, 22) + '</button></div></div>' +
      '<div class="mys-sr ' + (MY.dev === "d" ? "d" : "m") + '" id="mys-sr"' + (MY.prev ? "" : " hidden") + '><div class="mys-sbar"><b class="g">G</b><span></span>' + ic(IC.search, 16) + '</div><div class="mys-st" id="mys-sr-t"></div><div class="mys-su" dir="ltr" id="mys-sr-u"></div><div class="mys-sd" id="mys-sr-d"></div></div></div>' +
      '<label class="f">عنوان الصفحة (Title) <b class="mys-req">*</b></label><input id="stp-seo-title" value="' + esc(t.seoTitle || "") + '" placeholder="' + esc(d.name || "") + '" oninput="AdminStores.seoPaint()"><div class="mys-cnt" id="stp-seo-tn" dir="ltr"></div>' +
      '<label class="f">الوصف المختصر (Meta Description) <b class="mys-req">*</b></label><textarea id="stp-seo-desc" rows="2" oninput="AdminStores.seoPaint()">' + esc(t.seoDesc || "") + '</textarea><div class="mys-cnt" id="stp-seo-dn" dir="ltr"></div>' +
      '<div class="mys-sg"><div class="mys-it"><span class="mys-itl">رابط الصفحة (Slug)</span><div class="mys-slug"><span>/</span><input value="" placeholder="home" disabled aria-label="رابط الصفحة"></div>' +
      '<div class="mys-ix"><span class="mys-itl">فهرسة في محركات البحث <span title="إيقافه يمنع محركات البحث من فهرسة الموقع كله">' + ic(IC.info, 18) + '</span></span>' + swt("stp-index", idx) + '</div></div>' + imgTile("صورة المشاركة (OG Image)", ogInner(), "AdminStores.ogFile(this)", "AdminStores.ogClear()", "stp-og-prev-s") + '</div>' +
      '<div class="mys-save"><button type="button" class="small mys-savebtn" onclick="AdminStores.save()">' + ic(IC.ok, 20) + '<span>حفظ إعدادات SEO</span></button></div></div>';
  }
  const grp = (icon, t, sub, body) => '<div class="mys-grp"><div class="mys-gh"><span class="mys-ic s">' + ic(IC[icon], 22) + '</span><span class="mys-ht"><b>' + t + '</b><small>' + sub + '</small></span></div>' + body + '</div>';
  const rowGo = (lab, btn, fn) => '<div class="mys-rw"><span>' + lab + '</span><button type="button" class="small gray" onclick="' + fn + '">' + btn + '</button></div>';
  function paneAdv() {
    const d = S.d, https = location.protocol === "https:", hasTab = id => !!document.getElementById("tab-" + id);
    return '<div class="mys-card">' + secHead("gear", "إعدادات عامة", "خيارات إضافية للتحكم في أداء وأمان موقعك.") +
      grp("speed", "الأداء والسرعة", "تحسين سرعة تحميل الموقع وتجربة المستخدم.", hasTab("speed") ? rowGo("فحص سرعة الموقع وتطبيق التحسينات", "فتح أداة السرعة", "Admin.tab('speed')") : '<div class="hint">أداة السرعة غير مفعّلة في إضافاتك.</div>') +
      grp("shield", "الأمان والحماية", "تعزيز أمان موقعك وبيانات عملائك.", '<div class="mys-rw"><span>' + ic(IC.lock, 18) + ' HTTPS (SSL)</span><span class="mys-pill ' + (https ? "ok" : "mid") + '">' + (https ? ic(IC.ok, 18) + '<span>مفعّل</span>' : '<span>غير مفعّل</span>') + '</span></div>' + rowGo("حماية النماذج من الإرسال المتكرر", "إعداد الحماية", "Admin.tab('checkout')")) +
      grp("wrench", "إعدادات التشغيل", "التحكم في حالة الموقع أمام الزوار.", '<div class="mys-rw"><span><b>وضع الصيانة</b><small>إظهار صفحة صيانة مؤقتة للزوار أثناء التحديثات.</small></span>' + swt("stp-maintenance", d.maintenance) + '</div><label class="f">رسالة الصيانة</label><input id="stp-maintMsg" value="' + esc(d.maintMsg) + '" placeholder="الموقع تحت الصيانة حالياً، نعود إليكم قريباً.">') +
      (typeof AdminEdition !== "undefined" ? AdminEdition.cardHtml(AdminEdition.edition()) : '') + subCard() + backupCard() + supCard() +
      '<div class="mys-save"><button type="button" class="small mys-savebtn" onclick="AdminStores.save()">' + ic(IC.ok, 20) + '<span>حفظ الإعدادات العامة</span></button></div></div>';
  }
  /* SEO والإعدادات العامة صفحتان مستقلتان تحت «مواقعي» (قائمة جانبية): الاستدعاء القديم بهما يفتح صفحتيهما */
  function tab(t) { if (t === "seo" || t === "adv") { try { Admin.tab(t === "seo" ? "siteseo" : "gset"); } catch (e) { } return; } if (!["id", "dom"].includes(t)) t = "id"; MY.tab = t; try { localStorage.setItem("alyssum_mys_tab", t); } catch (e) { } document.querySelectorAll(".mys-pane").forEach(p => { p.hidden = p.dataset.p !== t; }); document.querySelectorAll(".mys-tab").forEach(b => { const on = b.dataset.mt === t; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); const el = $("mys-tabs"); if (el) { const y = el.getBoundingClientRect().top + window.scrollY - 70; if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y), behavior: "smooth" }); } }
  function listTog() { MY.list = !MY.list; const e = $("mys-list"); if (e) e.hidden = !MY.list; document.querySelectorAll(".mys-car,.mys-b2[onclick*=list]").forEach(b => b.setAttribute("aria-expanded", MY.list)); const c = document.querySelector(".mys-site"); if (c) c.classList.toggle("open", MY.list); }
  function newSite() { MY.add = !MY.add; const e = $("mys-add"); if (e) { e.hidden = !MY.add; if (MY.add) e.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  function tgCount() { const i = $("stp-tagline"), n = $("stp-tg-n"); if (i && n) n.textContent = i.value.length + " / 160"; }
  function domCheck(inp) { const v = String(inp.value || "").trim().toLowerCase(), ok = !v || /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(v), e = $("stp-dv-err"); if (e) e.hidden = ok; inp.setAttribute("aria-invalid", ok ? "false" : "true"); }
  /* معاينة نتيجة البحث: تتحدث مع الحقول؛ تقريبية ولا تضمن شكل النتيجة النهائي في Google */
  function seoPaint() {
    const ti = $("stp-seo-title"), de = $("stp-seo-desc"); if (!ti || !de) return; const d = S.d, h = siteHost(), tt = ti.value.trim() || d.name || curName(), dd = de.value.trim() || d.tagline || "";
    const t = $("mys-sr-t"), u = $("mys-sr-u"), s = $("mys-sr-d"); if (t) t.textContent = tt; if (u) u.textContent = "https://" + h; if (s) s.textContent = dd;
    const c = (id, n, max) => { const e = $(id); if (!e) return; e.textContent = n + " / " + max; e.classList.toggle("over", n > max); }; c("stp-seo-tn", ti.value.length, 60); c("stp-seo-dn", de.value.length, 160);
  }
  function seoPrev() { MY.prev = !MY.prev; const e = $("mys-sr"); if (e) e.hidden = !MY.prev; document.querySelectorAll(".mys-pv").forEach(b => b.setAttribute("aria-expanded", MY.prev)); }
  function seoDev(v) { MY.dev = v; const e = $("mys-sr"); if (e) { e.classList.toggle("d", v === "d"); e.classList.toggle("m", v === "m"); } document.querySelectorAll(".mys-dev button").forEach(b => b.classList.toggle("on", b.dataset.dv === v)); }
  /* صورة المشاركة (OG): تُحفظ في theme.json (ogImage) وتُستعمل في الصفحة الرئيسية */
  async function ogFile(inp) {
    const f = inp.files && inp.files[0]; if (!f) return; const A = Admin;
    try {
      const cfg = typeof GH !== "undefined" && GH.cfg(); if (!cfg || !cfg.token) { toast("⚠️ اربط النشر أولاً"); try { A.openGhSettings(); } catch (e) { } inp.value = ""; return; }
      toast("⏳ جارِ رفع الصورة وتحويلها إلى WebP…");
      const path = await A.uploadImageFile(f, "assets/img/og", "og-", { max: 1400, q: .88, noVariants: true });
      LOCALIMG[path] = URL.createObjectURL(f); A.theme = A.theme || {}; A.theme.ogImage = path; S.metaDirty = true; logoMark(); ogPaint(); toast("✅ رُفعت الصورة — اضغط «حفظ» لنشرها");
    } catch (e) { console.error(e); toast("❌ " + (e.message || e)); }
    inp.value = "";
  }
  function ogClear() { const A = Admin; A.theme = A.theme || {}; delete A.theme.ogImage; logoMark(); ogPaint(); toast("تمت إزالة صورة المشاركة — اضغط «حفظ» لتفعيل ذلك"); }
  function ogPaint() { ["stp-og-prev-i", "stp-og-prev-s"].forEach(id => { const e = $(id); if (!e) return; const old = e.querySelector("img,.mys-ph"); if (old) old.remove(); e.insertAdjacentHTML("afterbegin", ogInner()); }); }
  /* أيقونة الموقع (Favicon): تستبدل ملف الأيقونة الحالي للموقع (PNG مربّع 256px) */
  async function favFile(inp) {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const cfg = typeof GH !== "undefined" && GH.cfg(); if (!cfg || !cfg.token) { toast("⚠️ اربط النشر أولاً"); try { Admin.openGhSettings(); } catch (e) { } inp.value = ""; return; }
      toast("⏳ جارِ رفع الأيقونة…");
      const bm = await createImageBitmap(f);
      /* أيقونة تبويب المتصفح + أيقونة الشاشة الرئيسية للآيفون + أيقونتا التطبيق (192/512) من الصورة نفسها، مربّعة بتوسيط */
      const mk = async n => { const cv = document.createElement("canvas"); cv.width = cv.height = n; const x = cv.getContext("2d"); x.imageSmoothingQuality = "high"; const k = Math.min(n / bm.width, n / bm.height); x.drawImage(bm, (n - bm.width * k) / 2, (n - bm.height * k) / 2, bm.width * k, bm.height * k); return new Promise(r => cv.toBlob(r, "image/png")); };
      const out = [["assets/img/favicon.png", 256], ["assets/img/apple-touch-icon.png", 180], ["assets/img/icon-192.png", 192], ["assets/img/icon-512.png", 512]]; let first = null;
      for (const [P, n] of out) { const blob = await mk(n), b64 = await Admin.blobToBase64(blob); let sha; try { sha = (await GH.getFile(P)).sha; } catch (e) { } await GH.putFile(P, b64, sha, "أيقونة الموقع"); if (!first) first = blob; }
      const P0 = out[0][0]; MY.favT = Date.now(); LOCALIMG[P0] = URL.createObjectURL(first); const im = $("stp-fav-i"); if (im) im.src = LOCALIMG[P0]; document.querySelectorAll(".mys-av img").forEach(i => { i.src = LOCALIMG[P0]; }); toast("✅ تم تغيير أيقونة الموقع");
    } catch (e) { console.error(e); toast("❌ " + (e.message || e)); }
    inp.value = "";
  }
  /* SEO: العنوان والوصف في theme.json (الصفحة الرئيسية) ← يُجمَعان عند الحفظ */
  function seoCollect() {
    const ti = $("stp-seo-title"), de = $("stp-seo-desc"), ix = $("stp-index"), A = typeof Admin !== "undefined" ? Admin : null; if (!A || (!ti && !ix)) return; A.theme = A.theme || {};
    if (ti && ti.value.trim() !== String(A.theme.seoTitle || "")) { A.theme.seoTitle = ti.value.trim(); S.lgDirty = true; S.metaDirty = true; } if (de && de.value.trim() !== String(A.theme.seoDesc || "")) { A.theme.seoDesc = de.value.trim(); S.lgDirty = true; S.metaDirty = true; }
    if (ix) { const nx = !ix.checked; if (nx !== (A.theme.noindex === true)) { if (nx) A.theme.noindex = true; else delete A.theme.noindex; S.lgDirty = true; S.robots = true; } }
  }
  /* robots.txt حسب مفتاح الفهرسة (السلوك الفعلي عند الحفظ) */
  async function robotsPublish() {
    if (!S.robots) return; const A = Admin, P = "robots.txt", off = A.theme && A.theme.noindex === true;
    try {
      let f = null; try { f = await GH.getFile(P); } catch (e) { }
      const cur = f ? decodeURIComponent(escape(atob((f.content || "").replace(/\n/g, "")))) : "", host = siteHost(), std = "User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /admin\n\nSitemap: https://" + host + "/sitemap.xml\n";
      const body = off ? "User-agent: *\nDisallow: /\n" : (/^Disallow: \/\s*$/m.test(cur) && !/Allow: \//.test(cur) ? std : cur || std);
      if (body !== cur) await GH.putFile(P, btoa(unescape(encodeURIComponent(body))), f && f.sha, "فهرسة الموقع في محركات البحث"); S.robots = false;
    } catch (e) { toast("⚠️ تعذّر تحديث ملف الفهرسة: " + (e.message || "")); }
  }
  /* المظهر (theme.json) يُحمَّل بعد رسم الصفحة: عند وصوله تُحدَّث صور الهوية (الشعار وصورة المشاركة) وحقول SEO ومفتاح الفهرسة — وإلا بقيت صورة المشاركة الافتراضية للموقع ظاهرة بدل صورتك المحفوظة */
  function themeSync() {
    const A = typeof Admin !== "undefined" ? Admin : null; if (!A || !A.theme || !$("stp-name")) return; logoPaint(); ogPaint();
    const ti = $("stp-seo-title"), de = $("stp-seo-desc"), ix = $("stp-index"); if (ti && de && !S.dirty) { ti.value = A.theme.seoTitle || ""; de.value = A.theme.seoDesc || ""; if (ix) ix.checked = A.theme.noindex !== true; seoPaint(); }
    const w = $("stp-lg-w"), h = $("stp-lg-h"), l = lgCur(); if (w && h && !S.dirty) { w.value = lgPx(l.width) || 150; h.value = lgPx(l.height) || 46; }
  }
  function hookTheme() { let k = 0; const t = setInterval(() => { try { const A = typeof Admin !== "undefined" ? Admin : null; if (A && A.renderTheme && !A.__stHook) { A.__stHook = 1; const o = A.renderTheme; A.renderTheme = function () { const r = o.apply(this, arguments); try { themeSync(); } catch (e) { } return r; }; clearInterval(t); themeSync(); } } catch (e) { } if (++k > 120) clearInterval(t); }, 500); }
  /* معاينات المشاركة (واتساب، فيسبوك، تيليجرام) وعنوان/وصف البحث تقرؤها الزواحف من HTML الثابت لا من جافاسكربت: نكتب القيم في وسوم الصفحة الرئيسية نفسها (عنوان، وصف، og:image) حين يتغيّر شيء منها */
  async function homeMetaPublish() {
    if (!S.metaDirty) return; const A = Admin, T = (A && A.theme) || {}, P = "index.html", host = siteHost();
    try {
      const f = await GH.getFile(P); let h = decodeURIComponent(escape(atob((f.content || "").replace(/\n/g, "")))), n = 0; const ea = v => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      const setM = (re, v) => { if (!v) return; h = h.replace(re, (m, a, b) => { n++; return a + ea(v) + b; }); };
      const img = T.ogImage ? (/^https?:/.test(T.ogImage) ? T.ogImage : "https://" + host + "/" + String(T.ogImage).replace(/^\//, "")) : "";
      setM(/(<meta property="og:image" content=")[^"]*(")/i, img); setM(/(<meta name="twitter:image" content=")[^"]*(")/i, img);
      setM(/(<meta property="og:title" content=")[^"]*(")/i, T.seoTitle); setM(/(<meta name="twitter:title" content=")[^"]*(")/i, T.seoTitle);
      setM(/(<meta name="description" content=")[^"]*(")/i, T.seoDesc); setM(/(<meta property="og:description" content=")[^"]*(")/i, T.seoDesc); setM(/(<meta name="twitter:description" content=")[^"]*(")/i, T.seoDesc);
      if (T.seoTitle) h = h.replace(/(<title>)[^<]*(<\/title>)/i, (m, a, b) => { n++; return a + ea(T.seoTitle).replace(/&quot;/g, '"') + b; });
      if (n) await GH.putFile(P, btoa(unescape(encodeURIComponent(h))), f.sha, "معاينة المشاركة وعنوان الموقع ووصفه");
      S.metaDirty = false;
    } catch (e) { toast("⚠️ تعذّر تحديث وسوم الصفحة الرئيسية: " + (e.message || "")); }
  }
  async function siteDot() {
    const e = $("mys-dot"); if (!e) return; if (S.d.maintenance) { e.title = "وضع الصيانة"; return; } const ok = await live(location.origin + "/"); const x = $("mys-dot"); if (x) { x.dataset.s = ok ? "ok" : "bad"; x.title = ok ? "الموقع يعمل" : "تعذّر الوصول إلى الموقع"; }
  }
  async function ogDefault() { if (MY.ogDef !== undefined) return; MY.ogDef = ""; try { const r = await fetch(REL0() + "index.html", { cache: "no-store" }), h = await r.text(), m = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(h); if (m) MY.ogDef = m[1]; } catch (e) { } if (MY.ogDef) ogPaint(); }
  const MYCSS = `.mys{--mys-line:rgba(128,140,150,.3);--mys-card:rgba(255,255,255,.05);--mys-soft:rgba(226,254,23,.16);--mys-ok:#16a34a;display:grid;gap:.8rem;max-width:880px;margin-inline:auto}
html.glass .mys-av,html.glass .mys-img{background:#eef2ea}html.white .mys{--mys-card:#fff;--mys-soft:#eef9c4;--mys-line:#e2e8f0}
.mys>*,.mys-pane,.mys-card{min-width:0}.mys{grid-template-columns:minmax(0,1fr)}.mys *{box-sizing:border-box}.mys [hidden]{display:none!important}
.mys-hd{display:flex;align-items:center;gap:.8rem}.mys-ht{display:flex;flex-direction:column;gap:.1rem;min-width:0;flex:1}.mys-ht b{font-size:1.1rem;font-weight:900}.mys-ht small{opacity:.7;font-size:.82rem;line-height:1.5}
.mys-top .mys-ht b{font-size:1.7rem}.mys-ic{flex:none;width:48px;height:48px;border-radius:14px;background:var(--mys-soft);display:grid;place-items:center}.mys-ic.s{width:44px;height:44px;background:none;border:0}
.mys-top .mys-hd{flex-direction:row}
.mys-site,.mys-card,.mys-go button,.mys-grp{background:var(--mys-card);border:1px solid var(--mys-line);border-radius:24px}
html.white .mys-site,html.white .mys-card,html.white .mys-go button{box-shadow:0 6px 22px rgba(15,23,42,.06)}
.mys-site{display:flex;align-items:center;gap:.9rem;padding:.8rem 1rem}.mys-av{flex:none;width:68px;height:68px;border-radius:16px;overflow:hidden;background:var(--mys-soft);display:grid;place-items:center;font-size:1.6rem;font-weight:900}.mys-av img{width:100%;height:100%;object-fit:cover;display:block}
.mys-sn{flex:1;min-width:0;display:flex;flex-direction:column;gap:.25rem}.mys-sn1{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap}.mys-sn1 b{font-size:1.3rem;font-weight:900;letter-spacing:.02em}.mys-sn2{display:flex;align-items:center;gap:.5rem;font-size:1rem;opacity:.9}
.mys-dot{width:11px;height:11px;border-radius:50%;background:#94a3b8;display:inline-block}.mys-dot[data-s=ok]{background:#22c55e}.mys-dot[data-s=bad]{background:#ef4444}.mys-dot[data-s=maint]{background:#f59e0b}
.mys-car{flex:none;width:44px;height:44px;border-radius:50%;border:0;background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;transition:transform .2s}.mys-site.open .mys-car svg{transform:rotate(180deg)}
.mys-acts{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}.mys-acts button,.mys-b2{min-height:52px;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;font:inherit;font-weight:800;font-size:1rem;border-radius:16px;cursor:pointer;white-space:nowrap}
.mys-b2{background:var(--mys-card);color:inherit;border:1px solid var(--mys-line)}
.mys-tabs{display:flex;gap:.3rem;overflow-x:auto;padding:.2rem .1rem .35rem;scrollbar-width:none;max-width:100%}.mys-tabs::-webkit-scrollbar{display:none}
.mys-tab{flex:1 1 auto;min-height:50px;display:inline-flex;align-items:center;justify-content:center;gap:.2rem;padding:.5rem .25rem;border-radius:14px;border:1px solid var(--mys-line);background:var(--mys-card);color:inherit;font:inherit;font-weight:800;font-size:.72rem;white-space:nowrap;cursor:pointer}.mys-tab svg{width:15px;height:15px}
html body .mys .mys-tab.on:not(#_){background:linear-gradient(180deg,#effe17,#e2fe17);color:#1f2123;border-color:transparent;box-shadow:none}
.mys-state{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;min-height:0}.mys-state:empty{display:none}
.mys-card{padding:1rem}.mys-card>.mys-hd>.mys-ic,.mys-fold summary .mys-ic{background:none;width:40px;height:40px}.mys-body{display:grid;gap:.25rem;margin-top:.8rem}.mys-card .f{margin-top:.7rem;font-weight:800}.mys-card input:not([type=checkbox]):not([type=radio]):not([type=file]),.mys-card textarea,.mys-card select{width:100%;min-height:50px;border-radius:14px;font:inherit;font-size:1rem}
.mys-req{color:#ef4444}.mys-cnt{font-size:.8rem;opacity:.7;margin-top:.15rem;text-align:start}.mys-cnt.over{color:#f59e0b;opacity:1}.mys-cnt.err{color:#ef4444;opacity:1}
.mys-fold>summary{list-style:none;cursor:pointer}.mys-fold>summary::-webkit-details-marker{display:none}.mys-fc{flex:none}.mys-fold[open] .mys-fc svg{transform:rotate(180deg)}
.mys-imgs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.6rem;margin-top:.8rem}.mys-it{display:flex;flex-direction:column;gap:.35rem;min-width:0}.mys-itl{font-weight:800;font-size:.85rem;display:flex;align-items:center;gap:.3rem;min-height:2.4em}
.mys-img{position:relative;aspect-ratio:1/.95;border-radius:16px;border:1px solid var(--mys-line);background:rgba(128,140,150,.12);overflow:hidden;display:grid;place-items:center}.mys-img img{width:100%;height:100%;object-fit:contain;display:block}.mys-ph{font-weight:900;opacity:.55;padding:.4rem;text-align:center;font-size:.9rem}
#stp-og-prev-i img,#stp-og-prev-s img{object-fit:cover}
.mys-ib{position:absolute;left:.4rem;bottom:.4rem;display:flex;gap:.3rem;direction:ltr}.mys-ibt{width:34px;height:34px;border-radius:50%;border:0;background:#fff;color:#0f172a;display:grid;place-items:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}.mys-ibt.del{color:#ef4444}
.mys-go{display:grid;gap:.6rem}.mys-go button{display:flex;align-items:center;gap:.7rem;width:100%;padding:.8rem 1rem;color:inherit;font:inherit;cursor:pointer;text-align:start}.mys-go .mys-ht{flex:1}
.mys-save{display:flex;gap:.7rem;margin-top:1rem}.mys-save.two{flex-wrap:wrap}.mys-save.two>.mys-savebtn{flex:1.5 1 150px}.mys-save.two>.mys-b2{flex:1 1 120px}.mys-save>*{min-height:54px}
.mys-savebtn,.mys-wide,.mys-new{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;font-size:1.05rem;font-weight:900;border-radius:16px;cursor:pointer}.mys-wide{width:100%;min-height:50px;margin-top:.7rem}.mys-save>.mys-savebtn{width:100%}
.mys-rads{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem;margin-top:.9rem}.mys-rad{display:flex;align-items:center;justify-content:space-between;gap:.4rem;padding:.7rem .6rem;min-height:58px;border:1px solid var(--mys-line);border-radius:16px;cursor:pointer;font-weight:800;font-size:.78rem;line-height:1.35;background:var(--mys-card)}
.mys-rad{position:relative}.mys-card .mys-rad input{position:absolute;opacity:0;pointer-events:none;width:1px;height:1px;min-height:0}.mys-rad i{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid var(--mys-line)}.mys-rad.on{border-color:#16a34a;background:var(--mys-soft)}.mys-rad.on i{border-color:#16a34a;background:radial-gradient(#16a34a 0 45%,transparent 50%)}
.stp-dv{margin-top:.6rem}.mys-pf{display:flex;align-items:center;gap:.4rem}.mys-pf input{flex:1}
.mys-cur{display:flex;align-items:center;gap:.8rem;margin-top:.9rem;padding:.8rem 1rem;border-radius:18px;background:rgba(128,140,150,.12)}.mys-cur.ok{background:var(--mys-soft)}.mys-curt{flex:1;display:flex;flex-direction:column;min-width:0}.mys-curt small{opacity:.75}.mys-curt b{display:flex;align-items:center;gap:.4rem;font-size:1.05rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr}
.mys-ext{flex:none;width:46px;height:46px;border-radius:12px;background:#fff;color:#0f172a;display:grid;place-items:center;box-shadow:0 2px 8px rgba(0,0,0,.15)}
.mys-pill{display:inline-flex;align-items:center;gap:.3rem;padding:.35rem .8rem;border-radius:999px;font-weight:900;font-size:.9rem;white-space:nowrap}.mys-pill.ok{background:rgba(34,197,94,.2);color:#15803d}.mys-pill.mid{background:rgba(245,158,11,.2);color:#b45309}
html.glass .mys-pill.ok{color:#4ade80}html.glass .mys-pill.mid{color:#fbbf24}
.mys-scs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:.9rem 0;text-align:center}.mys-sc{display:flex;flex-direction:column;gap:.45rem;align-items:center;padding:.2rem .3rem}.mys-sc+.mys-sc{border-inline-start:1px solid var(--mys-line)}.mys-sct{display:flex;align-items:center;gap:.35rem;font-weight:800}
.mys-sv{display:inline-flex;align-items:center;gap:.3rem;font-weight:900;font-size:.95rem}.mys-sv.ok{color:#16a34a}.mys-sv.mid{color:#d97706}.mys-sv.no{color:#ef4444}.mys-sv.unk{opacity:.65}
.mys-dns{margin-top:.6rem;padding:.9rem;border:1px solid var(--mys-line);border-radius:20px}.mys-dh{display:flex;align-items:center;gap:.5rem;font-size:1.1rem}.mys-dns small{opacity:.75;display:block;margin:.2rem 0 .6rem}
.mys-tb{border-radius:14px;overflow:hidden;background:rgba(128,140,150,.1)}.mys-tr{display:grid;grid-template-columns:86px 56px minmax(0,1fr) 40px;gap:.4rem;align-items:center;padding:.6rem .7rem;font-size:.92rem;text-align:center}.mys-tr .ty i{font-style:normal;display:inline-block;min-width:46px;padding:.2rem .6rem;border-radius:10px;background:rgba(128,140,150,.18);font-weight:900}.mys-tr+.mys-tr{border-top:1px solid var(--mys-line)}.mys-tr.h{font-weight:900;opacity:.8}.mys-tr .v{overflow-wrap:anywhere}
.mys-tr>span:first-child:not(:empty){font-weight:900}.mys-cp{border:0;background:transparent;color:inherit;width:36px;height:36px;display:grid;place-items:center;cursor:pointer}.mys-chk{margin-top:.6rem;font-size:.85rem;opacity:.85;display:flex;gap:.4rem;flex-wrap:wrap;align-items:center}
.mys-prev{display:grid;grid-template-columns:116px minmax(0,1fr);gap:.7rem;margin-top:.9rem;align-items:start}.mys-pc{display:flex;flex-direction:column;gap:.6rem}.mys-prev:has(.mys-sr.d) .mys-sr{grid-column:1/-1}.mys-pv{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;min-height:48px;padding:.4rem .6rem;font-size:.82rem;line-height:1.3;border-radius:14px;border:1px solid transparent;background:var(--mys-soft);color:inherit;font:inherit;font-weight:800;cursor:pointer}
.mys-dev{display:flex;gap:.4rem}.mys-dev button{width:50px;height:50px;border-radius:14px;border:1px solid var(--mys-line);background:var(--mys-card);color:inherit;display:grid;place-items:center;cursor:pointer}html body .mys .mys-dev button.on:not(#_){background:linear-gradient(180deg,#effe17,#e2fe17);color:#1f2123;border-color:transparent}
.mys-sr{border:1px solid var(--mys-line);border-radius:18px;padding:.8rem .9rem;background:#fff;color:#202124;text-align:start}.mys-sr.m{font-size:.8rem;padding:.6rem .7rem}.mys-sbar{display:flex;align-items:center;gap:.5rem;padding:.3rem .7rem;border-radius:999px;background:#f1f3f4;margin-bottom:.6rem;color:#5f6368}.mys-sbar span{flex:1;height:14px}.mys-sbar .g{font-size:1.2rem;color:#4285f4}
.mys-st{color:#1a0dab;font-size:1.05rem;line-height:1.4;overflow-wrap:anywhere}.mys-su{color:#188038;font-size:.85rem;margin:.15rem 0;overflow-wrap:anywhere;text-align:start}.mys-sd{color:#4d5156;font-size:.9rem;line-height:1.55}.mys-sr.d .mys-st{font-size:1.2rem}
.mys-sg{display:grid;grid-template-columns:1fr 1fr;gap:.8rem;margin-top:.9rem;align-items:start}.mys-slug{display:flex;align-items:center;gap:.4rem;border:1px solid var(--mys-line);border-radius:14px;padding-inline:.8rem}.mys-slug input{border:0!important;background:transparent!important}
.mys-ix{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-top:.8rem}
.mys-grp{margin-top:.8rem;padding:.9rem}.mys-gh{display:flex;align-items:center;gap:.7rem;margin-bottom:.6rem}.mys-rw{display:flex;align-items:center;justify-content:space-between;gap:.8rem;padding:.6rem 0;min-height:52px}.mys-rw+.mys-rw{border-top:1px solid var(--mys-line)}.mys-rw>span:first-child{display:flex;flex-direction:column;gap:.15rem}.mys-rw small{opacity:.7}
.mys-sw{flex:none}.mys-grp .card,.mys-pane>.card{background:none;border:0;box-shadow:none;padding:.2rem 0}.mys-pane>.card{margin-top:.8rem;background:var(--mys-card);border:1px solid var(--mys-line);border-radius:24px;padding:1rem}
@media (min-width:900px){.mys-imgs{grid-template-columns:repeat(3,minmax(0,200px))}.mys-acts{max-width:520px}}
`;
  const CAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const kindBadge = k => k === "digital" ? ' <span class="stp-badge" style="background:rgba(96,165,250,.25)">💾 رقمي</span>' : (k === "physical" ? ' <span class="stp-badge" style="background:rgba(var(--g-mint-rgb,226,254,23),.2)">🛍️ مادي</span>' : '');
  function renderAll() {
    if (S.dirty) { try { seoCollect(); } catch (e) { } }      /* عنوان/وصف SEO الذي كتبتَه ولم تحفظه لا يُمحى عند إعادة الرسم (مزامنة/تحميل متأخر كانت تُفرغ الحقل) */
    mountSwitch(); setTimeout(logoPaint, 0);
    const box = $("stores-app"); if (!box) return; const d = S.d, list = stores(), open = S.open || "";
    const row = (id, nm, url, cur, dl, body) => '<div class="stp-site' + (open === id ? " on" : "") + (id === "cur" ? " cur" : "") + '"><div class="stp-sh"><div class="stp-sn"><button type="button" class="stp-car" onclick="AdminStores.tog(\'' + id + '\')" title="إعدادات الموقع" aria-expanded="' + (open === id) + '">' + CAR + '</button><div><b>' + esc(nm) + '</b>' + (cur ? ' <span class="stp-badge">الحالي</span>' : '') + '<br><small dir="ltr">' + esc(url) + '</small></div></div><div>' + delBtn(id, dl) + '</div></div>' + (open === id ? '<div class="stp-sb">' + body + '</div>' : '') + '</div>';
    const rqRO = rq => '<div class="stp-rq"><div>' + rq.items.map(i => '<b dir="ltr" class="stp-dn">' + esc(i.d) + '</b> <span class="stp-b ' + (ST[i.s] || ["", "mid"])[1] + '">' + (ST[i.s] || ["؟"])[0] + '</span>').join("<br>") + '</div><small>' + esc(String(rq.at).slice(0, 10)) + '</small></div>';
    const other = s => { const dm = s.domain || {}, addr = dm.mode === "own" ? dm.value : (s.sub ? s.sub + "." + PLATFORM() : s.url.replace(/^https?:\/\//, "").replace(/\/admin\.html$/, "")); return '<div class="row"><div><label class="f">اسم الموقع في قائمتي</label><div style="display:flex;gap:.4rem;align-items:center"><b>' + esc(s.name) + '</b><button class="small gray" type="button" onclick="AdminStores.rename(\'' + s.id + '\')">تغيير الاسم</button></div></div><div><label class="f">عنوان الموقع</label><b dir="ltr">' + esc(addr) + '</b>' + (s.pending ? ' <span class="stp-b mid">قيد التفعيل لدى المنصة</span>' : '') + '</div></div>' + (dm.mode === "own" ? dnsHtml(s.id, dm) : '') + (dm.mode === "request" && (dm.requests || []).length ? '<label class="f">طلب الدومين</label>' + dm.requests.map(rqRO).join("") : '') + '<div class="hint">الهوية والاتصال والتوقيت وبقية الإعدادات لهذا الموقع تظهر في لوحة تحكمه عند جاهزيته.</div><button class="small" type="button" onclick="AdminStores.open(\'' + s.id + '\')">فتح لوحة تحكم ' + esc(s.name) + '</button>'; };
    const addCard = '<div class="card"><h3>＋ إضافة موقع جديد</h3><div class="hint">اكتب اسم الموقع (حروف لاتينية) فيظهر عنوانه على دومين المنصة تلقائياً، ثم اختر: إنشاء الموقع بهذا العنوان، أو إضافة دومين تملكه، أو طلب دومين جديد.</div><div style="margin-top:.5rem;max-width:420px"><label class="f">اسم الموقع</label><input id="stp-nw-n" dir="ltr" placeholder="boutique" value="' + esc((S.nw && S.nw.n) || "") + '" oninput="AdminStores.nwIn()"></div><div class="stp-nwa"><label class="f">عنوان الموقع</label><div class="stp-nwd" dir="ltr"><b id="stp-nw-d">' + esc(((S.nw && S.nw.n) || "name") + "." + PLATFORM()) + '</b></div><div id="stp-nw-res" class="stp-nwr"></div></div>' + '<div style="margin:.6rem 0;max-width:420px"><label class="f">نوع المتجر</label><div style="display:flex;gap:1rem;flex-wrap:wrap"><label style="display:flex;gap:.35rem;align-items:center;font-weight:800"><input type="radio" name="stp-nw-k" value="physical" style="width:auto;margin:0"' + ((S.nw && S.nw.k) === "digital" ? "" : " checked") + ' onchange="AdminStores.nwKind(this.value)"> 🛍️ منتجات مادية (توصيل)</label><label style="display:flex;gap:.35rem;align-items:center;font-weight:800"><input type="radio" name="stp-nw-k" value="digital" style="width:auto;margin:0"' + ((S.nw && S.nw.k) === "digital" ? " checked" : "") + ' onchange="AdminStores.nwKind(this.value)"> 💾 منتجات رقمية (بلا توصيل)</label></div></div>' + '<div class="stp-nwb"><button class="small" type="button" onclick="AdminStores.createSite(\'platform\')">إنشاء الموقع على هذا العنوان</button><button class="small gold" type="button" onclick="AdminStores.nwOwn()">إضافة دومين خاص</button><button class="small gold" type="button" onclick="AdminStores.nwRequest()">طلب دومين خاص</button></div>' + '<div id="stp-nw-own" class="stp-nwo" hidden><label class="f">اسم الدومين الذي تملكه</label><div style="display:flex;gap:.5rem;flex-wrap:wrap"><input id="stp-nw-ownv" dir="ltr" placeholder="example.com" style="flex:1;min-width:200px"><button class="small" type="button" onclick="AdminStores.createSite(\'own\')">إضافة الدومين</button></div></div>' + '</div>';
    box.innerHTML = CSS + '<style>' + MYCSS + '</style><div class="stp mys">' + headHtml() +
      '<div class="mys-card" id="mys-list"' + (MY.list ? '' : ' hidden') + '>' + row("cur", curName(), here().replace(/^https?:\/\//, ""), true, d.deletion, "") +
      list.map(s => row(s.id, s.name, s.url.replace(/^https?:\/\//, "").replace(/\/admin\.html$/, ""), false, s.del, other(s))).join("") + ((d.deletion && d.deletion.at) || list.some(s => s.del) ? '<div class="hint" style="margin-top:.5rem">⏳ الموقع المحدّد للحذف يبقى كما هو حتى انتهاء المدة، ويمكنك إلغاء الحذف بالضغط على زر «جارٍ الحذف».</div>' : '') + '</div>' +
      '<div id="mys-add"' + (MY.add ? '' : ' hidden') + '>' + addCard + '</div>' +
      '<div id="mys-tabs">' + tabsHtml() + '</div>' +
      [["id", paneId], ["dom", paneDom]].map(x => '<section class="mys-pane" data-p="' + x[0] + '"' + (MY.tab === x[0] ? '' : ' hidden') + '>' + x[1]() + '</section>').join('') + '</div>';
    { const sh = $("siteseo-app"), gh = $("gset-app"), mk2 = () => { S.dirty = true; const x = $("stp-dirty"); if (x) x.hidden = false; };
      [[sh, paneSeo], [gh, paneAdv]].forEach(([h, f]) => { if (!h) return; h.innerHTML = '<div class="stp mys">' + f() + '</div>'; if (!h.__stpDirty) { h.__stpDirty = 1; h.addEventListener("input", mk2); h.addEventListener("change", mk2); } }); }
    setTimeout(() => { logoPaint(); seoPaint(); siteDot(); ogDefault(); }, 0);
    try { const A = Admin; if (A && A.themeRefresh && !S.dirty && Date.now() - (S.thRef || 0) > 45000) { S.thRef = Date.now(); A.themeRefresh().then(ch => { if (ch) themeSync(); }); } } catch (e) { }
    if (!box.__stpDirty) { box.__stpDirty = 1; const mk = e => { S.dirty = true; const x = $("stp-dirty"); if (x) x.hidden = false; }; box.addEventListener("input", mk); box.addEventListener("change", mk); }      /* شريط الحفظ الثابت يُظهر «تعديلات غير محفوظة» */
    { const x = $("stp-dirty"); if (x) x.hidden = !S.dirty; }
    if (S.nw && S.nw.n) nwCheck(S.nw.n);
    if (window.SaasClient && S.sup === undefined && !S.supGo) { S.supGo = true; supLoad(); subLoad(); }
    const t = $("stp-tz"); if (t) { t.onchange = tick; ["pointerdown", "focus", "keydown"].forEach(ev => t.addEventListener(ev, () => tzFull(t), { once: true })); setTimeout(() => { try { tzFull($("stp-tz")); } catch (e) { } }, 9000); } tick(); clearInterval(S.clock); S.clock = setInterval(() => { if (!$("stp-clock")) return clearInterval(S.clock); tick(); }, 1000);
  }
  function tog(id) { if ($("stp-name")) collect(); S.open = S.open === id ? "" : id; renderAll(); }
  function dm(open) { if (open) MY.dmOpen = true; document.querySelectorAll('input[name="stp-dm"]').forEach(r => { const b = $("stp-dvb-" + r.value); if (b) b.hidden = !(r.checked && (MY.dmOpen || domState().link !== "ok")); document.querySelectorAll(".mys-rad").forEach(l => l.classList.toggle("on", !!l.querySelector("input").checked)); }); }
  /* اختيار الدولة يقترح العملة والمنطقة الزمنية (ويمكن تغييرهما) */
  function country() { const c = ($("stp-country") || {}).value, g = CSUG[c]; if (!g) return; const cc = $("stp-currencyCode"), t = $("stp-tz"), sy = $("stp-currency"); if (cc) cc.value = g[0]; if (sy) sy.value = g[2]; if (t && [...t.options].some(o => o.value === g[1])) { t.value = g[1]; tick(); } }
  function cur() { const c = ($("stp-currencyCode") || {}).value, sy = $("stp-currency"); if (c && sy) sy.value = curSym(c); }

  function boot() { mountSwitch(); load(); supWatch(); hookTheme(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  return { tab, list: listTog, newSite, tgCount, domCheck, seoPaint, seoPrev, seoDev, favFile, ogFile, ogClear, logoFile, logoClear, logoSize, logoFit, notify, save, delSite, purgeSite, supNew, supTog, supReply, supLoad, dnsCheck, dnsTell, copy: copyTxt, live, rename: renameStore, open, menu, go, request, dm, tog, country, cur, domainDlg, closeDlg: closeModal, search, sendDomain, recheck, rmReq, nwIn, nwPick, nwOwn, nwKind, newKind, patch, loaded: () => S.loaded, kind: () => S.d.kind || "", nwRequest, createSite, accounts: () => Object.assign({}, (S.d && S.d.social) || {}), render: renderAll, data: () => S.d, stores };
})();
