/* Sabyor — بطاقة تطبيق SABYOR Verify داخل SABYOR Apps (صفحتا /apps/ و/apps/sabyor-verify/).
   - الجلسة من portal-auth.js (window.SabyorAuth: المفتاح sabyor_session وتجديده وقفل التبويبات)؛ لا نسخة ثانية من منطق الجلسة هنا.
   - البيانات من وسيط تجار SABYOR المستقل (sabyor-apps-proxy: مستأجر لكل تاجر، لا is_admin): POST <api>/functions/v1/sabyor-apps-proxy {method,path,body,idempotencyKey} ← {ok,status,data}.
     المسارات الثلاثة فقط: GET /v1/verify/app · POST /v1/verify/launch · POST /v1/verify/checkout.
   - الاشتراك والرصيد من النظام المركزي فقط: لا محفظة ولا نظام اشتراك موازٍ، ولا يُخزَّن شيء من بياناته هنا (مفتاح Idempotency مؤقت في sessionStorage فقط).
   - كل نص بـtextContent (لا innerHTML ببيانات الخادم)؛ الروابط https أو http://localhost فقط؛ كل نصوص الواجهة من JSON مدمج وقت البناء (appcard-i18n) بلا ترجمة وقت التشغيل.
   - غياب المسار/الوسيط/الصلاحية (404/401/403/503 أو path_not_allowed) ⇒ رسالة واضحة غير تقنية + رابط واتساب؛ لا بطاقة فارغة ولا زر ميت.
   - data-state على الحاوية: signedout | loading | ready | disabled | error (للاختبارات). */
