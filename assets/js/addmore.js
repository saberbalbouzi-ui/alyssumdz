/* «أضف منتجاً آخر واستفد من تخفيض X دج عن كل منتج إضافي»: شريط صريح قبل تأكيد الطلب (نموذج المنتج) وفي السلة،
   ونافذة تعرض كل المنتجات المتاحة بالصورة والاسم والسعر. الخصم قاعدة من assets/data/autodisc.json بنوع "extra_fixed"
   ({kind:"extra_fixed", value:200, active:true, name}) تحسبها AutoDisc (app.js) نفسها: المنتج الأول بسعره الكامل وكل منتج
   مختلف بعده ينقص value (لا يتجاوز سعره). بلا قاعدة مفعّلة = لا يظهر شيء. */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var fmtP = function (n) { try { return typeof fmt === "function" ? fmt(n) : n + " دج"; } catch (e) { return n + " دج"; } };
  var prods = function () { try { return typeof PRODUCTS !== "undefined" ? PRODUCTS : []; } catch (e) { return []; } };
  var img = function (p) { var s = p.cover || (p.images && p.images[0]) || ""; return s ? ((typeof REL !== "undefined" ? REL : "") + s) : ""; };
  var mounted = [];

  /** القاعدة المفعّلة (أو null) من قواعد AutoDisc */
  function rule() {
    var rs = (typeof AutoDisc !== "undefined" && AutoDisc.rules) || [], now = Date.now(), i, r, base = null, ov = window.__OCXD;
    if (ov && ov.on === false) return null;                  // معطَّل في هذه الصفحة (إعداد عنصر «نموذج الطلب» في المطوّر)
    for (i = 0; i < rs.length && !base; i++) {
      r = rs[i];
      if (!r || r.kind !== "extra_fixed" || r.active === false || !(Number(r.value) > 0)) continue;
      if (r.from && new Date(r.from + "T00:00:00").getTime() > now) continue;
      if (r.to && new Date(r.to + "T23:59:59").getTime() < now) continue;
      base = r;
    }
    if (ov && ov.on) {                                       // مفعَّل/مخصَّص لهذه الصفحة فقط: يتقدّم على إعداد المتجر (ولو كان معطّلاً فيه)
      var pct = ov.m === "percent", v = Number(ov.v) > 0 ? Number(ov.v) : (base && (base.mode === "percent") === pct ? Number(base.value) : (pct ? 10 : 200));
      return Object.assign({ id: "extra_pg", kind: "extra_fixed", name: "تخفيض المنتجات الإضافية", stack: true, active: true }, base || {}, { mode: pct ? "percent" : "fixed", value: v });
    }
    return base;
  }
  function amount() { var r = rule(); return r ? Math.max(0, r.mode === "percent" ? Math.min(100, Number(r.value) || 0) : Math.round(Number(r.value) || 0)) : 0; }
  /** نص قيمة التخفيض («200 دج» أو «20%») وخصم سعر واحد */
  function lbl() { var r = rule(); return r && r.mode === "percent" ? amount() + "%" : fmtP(amount()); }
  function offOf(pr) { var r = rule(), a = amount(); return r && r.mode === "percent" ? Math.round(pr * a / 100) : Math.min(a, pr); }

  /** lines: [{slug, qty, price(للوحدة)}] → {discount, per:{slug:خصم}} عبر AutoDisc نفسها */
  function calc(lines) {
    var r = rule(), out = { discount: 0, per: {} };
    if (!r || typeof AutoDisc === "undefined") return out;
    var res = AutoDisc.compute(lines, [r], { discount: 0 });
    out.discount = res.autoDiscount || 0;
    if (out.discount > 0) AutoDisc.extraLines(lines, r).forEach(function (x) { out.per[x.slug] = x.discount; });
    return out;
  }

  /** المنتجات التي تصلح كإضافة: فردية، مفعّلة، متوفرة، بسعر، غير رقمية وغير مورّد خارجي */
  function eligible(exclude) {
    var ex = {}; (exclude || []).forEach(function (s) { ex[s] = 1; });
    return prods().filter(function (p) {
      if (!p || ex[p.slug] || p.active === false || p.digital || p.mpId) return false;
      if (typeof productType === "function" && productType(p) !== "simple") return false;
      if (!(Number(p.price) > 0)) return false;
      try { if (typeof isOutOfStock === "function" && isOutOfStock(p)) return false; } catch (e) {}
      return true;
    });
  }

  function css() {
    if (document.getElementById("am-css")) return;
    var st = document.createElement("style"); st.id = "am-css";
    st.textContent =
      ".am-box[hidden]{display:none!important}.am-box{border:2px dashed #e8a33d;background:rgba(232,163,61,.12);border-radius:14px;padding:.75rem .85rem;margin:.8rem 0;text-align:right;color:inherit}" +
      ".am-box.on{border-style:solid;border-color:#22c55e;background:rgba(34,197,94,.12)}.am-head{display:flex;gap:.6rem;align-items:center;justify-content:space-between;flex-wrap:wrap}" +
      ".am-head .am-ttl{display:block;font-size:.95rem;font-weight:800;line-height:1.5;flex:1 1 220px;color:inherit}.am-btn{cursor:pointer;border:0;border-radius:12px;padding:.6rem 1rem;font:inherit;font-weight:800;background:#16a34a;color:#fff;white-space:nowrap}" +
      ".am-rows{margin:.6rem 0 0;display:grid;gap:.4rem}.am-row{display:flex;gap:.55rem;align-items:center;background:rgba(127,127,127,.16);border-radius:10px;padding:.35rem .5rem;color:inherit}" +
      ".am-row img{width:46px;height:46px;object-fit:cover;border-radius:8px;flex:none;background:#fff}.am-row .am-t{flex:1;min-width:0;font-size:.88rem;font-weight:700;line-height:1.35;color:inherit}" +
      ".am-row .am-p{display:flex;flex-direction:column;align-items:flex-end;line-height:1.3;font-size:.88rem;font-weight:800;white-space:nowrap;color:inherit}.am-row .am-p s{opacity:.6;font-weight:600;font-size:.78rem;color:inherit}" +
      ".am-row .am-x{cursor:pointer;border:0;background:transparent;font-size:1.3rem;line-height:1;padding:.2rem .45rem;color:#ef4444}" +
      ".am-sum{margin:.55rem 0 0;border-top:1px dashed rgba(127,127,127,.55);padding-top:.5rem;display:grid;gap:.3rem;font-size:.9rem;color:inherit}.am-sum>div{display:flex;justify-content:space-between;gap:.6rem;align-items:center}" +
      ".am-sum .am-d{background:#16a34a;color:#fff;font-weight:800;border-radius:9px;padding:.35rem .6rem;flex-wrap:wrap}.am-sum .am-d span{color:#fff}.am-sum .am-d span:last-child{white-space:nowrap}.am-sum .am-n{font-weight:900;font-size:1rem}" +
      "#am-cartbox,#am-cartbox .am-ttl{color:#111}" +   /* درج السلة خلفيته #fff دائماً (style.css) ونصّه الموروث فاتح في القوالب الداكنة */
      ".am-inl .am-sheet{max-height:none;border-radius:14px;border:1px solid #d1d5db;margin-top:.7rem;max-width:none}.am-inl .am-grid{overflow:visible}" +
      ".am-ov{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}" +
      ".am-sheet{background:#fff;color:#111;width:100%;max-width:640px;max-height:92vh;border-radius:18px 18px 0 0;display:flex;flex-direction:column;overflow:hidden;direction:rtl}.am-sheet *{box-sizing:border-box}" +
      "@media(min-width:700px){.am-ov{align-items:center}.am-sheet{border-radius:18px;max-height:86vh}}" +
      ".am-top{display:flex;gap:.6rem;align-items:flex-start;padding:.9rem 1rem .6rem;border-bottom:1px solid #eee}.am-top h3{margin:0;font-size:1.05rem;color:#111}.am-top p{margin:.2rem 0 0;font-size:.85rem;color:#15803d;font-weight:700}" +
      ".am-top .am-c{margin-inline-start:auto;cursor:pointer;border:0;background:#f1f1f1;color:#111;border-radius:50%;width:36px;height:36px;font-size:1.2rem;line-height:1;flex:none}" +
      ".am-grid{overflow:auto;padding:.8rem;display:grid;grid-template-columns:repeat(2,1fr);gap:.6rem;-webkit-overflow-scrolling:touch}@media(min-width:560px){.am-grid{grid-template-columns:repeat(3,1fr)}}" +
      ".am-card{position:relative;cursor:pointer;border:2px solid #e5e7eb;border-radius:12px;background:#fff;padding:.4rem;text-align:center;font:inherit;color:#111;display:flex;flex-direction:column;gap:.3rem}" +
      ".am-card.on{border-color:#16a34a;background:#ecfdf3}.am-card img{width:100%;aspect-ratio:1/1;object-fit:contain;border-radius:8px;background:#f5f5f5}" +
      ".am-card .am-t{font-size:.82rem;font-weight:700;line-height:1.35;min-height:2.7em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#111}" +
      ".am-card .am-p{font-size:.92rem;font-weight:900;color:#15803d}.am-card .am-p s{color:#6b7280;font-weight:600;font-size:.78rem;margin-inline-start:.3rem}" +
      ".am-card .am-k{position:absolute;top:.5rem;inset-inline-start:.5rem;width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid #cbd5e1;display:flex;align-items:center;justify-content:center;font-size:.95rem;color:#fff}" +
      ".am-card.on .am-k{background:#16a34a;border-color:#16a34a}.am-empty{grid-column:1/-1;text-align:center;padding:2rem 0;color:#666}" +
      ".am-foot{display:flex;gap:.6rem;padding:.7rem 1rem;border-top:1px solid #eee;background:#fafafa}.am-foot .am-ok{flex:1;cursor:pointer;border:0;border-radius:12px;padding:.8rem;font:inherit;font-weight:900;background:#16a34a;color:#fff}" +
      ".am-foot .am-ok[disabled]{opacity:.55;cursor:default}.am-foot .am-no{cursor:pointer;border:1px solid #d1d5db;border-radius:12px;padding:.8rem 1rem;font:inherit;font-weight:700;background:#fff;color:#111}";
    document.head.appendChild(st);
  }

  /** نافذة الاختيار. o = {exclude:[slug], selected:[slug], onDone(slugs[]), onClose(), host?}
      host: عنصر يُدرج الاختيار داخله «في الصفحة» بدل نافذة منبثقة (التضمين في صفحات الهبوط: إطار طويل قد تقع فيه النافذة خارج مجال نظر الزبون، وقاعدة التضمين تُخفي كل ما في body عدا غلاف النموذج) */
  function openPicker(o) {
    if (document.getElementById("am-ov")) return false;
    css();
    var list = eligible(o.exclude), chosen = {}, prev = document.activeElement, i;
    (o.selected || []).forEach(function (s) { chosen[s] = 1; });
    var inl = !!o.host, ov = document.createElement("div"); ov.id = "am-ov"; ov.className = inl ? "am-inl" : "am-ov";
    ov.innerHTML = '<div class="am-sheet" role="dialog" aria-modal="true" aria-labelledby="am-ttl">' +
      '<div class="am-top"><div><h3 id="am-ttl">اختر منتجات إضافية</h3><p>تخفيض ' + esc(lbl()) + ' عن كل منتج إضافي</p></div><button type="button" class="am-c" aria-label="إغلاق">×</button></div>' +
      '<div class="am-grid">' + (list.length ? list.map(function (p) {
        var pr = Number(p.price) || 0, net = Math.max(0, pr - offOf(pr)), im = img(p);
        return '<button type="button" class="am-card' + (chosen[p.slug] ? " on" : "") + '" data-s="' + esc(p.slug) + '" aria-pressed="' + (chosen[p.slug] ? "true" : "false") + '">' +
          '<span class="am-k">' + (chosen[p.slug] ? "✓" : "") + '</span>' + (im ? '<img src="' + esc(im) + '" alt="" loading="lazy">' : "") +
          '<span class="am-t">' + esc(p.title) + '</span><span class="am-p">' + esc(fmtP(net)) + '<s>' + esc(fmtP(pr)) + '</s></span></button>';
      }).join("") : '<div class="am-empty">لا توجد منتجات أخرى متاحة حالياً</div>') + '</div>' +
      '<div class="am-foot"><button type="button" class="am-ok"></button><button type="button" class="am-no">إلغاء</button></div></div>';
    (inl ? o.host : document.body).appendChild(ov);
    var prevOv = document.body.style.overflow; if (!inl) document.body.style.overflow = "hidden";
    var okBtn = ov.querySelector(".am-ok");
    function count() { return Object.keys(chosen).length; }
    function sync() {
      var n = count(); okBtn.disabled = !list.length;
      okBtn.textContent = n ? "تأكيد (" + n + ")" : "تأكيد بلا إضافات";
      okBtn.disabled = !list.length && !(o.selected || []).length;
    }
    function close() {
      if (!inl) document.body.style.overflow = prevOv; document.removeEventListener("keydown", onKey, true);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      try { if (o.onClose) o.onClose(); } catch (e0) {}
      try { if (prev && prev.focus) prev.focus({ preventScroll: true }); } catch (e) {}
    }
    function onKey(e) { if (String(e.key || "") === "Escape") { e.stopPropagation(); close(); } }
    document.addEventListener("keydown", onKey, true);
    ov.addEventListener("click", function (e) {
      var t = e.target;
      if (t === ov) return close();
      var card = t.closest && t.closest(".am-card");
      if (card) {
        var s = card.getAttribute("data-s"), on = !chosen[s];
        if (on) chosen[s] = 1; else delete chosen[s];
        card.classList.toggle("on", on); card.setAttribute("aria-pressed", on ? "true" : "false"); card.querySelector(".am-k").textContent = on ? "✓" : "";
        return sync();
      }
      if (t.closest && t.closest(".am-c, .am-no")) return close();
      if (t.closest && t.closest(".am-ok")) {
        // الترتيب = ترتيب النقر (المنتج الأول يبقى بسعره الكامل)؛ ما اختير سابقاً يحتفظ بمكانه
        var order = (o.selected || []).filter(function (s) { return chosen[s]; });
        Object.keys(chosen).forEach(function (s) { if (order.indexOf(s) < 0) order.push(s); });
        close(); try { o.onDone(order); } catch (e2) {}
      }
    });
    sync(); var started = true;
    try { (ov.querySelector(".am-card") || okBtn).focus({ preventScroll: true }); if (inl) ov.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e3) {}
    return started;
  }

  /* ── نموذج المنتج ── host: العنصر الذي يُدرج الشريط قبله. getCtx(): {slug, qty, total} للمنتج الأساسي (total = سعر عرضه كاملاً).
     onChange(): يُستدعى بعد أي تغيير من الزبون. current(): {items:[{slug,title,img,price,net,discount}], discount, net, count} ── */
  function mountForm(host, getCtx, onChange) {
    if (!host || !host.parentNode) return null;
    css();
    var box = document.createElement("div"); box.className = "am-box"; box.hidden = true; host.parentNode.insertBefore(box, host);
    var sel = [], picking = false, embedded = /[?&]embed=1/.test(location.search) || !!document.getElementById("pb-embed-wrap");
    function pObj(s) { return prods().filter(function (p) { return p.slug === s; })[0]; }
    function current() {
      var c = getCtx(), items = [], lines = [], qty = Math.max(1, Number(c.qty) || 1);
      if (Number(c.total) > 0) lines.push({ slug: c.slug, qty: qty, price: Number(c.total) / qty });   // منتج مجمّع لم تُختر كميته بعد = بلا منتج أساسي فلا يُحتسب خصم
      sel.forEach(function (s) { var p = pObj(s); if (!p) return; items.push({ slug: s, title: p.title, img: img(p), price: Number(p.price) || 0, net: Number(p.price) || 0, discount: 0 }); lines.push({ slug: s, qty: 1, price: Number(p.price) || 0 }); });
      var r = calc(lines), net = 0;
      items.forEach(function (it) { it.discount = r.per[it.slug] || 0; it.net = Math.max(0, it.price - it.discount); net += it.net; });
      return { items: items, discount: r.discount, net: net, count: items.length, main: Number(c.total) || 0 };
    }
    function render() {
      if (picking) return;                                   // الاختيار مفتوح داخل الصندوق: لا تُعِد رسمه أثناء ذلك
      var rl = rule();
      if (!rl) { box.hidden = true; return; }
      var cur = current();
      box.classList.toggle("on", cur.count > 0);
      var h = '<div class="am-head"><span class="am-ttl">أضف منتجاً آخر واستفد من تخفيض ' + esc(lbl()) + ' عن كل منتج إضافي</span><button type="button" class="am-btn">' + (cur.count ? "تعديل الاختيار" : "＋ اختر المنتجات") + '</button></div>';
      if (cur.count) {
        h += '<div class="am-rows">' + cur.items.map(function (it) {
          return '<div class="am-row">' + (it.img ? '<img src="' + esc(it.img) + '" alt="">' : "") + '<span class="am-t">' + esc(it.title) + '</span>' +
            '<span class="am-p">' + esc(fmtP(it.net)) + (it.discount ? '<s>' + esc(fmtP(it.price)) + '</s>' : "") + '</span><button type="button" class="am-x" data-r="' + esc(it.slug) + '" aria-label="إزالة">×</button></div>';
        }).join("") + '</div><div class="am-sum"><div><span>المنتج الأساسي</span><span>' + esc(fmtP(cur.main)) + '</span></div>' +
          '<div><span>المنتجات الإضافية (' + cur.count + ')</span><span>' + esc(fmtP(cur.items.reduce(function (s, it) { return s + it.price; }, 0))) + '</span></div>' +
          (cur.discount > 0 ? '<div class="am-d"><span>مجموع التخفيض (' + cur.count + ' × ' + esc(lbl()) + ')</span><span>− ' + esc(fmtP(cur.discount)) + '</span></div>' : "") +
          '<div class="am-n"><span>مجموع المنتجات</span><span>' + esc(fmtP(cur.main + cur.net)) + '</span></div></div>';
      }
      box.innerHTML = h; box.hidden = false;
    }
    box.addEventListener("click", function (e) {
      var t = e.target, x = t.closest && t.closest(".am-x");
      if (x) { sel = sel.filter(function (s) { return s !== x.getAttribute("data-r"); }); render(); return onChange && onChange(); }
      if (t.closest && t.closest(".am-btn")) {
        var c = getCtx();
        if (openPicker({ exclude: [c.slug], selected: sel.slice(), host: embedded ? box : null, onClose: function () { picking = false; }, onDone: function (list) { sel = list; render(); if (onChange) onChange(); } }) !== false) picking = true;
      }
    });
    var h = { refresh: render, current: current, reset: function () { sel = []; render(); } };
    mounted.push(h); render(); return h;
  }

  /* ── السلة: شريط قبل مجموع السلة؛ الاختيار يضيف المنتجات إلى السلة كبنود عادية ── */
  function cartSync(host) {
    if (typeof Cart === "undefined" || !host || !host.parentNode) return;
    css();
    var box = document.getElementById("am-cartbox"), items = Cart.all().filter(function (i) { return !i.up; });
    if (!rule() || !items.length) { if (box) box.hidden = true; return; }
    if (!box) { box = document.createElement("div"); box.id = "am-cartbox"; box.className = "am-box"; host.parentNode.insertBefore(box, host);
      box.addEventListener("click", function (e) {
        if (!(e.target.closest && e.target.closest(".am-btn"))) return;
        var cur = Cart.all().filter(function (i) { return !i.up; });
        openPicker({ exclude: cur.map(function (i) { return i.slug; }), selected: [], onDone: function (list) {
          if (!list.length) return;
          var all = Cart.all();
          list.forEach(function (s) { var p = prods().filter(function (x) { return x.slug === s; })[0]; if (p) all.push({ slug: s, qty: 1, price: Number(p.price) || 0 }); });
          Cart.save(all);
          try { toast("تمت إضافة " + list.length + " منتج إلى السلة ✓"); } catch (e2) {}
        } });
      }); }
    var lines = items.map(function (i) { return { slug: i.slug, qty: i.qty, price: i.price }; }), r = calc(lines);
    box.classList.toggle("on", r.discount > 0);
    box.innerHTML = '<div class="am-head"><span class="am-ttl">أضف منتجاً آخر واستفد من تخفيض ' + esc(lbl()) + ' عن كل منتج إضافي</span><button type="button" class="am-btn">＋ اختر المنتجات</button></div>' +
      (r.discount > 0 ? '<div class="am-sum"><div class="am-d"><span>تخفيضك الحالي</span><span>− ' + esc(fmtP(r.discount)) + '</span></div></div>' : "");
    box.hidden = false;
  }

  document.addEventListener("autodisc:ready", function () { mounted.forEach(function (m) { try { m.refresh(); } catch (e) {} }); try { if (typeof Cart !== "undefined") Cart.render(); } catch (e2) {} });

  root.AddMore = { rule: rule, amount: amount, calc: calc, eligible: eligible, openPicker: openPicker, mountForm: mountForm, cartSync: cartSync };
  try { document.dispatchEvent(new Event("addmore:ready")); } catch (e) {}
})(window);
