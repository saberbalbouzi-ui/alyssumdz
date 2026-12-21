/* معاينة نموذج الطلب في صفحة /ecommerce/ — تعديلات عرض فقط فوق نموذج المتجر الحقيقي (نصوص العروض وعناوين الأقسام). */
(function () {
  "use strict";
  var fr = document.documentElement.getAttribute("data-demo-lang") === "fr";
  var T = fr
    ? { two: "Commandez 2 pièces", gift: "La 3e offerte", offers: "Choisissez votre offre", coupon: "Code promo", loc: "Votre position" }
    : { two: "اطلب قطعتين", gift: "الثالثة هدية", offers: "اختر عرضك", coupon: "كود الخصم", loc: "الموقع" };
  function title(before, key) {
    if (!before || before.getAttribute("data-dt") === key || (before.previousElementSibling && before.previousElementSibling.getAttribute("data-dt-t") === key)) return;
    var h = document.createElement("div"); h.className = "dt-title"; h.setAttribute("data-dt-t", key); h.textContent = T[key];
    before.setAttribute("data-dt", key); before.parentNode.insertBefore(h, before);
  }
  function labels() {
    var c = document.querySelectorAll("#offers .offer .q"), i;
    for (i = 0; i < c.length; i++) { var want = i === 1 ? T.two : i === 2 ? T.gift : null; if (want && c[i].textContent !== want) c[i].textContent = want; }
    var b = document.querySelectorAll(".os-off"); for (i = 0; i < b.length; i++) { var s = b[i].querySelector("span > span"); var w2 = i === 1 ? T.two : i === 2 ? T.gift : null; if (s && w2 && s.firstChild && s.firstChild.nodeType === 3 && s.firstChild.nodeValue !== w2) s.firstChild.nodeValue = w2; }
  }
  var busy = false;
  function run() {
    if (busy) return; busy = true;
    try {
      labels();
      var o = document.getElementById("offers"); if (o && o.querySelector(".offer")) title(o.style.display === "none" ? document.querySelector(".os-offs") || o : o, "offers");
      var ci = document.getElementById("prod-coupon-input"); title(ci && ci.parentElement, "coupon");
      title(document.querySelector(".gp"), "loc");
    } catch (e) { }
    busy = false;
  }
  function start() { run(); try { new MutationObserver(function () { run(); }).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (e) { } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
