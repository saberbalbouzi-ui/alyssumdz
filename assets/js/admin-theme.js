/* إعدادات مظهر لوحة التحكم: داكن + فاتح، لكل منهما لون أساسي وحجم خط، وتبديل من الشريط العلوي.
   النواة (mode/set/toggle/apply) في سكربت مبكر داخل admin.html؛ هذا الملف يرسم بطاقة الإعدادات ومفتاح التبديل. */
(function(){
  var T = window.AdminTheme; if(!T) return;
  var PRE = { dark:["#e2fe17","#3be6ff","#b79bff","#ffd45e","#ff7a59"], white:["#059669","#2563eb","#7c3aed","#ea580c","#e11d48"] };
  var SIZES = [[16,"صغير"],[17.5,"متوسط (الافتراضي)"],[19,"كبير"]];
  var NAMES = { dark:"داكن", white:"فاتح" };
  var IC = { dark:'<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>', white:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' };
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  /* مفتاح التبديل في الشريط العلوي */
  T.mountSwitch = function(){
    var old = document.getElementById("theme-btn"), sw = document.getElementById("theme-sw");
    if(!sw && old){ sw = document.createElement("div"); sw.id = "theme-sw"; sw.className = "theme-sw"; sw.title = "تبديل مظهر لوحة التحكم";
      sw.innerHTML = ["dark","white"].map(function(m){ return '<button type="button" data-m="' + m + '" onclick="AdminTheme.set(\'' + m + '\')">' + IC[m] + NAMES[m] + '</button>'; }).join("");
      old.parentNode.replaceChild(sw, old); }
    this.sync();
  };
  T.sync = function(){
    var m = this.mode();
    document.querySelectorAll("#theme-sw button").forEach(function(b){ b.classList.toggle("on", b.dataset.m === m); });
    this.render();
  };
  /* المظهر الهولوغرافي (Beta): مظهر ثانٍ للوحة نفسها — الأقسام والبيانات والإعدادات كما هي، والمختلف هو الشكل فقط؛ يُفتح بصفحة مستقلة ويعود بزر */
  function holoCard(){
    return '<div class="atm-card atm-holo"><div class="atm-h"><b dir="ltr">Spatial Core</b><span class="atm-badge atm-beta">Beta</span></div>' +
      '<div class="atm-pv h" aria-hidden="true"><i class="cy"></i><i class="co"></i></div>' +
      '<div class="hint">نفس لوحتك وإعداداتك وبياناتك، بشكل ثلاثي الأبعاد: أسطوانة أقسام ونواة مركزية وألواح زجاجية عائمة. لا يتغيّر شيء من إعداداتك؛ المختلف هو المظهر فقط، وتعود إلى المظهر العادي بزر واحد.</div>' +
      '<div class="atm-act"><button type="button" class="small" id="atm-holo-go" disabled onclick="location.href=\'admin-preview/spatial-os/index.html?real=1\'">فتح Spatial Core</button><span class="hint" id="atm-holo-st">جارٍ التحقق من توفّره…</span></div></div>';
  }
  T.render = function(){
    var box = document.getElementById("adm-theme"); if(!box) return;
    var cur = this.mode(), cfg = this.cfg();
    box.innerHTML = '<div class="card"><b style="font-size:1.05rem">مظهر لوحة التحكم</b><div class="hint" style="margin-top:.2rem">اختر المظهر الذي يريحك ولوّنه كما تحب — يمكنك أيضاً التبديل بينهما في أي وقت من أعلى اللوحة. هذه الصفحة تخص لوحة التحكم التي تراها أنت فقط؛ أما مظهر موقعك للزبائن فمن «مظهر الموقع».</div><div class="atm-grid">' +
      ["dark","white"].map(function(m){
        var c = cfg[m], on = m === cur;
        return '<div class="atm-card' + (on ? " on" : "") + '"><div class="atm-h"><b>المظهر ' + NAMES[m] + '</b>' + (on ? '<span class="atm-badge">مفعّل</span>' : '') + '</div>' +
          '<div class="atm-pv ' + (m === "dark" ? "d" : "w") + '" style="--pv-ac:' + esc(c.accent) + '"><i class="s"></i><div class="m"><i class="t"></i><i></i><i></i></div></div>' +
          '<div class="atm-row"><label>اللون الأساسي</label>' + PRE[m].map(function(h){ return '<button type="button" class="atm-sw' + (c.accent.toLowerCase() === h ? " on" : "") + '" style="background:' + h + '" title="' + h + '" onclick="AdminTheme.setCfg(\'' + m + '\',\'accent\',\'' + h + '\')"></button>'; }).join("") +
            '<input type="color" value="' + esc(c.accent) + '" title="لون مخصص" onchange="AdminTheme.setCfg(\'' + m + '\',\'accent\',this.value)"></div>' +
          '<div class="atm-row"><label>حجم الخط</label><select onchange="AdminTheme.setCfg(\'' + m + '\',\'fs\',Number(this.value))">' + SIZES.map(function(s){ return '<option value="' + s[0] + '"' + (Number(c.fs) === s[0] ? " selected" : "") + '>' + s[1] + '</option>'; }).join("") + '</select></div>' +
          '<div class="atm-act">' + (on ? "" : '<button type="button" class="small" onclick="AdminTheme.set(\'' + m + '\')">تفعيل هذا المظهر</button>') + '<button type="button" class="small gray" onclick="AdminTheme.resetCfg(\'' + m + '\')">استرجاع الإعدادات الافتراضية</button></div></div>';
      }).join("") + holoCard() + '</div></div>';
    /* المظهر الهولوغرافي لا يتوفر إلا في المواقع التي وصلتها ملفاته: نتحقق من وجود الصفحة قبل تفعيل الزر */
    fetch("admin-preview/spatial-os/index.html", { method: "HEAD", cache: "no-store" }).then(function(r){ return r.ok; }, function(){ return false; }).then(function(ok){
      var b = document.getElementById("atm-holo-go"), t = document.getElementById("atm-holo-st"); if(!b) return;
      if(ok){ b.disabled = false; if(t) t.remove(); } else { var c = b.closest(".atm-holo"); if(c) c.style.display = "none"; }
    });
  };
  /* الشريط العلوي على الهاتف (CSS فقط يُظهر هذه العناصر ≤760px): ☰ يفتح الدرج الجانبي، 🔍 يفتحه ويركّز البحث، وصورة الحساب تفتح/تغلق الإعدادات القديمة داخل الشريط */
  /* اسم العرض في اللوحة */
  function shortName(n){ n = String(n || ""); if(!/[\u0600-\u06ff]/.test(n)) return n; var lat = n.match(/[A-Za-z][A-Za-z0-9&'.-]*/g) || []; if(lat.length !== 1) return n; var t = n.replace(lat[0], " ").replace(/\s+/g, " ").trim(); return /[\u0600-\u06ff]/.test(t) ? t : n; }      /* كلمة لاتينية واحدة فقط تُحذف («آليسوم ALYSSUM» ← «آليسوم»)؛ أكثر من كلمة (Dz Shop) يبقى كما هو */
  window.AdminShortName = shortName;
  function acctName(){ try{ if(typeof SITE_CFG === "undefined") return ""; return SITE_CFG.panelName ? String(SITE_CFG.panelName) : (SITE_CFG.name ? shortName(SITE_CFG.name) : ""); }catch(e){ return ""; } }      /* اسم اللوحة: panelName (اختياري في config.js) وإلا الاسم بلا كلمته اللاتينية الواحدة */
  window.AdminPanelName = acctName;
  function mk(tag, id, cls, html, label){ var e = document.createElement(tag); e.id = id; if(cls) e.className = cls; if(tag === "button") e.type = "button"; if(html) e.innerHTML = html; if(label){ e.setAttribute("aria-label", label); e.title = label; } return e; }
  function navOpen(on){
    /* عند الفتح: إن كانت «الرئيسية» هي الصفحة الحالية تبقى كل المجموعات مطويّة، وإلا تُفتح مجموعة القسم الحالي */
    if(on){ var nv = document.querySelector(".side-nav"), hm = document.querySelector(".nav-home"); if(nv) nv.classList.toggle("acc-closed", !!(hm && hm.classList.contains("on"))); }
    if(on) document.body.classList.remove("nx-open");
    document.body.classList.toggle("nav-open", !!on); var m = document.getElementById("top-menu"); if(m) m.setAttribute("aria-expanded", document.body.classList.contains("nx-open") ? "true" : "false"); }
  /* درج «الإعدادات الإضافية» من اليسار (☰): الاختصارات والتفضيلات والموقع والتحديث والخروج؛ والمربع الليموني يفتح بقية الإعدادات (الأقسام) من اليمين */
  function exOpen(on){
    if(on){ document.body.classList.remove("nav-open"); if(T.ftBuild) T.ftBuild(); }
    document.body.classList.toggle("nx-open", !!on); var m = document.getElementById("top-menu"); if(m) m.setAttribute("aria-expanded", on ? "true" : "false"); }
  function closeAll(){ navOpen(false); exOpen(false); }
  /* ذيل القائمة على الهاتف: ما كان في الشريط العلوي (اسألني، الرصيد، الخدمة الذكية، اللغة، المظهر، زيارة الموقع، التحديث، مسح الكاش، الخروج) مرتّباً في أقسام، و«خروج» آخر عنصر.
     أزرار وكيلة تنقر الأزرار الأصلية المخفية في الشريط (فلا يتغيّر منطقها)، وتُعاد بنيتها عند كل فتح كي تعكس الحالة الحالية (اللغة، المظهر، التحديث، الخدمة الذكية) */
  function mountFt(){
    if(!document.querySelector(".side-nav") || document.getElementById("nav-ft")) return;
    var ex = mk("aside", "nav-ex", "", ""); ex.setAttribute("aria-label", "الإعدادات الإضافية");
    var xh = document.createElement("div"); xh.className = "nx-hd xm-hd";
    xh.innerHTML = '<span class="xm-hic"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg></span><span class="xm-ht"><b>الإعدادات والإجراءات</b><small>تحكم سريع في حسابك وموقعك</small></span>';
    var xbk = mk("button", "", "xm-back", '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>', "إغلاق القائمة"); xbk.addEventListener("click", function(){ exOpen(false); }); xh.appendChild(xbk);      /* سهم الخروج في أعلى القائمة */
    ex.appendChild(xh);
    var ft = mk("div", "nav-ft", "", ""); ex.appendChild(ft); document.body.appendChild(ex);
    var top = document.querySelector("#app .top"), q = function(sel){ return top ? top.querySelector(sel) : null; };
    var shown = function(o){ return o && !o.classList.contains("hidden") && !o.hidden; };
    var tx = function(o, d){ return ((o && o.textContent) || d || "").replace(/\s+/g, " ").trim(); };
    /* ── القائمة بتصميم «الإعدادات والإجراءات» (طلب صاحب المتجر): بطاقات بأيقونات ملوّنة؛ اللغتان متتاليتان في صفّ، وخيارات المظهر (فاتح/داكن/هولوغرافي) متتالية؛ أزرار وكيلة تنقر الأزرار الأصلية المخفية فلا يتغيّر منطقها ── */
    var SVG = function(d, n){ return '<svg viewBox="0 0 24 24" width="' + (n || 22) + '" height="' + (n || 22) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
    var P = { gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
      ask:'<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>', coin:'<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
      globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>', sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      moon:'<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>', holo:'<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12L3 7M12 12v10"/>', ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
      sync:'<path d="M21 12a9 9 0 01-15.5 6.3L3 16M3 12a9 9 0 0115.5-6.3L21 8M21 3v5h-5M3 21v-5h5"/>', trash:'<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>', bars:'<path d="M5 20v-6M10 20V8M15 20v-9M20 20V5"/>',
      out:'<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>', chL:'<path d="M15 6l-6 6 6 6"/>', chU:'<path d="M6 15l6-6 6 6"/>', chD:'<path d="M6 9l6 6 6-6"/>', ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>' };
    var DZ = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><clipPath id="xmz"><circle cx="16" cy="16" r="15"/></clipPath><g clip-path="url(#xmz)"><rect width="16" height="32" fill="#0a7d3b"/><rect x="16" width="16" height="32" fill="#fff"/><circle cx="17" cy="16" r="6.5" fill="#d21034"/><circle cx="19" cy="16" r="5.3" fill="#fff"/><path d="M20.5 12.6l.9 2.7 2.8.1-2.2 1.7.8 2.7-2.3-1.6-2.3 1.6.8-2.7-2.2-1.7 2.8-.1z" fill="#d21034"/></g><circle cx="16" cy="16" r="15" fill="none" stroke="rgba(0,0,0,.12)"/></svg>';
    var FR = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><clipPath id="xmf"><circle cx="16" cy="16" r="15"/></clipPath><g clip-path="url(#xmf)"><rect width="11" height="32" fill="#1d3f9a"/><rect x="11" width="10" height="32" fill="#fff"/><rect x="21" width="11" height="32" fill="#e1262d"/></g><circle cx="16" cy="16" r="15" fill="none" stroke="rgba(0,0,0,.12)"/></svg>';
    function el(tag, cls, html){ var e = document.createElement(tag); if(cls) e.className = cls; if(html != null) e.innerHTML = html; return e; }
    function card(extra){ var c = el("div", "xm-card" + (extra ? " " + extra : "")); ft.appendChild(c); return c; }
    /* صفّ بأيقونة ملوّنة + عنوان + (اختياري) قيمة/عنصر + سهم؛ keep = لا يُغلق الدرج بعد الضغط */
    function xrow(c, tone, ic, label, fn, o){ o = o || {}; var b = el("button", "xm-row" + (o.cls ? " " + o.cls : ""), ""); b.type = "button";
      b.appendChild(el("span", "xm-ic " + tone, SVG(P[ic]))); b.appendChild(el("span", "xm-lb", "")).textContent = label;
      if(o.mid){ var m = el("span", "xm-mid", ""); if(typeof o.mid === "string") m.innerHTML = o.mid; else m.appendChild(o.mid); b.appendChild(m); }
      if(o.chev !== false) b.appendChild(el("span", "xm-ch", SVG(o.up ? P.chU : P.chL, 20)));
      if(fn) b.addEventListener("click", function(){ if(!o.keep) closeAll(); setTimeout(function(){ try{ fn(); }catch(e){} if(o.keep) setTimeout(T.ftBuild, 250); }, 0); }); c.appendChild(b); return b; }
    var langOpen = true;
    T.ftBuild = function(){
      ft.innerHTML = "";
      var ah = q("#ah-btn"), cr = q("#cr-top"), ai = q("#ais-top"), lg = q("#top-lang"), v = q('button[onclick*="SitePreview"]'), up = q("#upd-btn"), au = q("#au-btn"), cc = q("#au-cc"), lo = q(".logout");
      var cur = (typeof AdminI18n !== "undefined" && AdminI18n.lang === "fr") ? "fr" : "ar";
      /* بطاقة 1: اسألني + الرصيد (+ أدوات الذكاء إن وُجدت) */
      if(ah || shown(cr) || ai){ var c1 = card();
        if(ah) xrow(c1, "vio", "ask", tx(ah, "اسألني"), function(){ ah.click(); });
        if(shown(cr)){ var nb = cr.querySelector("b"); xrow(c1, "yel", "coin", "الرصيد", function(){ cr.click(); }, { mid: nb ? '<span class="xm-badge">' + esc2(tx(nb)) + '</span>' : "" }); }
        if(ai){ var on = ai.getAttribute("aria-pressed") === "true"; xrow(c1, "vio", "holo", "أدوات الذكاء", function(){ ai.click(); }, { keep: true, mid: '<span class="xm-badge' + (on ? "" : " off") + '">' + (on ? "مفعّلة" : "معطّلة") + '</span>' }); } }
      /* بطاقة اللغة: اللغتان متتاليتان في صفّ واحد */
      var c2 = card("xm-lang" + (langOpen ? " open" : "")); var hd = xrow(c2, "lime", "globe", "لغة الواجهة", null, { up: langOpen, keep: true }); hd.addEventListener("click", function(){ langOpen = !langOpen; T.ftBuild(); });
      if(langOpen){ var lr = el("div", "xm-two"); [["ar", "العربية", DZ], ["fr", "Français", FR]].forEach(function(L){ var b = el("button", "xm-opt" + (cur === L[0] ? " on" : ""), ""); b.type = "button"; b.appendChild(el("span", "xm-fl", L[2])); var t = el("span", "", ""); t.textContent = L[1]; t.dataset.i18nSkip = "1"; b.appendChild(t); if(cur === L[0]) b.appendChild(el("span", "xm-ck", SVG(P.ok, 18)));
        b.addEventListener("click", function(){ if(cur === L[0]) return; try{ if(typeof AdminI18n !== "undefined" && AdminI18n.set) AdminI18n.set(L[0]); else if(lg) lg.click(); }catch(e){} setTimeout(T.ftBuild, 350); }); lr.appendChild(b); }); c2.appendChild(lr); }
      /* بطاقة المظهر: الخيارات متتالية (فاتح · داكن · هولوغرافي) */
      var sw = document.querySelectorAll("#theme-sw button");
      if(sw.length){ var c3 = card("xm-theme"); var r3 = el("div", "xm-row xm-rowt", ""); r3.appendChild(el("span", "xm-ic lime", SVG(P.sun))); r3.appendChild(el("span", "xm-lb", "")).textContent = "المظهر";
        var op = el("span", "xm-pills", ""); var order = ["white", "dark"], byM = {}; sw.forEach(function(o){ byM[o.dataset.m] = o; });
        order.forEach(function(m){ var o = byM[m]; if(!o) return; var b = el("button", "xm-pill" + (o.classList.contains("on") ? " on" : ""), SVG(P[m === "dark" ? "moon" : "sun"], 16)); b.type = "button"; var t = el("span", ""); t.textContent = tx(o); b.appendChild(t); if(o.classList.contains("on")) b.appendChild(el("span", "xm-ck", SVG(P.ok, 18))); b.addEventListener("click", function(){ o.click(); setTimeout(T.ftBuild, 200); }); op.appendChild(b); });
        var hb = el("button", "xm-pill xm-holo", SVG(P.holo, 16)); hb.type = "button"; var ht = el("span", ""); ht.textContent = "هولوغرافي"; hb.appendChild(ht); hb.title = "المظهر الهولوغرافي (Beta)";
        hb.addEventListener("click", function(){ closeAll(); setTimeout(function(){ location.href = "admin-preview/spatial-os/index.html?real=1"; }, 60); }); op.appendChild(hb);
        r3.appendChild(op); c3.appendChild(r3);
        try{ fetch("admin-preview/spatial-os/index.html", { method: "HEAD", cache: "no-store" }).then(function(r){ if(!r.ok) hb.hidden = true; }).catch(function(){ hb.hidden = true; }); }catch(e){} }
      /* بطاقة الإجراءات */
      var c4 = card();
      if(v) xrow(c4, "gry", "ext", tx(v, "زيارة الموقع"), function(){ v.click(); });
      if(shown(up)) xrow(c4, "grn", "sync", tx(up, "تحديث الموقع"), function(){ up.click(); }); else if(au){ var nw = au.classList.contains("au-new"); xrow(c4, "grn", "sync", "تحديث الموقع", function(){ au.click(); }, nw ? { mid: '<span class="xm-badge xm-new">' + (typeof AdminUpdate !== "undefined" && AdminUpdate.latest ? esc2(AdminUpdate.latest) + " · " : "") + 'جديد</span>' } : null); }
      if(cc) xrow(c4, "red", "trash", tx(cc, "مسح الكاش"), function(){ cc.click(); });
      var lt = T.loadTimes ? T.loadTimes() : ""; if(lt){ var ir = xrow(c4, "lime", "bars", "معلومات الأداء", null, { keep: true }); var pre = el("pre", "xm-pre", ""); pre.textContent = lt; pre.hidden = true; c4.appendChild(pre); ir.addEventListener("click", function(){ pre.hidden = !pre.hidden; }); }
      if(lo){ var c5 = card("xm-out"); xrow(c5, "red", "out", "تسجيل الخروج", function(){ lo.click(); }, { cls: "xm-outr" }); }      /* آخر عنصر */
    };
    function esc2(t){ return String(t).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
    T.ftBuild(); setTimeout(T.ftBuild, 1500);
    document.addEventListener("au-state", function(){ try{ T.ftBuild(); }catch(e){} });
  }
  /* أكورديون المجموعات في الدرج: نستنسخ أزرار #nav-groups داخل .side-nav (يخفيها CSS على الحاسوب)؛ الضغط على رأس المجموعة المفتوحة يطويها */
  function mountAcc(){
    try{ var h1 = document.querySelector("#app .top>h1"); if(h1) h1.setAttribute("data-brand", acctName()); }catch(e){}      /* اسم المتجر في الشريط العلوي للهاتف (بدل نص ثابت) */
    var nv = document.querySelector(".side-nav"), gs = document.querySelectorAll("#nav-groups .ng"); if(!nv || !gs.length || nv.querySelector(".nav-gh")) return;
    gs.forEach(function(o){ var c = o.cloneNode(true); c.classList.remove("ng", "on"); c.classList.add("nav-gh"); c.removeAttribute("id");
      c.addEventListener("click", function(){ var was = c.classList.contains("on"); nv.classList.toggle("acc-closed", was); }, true); nv.appendChild(c); });      // التقاط (capture) كي نقرأ حالة «on» قبل أن يبدّلها onclick المستنسَخ
    nv.classList.add("acc-closed");      // كل المجموعات مطويّة عند الإقلاع (الصفحة الأولى هي «الرئيسية»)
    function sync(){ var cur = nv.dataset.g; var heads = nv.querySelectorAll(".nav-gh"); document.querySelectorAll("#nav-groups .ng").forEach(function(o, i){ var c = heads[i]; if(!c) return; c.classList.toggle("on", !nv.classList.contains("acc-closed") && o.dataset.g === cur); c.classList.toggle("rl-hid", o.classList.contains("rl-hid")); }); }
    var home = [].slice.call(nv.querySelectorAll(".nav-btn")).filter(function(b){ return /'home'/.test(b.getAttribute("onclick") || ""); })[0];
    if(home && !nv.querySelector(".nav-home")){ var hc = home.cloneNode(true); hc.classList.add("nav-home"); hc.classList.remove("on", "nav-hid"); hc.removeAttribute("data-grp"); hc.removeAttribute("onclick"); hc.removeAttribute("id");
      var hb = hc.querySelector("b"); if(hb) hb.textContent = "الرئيسية";      // تُنقل «لوحة التحكم» خارج المجموعة العامة وتُسمّى «الرئيسية»
      hc.addEventListener("click", function(){ home.click(); }); nv.appendChild(hc);
      var oldSync = null; setInterval(function(){ hc.classList.toggle("on", home.classList.contains("on")); hc.classList.toggle("rl-hid", home.classList.contains("rl-hid")); }, 300); }
    var lastG = nv.dataset.g;
    /* أي تبديل لمجموعة الأقسام (من الدرج أو برمجياً: اليد/الصوت/المسار) يفتح تلك المجموعة؛ والطيّ الصريح بنقر رأسها المفتوح لا يغيّر data-g فيبقى */
    new MutationObserver(function(){ if(nv.dataset.g !== lastG){ lastG = nv.dataset.g; nv.classList.remove("acc-closed"); } sync(); }).observe(nv, { attributes: true, attributeFilter: ["data-g", "class"] }); sync(); setInterval(sync, 1500);
  }
  T.navOpen = function(on){ navOpen(on); };      // يستعملها admin-hand.js لفتح/إغلاق الدرج على الهاتف
  function mountMore(){
    var top = document.querySelector("#app .top"); if(!top || document.getElementById("top-more")) return;
    var SV = function(d){ return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' + d + '</svg>'; };
    var menu = mk("button", "top-menu", "small gray", SV('<path d="M4 7h16M4 12h16M4 17h16"/>'), "القائمة"); menu.setAttribute("aria-expanded", "false");
    menu.addEventListener("click", function(){ exOpen(!document.body.classList.contains("nx-open")); });
    var sr = mk("button", "top-search", "small gray", SV('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'), "بحث");
    sr.addEventListener("click", function(){ navOpen(true); setTimeout(function(){ var q = document.getElementById("nav-q"); if(q) q.focus(); }, 260); });
    var more = mk("button", "top-more", "small gray", "", "حسابي والإعدادات"); more.setAttribute("aria-expanded", "false");
    var acct = mk("div", "top-acct", "", "");
    function paintAcct(){ var n = acctName() || "حسابي", ch = (n.trim().charAt(0) || "أ").toUpperCase(); more.textContent = ch; acct.innerHTML = "<i></i><span></span>"; acct.firstChild.textContent = ch; acct.lastChild.textContent = n; }
    paintAcct(); setTimeout(paintAcct, 1500); setTimeout(paintAcct, 5000);
    /* قائمة الحساب درج جانبي من اليسار (#acct-dr): أزرار وكيلة تنقر الأزرار الأصلية المخفية في الشريط (فلا نحرّكها من مكانها) */
    var dr = mk("div", "acct-dr", "", ""); document.body.appendChild(dr);
    function acctOpen(on){ document.body.classList.toggle("acct-open", !!on); more.setAttribute("aria-expanded", on ? "true" : "false"); if(on){ document.body.classList.remove("nav-open"); build(); } }
    function row(label, cls, fn){ var b = mk("button", "", "acc-row small " + (cls || ""), ""); b.textContent = label; b.addEventListener("click", function(){ acctOpen(false); setTimeout(fn, 0); }); return b; }
    function build(){
      var n = acctName() || "حسابي", ch = (n.trim().charAt(0) || "أ").toUpperCase();
      dr.innerHTML = '<div class="acc-hd"><i></i><span></span></div><div class="acc-list"></div>';
      dr.querySelector("i").textContent = ch; dr.querySelector("span").textContent = n;
      var x = mk("button", "acct-x", "small gray", SV('<path d="M6 6l12 12M18 6L6 18"/>'), "إغلاق"); x.addEventListener("click", function(){ acctOpen(false); }); dr.querySelector(".acc-hd").appendChild(x);
      var ls = dr.querySelector(".acc-list"), q = function(sel){ return top.querySelector(sel); };
      var lt = document.createElement("div"); lt.className = "acc-lt"; lt.textContent = (T.loadTimes ? T.loadTimes() : ""); lt.style.whiteSpace = "pre-line"; dr.appendChild(lt);
      var v = q('button[onclick*="SitePreview"]'); if(v) ls.appendChild(row((v.textContent || "زيارة الموقع").trim(), "", function(){ v.click(); }));
      var sw = document.querySelectorAll("#theme-sw button"); if(sw.length){ var tr = document.createElement("div"); tr.className = "acc-seg"; sw.forEach(function(o){ var b = mk("button", "", "small " + (o.classList.contains("on") ? "" : "gray"), ""); b.textContent = (o.textContent || "").trim(); b.addEventListener("click", function(){ acctOpen(false); setTimeout(function(){ o.click(); }, 0); }); tr.appendChild(b); }); ls.appendChild(tr); }
      [["#upd-btn", ""], ["#au-btn", ""], ["#au-cc", "gray"], [".logout", "warn"]].forEach(function(a){ var o = q(a[0]); if(o && !o.classList.contains("hidden")) ls.appendChild(row((o.textContent || "").replace(/\s+/g, " ").trim(), a[1], function(){ o.click(); })); });
    }
    more.addEventListener("click", function(){ acctOpen(!document.body.classList.contains("acct-open")); });
    document.addEventListener("keydown", function(e){ if(String(e.key || "") === "Escape") acctOpen(false); });
    var h = top.querySelector("h1"); top.insertBefore(menu, top.firstChild); top.appendChild(sr); top.appendChild(more); top.appendChild(acct);
    var bg = mk("div", "nav-bg", "", ""); bg.addEventListener("click", function(){ closeAll(); acctOpen(false); }); document.body.appendChild(bg);
    mountAcc(); mountFt();
    var nv0 = document.querySelector(".side-nav");
    if(nv0 && !document.getElementById("nav-hd")){ var hd = mk("div", "nav-hd", "", '<i></i><span></span>'); var x = mk("button", "nav-x", "small gray", SV('<path d="M6 6l12 12M18 6L6 18"/>'), "إغلاق القائمة"); x.addEventListener("click", function(){ navOpen(false); }); hd.appendChild(x); nv0.insertBefore(hd, nv0.firstChild);
      var ph = function(){ var n = acctName() || "حسابي"; hd.firstChild.textContent = (n.trim().charAt(0) || "أ").toUpperCase(); hd.children[1].textContent = n; }; ph(); setTimeout(ph, 1500); setTimeout(ph, 5000); }
    var nv = document.querySelector(".side-nav"); if(nv) nv.addEventListener("click", function(e){ var b = e.target.closest && e.target.closest(".nav-btn"); if(e.isTrusted && b && !e.target.closest(".nav-car")) setTimeout(function(){ navOpen(false); }, 0); });
    document.addEventListener("keydown", function(e){ if(String(e.key || "") === "Escape" && (document.body.classList.contains("nav-open") || document.body.classList.contains("nx-open"))) closeAll(); });
    window.addEventListener("resize", function(){ if(window.innerWidth > 760) closeAll(); });
  }
  /* زمن فتح اللوحة الفعلي على جهاز المستخدم (يظهر أسفل قائمة الحساب): وصول الصفحة، اكتمال الأدوات، ثم جاهزية اللوحة (أول قسم معروض) */
  var LT = { html: 0, load: 0, ready: 0 };
  function rec(){
    try{ var n = performance.getEntriesByType("navigation")[0]; if(n && !LT.html) LT.html = Math.round(n.responseEnd);
      if(n && n.loadEventEnd && !LT.load) LT.load = Math.round(n.loadEventEnd);
      if(!LT.ready && document.querySelector(".nav-btn.on") && document.querySelector("#app:not(.hidden)")) LT.ready = Math.round(performance.now());
    }catch(e){}
    if(!LT.ready) setTimeout(rec, 400); else { try{ var a = JSON.parse(localStorage.getItem("adm_load") || "[]"); var mv = document.querySelector('meta[name="admin-version"]'); a.push({ t: Date.now(), html: LT.html, load: LT.load, ready: LT.ready, v: mv ? mv.content : "" }); localStorage.setItem("adm_load", JSON.stringify(a.slice(-5))); }catch(e){} }
  }
  rec(); window.addEventListener("load", rec);
  /* تشخيص التحميل: كم ملفاً جاء من الشبكة فعلاً (وحجمه) وكم من ذاكرة عامل الخدمة، وأبطأ ثلاثة ملفات، وهل عامل الخدمة مفعّل */
  T.netInfo = function(){ try{
    var e = performance.getEntriesByType("resource").filter(function(x){ return /\.(js|css)(\?|$)/.test(x.name); }), net = e.filter(function(x){ return x.transferSize > 0; }), kb = Math.round(net.reduce(function(a, x){ return a + x.transferSize; }, 0) / 1024);
    var slow = e.slice().sort(function(a, b){ return b.duration - a.duration; }).slice(0, 3).map(function(x){ return x.name.split("/").pop().split("?")[0] + " " + (x.duration / 1000).toFixed(1); }).join("، ");
    return "\nالملفات: " + e.length + " · من الشبكة " + net.length + " (" + kb + " ك.ب) · عامل الخدمة " + ((navigator.serviceWorker && navigator.serviceWorker.controller) ? "مفعّل" : "غير مفعّل") + " · الأبطأ: " + slow;
  }catch(x){ return ""; } };
  T.coreInfo = function(){ try{ var c = window.__cm || [], l = window.__lt || [], f = function(x){ return (x / 1000).toFixed(1) + " ث"; }, sum = l.reduce(function(a, x){ return a + x; }, 0);
    return "\nالكود الرئيسي: وصول " + (c[0] != null ? f(c[0]) : "—") + " · تحليل " + (c[1] != null && c[0] != null ? f(c[1] - c[0]) : "—") + " · تشغيل " + (c[2] != null && c[1] != null ? f(c[2] - c[1]) : "—") + " · مهام طويلة " + l.length + " (" + f(sum) + ")";
  }catch(x){ return ""; } };
  T.histInfo = function(){ try{ var a = JSON.parse(localStorage.getItem("adm_load") || "[]"); if(a.length < 2) return "";
    return "\nآخر الفتحات (الجاهزية): " + a.map(function(x, i){ return (x.ready / 1000).toFixed(1) + (i && a[i - 1].v && x.v && x.v !== a[i - 1].v ? "*" : ""); }).join(" · ") + " (* أول فتح بعد تحديث)";
  }catch(e){ return ""; } };
  T.loadTimes = function(){ var f = function(x){ return x ? (x / 1000).toFixed(1) + " ث" : "—"; }; return "زمن فتح اللوحة: الصفحة " + f(LT.html) + " · الأدوات " + f(LT.load) + " · الجاهزية " + f(LT.ready) + T.coreInfo() + T.histInfo() + T.netInfo() + ((window.__admPh && window.__admPh.length) ? "\nالمراحل: " + window.__admPh.map(function(x){ return x[0] + " " + (x[1] / 1000).toFixed(1); }).join(" · ") : ""); };
  /* زر × ثابت أعلى كل نافذة منبثقة ثابتة (.modal-bg > .modal): كان الإغلاق «إلغاء» أسفل نافذة طويلة تُمرَّر داخلياً فلا يصل إليه المستخدم على الهاتف */
  function mountModalX(){
    document.querySelectorAll(".modal-bg > .modal").forEach(function(m){
      if(m.querySelector(":scope > .modal-x")) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "modal-x"; b.setAttribute("aria-label", "إغلاق"); b.title = "إغلاق";
      b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      b.addEventListener("click", function(){ var bg = m.parentNode; if(bg) bg.classList.remove("open"); });
      m.insertBefore(b, m.firstChild);
    });
  }
  /* قاعدة المنصة (لكل الزبائن): في منتصف الشريط العلوي يظهر شعار المتجر إن وُجد (theme.logo.url) وإلا اسم المتجر (panelName أو اسم الموقع) */
  /* لا وميض «اسم ثم شعار» ولا شعار قديم: المكان محجوز مخفياً حتى يصل المظهر الفعلي (أو 3.5 ثانية) ثم يظهر الشعار أو الاسم؛ والمحفوظ على الجهاز (alyssum_brand_logo) احتياط عند البطء فقط، لأنه قد يكون شعاراً قديماً غيّرتَه من جهاز آخر */
  var BK = "alyssum_brand_logo", BR = { url: (function(){ try{ return localStorage.getItem(BK) || ""; }catch(e){ return ""; } })(), sig: "", tried: false, done: false };
  function adm(){ try{ return typeof Admin !== "undefined" ? Admin : null; }catch(e){ return null; } }      /* Admin ليست على window */
  function themeKnown(){ try{ var A = adm(); return !!(A && A.theme && typeof A.theme === "object" && Object.keys(A.theme).length); }catch(e){ return false; } }
  function brandLogo(){ try{ if(themeKnown()){ var t = adm().theme, u = t.logo && t.logo.url; return u ? String(u) : ""; } }catch(e){} return BR.url; }
  /* هوامش الشعار الفارغة (شفافة أو بيضاء) تصغّر محتواه في الشريط: تُقصّ هنا مرة واحدة بالعرض (الملف نفسه لا يتغيّر) */
  function trimTop(im){
    try{
      if(im._tr || !im.naturalWidth) return; im._tr = 1; var W = im.naturalWidth, H = im.naturalHeight; if(W * H > 9e6) return;
      var cv = document.createElement("canvas"); cv.width = W; cv.height = H; var x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0); var d = x.getImageData(0, 0, W, H).data, x0 = W, y0 = H, x1 = -1, y1 = -1;
      for(var y = 0; y < H; y++) for(var xx = 0; xx < W; xx++){ var i = (y * W + xx) * 4; if(d[i + 3] > 24 && (d[i] < 238 || d[i + 1] < 238 || d[i + 2] < 238)){ if(xx < x0) x0 = xx; if(xx > x1) x1 = xx; if(y < y0) y0 = y; if(y > y1) y1 = y; } }
      if(x1 < 0) return; var pad = Math.round(Math.max(x1 - x0, y1 - y0) * .03); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
      var w = x1 - x0 + 1, h = y1 - y0 + 1; if(w * h > W * H * .85) return;
      var o = document.createElement("canvas"); o.width = w; o.height = h; o.getContext("2d").drawImage(cv, x0, y0, w, h, 0, 0, w, h); im.src = o.toDataURL("image/png");
    }catch(e){}
  }
  function paintBrand(){
    var h = document.querySelector("#app .top>h1"); if(!h) return; if(h.getAttribute("data-t0") == null) h.setAttribute("data-t0", (h.textContent || "").trim());
    var u = brandLogo(), n = acctName() || h.getAttribute("data-t0") || "", wait = !BR.done && !themeKnown(), sig = (wait ? "w" : "") + u + "|" + n; if(BR.sig === sig && h.classList.contains("brand")) return; BR.sig = sig;
    try{ if(themeKnown()){ if(u) localStorage.setItem(BK, u); else localStorage.removeItem(BK); } else if(u && !BR.url) localStorage.setItem(BK, u); }catch(e){}
    h.classList.add("brand"); h.classList.toggle("brand-wait", wait); if(wait){ h.textContent = ""; return; }
    h.setAttribute("title", n); h.style.cursor = "pointer"; h.textContent = "";
    if(u){ var im = document.createElement("img"); im.alt = n; im.onerror = function(){ h.textContent = n; }; im.onload = function(){ trimTop(im); }; im.src = u; h.appendChild(im); } else h.textContent = n;
    if(!h._bh){ h._bh = 1; h.addEventListener("click", function(){ try{ Admin.tab("home"); }catch(e){} }); }
  }
  window.AdminPaintBrand = paintBrand;
  paintBrand._st = BR;      /* للاختبار */
  /* الهاتف: زر ليموني للوحة التحكم (الرئيسية) أقصى اليمين قبل اسم المتجر، وأيقونة ☰ بسطرين غير متساويين (تصميم صاحب المتجر) */
  function mountHome(){
    var top = document.querySelector("#app .top"); if(!top) return;
    if(!document.getElementById("top-home")){
      var b = document.createElement("button"); b.type = "button"; b.id = "top-home"; b.setAttribute("aria-label", "القائمة"); b.title = "القائمة";
      b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>';
      b.addEventListener("click", function(){ navOpen(true); }); top.insertBefore(b, top.firstChild);
    }
    var m = document.getElementById("top-menu"); if(m && m.getAttribute("data-ic") !== "2"){ m.setAttribute("data-ic", "2"); m.setAttribute("aria-label", "الإعدادات الإضافية"); m.title = "الإعدادات الإضافية"; m.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 9h14M5 15h8"/></svg>'; }
  }
  function brandInit(){
    mountHome(); setTimeout(mountHome, 1500); setTimeout(mountHome, 4000); paintBrand();
    if(!BR.tried){ BR.tried = true; setTimeout(function(){ try{ fetch("assets/data/theme.json", { cache: "no-store" }).then(function(r){ return r.ok ? r.json() : null; }).then(function(j){ if(j && j.logo && j.logo.url && !BR.url){ BR.url = String(j.logo.url); } }).catch(function(){}); }catch(e){} }, 2500); setTimeout(function(){ BR.done = true; BR.sig = ""; paintBrand(); }, 3500); }
    var k = 0, t = setInterval(function(){ try{ var A = adm(); if(A && A.renderTheme && !A.__brHook){ A.__brHook = 1; var o = A.renderTheme; A.renderTheme = function(){ var r = o.apply(this, arguments); try{ BR.sig = ""; paintBrand(); }catch(e){} return r; }; } paintBrand(); }catch(e){} if(++k > 20) clearInterval(t); }, 1500);
  }
  function boot(){ T.mountSwitch(); mountMore(); mountModalX(); setTimeout(mountModalX, 1500); brandInit(); }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
