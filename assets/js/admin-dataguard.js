/* تنبيه حماية قاعدة بيانات الموقع في اللوحة — عام لكل العملاء وكل الإصدارات (shared-files.json): لا تضع هنا شيئاً خاصاً بمتجر بعينه.
   يعمل على المواقع المستضافة بـPHP فقط (API.php). يفحص من المتصفح (المسار الحقيقي للزائر عبر أي وسيط) هل يمكن تنزيل ملف القاعدة،
   فإن كان قابلاً للتنزيل أو تعذّر التحقق يعرض شريطاً واضحاً بالخطر والإجراء المطلوب وتعليمات Nginx. لا يوقف المتجر ولا يغيّر سلوك الطلبات،
   ولا يعلن «محمي» إلا إذا رُفض الوصول فعلاً (الحكم للخادم بعد تقرير المتصفح). */
const AdminDataGuard = (() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = s => { try { return document.documentElement.lang === "fr" && typeof AdminI18n !== "undefined" ? AdminI18n.t(String(s)) : String(s); } catch (e) { return String(s); } };
  const on = () => typeof API !== "undefined" && API.php && API.php.on();
  const KEY = "dg_hide_" + (location.host || "x");
  let busy = false;
  async function post(route, body) { try { await fetch(API.php.url(route), { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin", body: JSON.stringify(body || {}) }); } catch (e) { } }
  async function probe() {
    try {
      const r = await fetch(new URL(API.php.url("x").split("?")[0].replace(/index\.php$/, "") + "_data/store.db", location.href).href + "?_=" + Date.now(), { headers: { Range: "bytes=0-15" }, cache: "no-store", credentials: "omit" });
      let head = ""; if (r.status === 200 || r.status === 206) { const rd = r.body && r.body.getReader ? r.body.getReader() : null; if (rd) { const c = await rd.read(); rd.cancel(); head = String.fromCharCode.apply(null, Array.from((c.value || new Uint8Array()).slice(0, 15))); } else head = (await r.text()).slice(0, 15); }
      return head === "SQLite format 3" ? "exposed" : (r.status >= 200 && r.status < 500 ? "protected" : null);
    } catch (e) { return null; }
  }
  function render(g) {
    let el = $("dg-banner"); const bad = g && g.state !== "protected";
    if (!bad || sessionStorage.getItem(KEY) === "1") { if (el) el.remove(); return; }
    const exposed = g.state === "exposed";
    if (!el) { el = document.createElement("div"); el.id = "dg-banner"; const app = $("app"); if (!app) return; app.insertBefore(el, app.firstChild); }
    el.setAttribute("role", "alert");
    el.style.cssText = "position:sticky;top:0;z-index:60;margin:0 0 .8rem;padding:.9rem 1rem;border:2px solid var(--g-bad,#c0392b);border-radius:14px;background:#2a1013;color:#ffe9ea;line-height:1.8";
    el.innerHTML = "<b>" + esc(exposed ? T("قاعدة بيانات موقعك قابلة للتنزيل من الإنترنت") : T("تعذّر التحقق من حماية قاعدة البيانات")) + "</b>" +
      "<div>" + esc(T("الخطر: قد يتمكن أي شخص من تنزيل ملف القاعدة الذي يحوي الطلبات وبيانات الزبائن والرسائل.")) + "</div>" +
      "<div>" + esc(T("الإجراء المطلوب: فعّل حماية الخادم ثم أعد الفحص. يعمل الموقع والطلبات كالمعتاد أثناء ذلك.")) + "</div>" +
      "<details style=\"margin:.4rem 0\"><summary style=\"cursor:pointer;font-weight:700\">" + esc(T("تعليمات Nginx")) + "</summary>" +
      "<div>" + esc(T("من مجلد الموقع على الخادم (بصلاحيات المدير) شغّل الأمر التالي مع تعديل المسار والنطاق، وهو يتحقق من الحماية فعلياً ويتراجع تلقائياً عند أي خطأ:")) + "</div>" +
      "<pre dir=\"ltr\" style=\"white-space:pre-wrap;word-break:break-all;font-size:.8rem;margin:.4rem 0\">sudo bash nginx/apply-nginx-protection.sh --site /var/www/yoursite --host yourdomain.com</pre>" +
      "<div>" + esc(T("أو أضف محتوى ملف الحماية المرفق داخل كتلة server للموقع ثم أعد تحميل Nginx. على Apache تُطبَّق الحماية تلقائياً.")) + "</div>" +
      (g.rule ? "<pre dir=\"ltr\" style=\"white-space:pre-wrap;word-break:break-all;font-size:.8rem;margin:.4rem 0\">" + esc(g.rule) + "</pre>" : "") + "</details>" +
      "<div style=\"display:flex;gap:.5rem;flex-wrap:wrap\"><button class=\"btn\" type=\"button\" id=\"dg-recheck\" style=\"width:auto\">" + esc(T("إعادة فحص الحماية")) + "</button><button class=\"btn gray\" type=\"button\" id=\"dg-hide\" style=\"width:auto\">" + esc(T("إخفاء حتى الدخول القادم")) + "</button></div>";
    const rc = $("dg-recheck"); if (rc) rc.onclick = () => check(true);
    const hd = $("dg-hide"); if (hd) hd.onclick = () => { try { sessionStorage.setItem(KEY, "1"); } catch (e) { } render(null); };
  }
  async function check(fresh) {
    if (!on() || busy) return; busy = true;
    try {
      const st = await probe(); if (st) await post("security_report", { state: st });
      const j = await API.php.get("security_status" + (fresh ? "&fresh=1" : ""));
      if (fresh) try { sessionStorage.removeItem(KEY); } catch (e) { }
      render(j && j.ok ? j : (st === "exposed" ? { state: "exposed" } : { state: "unknown" }));
    } finally { busy = false; }
  }
  function boot() { let n = 0; const t = setInterval(() => { n++; const app = $("app"); if (app && !app.hidden && !app.classList.contains("hidden") && typeof API !== "undefined") { clearInterval(t); check(false); } else if (n > 80) clearInterval(t); }, 500); }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
  return { check };
})();
