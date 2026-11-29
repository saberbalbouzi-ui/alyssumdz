/* حدّ أدنى لحجم الخط في اللوحة: نصوص كثيرة (عناوين الجداول، الملاحظات، الأوسمة، تسميات الإعدادات) كانت 9–11px فيصعب قراءتها على الهاتف. بعد كل رسم نرفع أي نص مرئي أصغر من 12.5px (12px على الحاسوب) إلى هذا الحد؛ لا نمسّ الأكبر ولا نصوص الرسوم (svg) ولا ما عليه data-noread. لا شيء خاص بمتجر. */
(function () {
  const MIN = () => (window.innerWidth < 900 ? 12.5 : 12); let tm = 0, busy = false;
  function pass() {
    if (busy) return; busy = true;
    try {
      const root = document.getElementById("app"); if (!root || root.classList.contains("hidden")) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), seen = new Set(), min = MIN(); let n, k = 0;
      while ((n = w.nextNode()) && k < 6000) {
        const t = n.nodeValue; if (!t || t.trim().length < 1) continue; const e = n.parentElement; if (!e || seen.has(e)) continue; seen.add(e); k++;
        if (e.__rd === min || /^(SCRIPT|STYLE|OPTION|TEXTAREA)$/.test(e.tagName) || e.closest("svg,[data-noread]")) continue;
        if (!e.getClientRects().length) continue;
        const fs = parseFloat(getComputedStyle(e).fontSize); if (fs > 0 && fs < min - 0.05) { e.style.setProperty("font-size", min + "px", "important"); } e.__rd = min;
      }
    } catch (er) { } finally { busy = false; }
  }
  const later = () => { if (!tm) tm = setTimeout(() => { tm = 0; pass(); }, 300); };      /* مرة كل 300ms كحدّ أقصى (لا إعادة ضبط مع كل تغيير فلا يتجوّع المؤقّت) */
  function init() { try { new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: false }); } catch (e) { } window.addEventListener("resize", later); later(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.AdminReadable = { pass };
})();
