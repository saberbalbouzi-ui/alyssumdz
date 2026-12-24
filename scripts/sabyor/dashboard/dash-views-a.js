/* أقسام لوحة المدير (1): نظرة عامة، التجار والحسابات، المواقع والنطاقات. تُحمَّل قبل dashboard.js وتسجّل نفسها في SBD.V. */
(function () {
  "use strict";
  var SBD = window.SBD = window.SBD || {}; SBD.V = SBD.V || {};
  var A = null, $ = function (id) { return document.getElementById(id); };
  function ctx() { if (!A) { A = SBD.A; } return SBD; }
  var V = SBD.V;
  var iso = function (d) { return d ? new Date(d + "T00:00:00Z").toISOString() : null; };
  var dval = function (d) { return d ? String(d).slice(0, 10) : ""; };
  SBD.iso = iso; SBD.dval = dval;
  function P() { return SBD; }

  /* ───── نظرة عامة: جداول انتباه مضغوطة فقط (بلا مخططات ولا بطاقات أرقام) ───── */
  V.overview = {
    title: SBD.T("نظرة عامة"),
    load: async function () {
      var d = SBD.db, R = await Promise.all([d.rpc("saas_stats", { p_days: 30 }), d.rpc("saas_stats2").catch(function () { return {}; }), SBD.loadCore()]);
      SBD.ov = { st: R[0], s2: R[1] || {} };
    },
    render: function () {
      var S = SBD.S, t = SBD.t, esc = SBD.esc, st = SBD.ov.st, s2 = SBD.ov.s2, by = (st.sites && st.sites.by_status) || {}, tk = st.tickets || {}, cu = st.customers || {};
      var req = S.si.filter(function (s) { return s.status === "requested" || s.status === "provisioning"; });
      var closing = S.si.filter(function (s) { return s.status === "active" && s.sub_ends_at && new Date(s.sub_ends_at) < new Date(Date.now() + 7 * 864e5); });
      var dele = S.si.filter(function (s) { return s.status === "deleting"; });
      var h = SBD.head(esc(t("نظرة عامة")), esc(t("{a} تاجر · {b} موقع غير محذوف · {c} نشط · {d} إشعار فاشل", { a: SBD.num(cu.total), b: SBD.num(st.sites && st.sites.total), c: SBD.num(by.active || 0), d: SBD.num(s2.failed_notices || 0) })));
      function sec(title, ic, rows, cols, empty) { return SBD.card(title, ic, SBD.table(cols, rows, empty)); }
      var sr = function (s) { return '<tr class="row" tabindex="0" data-go="#/sites/' + esc(s.id) + '"><td class="b">' + esc(s.name) + "</td><td>" + esc(SBD.custName(s.customer_id)) + "</td><td>" + SBD.statusPill(SBD.ST_SITE, SBD.CL_SITE, s.status) + "</td><td>" + SBD.fday(s.sub_ends_at || s.deletion_at || s.created_at) + "</td></tr>"; };
      var cols = [t("الموقع"), t("التاجر"), t("الحالة"), t("التاريخ")];
      h += '<div class="g2">' + sec(t("طلبات مواقع بانتظار الإجراء"), "layers", req.map(sr), cols, t("لا طلبات معلّقة")) + sec(t("اشتراكات تنتهي خلال 7 أيام"), "cal", closing.map(sr), cols, t("لا اشتراكات قريبة الانتهاء")) + "</div>";
      h += '<div class="g2">' + sec(t("مواقع قيد الحذف"), "warn", dele.map(sr), cols, t("لا مواقع قيد الحذف")) + SBD.card(t("بلاغات وإشعارات"), "bell",
        '<ul class="kv"><li><span>' + esc(t("تذاكر غير مقروءة")) + '</span><a href="#/wallets/billing">' + SBD.num(tk.unread || 0) + '</a></li><li><span>' + esc(t("إشعارات بانتظار الإرسال")) + '</span><a href="#/notices">' + SBD.num(s2.pending_notices || 0) + '</a></li><li><span>' + esc(t("إشعارات فاشلة")) + '</span><a href="#/notices">' + SBD.num(s2.failed_notices || 0) + '</a></li><li><span>' + esc(t("مواقع موقوفة")) + '</span><a href="#/sites">' + SBD.num(s2.suspended || 0) + '</a></li><li><span>' + esc(t("مواقع بنطاق مستقل")) + '</span><a href="#/sites/domains">' + SBD.num((st.sites && st.sites.own_domains) || 0) + "</a></li></ul>") + "</div>";
      if (!S.tn.tenancy) h += SBD.note("<b>" + esc(t("وحدة المستأجرين غير مطبّقة على قاعدة البيانات هذه:")) + "</b> " + esc(t("حدود الباقات ودورة حياة المواقع والمقبض لا تعمل هنا، وسجل التدقيق يتطلب ملف admin-console.sql.")));
      if (!S.tn.audit) h += SBD.note("<b>" + esc(t("سجل التدقيق غير مفعّل:")) + "</b> " + esc(t("تعديلات المدير لا تُسجَّل قبل تطبيق admin-console.sql بموافقة صريحة.")));
      return h;
    }
  };

  /* ───── التجار والحسابات ───── */
  function custForm(c) {
    var t = SBD.t, f = SBD.field, S = SBD.S;
    return '<div class="fg">' + f(t("الاسم"), "name", c.name || "") + f(t("البريد الإلكتروني"), "email", c.email || "", "email", { ltr: 1 }) + f(t("الهاتف"), "phone", c.phone || "", "text", { ltr: 1 }) +
      f(t("الباقة"), "plan", c.plan || "free", "select", { options: SBD.planOpts() }) + f(t("الحالة"), "status", c.status || "active", "select", { options: SBD.opts(SBD.ST_CUST), ro: c.id && SBD.protectedCust(c) ? 1 : 0 }) +
      (S.tn.tenancy ? f(t("حدّ مواقع خاص (اتركه فارغاً لحدّ الباقة)"), "sites_limit_override", c.sites_limit_override == null ? "" : c.sites_limit_override, "number", { min: 0 }) : "") +
      f(t("ملاحظات داخلية"), "notes", c.notes || "", "textarea") + "</div>";
  }
  function custRow(c) { return c; }
  V.accounts = {
    title: SBD.T("التجار والحسابات"),
    load: function () { return SBD.loadCore(); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S;
      if (cur.a) return V.accounts.detail(cur.a);
      var acts = '<button class="btn" type="button" data-a="cust-new">' + SBD.icon("plus") + "<span>" + esc(t("تاجر جديد")) + "</span></button>";
      var cols = [
        { h: t("الاسم"), f: function (c) { return esc(c.name); }, c: function (c) { return c.name; }, cls: "b" },
        { h: t("البريد"), f: function (c) { return SBD.ltr(c.email || "—"); }, c: function (c) { return c.email; } },
        { h: t("الهاتف"), f: function (c) { return SBD.ltr(c.phone || "—"); }, c: function (c) { return c.phone; } },
        { h: t("تاريخ التسجيل"), f: function (c) { return SBD.fday(c.created_at); }, c: function (c) { return c.created_at; } },
        { h: t("الحالة"), f: function (c) { return SBD.statusPill(SBD.ST_CUST, SBD.CL_CUST, c.status); }, c: function (c) { return c.status; } },
        { h: t("المواقع"), f: function (c) { return SBD.num(SBD.siteCount(c.id)); }, c: function (c) { return SBD.siteCount(c.id); } }
      ];
      return SBD.head(esc(t("التجار والحسابات")), esc(t("أصحاب الحسابات: بيانات التواصل والحالة وعدد المواقع. الحذف غير مدعوم: يُوقَف الحساب فقط حفاظاً على الطلبات والسجلات.")), acts) +
        SBD.list("accounts", S.cu, { cols: cols, q: function (c) { return [c.name, c.email, c.phone, c.handle, c.id].join(" "); }, ph: t("بحث بالاسم أو البريد أو الهاتف أو المعرّف…"), go: function (c) { return "#/accounts/" + c.id; }, file: "accounts", empty: t("لا تجار بعد"),
          filters: [{ k: "status", label: t("كل الحالات"), opts: SBD.opts(SBD.ST_CUST), test: function (c, v) { return c.status === v; } }] });
    },
    detail: function (id) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, c = SBD.byId(S.cu, id);
      if (!c) return SBD.head(esc(t("حساب غير موجود")), "", "", ["#/accounts", t("التجار والحسابات")]);
      var sites = S.si.filter(function (s) { return s.customer_id === c.id; });
      var tks = (SBD.rel.tickets || []).filter(function (x) { return x.customer_id === c.id; });
      var ev = (SBD.rel.events || []).filter(function (x) { return x.customer_id === c.id; }).slice(0, 12);
      var susp = c.status === "suspended";
      var lock = SBD.protectedCust(c), acts = lock ? '<span class="pill ok">' + esc(t("محمي")) + "</span>" : '<button class="btn g" type="button" data-a="cust-status" data-v="' + esc(c.id) + "|" + (susp ? "active" : "suspended") + '">' + esc(susp ? t("إعادة تفعيل الحساب") : t("إيقاف الحساب")) + "</button>";
      var h = SBD.head(esc(c.name) + " " + SBD.statusPill(SBD.ST_CUST, SBD.CL_CUST, c.status), esc(t("المعرّف")) + " " + SBD.ltr(c.handle || SBD.short(c.id)) + " · " + esc(t("سُجّل")) + " " + esc(SBD.fday(c.created_at)), acts, ["#/accounts", t("التجار والحسابات")]);
      if (lock) h += '<p class="note">' + SBD.lockNote() + "</p>";
      h += '<div class="g2">' + SBD.card(t("بيانات الحساب"), "users", custForm(c) + '<div class="act"><button class="btn" type="button" data-a="cust-save" data-v="' + esc(c.id) + '">' + SBD.icon("save") + "<span>" + esc(t("حفظ التعديلات")) + "</span></button></div>", { form: "cust" });
      var sx = sites.map(function (s) {
        return '<details class="sx"><summary><span class="nm">' + esc(s.name) + "</span>" + SBD.statusPill(SBD.ST_SITE, SBD.CL_SITE, s.status) + '<span class="mut sm">' + SBD.ltr(SBD.hostOf(s) || "—") + "</span></summary>" +
          '<div class="act"><a class="btn g sm" href="#/sites/' + esc(s.id) + '">' + esc(t("صفحة الموقع")) + "</a></div>" + SBD.siteCards(s, true) + "</details>";
      }).join("");
      h += SBD.card(t("مواقع التاجر") + " (" + sites.length + ")", "globe", (sx || '<p class="mut">' + esc(t("لا مواقع لهذا التاجر")) + "</p>") + '<div class="act"><button class="btn g sm" type="button" data-a="site-new" data-v="' + esc(c.id) + '">' + SBD.icon("plus") + "<span>" + esc(t("موقع جديد لهذا التاجر")) + "</span></button></div>");
      h += '<div class="g2">' + SBD.card(t("تذاكر الحساب") + " (" + tks.length + ")", "bell", SBD.table([t("الرقم"), t("النوع"), t("الحالة"), t("الموضوع")], tks.slice(0, 10).map(function (x) { return "<tr><td>#" + esc(x.num) + "</td><td>" + esc(x.kind) + "</td><td>" + esc(SBD.lbl(SBD.ST_TK, x.status)) + '</td><td class="b">' + esc(x.subject) + "</td></tr>"; }), t("لا تذاكر"))) + "</div>";
      h += SBD.card(t("آخر أحداث الحساب"), "pulse", ev.length ? SBD.table([t("الوقت"), t("الحدث"), t("الفاعل")], ev.map(function (e) { return "<tr><td>" + esc(SBD.fmt(e.created_at)) + "</td><td>" + esc(e.kind) + "</td><td>" + esc(e.actor) + "</td></tr>"; })) : '<p class="mut">' + esc(SBD.S.tn.events ? t("لا أحداث مسجّلة") : t("سجل الأحداث غير مفعّل في قاعدة البيانات")) + "</p>");
      return h;
    }
  };
  /* بيانات علاقية تُحمَّل عند الحاجة */
  SBD.rel = { tickets: [], events: [], usage: [], audit: [], outbox: [], sorders: [] };
  SBD.credits = function (cid) { var a = 0, b = 0; SBD.S.si.forEach(function (s) { if (s.customer_id === cid) { a += s.ai_text_left || 0; b += s.ai_image_left || 0; } }); return { t: a, i: b }; };
  SBD.loadRel = async function (what) {
    var d = SBD.db, jobs = [];
    if (what.indexOf("tickets") >= 0) jobs.push(d.sel("saas_tickets", { select: "*", order: "created_at.desc", limit: 500 }).then(function (r) { SBD.rel.tickets = r; }));
    if (what.indexOf("events") >= 0 && SBD.S.tn.events) jobs.push(d.sel("saas_site_events", { select: "*", order: "created_at.desc", limit: 500 }).then(function (r) { SBD.rel.events = r; }));
    if (what.indexOf("usage") >= 0) jobs.push(d.sel("saas_ai_usage", { select: "*", order: "at.desc", limit: 1000 }).then(function (r) { SBD.rel.usage = r; }));
    if (what.indexOf("audit") >= 0 && SBD.S.tn.audit) jobs.push(d.sel("saas_admin_audit", { select: "*", order: "at.desc", limit: 500 }).then(function (r) { SBD.rel.audit = r; }));
    if (what.indexOf("outbox") >= 0) jobs.push(d.sel("saas_outbox", { select: "*", order: "created_at.desc", limit: 500 }).then(function (r) { SBD.rel.outbox = r; }));
    if (what.indexOf("sorders") >= 0 && SBD.S.tn.sorders) jobs.push(d.sel("saas_service_orders", { select: "*", order: "created_at.desc", limit: 1000 }).then(function (r) { SBD.rel.sorders = r; }));
    await Promise.all(jobs);
  };
  V.accounts.load = async function (cur) { await SBD.loadCore(); if (cur.a) await SBD.loadRel(["tickets", "events"]); };

  var AC = SBD.A;
  AC["cust-new"] = function () {
    var t = SBD.t, esc = SBD.esc;
    SBD.modal("<h3>" + esc(t("تاجر جديد")) + '</h3><div data-form="cust">' + custForm({}) + '</div><div class="act"><button class="btn" type="button" data-a="cust-create">' + esc(t("إنشاء")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  function custBody(g) { var o = { name: g.name, email: g.email || null, phone: g.phone || null, plan: g.plan, status: g.status, notes: g.notes || "" }; if (SBD.S.tn.tenancy && "sites_limit_override" in g) o.sites_limit_override = SBD.nz(g.sites_limit_override); return o; }
  AC["cust-create"] = async function () {
    var g = SBD.vals($("mbox")); if (!g.name) return SBD.toast(SBD.t("اسم التاجر مطلوب"), "", true);
    var r = await SBD.db.ins("saas_customers", custBody(g)); SBD.closeModal(); await SBD.loadCore(); SBD.toast(SBD.t("أُنشئ التاجر")); location.hash = "#/accounts/" + r[0].id; SBD.draw();
  };
  AC["cust-save"] = async function (id, el) {
    var g = SBD.vals(el.closest("[data-form]")); if (!g.name) return SBD.toast(SBD.t("اسم التاجر مطلوب"), "", true);
    var body = custBody(g); if (SBD.protectedCust(SBD.byId(SBD.S.cu, id))) delete body.status;
    await SBD.db.upd("saas_customers", "id", id, body); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("حُفظت بيانات الحساب"));
  };
  AC["cust-status"] = async function (v) {
    var p = v.split("|"), c = SBD.byId(SBD.S.cu, p[0]), to = p[1];
    if (SBD.protectedCust(c)) return SBD.toast(SBD.lockText(), "", true);
    var ok = await SBD.confirmBox(to === "suspended" ? SBD.t("سيُوقَف حساب «{n}». لا يُحذف شيء، ويمكن إعادة التفعيل في أي وقت.", { n: c.name }) : SBD.t("سيُعاد تفعيل حساب «{n}».", { n: c.name }), { danger: to === "suspended", ok: to === "suspended" ? SBD.t("إيقاف الحساب") : SBD.t("إعادة التفعيل") });
    if (!ok) return; await SBD.db.upd("saas_customers", "id", p[0], { status: to }); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("تم تحديث حالة الحساب"));
  };
  AC.topup = function (sid) {
    var t = SBD.t, esc = SBD.esc, s = SBD.byId(SBD.S.si, sid);
    SBD.modal("<h3>" + esc(t("شحن رصيد الذكاء")) + " — " + esc(s.name) + '</h3><p class="mut">' + esc(t("الرصيد الحالي: نصوص {a} · صور {b}", { a: SBD.num(s.ai_text_left), b: SBD.num(s.ai_image_left) })) + '</p><div class="fg">' + SBD.field(t("نصوص (تُضاف)"), "tx", "0", "number", { min: 0 }) + SBD.field(t("صور (تُضاف)"), "im", "0", "number", { min: 0 }) + '</div><div class="act"><button class="btn" type="button" data-a="topup-do" data-v="' + esc(sid) + '">' + esc(t("شحن")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  AC["topup-do"] = async function (sid) {
    var g = SBD.vals($("mbox")), a = Math.max(0, parseInt(g.tx, 10) || 0), b = Math.max(0, parseInt(g.im, 10) || 0); if (!a && !b) return SBD.toast(SBD.t("أدخل كمية للشحن"), "", true);
    var s = SBD.byId(SBD.S.si, sid), ok = await SBD.confirmBox(SBD.t("سيُضاف {a} نصوص و{b} صور إلى رصيد «{n}».", { a: a, b: b, n: s.name }), { ok: SBD.t("شحن") }); if (!ok) return;
    await SBD.db.rpc("saas_ai_topup", { p_site: sid, p_text: a, p_image: b }); SBD.closeModal(); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("تم الشحن"));
  };

  /* ───── المواقع والنطاقات ───── */
  var SVC = [["order_confirm", SBD.T("تأكيد الطلبات التلقائي")]];
  V.sites = {
    title: SBD.T("المواقع والنطاقات"),
    load: async function (cur) { await SBD.loadCore(); if (cur.a && cur.a !== "domains") await SBD.loadRel(["tickets", "events"]); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S;
      if (cur.a && cur.a !== "domains") return V.sites.detail(cur.a);
      var tab = cur.a || "", acts = '<button class="btn" type="button" data-a="site-new">' + SBD.icon("plus") + "<span>" + esc(t("موقع جديد")) + "</span></button>";
      var h = SBD.head(esc(t("المواقع والنطاقات")), esc(t("كل المواقع ونطاقاتها. اختر موقعاً لفتح صفحة إدارته الكاملة.")), acts) + SBD.tabs("sites", [["", t("المواقع"), "globe"], ["domains", t("النطاقات"), "layers"]], tab);
      if (tab === "domains") {   /* ربط النطاقات المستقلة فقط (DNS/Cloudflare/SSL)؛ هوية الموقع وصاحبه في تبويب «المواقع» */
        var cols = [
          { h: t("الموقع"), f: function (s) { return esc(s.name); }, c: function (s) { return s.name; }, cls: "b" },
          { h: t("النطاق المستقل"), f: function (s) { return SBD.ltr(s.domain || "—"); }, c: function (s) { return s.domain; } },
          { h: t("حالة الربط"), f: function (s) { return SBD.pill(SBD.lbl(SBD.DS, s.domain_status), SBD.CL_DS[s.domain_status]); }, c: function (s) { return s.domain_status; } },
          { h: "Cloudflare", f: function (s) { return esc(s.cf_status || "—"); }, c: function (s) { return s.cf_status; } }, { h: "SSL", f: function (s) { return esc(s.ssl_status || "—"); }, c: function (s) { return s.ssl_status; } }];
        return h + SBD.list("domains", S.si.filter(function (s) { return s.status !== "deleted" && s.domain_mode === "own"; }), { cols: cols, q: function (s) { return [s.name, s.domain].join(" "); }, go: function (s) { return "#/sites/" + s.id; }, file: "domains", ph: t("بحث بالنطاق أو اسم الموقع…"), empty: t("لا نطاقات مستقلة بعد"),
          filters: [{ k: "ds", label: t("كل حالات الربط"), opts: SBD.opts(SBD.DS), test: function (s, v) { return s.domain_status === v; } }] });
      }
      var cols2 = [
        { h: t("الموقع"), f: function (s) { return esc(s.name); }, c: function (s) { return s.name; }, cls: "b" }, { h: t("التاجر المالك"), f: function (s) { return esc(SBD.custName(s.customer_id)); }, c: function (s) { return SBD.custName(s.customer_id); } },
        { h: t("العنوان الافتراضي"), f: function (s) { return SBD.ltr(s.sub ? s.sub + ".sabyor.com" : (s.host || "—")); }, c: function (s) { return s.sub; } },
        { h: t("النطاق المستقل"), f: function (s) { return SBD.ltr(s.domain_mode === "own" ? (s.domain || "—") : "—"); }, c: function (s) { return s.domain; } },
        { h: t("حالة الربط"), f: function (s) { return s.domain_mode === "own" ? SBD.pill(SBD.lbl(SBD.DS, s.domain_status), SBD.CL_DS[s.domain_status]) : "—"; }, c: function (s) { return s.domain_mode === "own" ? s.domain_status : ""; } },
        { h: t("الحالة"), f: function (s) { return SBD.statusPill(SBD.ST_SITE, SBD.CL_SITE, s.status); }, c: function (s) { return s.status; } }];
      return h + SBD.list("sites", S.si, { cols: cols2, q: function (s) { return [s.name, s.sub, s.domain, SBD.custName(s.customer_id)].join(" "); }, go: function (s) { return "#/sites/" + s.id; }, file: "sites", ph: t("بحث باسم الموقع أو العنوان أو التاجر…"), empty: t("لا مواقع بعد"),
        filters: [{ k: "status", label: t("كل الحالات"), opts: SBD.opts(SBD.ST_SITE), test: function (s, v) { return s.status === v; } }] });
    },
    detail: function (id) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, s = SBD.byId(S.si, id), f = SBD.field;
      if (!s) return SBD.head(esc(t("موقع غير موجود")), "", "", ["#/sites", t("المواقع والنطاقات")]);
      var sv = s.services || {}, tn = S.tn.tenancy, deleting = s.status === "deleting";
      var lock = SBD.protectedSite(s);
      var acts = lock ? '<span class="pill ok">' + esc(t("محمي")) + "</span>" : (s.status !== "active" && s.status !== "deleting" ? '<button class="btn" type="button" data-a="site-state" data-v="' + esc(s.id) + '|active">' + esc(t("تفعيل الموقع")) + "</button>" : "") +
        (s.status === "active" ? '<button class="btn g" type="button" data-a="site-state" data-v="' + esc(s.id) + '|suspended">' + esc(t("إيقاف الموقع")) + "</button>" : "") +
        (deleting ? '<button class="btn" type="button" data-a="site-state" data-v="' + esc(s.id) + '|active">' + esc(t("إلغاء الحذف وإعادة التفعيل")) + "</button>" : (s.status !== "deleted" ? '<button class="btn r" type="button" data-a="site-state" data-v="' + esc(s.id) + '|deleting">' + esc(t("جدولة الحذف")) + "</button>" : ""));
      var h = SBD.head(esc(s.name) + " " + SBD.statusPill(SBD.ST_SITE, SBD.CL_SITE, s.status), esc(t("التاجر")) + ': <a href="#/accounts/' + esc(s.customer_id || "") + '">' + esc(SBD.custName(s.customer_id)) + "</a> · " + SBD.ltr(SBD.hostOf(s) || "—"), acts, ["#/sites", t("المواقع والنطاقات")]);
      if (lock) h += '<p class="note">' + SBD.lockNote() + "</p>";
      h += SBD.siteCards(s);
      return h;
    }
  };
  /* بطاقات إعدادات موقع واحد (الهوية والباقة، النطاقات، الاشتراك، الخدمات وAPI والرصيد). تُعرَض في صفحة الموقع وداخل بطاقة التاجر؛ lite = بلا أحداث/تذاكر (تُعرَض على مستوى التاجر) */
  SBD.siteCards = function (s, lite) {
    var t = SBD.t, esc = SBD.esc, S = SBD.S, f = SBD.field, sv = s.services || {}, tn = S.tn.tenancy;
      var ident = '<div class="fg">' + f(t("اسم الموقع"), "name", s.name) + f(t("العنوان اللاتيني (النطاق الفرعي)"), "sub", s.sub || "", "text", { ltr: 1, ro: tn, hint: tn ? t("يُغيَّر عبر مسار إعادة التسمية لحفظ تحويل 301 وحجز العنوان القديم") : "" }) +
        f(t("الباقة"), "plan", s.plan || "", "select", { options: SBD.planOpts(true) }) + f(t("ملاحظات داخلية"), "notes", s.notes || "", "textarea") + "</div>";
      var dom = '<div class="fg">' + f(t("نوع النطاق"), "domain_mode", s.domain_mode, "select", { options: SBD.opts(SBD.DM) }) + f(t("النطاق المستقل"), "domain", s.domain || "", "text", { ltr: 1 }) + f(t("حالة الربط"), "domain_status", s.domain_status, "select", { options: SBD.opts(SBD.DS) }) +
        f("Cloudflare", "cf_status", s.cf_status || "", "text", { ro: 1, ltr: 1 }) + f("SSL", "ssl_status", s.ssl_status || "", "text", { ro: 1, ltr: 1 }) + "</div>" + SBD.note(esc(t("فحص DNS وإصدار SSL يتمّان خارج اللوحة؛ الحقول المعروضة للقراءة فقط. تغيير حالة الربط يدوياً يلزم تأكيد التحقق أولاً.")));
      var sub = '<div class="fg">' + f(t("ينتهي الاشتراك"), "sub_ends_at", SBD.dval(s.sub_ends_at), "date") + f(t("تمديد حتى"), "extended_until", SBD.dval(s.extended_until), "date") + f(t("سبب الإغلاق"), "closed_reason", s.closed_reason || "") + "</div>" +
        (tn ? '<ul class="kv"><li><span>' + esc(t("آخر نشاط إداري")) + "</span><b>" + esc(SBD.fmt(s.last_admin_activity_at)) + "</b></li><li><span>" + esc(t("تنبيه الخمول")) + "</span><b>" + esc(SBD.fmt(s.inactivity_notice_at)) + "</b></li><li><span>" + esc(t("إنذار نهائي")) + "</span><b>" + esc(SBD.fmt(s.final_warning_at)) + "</b></li><li><span>" + esc(t("مؤهَّل للحذف")) + "</span><b>" + esc(SBD.fmt(s.delete_eligible_at)) + "</b></li><li><span>" + esc(t("التزامات معلّقة")) + "</span><b>" + SBD.num(s.open_obligations) + "</b></li></ul>" : "") +
        (s.deletion_at ? '<p class="warn">' + esc(t("موعد الحذف: {d}", { d: SBD.fday(s.deletion_at) })) + "</p>" : "");
      var svc = SVC.map(function (x) { return SBD.tog(t(x[1]), "svc_" + x[0], !!sv[x[0]]); }).join("");
      var api = '<div class="fg">' + f(t("وضع API"), "api_mode", s.api_mode, "select", { options: SBD.opts(SBD.APIM) }) + "</div>";
      var o = '<div class="g2" data-form="site">' + SBD.card(t("الهوية والباقة"), "globe", ident) + SBD.card(t("النطاقات"), "layers", dom) + "</div>";
      o += '<div class="g2" data-form="site2">' + SBD.card(t("الاشتراك ودورة الحياة"), "cal", sub) + SBD.card(t("الخدمات وAPI"), "code", api + svc + '<ul class="kv"><li><span>' + esc(t("رمز API")) + "</span>" + SBD.ltr(s.api_token ? "••••" + String(s.api_token).slice(-4) : "—") + '</li><li><span>' + esc(t("رصيد نصوص / صور")) + "</span><b>" + SBD.num(s.ai_text_left) + " / " + SBD.num(s.ai_image_left) + '</b></li></ul><div class="act"><button class="btn g sm" type="button" data-a="reveal" data-v="' + esc(s.id) + '">' + SBD.icon("eye") + "<span>" + esc(t("إظهار الرمز")) + '</span></button><button class="btn g sm" type="button" data-a="rotate" data-v="' + esc(s.id) + '">' + SBD.icon("refresh") + "<span>" + esc(t("تدوير الرمز")) + '</span></button><button class="btn g sm" type="button" data-a="topup" data-v="' + esc(s.id) + '">' + SBD.icon("wallet") + "<span>" + esc(t("شحن رصيد")) + "</span></button></div>") + "</div>";
      o += '<div class="act sticky"><button class="btn" type="button" data-a="site-save" data-v="' + esc(s.id) + '">' + SBD.icon("save") + "<span>" + esc(t("حفظ التعديلات")) + "</span></button></div>";
    if (!lite) {
      var ev = (SBD.rel.events || []).filter(function (e) { return e.site_id === s.id; }).slice(0, 15), tk = (SBD.rel.tickets || []).filter(function (x) { return x.site_id === s.id; }).slice(0, 10);
      o += kindCard(s);
      o += '<div class="g2">' + SBD.card(t("أحداث الموقع"), "pulse", ev.length ? SBD.table([t("الوقت"), t("الحدث"), t("الفاعل")], ev.map(function (e) { return "<tr><td>" + esc(SBD.fmt(e.created_at)) + "</td><td>" + esc(e.kind) + "</td><td>" + esc(e.actor) + "</td></tr>"; })) : '<p class="mut">' + esc(S.tn.events ? t("لا أحداث مسجّلة") : t("سجل الأحداث غير مفعّل في قاعدة البيانات")) + "</p>") +
        SBD.card(t("تذاكر الموقع"), "bell", SBD.table([t("الرقم"), t("النوع"), t("النوع المطلوب"), t("الحالة"), t("الموضوع")], tk.map(function (x) { var rk = x.kind === "site_create" && x.payload && x.payload.new && typeof x.payload.new.kind === "string" ? x.payload.new.kind : ""; return "<tr><td>#" + esc(x.num) + "</td><td>" + esc(x.kind) + "</td><td>" + (rk ? SBD.ltr(rk) : "—") + "</td><td>" + esc(SBD.lbl(SBD.ST_TK, x.status)) + '</td><td class="b">' + esc(x.subject) + "</td></tr>"; }), t("لا تذاكر"))) + "</div>";
    }
    return '<div class="sbox" data-site="' + esc(s.id) + '">' + o + "</div>";
  };
  // نوع الموقع المسجَّل: يعكس قواعد منصة/tools/resolve-site-kind.py (للعرض فقط؛ القرار الفعلي للنشر في المحلّل). لا يُخمَّن النوع من الاسم أو المحتوى.
  var KINDS = ["ask", "physical", "digital", "web"];
  SBD.kindInfo = function (s, tickets) {
    var live = (tickets || []).filter(function (x) { return x.site_id === s.id && x.kind === "site_create" && x.status !== "rejected"; }).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
    var raw = function (x) { var n = x && x.payload && typeof x.payload === "object" ? x.payload.new : null; return n && typeof n === "object" && typeof n.kind === "string" ? n.kind : null; };
    var out = { kind: null, ticket: live[0] || null, state: "missing", blocked: ["suspended", "deleting", "deleted"].indexOf(s.status) >= 0 };
    if (!live.length) return out;
    var vals = {}; live.forEach(function (x) { var k = raw(x); if (k !== null && KINDS.indexOf(k.trim().toLowerCase()) >= 0) vals[k.trim().toLowerCase()] = 1; });
    var k0 = raw(live[0]);
    if (Object.keys(vals).length > 1 || (live.length > 1 && k0 !== null && KINDS.indexOf(k0) >= 0 && live.some(function (x) { var k = raw(x); return k !== null && KINDS.indexOf(k.trim().toLowerCase()) >= 0 && k.trim().toLowerCase() !== k0; }))) { out.state = "conflict"; return out; }
    if (k0 !== null && KINDS.indexOf(k0) >= 0) { out.kind = k0; out.state = live.length > 1 && live.some(function (x) { var k = raw(x); return k === null || KINDS.indexOf(k) < 0; }) ? "conflict" : "ok"; return out; }
    if (k0 !== null && KINDS.indexOf(k0.trim().toLowerCase()) >= 0) { out.kind = k0.trim().toLowerCase(); out.state = "normalize"; }
    return out;
  };
  function kindLabel(k) { var t = SBD.t; return k === "web" ? t("موقع ويب بلا تجارة") : k === "physical" ? t("متجر منتجات مادية") : k === "digital" ? t("متجر منتجات رقمية") : k === "ask" ? t("يختاره التاجر عند أول دخول") : t("غير مسجَّل"); }
  function kindCard(s) {
    var t = SBD.t, esc = SBD.esc, ki = SBD.kindInfo(s, SBD.rel.tickets), tk = ki.ticket, st = {
      ok: [t("موثَّق من تذكرة طلب الإنشاء"), "ok"], missing: [t("غير مسجَّل: لن يُنشر الموقع قبل تسجيل نوعه"), "warn"],
      conflict: [t("متعارض بين التذاكر: يحتاج قراراً بشرياً"), "bad"], normalize: [t("مسجَّل بصيغة غير مطابقة: يحتاج تثبيتاً"), "warn"] }[ki.state];
    var src = tk ? (tk.payload && tk.payload.new && tk.payload.new.source) || tk.origin || "" : "";
    return SBD.card(t("نوع الموقع"), "layers", '<ul class="kv"><li><span>' + esc(t("النوع المسجَّل")) + "</span><b>" + esc(ki.kind ? kindLabel(ki.kind) : t("غير مسجَّل")) + (ki.kind ? " " + SBD.ltr(ki.kind) : "") + "</b></li>" +
      "<li><span>" + esc(t("المصدر")) + "</span><b>" + (tk ? "#" + esc(tk.num) + (src ? " · " + esc(src) : "") : "—") + "</b></li>" +
      "<li><span>" + esc(t("حالة التحقق")) + "</span><b>" + esc(st[0]) + "</b></li>" +
      (ki.blocked ? "<li><span>" + esc(t("النشر")) + "</span><b>" + esc(t("مرفوض بسبب حالة الموقع")) + "</b></li>" : "") + "</ul>");
  }
  function siteBody(root1, root2, s) {
    var g = Object.assign(SBD.vals(root1), SBD.vals(root2)), sv = Object.assign({}, s.services || {});
    SVC.forEach(function (x) { sv[x[0]] = !!g["svc_" + x[0]]; });
    var o = { name: g.name, plan: g.plan || null, notes: g.notes || "", domain_mode: g.domain_mode, domain: g.domain || null, domain_status: g.domain_status, api_mode: g.api_mode, sub_ends_at: SBD.iso(g.sub_ends_at), extended_until: SBD.iso(g.extended_until), closed_reason: g.closed_reason || null, services: sv };
    if (!SBD.S.tn.tenancy) o.sub = g.sub || null;
    return o;
  }
  AC["site-save"] = async function (id, el) {
    var s = SBD.byId(SBD.S.si, id), v = (el && el.closest("[data-site]")) || document.getElementById("view"), o = siteBody(v.querySelector('[data-form="site"]'), v.querySelector('[data-form="site2"]'), s);
    if (!o.name) return SBD.toast(SBD.t("اسم الموقع مطلوب"), "", true);
    if (o.domain_mode === "own" && o.domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(o.domain)) return SBD.toast(SBD.t("نطاق غير صالح"), "", true);
    await SBD.db.upd("saas_sites", "id", id, o); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("حُفظ الموقع"));
  };
  AC["site-state"] = async function (v) {
    var p = v.split("|"), s = SBD.byId(SBD.S.si, p[0]), to = p[1];
    if (SBD.protectedSite(s) && to !== "active") return SBD.toast(SBD.lockText(), "", true);
    var msg = { active: SBD.t("سيُفعَّل الموقع «{n}» (ويُلغى أي حذف مجدول).", { n: s.name }), suspended: SBD.t("سيُوقَف الموقع «{n}» ولن يظهر لزبائنه حتى إعادة تفعيله.", { n: s.name }), deleting: SBD.t("سيُجدوَل حذف الموقع «{n}». يمكن التراجع خلال المهلة، ولا تُحذف الطلبات والسجلات المالية.", { n: s.name }) }[to];
    var ok = await SBD.confirmBox(msg, { danger: to === "deleting", ok: to === "deleting" ? SBD.t("جدولة الحذف") : SBD.t("تأكيد") }); if (!ok) return;
    var body = { status: to }; if (to === "active" && !s.activated_at) body.activated_at = new Date().toISOString();
    await SBD.db.upd("saas_sites", "id", p[0], body); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("تم تحديث حالة الموقع"));
  };
  AC["site-new"] = function (cid) {
    var t = SBD.t, esc = SBD.esc, S = SBD.S;
    var co = [["", "—"]].concat(S.cu.map(function (c) { return [c.id, c.name]; }));
    SBD.modal("<h3>" + esc(t("موقع جديد")) + '</h3><div class="fg">' + SBD.field(t("التاجر المالك"), "customer_id", cid || "", "select", { options: co }) + SBD.field(t("اسم الموقع"), "name", "") + SBD.field(t("العنوان اللاتيني (حروف صغيرة وأرقام وشرطة)"), "sub", "", "text", { ltr: 1, ph: "boutique" }) + SBD.field(t("الباقة"), "plan", "", "select", { options: SBD.planOpts(true) }) + SBD.field(t("الحالة"), "status", "provisioning", "select", { options: SBD.opts(SBD.ST_SITE).filter(function (x) { return x[0] !== "deleting" && x[0] !== "deleted"; }) }) + '</div><div class="act"><button class="btn" type="button" data-a="site-create">' + esc(t("إنشاء")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  AC["site-create"] = async function () {
    var g = SBD.vals($("mbox")); if (!g.name) return SBD.toast(SBD.t("اسم الموقع مطلوب"), "", true);
    if (!g.customer_id) return SBD.toast(SBD.t("اختر التاجر المالك"), "", true);
    if (g.sub && !/^[a-z0-9]([a-z0-9-]{1,28})[a-z0-9]$/.test(g.sub)) return SBD.toast(SBD.t("العنوان لاتيني فقط (3–30 حرفاً: حروف صغيرة وأرقام وشرطة)"), "", true);
    var row = { customer_id: g.customer_id, name: g.name, sub: g.sub || null, plan: g.plan || null, status: g.status, source: "admin" };
    var r = await SBD.db.ins("saas_sites", row); SBD.closeModal(); await SBD.loadCore(); SBD.toast(SBD.t("أُنشئ الموقع")); location.hash = "#/sites/" + r[0].id; SBD.draw();
  };
  AC.reveal = async function (sid) {
    var r = await SBD.db.sel("saas_sites", { select: "api_token", id: "eq." + sid }); var tok = r[0] && r[0].api_token;
    SBD.modal("<h3>" + SBD.esc(SBD.t("رمز API")) + '</h3><p class="mut">' + SBD.esc(SBD.t("لا تشاركه. يمكن تدويره في أي وقت.")) + '</p><div class="code" dir="ltr">' + SBD.esc(tok || "—") + '</div><div class="act"><button class="btn g" type="button" data-a="close">' + SBD.esc(SBD.t("إغلاق")) + "</button></div>");
  };
  AC.rotate = async function (sid) {
    var s = SBD.byId(SBD.S.si, sid), ok = await SBD.confirmBox(SBD.t("سيُولَّد رمز جديد لـ«{n}» ويتوقف الرمز الحالي فوراً.", { n: s.name }), { danger: true, ok: SBD.t("تدوير الرمز") }); if (!ok) return;
    await SBD.db.rpc("saas_rotate_token", { p_site: sid }); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("دُوِّر الرمز"));
  };
  void ctx; void P; void custRow;
})();
