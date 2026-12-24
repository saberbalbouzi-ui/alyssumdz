/* Sabyor — «مواقعي» (account/sites/) وقشرة «مساحة عملي» (account/workspace/): السمة والقوائم والخروج مشتركة؛ قائمة المتاجر في «مواقعي» فقط.
   «مواقعي»: كل متاجر الحساب في مكان واحد.
   - البيانات من portal_workspace (لا origin فيها). فتح لوحة متجر = portal_site_open(id): الخادم يتحقق من الملكية وجاهزية المتجر ثم يعيد الأصل، والمتصفح يتنقل إليه فقط بعد تحقق https.
   - DOM يُبنى بـtextContent فقط (لا innerHTML ببيانات المستخدم). إخفاء زر في الواجهة ليس حماية: كل قرار نهائي عند الخادم.
   - الحالات: تحميل / خطأ (مع إعادة المحاولة) / لا متاجر / متجر واحد / عدة متاجر (بحث + فرز). السمة (تلقائي/فاتح/داكن) تُحفظ في sabyor_theme. */
(function () {
  "use strict";
  var A = window.SabyorAuth, doc = document;
  if (!A) return;
  var LANG = A.meta("sabyor-lang") || "en", tr = A.tr, NS = "http://www.w3.org/2000/svg";
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var LAST = "sabyor_ws_last";

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ic(name, cls) {
    var s = doc.createElementNS(NS, "svg"), u = doc.createElementNS(NS, "use");
    s.setAttribute("class", "wi" + (cls ? " " + cls : "")); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    u.setAttribute("href", "#w-" + name); s.appendChild(u); return s;
  }
  function okOrigin(o) { return typeof o === "string" && /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/i.test(o) && o.length < 200; }
  function okHost(d) { return typeof d === "string" && d.length < 200 && /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(d); }
  function acct(hash) { var u = A.meta("sabyor-url-account"); return u ? u + (hash ? "#" + hash : "") : "#"; }
  function store(op, k, v) { try { var st = window.sessionStorage; if (op === "get") return st.getItem(k); st.setItem(k, v); } catch (e) { /* لا شيء */ } return null; }
  function fmt(t, n) { return String(t || "").replace("%n", String(n)); }

  /* المرحلة ← (مفتاح الحالة، لون الكبسولة، أيقونتها) */
  var ST = {
    ready: { k: "active", t: "ok", i: "check" }, review: { k: "setup", t: "warn", i: "clock" }, received: { k: "setup", t: "warn", i: "clock" }, provisioning: { k: "setup", t: "warn", i: "clock" },
    waiting: { k: "attention", t: "attn", i: "alert" }, suspended: { k: "suspended", t: "bad", i: "pause" }, rejected: { k: "rejected", t: "bad", i: "cross" }, deleting: { k: "deleting", t: "mute", i: "clock" }
  };
  var RANK = { waiting: 0, suspended: 1, rejected: 2, review: 3, received: 3, provisioning: 3, ready: 4, deleting: 5 };

  var sites = [], waiting = 0, failed = null, q = "", sortBy = "recent", staff = false, notice = null;
  var list = $("#ws-list"), find = $("[data-find]"), countEl = $("[data-count]"), createBtn = $("[data-create]");

  /* ───── قوائم عائمة (حساب / فرز / إجراءات بطاقة) ───── */
  var openPop = null;
  function closePop(back) {
    if (!openPop) return;
    openPop.pop.hidden = true; openPop.btn.setAttribute("aria-expanded", "false");
    var b = openPop.btn; openPop = null; if (back) b.focus();
  }
  function togglePop(btn, pop) {
    if (openPop && openPop.pop === pop) { closePop(true); return; }
    closePop(false); pop.hidden = false; btn.setAttribute("aria-expanded", "true"); openPop = { btn: btn, pop: pop };
    var f = $("a:not([hidden]),button", pop); if (f && doc.activeElement === btn && (btn.getAttribute("data-kb") === "1")) f.focus();
  }
  doc.addEventListener("click", function (ev) { if (openPop && !openPop.pop.contains(ev.target) && !openPop.btn.contains(ev.target)) closePop(false); });
  doc.addEventListener("keydown", function (ev) { if (String(ev.key || "") === "Escape") closePop(true); });

  /* ───── السمة ───── */
  function curTheme() { var t = doc.documentElement.getAttribute("data-theme"); return t === "light" || t === "dark" ? t : "auto"; }
  function paintTheme() { var t = curTheme(); $$("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-theme-set") === t ? "true" : "false"); }); }
  function setTheme(t) {
    doc.documentElement.setAttribute("data-theme", t);
    try { window.localStorage.setItem("sabyor_theme", t); } catch (e) { /* التخزين غير متاح: تبقى للجلسة الحالية فقط */ }
    paintTheme();
  }

  /* ───── بطاقة متجر ───── */
  function cell(label, iconName, valueNode, extra) {
    var c = el("div", "ws-cell"), lb = el("div", "lb"), vl = el("div", "vl");
    lb.appendChild(el("span", "", label)); if (iconName) lb.appendChild(ic(iconName));
    vl.appendChild(valueNode); if (extra) vl.appendChild(extra);
    c.appendChild(lb); c.appendChild(vl); return c;
  }
  function domState(s) {
    if (s.domain_status === "connected" || (s.domain_mode === "platform" && s.stage === "ready" && s.domain)) return "linked";
    if (s.domain_status === "requested" || s.domain_status === "dns_ready") return "pending";
    if (s.domain_status === "rejected") return "rejected";
    return "none";
  }
  function showMsg(card, text) {
    var m = $(".ws-msg", card); if (!m) { m = el("p", "ws-msg"); m.setAttribute("role", "alert"); card.insertBefore(m, $(".ws-acts", card)); }
    m.textContent = text;
  }
  function openErr(code) {
    var m = { not_found: "notFound", not_ready: "notReady", suspended: "suspended" }[code];
    return m ? tr("sites.openErr." + m) : A.errText(code);
  }
  function openStore(s, btn, card) {
    var span = $("span", btn), keep = span ? span.textContent : "";
    btn.disabled = true; if (span) span.textContent = tr("sites.act.opening");
    A.rpc("portal_site_open", { p_site: s.id }).then(function (r) {
      if (!r || !okOrigin(r.origin)) { var e = new Error("bad_origin"); e.code = "generic"; throw e; }
      store("set", LAST, s.id);
      window.location.assign(r.origin.replace(/\/+$/, "") + "/admin.html");
    }).catch(function (e) {
      btn.disabled = false; if (span) span.textContent = keep;
      var code = e && e.code ? e.code : "generic";
      if (code === "not_signed_in") { A.goLogin(); return; }
      showMsg(card, openErr(code));
      if (code === "not_found" || code === "not_ready" || code === "suspended") { notice = { id: s.id, text: openErr(code) }; load(true); }
    });
  }
  function cancelReq(s, card) {
    var ok = false; try { ok = window.confirm(tr("sites.act.cancelAsk")); } catch (e) { ok = false; }
    if (!ok) return;
    A.rpc("portal_cancel_request", { p_site: s.id }).then(function () { load(true); }).catch(function (e) {
      if (e && e.code === "not_signed_in") { A.goLogin(); return; }
      showMsg(card, A.errText(e && e.code ? e.code : "generic")); load(true);
    });
  }
  function link(cls, href, iconName, text, arrow) {
    var a = el("a", cls); a.href = href; if (iconName) a.appendChild(ic(iconName)); a.appendChild(el("span", "", text)); if (arrow) a.appendChild(ic("arrow", "go")); return a;
  }
  function moreMenu(s, card) {
    var box = el("div", "ws-more"), btn = el("button"), pop = el("div", "ws-pop");
    btn.type = "button"; btn.setAttribute("aria-haspopup", "true"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-label", tr("sites.act.more") + " — " + (s.name || "")); btn.appendChild(ic("dots"));
    pop.hidden = true;
    pop.appendChild(link("mi", acct("support"), "help", tr("sites.act.support")));
    if (s.stage === "ready" && okHost(s.domain)) { var v = link("mi", "https://" + s.domain, "ext", tr("sites.act.visit")); v.target = "_blank"; v.rel = "noopener noreferrer"; pop.appendChild(v); }
    if (s.stage === "review" || s.stage === "received" || s.stage === "waiting") {
      var x = el("button", "mi warn"); x.type = "button"; x.appendChild(ic("cross")); x.appendChild(el("span", "", tr("sites.act.cancel")));
      x.addEventListener("click", function () { closePop(false); cancelReq(s, card); }); pop.appendChild(x);
    }
    btn.addEventListener("click", function (ev) { togglePop(btn, pop); btn.setAttribute("data-kb", ev.detail === 0 ? "1" : "0"); });
    box.appendChild(btn); box.appendChild(pop); return box;
  }
  function storeCard(s) {
    var st = ST[s.stage] || ST.review, name = s.name || "";
    var card = el("article", "ws-card"); card.setAttribute("data-id", s.id); card.setAttribute("data-stage", s.stage);
    card.setAttribute("aria-label", name);
    if (store("get", LAST) === s.id) card.className += " is-last";

    var head = el("div", "ws-ch"), logo = el("span", "ws-logo"), id = el("div", "ws-id");
    var kdIc = ["digital", "web"].indexOf(s.kind) >= 0 ? (s.kind === "web" ? "globe" : "file") : s.kind === "physical" ? "box" : "store";
    logo.appendChild(ic(kdIc)); logo.setAttribute("aria-hidden", "true");
    id.appendChild(el("h3", "ws-name", name));
    if (s.domain) {
      var dm = el("p", "ws-dom"), bd = doc.createElement("bdi"); bd.setAttribute("dir", "ltr"); bd.textContent = s.domain;
      if (s.stage === "ready" && okHost(s.domain)) {
        var a = el("a"); a.href = "https://" + s.domain; a.target = "_blank"; a.rel = "noopener noreferrer"; a.setAttribute("aria-label", tr("sites.act.visit") + " — " + s.domain);
        a.appendChild(bd); a.appendChild(ic("ext")); dm.appendChild(a);
      } else dm.appendChild(bd);
      id.appendChild(dm);
    }
    var pill = el("span", "ws-pill t-" + st.t); pill.appendChild(ic(st.i)); pill.appendChild(el("span", "", tr("sites.status." + st.k)));
    head.appendChild(logo); head.appendChild(id); head.appendChild(pill); card.appendChild(head);

    if (s.stage === "waiting" && s.reason) { var rs = el("div", "ws-reason"); rs.appendChild(el("b", "", tr("sites.reason.label"))); rs.appendChild(el("p", "", s.reason)); card.appendChild(rs); }
    else if (s.stage === "suspended") { var r2 = el("div", "ws-reason bad"); r2.appendChild(el("p", "", tr("sites.reason.suspended"))); card.appendChild(r2); }
    else if (s.stage === "rejected") { var r3 = el("div", "ws-reason bad"); r3.appendChild(el("p", "", tr("sites.reason.rejected"))); card.appendChild(r3); }

    /* شريط المعلومات: حالة الموقع | الدومين | نوع المتجر | ⋯ */
    var info = el("div", "ws-info"); info.setAttribute("role", "group"); info.setAttribute("aria-label", name);
    var dot = el("i", "stdot" + (s.stage === "ready" ? " on" : s.stage === "suspended" ? " bad" : "")); dot.setAttribute("aria-hidden", "true");
    var siteTxt = s.stage === "ready" ? "online" : s.stage === "suspended" ? "suspended" : "offline";
    var c1 = cell(tr("sites.info.site"), null, el("span", "", tr("sites.site." + siteTxt)), dot);
    var ds = domState(s), dIc = ds === "linked" ? ic("check", "ok") : ds === "pending" ? ic("clock", "wait") : ic("cross", "no");
    var c2 = cell(tr("sites.info.domain"), "link", el("span", "", tr("sites.dom." + ds)), dIc);
    var kd = s.kind === "physical" || s.kind === "digital" || s.kind === "web" ? s.kind : "unknown";   // ask and unrecorded kinds stay "unknown": an unconfirmed kind is never shown
    var c3 = cell(tr("sites.info.kind"), kd === "digital" ? "file" : kd === "web" ? "globe" : "box", el("span", "", tr("sites.kind." + kd)));
    info.appendChild(c1); info.appendChild(c2); info.appendChild(c3); info.appendChild(moreMenu(s, card)); card.appendChild(info);
    if (st.k === "setup") card.appendChild(el("p", "ws-note", tr("sites.setupNote")));

    /* الأزرار: الرئيسي + الثانوي حسب المرحلة */
    var acts = el("div", "ws-acts");
    if (s.stage === "ready") {
      var ob = el("button", "btn primary"); ob.type = "button"; ob.appendChild(el("span", "", tr("sites.act.open"))); ob.appendChild(ic("arrow", "go"));
      ob.addEventListener("click", function () { openStore(s, ob, card); }); acts.appendChild(ob);
      acts.appendChild(link("btn sec", acct("sites"), "gear", tr("sites.act.settings")));
    } else if (s.stage === "review" || s.stage === "received" || s.stage === "provisioning") {
      acts.appendChild(link("btn line", acct("sites"), null, tr("sites.act.cont"), true));
      acts.appendChild(link("btn sec", acct("sites"), "gear", tr("sites.act.settingsSetup")));
    } else if (s.stage === "waiting") {
      acts.appendChild(link("btn primary", acct("support"), null, tr("sites.act.reply"), true));
      acts.appendChild(link("btn sec", acct("sites"), "gear", tr("sites.act.settingsSetup")));
    } else if (s.stage === "suspended") acts.appendChild(link("btn line", acct("support"), null, tr("sites.act.support"), true));
    else if (s.stage === "rejected") acts.appendChild(link("btn line", acct("support"), null, tr("sites.act.why"), true));
    if (acts.childNodes.length) card.appendChild(acts);
    return card;
  }

  /* ───── الرسم ───── */
  function state(kind, iconName, title, text, btn) {
    var d = el("div", "ws-state" + (kind ? " " + kind : "")), r = el("span", "ring"); r.appendChild(ic(iconName)); d.appendChild(r);
    d.appendChild(el("h3", "", title)); if (text) d.appendChild(el("p", "", text)); if (btn) d.appendChild(btn); return d;
  }
  function view() {
    var l = sites.filter(function (s) { return !q || (String(s.name || "") + " " + String(s.domain || "")).toLowerCase().indexOf(q) >= 0; });
    if (sortBy === "name") l.sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), LANG); });
    else if (sortBy === "status") l.sort(function (a, b) { return (RANK[a.stage] == null ? 9 : RANK[a.stage]) - (RANK[b.stage] == null ? 9 : RANK[b.stage]); });
    else l.sort(function (a, b) { return String(b.created_at || "").localeCompare(String(a.created_at || "")); });
    return l;
  }
  function paint() {
    closePop(false);
    list.setAttribute("aria-busy", "false"); list.textContent = "";
    var bell = $("[data-bell]"), dot = $("[data-bell-dot]");
    if (dot) dot.hidden = !(waiting > 0);
    if (bell) bell.setAttribute("aria-label", waiting > 0 ? fmt(tr("sites.bell.count"), waiting) : tr("sites.bell.none"));
    if (failed) {
      var rb = el("button", "btn primary"); rb.type = "button"; rb.appendChild(el("span", "", A.tr("ui.retry"))); rb.addEventListener("click", function () { load(false); });
      var st = state("bad", "alert", tr("sites.error.title"), tr("sites.error.text") + (failed !== "generic" && failed !== "network" ? " (" + A.errText(failed) + ")" : ""), rb);
      st.setAttribute("role", "alert");
      var ac = link("btn sec", acct(""), "user", tr("sites.menu.account")); st.appendChild(ac);
      list.appendChild(st); find.hidden = true; countEl.textContent = ""; if (createBtn) createBtn.hidden = false; return;
    }
    countEl.textContent = sites.length ? "(" + sites.length + ")" : "";
    find.hidden = sites.length < 2;
    if (createBtn) createBtn.hidden = !sites.length;
    if (!sites.length) {
      var cb = link("btn primary", acct("request"), "plus", tr("sites.createFirst")); cb.setAttribute("data-create-first", "");
      list.appendChild(state("", "store", tr("sites.empty.title"), tr("sites.empty.text"), cb)); return;
    }
    var v = view();
    if (!v.length) { list.appendChild(el("p", "ws-state", tr("sites.noMatch"))); return; }
    v.forEach(function (s) { list.appendChild(storeCard(s)); });
    if (notice) { var nc = $('.ws-card[data-id="' + notice.id + '"]', list); if (nc) showMsg(nc, notice.text); notice = null; }
  }
  function load(quiet) {
    if (!quiet) { list.setAttribute("aria-busy", "true"); }
    return A.rpc("portal_workspace").then(function (r) {
      sites = (r && r.sites) || []; waiting = Number(r && r.waiting) || 0; failed = null; paint();
    }).catch(function (e) {
      if (e && e.code === "not_signed_in") { A.goLogin(); return; }
      failed = (e && e.code) || "generic"; paint();
    });
  }

  /* ───── الإقلاع ───── */
  function init(s) {
    var mail = String(s.email || ""), who = $("[data-who]"), av = $("[data-av]");
    if (who) who.textContent = mail;
    if (av) { var local = mail.split("@")[0].replace(/[^A-Za-z0-9؀-ۿ]/g, ""); av.textContent = (local.slice(0, 2) || "•").toUpperCase(); }
    paintTheme();
    $$("[data-theme-set]").forEach(function (b) { b.addEventListener("click", function () { setTheme(b.getAttribute("data-theme-set")); }); });
    var me = $("#ws-me"), menu = $("#ws-menu");
    me.addEventListener("click", function (ev) { me.setAttribute("data-kb", ev.detail === 0 ? "1" : "0"); togglePop(me, menu); });
    var sb = $("[data-sort-btn]"), sm = $("[data-sort-menu]");
    if (sb && sm) sb.addEventListener("click", function (ev) { sb.setAttribute("data-kb", ev.detail === 0 ? "1" : "0"); togglePop(sb, sm); });
    if (sm) $$("[data-sort]", sm).forEach(function (b) {
      b.addEventListener("click", function () {
        sortBy = b.getAttribute("data-sort");
        $$("[data-sort]", sm).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        closePop(true); paint();
      });
    });
    var si = $("[data-search]"); if (si) si.addEventListener("input", function () { q = String(si.value || "").trim().toLowerCase(); paint(); });
    doc.addEventListener("click", function (ev) {
      var t = ev.target.closest ? ev.target.closest("[data-act],[data-panel]") : null; if (!t) return;
      if (t.hasAttribute("data-panel")) { if (A.openPanel && A.openPanel()) ev.preventDefault(); return; }
      if (t.getAttribute("data-act") === "signout") { t.disabled = true; A.signOut().then(function () { A.go("login"); }); }
    });
    /* حساب المدير/الموظف: رابط لوحة المنصة في القائمة فقط (دخوله إلى اللوحة يتحقق منه الخادم هناك) */
    A.rpc("staff_me").then(function (m) { if (m && m.role) { staff = true; var p = $("[data-panel]"); if (p) p.hidden = false; } }).catch(function () { /* غير موظف */ });
    if (!list) return;                                                    /* «مساحة عملي»: لا قائمة متاجر */
    window.addEventListener("pageshow", function (ev) { if (ev.persisted) load(true); });
    load(false);
  }
  A.session().then(function (s) { if (!s) { A.goLogin(); return; } init(s); });
})();
