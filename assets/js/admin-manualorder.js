/* طلب يدوي (v1.89.99): إضافة طلب جديد من اللوحة، أو نسخ طلب موجود كطلب جديد (من معاينة الطلب)، أو تعديل كامل لطلب جديد غير مسجَّل لدى الشركة (المنتجات والهاتف أيضاً).
   الإنشاء: API.addOrder (supabase: إدراج بجلسة المدير، php: نقطة order بعلم manual، sheets: إرسال عادي). الطلب الجديد يظهر «في انتظار التأكيد» كأي طلب فيمرّ بنفس مسار التأكيد والإرسال.
   التعديل: API.updateOrderFields (حقول الطلب + المنتجات + الهاتف) وإلا احتياط محلي OrderEdit.stash يُطبَّق عند كل تحميل. دوال parseLines/calc نقية للاختبار. */
window.ManualOrder = (function () {
  const A = () => (typeof Admin !== "undefined" ? Admin : null), W = () => (typeof WILAYAS !== "undefined" ? WILAYAS : []);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => Math.max(0, Math.round(Number(v) || 0)), wOf = n => W().find(x => x.name === n) || null;
  /* «عنوان ×كمية = مبلغ DA» ← [{title,qty,price(للوحدة)}] */
  function parseLines(text) {
    return String(text || "").split(/\n/).map(l => { const m = l.match(/^(.+?)\s*×\s*(\d+)\s*=\s*(\d+)/); if (!m) return null; const q = Math.max(1, Number(m[2]) || 1); return { title: m[1].trim(), qty: q, price: Math.round((Number(m[3]) || 0) / q) }; }).filter(Boolean);
  }
  const amtOf = l => l.amt != null ? num(l.amt) : num(l.qty) * num(l.price);
  function calc(lines, fee, disc) { const sub = (lines || []).reduce((a, l) => a + amtOf(l), 0), d = Math.min(num(disc), sub); return { sub, disc: d, fee: num(fee), total: Math.max(0, sub - d) + num(fee) }; }
  const textOf = lines => lines.map(l => l.title + " ×" + l.qty + " = " + amtOf(l) + " DA").join("\n");
  /* خيارات المنتجات: بسيط، وكل تنويعة فعّالة لمتغيّر */
  function prodOpts() {
    const ad = A(), out = []; ((ad && ad.products) || []).filter(p => p.slug !== "test" && p.active !== false).forEach(p => {
      const t = p.type;
      if (t === "variable") (p.variations || []).filter(v => v && v.active !== false).forEach(v => { const lb = ((p.attributes || []).filter(a => a.variation && v.attrs && v.attrs[a.name] != null).map(a => a.name + ": " + v.attrs[a.name]).join(" / ")); out.push({ slug: p.slug, title: (p.bord || p.title) + (lb ? " — " + lb : ""), name: p.title + (lb ? " — " + lb : ""), price: num(v.price) }); });
      else if (t !== "grouped") out.push({ slug: p.slug, title: p.bord || p.title, name: p.title, price: num(p.price), offers: (p.offers || []).filter(o => o && num(o.qty) > 0 && num(o.price) > 0) });
    });
    return out;
  }
  /* ولاية الانطلاق: الافتراضية من إعدادات الشركة المفعّلة (وإلا الجزائر)، ويمكن تغييرها لهذا الطلب وحده */
  function fromDef(ad) {
    try { const k = ad.activeCompanyKey && ad.activeCompanyKey(), cfg = (k && ad.deliveryCfg && ad.deliveryCfg[k]) || {}, want = ad.normName ? ad.normName(cfg.fromWilayaName || "Alger") : String(cfg.fromWilayaName || "alger").toLowerCase(); const w = W().find(x => !x.par && (ad.normName ? ad.normName(x.name) : String(x.name).toLowerCase()) === want); return w ? w.name : ""; } catch (e) { return ""; }
  }
  /* مصدر سعر التوصيل: أسعار الشركة المفعّلة (الافتراضية في الإعدادات) أو أسعار المناطق؛ يظهر فقط إن كان تسعير الشركة فعّالاً */
  function psHtml(ad, fld) {
    let st = null; try { st = ad.pricingState && ad.pricingState(); } catch (e) {} let fl = null; try { fl = ad.flatShipCfg && ad.flatShipCfg(); } catch (e) {}
    const co = !!(st && st.company); if (!co && !fl) return ""; const sel = fl && fl.on ? "flat" : (co ? "co" : "zones"), o = (v, t) => `<option value="${v}"${v === sel ? " selected" : ""}>${t}</option>`;
    return fld("مصدر سعر التوصيل", `<select id="mo-ps">${co ? o("co", `أسعار ${esc(st.name || "الشركة")} المفعّلة (الافتراضية)`) : ""}${o("zones", "أسعار المناطق (من إعدادات الموقع)")}${fl ? o("flat", "سعر التوصيل الموحّد") : ""}</select>`);
  }
  function fromOpts(ad) { const d = fromDef(ad); return W().filter(x => !x.par).slice().sort((a, b) => a.id - b.id).map(w => `<option value="${esc(w.name)}"${w.name === d ? " selected" : ""}>${w.id} — ${esc(w.name)}${w.name === d ? " (الافتراضية)" : ""}</option>`).join(""); }
  const offLabel = o => (num(o.free) > 0 ? (num(o.qty) - num(o.free)) + " + " + num(o.free) + " مجاناً" : num(o.qty) + (num(o.qty) === 1 ? " قطعة" : " قطع")) + " — " + num(o.price).toLocaleString("fr-DZ") + " دج";
  function offerIdx(l, ofs) {
    if (l.offer != null && ofs[l.offer]) return l.offer;
    let i = ofs.findIndex(o => num(o.qty) === num(l.qty) && Math.abs(amtOf(l) - num(o.price)) <= 1); if (i >= 0) return i;
    return ofs.findIndex(o => { const m = num(l.qty) / num(o.qty); return m > 1 && m === Math.round(m) && Math.abs(amtOf(l) - num(o.price) * m) <= 1; });   /* مضاعفات العرض (عدد العروض) */
  }
  function open(opt) {
    const ad = A(); if (!ad) return; opt = opt || {}; const mode = opt.mode || "new", src = opt.order || null;
    if (mode === "edit" && (!src || !(ad.canFullEdit ? ad.canFullEdit(src) : (src.status === "nouvelle" && !(ad.trackingOf && ad.trackingOf(src)))))) { toast("التعديل الكامل متاح للطلب غير المرسَل، أو المرسَل ما دام الطرد في مرحلة التحضير عند الشركة — غير ذلك استعمل «✏️ تعديل»"); return; }
    let bg = document.getElementById("mo-bg"); if (bg) bg.remove(); bg = document.createElement("div"); bg.id = "mo-bg"; bg.className = "modal-bg open"; bg.dir = "rtl";
    const P = prodOpts(), wil = W().slice().sort((a, b) => a.id - b.id).filter(x => !(A() && A().wilHidden && A().wilHidden(x)) || (src && x.name === src.wilaya)), fld = (l, h, s) => `<div class="field" style="margin-bottom:.5rem;${s || ""}"><label style="font-weight:800;font-size:.82rem">${l}</label>${h}</div>`;
    let lines = src ? parseLines(ad.itemsDisplay ? ad.itemsDisplay(src) : src.items).map(l => Object.assign({ slug: ((P.find(p => p.title === l.title) || (ad.products || []).find(p => p.title === l.title || l.title.startsWith(p.title + " — "))) || {}).slug || "" }, l)) : [];
    if (!lines.length) lines = [{ slug: "", title: "", qty: 1, price: 0 }];
    const ttl = mode === "edit" ? "✏️ تعديل الطلب " + esc(src.id) : mode === "copy" ? "📄 نسخ كطلب جديد" : "➕ طلب يدوي جديد";
    bg.innerHTML = `<div class="modal" style="width:min(1020px,96vw);max-width:min(1020px,96vw);position:relative"><button type="button" class="ord-x" id="mo-x" title="إغلاق" aria-label="إغلاق">✕</button><h3 style="margin:0 0 .4rem;padding-inline-end:2.4rem">${ttl}</h3>
<style>/* بطاقات خيارات الناقل: حدّ ولون نص موروث (يقرأ في المظهرين الداكن والفاتح) والمختارة ليمونية بنص داكن */#mo-bg .mo-oc{display:grid;gap:.2rem;text-align:start;padding:.55rem .7rem;border-radius:14px;border:1.5px solid rgba(128,128,128,.45);background:rgba(128,128,128,.1);color:inherit;font:inherit;line-height:1.5;cursor:pointer;box-shadow:none}#mo-bg .mo-oc b{font-size:.98rem;font-weight:900}#mo-bg .mo-oc .mo-cn{font-size:.84rem;font-weight:700;opacity:.85;display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}#mo-bg .mo-oc:hover{border-color:#8aa300;background:rgba(226,254,23,.14)}#mo-bg .mo-oc.on{background:linear-gradient(180deg,#effe17,#e2fe17);border-color:#a8bf00;color:#1f2123}#mo-bg .mo-oc.on .mo-cn{opacity:1}#mo-bg .mo-ch{font-style:normal;font-size:.72rem;font-weight:800;padding:.05rem .5rem;border-radius:999px;background:rgba(22,101,52,.14);color:#166534;border:1px solid rgba(22,101,52,.35)}html.glass #mo-bg .mo-oc:not(.on) .mo-ch{background:rgba(134,239,172,.16);color:#86efac;border-color:rgba(134,239,172,.45)}@media(max-width:700px){#mo-bg .mo-g{grid-template-columns:1fr!important}#mo-bg .mo-g>div:empty{display:none}#mo-bg .mo-g>div,#mo-bg .mo-g>.field{grid-column:1/-1!important}#mo-bg #mo-ph2 button{width:100%}}</style><p class="hint" style="margin:.1rem 0 .7rem">${mode === "copy" ? "نُسخت بيانات الطلب <b dir=\"ltr\">" + esc(src.id) + "</b> إلى طلب جديد غير مسجَّل لدى الشركة؛ عدّل ما تريد ثم احفظ. يظهر «في انتظار التأكيد» ويمرّ بنفس مسار الطلبات." : mode === "edit" ? (ad.trackingOf && ad.trackingOf(src) ? "الطرد عند الشركة ما زال في التحضير: يمكن تعديل كل البيانات بما فيها المنتجات والهاتف، ويُصحَّح المخزون ويُحدَّث الطرد عند الحفظ." : "هذا الطلب غير مرسَل إلى الشركة، فيمكن تعديل كل بياناته بما فيها المنتجات والهاتف.") : "يُسجَّل الطلب «في انتظار التأكيد» ويمرّ بنفس مسار أي طلب (اتصال، تأكيد، إرسال لشركة التوصيل…)."}</p>
${xchHtml(ad, mode, fld)}<div class="mo-g" style="display:grid;grid-template-columns:1fr 1fr;gap:0 .7rem">${fld("الاسم واللقب", `<input id="mo-name" value="${esc(src ? src.name : "")}" placeholder="مثال: محمد بن علي">`)}${fld("الهاتف", `<input id="mo-phone" dir="ltr" inputmode="tel" value="${esc(src ? src.phone : "")}" placeholder="05XXXXXXXX">`)}
<div></div><div id="mo-ph2" style="margin-bottom:.5rem">${(src && src.extra && src.extra["📞 هاتف 2"]) ? ph2Row(src.extra["📞 هاتف 2"]) : ph2Add()}</div>
<div id="mo-blw" class="hidden" style="grid-column:1/-1;margin:.2rem 0 .6rem;padding:.55rem .7rem;border-radius:12px;border:1.5px solid #dc3545;background:rgba(220,53,69,.12);font-weight:800;color:#ff8a94;transition:background .15s,border-color .15s"></div>${fld("الولاية", `<select id="mo-wil">${wil.map(w => `<option value="${esc(w.name)}"${src && w.name === src.wilaya ? " selected" : ""}>${w.id} — ${esc(w.name)}</option>`).join("")}${src && src.wilaya && !wOf(src.wilaya) ? `<option value="${esc(src.wilaya)}" selected>${esc(src.wilaya)}</option>` : ""}</select>`)}${fld("البلدية", `<select id="mo-com"></select>`)}
<div id="mo-cow" class="hidden" role="alert" style="grid-column:1/-1;margin:.2rem 0 .4rem;padding:.5rem .7rem;border-radius:12px;border:1.5px solid #ffc107;background:rgba(255,193,7,.12);font-weight:800;color:#ffd45e"></div>${fld("طريقة التوصيل", `<div style="display:flex;gap:1rem;flex-wrap:wrap"><label><input type="radio" name="mo-dt" value="home"${!src || src.dtype !== "stop" ? " checked" : ""}> إلى المنزل</label><label><input type="radio" name="mo-dt" value="stop"${src && src.dtype === "stop" ? " checked" : ""}> مكتب Stop Desk</label></div>`)}<div id="mo-deskw">${fld("المكتب", `<select id="mo-desk"></select>`)}</div>${mode === "edit" ? "" : psHtml(ad, fld)}${mode === "edit" ? "" : fld("ولاية الانطلاق", `<select id="mo-from">${fromOpts(ad)}</select><small class="hint">الافتراضية من إعدادات شركة التوصيل — غيّرها إن كانت البضاعة ستُرسل من مخزن في ولاية أخرى</small>`)}</div>
<div id="mo-prodt" style="font-weight:800;margin:.4rem 0 .3rem">المنتجات</div><div id="mo-lines" style="overflow:auto"></div><div id="mo-pup"></div><div style="margin:.3rem 0 .6rem"><button type="button" class="small gray" id="mo-add">➕ إضافة منتج</button></div>
<div id="mo-opts" style="margin:.2rem 0 .5rem"></div>${tarHtml(ad)}${genNote(ad)}<div style="margin:.1rem 0 .4rem">${optRow("mo-free", !!(src && src.extra && src.extra["توصيل مجاني"]), "توصيل مجاني", "الزبون لا يدفع رسم التوصيل ويتحمّله المتجر")}</div>
<div class="mo-g" style="display:grid;grid-template-columns:1fr 1fr;gap:0 .7rem">${fld("رسم التوصيل (دج)", `<input id="mo-fee" type="number" min="0" step="50" value="${src ? num(src.fee) : 0}"><small id="mo-fh" style="white-space:pre-line" class="hint"></small>`)}${fld("الخصم (دج)", `<input id="mo-disc" type="number" min="0" step="50" value="${src ? num(src.discount) : 0}">`)}</div>
${fld("ملاحظة (اختياري)", `<input id="mo-note" value="" placeholder="تظهر في ملاحظات الطلب">`)}${coFldHtml(ad, mode, fld, src)}${optHtml(ad, mode)}
<div style="display:flex;justify-content:space-between;align-items:center;margin:.3rem 0 .8rem;font-weight:900"><span>سعر المنتجات <span id="mo-sub"></span></span><span style="display:flex;align-items:center;gap:.4rem">الإجمالي (دج) <input id="mo-tot-in" type="number" min="0" step="50" inputmode="numeric" style="width:8.5rem!important;font-weight:900;color:var(--green)" title="عدّل الإجمالي: يتغيّر سعر المنتجات ويبقى رسم التوصيل ثابتاً"><span id="mo-tot" hidden></span></span></div>
<div class="hint" style="margin:-.5rem 0 .7rem">تعديل الإجمالي يغيّر سعر المنتجات، ويبقى رسم التوصيل ثابتاً.</div>
<div id="mo-err" role="alert" hidden style="margin:.4rem 0;padding:.5rem .7rem;border-radius:12px;font-weight:800;background:rgba(127,29,29,.88);color:#fecaca;border:1px solid rgba(252,165,165,.7)"></div>
<div style="display:flex;gap:.6rem;align-items:stretch;margin-top:.3rem"><button type="button" class="small green" id="mo-save" style="flex:1 1 auto;min-height:3.2rem;padding:.8rem 1.4rem;font-size:1.15rem;font-weight:900">${mode === "edit" ? "💾 حفظ التعديل" : "💾 حفظ الطلب"}</button><button type="button" class="small warn" id="mo-no" style="min-height:3.2rem;padding:.8rem 1.2rem">إلغاء</button></div></div>`;
    document.body.appendChild(bg);
    if (opt.hint) { const h = bg.querySelector(".hint"); if (h) h.textContent = String(opt.hint).slice(0, 300); }       // نص إرشادي مخصّص (مثلاً عند النقل من مركز المتاجر)
    const $ = id => bg.querySelector("#" + id), dt = () => (bg.querySelector('input[name="mo-dt"]:checked') || {}).value || "home";
    function fillCom(keep) { const w = wOf($("mo-wil").value), cur = keep == null ? (src && src.commune) : keep; $("mo-com").innerHTML = WilKids.html(w, cur); }
    function coWarn() {      /* احتياجات شركة التوصيل الافتراضية: ولاية/بلدية لا توصّل إليها (تمنع الحفظ) */
      const cf = ad.coForm ? ad.coForm() : null, box = $("mo-cow"); if (!box) return ""; let m = "";
      if (cf) { const w = ad.wCo ? ad.wCo($("mo-wil").value) : wOf($("mo-wil").value); if (w && cf.wilayaOff(w)) m = "شركة التوصيل الافتراضية (" + cf.name + ") لا تخدم ولاية " + w.name + " — اختر شركة أخرى لهذا الطلب أو غيّر الولاية"; else if (w && cf.communeOff(w, $("mo-com").value)) m = "شركة التوصيل الافتراضية (" + cf.name + ") لا توصّل إلى بلدية " + $("mo-com").value + " — اختر بلدية قريبة أو شركة أخرى"; }
      box.textContent = m ? "⚠️ " + m : ""; box.classList.toggle("hidden", !m); return m;
    }
    function fillDesk(keep) {
      const w = ad.wCo ? ad.wCo($("mo-wil").value) : wOf($("mo-wil").value), com = $("mo-com").value, cf = ad.coForm ? ad.coForm() : null;
      let ds = ad.desksIn ? ad.desksIn(w, com) : ((w && w.desks) || []);
      if (cf && cf.centers && w) { const nzc = x => String(ad.normName ? ad.normName(x) : x), cs = cf.centers.filter(c => c.wilaya_id === w.id && (!com || nzc(c.commune) === nzc(com))); ds = cs.map(c => ({ name: c.name, commune: c.commune })); }      // مكاتب الشركة الافتراضية نفسها
      const cur = keep == null ? (src && src.desk) : keep, has = ds.length > 0 && !(cf && cf.noStop);
      $("mo-desk").innerHTML = (has ? "" : `<option value="">${cf && cf.noStop ? "شركة التوصيل " + esc(cf.name) + " لا تدعم Stop Desk" : com ? "لا يوجد مكتب Stop Desk في بلدية " + esc(com) : "لا توجد مكاتب معروفة لهذه الولاية"}</option>`) + (has && cur && !ds.some(d => d.name === cur) ? "" : "") + (has ? ds : []).map(d => `<option value="${esc(d.name)}"${d.name === cur ? " selected" : ""}>${esc(d.name)}${d.commune ? " — " + esc(d.commune) : ""}</option>`).join("");
      const sr = bg.querySelector('input[name="mo-dt"][value="stop"]'); if (sr) { sr.disabled = !has; sr.parentElement.style.opacity = has ? "" : ".45"; sr.parentElement.title = has ? "" : (cf && cf.noStop ? "شركة التوصيل الافتراضية (" + cf.name + ") لا تتيح مكاتب Stop Desk — التوصيل للمنزل فقط" : "لا يوجد مكتب Stop Desk في هذه البلدية — التوصيل للمنزل فقط"); if (!has && sr.checked) { bg.querySelector('input[name="mo-dt"][value="home"]').checked = true; } }
      $("mo-deskw").style.display = dt() === "stop" ? "" : "none"; coWarn();
    }
    const total = () => { const c = calc(lines, $("mo-fee").value, $("mo-disc").value); $("mo-sub").textContent = c.sub.toLocaleString("fr-DZ") + " دج"; $("mo-tot").textContent = c.total.toLocaleString("fr-DZ") + " دج"; const ti = $("mo-tot-in"); if (ti && document.activeElement !== ti) ti.value = c.total; try { drawTar(ad, bg, wOf, dt, c.total); } catch (e) { } };
    const ffFail = {};
    function autoFee() {
      if ($("mo-free") && $("mo-free").checked) { $("mo-fee").value = 0; $("mo-fee").disabled = true; $("mo-fh").textContent = "توصيل مجاني — يتحمّل المتجر رسم الشركة"; if (!bg._brand) { const c0 = cheapDef(); bg._brand = c0 ? c0.b : ""; } bg._force = false; try { drawOpts(); } catch (e) { } total(); return; }
      if ($("mo-fee")) $("mo-fee").disabled = false;
      const w = wOf($("mo-wil").value), psv = $("mo-ps") ? $("mo-ps").value : "", zn = psv === "flat" ? "flat" : psv === "zones", q = w && ad.shipFeeFor ? ad.shipFeeFor(w, $("mo-com").value, dt(), zn) : { fee: w ? num(dt() === "stop" ? w.stop : w.home) : 0, base: 0, sup: 0 }; let base = q.fee, note = zn === "flat" ? " (سعر التوصيل الموحّد)" : zn ? " (أسعار المناطق من الإعدادات)" : (ad.feeNote ? ad.feeNote(q, $("mo-com").value) : "");
      /* ولاية انطلاق غير الافتراضية ← تعريفة ياليدين لذلك الزوج (انطلاق، وجهة) بدل سعر الولاية الافتراضي */
      const fe = $("mo-from"), fw = fe && fe.value && fe.value !== fromDef(ad) ? wOf(fe.value) : null;
      if (w && fw && $("mo-com").value && ad.fromFeeFor) {
        const v = ad.fromFeeFor(fw.id, w, $("mo-com").value, dt()), key = fw.id + "-" + (w.par || w.id);
        if (v != null) { base = v; note = " (تعريفة ياليدين من " + fw.name + ")"; }
        else if (!ffFail[key] && ad.ensureFromFees) { ad.ensureFromFees(fw.id, w).then(okk => { if (!okk) ffFail[key] = true; if (document.body.contains(bg)) autoFee(); }); note = " ⏳ جارِ جلب تعريفة الانطلاق من " + fw.name + "…"; }
        else note = " — تعذّر جلب تعريفة الانطلاق من " + fw.name + " فحُسب الرسم من الولاية الافتراضية";
      }
      let chg = bg._force || !src || $("mo-wil").value !== src.wilaya || $("mo-com").value !== src.commune || dt() !== (src.dtype === "stop" ? "stop" : "home"), cd = chg && !zn ? cheapDef() : null, ub = !zn ? brandOpt(bg._ub) : null;      /* خيارات الناقلين متوفرة ⟵ الافتراضي أرخص ناقل للنوع المختار (يمكن تغييره بالبطاقات) */
      if (ub) cd = ub;      /* ما اختاره المستخدم بالبطاقة يبقى مختاراً ما دام متاحاً للوجهة ونوع التوصيل (كان أي تغيير لاحق، كالبلدية، يعيد الأرخص فيرجع الناقل وحده) */
      if (cd) { base = cd.p; note = " — " + cd.b + (ub ? "" : " (الأرخص)"); }
      if (chg) { $("mo-fee").value = base; $("mo-fh").textContent = w ? "رسم التوصيل: " + base.toLocaleString("fr-DZ") + " دج" + note : ""; } bg._force = false; bg._brand = cd ? cd.b : ""; try { drawOpts(); } catch (e) { } total();
    }
    /* سعر ناقل معيّن لوجهة ونوع التوصيل الحاليين (أو null إن لم يعد متاحاً) */
    function brandOpt(b) {
      if (!b) return null;
      try { const w = wOf($("mo-wil").value), k = ad.activeCompanyKey && ad.activeCompanyKey(), cfg = k && ad.deliveryCfg[k], pw = w && (w.par || w.id), L = cfg && ad.optionsOf && pw ? ad.optionsOf(cfg)[pw] : null; if (!L || !L.length) return null; const kd = dt() === "stop" ? "s" : "h", o = L.find(x => x.b === b), p = o ? Number(o[kd]) || 0 : 0; return p > 0 ? { b, p } : null; } catch (e) { return null; }
    }
    /* أرخص ناقل لوجهة ونوع التوصيل الحاليين من خيارات الشركة الافتراضية (أو null) */
    function cheapDef() {
      try { const w = wOf($("mo-wil").value), k = ad.activeCompanyKey && ad.activeCompanyKey(), cfg = k && ad.deliveryCfg[k], pw = w && (w.par || w.id), L = cfg && ad.optionsOf && pw ? ad.optionsOf(cfg)[pw] : null; if (!L || !L.length) return null; const kd = dt() === "stop" ? "s" : "h"; let best = null; L.forEach(o => { const p = Number(o[kd]) || 0; if (p > 0 && (!best || p < best.p)) best = { b: o.b, p }; }); return best; } catch (e) { return null; }
    }
    /* خيارات الناقلين (WeCan: ZR وWeCanServices…) بنفس شكل بطاقات الشركة: منزل/مكتب لكل ناقل بسعره، والأرخص لكل نوع موسوم؛ النقر يضبط نوع التوصيل والرسم ويسجّل الناقل في الطلب */
    function drawOpts() {
      const box = $("mo-opts"); if (!box) return; bg._brand = bg._brand || ""; const w = wOf($("mo-wil").value);
      let L = null; try { const k = ad.activeCompanyKey && ad.activeCompanyKey(), cfg = k && ad.deliveryCfg[k], pw = w && (w.par || w.id); L = cfg && ad.optionsOf && pw ? ad.optionsOf(cfg)[pw] : null; } catch (e) { }
      if (!L || !L.length) { box.innerHTML = ""; bg._brand = ""; return; }
      const mn = ad.cheapestOf(L), cards = [];
      L.forEach(o => { [["home", o.h, "منزل"], ["stop", o.s, "مكتب"]].forEach(([kd, pr, lb]) => { if (pr > 0) cards.push({ b: o.b, k: kd, p: pr, lb, cheap: pr === (kd === "home" ? mn.home : mn.stop) }); }); });
      const on = (bg._brand || "") + "|" + dt();
      box.innerHTML = '<div class="hint" style="margin:.1rem 0 .3rem;font-weight:800">خيارات التوصيل حسب الناقل — اختر الأرخص أو غيره</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:.4rem">' + cards.map(c => '<button type="button" data-ob="' + esc(c.b) + '" data-ok="' + c.k + '" data-op="' + c.p + '" class="mo-oc' + (on === c.b + "|" + c.k ? " on" : "") + '"><b>' + c.lb + " · " + c.p.toLocaleString("fr-DZ") + ' دج</b><span class="mo-cn">' + esc(c.b) + (c.cheap ? ' <i class="mo-ch">الأرخص</i>' : "") + "</span></button>").join("") + "</div>";
      box.querySelectorAll("[data-ob]").forEach(btn => btn.onclick = () => { const kd = btn.getAttribute("data-ok"), r = bg.querySelector('input[name="mo-dt"][value="' + kd + '"]'); if (r && !r.disabled) { r.checked = true; fillDesk($("mo-desk").value); } bg._brand = bg._ub = btn.getAttribute("data-ob"); const fr = $("mo-free") && $("mo-free").checked; $("mo-fee").value = fr ? 0 : num(btn.getAttribute("data-op")); $("mo-fh").textContent = fr ? "توصيل مجاني — يتحمّل المتجر رسم الشركة (" + num(btn.getAttribute("data-op")).toLocaleString("fr-DZ") + " دج) — " + bg._brand : "رسم التوصيل: " + num(btn.getAttribute("data-op")).toLocaleString("fr-DZ") + " دج — " + bg._brand; total(); drawOpts(); });
    }
    function drawLines() {
      const th = 'style="text-align:right;padding:.2rem;white-space:nowrap"';
      $("mo-lines").innerHTML = `<style>#mo-lines .mo-cap,#mo-lines .mo-di{display:none}@media(max-width:640px){#mo-lines table{min-width:0!important}#mo-lines tr:first-child{display:none}#mo-lines tr[data-i]{display:grid;grid-template-columns:1fr;gap:.25rem .5rem;border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:.5rem;margin-bottom:.5rem}#mo-lines tr[data-i]>td{display:block;padding:.1rem!important}#mo-lines tr[data-i]>td:first-child{grid-column:1/-1}#mo-lines input,#mo-lines select{max-width:none!important;width:100%}#mo-lines .mo-cap{display:block;font-size:.76rem;font-weight:800;margin:.1rem 0 .15rem;opacity:.9}#mo-lines .mo-di{display:inline}#mo-lines tr[data-i]>td:last-child{grid-column:1/-1}#mo-lines [data-f=del]{width:100%}}</style><table style="width:100%;border-collapse:collapse;min-width:820px"><tr><th ${th}>المنتج</th><th ${th}>الكمية</th><th ${th}>سعر العلبة (دج)</th><th ${th}>المجموع</th><th></th></tr>` + lines.map((l, i) => {
        const known = P.some(p => p.title === l.title && p.slug === l.slug), po = known ? P.find(p => p.title === l.title && p.slug === l.slug) : null, ofs = (po && po.offers) || [], oi = offerIdx(l, ofs); if (oi >= 0 && l.oc == null) { const m = Math.round(num(l.qty) / num(ofs[oi].qty)); l.oc = m >= 1 && Math.abs(amtOf(l) - num(ofs[oi].price) * m) <= 1 ? m : 1; }
        const offSel = ofs.length ? `<span class="mo-cap">العرض</span><select data-f="offer" style="margin-top:.2rem"><option value=""${oi < 0 ? " selected" : ""}>بدون عرض — سعر عادي</option>${ofs.map((o, k) => `<option value="${k}"${k === oi ? " selected" : ""}>${esc(offLabel(o))}</option>`).join("")}</select>${oi >= 0 ? `<label style="display:flex;align-items:center;gap:.4rem;margin-top:.2rem;font-size:.82rem;font-weight:800">عدد العروض <input data-f="oc" type="number" min="1" step="1" value="${l.oc || 1}" style="max-width:80px"></label>` : ""}` : "";
        return `<tr data-i="${i}"><td style="padding:.2rem"><span class="mo-cap">المنتج</span><select data-f="sel"><option value="">اختر المنتج…</option>${P.map((p, k) => `<option value="${k}"${known && p.title === l.title ? " selected" : ""}>${esc(p.name || p.title)}${p.name && p.name !== p.title ? " ← " + esc(p.title) : ""}</option>`).join("")}<option value="x"${!known && l.title ? " selected" : ""}>✎ منتج آخر…</option></select>${!known && l.title !== "" || l.__x ? `<span class="mo-cap">اسم المنتج</span><input data-f="title" value="${esc(l.title)}" placeholder="اسم المنتج" style="margin-top:.2rem">` : ""}${offSel}</td><td style="padding:.2rem"><span class="mo-cap">الكمية</span><input data-f="qty" type="number" min="1" step="1" value="${l.qty}" style="min-width:76px;max-width:96px"${oi >= 0 ? " readonly title=\"الكمية = عدد قطع العرض × عدد العروض\"" : ""}></td><td style="padding:.2rem"><span class="mo-cap">سعر العلبة (دج)</span><input data-f="price" type="number" min="0" step="50" value="${l.price}" style="min-width:128px;max-width:160px"></td><td style="padding:.2rem"><span class="mo-cap">المجموع النهائي (دج)</span><input data-f="amt" type="number" min="0" step="50" value="${amtOf(l)}" title="السعر النهائي للسطر — يمكن تعديله مباشرة" style="min-width:136px;max-width:170px;font-weight:800"></td><td style="padding:.2rem"><button type="button" class="small warn" data-f="del" title="حذف المنتج">🗑<span class="mo-di"> حذف المنتج</span></button></td></tr>`;
      }).join("") + "</table>";
      priceBar();
    }
    /* تعديل طلب: إن تغيّر سعر منتج بعد تسجيل الطلب يُعرض الفرق بزر «تحديث» (لا يتغيّر سعر الطلب وحده حتى لا تُعدَّل أسعار الطلبات القديمة بصمت) */
    function priceBar() {
      const box = $("mo-pup"); if (!box) return; if (mode !== "edit") { box.innerHTML = ""; return; }
      const ch = []; lines.forEach((l, i) => { const po = P.find(p => p.title === l.title && p.slug === l.slug); if (!po) return; const q = Math.max(1, num(l.qty)), k = (po.offers || []).findIndex(o => num(o.qty) === q), tgt = k >= 0 ? num(po.offers[k].price) : q * num(po.price); if (tgt > 0 && Math.abs(amtOf(l) - tgt) > 1) ch.push({ i, k, po, tgt, old: amtOf(l), q }); });
      if (!ch.length) { box.innerHTML = ""; return; }
      const f = x => num(x).toLocaleString("fr-DZ");
      box.innerHTML = '<div role="alert" style="margin:.2rem 0 .6rem;padding:.55rem .7rem;border-radius:12px;border:1.5px solid #ffc107;background:rgba(255,193,7,.12);font-weight:800;color:inherit"><div>سعر المنتج الحالي يختلف عن سعره في هذا الطلب:</div>' + ch.map(c => '<div style="margin:.2rem 0;font-weight:700">' + esc(c.po.name || c.po.title) + " ×" + c.q + " : " + f(c.old) + " ← " + f(c.tgt) + " دج</div>").join("") + '<button type="button" class="small green" id="mo-pup-go" style="margin-top:.3rem">تحديث إلى السعر الحالي</button></div>';
      $("mo-pup-go").onclick = () => { ch.forEach(c => { const l = lines[c.i]; if (c.k >= 0) { const o = c.po.offers[c.k]; l.offer = c.k; l.oc = 1; l.qty = num(o.qty); l.amt = num(o.price); l.price = Math.round(num(o.price) / Math.max(1, num(o.qty))); l.free = num(o.free); } else { delete l.amt; delete l.offer; delete l.oc; delete l.free; l.price = num(c.po.price); } }); drawLines(); total(); };
    }
    fillCom(); fillDesk(); drawLines(); total(); if (!src) autoFee();
    /* خانة الهاتف (v1.89.704): عند اللصق/الخروج يُستخرج الرقم وحده من أي نص، وتُنزع النقاط والشرطات والمسافات بين الأرقام */
    { const bw = () => { const w = $("mo-blw"), a = A(); if (!w || !a || !a.blockHit) return; if (mode === "edit") { w.classList.add("hidden"); w.textContent = ""; return; }
        const ph = $("mo-phone").value, h = a.blockHit(ph, $("mo-name").value), t = a.custTier ? a.custTier(ph) : null, digits = String(ph || "").replace(/\D/g, "");
        const COL = { "cb-g": ["#16a34a", "rgba(34,197,94,.14)", "#15803d"], "cb-o1": ["#f59e0b", "rgba(245,158,11,.16)", "#b45309"], "cb-o2": ["#ea580c", "rgba(234,88,12,.16)", "#c2410c"], "cb-r": ["#dc2626", "rgba(220,38,38,.14)", "#b91c1c"] };
        const na = (digits.length >= 9 && a.noAnsCancels) ? a.noAnsCancels(ph) : [], nm = na.reduce((m, o) => Math.max(m, a.attemptsOf(o)), 0);
        if (!h && (!t || digits.length < 9) && !na.length) { w.classList.add("hidden"); w.textContent = ""; return; }
        let lvl = h && h.entry.state !== "pending" ? "cb-r" : (t ? t.cls : "cb-r"); if (na.length && lvl === "cb-g") lvl = "cb-o1"; const c = COL[lvl], e = h ? h.entry : null; let msg;
        if (h) msg = (e.state === "pending" ? "⚠️ هذا " : "⛔ هذا ") + (h.by === "name" ? "الاسم" : "الهاتف") + (e.state === "pending" ? " في القائمة السوداء بانتظار المراجعة" : " محظور — في القائمة السوداء") + (e.reason ? " (" + e.reason + ")" : "") + (e.state === "pending" ? "" : ": لا يستطيع الطلب من الموقع") + (t && t.n ? " — عدد الإرجاعات: " + t.n : "");
        else if (t.n === 0) msg = "✅ زبون سليم — لا مرتجعات مسجَّلة لهذا الهاتف";
        else msg = (t.lvl >= 3 ? "🔴 " : "🟠 ") + "تنبيه: لهذا الزبون " + t.n + " " + (t.n === 1 ? "مرتجع" : t.n === 2 ? "مرتجعان" : "مرتجعات") + " سابقة — " + (t.lvl >= 3 ? "خطر مرتفع" : t.lvl === 2 ? "احذر (قريب من الحظر)" : "انتبه");
        if (na.length) { const x = "📵 " + na.length + " " + (na.length === 1 ? "طلب سابق أُلغي" : "طلبات سابقة أُلغيت") + " بعد محاولات اتصال دون رد (حتى " + nm + " محاولات) — قد لا يردّ على هاتفه"; msg = (t && t.n === 0 && !h) ? "🟠 تنبيه: " + x : msg + " — " + x; }
        w.classList.remove("hidden"); w.textContent = msg; w.style.borderColor = c[0]; w.style.background = c[1]; w.style.color = document.documentElement.classList.contains("white") ? c[2] : ({ "cb-g": "#86efac", "cb-o1": "#fcd34d", "cb-o2": "#fdba74", "cb-r": "#fca5a5" })[lvl]; };
      ["mo-phone", "mo-name"].forEach(id => { const el = $(id); if (el) { el.addEventListener("input", bw); el.addEventListener("change", bw); } }); setTimeout(bw, 0); }
    { const fc = $("mo-free"); if (fc) { fc.onchange = () => { bg._force = true; autoFee(); }; if (fc.checked) autoFee(); } }
    { const xc = $("mo-xch"); if (xc) { const h3 = bg.querySelector("h3"), h0 = h3 ? h3.innerHTML : "", setX = on => { xc.checked = !!on; const w = $("mo-xchw"); if (w) w.classList.toggle("hidden", !on);
        bg.querySelectorAll("#mo-xt [data-xt]").forEach(x => x.classList.toggle("on", (x.dataset.xt === "xch") === !!on)); if (h3) h3.innerHTML = on ? "🔄 طلب استبدال" : h0; const pt = $("mo-prodt"); if (pt) pt.textContent = on ? "المنتج الجديد" : "المنتجات"; if (on) { const f = $("mo-xcho") || $("mo-xcht"); if (f && f.focus) f.focus(); } };
      xc.onchange = () => setX(xc.checked); bg.querySelectorAll("#mo-xt [data-xt]").forEach(x => { x.onclick = () => setX(x.dataset.xt === "xch"); }); } }
    { const xo = $("mo-xcho"); if (xo) xo.onchange = () => {
      const o = (ad.orders || []).find(x => String(x.id) === xo.value); if (!o) return;
      $("mo-name").value = o.name || ""; $("mo-phone").value = o.phone || ""; $("mo-wil").value = o.wilaya || ""; try { $("mo-wil").onchange(); } catch (e) { }
      setTimeout(() => { try { $("mo-com").value = o.commune || ""; $("mo-com").onchange(); } catch (e) { } }, 0);
      const t = $("mo-xcht"); if (t) t.placeholder = String(o.items || "").split(/\n/).map(l => l.replace(/\s*=\s*\d+\s*DA\s*$/i, "").trim()).filter(Boolean).join("، ").slice(0, 120);
      bg._xo = o; ["input", "change"].forEach(ev => { try { $("mo-phone").dispatchEvent(new Event(ev)); } catch (e) { } });
    }; }
    { const w2 = $("mo-ph2"), wire = () => { const add = $("mo-ph2add"), del = $("mo-ph2del"), i2 = $("mo-phone2"); if (add) add.onclick = () => { w2.innerHTML = ph2Row(""); wire(); $("mo-phone2").focus(); }; if (del) del.onclick = e => { e.preventDefault(); w2.innerHTML = ph2Add(); wire(); };
        if (i2) { i2.addEventListener("input", () => { const c = i2.value.replace(/[^0-9+]/g, ""); if (c !== i2.value) i2.value = c; }); i2.addEventListener("paste", e => { const t = (e.clipboardData || window.clipboardData).getData("text"); if (!t) return; e.preventDefault(); i2.value = ManualOrder.cleanPhone(t); }); i2.addEventListener("change", () => { i2.value = ManualOrder.cleanPhone(i2.value); }); } };
      if (w2) wire(); }
    { const ph = $("mo-phone"); if (ph) {
      const fix = t => ManualOrder.cleanPhone(t);
      ph.addEventListener("paste", e => { const t = (e.clipboardData || window.clipboardData).getData("text"); if (!t) return; e.preventDefault(); ph.value = fix(t); ph.dispatchEvent(new Event("input", { bubbles: true })); });
      ph.addEventListener("change", () => { ph.value = fix(ph.value); });
      ph.addEventListener("input", () => { const c = ph.value.replace(/[^0-9+]/g, ""); if (c !== ph.value) ph.value = c; });      // الهاتف أرقام فقط
    } }
    $("mo-wil").onchange = () => { bg._ub = ""; fillCom(""); fillDesk(""); autoFee(); };
    if (ad.shipSupLoad) ad.shipSupLoad().then(() => { if (!src && document.body.contains(bg)) autoFee(); });
    bg.querySelectorAll('input[name="mo-dt"]').forEach(r => r.onchange = () => { fillDesk($("mo-desk").value); autoFee(); });
    $("mo-com").onchange = () => { WilKids.pick($("mo-wil"), $("mo-com")); fillDesk(""); autoFee(); }; if ($("mo-from")) $("mo-from").onchange = () => autoFee(); if ($("mo-ps")) $("mo-ps").onchange = () => autoFee(); $("mo-fee").oninput = total; $("mo-disc").oninput = total;

    /* الإجمالي قابل للتعديل: يُعاد توزيعه على أسعار المنتجات (بالنسبة)، ورسم التوصيل والخصم ثابتان */
    function applyTotal() {
      const inp = $("mo-tot-in"), back = () => { total(); if (inp) inp.value = calc(lines, $("mo-fee").value, $("mo-disc").value).total; }; if (!inp || inp.value === "") { back(); return; }
      const T = num(inp.value), fee = num($("mo-fee").value), disc = num($("mo-disc").value), its = lines.filter(l => String(l.title).trim() && num(l.qty) > 0);
      if (!its.length) { toast("⚠️ أضف منتجاً أولاً ثم عدّل الإجمالي"); back(); return; }
      if (T < fee) { toast("⚠️ الإجمالي أقل من رسم التوصيل (" + fee + " دج)"); back(); return; }
      const need = T - fee + disc, cur = its.reduce((a, l) => a + amtOf(l), 0); let left = need;
      its.forEach((l, i) => { const a = i === its.length - 1 ? Math.max(0, left) : Math.max(0, cur > 0 ? Math.round(amtOf(l) * need / cur) : (i === 0 ? need : 0)); l.amt = a; l.price = Math.round(a / Math.max(1, num(l.qty))); left -= a; });
      drawLines(); total();
    }
    { const ti = $("mo-tot-in"); if (ti) { ti.addEventListener("change", applyTotal); ti.addEventListener("keydown", e => { if (String(e.key || "") === "Enter") { e.preventDefault(); applyTotal(); ti.blur(); } }); } }
    $("mo-add").onclick = () => { lines.push({ slug: "", title: "", qty: 1, price: 0 }); drawLines(); total(); };
    $("mo-lines").addEventListener("input", e => { const tr = e.target.closest("tr[data-i]"); if (!tr) return; const l = lines[+tr.dataset.i], f = e.target.dataset.f; if (f === "qty") { l.qty = Math.max(1, num(e.target.value)); if (l.offer != null || l.amt != null) { const pr = P.find(p => p.title === l.title && p.slug === l.slug); delete l.amt; delete l.offer; delete l.free; if (pr) { l.price = pr.price; tr.querySelector('input[data-f="price"]').value = pr.price; } const os = tr.querySelector('select[data-f="offer"]'); if (os) os.value = ""; } }   /* تعديل الكمية يدوياً يلغي العرض ويعيد سعر العلبة العادي (لا 1067 المقرَّب من العرض) */ else if (f === "price") { l.price = num(e.target.value); delete l.amt; delete l.offer; } else if (f === "amt") { l.amt = Math.max(0, num(e.target.value)); l.price = Math.round(l.amt / Math.max(1, num(l.qty))); tr.querySelector('input[data-f="price"]').value = l.price; } else if (f === "title") l.title = e.target.value; else if (f === "oc") { const pr = P.find(p => p.title === l.title && p.slug === l.slug), o = pr && pr.offers[l.offer]; if (!o) return; l.oc = Math.max(1, Math.round(num(e.target.value))); l.qty = num(o.qty) * l.oc; l.amt = num(o.price) * l.oc; l.free = num(o.free) * l.oc; tr.querySelector('input[data-f="qty"]').value = l.qty; } else return; if (f !== "amt") tr.querySelector('input[data-f="amt"]').value = amtOf(l); total(); });
    $("mo-lines").addEventListener("change", e => { const tr = e.target.closest("tr[data-i]"); if (!tr) return; const l = lines[+tr.dataset.i], v = e.target.value;
      if (e.target.dataset.f === "offer") { const pr = P.find(p => p.title === l.title && p.slug === l.slug), o = pr && pr.offers[+v]; if (v === "" || !o) { l.qty = 1; l.price = pr ? pr.price : l.price; delete l.amt; delete l.offer; delete l.oc; delete l.free; } else { l.oc = 1; l.qty = num(o.qty); l.amt = num(o.price); l.price = Math.round(num(o.price) / num(o.qty)); l.offer = +v; l.free = num(o.free); } drawLines(); total(); return; }
      if (e.target.dataset.f !== "sel") return; delete l.amt; delete l.offer; delete l.free; l.qty = 1; if (v === "x") { l.slug = ""; l.__x = true; l.title = l.title || ""; } else if (v === "") { l.slug = ""; l.title = ""; l.price = 0; delete l.__x; } else { const p = P[+v]; l.slug = p.slug; l.title = p.title; l.price = p.price; delete l.__x; } drawLines(); total(); });
    $("mo-lines").addEventListener("click", e => { const b = e.target.closest('[data-f="del"]'); if (!b) return; const i = +b.closest("tr").dataset.i; lines.splice(i, 1); if (!lines.length) lines.push({ slug: "", title: "", qty: 1, price: 0 }); drawLines(); total(); });
    const close = () => bg.remove(); $("mo-x").onclick = close; $("mo-no").onclick = close; bg.addEventListener("click", e => { if (e.target === bg) close(); });
    $("mo-save").onclick = async () => {
      const say = m => { const e = $("mo-err"); if (e) { e.textContent = String(m).replace(/^[⚠️❌✅\s]+/u, ""); e.hidden = false; e.scrollIntoView && e.scrollIntoView({ block: "nearest" }); } toast(m); }; { const e0 = $("mo-err"); if (e0) e0.hidden = true; }
      const name = $("mo-name").value.trim(), phone = normDz($("mo-phone").value), items = lines.filter(l => String(l.title).trim() && num(l.qty) > 0);
      if (name.length < 2) { say("⚠️ أدخل اسم الزبون"); return; } if (!validPhone(phone)) { say("⚠️ رقم الهاتف غير صحيح: 10 أرقام تبدأ بـ 05 أو 06 أو 07 (أو رقم ثابت بـ 9 أرقام)"); const pe = document.getElementById("mo-phone"); if (pe) pe.focus(); return; } if (!items.length) { say("⚠️ أضف منتجاً واحداً على الأقل"); return; }
      const dtp = dt(), desk = dtp === "stop" ? $("mo-desk").value : ""; if (dtp === "stop" && !desk) { say("⚠️ اختر مكتب Stop Desk"); return; }
      { const cw = coWarn(); if (cw && mode !== "edit") { say("⚠️ " + cw); return; } }
      const c = calc(items, $("mo-fee").value, $("mo-disc").value), b = $("mo-save"); b.disabled = true; const lab = b.textContent; b.textContent = "جارٍ الحفظ…";
      const clean = items.map(l => ({ slug: l.slug || "", title: String(l.title).trim().slice(0, 160), qty: num(l.qty), price: num(l.price) })), txt = textOf(items.map(l => ({ title: String(l.title).trim().slice(0, 160), qty: num(l.qty), price: num(l.price), amt: amtOf(l) }))), offTxt = items.filter(l => l.offer != null || num(l.free) > 0).map(l => { const oc = Math.max(1, num(l.oc) || 1), q1 = l.qty / oc, f1 = num(l.free) / oc; return "عرض " + q1 + " قطع" + (f1 > 0 ? " (" + (q1 - f1) + " + " + f1 + " مجاناً)" : "") + (oc > 1 ? " × " + oc + " (المجموع " + l.qty + " قطع)" : "") + " بسعر " + amtOf(l); }).join(" ؛ ");
      try {
        if (mode === "edit") {
          const fdb = { name, phone, wilaya: $("mo-wil").value, commune: $("mo-com").value, dtype: dtp, desk, subtotal: c.sub, discount: c.disc, fee: c.fee, total: c.total, items: clean, items_text: txt };
          /* الناقل المختار بالبطاقة (و«توصيل مجاني») كان لا يُحفظ عند التعديل لأن extra لا تدخل fdb، فيرجع الطلب إلى الناقل القديم */
          { const ex = Object.assign({}, (src.extra && typeof src.extra === "object") ? src.extra : {}); if (bg._brand) ex["🚚 الناقل"] = bg._brand; if ($("mo-free")) { if ($("mo-free").checked) ex["توصيل مجاني"] = "نعم"; else delete ex["توصيل مجاني"]; } if (JSON.stringify(ex) !== JSON.stringify(src.extra || {})) fdb.extra = ex; }
          const note = $("mo-note").value.trim(); if (note) { src.note = (String(src.note || "") + " " + note).trim(); API.updateOrder(ad.key, src.id, undefined, src.note); }
          /* مخزون: إن كانت علب الطلب مخصومة (وسم 📦) تُعاد بالقديم ثم تُخصم بالجديد حتى يبقى الفرق وحده */
          let restock = null, stockMsg = "";
          try { const W = ad._W && ad._W(), tg = W ? W.tagOf(src.note) : { has: /📦(?!livree)/.test(src.note || ""), wh: "main" }; if (tg.has && ad.moveStock) { if (!ad.stockReturnWanted || ad.stockReturnWanted(src)) { ad.moveStock(src, +1, tg.wh, "تعديل الطلب — إرجاع القديم"); restock = tg.wh; } else stockMsg = " (المخزون لم يُعدَّل: جرد يدوي سبق التأكيد)"; } } catch (e) { }
          const local = Object.assign({}, fdb, { items: txt }); delete local.items_text; Object.assign(src, local);
          if (restock !== null) { try { ad.moveStock(src, -1, restock, ""); stockMsg = " وصُحّح المخزون"; } catch (e) { } }
          if (window.OrderEdit && OrderEdit.stash) OrderEdit.stash(src.id, local);
          let saved = false; try { saved = await API.updateOrderFields(ad.key, src.id, fdb); } catch (e) { }
          if (saved && window.OrderEdit && OrderEdit.unstash) OrderEdit.unstash(src.id);
          let coMsg = ""; const tr = ad.trackingOf && ad.trackingOf(src);
          if (tr && ad.updateAtCompany) { b.textContent = "تحديث الطرد عند الشركة…"; const r = await (window.OrderEdit && OrderEdit.safeCo ? OrderEdit.safeCo(ad, ad.orders.indexOf(src), { full: true }) : ad.updateAtCompany(ad.orders.indexOf(src), { full: true })); coMsg = r.ok ? (r.partial ? " — " + r.msg : " وتحدّث الطرد عند الشركة") : (r.skipped ? "" : " ⚠️ تعذّر تحديث الطرد عند الشركة: " + r.msg + " — عدّله يدوياً (التتبع " + tr.tracking + ")"); if (!r.ok && !r.skipped) { try { ad.showNotice("تعذّر تحديث الطرد لدى الشركة", esc(r.msg) + "<br><small>حُفظ التعديل في اللوحة؛ عدّل الطرد " + esc(tr.tracking) + " يدوياً من حساب الشركة.</small>"); } catch (e) { } } }
          close(); try { ad.renderStats(); ad.renderOrders(); } catch (e) { } try { ad.openOrderPreview(ad.orders.indexOf(src)); } catch (e) { }
          toast((saved ? "✅ حُفظ تعديل الطلب" : "⚠️ حُفظ التعديل على هذا الجهاز فقط ولم يصل قاعدة الطلبات (تحقق من صلاحياتك أو الاتصال)") + (fdb.extra && fdb.extra["🚚 الناقل"] ? " — الناقل: " + fdb.extra["🚚 الناقل"] : "") + stockMsg + coMsg); return;
        }
        { const bh = mode === "edit" ? null : ad.blockHit(phone, name); if (bh && !window.confirm("⛔ تحذير: " + (bh.by === "name" ? "هذا الاسم" : "هذا الهاتف") + " في القائمة السوداء" + (bh.entry.reason ? " (" + bh.entry.reason + ")" : "") + ".\nهل تسجّل الطلب رغم ذلك؟")) { b.disabled = false; b.textContent = lab; return; } }
        const xchOn = !!($("mo-xch") && $("mo-xch").checked), xo0 = xchOn && $("mo-xcho") && $("mo-xcho").value ? (ad.orders || []).find(x => String(x.id) === $("mo-xcho").value) : null, xchTxt = xchOn ? ($("mo-xcht").value.trim() || (xo0 ? (String(xo0.items || "").split(/\n/).map(l => l.replace(/\s*=\s*\d+\s*DA\s*$/i, "").trim()).filter(Boolean).join("، ").slice(0, 200) || "منتجات الطلب الأصلي") : "")) : ""; if (xchOn && !xchTxt && !$("mo-xcho")) { b.disabled = false; b.textContent = lab; say("⚠️ اكتب القطعة التي ستُسترجع من الزبون (الاستبدال)"); $("mo-xcht").focus(); return; }
        const extra = { "✍️ طلب يدوي": "نعم" }; { const p2 = $("mo-phone2") ? normDz($("mo-phone2").value) : ""; if (p2) { if (!validPhone(normDz(p2))) { b.disabled = false; b.textContent = lab; say("⚠️ الهاتف الثاني غير صحيح: 10 أرقام تبدأ بـ 05 أو 06 أو 07"); return; } if (p2 !== phone) extra["📞 هاتف 2"] = p2; } } if (xchOn && $("mo-xcho") && !$("mo-xcho").value) { b.disabled = false; b.textContent = lab; say("⚠️ اختر الطلب الأصلي المُسلَّم للاستبدال (WeCan تشترطه)"); $("mo-xcho").focus(); return; } if (xchOn) { extra["🔄 استبدال"] = xchTxt; if ($("mo-xcho") && $("mo-xcho").value) { const oo = (ad.orders || []).find(x => String(x.id) === $("mo-xcho").value), tt = oo && ad.trackingOf ? ad.trackingOf(oo) : null; if (tt) extra["🔄 الطلب الأصلي"] = tt.tracking; } } if ($("mo-frag") && $("mo-frag").checked) extra["📦 قابل للكسر"] = "نعم"; if ($("mo-ech") && $("mo-ech").checked) extra["🔄 تبديل"] = "نعم"; if ($("mo-free") && $("mo-free").checked) extra["توصيل مجاني"] = "نعم"; if (dtp === "stop" && desk && ad.deskAddrOf) { const da = ad.deskAddrOf({ wilaya: $("mo-wil").value, commune: $("mo-com").value, dtype: "stop", desk }); if (da) extra["📍 عنوان المكتب"] = da; } { const av = $("mo-addr") ? $("mo-addr").value.trim() : "", gv = $("mo-gps") ? $("mo-gps").value.trim() : "", wv = $("mo-wt") ? Number(String($("mo-wt").value).replace(",", ".")) : 0; if (av) extra["🏠 العنوان"] = av.slice(0, 200); if (gv) { if (!/^https:\/\/\S+$/i.test(gv)) { b.disabled = false; b.textContent = lab; say("⚠️ رابط الموقع يجب أن يبدأ بـ https://"); $("mo-gps").focus(); return; } extra["📍 الموقع"] = gv.slice(0, 300); } if (isFinite(wv) && wv > 0) extra["⚖️ الوزن (كغ)"] = String(wv); } if ($("mo-open") && !$("mo-open").checked) extra["🚫 منع فتح الطرد"] = "نعم"; if (offTxt) extra["🎁 العرض"] = offTxt; { const fe = $("mo-from"); if (fe && fe.value && fe.value !== fromDef(ad)) extra["📍 ولاية الانطلاق"] = fe.value; } if (mode === "copy" && src && !opt.extra) extra["📄 نسخة من"] = String(src.id).slice(-6); if (opt.extra) Object.assign(extra, opt.extra); if (bg._brand) extra["🚚 الناقل"] = bg._brand;
        const order = { name, phone, wilaya: $("mo-wil").value, commune: $("mo-com").value, dtype: dtp, desk, items: clean, subtotal: c.sub, fee: c.fee, total: c.total, coupon: "", discount: c.disc, extra, note: $("mo-note").value.trim() };
        const autoC = mode !== "edit";      /* الطلب اليدوي الجديد يُؤكَّد دائماً بعد الحفظ (قرار صاحب المتجر، بلا خانة ولا إعداد) */
        const r = await API.addOrder(order);
        if (!r || !r.ok) { b.disabled = false; b.textContent = lab; say("❌ تعذّر حفظ الطلب — تحقق من الاتصال وصلاحية الدخول"); return; }
        const o = { id: r.id || ("M" + Date.now().toString(36).toUpperCase()), date: new Date().toISOString(), name, phone, wilaya: order.wilaya, commune: order.commune, dtype: dtp, desk, items: txt, subtotal: c.sub, fee: c.fee, total: c.total, coupon: "", discount: c.disc, extra, status: "nouvelle", note: order.note };
        ad.orders.unshift(o); close(); if (typeof opt.onSaved === "function") { try { opt.onSaved(o); } catch (e) { } } ad.renderStats(); ad.renderOrders(); setTimeout(() => { try { ad.refreshAlerts(); } catch (e) { } }, 2500);
        if (autoC) { try { /* التأكيد التلقائي لا يتوقف عند نافذة «المخزون لا يكفي» (كان الطلب يبقى «جديداً» دون أن ينتبه صاحب المتجر): يُؤكَّد دائماً ويُنبَّه إلى النقص */
          let sh = null; try { sh = window.StockCheck ? StockCheck.directOf(o) : null; } catch (e) { }
          ad.confirmOrder(ad.orders.indexOf(o), true); const cur = ad.orders.find(x => x.id === o.id) || o;
          toast(cur.status === "confirmee" ? "✅ أُضيف الطلب " + String(o.id).slice(-6) + " وأُكِّد تلقائياً" + (sh ? " — ⚠ المخزون لا يكفي: " + sh.map(x => x.title + " (المطلوب " + x.need + "، المتاح " + x.have + ")").join("، ") : "") : "✅ أُضيف الطلب " + String(o.id).slice(-6) + " — في انتظار التأكيد"); } catch (e) { toast("✅ أُضيف الطلب " + String(o.id).slice(-6) + " — في انتظار التأكيد (تعذّر التأكيد التلقائي)"); } return; }
        toast("✅ أُضيف الطلب " + String(o.id).slice(-6) + " — في انتظار التأكيد"); return;
      } catch (e) { b.disabled = false; b.textContent = lab; say("❌ " + (e && e.message || e)); }
    };
  }
  /* يستخرج رقم الهاتف من نص مُلصَق (اسم + عنوان + رقم…): أرقام عربية ← لاتينية، يُنزع ما بين الأرقام من نقاط/شرطات/مسافات/أقواس، ويُفضَّل الرقم الجزائري (05/06/07 أو +213)؛ بلا رقم واضح يُرجع النص كما هو بلا فواصل بين الأرقام */
  /* استبدال بعد التسليم (خاصية ياليدين has_exchange/product_to_collect): يُنشئ بوردرو ثانياً لاسترجاع قطعة الزبون؛ يظهر الخيار فقط حين تكون ياليدين مفعّلة وفي الطلب الجديد */
  /* هاتف ثان اختياري: خانة إضافية بزر حذف؛ يُحفظ في extra["📞 هاتف 2"] ويُرسل لياليدين contact_phone_2 */
  /* تنبيه دائم: شركة لا تتيح جلب أسعارها مباشرة (feesGeneric) ⟵ سعر التوصيل المعروض قد يخالف سعرها الحقيقي */
  function genNote(ad) { try { const k = ad.activeCompanyKey && ad.activeCompanyKey(), co = k && ad.allDeliveryCompanies && ad.allDeliveryCompanies()[k]; if (!co || !co.feesGeneric) return ""; return `<div id="mo-gen" role="note" style="display:flex;gap:.6rem;align-items:flex-start;margin:.2rem 0 .7rem;padding:.65rem .8rem;border-radius:12px;border:1px solid var(--g-amber,#b45309);border-inline-start:4px solid var(--g-amber,#b45309);background:rgba(245,158,11,.10);line-height:1.6"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--g-amber,#b45309)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:.15rem"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><div><div style="font-weight:900;font-size:.9rem">أسعار التوصيل تقديرية</div><div style="font-weight:600;font-size:.84rem;opacity:.9">قد تختلف عن الأسعار الفعلية لدى ${esc(co.name || "الشركة")} لأنها لا تتيح لنا جلب أسعارها مباشرة. يُرجى مراجعة السعر لديها قبل تأكيد الطلب.</div></div></div>`; } catch (e) { return ""; } }
  function ph2Add() { return `<div style="height:100%;display:flex;align-items:flex-end"><button type="button" class="small gray" id="mo-ph2add" style="width:100%;margin:0;min-height:44px">＋ إضافة هاتف آخر</button></div>`; }
  function ph2Row(v) { return `<div class="field" style="margin:0"><label style="font-weight:800;font-size:.82rem;display:flex;justify-content:space-between;align-items:center">الهاتف 2 <a href="#" id="mo-ph2del" style="font-weight:700;color:#e5484d;text-decoration:none">حذف ✕</a></label><input id="mo-phone2" dir="ltr" inputmode="tel" value="${esc(v || "")}" placeholder="05XXXXXXXX"></div>`; }
  /* خيارات الطرد عند WeCan (أعمدة FRAGILE وAUTORISER L'OUVERTURE في لوحتهم): قابل للكسر، والسماح بفتح الطرد (الافتراضي مسموح)؛ تظهر حين تكون WeCan مفعّلة وفي الطلب الجديد */
  /* صف خيار موحَّد (مربع + نص + شرح اختياري) ليستقيم الاستبدال والكسر والفتح في عمود واحد بالمحاذاة نفسها */
  const optRow = (id, checked, text, hint) => `<label style="display:flex;gap:.6rem;align-items:${hint ? "flex-start" : "center"};margin:.4rem 0;font-weight:800;cursor:pointer"><input type="checkbox" id="${id}"${checked ? " checked" : ""} style="width:20px;height:20px;flex:none;margin:${hint ? ".1rem" : "0"} 0 0"><span style="flex:1;min-width:0">${text}${hint ? `<small class="hint" style="display:block;font-weight:400;margin-top:.1rem">${hint}</small>` : ""}</span></label>`;
  /* خيارات خاصة بشركات معيّنة تظهر حين تكون إحداها شركة التوصيل الفعّالة للطلب (الافتراضية)، لا لمجرد تفعيلها بين الشركات (كانت تظهر خيارات WeCan وياليدين مع DHD) */
  function coIs(ad, keys) { const k = ad.activeCompanyKey ? ad.activeCompanyKey() : ""; if (k) return keys.indexOf(k) >= 0; return !!ad.enabledCompanyKeys && keys.some(x => ad.enabledCompanyKeys().indexOf(x) >= 0); }
  /* حقول إضافية خاصة بالشركة الفعّالة (مثلاً DHD/Ecotrack: العنوان، رابط الموقع، الوزن، قابل للكسر) حسب خاصية orderFields في تعريف الشركة */
  function coFields(ad) { try { const k = ad.activeCompanyKey && ad.activeCompanyKey(), co = k && ad.allDeliveryCompanies && ad.allDeliveryCompanies()[k]; return (co && co.orderFields) || []; } catch (e) { return []; } }
  function coFldHtml(ad, mode, fld, src) {
    const f = coFields(ad); if (mode === "edit" || !f.length) return ""; const ex = (src && src.extra) || {}; let h = "";
    if (f.indexOf("address") >= 0) h += fld("العنوان (الحي / الشارع) — اختياري", `<input id="mo-addr" maxlength="200" value="${esc(ex["🏠 العنوان"] || "")}" placeholder="يظهر في خانة Adresse عند الشركة">`);
    if (f.indexOf("gps") >= 0) h += fld("رابط الموقع على الخريطة — اختياري", `<input id="mo-gps" dir="ltr" inputmode="url" value="${esc(/^https:\/\//.test(ex["📍 الموقع"] || "") ? ex["📍 الموقع"] : "")}" placeholder="https://maps.google.com/…">`);
    if (f.indexOf("weight") >= 0) h += fld("الوزن (كغ) — افتراضي 1", `<input id="mo-wt" type="number" min="0" step="0.1" inputmode="decimal" value="${esc(ex["⚖️ الوزن (كغ)"] || "")}" placeholder="1">`);
    return h ? `<div class="mo-g" style="display:grid;grid-template-columns:1fr 1fr;gap:0 .7rem">${h}</div>` : "";
  }
  /* نموذج خاص بكل شركة (يتبدّل بتبديل الشركة الافتراضية): الحقول من orderFields للشركة. «tariff»: صندوق «التعريفة المطبَّقة» (إن سُلِّم/إن أُلغي) + تنبيه الحد الأدنى للتحصيل؛ «echange»: خانة استبدال */
  function tarHtml(ad) { return coFields(ad).indexOf("tariff") >= 0 ? '<div id="mo-tar" class="hidden" style="margin:.1rem 0 .5rem"></div>' : ""; }
  function drawTar(ad, bg, wOf, dt, totalNow) {
    const box = bg.querySelector("#mo-tar"); if (!box) return;
    try {
      const k = ad.activeCompanyKey(), cfg = (ad.deliveryCfg && ad.deliveryCfg[k]) || {}, w = wOf(bg.querySelector("#mo-wil").value), pw = w && (w.par || w.id), P = pw && cfg.prices && cfg.prices[pw];
      if (!P) { box.classList.add("hidden"); return; }
      const stop = dt() === "stop", deliver = Number(stop ? (P.stop || P.home) : P.home) || 0, cancel = Number(cfg.cancelFees && cfg.cancelFees[pw] != null ? cfg.cancelFees[pw] : NaN), fmt = n => Number(n).toLocaleString("fr-DZ");
      const cell = (bg2, col, l, v) => '<div style="flex:1;min-width:130px;padding:.45rem .7rem;border-radius:10px;background:' + bg2 + ';color:' + col + ';display:flex;justify-content:space-between;gap:.5rem;font-weight:800"><span>' + l + '</span><span>' + v + '</span></div>';
      let h = '<div style="font-weight:800;margin:0 0 .3rem">التعريفة المطبَّقة (' + (stop ? "مكتب" : "منزل") + ')</div><div style="display:flex;gap:.5rem;flex-wrap:wrap">' + cell("rgba(22,163,74,.14)", "#166534", "إن سُلِّم", fmt(deliver) + " دج") + (isFinite(cancel) ? cell("rgba(220,38,38,.12)", "#991b1b", "إن أُلغي", fmt(cancel) + " دج") : "") + "</div>";
      if (deliver > 0 && totalNow < deliver) h += '<div style="margin-top:.4rem;padding:.45rem .7rem;border-radius:10px;background:rgba(245,158,11,.16);color:#92400e;font-weight:800">⚠️ المبلغ الإجمالي (' + fmt(totalNow) + ' دج) أقل من رسم التوصيل (' + fmt(deliver) + ' دج): ترفضه الشركة إن لم يكن حسابك مخوَّلاً لطرود بلا مبلغ — يجب ألا يقل المبلغ عن ' + fmt(deliver) + " دج.</div>";
      box.innerHTML = h; box.classList.remove("hidden");
    } catch (e) { box.classList.add("hidden"); }
  }
  function optHtml(ad, mode) {
    if (mode !== "edit" && coFields(ad).indexOf("echange") >= 0) return `<div style="margin:.2rem 0 .5rem">${optRow("mo-ech", false, "🔄 استبدال (Avec Échange)", "طلب استبدال: تُعلَّم الشحنة كاستبدال عند الشركة")}</div>`;
    if (mode !== "edit" && coFields(ad).indexOf("fragile") >= 0) return `<div style="margin:.2rem 0 .5rem">${optRow("mo-frag", false, "📦 قابل للكسر (Fragile)")}</div>`;
    if (mode === "edit" || !ad.enabledCompanyKeys || !coIs(ad, ["wecan"])) return "";
    return `<div style="margin:.2rem 0 .5rem">${optRow("mo-frag", true, "📦 قابل للكسر (Fragile)")}${optRow("mo-open", false, "🔓 السماح بفتح الطرد")}</div>`;
  }
  /* طلبات مُسلَّمة أُرسلت عبر WeCan (لها رقم تتبع WS-ALY…): تصلح طلباً أصلياً لاستبدال */
  function deliveredWc(ad) { try { return (ad.orders || []).map(o => ({ o, t: ad.trackingOf ? ad.trackingOf(o) : null })).filter(x => x.t && x.t.company === "wecan" && x.o.status === "livree").slice(0, 300); } catch (e) { return []; } }
  function xchHtml(ad, mode, fld) {
    if (mode === "edit" || !ad.enabledCompanyKeys || !coIs(ad, ["yalidine", "wecan"])) return "";
    /* كما في واجهة WeCan («Ajouter une commande» / «Ajouter une commande d'échange»): اختيار النوع أولاً؛ في الاستبدال تظهر بطاقة «الاستبدال» أعلى النموذج: الطلب الأصلي المُسلَّم (المُسترجَع) ثم المنتجات المراد استرجاعها (اختياري)،
       ويُملأ الزبون من الأصلي، ثم التوصيل والمنتج الجديد بالطريقة المعتادة. ينتج عندهم طردان: WS-ALY (الجديد، قابل للطباعة) وECH-ALY (استرجاع من الزبون، غير قابل للطباعة) */
    const wc = coIs(ad, ["wecan"]), dl = wc ? deliveredWc(ad) : [];
    const chooser = `<div id="mo-xt" style="display:grid;grid-template-columns:1fr 1fr;gap:.6rem;margin:.2rem 0 .7rem"><button type="button" class="mo-oc on" data-xt="new"><b>➕ طلب جديد</b><span class="mo-cn">طلب عادي لزبون جديد</span></button><button type="button" class="mo-oc" data-xt="xch"><b>🔄 طلب استبدال</b><span class="mo-cn">${wc ? "اختر الطلب المُسلَّم المُسترجَع أولاً ثم أضف الطلب الجديد" : "يُنشئ بوردرو ثانياً لاسترجاع القطعة من الزبون"}</span></button></div><input type="checkbox" id="mo-xch" hidden>`;
    const orig = wc ? fld("الطلب الأصلي (المُسلَّم)", `<select id="mo-xcho"><option value="">— اختر الطلب الأصلي —</option>${dl.map(x => `<option value="${esc(x.o.id)}">#${esc(x.t.tracking)} — ${esc(x.o.name)} · ${esc(x.o.phone)}</option>`).join("")}</select><small class="hint">${dl.length ? "طلبات مُسلَّمة. اختيار أحدها يملأ بيانات الزبون." : "لا طلب مُسلَّم مُرسَل عبر WeCan في اللوحة بعد: أدخل بيانات الزبون يدوياً."}</small>`) : "";
    const card = `<div id="mo-xchw" class="hidden" style="margin:0 0 .7rem;padding:.7rem .8rem;border-radius:14px;border:1.5px solid rgba(128,128,128,.45);background:rgba(128,128,128,.08)"><div style="font-weight:900;margin-bottom:.1rem">🔄 الاستبدال</div><div class="hint" style="margin-bottom:.5rem">اختر الطلب المُسلَّم الذي يستبدله الزبون</div>${orig}${fld("المنتجات المراد استرجاعها (اختياري)", `<input id="mo-xcht" maxlength="200" placeholder="${wc ? "" : "مثال: كريم قديم عبوة 50 مل"}"><small class="hint">${wc ? "ما يستلمه المندوب من الزبون. إن تُرك فارغاً تُستعمل منتجات الطلب الأصلي." : "القطعة التي تُسترجع من الزبون."}</small>`)}</div>`;
    return chooser + card;
  }
  /* رقم جزائري صحيح فقط: جوال 10 أرقام (05/06/07) أو ثابت 9 أرقام (02/03/04)؛ أي طول آخر يُرفض (كان يُقبل أي نص بين 6 و20 رقماً) */
  const normDz = v => { let d = String(v == null ? "" : v).replace(/[٠-٩]/g, c => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\D/g, ""); if (/^00213/.test(d)) d = "0" + d.slice(5); else if (/^213/.test(d) && d.length >= 12) d = "0" + d.slice(3); else if (d.length === 9 && /^[567]/.test(d)) d = "0" + d; return d; };
  const validPhone = d => /^0[567]\d{8}$/.test(d) || /^0[2-4]\d{7}$/.test(d);
  function cleanPhone(raw) {
    let t = String(raw == null ? "" : raw).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
    const seqs = (t.match(/\+?\d(?:[\d\s.\-_()·•]*\d)?/g) || []).map(x => ({ raw: x, d: x.replace(/\D/g, ""), plus: x.charAt(0) === "+" })).filter(x => x.d.length >= 9);
    const norm = x => { let d = x.d; if (/^00213/.test(d)) d = d.slice(5); else if (/^213/.test(d) && d.length >= 12) d = d.slice(3); else if (x.plus && /^213/.test(d)) d = d.slice(3); if (d.length === 9 && /^[567]/.test(d)) d = "0" + d; return d; };
    const good = seqs.map(norm).filter(d => /^0[567]\d{8}$/.test(d));
    if (good.length) return good[0];
    if (seqs.length) return norm(seqs[0]);
    return t.replace(/(\d)[\s.\-_/()·•](?=\d)/g, "$1").replace(/[^0-9+]/g, "");
  }
  return { open, parseLines, calc, textOf, fromDef, cleanPhone, validPhone, normDz };
})();
