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
  /* نفس منطق «إحصائيات اليوم» في الرئيسية بالضبط (admin-home.js: todayStats): من سجلّ الإرسال لكل يوم، طلب واحد لكل معرّف، التوصيل = تعريفة الشركة وإلا رسم الطلب، ولا استثناء بحسب الحالة؛ فيتطابق رقم اليوم هنا مع الرئيسية دائماً. الطلبات المسجَّلة لدى شركة قبل بدء السجلّ تُنسب لتاريخ إنشائها (أيام أقدم من أول إدخال في السجلّ فقط). */
  function compute() {
    const a = A(); if (!a || !a.orders) return null; let reg = {}; try { reg = (typeof AdminYd !== "undefined" && AdminYd.sentLog) ? (AdminYd.sentLog() || {}) : (JSON.parse(localStorage.getItem("alyssum_yd_sent") || "{}") || {}); } catch (e) { reg = {}; }
    const days = {}, costs = (a.fin && a.fin.costs) || {}, seen = new Set(), byId = new Map(); let noCost = 0, minAt = Infinity;
    const day = k => days[k] || (days[k] = { k, n: 0, total: 0, del: 0, cost: 0, est: 0, by: {} });
    const add = (o, co, at) => {
      const g = day(ymd(at)); let fee = 0; try { fee = a.carrierFee ? (a.carrierFee(co, o) || 0) : 0; } catch (e) { } if (!fee) { fee = Number(o.fee) || 0; g.est++; }
      let c = 0; try { (a.orderLines(o) || []).forEach(l => { const cc = l && l.p ? costs[l.p.slug] : null; if (cc == null) noCost++; else c += (Number(cc) || 0) * (Number(l.qty) || 0); }); } catch (e) { }
      const t = Number(o.total) || 0; g.n++; g.total += t; g.del += fee; g.cost += c; const bc = g.by[co || ""] || (g.by[co || ""] = { n: 0, total: 0, del: 0 }); bc.n++; bc.total += t; bc.del += fee;
    };
    Object.keys(reg).forEach(tr => { const x = reg[tr]; if (!x || !x.at || x.id == null) return; const k = String(x.id); if (seen.has(k)) return; seen.add(k); if (x.at < minAt) minAt = x.at;
      const o = (a.orders || []).find(q => String(q.id) === k); if (o) add(o, x.co, Number(x.at)); });
    (a.orders || []).forEach(o => { if (!o || seen.has(String(o.id))) return; const t = a.trackingOf ? a.trackingOf(o) : null; if (!t) return; const at = Date.parse(o.date) || 0; if (!at || (isFinite(minAt) && at >= new Date(minAt).setHours(0, 0, 0, 0))) return; add(o, t.company, at); });
    const rows = Object.values(days).sort((x, y) => y.k.localeCompare(x.k)).slice(0, 45); rows.forEach(r => { r.net = r.total - r.del; r.profit = r.net - r.cost; });
    const tot = rows.reduce((t, r) => ({ n: t.n + r.n, total: t.total + r.total, del: t.del + r.del, net: t.net + r.net, profit: t.profit + r.profit }), { n: 0, total: 0, del: 0, net: 0, profit: 0 });
    return { rows, tot, noCost };
  }
  function css() {
    if ($("sdy-css")) return; const st = document.createElement("style"); st.id = "sdy-css";
    st.textContent = "#ship-daily h3{margin:0 0 .2rem}#ship-daily .sdy-w{overflow:auto;margin-top:.6rem}#ship-daily table{width:100%;border-collapse:collapse;min-width:600px}#ship-daily th,#ship-daily td{padding:.5rem .6rem;text-align:center;border-bottom:1px solid rgba(128,140,150,.28);white-space:nowrap}#ship-daily th{font-weight:800;font-size:.85rem}#ship-daily td:first-child,#ship-daily th:first-child{text-align:start}#ship-daily tr.sdy-t td{font-weight:900;background:rgba(163,230,53,.16)}#ship-daily .sdy-neg{color:#dc2626;font-weight:800}#ship-daily .sdy-pos{color:#15803d;font-weight:800}";
    document.head.appendChild(st);
  }
  function draw() {
    const host = $("ship-daily"); if (!host) return; const R = compute(); if (!R) return; css();
    const row = r => '<tr><td>' + esc(fmtDay(r.k)) + '</td><td>' + r.n + '</td><td dir="ltr">' + num(r.total) + " " + cur() + '</td><td dir="ltr">' + num(r.del) + " " + cur() + '</td><td dir="ltr">' + num(r.net) + " " + cur() + '</td><td dir="ltr" class="' + (r.profit < 0 ? "sdy-neg" : "sdy-pos") + '">' + num(r.profit) + " " + cur() + '</td></tr>';
    const html = '<h3>إحصائيات الإرسال اليومية</h3><div class="hint">لكل يوم: الطلبات المرسَلة إلى شركات التوصيل، والسعر الإجمالي، وسعر التوصيل، والصافي (الإجمالي − التوصيل، كما في الرئيسية)، والربح (الصافي − تكلفة المنتجات). أرقام اليوم هي نفسها في «إحصائيات اليوم» بالرئيسية.</div>' +
      (R.rows.length ? '<div class="sdy-w"><table><thead><tr><th>التاريخ</th><th>الطلبات المرسَلة</th><th>السعر الإجمالي</th><th>سعر التوصيل</th><th>الصافي</th><th>الربح</th></tr></thead><tbody>' +
        '<tr class="sdy-t"><td>المجموع</td><td>' + R.tot.n + '</td><td dir="ltr">' + num(R.tot.total) + " " + cur() + '</td><td dir="ltr">' + num(R.tot.del) + " " + cur() + '</td><td dir="ltr">' + num(R.tot.net) + " " + cur() + '</td><td dir="ltr">' + num(R.tot.profit) + " " + cur() + '</td></tr>' + R.rows.map(row).join("") + '</tbody></table></div>' : '<div class="hint" style="margin-top:.6rem">لا طلبات مرسَلة بعد.</div>') +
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
  const dayKey = ms => ymd(ms == null ? Date.now() : ms);
  /* صفّ اليوم نفسه للرئيسية: مصدر واحد فلا يتناقض رقم الرئيسية مع جدول «الطلبات المسجلة» */
  function today() { const R = compute(); if (!R) return null; const r = R.rows.find(x => x.k === dayKey()); return r || { k: dayKey(), n: 0, total: 0, del: 0, net: 0, profit: 0, cost: 0, est: 0, by: {} }; }
  return { compute, refresh, draw, today };
})();
