/* رأس الصفحات المفتوحة خارج القائمة الجانبية (قاعدة دائمة): كل صفحة تُفتح من جرس أو شارة أو زر (لا من القائمة) يعلوها اسمها وزر «رجوع» يعيدك إلى الصفحة التي كنت فيها وإلى موضع التمرير نفسه.
   صفحة جديدة بهذا النمط: أضف معرّف تبويبها واسمها إلى TITLES هنا (مشتركة لكل العملاء: لا شيء خاص بمتجر). */
const AdminPageHead = (() => {
  const TITLES = { alerts: "التنبيهات", pending: "تعديلات بانتظار التأكيد" };
  const from = {};      /* تبويب → { t, btn, y } حيث كنا قبل فتحه */
  const $ = id => document.getElementById(id);
  const visibleTab = () => { const e = [...document.querySelectorAll('[id^="tab-"]')].find(x => /^tab-[a-z0-9]+$/.test(x.id) && !x.classList.contains("hidden")); return e ? e.id.slice(4) : "home"; };
  function css() {
    if ($("pghead-css")) return; const st = document.createElement("style"); st.id = "pghead-css";
    st.textContent = ".pghead{display:flex;align-items:center;gap:.8rem;margin:0 0 1rem}.pghead h2{margin:0;font-size:1.4rem;font-weight:900;flex:1 1 auto}.pghead .small{display:inline-flex;align-items:center;gap:.35rem;flex:none}";
    document.head.appendChild(st);
  }
  function mount(t) {
    const host = $("tab-" + t); if (!host) return; css(); let h = host.querySelector(":scope > .pghead");
    if (!h) { h = document.createElement("div"); h.className = "pghead"; h.innerHTML = '<button type="button" class="small gray" data-pgback aria-label="رجوع"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span>رجوع</span></button><h2></h2>'; host.insertBefore(h, host.firstChild); h.querySelector("[data-pgback]").addEventListener("click", () => back(t)); }
    h.querySelector("h2").textContent = TITLES[t];
  }
  function back(t) {
    const f = from[t] || { t: "home" }; const A = typeof Admin !== "undefined" ? Admin : null; if (!A) return;
    A.tab(f.t || "home", f.btn || undefined); if (f.y != null) { [250, 700].forEach(ms => setTimeout(() => window.scrollTo(0, f.y), ms)); }
  }
  function hook() {
    if (typeof Admin === "undefined" || !Admin.tab || Admin.__pgHook) return false; Admin.__pgHook = 1; const orig = Admin.tab;
    Admin.tab = function (t, btn) {
      const cur = visibleTab(); if (TITLES[t] && cur !== t && !TITLES[cur]) { const b = document.querySelector(".nav-btn.on"); from[t] = { t: cur, btn: b || undefined, y: window.scrollY }; }
      const r = orig.call(this, t, btn);
      try { if (TITLES[t]) { mount(t); const s = $("sec-title"); if (s) s.textContent = TITLES[t]; } } catch (e) { }
      return r;
    };
    return true;
  }
  (function init() { let k = 0; const t = setInterval(() => { if (hook() || ++k > 60) clearInterval(t); }, 500); hook(); })();
  return { TITLES, mount, back, _from: from };
})();
window.AdminPageHead = AdminPageHead;
