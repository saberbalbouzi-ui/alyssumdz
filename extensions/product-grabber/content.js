/* زر عائم صغير على المواقع المدعومة: يقرأ الصفحة المفتوحة بدالة srcGrab (grab.js نسخة من assets/js/src-grab.js) ويفتح لوحتك بـ #src=… .
   رابط اللوحة يُسأل مرة واحدة ويُحفظ في chrome.storage؛ Shift+نقر على الزر يغيّره. لا اتصال بأي خادم: البيانات تنتقل بين تبويبين في متصفحك فقط. */
(function () {
  if (window.__srcGrabBtn || typeof srcGrab !== "function") return; window.__srcGrabBtn = 1;
  var b = document.createElement("button"); b.type = "button"; b.textContent = "إلى الماسح";
  b.style.cssText = "position:fixed;left:14px;bottom:14px;z-index:2147483647;background:#e2fe17;color:#1f2123;border:0;border-radius:14px;padding:10px 16px;font:700 14px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3);cursor:pointer";
  var ask = function (reset, cb) {
    chrome.storage.local.get("adminUrl", function (r) {
      var u = r && r.adminUrl;
      if (!u || reset) { u = prompt("رابط لوحة التحكم (مثال: https://alyssumdz.com/admin.html)", u || "https://"); if (!u) return; if (!/^https:\/\/[^\s"'<>]+$/i.test(u)) { alert("الرابط غير صالح"); return; } chrome.storage.local.set({ adminUrl: u }); }
      cb(u);
    });
  };
  b.addEventListener("click", function (e) {
    ask(e.shiftKey, function (u) {
      try { var o = srcGrab(document, location), s = btoa(unescape(encodeURIComponent(JSON.stringify(o)))); window.open(u.split("#")[0] + "#src=" + encodeURIComponent(s), "_blank"); } catch (x) { alert("تعذّر التقاط الصفحة"); }
    });
  });
  document.documentElement.appendChild(b);
})();
