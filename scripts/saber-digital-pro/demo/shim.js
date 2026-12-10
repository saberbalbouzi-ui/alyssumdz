/* معاينة تجريبية: جدار حماية يُحمَّل قبل أي سكربت في صفحات المعاينة (form-*.html وtpl-*.html).
   الضمانات: (1) لا طلب شبكة إلا GET لملف داخل مجلد المعاينة نفسه؛ أي POST أو طلب خارجي أو واجهة برمجية (api/rest) يُستبدل برد وهمي ولا يغادر الصفحة.
   (2) التخزين (localStorage/sessionStorage/cookie) في الذاكرة فقط فلا يتسرّب شيء إلى موقع المنصة ولا يتأثر به.
   (3) window.open/sendBeacon/WebSocket/EventSource معطّلة، والروابط الخارجية والداخلية خارج الصفحة تعرض تنبيهاً بدل التنقّل.
   (4) عند «إرسال» الطلب يظهر شريط واضح: معاينة تجريبية، لم يُرسَل أي طلب. */
(function () {
  "use strict";
  var DEMO = window.__DEMO = { blocked: [], posts: 0, submitted: false, lang: document.documentElement.getAttribute("data-demo-lang") === "fr" ? "fr" : "ar" };
  var FR = DEMO.lang === "fr";
  var TXT = FR
    ? { pill: "Aperçu de démonstration", sent: "Aperçu de démonstration : aucune commande réelle n'a été envoyée", link: "Aperçu de démonstration : les liens sont désactivés" }
    : { pill: "معاينة تجريبية", sent: "معاينة تجريبية: لم يُرسَل أي طلب حقيقي", link: "معاينة تجريبية: الروابط معطّلة" };
  var DIR = location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, "");

  /* 1) تخزين في الذاكرة فقط */
  function mem() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, clear: function () { m = {}; },
      key: function (i) { return Object.keys(m)[i] || null; }, get length() { return Object.keys(m).length; }
    };
  }
  try { Object.defineProperty(window, "localStorage", { value: mem(), configurable: true }); } catch (e) { }
  try { Object.defineProperty(window, "sessionStorage", { value: mem(), configurable: true }); } catch (e) { }
  try { Object.defineProperty(document, "cookie", { get: function () { return ""; }, set: function () { }, configurable: true }); } catch (e) { }

  /* 2) جدار الشبكة */
  function abs(u) { try { return new URL(u, location.href).href; } catch (e) { return String(u); } }
  function okGet(a) { return a.indexOf(DIR) === 0 && !/\/(api|rest)\//.test(a) && !/[?&]r=/.test(a); }
  function block(kind, a) { DEMO.blocked.push(kind + " " + a); if (kind !== "GET") DEMO.posts++; }
  function lang(a) { return FR ? a.replace("assets/data/store.json", "assets/data/store-fr.json") : a; }
  var FAKE = '{"ok":true,"demo":true}';
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  if (realFetch) {
    window.fetch = function (input, init) {
      var a = abs(typeof input === "string" ? input : (input && input.url) || ""), m = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (m !== "GET" || !okGet(a)) {
        block(m, a); if (m !== "GET") submitted(a);
        return Promise.resolve(new Response(FAKE, { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      return realFetch(lang(a), init);
    };
  }
  if (window.XMLHttpRequest) {
    var xo = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u) {
      var a = abs(u), meth = String(m || "GET").toUpperCase(), args = [].slice.call(arguments);
      if (meth !== "GET" || !okGet(a)) { block(meth, a); if (meth !== "GET") submitted(a); args[0] = "GET"; args[1] = "data:application/json," + encodeURIComponent(FAKE); }
      else args[1] = lang(a);
      return xo.apply(this, args);
    };
  }
  navigator.sendBeacon = function (u) { block("BEACON", abs(u)); return true; };
  window.open = function (u) {
    block("OPEN", abs(u || ""));
    return { closed: true, close: function () { }, focus: function () { }, location: { href: "", assign: function () { }, replace: function () { } }, document: { write: function () { }, close: function () { } } };
  };
  window.WebSocket = function () { block("WS", ""); throw new Error("demo"); };
  window.EventSource = function () { block("SSE", ""); throw new Error("demo"); };
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = function () { return Promise.reject(new Error("demo")); }; } catch (e) { }

  /* نموذج المعاينة يفتح مباشرة على المنتج التجريبي (وضع الإطار) */
  if (/\/form-[a-z]+\.html$/.test(location.pathname) && !/[?&]embed=1/.test(location.search)) {
    try { history.replaceState(null, "", location.pathname + "?p=leather-bag&embed=1"); } catch (e) { }
  }

  /* 3) واجهة: شارة «معاينة تجريبية» وشريط الإرسال وتنبيه الروابط */
  var pill, toastT, toastEl;
  function css() {
    var s = document.createElement("style");
    s.textContent = "#demo-pill{position:fixed;bottom:8px;inset-inline-end:8px;z-index:2147483000;max-width:calc(100% - 16px);padding:.32rem .8rem;border-radius:999px;background:#1f2123;color:#e9fe17;border:1px solid rgba(233,254,23,.55);font:700 13px/1.4 Cairo,system-ui,sans-serif;pointer-events:none;box-shadow:0 6px 20px rgba(0,0,0,.35)}"
      + "#demo-pill.sent{pointer-events:auto;top:0;bottom:auto;inset-inline:0;max-width:none;border-radius:0;background:#e9fe17;color:#1f2123;border:0;text-align:center;padding:.7rem 1rem;font-size:14px}"
      + "#demo-toast{position:fixed;bottom:52px;inset-inline:16px;margin-inline:auto;width:fit-content;max-width:calc(100% - 32px);z-index:2147483000;padding:.6rem 1rem;border-radius:12px;background:#1f2123;color:#fff;border:1px solid rgba(233,254,23,.55);font:600 13px/1.5 Cairo,system-ui,sans-serif;text-align:center;opacity:0;transform:translateY(8px);transition:opacity .2s,transform .2s;pointer-events:none}"
      + "#demo-toast.on{opacity:1;transform:none}@media(prefers-reduced-motion:reduce){#demo-toast{transition:none}}";
    if (window.top === window && /\/form-[a-z]+\.html$/.test(location.pathname)) s.textContent += "html.pb-embed,html.pb-embed body{background:#0b0d0c!important}html.pb-embed body{max-width:480px;margin-inline:auto!important;padding:12px!important}";   /* صفحة كاملة (خارج الإطار) */
    document.head.appendChild(s);
  }
  function ui() {
    if (pill) return;
    css();
    pill = document.createElement("div"); pill.id = "demo-pill"; pill.setAttribute("role", "status"); pill.setAttribute("aria-live", "polite"); pill.textContent = TXT.pill;
    toastEl = document.createElement("div"); toastEl.id = "demo-toast"; toastEl.setAttribute("role", "status");
    document.documentElement.appendChild(pill); document.documentElement.appendChild(toastEl);   /* تحت <html> لا <body>: وضع الإطار يُخفي أبناء body */
  }
  function toast(t) {
    ui(); toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove("on"); }, 2600);
  }
  function submitted(a) {
    if (/[?&]r=(hit|ping|view|visit)/.test(a)) return;       /* تحليلات الزيارة ليست طلباً */
    DEMO.submitted = true; ui(); pill.textContent = TXT.sent; pill.className = "sent";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ui); else ui();

  /* الروابط: لا تنقّل خارج الصفحة */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null; if (!a) return;
    var h = a.getAttribute("href") || "";
    if (h === "#" || (h.charAt(0) === "#" && h.indexOf("#demo") !== 0) || /^javascript:/i.test(h)) return;
    e.preventDefault(); e.stopPropagation(); toast(TXT.link);
  }, true);
  document.addEventListener("submit", function (e) { if (!e.defaultPrevented) e.preventDefault(); }, false);
})();
