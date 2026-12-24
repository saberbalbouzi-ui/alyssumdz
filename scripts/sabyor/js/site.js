/* Sabyor — interactions (no libraries). Progressive enhancement: the page is fully readable without JS. */
(function () {
  "use strict";
  var doc = document, root = doc.documentElement;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* sticky header state */
  var hdr = $("#hdr");
  function onScroll() { if (hdr) hdr.classList.toggle("stuck", window.scrollY > 12); }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* mobile menu */
  var btn = $(".menu-btn"), panel = $("#panel");
  function setMenu(open) {
    if (!btn || !panel) return;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.setAttribute("aria-label", open ? btn.dataset.close : btn.dataset.open);
    panel.classList.toggle("open", open);
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    panel.inert = !open;
    root.style.overflow = open ? "hidden" : "";
    if (open) {
      var first = $("a", panel);
      if (first) setTimeout(function () { first.focus(); }, 60);
    } else if (doc.activeElement && panel.contains(doc.activeElement)) {
      btn.focus();
    }
  }
  if (btn && panel) {
    panel.inert = true;
    btn.addEventListener("click", function () { setMenu(btn.getAttribute("aria-expanded") !== "true"); });
    $$("a", panel).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    doc.addEventListener("keydown", function (e) {
      if (String(e.key || "") === "Escape" && btn.getAttribute("aria-expanded") === "true") setMenu(false);
    });
    window.matchMedia("(min-width:1081px)").addEventListener("change", function (m) { if (m.matches) setMenu(false); });
  }

  /* ترويسة تتكيّف: إن ضاق الصف عن روابطه (لغة أطول، رابط Apps، حساب مسجَّل…) يُضاف html.hmin فتُطوى القائمة إلى زر القائمة (CSS) بدل تداخل/التفاف */
  var hin = hdr && $(".in", hdr), fitQ = 0;
  function fit() {
    fitQ = 0;
    if (!hin) return;
    root.classList.remove("hmin");
    if (hin.scrollWidth > hin.clientWidth + 1) root.classList.add("hmin");
    if (btn && panel && btn.getAttribute("aria-expanded") === "true" && getComputedStyle(btn).display === "none") setMenu(false);
  }
  function fitSoon() { if (!fitQ) fitQ = requestAnimationFrame(fit); }
  if (hin) {
    fit();
    window.addEventListener("resize", fitSoon);
    window.addEventListener("load", fitSoon);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fitSoon);
    if (window.MutationObserver) new MutationObserver(fitSoon).observe($(".actions", hdr) || hdr, { childList: true, subtree: true, attributes: true, characterData: true, attributeFilter: ["hidden", "class"] });
  }

  /* reveal on scroll */
  var rv = $$(".rv");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    rv.forEach(function (n) { io.observe(n); });
  } else {
    rv.forEach(function (n) { n.classList.add("in"); });
  }

  /* scroll-spy + current section (used by the language switcher to preserve position) */
  var current = "";
  var spyLinks = $$("[data-spy]");
  var secEls = ["services", "work", "approach", "why", "faq", "contact"].map(function (i) { return doc.getElementById(i); }).filter(Boolean);
  function spy() {
    var y = window.scrollY + window.innerHeight * 0.32, cur = "";
    secEls.forEach(function (s) { if (s.getBoundingClientRect().top + window.scrollY <= y) cur = s.id; });
    if (window.scrollY < 200) cur = "";
    current = cur;
    spyLinks.forEach(function (a) { a.classList.toggle("on", a.dataset.spy === cur); });
  }
  spy();
  window.addEventListener("scroll", spy, { passive: true });
  window.addEventListener("resize", spy);

  /* arriving with a #section (e.g. from the language switcher): jump there once layout and fonts settle */
  function jumpHash() {
    if (!location.hash || location.hash.length < 2) return;
    var t = doc.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t) t.scrollIntoView({ behavior: "instant", block: "start" });
  }
  if (location.hash) {
    jumpHash();
    window.addEventListener("load", jumpHash);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(jumpHash);
  }

  /* language switcher: keep the section the visitor is reading */
  $$("[data-lang-link]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (a.getAttribute("aria-current") === "true") { e.preventDefault(); return; }
      var h = current || (location.hash && location.hash.length > 1 ? location.hash.slice(1) : "");
      if (h) { e.preventDefault(); location.href = a.getAttribute("href").replace(/#.*$/, "") + "#" + h; }
    });
  });

  /* service CTA pre-selects the service in the form */
  $$("[data-service]").forEach(function (a) {
    a.addEventListener("click", function () {
      var s = $("#f-service");
      if (!s) return;
      for (var i = 0; i < s.options.length; i++) if (s.options[i].value === a.dataset.service) { s.selectedIndex = i; break; }
    });
  });

  /* contact form */
  var form = $("#contact-form"), cfgEl = $("#form-cfg");
  if (form && cfgEl) {
    var cfg = JSON.parse(cfgEl.textContent), ok = $("#form-ok"), sum = $("#form-summary"), pre = $("#ok-msg"), live = $("#ok-live");
    var emailRx = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, hostRx = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
    var names = ["name", "email", "service", "message", "company", "website"], optional = { company: 1, website: 1 }, more = $("#more");
    var val = function (n) { var el = form.elements[n]; return el ? String(el.value || "").trim() : ""; };
    var normSite = function (v) {
      if (!v) return "";
      var u = /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : "https://" + v;
      try { var x = new URL(u); return /^https?:$/.test(x.protocol) && hostRx.test(x.hostname) ? x.href : null; } catch (e) { return null; }
    };
    var check = function (n) {
      var v = val(n), bad;
      if (n === "email") bad = !emailRx.test(v);
      else if (optional[n]) bad = n === "website" && v !== "" && normSite(v) === null;
      else bad = v === "";
      var el = form.elements[n], er = $("#err-" + n);
      if (el) el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (er) {
        er.classList.toggle("show", bad);
        if (n === "email") er.textContent = v === "" ? cfg.errors.required : cfg.errors.email;
      }
      return !bad;
    };
    names.forEach(function (n) {
      var el = form.elements[n];
      if (!el) return;
      el.addEventListener("blur", function () { if (el.dataset.touched || val(n) !== "") { el.dataset.touched = "1"; check(n); } });
      var again = function () { if (el.getAttribute("aria-invalid") === "true") check(n); };
      el.addEventListener("input", again);
      el.addEventListener("change", again);
    });
    var message = function () {
      var L = cfg.labels, lines = [cfg.intro, ""];
      ["name", "email", "company", "website", "service", "message"].forEach(function (k) {
        var v = k === "website" ? (normSite(val(k)) || "") : val(k);
        if (v) lines.push(L[k] + ": " + v);
      });
      return lines.join("\n");
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var bad = names.filter(function (n) { form.elements[n].dataset.touched = "1"; return !check(n); });
      sum.classList.toggle("show", bad.length > 0);
      if (bad.length) { if (more && optional[bad[0]]) more.open = true; form.elements[bad[0]].focus(); return; }
      var msg = message();
      pre.textContent = msg;
      $("#ok-wa").href = "https://wa.me/" + cfg.wa + "?text=" + encodeURIComponent(msg);
      $("#ok-mail").href = "mailto:" + cfg.email + "?subject=" + encodeURIComponent(cfg.subject + (val("company") ? " — " + val("company") : "")) + "&body=" + encodeURIComponent(msg);
      form.style.display = "none";
      ok.classList.add("show");
      live.textContent = "";
      ok.focus();
    });
    $("#ok-edit").addEventListener("click", function () {
      ok.classList.remove("show");
      form.style.display = "";
      form.elements.name.focus();
      if (more && (val("company") || val("website"))) more.open = true;
    });
    $("#ok-copy").addEventListener("click", function () {
      var t = pre.textContent;
      var done = function () { live.textContent = cfg.copied; };
      var fallback = function () {
        var ta = doc.createElement("textarea");
        ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
        doc.body.appendChild(ta); ta.select();
        try { doc.execCommand("copy"); done(); } catch (er) { /* leave the visible message selectable */ }
        ta.remove();
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
    });
  }
})();

