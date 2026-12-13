/* دبوس الموقع (اختياري) في معاينة نموذج الطلب على صفحة المنصة.
   في المتجر الحقيقي: خريطة OpenStreetMap عبر Leaflet تُحمَّل بنقرة الزبون فقط، ويُحفظ الموقع مع الطلب. أما هنا فالمعاينة معزولة بلا شبكة،
   فالخريطة مرسومة داخل الصفحة نفسها: اضغط لوضع الدبوس أو اسحبه أو حرّكه بالأسهم. لا يُرسَل أي موقع ولا يُطلب إذن GPS. */
(function () {
  "use strict";
  var FR = document.documentElement.getAttribute("data-demo-lang") === "fr";
  var T = FR ? {
    open: "📍 Indiquez votre position sur la carte (facultatif — facilite la livraison)",
    me: "📡 Ma position", rm: "Retirer", map: "Carte de la commande : touchez pour placer l’épingle",
    ask: "Touchez la carte pour placer l’épingle", ok: "✓ Position enregistrée", gone: "Position retirée",
    tag: "Carte d’aperçu",
    hint: "Touchez la carte ou glissez l’épingle. Sur votre boutique, « Ma position » demande l’autorisation GPS du téléphone du client, puis place l’épingle (modifiable). Le client accepte de partager sa position avec la boutique et le livreur pour cette commande uniquement.",
    meDemo: "✓ Position d’exemple placée (aperçu : aucun GPS n’est demandé)"
  } : {
    open: "📍 حدّد موقعك على الخريطة (اختياري — يسهّل وصول الموزّع)",
    me: "📡 حدّد موقعي", rm: "إزالة", map: "خريطة الطلب: اضغط لوضع الدبوس",
    ask: "اضغط على الخريطة لوضع الدبوس", ok: "✓ تم تحديد الموقع", gone: "أُزيل الموقع",
    tag: "خريطة معاينة",
    hint: "اضغط على الخريطة أو اسحب الدبوس. في متجرك الحقيقي يطلب زر «حدّد موقعي» إذن الموقع من هاتف الزبون ثم يضع الدبوس تلقائياً ويمكنه تعديله. بتحديد موقعك توافق على مشاركته مع المتجر وشركة التوصيل لهذا الطلب فقط.",
    meDemo: "✓ وُضع موقع تجريبي (معاينة: لا يُطلب GPS)"
  };
  var W = 300, H = 200, S = { x: null, y: null };

  var MAP = '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" style="display:block">' +
    '<rect width="300" height="200" fill="#ece8de"/>' +
    '<path d="M0 150 C60 130 90 170 150 150 S250 120 300 140 L300 200 L0 200Z" fill="#b8d6ee"/>' +
    '<rect x="18" y="16" width="70" height="46" rx="8" fill="#cfe2c1"/><rect x="214" y="78" width="66" height="40" rx="8" fill="#cfe2c1"/>' +
    '<g fill="#dcd5c6"><rect x="104" y="22" width="40" height="30" rx="3"/><rect x="160" y="22" width="36" height="30" rx="3"/><rect x="104" y="68" width="40" height="34" rx="3"/>' +
    '<rect x="160" y="68" width="36" height="34" rx="3"/><rect x="18" y="76" width="58" height="34" rx="3"/><rect x="212" y="20" width="68" height="40" rx="3"/></g>' +
    '<g stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"><path d="M0 64 H300"/><path d="M96 0 V150"/><path d="M152 0 V150"/><path d="M204 0 V140"/><path d="M0 112 H300"/></g>' +
    '<g stroke="#f4cf72" stroke-width="3.5" stroke-linecap="round" fill="none"><path d="M0 64 H300"/><path d="M152 0 V140"/></g></svg>';
  var PIN = '<svg viewBox="0 0 32 42" width="30" height="40" aria-hidden="true" focusable="false"><path d="M16 1C8 1 2 7.2 2 15c0 10.4 14 26 14 26s14-15.6 14-26C30 7.2 24 1 16 1z" fill="#e2fe17" stroke="#1f2123" stroke-width="2.2"/><circle cx="16" cy="15" r="5.2" fill="#1f2123"/></svg>';

  function build(host) {
    var w = document.createElement("div"); w.className = "gp"; w.style.cssText = "margin:.6rem 0;color:var(--o-tc,inherit)";
    w.innerHTML = '<button type="button" class="gp-open" style="width:100%;padding:.7rem;border-radius:12px;font:inherit;font-weight:800;cursor:pointer;color:inherit;background:rgba(127,127,127,.12);border:1px dashed rgba(127,127,127,.5)"></button>' +
      '<div class="gp-box" hidden style="margin-top:.5rem"><div class="gp-map" tabindex="0" role="application" style="position:relative;height:240px;border-radius:12px;overflow:hidden;border:1px solid rgba(127,127,127,.4);touch-action:none;cursor:crosshair;background:#ece8de;color:#1f2123">' +
      MAP + '<span class="gp-pin" hidden style="position:absolute;width:30px;height:40px;margin:-40px 0 0 -15px;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))">' + PIN + '</span>' +
      '<span class="gp-tag" style="position:absolute;inset-inline-start:8px;inset-block-end:8px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.9);color:#1f2123;font-size:12.5px;line-height:1.5;font-weight:700"></span></div>' +
      '<div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.4rem;align-items:center"><button type="button" class="gp-me" style="padding:.45rem .8rem;border-radius:10px;font:inherit;font-weight:700;cursor:pointer;color:inherit"></button>' +
      '<button type="button" class="gp-rm" hidden style="padding:.45rem .8rem;border-radius:10px;font:inherit;cursor:pointer;color:inherit"></button><span class="gp-st" style="font-size:.88rem;font-weight:700"></span></div>' +
      '<div class="gp-hint" style="opacity:.92;margin-top:.4rem;line-height:1.7;font-size:.82rem;color:var(--o-tc,inherit)"></div></div>';
    host.appendChild(w);
    var q = function (s) { return w.querySelector(s); };
    var open = q(".gp-open"), box = q(".gp-box"), map = q(".gp-map"), pin = q(".gp-pin"), st = q(".gp-st"), me = q(".gp-me"), rm = q(".gp-rm");
    open.textContent = T.open; me.textContent = T.me; rm.textContent = T.rm; q(".gp-tag").textContent = T.tag; q(".gp-hint").textContent = T.hint; map.setAttribute("aria-label", T.map);
    function put(x, y, msg) {
      var r = map.getBoundingClientRect(); if (!r.width) return;
      S.x = Math.max(0, Math.min(1, x)); S.y = Math.max(0, Math.min(1, y));
      pin.hidden = false; pin.style.left = (S.x * 100) + "%"; pin.style.top = (S.y * 100) + "%";
      st.textContent = msg || T.ok; rm.hidden = false;
    }
    function at(e) { var r = map.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
    var drag = false;
    map.addEventListener("pointerdown", function (e) { drag = true; try { map.setPointerCapture(e.pointerId); } catch (x) { } var p = at(e); put(p[0], p[1]); e.preventDefault(); });
    map.addEventListener("pointermove", function (e) { if (!drag) return; var p = at(e); put(p[0], p[1]); });
    function end() { drag = false; }
    map.addEventListener("pointerup", end); map.addEventListener("pointercancel", end);
    map.addEventListener("keydown", function (e) {
      var k = String(e.key || ""), d = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, -.05], ArrowDown: [0, .05] }[k];
      if (k === "Enter" || k === " ") { put(S.x == null ? .5 : S.x, S.y == null ? .5 : S.y); e.preventDefault(); }
      else if (d) { put((S.x == null ? .5 : S.x) + d[0], (S.y == null ? .5 : S.y) + d[1]); e.preventDefault(); }
    });
    open.onclick = function () { box.hidden = false; open.hidden = true; st.textContent = T.ask; };
    me.onclick = function () { put(.52, .46, T.meDemo); };
    rm.onclick = function () { S.x = S.y = null; pin.hidden = true; st.textContent = T.gone; rm.hidden = true; };
  }
  function bind() {
    var el = document.getElementById("commune") || document.getElementById("ccommune"); if (!el || document.querySelector(".gp")) return;
    var host = el.closest(".field") || el.closest("label") || el.parentNode; host.parentNode.insertBefore(document.createElement("div"), host.nextSibling); build(host.nextSibling);
  }
  window.GeoPin = { link: function () { return ""; }, bind: bind, _s: S };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind); else bind();
  setTimeout(bind, 2500);
})();
