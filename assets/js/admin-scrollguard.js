/* حارس التمرير (مشترك لكل الصفحات): إعادة رسم قسم بـinnerHTML (تحديث دوري، إلغاء/تغيير حالة، مزامنة…) تُفرغ القسم لحظةً فيتقلّص ارتفاع الصفحة وتقفز إلى الأعلى أو تتحرك.
   نثبّت ارتفاع القسم المُعاد رسمه ثم نعيد موضع التمرير بعد الرسم (ولنصف ثانية إن تأخّر تحميل صور/خطوط)، ما لم يلمس المستخدم الشاشة أو يطلب الكود تمريراً مقصوداً (انتقال، scrollTo، scrollIntoView). لا يمسّ العناصر الصغيرة ولا ما خارج الصفحة. */
(function () {
  if (window.__scrollGuard) return; window.__scrollGuard = 1;
  var d = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML"); if (!d || !d.set) return;
  var own = 0, prog = 0, user = 0, now = function () { return (window.performance && performance.now()) || Date.now(); };
  /* تمرير مقصود من الكود يُسجَّل فلا نعارضه */
  function wrap(obj, name) { var o = obj[name]; if (typeof o !== "function") return; obj[name] = function () { if (!own) prog = now(); return o.apply(this, arguments); }; }
  wrap(window, "scrollTo"); wrap(window, "scrollBy"); wrap(Element.prototype, "scrollIntoView");
  ["wheel", "touchstart", "touchmove", "pointerdown", "keydown"].forEach(function (t) { window.addEventListener(t, function () { user = now(); }, { capture: true, passive: true }); });
  function restore(y, t0, n) {
    if (prog > t0) return;                                    // تمرير مقصود بعد الرسم
    if (user > t0 && n > 0) return;                           // المستخدم يتحكم الآن
    if (Math.abs(window.scrollY - y) > 1) { own = 1; try { window.scrollTo(window.scrollX, y); } finally { own = 0; } }
  }
  Object.defineProperty(Element.prototype, "innerHTML", {
    configurable: true, enumerable: d.enumerable, get: d.get,
    set: function (v) {
      var el = this, y = 0;
      try { y = window.scrollY; if (y < 60 || !el.isConnected || el.childElementCount < 3 || el === document.body || el === document.documentElement || /^(SELECT|TABLE|TBODY|UL|OL|DATALIST)$/.test(el.tagName) && el.childElementCount < 8) { d.set.call(el, v); return; } } catch (e) { d.set.call(el, v); return; }
      var h = el.offsetHeight, ph = el.style.minHeight, t0 = now(); if (h < 120) { d.set.call(el, v); return; }
      el.style.minHeight = h + "px";
      try { d.set.call(el, v); } finally {
        restore(y, t0, 0);
        requestAnimationFrame(function () { el.style.minHeight = ph; restore(y, t0, 1); });
        setTimeout(function () { restore(y, t0, 1); }, 350);
      }
    }
  });
})();
