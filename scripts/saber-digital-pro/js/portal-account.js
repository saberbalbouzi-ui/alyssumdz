/* SABER DIGITAL PRO — صفحة «حسابي» للتاجر: مواقعي / اطلب متجراً / الدعم.
   - كل ما يُعرض يأتي من دوال الخادم portal_* (لا يرى الحساب إلا ما يخصّه). DOM يُبنى بـtextContent فقط (لا innerHTML ببيانات المستخدم).
   - زر «افتح لوحة التحكم» رابط عادي إلى `origin` الذي يعيده الخادم، ولا يظهر إلا حين تكون المرحلة «ready» وأصلاً https صالحاً. لا ?next= ولا رموز في الرابط.
   - لا إنشاء وهمي: الطلب يبقى «قيد المراجعة» حتى يجهّز فريق الخدمة الموقع يدوياً ويفعّله. */
(function () {
  "use strict";
  var A = window.SDPAuth, doc = document;
  if (!A) return;
  var app = doc.getElementById("app");
  var LANG = A.meta("sdp-lang") || "en";
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var tr = A.tr;

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fmt(d) { try { return new Date(d).toLocaleDateString(LANG === "ar" ? "ar-DZ-u-nu-latn" : LANG, { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return ""; } }
  function okOrigin(o) { return typeof o === "string" && /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/i.test(o) && o.length < 200; }
  function fail(root, e) {
    var code = e && e.code ? e.code : "generic";
    if (code === "not_signed_in") { A.go("login"); return; }
    var m = $(".msg", root); if (m) { m.textContent = A.errText(code); m.hidden = false; m.className = "msg bad"; }
  }
  function clearMsg(root) { var m = $(".msg", root); if (m) { m.textContent = ""; m.hidden = true; } }

  var ROOT = null, tab = "sites";
  function setTab(name) {
    tab = name;
    $$("[data-tab]", ROOT).forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-tab") === name ? "true" : "false"); });
    $$("[data-view]", ROOT).forEach(function (v) { v.hidden = v.getAttribute("data-view") !== name; });
    if (name === "sites") loadSites(); else if (name === "support") loadTickets();
  }

  /* ───── مواقعي ───── */
  function siteCard(s) {
    var c = el("article", "site st-" + s.stage);
    var head = el("div", "site-h"); head.appendChild(el("h3", "", s.name || ""));
    head.appendChild(el("span", "badge st-" + s.stage, tr("account.stage." + s.stage) || s.stage)); c.appendChild(head);
    c.appendChild(el("p", "site-t", tr("account.stageText." + s.stage)));
    var meta = el("p", "site-m");
    if (s.created_at) meta.appendChild(el("span", "", tr("account.sites.requestedOn") + " " + fmt(s.created_at)));
    if (s.domain) { var d = el("span", "", tr("account.sites.domain") + " "); var b = doc.createElement("bdi"); b.setAttribute("dir", "ltr"); b.textContent = s.domain; d.appendChild(b); meta.appendChild(d); }
    if (meta.childNodes.length) c.appendChild(meta);
    var row = el("p", "row");
    if (s.stage === "ready" && okOrigin(s.origin)) {
      var a = el("a", "btn primary", tr("account.sites.open")); a.href = s.origin.replace(/\/+$/, "") + "/admin.html"; a.target = "_blank"; a.rel = "noopener noreferrer";
      row.appendChild(a); c.appendChild(row); c.appendChild(el("p", "note", tr("account.sites.ownerNote")));
      return c;
    }
    if (s.stage === "waiting") { var w = el("button", "btn out sm", tr("account.tabs.support")); w.type = "button"; w.addEventListener("click", function () { setTab("support"); }); row.appendChild(w); }
    if (s.stage === "review" || s.stage === "received" || s.stage === "waiting") {
      var x = el("button", "btn out sm danger", tr("account.sites.cancel")); x.type = "button";
      x.addEventListener("click", function () {
        if (!win_confirm(tr("account.sites.cancelAsk"))) return;
        x.disabled = true;
        A.rpc("portal_cancel_request", { p_site: s.id }).then(loadSites).catch(function (e) { x.disabled = false; fail($('[data-view="sites"]', ROOT), e); });
      });
      row.appendChild(x);
    }
    if (row.childNodes.length) c.appendChild(row);
    return c;
  }
  function win_confirm(t) { try { return window.confirm(t); } catch (e) { return false; } }
  function loadSites() {
    var v = $('[data-view="sites"]', ROOT), box = $('[data-list="sites"]', v); clearMsg(v);
    return A.rpc("portal_my_sites").then(function (r) {
      box.textContent = "";
      var list = (r && r.sites) || [];
      if (!list.length) {
        box.appendChild(el("p", "empty", tr("account.sites.empty")));
        var b = el("button", "btn primary", tr("account.sites.emptyCta")); b.type = "button"; b.addEventListener("click", function () { setTab("request"); });
        var p = el("p", "row"); p.appendChild(b); box.appendChild(p); return;
      }
      list.forEach(function (s) { box.appendChild(siteCard(s)); });
    }).catch(function (e) { fail(v, e); });
  }

  /* ───── اطلب متجراً ───── */
  function wireRequest() {
    var v = $('[data-view="request"]', ROOT), form = $("form", v), mode = form.elements.mode;
    var sync = function () { $$("[data-when]", form).forEach(function (d) { d.hidden = d.getAttribute("data-when").split(" ").indexOf(mode.value) < 0; }); };
    mode.addEventListener("change", sync); sync();
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); clearMsg(form);
      var name = String(form.elements.name.value || "").trim(), sub = String(form.elements.sub.value || "").trim().toLowerCase(), dom = String(form.elements.domain.value || "").trim().toLowerCase();
      if (name.length < 2) { A.showMsg(form, A.errText("bad_name"), "bad"); return; }
      var md = mode.value;
      if (md === "platform" && !/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(sub)) { A.showMsg(form, A.errText("bad_sub"), "bad"); return; }
      A.busy(form, true);
      A.rpc("portal_request_site", { p_name: name, p_sub: md === "platform" ? sub : null, p_kind: form.elements.kind.value, p_mode: md, p_domain: md === "platform" ? null : dom })
        .then(function () {
          A.busy(form, false); form.reset(); sync(); setTab("sites");
          var sv = $('[data-view="sites"]', ROOT), m = $(".msg", sv); if (m) { m.textContent = tr("account.request.sent"); m.hidden = false; m.className = "msg ok"; }
        }).catch(function (e) { A.busy(form, false); fail(form, e); });
    });
  }

  /* ───── الدعم ───── */
  function ticketCard(t) {
    var c = el("article", "tk"); var h = el("div", "site-h");
    var tt = el("h3", "", "#" + t.num + " · " + (t.subject || "")); h.appendChild(tt);
    h.appendChild(el("span", "badge tk-" + t.status, tr("account.support.status." + t.status) || t.status)); c.appendChild(h);
    (t.messages || []).forEach(function (m) {
      var mine = m.author === "customer", b = el("div", "bub " + (mine ? "me" : "them"));
      b.appendChild(el("b", "", mine ? tr("account.support.you") : tr("account.support.team")));
      b.appendChild(el("p", "", m.body || "")); if (m.created_at) b.appendChild(el("small", "", fmt(m.created_at)));
      c.appendChild(b);
    });
    var closed = t.status === "resolved" || t.status === "rejected";
    if (!closed) {
      var f = el("form", "af rep"); f.setAttribute("novalidate", "novalidate");
      var m = el("div", "msg"); m.hidden = true; m.setAttribute("role", "alert"); f.appendChild(m);
      var ta = el("textarea"); ta.name = "body"; ta.rows = 2; ta.maxLength = 2000; ta.setAttribute("aria-label", tr("account.support.reply")); f.appendChild(ta);
      var sb = el("button", "btn out sm", tr("account.support.replySend")); sb.type = "submit"; f.appendChild(sb);
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); var body = String(ta.value || "").trim(); if (!body) return;
        sb.disabled = true;
        A.rpc("portal_ticket_reply", { p_ticket: t.id, p_body: body }).then(loadTickets).catch(function (e) { sb.disabled = false; fail(f, e); });
      });
      c.appendChild(f);
    }
    return c;
  }
  function loadTickets() {
    var v = $('[data-view="support"]', ROOT), box = $('[data-list="tickets"]', v);
    return A.rpc("portal_my_tickets").then(function (r) {
      box.textContent = ""; var list = (r && r.tickets) || [];
      if (!list.length) { box.appendChild(el("p", "empty", tr("account.support.empty"))); return; }
      list.forEach(function (t) { box.appendChild(ticketCard(t)); });
    }).catch(function (e) { fail(v, e); });
  }
  function wireSupport() {
    var form = $('[data-form="ticket"]', ROOT);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); clearMsg(form);
      var subj = String(form.elements.subject.value || "").trim();
      if (subj.length < 2) { A.showMsg(form, A.errText("bad_subject"), "bad"); return; }
      A.busy(form, true);
      A.rpc("portal_open_ticket", { p_kind: form.elements.kind.value, p_subject: subj, p_body: String(form.elements.body.value || "").trim(), p_site: null })
        .then(function () { A.busy(form, false); form.reset(); A.showMsg(form, tr("account.support.sent"), "ok"); loadTickets(); })
        .catch(function (e) { A.busy(form, false); fail(form, e); });
    });
  }

  /* ───── الإقلاع ───── */
  /* رابط عميق من «مساحة عملك»: account/#request أو #support أو #sites (تبويب فقط؛ لا بيانات في الرابط) */
  function startTab() { var h = String(location.hash || "").replace(/^#/, ""); return h === "request" || h === "support" || h === "sites" ? h : "sites"; }
  A.session().then(function (s) {
    if (!s) { A.go("login"); return; }
    ROOT = A.mountTemplate("t-account"); if (!ROOT) return;
    var who = $("[data-who]", ROOT); if (who) who.textContent = s.email || "";
    $$("[data-tab]", ROOT).forEach(function (b) { b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); }); });
    ROOT.addEventListener("click", function (ev) {
      var pn = ev.target.closest ? ev.target.closest("[data-panel]") : null;
      if (pn && A.openPanel && A.openPanel()) { ev.preventDefault(); return; }
      var b = ev.target.closest ? ev.target.closest("[data-act]") : null; if (!b) return;
      var act = b.getAttribute("data-act");
      if (act === "signout") { b.disabled = true; A.signOut().then(function () { A.go("login"); }); }
      else if (act === "refresh") { loadSites(); }
    });
    wireRequest(); wireSupport();
    /* حساب المدير/الموظف: بطاقة «افتح لوحة التحكم» بدل «مواقعي»؛ الدخول إلى اللوحة نفسها بحساب المدير داخلها (جلسة اللوحة منفصلة عن جلسة البوابة) */
    A.rpc("staff_me").then(function (me) {
      if (me && me.role) { $("[data-staff]", ROOT).hidden = false; $("[data-cust]", ROOT).hidden = true; var h = $(".ac-h", ROOT); if (h) h.hidden = true; return; }
      setTab(startTab());
    }).catch(function (e) { if (e && e.code === "not_signed_in") { A.go("login"); return; } setTab(startTab()); });
  });
})();
