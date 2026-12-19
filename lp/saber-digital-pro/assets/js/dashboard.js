/* لوحة المدير العام لـSabyor — النواة: الجلسة، طبقة الاتصال، الترجمة (ع/FR/EN)، المكوّنات المشتركة، الهيكل والتوجيه.
   الأقسام في dash-views-*.js وتسجَّل في SBD.V. الحماية الحقيقية في الخادم (RLS + is_saas_admin)؛ الواجهة لا تُخفي شيئاً عن غير المدير بل تُرفض طلباته.
   قاعدة النصوص: كل نص ظاهر يمرّ عبر دالتي الترجمة t وT (T علامة استخراج) وله ترجمة في dash-i18n.js؛ يتحقق test-dashboard-i18n.js. */
(function () {
  "use strict";
  var SBD = window.SBD = window.SBD || {};
  SBD.V = SBD.V || {}; SBD.A = {}; SBD.last = {}; SBD.I18N = window.SBD_I18N || { fr: {}, en: {} };
  var $ = SBD.$ = function (id) { return document.getElementById(id); };
  var meta = function (n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.content : ""; };
  var API = meta("sabyor-api").replace(/\/+$/, ""), KEY = meta("sabyor-key"), SK = "sabyor_admin_session", LK = "sabyor_admin_lang";
  var LANGS = { ar: { dir: "rtl", loc: "ar-u-nu-latn" }, fr: { dir: "ltr", loc: "fr-FR" }, en: { dir: "ltr", loc: "en-GB" } };
  var lang = "ar"; try { var sl = localStorage.getItem(LK); if (LANGS[sl]) lang = sl; } catch (e) { /* التخزين محجوب */ }
  var S = SBD.S = { cu: [], si: [], pl: [], set: {}, tn: { events: false, tenancy: false, audit: false }, f: {}, bell: 0 };

  /* ───── الترجمة ───── */
  function T(s) { return s; }
  function t(s, v) {
    var r = lang === "ar" ? s : ((SBD.I18N[lang] || {})[s] || s);
    return v ? r.replace(/\{(\w+)\}/g, function (m, k) { return v[k] == null ? m : v[k]; }) : r;
  }
  SBD.T = T; SBD.t = t; SBD.lang = function () { return lang; };

  /* ───── أدوات ───── */
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function loc() { return LANGS[lang].loc; }
  function fmt(d) { if (!d) return "—"; var x = new Date(d); return isNaN(x) ? "—" : x.toLocaleString(loc(), { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }); }
  function fday(d) { if (!d) return "—"; var x = new Date(d); return isNaN(x) ? "—" : x.toLocaleDateString(loc()); }
  function num(v) { return v == null || v === "" ? "—" : Number(v).toLocaleString(loc()); }
  function nz(v) { return v === "" || v == null || !isFinite(Number(v)) ? null : Number(v); }
  function byId(a, id) { for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function ltr(x) { return '<span class="ltr">' + esc(x) + "</span>"; }
  function short(id) { return String(id || "").slice(0, 8); }
  function hostOf(s) { return s.domain || s.host || (s.sub ? s.sub + ".sabyor.com" : "") || (s.origin || "").replace(/^https?:\/\//, ""); }
  function pill(label, cls) { return '<span class="pill ' + (cls || "") + '">' + esc(label) + "</span>"; }
  function lbl(map, k) { return map[k] ? t(map[k]) : (k == null || k === "" ? "—" : String(k)); }
  Object.assign(SBD, { esc: esc, fmt: fmt, fday: fday, num: num, nz: nz, byId: byId, ltr: ltr, short: short, hostOf: hostOf, pill: pill, lbl: lbl });

  var ST_SITE = { requested: T("قيد الطلب"), provisioning: T("قيد التجهيز"), active: T("نشط"), suspended: T("موقوف"), deleting: T("قيد الحذف"), deleted: T("محذوف") };
  var CL_SITE = { requested: "info", provisioning: "info", active: "ok", suspended: "warn", deleting: "bad", deleted: "bad" };
  var ST_CUST = { lead: T("محتمل"), active: T("نشط"), suspended: T("موقوف"), churned: T("منقطع") };
  var CL_CUST = { lead: "info", active: "ok", suspended: "warn", churned: "bad" };
  var DM = { platform: T("نطاق المنصة"), own: T("نطاق مستقل") };
  var DS = { none: T("بلا"), requested: T("مطلوب"), dns_ready: T("DNS جاهز"), connected: T("متصل"), rejected: T("مرفوض") };
  var CL_DS = { none: "", requested: "info", dns_ready: "info", connected: "ok", rejected: "bad" };
  var APIM = { shared: T("مشترك"), own: T("مفتاح خاص"), off: T("متوقف") };
  var ST_TK = { new: T("جديد"), open: T("مفتوح"), waiting: T("بانتظار الرد"), resolved: T("مُغلق"), rejected: T("مرفوض") };
  var ST_OB = { pending: T("بانتظار الإرسال"), sent: T("أُرسل"), failed: T("فشل"), skipped: T("تُخطّي") };
  var CL_OB = { pending: "info", sent: "ok", failed: "bad", skipped: "" };
  Object.assign(SBD, { ST_SITE: ST_SITE, CL_SITE: CL_SITE, ST_CUST: ST_CUST, CL_CUST: CL_CUST, DM: DM, DS: DS, CL_DS: CL_DS, APIM: APIM, ST_TK: ST_TK, ST_OB: ST_OB, CL_OB: CL_OB });
  SBD.opts = function (map) { return Object.keys(map).map(function (k) { return [k, t(map[k])]; }); };

  var ICONS = {
    play: '<rect x="3.500" y="5" width="17" height="14" rx="3"/><path d="m10.500 9.500 4 2.500-4 2.500z"/>',
    grad: '<path d="m12 4 10 5-10 5L2 9z"/><path d="M6 11.500V16c0 1.500 2.700 3 6 3s6-1.500 6-3v-4.500M22 9v6"/>',
    puzzle: '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4z"/>',
    tag: '<path d="M3.500 12.500V4.500h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.400"/>',
    pause: '<circle cx="12" cy="12" r="8.500"/><path d="M10 9v6M14 9v6"/>',
    rocket: '<path d="M14.500 4.500c3.600-.4 5.200.4 5 5-1 3.500-3.500 6-7 7l-3.500-3.500c1-3.500 3.500-6 5.500-8.500z"/><circle cx="15.500" cy="8.500" r="1.400"/><path d="M8.500 13.500 5 14l-1.500 3 3.500-.5M10.500 15.500 10 19l-3 1.500.5-3.500"/>',
    diamond: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.500 9 12 20 14.500 9M8 4l1.500 5M16 4l-1.500 5"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.500c0 3 1 4.500 3.500 5M16 6h3.500c0 3-1 4.500-3.500 5M12 13v4M8.500 20h7M9.500 17h5"/>',
    crown: '<path d="M3.500 8.500 8 12l4-6.500 4 6.500 4.500-3.500L19 18H5z"/><path d="M5 21h14"/>',
    db: '<ellipse cx="12" cy="6" rx="7.500" ry="3"/><path d="M4.500 6v6c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3V6M4.500 12v6c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3v-6"/>',
    box: '<path d="M12 3.500 20 8v8l-8 4.500L4 16V8z"/><path d="m4 8 8 4.500L20 8M12 12.500v8"/>',
    dots: '<circle cx="5.500" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="18.500" cy="12" r="1.600"/>',
    star: '<path d="m12 3.500 2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.800l-5.200 2.700 1-5.800L3.600 9.600l5.800-.8z"/>',
    home: '<path d="M4 11.500 12 4.500l8 7V20h-5.500v-5.500h-5V20H4z"/>', users: '<circle cx="9" cy="8" r="3.200"/><path d="M3 19c.6-3.400 3-5 6-5s5.400 1.600 6 5"/><circle cx="17" cy="9" r="2.400"/><path d="M17.500 14.200c2.200.2 3.500 1.600 4 4.300"/>',
    globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.500 2.400 3.800 5.300 3.800 8.500s-1.300 6.100-3.800 8.500c-2.500-2.400-3.800-5.300-3.800-8.500S9.500 5.900 12 3.500z"/>',
    card: '<rect x="3" y="5.500" width="18" height="13" rx="2.500"/><path d="M3 10h18M7 15h3"/>', wallet: '<path d="M4 7.500A2.500 2.500 0 0 1 6.500 5H18v3"/><path d="M4 7.500V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.500A2.500 2.500 0 0 1 4 7.500z"/><circle cx="16" cy="13.500" r="1.200"/>',
    code: '<path d="m8.500 7-5 5 5 5M15.500 7l5 5-5 5M13.500 5l-3 14"/>', grid: '<path d="M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z"/>',
    bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15z"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/>', chart: '<path d="M5 20V12M12 20V5M19 20v-9"/><path d="M3 20.500h18"/>',
    team: '<circle cx="12" cy="8" r="3.200"/><path d="M5.500 19.500c.7-3.500 3.200-5.200 6.500-5.200s5.800 1.700 6.500 5.200"/>', shield: '<path d="M12 3.500 19 6v5.500c0 4.300-2.900 7.600-7 9-4.100-1.400-7-4.700-7-9V6z"/><path d="m9 12 2.200 2.200L15.200 10"/>',
    cog: '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v2.600M12 18.400V21M3 12h2.600M18.400 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>', cal: '<rect x="3.500" y="5" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
    out: '<path d="M9 4.500H6.500A2 2 0 0 0 4.500 6.500v11a2 2 0 0 0 2 2H9M15 8l4 4-4 4M19 12H9.500"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M10 6l-6 6 6 6M4 12h16"/>', down: '<path d="m6 9 6 6 6-6"/>', dl: '<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 19.500h14"/>', refresh: '<path d="M20 11a8 8 0 1 0-2 5.500M20 4.500V11h-6.500"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>', save: '<path d="M5 4.500h11l3.500 3.500v11.500H5z"/><path d="M8 4.500v5h7v-5M8 19.500v-6h8v6"/>', trash: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l1 12.500h8L17 7"/>',
    eye: '<path d="M1.500 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12z"/><circle cx="12" cy="12" r="3.200"/>', key: '<circle cx="8" cy="14" r="3.800"/><path d="m10.800 11.300 8.700-8.300M16 6.500l2.500 2.500M13.500 9l2 2"/>',
    layers: '<path d="m12 3.500 8.500 4.300-8.500 4.300-8.500-4.300z"/><path d="m3.500 12 8.500 4.300 8.500-4.300M3.500 16.200l8.500 4.300 8.500-4.300"/>', pulse: '<path d="M3 12h4l2.500-6 4 12 2.500-6H21"/>', warn: '<path d="M12 4.500 21 20H3z"/><path d="M12 10v4.500M12 17.500v.1"/>'
  };
  ICONS.cart = '<circle cx="9" cy="20" r="1.500"/><circle cx="18" cy="20" r="1.500"/><path d="M3 4h2.500l2.200 10.500h10.600L20.500 7.500H6.300"/>';
  ICONS.clip = '<rect x="5" y="4.500" width="14" height="16.500" rx="2.500"/><path d="M9 4.500V3.500h6v1M9 11l1.500 1.500L13.500 9.500M9 17h6"/>';
  ICONS.chip = '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 10.500h4v3h-4zM9 3v2.500M15 3v2.500M9 18.500V21M15 18.500V21M3 9h2.500M3 15h2.500M18.500 9H21M18.500 15H21"/>';
  ICONS.palette = '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.300 0 2-.9 2-1.800 0-1.500-1.500-1.700-1.500-3 0-1 .8-1.700 1.800-1.700H16.500A4 4 0 0 0 20.500 11 8.500 8.500 0 0 0 12 3.500Z"/><circle cx="7.500" cy="11.500" r="1"/><circle cx="10" cy="7.500" r="1"/><circle cx="14.500" cy="7.500" r="1"/>';
  ICONS.mail = '<rect x="3.500" y="5.500" width="17" height="13" rx="2.500"/><path d="m4 7.500 8 6 8-6"/>';
  ICONS.chat = '<path d="M20 11.500a7.500 7.500 0 0 1-11 6.600L4 19.500l1.400-4.500A7.500 7.500 0 1 1 20 11.500Z"/><path d="M9.500 9.500c0 3 2 5 5 5"/>';
  ICONS.sms = '<rect x="3.500" y="4.500" width="17" height="12" rx="2.500"/><path d="M8 20.500v-4M8 20.500l3-4M8.500 9h7M8.500 12h4"/>';
  ICONS.send = '<path d="M20.500 3.500 10 14M20.500 3.500 14 20.500l-4-6.500-6.500-4z"/>';
  ICONS.hourglass = '<path d="M7 3.500h10M7 20.500h10M8 3.500c0 5 8 5 8 8.500s-8 3.500-8 8.500M16 3.500c0 5-8 5-8 8.500s8 3.500 8 8.500"/>';
  ICONS.target = '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r="1"/>';
  ICONS.clock = '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>';
  ICONS.translate = '<path d="M4 6h9M8.500 4v2M6 6c.7 3.200 2.700 5.600 5.500 7M11.500 6c-.7 3.200-3 5.600-6.500 7"/><path d="M12.500 20l3.500-9 3.500 9M13.800 17h4.400"/>';
  ICONS.coins = '<ellipse cx="12" cy="6.500" rx="6.500" ry="2.800"/><path d="M5.500 6.500v5c0 1.500 2.900 2.800 6.500 2.800s6.500-1.300 6.500-2.800v-5M5.500 11.500v5c0 1.500 2.900 2.800 6.500 2.800s6.500-1.300 6.500-2.800v-5"/>';
  ICONS.lock = '<rect x="5.500" y="10.500" width="13" height="9.500" rx="2.500"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>';
  ICONS.upload = '<path d="M12 15.500V4.500M7.500 9 12 4.500 16.500 9M5 15.500v3A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500v-3"/>';
  ICONS.pencil = '<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19l-4 1ZM14.500 6.500l3 3"/>';
  ICONS.check = '<path d="M5 12.500l4.500 4.500L19 7.500"/>';
  ICONS.truck = '<path d="M3 6.500h11v10.500H3zM14 10h4l3 3.500V17h-7"/><circle cx="7.500" cy="18" r="1.800"/><circle cx="17.500" cy="18" r="1.800"/>';
  ICONS.basket = '<path d="M4 10h16l-1.700 9H5.700zM8 10l3-5.500M16 10l-3-5.500M9.500 13.500v3M12 13.500v3M14.500 13.500v3"/>';
  ICONS.cash = '<rect x="3" y="6.500" width="18" height="11" rx="2.500"/><circle cx="12" cy="12" r="2.600"/><path d="M6.500 9.500v.1M17.500 14.500v.1"/>';
  ICONS.bank = '<path d="M3.500 9.500 12 4.500l8.500 5zM5.500 9.500v8M9.500 9.500v8M14.500 9.500v8M18.500 9.500v8M3.500 19.500h17"/>';
  function icon(n, cls) { return '<svg class="' + (cls || "ic") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[n] || "") + "</svg>"; }
  SBD.icon = icon;
  var MARK = '<img class="mk" src="../assets/brand/icon-96.png" width="34" height="34" alt="" decoding="async">';
  function brand(sub, href) { return '<a class="brand" href="' + (href || "#/overview") + '" dir="ltr">' + MARK + '<span class="wm"><b>SABYOR</b><i>' + esc(sub ? t(sub) : t("إدارة المنصة")) + "</i></span></a>"; }

  /* ───── واجهة مشتركة ───── */
  var toastT;
  function toast(m, d, bad) { var el = $("toast"); el.className = "toast" + (bad ? " bad" : ""); el.innerHTML = esc(m) + (d ? "<small>" + esc(d) + "</small>" : ""); el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, bad ? 7000 : 3200); }
  function modal(html) { $("mbox").innerHTML = html; $("mod").hidden = false; var f = $("mbox").querySelector("input,select,textarea"); if (f) f.focus(); }
  function closeModal() { $("mod").hidden = true; $("mbox").innerHTML = ""; }
  function confirmBox(msg, o) {
    o = o || {};
    return new Promise(function (res) {
      var b = $("cbox"); b.innerHTML = "<h3>" + esc(o.title || t("تأكيد العملية")) + '</h3><p class="cm">' + esc(msg) + '</p><div class="act"><button class="btn ' + (o.danger ? "r" : "") + '" type="button" data-cf="1">' + esc(o.ok || t("تأكيد")) + '</button><button class="btn g" type="button" data-cf="0">' + esc(t("إلغاء")) + "</button></div>";
      $("cfm").hidden = false; var cb = b.querySelector('[data-cf="0"]'); if (cb) cb.focus();
      b.onclick = function (e) { var x = e.target.closest("[data-cf]"); if (!x) return; $("cfm").hidden = true; b.onclick = null; res(x.dataset.cf === "1"); };
    });
  }
  function field(label, name, val, type, o) {
    o = o || {}; var ro = o.ro ? " readonly" : "", dir = o.ltr ? ' dir="ltr"' : "", h = o.hint ? '<small class="hint">' + esc(o.hint) + "</small>" : "";
    if (type === "select") return '<label class="fld"><span>' + esc(label) + (o.req ? ' <b class="req" aria-hidden="true">*</b>' : "") + '</span><select data-f="' + name + '"' + (o.ro ? " disabled" : "") + ">" + o.options.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(val == null ? "" : val) ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select>" + h + "</label>";
    if (type === "textarea") return '<label class="fld wide"><span>' + esc(label) + (o.req ? ' <b class="req" aria-hidden="true">*</b>' : "") + '</span><textarea data-f="' + name + '"' + dir + ro + ">" + esc(val == null ? "" : val) + "</textarea>" + h + "</label>";
    return '<label class="fld"><span>' + esc(label) + (o.req ? ' <b class="req" aria-hidden="true">*</b>' : "") + '</span><input data-f="' + name + '" type="' + (type || "text") + '" value="' + esc(val == null ? "" : val) + '"' + dir + ro + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + (o.min != null ? ' min="' + o.min + '"' : "") + ">" + h + "</label>";
  }
  function tog(label, name, on, hint) { return '<label class="tgl"><span class="tl">' + esc(label) + (hint ? "<small>" + esc(hint) + "</small>" : "") + '</span><input type="checkbox" data-f="' + name + '"' + (on ? " checked" : "") + '><i class="sw" aria-hidden="true"></i></label>'; }
  function vals(root) { var g = {}; root.querySelectorAll("[data-f]").forEach(function (e) { g[e.dataset.f] = e.type === "checkbox" ? e.checked : e.value.trim(); }); return g; }
  function card(title, ic, body, o) { o = o || {}; return '<section class="cd' + (o.cls ? " " + o.cls : "") + '"' + (o.form ? ' data-form="' + esc(o.form) + '"' : "") + "><header>" + (ic ? icon(ic) : "") + "<h3>" + esc(title) + "</h3>" + (o.badge || "") + "</header>" + body + "</section>"; }
  function badge(kind) { return kind === "live" ? '<span class="bdg live">' + esc(t("مُطبَّق في المنصة")) + "</span>" : '<span class="bdg cfg" title="' + esc(t("القيمة تُحفظ في قاعدة البيانات ولم يُربط بها سلوك تنفيذي بعد")) + '">' + esc(t("تهيئة محفوظة — غير مفروضة بعد")) + "</span>"; }
  function note(html) { return '<div class="note">' + html + "</div>"; }
  function head(title, sub, acts, back) {
    return '<div class="ph">' + (back ? '<a class="back" href="' + esc(back[0]) + '">' + icon("back") + "<span>" + esc(back[1]) + "</span></a>" : "") + '<div class="pt"><h1>' + title + "</h1>" + (sub ? '<p class="mut">' + sub + "</p>" : "") + "</div>" + (acts ? '<div class="pa">' + acts + "</div>" : "") + "</div>";
  }
  function tabs(base, items, cur) { return '<nav class="tabs" aria-label="' + esc(t("أقسام الصفحة")) + '">' + items.map(function (x) { return '<a class="tab' + (x[0] === cur ? " on" : "") + '" href="#/' + base + (x[0] ? "/" + x[0] : "") + '">' + (x[2] ? icon(x[2]) : "") + "<span>" + esc(x[1]) + "</span></a>"; }).join("") + "</nav>"; }
  function table(cols, rows, empty) {
    if (!rows.length) return '<div class="cd empty">' + esc(empty || t("لا بيانات")) + "</div>";
    return '<div class="tw"><table><thead><tr>' + cols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
  }
  var PER = 50;
  /* جدول بيانات كامل: بحث + مرشّحات + ترقيم + تصدير CSV. cfg: {cols:[{h,f(x),c(x),cls}], q(x), filters:[{k,label,opts,test(x,v)}], go(x), empty, file, extra, sort, ph} */
  function list(key, items, cfg) {
    var st = S.f[key] || (S.f[key] = { q: "", pg: 1 }), q = (st.q || "").toLowerCase();
    var rows = items.filter(function (x) {
      if (q && String(cfg.q(x)).toLowerCase().indexOf(q) < 0) return false;
      return (cfg.filters || []).every(function (f) { var v = st[f.k]; return !v || f.test(x, v); });
    });
    if (cfg.sort) rows.sort(cfg.sort);
    var pages = Math.max(1, Math.ceil(rows.length / PER)); if (st.pg > pages) st.pg = pages;
    var cur = rows.slice((st.pg - 1) * PER, st.pg * PER);
    SBD.last[key] = { cols: cfg.cols, rows: rows, file: cfg.file || key };
    var h = '<div class="tb"><label class="sr"><span class="vh">' + esc(t("بحث")) + "</span>" + icon("search") + '<input data-q="' + key + '" placeholder="' + esc(cfg.ph || t("بحث…")) + '" value="' + esc(st.q || "") + '"></label>' +
      (cfg.filters || []).map(function (f) { return '<label class="sl"><span class="vh">' + esc(f.label) + '</span><select data-flt="' + key + "|" + f.k + '"><option value="">' + esc(f.label) + "</option>" + f.opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(st[f.k]) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>"; }).join("") +
      '<span class="cnt">' + esc(t("{n} من {m}", { n: num(rows.length), m: num(items.length) })) + '</span><span class="sp"></span>' + (cfg.extra || "") + '<button class="btn g sm" type="button" data-a="csv" data-v="' + key + '">' + icon("dl") + "<span>" + esc(t("تصدير CSV")) + "</span></button></div>";
    var body = table(cfg.cols.map(function (c) { return c.h; }), cur.map(function (x) {
      /* هاتف: بطاقة مطويّة (الاسم + سهم) تُفتح بالضغط؛ زر «فتح التفاصيل» داخلها يقود إلى صفحة التفاصيل. سطح المكتب لا يتأثر (.xp/.xgo مخفيان) */
      var xc = !!cfg.go && cfg.cols.length > 3;
      return "<tr" + (cfg.go ? ' class="row' + (xc ? " xc" : "") + '" tabindex="0" data-go="' + esc(cfg.go(x)) + '"' : "") + ">" + cfg.cols.map(function (c, i) { return "<td" + (c.cls ? ' class="' + c.cls + '"' : "") + ">" + (xc && i === 0 ? '<span class="nm">' + c.f(x) + '</span><button class="xp" type="button" aria-expanded="false" aria-label="' + esc(t("إظهار التفاصيل")) + '">' + icon("down") + "</button>" : c.f(x)) + "</td>"; }).join("") + (xc ? '<td class="xgo"><a class="btn g sm" href="' + esc(cfg.go(x)) + '">' + esc(t("فتح التفاصيل")) + "</a></td>" : "") + "</tr>";
    }), cfg.empty);
    var pg = pages > 1 ? '<div class="pager"><button class="btn g sm" type="button" data-a="pg" data-v="' + key + "|" + (st.pg - 1) + '"' + (st.pg <= 1 ? " disabled" : "") + ">‹</button><span>" + st.pg + " / " + pages + '</span><button class="btn g sm" type="button" data-a="pg" data-v="' + key + "|" + (st.pg + 1) + '"' + (st.pg >= pages ? " disabled" : "") + ">›</button></div>" : "";
    return h + body + pg;
  }
  Object.assign(SBD, { toast: toast, modal: modal, closeModal: closeModal, confirmBox: confirmBox, field: field, tog: tog, vals: vals, card: card, badge: badge, note: note, head: head, tabs: tabs, table: table, list: list });

  function csvOf(key) {
    var L = SBD.last[key]; if (!L) return;
    var q = function (v) { v = String(v == null ? "" : v).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var rows = [L.cols.map(function (c) { return q(c.h); }).join(",")].concat(L.rows.map(function (x) { return L.cols.map(function (c) { return q(c.c ? c.c(x) : c.f(x)); }).join(","); }));
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" })); a.download = L.file + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ───── الجلسة وطبقة الاتصال ───── */
  var sess = null;
  function loadSess() { try { sess = JSON.parse(localStorage.getItem(SK) || "null"); } catch (e) { sess = null; } }
  function saveSess(s) { sess = s; try { if (s) localStorage.setItem(SK, JSON.stringify(s)); else localStorage.removeItem(SK); } catch (e) { /* يبقى في الذاكرة */ } }
  function authHdr(tok) { return { apikey: KEY, Authorization: "Bearer " + (tok || KEY), "Content-Type": "application/json" }; }
  function setFromToken(j) { return { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || "" }; }
  async function signIn(email, pw) {
    var r = await fetch(API + "/auth/v1/token?grant_type=password", { method: "POST", headers: authHdr(), body: JSON.stringify({ email: email, password: pw }) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.access_token) throw new Error(t("بيانات الدخول غير صحيحة"));
    saveSess(setFromToken(j));
  }
  async function refresh() {
    if (!sess || !sess.rt) throw new Error(t("انتهت الجلسة"));
    var r = await fetch(API + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: authHdr(), body: JSON.stringify({ refresh_token: sess.rt }) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.access_token) { saveSess(null); throw new Error(t("انتهت الجلسة")); }
    var e = sess.email, n = setFromToken(j); if (!n.email) n.email = e; saveSess(n);
  }
  async function req(path, o, retry) {
    o = o || {};
    if (sess && sess.exp - Date.now() < 30000) await refresh();
    var h = authHdr(sess && sess.at); if (o.prefer) h.Prefer = o.prefer;
    var r = await fetch(API + path, { method: o.method || "GET", headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
    if (r.status === 401 && !retry && sess) { await refresh(); return req(path, o, true); }
    var txt = await r.text(), j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!r.ok) { var er = new Error((j && (j.message || j.msg || j.error_description)) || ("HTTP " + r.status)); er.status = r.status; er.code = j && j.code; throw er; }
    return j;
  }
  function qs(o) { var p = []; Object.keys(o || {}).forEach(function (k) { p.push(encodeURIComponent(k) + "=" + encodeURIComponent(o[k])); }); return p.length ? "?" + p.join("&") : ""; }
  var db = SBD.db = {
    sel: function (tb, q) { return req("/rest/v1/" + tb + qs(q)); },
    ins: function (tb, row) { return req("/rest/v1/" + tb, { method: "POST", body: row, prefer: "return=representation" }); },
    upd: function (tb, col, val, row) { var q = {}; q[col] = "eq." + val; return req("/rest/v1/" + tb + qs(q), { method: "PATCH", body: row, prefer: "return=representation" }); },
    up: function (tb, row) { return req("/rest/v1/" + tb, { method: "POST", body: row, prefer: "resolution=merge-duplicates,return=representation" }); },
    del: function (tb, col, val) { var q = {}; q[col] = "eq." + val; return req("/rest/v1/" + tb + qs(q), { method: "DELETE", prefer: "return=representation" }); },
    rpc: function (fn, args) { return req("/rest/v1/rpc/" + fn, { method: "POST", body: args || {} }); },
    fn: function (name, body) { return req("/functions/v1/" + name, { method: "POST", body: body || {} }); }
  };
  SBD.session = function () { return sess; };

  async function loadCore() {
    var R = await Promise.all([db.sel("saas_customers", { select: "*", order: "created_at.desc", limit: 2000 }), db.sel("saas_sites", { select: "*", order: "created_at.desc", limit: 5000 }), db.sel("saas_plans", { select: "*", order: "sort.asc" }), db.sel("saas_settings", { select: "*" })]);
    S.cu = R[0]; S.si = R[1]; S.pl = R[2]; S.set = {}; S.setAt = {}; R[3].forEach(function (x) { S.set[x.key] = x.value; S.setAt[x.key] = x.updated_at; });
    S.tn.tenancy = S.cu.length ? ("tenant_managed" in S.cu[0]) : (S.si.length ? ("lifecycle_managed" in S.si[0]) : false);
    var probe = async function (tb, flag) { try { await db.sel(tb, { select: "id", limit: 1 }); S.tn[flag] = true; } catch (e) { S.tn[flag] = false; } };
    await Promise.all([probe("saas_site_events", "events"), probe("saas_admin_audit", "audit"), probe("saas_service_orders", "sorders")]);
  }
  SBD.loadCore = loadCore;
  SBD.planOpts = function (withEmpty) { var o = withEmpty ? [["", "—"]] : []; S.pl.forEach(function (p) { o.push([p.plan, p.label || p.plan]); }); return o; };
  /* حماية متجر العرض (أليسوم): موقع بباقة owner لا يُوقَف ولا يُجدوَل حذفه من اللوحة، وكذلك حساب مالكه */
  SBD.protectedSite = function (s) { return !!s && s.plan === "owner"; };
  SBD.protectedCust = function (c) { return !!c && S.si.some(function (s) { return s.customer_id === c.id && SBD.protectedSite(s); }); };
  SBD.lockText = function () { return SBD.t("هذا متجر العرض الرئيسي ولا يمكن إيقافه أو حذفه من هنا."); };
  SBD.lockNote = function () { return "<b>" + SBD.esc(SBD.t("محمي")) + "</b> — " + SBD.esc(SBD.lockText()); };
  SBD.planLabel = function (k) { var p = null; S.pl.forEach(function (x) { if (x.plan === k) p = x; }); return p ? (p.label || p.plan) : (k || "—"); };
  SBD.custName = function (id) { var c = byId(S.cu, id); return c ? c.name : "—"; };
  SBD.siteName = function (id) { var s = byId(S.si, id); return s ? s.name : "—"; };
  SBD.siteCount = function (cid) { return S.si.filter(function (s) { return s.customer_id === cid && s.status !== "deleted"; }).length; };
  SBD.me = function () { return (sess && sess.email) || ""; };
  SBD.statusPill = function (map, cl, k) { return pill(lbl(map, k), cl[k]); };
  SBD.putSetting = async function (k, v) { await db.up("saas_settings", { key: k, value: v, updated_at: new Date().toISOString() }); S.set[k] = v; (S.setAt = S.setAt || {})[k] = new Date().toISOString(); };
  SBD.errText = function (e) { var m = (e && e.message) || ""; var map = { owner_only: t("هذه العملية للمالك فقط"), last_owner: t("لا يمكن إزالة آخر مالك"), cannot_remove_self: t("لا يمكنك إزالة نفسك"), invalid_email: t("بريد غير صالح"), invalid_role: t("دور غير معروف") }; return map[m] || (/duplicate|unique|23505/i.test(m + (e && e.code || "")) ? t("القيمة مستعملة لسجل آخر") : m); };

  /* ───── الهيكل ───── */
  var NAV = [["overview", T("نظرة عامة"), "home"], ["accounts", T("التجار والحسابات"), "users"], ["sites", T("المواقع والنطاقات"), "globe"], ["subscriptions", T("الاشتراكات والباقات"), "card"], ["wallets", T("المحافظ والفوترة"), "wallet"],
    ["notices", T("الإشعارات والتواصل"), "bell"], ["reports", T("التقارير والسجلات"), "chart"], ["team", T("فريق العمل والصلاحيات"), "team"], ["security", T("الأمن وسجل التدقيق"), "shield"], ["settings", T("إعدادات المنصة"), "cog"]];
  SBD.NAV = NAV;
  function langSwitch(cls) { return '<div class="lsw ' + (cls || "") + '" role="group" aria-label="' + esc(t("اللغة")) + '" dir="ltr">' + ["ar", "fr", "en"].map(function (l) { return '<button type="button" data-a="lang" data-v="' + l + '"' + (l === lang ? ' aria-pressed="true" class="on"' : ' aria-pressed="false"') + ">" + l.toUpperCase() + "</button>"; }).join("") + "</div>"; }
  function applyLang() { var d = document.documentElement; d.lang = lang; d.dir = LANGS[lang].dir; }
  function showLogin(msg) {
    applyLang(); $("root").innerHTML = '<section class="lg"><div class="lgc">' + langSwitch("lgl") + brand().replace('href="#/overview"', 'href="#"') + "<h1>" + esc(t("لوحة المدير العام")) + '</h1><p class="lead">' + esc(t("دخول مديري المنصة فقط. هذه اللوحة منفصلة عن لوحة التاجر.")) + '</p><form class="af" novalidate><label class="fld"><span>' + esc(t("البريد الإلكتروني")) + '</span><input name="email" type="email" dir="ltr" autocomplete="username" required></label><label class="fld"><span>' + esc(t("كلمة المرور")) + '</span><input name="password" type="password" dir="ltr" autocomplete="current-password" required></label><p class="msg" id="lg-msg" role="alert"' + (msg ? "" : " hidden") + ">" + esc(msg || "") + '</p><button class="btn" type="submit">' + esc(t("دخول")) + "</button></form></div></section>";
    var f = $("root").querySelector("form"), m = $("lg-msg");
    f.addEventListener("submit", async function (ev) {
      ev.preventDefault(); m.hidden = true; var b = f.querySelector("button"); b.disabled = true;
      try { await signIn(f.email.value.trim(), f.password.value); await enter(); } catch (e) { m.textContent = e.message || t("تعذّر الدخول"); m.hidden = false; b.disabled = false; }
    });
  }
  /* الشريط الجانبي: القائمة الرئيسية، وفي صفحات «إعدادات المنصة» قائمة أقسام الإعدادات الثمانية */
  function sbHtml(mode) {
    if (mode === "settings") {
      var sec = SBD.SETSEC || [];
      return brand(T("مركز إعدادات المنصة"), "#/settings") + '<nav aria-label="' + esc(t("أقسام الإعدادات")) + '">' + sec.map(function (c) { return '<a class="nv" href="#/settings/' + c[0] + '" data-nav="' + c[0] + '">' + icon(c[5] || c[2]) + "<span>" + esc(t(c[3])) + "</span></a>"; }).join("") + '</nav><a class="nv sbk" href="#/overview">' + icon("home") + "<span>" + esc(t("العودة إلى لوحة المنصة")) + "</span></a>";
    }
    return brand() + '<nav aria-label="' + esc(t("الأقسام")) + '">' + NAV.map(function (n) { return '<a class="nv" href="#/' + n[0] + '" data-nav="' + n[0] + '">' + icon(n[2]) + "<span>" + esc(t(n[1])) + "</span></a>"; }).join("") + "</nav>";
  }
  function shell() {
    applyLang();
    var d = new Date().toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    $("root").innerHTML = '<div class="app" id="app"><aside class="sb" id="sb" data-m="main">' + sbHtml("main") + "</aside>" +
      '<div class="mn"><header class="tp"><button class="ib mb" type="button" data-a="menu" aria-label="' + esc(t("القائمة")) + '">' + icon("menu") + '</button><a class="tlogo" href="#/overview" aria-label="Sabyor"><img src="../assets/brand/sabyor-logo.png" width="110" height="36" alt="Sabyor" decoding="async"></a><div class="gs"><label class="sr">' + icon("search") + '<span class="vh">' + esc(t("بحث")) + '</span><input id="gq" placeholder="' + esc(t("ابحث عن تاجر أو موقع…")) + '" autocomplete="off"></label><div class="gres" id="gres" hidden></div></div><span class="dt">' + icon("cal") + "<span>" + esc(d) + '</span></span><span class="sp"></span>' +
      '<a class="ib bellb" href="#/overview" aria-label="' + esc(t("تنبيهات تحتاج إلى إجراء")) + '">' + icon("bell") + '<b class="bn" id="bell" hidden></b></a>' +
      '<div class="am"><button class="amb" type="button" data-a="amenu" aria-haspopup="true"><span class="av">' + esc((sess.email || "?").slice(0, 1).toUpperCase()) + '</span><span class="who"><b>' + esc(t("مدير المنصة")) + "</b><small>" + esc(sess.email || "") + "</small></span>" + icon("down") + '</button><div class="amd" id="amd" hidden><div class="ml">' + esc(t("اللغة")) + "</div>" + langSwitch("") + '<button class="btn g sm" type="button" data-a="logout">' + icon("out") + "<span>" + esc(t("تسجيل الخروج")) + "</span></button></div></div></header>" +
      '<main id="view" tabindex="-1"></main></div></div>';
  }

  /* ───── التوجيه ───── */
  var seq = 0, cur = { page: "overview", a: "", b: "" };
  function parse() { var p = (location.hash || "").replace(/^#\/?/, "").split("/"); return { page: SBD.V[p[0]] ? p[0] : "overview", a: p[1] || "", b: p[2] || "" }; }
  async function route(full) {
    cur = parse(); var id = ++seq, V = SBD.V[cur.page], v = $("view"); if (!v) return;
    var sb = $("sb"), mode = cur.page === "settings" ? "settings" : "main";
    if (sb && sb.dataset.m !== mode) { sb.innerHTML = sbHtml(mode); sb.dataset.m = mode; }
    var navKey = mode === "settings" ? ((SBD.SETOLD || {})[cur.a] || cur.a || "") : cur.page;
    document.querySelectorAll("[data-nav]").forEach(function (a) { a.classList.toggle("on", a.dataset.nav === navKey); });
    $("app").classList.remove("open"); document.title = t(V.title) + " · " + t("لوحة المدير العام") + " · Sabyor";
    try {
      if (full !== false && V.load) { v.innerHTML = '<div class="ld">' + esc(t("جارٍ التحميل…")) + "</div>"; await V.load(cur); }
      if (id !== seq) return; draw();
    } catch (e) {
      if (id !== seq) return;
      v.innerHTML = '<div class="cd"><h3>' + esc(t("تعذّر تحميل القسم")) + '</h3><p class="mut">' + esc(e.message) + "</p>" + (e.status === 401 || e.status === 403 ? "<p>" + esc(t("هذا الحساب ليس مدير منصة أو انتهت جلسته.")) + "</p>" : "") + "</div>";
    }
  }
  function draw() {
    var V = SBD.V[cur.page], v = $("view"); if (!v) return;
    v.innerHTML = V.render(cur);
    v.querySelectorAll("table").forEach(function (tb) {
      var h = [].map.call(tb.querySelectorAll("thead th"), function (x) { return x.textContent.trim(); });
      tb.querySelectorAll("tbody tr").forEach(function (tr) { [].forEach.call(tr.children, function (td, i) { td.setAttribute("data-l", h[i] || ""); }); });
    });
    if (V.after) V.after(cur);
  }
  SBD.draw = draw; SBD.reload = function () { return route(true); }; SBD.cur = function () { return cur; };
  window.addEventListener("hashchange", function () { window.scrollTo(0, 0); route(true); refreshBell(); });

  async function refreshBell() {
    try {
      var R = await Promise.all([db.rpc("saas_stats", { p_days: 1 }), db.rpc("saas_stats2").catch(function () { return {}; })]), st = R[0], s2 = R[1] || {}, sb = (st.sites && st.sites.by_status) || {};
      S.bell = ((st.tickets && st.tickets.unread) || 0) + (sb.requested || 0) + (sb.provisioning || 0) + (s2.failed_notices || 0);
      var b = $("bell"); if (b) { b.textContent = S.bell > 99 ? "99+" : String(S.bell); b.hidden = !S.bell; }
    } catch (e) { /* الجرس يعتمد على بيانات حقيقية فقط؛ عند الفشل يبقى مخفياً */ }
  }
  SBD.refreshBell = refreshBell;

  async function enter() {
    try { await db.rpc("saas_stats", { p_days: 1 }); }
    catch (e) { var fb = e.status === 403 || e.status === 401 || /unauthorized|permission/i.test(e.message); saveSess(null); return showLogin(fb ? t("هذا الحساب ليس مدير منصة.") : t("تعذّر الاتصال بالخادم:") + " " + e.message); }
    shell(); try { await loadCore(); } catch (e) { /* تُعرض أخطاء الأقسام عند فتحها */ }
    if (!location.hash) location.hash = "#/overview";
    await route(true); refreshBell();
  }

  /* ───── البحث العام ───── */
  function gsearch(v) {
    var box = $("gres"); v = v.trim().toLowerCase(); if (!v) { box.hidden = true; return; }
    var res = [];
    S.cu.forEach(function (c) { if ([c.name, c.email, c.phone, c.handle].join(" ").toLowerCase().indexOf(v) >= 0) res.push([t("تاجر"), c.name, c.email || "", "#/accounts/" + c.id]); });
    S.si.forEach(function (s) { if ([s.name, s.sub, s.domain, s.origin].join(" ").toLowerCase().indexOf(v) >= 0) res.push([t("موقع"), s.name, hostOf(s), "#/sites/" + s.id]); });
    res = res.slice(0, 8); box.hidden = false;
    box.innerHTML = res.length ? res.map(function (r) { return '<a class="gr" href="' + esc(r[3]) + '"><span class="pill">' + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b>" + ltr(r[2]) + "</a>"; }).join("") : '<div class="gr mut">' + esc(t("لا نتائج")) + "</div>";
  }

  /* ───── الأحداث ───── */
  var A = SBD.A;
  A.logout = function () { saveSess(null); showLogin(); };
  A.menu = function () { $("app").classList.toggle("open"); };
  A.amenu = function () { var m = $("amd"); m.hidden = !m.hidden; };
  A.lang = function (v) { if (!LANGS[v]) return; lang = v; try { localStorage.setItem(LK, v); } catch (e) { /* لا شيء */ } applyLang(); if (sess) { shell(); route(false); refreshBell(); } else showLogin(); };
  A.csv = function (v) { csvOf(v); };
  A.pg = function (v) { var p = v.split("|"); S.f[p[0]].pg = Math.max(1, +p[1] || 1); draw(); };
  A.close = closeModal;
  document.addEventListener("click", function (e) {
    var amd = $("amd"); if (amd && !amd.hidden && !e.target.closest(".am")) amd.hidden = true;
    var gr = $("gres"); if (gr && !gr.hidden && !e.target.closest(".gs")) gr.hidden = true;
    if (e.target.closest("#gres a")) { var q = $("gq"); if (q) q.value = ""; }
    var el = e.target.closest("[data-a]");
    if (el) { if (el.tagName !== "INPUT") e.preventDefault(); var fn = el.tagName === "INPUT" ? null : A[el.dataset.a]; if (fn) { var r = fn(el.dataset.v, el); if (r && r.catch) r.catch(function (x) { toast(t("تعذّرت العملية"), SBD.errText(x), true); }); } return; }
    var xr = e.target.closest("tr.xc");
    if (xr && window.matchMedia("(max-width:700px)").matches) {   /* هاتف: الضغط على الاسم أو السهم يطوي/يفتح البطاقة ولا ينتقل؛ الانتقال عبر «فتح التفاصيل» */
      if (!e.target.closest("a,input,select,label") && (e.target.closest("td:first-child") || e.target.closest(".xp"))) { var on = xr.classList.toggle("open"), xb = xr.querySelector(".xp"); if (xb) xb.setAttribute("aria-expanded", on ? "true" : "false"); }
      return;
    }
    var go = e.target.closest("[data-go]"); if (go && !e.target.closest("a,button,input,select,label")) { location.hash = go.dataset.go; return; }
    if (e.target === $("mod")) closeModal();
  });
  document.addEventListener("keydown", function (e) {
    var k = String(e.key || ""); if (k === "Escape") { closeModal(); var g = $("gres"); if (g) g.hidden = true; }
    if ((k === "Enter" || k === " ") && e.target.matches && e.target.matches("tr[data-go]")) { e.preventDefault(); location.hash = e.target.dataset.go; }
    if (k === "Enter" && e.target.id === "gq") { var a = document.querySelector("#gres a.gr"); if (a) { e.preventDefault(); location.hash = a.getAttribute("href"); $("gres").hidden = true; e.target.value = ""; } }
  });
  var tmr;
  document.addEventListener("input", function (e) {
    var tg = e.target;
    if (tg.id === "gq") { gsearch(tg.value); return; }
    if (tg.dataset && tg.dataset.q) { var key = tg.dataset.q; S.f[key] = S.f[key] || { q: "", pg: 1 }; S.f[key].q = tg.value; S.f[key].pg = 1; clearTimeout(tmr); tmr = setTimeout(function () { var pos = tg.selectionStart; draw(); var n = document.querySelector('[data-q="' + key + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* لا شيء */ } } }, 200); }
  });
  document.addEventListener("change", function (e) {
    var tg = e.target; if (tg.dataset && tg.dataset.flt) { var p = tg.dataset.flt.split("|"); S.f[p[0]] = S.f[p[0]] || { q: "", pg: 1 }; S.f[p[0]][p[1]] = tg.value; S.f[p[0]].pg = 1; draw(); }
  });

  /* الإقلاع: يستدعيه dash-boot.js بعد تسجيل كل الأقسام */
  SBD.boot = function () { loadSess(); if (sess && sess.at) enter(); else showLogin(); };
})();
