/* يفتح مساحة عمل Product Scout على رابط صفحة التعريف نفسه (/apps/product-scout/#app) بلا تنقّل.
   مساحة العمل تحمل CSS عاماً، فنستبدل المستند كله بدل تضمينها داخل صفحة التعريف. حزمة sabyor.com فقط. */
(function () {
  "use strict";
  var P = "/assets/scout/";
  var TABS = /^#(app|disc|ana|saved|sup|packs|wallet|hist)$/;
  function lang() { var l = String(document.documentElement.lang || "ar").slice(0, 2); return /^(ar|fr|en)$/.test(l) ? l : "ar"; }
  function openApp() {
    var l = lang();
    try { localStorage.setItem("scout_lang", l); } catch (e) { }
    var t = { ar: "Product Scout — Sabyor", fr: "Product Scout — Sabyor", en: "Product Scout — Sabyor" }[l];
    document.open();
    document.write('<!doctype html><html lang="' + l + '" dir="' + (l === "ar" ? "rtl" : "ltr") + '"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + t + '</title><meta name="robots" content="noindex, nofollow">' +
      '<link rel="stylesheet" href="' + P + 'scout-workspace.css"><script src="' + P + 'scout-cfg.js"><\/script></head>' +
      '<body><div id="sw-root" aria-live="polite"></div><script src="' + P + 'scout-workspace.js"><\/script></body></html>');
    document.close();
  }
  if (TABS.test(location.hash)) {
    document.documentElement.style.visibility = "hidden";
    // بعد load (لا DOMContentLoaded): document.open يُجهض تحميل المستند الجاري، فلو سبق load لضاعت سكربتات المستند الجديد أحياناً
    var go = function () { setTimeout(openApp, 0); };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go);
  }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href="#app"]') : null;
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    try { history.replaceState(null, "", location.pathname + location.search + "#app"); } catch (x) { }
    openApp();
  });
})();
