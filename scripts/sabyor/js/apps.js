/* SABYOR APPS — تفاعل خفيف: تصفية التطبيقات بالتصنيف + إغلاق قائمة اللغة. الصفحة كاملة القراءة بدونه. */
(function () {
  "use strict";
  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };

  /* قائمة اللغة: إغلاق عند النقر خارجها أو Escape */
  var lang = $(".a-lang");
  if (lang) {
    doc.addEventListener("click", function (e) { if (lang.open && !lang.contains(e.target)) lang.open = false; });
    doc.addEventListener("keydown", function (e) { if (String(e.key || "") === "Escape" && lang.open) { lang.open = false; var s = $("summary", lang); if (s) s.focus(); } });
  }

  /* تصفية بطاقات التطبيقات بالتصنيف */
  var grid = $("[data-grid]");
  if (!grid) return;
  var cards = $$(".a-card", grid), cats = $$(".a-cat"), title = $("[data-title]"), empty = $("[data-empty]"), reset = $("[data-reset]");
  function show(cat) {
    var n = 0;
    cards.forEach(function (c) { var on = !cat || c.dataset.cat === cat; c.hidden = !on; if (on) n++; });
    cats.forEach(function (b) { var on = b.dataset.cat === cat; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    if (title) {
      var name = "";
      cats.forEach(function (b) { if (b.dataset.cat === cat) name = (b.textContent || "").trim(); });
      title.textContent = cat ? title.dataset.one + (name ? " — " + name : "") : title.dataset.all;
    }
    if (empty) empty.hidden = n !== 0;
  }
  cats.forEach(function (b) {
    b.addEventListener("click", function () {
      var already = b.getAttribute("aria-pressed") === "true";
      show(already ? "" : b.dataset.cat);
      var g = $("#apps"); if (g && g.scrollIntoView && !already) g.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  if (reset) reset.addEventListener("click", function (e) {
    show("");
    cats.forEach(function (b, i) { b.classList.toggle("on", i === 0); });   /* الحالة الابتدائية كما في التصميم: أول تصنيف مُبرَز دون تصفية */
    if (location.hash === "#apps") e.preventDefault();
    var g = $("#apps"); if (g && g.scrollIntoView) g.scrollIntoView({ behavior: "smooth", block: "start" });
  });
})();
