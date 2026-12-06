/* مركز فحص جودة المنتجات — للقراءة فقط: لا يعدّل أي منتج؛ لا تُحتسب مشكلة إلا بعد التحقق منها فعلياً
   (الصور تُحمَّل فعلاً، وصفحة المنتج تُطلب فتُحتسب «معطّلة» عند 404/410 فقط، وأي خطأ شبكة = «غير متحقَّق» لا يُحتسب).
   عام لكل العملاء (shared-files.json): لا تضع هنا شيئاً خاصاً بمتجر بعينه. */
const AdminAudit = (() => {
  const $ = id => document.getElementById(id), A = () => typeof Admin !== "undefined" ? Admin : {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const FR = () => document.documentElement.lang === "fr";
  const T = s => { try { return FR() && typeof AdminI18n !== "undefined" ? AdminI18n.t(String(s)) : String(s); } catch (e) { return String(s); } };
  const toast = m => { try { if (typeof window.toast === "function") window.toast(m); else if (typeof Admin !== "undefined" && Admin.toast) Admin.toast(m); } catch (e) { } };
  const S = { products: [], damaged: [], grade: "all", type: "", band: "", q: "", sel: new Set(), busy: false, prog: "", at: 0, sig: "", limit: 40, linkOk: new Map() };
  const POINTS = { critical: 30, high: 18, medium: 10, low: 5 }, SEV = { critical: "حرجة", high: "عالية", medium: "متوسطة", low: "منخفضة" };
  /* قواعد الفحص المعلنة (هي نفسها التي تُحسب بها الدرجة وتُعرض للمستخدم) */
  const RULES = [
    ["cover", "critical", "cover", "لا يوجد غلاف للمنتج"], ["broken", "critical", "images", "صور مكسورة أو غير قابلة للتحميل"],
    ["link", "high", "link", "صفحة المنتج غير متاحة (رابط معطّل)"], ["bad-price", "high", "price", "السعر مفقود أو غير صالح"], ["zero-price", "high", "price", "السعر يساوي صفراً"],
    ["no-title", "high", "info", "عنوان المنتج مفقود"], ["duplicate-title", "high", "info", "عنوان المنتج مكرر"], ["out-stock", "high", "info", "المنتج نشط ومخزونه صفر"], ["slug", "high", "link", "الرابط يحتوي أحرفاً غير لاتينية أو مسافات"],
    ["few-images", "medium", "images", "أقل من 3 صور للمنتج"], ["short-desc", "medium", "desc", "الوصف قصير أو مفقود"], ["old-price", "medium", "price", "السعر القديم ليس أكبر من السعر الحالي"], ["category", "medium", "info", "المنتج بلا تصنيف"],
    ["tags", "low", "info", "المنتج بلا وسوم"], ["long-title", "low", "info", "العنوان طويل"], ["not-webp", "low", "images", "توجد صورة ليست بصيغة WebP"]
  ];
  const RMAP = Object.fromEntries(RULES.map(r => [r[0], { sev: r[1], type: r[2], msg: r[3] }]));
  const TYPES = [["images", "صور ناقصة", "image"], ["cover", "غلاف مفقود", "cover"], ["desc", "وصف ناقص", "file"], ["price", "سعر غير صالح", "tag"], ["link", "رابط معطّل", "link"], ["info", "معلومات غير مكتملة", "layers"]];
  const GR = { critical: "حرج", medium: "متوسط", healthy: "سليم" };
  const IC = { shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>', layers: '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', warn: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17v.5"/>', alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>', image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>', cover: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m4 18 5-5 4 4 3-3 4 4"/><path d="M4 4l16 16" />', file: '<path d="M6 3h8l5 5v13H6V3Z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>', tag: '<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.2"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', refresh: '<path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"/>', down: '<path d="M12 4v12m0 0-4-4m4 4 4-4"/><path d="M4 18v2h16v-2"/>', wrench: '<path d="M14.5 6.5a4 4 0 0 0 4.9 4.9L21 13l-8 8-3-3 8-8-1.5-1.5a4 4 0 0 0-2-2.5Z"/><path d="m4 20 5-5"/>', pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>' };
  const ico = (k, n) => '<svg width="' + (n || 18) + '" height="' + (n || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || "") + '</svg>';
  const norm = s => String(s || "").normalize("NFKC").toLowerCase().replace(/[\sـً-ْ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");
  const imageUrl = url => { const s = String(url || "").trim(); return !s || /^(javascript|vbscript):/i.test(s) ? "" : s; };
  function checkImage(src) {
    return new Promise(resolve => {
      const url = imageUrl(src); if (!url) return resolve(false);
      const img = new Image(); let done = false; const timer = setTimeout(() => finish(false), 12000);
      const finish = ok => { if (done) return; done = true; clearTimeout(timer); img.onload = img.onerror = null; resolve(ok); };
      img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0); img.onerror = () => finish(false); img.src = url; if (img.complete) finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    });
  }
  /* صفحة المنتج: true=موجودة، false=404/410 فقط، null=تعذّر التحقق (لا تُحتسب مشكلة) */
  async function checkLink(slug) {
    if (!slug || /[\s؀-ۿ]/.test(slug)) return null;
    const url = new URL("p/" + encodeURIComponent(slug) + "/", location.href).href;
    try {
      const ac = typeof AbortController !== "undefined" ? new AbortController() : null, tm = setTimeout(() => ac && ac.abort(), 9000);
      const r = await fetch(url, { method: "GET", cache: "no-store", signal: ac ? ac.signal : undefined }); clearTimeout(tm);
      if (r.status === 404 || r.status === 410) return false; if (r.ok) return true; return null;
    } catch (e) { return null; }
  }
  /* ترتيب المشكلات وحساب الدرجة والحالة (مشترك بين الفحص الكامل والتحديث التلقائي) */
  function finish(issues) {
    const order = { critical: 0, high: 1, medium: 2, low: 3 }; issues.sort((a, b) => order[a.severity] - order[b.severity]);
    const score = Math.max(0, 100 - issues.reduce((n, x) => n + x.points, 0)), crit = issues.some(i => i.severity === "critical");
    return { score, grade: crit || score < 50 ? "critical" : issues.some(i => i.severity !== "low") ? "medium" : "healthy" };
  }
  /* بصمة المنتج: تتغيّر بأي تعديل يخص الفحص، فلا يُعاد فحص إلا المنتجات التي تغيّرت */
  const hash = x => { let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return h.toString(36); };
  const psig = p => hash([p.slug, p.title, p.price, p.old, p.cover, (p.images || []).join(","), p.desc || p.description || "", p.cat, (p.tags || []).join(","), p.stock, p.active].join("~"));
  const CK = "alyssum_audit_cache_v1";
  function saveCache() { try { localStorage.setItem(CK, JSON.stringify({ at: S.at, products: S.products, linkOk: [...S.linkOk] })); } catch (e) { } }
  function loadCache() {
    try { const c = JSON.parse(localStorage.getItem(CK) || "null"); if (!c || !Array.isArray(c.products) || !c.products.length || !c.products[0].ps) return false; S.products = c.products; S.at = c.at || 0; S.linkOk = new Map(c.linkOk || []); S.sig = sigOf(); return true; } catch (e) { return false; }
  }
  const mk = (code, extra) => { const r = RMAP[code]; return { code, severity: r.sev, type: r.type, message: extra || r.msg, points: POINTS[r.sev] }; };
  async function inspect(p, titles, opt) {
    const issues = [], title = String(p.title || "").trim(), imgs = Array.isArray(p.images) ? p.images.filter(Boolean) : [], cover = p.cover || "", active = p.active !== false;
    if (!title) issues.push(mk("no-title"));
    if (!cover) issues.push(mk("cover"));
    const allImgs = [...new Set([cover, ...imgs].filter(Boolean))], broken = (await Promise.all(allImgs.map(checkImage))).filter(ok => !ok).length;
    if (broken) issues.push(mk("broken", broken + " صورة مكسورة أو غير قابلة للتحميل"));
    if (allImgs.length < 3) issues.push(mk("few-images"));
    const desc = String(p.desc || p.description || "").trim(); if (desc.length < 80) issues.push(mk("short-desc", desc ? "الوصف قصير (" + desc.length + "/80 حرفاً)" : "الوصف مفقود"));
    if (!p.cat) issues.push(mk("category"));
    if (!Array.isArray(p.tags) || !p.tags.some(x => String(x).trim())) issues.push(mk("tags"));
    const rawPrice = p.price, price = Number(rawPrice), old = p.old === "" || p.old == null ? null : Number(p.old);
    if (rawPrice === "" || rawPrice == null || !Number.isFinite(price) || price < 0) issues.push(mk("bad-price"));
    else if (price === 0) issues.push(mk("zero-price"));
    if (old != null && Number.isFinite(old) && Number.isFinite(price) && old <= price) issues.push(mk("old-price"));
    if (title.length > 70) issues.push(mk("long-title", "العنوان طويل (" + title.length + "/70 حرفاً)"));
    if (title && titles.get(norm(title)) > 1) issues.push(mk("duplicate-title"));
    if (active && p.stock != null && p.stock !== "" && Number(p.stock) === 0) issues.push(mk("out-stock"));
    if (allImgs.some(src => !/\.webp(?:[?#]|$)/i.test(String(src)))) issues.push(mk("not-webp"));
    const slug = String(p.slug || ""); if (!slug || /[\s؀-ۿ]/i.test(slug)) issues.push(mk("slug"));
    let link = null; if (active && slug && opt.links) { link = await checkLink(slug); S.linkOk.set(slug, link); if (link === false) issues.push(mk("link")); } else if (S.linkOk.has(slug)) { link = S.linkOk.get(slug); if (link === false && active) issues.push(mk("link")); }
    const f = finish(issues);
    return { slug, title: title || slug, thumb: cover || imgs[0] || "", active, score: f.score, grade: f.grade, issues, link, nt: norm(title), ps: psig(p) };
  }
  const sigOf = () => (A().products || []).map(p => [p.slug, p.title, p.price, p.old, p.cover, (p.images || []).length, String(p.desc || p.description || "").length, p.cat, (p.tags || []).length, p.stock, p.active].join("~")).join("|");
  const avg = () => S.products.length ? Math.round(S.products.reduce((n, p) => n + p.score, 0) / S.products.length) : 0;
  const cnt = g => S.products.filter(p => g === "all" ? true : g === "need" ? p.grade !== "healthy" : p.grade === g).length;
  const rank = { critical: 0, medium: 1, healthy: 2 };
  const matchType = (p, t) => !t || p.issues.some(i => i.type === t);
  const inBand = (p, b) => !b || (b === "90" ? p.score >= 90 : b === "70" ? p.score >= 70 && p.score < 90 : b === "50" ? p.score >= 50 && p.score < 70 : p.score < 50);
  function shown() {
    const q = norm(S.q);
    return S.products.filter(p => (S.grade === "all" || (S.grade === "need" ? p.grade !== "healthy" : p.grade === S.grade)) && matchType(p, S.type) && inBand(p, S.band) && (!q || norm(p.title + " " + p.slug).includes(q)))
      .sort((a, b) => rank[a.grade] - rank[b.grade] || a.score - b.score || b.issues.length - a.issues.length || a.title.localeCompare(b.title));
  }
  const fmtDate = ts => new Date(ts).toLocaleString(FR() ? "fr-FR" : "ar-DZ", { dateStyle: "medium", timeStyle: "short" });
  const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const download = (name, blob) => { const a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1500); };
  function exportCsv(rows) {
    const data = [["slug", "title", "score", "grade", "severity", "issue", "page_link"], ...rows.flatMap(p => p.issues.length ? p.issues.map(i => [p.slug, p.title, p.score, T(GR[p.grade]), T(SEV[i.severity]), T(i.message), p.link === true ? "ok" : p.link === false ? "404" : ""]) : [[p.slug, p.title, p.score, T(GR[p.grade]), "", T("لا توجد مشكلة"), p.link === true ? "ok" : ""]])];
    download("product-audit.csv", new Blob(["﻿" + data.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  }
  function reportHtml() {
    const rows = S.products.filter(p => p.issues.length).sort((a, b) => rank[a.grade] - rank[b.grade] || a.score - b.score), dir = FR() ? "ltr" : "rtl", lang = FR() ? "fr" : "ar";
    const tcount = TYPES.map(t => [T(t[1]), S.products.filter(p => p.issues.some(i => i.type === t[0])).length]);
    const unverified = S.products.filter(p => p.active && p.link === null).length;
    return '<!doctype html><html lang="' + lang + '" dir="' + dir + '"><meta charset="utf-8"><title>' + esc(T("تقرير جودة المنتجات")) + '</title><style>body{font:15px/1.6 system-ui,Segoe UI,Tahoma,sans-serif;margin:24px;color:#111}h1{margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:10px 0}th,td{border:1px solid #cfd6e0;padding:7px 9px;text-align:start;vertical-align:top}th{background:#f1f5f9}.k{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.k div{border:1px solid #cfd6e0;border-radius:10px;padding:8px 14px}.c{color:#b42318;font-weight:700}.m{color:#b45309;font-weight:700}.h{color:#15803d;font-weight:700}small{color:#555}button{padding:8px 14px;margin:8px 0}@media print{button{display:none}}</style><body>' +
      '<button onclick="print()">' + esc(T("طباعة")) + '</button><h1>' + esc(T("تقرير جودة المنتجات")) + '</h1><small>' + esc(T("آخر فحص: " + fmtDate(S.at))) + ' — ' + esc(T("تقرير للقراءة فقط: لم يُعدَّل أي منتج.")) + '</small>' +
      '<div class="k"><div><b>' + avg() + '%</b><br>' + esc(T("جودة المتجر")) + '</div><div><b>' + S.products.length + '</b><br>' + esc(T("الكل")) + '</div><div class="h"><b>' + cnt("healthy") + '</b><br>' + esc(T("سليمة")) + '</div><div class="m"><b>' + cnt("medium") + '</b><br>' + esc(T("متوسطة")) + '</div><div class="c"><b>' + cnt("critical") + '</b><br>' + esc(T("حرجة")) + '</div></div>' +
      '<h3>' + esc(T("المشكلات المكتشفة")) + '</h3><table><tbody>' + tcount.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + x[1] + '</td></tr>').join("") + '</tbody></table>' +
      (unverified ? '<p><small>' + esc(T("تعذّر التحقق من رابط صفحة بعض المنتجات ولم تُحتسب مشكلة عليها: " + unverified)) + '</small></p>' : "") +
      '<h3>' + esc(T("المنتجات التي تحتاج إلى تدخل")) + '</h3><table><thead><tr><th>' + esc(T("المنتج")) + '</th><th>' + esc(T("درجة الجودة")) + '</th><th>' + esc(T("الحالة")) + '</th><th>' + esc(T("المشكلات المكتشفة")) + '</th></tr></thead><tbody>' +
      (rows.map(p => '<tr><td><b>' + esc(p.title) + '</b><br><small dir="ltr">' + esc(p.slug) + '</small></td><td>' + p.score + '/100</td><td class="' + (p.grade === "critical" ? "c" : p.grade === "medium" ? "m" : "h") + '">' + esc(T(GR[p.grade])) + '</td><td>' + p.issues.map(i => esc(T(i.message)) + ' <small>(' + esc(T(SEV[i.severity])) + ' −' + i.points + ')</small>').join("<br>") + '</td></tr>').join("") || '<tr><td colspan="4">' + esc(T("لا توجد مشكلات.")) + '</td></tr>') +
      '</tbody></table><h3>' + esc(T("كيف تُحسب الدرجة؟")) + '</h3><table><tbody>' + RULES.map(r => '<tr><td>' + esc(T(r[3])) + '</td><td>' + esc(T(SEV[r[1]])) + '</td><td>−' + POINTS[r[1]] + '</td></tr>').join("") + '</tbody></table></body></html>';
  }
  function openReport() {
    if (!S.products.length) return toast(T("شغّل الفحص أولاً"));
    const blob = new Blob([reportHtml()], { type: "text/html;charset=utf-8" }), url = URL.createObjectURL(blob), w = window.open(url, "_blank");
    if (!w) download("quality-report.html", blob); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function damagedReturns() {
    try {
      if (typeof AdminReturns === "undefined" || typeof AdminReturns.ensure !== "function") return [];
      await AdminReturns.ensure();
      return AdminReturns.items().filter(r => /تالف|تلف|damag/i.test(String(r.reason || ""))).flatMap(r => (r.items || []).map(item => {
        const p = (A().products || []).find(x => x.slug === item.slug);
        return { slug: String(item.slug || ""), title: p && p.title || item.slug || "منتج محذوف", variant: String(item.variantKey || ""), qty: Number(item.qty) || 0, orderId: String(r.orderId || ""), reason: String(r.reason || ""), date: r.date || r.createdAt || "", restock: item.restock !== false };
      }));
    } catch (_) { return []; }
  }
  function exportDamaged() {
    const rows = [["slug", "product", "variant", "orderId", "reason", "qty", "date"], ...S.damaged.map(x => [x.slug, x.title, x.variant, x.orderId, x.reason, x.qty, x.date])];
    download("damaged-returns.csv", new Blob(["﻿" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  }
  const CSS = `<style>
#aa{display:grid;gap:14px;max-width:100%}#aa *{box-sizing:border-box}
#aa{--c-crit:var(--g-rose,#ff5d82);--c-mid:var(--g-amber,#ffd45e);--c-ok:#4ade80;--c-ln:rgba(127,127,127,.28);--c-bg:rgba(127,127,127,.1)}
html.white #aa{--c-crit:#c0262d;--c-mid:#b45309;--c-ok:#15803d;--c-ln:#d5dbe4;--c-bg:#f3f5f8;color:#0b0f14}
#aa .aq-card{padding:14px;border:1px solid var(--c-ln);border-radius:20px;background:var(--c-bg)}
#aa .aq-hd{display:flex;align-items:center;gap:12px}#aa .aq-hd i{width:54px;height:54px;flex:none;border-radius:16px;display:grid;place-items:center;background:linear-gradient(160deg,#22a455,#0d6b34);color:#fff;box-shadow:0 6px 16px rgba(0,0,0,.25)}
#aa .aq-hd h2{margin:0;font-size:clamp(1.15rem,5vw,1.6rem)}#aa .aq-sub{opacity:.78;font-size:.85rem;margin-top:2px}
#aa .aq-sum{display:grid;grid-template-columns:auto 1fr;gap:12px;align-items:stretch}
#aa .aq-gauge{display:grid;gap:6px;justify-items:center;padding:12px}#aa .aq-ring{--p:0;width:112px;height:112px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--rc,#22c55e) calc(var(--p)*1%),var(--c-ln) 0)}
#aa .aq-ring>div{width:86px;height:86px;border-radius:50%;display:grid;place-items:center;align-content:center;background:var(--aq-in,#0e1511);text-align:center}html.white #aa .aq-ring>div{background:#fff}
#aa .aq-ring b{font-size:1.45rem;line-height:1}#aa .aq-ring small{opacity:.8;font-size:.68rem}
#aa .aq-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-weight:800;font-size:.78rem;border:1px solid currentColor;white-space:nowrap}
#aa .aq-pill.healthy{color:var(--c-ok);background:rgba(34,197,94,.14)}#aa .aq-pill.medium{color:var(--c-mid);background:rgba(245,158,11,.14)}#aa .aq-pill.critical{color:var(--c-crit);background:rgba(239,68,68,.14)}
#aa .aq-cnt{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:10px}
#aa .aq-k{border-radius:16px;padding:9px 11px;border:1px solid var(--c-ln);display:grid;gap:2px}#aa .aq-k span{display:flex;align-items:center;gap:6px;font-weight:800;font-size:.85rem}#aa .aq-k b{font-size:1.7rem;line-height:1.1}
#aa .aq-k.healthy{color:var(--c-ok);background:rgba(34,197,94,.1)}#aa .aq-k.medium{color:var(--c-mid);background:rgba(245,158,11,.1)}#aa .aq-k.critical{color:var(--c-crit);background:rgba(239,68,68,.1)}#aa .aq-k.all{color:inherit}
#aa h3.aq-t{margin:2px 0 0;display:flex;align-items:center;gap:7px;font-size:1.02rem}
#aa .aq-types{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#aa .aq-ty{display:grid;justify-items:center;gap:4px;padding:10px 4px;border-radius:16px;border:1px solid var(--c-ln);background:var(--c-bg);color:inherit;cursor:pointer;font:inherit;font-weight:700;font-size:.78rem;text-align:center}
#aa .aq-ty b{font-size:1.15rem}#aa .aq-ty.on{border-color:#22c55e;box-shadow:0 0 0 2px rgba(34,197,94,.35)}#aa .aq-ty:disabled{opacity:.55}
#aa .aq-acts{display:flex;gap:8px;flex-wrap:wrap}
#aa .aq-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:10px 14px;border-radius:14px;border:1px solid var(--c-ln);background:var(--c-bg);color:inherit;font:inherit;font-weight:800;cursor:pointer;min-height:42px;transition:transform .15s}
#aa .aq-btn:hover{transform:translateY(-1px)}#aa .aq-btn:disabled{opacity:.5;cursor:not-allowed;transform:none}#aa .aq-btn.sm{padding:6px 12px;min-height:34px;border-radius:12px}
#aa .aq-tabs{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}#aa .aq-tab{padding:9px 14px;border-radius:999px;border:1px solid var(--c-ln);background:var(--c-bg);color:inherit;font:inherit;font-weight:800;cursor:pointer;white-space:nowrap}
#aa .aq-tab.on{background:linear-gradient(180deg,#16a34a,#0f7a36);color:#ecfdf5;border-color:transparent}html body #aa .aq-tab.on:not(#_),html body #aa .aq-tab.on:not(#_) *{color:#fff!important;-webkit-text-fill-color:#fff!important;text-shadow:none!important}
#aa .aq-fl{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}#aa .aq-fl input,#aa .aq-fl select{width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--c-ln);background:transparent;color:inherit;font:inherit;min-height:42px}
#aa .aq-fl input{grid-column:1/-1}html.white #aa .aq-fl input,html.white #aa .aq-fl select{background:#fff}#aa .aq-fl select option{color:#111;background:#fff}
#aa .aq-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:.8rem;opacity:.85;margin:6px 2px}
#aa .aq-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px 10px;align-items:center;padding:10px 4px;border-top:1px solid var(--c-ln)}
#aa .aq-row input[type=checkbox]{width:20px;height:20px;accent-color:#22c55e}
#aa .aq-pr{display:flex;align-items:center;gap:9px;min-width:0}#aa .aq-th{width:46px;height:46px;flex:none;border-radius:10px;object-fit:cover;background:var(--c-bg);border:1px solid var(--c-ln)}
#aa .aq-nm{min-width:0}#aa .aq-nm b{display:block;overflow-wrap:anywhere;line-height:1.35}#aa .aq-nm small{opacity:.7;direction:ltr;display:block;overflow-wrap:anywhere}
#aa .aq-sc{font-weight:900;font-size:1.05rem;white-space:nowrap}#aa .aq-sc.healthy{color:var(--c-ok)}#aa .aq-sc.medium{color:var(--c-mid)}#aa .aq-sc.critical{color:var(--c-crit)}
#aa .aq-edit{grid-column:3;grid-row:1}#aa .aq-pr{grid-column:2;grid-row:1}#aa .aq-st{grid-column:2/-1;display:flex;gap:8px;align-items:center;flex-wrap:wrap}#aa .aq-is{grid-column:2/-1;display:flex;gap:6px;flex-wrap:wrap}
#aa .aq-i{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:.76rem;font-weight:700;border:1px solid currentColor}
#aa .aq-i.critical{color:var(--c-crit);background:rgba(239,68,68,.1)}#aa .aq-i.high,#aa .aq-i.medium{color:var(--c-mid);background:rgba(245,158,11,.1)}#aa .aq-i.low{opacity:.85}#aa .aq-i.ok{color:var(--c-ok);background:rgba(34,197,94,.1)}
#aa #aq-bar{position:sticky;bottom:10px;z-index:5}#aa .aq-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;border-radius:20px;border:1px solid var(--c-ln);background:#101814;box-shadow:0 8px 24px rgba(0,0,0,.35)}html.white #aa .aq-bar{background:#fff}
#aa .aq-bar .aq-n{font-weight:900;padding:8px 14px;border-radius:14px;background:var(--c-bg)}#aa .aq-bar .aq-btn{flex:1 1 140px}
#aa details.aq-rules summary{cursor:pointer;font-weight:800}#aa .aq-rl{display:grid;grid-template-columns:1fr auto;gap:4px 12px;margin-top:8px;font-size:.84rem}
#aa .aq-wrap{overflow-x:auto}#aa table{width:100%;border-collapse:collapse;min-width:640px}#aa th,#aa td{text-align:start;padding:9px;border-top:1px solid var(--c-ln);vertical-align:top}#aa .aq-empty{padding:18px;text-align:center;opacity:.8}
@media(min-width:760px){#aa .aq-tabs{grid-template-columns:repeat(4,1fr)}#aa .aq-types{grid-template-columns:repeat(6,1fr)}#aa .aq-cnt{grid-template-columns:repeat(4,1fr)}#aa .aq-fl{grid-template-columns:2fr 1fr 1fr}#aa .aq-fl input{grid-column:auto}
#aa .aq-row{grid-template-columns:auto minmax(220px,2fr) 90px 110px minmax(180px,3fr) auto}#aa .aq-is{grid-column:auto}#aa .aq-st{display:contents}#aa .aq-edit,#aa .aq-pr{grid-column:auto;grid-row:auto}}
@media(max-width:560px){#aa .aq-sum{grid-template-columns:1fr}#aa .aq-gauge{grid-template-columns:auto 1fr;justify-items:start;align-items:center}}


#aa{gap:10px}#aa .aq-hd{padding:0;border:0;background:transparent}#aa .aq-hd i{width:50px;height:50px;border-radius:15px}#aa .aq-hd .aq-sub{font-size:.72rem}#aa .aq-hd h2{font-size:1.25rem}
#aa .aq-sum{grid-template-columns:minmax(0,1fr) auto;gap:8px}
#aa .aq-cnt{grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:6px}
#aa .aq-k{padding:6px 3px;border-radius:12px;min-width:0;text-align:center;justify-items:center}#aa .aq-k{align-content:center}#aa .aq-k span{font-size:.56rem;gap:2px;flex-direction:column}#aa .aq-k span svg{width:14px;height:14px}#aa .aq-k b{font-size:1.4rem}
#aa .aq-gauge{padding:8px;gap:5px;grid-template-columns:none;justify-items:center}#aa .aq-ring{width:92px;height:92px}#aa .aq-ring>div{width:70px;height:70px}#aa .aq-ring b{font-size:1.15rem}#aa .aq-ring small{font-size:.54rem}#aa .aq-gauge .aq-pill{font-size:.62rem;padding:2px 8px}
#aa .aq-types{grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}#aa .aq-ty{padding:7px 1px;gap:3px;font-size:.55rem;line-height:1.25;border-radius:12px;min-width:0;overflow-wrap:normal;word-break:normal}#aa .aq-ty svg{width:18px;height:18px}#aa .aq-ty b{font-size:1rem}
#aa .aq-acts{flex-wrap:nowrap;gap:4px;padding:6px}#aa .aq-acts .aq-btn{flex:1 1 0;min-width:0;padding:5px 3px;font-size:.58rem;gap:3px;min-height:46px;white-space:normal;line-height:1.2;text-align:center;flex-direction:column;border-radius:12px}#aa .aq-acts .aq-btn.go{flex:1.35 1 0}#aa .aq-acts .aq-btn svg{width:13px;height:13px;flex:none}
html body #aa .aq-btn.go:not(#_){background:linear-gradient(180deg,#118044,#0b6034);color:#fff;border-color:transparent;box-shadow:0 3px 8px rgba(11,96,52,.3);text-shadow:none}html body #aa .aq-btn.go:not(#_) *{color:#fff!important;-webkit-text-fill-color:#fff!important;text-shadow:none!important}html body #aa .aq-btn.go:not(#_):disabled{opacity:.5}
#aa .aq-meta{font-size:.62rem;margin:0 2px}
#aa .aq-tabs{grid-template-columns:.8fr .95fr 1fr 1.4fr;gap:4px}#aa .aq-tab{display:flex;align-items:center;justify-content:center;gap:2px;padding:8px 2px;font-size:.6rem;min-width:0}#aa .aq-tab svg{flex:none;width:12px;height:12px}
#aa .aq-card:has(>.aq-fl){padding:8px}
#aa .aq-fl{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) minmax(0,1fr) auto;gap:4px}
#aa .aq-qw{position:relative;display:block;min-width:0}#aa .aq-qw svg{position:absolute;inset-inline-start:7px;top:50%;transform:translateY(-50%);opacity:.6;pointer-events:none;width:14px;height:14px}
#aa .aq-fl input,#aa .aq-fl select{font-size:.6rem;padding:8px 5px;min-height:38px;border-radius:11px}#aa .aq-fl .aq-qw input{padding-inline-start:24px}
#aa .aq-fl select{appearance:none;-webkit-appearance:none;padding-inline-end:5px;padding-inline-start:16px;background-repeat:no-repeat;background-position:left 4px center;background-size:9px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23566' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")}
#aa .aq-fl .aq-btn{font-size:.6rem;padding:6px 7px;min-height:38px;gap:3px;border-radius:11px;background:rgba(22,163,74,.12);color:#0b6034}html.glass #aa .aq-fl .aq-btn{color:#86efac}
#aa .aq-row{grid-template-columns:minmax(0,1fr) 40px 50px 76px 46px 18px;gap:4px;padding:8px 2px;align-items:center}
#aa .aq-edit,#aa .aq-pr,#aa .aq-is,#aa .aq-st{grid-column:auto;grid-row:auto}
#aa .aq-row input[type=checkbox]{width:17px;height:17px}
#aa .aq-th0{border-top:0;padding:4px 2px 6px;font-size:.54rem;background:var(--c-bg);border-radius:10px;margin-bottom:2px}#aa .aq-th0 b{font-weight:800;line-height:1.2}
#aa .aq-th{width:30px;height:30px;border-radius:7px}#aa .aq-pr{gap:4px}#aa .aq-nm b{font-size:.64rem;line-height:1.3;overflow-wrap:break-word}#aa .aq-nm small{font-size:.52rem}
#aa .aq-sc{font-size:.68rem;text-align:center}#aa .aq-row .aq-pill{font-size:.54rem;padding:2px 3px;gap:2px;justify-content:center}#aa .aq-row .aq-pill svg{width:10px;height:10px}
#aa .aq-is{gap:3px}#aa .aq-i{font-size:.52rem;padding:2px 5px;gap:2px;line-height:1.3;border-radius:9px}#aa .aq-i svg{width:10px;height:10px}
#aa .aq-btn.sm.aq-edit{padding:4px 3px;font-size:.56rem;min-height:28px;gap:2px;border-radius:9px}#aa .aq-edit svg{width:11px;height:11px}
#aa .aq-bar{flex-wrap:nowrap;gap:4px;padding:6px}#aa .aq-bar .aq-btn{flex:1 1 0;min-width:0;font-size:.6rem;padding:5px 3px;gap:2px;min-height:44px;white-space:normal;line-height:1.2;text-align:center;flex-direction:column}#aa .aq-bar .aq-btn.go{flex:1.3 1 0}#aa .aq-bar .aq-n{font-size:.68rem;padding:6px 7px;white-space:nowrap}
@media(min-width:760px){#aa .aq-row{grid-template-columns:minmax(220px,2fr) 90px 110px minmax(180px,3fr) 90px 28px}#aa .aq-fl{grid-template-columns:2fr 1fr 1fr auto}#aa .aq-tab,#aa .aq-k span,#aa .aq-nm b,#aa .aq-i,#aa .aq-acts .aq-btn,#aa .aq-fl input,#aa .aq-fl select,#aa .aq-bar .aq-btn,#aa .aq-sc,#aa .aq-row .aq-pill,#aa .aq-th0{font-size:.85rem}#aa .aq-k span{flex-direction:row}#aa .aq-acts .aq-btn,#aa .aq-bar .aq-btn{flex-direction:row;min-height:42px}#aa .aq-ty{font-size:.8rem}#aa .aq-th{width:46px;height:46px}#aa .aq-tabs{grid-template-columns:repeat(4,1fr)}}
</style>`;
  function topHtml() {
    const a = avg(), lab = a >= 85 ? ["جيدة", "healthy"] : a >= 60 ? ["مقبولة", "medium"] : ["ضعيفة", "critical"], rc = a >= 85 ? "#22c55e" : a >= 60 ? "#f59e0b" : "#ef4444", empty = !S.products.length;
    return `<div class="aq-card aq-hd"><i>${ico("shield", 30)}</i><div><h2>فحص جودة المنتجات</h2><div class="aq-sub">تحليل شامل لجودة صور المنتجات ومحتواها وأسعارها وروابطها</div></div></div>
    <div class="aq-sum"><div class="aq-card aq-cnt"><div class="aq-k all"><span>${ico("layers", 17)}الكل</span><b>${S.products.length}</b></div><div class="aq-k healthy"><span>${ico("ok", 17)}عالية</span><b>${cnt("healthy")}</b></div><div class="aq-k medium"><span>${ico("alert", 17)}متوسطة</span><b>${cnt("medium")}</b></div><div class="aq-k critical"><span>${ico("warn", 17)}حرجة</span><b>${cnt("critical")}</b></div></div><div class="aq-card aq-gauge"><div class="aq-ring" style="--p:${a};--rc:${rc}"><div><b>${empty ? "—" : a + "%"}</b><small>جودة المتجر</small></div></div>${empty ? "" : `<span class="aq-pill ${lab[1]}">${ico("ok", 15)}${lab[0]}</span>`}</div>
    </div>
    <h3 class="aq-t">${ico("info", 18)}المشكلات المكتشفة</h3>
    <div class="aq-types">${TYPES.map(t => { const n = S.products.filter(p => p.issues.some(i => i.type === t[0])).length; return `<button type="button" class="aq-ty ${S.type === t[0] ? "on" : ""}" data-type="${t[0]}" ${n ? "" : "disabled"}>${ico(t[2], 22)}<span>${t[1]}</span><b>${n}</b></button>`; }).join("")}</div>
    <div class="aq-card aq-acts"><button type="button" class="aq-btn go" data-act="scan" ${S.busy ? "disabled" : ""}>${ico("search", 18)}${S.busy ? (S.prog || "جارٍ الفحص…") : "فحص الجودة الآن"}</button><button type="button" class="aq-btn" data-act="rescan" ${S.busy || !S.products.length ? "disabled" : ""}>${ico("refresh", 18)}إعادة الفحص</button><button type="button" class="aq-btn" data-act="report" ${S.products.length ? "" : "disabled"}>${ico("file", 18)}تقرير مفصل</button><button type="button" class="aq-btn" data-act="csv" ${S.products.length ? "" : "disabled"}>${ico("down", 18)}تصدير CSV</button></div>
    ${S.at ? `<div class="aq-meta"><span>آخر فحص: ${esc(fmtDate(S.at))}</span><span>الفحص للقراءة فقط ولا يعدّل أي منتج</span></div>` : ""}
    <div class="aq-tabs">${[["all", "الكل", ""], ["critical", "حرجة", "warn"], ["medium", "متوسطة", "alert"], ["need", "يحتاج لتعديل", "wrench"]].map(t => `<button type="button" class="aq-tab ${S.grade === t[0] ? "on" : ""}" data-grade="${t[0]}"><span>${t[1]}</span><span>(${cnt(t[0])})</span>${t[2] ? ico(t[2], 15) : ""}</button>`).join("")}</div>`;
  }
  function listHtml() {
    const rows = shown(), vis = rows.slice(0, S.limit), allSel = rows.length && rows.every(p => S.sel.has(p.slug));
    const sel = (id, label, opts, v) => `<select id="${id}" aria-label="${label}">${opts.map(o => `<option value="${o[0]}" ${String(v) === o[0] ? "selected" : ""}>${o[1]}</option>`).join("")}</select>`;
    const row = p => `<div class="aq-row" data-row="${esc(p.slug)}"><div class="aq-pr">${p.thumb ? `<img class="aq-th" src="${esc(imageUrl(p.thumb))}" alt="" loading="lazy">` : `<span class="aq-th"></span>`}<div class="aq-nm"><b>${esc(p.title)}</b><small>${esc(p.slug)}</small></div></div><span class="aq-sc ${p.grade}">${p.score}/100</span><span class="aq-pill ${p.grade}">${GR[p.grade]}${p.grade === "healthy" ? ico("ok", 13) : p.grade === "critical" ? ico("alert", 13) : ico("alert", 13)}</span><div class="aq-is">${p.issues.length ? p.issues.map(i => `<span class="aq-i ${i.severity}" title="${esc(SEV[i.severity])}">${esc(i.message)}</span>`).join("") : `<span class="aq-i ok">${ico("ok", 14)}لا توجد مشاكل</span>`}</div><button type="button" class="aq-btn sm aq-edit" data-edit="${esc(p.slug)}">${ico("pen", 14)}تعديل</button><input type="checkbox" data-pick="${esc(p.slug)}" ${S.sel.has(p.slug) ? "checked" : ""} aria-label="تحديد"></div>`;
    return `<div class="aq-card"><div class="aq-fl"><span class="aq-qw">${ico("search", 16)}<input id="aq-q" type="search" value="${esc(S.q)}" placeholder="بحث باسم المنتج..." aria-label="بحث"></span><select id="aq-ft" aria-label="المشكلة"><option value="">المشكلة: الكل</option>${TYPES.map(t => `<option value="${t[0]}" ${S.type === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}</select>${sel("aq-fb", "الدرجة", [["", "الدرجة: الكل"], ["90", "90 – 100"], ["70", "70 – 89"], ["50", "50 – 69"], ["0", "أقل من 50"]], S.band)}<button type="button" class="aq-btn" data-act="clear">${ico("filter", 15)}تصفية</button></div>
    <div class="aq-row aq-th0"><b>المنتج</b><b>درجة الجودة</b><b>حالة الجودة</b><b>المشكلات المكتشفة</b><b>الإجراء</b><input type="checkbox" id="aq-all" ${allSel ? "checked" : ""} aria-label="تحديد كل المعروض (${rows.length})" title="تحديد كل المعروض (${rows.length})"></div>
    ${S.busy && !S.products.length ? `<div class="aq-empty">${S.prog || "جارٍ الفحص…"}</div>` : vis.length ? vis.map(row).join("") : `<div class="aq-empty">${S.products.length ? "لا توجد منتجات مطابقة للتصفية" : "لا توجد منتجات للفحص"}</div>`}
    ${rows.length > vis.length ? `<div style="text-align:center;margin-top:8px"><button type="button" class="aq-btn" data-act="more">عرض المزيد (${rows.length - vis.length})</button></div>` : ""}</div>`;
  }
  function barHtml() { const n = S.sel.size; return `<div class="aq-bar"><button type="button" class="aq-btn go" data-act="editsel" ${n ? "" : "disabled"}>${ico("pen", 16)}تعديل المنتجات المحددة</button><button type="button" class="aq-btn" data-act="bulk" ${n ? "" : "disabled"}>${ico("layers", 16)}تعديل جماعي للمنتجات</button><span class="aq-n">محدد ${n}</span></div>`; }
  function rulesHtml() { return `<details class="aq-card aq-rules"><summary>كيف تُحسب الدرجة؟</summary><div class="aq-sub" style="margin-top:6px">تبدأ كل درجة من 100 وتُخصم نقاط عن كل مشكلة تحقّق منها الفحص فعلياً. حرج: مشكلة حرجة أو درجة أقل من 50. متوسط: أي مشكلة أخرى غير الطفيفة. سليم: بلا مشكلات أو بمشكلات طفيفة فقط.</div><div class="aq-rl">${RULES.map(r => `<span>${r[3]}</span><b>−${POINTS[r[1]]}</b>`).join("")}</div></details>`; }
  function damagedHtml() {
    const rows = S.damaged.map(d => "<tr><td><b>" + esc(d.title) + "</b><br><small>" + esc(d.slug) + (d.variant ? " · " + esc(d.variant) : "") + "</small></td><td dir=\"ltr\">#" + esc(d.orderId) + "</td><td>" + esc(d.reason) + "</td><td>" + d.qty + "</td><td>" + esc(new Date(d.date).toLocaleDateString(FR() ? "fr-FR" : "ar-DZ")) + "</td><td>" + (d.restock ? "أُشير إلى إعادة المخزون" : "مستثنى من إعادة المخزون") + "</td></tr>").join("");
    return `<section class="aq-card"><div class="aq-acts" style="justify-content:space-between;align-items:center"><div><h3 class="aq-t">سجلّ المنتجات في المرتجعات التالفة (${S.damaged.length})</h3><div class="aq-sub">مستخرج من سجل المرتجعات؛ لا يغيّر حالتها أو المخزون.</div></div><button type="button" class="aq-btn" data-act="dexp" ${S.damaged.length ? "" : "disabled"}>تصدير السجل CSV</button></div><div class="aq-wrap">${rows ? "<table><thead><tr><th>المنتج</th><th>الطلب</th><th>السبب</th><th>الكمية</th><th>التاريخ</th><th>ملاحظة المخزون</th></tr></thead><tbody>" + rows + "</tbody></table>" : '<div class="aq-empty">لا توجد مرتجعات مسجّلة بسبب تلف.</div>'}</div></section>`;
  }
  let host = null;
  function draw() {
    host = $("admin-audit-app"); if (!host) return;
    if (!host.dataset.built) { host.dataset.built = "1"; host.innerHTML = CSS + '<div id="aa"><div id="aq-top"></div><div id="aq-list"></div><div id="aq-rules"></div><div id="aq-dmg"></div><div id="aq-bar"></div></div>'; bind(); }
    $("aq-top").innerHTML = topHtml(); drawList(); $("aq-rules").innerHTML = rulesHtml(); $("aq-dmg").innerHTML = damagedHtml(); drawBar();
  }
  function drawList() { const box = $("aq-list"); if (!box) return; const keep = document.activeElement && document.activeElement.id === "aq-q", pos = keep ? document.activeElement.selectionStart : 0; box.innerHTML = listHtml(); if (keep) { const i = $("aq-q"); i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { } } }
  function drawBar() { const b = $("aq-bar"); if (!b) return; const h = barHtml(); if (b._h !== h) { b._h = h; b.innerHTML = h; } }
  function bind() {
    host.onclick = e => {
      const t = e.target.closest("[data-type],[data-grade],[data-act],[data-edit]"); if (!t) return;
      if (t.dataset.type) { S.type = S.type === t.dataset.type ? "" : t.dataset.type; S.limit = 40; $("aq-top").innerHTML = topHtml(); drawList(); return; }
      if (t.dataset.grade) { S.grade = t.dataset.grade; S.limit = 40; $("aq-top").innerHTML = topHtml(); drawList(); return; }
      if (t.dataset.edit) { if (typeof A().editProduct === "function") A().editProduct(t.dataset.edit); return; }
      switch (t.dataset.act) {
        case "scan": scan(true); break; case "rescan": rescan(); break; case "report": openReport(); break; case "csv": exportCsv(shown()); break; case "dexp": exportDamaged(); break;
        case "more": S.limit += 40; drawList(); break;
        case "clear": S.q = ""; S.type = ""; S.band = ""; S.grade = "all"; S.limit = 40; $("aq-top").innerHTML = topHtml(); drawList(); break;
        case "bulk": goBulk(); break; case "editsel": editSelected(); break;
      }
    };
    host.oninput = e => { if (e.target.id === "aq-q") { S.q = e.target.value; S.limit = 40; drawList(); } };
    host.onchange = e => {
      const t = e.target;
      if (t.id === "aq-ft") { S.type = t.value; S.limit = 40; $("aq-top").innerHTML = topHtml(); drawList(); }
      else if (t.id === "aq-fb") { S.band = t.value; S.limit = 40; drawList(); }
      else if (t.id === "aq-all") { shown().forEach(p => t.checked ? S.sel.add(p.slug) : S.sel.delete(p.slug)); drawList(); drawBar(); }
      else if (t.matches("[data-pick]")) { t.checked ? S.sel.add(t.dataset.pick) : S.sel.delete(t.dataset.pick); drawBar(); const all = $("aq-all"); if (all) { const rows = shown(); all.checked = rows.length > 0 && rows.every(p => S.sel.has(p.slug)); } }
    };
  }
  function goBulk() {
    if (!S.sel.size) return;
    try { if (typeof AdminBulkProducts !== "undefined" && AdminBulkProducts.selectSlugs) AdminBulkProducts.selectSlugs([...S.sel]); } catch (e) { }
    const btn = [...document.querySelectorAll(".nav-btn")].find(x => (x.getAttribute("onclick") || "").includes("'bulkp'")); try { A().tab("bulkp", btn || null); } catch (e) { }
  }
  function editSelected() {
    const list = [...S.sel]; if (!list.length) return; if (typeof A().editProduct === "function") A().editProduct(list[0]);
    if (list.length > 1) toast(T("فُتح أول المنتجات المحددة (" + list.length + "). بعد حفظه اختر التالي واضغط «إعادة الفحص».") );
  }
  async function run(products, opt) {
    const titles = new Map(); (A().products || []).filter(Boolean).forEach(p => { const k = norm(p.title); if (k) titles.set(k, (titles.get(k) || 0) + 1); });
    const out = []; for (let i = 0; i < products.length; i += 6) { out.push(...await Promise.all(products.slice(i, i + 6).map(p => inspect(p, titles, opt)))); S.prog = "جارٍ الفحص… " + Math.min(i + 6, products.length) + "/" + products.length; const b = host && host.querySelector('[data-act="scan"]'); if (b && S.busy) { const sv = b.querySelector("svg"); b.textContent = S.prog; if (sv) b.prepend(sv); } }
    return out;
  }
  async function scan(links) {
    if (S.busy) return; S.busy = true; S.prog = "جارٍ الفحص…"; draw();
    try {
      S.damaged = await damagedReturns(); const products = (A().products || []).filter(Boolean);
      S.products = await run(products, { links: links !== false }); S.at = Date.now(); S.sig = sigOf(); S.sel = new Set([...S.sel].filter(s => S.products.some(p => p.slug === s))); saveCache();
    } finally { S.busy = false; S.prog = ""; draw(); }
  }
  /* إعادة فحص المنتجات التي بها مشكلات (بعد إصلاحها) + أي منتج جديد، بآخر بياناتها */
  async function rescan() {
    if (S.busy) return; S.busy = true; S.prog = "جارٍ الفحص…"; draw();
    try {
      const cur = (A().products || []).filter(Boolean), bad = new Set(S.products.filter(p => p.issues.length).map(p => p.slug)), known = new Set(S.products.map(p => p.slug));
      const todo = cur.filter(p => bad.has(String(p.slug)) || !known.has(String(p.slug))); todo.forEach(p => S.linkOk.delete(String(p.slug)));
      const fresh = await run(todo, { links: true }), by = new Map(fresh.map(r => [r.slug, r]));
      S.products = cur.map(p => by.get(String(p.slug)) || S.products.find(r => r.slug === String(p.slug))).filter(Boolean); S.at = Date.now(); S.sig = sigOf(); S.sel = new Set([...S.sel].filter(s => S.products.some(p => p.slug === s))); saveCache();
    } finally { S.busy = false; S.prog = ""; draw(); }
  }
  /* تحديث تلقائي: أي منتج جديد أو معدَّل أو محذوف يصل الصفحة دون إعادة فحص الباقي */
  function dupFix(titles) {
    S.products.forEach(r => {
      const should = !!r.nt && (titles.get(r.nt) || 0) > 1, i = r.issues.findIndex(x => x.code === "duplicate-title");
      if (should && i < 0) r.issues.push(mk("duplicate-title")); else if (!should && i >= 0) r.issues.splice(i, 1); else return;
      const f = finish(r.issues); r.score = f.score; r.grade = f.grade;
    });
  }
  const curSig = cur => cur.map(p => String(p.slug || "") + ":" + psig(p)).join("|");
  async function sync() {
    if (S.busy || S.syncing || !S.products.length) return;
    const cur = (A().products || []).filter(Boolean); if (!cur.length) return;
    const cs = curSig(cur); if (cs === S.lsig) return;   /* لا شيء تغيّر منذ آخر مزامنة: لا إعادة رسم ولا قفز */
    const by = new Map(S.products.map(r => [r.slug, r])), keys = new Set(cur.map(p => String(p.slug)));
    const fresh0 = cur.filter(p => !by.has(String(p.slug))), edited = cur.filter(p => by.has(String(p.slug)) && by.get(String(p.slug)).ps !== psig(p));
    const gone = S.products.some(r => !keys.has(r.slug)); if (!fresh0.length && !edited.length && !gone) { S.lsig = cs; return; }
    S.syncing = true;
    try {
      const titles = new Map(); cur.forEach(p => { const k = norm(p.title); if (k) titles.set(k, (titles.get(k) || 0) + 1); });
      const out = [...await run(edited, { links: false }), ...await run(fresh0, { links: true })], fm = new Map(out.map(r => [r.slug, r]));
      S.products = cur.map(p => fm.get(String(p.slug)) || by.get(String(p.slug))).filter(Boolean); dupFix(titles);
      S.at = Date.now(); S.sig = sigOf(); S.sel = new Set([...S.sel].filter(x => S.products.some(p => p.slug === x))); saveCache(); S.lsig = cs;
      if (typeof AdminKeep !== "undefined" && AdminKeep.run && host) AdminKeep.run(host, draw); else draw();
    } finally { S.syncing = false; }
  }
  async function render() {
    host = $("admin-audit-app"); if (!host) return;
    if (!S.products.length) loadCache();
    draw();
    if (S.busy) return;
    if (!S.products.length) { await scan(true); return; }
    S.damaged = await damagedReturns(); draw(); await sync();
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof Admin === "undefined") return;
    const original = Admin.tab;
    Admin.tab = function (t, btn) { const result = original.call(this, t, btn); const audit = $("tab-audit"); if (audit) audit.classList.toggle("hidden", t !== "audit"); if (t === "audit") AdminAudit.render(); return result; };
    setInterval(() => { try { const el = $("tab-audit"); if (el && !el.classList.contains("hidden") && !document.hidden) AdminAudit.sync(); } catch (e) { } }, 4000);
  });
  return { render, scan, rescan, sync, state: S, inspect, shown, reportHtml, RULES };
})();
