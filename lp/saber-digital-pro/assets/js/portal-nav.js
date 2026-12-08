/* SABER DIGITAL PRO — رابط «دخول / حسابي» في ترويسة الصفحات العامة وقائمة الهاتف (يُحقن فقط حين يكون علم SDP_ACCOUNT مفعَّلاً عند البناء).
   يقرأ وجود الجلسة فقط (لا يقرأ رموزاً ولا يرسل شيئاً): إن وُجدت جلسة يصير الرابط «حسابي». */
(function () {
  "use strict";
  var links = document.querySelectorAll("[data-acct]"); if (!links.length) return;
  var has = false;
  ["localStorage", "sessionStorage"].forEach(function (k) {
    try { var s = JSON.parse(window[k].getItem("sdp_session") || "null"); if (s && s.access_token) has = true; } catch (e) { /* لا شيء */ }
  });
  Array.prototype.forEach.call(links, function (a) {
    a.textContent = a.getAttribute(has ? "data-l-my" : "data-l-in") || a.textContent;
    a.setAttribute("href", a.getAttribute(has ? "data-account" : "data-login") || a.getAttribute("href"));
  });
})();
