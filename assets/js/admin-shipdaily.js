/* «إحصائيات الإرسال اليومية» أسفل «الطلبات المسجلة»: لكل يوم (بالتاريخ) — عدد الطلبات المرسَلة، السعر الإجمالي (ما يدفعه الزبائن)، سعر التوصيل (تعريفة الشركة)، والربح.
   المصدر: سجلّ الإرسال المحفوظ عند كل إرسال (AdminYd.sentLog: التاريخ والشركة) وإلا تاريخ إنشاء الطلب المسجَّل لدى شركة. الربح = السعر الإجمالي − التوصيل − تكلفة المنتجات (من «المخزون والأرباح»؛ منتج بلا سعر شراء يُحسب بلا تكلفة ويُنبَّه إليه).
   مشترك لكل العملاء: لا شيء خاص بمتجر. */
window.AdminShipDaily = (() => {
  const $ = id => document.getElementById(id), A = () => (typeof Admin !== "undefined" ? Admin : null);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fr = () => { try { return typeof AdminI18n !== "undefined" && AdminI18n.lang === "fr"; } catch (e) { return false; } };
  const num = n => Math.round(Number(n) || 0).toLocaleString("fr-DZ"), cur = () => (fr() ? "DA" : (window.__STORE_CUR || "دج"));
  const ymd = ms => { const d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const fmtDay = k => { const [y, m, d] = k.split("-").map(Number); try { return new Date(y, m - 1, d).toLocaleDateString(fr() ? "fr-DZ" : "ar-DZ", { weekday: "short", day: "numeric", month: "long", year: "numeric" }); } catch (e) { return k; } };
  function compute() {
    const a = A(); if (!a || !a.orders) return null; let reg = {}; try { reg = (typeof AdminYd !== "undefined" && AdminYd.sentLog) ? (AdminYd.sentLog() || {}) : {}; } catch (e) { reg = {}; }
    const byId = new Map(); Object.keys(reg).forEach(tr => { const x = reg[tr]; if (x && x.id != null && x.at) { const k = String(x.id); if (!byId.has(k) || x.at < byId.get(k).at) byId.set(k, { at: Number(x.at), co: x.co }); } });
    const days = {}, costs = (a.fin && a.fin.costs) || {}; let noCost = 0;
    a.orders.forEach(o => {
      if (!o || /^(annulee)$/.test(String(o.status || ""))) return; const t = a.trackingOf ? a.trackingOf(o) : null; if (!t) return;
      const s = byId.get(String(o.id)), at = s ? s.at : (Date.parse(o.date) || 0); if (!at) return; const k = ymd(at), g = days[k] || (days[k] = { k, n: 0, total: 0, del: 0, cost: 0, est: 0 });
      let fee = 0; try { fee = a.carrierFee ? (a.carrierFee(t.company, o) || 0) : 0; } catch (e) { } if (!fee) { fee = Number(o.fee) || 0; g.est++; }
      let c = 0; try { (a.orderLines(o) || []).forEach(l => { const cc = l && l.p ? costs[l.p.slug] : null; if (cc == null) noCost++; else c += (Number(cc) || 0) * (Number(l.qty) || 0); }); } catch (e) { }
      g.n++; g.total += Number(o.total) || 0; g.del += fee; g.cost += c;
    });
    const rows = Object.values(days).sort((x, y) => y.k.localeCompare(x.k)).slice(0, 45); rows.forEach(r => { r.profit = r.total - r.del - r.cost; });
    const tot = rows.reduce((t, r) => ({ n: t.n + r.n, total: t.total + r.total, del: t.del + r.del, profit: t.profit + r.profit }), { n: 0, total: 0, del: 0, profit: 0 });
    return { rows, tot, noCost };
  }
  function css() {
    if ($("sdy-css")) return; const st = document.createElement("style"); st.id = "sdy-css";
    st.textContent = "#ship-daily h3{margin:0 0 .2rem}#ship-daily .sdy-w{overflow:auto;margin-top:.6rem}#ship-daily table{width:100%;border-collapse:collapse;min-width:520px}#ship-daily th,#ship-daily td{padding:.5rem .6rem;text-align:center;border-bottom:1px solid rgba(128,140,150,.28);white-space:nowrap}#ship-daily th{font-weight:800;font-size:.85rem}#ship-daily td:first-child,#ship-daily th:first-child{text-align:start}#ship-daily tr.sdy-t td{font-weight:900;background:rgba(163,230,53,.16)}#ship-daily .sdy-neg{color:#dc2626;font-weight:800}#ship-daily .sdy-pos{color:#15803d;font-weight:800}";
    document.head.appendChild(st);
  }
  function draw() {
    const host = $("ship-daily"); if (!host) return; const R = compute(); if (!R) return; css();
    const row = r => '<tr><td>' + esc(fmtDay(r.k)) + '</td><td>' + r.n + '</td><td dir="ltr">' + num(r.total) + " " + cur() + '</td><td dir="ltr">' + num(r.del) + " " + cur() + '</td><td dir="ltr" class="' + (r.profit < 0 ? "sdy-neg" : "sdy-pos") + '">' + num(r.profit) + " " + cur() + '</td></tr>';
    const html = '<h3>إحصائيات الإرسال اليومية</h3><div class="hint">لكل يوم: الطلبات المرسَلة إلى شركات التوصيل، والسعر الإجمالي، وسعر التوصيل، والربح (بعد التوصيل وتكلفة المنتجات).</div>' +
      (R.rows.length ? '<div class="sdy-w"><table><thead><tr><th>التاريخ</th><th>الطلبات المرسَلة</th><th>السعر الإجمالي</th><th>سعر التوصيل</th><th>الربح</th></tr></thead><tbody>' +
        '<tr class="sdy-t"><td>المجموع</td><td>' + R.tot.n + '</td><td dir="ltr">' + num(R.tot.total) + " " + cur() + '</td><td dir="ltr">' + num(R.tot.del) + " " + cur() + '</td><td dir="ltr">' + num(R.tot.profit) + " " + cur() + '</td></tr>' + R.rows.map(row).join("") + '</tbody></table></div>' : '<div class="hint" style="margin-top:.6rem">لا طلبات مرسَلة بعد.</div>') +
      (R.noCost ? '<div class="hint" style="margin:.5rem 0 0">⚠ بعض المنتجات بلا سعر شراء (في «المخزون والأرباح») فحُسب ربحها بلا تكلفة.</div>' : "");
    if (host._h !== html) { host._h = html; host.innerHTML = html; }
  }
  function ensure() {
    const t = $("tab-shipped"), old = $("ship-old") || ($("ship-table") && $("ship-table").closest(".card")); if (!t || !old) return null;
    let h = $("ship-daily"); if (!h) { h = document.createElement("div"); h.id = "ship-daily"; h.className = "card"; h.setAttribute("data-noco", ""); old.parentNode.insertBefore(h, old.nextSibling); } return h;
  }
  function refresh() { try { if (ensure()) draw(); } catch (e) { console.warn("shipdaily", e); } }
  function init() {
    let k = 0; const t = setInterval(() => { const a = A(); if (a && a.renderShipped && !a._sdyW) { a._sdyW = 1; const o = a.renderShipped; a.renderShipped = function () { const r = o.apply(this, arguments); setTimeout(refresh, 60); return r; }; clearInterval(t); } if (++k > 60) clearInterval(t); }, 700);
    document.addEventListener("alyssum:lang", () => setTimeout(() => { const h = $("ship-daily"); if (h) h._h = null; refresh(); }, 200));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { compute, refresh, draw };
})();
