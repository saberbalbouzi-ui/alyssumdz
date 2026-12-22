/* Sabyor — حساب التاجر: تسجيل/دخول/تأكيد البريد برمز (OTP)/استعادة. بلا مكتبات؛ يتحدث مع خدمة الحساب عبر REST فقط (المفتاح العام).
   - الجلسة تحت المفتاح `sabyor_session` وحده (لا تلمس مفاتيح أي متجر): localStorage إن فُعِّل «تذكّرني» وإلا sessionStorage. التجديد بقفل Web Locks كي لا يتسابق تبويبان.
   - أي رمز يصل في الـfragment (#access_token…) أو ?code يُقرأ ثم يُمسح من الرابط قبل رسم أي شيء.
   - لا نصوص أخطاء هنا: قاموس مفتاحه رمز الخطأ يأتي مدمجاً في الصفحة (JSON غير منفَّذ). لا innerHTML ببيانات المستخدم. */
(function () {
  "use strict";
  var doc = document, win = window;
  var meta = function (n) { var e = doc.querySelector('meta[name="' + n + '"]'); return e ? e.getAttribute("content") || "" : ""; };
  var API = meta("sabyor-api").replace(/\/+$/, ""), KEY = meta("sabyor-key"), PAGE = meta("sabyor-page");
  var SOCIAL = meta("sabyor-social").split(",").filter(Boolean);
  var SIGNUP = meta("sabyor-signup") === "1";   // التسجيل العام: محجوب ما لم يُبنَ بـSABYOR_SIGNUP_OPEN=1؛ مغلقاً لا يوجد نموذج ولا استدعاء signUp
  var T = {};
  try { T = JSON.parse(doc.getElementById("sabyor-i18n").textContent); } catch (e) { T = {}; }
  var SK = "sabyor_session";
  var now = function () { return Math.floor(Date.now() / 1000); };
  var $ = function (s, r) { return (r || doc).querySelector(s); };

  /* ───── returnTo: وجهة العودة بعد المصادقة ─────
     مفتاح من قائمة بيضاء (workspace | sites | account | ecommerce | apps | appverify) لا مسار حرّ: أي قيمة أخرى (روابط http/https، //، \\، javascript:، ترميز مخادع، ..) تُهمَل كلياً
     وتُمسح معها أي وجهة محفوظة. تُحفظ 30 دقيقة (مع الجلسة/المتصفح) كي تصمد عبر register ← تأكيد البريد (رابط قد يُفتح في تبويب آخر)، وتُستهلك مرة واحدة عند النجاح. */
  var RT_KEYS = ["workspace", "sites", "account", "ecommerce", "apps", "appverify"], RTK = "sabyor_rt", RT_TTL = 1800, RT = "";
  function rtValid(v) { return typeof v === "string" && /^[a-z]{4,12}$/.test(v) && RT_KEYS.indexOf(v) >= 0 && !!meta("sabyor-url-" + v); }
  function rtWrite(v) { var o = JSON.stringify({ k: v, t: now() }); stores().forEach(function (st) { try { if (st) st.setItem(RTK, o); } catch (e) { /* لا شيء */ } }); }
  function rtRead() {
    var best = "";
    stores().forEach(function (st) { try { var o = st && JSON.parse(st.getItem(RTK) || "null"); if (o && rtValid(o.k) && now() - Number(o.t) < RT_TTL) best = o.k; } catch (e) { /* لا شيء */ } });
    return best;
  }
  function rtClear() { RT = ""; stores().forEach(function (st) { try { if (st) st.removeItem(RTK); } catch (e) { /* لا شيء */ } }); }
  (function () {
    var q = null; try { q = new URLSearchParams(location.search).get("returnTo"); } catch (e) { q = null; }
    if (q !== null) { if (rtValid(q)) { RT = q; rtWrite(q); } else rtClear(); }
    else RT = rtRead();
  })();
  /* روابط الصفحات الشقيقة (دخول/تسجيل/استعادة) تحمل الوجهة المطلوبة */
  function carryRT(root) {
    if (!RT || !root) return;
    Array.prototype.forEach.call(root.querySelectorAll("a[data-rt]"), function (a) {
      var h = a.getAttribute("href") || ""; if (h.indexOf("returnTo=") >= 0) return;
      a.setAttribute("href", h + (h.indexOf("?") < 0 ? "?" : "&") + "returnTo=" + RT);
    });
  }
  /* بلا جلسة في صفحة محمية: الدخول ثم العودة إلى هذه الصفحة بالذات */
  function goLogin(delay) {
    var u = meta("sabyor-url-login"); if (!u) return;
    var k = RT_KEYS.indexOf(PAGE) >= 0 ? PAGE : "";
    setTimeout(function () { location.href = u + (k ? "?returnTo=" + k : ""); }, delay || 0);
  }

  /* ───── نصوص ───── */
  function tr(path) { var o = T, p = String(path).split("."); for (var i = 0; i < p.length; i++) { if (o == null) return ""; o = o[p[i]]; } return typeof o === "string" ? o : ""; }
  function errText(code) { return tr("err." + code) || tr("err.generic"); }

  /* ───── تخزين الجلسة (قد يرمي في وضع خاص) ───── */
  var mem = null;
  function stores() { var o = []; try { o.push(win.localStorage); } catch (e) { o.push(null); } try { o.push(win.sessionStorage); } catch (e2) { o.push(null); } return o; }
  function readFrom(st) { try { var s = JSON.parse(st.getItem(SK) || "null"); return s && s.access_token ? s : null; } catch (e) { return null; } }
  function load() { var o = stores(); for (var i = 0; i < o.length; i++) { if (!o[i]) continue; var s = readFrom(o[i]); if (s) return s; } return null; }
  function persistent() { var o = stores(); return !!(o[0] && readFrom(o[0])); }
  function save(s, persist) {
    if (persist === undefined) persist = persistent();
    var o = stores(), keep = persist ? o[0] : o[1], drop = persist ? o[1] : o[0];
    try { if (drop) drop.removeItem(SK); } catch (e) { /* لا شيء */ }
    try { if (keep) keep.setItem(SK, JSON.stringify(s)); } catch (e2) { /* بلا تخزين: تبقى الجلسة في الذاكرة لهذه الصفحة */ }
    mem = s;
  }
  function clear() { mem = null; stores().forEach(function (st) { try { if (st) st.removeItem(SK); } catch (e) { /* لا شيء */ } }); }
  function current() { return load() || mem; }

  /* ───── شبكة ───── */
  function req(path, o) {
    o = o || {};
    var h = { "apikey": KEY, "Content-Type": "application/json" };
    if (o.token) h["Authorization"] = "Bearer " + o.token;
    return fetch(API + path, { method: o.method || "GET", headers: h, body: o.body ? JSON.stringify(o.body) : undefined, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } return { ok: r.ok, status: r.status, j: j }; }); })
      .catch(function () { var e = new Error("network"); e.code = "network"; throw e; });
  }
  /* رمز خطأ موحَّد من ردّ الخدمة */
  function codeOf(r) {
    var j = (r && r.j) || {}, c = String(j.error_code || j.code || j.error || "");
    if (r && r.status === 429) return "rate_limit";
    if (/over_.*rate_limit|rate_limit|too_many/.test(c) || /rate limit/i.test(String(j.msg || j.message || ""))) return "rate_limit";
    if (c === "invalid_credentials" || c === "invalid_grant") return "invalid_credentials";
    if (c === "email_not_confirmed") return "email_not_confirmed";
    if (c === "weak_password") return "weak_password";
    if (c === "signup_disabled" || c === "email_provider_disabled") return "signup_disabled";
    if (c === "otp_expired" || c === "otp_invalid" || c === "otp_disabled") return "otp_invalid";
    if (c === "validation_failed" || c === "email_address_invalid" || c === "bad_json") return "validation";
    if (c === "PGRST301" || c === "PGRST303" || c === "bad_jwt" || c === "no_authorization" || (r && r.status === 401)) return "not_signed_in";
    return "generic";
  }

  /* ───── جلسة: بناء/تجديد ───── */
  function fromToken(j, email) {
    var exp = j.expires_at ? Number(j.expires_at) : now() + Number(j.expires_in || 3600);
    return { access_token: j.access_token, refresh_token: j.refresh_token || "", expires_at: exp, email: email || (j.user && j.user.email) || "" };
  }
  function refresh(s) {
    var run = function () {
      var cur = load();
      if (cur && cur.refresh_token !== s.refresh_token && cur.expires_at - 30 > now()) return Promise.resolve(cur);   // جدّده تبويب آخر
      if (!s.refresh_token) { clear(); return Promise.resolve(null); }
      return req("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } }).then(function (r) {
        if (!r.ok || !r.j || !r.j.access_token) { clear(); return null; }
        var n = fromToken(r.j, s.email); save(n); return n;
      }).catch(function () { return s; });                                                                              // انقطاع شبكة: أبقِ الجلسة الحالية
    };
    return (navigator.locks && navigator.locks.request) ? navigator.locks.request("sabyor_refresh", run) : run();
  }
  function session() {
    var s = current(); if (!s) return Promise.resolve(null);
    if (s.expires_at - 30 > now()) return Promise.resolve(s);
    return refresh(s);
  }
  /* استدعاء دالة خادمية؛ يعيد JSON الدالة. 401 ⇒ تجديد مرة ثم خروج */
  function rpc(name, args) {
    var call = function (s) { return req("/rest/v1/rpc/" + name, { method: "POST", token: s.access_token, body: args || {} }); };
    return session().then(function (s) {
      if (!s) { var e = new Error("not_signed_in"); e.code = "not_signed_in"; throw e; }
      return call(s).then(function (r) {
        if (r.status !== 401) return r;
        return refresh(s).then(function (n) { if (!n) { var e = new Error("not_signed_in"); e.code = "not_signed_in"; throw e; } return call(n); });
      });
    }).then(function (r) {
      if (!r.ok) { var e = new Error("rpc"); e.code = codeOf(r); if (e.code === "not_signed_in") clear(); throw e; }
      if (r.j && r.j.ok === false) { var e2 = new Error("rpc"); e2.code = String(r.j.error || "generic"); if (e2.code === "not_signed_in") clear(); throw e2; }
      return r.j;
    });
  }
  function signOut() {
    var s = current(); clear();
    return s ? req("/auth/v1/logout", { method: "POST", token: s.access_token }).catch(function () { return null; }) : Promise.resolve(null);
  }

  /* ───── fragment/query: يُقرأ ثم يُمسح قبل أي رسم ───── */
  function takeFragment() {
    var out = {}, raw = String(location.hash || "").replace(/^#/, ""), q = String(location.search || "").replace(/^\?/, "");
    [raw, q].forEach(function (str) { if (!str) return; try { new URLSearchParams(str).forEach(function (v, k) { out[k] = v; }); } catch (e) { /* تجاهل */ } });
    if (raw || q) { try { history.replaceState(null, "", location.pathname); } catch (e) { /* لا شيء */ } }
    return out;
  }

  /* ───── واجهة ───── */
  var app = $("#app");
  function mount(id) {
    var t = doc.getElementById(id); if (!t || !app) return null;
    app.textContent = ""; app.appendChild(t.content.cloneNode(true)); carryRT(app); return app;
  }
  function go(key, delay) { var u = meta("sabyor-url-" + key); if (!u) return; setTimeout(function () { location.href = u; }, delay || 0); }
  /* ───── بعد الدخول: نقطة واحدة. حساب المدير/الموظف ⇒ لوحة الإدارة مباشرة (جلسة اللوحة تُكتب بصيغتها)؛ غيره ⇒ «حسابي» ───── */
  var PANEL_KEY = "alyssum_sb_session";
  function panelHref() {
    var p = meta("sabyor-panel"); if (!p) return "";
    try { var u = new URL(p, location.href); return u.origin === location.origin ? u.href : ""; } catch (e) { return ""; }
  }
  function writePanel(s) {
    if (!s || !s.access_token) return false;
    try {
      win.localStorage.setItem(PANEL_KEY, JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token || "", expires_at: Number(s.expires_at) * 1000 - 60000, email: s.email || "" }));
      return true;
    } catch (e) { return false; }
  }
  function openPanel() { var u = panelHref(); if (!u || !writePanel(current())) return false; location.replace(u); return true; }
  /* وجهة الدخول الافتراضية بلا returnTo: «مساحة عملي» (account/workspace/)؛ الموظف/المدير ⇒ لوحة الإدارة. «حسابي» احتياطاً إن لم تُبنَ صفحة المساحة */
  function home() { return meta("sabyor-url-workspace") ? "workspace" : "account"; }
  function afterLogin(delay) {
    var rt = RT || rtRead(); rtClear();                                       // الوجهة المطلوبة تُستهلك مرة واحدة
    var dest = rt || home();
    if (!panelHref() || rt) { go(dest, delay); return; }                      // returnTo صريح يُحترم حتى لحساب المدير/الموظف
    rpc("staff_me").then(function (me) {
      if (me && me.role) { setTimeout(function () { if (!openPanel()) go(home()); }, delay || 0); return; }
      go(home(), delay);
    }).catch(function () { go(home(), delay); });
  }
  function showMsg(form, text, kind) {
    var m = $(".msg", form); if (!m) return; m.textContent = text || ""; m.hidden = !text; m.className = "msg" + (kind ? " " + kind : "");
  }
  function busy(form, on) { var b = $('button[type="submit"]', form); if (b) b.disabled = !!on; }
  function val(form, n) { var e = form.elements[n]; return e ? String(e.value || "") : ""; }
  function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
  function pwOk(s) { return s.length >= 8; }
  /* الهاتف: لا تركيز تلقائي على نموذج الدخول/التسجيل (يرفع لوحة المفاتيح ويقفز بالصفحة عن العنوان)؛ خطوة الرمز تُركَّز دائماً */
  function focusFirst(form) { var e = $("input", form); if (!e) return; if (e.name === "code" || (win.matchMedia && win.matchMedia("(min-width:900px)").matches)) e.focus(); }
  function redirectTo(key) { try { return new URL(meta("sabyor-url-" + key), location.href).href; } catch (e) { return ""; } }

  /* عين كلمة المرور + أزرار OTP/الاجتماعي (تفويض نقر واحد على الحاوية) */
  var otpEmail = "", otpTimer = 0, otpMode = "signup";   // signup = تأكيد التسجيل · email = دخول برمز يصل للبريد
  function onClick(ev) {
    var b = ev.target.closest ? ev.target.closest("[data-act]") : null; if (!b || !app.contains(b)) return;
    var act = b.getAttribute("data-act");
    if (act === "eye") {
      var inp = b.parentNode.querySelector("input"); if (!inp) return;
      var show = inp.type === "password"; inp.type = show ? "text" : "password";
      b.setAttribute("aria-pressed", show ? "true" : "false"); b.setAttribute("aria-label", b.getAttribute(show ? "data-hide" : "data-show") || "");
    } else if (act === "social") {
      if (b.disabled || b.getAttribute("aria-disabled") === "true") return;   // معطَّل حتى يؤكد الفحص تفعيل المزوّد: لا طلب شبكة
      location.href = API + "/auth/v1/authorize?provider=" + encodeURIComponent(b.getAttribute("data-provider")) + "&redirect_to=" + encodeURIComponent(redirectTo("verify"));
    } else if (act === "enter-code") {
      var f = $("form", app), em = f ? val(f, "email").trim() : "";
      if (!validEmail(em)) { showMsg(f, errText("validation"), "bad"); return; }
      showOtp(em, false);
    } else if (act === "login-otp") {
      var lf = $("form", app); showLoginOtp(lf ? val(lf, "email").trim() : "");
    } else if (act === "login-pw") {
      var of = $("form", app); showLogin(of ? val(of, "email").trim() : "");
    } else if (act === "otp-change") {
      clearInterval(otpTimer);
      if (PAGE === "register") showRegister(otpEmail); else if (otpMode === "email") showLoginOtp(otpEmail); else showLogin(otpEmail);
    } else if (act === "otp-resend") {
      resendOtp(b);
    } else if (act === "geo-retry") {
      var gf = $("form", app); if (gf) regGeo(gf);
    }
  }
  if (app) app.addEventListener("click", onClick);

  /* الدخول الاجتماعي: الزران ظاهران دائماً لكنهما معطَّلان؛ يُفعَّل كل زر بمفرده فقط إن أكدت إعدادات الخدمة (/auth/v1/settings) أن مزوّده مفعَّل */
  function initSocial(root) {
    var box = $("[data-social]", root); if (!box || !SOCIAL.length) return;
    req("/auth/v1/settings").then(function (r) {
      var ext = (r.ok && r.j && r.j.external) || {};
      SOCIAL.forEach(function (p) {
        var b = $('[data-provider="' + p + '"]', box); if (!b || ext[p] !== true) return;
        b.disabled = false; b.removeAttribute("aria-disabled"); var s = $(".soon", b); if (s) s.hidden = true;
      });
    }).catch(function () { /* تبقى معطَّلة */ });
  }

  /* ───── OTP: تأكيد البريد برمز ───── */
  function tick(btn, left) {
    clearInterval(otpTimer); if (!btn) return;
    var paint = function () {
      if (!btn.isConnected) { clearInterval(otpTimer); return; }
      if (left > 0) { btn.disabled = true; btn.textContent = (btn.getAttribute("data-wait") || "").replace("{s}", String(left)); }
      else { btn.disabled = false; btn.textContent = btn.getAttribute("data-lbl") || ""; clearInterval(otpTimer); }
    };
    paint(); otpTimer = setInterval(function () { left -= 1; paint(); }, 1000);
  }
  function resendOtp(btn) {
    var form = $("form", app); if (!form || !otpEmail) return;
    btn.disabled = true;
    var again = otpMode === "email" ? req("/auth/v1/otp", { method: "POST", body: { email: otpEmail, create_user: false } }) : req("/auth/v1/resend", { method: "POST", body: { type: "signup", email: otpEmail } });
    again.then(function (r) {
      if (!r.ok && codeOf(r) === "rate_limit") { showMsg(form, errText("rate_limit"), "bad"); btn.disabled = false; return; }
      showMsg(form, tr(otpMode === "email" ? "otp.resentLogin" : "otp.resent"), "ok"); tick(btn, 60);
    }).catch(function (e) { showMsg(form, errText(e.code || "generic"), "bad"); btn.disabled = false; });
  }
  function showOtp(email, justSent, mode) {
    otpEmail = email; otpMode = mode === "email" ? "email" : "signup";
    var root = mount("t-otp"); if (!root) return;
    var form = $("form", root), em = $("[data-email]", form); if (em) em.textContent = email;
    if (otpMode === "email") { var h1 = $("h1", form); if (h1 && h1.getAttribute("data-t-login")) h1.textContent = h1.getAttribute("data-t-login"); }
    /* التسجيل ببريد له حساب مؤكَّد لا يرسل Supabase رسالة (حماية من كشف الحسابات) وتبقى الصفحة محايدة عمداً: السطر يشرح الاحتمال ويقود إلى الدخول */
    var nm = $("[data-signup-only]", form); if (nm) { if (otpMode === "email") nm.hidden = true; else { var ll = $("[data-login-link]", nm), lu = meta("sabyor-url-login"); if (ll && lu) ll.setAttribute("href", lu); else nm.hidden = true; } }
    focusFirst(form);
    tick($('[data-act="otp-resend"]', form), justSent ? 60 : 0);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); showMsg(form, "");
      var code = val(form, "code").replace(/\D/g, "");
      if (!code) { showMsg(form, errText("otp_empty"), "bad"); return; }
      busy(form, true);
      req("/auth/v1/verify", { method: "POST", body: { type: otpMode, email: email, token: code } }).then(function (r) {
        busy(form, false);
        if (r.ok && r.j && r.j.access_token) {
          clearInterval(otpTimer); form.elements.code.value = "";
          if (otpMode === "signup") { toLoginConfirmed(); return; }   // تأكيد تسجيل جديد ⇒ العودة إلى صفحة الدخول (لا جلسة محفوظة)
          save(fromToken(r.j, email), true); afterLogin(); return;
        }
        var c = codeOf(r);
        showMsg(form, errText(c === "rate_limit" || c === "network" ? c : "otp_invalid"), "bad");
      }).catch(function (e) { busy(form, false); showMsg(form, errText(e.code || "generic"), "bad"); });
    });
  }

  /* ───── الصفحات ───── */
  /* بعد تأكيد بريد تسجيل جديد: لا دخول تلقائي، بل العودة إلى صفحة الدخول برسالة نجاح (الوجهة المطلوبة محفوظة في RTK) */
  function toLoginConfirmed() { var u = meta("sabyor-url-login"); if (u) location.href = u + (u.indexOf("?") < 0 ? "?" : "&") + "confirmed=1"; }
  var CONFIRMED = false; try { CONFIRMED = new URLSearchParams(location.search).get("confirmed") === "1"; } catch (e) { CONFIRMED = false; }
  function showLogin(prefill) {
    var root = mount("t-login"); if (!root) return; var form = $("form", root);
    var cn = $("[data-confirmed-note]", root); if (cn) cn.hidden = !CONFIRMED;
    if (CONFIRMED) { try { history.replaceState(null, "", location.pathname); } catch (e) { /* لا شيء */ } }
    var sn = $("[data-sites-note]", root); if (sn) sn.hidden = RT !== "sites";   // جاء من «إنشاء متجر»: رسالة واضحة بأن الدخول أولاً
    initSocial(root);
    if (prefill) form.elements.email.value = prefill;
    focusFirst(form);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); showMsg(form, ""); $(".resend", form).hidden = true;
      var email = val(form, "email").trim(), pw = val(form, "password"), remember = !!(form.elements.remember && form.elements.remember.checked);
      if (!validEmail(email) || !pw) { showMsg(form, errText("required"), "bad"); return; }
      busy(form, true);
      req("/auth/v1/token?grant_type=password", { method: "POST", body: { email: email, password: pw } }).then(function (r) {
        busy(form, false);
        if (r.ok && r.j && r.j.access_token) { save(fromToken(r.j, email), remember); form.elements.password.value = ""; afterLogin(); return; }
        var c = codeOf(r);
        if (c === "email_not_confirmed") { showMsg(form, tr("login.unconfirmed"), "bad"); $(".resend", form).hidden = false; return; }
        showMsg(form, errText(c), "bad");
      }).catch(function (e) { busy(form, false); showMsg(form, errText(e.code || "generic"), "bad"); });
    });
  }
  /* دخول برمز يصل إلى البريد: يطلب البريد فقط ثم شاشة الرمز نفسها. ردّ محايد دائماً (لا نكشف إن كان البريد مسجَّلاً)؛ لا ننشئ حساباً (create_user:false) */
  function showLoginOtp(prefill) {
    var root = mount("t-login-otp"); if (!root) return; var form = $("form", root);
    if (prefill) form.elements.email.value = prefill;
    focusFirst(form);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); showMsg(form, "");
      var email = val(form, "email").trim();
      if (!validEmail(email)) { showMsg(form, errText("validation"), "bad"); return; }
      busy(form, true);
      req("/auth/v1/otp", { method: "POST", body: { email: email, create_user: false } }).then(function (r) {
        busy(form, false);
        var c = codeOf(r);
        if (c === "rate_limit" || r.status >= 500) { showMsg(form, errText(c === "rate_limit" ? c : "generic"), "bad"); return; }
        showOtp(email, true, "email");
      }).catch(function (e) { busy(form, false); showMsg(form, errText(e.code || "generic"), "bad"); });
    });
  }
  function pLogin() { if (current()) { afterLogin(); return; } var qe = ""; try { qe = String(new URLSearchParams(location.search).get("email") || ""); } catch (e) { qe = ""; } showLogin(validEmail(qe) ? qe : ""); }   // email=… يملأ الخانة (قادم من «يوجد حساب بهذا البريد»)

  /* ───── التسجيل: الاسم/الهاتف/اسم المتجر/البريد/الولاية/البلدية/كلمة المرور ─────
     الحقول الجديدة تُرسَل مع signUp ضمن data (بيانات وصفية للمستخدم) فقط؛ كلمة المرور لا تُحفَظ في أي تخزين، ولا بيانات في الرابط.
     قائمة الولايات/البلديات ملف ثابت من أصل الصفحة يُجلَب كسولاً هنا وحدها (meta sabyor-geo)؛ تُعرَض بلغة الصفحة وتُرسَل بالأسماء الفرنسية الموحَّدة. */
  var LANG = meta("sabyor-lang") || "en", GEO = null, GEO_P = null, regDraft = {};
  function loadGeo() {
    if (GEO) return Promise.resolve(GEO);
    if (GEO_P) return GEO_P;
    var u = meta("sabyor-geo"); if (!u) return Promise.reject(new Error("geo"));
    GEO_P = fetch(u, { credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { if (!r.ok) throw new Error("geo"); return r.json(); }).then(function (j) {
      if (!j || !Array.isArray(j.w) || !j.w.length) throw new Error("geo");
      GEO = j.w.map(function (w) { return { code: Number(w[0]), fr: String(w[1]), ar: String(w[2]), c: w[3].map(function (c) { return { fr: String(c[0]), ar: String(c[1]) }; }) }; });
      return GEO;
    }).catch(function (e) { GEO_P = null; throw e; });
    return GEO_P;
  }
  function gl(o) { return LANG === "ar" ? o.ar : o.fr; }
  function byName(form, n) { return form.querySelector('[name="' + n + '"]'); }
  function clean(s) { return String(s).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim(); }
  function latinDigits(s) { return String(s).replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); }).replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x6F0); }); }
  /* هاتف جزائري محمول: 05/06/07 + 8 أرقام (يقبل المسافات والنقاط والشرطات وأرقاماً عربية الشكل وبادئة +213/00213) ← يُعاد بصيغة 10 أرقام أو "" */
  function normPhone(s) {
    var d = latinDigits(s).replace(/[\s.\-()]/g, "").replace(/^(\+|00)213/, "");
    if (/^[567]\d{8}$/.test(d)) d = "0" + d;
    return /^0[567]\d{8}$/.test(d) ? d : "";
  }
  function fErr(form, name, key) {
    var el = byName(form, name), p = doc.getElementById("e-" + name); if (!el || !p) return;
    if (key) { p.textContent = tr("register.v." + name + "." + key); p.hidden = false; el.setAttribute("aria-invalid", "true"); }
    else { p.textContent = ""; p.hidden = true; el.removeAttribute("aria-invalid"); }
  }
  function geoFail(form, on) { var g = $("[data-geo-err]", form); if (g) g.hidden = !on; }
  function fillCommunes(form, w, pick) {
    var cs = byName(form, "commune"), hint = doc.getElementById("h-commune"); if (!cs) return;
    while (cs.options.length > 1) cs.remove(1);
    if (w) {
      w.c.map(function (c, i) { return { i: i, l: gl(c) }; }).sort(function (a, b) { return a.l.localeCompare(b.l, LANG === "ar" ? "ar" : "fr"); }).forEach(function (x) {
        var o = doc.createElement("option"); o.value = String(x.i); o.textContent = x.l; cs.appendChild(o);
      });
      if (pick) cs.value = pick;
    }
    cs.disabled = !w; if (hint) hint.hidden = !!w;
    cs.setAttribute("aria-describedby", w ? "e-commune" : "h-commune e-commune");
  }
  function regGeo(form) {
    geoFail(form, false);
    loadGeo().then(function (g) {
      if (!form.isConnected) return;
      var ws = byName(form, "wilaya"); if (ws.options.length > 1) return;
      g.forEach(function (w) { var o = doc.createElement("option"); o.value = String(w.code); o.textContent = gl(w); ws.appendChild(o); });
      if (regDraft.wilaya) { ws.value = regDraft.wilaya; fillCommunes(form, wilayaOf(ws.value), regDraft.commune); }
    }).catch(function () { if (form.isConnected) geoFail(form, true); });
  }
  function wilayaOf(code) { if (!GEO) return null; for (var i = 0; i < GEO.length; i++) if (String(GEO[i].code) === String(code)) return GEO[i]; return null; }
  function validateReg(form) {
    var bad = [], v = { name: clean(val(form, "name")), rawPhone: val(form, "phone").trim(), shop: clean(val(form, "shop")), email: val(form, "email").trim(), pw: val(form, "password"), wilaya: val(form, "wilaya"), commune: val(form, "commune") };
    v.phone = normPhone(v.rawPhone); v.w = wilayaOf(v.wilaya); v.c = v.w && /^\d+$/.test(v.commune) ? v.w.c[Number(v.commune)] : null;
    function chk(n, key) { fErr(form, n, key); if (key) bad.push(n); }
    chk("name", !v.name ? "req" : (v.name.length < 2 || v.name.length > 120 ? "bad" : ""));
    chk("phone", !v.rawPhone ? "req" : (v.phone ? "" : "bad"));
    chk("shop", !v.shop ? "" : (v.shop.length < 2 || v.shop.length > 120 ? "bad" : ""));   // اختياري: يُتحقَّق منه فقط إن كُتب (يُعيَّن لاحقاً من إعدادات الموقع)
    chk("email", !v.email ? "req" : (validEmail(v.email) ? "" : "bad"));
    chk("wilaya", v.w ? "" : "req");
    if (v.w) chk("commune", v.c ? "" : "req"); else fErr(form, "commune", "");   // البلدية معطَّلة قبل اختيار الولاية: الخطأ على الولاية وحدها
    chk("password", !v.pw ? "req" : (pwOk(v.pw) ? "" : "bad"));
    return { ok: !bad.length, first: bad[0], v: v };
  }
  function showRegister(prefill) {
    if (!SIGNUP) { mount("t-register-closed"); return; }   // محجوب: رسالة فقط، لا نموذج ولا طلب شبكة
    var root = mount("t-register"); if (!root) return; var form = $("form", root);
    initSocial(root);
    ["name", "phone", "shop", "email"].forEach(function (n) { if (regDraft[n]) byName(form, n).value = regDraft[n]; });
    if (prefill) byName(form, "email").value = prefill;
    regGeo(form);
    focusFirst(form);
    var resetField = function (ev) { var t = ev.target; if (t && t.name && t.getAttribute && t.getAttribute("aria-invalid")) fErr(form, t.name, ""); };
    form.addEventListener("input", resetField); form.addEventListener("change", resetField);
    byName(form, "wilaya").addEventListener("change", function () { fillCommunes(form, wilayaOf(this.value)); fErr(form, "commune", ""); });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); showMsg(form, "");
      var res = validateReg(form), v = res.v;
      if (!res.ok) { var f0 = byName(form, res.first); if (f0) f0.focus(); return; }
      regDraft = { name: v.name, phone: v.rawPhone, shop: v.shop, email: v.email, wilaya: String(v.w.code), commune: v.commune };   // بلا كلمة المرور
      busy(form, true);
      /* redirect_to للرابط الاحتياطي في البريد؛ المسار الأساسي رمز OTP. الحقول الجديدة في data فقط (لا phone على مستوى الحساب كي لا يُنشأ تسجيل هاتفي) */
      var udata = { full_name: v.name, contact_phone: v.phone };
      if (v.shop) udata.store_name = v.shop;   // اسم المتجر اختياري: لا يُرسَل فارغاً
      udata.wilaya_code = v.w.code; udata.wilaya = v.w.fr; udata.commune = v.c.fr;
      var body = { email: v.email, password: v.pw, data: udata };
      req("/auth/v1/signup?redirect_to=" + encodeURIComponent(redirectTo("verify")), { method: "POST", body: body }).then(function (r) {
        busy(form, false);
        var c = codeOf(r);
        /* قرار صاحب المنصة: بريد مسجَّل ومؤكَّد ⇒ رسالة صريحة وزر دخول (Supabase يردّ identities فارغة ولا يرسل بريداً) */
        var idn = r.j && (r.j.identities || (r.j.user && r.j.user.identities));
        if (r.ok && Array.isArray(idn) && idn.length === 0) {
          byName(form, "password").value = ""; showMsg(form, tr("err.exists"), "bad");
          var lu0 = meta("sabyor-url-login"), mm = $(".msg", form);
          if (mm && lu0) { var la = doc.createElement("a"); la.className = "btn out"; la.href = lu0 + (lu0.indexOf("?") < 0 ? "?" : "&") + "email=" + encodeURIComponent(v.email); la.textContent = tr("err.existsLogin"); la.setAttribute("data-exists-login", ""); la.style.marginTop = "10px"; mm.appendChild(la); }
          return;
        }
        if (r.ok || (c === "generic" && r.j && /already|registered|exists/i.test(String(r.j.msg || r.j.message || r.j.error_code || "")))) { byName(form, "password").value = ""; showOtp(v.email, true); return; }
        showMsg(form, errText(c), "bad");
      }).catch(function (e) { busy(form, false); showMsg(form, errText(e.code || "generic"), "bad"); });
    });
  }
  function pRegister() { if (current()) { afterLogin(); return; } showRegister(""); }

  function pReset() {
    var fr = takeFragment();
    if (fr.access_token && fr.type === "recovery") {
      var tok = fr.access_token, root = mount("t-reset-new"); if (!root) return; var f = $("form", root); focusFirst(f);
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); showMsg(f, "");
        var pw = val(f, "password"), pw2 = val(f, "password2");
        if (!pwOk(pw)) { showMsg(f, errText("weak_password"), "bad"); return; }
        if (pw !== pw2) { showMsg(f, errText("mismatch"), "bad"); return; }
        busy(f, true);
        req("/auth/v1/user", { method: "PUT", token: tok, body: { password: pw } }).then(function (r) {
          busy(f, false);
          if (r.ok) { tok = ""; clear(); mount("t-reset-done"); return; }
          var c = codeOf(r); showMsg(f, c === "not_signed_in" ? tr("reset.expired") : errText(c), "bad");
        }).catch(function (e) { busy(f, false); showMsg(f, errText(e.code || "generic"), "bad"); });
      });
      return;
    }
    var root2 = mount("t-reset-request"); if (!root2) return; var form = $("form", root2);
    if (fr.error || fr.error_code) showMsg(form, tr("reset.expired"), "bad");
    focusFirst(form);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault(); showMsg(form, "");
      var email = val(form, "email").trim(); if (!validEmail(email)) { showMsg(form, errText("validation"), "bad"); return; }
      busy(form, true);
      req("/auth/v1/recover?redirect_to=" + encodeURIComponent(redirectTo("reset")), { method: "POST", body: { email: email } }).then(function (r) {
        busy(form, false);
        var c = codeOf(r);
        if (r.ok || (r.status < 500 && c !== "rate_limit")) { mount("t-reset-sent"); return; }   // محايد دائماً ما عدا الحدّ والعطل
        showMsg(form, errText(c), "bad");
      }).catch(function (e) { busy(form, false); showMsg(form, errText(e.code || "generic"), "bad"); });
    });
  }
  /* صفحة التأكيد: تستقبل الرابط الاحتياطي في البريد وعودة الدخول الاجتماعي (رموز في الـfragment) */
  function pVerify() {
    var fr = takeFragment();
    if (fr.access_token && fr.type === "signup") { toLoginConfirmed(); return; }   // رابط التأكيد في البريد (الاحتياطي) ⇒ صفحة الدخول أيضاً
    if (fr.access_token) {
      var s = fromToken({ access_token: fr.access_token, refresh_token: fr.refresh_token, expires_at: fr.expires_at, expires_in: fr.expires_in }, "");
      mount("t-verify-ok");
      req("/auth/v1/user", { token: s.access_token }).then(function (r) { if (r.ok && r.j && r.j.email) s.email = r.j.email; save(s, true); afterLogin(900); }).catch(function () { save(s, true); afterLogin(900); });
      return;
    }
    mount("t-verify-bad");
  }

  win.SabyorAuth = { api: API, tr: tr, errText: errText, session: session, rpc: rpc, signOut: signOut, current: current, codeOf: codeOf, go: go, goLogin: goLogin, rt: function () { return RT; }, afterLogin: afterLogin, openPanel: openPanel, meta: meta, mountTemplate: mount, showMsg: showMsg, busy: busy, val: val, validEmail: validEmail };
  var routes = { login: pLogin, register: pRegister, reset: pReset, verify: pVerify };
  if (routes[PAGE]) routes[PAGE]();
})();
