/* «الرسائل» — صندوق وارد نماذج الاتصال التي وجهتها «رسائل الموقع» (منشئ الصفحات). تُحفظ الرسائل في موقعك نفسه بلا طرف ثالث.
   عام لكل العملاء (shared-files.json): لا تضع هنا شيئاً خاصاً بمتجر بعينه. يعمل على المواقع المستضافة بـPHP (API.php)؛ غيرها تُعرض له ملاحظة. */
const AdminMessages = (() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const FR = () => document.documentElement.lang === "fr";
  const T = s => { try { return FR() && typeof AdminI18n !== "undefined" ? AdminI18n.t(String(s)) : String(s); } catch (e) { return String(s); } };
  const toast = m => { try { if (typeof window.toast === "function") window.toast(m); else if (typeof Admin !== "undefined" && Admin.toast) Admin.toast(m); } catch (e) { } };
  const S = { rows: [], unread: 0, f: "all", q: "", loaded: false, busy: false, err: "", nt: { on: false, email: "" }, ntMsg: "", guard: null };
  const on = () => typeof API !== "undefined" && API.php && API.php.on();
  const fmt = iso => { try { return new Date(iso).toLocaleString(FR() ? "fr-FR" : "ar-DZ", { dateStyle: "medium", timeStyle: "short" }); } catch (e) { return String(iso); } };
  const pageName = u => { try { const x = new URL(u); return x.pathname + x.search; } catch (e) { return String(u || ""); } };
  /* فحص حماية قاعدة البيانات من المتصفح (المسار الحقيقي للزائر عبر أي وسيط) ثم إبلاغ الخادم؛ يرجع الخادم نتيجة فحصه أيضاً */
  async function guardCheck(fresh) {
    if (!on()) return;
    let st = null;
    try {
      const r = await fetch(new URL(API.php.url("x").split("?")[0].replace(/index\.php$/, "") + "_data/store.db", location.href).href + "?_=" + Date.now(), { headers: { Range: "bytes=0-15" }, cache: "no-store", credentials: "omit" });
      let head = ""; if (r.status === 200 || r.status === 206) { const rd = r.body && r.body.getReader ? r.body.getReader() : null; if (rd) { const c = await rd.read(); rd.cancel(); head = String.fromCharCode.apply(null, Array.from((c.value || new Uint8Array()).slice(0, 15))); } else head = (await r.text()).slice(0, 15); }
      st = head === "SQLite format 3" ? "exposed" : (r.status >= 200 && r.status < 500 ? "protected" : null);
    } catch (e) { st = null; }
    if (st) await post("security_report", { state: st });
    const j = await API.php.get("security_status" + (fresh ? "&fresh=1" : ""));
    S.guard = j && j.ok ? j : null; draw();
  }
  async function load() {
    if (!on()) { S.loaded = true; draw(); return; }
    S.busy = true; S.err = ""; draw();
    const [j, nt] = await Promise.all([API.php.get("form_messages"), API.php.get("form_notify")]);
    if (nt && nt.ok) S.nt = { on: !!nt.on, email: nt.email || "" };
    S.busy = false; S.loaded = true; guardCheck(false);
    if (!j || !j.ok) { S.err = T("تعذّر تحميل الرسائل"); } else { S.rows = j.messages || []; S.unread = j.unread || 0; }
    draw();
  }
  async function act(body) {
    if (!on()) return;
    try { const r = await fetch(API.php.url("form_message_update"), { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin", body: JSON.stringify(body) }); if (!r.ok) throw new Error(); } catch (e) { toast(T("تعذّر تنفيذ العملية")); return; }
    await load();
  }
  async function post(route, body) {
    try { const r = await fetch(API.php.url(route), { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, credentials: "same-origin", body: JSON.stringify(body || {}) }); let j = {}; try { j = await r.json(); } catch (e) { } return { ok: r.ok, j }; } catch (e) { return { ok: false, j: {} }; }
  }
  async function saveNotify(test) {
    const em = ($("msg-nt-email") || {}).value || "", on = !!($("msg-nt-on") || {}).checked;
    const r = await post("form_notify_set", { on, email: em.trim(), lang: FR() ? "fr" : "ar" });
    if (!r.ok) { S.ntMsg = r.j && r.j.error === "bad_email" ? T("البريد الإلكتروني غير صالح") : T("تعذّر الحفظ"); draw(); return; }
    S.nt = { on, email: em.trim() }; S.ntMsg = T("تم حفظ إعداد الإشعار");
    if (test) { const t = await post("form_notify_test", {}); S.ntMsg = t.ok && t.j.sent ? T("أُرسلت رسالة تجريبية إلى بريدك. إن لم تصلك خلال دقائق فتحقق من مجلد الرسائل غير المرغوبة.") : T("تعذّر إرسال الرسالة التجريبية من خادم موقعك. اطلب من مزوّد الاستضافة تفعيل إرسال البريد."); }
    draw();
  }
  const shown = () => S.rows.filter(m => (S.f === "all" || (S.f === "unread" && !m.read)) && (!S.q || JSON.stringify(m.fields).toLowerCase().includes(S.q.toLowerCase()) || String(m.subject).toLowerCase().includes(S.q.toLowerCase())));
  function card(m) {
    const fields = (m.fields || []).filter(x => x && String(x.v || "") !== "").map(x => '<div class="msg-f"><b>' + esc(x.l) + "</b><span>" + esc(x.v) + "</span></div>").join("");
    return '<div class="card msg-card' + (m.read ? "" : " msg-new") + '" data-mid="' + esc(m.id) + '"><div class="msg-h"><div><b>' + esc(m.subject || T("رسالة من نموذج الاتصال")) + "</b><small>" + esc(fmt(m.at)) + (m.page ? " · " + esc(pageName(m.page)) : "") + "</small></div>" +
      (m.read ? "" : '<span class="msg-dot" title="' + esc(T("غير مقروءة")) + '"></span>') + "</div>" + fields +
      '<div class="msg-a"><button class="btn gray" type="button" data-a="toggle" data-id="' + esc(m.id) + '" data-r="' + (m.read ? 0 : 1) + '">' + esc(m.read ? T("وسم كغير مقروءة") : T("وسم كمقروءة")) + '</button><button class="btn danger" type="button" data-a="del" data-id="' + esc(m.id) + '">' + esc(T("حذف")) + "</button></div></div>";
  }
  function draw() {
    const host = $("admin-messages-app"); if (!host) return;
    const css = "<style>#admin-messages-app .msg-bar{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin:.6rem 0}#admin-messages-app .msg-bar input{flex:1;min-width:160px}#admin-messages-app .msg-card{margin:.6rem 0}#admin-messages-app .msg-new{border-inline-start:4px solid var(--g-info,#2563eb)}#admin-messages-app .msg-h{display:flex;justify-content:space-between;gap:.6rem;align-items:flex-start}#admin-messages-app .msg-h small{display:block;opacity:.7;margin-top:.15rem}#admin-messages-app .msg-dot{width:10px;height:10px;border-radius:50%;background:var(--g-info,#2563eb);flex:none;margin-top:.3rem}#admin-messages-app .msg-f{display:flex;gap:.6rem;padding:.35rem 0;border-top:1px solid rgba(128,128,128,.18)}#admin-messages-app .msg-f b{flex:0 0 34%;max-width:200px}#admin-messages-app .msg-f span{flex:1;white-space:pre-wrap;word-break:break-word}#admin-messages-app .btn{width:auto;min-width:0;flex:none}#admin-messages-app .msg-bar input{width:auto}#admin-messages-app .msg-nt-r{display:flex;gap:.5rem;align-items:center;margin:.4rem 0}#admin-messages-app .msg-nt-r input{width:auto}#admin-messages-app .msg-nt small{display:block;margin-top:.4rem;opacity:.85}#admin-messages-app .msg-a{display:flex;gap:.5rem;margin-top:.6rem;flex-wrap:wrap}</style>";
    if (!on()) { host.innerHTML = css + '<div class="card"><h3>' + esc(T("الرسائل")) + "</h3><p>" + esc(T("صندوق الرسائل متاح للمواقع المستضافة على المنصة. اختر في نموذج الاتصال وجهة «رسائل الموقع».")) + "</p></div>"; return; }
    const rows = shown();
    host.innerHTML = css + '<div class="card"><h3>' + esc(T(typeof CONFIG !== "undefined" && CONFIG.COMMERCE === false ? "النماذج والرسائل" : "الرسائل")) + (S.unread ? ' <span class="msg-dot" style="display:inline-block"></span> ' + esc(S.unread) : "") + "</h3><p>" + esc(T("رسائل نماذج الاتصال التي وجهتها إلى «رسائل الموقع». تُحفظ في موقعك فقط.")) + "</p>" +
      '<div class="msg-bar"><input id="msg-q" type="search" placeholder="' + esc(T("بحث في الرسائل")) + '" value="' + esc(S.q) + '"><button class="btn ' + (S.f === "all" ? "" : "sec") + '" type="button" data-f="all">' + esc(T("الكل")) + '</button><button class="btn ' + (S.f === "unread" ? "" : "gray") + '" type="button" data-f="unread">' + esc(T("غير المقروءة")) + '</button>' + (S.unread ? '<button class="btn gray" type="button" data-a="allread">' + esc(T("وسم الكل كمقروء")) + "</button>" : "") + "</div></div>" +
      (S.guard && S.guard.state !== "protected" ? '<div class="card" style="border:2px solid var(--g-bad,#c0392b)"><h3>' + esc(S.guard.state === "exposed" ? T("قاعدة بيانات موقعك قابلة للتنزيل من الإنترنت") : T("تعذّر التحقق من حماية قاعدة البيانات")) + "</h3><p>" + esc(T("لا تستقبل رسائل أو طلبات حقيقية قبل الإصلاح. يوقف الموقع حفظ الرسائل الجديدة تلقائياً ما دام الكشف مؤكداً.")) + " " + esc(T("أضف هذه القاعدة في إعداد الخادم أو اطلب ذلك من مزوّد الاستضافة ثم أعد الفحص:")) + '</p><pre dir="ltr" style="white-space:pre-wrap;word-break:break-all;font-size:.8rem">' + esc(S.guard.rule || "") + '</pre><button class="btn" type="button" data-a="guard">' + esc(T("إعادة فحص الحماية")) + "</button></div>" : "") +
      '<div class="card msg-nt"><h3>' + esc(T("إشعار بريدي")) + "</h3><p>" + esc(T("أرسل لي بريداً عند وصول رسالة جديدة من نموذج الاتصال.")) + '</p><label class="msg-nt-r"><input id="msg-nt-on" type="checkbox"' + (S.nt.on ? " checked" : "") + "> " + esc(T("تفعيل الإشعار")) + '</label><div class="msg-bar"><input id="msg-nt-email" type="email" dir="ltr" placeholder="name@example.com" value="' + esc(S.nt.email) + '"><button class="btn" type="button" data-a="ntsave">' + esc(T("حفظ")) + '</button><button class="btn gray" type="button" data-a="nttest">' + esc(T("حفظ وإرسال رسالة تجريبية")) + "</button></div>" + (S.ntMsg ? "<small>" + esc(S.ntMsg) + "</small>" : "") + "</div>" +
      (S.err ? '<div class="card">' + esc(S.err) + "</div>" : S.busy && !S.loaded ? '<div class="card">' + esc(T("جارٍ التحميل…")) + "</div>" : rows.length ? rows.map(card).join("") : '<div class="card">' + esc(S.rows.length ? T("لا نتائج") : T("لا رسائل بعد")) + "</div>");
    const q = $("msg-q"); if (q) q.oninput = () => { S.q = q.value; const pos = q.selectionStart; draw(); const n = $("msg-q"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } };
    host.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { S.f = b.dataset.f; draw(); });
    host.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
      const a = b.dataset.a, id = +b.dataset.id;
      if (a === "toggle") act({ id, read: b.dataset.r === "1" });
      else if (a === "allread") act({ all_read: true });
      else if (a === "guard") guardCheck(true);
      else if (a === "ntsave") saveNotify(false);
      else if (a === "nttest") saveNotify(true);
      else if (a === "del") { const ok = typeof Admin !== "undefined" && Admin.askConfirm ? await Admin.askConfirm(T("حذف هذه الرسالة نهائياً؟")) : confirm(T("حذف هذه الرسالة نهائياً؟")); if (ok) act({ id, delete: true }); }
    });
  }
  async function render() { draw(); await load(); }
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof Admin === "undefined") return;
    const original = Admin.tab;
    Admin.tab = function (t, btn) { const result = original.call(this, t, btn); const el = $("tab-messages"); if (el) el.classList.toggle("hidden", t !== "messages"); if (t === "messages") render(); return result; };
  });
  return { render, load, state: S, shown };
})();
