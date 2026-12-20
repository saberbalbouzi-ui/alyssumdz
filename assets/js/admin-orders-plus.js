/* أدوات الطلبات المتقدمة: «عروض» محفوظة (فلاتر جاهزة + عروضك الخاصة)، تحديد متعدد، وإجراءات جماعية (تغيير الحالة، نسخ الأرقام،
   تصدير المحدد CSV). تعمل فوق جدول الطلبات الموجود بلا تعديل في الخلفية، فهي متوافقة مع GitHub/Supabase/PHP. العروض في localStorage هذا المتصفح. */
const AdminOrdersPlus = (() => {
  const $ = id => document.getElementById(id), A = () => (typeof Admin !== "undefined" ? Admin : {});
  const KEY = "admin_order_views", sel = new Set();
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const iso = d => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const BUILT = [
    { n: "اليوم", f: { rel: "today" } }, { n: "آخر 7 أيام", f: { rel: "7d" } },
    { n: "تنتظر التأكيد", f: { status: "nouvelle" } }, { n: "في الطريق", f: { status: "expediee" } }, { n: "فشل التوصيل", f: { status: "echec" } },
  ];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (e) { return []; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { } };
  const cur = () => ({ q: ($("order-filter-q") || {}).value || "", status: ($("order-filter-status") || {}).value || "", wilaya: ($("order-filter-wilaya") || {}).value || "", dateFrom: ($("order-filter-from") || {}).value || "", dateTo: ($("order-filter-to") || {}).value || "", showShipped: !!($("order-show-shipped") || {}).checked });
  function resolve(f) {
    const o = Object.assign({ q: "", status: "", wilaya: "", dateFrom: "", dateTo: "", showShipped: false }, f || {});
    if (o.rel === "today") o.dateFrom = iso(Date.now()); if (o.rel === "7d") o.dateFrom = iso(Date.now() - 6 * 864e5); delete o.rel; return o;
  }
  function apply(f) {
    const o = resolve(f), set = (id, v) => { const e = $(id); if (e) e.value = v; };
    set("order-filter-q", o.q); set("order-filter-status", o.status); set("order-filter-wilaya", o.wilaya); set("order-filter-from", o.dateFrom); set("order-filter-to", o.dateTo);
    const c = $("order-show-shipped"); if (c) c.checked = !!o.showShipped; sel.clear(); try { A().applyOrderFilters(); } catch (e) { }
  }
  const same = (a, b) => ["q", "status", "wilaya", "dateFrom", "dateTo"].every(k => String(a[k] || "") === String(b[k] || ""));
  function css() {
    if ($("op-css")) return; const st = document.createElement("style"); st.id = "op-css";
    st.textContent = `#op-bar{display:grid;gap:8px;margin:0 0 10px}#op-views{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
#op-bar .opv{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;font:inherit;font-size:.86rem;font-weight:800;color:#fff;cursor:pointer;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.2);box-shadow:inset 0 1px 0 rgba(255,255,255,.14);transition:transform .2s,background .2s}#op-bar .opv:hover{transform:translateY(-2px);background:rgba(255,255,255,.14)}#op-bar .opv.on{background:rgba(226,254,23,.24);border-color:rgba(226,254,23,.6)}#op-bar .opv i{font-style:normal;opacity:.7;margin-inline-start:2px}#op-bar .opv i:hover{opacity:1;color:#ff9aa2}
#op-bar .opb{padding:7px 14px;border-radius:12px;font:inherit;font-size:.86rem;font-weight:800;color:#fff;cursor:pointer;background:rgba(226,254,23,.2);border:1px solid rgba(226,254,23,.45);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 -6px 10px rgba(0,0,0,.2),0 6px 14px rgba(0,0,0,.22);backdrop-filter:blur(8px);transition:transform .2s,background .2s}#op-bar .opb:hover{transform:translateY(-2px);background:rgba(226,254,23,.32)}#op-bar .opb.gh{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.22)}#op-bar .opb.al{background:rgba(251,146,60,.2);border-color:rgba(251,146,60,.5)}
#op-bulk{display:none;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-radius:16px;background:rgba(9,24,18,.985);border:1px solid rgba(226,254,23,.35);box-shadow:0 10px 26px rgba(0,0,0,.4)}#op-bulk.on{display:flex}#op-bulk b{color:#d9f99d}#op-bulk select{padding:7px 10px;border-radius:10px;font:inherit}
#orders-table .op-c{width:34px;text-align:center}#orders-table input.op-ck{width:17px;height:17px;accent-color:#e2fe17;cursor:pointer}#orders-table tr.op-sel td{background:rgba(226,254,23,.1)}`;
    document.head.appendChild(st);
  }
  function bar() {
    const host = $("orders-table") && $("orders-table").closest(".card"); if (!host) return null;
    let b = $("op-bar"); if (!b) { b = document.createElement("div"); b.id = "op-bar"; host.parentNode.insertBefore(b, host); }
    return b;
  }
  function drawBar() {
    const b = bar(); if (!b) return; css(); const c = cur(), custom = load();
    const chip = (v, i, own) => `<button type="button" class="opv${same(resolve(v.f), c) && (c.q || c.status || c.wilaya || c.dateFrom || c.dateTo) ? " on" : ""}" data-v="${own ? "c" : "b"}${i}">${esc(v.n)}${own ? '<i data-del="' + i + '" title="حذف العرض">×</i>' : ""}</button>`;
    b.innerHTML = `<div id="op-views"><button type="button" class="opv${!(c.q || c.status || c.wilaya || c.dateFrom || c.dateTo) ? " on" : ""}" data-v="all">كل الطلبات</button>${BUILT.map((v, i) => chip(v, i, false)).join("")}${custom.map((v, i) => chip(v, i, true)).join("")}<button type="button" class="opb gh" data-sv="1" title="يحفظ البحث والفلاتر الحالية كعرض باسم تختاره">+ حفظ العرض الحالي</button></div>
<div id="op-bulk" class="${sel.size ? "on" : ""}"><span>محدَّد: <b>${sel.size}</b></span><button type="button" class="opb gh" data-b="clear" title="إلغاء التحديد" aria-label="إلغاء التحديد">✕</button><button type="button" class="opb" data-b="confirm" title="يؤكّد الطلبات الجديدة من المحدَّد دفعة واحدة، ويرسلها لشركة التوصيل إن كان الإرسال التلقائي مفعّلاً">✅ تأكيد المحدد</button><button type="button" class="opb" data-b="send" title="يرسل الطلبات المؤكَّدة غير المرسَلة من المحدَّد إلى شركة التوصيل بالتتابع">🚚 إرسال المحدد للشركة</button>${actionMenu()}</div>`;
    b.onclick = e => {
      const t = e.target.closest("button,i"); if (!t) return;
      if (t.dataset.del !== undefined) { e.stopPropagation(); const v = load(); if (confirm("حذف العرض «" + v[+t.dataset.del].n + "»؟")) { v.splice(+t.dataset.del, 1); save(v); drawBar(); } return; }
      if (t.dataset.v) { const k = t.dataset.v; if (k === "all") apply({}); else apply((k[0] === "b" ? BUILT : load())[+k.slice(1)].f); return; }
      if (t.dataset.sv) { const n = (prompt("اسم العرض:") || "").trim(); if (!n) return; const v = load(); v.push({ n, f: cur() }); save(v); drawBar(); toast("✅ حُفظ العرض «" + n + "»"); return; }
      if (t.dataset.b === "menu") { if (window.TableSel) window.TableSel.toggleMenu(t); return; }
      if (t.dataset.b) { document.querySelectorAll(".ts-menu").forEach(x => { x.hidden = true; }); bulk(t.dataset.b); }
    };
    /* لمس الهاتف: النقرة المُركَّبة بعد اللمس قد تصيب ما خلف الشريط الثابت (صفّ الجدول) بدل زرّه فلا يعمل شيء؛ أحداث اللمس نفسها تصيب الزر صحيحاً، فنُنفّذ الإجراء عند رفع الإصبع (بلا سحب) ونمنع النقرة المُركَّبة. */
    if (!b._tch) {
      b._tch = 1; let sx = 0, sy = 0, st = null;
      b.addEventListener("touchstart", e => { const t = e.touches && e.touches[0]; st = t && e.target.closest && e.target.closest("#op-bulk button"); if (t) { sx = t.clientX; sy = t.clientY; } }, { passive: true });
      b.addEventListener("touchend", e => {
        const t = e.changedTouches && e.changedTouches[0], btn = e.target.closest && e.target.closest("#op-bulk button"); if (!t || !btn || btn !== st) return; st = null;
        if (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) return;
        e.preventDefault(); if (btn.disabled) return; if (b.onclick) b.onclick({ target: btn, stopPropagation() { }, preventDefault() { } });
      }, { passive: false });
    }
  }
  const ORD_HEAD = ["الرقم", "التاريخ", "الاسم", "الهاتف", "الولاية", "البلدية", "المنتجات", "الإجمالي", "الحالة"];
  const ordRows = L => L.map(o => [o.id, new Date(o.date).toLocaleString("ar-DZ"), o.name, o.phone, o.wilaya || "", o.commune || "", String(o.items || "").replace(/\n/g, " "), Number(o.total) || 0, (A().ST_AR || {})[o.status] || o.status]);
  function actionMenu() {
    if (!window.TableSel) return "";
    const it = [{ g: "التحديد", k: "allf", l: "تحديد كل النتائج" }, { g: "التحديد", k: "clear", l: "إلغاء التحديد" }, { g: "نسخ وإسناد", k: "phones", l: "نسخ الأرقام" }];
    if (window.CallSync && CallSync.canAssign()) it.push({ g: "نسخ وإسناد", k: "assign", l: "إسناد لمندوبة" });
    it.push({ g: "طباعة", k: "print-invoice", l: "فواتير (A4)" }, { g: "طباعة", k: "print-table", l: "جدول الطلبات المحددة" }, { g: "تحميل", k: "csv", l: "ملف CSV (يفتح في Google Sheets/Excel)" }, { g: "تحميل", k: "xls", l: "ملف Excel" }, { g: "إجراءات", k: "delete", l: "نقل المحدد إلى سلة المهملات", c: "danger" });
    return window.TableSel.menuHtml(it, "data-b");
  }
  const chosen = () => (A().orders || []).filter(o => sel.has(String(o.id)));
  function bulk(a) {
    if (a === "menu") return;
    if (a === "allf") { (A().getFilteredOrders() || []).forEach(x => sel.add(String(x.o.id))); A().renderOrders(); return; }
    if (a === "clear") { sel.clear(); A().renderOrders(); return; }
    const L = chosen(); if (!L.length) { if (sel.size) { sel.clear(); try { A().renderOrders(); } catch (e) { } } return; }
    if (a === "print-invoice" || a === "print-waybill") { if (typeof AdminOrderDocs !== "undefined") AdminOrderDocs.print(a === "print-invoice" ? "invoice" : "waybill", L); return; }
    if (a === "print-table") { window.TableSel && window.TableSel.printRows("الطلبات المحددة", ORD_HEAD, ordRows(L)); return; }
    if (a === "xls") { window.TableSel && window.TableSel.downloadRows("xls", "orders-selected", ORD_HEAD, ordRows(L)); return; }
    if (a === "delete") { const ad = A(); Promise.resolve(ad.deleteOrders && ad.deleteOrders(L)).then(done => { if (done) sel.clear(); try { ad.renderOrders(); } catch (e) { } }); return; }
    if (a === "assign") { if (window.CallSync) CallSync.assignDialog(L); return; }
    if (a === "confirm") { const ad = A(); Promise.resolve(ad.bulkConfirm && ad.bulkConfirm(L)).then(done => { if (done) sel.clear(); try { ad.renderOrders(); } catch (e) { } }); return; }
    if (a === "send") { const ad = A(); Promise.resolve(ad.bulkSend && ad.bulkSend(L)).then(done => { if (done) sel.clear(); try { ad.renderOrders(); } catch (e) { } }); return; }
    if (a === "clear") { sel.clear(); A().renderOrders(); return; }
    if (a === "phones") { const t = [...new Set(L.map(o => o.phone).filter(Boolean))].join("\n"); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("✅ نُسخ " + t.split("\n").length + " رقماً"), () => prompt("انسخ الأرقام:", t)); return; }
    if (a === "csv") {
      const rows = [["الرقم", "التاريخ", "الاسم", "الهاتف", "الولاية", "البلدية", "المنتجات", "الإجمالي", "الحالة"]].concat(L.map(o => [o.id, new Date(o.date).toLocaleString("ar-DZ"), o.name, o.phone, o.wilaya || "", o.commune || "", String(o.items || "").replace(/\n/g, " "), Number(o.total) || 0, o.status]));
      const csv = "﻿" + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(",")).join("\r\n"), x = document.createElement("a");
      x.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); x.download = "orders-selected-" + iso(Date.now()) + ".csv"; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(x.href), 2000); toast("✅ جارِ تنزيل " + L.length + " طلباً"); return;
    }
  }
  function decorate() {
    const t = $("orders-table"), ad = A(); if (!t || !ad.getFilteredOrders) return;
    const rows = [...t.querySelectorAll("tr")]; if (rows.length < 2 || !rows[0].querySelector("th")) return;
    const f = ad.getFilteredOrders(); { const live = new Set(f.map(x => String(x.o.id))); [...sel].forEach(id => { if (!live.has(id)) sel.delete(id); }); }
    const st = (ad.orderPage - 1) * ad.ORDER_PAGE_SIZE, page = f.slice(st, st + ad.ORDER_PAGE_SIZE).map(x => x.o);
    const allOn = page.length && page.every(o => sel.has(String(o.id)));
    const th = document.createElement("th"); th.className = "op-c"; th.innerHTML = `<input type="checkbox" class="op-ck" data-all="1" ${allOn ? "checked" : ""} title="تحديد كل طلبات هذه الصفحة">`; rows[0].insertBefore(th, rows[0].firstChild);
    rows.slice(1).forEach((tr, k) => { const o = page[k]; if (!o) return; const td = document.createElement("td"); td.className = "op-c"; td.innerHTML = `<input type="checkbox" class="op-ck" data-id="${esc(o.id)}" ${sel.has(String(o.id)) ? "checked" : ""}>`; tr.insertBefore(td, tr.firstChild); if (sel.has(String(o.id))) tr.classList.add("op-sel"); });
    t.onchange = e => {
      const c = e.target; if (!c.classList || !c.classList.contains("op-ck")) return;
      if (c.dataset.all) page.forEach(o => c.checked ? sel.add(String(o.id)) : sel.delete(String(o.id))); else c.checked ? sel.add(c.dataset.id) : sel.delete(c.dataset.id);
      decorateRefresh();
    };
  }
  /* تُزامَن خانات الصفوف مع التحديد المحفوظ (sel) قبل حساب خانة الرأس: كان «تحديد الكل» يسجّل الطلبات في sel دون أن يُعلّم الصفوف، فتُلغي خانة الرأس نفسها ولا تظهر ✓ */
  function decorateRefresh() { drawBar(); const t = $("orders-table"); if (!t) return; t.querySelectorAll("tr").forEach(tr => { const c = tr.querySelector("input.op-ck[data-id]"); if (c) { c.checked = sel.has(String(c.dataset.id)); tr.classList.toggle("op-sel", c.checked); } }); const all = t.querySelector("input[data-all]"); if (all) { const ids = [...t.querySelectorAll("input.op-ck[data-id]")], n = ids.filter(c => c.checked).length; all.checked = !!ids.length && n === ids.length; all.indeterminate = n > 0 && n < ids.length; } }
  function init() {
    const a = A(); if (!a || a.__opWrap || typeof a.renderOrders !== "function") return setTimeout(init, 400);
    a.__opWrap = 1; const o = a.renderOrders;
    a.renderOrders = function () { const r = o.apply(this, arguments); try { decorate(); drawBar(); } catch (e) { console.warn("AdminOrdersPlus", e); } return r; };
    const f = a.applyOrderFilters; if (f) a.applyOrderFilters = function () { sel.clear(); return f.apply(this, arguments); };
    try { drawBar(); } catch (e) { }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { apply, views: load, sel };
})();
