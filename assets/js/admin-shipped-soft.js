/* «الطلبات المسجلة» حسب التصميم: رأس، أزرار (بداية جديدة/الأرشيف/الفترة الحالية)، أربع بطاقات إحصاء، بطاقة شركات التوصيل (الكل + كل شركة)،
   بحث + «فلاتر»، صف فلاتر (الحالة/الولاية/من/إلى)، شريط ملخص، وجدول موحَّد (التتبع+نسخ، تاريخ التسجيل، العميل/الولاية، الحالة، قائمة ⋮).
   يقرأ Admin.shippedOrders() وAdmin.shipRaw فقط؛ بقية أدوات الصفحة القديمة (بطاقات الشركات، التنبيهات، الإعدادات) تبقى تحت زر «أدوات الشركة والتنبيهات». */
(function () {
  /* التصميم الحالي مفعَّل؛ يُعطَّل فقط بـ localStorage.sh_soft = "0" (يعود عرض بطاقات الشركات القديم) */
  try { if (localStorage.getItem("sh_soft") === "0") { window.AdminShippedSoft = { draw() { }, S: {} }; return; } } catch (e) { }
  const $ = id => document.getElementById(id), T = s => (window.AdminI18n && AdminI18n.t) ? AdminI18n.t(s) : s;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = { co: "", st: "", wil: "", from: "", to: "", q: "", sel: new Set(), tools: false, adv: false, lim: 25 };
  const A = () => (typeof Admin !== "undefined" ? Admin : null);
  const I = {
    box: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
    arch: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    chv: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    ok: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
    truck: '<svg viewBox="0 0 24 24"><path d="M2 6h11v9H2zM13 9h4l3 3v3h-7"/><circle cx="6.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/></svg>',
    ret: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
    srch: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    flt: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 011-1h10"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>',
    hour: '<svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/></svg>',
    coin: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>'
  };
  /* تصنيف الحالة: مسلَّم / مرتجع / في المركز (وصل محطة الشركة) / قيد التوصيل / قيد التجهيز */
  function cls(o, raw) {
    if (o.status === "livree") return "ok";
    if (o.status === "echec" || o.status === "annulee") return "ret";
    if (o.status === "expediee") return /station|centre|stop|agence|bureau|مركز|مكتب/i.test(String(raw || "")) ? "ctr" : "way";
    return "prep";
  }
  const LBL = { ok: "مُسلَّم", ret: "مرتجع", ctr: "في المركز", way: "قيد التوصيل", prep: "قيد التجهيز" };
  const IC = { ok: I.ok, ret: I.ret, ctr: I.box, way: I.truck, prep: I.hour };
  const dz = n => Math.round(Number(n) || 0).toLocaleString("fr-DZ");
  const ymd = d => { const x = new Date(d); return isNaN(x) ? "" : x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const FD = t => String(t == null ? "" : t).normalize("NFD").replace(/[̀-ًͯ-ٰٟ]/g, "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");

  /* مكتب Stop Desk للطلب (أو تنبيه إن لم يُحدَّد) تحت الولاية */
  function deskTxt(r) { if (r.o.dtype !== "stop") return ""; const d = String(r.o.desk || "").trim(); return d ? '<small class="dk">' + esc(d) + "</small>" : '<small class="dk miss">' + esc(T("المكتب غير محدد")) + "</small>"; }
  /* اسم شركة التوصيل (والناقل المختار في نموذج الطلب إن وُجد) تحت رقم التتبع */
  function coTxt(r) { let t = ""; try { const a = A(); t = a && a.coText ? a.coText(r.o) : ""; if (!t && a && a.coLabel) t = a.coLabel(r.t.company); } catch (e) { } return t ? '<small class="co">' + esc(t) + "</small>" : ""; }
  /* حالة الطرد كما تراها كل شركة (ياليدين: من قائمة طرود حسابها المحمَّلة؛ غيرها: الحالة الخام المحفوظة) ولونها كما في السابق (ys-*) */
  function ysOf(s, c) {
    const n = FD(s); if (!n) return { ok: "sy-liv", ret: "sy-ret", ctr: "sy-go", way: "sy-exp", prep: "sy-prep" }[c] || "sy-def";
    if (/^livre/.test(n) || (/deliver|مسلم|تم التسليم/.test(n) && !/non liv|echou|retour|return/.test(n))) return "sy-liv";
    if (/tentative|echouee/.test(n)) return "sy-try";
    if (/retour a retirer|a retirer/.test(n)) return "sy-ret2";
    if (/partial|partiel/.test(n)) return "sy-part";
    if (/retourn|retour|return|مرتجع/.test(n)) return "sy-ret";
    if (/echec|fail|annul|cancel|refus|rejet|فشل|ملغ/.test(n)) return "sy-fail";
    if (/expedi|sorti en livraison|en livraison|out for delivery|shipp|في الطريق|مشحون/.test(n)) return "sy-exp";
    if (/preparation|prepar|pret|ready|pending|attente|processing|قيد التجهيز|تجهيز/.test(n)) return "sy-prep";
    if (/vers |station|centre|transfert|localisation|transit|ramass|collect|enleve|dispatch|sorti|reception|hub|stop|agence|bureau|مركز|مكتب/.test(n)) return "sy-go";
    return "sy-def";
  }
  function rowsAll() {
    const a = A(); if (!a || !a.shippedOrders) return []; const raw = a.shipRaw || {}, ydm = new Map();
    try { const Y = typeof AdminYd !== "undefined" ? AdminYd : null, rr = (Y && Y.S && ((Y.S.raw && Y.S.raw.length) ? Y.S.raw : Y.S.rows)) || []; rr.forEach(x => { if (x && x.tracking && x.status) ydm.set(String(x.tracking), String(x.status).trim()); }); } catch (e) { }
    return a.shippedOrders().map(x => {
      const rw = String((raw[x.o.id] || {}).raw || "").trim(), st2 = (x.t.company === "yalidine" && ydm.get(String(x.t.tracking))) || rw, c = cls(x.o, rw || st2);
      let sl = T(LBL[c]), sk = "g:" + c;
      if (st2) {
        const lab = p => { try { return x.t.company === "yalidine" || !a.coStatusLabel ? p : (a.coStatusLabel(x.t.company, p) || p); } catch (e) { return p; } };
        const parts = String(st2).split(/\s*[·|]\s*/).filter(Boolean);      /* حالة مركّبة «Livré · delivered»: تُختصر لأول جزء معروف فلا تتكرر الحالة بصيغ مختلفة */
        sl = parts.length > 1 ? (parts.map(p => ({ p, l: lab(p) })).find(e => e.l !== e.p) || { l: lab(parts[0]) }).l : lab(st2);
        sk = "s:" + FD(sl);
      }
      return Object.assign({}, x, { raw: rw, c, sl, sk, sy: ysOf(st2, c) });
    });
  }
  function filtered(all, noSt) {
    const q = FD(S.q.trim());
    return all.filter(r => (!S.co || r.t.company === S.co) && (noSt || !S.st || r.sk === S.st) && (!S.wil || r.o.wilaya === S.wil) && (!S.from || ymd(r.o.date) >= S.from) && (!S.to || ymd(r.o.date) <= S.to) && (!q || FD([r.t.tracking, r.o.name, r.o.phone, r.o.id, r.o.wilaya, r.o.commune].join(" ")).includes(q)));
  }
  function build() {
    const tab = $("tab-shipped"); if (!tab || $("sh-soft")) return;
    const box = document.createElement("div"); box.id = "sh-soft";
    box.innerHTML = '<div class="ord-head"><span class="ord-ic">' + I.box + '</span><div><h2>' + T("الطلبات المسجلة") + "</h2><p>" + T("متابعة حالة الطرود المسجلة لدى شركات التوصيل") + "</p></div></div>" +
      '<div class="sh-ab"><button type="button" data-sh="new">' + I.undo + "<span>" + T("بداية جديدة") + '</span></button><button type="button" data-sh="arch">' + I.arch + "<span>" + T("الأرشيف") + '</span></button><button type="button" data-sh="per">' + I.cal + '<span id="sh-per">' + T("الفترة الحالية") + "</span><i>" + I.chv + "</i></button></div>" +
      '<div class="ord-stats sh-stats"><div class="os">' + I.box + "<span>" + T("إجمالي الطرود") + '</span><b id="shs-t">0</b></div><div class="os os-g">' + I.ok + "<span>" + T("مُسلَّم") + '</span><b id="shs-ok">0</b></div><div class="os os-b">' + I.truck + "<span>" + T("قيد التوصيل") + '</span><b id="shs-way">0</b></div><div class="os os-r">' + I.ret + "<span>" + T("مرتجع") + '</span><b id="shs-ret">0</b></div></div>' +
      '<div class="card sh-cos"><button type="button" class="sh-cosh" data-sh="cof">' + I.truck + "<b>" + T("شركات التوصيل") + '</b><i id="sh-cn"></i><span class="cf-c">' + I.chv + '</span></button><div id="sh-chips"></div></div>' +
      '<div class="sh-srch"><label class="sh-inp"><i>' + I.srch + '</i><input id="sh-q" type="search" placeholder="' + esc(T("ابحث بالتتبع أو الاسم أو الهاتف أو رقم الطلب...")) + '"></label><button type="button" class="sh-flt" data-sh="tools"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg><span>Action</span><i>' + I.chv + '</i></button><div class="sh-tools" id="sh-tools" hidden></div></div>' +
      '<div class="sh-fl"><div class="sh-stc" id="sh-stc"></div><label class="sh-sel"><select id="sh-wil"><option value="">' + T("كل الولايات") + '</option></select><u>' + I.chv + '</u></label><label class="sh-sel sh-dt"><span>' + T("من") + '</span><input id="sh-from" type="date"></label><label class="sh-sel sh-dt"><span>' + T("إلى") + '</span><input id="sh-to" type="date"></label></div>' +
      '<div class="sh-sum" id="sh-sum"></div>' +
      '<div id="sh-selbar" class="sh-selbar" hidden></div>' +
      '<div class="card sh-tbc"><table class="sh-t" data-nomc="1"><thead><tr><th><input type="checkbox" id="sh-all"></th><th>' + T("التتبع") + "</th><th>" + T("الشركة") + "</th><th>" + T("تاريخ التسجيل") + "</th><th>" + T("العميل") + "</th><th>" + T("الولاية") + "</th><th>" + T("التوصيل") + "</th><th>" + T("الحالة") + '</th><th></th></tr></thead><tbody id="sh-body"></tbody></table><div id="sh-empty" class="sh-empty" hidden></div><button type="button" id="sh-more" class="sh-more" data-sh="more" hidden></button></div>' +
      "";      /* زر «أدوات الشركة والتنبيهات» حُذف (طلب صاحب المتجر): التنبيهات في الجرس، وإحصائيات الإرسال اليومية تظهر أسفل الجدول */
    tab.insertBefore(box, tab.firstChild); tab.classList.add("sh-soft-on");
    // الأدوات الثانوية (أزرار الصفحة القديمة) داخل «فلاتر»
    const tools = $("sh-tools");      // أدوات الصفحة القديمة مجمَّعة بعناوين: تحديث ومزامنة / طباعة وتصدير / عرض (بلا تعريفة WeCan ولا مطابقة ياليدين بطلب صاحب المتجر)
    [["تحديث ومزامنة", ["ship-sync-btn", "ship-recent-btn", "ship-imp-btn"]], ["طباعة وتصدير", ["ship-prep-btn", "ship-bord-btn", "ship-csv-btn"]], ["عرض", ["ship-sent-btn"]]].forEach(([t, ids]) => { const g = document.createElement("div"); g.className = "sh-tg"; g.innerHTML = "<h6></h6><div class=\"sh-tgb\"></div>"; g.querySelector("h6").textContent = T(t); ids.forEach(id => { const e = $(id); if (e) g.querySelector(".sh-tgb").appendChild(e); }); tools.appendChild(g); });
    window.__shSoftOn = true; const bb = $("ship-bord-btn"); if (bb) bb.onclick = printSel;      /* الطباعة للمحدد فقط */
    document.addEventListener("click", e => { if (!S.tools) return; if (e.target.closest("#sh-tools button")) { setTimeout(() => closeTools(), 0); return; } if (!S.sel.size && !e.target.closest("#sh-tools,[data-sh=tools]")) closeTools(); }, true);      /* مع وجود تحديد تبقى القائمة مفتوحة أثناء تحديد المزيد */
    box.addEventListener("click", onClick); box.addEventListener("input", onInput); box.addEventListener("change", onInput);
  }
  function onInput(e) {
    const t = e.target; if (!t) return;
    if (t.id === "sh-q") { S.q = t.value; S.lim = 25; const o = $("ship-q"); if (o) o.value = t.value; draw(); }
    else if (t.id === "sh-wil") { S.wil = t.value; S.lim = 25; draw(); }
    else if (t.id === "sh-from") { S.from = t.value; draw(); } else if (t.id === "sh-to") { S.to = t.value; draw(); }
    else if (t.id === "sh-all") { const L = filtered(rowsAll()).slice(0, S.lim); L.forEach(r => t.checked ? S.sel.add(r.t.tracking) : S.sel.delete(r.t.tracking)); draw(); }
    else if (t.matches && t.matches(".sh-ck")) { t.checked ? S.sel.add(t.dataset.t) : S.sel.delete(t.dataset.t); selbar(); }
  }
  function toast(m) { try { window.toast && window.toast(m); } catch (e) { } }
  function copy(txt) { try { navigator.clipboard.writeText(txt); toast("✅ " + T("نُسخ")); } catch (e) { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (x) { } t.remove(); toast("✅ " + T("نُسخ")); } }
  /* إجراءات الطلب المرسَل: تعديل (كامل أو بحذف الطرد قيد التحضير ثم إعادة الإرسال) وحذف الطرد عند الشركة ما دام قيد التحضير */
  function rowActs(a, r, at) { try { const o = r.o, prep = a.isPrepared && a.isPrepared(o), ed = prep || (a.canFullEdit && a.canFullEdit(o)) || (window.OrderEdit && OrderEdit.canEdit(o)), can = !window.AdminRoles || !AdminRoles.can || AdminRoles.can("orders.delete") !== false; return (ed ? '<button data-' + at + '="edit">' + T("تعديل الطلب") + "</button>" : "") + (can ? '<button data-' + at + '="del">' + T("حذف الطلب") + "</button>" : ""); } catch (e) { return ""; } }
  function menu(btn, r) {
    document.querySelectorAll(".sh-menu").forEach(m => m.remove()); const a = A(); const m = document.createElement("div"); m.className = "sh-menu";
    m.innerHTML = '<button data-m="prev">' + T("معاينة الطلب") + '</button><button data-m="insp">' + T("فحص الطرد عند الشركة") + '</button><button data-m="copy">' + T("نسخ رقم التتبع") + "</button>" + rowActs(a, r, "m");
    document.body.appendChild(m); const b = btn.getBoundingClientRect(); m.style.top = Math.min(innerHeight - 140, b.bottom + 4 + scrollY) + "px"; m.style.left = Math.max(8, b.left + scrollX) + "px";
    m.addEventListener("click", ev => { const k = ev.target.closest("[data-m]"); if (!k) return; m.remove(); try { if (k.dataset.m === "prev") a.openOrderPreview(r.i); else if (k.dataset.m === "insp") a.coInspect(r.i); else if (k.dataset.m === "edit") a.editShipped(r.i); else if (k.dataset.m === "del") Promise.resolve(a.deleteShipped(r.i)).then(() => { S.sel.delete(r.t.tracking); draw(); }); else copy(r.t.tracking); } catch (e) { } });
    setTimeout(() => document.addEventListener("click", function h(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener("click", h); } }), 0);
  }
  function onClick(e) {
    const b = e.target.closest("[data-sh],[data-trk],[data-kb],[data-co],[data-st]"); if (!b) return; const a = A(), AR = typeof AdminArchive !== "undefined" ? AdminArchive : null;
    if (b.dataset.sh === "stx") { const c = $("sh-stc"); if (c) c.classList.toggle("open"); return; }
    if (b.dataset.st !== undefined) { S.st = b.dataset.st; S.lim = 25; draw(); return; }
    if (b.dataset.sh === "cof") { const c = b.closest(".sh-cos"); if (c) c.classList.toggle("open"); return; }      // صف شركات التوصيل قابل للطيّ (مطوي افتراضياً) كما في صفحة الطلبات
    if (b.dataset.co !== undefined) { S.co = b.dataset.co; S.lim = 25; if (S.co && a) { try { a._shipCo = S.co; a.renderShipped(); } catch (x) { } } draw(); return; }
    if (b.dataset.trk) { copy(b.dataset.trk); return; }
    if (b.dataset.kb) { const r = rowsAll().find(x => x.t.tracking === b.dataset.kb); if (r) menu(b, r); return; }
    const k = b.dataset.sh;
    if (k === "new" || k === "per") { try { AR.show(); } catch (x) { } } else if (k === "arch") { try { AR.browse(); } catch (x) { } }
    else if (k === "tools") { S.tools = !S.tools; $("sh-tools").hidden = !S.tools; b.classList.toggle("on", S.tools); }
    else if (k === "more") { S.lim += 25; draw(); }
    else if (k === "adv") { S.adv = !S.adv; $("tab-shipped").classList.toggle("sh-adv-on", S.adv); b.classList.toggle("open", S.adv); }
    else if (k === "csvsel") { const rows = rowsAll().filter(r => S.sel.has(r.t.tracking)); const csv = "﻿tracking,date,name,wilaya,status,total\n" + rows.map(r => [r.t.tracking, ymd(r.o.date), r.o.name, r.o.wilaya, LBL[r.c], r.o.total].map(v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"').join(",")).join("\n"); const u = URL.createObjectURL(new Blob([csv], { type: "text/csv" })), l = document.createElement("a"); l.href = u; l.download = "shipped.csv"; document.body.appendChild(l); l.click(); l.remove(); }
    else if (k === "printsel") printSel(); else if (k === "prevone" || k === "edit" || k === "del") { const r = rowsAll().find(x => S.sel.has(x.t.tracking)); if (r && a) { if (k === "prevone") a.openOrderPreview(r.i); else if (k === "edit") a.editShipped(r.i); else Promise.resolve(a.deleteShipped(r.i)).then(() => { S.sel.delete(r.t.tracking); draw(); }); } }
    else if (k === "copysel") { copy([...S.sel].join("\n")); } else if (k === "clrsel") { S.sel.clear(); draw(); }
  }
  function closeTools() { S.tools = false; const t = $("sh-tools"); if (t) t.hidden = true; const b = document.querySelector("#sh-soft [data-sh=tools]"); if (b) b.classList.remove("on"); }
  /* طباعة بوردرو الطرود المحدَّدة فقط */
  function printSel() { const a = A(); if (!a || !a.bordPrintList) return; if (!S.sel.size) { try { toast(T("حدّد الطلبات المراد طباعتها أولاً")); } catch (e) { } return; } const list = (a.shippedOrders() || []).filter(x => S.sel.has(x.t.tracking)); if (list.length) return a.bordPrintList(list); }
  function bordLabel() { const bb = $("ship-bord-btn"); if (!bb) return; const want = "🖨 " + T("طباعة المحدد") + (S.sel.size ? " (" + S.sel.size + ")" : ""); if (bb.dataset.lbl !== want) { bb.dataset.lbl = want; bb.textContent = want; } }
  /* قائمة Action: عند وجود تحديد تعرض إجراءات المحدَّد وحدها (طباعة المحدد، نسخ التتبع، CSV، ومع طلب واحد معاينة/تعديل/حذف) وتُفتح تلقائياً؛ بلا تحديد تعرض أدوات الصفحة (تحديث/مزامنة/عرض) */
  function selbar() { try { bordLabel(); } catch (e) { } const s = $("sh-selbar"); if (s) s.hidden = true; const tl = $("sh-tools"); if (!tl) return; const tb = document.querySelector("#sh-soft [data-sh=tools]");
    let g = tl.querySelector(".sh-tsel");
    if (!S.sel.size) { if (g) g.remove(); tl.classList.remove("sel"); S.had = false; return; }
    const one = S.sel.size === 1 ? rowsAll().find(r => r.t.tracking === [...S.sel][0]) : null, a = A();
    const h = "<h6><b>" + S.sel.size + "</b> " + T("محدّد") + '</h6><div class="sh-tgb"><button type="button" data-sh="printsel">' + T("طباعة المحدد") + '</button><button type="button" data-sh="copysel">' + T("نسخ أرقام التتبع") + '</button><button type="button" data-sh="csvsel">CSV</button>' + (one && a ? '<button type="button" data-sh="prevone">' + T("معاينة الطلب") + "</button>" + rowActs(a, one, "sh") : "") + '<button type="button" data-sh="clrsel">' + T("إلغاء التحديد") + "</button></div>";
    if (!g) { g = document.createElement("div"); g.className = "sh-tg sh-tsel"; tl.insertBefore(g, tl.firstChild); }
    if (g.dataset.h !== h) { g.dataset.h = h; g.innerHTML = h; }
    tl.classList.add("sel");
    if (!S.had) { S.had = true; S.tools = true; tl.hidden = false; if (tb) tb.classList.add("on"); } }
  function draw() {
    const tab = $("tab-shipped"); if (!tab || !tab.offsetParent) return; build(); const a = A(); if (!a) return;
    const all = rowsAll(), set = (id, v) => { const e = $(id); if (e && e.textContent !== String(v)) e.textContent = v; };
    /* بطاقات الأعلى تتبع الشركة المختارة وبقية الفلاتر (عدا حالة الشركة) فتطابق الملخّص تحت القائمة؛ وشرائح الشركات تبقى بإجمالي كل شركة */
    const base = filtered(all, true), cnt = k => base.filter(r => r.c === k).length;
    set("shs-t", base.length); set("shs-ok", cnt("ok")); set("shs-way", cnt("way") + cnt("ctr") + cnt("prep")); set("shs-ret", cnt("ret"));
    const AR = typeof AdminArchive !== "undefined" ? AdminArchive : null; if (AR && AR.S) { const p = $("sh-per"); if (p) { const want = T("الفترة الحالية"); if (p.textContent !== want) p.textContent = want; p.parentElement.title = AR.S.cut ? new Date(AR.S.cut).toISOString().slice(0, 10) : ""; } }
    // شركات التوصيل: «الكل» + كل شركة
    const by = {}; all.forEach(r => { by[r.t.company] = (by[r.t.company] || 0) + 1; });
    let dk = ""; try { dk = (a.activeCompanyKey && a.activeCompanyKey()) || ""; } catch (e) { }
    let en = []; try { en = a.enabledCompanyKeys ? a.enabledCompanyKeys() : []; } catch (e) { }
    en.forEach(k => { if (!(k in by)) by[k] = 0; });      /* كل الشركات المفعَّلة تظهر ولو بلا طلبات */
    const keys = Object.keys(by).sort((x, y) => (y === dk) - (x === dk) || by[y] - by[x]), lbl = k => (a.coLabel ? a.coLabel(k) : k);
    if (!S.coInit && all.length) { S.coInit = true; if (dk && by[dk] != null) { S.co = dk; try { a._shipCo = dk; } catch (e) { } } }      /* الشركة الافتراضية مختارة عند الفتح فتظهر نتائجها أولاً */
    const chip = (k, l, n) => '<button type="button" data-co="' + esc(k) + '" class="' + (S.co === k ? "on" : "") + '"><span>' + esc(l) + "</span><b>" + n + "</b></button>";
    const cn = $("sh-cn"); if (cn && cn.textContent !== String(keys.length)) cn.textContent = keys.length; const ch = $("sh-chips"); const html = chip("", T("الكل"), all.length) + keys.map(k => chip(k, lbl(k), by[k])).join("") + ""; if (ch && ch.dataset.h !== html) { ch.innerHTML = html; ch.dataset.h = html; }
    // قائمة الولايات
    const ws = [...new Set(all.map(r => r.o.wilaya).filter(Boolean))].sort(), sw = $("sh-wil"); if (sw && sw.dataset.n !== ws.join("|")) { sw.dataset.n = ws.join("|"); sw.innerHTML = '<option value="">' + T("كل الولايات") + "</option>" + ws.map(w => '<option value="' + esc(w) + '"' + (S.wil === w ? " selected" : "") + ">" + esc(w) + "</option>").join(""); }
    // حالات الشركات كما هي (بألوانها وعدد الطلبات لكل حالة) مع بقية الفلاتر
    { const g = new Map(); filtered(all, true).forEach(r => { const e = g.get(r.sk) || { n: 0, l: r.sl, y: r.sy }; e.n++; g.set(r.sk, e); });
      const tot = [...g.values()].reduce((n, e) => n + e.n, 0), ent = [...g.entries()].sort((x, y) => y[1].n - x[1].n), ch = ([k, e]) => '<button type="button" data-st="' + esc(k) + '" class="' + e.y + (S.st === k ? " on" : "") + '"><span>' + esc(e.l) + "</span><b>" + e.n + "</b></button>";
      const sel = S.st && g.has(S.st) ? g.get(S.st) : null, h = '<button type="button" data-st="" class="sy-all' + (!S.st ? " on" : "") + '"><span>' + T("كل الحالات") + "</span><b>" + tot + '</b></button><button type="button" class="sy-tg' + (sel ? " " + sel.y + " on" : "") + '" data-sh="stx"><span>' + (sel ? esc(sel.l) : T("حسب الحالة") + (S.co ? " · " + esc(lbl(S.co)) : "")) + "</span><b>" + (sel ? sel.n : ent.length) + "</b><i>" + I.chv + '</i></button><div class="sh-stl">' + ent.map(ch).join("") + "</div>";
      const sc = $("sh-stc"); if (sc && sc.dataset.h !== h) { sc.innerHTML = h; sc.dataset.h = h; } }
    const L = filtered(all), sh = L.slice(0, S.lim), ok = L.filter(r => r.c === "ok").length, rt = L.filter(r => r.c === "ret").length, wy = L.length - ok - rt, pct = ok + rt ? Math.round(ok / (ok + rt) * 100) : 0;
    $("sh-sum").innerHTML = '<span class="sm-t"><i>' + I.box + "</i><b>" + L.length + "</b> " + T("طرد") + '</span><span class="sm-o"><i>' + I.ok + "</i><b>" + ok + "</b> " + T("ناجح") + " " + pct + '%</span><span class="sm-w"><i>' + I.hour + "</i><b>" + wy + "</b> " + T("قيد") + '</span><span class="sm-r"><i>' + I.ret + "</i><b>" + rt + "</b> " + T("مرتجع") + '</span><span class="sm-v"><i>' + I.coin + "</i><b>" + dz(L.reduce((t, r) => t + (Number(r.o.total) || 0), 0)) + "</b> " + T("دج") + "</span>";
    const tb = $("sh-body"), rowHtml = r => { const d = ymd(r.o.date), tm = new Date(r.o.date).toLocaleTimeString("fr-DZ", { hour: "2-digit", minute: "2-digit" }), stop = r.o.dtype === "stop", dk = String(r.o.desk || "").trim(), ct = (() => { let t = ""; try { const a = A(); t = a && a.coText ? a.coText(r.o) : ""; if (!t && a && a.coLabel) t = a.coLabel(r.t.company); } catch (e) { } return t; })();
      return '<tr><td><input type="checkbox" class="sh-ck" data-t="' + esc(r.t.tracking) + '"' + (S.sel.has(r.t.tracking) ? " checked" : "") + '></td><td class="trk" dir="ltr"><b>' + esc(r.t.tracking) + '</b><button type="button" data-trk="' + esc(r.t.tracking) + '" aria-label="copy">' + I.copy + '</button></td><td class="co">' + esc(ct) + '</td><td class="dt"><b>' + esc(d) + "</b><small>" + I.clock + esc(tm) + '</small></td><td class="cu"><b>' + esc(r.o.name || "") + '</b></td><td class="wl"><small>' + I.pin + esc(r.o.wilaya || "") + '</small></td><td class="dv">' + (stop ? '<em class="sd" title="' + esc(T("توصيل إلى مكتب (Stop Desk)")) + '">SD</em> ' + (dk ? '<small class="dk">' + esc(dk) + "</small>" : '<small class="dk miss">' + esc(T("المكتب غير محدد")) + "</small>") : '<small class="dk home">' + esc(T("المنزل")) + "</small>") + '</td><td><span class="st st-' + r.c + ' ' + r.sy + '" title="' + esc(r.sl) + '">' + IC[r.c] + "<span>" + esc(r.sl) + '</span></span></td><td><button type="button" class="kb" data-kb="' + esc(r.t.tracking) + '" aria-label="menu">' + I.dots + "</button></td></tr>"; };
    const h2 = sh.map(rowHtml).join(""); if (tb.dataset.h !== h2) { tb.innerHTML = h2; tb.dataset.h = h2; }
    const em = $("sh-empty"); em.hidden = !!sh.length; em.textContent = all.length ? T("لا نتائج مطابقة") : T("لا توجد طلبات مسجلة بعد — أكّد طلباً جديداً ليُرسل إلى شركة التوصيل"); const mo = $("sh-more"); mo.hidden = L.length <= sh.length; if (!mo.hidden) mo.textContent = T("عرض المزيد") + " (" + (L.length - sh.length) + ")";
    const ca = $("sh-all"); if (ca) ca.checked = !!sh.length && sh.every(r => S.sel.has(r.t.tracking)); selbar();
  }
  const go = () => { try { draw(); } catch (e) { console.warn("sh-soft", e); } };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", go) : go();
  setInterval(go, 1500);
  window.AdminShippedSoft = { draw: go, S };
})();
