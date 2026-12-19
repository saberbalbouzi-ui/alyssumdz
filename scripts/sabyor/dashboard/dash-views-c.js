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

  /* ───── مركز إعدادات SABYOR: بوابة بثمانية أقسام + صفحة لكل قسم ───── */
  var SEC = [
    ["general", "01", "globe", SBD.T("إعدادات المنصة العامة"), SBD.T("هوية المنصة، اللغات، العملة، المنطقة الزمنية، النطاقات."), "cog"],
    ["ecommerce", "02", "cart", SBD.T("قواعد التجارة الإلكترونية"), SBD.T("إعدادات الطلبات، المخزون، السلة، الدفع والشحن الافتراضية.")],
    ["plans", "03", "layers", SBD.T("الباقات والحصص"), SBD.T("تعريف الباقات، الأسعار، حدود الاستخدام، والاشتراكات.")],
    ["catalog", "04", "grid", SBD.T("كتالوج خدمات SABYOR"), SBD.T("إدارة الخدمات، التصنيفات، الأسعار، ونماذج طلب الخدمات.")],
    ["fulfilment", "05", "clip", SBD.T("تنفيذ الخدمات"), SBD.T("مراحل التنفيذ، توزيع المهام، التسليم والمراجعة.")],
    ["ai", "06", "chip", SBD.T("الذكاء الاصطناعي والتكاملات"), SBD.T("إعداد مزودي الذكاء الاصطناعي، مفاتيح API، حدود الاستخدام والتكلفة.")],
    ["notices", "07", "bell", SBD.T("الإشعارات والتواصل"), SBD.T("قنوات الإشعار، قوالب الرسائل، وسياسات الإرسال.")],
    ["security", "08", "shield", SBD.T("الأمان والصلاحيات"), SBD.T("سياسات الدخول، الأدوار، الصلاحيات، الجلسات وسجل التدقيق.")],
    ["apps", "09", "grid", SBD.T("SABYOR Apps"), SBD.T("كتالوج التطبيقات والأدوات المعروضة في مركز SABYOR APPS: أسماؤها وتصنيفاتها وحالاتها وصفحاتها.")]
  ];
  /* روابط قديمة (تبويبات سابقة) تُحوَّل إلى الأقسام الجديدة */
  var OLD = { limits: "general", lifecycle: "plans", notifications: "notices" };
  SBD.SETSEC = SEC; SBD.SETOLD = OLD;
  var KC = { enf: [SBD.T("مفروضة على كل المتاجر"), "k1"], def: [SBD.T("افتراضية قابلة للتخصيص"), "k2"], svc: [SBD.T("خاصة بخدمات SABYOR"), "k3"], store: [SBD.T("خاصة بكل متجر"), "k4"] };
  function kc(k) { return '<span class="kc ' + KC[k][1] + '">' + SBD.esc(SBD.t(KC[k][0])) + "</span>"; }
  function legend() {
    var t = SBD.t, esc = SBD.esc;
    return '<div class="kleg"><b>' + esc(t("فئات الإعدادات")) + "</b>" + ["enf", "def", "svc", "store"].map(function (k) { return kc(k); }).join("") + "<small>" + esc(t("الفئة تحدّد نطاق التأثير، والشارة داخل البطاقة تبيّن هل تُنفَّذ في المنصة أم هي تهيئة محفوظة فقط. إعدادات كل متجر لا تتغيّر بتغيير إعدادات المنصة.")) + "</small></div>";
  }
  var HERO = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7fd21a"/></linearGradient><linearGradient id="hg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16231f"/><stop offset="1" stop-color="#0a100e"/></linearGradient></defs>' +
    '<rect x="6" y="14" width="156" height="104" rx="12" fill="url(#hg2)" stroke="#effe17" stroke-opacity=".55" stroke-width="1.500"/><path d="M6 36h156" stroke="#effe17" stroke-opacity=".25"/><circle cx="20" cy="25" r="3.200" fill="#ffb02e"/><circle cx="31" cy="25" r="3.200" fill="#effe17"/><circle cx="42" cy="25" r="3.200" fill="#4ade80"/>' +
    '<rect x="22" y="52" width="86" height="7" rx="3.500" fill="#2b3835"/><rect x="22" y="52" width="52" height="7" rx="3.500" fill="url(#hg1)"/><circle cx="74" cy="55.500" r="8" fill="#effe17"/>' +
    '<rect x="22" y="80" width="86" height="7" rx="3.500" fill="#2b3835"/><rect x="22" y="80" width="30" height="7" rx="3.500" fill="url(#hg1)"/><circle cx="52" cy="83.500" r="8" fill="#effe17"/>' +
    '<g transform="translate(168 84)"><path fill="url(#hg1)" d="M26.5 -5.4 L33.7 -4.4 L33.7 4.4 L26.5 5.4 L22.5 14.9 L27.0 20.7 L20.7 27.0 L14.9 22.5 L5.4 26.5 L4.4 33.7 L-4.4 33.7 L-5.4 26.5 L-14.9 22.5 L-20.7 27.0 L-27.0 20.7 L-22.5 14.9 L-26.5 5.4 L-33.7 4.4 L-33.7 -4.4 L-26.5 -5.4 L-22.5 -14.9 L-27.0 -20.7 L-20.7 -27.0 L-14.9 -22.5 L-5.4 -26.5 L-4.4 -33.7 L4.4 -33.7 L5.4 -26.5 L14.9 -22.5 L20.7 -27.0 L27.0 -20.7 L22.5 -14.9Z"/><circle r="13" fill="#0a100e"/><circle r="7" fill="none" stroke="#effe17" stroke-opacity=".7" stroke-width="2"/></g></svg>';
  var SECH = { security: SBD.T("إدارة الأمان والمستخدمين والأدوار والصلاحيات وسياسات الوصول وحماية المنصة."), notices: SBD.T("إدارة قنوات الإشعار والتواصل مع العملاء والتجار، والقوالب وقواعد الإرسال وسجله."), ai: SBD.T("إدارة مزودي الذكاء الاصطناعي والتكاملات الخارجية ومفاتيح الوصول وحدود الاستخدام وسياسة التكاليف."), fulfilment: SBD.T("إدارة سير العمل وتوزيع الطلبات ومراحل التنفيذ ومعايير التسليم لجميع خدمات المنصة."), catalog: SBD.T("إدارة جميع خدمات المنصة: تعريف الخدمات وتصنيفها وتسعيرها ومحتواها للعملاء."), plans: SBD.T("إدارة باقات الاشتراك وأسعارها وحدود الاستخدام (الحصص) لكل باقة."), general: SBD.T("الهوية الأساسية لـ SABYOR والمعلومات العامة التي تظهر في جميع خدمات المنصة.") };
  /* ───── الإعدادات العامة: القيم الافتراضية والخيارات ───── */
  var GEN = { name: "Sabyor", tagline: "منصة التجارة والخدمات الرقمية", description: "منصة متكاملة لإنشاء وإدارة المتاجر الإلكترونية وتقديم الخدمات الرقمية للأفراد والشركات في مكان واحد.", timezone: "Africa/Algiers", dst_auto: true, dir: "rtl", price_format: "1" };
  var BR = { primary: "#E2FE17", secondary: "#1F2123", accent: "#00E676" };
  var TZ = [["Africa/Algiers", SBD.T("الجزائر"), "+01:00"], ["Africa/Tunis", SBD.T("تونس"), "+01:00"], ["Africa/Casablanca", SBD.T("الدار البيضاء"), "+01:00"], ["Africa/Cairo", SBD.T("القاهرة"), "+02:00"], ["Asia/Riyadh", SBD.T("الرياض"), "+03:00"], ["Asia/Dubai", SBD.T("دبي"), "+04:00"], ["Europe/Paris", SBD.T("باريس"), "+01:00"], ["Europe/London", SBD.T("لندن"), "+00:00"], ["America/New_York", SBD.T("نيويورك"), "-05:00"], ["UTC", "UTC", "+00:00"]];
  var CUR = [["DZD", SBD.T("الدينار الجزائري"), "دج"], ["MAD", SBD.T("الدرهم المغربي"), "د.م."], ["TND", SBD.T("الدينار التونسي"), "د.ت"], ["EUR", SBD.T("اليورو"), "€"], ["USD", SBD.T("الدولار الأمريكي"), "$"], ["SAR", SBD.T("الريال السعودي"), "ر.س"], ["AED", SBD.T("الدرهم الإماراتي"), "د.إ"], ["EGP", SBD.T("الجنيه المصري"), "ج.م"]];
  var PF = { "1": "1,250.00 {s}", "2": "{s} 1,250.00", "3": "1 250,00 {s}", "4": "1250 {s}" };
  var DATAURL = /^data:image\/(png|svg\+xml|x-icon);base64,[A-Za-z0-9+\/=]+$/;
  var pend = {};
  function symOf(c) { var r = null; CUR.forEach(function (x) { if (x[0] === c) r = x; }); if (!r) return c; return document.documentElement.lang === "ar" || /^[€$]$/.test(r[2]) ? r[2] : c; }
  function fmtOpts(c) { return Object.keys(PF).map(function (k) { return [k, PF[k].replace("{s}", symOf(c))]; }); }
  var HERO_SHOP = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hs1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7fd21a"/></linearGradient><linearGradient id="hs2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16231f"/><stop offset="1" stop-color="#0a100e"/></linearGradient></defs>' +
    '<rect x="14" y="30" width="150" height="92" rx="10" fill="url(#hs2)" stroke="#effe17" stroke-opacity=".5" stroke-width="1.500"/>' +
    '<g><rect x="14" y="14" width="30" height="18" fill="url(#hs1)"/><rect x="44" y="14" width="30" height="18" fill="#2f453d"/><rect x="74" y="14" width="30" height="18" fill="url(#hs1)"/><rect x="104" y="14" width="30" height="18" fill="#2f453d"/><rect x="134" y="14" width="30" height="18" fill="url(#hs1)"/>' +
    '<circle cx="29" cy="32" r="15" fill="url(#hs1)"/><circle cx="59" cy="32" r="15" fill="#2f453d"/><circle cx="89" cy="32" r="15" fill="url(#hs1)"/><circle cx="119" cy="32" r="15" fill="#2f453d"/><circle cx="149" cy="32" r="15" fill="url(#hs1)"/></g>' +
    '<g transform="translate(32 66)" fill="none" stroke="#effe17" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="40" r="3.500" fill="#effe17"/><circle cx="30" cy="40" r="3.500" fill="#effe17"/><path d="M0 2h8l6 30h22l6-22H11"/></g>' +
    '<g><path d="M150 82c0-8 4-12 10-12s10 4 10 12" fill="none" stroke="#effe17" stroke-width="3"/><rect x="138" y="82" width="44" height="42" rx="6" fill="url(#hs1)"/><path d="M200 90c0-7 3-10 8-10s8 3 8 10" fill="none" stroke="#effe17" stroke-width="3"/><rect x="190" y="90" width="36" height="34" rx="6" fill="#7fd21a"/></g></svg>';
  var HERO_PLANS = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hp1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7ad400"/></linearGradient><linearGradient id="hp2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3a2c"/><stop offset="1" stop-color="#0c1413"/></linearGradient></defs>' +
    '<rect x="26" y="24" width="120" height="86" rx="12" fill="url(#hp2)" stroke="#effe17" stroke-opacity=".35" stroke-width="1.500" transform="rotate(-6 86 67)"/>' +
    '<rect x="52" y="30" width="136" height="90" rx="12" fill="url(#hp2)" stroke="#effe17" stroke-opacity=".6" stroke-width="1.500"/>' +
    '<path d="M92 62l10 12 14-18 14 18 10-12-6 26H98z" fill="url(#hp1)"/><rect x="92" y="92" width="76" height="6" rx="3" fill="#2f453d"/><rect x="104" y="104" width="52" height="5" rx="2.500" fill="#2f453d"/>' +
    '<g fill="none" stroke="#effe17" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="m196 40 18 8-18 8-18-8z"/><path d="m178 56 18 8 18-8" opacity=".7"/></g></svg>';
  var HERO_CAT = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hc1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7ad400"/></linearGradient><linearGradient id="hc2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3a2c"/><stop offset="1" stop-color="#0c1413"/></linearGradient></defs>' +
    '<rect x="40" y="30" width="96" height="92" rx="14" fill="url(#hc1)"/><path d="M62 58c0-14 8-22 26-22s26 8 26 22" fill="none" stroke="#2f453d" stroke-width="5" stroke-linecap="round"/><path d="M76 82c8 8 20 8 28-2" fill="none" stroke="#2f453d" stroke-width="5" stroke-linecap="round"/>' +
    '<rect x="146" y="22" width="40" height="36" rx="9" fill="url(#hc2)" stroke="#effe17" stroke-opacity=".6" stroke-width="1.500"/><path d="m154 48 9-10 7 7 6-8 4 11z" fill="none" stroke="#effe17" stroke-width="2.500" stroke-linejoin="round"/>' +
    '<rect x="170" y="64" width="40" height="36" rx="9" fill="url(#hc2)" stroke="#effe17" stroke-opacity=".6" stroke-width="1.500"/><path d="M184 74v16l14-8z" fill="#effe17"/>' +
    '<rect x="132" y="92" width="38" height="34" rx="9" fill="url(#hc2)" stroke="#effe17" stroke-opacity=".6" stroke-width="1.500"/><path d="M151 99l9 5v10l-9 5-9-5v-10zM142 104l9 5 9-5M151 109v10" fill="none" stroke="#effe17" stroke-width="2" stroke-linejoin="round"/></svg>';
  var HERO_FUL = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hf1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7ad400"/></linearGradient><linearGradient id="hf2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3a2c"/><stop offset="1" stop-color="#0c1413"/></linearGradient></defs>' +
    '<rect x="12" y="14" width="150" height="100" rx="10" fill="url(#hf2)" stroke="#effe17" stroke-opacity=".5" stroke-width="1.500"/><rect x="12" y="14" width="150" height="16" rx="10" fill="#223a30"/><circle cx="24" cy="22" r="2.500" fill="#effe17"/><circle cx="33" cy="22" r="2.500" fill="#7ad400"/><circle cx="42" cy="22" r="2.500" fill="#2f453d"/>' +
    '<g fill="none" stroke="url(#hf1)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m26 48 5 5 9-10"/><path d="m26 70 5 5 9-10"/><path d="m26 92 5 5 9-10"/></g><g stroke="#effe17" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"><path d="M52 48h86M52 70h70M52 92h56"/></g>' +
    '<g transform="translate(150 82)"><circle r="30" fill="url(#hf1)"/><circle r="30" fill="none" stroke="#0c1413" stroke-opacity=".25" stroke-width="3" stroke-dasharray="6 5"/><circle r="13" fill="#0c1413"/><path d="m-6 0 4.500 4.500L7 -4.500" fill="none" stroke="#effe17" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  var HERO_AI = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="ha1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7ad400"/></linearGradient><linearGradient id="ha2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3a2c"/><stop offset="1" stop-color="#0c1413"/></linearGradient></defs>' +
    '<g stroke="#effe17" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"><path d="M52 22V10M70 22V10M88 22V10M106 22V10M52 110v12M70 110v12M88 110v12M106 110v12M36 38H24M36 56H24M36 74H24M36 92H24M122 38h12M122 56h12M122 74h12M122 92h12"/></g>' +
    '<rect x="36" y="22" width="86" height="88" rx="14" fill="url(#ha2)" stroke="#effe17" stroke-width="2"/><rect x="46" y="32" width="66" height="68" rx="9" fill="none" stroke="#7ad400" stroke-opacity=".6" stroke-width="1.500"/>' +
    '<text x="79" y="78" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="36" fill="url(#ha1)">AI</text>' +
    '<g transform="translate(168 30)"><rect width="42" height="34" rx="8" fill="url(#ha2)" stroke="#effe17" stroke-opacity=".7" stroke-width="1.500"/><path d="m10 26 8-9 6 6 4-4 6 7" fill="none" stroke="#effe17" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/></g>' +
    '<g transform="translate(150 74)"><rect width="34" height="30" rx="8" fill="url(#ha2)" stroke="#effe17" stroke-opacity=".7" stroke-width="1.500"/><path d="m13 9 12 6-12 6z" fill="#effe17"/></g>' +
    '<g transform="translate(192 80)"><rect width="32" height="32" rx="8" fill="url(#ha2)" stroke="#effe17" stroke-opacity=".7" stroke-width="1.500"/><path d="m16 7 9 5v9l-9 5-9-5v-9z" fill="none" stroke="#effe17" stroke-width="2" stroke-linejoin="round"/></g></svg>';
  var HERO_NT = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hn1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7ad400"/></linearGradient><linearGradient id="hn2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3a2c"/><stop offset="1" stop-color="#0c1413"/></linearGradient></defs>' +
    '<rect x="14" y="30" width="150" height="92" rx="14" fill="url(#hn2)" stroke="#effe17" stroke-width="2"/><path d="m22 42 67 48 67-48" fill="none" stroke="url(#hn1)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<rect x="30" y="98" width="46" height="6" rx="3" fill="#2b3835"/><rect x="30" y="98" width="28" height="6" rx="3" fill="url(#hn1)"/>' +
    '<g transform="translate(150 12)"><path d="M30 10c-13 0-19 9-19 22v14l-8 10h54l-8-10V32c0-13-6-22-19-22z" fill="url(#hn1)"/><path d="M22 66a8 8 0 0 0 16 0" fill="#0c1413" stroke="#effe17" stroke-width="2"/><circle cx="50" cy="12" r="9" fill="#ff5a4d" stroke="#0c1413" stroke-width="2.500"/></g>' +
    '<g stroke="#effe17" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"><path d="M184 90h24M190 102h18"/></g></svg>';
  var HERO_SC = '<svg class="hubart" viewBox="0 0 230 132" aria-hidden="true" focusable="false"><defs><linearGradient id="hc1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#effe17"/><stop offset="1" stop-color="#7ad400"/></linearGradient><linearGradient id="hc2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c3a2c"/><stop offset="1" stop-color="#0c1413"/></linearGradient></defs>' +
    '<path d="M70 8 124 26v34c0 30-22 52-54 64C38 112 16 90 16 60V26z" fill="url(#hc2)" stroke="url(#hc1)" stroke-width="4" stroke-linejoin="round"/><path d="M70 22 112 36v24c0 23-17 40-42 50-25-10-42-27-42-50V36z" fill="none" stroke="#effe17" stroke-opacity=".35" stroke-width="2"/>' +
    '<rect x="50" y="56" width="40" height="32" rx="7" fill="url(#hc1)"/><path d="M56 56v-9a14 14 0 0 1 28 0v9" fill="none" stroke="url(#hc1)" stroke-width="6" stroke-linecap="round"/><circle cx="70" cy="70" r="5" fill="#0c1413"/><path d="M70 72v8" stroke="#0c1413" stroke-width="4" stroke-linecap="round"/>' +
    '<g transform="translate(150 34)"><rect width="62" height="22" rx="7" fill="url(#hc2)" stroke="#effe17" stroke-opacity=".7" stroke-width="1.500"/><rect y="28" width="62" height="22" rx="7" fill="url(#hc2)" stroke="#effe17" stroke-opacity=".7" stroke-width="1.500"/><rect y="56" width="62" height="22" rx="7" fill="url(#hc2)" stroke="#effe17" stroke-opacity=".7" stroke-width="1.500"/><g fill="#effe17"><circle cx="48" cy="11" r="3"/><circle cx="48" cy="39" r="3"/><circle cx="48" cy="67" r="3"/></g><g stroke="#effe17" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"><path d="M10 11h22M10 39h22M10 67h22"/></g></g></svg>';
  var ART = { security: HERO_SC, notices: HERO_NT, ecommerce: HERO_SHOP, plans: HERO_PLANS, catalog: HERO_CAT, fulfilment: HERO_FUL, ai: HERO_AI };
  function secHead(meta) {
    var t = SBD.t, esc = SBD.esc, sub = SECH[meta[0]] || meta[4];
    return '<div class="hubh sech"><div class="hubt"><nav class="crumbs" aria-label="' + esc(t("مسار التنقل")) + '"><a href="#/overview" aria-label="' + esc(t("الرئيسية")) + '">' + SBD.icon("home") + '</a><i aria-hidden="true"></i><a href="#/settings">' + esc(t("إعدادات المنصة")) + '</a><i aria-hidden="true"></i><span aria-current="page">' + esc(t(meta[3])) + "</span></nav>" +
      '<h1>' + SBD.icon(meta[5] || meta[2], "ic hubgear") + "<span>" + esc(t(meta[3])) + '</span><span class="shn">' + meta[1] + "</span></h1><p class=\"mut\">" + esc(t(sub)) + "</p></div>" + (ART[meta[0]] || HERO) + "</div>";
  }
  function cGeneral() {
    var t = SBD.t, esc = SBD.esc, S = SBD.S, f = SBD.field, pl = S.set.platform || {}, br = S.set.brand || {}, tn = S.set.tenancy || {}, df = S.set.defaults || {};
    var tz = pl.timezone || GEN.timezone, cur = df.currency || "DZD", lang = df.lang || "ar", dir = pl.dir === "ltr" ? "ltr" : "rtl", pf = PF[pl.price_format] ? pl.price_format : GEN.price_format, dom = tn.platform_domain || "sabyor.com";
    var tzo = TZ.map(function (x) { return [x[0], t(x[1]) + " (GMT" + x[2] + ")"]; }); if (!TZ.some(function (x) { return x[0] === tz; })) tzo.push([tz, tz]);
    var cuo = CUR.map(function (x) { return [x[0], t(x[1]) + " (" + x[0] + ")"]; }); if (!CUR.some(function (x) { return x[0] === cur; })) cuo.push([cur, cur]);
    var host = location.hostname, domOk = host === dom || host.slice(-(dom.length + 1)) === "." + dom;
    var logo = DATAURL.test(br.logo || "") ? br.logo : "../assets/brand/icon-512.png", fav = DATAURL.test(br.favicon || "") ? br.favicon : "../assets/brand/icon-48.png";
    var bd = function (a) { return kc(a) + SBD.badge("cfg"); };
    var clr = function (label, k) { var v = /^#[0-9a-f]{6}$/i.test(br[k] || "") ? br[k].toUpperCase() : BR[k]; return '<div class="fld clr"><span>' + esc(label) + '</span><div class="cin"><input type="color" value="' + v.toLowerCase() + '" data-c="' + k + '" aria-label="' + esc(label) + '"><input data-f="' + k + '" dir="ltr" maxlength="7" value="' + v + '" inputmode="text" autocomplete="off" spellcheck="false"></div></div>'; };
    var segb = function (v, label) { var on = dir === v; return '<button type="button" role="radio" class="' + (on ? "on" : "") + '" aria-checked="' + (on ? "true" : "false") + '" data-a="gdir" data-v="' + v + '">' + (on ? SBD.icon("check") : "") + "<span>" + esc(t(label)) + "</span></button>"; };
    var card = function (title, ic, body, o) { return SBD.card(title, ic, body + '<div class="cf">' + o.foot + "</div>", { cls: o.cls }); };
    var info = card(t("معلومات المنصة"), "layers", '<div class="fg">' + f(t("اسم المنصة"), "name", pl.name || GEN.name, "text", { req: 1 }) + f(t("العنوان الفرعي"), "tagline", pl.tagline == null ? GEN.tagline : pl.tagline, "text") + "</div>" + f(t("الوصف المختصر"), "description", pl.description == null ? GEN.description : pl.description, "textarea"), { cls: "gc w3", foot: bd("enf") });
    var ident = card(t("الهوية البصرية"), "palette", '<div class="idn"><div class="idt"><div class="idr"><b>' + esc(t("الشعار الرئيسي")) + "</b><small>" + esc(t("SVG أو PNG (يفضل 512×512)")) + '</small><button class="btn g sm" type="button" data-a="pick" data-v="logo">' + SBD.icon("upload") + "<span>" + esc(t("تغيير الشعار")) + '</span></button></div><div class="idr"><b>' + esc(t("شعار المتصفح (Favicon)")) + "</b><small>" + esc(t("ICO أو PNG (64×64)")) + '</small><div class="fvr"><img id="gen-fav" class="fav" src="' + esc(fav) + '" width="40" height="40" alt=""><button class="btn g sm" type="button" data-a="pick" data-v="favicon"><span>' + esc(t("تغيير")) + "</span></button></div></div></div>" +
      '<div class="lgv"><img id="gen-logo" src="' + esc(logo) + '" width="170" height="170" alt="' + esc(t("الشعار الرئيسي")) + '"><button class="pen" type="button" data-a="pick" data-v="logo" aria-label="' + esc(t("تغيير الشعار")) + '">' + SBD.icon("pencil") + '</button></div></div><h4 class="sub">' + esc(t("الألوان الرئيسية")) + '</h4><div class="clg">' + clr(t("اللون الأساسي"), "primary") + clr(t("اللون الثانوي"), "secondary") + clr(t("لون التمييز"), "accent") + '</div><input type="file" id="gen-file-logo" accept="image/png,image/svg+xml,.png,.svg" hidden><input type="file" id="gen-file-favicon" accept="image/png,image/x-icon,image/vnd.microsoft.icon,.png,.ico" hidden>', { cls: "gc w3", foot: bd("enf") });
    var domain = card(t("النطاق الأساسي للمنصة"), "globe", '<div class="dmr"><div class="dom">' + SBD.icon("lock") + '<span class="dpre" dir="ltr">https://</span><input data-f="platform_domain" dir="ltr" value="' + esc(dom) + '" autocomplete="off" spellcheck="false" aria-label="' + esc(t("نطاق المنصة")) + '"></div><span class="dps ' + (domOk ? "ok" : "no") + '">' + (domOk ? SBD.icon("check") : "") + "<span>" + esc(domOk ? t("معتمد") : t("لا يطابق النطاق الحالي للوحة")) + "</span></span></div>", { cls: "gc w6", foot: kc("enf") + SBD.badge("live") });
    var zone = card(t("المنطقة الزمنية"), "clock", f(t("المنطقة الزمنية"), "timezone", tz, "select", { options: tzo, req: 1 }) + SBD.tog(t("ضبط التوقيت الصيفي تلقائياً"), "dst_auto", pl.dst_auto == null ? GEN.dst_auto : !!pl.dst_auto), { cls: "gc w2", foot: bd("enf") });
    var langc = card(t("اللغة والواجهة"), "translate", f(t("اللغة الافتراضية"), "lang", lang, "select", { options: [["ar", "العربية (AR)"], ["fr", "Français (FR)"], ["en", "English (EN)"]], req: 1 }) + '<div class="fld"><span>' + esc(t("اتجاه الواجهة")) + '</span><div class="seg" role="radiogroup" aria-label="' + esc(t("اتجاه الواجهة")) + '">' + segb("rtl", SBD.T("من اليمين إلى اليسار (RTL)")) + segb("ltr", SBD.T("من اليسار إلى اليمين (LTR)")) + '<input type="hidden" data-f="dir" value="' + dir + '"></div></div>', { cls: "gc w2", foot: bd("def") });
    var money = card(t("العملة الافتراضية"), "coins", f(t("العملة"), "currency", cur, "select", { options: cuo, req: 1 }) + f(t("تنسيق الأسعار"), "price_format", pf, "select", { options: fmtOpts(cur) }), { cls: "gc w2", foot: bd("def") });
    return '<div data-form="general"><div class="gen">' + info + ident + domain + langc + money + zone + '</div><div class="savebar"><button class="btn" type="button" data-a="gen-save">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + '</span></button><button class="btn g" type="button" data-a="gen-reset">' + SBD.icon("refresh") + "<span>" + esc(t("استعادة الافتراضي")) + "</span></button></div></div>";
  }
  /* ───── قواعد التجارة الإلكترونية: ست مجموعات ───── */
  var CM = { stock_unit: "piece", allow_oos: false, show_stock: true, max_images: 10, min_order: 0, max_cart_items: 50, reserve_stock: true, reserve_hours: 72, order_prefix: "SAB-", unconfirmed_hours: 24, guest_checkout: true, auto_confirm: false, pay_cod: true, pay_online: true, pay_bank: false, ship_enabled: true, ship_method: "address", ship_calc: "zone", show_eta: true, tax_enabled: false, tax_rate: 0, service_fee: 0 };
  var UNITS = [["piece", SBD.T("قطعة")], ["kg", SBD.T("كيلوغرام")], ["l", SBD.T("لتر")], ["m", SBD.T("متر")], ["box", SBD.T("علبة")]];
  var SHM = [["address", SBD.T("شحن إلى العنوان")], ["pickup", SBD.T("استلام من المتجر")]];
  var SHC = [["zone", SBD.T("حسب المنطقة")], ["flat", SBD.T("سعر ثابت")], ["weight", SBD.T("حسب الوزن")]];
  var IMGS = [5, 10, 15, 20], HRS = [1, 6, 12, 24, 48, 72, 96], HRS2 = [6, 12, 24, 48, 72];
  function cCommerce() {
    var t = SBD.t, esc = SBD.esc, S = SBD.S, c = Object.assign({}, CM, S.set.commerce || {}), sym = symOf((S.set.defaults || {}).currency || "DZD");
    var inf = '<button class="inf" type="button" data-a="tip" aria-expanded="false" aria-label="' + esc(t("شرح")) + '">' + SBD.icon("info") + "</button>";
    var row = function (label, ctrl, tp) { return '<div class="rw"><span class="rl"><span>' + esc(t(label)) + "</span>" + inf + "</span>" + ctrl + '</div><p class="tip" hidden>' + esc(t(tp)) + "</p>"; };
    var sw = function (k, lb) { return '<label class="tgl inl"><input type="checkbox" data-f="' + k + '" aria-label="' + esc(t(lb)) + '"' + (c[k] ? " checked" : "") + '><i class="sw" aria-hidden="true"></i></label>'; };
    var sel = function (k, lb, opts) { return '<select data-f="' + k + '" aria-label="' + esc(t(lb)) + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(c[k]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; };
    var hrs = function (list, k) { var l = list.slice(); if (l.indexOf(+c[k]) < 0) l.push(+c[k]); l.sort(function (a, b) { return a - b; }); return l.map(function (h) { return [h, t("{n} ساعة", { n: SBD.num(h) })]; }); };
    var num = function (k, lb, o) { return '<span class="uin"><input type="number" data-f="' + k + '" dir="ltr" inputmode="decimal" min="' + o.min + '" max="' + o.max + '" step="' + o.step + '" value="' + esc(c[k]) + '" aria-label="' + esc(t(lb)) + '">' + (o.u ? "<i>" + esc(o.u) + "</i>" : "") + "</span>"; };
    var pay = function (k, ic, label) { return '<label class="pay"><input type="checkbox" data-f="' + k + '"' + (c[k] ? " checked" : "") + '><span class="pt">' + esc(t(label)) + "</span>" + SBD.icon(ic) + "</label>"; };
    var foot = kc("def") + SBD.badge("cfg");
    var cc = function (title, ic, body) { return SBD.card(t(title), ic, body + '<div class="cf">' + foot + "</div>", { cls: "gc w2" }); };
    var c1 = cc(SBD.T("المتجر والمنتجات"), "layers",
      row(SBD.T("الوحدة الافتراضية للمخزون"), sel("stock_unit", SBD.T("الوحدة الافتراضية للمخزون"), UNITS.map(function (u) { return [u[0], t(u[1])]; })), SBD.T("الوحدة التي يُحسب بها مخزون المنتجات الجديدة.")) +
      row(SBD.T("السماح ببيع منتج بدون مخزون"), sw("allow_oos", SBD.T("السماح ببيع منتج بدون مخزون")), SBD.T("عند التفعيل يقبل المتجر طلب منتج نفد مخزونه.")) +
      row(SBD.T("عرض حالة المخزون للعميل"), sw("show_stock", SBD.T("عرض حالة المخزون للعميل")), SBD.T("يعرض للعميل إن كان المنتج متوفراً أو نافداً.")) +
      row(SBD.T("الحد الأقصى لصور المنتج"), sel("max_images", SBD.T("الحد الأقصى لصور المنتج"), IMGS.map(function (n) { return [n, SBD.num(n)]; })), SBD.T("أقصى عدد صور يرفعه التاجر للمنتج الواحد.")));
    var c2 = cc(SBD.T("السلة والشراء"), "cart",
      row(SBD.T("الحد الأدنى لقيمة الطلب"), num("min_order", SBD.T("الحد الأدنى لقيمة الطلب"), { min: 0, max: 10000000, step: "0.01", u: sym }), SBD.T("لا يُقبل طلب أقل من هذه القيمة. القيمة 0 تعني بلا حد أدنى.")) +
      row(SBD.T("الحد الأقصى لعدد المنتجات في السلة"), num("max_cart_items", SBD.T("الحد الأقصى لعدد المنتجات في السلة"), { min: 1, max: 500, step: "1" }), SBD.T("أقصى عدد من الوحدات في سلة واحدة.")) +
      row(SBD.T("حجز المخزون عند إنشاء الطلب"), sw("reserve_stock", SBD.T("حجز المخزون عند إنشاء الطلب")), SBD.T("يُحجز المخزون للطلب فور إنشائه حتى يُؤكَّد أو ينتهي الحجز.")) +
      row(SBD.T("مدة حجز المخزون"), sel("reserve_hours", SBD.T("مدة حجز المخزون"), hrs(HRS, "reserve_hours")), SBD.T("المدة التي يبقى فيها المخزون محجوزاً قبل أن يعود للبيع.")));
    var c3 = cc(SBD.T("الطلبات"), "basket",
      row(SBD.T("رقم الطلب التلقائي"), '<span class="uin"><input data-f="order_prefix" dir="ltr" maxlength="8" value="' + esc(c.order_prefix) + '" autocomplete="off" spellcheck="false" aria-label="' + esc(t("رقم الطلب التلقائي")) + '"><i>' + esc(t("البادئة")) + "</i></span>", SBD.T("بادئة تسبق رقم كل طلب جديد، مثل SAB-1001. أحرف لاتينية وأرقام وشرطة حتى 8.")) +
      row(SBD.T("حد صلاحية الطلب غير المؤكد"), sel("unconfirmed_hours", SBD.T("حد صلاحية الطلب غير المؤكد"), hrs(HRS2, "unconfirmed_hours")), SBD.T("تُلغى الطلبات غير المؤكدة تلقائياً بعد هذه المدة.")) +
      row(SBD.T("السماح بطلب بدون حساب"), sw("guest_checkout", SBD.T("السماح بطلب بدون حساب")), SBD.T("يسمح للزائر بإتمام الطلب دون إنشاء حساب.")) +
      row(SBD.T("تأكيد الطلب التلقائي"), sw("auto_confirm", SBD.T("تأكيد الطلب التلقائي")), SBD.T("يُعتبر كل طلب جديد مؤكداً دون مراجعة يدوية.")));
    var c4 = cc(SBD.T("الدفع"), "card",
      '<div class="rw"><span class="rl"><span>' + esc(t("طرق الدفع المفعلة")) + "</span>" + inf + '</span></div><p class="tip" hidden>' + esc(t("طرق الدفع التي تُفعَّل افتراضياً. مفاتيح بوابات الدفع تُضبط في قسم الذكاء الاصطناعي والتكاملات.")) + '</p><div class="pays">' + pay("pay_cod", "cash", SBD.T("الدفع عند الاستلام (COD)")) + pay("pay_online", "card", SBD.T("الدفع الإلكتروني")) + pay("pay_bank", "bank", SBD.T("التحويل البنكي")) + '</div><p class="hint"><a href="#/settings/ai">' + esc(t("مفاتيح بوابات الدفع: الذكاء الاصطناعي والتكاملات")) + "</a></p>");
    var c5 = cc(SBD.T("الشحن والتوصيل"), "truck",
      row(SBD.T("تفعيل الشحن"), sw("ship_enabled", SBD.T("تفعيل الشحن")), SBD.T("يفعّل خيار الشحن افتراضياً.")) +
      row(SBD.T("طريقة الشحن الافتراضية"), sel("ship_method", SBD.T("طريقة الشحن الافتراضية"), SHM.map(function (u) { return [u[0], t(u[1])]; })), SBD.T("الطريقة المقترحة للتسليم.")) +
      row(SBD.T("حساب تكلفة الشحن"), sel("ship_calc", SBD.T("حساب تكلفة الشحن"), SHC.map(function (u) { return [u[0], t(u[1])]; })), SBD.T("طريقة احتساب تكلفة الشحن الافتراضية. أسعار شركات الشحن تُضبط في كل متجر.")) +
      row(SBD.T("عرض مدة التوصيل للعميل"), sw("show_eta", SBD.T("عرض مدة التوصيل للعميل")), SBD.T("يعرض للعميل المدة المتوقعة للتوصيل.")));
    var c6 = cc(SBD.T("الضرائب والرسوم"), "coins",
      row(SBD.T("تفعيل الضرائب على الطلبات"), sw("tax_enabled", SBD.T("تفعيل الضرائب على الطلبات")), SBD.T("يضيف الضريبة إلى الطلبات.")) +
      row(SBD.T("نسبة الضريبة الافتراضية (%)"), num("tax_rate", SBD.T("نسبة الضريبة الافتراضية (%)"), { min: 0, max: 100, step: "0.01", u: "%" }), SBD.T("النسبة المئوية للضريبة عند تفعيلها.")) +
      row(SBD.T("رسوم خدمة المنصة (%)"), num("service_fee", SBD.T("رسوم خدمة المنصة (%)"), { min: 0, max: 100, step: "0.01", u: "%" }), SBD.T("نسبة رسوم خدمة المنصة المقترحة على الطلبات.")));
    return '<div data-form="commerce"><div class="gen c6">' + c1 + c2 + c3 + c4 + c5 + c6 + '</div><div class="savebar"><button class="btn" type="button" data-a="com-save">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + '</span></button><button class="btn g" type="button" data-a="com-reset">' + SBD.icon("refresh") + "<span>" + esc(t("استعادة الافتراضي")) + "</span></button></div></div>" +
      SBD.note(esc(t("تضبط هذه الصفحة القواعد الافتراضية المشتركة فقط، ولا تدير طلبات التجار الفعلية. الباقات والحصص والأسعار في قسم الباقات، ومفاتيح بوابات الدفع وشركات الشحن في قسم التكاملات. القيم تُحفظ كتهيئة ولا تُنفَّذ في المتاجر بعد.")));
  }
  V.settings = {
    title: SBD.T("إعدادات المنصة"),
    load: async function () {
      await SBD.loadCore(); var d = SBD.db, x = SBD.setx = { st: {}, s2: {}, admins: null };
      await Promise.all([d.rpc("saas_stats", { p_days: 30 }).then(function (r) { x.st = r || {}; }).catch(function () { /* اختياري */ }), d.rpc("saas_stats2").then(function (r) { x.s2 = r || {}; }).catch(function () { /* اختياري */ }),
        d.rpc("saas_admin_list").then(function (r) { x.admins = r; SBD.team = { ok: true, rows: r }; }).catch(function () { /* اختياري */ }), SBD.loadRel(["audit", "sorders", "outbox"]).catch(function () { /* اختياري */ })]);
    },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, f = SBD.field, x = SBD.setx || { st: {}, s2: {}, admins: null }, sec = OLD[cur.a] || cur.a || "";
      var tn = S.set.tenancy || {}, lc = S.set.lifecycle || {}, pl = S.set.platform || {}, df = S.set.defaults || {}, ops = S.set.ops || {}, mail = S.set.mail || {};
      var save = function (k, noReset) { return '<div class="act"><button class="btn" type="button" data-a="set-save" data-v="' + k + '">' + SBD.icon("save") + "<span>" + esc(t("حفظ")) + '</span></button>' + (noReset ? "" : '<button class="btn g" type="button" data-a="set-reset" data-v="' + k + '">' + esc(t("استعادة القيم الافتراضية")) + "</button>") + "</div>"; };
      var link = function (href, label) { return '<a class="btn g sm" href="' + href + '">' + esc(t(label)) + "</a>"; };
      var rows3 = function (items) { return '<div class="tw"><table class="mx"><thead><tr><th>' + esc(t("البند")) + "</th><th>" + esc(t("الفئة")) + "</th><th>" + esc(t("أين يُدار")) + "</th></tr></thead><tbody>" + items.map(function (r) { return "<tr><td class=\"b\">" + esc(t(r[0])) + "</td><td>" + kc(r[1]) + "</td><td>" + (r[3] ? '<a href="' + r[3] + '">' + esc(t(r[2])) + "</a>" : esc(t(r[2]))) + "</td></tr>"; }).join("") + "</tbody></table></div>"; };
      /* ── بطاقات مشتركة ── */
      var cContact = function () { return SBD.card(t("جهات التواصل"), "bell", '<div class="fg">' + f(t("البريد الرسمي للتواصل"), "contact_email", pl.contact_email || "", "email", { ltr: 1 }) + f(t("رقم واتساب الدعم"), "whatsapp", pl.whatsapp || "", "text", { ltr: 1 }) + "</div>" + save("platform", true), { form: "platform", badge: kc("enf") + SBD.badge("cfg") }); };
      var cOps = function () { return SBD.card(t("التشغيل"), "cog", SBD.tog(t("وضع الصيانة"), "maintenance", !!ops.maintenance, t("يُسجَّل فقط؛ الموقع العام لا يقرؤه بعد")) + '<div class="fg">' + f(t("رسالة الصيانة"), "maintenance_msg", ops.maintenance_msg || "", "text") + "</div>" + save("ops", true), { form: "ops", badge: kc("enf") + SBD.badge("cfg") }); };
      var cNames = function () { return SBD.card(t("عناوين المتاجر"), "globe", '<div class="fg">' + f(t("سقف تغيير العنوان"), "rename_cap", tn.rename_cap == null ? 3 : tn.rename_cap, "number", { min: 0 }) + f(t("نافذة السقف (يوم)"), "rename_window_days", tn.rename_window_days == null ? 30 : tn.rename_window_days, "number", { min: 1 }) + f(t("مدة تحويل 301 للعنوان القديم (يوم)"), "redirect_days", tn.redirect_days == null ? 90 : tn.redirect_days, "number", { min: 1 }) + "</div>" + save("tenancy", true), { form: "tenancy", badge: kc("enf") + SBD.badge("live") }); };
      var cDefaults = function () { return SBD.card(t("الباقة الافتراضية للحساب الجديد"), "users", '<div class="fg">' + f(t("الباقة الافتراضية"), "plan", df.plan || "free", "select", { options: SBD.planOpts() }) + "</div>" + save("defaults", true), { form: "defaults", badge: kc("def") + SBD.badge("cfg") }); };
      var cLife = function () { return SBD.card(t("سياسة الخمول والحذف"), "pulse", '<div class="fg">' + f(t("أيام الخمول قبل التنبيه"), "inactive_days", tn.inactive_days == null ? 30 : tn.inactive_days, "number", { min: 1 }) + f(t("مهلة السماح بعد التنبيه (يوم)"), "grace_days", tn.grace_days == null ? 14 : tn.grace_days, "number", { min: 1 }) + f(t("الإنذار النهائي قبل الحذف (يوم)"), "final_warn_days", tn.final_warn_days == null ? 3 : tn.final_warn_days, "number", { min: 1 }) + f(t("الاحتفاظ بعد الحذف (يوم)"), "retention_days", tn.retention_days == null ? 30 : tn.retention_days, "number", { min: 1 }) + f(t("حدّ تسجيل النشاط (دقائق)"), "activity_throttle_minutes", tn.activity_throttle_minutes == null ? 5 : tn.activity_throttle_minutes, "number", { min: 1 }) + "</div>" + SBD.note(esc(t("المنطق: تنبيه بعد أيام الخمول، ثم مهلة السماح، ثم إنذار نهائي قبل الحذف. زيارات الزبائن والروبوتات لا تُعدّ نشاطاً. لا يُحذف الموقع وعليه التزامات مفتوحة.")) + " " + esc(t("إجمالي المهلة: {n} يوماً.", { n: (tn.inactive_days || 30) + (tn.grace_days || 14) }))) + save("tenancy"), { form: "tenancy", badge: kc("enf") + SBD.badge("live") }); };
      var cRun = function () { return SBD.card(t("تشغيل دورة الحياة الآن"), "refresh", '<p class="mut">' + esc(t("يُنفَّذ المجدول فعلياً على قاعدة البيانات المتصلة: تنبيه، أرشفة، حذف. آخر تشغيل: {d}", { d: SBD.fmt(lc.last_run) })) + '</p><div class="act"><button class="btn" type="button" data-a="lc-run">' + SBD.icon("refresh") + "<span>" + esc(t("تشغيل الآن")) + "</span></button></div>"); };
      var cWarn = function () { return SBD.card(t("تنبيهات دورة حياة المواقع"), "bell", '<div class="fg">' + f(t("أيام تنبيه الاقتراب (مفصولة بفاصلة)"), "warn_days", (lc.warn_days || [7, 3, 1]).join(","), "text", { ltr: 1 }) + f(t("أيام تنبيه الحذف (مفصولة بفاصلة)"), "delete_warn_days", (lc.delete_warn_days || [7, 1]).join(","), "text", { ltr: 1 }) + "</div>" + save("lifecycle"), { form: "lifecycle", badge: kc("enf") + SBD.badge("live") }); };
      var cMail = function () { return SBD.card(t("البريد"), "bell", '<div class="fg">' + f(t("اسم المرسل"), "from_name", mail.from_name || "", "text") + f(t("بريد المرسل"), "from_email", mail.from_email || "", "email", { ltr: 1 }) + "</div>" + SBD.note(esc(t("كلمات مرور SMTP لا تُحفظ هنا أبداً؛ تُضبط كسرّ في خدمة الإشعارات."))) + save("mail"), { form: "mail", badge: kc("enf") + SBD.badge("cfg") }); };
      var sub = function (title) { var s = null; SEC.forEach(function (c) { if (c[0] === title) s = c; }); return s; };
      /* ── البوابة ── */
      if (!sec) {
        var last = null; Object.keys(S.setAt || {}).forEach(function (k) { if (S.setAt[k] && (!last || S.setAt[k] > last)) last = S.setAt[k]; });
        var who = ""; (SBD.rel.audit || []).some(function (a) { if (a.tbl === "saas_settings") { who = a.actor || ""; return true; } return false; });
        var rtl = document.documentElement.dir === "rtl", arrow = rtl ? "←" : "→";
        var h = '<div class="hubh"><div class="hubt"><h1>' + SBD.icon("cog", "ic hubgear") + "<span>" + esc(t("مركز إعدادات SABYOR")) + '</span></h1><p class="mut">' + esc(t("إدارة القواعد والسياسات المركزية للمنصة وجميع خدماتها.")) + "</p></div>" + HERO + "</div>";
        h += '<div class="hubs"><div class="hc">' + SBD.icon("cal") + "<div><small>" + esc(t("آخر تعديل")) + "</small><b>" + esc(last ? SBD.fmt(last) : "—") + "</b>" + (who ? "<small>" + esc(t("بواسطة: {n}", { n: who })) + "</small>" : "") + '</div></div><div class="hc">' + SBD.icon("shield") + "<div><small>" + esc(t("حالة الإعدادات")) + '</small><span class="pill ok">' + esc(Object.keys(S.set).length ? t("مفعّلة") : t("افتراضية")) + '</span></div></div><div class="hc">' + SBD.icon("layers") + "<div><small>" + esc(t("عدد الأقسام")) + "</small><b>" + esc(t("{n} أقسام رئيسية", { n: SBD.num(SEC.length) })) + "</b></div></div></div>";
        h += '<div class="hubg">' + SEC.map(function (c, i) { return '<a class="hcard' + (i === 0 ? " on" : "") + '" href="#/settings/' + c[0] + '"><span class="hn">' + c[1] + '</span><span class="hic">' + SBD.icon(c[2], "ic hi") + "</span><h3>" + esc(t(c[3])) + "</h3><p>" + esc(t(c[4])) + '</p><span class="hbtn">' + esc(t("فتح الإعدادات")) + " <i aria-hidden=\"true\">" + arrow + "</i></span></a>"; }).join("") + "</div>";
        return h;
      }
      /* ── المفاتيح الخام (متقدّم) ── */
      if (sec === "advanced") { var keys = Object.keys(S.set); return SBD.head(esc(t("المفاتيح الخام")), "", "", ["#/settings", t("مركز الإعدادات")]) + SBD.card(t("المفاتيح الخام"), "code", keys.map(function (k) { return '<details><summary class="ltr">' + esc(k) + '</summary><div class="fld wide"><textarea data-raw="' + esc(k) + '" dir="ltr" rows="8">' + esc(JSON.stringify(S.set[k], null, 2)) + '</textarea></div><div class="act"><button class="btn sm" type="button" data-a="raw-save" data-v="' + esc(k) + '">' + esc(t("حفظ")) + "</button></div></details>"; }).join("") + SBD.note(esc(t("تعديل مباشر لقيم JSON. تحقّق منها قبل الحفظ؛ الأخطاء في المفاتيح المفروضة تؤثر على المنصة فوراً.")))); }
      var meta = sub(sec); if (!meta) return SBD.head(esc(t("إعدادات المنصة")), "", "", ["#/settings", t("مركز الإعدادات")]) + SBD.note(esc(t("قسم غير موجود")));
      var o = secHead(meta);
      var st = x.st || {}, tk = st.tickets || {}, s2 = x.s2 || {};
      if (sec === "general") { pend = {}; return o + cGeneral() + SBD.note('<a href="#/settings/advanced">' + esc(t("متقدّم: المفاتيح الخام")) + "</a>"); }
      if (sec === "ecommerce") return o + cCommerce();
      if (sec === "plans") return o + cPlans(cur, { life: cLife, run: cRun, names: cNames, defs: cDefaults });
      if (sec === "catalog") return o + cCatalog();
      if (sec === "fulfilment") return o + cFulfil();
      if (sec === "ai") return o + cAi(s2);
      if (sec === "notices") return o + cNotices(cWarn() + cContact());
      if (sec === "security") return o + cSecurity(x.admins, cOps());
      if (sec === "apps") return o + cApps();
      return o;
    }
  };
  var _r = V.settings.render; V.settings.render = function (cur) { var h = _r(cur), sc = OLD[cur.a] || cur.a; return h + (SEC.some(function (c) { return c[0] === sc; }) ? legend() : ""); };
  var DEFAULTS = { tenancy: { platform_domain: "sabyor.com", rename_cap: 3, rename_window_days: 30, redirect_days: 90, inactive_days: 30, grace_days: 14, final_warn_days: 3, retention_days: 30, activity_throttle_minutes: 5 }, defaults: { plan: "free", lang: "ar", currency: "DZD" }, platform: { name: "Sabyor", contact_email: "", whatsapp: "" }, ops: { maintenance: false, maintenance_msg: "" }, mail: { from_name: "", from_email: "" }, lifecycle: { warn_days: [7, 3, 1], delete_warn_days: [7, 1] } };
  function intOf(v, d) { var n = parseInt(v, 10); return isFinite(n) && n >= 0 ? n : d; }
  function daysOf(s) { return String(s || "").split(",").map(function (x) { return parseInt(x.trim(), 10); }).filter(function (n) { return isFinite(n) && n > 0; }); }
  A["set-save"] = async function (k, el) {
    var g = SBD.vals(el.closest("[data-form]")), cur = Object.assign({}, SBD.S.set[k] || {}), v;
    if (k === "tenancy") { v = Object.assign(cur, g, {}); ["rename_cap", "rename_window_days", "redirect_days", "inactive_days", "grace_days", "final_warn_days", "retention_days", "activity_throttle_minutes"].forEach(function (n) { if (g[n] !== undefined) v[n] = intOf(g[n], cur[n] != null ? cur[n] : DEFAULTS.tenancy[n]); }); if (g.platform_domain !== undefined && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(v.platform_domain || "")) return SBD.toast(SBD.t("نطاق المنصة غير صالح"), "", true); }
    else if (k === "lifecycle") { var w = daysOf(g.warn_days), d = daysOf(g.delete_warn_days); if (!w.length || !d.length) return SBD.toast(SBD.t("أدخل أرقاماً موجبة مفصولة بفاصلة"), "", true); v = Object.assign(cur, { warn_days: w, delete_warn_days: d }); }
    else v = Object.assign(cur, g);
    await SBD.putSetting(k, v); SBD.toast(SBD.t("حُفظت الإعدادات"));
  };
  /* ───── الإعدادات العامة: الأحداث والحفظ ───── */
  A.pick = function (v) { var i = document.getElementById("gen-file-" + v); if (i) i.click(); };
  A.gdir = function (v, el) {
    var g = el.closest(".seg"); if (!g) return;
    g.querySelectorAll("button").forEach(function (b) { var on = b === el; b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); var c = b.querySelector(".ic"); if (c) c.remove(); if (on) b.insertAdjacentHTML("afterbegin", SBD.icon("check")); });
    g.querySelector("input").value = v;
  };
  document.addEventListener("input", function (e) {
    var el = e.target; if (!el || !el.closest || !el.closest(".gen")) return;
    if (el.dataset && el.dataset.c) { var tx = el.parentNode.querySelector("[data-f]"); if (tx) tx.value = el.value.toUpperCase(); return; }
    if (el.dataset && /^(primary|secondary|accent)$/.test(el.dataset.f || "")) { var v = el.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) { var sw = el.parentNode.querySelector("[data-c]"); if (sw) sw.value = v.toLowerCase(); } }
  });
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el || !el.closest || !el.closest(".gen")) return;
    if (el.dataset && el.dataset.f === "currency") { var sel = el.closest(".gen").querySelector('[data-f="price_format"]'); if (sel) fmtOpts(el.value).forEach(function (o, i) { if (sel.options[i]) sel.options[i].textContent = o[1]; }); return; }
    if (!/^gen-file-(logo|favicon)$/.test(el.id || "")) return;
    var kind = el.id.slice(9), fl = el.files && el.files[0]; if (!fl) return;
    var logo = kind === "logo", lim = logo ? 200 * 1024 : 50 * 1024, okT = logo ? /\.(png|svg)$/i.test(fl.name) && /^image\/(png|svg\+xml)$/.test(fl.type) : /\.(png|ico)$/i.test(fl.name);
    if (!okT || fl.size > lim) { el.value = ""; return SBD.toast(SBD.t("الملف غير مدعوم أو أكبر من الحد المسموح"), SBD.t(logo ? SBD.T("PNG أو SVG حتى 200 ك.ب") : SBD.T("PNG أو ICO حتى 50 ك.ب")), true); }
    var rd = new FileReader(); rd.onload = function () {
      var mime = /\.svg$/i.test(fl.name) ? "image/svg+xml" : /\.ico$/i.test(fl.name) ? "image/x-icon" : "image/png", b64 = String(rd.result).split(",")[1] || "", url = "data:" + mime + ";base64," + b64;
      if (!DATAURL.test(url)) return SBD.toast(SBD.t("الملف غير مدعوم أو أكبر من الحد المسموح"), "", true);
      pend[kind] = url; var im = document.getElementById(logo ? "gen-logo" : "gen-fav"); if (im) im.src = url; SBD.toast(SBD.t("معاينة غير محفوظة"), SBD.t("اضغط «حفظ التغييرات» لتثبيتها"));
    }; rd.readAsDataURL(fl);
  });
  async function putIf(k, v) { if (JSON.stringify(SBD.S.set[k] == null ? null : SBD.S.set[k]) !== JSON.stringify(v)) await SBD.putSetting(k, v); }
  A["gen-save"] = async function (_v, el) {
    var S = SBD.S, t = SBD.t, g = SBD.vals(el.closest("[data-form]")), bad = function (m) { return SBD.toast(t(m), "", true); };
    if (!g.name) return bad(SBD.T("اسم المنصة مطلوب"));
    if (g.name.length > 60 || g.tagline.length > 120 || g.description.length > 400) return bad(SBD.T("نص أطول من الحد المسموح"));
    var okc = ["primary", "secondary", "accent"].every(function (c) { return /^#[0-9a-f]{6}$/i.test(g[c] || ""); }); if (!okc) return bad(SBD.T("لون غير صالح. الصيغة: #RRGGBB"));
    var dom = (g.platform_domain || "").toLowerCase(); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) return bad(SBD.T("نطاق المنصة غير صالح"));
    if (!/^(ar|fr|en)$/.test(g.lang) || !/^(rtl|ltr)$/.test(g.dir) || !PF[g.price_format] || !/^[A-Za-z0-9_\/+-]{1,40}$/.test(g.timezone) || !/^[A-Z]{3}$/.test(g.currency)) return bad(SBD.T("قيمة غير صالحة"));
    var tn = S.set.tenancy || {}, old = tn.platform_domain || "sabyor.com";
    if (dom !== old) { var ok = await SBD.confirmBox(t("تغيير نطاق المنصة يؤثر على عناوين المتاجر الافتراضية لكل التجار. متابعة؟"), { danger: true, ok: t("تغيير النطاق") }); if (!ok) return; }
    var br = Object.assign({}, S.set.brand || {}, { primary: g.primary.toUpperCase(), secondary: g.secondary.toUpperCase(), accent: g.accent.toUpperCase() }); if (pend.logo) br.logo = pend.logo; if (pend.favicon) br.favicon = pend.favicon;
    await putIf("platform", Object.assign({}, S.set.platform || {}, { name: g.name, tagline: g.tagline, description: g.description, timezone: g.timezone, dst_auto: !!g.dst_auto, dir: g.dir, price_format: g.price_format }));
    await putIf("brand", br);
    if (dom !== old) await putIf("tenancy", Object.assign({}, tn, { platform_domain: dom }));
    await putIf("defaults", Object.assign({}, S.set.defaults || {}, { lang: g.lang, currency: g.currency }));
    pend = {}; SBD.draw(); SBD.toast(t("حُفظت الإعدادات العامة"));
  };
  A["gen-reset"] = async function () {
    var S = SBD.S, t = SBD.t, tn = S.set.tenancy || {}, ok = await SBD.confirmBox(t("ستُستعاد القيم الافتراضية لإعدادات هذه الصفحة، بما فيها نطاق المنصة والشعار."), { danger: true, ok: t("استعادة") }); if (!ok) return;
    var br = Object.assign({}, S.set.brand || {}, BR); delete br.logo; delete br.favicon;
    await putIf("platform", Object.assign({}, S.set.platform || {}, GEN)); await putIf("brand", br);
    await putIf("tenancy", Object.assign({}, tn, { platform_domain: DEFAULTS.tenancy.platform_domain })); await putIf("defaults", Object.assign({}, S.set.defaults || {}, { lang: "ar", currency: "DZD" }));
    pend = {}; SBD.draw(); SBD.toast(t("استُعيدت القيم الافتراضية"));
  };
  /* ───── قواعد التجارة: الأحداث والحفظ ───── */
  /* ───── الباقات والحصص (03) ───── */
  var PC = { enabled: true, trial_on: true, trial_days: 7, auto_renew: false, cycle_days: 30, invoice: "yearly_discount", allow_change: true, trial_per_account: true, expiry_grace: 7, expiry_action: "suspend", yearly_discount: 20, proration: "renewal", downgrade_guard: true };
  var PTR = [3, 7, 14, 30], PCY = [30, 90, 180, 365], PGR = [0, 3, 7, 14, 30];
  var PINV = [["monthly", SBD.T("شهري")], ["yearly_discount", SBD.T("سنوي (خصم تلقائي)")], ["yearly", SBD.T("سنوي")]];
  var PEXP = [["suspend", SBD.T("إيقاف الموقع")], ["readonly", SBD.T("وضع القراءة فقط")], ["downgrade", SBD.T("الانتقال لأدنى باقة")]];
  var PPRO = [["renewal", SBD.T("عند التجديد")], ["now", SBD.T("فوري بتناسب المدة")]];
  var PIC = ["rocket", "diamond", "trophy", "crown"];
  var PQ = [["max_sites", SBD.T("عدد المتاجر"), "box", ""], ["products", SBD.T("عدد المنتجات"), "layers", ""], ["storage", SBD.T("مساحة التخزين"), "db", "MB"], ["team", SBD.T("فريق العمل"), "users", ""], ["upload_mb", SBD.T("حجم رفع الملفات"), "upload", "MB"]];
  var PTABS = ["", "quotas", "subscription", "upgrades"];
  var PKEYS = ["enabled", "trial_on", "trial_days", "auto_renew", "cycle_days", "invoice", "allow_change", "trial_per_account", "expiry_grace", "expiry_action", "yearly_discount", "proration", "downgrade_guard"];
  function plansList() { return SBD.S.pl.filter(function (p) { return p.plan !== "owner"; }).slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0) || String(a.plan).localeCompare(String(b.plan)); }); }
  function pfeat(p) { return (SBD.S.set.plan_features || {})[p.plan] || {}; }
  function qval(p, k) { return k === "max_sites" ? p.max_sites : pfeat(p)[k]; }
  function qfmt(k, v) {
    var t = SBD.t; if (v == null || v === "") return t("غير محدود");
    if (k === "storage" || k === "upload_mb") return v >= 1024 ? SBD.num(Math.round(v / 102.4) / 10) + " GB" : SBD.num(v) + " MB";
    return SBD.num(v);
  }
  function dayTxt(n) { return +n <= 10 ? SBD.t("{n} أيام", { n: SBD.num(n) }) : SBD.t("{n} يوماً", { n: SBD.num(n) }); }
  function pKit(c) {
    var t = SBD.t, esc = SBD.esc;
    var inf = '<button class="inf" type="button" data-a="tip" aria-expanded="false" aria-label="' + esc(t("شرح")) + '">' + SBD.icon("info") + "</button>";
    return {
      row: function (label, ctrl, tp) { return '<div class="rw"><span class="rl"><span>' + esc(t(label)) + "</span>" + inf + "</span>" + ctrl + '</div><p class="tip" hidden>' + esc(t(tp)) + "</p>"; },
      sw: function (k, lb) { return '<label class="tgl inl"><input type="checkbox" data-f="' + k + '" aria-label="' + esc(t(lb)) + '"' + (c[k] ? " checked" : "") + '><i class="sw" aria-hidden="true"></i></label>'; },
      sel: function (k, lb, opts) { return '<select data-f="' + k + '" aria-label="' + esc(t(lb)) + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(c[k]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; },
      num: function (k, lb, o) { return '<span class="uin"><input type="number" data-f="' + k + '" dir="ltr" inputmode="decimal" min="' + o.min + '" max="' + o.max + '" step="' + o.step + '" value="' + esc(c[k]) + '" aria-label="' + esc(t(lb)) + '">' + (o.u ? "<i>" + esc(o.u) + "</i>" : "") + "</span>"; },
      nums: function (list, k, fmt) { var l = list.slice(); if (l.indexOf(+c[k]) < 0) l.push(+c[k]); l.sort(function (a, b) { return a - b; }); return l.map(function (n) { return [n, fmt(n)]; }); }
    };
  }
  function pSave(act, reset) { var t = SBD.t, esc = SBD.esc; return '<div class="savebar"><button class="btn" type="button" data-a="' + act + '">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + "</span></button>" + (reset ? '<button class="btn g" type="button" data-a="' + reset + '">' + SBD.icon("refresh") + "<span>" + esc(t("استعادة الافتراضي")) + "</span></button>" : "") + "</div>"; }
  function pCard(p, i) {
    var t = SBD.t, esc = SBD.esc, S = SBD.S, ft = pfeat(p), sym = symOf((S.set.defaults || {}).currency || "DZD"), per = p.period_days;
    var perTxt = per == null ? "" : (+per === 30 ? t("شهرياً") : +per === 365 ? t("سنوياً") : t("كل {n} يوم", { n: SBD.num(per) }));
    var price = !+p.price ? t("مجانية") : SBD.num(p.price) + " " + sym + (perTxt ? " / " + perTxt : "");
    var b = [];
    b.push(p.max_sites == null ? t("متاجر غير محدودة") : +p.max_sites === 1 ? t("متجر واحد") : t("حتى {n} متاجر", { n: SBD.num(p.max_sites) }));
    b.push(ft.products == null ? t("منتجات غير محدودة") : t("حتى {n} منتج", { n: SBD.num(ft.products) }));
    b.push(ft.team == null ? t("فريق عمل غير محدود") : t("فريق عمل ({n})", { n: SBD.num(ft.team) }));
    if (ft.api) b.push(t("وصول API"));
    if (ft.own_domain) b.push(t("نطاق مستقل"));
    var n = S.si.filter(function (s) { return s.plan === p.plan && s.status !== "deleted"; }).length;
    return '<article class="pcard pc' + (i % 6) + (ft.popular ? " pop" : "") + (p.active ? "" : " off") + '">' + (ft.popular ? '<span class="ptag">' + SBD.icon("star") + esc(t("الأكثر شيوعاً")) + "</span>" : "") +
      '<header><span class="pic">' + SBD.icon(PIC[i % 4]) + '</span><div class="pnm"><b>' + esc(p.label || p.plan) + "</b><small>" + esc(ft.tier || p.plan) + "</small></div>" + (p.active ? "" : SBD.pill(t("معطّلة"), "")) + "</header>" +
      '<p class="ppr">' + esc(price) + "</p><ul class=\"pfl\">" + b.slice(0, 5).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<div class="pfo"><small class="mut">' + esc(t("{n} موقع", { n: SBD.num(n) })) + '</small><span class="pac"><a class="btn g sm" href="#/subscriptions/plan/' + esc(p.plan) + '">' + esc(t("تعديل")) + " " + SBD.icon("pencil") + "</a>" +
      '<details class="mn"><summary class="btn g sm" aria-label="' + esc(t("المزيد")) + '">' + SBD.icon("dots") + '</summary><div class="mnl"><button type="button" data-a="plan-tgl" data-v="' + esc(p.plan) + '">' + esc(p.active ? t("تعطيل الباقة") : t("تفعيل الباقة")) + '</button><button type="button" class="dng" data-a="plan-del" data-v="' + esc(p.plan) + '">' + esc(t("حذف الباقة")) + "</button></div></details></span></div></article>";
  }
  function qTable(list, edit) {
    var t = SBD.t, esc = SBD.esc;
    var head = "<tr><th>" + esc(t("الميزة / الحصة")) + "</th>" + list.map(function (p, i) { return '<th><span class="qh pc' + (i % 6) + '">' + esc(p.label || p.plan) + "</span></th>"; }).join("") + "</tr>";
    var body = PQ.map(function (q) {
      return '<tr><th class="ql">' + SBD.icon(q[2]) + "<span>" + esc(t(q[1])) + (q[3] ? " (" + q[3] + ")" : "") + "</span></th>" + list.map(function (p) {
        var v = qval(p, q[0]);
        return "<td>" + (edit ? '<input type="number" min="0" step="1" dir="ltr" inputmode="numeric" data-qp="' + esc(p.plan) + '" data-qk="' + q[0] + '" placeholder="∞" value="' + esc(v == null ? "" : v) + '" aria-label="' + esc(t(q[1]) + " — " + (p.label || p.plan)) + '">' : (q[3] && v != null ? SBD.ltr(qfmt(q[0], v)) : esc(qfmt(q[0], v)))) + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<div class="tw qw"><table class="qt"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }
  function cPlans(cur, x) {
    var t = SBD.t, esc = SBD.esc, S = SBD.S, c = Object.assign({}, PC, S.set.plans_cfg || {}), k = pKit(c), list = plansList();
    var tab = PTABS.indexOf(cur.b || "") >= 0 ? (cur.b || "") : "";
    var tabs = SBD.tabs("settings/plans", [["", t("الباقات والميزات"), "layers"], ["quotas", t("الحصص والاستهلاك"), "chart"], ["subscription", t("إعدادات الاشتراك"), "cal"], ["upgrades", t("الترقيات والتقسيمات"), "refresh"]], tab);
    var foot = '<div class="cf">' + kc("enf") + SBD.badge("cfg") + "</div>";
    var honest = SBD.note("<b>" + esc(t("ما يُطبَّق فعلاً:")) + "</b> " + esc(t("حد عدد المتاجر لكل باقة يُفرض في الخادم عند إنشاء الموقع. بقية الحدود والأسعار وسياسات الاشتراك تُحفظ كتهيئة ولم تُربط بعد بفوترة المتاجر. المحافظ والمدفوعات والفواتير الفعلية في قسم المحافظ والفوترة.")));
    if (tab === "") {
      var act = list.filter(function (p) { return p.active; }).length, cs = {}, soon = 0, now = Date.now();
      S.si.forEach(function (s) { if (s.status === "deleted" || s.plan === "owner") return; if (s.status === "active") cs[s.customer_id] = 1; var e = s.sub_ends_at ? new Date(s.sub_ends_at).getTime() : 0; if (e > now && e < now + 30 * 864e5) soon++; });
      var gen = SBD.card(t("إعدادات الباقات العامة"), "cog", k.row(SBD.T("تفعيل نظام الباقات"), k.sw("enabled", SBD.T("تفعيل نظام الباقات")), SBD.T("يفعّل نظام الباقات والاشتراكات في المنصة.")) +
        k.row(SBD.T("السماح بالتجربة المجانية"), k.sw("trial_on", SBD.T("السماح بالتجربة المجانية")), SBD.T("يسمح للتاجر الجديد بتجربة المنصة مجاناً قبل الاشتراك.")) +
        k.row(SBD.T("مدة التجربة المجانية"), k.sel("trial_days", SBD.T("مدة التجربة المجانية"), k.nums(PTR, "trial_days", dayTxt)), SBD.T("عدد أيام التجربة المجانية.")) +
        k.row(SBD.T("تجديد تلقائي للاشتراك"), k.sw("auto_renew", SBD.T("تجديد تلقائي للاشتراك")), SBD.T("يُجدَّد الاشتراك تلقائياً عند انتهاء مدته.")) +
        k.row(SBD.T("دورة الفوترة الافتراضية"), k.sel("cycle_days", SBD.T("دورة الفوترة الافتراضية"), k.nums(PCY, "cycle_days", dayTxt)), SBD.T("مدة الاشتراك المقترحة افتراضياً.")) +
        k.row(SBD.T("خيارات الفوترة"), k.sel("invoice", SBD.T("خيارات الفوترة"), PINV.map(function (o) { return [o[0], t(o[1])]; })), SBD.T("طريقة عرض دورات الفوترة على التاجر.")) +
        k.row(SBD.T("السماح بالترقية وخفض الباقة"), k.sw("allow_change", SBD.T("السماح بالترقية وخفض الباقة")), SBD.T("يسمح للتاجر بتغيير باقته من لوحته.")) + foot, { cls: "pgen" });
      var sum = SBD.card(t("ملخص الباقات"), "layers", '<div class="sum3"><div><span class="sic">' + SBD.icon("users") + "</span><b>" + SBD.num(Object.keys(cs).length) + "</b><small>" + esc(t("مشترك نشط")) + '</small></div><div><span class="sic">' + SBD.icon("cal") + "</span><b>" + SBD.num(soon) + "</b><small>" + esc(t("تنتهي خلال 30 يوماً")) + '</small></div><div><span class="sic">' + SBD.icon("layers") + "</span><b>" + SBD.num(act) + "</b><small>" + esc(t("باقات نشطة")) + "</small></div></div>");
      var cards = SBD.card(t("الباقات المتاحة ({n})", { n: SBD.num(list.length) }), "layers", (list.length ? '<div class="pgrid">' + list.map(pCard).join("") + "</div>" : '<div class="empty">' + esc(t("لا باقات")) + "</div>"), { badge: '<button class="btn sm pnew" type="button" data-a="plan-new">' + SBD.icon("plus") + "<span>" + esc(t("إضافة باقة جديدة")) + "</span></button>" });
      var tbl = SBD.card(t("جدول الحصص حسب الباقة"), "layers", list.length ? qTable(list, false) : '<div class="empty">' + esc(t("لا باقات")) + "</div>", { badge: SBD.badge("cfg") });
      return tabs + '<div data-form="plans-cfg"><div class="pl3"><div class="pmain">' + cards + tbl + '</div><div class="pside">' + gen + sum + "</div></div>" + pSave("pcfg-save", "pcfg-reset") + "</div>" + honest;
    }
    if (tab === "quotas") {
      var rows = list.map(function (p) {
        var n = S.si.filter(function (s) { return s.plan === p.plan && s.status !== "deleted"; }), cu = {}; n.forEach(function (s) { cu[s.customer_id] = 1; });
        var lim = p.max_sites;
        return '<tr><td class="b">' + esc(p.label || p.plan) + "</td><td>" + SBD.num(n.length) + "</td><td>" + SBD.num(Object.keys(cu).length) + "</td><td>" + esc(qfmt("max_sites", lim)) + "</td><td>" + (lim ? '<progress class="pb' + (n.length > lim ? " over" : "") + '" value="' + Math.min(n.length, lim) + '" max="' + lim + '" aria-label="' + esc(t("الاستخدام")) + '"></progress> ' + SBD.num(Math.round(n.length / lim * 100)) + "%" : "—") + "</td></tr>";
      });
      return tabs + '<div data-form="quotas">' + SBD.card(t("الحصص حسب الباقة"), "layers", list.length ? qTable(list, true) : '<div class="empty">' + esc(t("لا باقات")) + "</div>", { badge: SBD.badge("cfg") }) + pSave("quota-save") + "</div>" +
        SBD.card(t("الاستهلاك الفعلي للمتاجر"), "chart", SBD.table([t("الباقة"), t("المواقع"), t("التجار"), t("حد المتاجر"), t("الاستخدام")], rows, t("لا باقات")), { badge: SBD.badge("live") }) +
        SBD.note(esc(t("استهلاك المنتجات والتخزين وأعضاء الفريق لا يُقاس بعد؛ يُعرض هنا عدد المواقع فقط مقابل حد المتاجر. الحقل الفارغ يعني غير محدود."))) + honest;
    }
    if (tab === "subscription") {
      var tp = SBD.card(t("التجربة والخصومات"), "cal", k.row(SBD.T("تجربة واحدة لكل حساب"), k.sw("trial_per_account", SBD.T("تجربة واحدة لكل حساب")), SBD.T("يمنع تكرار التجربة المجانية لنفس التاجر.")) +
        k.row(SBD.T("خصم الاشتراك السنوي (%)"), k.num("yearly_discount", SBD.T("خصم الاشتراك السنوي (%)"), { min: 0, max: 100, step: "1", u: "%" }), SBD.T("نسبة الخصم عند اختيار الدورة السنوية.")) + foot);
      var ex = SBD.card(t("انتهاء الاشتراك"), "warn", k.row(SBD.T("مهلة السماح بعد الانتهاء"), k.sel("expiry_grace", SBD.T("مهلة السماح بعد الانتهاء"), k.nums(PGR, "expiry_grace", function (n) { return n ? dayTxt(n) : t("بلا مهلة"); })), SBD.T("المدة التي يبقى فيها الموقع يعمل بعد انتهاء الاشتراك.")) +
        k.row(SBD.T("الإجراء بعد المهلة"), k.sel("expiry_action", SBD.T("الإجراء بعد المهلة"), PEXP.map(function (o) { return [o[0], t(o[1])]; })), SBD.T("ما يحدث للموقع عند انتهاء مهلة السماح.")) + foot);
      return tabs + '<div data-form="plans-cfg"><div class="g2">' + tp + ex + "</div>" + pSave("pcfg-save", "pcfg-reset") + "</div>" +
        '<div class="g2">' + x.life() + x.run() + '</div><div class="g2">' + x.names() + x.defs() + "</div>" + honest;
    }
    var lv = list.map(function (p, i) {
      return '<li class="lvl"><span class="ln">' + SBD.num(i + 1) + '</span><span class="pic pc' + (i % 6) + '">' + SBD.icon(PIC[i % 4]) + '</span><b>' + esc(p.label || p.plan) + "</b><small class=\"mut\">" + esc(!+p.price ? t("مجانية") : SBD.num(p.price)) + '</small><span class="lmv"><button class="ib" type="button" data-a="plan-move" data-v="' + esc(p.plan) + '|-1" aria-label="' + esc(t("رفع المستوى")) + '"' + (i === 0 ? " disabled" : "") + ">" + SBD.icon("down", "ic up") + '</button><button class="ib" type="button" data-a="plan-move" data-v="' + esc(p.plan) + '|1" aria-label="' + esc(t("خفض المستوى")) + '"' + (i === list.length - 1 ? " disabled" : "") + ">" + SBD.icon("down") + "</button></span></li>";
    }).join("");
    var pol = SBD.card(t("سياسة الانتقال بين الباقات"), "refresh", k.row(SBD.T("احتساب الفرق عند الترقية"), k.sel("proration", SBD.T("احتساب الفرق عند الترقية"), PPRO.map(function (o) { return [o[0], t(o[1])]; })), SBD.T("متى يُحتسب الفرق في السعر عند انتقال التاجر إلى باقة أعلى.")) +
      k.row(SBD.T("منع الخفض عند تجاوز الحصة"), k.sw("downgrade_guard", SBD.T("منع الخفض عند تجاوز الحصة")), SBD.T("لا يُسمح بالانتقال إلى باقة حصتها أقل مما يستعمله التاجر فعلاً.")) +
      '<p class="mut">' + esc(t("السماح بالترقية والخفض عموماً يُضبط من تبويب الباقات والميزات.")) + "</p>" + foot);
    var lvc = SBD.card(t("مستويات الباقات"), "layers", list.length ? '<ol class="lvls">' + lv + "</ol><p class=\"mut\">" + esc(t("الترتيب من الأدنى إلى الأعلى. الانتقال إلى مستوى أعلى ترقية، وإلى مستوى أدنى خفض.")) + "</p>" : '<div class="empty">' + esc(t("لا باقات")) + "</div>", { badge: SBD.badge("live") });
    return tabs + '<div class="g2"><div data-form="plans-cfg">' + pol + pSave("pcfg-save", "pcfg-reset") + "</div>" + lvc + "</div>" + honest;
  }
  A["plan-tgl"] = async function (key) {
    var S = SBD.S, p = null; S.pl.forEach(function (x) { if (x.plan === key) p = x; }); if (!p) return;
    await SBD.db.upd("saas_plans", "plan", key, { active: !p.active }); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t(p.active ? SBD.T("عُطِّلت الباقة") : SBD.T("فُعِّلت الباقة")));
  };
  A["plan-move"] = async function (v) {
    var a = String(v).split("|"), d = +a[1], list = plansList(), order = list.map(function (p) { return p.plan; }), i = order.indexOf(a[0]), j = i + d;
    if (i < 0 || j < 0 || j >= order.length) return;
    var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    for (var n = 0; n < order.length; n++) { var cu = null; list.forEach(function (p) { if (p.plan === order[n]) cu = p; }); if (cu && +cu.sort !== (n + 1) * 10) await SBD.db.upd("saas_plans", "plan", order[n], { sort: (n + 1) * 10 }); }
    await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("حُدِّث ترتيب الباقات"));
  };
  A["pcfg-save"] = async function (_v, el) {
    var t = SBD.t, S = SBD.S, box = el.closest("[data-form]"), v = {}, bad = function (m) { return SBD.toast(t(m), "", true); }, err = null;
    var nn = function (x, lo, hi) { var n = parseFloat(String(x).replace(",", ".")); return isFinite(n) && n >= lo && n <= hi && n === Math.round(n) ? n : null; };
    box.querySelectorAll("[data-f]").forEach(function (i) {
      var k = i.dataset.f; if (PKEYS.indexOf(k) < 0) return;
      if (i.type === "checkbox") { v[k] = !!i.checked; return; }
      if (k === "invoice") { if (!PINV.some(function (o) { return o[0] === i.value; })) err = SBD.T("قيمة غير صالحة"); v[k] = i.value; return; }
      if (k === "expiry_action") { if (!PEXP.some(function (o) { return o[0] === i.value; })) err = SBD.T("قيمة غير صالحة"); v[k] = i.value; return; }
      if (k === "proration") { if (!PPRO.some(function (o) { return o[0] === i.value; })) err = SBD.T("قيمة غير صالحة"); v[k] = i.value; return; }
      var r = { trial_days: [1, 90], cycle_days: [1, 730], expiry_grace: [0, 90], yearly_discount: [0, 100] }[k], n = r ? nn(i.value, r[0], r[1]) : null;
      if (n == null) err = k === "yearly_discount" ? SBD.T("النسبة بين 0 و100") : SBD.T("قيمة غير صالحة"); v[k] = n;
    });
    if (err) return bad(err);
    await putIf("plans_cfg", Object.assign({}, PC, S.set.plans_cfg || {}, v)); SBD.draw(); SBD.toast(t("حُفظت إعدادات الباقات"));
  };
  A["pcfg-reset"] = async function (_v, el) {
    var t = SBD.t, S = SBD.S, box = el.closest("[data-form]"), v = {}, ok = await SBD.confirmBox(t("ستُستعاد القيم الافتراضية للإعدادات في هذه الصفحة."), { danger: true, ok: t("استعادة") }); if (!ok) return;
    box.querySelectorAll("[data-f]").forEach(function (i) { if (PKEYS.indexOf(i.dataset.f) >= 0) v[i.dataset.f] = PC[i.dataset.f]; });
    await putIf("plans_cfg", Object.assign({}, PC, S.set.plans_cfg || {}, v)); SBD.draw(); SBD.toast(t("استُعيدت القيم الافتراضية"));
  };
  A["quota-save"] = async function (_v, el) {
    var t = SBD.t, S = SBD.S, box = el.closest("[data-form]"), per = {}, bad = false, pf = JSON.parse(JSON.stringify(S.set.plan_features || {}));
    box.querySelectorAll("input[data-qp]").forEach(function (i) {
      var raw = String(i.value).trim(), n = null;
      if (raw !== "") { n = Number(raw); if (!isFinite(n) || n < 0 || n !== Math.round(n) || n > 1e9) { bad = true; return; } }
      (per[i.dataset.qp] = per[i.dataset.qp] || {})[i.dataset.qk] = n;
    });
    if (bad) return SBD.toast(t("أدخل عدداً صحيحاً موجباً أو اتركه فارغاً لغير محدود"), "", true);
    var over = Object.keys(per).some(function (p) { return per[p].upload_mb != null && per[p].storage != null && per[p].upload_mb > per[p].storage; });
    if (over) return SBD.toast(t("حجم رفع الملفات أكبر من مساحة التخزين"), "", true);
    for (var p in per) {
      var row = null; S.pl.forEach(function (x) { if (x.plan === p) row = x; }); if (!row) continue;
      if ((row.max_sites == null ? null : +row.max_sites) !== per[p].max_sites) await SBD.db.upd("saas_plans", "plan", p, { max_sites: per[p].max_sites });
      pf[p] = Object.assign({}, pf[p] || {}, { products: per[p].products, storage: per[p].storage, team: per[p].team, upload_mb: per[p].upload_mb });
    }
    await putIf("plan_features", pf); await SBD.loadCore(); SBD.draw(); SBD.toast(t("حُفظت الحصص"));
  };
  /* ───── كتالوج خدمات SABYOR (04) ───── */
  var CATS0 = [["shop", SBD.T("المتاجر الإلكترونية"), "cart"], ["design", SBD.T("التصميم والإبداع"), "palette"], ["media", SBD.T("المحتوى والفيديو"), "play"], ["ai", SBD.T("الذكاء الاصطناعي"), "chip"], ["digital", SBD.T("الحلول الرقمية"), "code"], ["training", SBD.T("الاستشارات والتدريب"), "grad"], ["extra", SBD.T("خدمات إضافية"), "puzzle"]];
  var SVC0 = [
    ["website", "digital", SBD.T("تصميم المواقع وصفحات الهبوط"), SBD.T("مواقع وصفحات هبوط متجاوبة وسريعة وسهلة الوصول، تدعم تعدد اللغات.")],
    ["ecommerce", "shop", SBD.T("تحسين تجربة المتجر ومسار التحويل"), SBD.T("تحليل مسار التحويل وتحسين صفحات المنتج والسلة وإتمام عملية الشراء.")],
    ["landing", "design", SBD.T("صفحات الخدمات المهيأة لمحركات البحث"), SBD.T("صفحات خدمات متخصصة تعرض القيمة بوضوح وتقود الزائر إلى اتخاذ إجراء.")],
    ["blog", "media", SBD.T("استراتيجية المحتوى ومقالات SEO"), SBD.T("تحليل الكلمات المفتاحية، واستراتيجية محتوى، ومقالات متخصصة تعزّز ظهور موقعك في نتائج محركات البحث.")],
    ["refresh", "media", SBD.T("تحديث المحتوى وإعادة التحسين"), SBD.T("تدقيق المحتوى القائم وتحديثه لاستعادة كفاءته في نتائج البحث.")],
    ["product", "shop", SBD.T("أوصاف المنتجات والتصنيفات"), SBD.T("أوصاف منتجات وصفحات تصنيفات تقدّم معلومات كافية للمشتري ويفهمها محرك البحث.")],
    ["guides", "media", SBD.T("أدلة الشراء والمحتوى المقارن"), SBD.T("محتوى يساعد العميل على المقارنة واتخاذ القرار، وخطة تحريرية تنظّم النشر.")],
    ["audit", "digital", SBD.T("التدقيق التقني وتحسين الأداء"), SBD.T("تقرير تدقيق مرتب حسب الأولوية والأثر والجهد، مع تنفيذ الإصلاحات المتفق عليها.")],
    ["ai", "ai", SBD.T("المساعدون الأذكياء والأتمتة"), SBD.T("مساعدون ذكيون يجيبون ضمن نطاق معرفي معتمد، وأتمتة لإجراءات العمل المتكررة.")]
  ];
  var CS = { cat: "", st: "", q: "", page: 1, per: 8 }, PERS = [8, 16, 24];
  function catDefault() {
    return { cats: CATS0.map(function (c) { return { id: c[0], name: c[1], icon: c[2] }; }), services: SVC0.map(function (x) { return { id: x[0], name: x[2], desc: x[3], cat: x[1], price: null, active: true, seed: true }; }), show_portal: true, show_prices: true };
  }
  function catData() { var c = SBD.S.set.catalog; return c && c.services && c.cats ? Object.assign({ show_portal: true, show_prices: true }, c) : catDefault(); }
  function catOf(cd, id) { var r = null; cd.cats.forEach(function (c) { if (c.id === id) r = c; }); return r; }
  function catFiltered(cd) {
    var t = SBD.t, q = String(CS.q || "").trim().toLowerCase();
    return cd.services.filter(function (s) {
      if (CS.cat && s.cat !== CS.cat) return false; if (CS.st === "on" && !s.active) return false; if (CS.st === "off" && s.active) return false;
      if (!q) return true; var c = catOf(cd, s.cat); return (t(s.name) + " " + t(s.desc || "") + " " + (c ? t(c.name) : "")).toLowerCase().indexOf(q) >= 0;
    });
  }
  function catPrice(s) { var t = SBD.t; return s.price == null ? t("السعر عند الطلب") : t("ابتداءً من {p} {c}", { p: SBD.num(s.price), c: symOf((SBD.S.set.defaults || {}).currency || "DZD") }); }
  function catImg(s, cd) {
    if (s.seed) return '<img src="../assets/img/svc-' + SBD.esc(s.id) + '-480.webp" alt="" width="480" height="320" loading="lazy" decoding="async">';
    var c = catOf(cd, s.cat); return '<span class="sph">' + SBD.icon(c && c.icon ? c.icon : "grid") + "</span>";
  }
  function catCard(s, cd) {
    var t = SBD.t, esc = SBD.esc, c = catOf(cd, s.cat);
    return '<article class="scard' + (s.active ? "" : " off") + '"><div class="sth">' + catImg(s, cd) + '<span class="sst ' + (s.active ? "on" : "off") + '">' + esc(s.active ? t("نشطة") : t("متوقفة")) + (s.active ? SBD.icon("check") : SBD.icon("pause")) + "</span>" +
      '<details class="mn"><summary class="ib" aria-label="' + esc(t("المزيد")) + '">' + SBD.icon("dots") + '</summary><div class="mnl"><button type="button" data-a="cat-tgl" data-v="' + esc(s.id) + '">' + esc(s.active ? t("إيقاف الخدمة") : t("تفعيل الخدمة")) + '</button><button type="button" class="dng" data-a="cat-del" data-v="' + esc(s.id) + '">' + esc(t("حذف الخدمة")) + "</button></div></details></div>" +
      "<h4>" + esc(t(s.name)) + "</h4><small class=\"scat\">" + esc(c ? t(c.name) : "—") + "</small>" + (s.desc ? '<p class="sds">' + esc(t(s.desc)) + "</p>" : "") + '<p class="spr">' + esc(catPrice(s)) + "</p>" +
      '<div class="sac"><button class="btn g sm" type="button" data-a="cat-prev" data-v="' + esc(s.id) + '">' + esc(t("معاينة")) + " " + SBD.icon("eye") + '</button><button class="btn g sm" type="button" data-a="cat-edit" data-v="' + esc(s.id) + '">' + esc(t("تعديل")) + " " + SBD.icon("pencil") + "</button></div></article>";
  }
  function catGridHtml() {
    var t = SBD.t, esc = SBD.esc, cd = catData(), all = catFiltered(cd), per = CS.per, pages = Math.max(1, Math.ceil(all.length / per));
    if (CS.page > pages) CS.page = pages; if (CS.page < 1) CS.page = 1;
    var sl = all.slice((CS.page - 1) * per, CS.page * per), nums = [], a = Math.max(1, Math.min(CS.page - 2, pages - 4)), i;
    for (i = a; i <= Math.min(pages, a + 4); i++) nums.push(i);
    var pg = '<button class="pgb" type="button" data-a="cat-pg" data-v="' + (CS.page - 1) + '" aria-label="' + esc(t("السابق")) + '"' + (CS.page <= 1 ? " disabled" : "") + ">" + SBD.icon("down", "ic pgr") + "</button>" + nums.map(function (n) { return '<button class="pgb' + (n === CS.page ? " on" : "") + '" type="button" data-a="cat-pg" data-v="' + n + '"' + (n === CS.page ? ' aria-current="page"' : "") + ">" + SBD.num(n) + "</button>"; }).join("") +
      '<button class="pgb" type="button" data-a="cat-pg" data-v="' + (CS.page + 1) + '" aria-label="' + esc(t("التالي")) + '"' + (CS.page >= pages ? " disabled" : "") + ">" + SBD.icon("down", "ic pgl") + "</button>";
    return (sl.length ? '<div class="sgrid">' + sl.map(function (s) { return catCard(s, cd); }).join("") + "</div>" : '<div class="empty">' + esc(t("لا خدمات مطابقة")) + "</div>") +
      '<div class="spg"><label class="per"><select data-cs="per" aria-label="' + esc(t("عدد الخدمات في الصفحة")) + '">' + PERS.map(function (n) { return '<option value="' + n + '"' + (n === CS.per ? " selected" : "") + ">" + esc(t("{n} في الصفحة", { n: SBD.num(n) })) + "</option>"; }).join("") + "</select></label><span class=\"mut\">" + esc(t("عرض {a} من {n} خدمة", { a: SBD.num(sl.length), n: SBD.num(all.length) })) + '</span><nav class="pgs" aria-label="' + esc(t("الصفحات")) + '">' + pg + "</nav></div>";
  }
  /* ───── SABYOR Apps: عرض للقراءة فقط لكتالوج مركز التطبيقات (المصدر الوحيد يُبنى منه الموقع العام؛ لا نسخة ثانية هنا) ───── */
  function cApps() {
    var t = SBD.t, esc = SBD.esc, D = window.SBD_APPS || { cats: [], apps: [], tx: {} }, L = SBD.lang(), tx = D.tx[L] || D.tx.en || { cats: {}, status: {}, items: {} };
    var pre = L === "en" ? "../" : "../" + L + "/", hub = pre + "apps/";
    var n = D.apps.length, av = D.apps.filter(function (a) { return a.status === "available"; }).length, so = D.apps.filter(function (a) { return a.status === "soon"; }).length;
    var st = function (ic, v, l) { return '<div class="cst"><span class="sic">' + SBD.icon(ic) + "</span><div><small>" + esc(t(l)) + "</small><b>" + SBD.num(v) + "</b></div></div>"; };
    var stats = '<div class="cstats">' + st("grid", n, SBD.T("إجمالي التطبيقات")) + st("check", av, SBD.T("تطبيقات متاحة")) + st("clock", so, SBD.T("تطبيقات قريباً")) + st("layers", D.cats.length, SBD.T("تصنيفات التطبيقات")) + "</div>";
    var href = function (a) { return a.page === "apps_scout" ? hub + "product-scout/" : a.href ? pre + a.href.replace("#", "/#").replace("/#", "#") : ""; };
    var rows = D.apps.map(function (a) {
      var it = (tx.items || {})[a.id] || { name: a.id, tag: "" }, h = href(a), cls = a.status === "available" ? "ok" : a.status === "beta" ? "warn" : "";
      return "<tr><td class=\"b\">" + esc(it.name) + "<small class=\"mut blk\">" + esc(it.tag) + "</small></td><td>" + esc((tx.cats || {})[a.cat] || a.cat) + "</td><td>" + SBD.pill((tx.status || {})[a.status] || a.status, cls) + "</td><td>" +
        (h ? '<a class="btn g sm" href="' + esc(h) + '" target="_blank" rel="noopener">' + esc(t("فتح الصفحة")) + "</a>" : "—") + "</td></tr>";
    }).join("");
    var tbl = '<div class="tw"><table class="mx"><thead><tr><th>' + esc(t("التطبيق")) + "</th><th>" + esc(t("التصنيف")) + "</th><th>" + esc(t("الحالة")) + "</th><th>" + esc(t("الصفحة")) + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
    var open = '<div class="act"><a class="btn" href="' + esc(hub) + '" target="_blank" rel="noopener">' + SBD.icon("globe") + "<span>" + esc(t("فتح مركز SABYOR APPS")) + "</span></a></div>";
    return stats + SBD.card(t("تطبيقات المركز ({n})", { n: SBD.num(n) }), "grid", tbl + open) +
      SBD.note("<b>" + esc(t("للقراءة فقط:")) + "</b> " + esc(t("المركز يقرأ قائمة التطبيقات من مصدر واحد، ولا توجد نسخة ثانية تُعدَّل هنا. لا مدفوعات ولا تراخيص ولا حسابات مستخدمين في المركز بعد؛ تُضاف أسعار التطبيقات وخيارات الشراء عند اعتمادها.")));
  }
  function cCatalog() {
    var t = SBD.t, esc = SBD.esc, cd = catData(), on = cd.services.filter(function (s) { return s.active; }).length, cnt = {};
    cd.services.forEach(function (s) { cnt[s.cat] = (cnt[s.cat] || 0) + 1; });
    var st = function (ic, n, l) { return '<div class="cst"><span class="sic">' + SBD.icon(ic) + "</span><div><small>" + esc(t(l)) + "</small><b>" + SBD.num(n) + "</b></div></div>"; };
    var stats = '<div class="cstats">' + st("box", cd.services.length, SBD.T("إجمالي الخدمات")) + st("check", on, SBD.T("خدمات نشطة")) + st("pause", cd.services.length - on, SBD.T("خدمات غير نشطة")) + st("layers", cd.cats.length, SBD.T("تصنيفات الخدمات")) + "</div>";
    var opt = function (v, l, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(l) + "</option>"; };
    var bar = '<div class="ctool"><label class="sel">' + SBD.icon("tag") + '<select data-cs="cat" aria-label="' + esc(t("التصنيف")) + '">' + opt("", t("كل التصنيفات"), CS.cat) + cd.cats.map(function (c) { return opt(c.id, t(c.name), CS.cat); }).join("") + "</select></label>" +
      '<label class="sel">' + SBD.icon("check") + '<select data-cs="st" aria-label="' + esc(t("الحالة")) + '">' + opt("", t("جميع الحالات"), CS.st) + opt("on", t("نشطة"), CS.st) + opt("off", t("متوقفة"), CS.st) + "</select></label>" +
      '<label class="sel srch">' + SBD.icon("search") + '<input id="cat-q" type="search" value="' + esc(CS.q) + '" placeholder="' + esc(t("بحث في الخدمات…")) + '" aria-label="' + esc(t("بحث في الخدمات…")) + '" autocomplete="off"></label>' +
      '<button class="btn" type="button" data-a="cat-new">' + SBD.icon("plus") + "<span>" + esc(t("إضافة خدمة جديدة")) + "</span></button></div>";
    var cl = '<ul class="catl"><li><button type="button" class="cit' + (CS.cat === "" ? " on" : "") + '" data-a="cat-pick" data-v=""><span class="cn">' + SBD.num(cd.cats.length ? cd.services.length : 0) + '</span><span class="cl">' + esc(t("الكل")) + "</span>" + SBD.icon("grid") + "</button></li>" +
      cd.cats.map(function (c) { return '<li><button type="button" class="cit' + (CS.cat === c.id ? " on" : "") + '" data-a="cat-pick" data-v="' + esc(c.id) + '"><span class="cn">' + SBD.num(cnt[c.id] || 0) + '</span><span class="cl">' + esc(t(c.name)) + "</span>" + SBD.icon(c.icon || "grid") + "</button></li>"; }).join("") + "</ul>" +
      '<div class="act"><button class="btn g sm" type="button" data-a="cat-cats">' + SBD.icon("pencil") + "<span>" + esc(t("إدارة التصنيفات")) + "</span></button></div>";
    var vw = SBD.card(t("إعدادات العرض"), "cog", '<div class="vrow"><label class="tgl inl"><input type="checkbox" data-cv="show_portal"' + (cd.show_portal ? " checked" : "") + ' aria-label="' + esc(t("إظهار الخدمات في بوابة العميل")) + '"><i class="sw" aria-hidden="true"></i></label><span>' + esc(t("إظهار الخدمات في بوابة العميل")) + "</span></div>" +
      '<div class="vrow"><label class="tgl inl"><input type="checkbox" data-cv="show_prices"' + (cd.show_prices ? " checked" : "") + ' aria-label="' + esc(t("عرض الأسعار في الكتالوج")) + '"><i class="sw" aria-hidden="true"></i></label><span>' + esc(t("عرض الأسعار في الكتالوج")) + "</span></div>", { badge: SBD.badge("cfg") });
    var note = SBD.note("<b>" + esc(t("ما يُطبَّق فعلاً:")) + "</b> " + esc(t("الكتالوج يُحفظ كإعداد في المنصة. الموقع العام وبوابة العميل لا يقرآنه بعد، وعرض الخدمات في الموقع العام ما زال من محتواه الثابت.")) + " " + esc(t("هنا تُعرَّف الخدمة (الاسم والتصنيف والوصف والسعر)، أما معالجة الطلب بعد شرائه فتُضبط في قسم تنفيذ الخدمات.")));
    return stats + bar + '<div class="cat2"><div class="cmain">' + SBD.card(t("قائمة الخدمات ({n})", { n: SBD.num(cd.services.length) }), "grid", '<div id="catgrid">' + catGridHtml() + "</div>", { badge: SBD.badge("cfg") }) + '</div><div class="cside">' + SBD.card(t("تصنيفات الخدمات"), "layers", cl) + vw + "</div></div>" + note;
  }
  async function catWrite(cd, msg) { await SBD.putSetting("catalog", cd); SBD.closeModal(); SBD.draw(); if (msg) SBD.toast(SBD.t(msg)); }
  function catForm(s, cd) {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, sym = symOf((SBD.S.set.defaults || {}).currency || "DZD");
    return "<h3>" + esc(s ? t("تعديل الخدمة") : t("إضافة خدمة جديدة")) + '</h3><div class="fg">' + f(t("اسم الخدمة"), "name", s ? t(s.name) : "", "text", { req: 1 }) + f(t("التصنيف"), "cat", s ? s.cat : (CS.cat || (cd.cats[0] && cd.cats[0].id) || ""), "select", { options: cd.cats.map(function (c) { return [c.id, t(c.name)]; }) }) +
      f(t("السعر الابتدائي ({c})", { c: sym }), "price", s && s.price != null ? s.price : "", "number", { min: 0, hint: t("اتركه فارغاً ليظهر «السعر عند الطلب».") }) + "</div>" + f(t("وصف الخدمة"), "desc", s ? t(s.desc || "") : "", "textarea") + SBD.tog(t("الخدمة نشطة"), "active", s ? s.active : true) +
      '<div class="act"><button class="btn" type="button" data-a="cat-save" data-v="' + esc(s ? s.id : "") + '">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button>" + (s ? '<button class="btn r" type="button" data-a="cat-del" data-v="' + esc(s.id) + '">' + esc(t("حذف الخدمة")) + "</button>" : "") + "</div>";
  }
  A["cat-pick"] = function (v) { CS.cat = String(v || ""); CS.page = 1; SBD.draw(); };
  A["cat-pg"] = function (v) { CS.page = +v || 1; var g = document.getElementById("catgrid"); if (g) g.innerHTML = catGridHtml(); };
  A["cat-new"] = function () { var cd = catData(); if (cd.services.length >= 300) return SBD.toast(SBD.t("بلغتَ الحد الأقصى للخدمات (300)"), "", true); SBD.modal(catForm(null, cd)); };
  A["cat-edit"] = function (id) { var cd = catData(), s = null; cd.services.forEach(function (x) { if (x.id === id) s = x; }); if (s) SBD.modal(catForm(s, cd)); };
  A["cat-save"] = async function (id) {
    var t = SBD.t, cd = catData(), g = SBD.vals(document.getElementById("mbox")), name = String(g.name || "").trim(), desc = String(g.desc || "").trim(), price = null, bad = function (m) { return SBD.toast(t(m), "", true); };
    if (name.length < 2 || name.length > 80) return bad(SBD.T("اسم الخدمة بين 2 و80 حرفاً"));
    if (desc.length > 240) return bad(SBD.T("الوصف حتى 240 حرفاً"));
    if (!catOf(cd, g.cat)) return bad(SBD.T("اختر تصنيفاً صالحاً"));
    if (String(g.price == null ? "" : g.price).trim() !== "") { price = Number(g.price); if (!isFinite(price) || price < 0 || price > 1e8 || price !== Math.round(price)) return bad(SBD.T("السعر عدد صحيح بين 0 و100000000")); }
    var rec = null; cd.services.forEach(function (x) { if (x.id === id) rec = x; });
    if (id && !rec) return;
    if (!rec) { rec = { id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), seed: false }; cd.services.push(rec); }
    rec.name = name; rec.desc = desc; rec.cat = g.cat; rec.price = price; rec.active = !!g.active;
    await catWrite(cd, SBD.T("حُفظت الخدمة"));
  };
  A["cat-tgl"] = async function (id) { var cd = catData(), s = null; cd.services.forEach(function (x) { if (x.id === id) s = x; }); if (!s) return; s.active = !s.active; await catWrite(cd, s.active ? SBD.T("فُعِّلت الخدمة") : SBD.T("أُوقفت الخدمة")); };
  A["cat-del"] = async function (id) {
    var t = SBD.t, cd = catData(), s = null; cd.services.forEach(function (x) { if (x.id === id) s = x; }); if (!s) return;
    var ok = await SBD.confirmBox(t("ستُحذف الخدمة «{n}» من الكتالوج.", { n: t(s.name) }), { danger: true, ok: t("حذف") }); if (!ok) return;
    cd.services = cd.services.filter(function (x) { return x.id !== id; }); await catWrite(cd, SBD.T("حُذفت الخدمة"));
  };
  A["cat-prev"] = function (id) {
    var t = SBD.t, esc = SBD.esc, cd = catData(), s = null; cd.services.forEach(function (x) { if (x.id === id) s = x; }); if (!s) return;
    var c = catOf(cd, s.cat), notes = (s.active ? "" : '<p class="pill warn">' + esc(t("الخدمة متوقفة ولا تظهر للعملاء.")) + "</p> ") + (cd.show_portal ? "" : '<p class="pill warn">' + esc(t("الكتالوج مخفي عن بوابة العميل حالياً.")) + "</p>");
    SBD.modal("<h3>" + esc(t("معاينة الخدمة")) + '</h3><article class="scard spv"><div class="sth">' + catImg(s, cd) + "</div><h4>" + esc(t(s.name)) + '</h4><small class="scat">' + esc(c ? t(c.name) : "—") + "</small>" + (s.desc ? '<p class="sds full">' + esc(t(s.desc)) + "</p>" : "") +
      (cd.show_prices ? '<p class="spr">' + esc(catPrice(s)) + "</p>" : '<p class="mut">' + esc(t("الأسعار مخفية في الكتالوج حسب إعدادات العرض.")) + "</p>") + "</article>" + notes + '<div class="act"><button class="btn g" type="button" data-a="close">' + esc(t("إغلاق")) + "</button></div>");
  };
  A["cat-cats"] = function () {
    var t = SBD.t, esc = SBD.esc, cd = catData(), cnt = {}; cd.services.forEach(function (s) { cnt[s.cat] = (cnt[s.cat] || 0) + 1; });
    SBD.modal("<h3>" + esc(t("إدارة التصنيفات")) + "</h3>" + cd.cats.map(function (c) { return '<div class="crow"><input data-cn="' + esc(c.id) + '" value="' + esc(t(c.name)) + '" maxlength="40" aria-label="' + esc(t("اسم التصنيف")) + '"><button class="ib" type="button" data-a="cat-cdel" data-v="' + esc(c.id) + '" aria-label="' + esc(t("حذف التصنيف")) + '"' + (cnt[c.id] ? ' disabled title="' + esc(t("لا يُحذف تصنيف فيه خدمات")) + '"' : "") + ">" + SBD.icon("trash") + "</button></div>"; }).join("") +
      '<div class="crow"><input data-cn="__new" maxlength="40" placeholder="' + esc(t("تصنيف جديد")) + '" aria-label="' + esc(t("تصنيف جديد")) + '"></div><div class="act"><button class="btn" type="button" data-a="cat-cats-save">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["cat-cats-save"] = async function () {
    var t = SBD.t, cd = catData(), bad = null, fresh = null;
    document.getElementById("mbox").querySelectorAll("input[data-cn]").forEach(function (i) {
      var id = i.dataset.cn, v = String(i.value).trim();
      if (id === "__new") { if (v) { if (v.length < 2) bad = bad || SBD.T("اسم التصنيف بين 2 و40 حرفاً"); else fresh = v; } return; }
      var c = catOf(cd, id); if (!c) return; if (v.length < 2 || v.length > 40) { bad = bad || SBD.T("اسم التصنيف بين 2 و40 حرفاً"); return; } if (v !== t(c.name)) c.name = v;
    });
    if (bad) return SBD.toast(t(bad), "", true);
    if (fresh) { if (cd.cats.length >= 30) return SBD.toast(t("بلغتَ الحد الأقصى للتصنيفات (30)"), "", true); cd.cats.push({ id: "k" + Date.now().toString(36), name: fresh, icon: "grid" }); }
    await catWrite(cd, SBD.T("حُفظت التصنيفات"));
  };
  A["cat-cdel"] = async function (id) {
    var t = SBD.t, cd = catData(), c = catOf(cd, id); if (!c || cd.services.some(function (s) { return s.cat === id; })) return;
    var ok = await SBD.confirmBox(t("سيُحذف التصنيف «{n}».", { n: t(c.name) }), { danger: true, ok: t("حذف") }); if (!ok) return;
    cd.cats = cd.cats.filter(function (x) { return x.id !== id; }); if (CS.cat === id) CS.cat = ""; await catWrite(cd, SBD.T("حُذف التصنيف")); A["cat-cats"]();
  };
  document.addEventListener("input", function (e) { var el = e.target; if (el && el.id === "cat-q") { CS.q = el.value; CS.page = 1; var g = document.getElementById("catgrid"); if (g) g.innerHTML = catGridHtml(); } });
  document.addEventListener("change", async function (e) {
    var el = e.target; if (!el || !el.dataset) return;
    if (el.dataset.cs) { CS[el.dataset.cs] = el.dataset.cs === "per" ? (+el.value || 8) : el.value; CS.page = 1; SBD.draw(); }
    else if (el.dataset.cv) { var cd = catData(); cd[el.dataset.cv] = !!el.checked; await SBD.putSetting("catalog", cd); SBD.toast(SBD.t("حُفظ إعداد العرض")); }
  });
  /* ───── 05) تنفيذ الخدمات: إعدادات سير العمل + قائمة الطلبات ───── */
  var FST0 = [["recv", SBD.T("استقبال الطلب"), "down"], ["prep", SBD.T("التحضير والبدء"), "play"], ["doing", SBD.T("التنفيذ"), "cog"], ["review", SBD.T("المراجعة والتعديلات"), "pencil"], ["deliver", SBD.T("التسليم النهائي"), "check"]];
  var FTEAMS = [["internal", SBD.T("فريق التنفيذ الداخلي")], ["design", SBD.T("فريق التصميم")], ["content", SBD.T("فريق المحتوى")], ["dev", SBD.T("فريق التطوير")], ["support", SBD.T("فريق الدعم")]];
  var FDAYS = [1, 2, 3, 5, 7, 10, 14, 21, 30], FGRACE = [0, 1, 2, 3, 5];
  var FSTS = [["new", SBD.T("جديد")], ["prep", SBD.T("تحضير")], ["doing", SBD.T("قيد التنفيذ")], ["review", SBD.T("مراجعة")], ["delivered", SBD.T("مكتملة")], ["cancelled", SBD.T("ملغاة")]];
  var FO = { q: "", st: "", svc: "", page: 1, per: 5, wf: "" }, FPERS = [5, 10, 20];
  function fulDefault() { return { stages: FST0.map(function (s) { return { id: s[0], name: s[1] }; }), workflows: {}, dist: { mode: "manual", team: "internal", external: true, review: false }, sla: { days: 3, grace: 1, warn: true, escalate: false } }; }
  function fulData() {
    var d = fulDefault(), raw = SBD.S.set.fulfilment; if (!raw || typeof raw !== "object") return d;
    if (Array.isArray(raw.stages) && raw.stages.length === 5 && FST0.every(function (s) { return raw.stages.some(function (x) { return x && x.id === s[0]; }); })) d.stages = raw.stages.map(function (x) { return { id: x.id, name: String(x.name || "").slice(0, 40) || (FST0.filter(function (s) { return s[0] === x.id; })[0] || [0, x.id])[1] }; });
    if (raw.workflows && typeof raw.workflows === "object") Object.keys(raw.workflows).forEach(function (k) { var a = raw.workflows[k]; if (Array.isArray(a)) d.workflows[k] = a.filter(function (i) { return FST0.some(function (s) { return s[0] === i; }); }); });
    var dd = raw.dist || {}; d.dist = { mode: dd.mode === "team" ? "team" : "manual", team: FTEAMS.some(function (x) { return x[0] === dd.team; }) ? dd.team : "internal", external: dd.external !== false, review: !!dd.review };
    var sl = raw.sla || {}; d.sla = { days: FDAYS.indexOf(+sl.days) >= 0 ? +sl.days : 3, grace: FGRACE.indexOf(+sl.grace) >= 0 ? +sl.grace : 1, warn: sl.warn !== false, escalate: !!sl.escalate };
    return d;
  }
  function fulStageIds(fd, svc) { var w = fd.workflows[svc]; return fd.stages.map(function (s) { return s.id; }).filter(function (id) { return !w || id === "recv" || id === "deliver" || w.indexOf(id) >= 0; }); }
  function fulStage(fd, id) { var r = null; fd.stages.forEach(function (s) { if (s.id === id) r = s; }); return r; }
  function fulStatus(ids, st) { var i = ids.indexOf(st); if (st === "deliver" || (i >= 0 && i === ids.length - 1)) return "delivered"; if (i === 0) return "new"; return st === "review" ? "review" : st === "prep" ? "prep" : "doing"; }
  function fulSvcName(cd, id, fallback) { var r = ""; cd.services.forEach(function (s) { if (s.id === id) r = SBD.t(s.name); }); return r || fallback || id; }
  function fulDate(d) { var x = new Date(d); return isNaN(x) ? "—" : x.toISOString().slice(0, 10); }
  function fulOrders() { return SBD.S.tn.sorders ? (SBD.rel.sorders || []) : []; }
  function fulLeft(o) {
    var t = SBD.t; if (o.status === "delivered" || o.status === "cancelled" || !o.due_at) return "—";
    var ms = new Date(o.due_at).getTime() - Date.now(); if (ms < 0) return '<span class="pill bad">' + SBD.esc(t("متأخر")) + "</span>";
    var h = Math.ceil(ms / 36e5); return SBD.esc(h < 24 ? t("{n} ساعات", { n: SBD.num(h) }) : t("{n} يوم", { n: SBD.num(Math.floor(h / 24)) }));
  }
  function fulAssignee(fd, a) { if (!a) return "—"; if (a === "ext") return SBD.t("إسناد خارجي"); var r = a; FTEAMS.forEach(function (x) { if (x[0] === a) r = SBD.t(x[1]); }); return r; }
  function fulFiltered() {
    var q = FO.q.trim().toLowerCase();
    return fulOrders().filter(function (o) { return (!FO.st || o.status === FO.st) && (!FO.svc || o.service_id === FO.svc) && (!q || String(o.ref).toLowerCase().indexOf(q) >= 0 || String(o.client_name || "").toLowerCase().indexOf(q) >= 0); });
  }
  function fulRows() {
    var t = SBD.t, esc = SBD.esc, fd = fulData(), cd = catData(), all = fulFiltered(), pages = Math.max(1, Math.ceil(all.length / FO.per)); if (FO.page > pages) FO.page = pages;
    var cur = all.slice((FO.page - 1) * FO.per, FO.page * FO.per);
    var rows = cur.map(function (o) {
      var ids = fulStageIds(fd, o.service_id), i = Math.max(0, ids.indexOf(o.stage)), pct = o.status === "delivered" ? 100 : Math.round((i + 1) / ids.length * 100), stg = fulStage(fd, o.stage);
      var sv = null; cd.services.forEach(function (s) { if (s.id === o.service_id) sv = s; }); var cat = sv ? catOf(cd, sv.cat) : null;
      var stl = o.status === "cancelled" ? "—" : '<div class="fprog"><span>(' + esc(SBD.num(pct)) + "%) " + esc(stg ? t(stg.name) : o.stage) + '</span><progress class="pb" max="100" value="' + pct + '"></progress></div>';
      var sts = FSTS.filter(function (x) { return x[0] === o.status; })[0] || FSTS[0];
      var menu = '<details class="mn"><summary class="ib" aria-label="' + esc(t("المزيد")) + '">' + SBD.icon("dots") + '</summary><div class="mnl">' + (o.status !== "delivered" && o.status !== "cancelled" ? '<button type="button" data-a="fo-next" data-v="' + esc(o.id) + '">' + esc(t("المرحلة التالية")) + '</button><button type="button" data-a="fo-cancel" data-v="' + esc(o.id) + '">' + esc(t("إلغاء الطلب")) + "</button>" : '<button type="button" data-a="fo-view" data-v="' + esc(o.id) + '">' + esc(t("عرض")) + "</button>") + "</div></details>";
      return '<tr><td class="b" dir="ltr">' + esc(o.ref) + '</td><td><span class="fsv"><span class="sic">' + SBD.icon(cat ? cat.icon : "clip") + "</span>" + esc(fulSvcName(cd, o.service_id, o.service_name)) + "</span></td><td>" + esc(o.client_name || "—") + "</td><td>" + esc(fulDate(o.created_at)) + '</td><td><span class="fst st-' + esc(o.status) + '">' + esc(t(sts[1])) + "</span></td><td>" + stl + "</td><td>" + esc(fulAssignee(fd, o.assignee)) + "</td><td>" + fulLeft(o) + '</td><td class="fact"><button class="ib" type="button" data-a="fo-view" data-v="' + esc(o.id) + '" aria-label="' + esc(t("عرض")) + '">' + SBD.icon("eye") + '</button><button class="ib" type="button" data-a="fo-edit" data-v="' + esc(o.id) + '" aria-label="' + esc(t("تعديل")) + '">' + SBD.icon("pencil") + "</button>" + menu + "</td></tr>";
    });
    var empty = !SBD.S.tn.sorders ? t("جدول طلبات الخدمات غير مفعّل بعد في قاعدة المنصة، فلا طلبات لعرضها.") : (fulOrders().length ? t("لا طلبات مطابقة") : t("لا طلبات خدمات بعد. تظهر هنا الطلبات التي تصل من بوابة العميل."));
    var cols = [t("رقم الطلب"), t("الخدمة"), t("العميل"), t("تاريخ الطلب"), t("الحالة"), t("مرحلة التنفيذ"), t("المسؤول"), t("المدة المتبقية"), t("إجراءات")];
    var pg = ""; for (var p = 1; p <= pages; p++) pg += '<button type="button" class="pgb' + (p === FO.page ? " on" : "") + '" data-a="fo-pg" data-v="' + p + '" aria-label="' + esc(t("الصفحة {n}", { n: p })) + '">' + SBD.num(p) + "</button>";
    var foot = all.length ? '<div class="pgrow"><label class="sel"><select data-fo="per" aria-label="' + esc(t("عدد الطلبات في الصفحة")) + '">' + FPERS.map(function (n) { return '<option value="' + n + '"' + (n === FO.per ? " selected" : "") + ">" + esc(t("{n} في الصفحة", { n: SBD.num(n) })) + "</option>"; }).join("") + "</select></label><span class=\"mut\">" + esc(t("عرض {a} من {n} طلب", { a: SBD.num(cur.length), n: SBD.num(all.length) })) + '</span><span class="pgs">' + pg + "</span></div>" : "";
    return SBD.table(cols, rows, empty) + foot;
  }
  function fulPaint() { var g = document.getElementById("ful-list"); if (!g) return; g.innerHTML = fulRows(); g.querySelectorAll("table").forEach(function (tb) { var h = [].map.call(tb.querySelectorAll("thead th"), function (x) { return x.textContent.trim(); }); tb.querySelectorAll("tbody tr").forEach(function (tr) { [].forEach.call(tr.children, function (td, i) { td.setAttribute("data-l", h[i] || ""); }); }); }); }
  function fulChain(fd, svc) {
    var t = SBD.t, esc = SBD.esc, ids = fulStageIds(fd, svc), cust = !!fd.workflows[svc];
    return '<ol class="fchain">' + ids.map(function (id) { var s = fulStage(fd, id), ic = FST0.filter(function (x) { return x[0] === id; })[0][2]; return '<li><span class="fdot">' + SBD.icon(ic) + "</span><small>" + esc(t(s.name)) + "</small></li>"; }).join("") + "</ol>" + (cust ? '<p class="mut sm">' + esc(t("مسار مخصّص لهذه الخدمة")) + "</p>" : '<p class="mut sm">' + esc(t("يتبع المراحل الافتراضية")) + "</p>");
  }
  function fulWfCard(fd, cd) {
    var t = SBD.t, esc = SBD.esc, svc = FO.wf && cd.services.some(function (s) { return s.id === FO.wf; }) ? FO.wf : (cd.services[0] ? cd.services[0].id : "");
    return SBD.card(t("سير العمل لكل خدمة"), "layers", '<label class="fld"><span>' + esc(t("اختر الخدمة")) + '</span><select data-fo="wf">' + cd.services.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === svc ? " selected" : "") + ">" + esc(t(s.name)) + "</option>"; }).join("") + '</select></label><div id="ful-chain">' + (svc ? fulChain(fd, svc) : "") + '</div><div class="act"><button class="btn g sm" type="button" data-a="ful-wf"' + (svc ? "" : " disabled") + ">" + SBD.icon("pencil") + "<span>" + esc(t("تخصيص المراحل")) + "</span></button></div>", { cls: "fcard" });
  }
  function cFulfil() {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, tg = SBD.tog, fd = fulData(), cd = catData(), od = fulOrders(), now = Date.now();
    var done = od.filter(function (o) { return o.status === "delivered"; }), act = od.filter(function (o) { return o.status !== "delivered" && o.status !== "cancelled"; });
    var late = act.filter(function (o) { return o.due_at && new Date(o.due_at).getTime() < now; }).length, avg = done.length ? done.reduce(function (a, o) { return a + (new Date(o.updated_at) - new Date(o.created_at)) / 864e5; }, 0) / done.length : null;
    var st = function (ic, v, l) { return '<div class="cst"><span class="sic">' + SBD.icon(ic) + "</span><div><small>" + esc(t(l)) + "</small><b>" + v + "</b></div></div>"; };
    var stats = '<div class="cstats f5">' + st("clip", SBD.num(od.length), SBD.T("إجمالي الطلبات")) + st("check", SBD.num(done.length), SBD.T("مكتملة")) + st("hourglass", SBD.num(act.length), SBD.T("قيد التنفيذ")) + st("target", SBD.num(late), SBD.T("الطلبات المتأخرة")) + st("clock", avg == null ? "—" : esc(t("{n} يوم", { n: SBD.num(Math.round(avg * 10) / 10) })), SBD.T("متوسط الإنجاز")) + "</div>";
    var stg = SBD.card(t("مراحل التنفيذ الافتراضية"), "layers", '<ol class="fstg">' + fd.stages.map(function (s, i) { return "<li><span>" + SBD.num(i + 1) + "</span><b>" + esc(t(s.name)) + "</b>" + SBD.icon(FST0.filter(function (x) { return x[0] === s.id; })[0][2]) + "</li>"; }).join("") + '</ol><div class="act"><button class="btn g sm" type="button" data-a="ful-stages">' + SBD.icon("pencil") + "<span>" + esc(t("تعديل المراحل")) + "</span></button></div>", { cls: "fcard" });
    var opt = function (a) { return a.map(function (x) { return [x[0], t(x[1])]; }); };
    var dist = SBD.card(t("توزيع وتنفيذ الطلبات"), "users", f(t("آلية التوزيع"), "mode", fd.dist.mode, "select", { options: [["manual", t("توزيع يدوي")], ["team", t("حسب فريق التنفيذ")]] }) + f(t("المنفذ الافتراضي"), "team", fd.dist.team, "select", { options: opt(FTEAMS) }) + tg(t("السماح بإسناد خارجي"), "external", fd.dist.external) + tg(t("مراجعة قبل التسليم"), "review", fd.dist.review), { cls: "fcard" });
    var sla = SBD.card(t("قواعد التنفيذ (SLA)"), "clock", f(t("المدة الافتراضية للتنفيذ"), "days", fd.sla.days, "select", { options: FDAYS.map(function (n) { return [n, t("{n} يوم", { n: SBD.num(n) })]; }) }) + f(t("مهلة التسليم الإضافية"), "grace", fd.sla.grace, "select", { options: FGRACE.map(function (n) { return [n, t("{n} يوم", { n: SBD.num(n) })]; }) }) + tg(t("تنبيه تلقائي قبل الانتهاء"), "warn", fd.sla.warn) + tg(t("تصعيد الطلب المتأخر"), "escalate", fd.sla.escalate), { cls: "fcard" });
    var top = '<div class="f4" data-form="ful-cfg">' + '<div id="ful-wfc">' + fulWfCard(fd, cd) + "</div>" + stg + dist + sla + "</div>";
    var opt2 = function (v, l, c) { return '<option value="' + esc(v) + '"' + (v === c ? " selected" : "") + ">" + esc(l) + "</option>"; };
    var svcs = cd.services.map(function (s) { return [s.id, t(s.name)]; });
    var bar = '<div class="ctool"><label class="sel srch">' + SBD.icon("search") + '<input id="ful-q" type="search" value="' + esc(FO.q) + '" placeholder="' + esc(t("بحث برقم الطلب أو العميل…")) + '" aria-label="' + esc(t("بحث برقم الطلب أو العميل…")) + '"></label><label class="sel">' + SBD.icon("check") + '<select data-fo="st" aria-label="' + esc(t("الحالة")) + '">' + opt2("", t("كل الحالات"), FO.st) + FSTS.map(function (x) { return opt2(x[0], t(x[1]), FO.st); }).join("") + '</select></label><label class="sel">' + SBD.icon("layers") + '<select data-fo="svc" aria-label="' + esc(t("الخدمة")) + '">' + opt2("", t("كل الخدمات"), FO.svc) + svcs.map(function (x) { return opt2(x[0], x[1], FO.svc); }).join("") + '</select></label><button class="btn" type="button" data-a="ful-wf-open">' + SBD.icon("cog") + "<span>" + esc(t("إعدادات سير العمل")) + "</span></button></div>";
    var list = SBD.card(t("قائمة طلبات الخدمات"), "clip", bar + '<div id="ful-list">' + fulRows() + "</div>", { badge: SBD.badge() });
    var save = '<div class="fsave"><button class="btn" type="button" data-a="ful-save">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + '</span></button><button class="btn g" type="button" data-a="ful-reset">' + esc(t("استعادة الافتراضي")) + "</button></div>";
    var note = SBD.note("<b>" + esc(t("ما يُطبَّق فعلاً:")) + "</b> " + esc(t("الإعدادات أعلاه تُحفظ في المنصة. إنشاء الطلبات يأتي لاحقاً من بوابة العميل، وهنا تتابَع وتُسند وتُسلَّم؛ والمدة والتنبيه والتصعيد قواعد محفوظة لم تُشغَّل آلياً بعد.")) + " " + esc(t("هنا تُدار الطلبات بعد وصولها؛ أما تعريف الخدمة وسعرها ونموذج طلبها فمن كتالوج الخدمات.")));
    return stats + top + list + save + note;
  }
  function fulRead() {
    var root = document.querySelector("[data-form=ful-cfg]"); if (!root) return null; var g = SBD.vals(root);
    if (["manual", "team"].indexOf(g.mode) < 0 || !FTEAMS.some(function (x) { return x[0] === g.team; }) || FDAYS.indexOf(+g.days) < 0 || FGRACE.indexOf(+g.grace) < 0) return null;
    return { dist: { mode: g.mode, team: g.team, external: !!g.external, review: !!g.review }, sla: { days: +g.days, grace: +g.grace, warn: !!g.warn, escalate: !!g.escalate } };
  }
  async function fulWrite(fd, msg, noDraw) { await SBD.putSetting("fulfilment", fd); SBD.closeModal(); if (!noDraw) SBD.draw(); if (msg) SBD.toast(SBD.t(msg)); }
  A["ful-save"] = async function () { var fd = fulData(), r = fulRead(); if (!r) return SBD.toast(SBD.t("قيمة غير صالحة"), "", true); fd.dist = r.dist; fd.sla = r.sla; await fulWrite(fd, SBD.T("حُفظت إعدادات التنفيذ"), true); };
  A["ful-reset"] = async function () { var ok = await SBD.confirmBox(SBD.t("ستعود المراحل والتوزيع وقواعد SLA وسير عمل الخدمات إلى الافتراضي."), { danger: true, ok: SBD.t("استعادة") }); if (!ok) return; await fulWrite(fulDefault(), SBD.T("استُعيدت الإعدادات الافتراضية")); };
  A["ful-stages"] = function () {
    var t = SBD.t, esc = SBD.esc, fd = fulData();
    SBD.modal("<h3>" + esc(t("تعديل المراحل")) + '</h3><p class="mut sm">' + esc(t("الاستقبال أول مرحلة والتسليم آخرها ثابتان؛ يمكن إعادة تسمية الكل وترتيب الثلاث الوسطى.")) + '</p><div id="fstg-rows">' + fd.stages.map(function (s, i) { var mid = i > 0 && i < 4; return '<div class="crow" data-sid="' + esc(s.id) + '"' + (mid ? "" : ' data-fix="1"') + '><input data-sn="' + esc(s.id) + '" value="' + esc(t(s.name)) + '" maxlength="40" aria-label="' + esc(t("اسم المرحلة")) + '">' + (mid ? '<button class="ib" type="button" data-a="ful-mv" data-v="-1" aria-label="' + esc(t("أعلى")) + '">▲</button><button class="ib" type="button" data-a="ful-mv" data-v="1" aria-label="' + esc(t("أسفل")) + '">▼</button>' : "") + "</div>"; }).join("") + '</div><div class="act"><button class="btn" type="button" data-a="ful-stages-save">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["ful-mv"] = function (v, el) {
    var row = el.closest(".crow"), sib = +v < 0 ? row.previousElementSibling : row.nextElementSibling; if (!sib || sib.dataset.fix) return;
    if (+v < 0) row.parentNode.insertBefore(row, sib); else row.parentNode.insertBefore(sib, row);
  };
  A["ful-stages-save"] = async function () {
    var fd = fulData(), rows = [].slice.call(document.querySelectorAll("#fstg-rows .crow")), bad = false, ns = [];
    rows.forEach(function (r) { var i = r.querySelector("input"), v = String(i.value).trim(); if (v.length < 2 || v.length > 40) bad = true; var id = r.dataset.sid, cur = fulStage(fd, id); ns.push({ id: id, name: v === SBD.t(cur.name) ? cur.name : v }); });
    if (bad) return SBD.toast(SBD.t("اسم المرحلة بين 2 و40 حرفاً"), "", true);
    var r = fulRead(); if (r) { fd.dist = r.dist; fd.sla = r.sla; } fd.stages = ns; await fulWrite(fd, SBD.T("حُفظت المراحل"));
  };
  A["ful-wf"] = function () {
    var t = SBD.t, esc = SBD.esc, fd = fulData(), cd = catData(), svc = FO.wf && cd.services.some(function (s) { return s.id === FO.wf; }) ? FO.wf : (cd.services[0] ? cd.services[0].id : ""); if (!svc) return;
    var ids = fulStageIds(fd, svc);
    SBD.modal("<h3>" + esc(t("تخصيص المراحل")) + "</h3><p><b>" + esc(fulSvcName(cd, svc)) + '</b></p><div id="fwf-rows">' + fd.stages.map(function (s, i) { var fix = i === 0 || i === 4; return '<label class="tgl"><span class="tl">' + esc(t(s.name)) + (fix ? "<small>" + esc(t("مرحلة ثابتة")) + "</small>" : "") + '</span><input type="checkbox" data-wf="' + esc(s.id) + '"' + (ids.indexOf(s.id) >= 0 ? " checked" : "") + (fix ? " disabled" : "") + '><i class="sw" aria-hidden="true"></i></label>'; }).join("") + '</div><div class="act"><button class="btn" type="button" data-a="ful-wf-save" data-v="' + esc(svc) + '">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="ful-wf-reset" data-v="' + esc(svc) + '">' + esc(t("استعادة الافتراضي")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["ful-wf-open"] = function () { A["ful-wf"](); };
  A["ful-wf-save"] = async function (svc) {
    var fd = fulData(), on = [].slice.call(document.querySelectorAll("#fwf-rows [data-wf]")).filter(function (i) { return i.checked || i.disabled; }).map(function (i) { return i.dataset.wf; });
    if (on.length === 5) delete fd.workflows[svc]; else fd.workflows[svc] = on;
    FO.wf = svc; await fulWrite(fd, SBD.T("حُفظ مسار الخدمة"));
  };
  A["ful-wf-reset"] = async function (svc) { var fd = fulData(); delete fd.workflows[svc]; FO.wf = svc; await fulWrite(fd, SBD.T("حُفظ مسار الخدمة")); };
  function fulById(id) { var r = null; fulOrders().forEach(function (o) { if (o.id === id) r = o; }); return r; }
  async function fulApply(o, patch, msg) { patch.updated_at = new Date().toISOString(); await SBD.db.upd("saas_service_orders", "id", o.id, patch); await SBD.loadRel(["sorders"]); SBD.closeModal(); SBD.draw(); if (msg) SBD.toast(SBD.t(msg)); }
  A["fo-pg"] = function (v) { FO.page = +v || 1; fulPaint(); };
  A["fo-view"] = function (id) {
    var o = fulById(id); if (!o) return; var t = SBD.t, esc = SBD.esc, fd = fulData(), cd = catData(), stg = fulStage(fd, o.stage), sts = FSTS.filter(function (x) { return x[0] === o.status; })[0] || FSTS[0];
    var kv = function (l, v) { return "<li><span>" + esc(t(l)) + "</span><b>" + v + "</b></li>"; };
    SBD.modal("<h3>" + esc(t("تفاصيل الطلب")) + ' <span dir="ltr">' + esc(o.ref) + '</span></h3><ul class="kv">' + kv(SBD.T("الخدمة"), esc(fulSvcName(cd, o.service_id, o.service_name))) + kv(SBD.T("العميل"), esc(o.client_name || "—")) + kv(SBD.T("تاريخ الطلب"), esc(fulDate(o.created_at))) + kv(SBD.T("الحالة"), esc(t(sts[1]))) + kv(SBD.T("مرحلة التنفيذ"), esc(stg ? t(stg.name) : o.stage)) + kv(SBD.T("المسؤول"), esc(fulAssignee(fd, o.assignee))) + kv(SBD.T("المدة المتبقية"), fulLeft(o)) + "</ul>" + (o.note ? '<p class="mut">' + esc(o.note) + "</p>" : "") + '<div class="act"><button class="btn g" type="button" data-a="close">' + esc(t("إغلاق")) + "</button></div>");
  };
  A["fo-edit"] = function (id) {
    var o = fulById(id); if (!o) return; var t = SBD.t, esc = SBD.esc, f = SBD.field, fd = fulData(), ids = fulStageIds(fd, o.service_id), cancelled = o.status === "cancelled";
    var teams = [["", "—"]].concat(FTEAMS.map(function (x) { return [x[0], t(x[1])]; })); if (fd.dist.external) teams.push(["ext", t("إسناد خارجي")]);
    SBD.modal("<h3>" + esc(t("تعديل الطلب")) + ' <span dir="ltr">' + esc(o.ref) + '</span></h3><div class="fg">' + f(t("مرحلة التنفيذ"), "stage", ids.indexOf(o.stage) >= 0 ? o.stage : ids[0], "select", { ro: cancelled, options: ids.map(function (i) { return [i, t(fulStage(fd, i).name)]; }) }) + f(t("المسؤول"), "assignee", o.assignee || "", "select", { options: teams }) + f(t("موعد التسليم"), "due", o.due_at ? new Date(o.due_at).toISOString().slice(0, 10) : "", "date", { ltr: 1 }) + "</div>" + f(t("ملاحظة"), "note", o.note || "", "textarea") + '<div class="act"><button class="btn" type="button" data-a="fo-save" data-v="' + esc(o.id) + '">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["fo-save"] = async function (id) {
    var o = fulById(id); if (!o) return; var t = SBD.t, fd = fulData(), ids = fulStageIds(fd, o.service_id), g = SBD.vals(document.getElementById("mbox")), bad = function (m) { return SBD.toast(t(m), "", true); };
    if (ids.indexOf(g.stage) < 0) return bad(SBD.T("مرحلة غير صالحة"));
    if (g.assignee && g.assignee !== "ext" && !FTEAMS.some(function (x) { return x[0] === g.assignee; })) return bad(SBD.T("مسؤول غير صالح"));
    if (g.assignee === "ext" && !fd.dist.external && o.assignee !== "ext") return bad(SBD.T("الإسناد الخارجي غير مسموح"));
    if (String(g.note || "").length > 500) return bad(SBD.T("الملاحظة حتى 500 حرف"));
    var due = null; if (g.due) { var d = new Date(g.due + "T12:00:00Z"); if (isNaN(d) || !/^\d{4}-\d{2}-\d{2}$/.test(g.due)) return bad(SBD.T("تاريخ غير صالح")); due = d.toISOString(); }
    var patch = { stage: g.stage, assignee: g.assignee || "", due_at: due, note: String(g.note || "") }; if (o.status !== "cancelled") patch.status = fulStatus(ids, g.stage);
    await fulApply(o, patch, SBD.T("حُفظ الطلب"));
  };
  A["fo-next"] = async function (id) {
    var o = fulById(id); if (!o || o.status === "delivered" || o.status === "cancelled") return; var fd = fulData(), ids = fulStageIds(fd, o.service_id), i = ids.indexOf(o.stage), nx = ids[Math.min(ids.length - 1, (i < 0 ? 0 : i) + 1)];
    if (fd.dist.review && nx === "deliver" && ids.indexOf("review") >= 0 && o.stage !== "review") nx = "review";
    await fulApply(o, { stage: nx, status: fulStatus(ids, nx) }, SBD.T("انتقل الطلب إلى المرحلة التالية"));
  };
  A["fo-cancel"] = async function (id) {
    var o = fulById(id); if (!o) return; var ok = await SBD.confirmBox(SBD.t("سيُلغى الطلب {r}.", { r: o.ref }), { danger: true, ok: SBD.t("إلغاء الطلب") }); if (!ok) return;
    await fulApply(o, { status: "cancelled" }, SBD.T("أُلغي الطلب"));
  };
  document.addEventListener("input", function (e) { var el = e.target; if (el && el.id === "ful-q") { FO.q = el.value; FO.page = 1; fulPaint(); } });
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el || !el.dataset || !el.dataset.fo) return; var k = el.dataset.fo;
    if (k === "wf") { FO.wf = el.value; var c = document.getElementById("ful-chain"); if (c) c.innerHTML = fulChain(fulData(), FO.wf); return; }
    if (k === "per") FO.per = +el.value || 5; else FO[k] = el.value; FO.page = 1; fulPaint();
  });
  /* ───── 06) الذكاء الاصطناعي والتكاملات (إعدادات وتسجيل حالة فقط؛ لا مفاتيح تُخزَّن هنا) ───── */
  var AIP = [["openai", "OpenAI", "GPT, DALL·E, Whisper", "O", 1], ["anthropic", "Anthropic", "Claude", "A", 1], ["google", "Google AI", "Gemini, Imagen", "G", 1], ["groq", "Groq", "Llama, Mixtral, Gemma", "g", 1], ["mistral", "Mistral AI", "Mistral Large, Medium", "M", 0], ["stability", "Stability AI", "SDXL, Stable Diffusion", "S", 0], ["replicate", "Replicate", SBD.T("نماذج مفتوحة ومتنوعة"), "R", 1], ["runway", "Runway", SBD.T("فيديو بالذكاء الاصطناعي"), "R", 1]];
  var AII = [["supabase", "Supabase", SBD.T("قاعدة البيانات والمصادقة"), "db", 1], ["cloudflare", "Cloudflare", SBD.T("النطاقات والحماية وشبكة التوزيع"), "globe", 1], ["payments", "Payment Gateways", SBD.T("بوابات الدفع (PayPal وStripe …)"), "card", 0], ["whatsapp", "WhatsApp Business", SBD.T("الإشعارات والتواصل مع العملاء"), "bell", 0]];
  var AIK = [["unset", SBD.T("غير مضبوط")], ["set", SBD.T("مضبوط")], ["expired", SBD.T("منتهي")]];
  function aiDefault() { var p = {}, i = {}; AIP.forEach(function (x) { p[x[0]] = { on: !!x[4], model: "" }; }); AII.forEach(function (x) { i[x[0]] = { on: !!x[4], note: "" }; }); return { general: { enabled: true, merchants: true, logs: false }, providers: p, integrations: i, keys: {}, limits: { month: 100000, req: 8000, rpm: 20, free: 5000 }, cost: "platform" }; }
  function aiData() {
    var d = aiDefault(), r = SBD.S.set.ai_cfg; if (!r || typeof r !== "object") return d;
    var g = r.general || {}; d.general = { enabled: g.enabled !== false, merchants: g.merchants !== false, logs: !!g.logs };
    AIP.forEach(function (x) { var q = (r.providers || {})[x[0]]; if (q && typeof q === "object") d.providers[x[0]] = { on: !!q.on, model: String(q.model || "").slice(0, 60) }; });
    AII.forEach(function (x) { var q = (r.integrations || {})[x[0]]; if (q && typeof q === "object") d.integrations[x[0]] = { on: !!q.on, note: String(q.note || "").slice(0, 120) }; });
    AIP.forEach(function (x) { var k = (r.keys || {})[x[0]]; if (k && AIK.some(function (s) { return s[0] === k.state; })) d.keys[x[0]] = { state: k.state, at: String(k.at || "") }; });
    var l = r.limits || {}, n = function (v, lo, hi, df) { v = +v; return isFinite(v) && v >= lo && v <= hi && v === Math.round(v) ? v : df; };
    d.limits = { month: n(l.month, 0, 1e9, 100000), req: n(l.req, 1, 200000, 8000), rpm: n(l.rpm, 1, 10000, 20), free: n(l.free, 0, 1e9, 5000) };
    d.cost = r.cost === "byok" ? "byok" : "platform"; return d;
  }
  function aiLooksSecret(v) { return /sk-[A-Za-z0-9]|[A-Za-z0-9_\-]{32,}|-----BEGIN/.test(String(v || "")); }
  function aiMark(p) { return '<span class="aimk ak-' + SBD.esc(p[0]) + '" aria-hidden="true">' + SBD.esc(p[3]) + "</span>"; }
  function aiProv(d) {
    var t = SBD.t, esc = SBD.esc;
    return AIP.map(function (p) {
      var on = d.providers[p[0]].on, m = d.providers[p[0]].model;
      return '<div class="aipc' + (on ? "" : " off") + '"><div class="aiph">' + aiMark(p) + '<div class="ain"><b dir="ltr">' + esc(p[1]) + "</b><small>" + esc(m || t(p[2])) + '</small></div></div><div class="aist"><span class="aib ' + (on ? "on" : "off") + '">' + esc(on ? t("مفعّل") : t("غير مفعّل")) + '</span><label class="tgl inl"><input type="checkbox" data-f="p_' + esc(p[0]) + '"' + (on ? " checked" : "") + ' aria-label="' + esc(p[1]) + '"><i class="sw" aria-hidden="true"></i></label></div>' +
        '<div class="aipa"><button class="ib" type="button" data-a="ai-cfg" data-v="p:' + esc(p[0]) + '" aria-label="' + esc(t("إعدادات {n}", { n: p[1] })) + '">' + SBD.icon("cog") + '</button><button class="btn g sm" type="button" disabled title="' + esc(t("اختبار الاتصال غير مفعّل بعد")) + '">' + SBD.icon("pulse") + "<span>" + esc(t("اختبار")) + "</span></button></div></div>";
    }).join("");
  }
  function aiInt(d) {
    var t = SBD.t, esc = SBD.esc;
    return AII.map(function (x) {
      return '<div class="aiir"><label class="tgl inl"><input type="checkbox" data-f="i_' + esc(x[0]) + '"' + (d.integrations[x[0]].on ? " checked" : "") + ' aria-label="' + esc(x[1]) + '"><i class="sw" aria-hidden="true"></i></label><button class="ib" type="button" data-a="ai-cfg" data-v="i:' + esc(x[0]) + '" aria-label="' + esc(t("إعدادات {n}", { n: x[1] })) + '">' + SBD.icon("cog") + '</button><div class="ain"><b dir="ltr">' + esc(x[1]) + "</b><small>" + esc(d.integrations[x[0]].note || t(x[2])) + '</small></div><span class="sic">' + SBD.icon(x[3]) + "</span></div>";
    }).join("");
  }
  function aiKeys(d) {
    var t = SBD.t, esc = SBD.esc;
    var rows = AIP.map(function (p) {
      var k = d.keys[p[0]] || { state: "unset", at: "" }, lbl = AIK.filter(function (s) { return s[0] === k.state; })[0][1];
      var mn = '<details class="mn"><summary class="ib" aria-label="' + esc(t("المزيد")) + '">' + SBD.icon("dots") + '</summary><div class="mnl">' + AIK.map(function (s) { return '<button type="button" data-a="ai-key" data-v="' + esc(p[0] + ":" + s[0]) + '">' + esc(t("تعليم: {s}", { s: t(s[1]) })) + "</button>"; }).join("") + "</div></details>";
      return '<tr><td><span class="fsv">' + aiMark(p) + '<b dir="ltr">' + esc(p[1]) + '</b></span></td><td><span class="fst st-' + (k.state === "set" ? "delivered" : k.state === "expired" ? "cancelled" : "new") + '">' + esc(t(lbl)) + "</span></td><td>" + esc(k.at ? k.at.slice(0, 10) : "—") + '</td><td class="fact">' + mn + "</td></tr>";
    });
    return '<div class="aikt">' + SBD.table([t("المزوّد"), t("حالة المفتاح"), t("آخر تحديث"), t("إجراءات")], rows) + "</div>";
  }
  function cAi(s2) {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, tg = SBD.tog, d = aiData(), S = SBD.S, ai = (s2 || {}).ai_30d || {}, tl = 0, il = 0;
    S.si.forEach(function (s) { if (s.status !== "deleted") { tl += +s.ai_text_left || 0; il += +s.ai_image_left || 0; } });
    var tabs = [["ai-prov", SBD.T("مزودو الذكاء الاصطناعي"), "chip"], ["ai-int", SBD.T("التكاملات الخارجية"), "puzzle"], ["ai-keys", SBD.T("واجهات API"), "code"], ["ai-rules", SBD.T("قواعد الاستخدام"), "shield"], ["ai-mon", SBD.T("مراقبة الاستهلاك"), "chart"]];
    var nav = '<nav class="tabs aitabs" aria-label="' + esc(t("أقسام الصفحة")) + '">' + tabs.map(function (x, i) { return '<button type="button" class="' + (i === 0 ? "on" : "") + '" data-a="ai-go" data-v="' + x[0] + '">' + SBD.icon(x[2]) + "<span>" + esc(t(x[1])) + "</span></button>"; }).join("") + "</nav>";
    var prov = SBD.card(t("مزودو الذكاء الاصطناعي"), "chip", '<div class="aipg">' + aiProv(d) + "</div>", { cls: "aic", badge: "" });
    var integ = SBD.card(t("التكاملات الخارجية"), "puzzle", aiInt(d), { cls: "aic" });
    var keys = SBD.card(t("مفاتيح الوصول (API Keys)"), "key", aiKeys(d) + '<p class="mut sm">' + esc(t("المفاتيح لا تُخزَّن في اللوحة؛ تُضبط في إعدادات الخادم، وهنا يُسجَّل وضعها فقط.")) + "</p>", { cls: "aic" });
    var mon = SBD.card(t("مراقبة الاستهلاك (آخر 30 يوماً)"), "chart", '<ul class="kv"><li><span>' + esc(t("طلبات نصية")) + "</span><b>" + SBD.num(ai.text || 0) + "</b></li><li><span>" + esc(t("طلبات صور")) + "</span><b>" + SBD.num(ai.image || 0) + "</b></li><li><span>" + esc(t("الرصيد المتبقي (نصوص)")) + "</span><b>" + SBD.num(tl) + "</b></li><li><span>" + esc(t("الرصيد المتبقي (صور)")) + "</span><b>" + SBD.num(il) + '</b></li></ul><p class="mut sm">' + esc(t("الأرقام الفعلية للمنصة كلها؛ لا تفصيل بحسب المزوّد بعد.")) + '</p><div class="act"><a class="btn g sm" href="#/wallets">' + esc(t("سجل الاستهلاك")) + "</a></div>", { cls: "aic" });
    var gen = SBD.card(t("إعدادات عامة للذكاء الاصطناعي"), "cog", tg(t("تفعيل خدمات الذكاء للمنصة"), "g_enabled", d.general.enabled) + tg(t("السماح للتجار باستخدام الذكاء"), "g_merchants", d.general.merchants) + tg(t("تسجيل طلبات الذكاء (Logs)"), "g_logs", d.general.logs), { cls: "fcard" });
    var lim = SBD.card(t("حدود الاستخدام الافتراضية"), "layers", f(t("الحد الشهري لكل تاجر"), "l_month", d.limits.month, "number", { min: 0 }) + f(t("الحد الأقصى لكل طلب"), "l_req", d.limits.req, "number", { min: 1 }) + f(t("عدد الطلبات في الدقيقة"), "l_rpm", d.limits.rpm, "number", { min: 1 }) + f(t("الحد اليومي المجاني"), "l_free", d.limits.free, "number", { min: 0 }) + '<p class="mut sm">' + esc(t("حدود مسجّلة لم تُطبَّق آلياً بعد؛ المطبَّق فعلاً هو رصيد كل باقة.")) + "</p>", { cls: "fcard" });
    var rd = function (v, l) { return '<button type="button" role="radio" class="rdo' + (d.cost === v ? " on" : "") + '" aria-checked="' + (d.cost === v) + '" data-a="ai-cost" data-v="' + v + '" data-cost="' + v + '"><span class="rdd"></span><span>' + esc(t(l)) + "</span></button>"; };
    var cost = SBD.card(t("سياسة التكاليف"), "db", '<div role="radiogroup" aria-label="' + esc(t("سياسة التكاليف")) + '">' + rd("platform", SBD.T("الاعتماد على رصيد المنصة (موصى به)")) + rd("byok", SBD.T("مفتاح التاجر الخاص (BYOK)")) + '</div><p class="mut sm">' + esc(t("سياسة مسجّلة؛ المطبَّق حالياً هو رصيد المنصة فقط.")) + "</p>", { cls: "fcard" });
    var save = '<div class="fsave"><button class="btn" type="button" data-a="ai-save">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + '</span></button><button class="btn g" type="button" data-a="ai-reset">' + SBD.icon("refresh") + "<span>" + esc(t("استعادة الافتراضي")) + "</span></button></div>";
    var note = SBD.note("<b>" + esc(t("ما يُطبَّق فعلاً:")) + "</b> " + esc(t("الصفحة تسجّل إعدادات المزودين والتكاملات وحدود الاستخدام وسياسة التكلفة في المنصة، ولا تتصل بأي مزوّد ولا تختبر المفاتيح بعد؛ زر الاختبار معطَّل لذلك.")) + " " + esc(t("هنا البنية التقنية فقط؛ الخدمات المباعة في كتالوج الخدمات، وسير العمل في تنفيذ الخدمات، والإشعارات والصلاحيات في قسميهما.")));
    return nav + '<div data-form="ai-cfg"><div class="cat2"><div class="cmain"><div id="ai-prov">' + prov + '</div><div class="ai2b"><div id="ai-int">' + integ + '</div><div id="ai-keys">' + keys + '</div></div><div id="ai-mon">' + mon + '</div></div><div class="cside"><div id="ai-rules">' + gen + lim + "</div>" + cost + "</div></div></div>" + save + note;
  }
  function aiRead() {
    var root = document.querySelector("[data-form=ai-cfg]"); if (!root) return null; var g = SBD.vals(root), d = aiData(), bad = false;
    var n = function (v, lo, hi) { v = Number(String(v).trim()); if (!isFinite(v) || v < lo || v > hi || v !== Math.round(v) || String(v).trim() === "") { bad = true; return 0; } return v; };
    d.general = { enabled: !!g.g_enabled, merchants: !!g.g_merchants, logs: !!g.g_logs };
    AIP.forEach(function (x) { d.providers[x[0]].on = !!g["p_" + x[0]]; }); AII.forEach(function (x) { d.integrations[x[0]].on = !!g["i_" + x[0]]; });
    d.limits = { month: n(g.l_month, 0, 1e9), req: n(g.l_req, 1, 200000), rpm: n(g.l_rpm, 1, 10000), free: n(g.l_free, 0, 1e9) };
    var c = root.querySelector("[data-cost].on"); d.cost = c && c.dataset.cost === "byok" ? "byok" : "platform";
    return bad ? null : d;
  }
  async function aiWrite(d, msg, noDraw) { await SBD.putSetting("ai_cfg", d); SBD.closeModal(); if (!noDraw) SBD.draw(); if (msg) SBD.toast(SBD.t(msg)); }
  A["ai-go"] = function (v, el) { var x = document.getElementById(v); if (x) x.scrollIntoView({ behavior: "smooth", block: "start" }); document.querySelectorAll(".aitabs button").forEach(function (b) { b.classList.toggle("on", b === el); }); };
  A["ai-cost"] = function (v) { document.querySelectorAll("[data-cost]").forEach(function (b) { var on = b.dataset.cost === v; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }); };
  A["ai-save"] = async function () { var d = aiRead(); if (!d) return SBD.toast(SBD.t("قيمة غير صالحة"), "", true); var o = aiData(); d.keys = o.keys; AIP.forEach(function (x) { d.providers[x[0]].model = o.providers[x[0]].model; }); AII.forEach(function (x) { d.integrations[x[0]].note = o.integrations[x[0]].note; }); await aiWrite(d, SBD.T("حُفظت إعدادات الذكاء والتكاملات"), true); };
  A["ai-reset"] = async function () { var ok = await SBD.confirmBox(SBD.t("ستعود إعدادات المزودين والتكاملات والحدود وسياسة التكلفة إلى الافتراضي، وتُمسح حالات المفاتيح المسجّلة."), { danger: true, ok: SBD.t("استعادة") }); if (!ok) return; await aiWrite(aiDefault(), SBD.T("استُعيدت الإعدادات الافتراضية")); };
  A["ai-cfg"] = function (v) {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, d = aiData(), kind = String(v).split(":")[0], id = String(v).split(":")[1], p = kind === "p" ? AIP.filter(function (x) { return x[0] === id; })[0] : AII.filter(function (x) { return x[0] === id; })[0]; if (!p) return;
    SBD.modal("<h3>" + esc(t("إعدادات {n}", { n: p[1] })) + '</h3><p class="mut sm">' + esc(t("لا تُدخل هنا مفاتيح أو كلمات مرور؛ هذه الخانة للملاحظات فقط.")) + "</p>" + f(kind === "p" ? t("النموذج الافتراضي") : t("ملاحظة الاتصال"), "val", kind === "p" ? d.providers[id].model : d.integrations[id].note, "text") + '<div class="act"><button class="btn" type="button" data-a="ai-cfg-save" data-v="' + esc(v) + '">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["ai-cfg-save"] = async function (v) {
    var d = aiData(), kind = String(v).split(":")[0], id = String(v).split(":")[1], val = String(SBD.vals(document.getElementById("mbox")).val || "").trim(), max = kind === "p" ? 60 : 120;
    if (val.length > max) return SBD.toast(SBD.t("النص حتى {n} حرفاً", { n: max }), "", true);
    if (aiLooksSecret(val)) return SBD.toast(SBD.t("لا تُدخل مفاتيح سرية هنا"), "", true);
    if (kind === "p" && d.providers[id]) d.providers[id].model = val; else if (kind === "i" && d.integrations[id]) d.integrations[id].note = val; else return;
    var r = aiRead(); if (r) { d.general = r.general; d.limits = r.limits; d.cost = r.cost; AIP.forEach(function (x) { d.providers[x[0]].on = r.providers[x[0]].on; }); AII.forEach(function (x) { d.integrations[x[0]].on = r.integrations[x[0]].on; }); }
    await aiWrite(d, SBD.T("حُفظت الإعدادات"));
  };
  A["ai-key"] = async function (v) { var d = aiData(), id = String(v).split(":")[0], st = String(v).split(":")[1]; if (!AIP.some(function (x) { return x[0] === id; }) || !AIK.some(function (x) { return x[0] === st; })) return; d.keys[id] = { state: st, at: new Date().toISOString() }; await aiWrite(d, SBD.T("حُدّثت حالة المفتاح")); };
  /* ───── 07) الإشعارات والتواصل (قنوات وقوالب وأتمتة وسياسة إرسال؛ الإحصاء والسجل من صندوق الإرسال الحقيقي) ───── */
  var NTC = [["inapp", "bell", SBD.T("إشعارات داخل المنصة"), SBD.T("تنبيهات تظهر داخل لوحة التحكم للتجار والمديرين.")], ["email", "mail", SBD.T("البريد الإلكتروني"), SBD.T("رسائل بريد للتسجيل والطلبات والاشتراكات.")], ["sms", "sms", SBD.T("الرسائل القصيرة (SMS)"), SBD.T("غير مدعومة بعد في هذه النسخة.")], ["whatsapp", "chat", "WhatsApp Business", SBD.T("رسائل واتساب للتجار والعملاء.")]];
  var NTA = [["signup", SBD.T("تسجيل مستخدم جديد"), 1], ["svc_received", SBD.T("استلام طلب خدمة"), 1], ["svc_progress", SBD.T("تحديثات تقدّم تنفيذ الخدمة"), 1], ["order_status", SBD.T("تغيير حالة الطلب"), 1], ["sub_expiry", SBD.T("تذكير بانتهاء الاشتراك"), 1], ["promo", SBD.T("إشعار تسويقي للعروض والحملات"), 0]];
  var NTX = { commerce: [["order_received", SBD.T("استلام الطلب")], ["order_status", SBD.T("تغيير حالة الطلب")], ["order_cancel", SBD.T("إلغاء الطلب")]], services: [["svc_received", SBD.T("استلام طلب الخدمة")], ["svc_progress", SBD.T("تقدّم التنفيذ")], ["svc_done", SBD.T("تسليم الخدمة")]] };
  var NTG = [["platform", SBD.T("المنصة")], ["commerce", SBD.T("التجارة الإلكترونية")], ["services", SBD.T("الخدمات")]];
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  function ntDefault() { var a = {}; NTA.forEach(function (x) { a[x[0]] = !!x[2]; }); return { inapp: true, auto: a, expiry_days: 3, policy: { per_day: 5, retries: 3, quiet: false, from: "22:00", to: "08:00" } }; }
  function ntData() {
    var d = ntDefault(), r = SBD.S.set.notice_cfg; if (!r || typeof r !== "object") return d;
    d.inapp = r.inapp !== false; NTA.forEach(function (x) { if (r.auto && typeof r.auto[x[0]] === "boolean") d.auto[x[0]] = r.auto[x[0]]; });
    var n = function (v, lo, hi, df) { v = +v; return isFinite(v) && v >= lo && v <= hi && v === Math.round(v) ? v : df; };
    d.expiry_days = n(r.expiry_days, 1, 60, 3); var p = r.policy || {};
    d.policy = { per_day: n(p.per_day, 1, 100, 5), retries: n(p.retries, 0, 10, 3), quiet: !!p.quiet, from: TIME_RE.test(p.from) ? p.from : "22:00", to: TIME_RE.test(p.to) ? p.to : "08:00" };
    return d;
  }
  function ntChans() { var n = SBD.S.set.notify || {}, ch = n.channels || []; return { email: ch.indexOf("email") >= 0, whatsapp: ch.indexOf("whatsapp") >= 0, country: String(n.country || "213") }; }
  function ntStats() {
    var rows = SBD.rel.outbox || [], now = Date.now(), d30 = now - 30 * 864e5, r = { total: 0, sent: 0, failed: 0, pending: 0, days: [0, 0, 0, 0, 0, 0, 0], labels: [] };
    var day0 = new Date(); day0.setHours(0, 0, 0, 0); var base = day0.getTime();
    for (var i = 6; i >= 0; i--) r.labels.push(new Date(base - i * 864e5).getDate());
    rows.forEach(function (o) {
      var ts = Date.parse(o.created_at); if (!isFinite(ts)) return;
      if (ts >= d30) { r.total++; if (o.status === "sent") r.sent++; else if (o.status === "failed") r.failed++; else if (o.status === "pending") r.pending++; }
      var k = 6 - Math.floor((base + 864e5 - 1 - ts) / 864e5); if (k >= 0 && k <= 6) r.days[k]++;
    });
    r.rate = r.sent + r.failed > 0 ? Math.round(r.sent * 1000 / (r.sent + r.failed)) / 10 : null; r.cap = rows.length >= 500; return r;
  }
  function ntBars(st) {
    var mx = Math.max.apply(null, st.days.concat([1])), g = "";
    st.days.forEach(function (n, i) { var h = Math.round(n / mx * 56); g += '<rect x="' + (8 + i * 31) + '" y="' + (64 - h) + '" width="22" height="' + Math.max(h, 2) + '" rx="5" fill="' + (n ? "#effe17" : "#2b3835") + '"><title>' + n + "</title></rect>"; });
    return '<svg class="ntch" viewBox="0 0 226 66" role="img" aria-label="' + SBD.esc(SBD.t("الإرسال خلال آخر 7 أيام")) + '" focusable="false">' + g + "</svg><div class=\"ntdy\">" + st.labels.map(function (l) { return "<span>" + l + "</span>"; }).join("") + "</div>";
  }
  function ntChanCards(d, ch) {
    var t = SBD.t, esc = SBD.esc;
    return NTC.map(function (c) {
      var id = c[0], sms = id === "sms", on = id === "inapp" ? d.inapp : sms ? false : ch[id];
      var st = sms ? t("غير مدعومة") : on ? t("مفعّل") : t("متوقف");
      var act = id === "email" || id === "whatsapp" ? '<button class="btn g sm" type="button" data-a="nt-cfg" data-v="' + id + '">' + SBD.icon("cog") + "<span>" + esc(t("إعداد")) + "</span></button>" : '<small class="mut">' + esc(sms ? t("قريباً") : t("تُعرض في الجرس")) + "</small>";
      return '<div class="aipc' + (on ? "" : " off") + '"><div class="aiph"><span class="aimk ntk" aria-hidden="true">' + SBD.icon(c[1]) + '</span><div class="ain"><b>' + esc(t(c[2])) + "</b><small>" + esc(t(c[3])) + '</small></div></div><div class="aist"><span class="aib ' + (on ? "on" : "off") + '">' + esc(st) + '</span><label class="tgl inl"><input type="checkbox" data-f="c_' + id + '"' + (on ? " checked" : "") + (sms ? " disabled" : "") + ' aria-label="' + esc(t(c[2])) + '"><i class="sw" aria-hidden="true"></i></label></div><div class="aipa">' + act + "</div></div>";
    }).join("");
  }
  function ntTplRows(grp, ch) {
    var t = SBD.t, esc = SBD.esc, tpl = SBD.S.set.templates || {}, list = grp === "platform" ? Object.keys(TPL).map(function (k) { return [k, TPL[k]]; }) : NTX[grp];
    var chl = grp === "platform" ? (ch.email ? [t("البريد")] : []).concat(ch.whatsapp ? [t("واتساب")] : []).join(" + ") || "—" : t("البريد");
    return list.map(function (x) {
      var q = tpl[x[0]] || {}, has = !!(q.body && String(q.body).trim());
      return "<tr><td><b>" + esc(t(x[1])) + "</b></td><td>" + esc(chl) + '</td><td><span class="fst st-' + (has ? "delivered" : "new") + '">' + esc(has ? t("مخصّص") : t("افتراضي")) + "</span></td><td>" + esc(q.at ? SBD.fmt(q.at) : "—") + '</td><td class="fact"><button class="ib" type="button" data-a="nt-tpl" data-v="' + esc(x[0]) + '" aria-label="' + esc(t("تعديل القالب")) + '">' + SBD.icon("cog") + "</button></td></tr>";
    });
  }
  function cNotices(extra) {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, tg = SBD.tog, d = ntData(), ch = ntChans(), st = ntStats(), rows = SBD.rel.outbox || [];
    var tabs = [["nt-ch", SBD.T("القنوات"), "bell"], ["nt-tpl", SBD.T("القوالب"), "layers"], ["nt-auto", SBD.T("الأتمتة"), "refresh"], ["nt-log", SBD.T("سجل الإرسال"), "clip"], ["nt-gen", SBD.T("إعدادات عامة"), "cog"]];
    var nav = '<nav class="tabs aitabs" aria-label="' + esc(t("أقسام الصفحة")) + '">' + tabs.map(function (x, i) { return '<button type="button" class="' + (i === 0 ? "on" : "") + '" data-a="ai-go" data-v="' + x[0] + '">' + SBD.icon(x[2]) + "<span>" + esc(t(x[1])) + "</span></button>"; }).join("") + "</nav>";
    var chn = SBD.card(t("قنوات الإشعار والتواصل"), "bell", '<div class="aipg">' + ntChanCards(d, ch) + "</div>", { cls: "aic" });
    var tp = '<div class="nttg" role="tablist" aria-label="' + esc(t("مجموعات القوالب")) + '">' + NTG.map(function (g, i) { return '<button type="button" role="tab" class="' + (i === 0 ? "on" : "") + '" aria-selected="' + (i === 0) + '" data-a="nt-grp" data-v="' + g[0] + '">' + esc(t(g[1])) + "</button>"; }).join("") + "</div>" +
      NTG.map(function (g, i) { return '<div class="ntp" data-grp="' + g[0] + '"' + (i === 0 ? "" : " hidden") + ">" + SBD.table([t("القالب"), t("القناة"), t("الحالة"), t("آخر تعديل"), t("إجراءات")], ntTplRows(g[0], ch)) + (g[0] === "platform" ? "" : '<p class="mut sm">' + esc(t("القالب محفوظ وجاهز، ولم يُربط بإرسال فعلي بعد.")) + "</p>") + "</div>"; }).join("");
    var tpl = SBD.card(t("قوالب الرسائل"), "layers", tp, { cls: "aic" });
    var cols = [t("الوقت"), t("النوع"), t("القناة"), t("إلى"), t("الحالة")];
    var lr = rows.slice(0, 8).map(function (o) { return "<tr><td>" + esc(SBD.fmt(o.created_at)) + "</td><td>" + esc(o.kind) + "</td><td>" + esc(o.channel) + "</td><td>" + SBD.ltr(o.to_addr) + "</td><td>" + SBD.statusPill(SBD.ST_OB, SBD.CL_OB, o.status) + (o.error ? '<small class="err">' + esc(o.error) + "</small>" : "") + "</td></tr>"; });
    var log = SBD.card(t("سجل الإرسال"), "clip", SBD.table(cols, lr, t("لا رسائل في الصندوق بعد")) + '<div class="act"><button class="btn sm" type="button" data-a="ob-send">' + SBD.icon("refresh") + "<span>" + esc(t("إرسال المعلّق الآن")) + '</span></button><a class="btn g sm" href="#/notices">' + SBD.icon("eye") + "<span>" + esc(t("السجل الكامل")) + "</span></a></div>", { cls: "aic" });
    var stc = SBD.card(t("إحصائيات الإرسال (آخر 30 يوماً)"), "chart", '<ul class="kv"><li><span>' + esc(t("إجمالي الرسائل")) + "</span><b>" + SBD.num(st.total) + "</b></li><li><span>" + esc(t("أُرسلت")) + "</span><b>" + SBD.num(st.sent) + "</b></li><li><span>" + esc(t("معدل التسليم")) + '</span><b dir="ltr">' + (st.rate == null ? "—" : st.rate + "%") + "</b></li><li><span>" + esc(t("فشلت")) + "</span><b>" + SBD.num(st.failed) + "</b></li><li><span>" + esc(t("بانتظار الإرسال")) + "</span><b>" + SBD.num(st.pending) + "</b></li></ul>" + ntBars(st) + '<p class="mut sm">' + esc(t("الأرقام من صندوق الإرسال الفعلي")) + (st.cap ? " — " + esc(t("آخر 500 رسالة فقط")) : "") + "</p>", { cls: "fcard" });
    var ar = NTA.map(function (x) { return tg(t(x[1]), "a_" + x[0], d.auto[x[0]]) + (x[0] === "sub_expiry" ? f(t("قبل (أيام)"), "expiry_days", d.expiry_days, "number", { min: 1 }) : ""); }).join("");
    var auto = SBD.card(t("الأتمتة وسيناريوهات الإرسال"), "refresh", ar + '<p class="mut sm">' + esc(t("السيناريوهات مسجّلة؛ الإرسال التلقائي الفعلي الآن لرسائل دورة حياة المواقع فقط.")) + "</p>", { cls: "fcard" });
    var p = d.policy, gen = SBD.card(t("إعدادات الإرسال العامة"), "cog", f(t("الحد الأقصى للرسائل لكل مستلم يومياً"), "g_per", p.per_day, "number", { min: 1 }) + f(t("عدد محاولات إعادة الإرسال"), "g_retry", p.retries, "number", { min: 0 }) + tg(t("منع الإرسال في ساعات الهدوء"), "g_quiet", p.quiet) + '<div class="fg">' + f(t("من"), "g_from", p.from, "time", { ltr: 1 }) + f(t("إلى"), "g_to", p.to, "time", { ltr: 1 }) + "</div>", { cls: "fcard" });
    var save = '<div class="fsave"><button class="btn" type="button" data-a="nt-save">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + '</span></button><button class="btn g" type="button" data-a="nt-test">' + SBD.icon("send") + "<span>" + esc(t("اختبار الإشعارات")) + '</span></button><button class="btn g" type="button" data-a="nt-reset">' + SBD.icon("refresh") + "<span>" + esc(t("استعادة الافتراضي")) + "</span></button></div>";
    var note = SBD.note("<b>" + esc(t("ما يُطبَّق فعلاً:")) + "</b> " + esc(t("قنوات البريد وواتساب وقوالب المنصة وسجل الإرسال حقيقية. أما سيناريوهات الأتمتة والحدود وساعات الهدوء فتُسجَّل الآن ولم تُفرض بعد على الإرسال.")) + " " + esc(t("مفاتيح ربط واتساب والبريد ومزوّديها تُدار في صفحة الذكاء الاصطناعي والتكاملات؛ وإشعارات الطلبات التجارية الفعلية لا تُدار من هنا.")));
    return nav + '<div data-form="nt-cfg"><div class="cat2"><div class="cmain"><div id="nt-ch">' + chn + '</div><div id="nt-tpl">' + tpl + '</div><div id="nt-log">' + log + '</div></div><div class="cside">' + stc + '<div id="nt-auto">' + auto + '</div><div id="nt-gen">' + gen + "</div></div></div></div>" + save + '<div class="g2">' + (extra || "") + "</div>" + note;
  }
  function ntRead() {
    var root = document.querySelector("[data-form=nt-cfg]"); if (!root) return null; var g = SBD.vals(root), d = ntData(), bad = false;
    var n = function (v, lo, hi) { v = Number(String(v).trim()); if (!isFinite(v) || v < lo || v > hi || v !== Math.round(v) || String(v).trim() === "") { bad = true; return 0; } return v; };
    d.inapp = !!g.c_inapp; NTA.forEach(function (x) { d.auto[x[0]] = !!g["a_" + x[0]]; });
    d.expiry_days = n(g.expiry_days, 1, 60); d.policy = { per_day: n(g.g_per, 1, 100), retries: n(g.g_retry, 0, 10), quiet: !!g.g_quiet, from: g.g_from, to: g.g_to };
    if (!TIME_RE.test(d.policy.from) || !TIME_RE.test(d.policy.to)) bad = true;
    return bad ? null : { cfg: d, email: !!g.c_email, whatsapp: !!g.c_whatsapp };
  }
  A["nt-grp"] = function (v, el) {
    document.querySelectorAll(".nttg button").forEach(function (b) { var on = b === el; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    document.querySelectorAll(".ntp").forEach(function (p) { p.hidden = p.dataset.grp !== v; });
  };
  A["nt-save"] = async function () {
    var r = ntRead(); if (!r) return SBD.toast(SBD.t("قيمة غير صالحة"), "", true);
    if (!r.email && !r.whatsapp) return SBD.toast(SBD.t("فعّل البريد أو واتساب على الأقل"), "", true);
    var ch = []; if (r.email) ch.push("email"); if (r.whatsapp) ch.push("whatsapp");
    await SBD.putSetting("notify", Object.assign({}, SBD.S.set.notify || {}, { channels: ch, country: ntChans().country }));
    await SBD.putSetting("notice_cfg", r.cfg); SBD.draw(); SBD.toast(SBD.T("حُفظت إعدادات الإشعارات"));
  };
  A["nt-reset"] = async function () {
    var ok = await SBD.confirmBox(SBD.t("ستعود الأتمتة والحدود وساعات الهدوء إلى الافتراضي؛ قنوات الإرسال وقوالبك لا تتغيّر."), { danger: true, ok: SBD.t("استعادة") }); if (!ok) return;
    await SBD.putSetting("notice_cfg", ntDefault()); SBD.draw(); SBD.toast(SBD.T("استُعيدت الإعدادات الافتراضية"));
  };
  A["nt-test"] = async function () {
    var to = SBD.me(); if (!to) return SBD.toast(SBD.t("تعذّر تحديد بريدك"), "", true);
    var ok = await SBD.confirmBox(SBD.t("ستُضاف رسالة اختبار إلى صندوق الإرسال موجّهة إلى بريدك؛ لا تُرسَل إلا عند «إرسال المعلّق الآن»."), { ok: SBD.t("إضافة") }); if (!ok) return;
    await SBD.db.ins("saas_outbox", [{ kind: "test", channel: "email", to_addr: to, subject: "SABYOR — " + SBD.t("اختبار الإشعارات"), body: SBD.t("هذه رسالة اختبار من لوحة المدير."), dedupe: "test-" + Date.now(), status: "pending" }]);
    await SBD.loadRel(["outbox"]); SBD.draw(); SBD.toast(SBD.T("أُضيفت رسالة اختبار إلى الصندوق"));
  };
  A["nt-cfg"] = function (v) {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, m = SBD.S.set.mail || {}, c = ntChans();
    var body = v === "email" ? f(t("اسم المرسل"), "from_name", m.from_name || "", "text") + f(t("بريد المرسل"), "from_email", m.from_email || "", "email", { ltr: 1 }) : f(t("رمز الدولة للأرقام المحلية"), "country", c.country, "text", { ltr: 1 });
    SBD.modal("<h3>" + esc(v === "email" ? t("إعداد البريد الإلكتروني") : t("إعداد واتساب")) + '</h3><p class="mut sm">' + esc(t("كلمات المرور والمفاتيح لا تُدخل هنا أبداً.")) + "</p>" + body + '<div class="act"><button class="btn" type="button" data-a="nt-cfg-save" data-v="' + esc(v) + '">' + esc(t("حفظ")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["nt-cfg-save"] = async function (v) {
    var g = SBD.vals(document.getElementById("mbox"));
    if (v === "email") {
      if (g.from_name.length > 80) return SBD.toast(SBD.t("النص حتى {n} حرفاً", { n: 80 }), "", true);
      if (g.from_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.from_email)) return SBD.toast(SBD.t("بريد غير صالح"), "", true);
      await SBD.putSetting("mail", Object.assign({}, SBD.S.set.mail || {}, { from_name: g.from_name, from_email: g.from_email }));
    } else {
      if (!/^\d{1,4}$/.test(g.country)) return SBD.toast(SBD.t("رمز دولة غير صالح"), "", true);
      await SBD.putSetting("notify", Object.assign({}, SBD.S.set.notify || {}, { country: g.country }));
    }
    SBD.closeModal(); SBD.draw(); SBD.toast(SBD.T("حُفظت الإعدادات"));
  };
  A["nt-tpl"] = function (v) {
    var t = SBD.t, esc = SBD.esc, f = SBD.field, nm = TPL[v] || null; if (!nm) NTG.slice(1).forEach(function (g) { NTX[g[0]].forEach(function (x) { if (x[0] === v) nm = x[1]; }); }); if (!nm) return;
    var q = (SBD.S.set.templates || {})[v] || {};
    SBD.modal("<h3>" + esc(t(nm)) + '</h3><p class="mut sm">' + esc(t("المتغيّرات المتاحة: {site} {name} {url} {days} {date} {reason} {plan}")) + "</p>" + f(t("الموضوع"), "subject", q.subject || "", "text") + f(t("نص الرسالة"), "body", q.body || "", "textarea") + '<div class="act"><button class="btn" type="button" data-a="nt-tpl-save" data-v="' + esc(v) + '">' + esc(t("حفظ القالب")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["nt-tpl-save"] = async function (v) {
    var g = SBD.vals(document.getElementById("mbox")); if (!g.body) return SBD.toast(SBD.t("نص الرسالة مطلوب"), "", true);
    if (g.subject.length > 200 || g.body.length > 4000) return SBD.toast(SBD.t("النص أطول من المسموح"), "", true);
    var tpl = Object.assign({}, SBD.S.set.templates || {}); tpl[v] = { subject: g.subject, body: g.body, at: new Date().toISOString() };
    await SBD.putSetting("templates", tpl); SBD.closeModal(); SBD.draw(); SBD.toast(SBD.t("حُفظ القالب"));
  };
  /* ───── 08) الأمان والصلاحيات (المستخدمون والسجل حقيقيان؛ المصفوفة والسياسات والحماية إعدادات مسجّلة لم تُفرض بعد) ───── */
  var SCR = [["platform", SBD.T("مدير المنصة"), SBD.T("صلاحيات كاملة"), "crown"], ["ops", SBD.T("مدير العمليات"), SBD.T("التشغيل والمستخدمون"), "cog"], ["services", SBD.T("مدير الخدمات"), SBD.T("الكتالوج والتنفيذ"), "box"], ["team", SBD.T("فريق التنفيذ"), SBD.T("تنفيذ الطلبات"), "users"], ["support", SBD.T("الدعم الفني"), SBD.T("المستخدمون والدعم"), "bell"], ["viewer", SBD.T("مراقب (قراءة فقط)"), SBD.T("اطلاع بلا تعديل"), "eye"]];
  var SCP = [["settings", SBD.T("إدارة الإعدادات"), "cog"], ["plans", SBD.T("إدارة الباقات والحصص"), "layers"], ["catalog", SBD.T("إدارة كتالوج الخدمات"), "grid"], ["fulfil", SBD.T("تنفيذ الطلبات"), "clip"], ["users", SBD.T("إدارة المستخدمين"), "team"], ["reports", SBD.T("التقارير والإحصائيات"), "chart"], ["security", SBD.T("السجلات والأمان"), "shield"]];
  var SCM = { settings: ["platform"], plans: ["platform", "ops"], catalog: ["platform", "ops", "services"], fulfil: ["platform", "ops", "services", "team"], users: ["platform", "ops", "support"], reports: ["platform", "ops", "services", "viewer"], security: ["platform", "ops", "viewer"] };
  var SCQ = [["twofa", SBD.T("المصادقة الثنائية (2FA)"), SBD.T("تطلب رمزاً ثانياً عند دخول المديرين.")], ["ip", SBD.T("تقييد IP لمحاولة الدخول"), SBD.T("حصر الدخول بعناوين IP معروفة.")], ["lock", SBD.T("قفل الحساب بعد محاولات فاشلة"), SBD.T("يُقفل الحساب مؤقتاً بعد تكرار الفشل.")], ["strong", SBD.T("إجبار كلمة مرور قوية"), SBD.T("حدّ أدنى للطول والتنوّع.")]];
  var SCD = [["waf", SBD.T("جدار حماية التطبيق (WAF)")], ["brute", SBD.T("الحماية من هجمات القوة الغاشمة")], ["monitor", SBD.T("مراقبة الأنشطة المشبوهة")], ["rate", SBD.T("حماية واجهات API (Rate Limit)")]];
  var SCS = [15, 30, 60, 120], SCK = [30, 60, 90, 180], SCOP = { INSERT: SBD.T("إضافة"), UPDATE: SBD.T("تعديل"), DELETE: SBD.T("حذف") }, SCRC = { owner: "platform", admin: "ops", support: "support" };
  function scDefault() {
    var m = {}; SCR.forEach(function (r) { m[r[0]] = {}; SCP.forEach(function (q) { m[r[0]][q[0]] = SCM[q[0]].indexOf(r[0]) >= 0; }); });
    return { matrix: m, pol: { twofa: true, ip: true, lock: true, strong: true, session: 30, rotation: 90 }, prot: { waf: false, brute: false, monitor: false, rate: false } };
  }
  function scData() {
    var d = scDefault(), r = SBD.S.set.sec_cfg; if (!r || typeof r !== "object") return d;
    SCR.forEach(function (x) { SCP.forEach(function (q) { var v = ((r.matrix || {})[x[0]] || {})[q[0]]; if (typeof v === "boolean") d.matrix[x[0]][q[0]] = v; }); });
    SCP.forEach(function (q) { d.matrix.platform[q[0]] = true; });
    var p = r.pol || {}; SCQ.forEach(function (x) { if (typeof p[x[0]] === "boolean") d.pol[x[0]] = p[x[0]]; });
    d.pol.session = SCS.indexOf(+p.session) >= 0 ? +p.session : 30; d.pol.rotation = SCK.indexOf(+p.rotation) >= 0 ? +p.rotation : 90;
    SCD.forEach(function (x) { if (typeof (r.prot || {})[x[0]] === "boolean") d.prot[x[0]] = r.prot[x[0]]; });
    return d;
  }
  function scLevel(d) {
    var n = 0; SCQ.forEach(function (x) { if (d.pol[x[0]]) n++; }); SCD.forEach(function (x) { if (d.prot[x[0]]) n++; });
    return n >= 7 ? ["high", SBD.T("مرتفع"), "delivered"] : n >= 4 ? ["mid", SBD.T("متوسط"), "doing"] : ["low", SBD.T("منخفض"), "cancelled"];
  }
  function scCount(d, id) { var n = 0; SCP.forEach(function (q) { if (d.matrix[id][q[0]]) n++; }); return n; }
  function scMatrix(d) {
    var t = SBD.t, esc = SBD.esc, hd = '<div class="scr sch"><div class="scl">' + esc(t("الصلاحية")) + "</div>" + SCR.map(function (r) { return '<div class="scp rc-' + r[0] + '" data-r="' + r[0] + '">' + esc(t(r[1])) + "</div>"; }).join("") + "</div>";
    var body = SCP.map(function (q) {
      return '<div class="scr"><div class="scl">' + SBD.icon(q[2]) + "<span>" + esc(t(q[1])) + "</span></div>" + SCR.map(function (r) {
        var on = d.matrix[r[0]][q[0]], lock = r[0] === "platform";
        return '<div class="scc" data-r="' + r[0] + '"><label class="chk' + (lock ? " lk" : "") + '"><input type="checkbox" data-f="m_' + r[0] + "_" + q[0] + '"' + (on ? " checked" : "") + (lock ? " disabled" : "") + ' aria-label="' + esc(t(r[1]) + " — " + t(q[1])) + '"><i aria-hidden="true"></i></label></div>';
      }).join("") + "</div>";
    }).join("");
    return '<div class="scw"><div class="scm" role="group">' + hd + body + "</div></div>";
  }
  function scRoleList(d) {
    var t = SBD.t, esc = SBD.esc;
    return '<div class="scrl">' + SCR.map(function (r, i) { return '<button type="button" class="scrb rc-' + r[0] + (i === 0 ? " on" : "") + '" data-a="sc-role" data-v="' + r[0] + '" aria-pressed="' + (i === 0) + '">' + SBD.icon(r[3]) + '<span class="scn"><b>' + esc(t(r[1])) + "</b><small>" + esc(r[0] === "platform" ? t(r[2]) : t("{n} صلاحيات", { n: SBD.num(scCount(d, r[0])) })) + "</small></span></button>"; }).join("") + "</div>";
  }
  function scUsers(rows) {
    var t = SBD.t, esc = SBD.esc;
    if (!rows) return SBD.note("<b>" + esc(t("إدارة المديرين من اللوحة غير مفعّلة:")) + "</b> " + esc(t("تتطلب الدوال saas_admin_* من ملف admin-console.sql، ولم يُطبَّق على قاعدة البيانات هذه. المديرون يُدارون حالياً من SQL مباشرة.")));
    var me = (SBD.session() || {}).email || "";
    var li = rows.map(function (a) {
      var nm = a.name || a.email, rc = SCRC[a.role] || "ops";
      var mn = '<details class="mn"><summary class="ib" aria-label="' + esc(t("المزيد")) + '">' + SBD.icon("dots") + '</summary><div class="mnl"><button type="button" data-a="adm-edit" data-v="' + esc(a.email) + '">' + esc(t("تعديل")) + "</button>" + (a.email === me ? "" : '<button type="button" data-a="adm-del" data-v="' + esc(a.email) + '">' + esc(t("إزالة")) + "</button>") + "</div></details>";
      return '<li class="scu"><span class="scav rc-' + rc + '" aria-hidden="true">' + esc(String(nm).slice(0, 1).toUpperCase()) + '</span><div class="scun"><b>' + esc(nm) + "</b>" + (a.name ? "<small><bdi dir=\"ltr\">" + esc(a.email) + "</bdi></small>" : "") + '</div><span class="scp rc-' + rc + '">' + esc(SBD.lbl(ROLES, a.role)) + "</span>" + mn + "</li>";
    }).join("");
    return rows.length ? '<ul class="scul">' + li + "</ul>" : '<div class="cd empty">' + esc(t("لا مديرين")) + "</div>";
  }
  function scLog() {
    var t = SBD.t, esc = SBD.esc;
    if (!SBD.S.tn.audit) return SBD.note("<b>" + esc(t("سجل التدقيق غير مفعّل:")) + "</b> " + esc(t("يتطلب تطبيق admin-console.sql على قاعدة البيانات بموافقة صريحة. لا تُسجَّل تعديلات المدير قبل ذلك.")));
    var rows = (SBD.rel.audit || []).slice(0, 5).map(function (a) { return "<tr><td>" + esc(SBD.fmt(a.at)) + "</td><td>" + esc(a.actor) + "</td><td>" + esc((SCOP[a.op] ? t(SCOP[a.op]) : a.op) + " · " + a.tbl) + '</td><td><span class="fst st-delivered">' + esc(t("ناجح")) + "</span></td></tr>"; });
    return SBD.table([t("الوقت"), t("المستخدم"), t("النشاط"), t("الحالة")], rows, t("لا عمليات مسجّلة")) + '<div class="act"><a class="btn g sm" href="#/security">' + SBD.icon("eye") + "<span>" + esc(t("عرض السجل الكامل")) + "</span></a></div>";
  }
  function cSecurity(admins, extra) {
    var t = SBD.t, esc = SBD.esc, tg = SBD.tog, d = scData(), lv = scLevel(d), rows = SBD.team && SBD.team.ok ? SBD.team.rows : (admins && admins.length != null ? admins : null);
    var roles = {}; (rows || []).forEach(function (a) { roles[a.role] = 1; });
    var st = function (ic, v, l, sub) { return '<div class="cst"><span class="sic">' + SBD.icon(ic) + "</span><div><small>" + esc(t(l)) + "</small><b>" + v + "</b>" + (sub ? "<small>" + esc(t(sub)) + "</small>" : "") + "</div></div>"; };
    var stats = '<div class="cstats f5" id="sc-top">' + st("team", rows ? SBD.num(rows.length) : "—", SBD.T("إجمالي المستخدمين")) + st("layers", rows ? SBD.num(Object.keys(roles).length) : "—", SBD.T("الأدوار النشطة")) + st("pulse", "—", SBD.T("جلسات نشطة الآن"), SBD.T("لا تُتتبَّع بعد")) + st("warn", "—", SBD.T("محاولات دخول مرفوضة"), SBD.T("لدى نظام المصادقة")) + st("shield", '<span class="fst st-' + lv[2] + '">' + esc(t(lv[1])) + "</span>", SBD.T("مستوى الأمان المسجَّل")) + "</div>";
    var tabs = [["sc-top", SBD.T("نظرة عامة"), "grid"], ["sc-users", SBD.T("المستخدمون"), "team"], ["sc-roles", SBD.T("الأدوار والصلاحيات"), "layers"], ["sc-pol", SBD.T("سياسات الأمان"), "shield"], ["sc-log", SBD.T("سجل النشاط"), "chart"]];
    var nav = '<nav class="tabs aitabs" aria-label="' + esc(t("أقسام الصفحة")) + '">' + tabs.map(function (x, i) { return '<button type="button" class="' + (i === 0 ? "on" : "") + '" data-a="ai-go" data-v="' + x[0] + '">' + SBD.icon(x[2]) + "<span>" + esc(t(x[1])) + "</span></button>"; }).join("") + "</nav>";
    var roleCard = SBD.card(t("الأدوار والصلاحيات"), "layers", '<div class="scbx">' + scRoleList(d) + scMatrix(d) + '</div><p class="mut sm">' + esc(t("المصفوفة تعريف مسجَّل؛ الأدوار المطبَّقة فعلاً في قاعدة البيانات ثلاثة: مالك ومدير ودعم.")) + "</p>", { cls: "aic" });
    var sel = function (nm, lab, vals, cur, unit) { return SBD.field(t(lab), nm, cur, "select", { options: vals.map(function (v) { return [v, t(unit, { n: SBD.num(v) })]; }) }); };
    var pol = SBD.card(t("سياسات الأمان"), "cog", SCQ.map(function (x) { return tg(t(x[1]), "p_" + x[0], d.pol[x[0]], t(x[2])); }).join("") + sel("p_session", SBD.T("انتهاء جلسة عدم النشاط"), SCS, d.pol.session, SBD.T("{n} دقيقة")) + sel("p_rotation", SBD.T("تغيير كلمة المرور دورياً"), SCK, d.pol.rotation, SBD.T("{n} يوم")), { cls: "fcard" });
    var prot = SBD.card(t("حماية المنصة"), "shield", SCD.map(function (x) { return '<div class="scd"><span class="scok' + (d.prot[x[0]] ? " on" : "") + '" aria-hidden="true">' + SBD.icon("check") + "</span><b>" + esc(t(x[1])) + '</b><label class="tgl inl"><input type="checkbox" data-f="r_' + x[0] + '"' + (d.prot[x[0]] ? " checked" : "") + ' aria-label="' + esc(t(x[1])) + '"><i class="sw" aria-hidden="true"></i></label></div>'; }).join("") + '<p class="mut sm">' + esc(t("تُطبَّق الحماية على مستوى الشبكة والخادم؛ هنا تسجّل حالتها فقط.")) + "</p>", { cls: "fcard" });
    var users = SBD.card(t("إدارة المستخدمين"), "team", scUsers(rows), { cls: "aic", badge: rows ? '<button class="btn sm" type="button" data-a="adm-new">' + SBD.icon("plus") + "<span>" + esc(t("إضافة مستخدم")) + "</span></button>" : "" });
    var log = SBD.card(t("سجل النشاط والأمن"), "chart", scLog() + '<p class="mut sm">' + esc(t("يعرض العمليات الناجحة على جداول المنصة؛ محاولات الدخول المرفوضة يحتفظ بها نظام المصادقة ولا تُعرض هنا بعد.")) + "</p>", { cls: "aic" });
    var save = '<div class="fsave"><button class="btn" type="button" data-a="sc-save">' + SBD.icon("check") + "<span>" + esc(t("حفظ التغييرات")) + '</span></button><button class="btn g" type="button" data-a="sc-reset">' + SBD.icon("refresh") + "<span>" + esc(t("استعادة الافتراضي")) + "</span></button></div>";
    var note = SBD.note("<b>" + esc(t("ما يُطبَّق فعلاً:")) + "</b> " + esc(t("المستخدمون وأدوارهم وإضافتهم وإزالتهم وسجل النشاط حقيقية. أما مصفوفة الصلاحيات وسياسات الأمان وحالة الحماية فتُسجَّل الآن ولم تُفرض بعد؛ الجلسات وكلمات المرور يديرها نظام المصادقة، ولا يدخل اللوحة إلا حساب مدير مسجَّل.")));
    return nav + stats + '<div data-form="sc-cfg"><div class="scg"><div class="scga" id="sc-roles">' + roleCard + '</div><div class="scgb" id="sc-pol">' + pol + '</div><div class="scgc" id="sc-users">' + users + '</div><div class="scgd" id="sc-log">' + log + '</div><div class="scge">' + prot + "</div></div></div>" + save + '<div class="g2">' + (extra || "") + "</div>" + note;
  }
  function scRead() {
    var root = document.querySelector("[data-form=sc-cfg]"); if (!root) return null; var g = SBD.vals(root), d = scDefault();
    SCR.forEach(function (r) { SCP.forEach(function (q) { d.matrix[r[0]][q[0]] = r[0] === "platform" ? true : !!g["m_" + r[0] + "_" + q[0]]; }); });
    SCQ.forEach(function (x) { d.pol[x[0]] = !!g["p_" + x[0]]; }); SCD.forEach(function (x) { d.prot[x[0]] = !!g["r_" + x[0]]; });
    var se = +g.p_session, ro = +g.p_rotation; if (SCS.indexOf(se) < 0 || SCK.indexOf(ro) < 0) return null;
    d.pol.session = se; d.pol.rotation = ro; return d;
  }
  A["sc-role"] = function (v, el) {
    document.querySelectorAll(".scrb").forEach(function (b) { var on = b === el; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    document.querySelectorAll(".scm [data-r]").forEach(function (c) { c.classList.toggle("hl", c.dataset.r === v); });
  };
  A["sc-save"] = async function () { var d = scRead(); if (!d) return SBD.toast(SBD.t("قيمة غير صالحة"), "", true); await SBD.putSetting("sec_cfg", d); SBD.draw(); SBD.toast(SBD.T("حُفظت إعدادات الأمان")); };
  A["sc-reset"] = async function () {
    var ok = await SBD.confirmBox(SBD.t("ستعود مصفوفة الصلاحيات وسياسات الأمان وحالة الحماية إلى الافتراضي؛ المستخدمون لا يتغيّرون."), { danger: true, ok: SBD.t("استعادة") }); if (!ok) return;
    await SBD.putSetting("sec_cfg", scDefault()); SBD.draw(); SBD.toast(SBD.T("استُعيدت الإعدادات الافتراضية"));
  };
  A.tip = function (_v, el) { var rw = el.closest(".rw"), p = rw && rw.nextElementSibling; if (!p || !p.classList.contains("tip")) return; p.hidden = !p.hidden; el.setAttribute("aria-expanded", p.hidden ? "false" : "true"); };
  A["com-save"] = async function (_v, el) {
    var S = SBD.S, t = SBD.t, g = SBD.vals(el.closest("[data-form]")), bad = function (m) { return SBD.toast(t(m), "", true); }, v = {};
    var inSet = function (x, list) { return list.some(function (o) { return String(o[0] != null ? o[0] : o) === String(x); }); };
    if (!inSet(g.stock_unit, UNITS) || !inSet(g.ship_method, SHM) || !inSet(g.ship_calc, SHC) || !inSet(g.max_images, IMGS)) return bad(SBD.T("قيمة غير صالحة"));
    var nn = function (x, lo, hi) { var n = parseFloat(String(x).replace(",", ".")); return isFinite(n) && n >= lo && n <= hi ? n : null; };
    var mo = nn(g.min_order, 0, 10000000), mc = nn(g.max_cart_items, 1, 500), tx = nn(g.tax_rate, 0, 100), sf = nn(g.service_fee, 0, 100), rh = nn(g.reserve_hours, 1, 720), uh = nn(g.unconfirmed_hours, 1, 720);
    if (mo == null) return bad(SBD.T("الحد الأدنى لقيمة الطلب غير صالح"));
    if (mc == null || mc !== Math.round(mc)) return bad(SBD.T("الحد الأقصى لعدد المنتجات بين 1 و500"));
    if (tx == null || sf == null) return bad(SBD.T("النسبة بين 0 و100"));
    if (rh == null || uh == null) return bad(SBD.T("قيمة غير صالحة"));
    if (!/^[A-Za-z0-9-]{0,8}$/.test(g.order_prefix || "")) return bad(SBD.T("بادئة الطلب: أحرف لاتينية وأرقام وشرطة حتى 8"));
    if (!g.pay_cod && !g.pay_online && !g.pay_bank) return bad(SBD.T("فعّل طريقة دفع واحدة على الأقل"));
    ["allow_oos", "show_stock", "reserve_stock", "guest_checkout", "auto_confirm", "pay_cod", "pay_online", "pay_bank", "ship_enabled", "show_eta", "tax_enabled"].forEach(function (k) { v[k] = !!g[k]; });
    Object.assign(v, { stock_unit: g.stock_unit, ship_method: g.ship_method, ship_calc: g.ship_calc, max_images: +g.max_images, min_order: Math.round(mo * 100) / 100, max_cart_items: mc, tax_rate: Math.round(tx * 100) / 100, service_fee: Math.round(sf * 100) / 100, reserve_hours: rh, unconfirmed_hours: uh, order_prefix: g.order_prefix });
    await putIf("commerce", Object.assign({}, S.set.commerce || {}, v)); SBD.draw(); SBD.toast(t("حُفظت قواعد التجارة"));
  };
  A["com-reset"] = async function () {
    var t = SBD.t, ok = await SBD.confirmBox(t("ستُستعاد القيم الافتراضية لقواعد التجارة في هذه الصفحة."), { danger: true, ok: t("استعادة") }); if (!ok) return;
    await putIf("commerce", Object.assign({}, SBD.S.set.commerce || {}, CM)); SBD.draw(); SBD.toast(t("استُعيدت القيم الافتراضية"));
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
