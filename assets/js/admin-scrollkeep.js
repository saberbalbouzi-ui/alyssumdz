/* منع «قفز الصفحة» في كل أقسام لوحة التحكم (قاعدة المنصة: لا شيء خاص بمتجر).
   سبب القفز: إعادة رسم قسم بـ innerHTML تُفرِغ الحاوية لحظة فيقصر ارتفاع الصفحة فيُقصّ التمرير إلى أعلى/أقل.
   الحل العام: أي innerHTML على عنصر كبير داخل #app يُثبَّت ارتفاعه (min-height) أثناء الاستبدال وإطارين بعده، ويُستعاد موضع تمرير الصفحة وقوائم التمرير الداخلية
   إلا إن انتقل المستخدم بين الأقسام قبل لحظات (Admin.tab) فيبقى سلوك الانتقال كما هو. أي scrollTo صريح بعد الرسم يغلب الاستعادة. */
(function () {
  if (window.__scrollKeep) return; window.__scrollKeep = 1;
  var d = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML"); if (!d || !d.set) return;
  window.__admTabAt = window.__admTabAt || 0;
  var app = null, MIN_H = 160;
  function path(n, root) { var p = []; while (n && n !== root) { var par = n.parentNode; if (!par) return null; p.unshift(Array.prototype.indexOf.call(par.children, n)); n = par; } return p; }
  function at(root, p) { var n = root; for (var i = 0; i < p.length; i++) { n = n && n.children[p[i]]; if (!n) return null; } return n; }
  function snapInner(el) { var out = []; try { var all = el.querySelectorAll("*"), cap = 4000; for (var i = 0; i < all.length && i < cap; i++) { var x = all[i]; if ((x.scrollTop > 0 || x.scrollLeft > 0) && x.scrollHeight > x.clientHeight + 2 || x.scrollLeft > 0) { var p = path(x, el); if (p) out.push([p, x.scrollTop, x.scrollLeft]); } } } catch (e) { } return out; }
  function skip(el) { return !!(el.closest && el.closest("[data-noscrollkeep],.modal-bg,#pb-app,#spv,.pbx-root")); }
  Object.defineProperty(Element.prototype, "innerHTML", { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) {
    var el = this, lock = false, y = 0, h = 0, inner = null;
    try {
      app = app || document.getElementById("app");
      if (Date.now() - window.__admTabAt > 400 && el.isConnected && app && app !== el && app.contains(el) && !skip(el)) { h = el.offsetHeight; if (h >= MIN_H) { lock = true; y = window.scrollY; inner = snapInner(el); if (el.__skT == null) { el.__skPrev = el.style.minHeight; el.__skAC = el.style.alignContent; } el.style.minHeight = h + "px"; if (/grid/.test(getComputedStyle(el).display)) el.style.alignContent = "start"; }   /* شبكة بحدّ أدنى للارتفاع تمدّد صفوفها فتكبر الأزرار والبطاقات ثم تنكمش عند فكّ التثبيت (قفزة) */ }
    } catch (e) { lock = false; }
    d.set.call(el, v);
    if (!lock) return;
    try {
      if (Date.now() - window.__admTabAt > 400) {
        inner.forEach(function (s) { var t = at(el, s[0]); if (t) { if (s[1]) t.scrollTop = s[1]; if (s[2]) t.scrollLeft = s[2]; } });
        if (Math.abs(window.scrollY - y) > 2) window.scrollTo(window.scrollX, y);
      }
      /* التثبيت يبقى 1.2 ث: الرسم على خطوتين (هيكل ثم بيانات بعد جلب) لا يُقصّ فيه التمرير بينهما؛ ويُجدَّد مع كل رسم جديد */
      if (el.__skT != null) clearTimeout(el.__skT);
      el.__skT = setTimeout(function () { el.style.minHeight = el.__skPrev || ""; el.style.alignContent = el.__skAC || ""; el.__skT = null; }, 1200);
    } catch (e) { }
  } });
})();
