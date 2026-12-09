/* SABER DIGITAL PRO — سمة «مساحة عملك»: يُحمَّل متزامناً في head كي لا يومض اللون. auto|light|dark من التخزين المحلي (مفتاح sdp_theme)، والافتراضي auto = تفضيل النظام. */
(function () {
  "use strict";
  var t = "auto";
  try { var v = window.localStorage.getItem("sdp_theme"); if (v === "light" || v === "dark" || v === "auto") t = v; } catch (e) { /* التخزين غير متاح: يبقى auto */ }
  document.documentElement.setAttribute("data-theme", t);
})();
