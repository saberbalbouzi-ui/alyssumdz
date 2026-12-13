/* مطابقة الطرود مع الشركة (عامة لكل شركات التوصيل ولكل التجار): يُستورد ملف مرتجعات الشركة (xlsx/csv) فتقارنه المنصة بطرود المتجر وبكشوف الدفع المستوردة.
   - «مفقود عند الشركة» = طرد مسجَّل عندك (له تتبع) مرّ عليه أكثر من المهلة ولا يظهر في أي كشف دفع ولا في ملف المرتجعات.
   - «يلزم تعديل حالته» = طرد في ملف المرتجعات وحالته عندك ليست «مرتجع» (اعتماد بنقرة أو دفعة واحدة).
   - «غير معروف» = رقم في ملف الشركة لا طلب له عندك.
   تُكتشف أعمدة الملف بـAdminStmt نفسه (تُحفظ الصيغة لكل شركة)، ولا اسم شركة ولا بيانات متجر داخل الكود؛ بيانات كل متجر في حسابه (Priv: retfile). تُعرض أسفل صفحة المرتجعات. اختبار: scripts/test-retcheck.js */
const AdminRetCheck = (() => {
  const A = () => (typeof Admin !== "undefined" ? Admin : {});
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = s => (typeof AdminI18n !== "undefined" && AdminI18n.t ? AdminI18n.t(s) : s);
  const KEY = "retfile", DKEY = "retdays", SHIPPED = /^(expediee|livree|echec)$/;
  const S = { loaded: false, data: { files: [], trk: {} }, days: 10, co: "all", host: null, msg: "" };
  const money = n => Math.round(Number(n) || 0).toLocaleString("fr-DZ");
  const stName = { expediee: "في الطريق", livree: "مسلَّم", echec: "فشل / مرتجع", confirmee: "مؤكَّد", nouvelle: "جديد" };
  async function load() {
    if (S.loaded) return; S.loaded = true;
    try { const d = await Priv.get(KEY, null); if (d && d.trk && Array.isArray(d.files)) S.data = d; } catch (_) { }
    try { const n = Number(await Priv.get(DKEY, 0)); if (n >= 1 && n <= 90) S.days = Math.round(n); } catch (_) { }
  }
  async function persist() { try { await Priv.set(KEY, S.data); } catch (_) { } }
  function companies() { try { const all = (A().allDeliveryCompanies && A().allDeliveryCompanies()) || {}; return Object.keys(all).map(k => [k, all[k].name || k]); } catch (_) { return []; } }
  /* الشركة المبدئية: الافتراضية في الإعدادات، وإلا الوحيدة المفعَّلة، وإلا «كل الشركات» */
  function defaultCo() { try { const cfg = A().deliveryCfg || {}, ks = companies().map(c => c[0]), on = ks.filter(k => (cfg[k] || {}).enabled); const d = on.find(k => (cfg[k] || {}).isDefault); return d || (on.length === 1 ? on[0] : "all"); } catch (_) { return "all"; } }
  function coName(k) { const c = companies().find(x => x[0] === k); return c ? c[1] : k; }
  function parcels() { const Ad = A(); return (Ad.orders || []).map(o => { const t = Ad.trackingOf ? Ad.trackingOf(o) : null; return t && t.tracking ? { o, co: t.company, trk: t.tracking } : null; }).filter(Boolean); }
  /* المقارنة: نقية (تأخذ الطرود وكشوف الدفع وملف المرتجعات) فتُختبر مباشرة */
  function compare(list, pay, ret, days, co, now) {
    const out = { missing: [], fix: [], unknown: [], match: 0 }, lim = days * 864e5, mine = new Set(list.map(x => x.trk));
    list.filter(x => co === "all" || x.co === co).forEach(x => {
      const o = x.o, inPay = !!pay[x.trk], inRet = !!ret[x.trk]; if (o.status === "annulee") return;
      if (!inPay && !inRet) { if (SHIPPED.test(String(o.status || "")) && now - (Date.parse(o.date) || now) >= lim) out.missing.push(x); }
      else if (inRet && o.status !== "echec") out.fix.push(x); else out.match++;
    });
    Object.keys(ret).filter(t => !mine.has(t) && (co === "all" || ret[t].co === co)).forEach(t => out.unknown.push({ trk: t, co: ret[t].co, st: ret[t].st }));
    return out;
  }
  async function importFile(file, co) {
    const Ad = A(), nm = coName(co);
    const rows = /\.csv$/i.test(file.name) ? Ad.csvRows(await file.text()) : await Ad.xlsxRows(await file.arrayBuffer());
    let plan = AdminStmt.analyze(rows); const mapAll = (await Priv.get("stmtmap", {})) || {}; let sg = AdminStmt.sig(plan.hdr, co + ":ret");
    if (mapAll[sg] && mapAll[sg].idx) plan.idx = mapAll[sg].idx;
    if (plan.idx.trk == null) {       /* ملف المرتجعات لا يحتاج إلا عمود التتبع: لا نافذة مطابقة ما دام مكتشَفاً */
      const r = await AdminStmt.ask(rows, plan, nm); if (!r) return null;
      plan = AdminStmt.analyze(rows, r.hi); plan.idx = r.idx; sg = AdminStmt.sig(plan.hdr, co + ":ret"); mapAll[sg] = { idx: r.idx, ts: Date.now() };
    } else if (!mapAll[sg]) mapAll[sg] = { idx: plan.idx, ts: Date.now() };
    try { const ks = Object.keys(mapAll); if (ks.length > 60) ks.sort((x, y) => (mapAll[x].ts || 0) - (mapAll[y].ts || 0)).slice(0, ks.length - 60).forEach(k => { delete mapAll[k]; }); await Priv.set("stmtmap", mapAll); } catch (_) { }
    const idx = plan.idx, got = {};
    rows.slice(plan.hi + 1).forEach(r => { const t = String(r[idx.trk] == null ? "" : r[idx.trk]).trim(); if (AdminStmt.isTrk(t)) got[t] = { st: idx.st != null && r[idx.st] != null ? String(r[idx.st]).slice(0, 40) : "" }; });
    const n = Object.keys(got).length; if (!n) throw new Error(T("لا توجد طرود في الملف"));
    const id = Date.now().toString(36), now = Date.now();
    Object.keys(got).forEach(t => { S.data.trk[t] = { co, id, st: got[t].st, ts: now }; });
    S.data.files.push({ id, co, file: String(file.name).slice(0, 80), n, ts: now });
    if (S.data.files.length > 40) { const old = S.data.files.shift(); Object.keys(S.data.trk).forEach(t => { if (S.data.trk[t].id === old.id) delete S.data.trk[t]; }); }
    await persist(); return { n, nm };
  }
  async function delFile(id) {
    S.data.files = S.data.files.filter(f => f.id !== id); Object.keys(S.data.trk).forEach(t => { if (S.data.trk[t].id === id) delete S.data.trk[t]; }); await persist();
  }
  function setStatusEchec(x) { const Ad = A(), i = (Ad.orders || []).indexOf(x.o); if (i < 0 || !Ad.changeStatus) return false; Ad.changeStatus(i, "echec"); return true; }
  function csvOf(L) {
    const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    return "﻿" + ["Tracking,Order,Client,Phone,Company,Date,Status,Amount"].concat(L.map(x => [x.trk, x.o.id, x.o.name, x.o.phone, coName(x.co), String(x.o.date || "").slice(0, 10), x.o.status, x.o.total].map(q).join(","))).join("\n");
  }
  function table(L) {
    const row = x => `<tr><td>${esc(String(x.o.id).slice(-6))}</td><td style="text-align:start">${esc(x.o.name)}</td><td dir="ltr">${esc(x.o.phone)}</td><td>${esc(coName(x.co))}</td><td dir="ltr">${esc(x.trk)}</td><td>${esc(String(x.o.date || "").slice(0, 10))}</td><td>${esc(T(stName[x.o.status] || x.o.status || ""))}</td><td>${money(x.o.total)}</td>${x.act || ""}</tr>`;
    return `<div style="overflow:auto"><table style="border-collapse:collapse;min-width:620px;width:100%"><thead><tr style="opacity:.75;white-space:nowrap"><th>${T("الطلب")}</th><th style="text-align:start">${T("الزبون")}</th><th>${T("الهاتف")}</th><th>${T("الشركة")}</th><th>${T("التتبع")}</th><th>${T("التاريخ")}</th><th>${T("الحالة")}</th><th>${T("المبلغ")}</th>${L.some(x => x.act) ? "<th></th>" : ""}</tr></thead><tbody style="white-space:nowrap">${L.map(row).join("")}</tbody></table></div>`;
  }
  function html() {
    const cmp = compare(parcels(), A().ydActual || {}, S.data.trk, S.days, S.co, Date.now()), coOpts = [["all", T("كل الشركات")]].concat(companies());
    const chip = (n, l, c) => `<div class="rt-card" style="min-width:120px"><small>${l}</small><b${c ? ` style="color:${c}"` : ""}>${n}</b></div>`;
    const files = S.data.files.filter(f => S.co === "all" || f.co === S.co);
    const fix = cmp.fix.map(x => Object.assign({}, x, { act: `<td><button type="button" class="rt-btn" data-rcfix="${esc(x.trk)}">${T("اعتماد كمرتجع")}</button></td>` }));
    return `<style>#rc-host{display:grid;gap:14px;color:inherit;margin-top:14px;min-width:0}#rc-host .rt-card{padding:16px;border:1px solid rgba(128,128,128,.28);border-radius:18px;background:rgba(128,128,128,.08);min-width:0}#rc-host .rt-head{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}#rc-host .rt-note{opacity:.78;font-size:.88rem;line-height:1.8}#rc-host .rt-btn{padding:9px 14px;border-radius:12px;font:inherit;font-weight:800;color:inherit;background:rgba(128,128,128,.14);border:1px solid rgba(128,128,128,.4);cursor:pointer}#rc-host .rt-btn.rt-primary{background:linear-gradient(#effe17,#e2fe17);color:#1f2123;border-color:#91ac10}#rc-host select,#rc-host input[type=number]{padding:8px 10px;border-radius:10px}#rc-host table{border-collapse:collapse}#rc-host th,#rc-host td{padding:.5rem .6rem;border-bottom:1px solid rgba(128,128,128,.22);text-align:center}</style><section class="rt-card" id="rc-box"><div class="rt-head" style="margin:0 0 8px"><div><b>${T("مطابقة الطرود مع الشركة")}</b><div class="rt-note">${T("ارفع ملف مرتجعات الشركة فتقارنه المنصة بطرودك وبكشوف الدفع المستوردة. الطرد المفقود: مسجَّل عندك ولا يظهر في المدفوعات ولا في المرتجعات.")}</div></div></div>
      <div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap"><select id="rc-co" style="width:auto">${coOpts.map(c => `<option value="${esc(c[0])}"${S.co === c[0] ? " selected" : ""}>${esc(c[1])}</option>`).join("")}</select>
        <label class="rt-note" style="display:flex;gap:.3rem;align-items:center">${T("المهلة (أيام)")} <input id="rc-days" type="number" min="1" max="90" value="${S.days}" style="width:70px"></label>
        <button type="button" class="rt-btn rt-primary" id="rc-imp">${T("📥 استيراد ملف المرتجعات")}</button></div>
      ${S.msg ? `<p class="rt-note" id="rc-msg">${esc(S.msg)}</p>` : ""}
      ${files.length ? `<div class="rt-note" style="margin-top:8px">${T("ملفات المرتجعات المستوردة")}: ${files.map(f => `<span dir="ltr">${esc(f.file)}</span> (${f.n}) <button type="button" class="rt-btn" data-rcdel="${esc(f.id)}">${T("حذف")}</button>`).join(" · ")}</div>` : `<p class="rt-note" style="margin-top:8px">${T("لا ملف مرتجعات مستورد بعد.")}</p>`}
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin:10px 0">${chip(cmp.match, T("مطابق"))}${chip(cmp.missing.length, T("مفقود عند الشركة"), cmp.missing.length ? "#ef4444" : "")}${chip(cmp.fix.length, T("يلزم تعديل حالته"), cmp.fix.length ? "#f59e0b" : "")}${chip(cmp.unknown.length, T("غير معروف"))}</div></section>
      <section class="rt-card" id="rc-missing"><b>${T("🔎 مفقودة عند الشركة")}</b><div class="rt-note">${T("مسجَّلة عندك منذ أكثر من")} ${S.days} ${T("يوماً ولم تظهر في أي كشف دفع ولا في ملف المرتجعات.")}</div>
        ${cmp.missing.length ? `<div style="display:flex;gap:.4rem;margin:6px 0"><button type="button" class="rt-btn" id="rc-copy">${T("نسخ أرقام التتبع")}</button><button type="button" class="rt-btn" id="rc-csv">${T("تصدير CSV")}</button></div>${table(cmp.missing)}` : `<p class="rt-note">${T("لا شيء مفقود.")}</p>`}</section>
      ${cmp.fix.length ? `<section class="rt-card" id="rc-fix"><b>${T("↩ في ملف المرتجعات وحالتها عندك ليست «مرتجع»")}</b><div style="margin:6px 0"><button type="button" class="rt-btn rt-primary" id="rc-fixall">${T("اعتماد الكل كمرتجع")}</button></div>${table(fix)}</section>` : ""}
      ${cmp.unknown.length ? `<section class="rt-card" id="rc-unk"><b>${T("❓ في ملف الشركة ولا طلب لها عندك")}</b><div class="rt-note" dir="ltr" style="text-align:start">${cmp.unknown.slice(0, 80).map(x => esc(x.trk)).join(" · ")}${cmp.unknown.length > 80 ? " …" : ""}</div></section>` : ""}`;
  }
  function redraw() { if (!S.host) return; S.host.innerHTML = html(); wire(); }
  function wire() {
    const h = S.host, $ = s => h.querySelector(s); if (!h) return;
    $("#rc-co").onchange = e => { S.co = e.target.value; S.coSet = true; S.msg = ""; redraw(); };
    $("#rc-days").onchange = async e => { const n = Math.round(Number(e.target.value)); S.days = n >= 1 && n <= 90 ? n : 10; try { await Priv.set(DKEY, S.days); } catch (_) { } redraw(); };
    $("#rc-imp").onclick = () => { if (S.co === "all") { S.msg = T("اختر شركة أولاً قبل الاستيراد."); redraw(); const sel = h.querySelector("#rc-co"); if (sel) { try { sel.focus(); } catch (_) { } } return; } S.pendCo = S.co; fileInput().click(); };
    h.querySelectorAll("[data-rcdel]").forEach(b => { b.onclick = async () => { if (!confirm(T("حذف ملف المرتجعات هذا من المقارنة؟"))) return; await delFile(b.dataset.rcdel); redraw(); }; });
    const cmp = () => compare(parcels(), A().ydActual || {}, S.data.trk, S.days, S.co, Date.now());
    if ($("#rc-copy")) $("#rc-copy").onclick = () => { const t = cmp().missing.map(x => x.trk).join("\n"); try { navigator.clipboard.writeText(t); S.msg = "✅ " + T("نُسخت أرقام التتبع"); } catch (_) { S.msg = t; } redraw(); };
    if ($("#rc-csv")) $("#rc-csv").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csvOf(cmp().missing)], { type: "text/csv;charset=utf-8" })); a.download = "missing-parcels.csv"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
    h.querySelectorAll("[data-rcfix]").forEach(b => { b.onclick = () => { const x = cmp().fix.find(y => y.trk === b.dataset.rcfix); if (x && setStatusEchec(x)) { S.msg = "✅ " + T("اعتُمد كمرتجع"); } redraw(); }; });
    if ($("#rc-fixall")) $("#rc-fixall").onclick = () => { const L = cmp().fix; if (!confirm(T("اعتماد كل هذه الطرود كمرتجعة؟") + " (" + L.length + ")")) return; let n = 0; L.forEach(x => { if (setStatusEchec(x)) n++; }); S.msg = "✅ " + T("اعتُمد كمرتجع") + ": " + n; redraw(); };
  }
  /* حقل الملف يُنشأ مرة واحدة في body: لا يتأثر بإعادة رسم صفحة المرتجعات أثناء نافذة اختيار الملف */
  function fileInput() {
    let f = document.getElementById("rc-file-g"); if (f) return f;
    f = document.createElement("input"); f.type = "file"; f.id = "rc-file-g"; f.accept = ".xlsx,.csv"; f.hidden = true; document.body.appendChild(f);
    f.onchange = async e => { const file = f.files && f.files[0], co = S.pendCo || S.co; f.value = ""; if (!file) return; try { const r = await importFile(file, co); S.msg = r ? "✅ " + T("استُوردت") + " " + r.n + " " + T("طرد") + " — " + r.nm : ""; } catch (err) { S.msg = "❌ " + String(err.message || err).slice(0, 160); } redraw(); };
    return f;
  }
  async function mount(host, co) { S.host = host; if (co) S.co = co; else if (!S.coSet) { S.co = defaultCo(); S.coSet = true; } await load(); redraw(); }
  return { mount, compare, importFile, S, _t: { parcels, csvOf } };
})();
