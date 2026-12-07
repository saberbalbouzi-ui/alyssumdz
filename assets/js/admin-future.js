/* ALYSSUM FUTURE OS — هيكل الواجهة: شارة العلامة، أقسام الوصول السريع بشارات حقيقية، شريحة المتجر، البحث والصورة في الشريط العلوي، وشريط الهاتف السفلي.
   إضافة فقط: لا يحذف عنصراً أصلياً ولا يغيّر وظيفة؛ العناصر الجديدة وكيلة تنقر الأصلية (نمط mountFt في admin-theme.js). لا طلبات شبكة.
   داخل إطار (Spatial Core) أو ?embed= لا يفعل شيئاً: لا صنف html.fo-on فلا تسري قواعد admin-future.css. */
const AdminFuture = (() => {
  let emb = false; try { emb = window.self !== window.top; } catch (e) { emb = true; }
  if (/[?&]embed=/.test(location.search)) emb = true;
  if (emb) return { on: false };
  const D = document, H = D.documentElement; H.classList.add("fo-on");
  const $ = id => D.getElementById(id);
  const SV = (d, w) => '<svg viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    home: '<path d="M3 11l9-8 9 8v10a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1z"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a1 1 0 001 .8h9.2a1 1 0 001-.8L21 7H6"/>',
    truck: '<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    undo: '<path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8"/><path d="M3 3v5h5"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
    bars: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    mega: '<path d="M3 11v2a1 1 0 001 1h2l7 4V6L6 10H4a1 1 0 00-1 1z"/><path d="M16 8a5 5 0 010 8"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/>',
    report: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 13h8M8 17h6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 015 .5c0 1.7-2.5 2-2.5 3.5M12 17h.01"/>',
    store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0"/><path d="M5 12v8h14v-8M9 20v-5h6v5"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'
  };
  /* أقسام الوصول السريع (التكليف §4): كل صف وكيل ينقر زر القائمة الأصلي؛ يُخفى إن لم يوجد القسم في هذه النسخة/الدور */
  const PINS = [
    ["orders", "الطلبات", "cart", 1], ["dispatch", "التوجيه والبوردورو", "truck", 0], ["returns", "المرتجعات", "undo", 2],
    ["inventory", "المخزون", "box", 0], ["finance", "الأرباح", "bars", 0], ["ads", "الحملات الإعلانية", "mega", 0], ["payments", "المدفوعات", "card", 0]
  ];
  const TAIL = [["reports", "التقارير", "report"], ["gset", "الإعدادات", "gear"], ["help", "مساعدة", "help"]];
  const BAR = [["home", "الرئيسية", "home"], ["orders", "الطلبات", "cart"], ["inventory", "المخزون", "box"], ["ads", "الحملات", "mega"], ["payments", "المدفوعات", "card"]];
  let _gid = 0;
  const mark = () => { const g = "foG" + (++_gid); return '<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--fo-acc)"/><stop offset="1" style="stop-color:var(--fo-acc-d)"/></linearGradient></defs><path d="M20 3L37 36H27L20 22L13 36H3Z" fill="url(#' + g + ')"/><path d="M20 15l5 10h-10z" style="fill:var(--fo-bg0)" opacity=".55"/></svg>'; };
  const brandHtml = () => '<span class="fo-mark">' + mark() + '</span><span class="fo-word" dir="ltr" data-i18n-skip="1"><b>ALYSSUM</b><small>FUTURE OS</small></span>';
  const tabId = el => { const m = /Admin\.tab\('([a-z0-9_-]+)'|AdminNav\.app\('([a-z0-9_-]+)'/.exec(el.getAttribute("onclick") || ""); return m ? (m[1] || m[2]) : ""; };
  const navBtn = t => [].slice.call(D.querySelectorAll(".side-nav .nav-btn")).filter(b => !b.classList.contains("nav-home") && tabId(b) === t)[0] || null;
  const usable = b => !!b && !b.classList.contains("rl-hid");
  const go = t => { const b = navBtn(t); if (b) { b.click(); return true; } try { if (typeof Admin !== "undefined" && Admin.tab) { Admin.tab(t); return true; } } catch (e) { } return false; };
  const storeName = () => { let n = ""; try { n = (window.AdminPanelName && window.AdminPanelName()) || ""; } catch (e) { } if (!n) { try { n = (typeof SITE_CFG !== "undefined" && SITE_CFG.name) || ""; } catch (e) { } } return n || "متجري"; };
  const curTab = () => { const on = [].slice.call(D.querySelectorAll(".side-nav .nav-btn.on")).filter(b => !b.classList.contains("nav-home")).map(tabId)[0]; return on || ""; };

  /* ===== الكتل ===== */
  function mkBrand() {
    const nv = D.querySelector(".side-nav"); if (nv && !$("fo-brand")) { const b = D.createElement("div"); b.id = "fo-brand"; b.className = "fo-brand"; b.innerHTML = brandHtml(); b.addEventListener("click", () => go("home")); nv.insertBefore(b, nv.firstChild); }
    const top = D.querySelector("#app .top"); if (top && !$("fo-mbrand")) { const b = D.createElement("div"); b.id = "fo-mbrand"; b.className = "fo-brand"; b.innerHTML = brandHtml(); b.addEventListener("click", () => go("home")); top.insertBefore(b, top.firstChild); }
  }
  function storeBtn(id, cls) {
    const b = D.createElement("button"); b.type = "button"; b.id = id; b.className = "fo-store " + cls; b.setAttribute("aria-label", "مواقعي"); b.title = "مواقعي";
    b.innerHTML = '<span class="fo-si">' + SV(IC.store, 22) + '</span><span class="fo-sn"><b></b><small dir="ltr" data-i18n-skip="1"></small></span><span class="fo-sc">' + SV(IC.chev, 18) + '</span>';
    b.addEventListener("click", () => { go("store"); }); return b;
  }
  function mkStore() {
    const top = D.querySelector("#app .top"); if (!top) return;
    if (!$("fo-store")) top.insertBefore(storeBtn("fo-store", "fo-d"), top.firstChild);
    if (!$("fo-storem")) { const m = storeBtn("fo-storem", "fo-m"); top.parentNode.insertBefore(m, top.nextSibling); }
    paintStore();
  }
  function paintStore() {
    const n = storeName(), h = location.host || "";
    ["fo-store", "fo-storem"].forEach(id => { const b = $(id); if (!b) return; const t = b.querySelector("b"), s = b.querySelector("small"); if (t && t.textContent !== n) t.textContent = n; if (s && s.textContent !== h) s.textContent = h; });
  }
  function mkSearch() {
    const top = D.querySelector("#app .top"); if (!top || $("fo-search")) return;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || ""), b = D.createElement("button"); b.type = "button"; b.id = "fo-search"; b.setAttribute("aria-label", "بحث");
    b.innerHTML = SV(IC.search, 18) + '<span class="fo-sp">بحث…</span><kbd dir="ltr" data-i18n-skip="1">' + (mac ? "⌘K" : "Ctrl K") + '</kbd>';
    b.addEventListener("click", () => { try { if (typeof AdminSearch !== "undefined" && AdminSearch.show) AdminSearch.show(); } catch (e) { } });
    top.insertBefore(b, top.firstChild);
  }
  function rowBtn(cls, ic, label, badge) {
    const b = D.createElement("button"); b.type = "button"; b.className = "fo-pin " + cls;
    b.innerHTML = '<span class="fo-pi">' + SV(IC[ic], 20) + '</span><span class="fo-pl"></span>' + (badge ? '<span class="fo-pb" hidden></span>' : "");
    b.querySelector(".fo-pl").textContent = label; return b;
  }
  function mkPins() {
    const nv = D.querySelector(".side-nav"); if (!nv || nv.querySelector(".fo-pin")) return;
    PINS.forEach(p => { const b = rowBtn("fo-p-" + p[0], p[2], p[1], p[3]); b.dataset.t = p[0]; b.dataset.bd = p[3] ? "1" : ""; b.addEventListener("click", () => { go(p[0]); sync(); }); nv.appendChild(b); });
    const sep = D.createElement("i"); sep.className = "fo-sep"; sep.setAttribute("aria-hidden", "true"); nv.appendChild(sep);
    TAIL.forEach(p => { const b = rowBtn("fo-t fo-p-" + p[0], p[2], p[1], 0); b.dataset.t = p[0]; b.addEventListener("click", () => { if (p[0] === "help") { const a = $("ah-btn"); if (a) a.click(); } else { go(p[0]); sync(); } }); nv.appendChild(b); });
    const lab = D.createElement("div"); lab.className = "fo-all"; lab.textContent = "كل الأقسام"; nv.appendChild(lab);
  }
  function mkBar() {
    if ($("fo-bar")) return; const bar = D.createElement("nav"); bar.id = "fo-bar"; bar.setAttribute("aria-label", "التنقل السريع");
    BAR.forEach(p => { const b = D.createElement("button"); b.type = "button"; b.className = "fo-bt"; b.dataset.t = p[0]; b.innerHTML = '<span class="fo-bi">' + SV(IC[p[2]], 22) + '</span><span class="fo-bl"></span>'; b.querySelector(".fo-bl").textContent = p[1]; b.addEventListener("click", () => { go(p[0]); setTimeout(sync, 60); }); bar.appendChild(b); });
    D.body.appendChild(bar); D.body.classList.add("fo-bar-on");
  }

  /* ===== مزامنة الحالة (نشط/مخفي/شارات) ===== */
  function counts() {
    let o = 0, r = 0;
    try { if (typeof Admin !== "undefined" && Admin.orders) o = Admin.orders.filter(x => x && (!x.status || x.status === "nouvelle")).length; } catch (e) { }
    try { if (typeof Admin !== "undefined" && typeof Admin.retReadyList === "function") r = (Admin.retReadyList() || []).length; } catch (e) { }
    return { orders: o, returns: r };
  }
  function sync() {
    const cur = curTab(), c = counts(), home = D.querySelector(".side-nav .nav-btn.nav-home"), onHome = !!(home && home.classList.contains("on"));
    D.querySelectorAll(".fo-pin").forEach(b => {
      const t = b.dataset.t, ob = t === "help" ? $("ah-btn") : navBtn(t);
      b.hidden = !(t === "help" ? !!ob : usable(ob)); b.classList.toggle("on", t === cur);
      const pb = b.querySelector(".fo-pb"); if (pb) { const n = c[t] || 0; pb.hidden = !n; pb.textContent = n > 99 ? "99+" : String(n); }
    });
    D.querySelectorAll("#fo-bar .fo-bt").forEach(b => {
      const t = b.dataset.t, ob = t === "home" ? home : navBtn(t); b.hidden = !usable(ob);
      b.classList.toggle("on", t === "home" ? onHome : t === cur);
    });
    paintStore();
  }
  function boot() {
    const app = $("app"); if (!app || !D.querySelector("#app .top") || !D.querySelector(".side-nav")) return false;
    mkBrand(); mkStore(); mkSearch(); mkPins(); mkBar(); sync(); return true;
  }
  /* الأصول (الشريط، القائمة) تُبنى بعد تسجيل الدخول: نعيد المحاولة حتى تكتمل ثم نراقب التغيّر */
  let tries = 0; const iv = setInterval(() => { if (boot() || ++tries > 120) { clearInterval(iv); if (tries <= 120) watch(); } }, 500);
  function watch() {
    const nv = D.querySelector(".side-nav"); try { new MutationObserver(() => sync()).observe(nv, { attributes: true, attributeFilter: ["class", "data-g"], subtree: true }); } catch (e) { }
    setInterval(sync, 1500);
    D.addEventListener("alyssum:lang", () => { setTimeout(sync, 200); });
    /* قائمة الحساب على الحاسوب (نافذة منبثقة): الإغلاق بالنقر خارجها، وESC تتولاه admin-theme.js */
    D.addEventListener("click", e => { if (!D.body.classList.contains("acct-open")) return; if (e.target.closest && e.target.closest("#acct-dr,#top-more")) return; D.body.classList.remove("acct-open"); const m = $("top-more"); if (m) m.setAttribute("aria-expanded", "false"); }, true);
  }
  return { on: true, sync, go, counts };
})();
