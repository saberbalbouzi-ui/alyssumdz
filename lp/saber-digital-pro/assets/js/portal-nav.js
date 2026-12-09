/* SABER DIGITAL PRO — روابط الدخول في الصفحات العامة (تُحقن فقط حين يكون علم SDP_ACCOUNT مفعَّلاً عند البناء).
   يقرأ وجود الجلسة فقط (لا يرسل شيئاً ولا يتحقق عبر الشبكة؛ التحقق الفعلي في الصفحة المحمية نفسها):
   - رابط الترويسة: «دخول» بلا جلسة، «مواقعي» معها.
   - أزرار «إنشاء متجر» ([data-gate]): href الافتراضي = الدخول مع returnTo=sites (يعمل بلا JS)؛ مع جلسة صالحة تُبدَّل إلى «مواقعي» مباشرة دون طلب دخول. */
(function () {
  "use strict";
  var links = document.querySelectorAll("[data-acct]"), gates = document.querySelectorAll("[data-gate]");
  if (!links.length && !gates.length) return;
  var has = false, now = Math.floor(Date.now() / 1000);
  ["localStorage", "sessionStorage"].forEach(function (k) {
    try {
      var s = JSON.parse(window[k].getItem("sdp_session") || "null");
      if (s && s.access_token && (Number(s.expires_at) > now || s.refresh_token)) has = true;   // منتهية بلا refresh ⇒ لا جلسة
    } catch (e) { /* لا شيء */ }
  });
  Array.prototype.forEach.call(links, function (a) {
    a.textContent = a.getAttribute(has ? "data-l-my" : "data-l-in") || a.textContent;
    a.setAttribute("href", a.getAttribute(has ? "data-account" : "data-login") || a.getAttribute("href"));
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-acct-me]"), function (a) { a.hidden = !has; });
  if (has) Array.prototype.forEach.call(gates, function (a) { var u = a.getAttribute("data-sites"); if (u) a.setAttribute("href", u); });
})();
