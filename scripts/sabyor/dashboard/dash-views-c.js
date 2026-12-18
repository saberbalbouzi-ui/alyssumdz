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
    ["general", "01", "globe", SBD.T("إعدادات المنصة العامة"), SBD.T("هوية المنصة، اللغات، العملة، المنطقة الزمنية، النطاقات.")],
    ["ecommerce", "02", "cart", SBD.T("قواعد التجارة الإلكترونية"), SBD.T("إعدادات الطلبات، المخزون، السلة، الدفع والشحن الافتراضية.")],
    ["plans", "03", "layers", SBD.T("الباقات والحصص"), SBD.T("تعريف الباقات، الأسعار، حدود الاستخدام، والاشتراكات.")],
    ["catalog", "04", "grid", SBD.T("كتالوج خدمات SABYOR"), SBD.T("إدارة الخدمات، التصنيفات، الأسعار، ونماذج طلب الخدمات.")],
    ["fulfilment", "05", "clip", SBD.T("تنفيذ الخدمات"), SBD.T("مراحل التنفيذ، توزيع المهام، التسليم والمراجعة.")],
    ["ai", "06", "chip", SBD.T("الذكاء الاصطناعي والتكاملات"), SBD.T("إعداد مزودي الذكاء الاصطناعي، مفاتيح API، حدود الاستخدام والتكلفة.")],
    ["notices", "07", "bell", SBD.T("الإشعارات والتواصل"), SBD.T("قنوات الإشعار، قوالب الرسائل، وسياسات الإرسال.")],
    ["security", "08", "shield", SBD.T("الأمان والصلاحيات"), SBD.T("سياسات الدخول، الأدوار، الصلاحيات، الجلسات وسجل التدقيق.")]
  ];
  /* روابط قديمة (تبويبات سابقة) تُحوَّل إلى الأقسام الجديدة */
  var OLD = { limits: "general", lifecycle: "plans", notifications: "notices" };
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
  V.settings = {
    title: SBD.T("إعدادات المنصة"),
    load: async function () {
      await SBD.loadCore(); var d = SBD.db, x = SBD.setx = { st: {}, s2: {}, admins: null };
      await Promise.all([d.rpc("saas_stats", { p_days: 30 }).then(function (r) { x.st = r || {}; }).catch(function () { /* اختياري */ }), d.rpc("saas_stats2").then(function (r) { x.s2 = r || {}; }).catch(function () { /* اختياري */ }),
        d.rpc("saas_admin_list").then(function (r) { x.admins = r; }).catch(function () { /* اختياري */ }), SBD.loadRel(["audit"]).catch(function () { /* اختياري */ })]);
    },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, f = SBD.field, x = SBD.setx || { st: {}, s2: {}, admins: null }, sec = OLD[cur.a] || cur.a || "";
      var tn = S.set.tenancy || {}, lc = S.set.lifecycle || {}, pl = S.set.platform || {}, df = S.set.defaults || {}, ops = S.set.ops || {}, mail = S.set.mail || {};
      var save = function (k) { return '<div class="act"><button class="btn" type="button" data-a="set-save" data-v="' + k + '">' + SBD.icon("save") + "<span>" + esc(t("حفظ")) + '</span></button><button class="btn g" type="button" data-a="set-reset" data-v="' + k + '">' + esc(t("استعادة القيم الافتراضية")) + "</button></div>"; };
      var link = function (href, label) { return '<a class="btn g sm" href="' + href + '">' + esc(t(label)) + "</a>"; };
      var rows3 = function (items) { return '<div class="tw"><table class="mx"><thead><tr><th>' + esc(t("البند")) + "</th><th>" + esc(t("الفئة")) + "</th><th>" + esc(t("أين يُدار")) + "</th></tr></thead><tbody>" + items.map(function (r) { return "<tr><td class=\"b\">" + esc(t(r[0])) + "</td><td>" + kc(r[1]) + "</td><td>" + (r[3] ? '<a href="' + r[3] + '">' + esc(t(r[2])) + "</a>" : esc(t(r[2]))) + "</td></tr>"; }).join("") + "</tbody></table></div>"; };
      /* ── بطاقات مشتركة ── */
      var cIdentity = function () { return SBD.card(t("هوية المنصة"), "home", '<div class="fg">' + f(t("اسم المنصة"), "name", pl.name || "Sabyor", "text") + f(t("البريد الرسمي للتواصل"), "contact_email", pl.contact_email || "", "email", { ltr: 1 }) + f(t("رقم واتساب الدعم"), "whatsapp", pl.whatsapp || "", "text", { ltr: 1 }) + "</div>" + save("platform"), { form: "platform", badge: kc("enf") + SBD.badge("cfg") }); };
      var cOps = function () { return SBD.card(t("التشغيل"), "cog", SBD.tog(t("وضع الصيانة"), "maintenance", !!ops.maintenance, t("يُسجَّل فقط؛ الموقع العام لا يقرؤه بعد")) + '<div class="fg">' + f(t("رسالة الصيانة"), "maintenance_msg", ops.maintenance_msg || "", "text") + "</div>" + save("ops"), { form: "ops", badge: kc("enf") + SBD.badge("cfg") }); };
      var cDomain = function () { return SBD.card(t("النطاق والعناوين"), "globe", '<div class="fg">' + f(t("نطاق المنصة"), "platform_domain", tn.platform_domain || "sabyor.com", "text", { ltr: 1 }) + f(t("سقف تغيير العنوان"), "rename_cap", tn.rename_cap == null ? 3 : tn.rename_cap, "number", { min: 0 }) + f(t("نافذة السقف (يوم)"), "rename_window_days", tn.rename_window_days == null ? 30 : tn.rename_window_days, "number", { min: 1 }) + f(t("مدة تحويل 301 للعنوان القديم (يوم)"), "redirect_days", tn.redirect_days == null ? 90 : tn.redirect_days, "number", { min: 1 }) + "</div>" + save("tenancy"), { form: "tenancy", badge: kc("enf") + SBD.badge("live") }); };
      var cDefaults = function () { return SBD.card(t("افتراضيات الحساب الجديد"), "users", '<div class="fg">' + f(t("الباقة الافتراضية"), "plan", df.plan || "free", "select", { options: SBD.planOpts() }) + f(t("اللغة الافتراضية"), "lang", df.lang || "ar", "select", { options: [["ar", "العربية"], ["fr", "Français"], ["en", "English"]] }) + f(t("العملة"), "currency", df.currency || "DZD", "text", { ltr: 1 }) + "</div>" + save("defaults"), { form: "defaults", badge: kc("def") + SBD.badge("cfg") }); };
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
      var o = SBD.head('<span class="shn">' + meta[1] + "</span> " + esc(t(meta[3])), esc(t(meta[4])), "", ["#/settings", t("مركز الإعدادات")]) + legend();
      var st = x.st || {}, tk = st.tickets || {}, s2 = x.s2 || {};
      if (sec === "general") return o + '<div class="g2">' + cIdentity() + cOps() + "</div><div class=\"g2\">" + cDomain() + cDefaults() + "</div>" + SBD.note(esc(t("اللغات المدعومة: العربية والفرنسية والإنجليزية. المنطقة الزمنية غير مخزَّنة؛ تُعرض الأوقات بتوقيت المتصفح.")) + ' <a href="#/settings/advanced">' + esc(t("متقدّم: المفاتيح الخام")) + "</a>") + SBD.note(esc(t("النسخ الاحتياطي والتخزين يُدارَان في مزوّد قاعدة البيانات، ولا أزرار لهما هنا لأنها لن تنفّذ شيئاً.")));
      if (sec === "ecommerce") return o + SBD.card(t("أين تُدار قواعد التجارة"), "cart", rows3([[SBD.T("المتاجر"), "enf", SBD.T("تُنشأ من بوابة التاجر وحدّها في الباقة"), "#/settings/plans"], [SBD.T("القوالب الافتراضية"), "def", SBD.T("يختارها التاجر عند الإنشاء ويعدّلها"), ""], [SBD.T("المنتجات"), "store", SBD.T("لوحة كل تاجر"), ""], [SBD.T("الطلبات"), "store", SBD.T("لوحة كل تاجر"), ""], [SBD.T("المخزون"), "store", SBD.T("لوحة كل تاجر"), ""], [SBD.T("السلة"), "store", SBD.T("لوحة كل تاجر"), ""], [SBD.T("الدفع"), "store", SBD.T("لوحة كل تاجر"), ""], [SBD.T("الشحن والتوصيل"), "def", SBD.T("افتراضيات تُنسخ لكل متجر ثم يخصّصها التاجر"), ""]])) + SBD.note("<b>" + esc(t("لا تتأثر المتاجر بهذه الصفحة:")) + "</b> " + esc(t("إعدادات المنتجات والطلبات والمخزون والسلة والدفع محفوظة داخل كل متجر، ولا يغيّرها أي تعديل في إعدادات المنصة العامة. لا قواعد تجارة مركزية مفروضة حالياً.")));
      if (sec === "plans") {
        var cnt = {}; S.si.forEach(function (s) { if (s.status !== "deleted") cnt[s.plan || "—"] = (cnt[s.plan || "—"] || 0) + 1; });
        var prow = S.pl.map(function (p) { return '<tr class="row" tabindex="0" data-go="#/subscriptions/plan/' + esc(p.plan) + '"><td class="b">' + esc(p.label || p.plan) + "</td><td>" + SBD.ltr(p.plan) + "</td><td>" + SBD.num(cnt[p.plan] || 0) + "</td></tr>"; });
        return o + SBD.card(t("الباقات المعرَّفة"), "layers", SBD.table([t("الباقة"), t("المعرّف"), t("المواقع")], prow, t("لا باقات")) + '<div class="act">' + link("#/subscriptions/plans", SBD.T("إدارة الباقات والحدود")) + link("#/subscriptions", "الاشتراكات") + "</div>", { badge: kc("enf") + SBD.badge("live") }) + '<div class="g2">' + cLife() + cRun() + "</div>";
      }
      if (sec === "catalog") {
        var on = S.si.filter(function (s) { return s.status !== "deleted" && s.services && s.services.order_confirm; }).length;
        return o + SBD.card(t("الخدمات المفعَّلة على المواقع"), "grid", rows3([["تأكيد الطلبات التلقائي", "svc", t("مفعّل على {n} موقع", { n: SBD.num(on) }), ""]]) + '<div class="act">' + link("#/sites", "المواقع") + "</div>", { badge: kc("svc") + SBD.badge("live") }) + SBD.note("<b>" + esc(t("غير مدعوم حالياً:")) + "</b> " + esc(t("لا جدول لكتالوج الخدمات ولا أسعارها ولا نماذج طلبها في قاعدة البيانات بعد؛ تُعرض خدمات SABYOR في الموقع العام، وتُفعَّل لكل موقع من بطاقته.")));
      }
      if (sec === "fulfilment") {
        var pills = [["new", "جديد"], ["open", "مفتوح"], ["waiting", SBD.T("بانتظار")], ["resolved", SBD.T("محلول")], ["rejected", "مرفوض"]].map(function (p) { return '<li><span>' + esc(t(p[1])) + "</span><b>" + SBD.num(tk[p[0]] || 0) + "</b></li>"; }).join("");
        return o + SBD.card(t("مراحل معالجة الطلبات"), "clip", '<ul class="kv">' + pills + '</ul><p class="mut">' + esc(t("كل طلب يمرّ بالمراحل: جديد، مفتوح، بانتظار الزبون، ثم محلول أو مرفوض. لكل طلب أولوية، وحقل إسناد لموظف، وزمن أول رد.")) + '</p><div class="act">' + link("#/notices", "الإشعارات والتواصل") + link("#/wallets/billing", "الفوترة والتذاكر") + link("#/team", "فريق العمل والصلاحيات") + "</div>", { badge: kc("svc") + SBD.badge("live") }) + SBD.note(esc(t("إسناد الطلبات يدوي من صفحة الطلب. لا توزيع آلي ولا قوالب مراجعة بعد.")));
      }
      if (sec === "ai") {
        var ai = s2.ai_30d || {}, tl = 0, il = 0; S.si.forEach(function (s) { if (s.status !== "deleted") { tl += +s.ai_text_left || 0; il += +s.ai_image_left || 0; } });
        return o + SBD.card(t("استهلاك الذكاء الاصطناعي"), "chip", '<ul class="kv"><li><span>' + esc(t("طلبات نصية آخر 30 يوماً")) + "</span><b>" + SBD.num(ai.text || 0) + "</b></li><li><span>" + esc(t("طلبات صور آخر 30 يوماً")) + "</span><b>" + SBD.num(ai.image || 0) + "</b></li><li><span>" + esc(t("الرصيد المتبقي (نصوص)")) + "</span><b>" + SBD.num(tl) + "</b></li><li><span>" + esc(t("الرصيد المتبقي (صور)")) + "</span><b>" + SBD.num(il) + '</b></li></ul><div class="act">' + link("#/wallets", "سجل الاستهلاك") + link("#/subscriptions/plans", SBD.T("حدود الباقات")) + "</div>", { badge: kc("svc") + SBD.badge("live") }) + SBD.note("<b>" + esc(t("المفاتيح والمزوّدون:")) + "</b> " + esc(t("لا تُخزَّن مفاتيح مزوّدي الذكاء الاصطناعي ولا تُعرض في اللوحة؛ تُضبط كأسرار على الخادم. يُشحن الرصيد ويُحدَّد نمط API لكل موقع من بطاقة التاجر.")));
      }
      if (sec === "notices") return o + '<div class="g2">' + cWarn() + cMail() + "</div>" + SBD.card(t("القوالب والقنوات ومتابعة الإرسال"), "bell", '<p class="mut">' + esc(t("قوالب الرسائل وقنوات الإشعار وصندوق الإرسال تُدار من صفحة الإشعارات والتواصل.")) + '</p><div class="act">' + link("#/notices", "الإشعارات والتواصل") + "</div>", { badge: kc("enf") + SBD.badge("live") });
      if (sec === "security") {
        var ad = x.admins && x.admins.length != null ? x.admins.length : null;
        return o + SBD.card(t("الأمان والصلاحيات"), "shield", '<ul class="kv"><li><span>' + esc(t("المديرون")) + "</span><b>" + (ad == null ? "—" : SBD.num(ad)) + "</b></li><li><span>" + esc(t("سجل التدقيق")) + "</span><b>" + esc(S.tn.audit ? t("مفعّل") : t("غير مفعّل")) + '</b></li></ul><div class="act">' + link("#/team", "فريق العمل والصلاحيات") + link("#/security", "الأمن وسجل التدقيق") + "</div>", { badge: kc("enf") + SBD.badge("live") }) + SBD.note("<b>" + esc(t("الجلسات وسياسات الدخول:")) + "</b> " + esc(t("يديرها نظام المصادقة وحده، ولا تُعرض في اللوحة بعد. لا يدخل اللوحة إلا حساب مدير مسجَّل.")));
      }
      return o;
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
