/* SABYOR Verify — بطاقة التطبيق لصفحة SABYOR Apps (ودجت قابلة للتضمين، بلا اعتماد ولا أسرار).
 *
 * الاستعمال في صفحة Apps (المضيف يملك المصادقة ويمرّر دالة طلب):
 *   <link rel="stylesheet" href=".../apps-card.css"><script src=".../apps-card.js"></script>
 *   SabyorVerifyCard.mount(document.getElementById("slot"), {
 *     call: (method, path, body) => Promise<{status, json}>   // يمرّ عبر وكيل المنصة بمفتاح المستأجر؛ لا مفاتيح هنا
 *     open: (url) => void                                      // اختياري؛ الافتراضي window.open بتبويب جديد
 *     card: descriptor                                         // اختياري؛ من first_party في GET /v1/appstore/apps (وإلا تُجلب /v1/verify/app)
 *   })
 * الواجهة تعتمد على ثلاث نقاط فقط: GET /v1/verify/app ، POST /v1/verify/launch ، POST /v1/verify/checkout.
 * النصوص تُدرج بـtextContent فقط (لا innerHTML) فلا XSS. لا إيموجي.
 */
(function (root) {
  "use strict";
  var AR = { open: "افتح", opening: "جارٍ الفتح…", buy: "اشترِ هذه الباقة", buying: "جارٍ إنشاء الطلب…", active: "اشتراكك فعّال", inactive: "لا اشتراك فعّال", unavailable: "الخدمة غير مفعّلة بعد", dzd: "د.ج", days: "يوماً", ops: "عملية", unlimited: "بلا حد", ccp: "CCP", eccp: "إشعارات ECCP", until: "ينتهي", note: "التحقق الأساسي من تحويل BaridiMob لا يتطلب اشتراك إشعارات ECCP.", err: "تعذّر إتمام الطلب، حاول مجدداً.", pay: "أكمل الدفع", popup: "إن لم تُفتح النافذة اضغط هنا" };
  function el(tag, cls, text) { var e = root.document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fmtDate(s) { try { return new Date(s * 1000).toLocaleDateString("ar-DZ"); } catch (e) { return ""; } }
  function planLine(p) { var a = [p.days + " " + AR.days, p.ops_limit ? p.ops_limit + " " + AR.ops : AR.unlimited]; if (p.ccp) a.push(AR.ccp); if (p.sms_layer) a.push(AR.eccp); return a.join(" · "); }
  function safeUrl(u) { try { var x = new URL(u, root.location.href); return x.protocol === "https:" || (x.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(x.hostname)) ? x.href : null; } catch (e) { return null; } }

  function mount(host, opt) {
    opt = opt || {}; var call = opt.call, open = opt.open || function (u) { return root.open(u, "_blank", "noopener"); };
    if (typeof call !== "function") throw new Error("SabyorVerifyCard: call مطلوبة");
    var card = el("section", "svc"); card.setAttribute("dir", "rtl"); card.setAttribute("data-svc", "sabyor-verify"); host.textContent = ""; host.appendChild(card);
    var busy = false;
    function head(d) { var h = el("div", "svc-head"), ic = el("div", "svc-ic"); ic.setAttribute("aria-hidden", "true"); ic.textContent = "V"; var t = el("div", "svc-t"); t.appendChild(el("h3", "svc-name", d.name || "SABYOR Verify")); t.appendChild(el("p", "svc-desc", d.description || "")); h.appendChild(ic); h.appendChild(t); return h; }
    function msg(text, kind) { var m = card.querySelector(".svc-msg") || card.appendChild(el("p", "svc-msg")); m.className = "svc-msg" + (kind ? " " + kind : ""); m.setAttribute("role", "status"); m.textContent = text || ""; return m; }
    function render(d) {
      card.textContent = ""; card.appendChild(head(d));
      var st = el("div", "svc-st " + (d.entitled ? "ok" : "off")); st.textContent = !d.available ? AR.unavailable : d.entitled ? AR.active + (d.plan && d.plan.expires_at ? " — " + AR.until + " " + fmtDate(d.plan.expires_at) : "") : AR.inactive; card.appendChild(st);
      card.appendChild(el("p", "svc-note", AR.note));
      var act = el("div", "svc-act"), openBtn = el("button", "svc-btn primary", AR.open); openBtn.type = "button"; openBtn.disabled = !d.available; openBtn.setAttribute("data-svc-open", "1");
      openBtn.addEventListener("click", function () { launch(openBtn); }); act.appendChild(openBtn); card.appendChild(act);
      if (d.available && !d.entitled && d.plans && d.plans.length) {
        var ul = el("ul", "svc-plans"); d.plans.forEach(function (p) {
          var li = el("li", "svc-plan"), tx = el("div", "svc-pl"); tx.appendChild(el("strong", "", p.title)); tx.appendChild(el("span", "", planLine(p)));
          var pr = el("div", "svc-pr", p.price + " " + AR.dzd), b = el("button", "svc-btn", AR.buy); b.type = "button"; b.setAttribute("data-svc-buy", p.item_id); b.addEventListener("click", function () { buy(b, p.item_id); });
          li.appendChild(tx); li.appendChild(pr); li.appendChild(b); ul.appendChild(li);
        }); card.appendChild(ul);
      }
      card.appendChild(el("p", "svc-msg"));
    }
    function openUrl(url, label) {
      var u = safeUrl(url); if (!u) return msg(AR.err, "err"); var w = open(u);
      if (!w) { var m = msg("", "info"), a = el("a", "", label || AR.popup); a.href = u; a.target = "_blank"; a.rel = "noopener"; m.appendChild(a); }
    }
    async function launch(btn) {
      if (busy) return; busy = true; btn.disabled = true; btn.textContent = AR.opening;
      try { var r = await call("POST", "/v1/verify/launch", {}); if (r.status === 200 && r.json && r.json.launch_url) openUrl(r.json.launch_url); else msg(r.json && r.json.error && r.json.error.message || AR.err, "err"); }
      catch (e) { msg(AR.err, "err"); } finally { busy = false; btn.disabled = false; btn.textContent = AR.open; }
    }
    async function buy(btn, item) {
      if (busy) return; busy = true; btn.disabled = true; btn.textContent = AR.buying;
      try { var r = await call("POST", "/v1/verify/checkout", { item_id: item }); if ((r.status === 201 || r.status === 200) && r.json && r.json.pay_url) openUrl(r.json.pay_url, AR.pay); else msg(r.json && r.json.error && r.json.error.message || AR.err, "err"); }
      catch (e) { msg(AR.err, "err"); } finally { busy = false; btn.disabled = false; btn.textContent = AR.buy; }
    }
    async function load() { try { var d = opt.card; if (!d) { var r = await call("GET", "/v1/verify/app"); if (r.status !== 200) throw 0; d = r.json; } render(d); } catch (e) { card.textContent = ""; card.appendChild(head({ name: "SABYOR Verify" })); msg(AR.err, "err"); } }
    load(); return { reload: load, el: card };
  }
  root.SabyorVerifyCard = { mount: mount };
})(typeof window !== "undefined" ? window : globalThis);
