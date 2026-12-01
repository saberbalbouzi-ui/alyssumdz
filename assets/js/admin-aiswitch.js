/* مفتاح تفعيل/تعطيل أدوات الذكاء (Alyssum API) لحماية الرصيد أثناء التجريب: عند التعطيل يُمنع كل طلب إلى خدمة التوليد
   (نص/صورة/فيديو/مجسّم) فلا يُستهلك أي رصيد ولو ضغطت زراً بالخطأ؛ الأدوات المحلية المجانية (قص، تمويه، بازل، ماسك، كولاج…) تعمل كالمعتاد.
   مفعّل افتراضياً؛ يُحفظ على هذا الجهاز (alyssum_ai_master = "0" يعني معطّل). زر تبديل في الشريط العلوي بجانب عدّاد الرصيد (#ais-top) وبطاقة في نافذة «رصيد الأدوات» (أي عنصر [data-aisw-card])، ويُزامَن بين أجهزة المالك (s_ai_master)
   وشريط تنبيه ثابت أثناء التعطيل. يعترض window.fetch خارجياً (بعد ai-proxy.js). الاختبار: scripts/test-aiswitch.js */
const AiSwitch = (() => {
  const K = "alyssum_ai_master";
  const enabled = () => { try { return localStorage.getItem(K) !== "0"; } catch (e) { return true; } };
  const BLOCK = [/^https:\/\/generativelanguage\.googleapis\.com\//i, /^https:\/\/(queue\.fal\.run|fal\.run|rest\.alpha\.fal\.ai)\//i, /\/functions\/v1\/ai(-video)?([?\/]|$)/i];
  const blocked = u => !enabled() && BLOCK.some(r => r.test(String(u || "")));
  const MSG = "⛔ أدوات الذكاء معطّلة من الإعدادات — لم يُستهلك أي رصيد. فعّلها من نافذة الرصيد (اضغط عدّاد الرصيد في الشريط العلوي).";
  const orig = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try { const u = typeof input === "string" ? input : (input && input.url) || ""; if (blocked(u)) { const e = new Error(MSG); e.code = "OFF"; return Promise.reject(e); } } catch (e) { }
    return orig(input, init);
  };
  function bar() { const b = document.getElementById("ais-bar"); if (b) b.remove(); }      /* لا شريط تنبيه عائم: حالة التعطيل ظاهرة في زر الطاقة بالشريط العلوي */
  function cards() {
    document.querySelectorAll("[data-aisw-card]").forEach(h => {
      const o = enabled(), sig = o ? "1" : "0"; if (h.dataset.sig === sig && h.firstChild) return; h.dataset.sig = sig;
      h.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.7rem;padding:.6rem .8rem;border-radius:12px;border:1px solid ' + (o ? "rgba(127,127,127,.4)" : "#f59e0b") + ';margin:.5rem 0"><div style="flex:1 1 240px"><b>تفعيل أدوات الذكاء (تستهلك الرصيد)</b><div class="hint" style="margin:.2rem 0 0">عند التعطيل لا يُرسَل أي طلب لتوليد صورة أو فيديو أو نص أو مجسّم فلا يُخصم رصيد حتى لو ضغطت زراً بالخطأ أثناء التجريب. الأدوات المحلية المجانية تبقى تعمل.</div></div><label class="dlv-sw" title="تفعيل أدوات الذكاء"><input type="checkbox" data-aisw="toggle"' + (o ? " checked" : "") + '><i></i><span>' + (o ? "مفعّلة" : "معطّلة") + '</span></label></div>';
    });
  }
  const PWR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>';
  function top() {      /* لا زر طاقة في الشريط العلوي: المفتاح داخل نافذة الرصيد فقط؛ نُظهر الإيقاف بحلقة كهرمانية على عدّاد الرصيد */
    const old = document.getElementById("ais-top"); if (old) old.remove();
    const cr = document.getElementById("cr-top"); if (cr) { const o = enabled(); if (o) cr.removeAttribute("data-ai"); else cr.setAttribute("data-ai", "off"); cr.title = (cr.title || "").replace(/ — أدوات الذكاء معطّلة$/, "") + (o ? "" : " — أدوات الذكاء معطّلة"); }
  }
  function paint() { bar(); cards(); top(); }
  function set(v) { try { localStorage.setItem(K, v ? "1" : "0"); } catch (e) { } paint(); try { document.querySelectorAll("[data-aisw-card]").forEach(h => { delete h.dataset.sig; }); cards(); if (typeof toast === "function") toast(v ? "✅ فُعّلت أدوات الذكاء" : "⛔ عُطّلت أدوات الذكاء — لن يُستهلك رصيد"); } catch (e) { } }
  document.addEventListener("click", e => { const t = e.target.closest && e.target.closest("[data-aisw]"); if (t && t.dataset.aisw === "on") set(true); else if (t && t.dataset.aisw === "flip") set(!enabled()); });
  document.addEventListener("change", e => { const t = e.target; if (t && t.dataset && t.dataset.aisw === "toggle") set(!!t.checked); });
  let q = 0; const own = n => { const el = n && (n.nodeType === 1 ? n : n.parentElement); return !!(el && el.closest && el.closest("#ais-top,#ais-bar,[data-aisw-card]")); };
  const sched = ms => { if (ms && ms.length && ms.every(m => own(m.target) && [...m.addedNodes, ...m.removedNodes].every(own))) return; if (q) return; q = setTimeout(() => { q = 0; paint(); }, 200); };
  function init() { paint(); try { new MutationObserver(sched).observe(document.body, { childList: true, subtree: true }); } catch (e) { } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { enabled, set, blocked, paint, MSG };
})();
