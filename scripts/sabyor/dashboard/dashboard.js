/* لوحة المدير العام لـSabyor — بلا مكتبات. كل قسم مربوط بجداول/دوال الخادم الموجودة فعلاً؛ ما لا يدعمه الخادم يُعلَن صراحةً في الواجهة.
   الحماية الحقيقية في الخادم (RLS + is_saas_admin)؛ الواجهة لا تُخفي شيئاً عن غير المدير بل تُرفَض طلباته. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var meta = function (n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.content : ""; };
  var API = meta("sabyor-api").replace(/\/+$/, ""), KEY = meta("sabyor-key"), SK = "sabyor_admin_session";
  var S = { cu: [], si: [], pl: [], set: {}, tn: { events: false, tenancy: false }, route: "overview", rev: {}, f: {} };

  /* ───── أدوات ───── */
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(d) { if (!d) return "—"; var x = new Date(d); return isNaN(x) ? "—" : x.toLocaleString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }); }
  function fday(d) { if (!d) return "—"; var x = new Date(d); return isNaN(x) ? "—" : x.toLocaleDateString("en-GB"); }
  function num(v) { return v == null || v === "" ? "—" : Number(v).toLocaleString("en-GB"); }
  function byId(a, id) { for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function ltr(t) { return '<span class="ltr">' + esc(t) + "</span>"; }
  function hostOf(s) { return s.domain || s.host || (s.sub ? s.sub + ".sabyor.com" : "") || (s.origin || "").replace(/^https?:\/\//, ""); }
  var ST_SITE = { requested: "قيد الطلب", provisioning: "قيد التجهيز", active: "نشط", suspended: "موقوف", deleting: "قيد الحذف", deleted: "محذوف" };
  var CL_SITE = { requested: "info", provisioning: "info", active: "ok", suspended: "warn", deleting: "bad", deleted: "bad" };
  var ST_CUST = { lead: "محتمل", active: "نشط", suspended: "موقوف", churned: "منقطع" };
  var CL_CUST = { lead: "info", active: "ok", suspended: "warn", churned: "bad" };
  var ST_OB = { pending: "بانتظار الإرسال", sent: "أُرسل", failed: "فشل", skipped: "تُخطّي" };
  var CL_OB = { pending: "info", sent: "ok", failed: "bad", skipped: "" };
  var ST_TK = { new: "جديد", open: "مفتوح", waiting: "بانتظار الرد", resolved: "مُغلق", rejected: "مرفوض" };
  var DM = { platform: "نطاق المنصة", own: "نطاق مستقل" };
  var DS = { none: "—", requested: "مطلوب", dns_ready: "DNS جاهز", connected: "متصل", rejected: "مرفوض" };
  var APIM = { shared: "مشترك", own: "مفتاح خاص", off: "متوقف" };
  function pill(v, label, cls) { return '<span class="pill ' + (cls || "") + '">' + esc(label == null ? v : label) + "</span>"; }

  var toastT;
  function toast(t, d, bad) {
    var el = $("toast"); el.className = "toast" + (bad ? " bad" : ""); el.innerHTML = esc(t) + (d ? "<small>" + esc(d) + "</small>" : ""); el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, bad ? 7000 : 3200);
  }
  function modal(html) { $("mbox").innerHTML = html; $("mod").hidden = false; var f = $("mbox").querySelector("input,select,textarea"); if (f) f.focus(); }
  function closeModal() { $("mod").hidden = true; $("mbox").innerHTML = ""; }
  function field(label, name, val, type, opt) {
    opt = opt || {}; var ro = opt.ro ? " readonly" : "", dir = opt.ltr ? ' dir="ltr"' : "";
    if (type === "select") return '<label class="fld"><span>' + esc(label) + '</span><select data-f="' + name + '"' + (opt.ro ? " disabled" : "") + ">" + opt.options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val == null ? "" : val) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
    if (type === "textarea") return '<label class="fld"><span>' + esc(label) + '</span><textarea data-f="' + name + '"' + dir + ro + ">" + esc(val) + "</textarea></label>";
    if (type === "check") return '<label class="fld"><span>' + esc(label) + '</span><input type="checkbox" data-f="' + name + '"' + (val ? " checked" : "") + "></label>";
    return '<label class="fld"><span>' + esc(label) + '</span><input data-f="' + name + '" type="' + (type || "text") + '" value="' + esc(val == null ? "" : val) + '"' + dir + ro + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : "") + "></label>";
  }
  function formVals(root) {
    var g = {}; root.querySelectorAll("[data-f]").forEach(function (e) { g[e.dataset.f] = e.type === "checkbox" ? e.checked : e.value.trim(); }); return g;
  }
  function table(cols, rows, empty) {
    if (!rows.length) return '<div class="card empty">' + esc(empty || "لا بيانات") + "</div>";
    return '<div class="tw"><table><thead><tr>' + cols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
  }

  /* ───── الجلسة وطبقة الاتصال ───── */
  var sess = null;
  function loadSess() { try { sess = JSON.parse(localStorage.getItem(SK) || "null"); } catch (e) { sess = null; } }
  function saveSess(s) { sess = s; try { if (s) localStorage.setItem(SK, JSON.stringify(s)); else localStorage.removeItem(SK); } catch (e) { /* التخزين محجوب: تبقى الجلسة في الذاكرة */ } }
  function authHdr(tok) { return { apikey: KEY, Authorization: "Bearer " + (tok || KEY), "Content-Type": "application/json" }; }
  function setFromToken(j) { return { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || "" }; }
  async function signIn(email, pw) {
    var r = await fetch(API + "/auth/v1/token?grant_type=password", { method: "POST", headers: authHdr(), body: JSON.stringify({ email: email, password: pw }) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.access_token) throw new Error(j.error_description || j.msg || j.message || "بيانات الدخول غير صحيحة");
    saveSess(setFromToken(j));
  }
  async function refresh() {
    if (!sess || !sess.rt) throw new Error("انتهت الجلسة");
    var r = await fetch(API + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: authHdr(), body: JSON.stringify({ refresh_token: sess.rt }) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.access_token) { saveSess(null); throw new Error("انتهت الجلسة"); }
    var e = sess.email; var n = setFromToken(j); if (!n.email) n.email = e; saveSess(n);
  }
  async function req(path, o, retry) {
    o = o || {};
    if (sess && sess.exp - Date.now() < 30000) await refresh();
    var h = authHdr(sess && sess.at); if (o.prefer) h.Prefer = o.prefer; if (o.count) h.Prefer = (h.Prefer ? h.Prefer + "," : "") + "count=exact";
    var r = await fetch(API + path, { method: o.method || "GET", headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
    if (r.status === 401 && !retry && sess) { await refresh(); return req(path, o, true); }
    var txt = await r.text(), j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!r.ok) { var er = new Error((j && (j.message || j.msg || j.error_description)) || ("HTTP " + r.status)); er.status = r.status; er.code = j && j.code; throw er; }
    return j;
  }
  function qs(o) { var p = []; Object.keys(o || {}).forEach(function (k) { p.push(encodeURIComponent(k) + "=" + encodeURIComponent(o[k])); }); return p.length ? "?" + p.join("&") : ""; }
  var db = {
    sel: function (t, q) { return req("/rest/v1/" + t + qs(q)); },
    ins: function (t, row) { return req("/rest/v1/" + t, { method: "POST", body: row, prefer: "return=representation" }); },
    upd: function (t, col, val, row) { var q = {}; q[col] = "eq." + val; return req("/rest/v1/" + t + qs(q), { method: "PATCH", body: row, prefer: "return=representation" }); },
    up: function (t, row) { return req("/rest/v1/" + t, { method: "POST", body: row, prefer: "resolution=merge-duplicates,return=representation" }); },
    del: function (t, col, val) { var q = {}; q[col] = "eq." + val; return req("/rest/v1/" + t + qs(q), { method: "DELETE", prefer: "return=representation" }); },
    rpc: function (fn, args) { return req("/rest/v1/rpc/" + fn, { method: "POST", body: args || {} }); }
  };

  /* ───── تحميل البيانات المشتركة ───── */
  async function loadCore() {
    var R = await Promise.all([
      db.sel("saas_customers", { select: "*", order: "created_at.desc", limit: 1000 }),
      db.sel("saas_sites", { select: "*", order: "created_at.desc", limit: 2000 }),
      db.sel("saas_plans", { select: "*", order: "sort.asc" }),
      db.sel("saas_settings", { select: "*" })
    ]);
    S.cu = R[0]; S.si = R[1]; S.pl = R[2]; S.set = {}; R[3].forEach(function (x) { S.set[x.key] = x.value; });
    S.tn.tenancy = S.cu.length ? ("tenant_managed" in S.cu[0]) : (S.si.length ? ("lifecycle_managed" in S.si[0]) : false);
    try { await db.sel("saas_site_events", { select: "id", limit: 1 }); S.tn.events = true; } catch (e) { S.tn.events = false; }
  }
  function planOpts(withEmpty) { var o = withEmpty ? [["", "—"]] : []; S.pl.forEach(function (p) { o.push([p.plan, p.label || p.plan]); }); return o; }
  function planLabel(k) { var p = null; S.pl.forEach(function (x) { if (x.plan === k) p = x; }); return p ? (p.label || p.plan) : (k || "—"); }
  function custName(id) { var c = byId(S.cu, id); return c ? c.name : "—"; }
  function siteCount(cid) { return S.si.filter(function (s) { return s.customer_id === cid && s.status !== "deleted"; }).length; }

  /* ───── الأقسام ───── */
  var VIEWS = {};

  VIEWS.overview = async function () {
    await loadCore();
    var R = await Promise.all([db.rpc("saas_stats", { p_days: 30 }), db.rpc("saas_stats2").catch(function () { return {}; })]);
    var st = R[0], s2 = R[1] || {}, sites = st.sites || {}, cu = st.customers || {}, tk = st.tickets || {};
    var by = sites.by_status || {};
    var kp = [["#/sites", sites.total, "المواقع (غير المحذوفة)"], ["#/merchants", cu.total, "التجار"], ["#/sites", by.active || 0, "مواقع نشطة"], ["#/sites", (by.requested || 0) + (by.provisioning || 0), "طلبات مواقع بانتظار التفعيل"],
      ["#/sites", by.suspended || 0, "مواقع موقوفة"], ["#/billing", s2.closing_7d || 0, "تنتهي خلال 7 أيام"], ["#/notices", s2.pending_notices || 0, "إشعارات بانتظار الإرسال"], ["#/notices", s2.failed_notices || 0, "إشعارات فاشلة"],
      ["#/billing", tk.unread || 0, "تذاكر غير مقروءة"]];
    var html = '<div class="kpis">' + kp.map(function (k) { return '<a class="kpi" href="' + k[0] + '"><div class="n">' + num(k[1]) + '</div><div class="l">' + esc(k[2]) + "</div></a>"; }).join("") + "</div>";
    function bars(title, obj, labels) {
      var ks = Object.keys(obj || {}), mx = Math.max.apply(null, ks.map(function (k) { return obj[k]; }).concat([1]));
      return '<div class="card"><h3>' + esc(title) + "</h3>" + (ks.length ? '<div class="bars">' + ks.map(function (k) { return '<div class="bar"><span>' + esc((labels && labels[k]) || k) + '</span><span class="tr"><i data-w="' + Math.round(100 * obj[k] / mx) + '"></i></span><b>' + num(obj[k]) + "</b></div>"; }).join("") + "</div>" : '<div class="mut">لا بيانات</div>') + "</div>";
    }
    html += '<div class="grid2">' + bars("المواقع حسب الحالة", by, ST_SITE) + bars("المواقع حسب الباقة", s2.by_plan, null) + bars("التجار حسب الحالة", cu.by_status, ST_CUST) + "</div>";
    if (!S.tn.tenancy) html += '<div class="note"><b>وحدة المستأجرين غير مفعّلة بعد في قاعدة البيانات:</b> حدود الباقات (عدد المواقع) وسجل التدقيق ودورة حياة المواقع تظهر عند تطبيق ترحيل tenancy-core.</div>';
    return html;
  };
  VIEWS.overview.after = function () { document.querySelectorAll(".bar i[data-w]").forEach(function (i) { i.style.width = i.dataset.w + "%"; }); };

  VIEWS.merchants = async function () {
    await loadCore();
    var q = (S.f.mq || "").toLowerCase(), list = S.cu.filter(function (c) { return !q || [c.name, c.email, c.phone, c.handle].join(" ").toLowerCase().indexOf(q) >= 0; });
    var cols = ["التاجر", "التواصل", "الباقة", "الحالة"].concat(S.tn.tenancy ? ["المقبض"] : []).concat(["المواقع", "أُنشئ"]);
    var rows = list.map(function (c) {
      return '<tr class="row" tabindex="0" data-a="cust" data-v="' + esc(c.id) + '"><td class="b">' + esc(c.name) + "</td><td>" + ltr(c.email || c.phone || "—") + "</td><td>" + esc(planLabel(c.plan)) + "</td><td>" + pill(c.status, ST_CUST[c.status], CL_CUST[c.status]) + "</td>" +
        (S.tn.tenancy ? "<td>" + (c.handle ? ltr(c.handle) : "—") + "</td>" : "") + "<td>" + siteCount(c.id) + "</td><td>" + fday(c.created_at) + "</td></tr>";
    });
    return '<div class="tb"><input id="mq" placeholder="بحث بالاسم أو البريد أو الهاتف" value="' + esc(S.f.mq || "") + '"><span class="mut sm">' + list.length + ' من ' + S.cu.length + '</span><span class="sp"></span><button class="btn" data-a="newcust" type="button">إضافة تاجر</button></div>' + table(cols, rows, "لا تجار مطابقون");
  };

  function custModal(id) {
    var c = id ? byId(S.cu, id) : { name: "", email: "", phone: "", plan: "free", status: "active", notes: "" }; if (!c) return;
    var ss = id ? S.si.filter(function (s) { return s.customer_id === id; }) : [];
    var h = "<h3>" + (id ? "التاجر: " + esc(c.name) : "تاجر جديد") + '</h3><div class="fr">' + field("الاسم", "name", c.name) + field("البريد", "email", c.email, "email", { ltr: 1 }) + field("الهاتف", "phone", c.phone, "tel", { ltr: 1 }) +
      field("الباقة", "plan", c.plan, "select", { options: planOpts() }) + field("الحالة", "status", c.status, "select", { options: Object.keys(ST_CUST).map(function (k) { return [k, ST_CUST[k]]; }) });
    if (S.tn.tenancy && id) h += field("حدّ المواقع (تجاوز يدوي، فارغ = حسب الباقة)", "sites_limit_override", c.sites_limit_override, "number") + field("المقبض (للقراءة)", "handle", c.handle || "", "text", { ro: 1, ltr: 1 });
    h += "</div>" + field("ملاحظات", "notes", c.notes, "textarea");
    if (id) {
      h += '<h3 class="sm">مواقع التاجر (' + ss.length + ")</h3>" + (ss.length ? ss.map(function (s) { return '<div class="card" data-a="site" data-v="' + esc(s.id) + '" role="button" tabindex="0"><b>' + esc(s.name) + "</b> " + pill(s.status, ST_SITE[s.status], CL_SITE[s.status]) + " " + ltr(hostOf(s)) + "</div>"; }).join("") : '<div class="mut sm">لا مواقع</div>');
    }
    h += '<div class="act"><button class="btn" type="button" data-a="savecust" data-v="' + esc(id || "") + '">حفظ</button>' + (id ? '<button class="btn g" type="button" data-a="newsite" data-v="' + esc(id) + '">إنشاء موقع لهذا التاجر</button>' : "") + '<button class="btn g" type="button" data-a="close">إغلاق</button></div>';
    modal(h);
  }
  async function saveCust(id) {
    var g = formVals($("mbox")); if (!g.name) return toast("الاسم مطلوب", "", true);
    var row = { name: g.name, email: g.email || null, phone: g.phone || null, plan: g.plan || "free", status: g.status, notes: g.notes };
    if (id && S.tn.tenancy) row.sites_limit_override = g.sites_limit_override === "" || g.sites_limit_override == null ? null : parseInt(g.sites_limit_override, 10);
    try { if (id) await db.upd("saas_customers", "id", id, row); else await db.ins("saas_customers", row); } catch (e) { return toast("تعذّر الحفظ", e.message, true); }
    closeModal(); toast("تم الحفظ"); render();
  }

  VIEWS.sites = async function () {
    await loadCore();
    var q = (S.f.sq || "").toLowerCase(), st = S.f.sst || "", list = S.si.filter(function (s) { return (!st || s.status === st) && (!q || [s.name, s.sub, s.origin, s.domain, custName(s.customer_id)].join(" ").toLowerCase().indexOf(q) >= 0); });
    var rows = list.map(function (s) {
      return '<tr class="row" tabindex="0" data-a="site" data-v="' + esc(s.id) + '"><td class="b">' + esc(s.name) + "</td><td>" + ltr(hostOf(s) || "—") + "</td><td>" + esc(custName(s.customer_id)) + "</td><td>" + esc(DM[s.domain_mode] || "") + " " + (s.domain_status && s.domain_status !== "none" ? pill(s.domain_status, DS[s.domain_status]) : "") + "</td><td>" + pill(s.status, ST_SITE[s.status], CL_SITE[s.status]) + "</td><td>" + esc(planLabel(s.plan)) + "</td><td>" + fday(s.sub_ends_at) + "</td><td>" + fday(s.last_seen) + "</td></tr>";
    });
    return '<div class="tb"><input id="sq" placeholder="بحث باسم الموقع أو العنوان أو التاجر" value="' + esc(S.f.sq || "") + '"><select id="sst"><option value="">كل الحالات</option>' + Object.keys(ST_SITE).map(function (k) { return '<option value="' + k + '"' + (st === k ? " selected" : "") + ">" + ST_SITE[k] + "</option>"; }).join("") + '</select><span class="mut sm">' + list.length + ' من ' + S.si.length + '</span><span class="sp"></span><button class="btn" type="button" data-a="newsite">موقع جديد</button></div>' +
      table(["الموقع", "العنوان", "التاجر", "النطاق", "الحالة", "الباقة", "ينتهي الاشتراك", "آخر نشاط"], rows, "لا مواقع مطابقة");
  };
  function siteModal(id, cid) {
    var s = id ? byId(S.si, id) : { name: "", sub: "", origin: "", domain: "", domain_mode: "platform", domain_status: "none", status: "requested", plan: "free", notes: "", customer_id: cid || "", api_mode: "shared", sub_ends_at: null }; if (!s) return;
    var cust = [["", "— بلا تاجر —"]].concat(S.cu.map(function (c) { return [c.id, c.name]; }));
    var h = "<h3>" + (id ? "الموقع: " + esc(s.name) : "موقع جديد") + '</h3><div class="fr">' + field("اسم الموقع", "name", s.name) + field("المعرّف الفرعي (لاتيني: sub)", "sub", s.sub, "text", { ltr: 1, ph: "boutique" }) + field("عنوان اللوحة (origin)", "origin", s.origin, "text", { ltr: 1 }) +
      field("التاجر", "customer_id", s.customer_id, "select", { options: cust }) + field("الحالة", "status", s.status, "select", { options: Object.keys(ST_SITE).map(function (k) { return [k, ST_SITE[k]]; }) }) + field("الباقة", "plan", s.plan, "select", { options: planOpts(true) }) +
      field("نوع النطاق", "domain_mode", s.domain_mode, "select", { options: Object.keys(DM).map(function (k) { return [k, DM[k]]; }) }) + field("النطاق المستقل", "domain", s.domain, "text", { ltr: 1 }) +
      field("حالة النطاق", "domain_status", s.domain_status, "select", { options: Object.keys(DS).map(function (k) { return [k, k === "none" ? "بلا" : DS[k]]; }) }) + field("نمط API", "api_mode", s.api_mode, "select", { options: Object.keys(APIM).map(function (k) { return [k, APIM[k]]; }) }) +
      field("ينتهي الاشتراك", "sub_ends_at", s.sub_ends_at ? String(s.sub_ends_at).slice(0, 10) : "", "date") + "</div>" + field("ملاحظات", "notes", s.notes, "textarea");
    if (id) h += '<p class="mut sm">أُنشئ ' + fmt(s.created_at) + (s.activated_at ? " · فُعّل " + fmt(s.activated_at) : "") + (s.last_seen ? " · آخر نشاط " + fmt(s.last_seen) : "") + "</p>";
    h += '<div class="act"><button class="btn" type="button" data-a="savesite" data-v="' + esc(id || "") + '">حفظ</button>' + (id && s.status !== "active" ? '<button class="btn g" type="button" data-a="activate" data-v="' + esc(id) + '">تفعيل الموقع الآن</button>' : "") + '<button class="btn g" type="button" data-a="close">إغلاق</button></div>';
    modal(h);
  }
  async function saveSite(id) {
    var g = formVals($("mbox")); if (!g.name) return toast("اسم الموقع مطلوب", "", true);
    var row = { name: g.name, sub: g.sub ? g.sub.toLowerCase() : null, origin: g.origin ? g.origin.replace(/\/+$/, "").toLowerCase() : null, customer_id: g.customer_id || null, status: g.status, plan: g.plan || null,
      domain_mode: g.domain_mode, domain: g.domain ? g.domain.toLowerCase() : null, domain_status: g.domain_status, api_mode: g.api_mode, notes: g.notes, sub_ends_at: g.sub_ends_at ? new Date(g.sub_ends_at + "T23:59:59").toISOString() : null };
    try { if (id) await db.upd("saas_sites", "id", id, row); else await db.ins("saas_sites", row); }
    catch (e) { return toast("تعذّر الحفظ", /duplicate|unique|23505/i.test(e.message + (e.code || "")) ? "المعرّف أو العنوان مستعمل لموقع آخر" : e.message, true); }
    closeModal(); toast("تم الحفظ"); render();
  }

  VIEWS.plans = async function () {
    await loadCore();
    var rows = S.pl.map(function (p) {
      var n = S.si.filter(function (s) { return s.plan === p.plan && s.status !== "deleted"; }).length;
      return '<tr class="row" tabindex="0" data-a="plan" data-v="' + esc(p.plan) + '"><td class="b">' + esc(p.label || p.plan) + "</td><td>" + ltr(p.plan) + "</td><td>" + (p.price == null ? "—" : num(p.price)) + "</td><td>" + (p.max_sites == null ? "—" : num(p.max_sites)) + "</td><td>" + num(p.text_credits) + " / " + num(p.image_credits) + "</td><td>" + num(p.period_days) + "</td><td>" + n + "</td><td>" + pill(p.active, p.active ? "مفعّلة" : "معطّلة", p.active ? "ok" : "warn") + "</td></tr>";
    });
    var soon = Date.now() + 14 * 864e5;
    var subs = S.si.filter(function (s) { return s.status !== "deleted" && s.sub_ends_at; }).sort(function (a, b) { return new Date(a.sub_ends_at) - new Date(b.sub_ends_at); }).map(function (s) {
      var d = new Date(s.sub_ends_at).getTime(), left = Math.ceil((d - Date.now()) / 864e5), cl = d < Date.now() ? "bad" : (d < soon ? "warn" : "ok");
      return "<tr><td class=\"b\">" + esc(s.name) + "</td><td>" + esc(custName(s.customer_id)) + "</td><td>" + esc(planLabel(s.plan)) + "</td><td>" + fday(s.sub_ends_at) + "</td><td>" + pill(left, left < 0 ? "منتهٍ منذ " + (-left) + " يوماً" : "بقي " + left + " يوماً", cl) + '</td><td><button class="btn g sm" type="button" data-a="extend" data-v="' + esc(s.id) + '">تمديد 30 يوماً</button></td></tr>';
    });
    return '<div class="tb"><span class="mut sm">اضغط صفاً لتعديل الباقة. أعمدة السعر والحدود تُقرأ من جدول الباقات مباشرة.</span><span class="sp"></span><button class="btn" type="button" data-a="newplan">باقة جديدة</button></div>' +
      table(["الباقة", "المفتاح", "السعر", "حدّ المواقع", "رصيد نص / صور", "مدة الدورة (يوم)", "مواقع عليها", "الحالة"], rows, "لا باقات") +
      '<h3 class="sec">اشتراكات المواقع</h3>' + table(["الموقع", "التاجر", "الباقة", "ينتهي في", "المتبقي", ""], subs, "لا مواقع لها تاريخ انتهاء اشتراك");
  };
  function planModal(key) {
    var p = key ? S.pl.filter(function (x) { return x.plan === key; })[0] : { plan: "", label: "", price: "", max_sites: "", text_credits: 0, image_credits: 0, period_days: "", inactive_days: "", note: "", active: true, sort: (S.pl.length + 1) * 10 }; if (!p) return;
    modal("<h3>" + (key ? "الباقة: " + esc(p.label || p.plan) : "باقة جديدة") + '</h3><div class="fr">' + field("المفتاح (لاتيني، لا يُغيَّر لاحقاً)", "plan", p.plan, "text", { ltr: 1, ro: !!key }) + field("الاسم", "label", p.label) + field("السعر", "price", p.price, "number") +
      field("حدّ المواقع (فارغ = بلا حدّ / اتفاق)", "max_sites", p.max_sites, "number") + field("رصيد النص", "text_credits", p.text_credits, "number") + field("رصيد الصور", "image_credits", p.image_credits, "number") + field("مدة الدورة (يوم)", "period_days", p.period_days, "number") +
      field("مهلة الخمول (يوم)", "inactive_days", p.inactive_days, "number") + field("الترتيب", "sort", p.sort, "number") + field("مفعّلة", "active", p.active, "check") + "</div>" + field("ملاحظة", "note", p.note, "textarea") +
      '<div class="act"><button class="btn" type="button" data-a="saveplan" data-v="' + esc(key || "") + '">حفظ</button>' + (key ? '<button class="btn r" type="button" data-a="delplan" data-v="' + esc(key) + '">حذف الباقة</button>' : "") + '<button class="btn g" type="button" data-a="close">إغلاق</button></div>');
  }
  async function savePlan(key) {
    var g = formVals($("mbox")), n = function (v) { return v === "" || v == null ? null : Number(v); };
    if (!key && !/^[a-z][a-z0-9_]{1,30}$/.test(g.plan || "")) return toast("المفتاح لاتيني صغير (حروف وأرقام و_)", "", true);
    if (!g.label) return toast("اسم الباقة مطلوب", "", true);
    var row = { label: g.label, price: n(g.price), max_sites: n(g.max_sites), text_credits: n(g.text_credits) || 0, image_credits: n(g.image_credits) || 0, period_days: n(g.period_days), inactive_days: n(g.inactive_days), note: g.note || "", active: !!g.active, sort: n(g.sort) || 0 };
    try { if (key) await db.upd("saas_plans", "plan", key, row); else { row.plan = g.plan; await db.ins("saas_plans", row); } } catch (e) { return toast("تعذّر الحفظ", e.message, true); }
    closeModal(); toast("تم حفظ الباقة"); render();
  }
  async function extendSub(id) {
    var s = byId(S.si, id); if (!s) return; var base = Math.max(Date.now(), s.sub_ends_at ? new Date(s.sub_ends_at).getTime() : 0);
    try { await db.upd("saas_sites", "id", id, { sub_ends_at: new Date(base + 30 * 864e5).toISOString() }); } catch (e) { return toast("تعذّر التمديد", e.message, true); }
    toast("تم التمديد 30 يوماً"); render();
  }

  VIEWS.wallets = async function () {
    await loadCore();
    var live = S.si.filter(function (s) { return s.status !== "deleted"; }), tt = 0, ti = 0; live.forEach(function (s) { tt += s.ai_text_left || 0; ti += s.ai_image_left || 0; });
    var rows = live.map(function (s) {
      return '<tr><td class="b">' + esc(s.name) + "</td><td>" + esc(custName(s.customer_id)) + "</td><td>" + num(s.ai_text_left) + "</td><td>" + num(s.ai_image_left) + "</td><td>" + esc(APIM[s.api_mode] || s.api_mode) + '</td><td><button class="btn g sm" type="button" data-a="topup" data-v="' + esc(s.id) + '">شحن رصيد</button></td></tr>';
    });
    return '<div class="kpis"><div class="kpi"><div class="n">' + num(tt) + '</div><div class="l">مجموع رصيد النص</div></div><div class="kpi"><div class="n">' + num(ti) + '</div><div class="l">مجموع رصيد الصور</div></div><div class="kpi"><div class="n">' + live.length + '</div><div class="l">محافظ مواقع</div></div></div>' +
      '<div class="note"><b>المتاح هنا:</b> أرصدة خدمات الذكاء لكل موقع (نص/صور) من جدول المواقع، مع الشحن عبر دالة <span class="ltr">saas_ai_topup</span>. <b>غير مربوط بعد:</b> المحفظة المالية للمنصة (الإيداع والسحب والاعتماد) تُدار عبر خدمة <span class="ltr">platform-admin</span> غير متصلة بهذه اللوحة في هذه النسخة.</div>' +
      table(["الموقع", "التاجر", "رصيد النص", "رصيد الصور", "نمط API", ""], rows, "لا مواقع");
  };
  function topupModal(id) {
    var s = byId(S.si, id); if (!s) return;
    modal("<h3>شحن رصيد: " + esc(s.name) + '</h3><p class="mut sm">الرصيد الحالي: نص ' + num(s.ai_text_left) + " · صور " + num(s.ai_image_left) + '. أدخل القيمة المضافة (يمكن أن تكون سالبة للخصم).</p><div class="fr">' + field("رصيد النص", "t", 0, "number") + field("رصيد الصور", "i", 0, "number") + '</div><div class="act"><button class="btn" type="button" data-a="dotopup" data-v="' + esc(id) + '">تنفيذ</button><button class="btn g" type="button" data-a="close">إلغاء</button></div>');
  }

  VIEWS.billing = async function () {
    await loadCore();
    var tks = await db.sel("saas_tickets", { select: "*", kind: "eq.billing", order: "created_at.desc", limit: 200 });
    var soon = Date.now() + 14 * 864e5, due = S.si.filter(function (s) { return s.status !== "deleted" && s.sub_ends_at && new Date(s.sub_ends_at).getTime() < soon; }).sort(function (a, b) { return new Date(a.sub_ends_at) - new Date(b.sub_ends_at); });
    var drows = due.map(function (s) {
      var d = new Date(s.sub_ends_at).getTime(), left = Math.ceil((d - Date.now()) / 864e5);
      return '<tr><td class="b">' + esc(s.name) + "</td><td>" + esc(custName(s.customer_id)) + "</td><td>" + esc(planLabel(s.plan)) + "</td><td>" + fday(s.sub_ends_at) + "</td><td>" + pill(left, left < 0 ? "منتهٍ" : "بقي " + left + " يوماً", left < 0 ? "bad" : "warn") + '</td><td><button class="btn g sm" type="button" data-a="extend" data-v="' + esc(s.id) + '">تمديد 30 يوماً</button></td></tr>';
    });
    var trows = tks.map(function (t) {
      var done = t.status === "resolved" || t.status === "rejected";
      return "<tr><td>" + num(t.num) + '</td><td class="b">' + esc(t.subject) + "</td><td>" + esc(custName(t.customer_id)) + "</td><td>" + pill(t.status, ST_TK[t.status], done ? "ok" : "info") + "</td><td>" + fmt(t.created_at) + "</td><td>" + (done ? "" : '<button class="btn g sm" type="button" data-a="tkdone" data-v="' + esc(t.id) + '">تمّت المعالجة</button>') + "</td></tr>";
    });
    return '<div class="note"><b>حدود هذا القسم:</b> لا يوجد في قاعدة البيانات كيان فواتير (فاتورة/دفعة). الفوترة هنا = تجديدات الاشتراك (تاريخ انتهاء كل موقع) + تذاكر النوع <span class="ltr">billing</span>. إصدار الفواتير وتسجيل المدفوعات غير مدعومين بعد.</div>' +
      '<h3 class="sec">اشتراكات تنتهي خلال 14 يوماً أو منتهية (' + due.length + ")</h3>" + table(["الموقع", "التاجر", "الباقة", "ينتهي في", "الحالة", ""], drows, "لا اشتراكات قريبة الانتهاء") +
      '<h3 class="sec">تذاكر الفوترة (' + tks.length + ")</h3>" + table(["#", "الموضوع", "التاجر", "الحالة", "التاريخ", ""], trows, "لا تذاكر فوترة");
  };

  VIEWS.api = async function () {
    await loadCore();
    var rows = S.si.filter(function (s) { return s.status !== "deleted"; }).map(function (s) {
      var tok = s.api_token || "", shown = S.rev[s.id] ? tok : (tok ? tok.slice(0, 4) + "••••••••" + tok.slice(-4) : "—");
      return '<tr><td class="b">' + esc(s.name) + "</td><td>" + esc(custName(s.customer_id)) + "</td><td>" + pill(s.api_mode, APIM[s.api_mode] || s.api_mode, s.api_mode === "shared" ? "ok" : (s.api_mode === "off" ? "warn" : "info")) + '</td><td><span class="mono">' + esc(shown) + '</span></td><td><button class="btn g sm" type="button" data-a="rev" data-v="' + esc(s.id) + '">' + (S.rev[s.id] ? "إخفاء" : "إظهار") + '</button> <button class="btn r sm" type="button" data-a="rot" data-v="' + esc(s.id) + '">تدوير الرمز</button></td></tr>';
    });
    return '<div class="note">رموز API تُخزَّن لكل موقع؛ التدوير يوقف الرمز القديم فوراً. نمط API يُعدَّل من نافذة الموقع (قسم المواقع).</div>' + table(["الموقع", "التاجر", "النمط", "الرمز", ""], rows, "لا مواقع");
  };

  VIEWS.notices = async function () {
    var st = S.f.ost || "", q = { select: "*", order: "id.desc", limit: 300 }; if (st) q.status = "eq." + st;
    var ob = await db.sel("saas_outbox", q); await loadCoreLite();
    var rows = ob.map(function (o) {
      return "<tr><td>" + num(o.id) + "</td><td>" + esc(o.kind) + "</td><td>" + esc(o.channel) + "</td><td>" + ltr(o.to_addr || "—") + "</td><td>" + esc(o.subject || "") + "</td><td>" + pill(o.status, ST_OB[o.status], CL_OB[o.status]) + (o.error ? '<div class="sm mut">' + esc(o.error) + "</div>" : "") + "</td><td>" + num(o.attempts) + "</td><td>" + fmt(o.created_at) + '</td><td><button class="btn g sm" type="button" data-a="obretry" data-v="' + o.id + '">إعادة</button> <button class="btn g sm" type="button" data-a="obskip" data-v="' + o.id + '">تخطّي</button> <button class="btn r sm" type="button" data-a="obdel" data-v="' + o.id + '">حذف</button></td></tr>';
    });
    return '<div class="tb"><select id="ost"><option value="">كل الحالات</option>' + Object.keys(ST_OB).map(function (k) { return '<option value="' + k + '"' + (st === k ? " selected" : "") + ">" + ST_OB[k] + "</option>"; }).join("") + '</select><span class="mut sm">' + ob.length + ' إشعار</span><span class="sp"></span><button class="btn" type="button" data-a="sendnow">إرسال الآن</button></div>' +
      '<div class="note">«إرسال الآن» يستدعي الدالة <span class="ltr">saas-notify</span> (بريد وواتساب). إن لم تكن الدالة منشورة في هذه البيئة تظهر رسالة الفشل كما هي؛ لا يُعرض نجاح وهمي.</div>' + table(["#", "النوع", "القناة", "إلى", "الموضوع", "الحالة", "محاولات", "التاريخ", ""], rows, "لا إشعارات");
  };
  async function loadCoreLite() { if (!S.cu.length && !S.si.length) await loadCore(); }

  var SET_LBL = { lifecycle: "تنبيهات دورة الاشتراك:", notify: "قنوات الإشعارات:", templates: "قوالب الرسائل:" };
  VIEWS.settings = async function () {
    await loadCore();
    var keys = Object.keys(S.set).sort(), h = '<div class="note">القيم تُحفظ في جدول <span class="ltr">saas_settings</span> وتُقرأ من الخادم عند التشغيل. أي تعديل يسري على كل التجار.</div>';
    if (S.set.tenancy) {
      var t = S.set.tenancy, labels = { inactive_days: "أيام الخمول قبل التنبيه", grace_days: "مهلة السماح بعد التنبيه (يوم)", final_warn_days: "التنبيه الأخير قبل الحذف (يوم)", redirect_days: "مدة بقاء التحويل بعد إعادة التسمية (يوم)", rename_cap: "حدّ تغيير الاسم لكل 30 يوماً", retention_days: "مدة الاحتفاظ بالمؤرشف (يوم)" };
      h += '<div class="card"><h3>سياسة المستأجرين والخمول</h3><div class="fr" id="f-tenancy">' + Object.keys(labels).filter(function (k) { return k in t; }).map(function (k) { return field(labels[k], k, t[k], "number"); }).join("") + '</div><div class="act"><button class="btn" type="button" data-a="savetn">حفظ السياسة</button></div></div>';
    }
    keys.filter(function (k) { return k !== "tenancy"; }).forEach(function (k) {
      h += '<div class="card"><h3>' + esc(SET_LBL[k] || "") + " " + ltr(k) + '</h3><label class="fld"><span>القيمة (JSON)</span><textarea class="mono" data-json="' + esc(k) + '" dir="ltr" rows="7">' + esc(JSON.stringify(S.set[k], null, 2)) + '</textarea></label><div class="act"><button class="btn" type="button" data-a="savejson" data-v="' + esc(k) + '">حفظ</button></div></div>';
    });
    return h;
  };
  async function putSetting(k, v) { try { await db.up("saas_settings", { key: k, value: v, updated_at: new Date().toISOString() }); S.set[k] = v; toast("تم الحفظ"); } catch (e) { toast("تعذّر الحفظ", e.message, true); } }

  VIEWS.audit = async function () {
    await loadCore();
    var h = '<div class="note"><b>نطاق السجل:</b> يعرض أحداث دورة حياة المواقع التي تُسجَّلها دوال الخادم (تنبيه، أرشفة، حذف، استعادة، إعادة تسمية). تعديلات المدير المباشرة على الجداول (من هذه اللوحة) لا تُسجَّل فيه بعد.</div>';
    if (!S.tn.events) return h + '<div class="card empty">جدول <span class="ltr">saas_site_events</span> غير موجود: وحدة المستأجرين (tenancy-core) لم تُطبَّق على قاعدة البيانات بعد.</div>';
    var kind = S.f.ak || "", q = { select: "*", order: "id.desc", limit: 300 }; if (kind) q.kind = "eq." + kind;
    var ev = await db.sel("saas_site_events", q), kinds = {}; ev.forEach(function (e) { kinds[e.kind] = 1; });
    var rows = ev.map(function (e) {
      var s = byId(S.si, e.site_id);
      return "<tr><td>" + fmt(e.created_at) + '</td><td class="b">' + esc(e.kind) + "</td><td>" + esc(s ? s.name : "—") + "</td><td>" + esc(custName(e.customer_id)) + "</td><td>" + esc(e.actor || "") + '</td><td><span class="mono">' + esc(JSON.stringify(e.detail || {})) + "</span></td></tr>";
    });
    return h + '<div class="tb"><select id="ak"><option value="">كل الأنواع</option>' + Object.keys(kinds).concat(kind && !kinds[kind] ? [kind] : []).map(function (k) { return '<option value="' + esc(k) + '"' + (k === kind ? " selected" : "") + ">" + esc(k) + "</option>"; }).join("") + '</select><span class="sp"></span><button class="btn g" type="button" data-a="runlife">تشغيل دورة الحياة الآن</button></div>' + table(["الوقت", "الحدث", "الموقع", "التاجر", "المنفّذ", "التفاصيل"], rows, "لا أحداث");
  };

  /* ───── العرض والتوجيه ───── */
  var TITLES = { overview: "الرئيسية", merchants: "التجار", sites: "المواقع", plans: "الباقات والاشتراكات", wallets: "المحافظ", billing: "الفوترة", api: "API", notices: "الإشعارات", settings: "إعدادات المنصة", audit: "سجل التدقيق" };
  function labelCells(root) {       // الجداول تتحول إلى بطاقات على الهاتف: كل خلية تحمل عنوان عمودها
    root.querySelectorAll("table").forEach(function (t) {
      var h = [].map.call(t.querySelectorAll("thead th"), function (x) { return x.textContent.trim(); });
      t.querySelectorAll("tbody tr").forEach(function (tr) { [].forEach.call(tr.children, function (td, i) { td.setAttribute("data-l", h[i] || ""); }); });
    });
  }
  var seq = 0;
  async function render() {
    var r = S.route, id = ++seq, v = $("view");
    $("ttl").textContent = TITLES[r] || ""; document.title = (TITLES[r] || "") + " · لوحة المدير العام · Sabyor";
    document.querySelectorAll("[data-nav]").forEach(function (a) { a.classList.toggle("on", a.dataset.nav === r); });
    try {
      var html = await VIEWS[r](); if (id !== seq) return; v.innerHTML = html; labelCells(v); if (VIEWS[r].after) VIEWS[r].after();
    } catch (e) {
      if (id !== seq) return;
      v.innerHTML = '<div class="card"><h3>تعذّر تحميل القسم</h3><p class="mut">' + esc(e.message) + "</p>" + (e.status === 401 || e.status === 403 ? "<p>هذا الحساب ليس مدير منصة أو انتهت جلسته.</p>" : "") + "</div>";
    }
  }
  function route() { var h = (location.hash || "").replace(/^#\/?/, ""); S.route = VIEWS[h] ? h : "overview"; $("v-app").classList.remove("open"); window.scrollTo(0, 0); render(); }

  /* ───── الدخول ───── */
  function showLogin(msg) {
    $("v-app").hidden = true; $("v-login").hidden = false;
    var slot = $("lg-slot"); slot.innerHTML = ""; slot.appendChild($("t-login").content.cloneNode(true));
    var f = slot.querySelector("form"), m = $("lg-msg"); if (msg) { m.textContent = msg; m.hidden = false; }
    f.addEventListener("submit", async function (ev) {
      ev.preventDefault(); m.hidden = true; var btn = f.querySelector("button"); btn.disabled = true;
      try { await signIn(f.email.value.trim(), f.password.value); await enter(); }
      catch (e) { m.textContent = e.message || "تعذّر الدخول"; m.hidden = false; btn.disabled = false; }
    });
  }
  async function enter() {
    try { await db.rpc("saas_stats", { p_days: 1 }); }
    catch (e) { var forbidden = e.status === 403 || e.status === 401 || /unauthorized|permission/i.test(e.message); saveSess(null); return showLogin(forbidden ? "هذا الحساب ليس مدير منصة." : "تعذّر الاتصال بالخادم: " + e.message); }
    $("v-login").hidden = true; $("v-app").hidden = false; $("who").textContent = sess.email || "";
    if (!location.hash) location.hash = "#/overview"; route();
  }

  /* ───── الأحداث ───── */
  async function act(a, v, el) {
    if (a === "logout") { saveSess(null); return showLogin(); }
    if (a === "menu") return $("v-app").classList.toggle("open");
    if (a === "close") return closeModal();
    if (a === "cust") return custModal(v);
    if (a === "newcust") return custModal(null);
    if (a === "savecust") return saveCust(v);
    if (a === "site") { closeModal(); return siteModal(v); }
    if (a === "newsite") { closeModal(); return siteModal(null, v || ""); }
    if (a === "savesite") return saveSite(v);
    if (a === "activate") { try { await db.upd("saas_sites", "id", v, { status: "active", activated_at: new Date().toISOString() }); } catch (e) { return toast("تعذّر التفعيل", e.message, true); } closeModal(); toast("تم تفعيل الموقع"); return render(); }
    if (a === "plan") return planModal(v);
    if (a === "newplan") return planModal(null);
    if (a === "saveplan") return savePlan(v);
    if (a === "delplan") {
      if (S.si.some(function (s) { return s.plan === v; }) || S.cu.some(function (c) { return c.plan === v; })) return toast("لا يمكن الحذف", "توجد مواقع أو تجار على هذه الباقة", true);
      if (!confirm("حذف الباقة نهائياً؟")) return; try { await db.del("saas_plans", "plan", v); } catch (e) { return toast("تعذّر الحذف", e.message, true); } closeModal(); toast("حُذفت الباقة"); return render();
    }
    if (a === "extend") return extendSub(v);
    if (a === "topup") return topupModal(v);
    if (a === "dotopup") { var g = formVals($("mbox")); try { await db.rpc("saas_ai_topup", { p_site: v, p_text: parseInt(g.t, 10) || 0, p_image: parseInt(g.i, 10) || 0 }); } catch (e) { return toast("تعذّر الشحن", e.message, true); } closeModal(); toast("تم الشحن"); return render(); }
    if (a === "tkdone") { try { await db.upd("saas_tickets", "id", v, { status: "resolved", resolved_at: new Date().toISOString() }); } catch (e) { return toast("تعذّر التحديث", e.message, true); } toast("تمّت المعالجة"); return render(); }
    if (a === "rev") { S.rev[v] = !S.rev[v]; return render(); }
    if (a === "rot") { var s = byId(S.si, v); if (!confirm("تدوير رمز API لموقع «" + (s ? s.name : "") + "»؟ سيتوقف الرمز القديم.")) return; try { await db.rpc("saas_rotate_token", { p_site: v }); } catch (e) { return toast("تعذّر التدوير", e.message, true); } S.rev[v] = false; toast("تم تدوير الرمز"); return render(); }
    if (a === "obretry" || a === "obskip") { try { await db.upd("saas_outbox", "id", v, a === "obretry" ? { status: "pending", error: null } : { status: "skipped" }); } catch (e) { return toast("تعذّر التحديث", e.message, true); } return render(); }
    if (a === "obdel") { if (!confirm("حذف هذا الإشعار؟")) return; try { await db.del("saas_outbox", "id", v); } catch (e) { return toast("تعذّر الحذف", e.message, true); } return render(); }
    if (a === "sendnow") {
      el.disabled = true;
      try { var r = await req("/functions/v1/saas-notify", { method: "POST", body: {} }); toast("نُفِّذ الإرسال", r && typeof r === "object" ? JSON.stringify(r).slice(0, 160) : ""); }
      catch (e) { toast("تعذّر الإرسال", e.status === 404 ? "الدالة saas-notify غير منشورة في هذه البيئة." : e.message, true); }
      el.disabled = false; return render();
    }
    if (a === "savetn") { var t = Object.assign({}, S.set.tenancy), f = formVals($("f-tenancy")); Object.keys(f).forEach(function (k) { var n = Number(f[k]); if (f[k] !== "" && isFinite(n) && n >= 0) t[k] = n; }); return putSetting("tenancy", t); }
    if (a === "savejson") { var ta = document.querySelector('[data-json="' + v + '"]'), val; try { val = JSON.parse(ta.value); } catch (e) { return toast("JSON غير صالح", e.message, true); } return putSetting(v, val); }
    if (a === "runlife") { if (!confirm("تشغيل دورة حياة المواقع الآن؟ قد تُرسل تنبيهات أو تؤرشف مواقع مؤهلة.")) return; try { var out = await db.rpc("saas_tenant_lifecycle_run"); toast("اكتملت الدورة", JSON.stringify(out).slice(0, 160)); } catch (e) { return toast("تعذّر التشغيل", e.message, true); } return render(); }
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-a]"); if (el) { e.preventDefault(); act(el.dataset.a, el.dataset.v, el); return; }
    if (e.target === $("mod")) closeModal();
  });
  document.addEventListener("keydown", function (e) {
    var k = String(e.key || ""); if (k === "Escape") closeModal();
    if ((k === "Enter" || k === " ") && e.target.matches && e.target.matches('tr[data-a],div[data-a][role="button"]')) { e.preventDefault(); act(e.target.dataset.a, e.target.dataset.v, e.target); }
  });
  var tmr;
  document.addEventListener("input", function (e) {
    var id = e.target.id; if (id !== "mq" && id !== "sq") return; S.f[id] = e.target.value; clearTimeout(tmr);
    tmr = setTimeout(async function () { var pos = e.target.selectionStart; await render(); var n = $(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* لا شيء */ } } }, 250);
  });
  document.addEventListener("change", function (e) { var m = { sst: "sst", ost: "ost", ak: "ak" }; if (m[e.target.id]) { S.f[e.target.id] = e.target.value; render(); } });
  window.addEventListener("hashchange", route);

  loadSess();
  if (sess && sess.at) enter(); else showLogin();
})();