(function () {
  "use strict";
  var doc = document, win = window, A = win.SabyorAuth;
  var hosts = Array.prototype.slice.call(doc.querySelectorAll("[data-appcard]"));
  if (!hosts.length || !A) return;                                     // بلا portal-auth.js يبقى محتوى الاحتياط (رابط الدخول) كما بُني
  var T = {}; try { T = JSON.parse(doc.getElementById("appcard-i18n").textContent); } catch (e) { return; }
  var LANG = A.meta("sabyor-lang") || "en";

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fmt(t, v) { return String(t || "").replace("%n", String(v)).replace("%s", String(v)); }
  function safeUrl(u) {
    if (typeof u !== "string" || !/^https?:\/\//i.test(u)) return null;                       // مطلق فقط: لا مسار نسبي ولا null
    try { var x = new URL(u); return (x.protocol === "https:" || (x.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(x.hostname))) ? x.href : null; } catch (e) { return null; }
  }
  function fmtDate(v) {
    var n = typeof v === "number" ? v : (/^\d+$/.test(String(v || "")) ? Number(v) : NaN), d = isNaN(n) ? new Date(String(v || "")) : new Date(n * 1000);
    if (isNaN(d.getTime())) return "";
    try { return d.toLocaleDateString(LANG === "ar" ? "ar-DZ-u-nu-latn" : LANG, { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function rand() {
    try { var a = new Uint8Array(12); win.crypto.getRandomValues(a); return "vf-" + Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
    catch (e) { return "vf-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  }
  /* مفتاح Idempotency ثابت للمحاولات المتكررة لشراء الباقة نفسها حتى النجاح (نقرتان/انقطاع شبكة لا ينشئان طلبين) */
  function idemFor(item) {
    var k = "sabyor_vf_idem_" + String(item).replace(/[^A-Za-z0-9._:-]/g, "").slice(0, 60);
    try { var v = win.sessionStorage.getItem(k); if (!v) { v = rand(); win.sessionStorage.setItem(k, v); } return v; } catch (e) { return rand(); }
  }
  function idemDone(item) { try { win.sessionStorage.removeItem("sabyor_vf_idem_" + String(item).replace(/[^A-Za-z0-9._:-]/g, "").slice(0, 60)); } catch (e) { /* لا شيء */ } }

  /* ───── الشبكة عبر وسيط المنصة ───── */
  function classify(http, j) {                                          // → {kind: ok|disabled|error, data, status}
    if (http === 404 || http === 401 || http === 403 || http === 503) return { kind: "disabled", status: http };
    if (http === 400 && j && j.error === "path_not_allowed") return { kind: "disabled", status: http };            // وسيط حي لم يُحدَّث بعد: لا يعرف المسار
    if (http !== 200 || !j || j.ok !== true) return { kind: "error", status: http };
    var st = Number(j.status);
    if (st >= 200 && st < 300) return { kind: "ok", data: j.data && typeof j.data === "object" ? j.data : {}, status: st };
    if (st === 401 || st === 403 || st === 404 || st === 503) return { kind: "disabled", status: st };
    return { kind: "error", status: st };
  }
  function proxy(method, path, body, idem) {
    return A.session().then(function (s) {
      if (!s) return { kind: "signedout" };
      var b = { method: method, path: path }; if (body) b.body = body; if (idem) b.idempotencyKey = idem;
      return fetch(A.api + "/functions/v1/sabyor-apps-proxy", {
        method: "POST", headers: { "apikey": A.meta("sabyor-key"), "Authorization": "Bearer " + s.access_token, "Content-Type": "application/json" },
        body: JSON.stringify(b), cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"
      }).then(function (r) {
        return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } var c = classify(r.status, j); c.email = s.email || ""; return c; });
      }, function () { return { kind: "net" }; });
    }, function () { return { kind: "net" }; });
  }

  function mount(host) {
    var compact = host.getAttribute("data-appcard") === "compact", busy = false;
    var LOGIN = host.getAttribute("data-login") || "", WA = host.getAttribute("data-wa") || "", PLANS = host.getAttribute("data-plans") || "";
    var fallback = Array.prototype.map.call(host.childNodes, function (n) { return n.cloneNode(true); });   // محتوى الاحتياط الثابت من البناء (حالة «غير مسجَّل»)، لا بيانات خادم
    function state(s) { host.setAttribute("data-state", s); }
    function clear() { host.textContent = ""; }
    function msg(text, kind) { var p = el("p", "ac-msg" + (kind ? " " + kind : ""), text); p.setAttribute("role", kind === "err" ? "alert" : "status"); return p; }
    function waLink(cls) { var a = el("a", cls || "btn ghost sm", T.wa); a.href = WA; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; }
    function retryBtn() { var b = el("button", "btn ghost sm", T.retry); b.type = "button"; b.setAttribute("data-ac-retry", "1"); b.addEventListener("click", load); return b; }

    function signedOut() {
      state("signedout"); clear(); fallback.forEach(function (n) { host.appendChild(n.cloneNode(true)); });     // fallback من بناء الصفحة نفسه (ثابت)
      if (LOGIN) { var a = host.querySelector("[data-ac-fb]"); if (a) a.setAttribute("href", LOGIN); }
    }
    function disabled() {
      state("disabled"); clear(); host.appendChild(msg(T.disabled, "warn"));
      var act = el("div", "ac-act"); act.appendChild(waLink("btn primary sm")); host.appendChild(act);
    }
    function failed(net) {
      state("error"); clear(); host.appendChild(msg(net ? T.network : T.error, "err"));
      var act = el("div", "ac-act"); act.appendChild(retryBtn()); host.appendChild(act);
    }
    function loading() { state("loading"); clear(); host.appendChild(msg(T.loading)); }

    /* ───── نتيجة داخل البطاقة (رابط جاهز/خطأ) ───── */
    var out = null;
    function slot() { if (!out || !out.isConnected) { out = el("div", "ac-out"); out.setAttribute("aria-live", "polite"); host.appendChild(out); } return out; }
    function showLink(text, label, url) {
      var o = slot(); o.textContent = ""; o.appendChild(msg(text, "ok"));
      var a = el("a", "btn primary sm", label); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.setAttribute("data-ac-link", "1"); o.appendChild(a);
    }
    function showError(r) {
      if (r && r.kind === "disabled") { disabled(); return; }
      var o = slot(); o.textContent = ""; o.appendChild(msg(r && r.kind === "net" ? T.network : T.error, "err"));
    }
    /* نافذة تُفتح لحظة النقر (قبل الانتظار) كي لا يحجبها المتصفح؛ تُوجَّه إلى الرابط عند وصوله */
    function preopen() { try { var w = win.open("", "_blank"); if (w) { try { w.opener = null; } catch (e) { /* لا شيء */ } } return w; } catch (e) { return null; } }
    function goTo(w, u) { if (w && !w.closed) { try { w.location.replace(u); return true; } catch (e) { return false; } } return false; }
    function closeW(w) { try { if (w && !w.closed) w.close(); } catch (e) { /* لا شيء */ } }
    function setBtn(b, text, dis) { b.textContent = text; b.disabled = !!dis; }

    function openApp(btn) {
      if (busy) return; busy = true; setBtn(btn, T.opening, true); var w = preopen();
      proxy("POST", "/v1/verify/launch", {}).then(function (r) {
        var u = r.kind === "ok" && r.data ? safeUrl(r.data.launch_url) : null;
        if (u) { goTo(w, u); showLink(T.launchReady, T.launchOpen, u); } else { closeW(w); if (r.kind === "signedout") signedOut(); else showError(r); }
      }).then(function () { busy = false; if (btn.isConnected) setBtn(btn, T.open, false); }, function () { busy = false; closeW(w); if (btn.isConnected) setBtn(btn, T.open, false); });
    }
    function buy(btn, item) {
      if (busy) return; busy = true; setBtn(btn, T.buying, true); var w = preopen();
      proxy("POST", "/v1/verify/checkout", { item_id: item }, idemFor(item)).then(function (r) {
        var u = r.kind === "ok" && r.data ? safeUrl(r.data.pay_url) : null;
        if (u) { idemDone(item); goTo(w, u); showLink(T.payReady, T.payOpen, u); } else { closeW(w); if (r.kind === "signedout") signedOut(); else showError(r); }
      }).then(function () { busy = false; if (btn.isConnected) setBtn(btn, T.buy, false); }, function () { busy = false; closeW(w); if (btn.isConnected) setBtn(btn, T.buy, false); });
    }

    function planLine(p) {
      var a = [fmt(T.days, Number(p.days) || 0), Number(p.ops_limit) > 0 ? fmt(T.ops, Number(p.ops_limit)) : T.opsFree];
      if (p.ccp) a.push(T.ccp); if (p.sms_layer) a.push(T.eccp); return a.join(" · ");
    }
    function pill(text, ok) { return el("span", "ac-pill " + (ok ? "ok" : "off"), text); }

    function render(d, email) {
      state("ready"); clear(); out = null;
      var ent = !!d.entitled, until = d.plan ? fmtDate(d.plan.expires_at != null ? d.plan.expires_at : d.plan.period_end) : "";
      if (!compact) {                                                  // المصغَّرة داخل بطاقة الكتالوج: الاسم والوصف فوقها أصلاً
        var head = el("div", "ac-head"); head.appendChild(el("h3", "ac-name", String(d.name || "SABYOR Verify")));
        head.appendChild(pill(T.available, true)); host.appendChild(head);
      }
      if (!compact && email) host.appendChild(el("p", "ac-user", fmt(T.signedInAs, email)));
      var sub = el("p", "ac-sub"); sub.appendChild(pill(ent ? T.subOn : T.subOff, ent));
      if (ent && until) sub.appendChild(el("span", "ac-until", fmt(T.until, until)));
      host.appendChild(sub);
      var act = el("div", "ac-act"), ob = el("button", "btn primary sm", T.open); ob.type = "button"; ob.setAttribute("data-ac-open", "1");
      ob.addEventListener("click", function () { openApp(ob); }); act.appendChild(ob);
      if (compact && !ent && PLANS) { var pa = el("a", "btn ghost sm", T.seePlans); pa.href = PLANS; act.appendChild(pa); }
      host.appendChild(act);
      if (!compact && !ent && d.plans && d.plans.length) {
        var box = el("div", "ac-plans"); box.appendChild(el("h4", "ac-ph", T.plans)); var ul = el("ul", "ac-pl");
        d.plans.forEach(function (p) {
          if (!p || !p.item_id) return;
          var li = el("li", "ac-plan"), tx = el("div", "ac-ptx"); tx.appendChild(el("strong", "", String(p.title || ""))); tx.appendChild(el("span", "", planLine(p)));
          var pr = el("div", "ac-price", fmt(T.price, Number(p.price) || 0)), b = el("button", "btn ghost sm", T.buy); b.type = "button"; b.setAttribute("data-ac-buy", String(p.item_id));
          b.addEventListener("click", function () { buy(b, String(p.item_id)); }); li.appendChild(tx); li.appendChild(pr); li.appendChild(b); ul.appendChild(li);
        });
        box.appendChild(ul); host.appendChild(box);
      }
      if (!compact) host.appendChild(el("p", "ac-note", T.billing));
    }

    function load() {
      if (!A.current()) { signedOut(); return; }                       // قراءة محلية فقط؛ لا طلب شبكة لزائر بلا جلسة
      loading();
      proxy("GET", "/v1/verify/app").then(function (r) {
        if (r.kind === "signedout") signedOut(); else if (r.kind === "ok") { if (r.data.available === false) disabled(); else render(r.data, r.email); } else if (r.kind === "disabled") disabled(); else failed(r.kind === "net");
      }, function () { failed(true); });
    }
    load();
  }
  hosts.forEach(mount);
})();