/* معاينات حيّة (صفحة /ecommerce/): (1) نموذج الطلب داخل إطار الهاتف: تبقى اللقطة حتى يجهز النموذج الحقيقي فعلاً (وإن تعذّر التحميل تبقى)،
   (2) زر «معاينة» القالب يفتح نافذة بإطار حيّ (هاتف/حاسوب)؛ بلا JS أو بلا <dialog> يفتح الرابط الصفحة التجريبية في تبويب. الإطاران من الأصل نفسه (demo/). */
(function () {
  "use strict";
  var doc = document;
  Array.prototype.forEach.call(doc.querySelectorAll("[data-live]"), function (box) {
    var f = box.querySelector("iframe"); if (!f) return;
    var done = false, t0 = Date.now();
    function ready() {
      try {
        var d = f.contentDocument, w = f.contentWindow; if (!(w && w.__DEMO && d)) return false;
        if (box.getAttribute("data-live") === "landing") {       // صفحة الهبوط: النموذج الحقيقي داخل إطارها الداخلي يجب أن يظهر فعلاً
          var inner = d.querySelector("iframe.pb-ofr"), id = inner && inner.contentDocument; return !!(id && id.querySelector("#offers .offer"));
        }
        return !!d.querySelector("#offers .offer");
      } catch (e) { return false; }
    }
    function fit() {       // نموذج الطلب: ارتفاع الإطار = ارتفاع النموذج كاملاً (يتبع فتح خانة الموقع وتغيّر العرض)
      try {
        var d = f.contentDocument, s = box.querySelector(".live-s"); if (!d || !d.body || !s) return;
        var h = Math.ceil(d.body.getBoundingClientRect().height); if (h < 300) return;
        s.style.height = (h + (s.offsetHeight - s.clientHeight)) + "px";
      } catch (e) { }
    }
    function check() {
      if (done) return;
      if (ready()) {
        done = true; box.classList.add("is-live");
        if (box.getAttribute("data-live") === "form") {
          fit(); try { if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(f.contentDocument.body); else setInterval(fit, 700); } catch (e) { }
        }
        return;
      }
      if (Date.now() - t0 < 15000) setTimeout(check, 250);
    }
    f.addEventListener("load", function () { t0 = Date.now(); check(); });
  });

  var openers = doc.querySelectorAll("[data-demo-open]");
  if (!openers.length || typeof HTMLDialogElement === "undefined") return;
  var dlg, fr, ttl, nt, bPh, bDe, ld, last;
  function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; }
  function dev(k) {
    dlg.setAttribute("data-dev", k);
    bPh.setAttribute("aria-pressed", k === "phone" ? "true" : "false"); bDe.setAttribute("aria-pressed", k === "phone" ? "false" : "true");
  }
  function build(b) {
    dlg = el("dialog", "demo-dlg"); dlg.setAttribute("aria-label", b.getAttribute("data-title"));
    var bar = el("div", "demo-bar"); ttl = el("strong", "", b.getAttribute("data-title"));
    var g = el("div", "demo-dev"); g.setAttribute("role", "group");
    bPh = el("button", "", b.getAttribute("data-phone")); bPh.type = "button"; bDe = el("button", "", b.getAttribute("data-desktop")); bDe.type = "button";
    g.appendChild(bPh); g.appendChild(bDe);
    nt = el("a", "demo-nt", b.getAttribute("data-newtab")); nt.target = "_blank"; nt.rel = "noopener";
    var x = el("button", "demo-x", b.getAttribute("data-close")); x.type = "button";
    bar.appendChild(ttl); bar.appendChild(g); bar.appendChild(nt); bar.appendChild(x);
    var body = el("div", "demo-body"); fr = el("iframe", "demo-frame"); fr.setAttribute("referrerpolicy", "no-referrer"); fr.title = b.getAttribute("data-frame");
    ld = el("div", "demo-ld"); ld.setAttribute("aria-hidden", "true"); ld.appendChild(el("i")); body.appendChild(ld);   // مؤشر تحميل حتى يجهز الإطار (لا شاشة فارغة)
    fr.addEventListener("load", function () { dlg.classList.remove("loading"); });
    body.appendChild(fr); dlg.appendChild(bar); dlg.appendChild(body); doc.body.appendChild(dlg);
    bPh.addEventListener("click", function () { dev("phone"); }); bDe.addEventListener("click", function () { dev("desktop"); });
    x.addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", function () { fr.removeAttribute("src"); if (last) last.focus(); });
  }
  var warmed = {};
  function warm(b) { var h = b.getAttribute("href"); if (!h || warmed[h]) return; warmed[h] = 1; var l = doc.createElement("link"); l.rel = "prefetch"; l.href = h; l.as = "document"; doc.head.appendChild(l); }   // تسخين صفحة المعاينة قبل النقر (مرور/لمس/اقتراب)
  Array.prototype.forEach.call(openers, function (b) {
    ["pointerenter", "touchstart", "focus"].forEach(function (ev) { b.addEventListener(ev, function () { warm(b); }, { passive: true, once: true }); });
    if ("IntersectionObserver" in window) { var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { warm(b); io.disconnect(); } }); }, { rootMargin: "300px" }); io.observe(b); }
    b.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); last = b;
      if (!dlg) build(b);
      ttl.textContent = b.getAttribute("data-title"); dlg.setAttribute("aria-label", b.getAttribute("data-title")); fr.title = b.getAttribute("data-frame");   // كل زر بعنوانه (صفحة هبوط أو قالب متجر)
      nt.href = b.href; dlg.classList.add("loading"); fr.src = b.href; dev("phone");
      dlg.showModal();
    });
  });
})();
