/* أقسام لوحة المدير (2): الاشتراكات والباقات، المحافظ والفوترة، إدارة API، الخدمات والإضافات. */
(function () {
  "use strict";
  var SBD = window.SBD = window.SBD || {}; SBD.V = SBD.V || {};
  var V = SBD.V, AC = null, $ = function (id) { return document.getElementById(id); };
  function acts() { return SBD.A; }
  var SVC = [["order_confirm", SBD.T("تأكيد الطلبات التلقائي")]];

  /* ───── الاشتراكات والباقات ───── */
  V.subscriptions = {
    title: SBD.T("الاشتراكات والباقات"),
    load: async function (cur) { await SBD.loadCore(); await SBD.loadRel(["audit"]); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, tab = cur.a === "plans" || cur.a === "history" ? cur.a : "";
      if (cur.a === "plan" && cur.b) return V.subscriptions.plan(cur.b);
      var h = SBD.head(esc(t("الاشتراكات والباقات")), esc(t("اشتراكات المواقع وتجديدها، وتعريف الباقات وحدودها.")), tab === "plans" ? '<button class="btn" type="button" data-a="plan-new">' + SBD.icon("plus") + "<span>" + esc(t("باقة جديدة")) + "</span></button>" : "") +
        SBD.tabs("subscriptions", [["", t("الاشتراكات"), "card"], ["plans", t("الباقات"), "layers"], ["history", t("سجل التغييرات"), "pulse"]], tab);
      if (tab === "plans") {
        var cols = [{ h: t("الباقة"), f: function (p) { return esc(p.label || p.plan) + " " + SBD.ltr(p.plan); }, c: function (p) { return p.plan; }, cls: "b" }, { h: t("السعر"), f: function (p) { return SBD.num(p.price); }, c: function (p) { return p.price; } },
          { h: t("حد المواقع"), f: function (p) { return p.max_sites == null ? t("غير محدود/اتفاق") : SBD.num(p.max_sites); }, c: function (p) { return p.max_sites; } },
          { h: t("مدة الاشتراك (يوم)"), f: function (p) { return SBD.num(p.period_days); }, c: function (p) { return p.period_days; } },
          { h: t("رصيد نصوص / صور"), f: function (p) { return SBD.num(p.text_credits) + " / " + SBD.num(p.image_credits); }, c: function (p) { return p.text_credits + "/" + p.image_credits; } },
          { h: t("المواقع"), f: function (p) { return SBD.num(S.si.filter(function (s) { return s.plan === p.plan && s.status !== "deleted"; }).length); }, c: function (p) { return p.plan; } },
          { h: t("الحالة"), f: function (p) { return SBD.pill(p.active ? t("نشطة") : t("معطّلة"), p.active ? "ok" : ""); }, c: function (p) { return p.active; } }];
        return h + SBD.list("plans", S.pl, { cols: cols, q: function (p) { return [p.plan, p.label].join(" "); }, go: function (p) { return "#/subscriptions/plan/" + p.plan; }, file: "plans", empty: t("لا باقات") }) +
          SBD.note(esc(t("حد المواقع يُفرض في الخادم عند إنشاء الموقع. بقية الحقول (الخدمات المتاحة، حدود التخزين والمنتجات) تعريفية وتُحفظ ولا تُفرض بعد.")));
      }
      if (tab === "history") return h + V.subscriptions.history();
      var rows = S.si.filter(function (s) { return s.status !== "deleted"; });
      var c2 = [{ h: t("التاجر"), f: function (s) { return esc(SBD.custName(s.customer_id)); }, c: function (s) { return SBD.custName(s.customer_id); }, cls: "b" }, { h: t("الموقع"), f: function (s) { return esc(s.name); }, c: function (s) { return s.name; } },
        { h: t("الباقة"), f: function (s) { return esc(SBD.planLabel(s.plan)); }, c: function (s) { return s.plan; } }, { h: t("البداية"), f: function (s) { return SBD.fday(s.activated_at || s.created_at); }, c: function (s) { return s.activated_at || s.created_at; } },
        { h: t("الانتهاء"), f: function (s) { return SBD.fday(s.sub_ends_at); }, c: function (s) { return s.sub_ends_at; } }, { h: t("التمديد حتى"), f: function (s) { return SBD.fday(s.extended_until); }, c: function (s) { return s.extended_until; } },
        { h: t("الحالة"), f: function (s) { return SBD.statusPill(SBD.ST_SITE, SBD.CL_SITE, s.status); }, c: function (s) { return s.status; } },
        { h: t("تجديد"), f: function (s) { return '<button class="btn g sm" type="button" data-a="renew" data-v="' + esc(s.id) + '|30">+30</button> <button class="btn g sm" type="button" data-a="renew" data-v="' + esc(s.id) + '|90">+90</button>'; }, c: function () { return ""; } }];
      return h + SBD.list("subs", rows, { cols: c2, q: function (s) { return [s.name, SBD.custName(s.customer_id)].join(" "); }, go: function (s) { return "#/sites/" + s.id; }, file: "subscriptions", ph: t("بحث بالتاجر أو الموقع…"), empty: t("لا اشتراكات"),
        filters: [{ k: "plan", label: t("كل الباقات"), opts: SBD.planOpts(), test: function (s, v) { return s.plan === v; } }, { k: "st", label: t("كل الحالات"), opts: SBD.opts(SBD.ST_SITE), test: function (s, v) { return s.status === v; } },
          { k: "soon", label: t("الانتهاء"), opts: [["7", t("خلال 7 أيام")], ["30", t("خلال 30 يوماً")]], test: function (s, v) { return s.sub_ends_at && new Date(s.sub_ends_at) < new Date(Date.now() + (+v) * 864e5); } }] });
    },
    plan: function (key) {
      var t = SBD.t, esc = SBD.esc, f = SBD.field, S = SBD.S, p = null; S.pl.forEach(function (x) { if (x.plan === key) p = x; });
      if (!p) return SBD.head(esc(t("باقة غير موجودة")), "", "", ["#/subscriptions/plans", t("الباقات")]);
      var feats = (S.set.plan_features || {})[p.plan] || {};
      var h = SBD.head(esc(p.label || p.plan) + " " + SBD.ltr(p.plan), esc(t("{n} موقع على هذه الباقة", { n: S.si.filter(function (s) { return s.plan === p.plan && s.status !== "deleted"; }).length })), '<button class="btn r" type="button" data-a="plan-del" data-v="' + esc(p.plan) + '">' + SBD.icon("trash") + "<span>" + esc(t("حذف الباقة")) + "</span></button>", ["#/subscriptions/plans", t("الباقات")]);
      h += '<div class="g2">' + SBD.card(t("التسعير والحدود"), "card", '<div class="fg">' + f(t("اسم العرض"), "label", p.label || "") + f(t("السعر"), "price", p.price == null ? "" : p.price, "number", { min: 0 }) + f(t("حد المواقع (فارغ = غير محدود/باتفاق)"), "max_sites", p.max_sites == null ? "" : p.max_sites, "number", { min: 0 }) +
        f(t("مدة الاشتراك (يوم)"), "period_days", p.period_days == null ? "" : p.period_days, "number", { min: 0 }) + f(t("أيام الخمول قبل الإغلاق"), "inactive_days", p.inactive_days == null ? "" : p.inactive_days, "number", { min: 0 }) + f(t("رصيد نصوص"), "text_credits", p.text_credits || 0, "number", { min: 0 }) + f(t("رصيد صور"), "image_credits", p.image_credits || 0, "number", { min: 0 }) + f(t("ملاحظة"), "note", p.note || "") + "</div>" + SBD.tog(t("الباقة نشطة"), "active", p.active), { form: "plan", badge: SBD.badge("live") }) +
        SBD.card(t("حدود تعريفية"), "layers", '<div class="fg">' + f(t("المنتجات (الحد)"), "products", feats.products == null ? "" : feats.products, "number", { min: 0 }) + f(t("الطلبات شهرياً (الحد)"), "orders", feats.orders == null ? "" : feats.orders, "number", { min: 0 }) + f(t("التخزين (ميغابايت)"), "storage", feats.storage == null ? "" : feats.storage, "number", { min: 0 }) + "</div>" + SBD.tog(t("API متاح"), "api", !!feats.api) + SBD.tog(t("نطاق مستقل مسموح"), "own_domain", !!feats.own_domain), { form: "feat", badge: SBD.badge("cfg") }) + "</div>";
      h += '<div class="act sticky"><button class="btn" type="button" data-a="plan-save" data-v="' + esc(p.plan) + '">' + SBD.icon("save") + "<span>" + esc(t("حفظ الباقة")) + "</span></button></div>";
      return h;
    },
    history: function () {
      var t = SBD.t, esc = SBD.esc;
      if (!SBD.S.tn.audit) return SBD.note("<b>" + esc(t("سجل التدقيق غير مفعّل:")) + "</b> " + esc(t("لا يمكن عرض تاريخ تغييرات الباقات والاشتراكات قبل تطبيق admin-console.sql بموافقة صريحة.")));
      var rows = SBD.rel.audit.filter(function (a) { return a.tbl === "saas_plans" || (a.tbl === "saas_sites" && a.diff && (a.diff.plan || a.diff.sub_ends_at || a.diff.extended_until)); });
      return SBD.table([t("الوقت"), t("المدير"), t("الجدول"), t("العملية"), t("التغيير")], rows.map(function (a) { return "<tr><td>" + esc(SBD.fmt(a.at)) + "</td><td>" + esc(a.actor) + "</td><td>" + esc(a.tbl) + "</td><td>" + esc(a.op) + "</td><td>" + SBD.ltr(JSON.stringify(a.diff).slice(0, 160)) + "</td></tr>"; }), t("لا تغييرات مسجّلة"));
    }
  };
  var A = SBD.A;
  A.renew = async function (v) {
    var p = v.split("|"), s = SBD.byId(SBD.S.si, p[0]), days = +p[1], base = s.sub_ends_at && new Date(s.sub_ends_at) > new Date() ? new Date(s.sub_ends_at) : new Date();
    var to = new Date(base.getTime() + days * 864e5);
    var ok = await SBD.confirmBox(SBD.t("سيُمدَّد اشتراك «{n}» {d} يوماً حتى {e}.", { n: s.name, d: days, e: SBD.fday(to) }), { ok: SBD.t("تمديد") }); if (!ok) return;
    await SBD.db.upd("saas_sites", "id", p[0], { sub_ends_at: to.toISOString() }); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("تم تمديد الاشتراك"));
  };
  A["plan-new"] = function () {
    var t = SBD.t, esc = SBD.esc;
    SBD.modal("<h3>" + esc(t("باقة جديدة")) + '</h3><div class="fg">' + SBD.field(t("المعرّف اللاتيني"), "plan", "", "text", { ltr: 1, ph: "growth" }) + SBD.field(t("اسم العرض"), "label", "") + SBD.field(t("السعر"), "price", "0", "number", { min: 0 }) + SBD.field(t("حد المواقع"), "max_sites", "", "number", { min: 0 }) + '</div><div class="act"><button class="btn" type="button" data-a="plan-create">' + esc(t("إنشاء")) + '</button><button class="btn g" type="button" data-a="close">' + esc(t("إلغاء")) + "</button></div>");
  };
  A["plan-create"] = async function () {
    var g = SBD.vals($("mbox")); if (!/^[a-z][a-z0-9_-]{1,30}$/.test(g.plan || "")) return SBD.toast(SBD.t("معرّف لاتيني من 2 إلى 31 حرفاً"), "", true); if (!g.label) return SBD.toast(SBD.t("اسم العرض مطلوب"), "", true);
    await SBD.db.ins("saas_plans", { plan: g.plan, label: g.label, price: SBD.nz(g.price) || 0, max_sites: SBD.nz(g.max_sites), note: "", active: true, sort: 50 }); SBD.closeModal(); await SBD.loadCore(); SBD.toast(SBD.t("أُنشئت الباقة")); location.hash = "#/subscriptions/plan/" + g.plan; SBD.draw();
  };
  A["plan-save"] = async function (key) {
    var v = $("view"), g = SBD.vals(v.querySelector('[data-form="plan"]')), ft = SBD.vals(v.querySelector('[data-form="feat"]'));
    if (!g.label) return SBD.toast(SBD.t("اسم العرض مطلوب"), "", true);
    await SBD.db.upd("saas_plans", "plan", key, { label: g.label, price: SBD.nz(g.price) || 0, max_sites: SBD.nz(g.max_sites), period_days: SBD.nz(g.period_days), inactive_days: SBD.nz(g.inactive_days), text_credits: SBD.nz(g.text_credits) || 0, image_credits: SBD.nz(g.image_credits) || 0, note: g.note || "", active: !!g.active });
    var pf = Object.assign({}, SBD.S.set.plan_features || {}); pf[key] = { products: SBD.nz(ft.products), orders: SBD.nz(ft.orders), storage: SBD.nz(ft.storage), api: !!ft.api, own_domain: !!ft.own_domain };
    await SBD.putSetting("plan_features", pf); await SBD.loadCore(); SBD.draw(); SBD.toast(SBD.t("حُفظت الباقة"));
  };
  A["plan-del"] = async function (key) {
    var n = SBD.S.si.filter(function (s) { return s.plan === key && s.status !== "deleted"; }).length;
    if (n) return SBD.toast(SBD.t("لا يمكن حذف باقة عليها {n} موقع. انقلها أولاً.", { n: n }), "", true);
    var ok = await SBD.confirmBox(SBD.t("سيُحذف تعريف الباقة «{k}» نهائياً.", { k: key }), { danger: true, ok: SBD.t("حذف") }); if (!ok) return;
    await SBD.db.del("saas_plans", "plan", key); await SBD.loadCore(); location.hash = "#/subscriptions/plans"; SBD.toast(SBD.t("حُذفت الباقة"));
  };

  /* ───── المحافظ والفوترة ───── */
  V.wallets = {
    title: SBD.T("المحافظ والفوترة"),
    load: async function () { await SBD.loadCore(); await SBD.loadRel(["usage", "tickets"]); },
    render: function (cur) {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, tab = cur.a === "usage" || cur.a === "billing" || cur.a === "money" ? cur.a : "";
      var h = SBD.head(esc(t("المحافظ والفوترة")), esc(t("أرصدة الذكاء لكل موقع وسجل استهلاكها، وتذاكر الفوترة.")), "") +
        SBD.tabs("wallets", [["", t("الأرصدة"), "wallet"], ["usage", t("سجل الاستهلاك"), "pulse"], ["billing", t("الفوترة والتذاكر"), "card"], ["money", t("المدفوعات والفواتير"), "info"]], tab);
      if (tab === "money") return h + SBD.note("<b>" + esc(t("غير مدعوم حالياً:")) + "</b> " + esc(t("لا توجد في قاعدة البيانات جداول للفواتير أو المدفوعات أو طرق الدفع أو الاسترداد، ولا خدمة محفظة مالية متصلة. لن تُعرض هنا بيانات وهمية؛ يلزم قرار تصميم وربط خدمة دفع قبل بنائها.")));
      if (tab === "usage") {
        var rows = SBD.rel.usage, cols = [{ h: t("الوقت"), f: function (u) { return esc(SBD.fmt(u.at)); }, c: function (u) { return u.at; } }, { h: t("الموقع"), f: function (u) { return esc(SBD.siteName(u.site_id)); }, c: function (u) { return SBD.siteName(u.site_id); }, cls: "b" }, { h: t("النوع"), f: function (u) { return esc(u.kind); }, c: function (u) { return u.kind; } }, { h: t("النتيجة"), f: function (u) { return SBD.pill(u.ok ? t("نجح") : t("فشل"), u.ok ? "ok" : "bad"); }, c: function (u) { return u.ok; } }];
        return h + SBD.list("usage", rows, { cols: cols, q: function (u) { return [SBD.siteName(u.site_id), u.kind].join(" "); }, file: "ai-usage", empty: t("لا استهلاك مسجّل"), filters: [{ k: "ok", label: t("كل النتائج"), opts: [["1", t("نجح")], ["0", t("فشل")]], test: function (u, v) { return String(+u.ok) === v; } }] });
      }
      if (tab === "billing") {
        var tk = SBD.rel.tickets.filter(function (x) { return x.kind === "billing"; }), c2 = [{ h: t("الرقم"), f: function (x) { return "#" + esc(x.num); }, c: function (x) { return x.num; } }, { h: t("الموقع"), f: function (x) { return esc(SBD.siteName(x.site_id)); }, c: function (x) { return SBD.siteName(x.site_id); }, cls: "b" }, { h: t("الموضوع"), f: function (x) { return esc(x.subject); }, c: function (x) { return x.subject; } }, { h: t("الحالة"), f: function (x) { return esc(SBD.lbl(SBD.ST_TK, x.status)); }, c: function (x) { return x.status; } }, { h: t("التاريخ"), f: function (x) { return esc(SBD.fday(x.created_at)); }, c: function (x) { return x.created_at; } }, { h: "", f: function (x) { return (x.status === "resolved" || x.status === "rejected") ? "" : '<button class="btn g sm" type="button" data-a="tk-resolve" data-v="' + esc(x.id) + '">' + esc(t("إغلاق")) + "</button>"; }, c: function () { return ""; } }];
        return h + SBD.list("billing", tk, { cols: c2, q: function (x) { return [x.subject, SBD.siteName(x.site_id), x.num].join(" "); }, file: "billing-tickets", empty: t("لا تذاكر فوترة"), filters: [{ k: "st", label: t("كل الحالات"), opts: SBD.opts(SBD.ST_TK), test: function (x, v) { return x.status === v; } }] });
      }
      var cols = [{ h: t("الموقع"), f: function (s) { return esc(s.name); }, c: function (s) { return s.name; }, cls: "b" }, { h: t("التاجر"), f: function (s) { return esc(SBD.custName(s.customer_id)); }, c: function (s) { return SBD.custName(s.customer_id); } }, { h: t("رصيد نصوص"), f: function (s) { return SBD.num(s.ai_text_left); }, c: function (s) { return s.ai_text_left; } }, { h: t("رصيد صور"), f: function (s) { return SBD.num(s.ai_image_left); }, c: function (s) { return s.ai_image_left; } },
        { h: t("المستهلك (آخر الاستخدامات المسجّلة)"), f: function (s) { return SBD.num(SBD.rel.usage.filter(function (u) { return u.site_id === s.id && u.ok; }).length); }, c: function (s) { return SBD.rel.usage.filter(function (u) { return u.site_id === s.id && u.ok; }).length; } },
        { h: "", f: function (s) { return '<button class="btn g sm" type="button" data-a="topup" data-v="' + esc(s.id) + '">' + esc(t("شحن رصيد")) + "</button>"; }, c: function () { return ""; } }];
      return h + SBD.list("wallets", S.si.filter(function (s) { return s.status !== "deleted"; }), { cols: cols, q: function (s) { return [s.name, SBD.custName(s.customer_id)].join(" "); }, go: function (s) { return "#/sites/" + s.id; }, file: "wallets", empty: t("لا مواقع") });
    }
  };
  A["tk-resolve"] = async function (id) {
    var ok = await SBD.confirmBox(SBD.t("سيُغلق هذا التذكرة كمحلولة."), { ok: SBD.t("إغلاق") }); if (!ok) return;
    await SBD.db.upd("saas_tickets", "id", id, { status: "resolved", resolved_at: new Date().toISOString(), admin_read: true }); await SBD.loadRel(["tickets"]); SBD.draw(); SBD.refreshBell(); SBD.toast(SBD.t("أُغلقت التذكرة"));
  };

  /* ───── إدارة API ───── */
  V.api = {
    title: SBD.T("إدارة API"),
    load: async function () { await SBD.loadCore(); await SBD.loadRel(["usage"]); },
    render: function () {
      var t = SBD.t, esc = SBD.esc, S = SBD.S;
      var cols = [{ h: t("الموقع"), f: function (s) { return esc(s.name); }, c: function (s) { return s.name; }, cls: "b" }, { h: t("التاجر"), f: function (s) { return esc(SBD.custName(s.customer_id)); }, c: function (s) { return SBD.custName(s.customer_id); } },
        { h: t("وضع API"), f: function (s) { return esc(SBD.lbl(SBD.APIM, s.api_mode)); }, c: function (s) { return s.api_mode; } }, { h: t("الرمز"), f: function (s) { return SBD.ltr(s.api_token ? "••••" + String(s.api_token).slice(-4) : "—"); }, c: function () { return ""; } },
        { h: t("استهلاك 30 يوماً (ناجح)"), f: function (s) { return SBD.num(SBD.rel.usage.filter(function (u) { return u.site_id === s.id && u.ok && new Date(u.at) > new Date(Date.now() - 30 * 864e5); }).length); }, c: function (s) { return SBD.rel.usage.filter(function (u) { return u.site_id === s.id && u.ok; }).length; } },
        { h: t("حالة الاتصال"), f: function (s) { return s.last_seen ? SBD.pill(t("شوهد {d}", { d: SBD.fday(s.last_seen) }), "ok") : SBD.pill(t("لم يتصل"), ""); }, c: function (s) { return s.last_seen; } },
        { h: "", f: function (s) { return '<button class="btn g sm" type="button" data-a="reveal" data-v="' + esc(s.id) + '">' + esc(t("إظهار")) + '</button> <button class="btn g sm" type="button" data-a="rotate" data-v="' + esc(s.id) + '">' + esc(t("تدوير")) + "</button>"; }, c: function () { return ""; } }];
      return SBD.head(esc(t("إدارة API")), esc(t("رموز وصول المواقع إلى الخدمات الذكية ووضعها واستهلاكها.")), "") +
        SBD.list("api", S.si.filter(function (s) { return s.status !== "deleted"; }), { cols: cols, q: function (s) { return [s.name, SBD.custName(s.customer_id)].join(" "); }, go: function (s) { return "#/sites/" + s.id; }, file: "api", empty: t("لا مواقع"), filters: [{ k: "mode", label: t("كل الأوضاع"), opts: SBD.opts(SBD.APIM), test: function (s, v) { return s.api_mode === v; } }] }) +
        SBD.note(esc(t("المفاتيح بصلاحيات تفصيلية وحدود طلبات لكل مفتاح غير مدعومة في النموذج الحالي: لكل موقع رمز واحد ووضع (مشترك/خاص/متوقف) ورصيد.")));
    }
  };

  /* ───── الخدمات والإضافات ───── */
  V.services = {
    title: SBD.T("الخدمات والإضافات"),
    load: function () { return SBD.loadCore(); },
    render: function () {
      var t = SBD.t, esc = SBD.esc, S = SBD.S, sites = S.si.filter(function (s) { return s.status !== "deleted"; });
      var cols = [{ h: t("الموقع"), f: function (s) { return esc(s.name); }, c: function (s) { return s.name; }, cls: "b" }, { h: t("التاجر"), f: function (s) { return esc(SBD.custName(s.customer_id)); }, c: function (s) { return SBD.custName(s.customer_id); } }]
        .concat(SVC.map(function (x) { return { h: t(x[1]), f: function (s) { return '<label class="tgl inl"><input type="checkbox" data-a="svc" data-v="' + esc(s.id) + "|" + x[0] + '"' + ((s.services || {})[x[0]] ? " checked" : "") + '><i class="sw" aria-hidden="true"></i></label>'; }, c: function (s) { return (s.services || {})[x[0]] ? "1" : "0"; } }; }));
      return SBD.head(esc(t("الخدمات والإضافات")), esc(t("تفعيل وتعطيل الخدمات لكل موقع. التغيير يُحفظ فوراً.")), "") +
        SBD.list("services", sites, { cols: cols, q: function (s) { return [s.name, SBD.custName(s.customer_id)].join(" "); }, file: "services", empty: t("لا مواقع") }) +
        SBD.note(esc(t("المفتاح الوحيد المعرَّف حالياً في المنصة هو «تأكيد الطلبات التلقائي». كتالوج إضافات أوسع وحدود استخدام لكل خدمة غير موجودين بعد في النظام.")));
    }
  };
  document.addEventListener("change", async function (e) {
    var el = e.target; if (!el.dataset || el.dataset.a !== "svc") return;
    var p = el.dataset.v.split("|"), s = SBD.byId(SBD.S.si, p[0]), sv = Object.assign({}, s.services || {}); sv[p[1]] = el.checked;
    try { await SBD.db.upd("saas_sites", "id", p[0], { services: sv }); s.services = sv; SBD.toast(SBD.t("حُفظ التبديل")); } catch (x) { el.checked = !el.checked; SBD.toast(SBD.t("تعذّر الحفظ"), SBD.errText(x), true); }
  });
  void acts; void AC;
})();
