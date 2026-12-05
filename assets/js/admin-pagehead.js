/* Page head for tabs opened outside the side menu (platform rule): title + "back" button returning to the previous tab and scroll position.
   New page of this kind: add its tab id and title to TITLES below (shared by all customers: nothing store-specific). */
const AdminPageHead = (() => {
  const TITLES = { alerts: "التنبيهات", notify: "إشعارات الزبائن", pending: "تعديلات بانتظار التأكيد" };
  const stack = [];     /* سجل الصفحات: {t, btn, y} حيث كنا قبل فتح الصفحة الحالية — «رجوع» يعيدك إلى آخر صفحة وموضعها */
  let going = false, gestureAt = 0;
  /* لا يُسجَّل في السجل إلا تنقّل يقوم به المستخدم (نقرة/لمس/لوحة مفاتيح قبل لحظات)؛ استدعاءات التبويب البرمجية (تحديث/إعادة رسم/توجيه) كانت تُدخل صفحات لم يزرها فيرجع الزر إلى صفحة مختلفة */
  ["pointerdown", "touchstart", "click", "keydown"].forEach(ev => document.addEventListener(ev, () => { gestureAt = Date.now(); }, true));
  const $ = id => document.getElementById(id);
  const visibleTab = () => { const e = [...document.querySelectorAll('[id^="tab-"]')].find(x => /^tab-[a-z0-9]+$/.test(x.id) && !x.classList.contains("hidden")); return e ? e.id.slice(4) : "home"; };
  function css() {
    if ($("pghead-css")) return; const st = document.createElement("style"); st.id = "pghead-css";
    st.textContent = ".pghead{display:flex;align-items:center;gap:.8rem;margin:0 0 1rem}.pghead.slim{margin:0 0 .7rem}.pghead h2{margin:0;font-size:1.4rem;font-weight:900;flex:1 1 auto}.pghead h2{order:1}.pghead .small{display:inline-flex;align-items:center;gap:.35rem;flex:none;order:2;margin-inline-start:auto}";
    document.head.appendChild(st);
  }
  /* كل صفحة غير الرئيسية: زر «رجوع» في أعلاها (والصفحات المسجَّلة في TITLES تحمل عنواناً أيضاً) */
  function mount(t) {
    if (t === "home") return; const host = $("tab-" + t); if (!host) return; css(); let h = host.querySelector(":scope > .pghead");
    if (!h) { h = document.createElement("div"); h.className = "pghead" + (TITLES[t] ? "" : " slim"); h.innerHTML = '<button type="button" class="small gray" data-pgback aria-label="رجوع"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span>رجوع</span></button>' + (TITLES[t] ? "<h2></h2>" : ""); host.insertBefore(h, host.firstChild); h.querySelector("[data-pgback]").addEventListener("click", () => back(t)); }
    const h2 = h.querySelector("h2"); if (h2 && TITLES[t]) h2.textContent = TITLES[t];
  }
  function back() {
    const A = typeof Admin !== "undefined" ? Admin : null; if (!A) return; const f = stack.pop() || { t: "home" };
    going = true; try { if (f.t === "finance" && f.finV !== undefined) A._finV = f.finV; if (f.t === "appcfg" && f.app && typeof AdminNav !== "undefined" && AdminNav.app) AdminNav.app(f.app, f.btn || undefined); else A.tab(f.t || "home", f.btn || undefined); } finally { going = false; }
    if (f.y != null) { [250, 700].forEach(ms => setTimeout(() => window.scrollTo(0, f.y), ms)); }
  }
  function hook() {
    if (typeof Admin === "undefined" || !Admin.tab || Admin.__pgHook) return false; Admin.__pgHook = 1; const orig = Admin.tab;
    Admin.tab = function (t, btn) {
      window.__admTabAt = Date.now(); const cur = visibleTab();
      if (!going && t !== cur && Date.now() - gestureAt < 2500 && !(stack.length && stack[stack.length - 1].t === cur)) {
        const b = document.querySelector(".nav-btn.on"), ac = $("app-cfg-body"); stack.push({ t: cur, btn: b || undefined, y: window.scrollY, app: cur === "appcfg" && ac ? ac.dataset.app || "" : "", finV: cur === "finance" ? this._finV : undefined }); if (stack.length > 30) stack.shift(); }
      const r = orig.call(this, t, btn);
      try { mount(t); if (TITLES[t]) { const s = $("sec-title"); if (s) s.textContent = TITLES[t]; } } catch (e) { }
      return r;
    };
    return true;
  }
  (function init() { let k = 0; const t = setInterval(() => { if (hook() || ++k > 60) clearInterval(t); }, 500); hook(); })();
  return { TITLES, mount, back, _stack: stack };
})();
window.AdminPageHead = AdminPageHead;
