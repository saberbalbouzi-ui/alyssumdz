/* أقسام لوحة المدير (3): الإشعارات والتواصل، التقارير والسجلات، فريق العمل والصلاحيات، الأمن وسجل التدقيق، إعدادات المنصة. */
(function () {
  "use strict";
  var SBD = window.SBD = window.SBD || {}; SBD.V = SBD.V || {};
  var V = SBD.V, A = SBD.A, $ = function (id) { return document.getElementById(id); };
  var TPL = { warn: SBD.T("تنبيه اقتراب الإغلاق"), deleted: SBD.T("تم الحذف"), delwarn: SBD.T("تنبيه قبل الحذف"), deleting: SBD.T("بدء الحذف"), suspended: SBD.T("إيقاف الموقع"), reactivated: SBD.T("إعادة التفعيل"), inactive_final: SBD.T("إنذار الخمول النهائي"), inactive_notice: SBD.T("تنبيه الخمول") };
  var ROLES = { owner: SBD.T("مالك"), admin: SBD.T("مدير"), support: SBD.T("دعم") };

  /* ───── الإشعارات والتواصل ───── */
  V.notices = {
    title: SBD.T("الإشعارات والتواصل"),
    load: async function () { await SBD.loadCore(); await SBD.loadRel(["outbox"]); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, tab = ["templates", "channels", "announce"].indexOf(cur.a) >= 0 ? cur.a : "";
      var h = SBD.head(esc(t("الإشعارات والتواصل")), esc(t("صندوق الإرسال، قوالب الرسائل، القنوات، والتنبيهات العامة.")), "") +
        SBD.tabs("notices", [["", t("صندوق الإرسال"), "bell"], ["templates", t("القوالب"), "layers"], ["channels", t("القنوات"), "cog"], ["announce", t("تنبيه عام"), "plus"]], tab);
      if (tab === "templates") {
        var tpl = S.set.templates || {};
        return h + SBD.note(esc(t("المتغيّرات المتاحة: {site} {name} {url} {days} {date} {reason} {plan}")) ) + '<div class="g2">' + Object.keys(TPL).map(function (k) {
          var x = tpl[k] || { subject: "", body: "" };
          return SBD.card(t(TPL[k]), "bell", SBD.field(t("الموضوع"), "subject", x.subject || "") + SBD.field(t("نص الرسالة"), "body", x.body || "", "textarea") + '<div class="act"><button class="btn sm" type="button" data-a="tpl-save" data-v="' + esc(k) + '">' + esc(t("حفظ القالب")) + "</button></div>", { form: "tpl-" + k, badge: SBD.badge("live") });
        }).join("") + "</div>";
      }
      if (tab === "channels") {
        var n = S.set.notify || { channels: [], country: "213" }, ch = n.channels || [];
        return h + SBD.card(t("قنوات الإرسال"), "cog", SBD.tog(t("البريد الإلكتروني"), "ch_email", ch.indexOf("email") >= 0) + SBD.tog(t("واتساب"), "ch_whatsapp", ch.indexOf("whatsapp") >= 0) + '<div class="fg">' + SBD.field(t("رمز الدولة للأرقام المحلية"), "country", n.country || "213", "text", { ltr: 1 }) + '</div><div class="act"><button class="btn" type="button" data-a="notify-save">' + SBD.icon("save") + "<span>" + esc(t("حفظ")) + "</span></button></div>", { form: "notify", badge: SBD.badge("live") });
      }
      if (tab === "announce") {
        var cu = S.cu.filter(function (c) { return c.email && c.status !== "churned"; });
        return h + SBD.card(t("تنبيه عام للتجار"), "bell", '<p class="mut">' + esc(t("يُضاف رسالة بريد معلّقة لكل تاجر لديه بريد (غير المنقطعين) في صندوق الإرسال، ثم تُرسَل بخدمة الإشعارات. المستلمون الآن: {n}", { n: cu.length })) + "</p>" + SBD.field(t("الموضوع"), "subject", "") + SBD.field(t("نص الرسالة"), "body", "", "textarea") + '<div class="act"><button class="btn" type="button" data-a="announce-do">' + esc(t("إضافة إلى صندوق الإرسال")) + "</button></div>", { form: "ann" });
      }
      var rows = SBD.rel.outbox, cols = [{ h: t("الوقت"), f: function (o) { return esc(SBD.fmt(o.created_at)); }, c: function (o) { return o.created_at; } }, { h: t("النوع"), f: function (o) { return esc(o.kind); }, c: function (o) { return o.kind; } }, { h: t("القناة"), f: function (o) { return esc(o.channel); }, c: function (o) { return o.channel; } },
        { h: t("إلى"), f: function (o) { return SBD.ltr(o.to_addr); }, c: function (o) { return o.to_addr; } }, { h: t("الموضوع"), f: function (o) { return esc(o.subject); }, c: function (o) { return o.subject; } },
        { h: t("الحالة"), f: function (o) { return SBD.statusPill(SBD.ST_OB, SBD.CL_OB, o.status) + (o.error ? '<small class="err">' + esc(o.error) + "</small>" : ""); }, c: function (o) { return o.status; } },
        { h: "", f: function (o) { return (o.status === "failed" || o.status === "skipped" ? '<button class="btn g sm" type="button" data-a="ob-retry" data-v="' + o.id + '">' + esc(t("إعادة")) + "</button> " : "") + (o.status !== "sent" && o.status !== "skipped" ? '<button class="btn g sm" type="button" data-a="ob-skip" data-v="' + o.id + '">' + esc(t("تخطّي")) + "</button> " : "") + '<button class="btn g sm" type="button" data-a="ob-del" data-v="' + o.id + '">' + esc(t("حذف")) + "</button>"; }, c: function () { return ""; } }];
      var send = '<button class="btn" type="button" data-a="ob-send">' + SBD.icon("refresh") + "<span>" + esc(t("إرسال المعلّق الآن")) + "</span></button>";
      return h + SBD.list("outbox", rows, { cols: cols, q: function (o) { return [o.to_addr, o.subject, o.kind].join(" "); }, file: "outbox", empty: t("الصندوق فارغ"), extra: send, filters: [{ k: "st", label: t("كل الحالات"), opts: SBD.opts(SBD.ST_OB), test: function (o, v) { return o.status === v; } }, { k: "ch", label: t("كل القنوات"), opts: [["email", "email"], ["whatsapp", "whatsapp"]], test: function (o, v) { return o.channel === v; } }] });
    }
  };
  A["tpl-save"] = async function (k, el) {
    var g = SBD.vals(el.closest("[data-form]")); if (!g.body) return SBD.toast(SBD.t("نص الرسالة مطلوب"), "", true);
    var tpl = Object.assign({}, SBD.S.set.templates || {}); tpl[k] = { subject: g.subject, body: g.body }; await SBD.putSetting("templates", tpl); SBD.toast(SBD.t("حُفظ القالب"));
  };
  A["notify-save"] = async function () {
    var g = SBD.vals(document.querySelector('[data-form="notify"]')), ch = []; if (g.ch_email) ch.push("email"); if (g.ch_whatsapp) ch.push("whatsapp");
    if (!ch.length) return SBD.toast(SBD.t("فعّل قناة واحدة على الأقل"), "", true);
    if (!/^\d{1,4}$/.test(g.country)) return SBD.toast(SBD.t("رمز دولة غير صالح"), "", true);
    await SBD.putSetting("notify", Object.assign({}, SBD.S.set.notify || {}, { channels: ch, country: g.country })); SBD.toast(SBD.t("حُفظت القنوات"));
  };
  A["announce-do"] = async function () {
    var g = SBD.vals(document.querySelector('[data-form="ann"]')); if (!g.subject || !g.body) return SBD.toast(SBD.t("الموضوع والنص مطلوبان"), "", true);
    var cu = SBD.S.cu.filter(function (c) { return c.email && c.status !== "churned"; }); if (!cu.length) return SBD.toast(SBD.t("لا مستلمين"), "", true);
    var ok = await SBD.confirmBox(SBD.t("ستُضاف {n} رسالة بريد معلّقة إلى صندوق الإرسال.", { n: cu.length }), { ok: SBD.t("إضافة") }); if (!ok) return;
    var tag = "ann-" + Date.now();
    await SBD.db.ins("saas_outbox", cu.map(function (c) { return { customer_id: c.id, kind: "announcement", channel: "email", to_addr: c.email, subject: g.subject, body: g.body, dedupe: tag, status: "pending" }; }));
    await SBD.loadRel(["outbox"]); location.hash = "#/notices"; SBD.toast(SBD.t("أُضيفت الرسائل إلى الصندوق"));
  };
  A["ob-retry"] = async function (id) { await SBD.db.upd("saas_outbox", "id", id, { status: "pending", error: null, attempts: 0 }); await SBD.loadRel(["outbox"]); SBD.draw(); SBD.refreshBell(); SBD.toast(SBD.t("أُعيدت إلى الانتظار")); };
  A["ob-skip"] = async function (id) { await SBD.db.upd("saas_outbox", "id", id, { status: "skipped" }); await SBD.loadRel(["outbox"]); SBD.draw(); SBD.refreshBell(); SBD.toast(SBD.t("تُخطّيت الرسالة")); };
  A["ob-del"] = async function (id) { var ok = await SBD.confirmBox(SBD.t("ستُحذف هذه الرسالة من الصندوق."), { danger: true, ok: SBD.t("حذف") }); if (!ok) return; await SBD.db.del("saas_outbox", "id", id); await SBD.loadRel(["outbox"]); SBD.draw(); SBD.refreshBell(); SBD.toast(SBD.t("حُذفت الرسالة")); };
  A["ob-send"] = async function () {
    var r = await SBD.db.fn("saas-notify", {}); await SBD.loadRel(["outbox"]); SBD.draw(); SBD.refreshBell(); SBD.toast(SBD.t("اكتمل الإرسال"), JSON.stringify(r || {}).slice(0, 120));
  };

  /* ───── التقارير والسجلات ───── */
  V.reports = {
    title: SBD.T("التقارير والسجلات"),
    load: async function () { await SBD.loadCore(); await SBD.loadRel(["events", "usage", "tickets"]); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, tab = ["usage", "tickets"].indexOf(cur.a) >= 0 ? cur.a : "";
      var h = SBD.head(esc(t("التقارير والسجلات")), esc(t("سجلات التشغيل قابلة للبحث والتصفية والتصدير.")), "") + SBD.tabs("reports", [["", t("أحداث المواقع"), "pulse"], ["usage", t("استهلاك API"), "code"], ["tickets", t("التذاكر"), "bell"]], tab);
      if (tab === "usage") { var uc = [{ h: t("الوقت"), f: function (u) { return esc(SBD.fmt(u.at)); }, c: function (u) { return u.at; } }, { h: t("الموقع"), f: function (u) { return esc(SBD.siteName(u.site_id)); }, c: function (u) { return SBD.siteName(u.site_id); }, cls: "b" }, { h: t("النوع"), f: function (u) { return esc(u.kind); }, c: function (u) { return u.kind; } }, { h: t("النتيجة"), f: function (u) { return SBD.pill(u.ok ? t("نجح") : t("فشل"), u.ok ? "ok" : "bad"); }, c: function (u) { return u.ok; } }]; return h + SBD.list("r-usage", SBD.rel.usage, { cols: uc, q: function (u) { return [SBD.siteName(u.site_id), u.kind].join(" "); }, file: "api-usage", empty: t("لا استهلاك مسجّل") }); }
      if (tab === "tickets") { var tc = [{ h: t("الرقم"), f: function (x) { return "#" + esc(x.num); }, c: function (x) { return x.num; } }, { h: t("النوع"), f: function (x) { return esc(x.kind); }, c: function (x) { return x.kind; } }, { h: t("الموقع"), f: function (x) { return esc(SBD.siteName(x.site_id)); }, c: function (x) { return SBD.siteName(x.site_id); } }, { h: t("الموضوع"), f: function (x) { return esc(x.subject); }, c: function (x) { return x.subject; }, cls: "b" }, { h: t("الحالة"), f: function (x) { return esc(SBD.lbl(SBD.ST_TK, x.status)); }, c: function (x) { return x.status; } }, { h: t("التاريخ"), f: function (x) { return esc(SBD.fday(x.created_at)); }, c: function (x) { return x.created_at; } }]; return h + SBD.list("r-tickets", SBD.rel.tickets, { cols: tc, q: function (x) { return [x.subject, x.kind, x.num].join(" "); }, file: "tickets", empty: t("لا تذاكر"), filters: [{ k: "st", label: t("كل الحالات"), opts: SBD.opts(SBD.ST_TK), test: function (x, v) { return x.status === v; } }] }); }
      if (!SBD.S.tn.events) return h + SBD.note("<b>" + esc(t("سجل الأحداث غير مفعّل:")) + "</b> " + esc(t("جدول أحداث المواقع غير موجود في قاعدة البيانات هذه.")));
      var ec = [{ h: t("الوقت"), f: function (e) { return esc(SBD.fmt(e.created_at)); }, c: function (e) { return e.created_at; } }, { h: t("الموقع"), f: function (e) { return esc(SBD.siteName(e.site_id)); }, c: function (e) { return SBD.siteName(e.site_id); }, cls: "b" }, { h: t("الحدث"), f: function (e) { return esc(e.kind); }, c: function (e) { return e.kind; } }, { h: t("الفاعل"), f: function (e) { return esc(e.actor); }, c: function (e) { return e.actor; } }, { h: t("التفاصيل"), f: function (e) { return SBD.ltr(JSON.stringify(e.detail || {}).slice(0, 120)); }, c: function (e) { return JSON.stringify(e.detail || {}); } }];
      return h + SBD.list("events", SBD.rel.events, { cols: ec, q: function (e) { return [SBD.siteName(e.site_id), e.kind, e.actor].join(" "); }, file: "site-events", empty: t("لا أحداث مسجّلة") });
    }
  };

  /* ───── فريق العمل والصلاحيات ───── */
  V.team = {
    title: SBD.T("فريق العمل والصلاحيات"),
    load: async function () {
      await SBD.loadCore(); SBD.team = { ok: true, rows: [] };
      try { SBD.team.rows = await SBD.db.rpc("saas_admin_list"); } catch (e) { SBD.team = { ok: false, rows: [], err: e.message }; }
    },
    render: function () {
      var t = SBD.t, esc = SBD.esc, me = (SBD.session() || {}).email || "";
      var h = SBD.head(esc(t("فريق العمل والصلاحيات")), esc(t("حسابات مديري المنصة وأدوارهم.")), SBD.team.ok ? '<button class="btn" type="button" data-a="adm-new">' + SBD.icon("plus") + "<span>" + esc(t("إضافة مدير")) + "</span></button>" : "");
      if (!SBD.team.ok) return h + SBD.note("<b>" + esc(t("إدارة المديرين من اللوحة غير مفعّلة:")) + "</b> " + esc(t("تتطلب الدوال saas_admin_* من ملف admin-console.sql، ولم يُطبَّق على قاعدة البيانات هذه. المديرون يُدارون حالياً من SQL مباشرة.")));
      var cols = [{ h: t("البريد"), f: function (a) { return SBD.ltr(a.email); }, c: function (a) { return a.email; }, cls: "b" }, { h: t("الاسم"), f: function (a) { return esc(a.name || "—"); }, c: function (a) { return a.name; } }, { h: t("الدور"), f: function (a) { return esc(SBD.lbl(ROLES, a.role)); }, c: function (a) { return a.role; } },
        { h: "", f: function (a) { return '<button class="btn g sm" type="button" data-a="adm-edit" data-v="' + esc(a.email) + '">' + esc(t("تعديل")) + "</button> " + (a.email === me ? "" : '<button class="btn g sm" type="button" data-a="adm-del" data-v="' + esc(a.email) + '">' + esc(t("إزالة")) + "</button>"); }, c: function () { return ""; } }];
      return h + SBD.list("team", SBD.team.rows, { cols: cols, q: function (a) { return [a.email, a.name].join(" "); }, file: "admins", empty: t("لا مديرين") }) +
        SBD.note(esc(t("الأدوار تعريفية: كل مدير يملك صلاحية البيانات نفسها، والمالك وحده يضيف المديرين ويزيلهم. صلاحيات تفصيلية لكل قسم غير مدعومة بعد.")));
    }
  };
  function admForm(a) { return '<div class="fg">' + SBD.field(SBD.t("البريد الإلكتروني"), "email", a.email || "", "email", { ltr: 1, ro: !!a.email }) + SBD.field(SBD.t("الاسم"), "name", a.name || "") + SBD.field(SBD.t("الدور"), "role", a.role || "admin", "select", { options: SBD.opts(ROLES) }) + "</div>"; }
  A["adm-new"] = function () { SBD.modal("<h3>" + SBD.esc(SBD.t("إضافة مدير")) + "</h3>" + admForm({}) + '<div class="act"><button class="btn" type="button" data-a="adm-save">' + SBD.esc(SBD.t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + SBD.esc(SBD.t("إلغاء")) + "</button></div>"); };
  A["adm-edit"] = function (email) { var a = SBD.team.rows.filter(function (x) { return x.email === email; })[0]; SBD.modal("<h3>" + SBD.esc(SBD.t("تعديل مدير")) + "</h3>" + admForm(a) + '<div class="act"><button class="btn" type="button" data-a="adm-save">' + SBD.esc(SBD.t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + SBD.esc(SBD.t("إلغاء")) + "</button></div>"); };
  A["adm-save"] = async function () {
    var g = SBD.vals($("mbox")); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g.email || "")) return SBD.toast(SBD.t("بريد غير صالح"), "", true);
    await SBD.db.rpc("saas_admin_set", { p_email: g.email, p_name: g.name || null, p_role: g.role }); SBD.closeModal(); await V.team.load(); SBD.draw(); SBD.toast(SBD.t("حُفظ المدير"));
  };
  A["adm-del"] = async function (email) {
    var ok = await SBD.confirmBox(SBD.t("ستُزال صلاحية الإدارة عن {e}.", { e: email }), { danger: true, ok: SBD.t("إزالة") }); if (!ok) return;
    await SBD.db.rpc("saas_admin_remove", { p_email: email }); await V.team.load(); SBD.draw(); SBD.toast(SBD.t("أُزيل المدير"));
  };

  /* ───── الأمن وسجل التدقيق ───── */
  V.security = {
    title: SBD.T("الأمن وسجل التدقيق"),
    load: async function () { await SBD.loadCore(); await SBD.loadRel(["audit"]); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, tab = cur.a === "sensitive" ? "sensitive" : "";
      var h = SBD.head(esc(t("الأمن وسجل التدقيق")), esc(t("كل تعديل يجريه مدير على جداول المنصة يُسجَّل هنا ولا يمكن تعديله.")), "") + SBD.tabs("security", [["", t("سجل التدقيق"), "shield"], ["sensitive", t("العمليات الحساسة"), "warn"], ["access", t("الدخول والوصول"), "key"]], cur.a);
      if (cur.a === "access") return h + SBD.note("<b>" + esc(t("غير مدعوم حالياً:")) + "</b> " + esc(t("سجل تسجيلات الدخول ومحاولات الوصول الفاشلة يحتفظ به نظام المصادقة وحده ولا يُعرض في اللوحة بعد. الحماية الفعلية: كل طلب يمرّ بفحص RLS وis_saas_admin() في الخادم.")));
      if (!SBD.S.tn.audit) return h + SBD.note("<b>" + esc(t("سجل التدقيق غير مفعّل:")) + "</b> " + esc(t("يتطلب تطبيق admin-console.sql على قاعدة البيانات بموافقة صريحة. لا تُسجَّل تعديلات المدير قبل ذلك.")));
      var rows = SBD.rel.audit; if (tab === "sensitive") rows = rows.filter(function (a) { return a.op === "DELETE" || a.tbl === "saas_admins" || (a.diff && (a.diff.api_token || a.diff.status || a.diff.plan)); });
      var cols = [{ h: t("الوقت"), f: function (a) { return esc(SBD.fmt(a.at)); }, c: function (a) { return a.at; } }, { h: t("المدير"), f: function (a) { return esc(a.actor); }, c: function (a) { return a.actor; }, cls: "b" }, { h: t("الجدول"), f: function (a) { return esc(a.tbl); }, c: function (a) { return a.tbl; } }, { h: t("العملية"), f: function (a) { return esc(a.op); }, c: function (a) { return a.op; } }, { h: t("السجل"), f: function (a) { return SBD.ltr(a.row_id || "—"); }, c: function (a) { return a.row_id; } }, { h: t("التغيير"), f: function (a) { return SBD.ltr(JSON.stringify(a.diff || {}).slice(0, 150)); }, c: function (a) { return JSON.stringify(a.diff || {}); } }];
      return h + SBD.list("audit" + tab, rows, { cols: cols, q: function (a) { return [a.actor, a.tbl, a.op, a.row_id, JSON.stringify(a.diff || {})].join(" "); }, file: "audit", empty: t("لا عمليات مسجّلة"), filters: [{ k: "tbl", label: t("كل الجداول"), opts: ["saas_customers", "saas_sites", "saas_plans", "saas_settings", "saas_outbox", "saas_tickets", "saas_admins"].map(function (x) { return [x, x]; }), test: function (a, v) { return a.tbl === v; } }, { k: "op", label: t("كل العمليات"), opts: [["INSERT", "INSERT"], ["UPDATE", "UPDATE"], ["DELETE", "DELETE"]], test: function (a, v) { return a.op === v; } }] });
    }
  };

  /* ───── إعدادات المنصة ───── */
  var TABS = [["", SBD.T("عام"), "cog"], ["limits", SBD.T("الحدود والعناوين"), "layers"], ["lifecycle", SBD.T("دورة الحياة"), "pulse"], ["notifications", SBD.T("الإشعارات"), "bell"], ["advanced", SBD.T("متقدّم"), "code"]];
  V.settings = {
    title: SBD.T("إعدادات المنصة"),
    load: function () { return SBD.loadCore(); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, f = SBD.field, tab = cur.a || "", tn = S.set.tenancy || {}, lc = S.set.lifecycle || {}, pl = S.set.platform || {}, df = S.set.defaults || {}, ops = S.set.ops || {}, mail = S.set.mail || {};
      var h = SBD.head(esc(t("إعدادات المنصة")), esc(t("القيم مخزَّنة في قاعدة البيانات. الشارة على كل بطاقة تبيّن هل تُفرض في المنصة أم هي تهيئة محفوظة فقط.")), "") + SBD.tabs("settings", TABS.map(function (x) { return [x[0], t(x[1]), x[2]]; }), tab);
      var save = function (k) { return '<div class="act"><button class="btn" type="button" data-a="set-save" data-v="' + k + '">' + SBD.icon("save") + "<span>" + esc(t("حفظ")) + '</span></button><button class="btn g" type="button" data-a="set-reset" data-v="' + k + '">' + esc(t("استعادة القيم الافتراضية")) + "</button></div>"; };
      if (tab === "limits") return h + '<div class="g2">' + SBD.card(t("النطاق والعناوين"), "globe", '<div class="fg">' + f(t("نطاق المنصة"), "platform_domain", tn.platform_domain || "sabyor.com", "text", { ltr: 1 }) + f(t("سقف تغيير العنوان"), "rename_cap", tn.rename_cap == null ? 3 : tn.rename_cap, "number", { min: 0 }) + f(t("نافذة السقف (يوم)"), "rename_window_days", tn.rename_window_days == null ? 30 : tn.rename_window_days, "number", { min: 1 }) + f(t("مدة تحويل 301 للعنوان القديم (يوم)"), "redirect_days", tn.redirect_days == null ? 90 : tn.redirect_days, "number", { min: 1 }) + "</div>" + save("tenancy"), { form: "tenancy", badge: SBD.badge("live") }) +
        SBD.card(t("افتراضيات الحساب الجديد"), "users", '<div class="fg">' + f(t("الباقة الافتراضية"), "plan", df.plan || "free", "select", { options: SBD.planOpts() }) + f(t("اللغة الافتراضية"), "lang", df.lang || "ar", "select", { options: [["ar", "العربية"], ["fr", "Français"], ["en", "English"]] }) + f(t("العملة"), "currency", df.currency || "DZD", "text", { ltr: 1 }) + "</div>" + save("defaults"), { form: "defaults", badge: SBD.badge("cfg") }) + "</div>";
      if (tab === "lifecycle") return h + SBD.card(t("سياسة الخمول والحذف"), "pulse", '<div class="fg">' + f(t("أيام الخمول قبل التنبيه"), "inactive_days", tn.inactive_days == null ? 30 : tn.inactive_days, "number", { min: 1 }) + f(t("مهلة السماح بعد التنبيه (يوم)"), "grace_days", tn.grace_days == null ? 14 : tn.grace_days, "number", { min: 1 }) + f(t("الإنذار النهائي قبل الحذف (يوم)"), "final_warn_days", tn.final_warn_days == null ? 3 : tn.final_warn_days, "number", { min: 1 }) + f(t("الاحتفاظ بعد الحذف (يوم)"), "retention_days", tn.retention_days == null ? 30 : tn.retention_days, "number", { min: 1 }) + f(t("حدّ تسجيل النشاط (دقائق)"), "activity_throttle_minutes", tn.activity_throttle_minutes == null ? 5 : tn.activity_throttle_minutes, "number", { min: 1 }) + "</div>" + SBD.note(esc(t("المنطق: تنبيه بعد أيام الخمول، ثم مهلة السماح، ثم إنذار نهائي قبل الحذف. زيارات الزبائن والروبوتات لا تُعدّ نشاطاً. لا يُحذف الموقع وعليه التزامات مفتوحة.")) + " " + esc(t("إجمالي المهلة: {n} يوماً.", { n: (tn.inactive_days || 30) + (tn.grace_days || 14) }))) + save("tenancy"), { form: "tenancy", badge: SBD.badge("live") }) +
        SBD.card(t("تشغيل دورة الحياة الآن"), "refresh", '<p class="mut">' + esc(t("يُنفَّذ المجدول فعلياً على قاعدة البيانات المتصلة: تنبيه، أرشفة، حذف. آخر تشغيل: {d}", { d: SBD.fmt(lc.last_run) })) + '</p><div class="act"><button class="btn" type="button" data-a="lc-run">' + SBD.icon("refresh") + "<span>" + esc(t("تشغيل الآن")) + "</span></button></div>");
      if (tab === "notifications") return h + SBD.card(t("تنبيهات دورة حياة المواقع"), "bell", '<div class="fg">' + f(t("أيام تنبيه الاقتراب (مفصولة بفاصلة)"), "warn_days", (lc.warn_days || [7, 3, 1]).join(","), "text", { ltr: 1 }) + f(t("أيام تنبيه الحذف (مفصولة بفاصلة)"), "delete_warn_days", (lc.delete_warn_days || [7, 1]).join(","), "text", { ltr: 1 }) + "</div>" + save("lifecycle"), { form: "lifecycle", badge: SBD.badge("live") }) +
        SBD.card(t("البريد"), "bell", '<div class="fg">' + f(t("اسم المرسل"), "from_name", mail.from_name || "", "text") + f(t("بريد المرسل"), "from_email", mail.from_email || "", "email", { ltr: 1 }) + "</div>" + SBD.note(esc(t("كلمات مرور SMTP لا تُحفظ هنا أبداً؛ تُضبط كسرّ في خدمة الإشعارات."))) + save("mail"), { form: "mail", badge: SBD.badge("cfg") });
      if (tab === "advanced") { var keys = Object.keys(S.set); return h + SBD.card(t("المفاتيح الخام"), "code", keys.map(function (k) { return '<details><summary class="ltr">' + esc(k) + '</summary><div class="fld wide"><textarea data-raw="' + esc(k) + '" dir="ltr" rows="8">' + esc(JSON.stringify(S.set[k], null, 2)) + '</textarea></div><div class="act"><button class="btn sm" type="button" data-a="raw-save" data-v="' + esc(k) + '">' + esc(t("حفظ")) + "</button></div></details>"; }).join("") + SBD.note(esc(t("تعديل مباشر لقيم JSON. تحقّق منها قبل الحفظ؛ الأخطاء في المفاتيح المفروضة تؤثر على المنصة فوراً.")))); }
      return h + '<div class="g2">' + SBD.card(t("هوية المنصة"), "home", '<div class="fg">' + f(t("اسم المنصة"), "name", pl.name || "Sabyor", "text") + f(t("البريد الرسمي للتواصل"), "contact_email", pl.contact_email || "", "email", { ltr: 1 }) + f(t("رقم واتساب الدعم"), "whatsapp", pl.whatsapp || "", "text", { ltr: 1 }) + "</div>" + save("platform"), { form: "platform", badge: SBD.badge("cfg") }) +
        SBD.card(t("التشغيل"), "cog", SBD.tog(t("وضع الصيانة"), "maintenance", !!ops.maintenance, t("يُسجَّل فقط؛ الموقع العام لا يقرؤه بعد")) + '<div class="fg">' + f(t("رسالة الصيانة"), "maintenance_msg", ops.maintenance_msg || "", "text") + "</div>" + save("ops"), { form: "ops", badge: SBD.badge("cfg") }) + "</div>" +
        SBD.note(esc(t("النسخ الاحتياطي والتخزين يُدارَان في مزوّد قاعدة البيانات، ولا أزرار لهما هنا لأنها لن تنفّذ شيئاً.")));
    }
  };
  var DEFAULTS = { tenancy: { platform_domain: "sabyor.com", rename_cap: 3, rename_window_days: 30, redirect_days: 90, inactive_days: 30, grace_days: 14, final_warn_days: 3, retention_days: 30, activity_throttle_minutes: 5 }, defaults: { plan: "free", lang: "ar", currency: "DZD" }, platform: { name: "Sabyor", contact_email: "", whatsapp: "" }, ops: { maintenance: false, maintenance_msg: "" }, mail: { from_name: "", from_email: "" }, lifecycle: { warn_days: [7, 3, 1], delete_warn_days: [7, 1] } };
  function intOf(v, d) { var n = parseInt(v, 10); return isFinite(n) && n >= 0 ? n : d; }
  function daysOf(s) { return String(s || "").split(",").map(function (x) { return parseInt(x.trim(), 10); }).filter(function (n) { return isFinite(n) && n > 0; }); }
  A["set-save"] = async function (k, el) {
    var g = SBD.vals(el.closest("[data-form]")), cur = Object.assign({}, SBD.S.set[k] || {}), v;
    if (k === "tenancy") { v = Object.assign(cur, g, {}); ["rename_cap", "rename_window_days", "redirect_days", "inactive_days", "grace_days", "final_warn_days", "retention_days", "activity_throttle_minutes"].forEach(function (n) { v[n] = intOf(g[n], DEFAULTS.tenancy[n]); }); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(v.platform_domain || "")) return SBD.toast(SBD.t("نطاق المنصة غير صالح"), "", true); }
    else if (k === "lifecycle") { var w = daysOf(g.warn_days), d = daysOf(g.delete_warn_days); if (!w.length || !d.length) return SBD.toast(SBD.t("أدخل أرقاماً موجبة مفصولة بفاصلة"), "", true); v = Object.assign(cur, { warn_days: w, delete_warn_days: d }); }
    else v = Object.assign(cur, g);
    await SBD.putSetting(k, v); SBD.toast(SBD.t("حُفظت الإعدادات"));
  };
  A["set-reset"] = async function (k) {
    var ok = await SBD.confirmBox(SBD.t("ستُستعاد القيم الافتراضية لهذه المجموعة."), { ok: SBD.t("استعادة") }); if (!ok) return;
    await SBD.putSetting(k, Object.assign({}, SBD.S.set[k] || {}, DEFAULTS[k])); SBD.draw(); SBD.toast(SBD.t("استُعيدت القيم الافتراضية"));
  };
  A["raw-save"] = async function (k) {
    var ta = document.querySelector('[data-raw="' + k + '"]'), v; try { v = JSON.parse(ta.value); } catch (e) { return SBD.toast(SBD.t("JSON غير صالح"), String(e.message), true); }
    var ok = await SBD.confirmBox(SBD.t("سيُستبدل المفتاح «{k}» بالقيمة المكتوبة.", { k: k }), { danger: true, ok: SBD.t("حفظ") }); if (!ok) return;
    await SBD.putSetting(k, v); SBD.toast(SBD.t("حُفظ المفتاح"));
  };
  A["lc-run"] = async function () {
    var ok = await SBD.confirmBox(SBD.t("سيعمل مجدول دورة الحياة فعلياً: تنبيهات وأرشفة وحذف مؤهَّل. متابعة؟"), { danger: true, ok: SBD.t("تشغيل") }); if (!ok) return;
    var r = await SBD.db.rpc("saas_tenant_lifecycle_run"); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("اكتمل التشغيل"), JSON.stringify(r || {}).slice(0, 140));
  };
})();
