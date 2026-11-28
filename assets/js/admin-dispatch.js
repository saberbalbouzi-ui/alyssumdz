/* التوجيه اللوجستي (Dispatching): (1) توجيه تلقائي للطلب إلى شركة التوصيل بحسب منطقته أو أداء الشركات في ولايته،
   (2) «أرسل الكل ثم اطبع البوردرو» بنقرة واحدة (حتى 150 طرداً مجمّعة بالشركة)، (3) محطة مسح الباركود لتجهيز الطرود والتحقق من محتوى كل واحد،
   (4) كشف تسليم مطبوع لكل شركة. المنطق النقي (REGIONS/regionOf/perfStats/pick/matchScan) قابل للاختبار؛ الواجهة تستعمل الدوال القائمة في Admin
   (orderCompanyKey ← AdminDispatch.route، bulkSend، printBordereaux) فلا منطق شحن موازٍ. */
(function (root) {
  "use strict";
  /* مناطق الولايات (بمعرّف الولاية الأم: الجديدة 59–69 تتبع أمّها). تُعدَّل لكل ولاية على حدة من الواجهة. */
  const REGIONS = {
    est: { n: "الشرق", ids: [4, 5, 6, 12, 18, 19, 21, 23, 24, 25, 34, 36, 40, 41, 43] },
    centre: { n: "الوسط", ids: [2, 9, 10, 15, 16, 17, 26, 28, 35, 42, 44] },
    ouest: { n: "الغرب", ids: [13, 14, 20, 22, 27, 29, 31, 38, 46, 48] },
    sud: { n: "الجنوب", ids: [1, 3, 7, 8, 11, 30, 32, 33, 37, 39, 45, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58] },
  };
  const regionOf = pid => { for (const k of Object.keys(REGIONS)) if (REGIONS[k].ids.indexOf(+pid) >= 0) return k; return ""; };
  /* أداء الشركات: لكل (شركة، ولاية أم) عدد المسلَّم والفاشل من الطلبات المرسَلة */
  function perfStats(orders, trackingOf, pidOf) {
    const out = {};
    (orders || []).forEach(o => {
      if (!o || (o.status !== "livree" && o.status !== "echec")) return; const t = trackingOf(o); if (!t || !t.company) return; const pid = pidOf(o); if (!pid) return;
      const c = out[t.company] || (out[t.company] = {}), w = c[pid] || (c[pid] = { d: 0, f: 0 }); if (o.status === "livree") w.d++; else w.f++;
    });
    return out;
  }
  const smooth = x => (x.d + 1) / (x.d + x.f + 2);
  /* نسبة تسليم مُنعَّمة لشركة في ولاية (عيّنة الولاية، وإلا عيّنة منطقتها)، أو null إن قلّت العيّنة عن الحد */
  function rate(stats, k, pid, min) {
    const c = (stats && stats[k]) || {}, reg = regionOf(pid); let x = c[pid];
    if (!x || x.d + x.f < min) { x = { d: 0, f: 0 }; REGIONS[reg] && REGIONS[reg].ids.forEach(i => { if (c[i]) { x.d += c[i].d; x.f += c[i].f; } }); }
    return x.d + x.f < min ? null : smooth(x);
  }
  /* ترتيب الشركات البديلة عند الرفض: الأعلى نسبة تسليم في الولاية أولاً، ثم من لا بيانات لها بترتيب الافتراضية أولاً */
  function rankFallback(pid, rest, stats, def, min) {
    min = Math.max(1, +min || 8);
    return rest.slice().sort((a, b) => { const ra = rate(stats, a, pid, min), rb = rate(stats, b, pid, min); if (ra != null && rb != null && ra !== rb) return rb - ra; if (ra != null && rb == null) return -1; if (rb != null && ra == null) return 1; return (b === def) - (a === def); });
  }
  /* يختار الشركة (v1.89.709: خيارات تتجاوز المناطق): (1) قواعد شرطية بالترتيب — نوع التوصيل، مبلغ التحصيل، ولايات، منتجات — (2) تخصيص ولاية ← منطقة (3) استراتيجية عامة للباقي: بالمناطق | الأفضل أداءً | الأرخص | توزيع بالنسب (4) حدّ يومي لكل شركة يحوّل الفائض لغيرها.
     القيم الخاصة: auto = الأعلى نسبة تسليم (عيّنة كافية في الولاية وإلا في منطقتها)، cheapest = الأقل رسماً من أسعار الشركات المجلوبة، split = حسب نسب cfg.split. ctx = {id,total,dtype,slugs[],fee(k),counts{k:n}} اختياري (بدونه يعمل القديم كما هو). */
  const fnv = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function perfBest(pid, enabled, stats, min, skip) {
    const reg = regionOf(pid); let best = "", bs = -1;
    enabled.forEach(k => {
      if (skip && skip.indexOf(k) >= 0) return; const c = (stats && stats[k]) || {}; let x = c[pid];
      if (!x || x.d + x.f < min) { x = { d: 0, f: 0 }; REGIONS[reg] && REGIONS[reg].ids.forEach(i => { if (c[i]) { x.d += c[i].d; x.f += c[i].f; } }); }
      if (x.d + x.f < min) return; const sc = smooth(x); if (sc > bs + 1e-9) { bs = sc; best = k; }
    });
    return best;
  }
  function cheapestOf(enabled, ctx, skip) { let best = "", bf = Infinity; enabled.forEach(k => { if (skip && skip.indexOf(k) >= 0) return; const f = ctx && ctx.fee ? Number(ctx.fee(k)) : 0; if (f > 0 && f < bf) { bf = f; best = k; } }); return best; }
  function splitOf(cfg, enabled, ctx, skip) {
    const w = enabled.filter(k => !(skip && skip.indexOf(k) >= 0)).map(k => [k, Math.max(0, +((cfg.split || {})[k]) || 0)]).filter(x => x[1] > 0), tot = w.reduce((a, x) => a + x[1], 0); if (!tot) return "";
    let r = fnv(String((ctx && ctx.id) || "x")) % tot; for (const x of w) { if (r < x[1]) return x[0]; r -= x[1]; } return w[0][0];
  }
  function matchRule(r, ctx) {
    if (!r || r.on === false || !ctx) return false; const w = r.when || {}, has = v => v !== undefined && v !== null && v !== "";
    if (w.dtype && w.dtype !== ctx.dtype) return false;
    if (has(w.minTotal) && !(Number(ctx.total) >= Number(w.minTotal))) return false;
    if (has(w.maxTotal) && !(Number(ctx.total) <= Number(w.maxTotal))) return false;
    if (w.wilayas && w.wilayas.length && w.wilayas.map(Number).indexOf(Number(ctx.pid)) < 0) return false;
    if (w.products && w.products.length && !(ctx.slugs || []).some(x => w.products.indexOf(x) >= 0)) return false;
    return true;
  }
  function resolveCh(ch, pid, cfg, enabled, stats, min, ctx, skip) {
    if (ch === "auto") return perfBest(pid, enabled, stats, min, skip);
    if (ch === "cheapest") return cheapestOf(enabled, ctx, skip);
    if (ch === "split") return splitOf(cfg, enabled, ctx, skip);
    return enabled.indexOf(ch) >= 0 && !(skip && skip.indexOf(ch) >= 0) ? ch : "";
  }
  function pick(pid, cfg, enabled, stats, minSample, ctx) {
    if (!cfg || !cfg.on || !pid) return ""; const reg = regionOf(pid), min = Math.max(1, +minSample || +cfg.minSample || 8);
    if (ctx) ctx.pid = pid; let ch = "";
    if (ctx && Array.isArray(cfg.rules)) { const r = cfg.rules.find(x => matchRule(x, ctx) && x.co); if (r) ch = r.co; }
    if (!ch) ch = (cfg.wil && cfg.wil[pid]) || (cfg.regions && cfg.regions[reg]) || "";
    if (!ch && cfg.strategy && ["auto", "cheapest", "split"].indexOf(cfg.strategy) >= 0) ch = cfg.strategy;
    if (!ch) return "";
    let k = resolveCh(ch, pid, cfg, enabled, stats, min, ctx, null);
    const cap = x => Number((cfg.caps || {})[x]) > 0 && ctx && ctx.counts && (ctx.counts[x] || 0) >= Number(cfg.caps[x]);
    if (k && cap(k)) { const full = enabled.filter(cap); k = resolveCh(ch === "split" || ch === "cheapest" || ch === "auto" ? ch : "auto", pid, cfg, enabled, stats, min, ctx, full) || enabled.find(x => full.indexOf(x) < 0) || ""; }
    return k;
  }
  /* يحوّل ما يلتقطه الماسح (نص الباركود) إلى مفتاح مقارنة: بلا مسافات وبحروف كبيرة، وإن كان رابطاً أو فيه بادئة يؤخذ آخر مقطع طويل */
  const normScan = v => { let s = String(v == null ? "" : v).trim(); const m = s.match(/[A-Za-z0-9\-_]{6,}\s*$/); if (/[\/?=]/.test(s) && m) s = m[0]; return s.replace(/\s+/g, "").toUpperCase(); };
  const model = { REGIONS, regionOf, perfStats, pick, normScan, smooth, rate, rankFallback, matchRule };
  if (typeof module !== "undefined" && module.exports) { module.exports = model; }
  if (typeof document === "undefined") return;

  /* ═══════════════ الواجهة ═══════════════ */
  const $ = id => document.getElementById(id), A = () => (typeof Admin !== "undefined" ? Admin : null);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = { cfg: { on: false, regions: {}, wil: {}, minSample: 8 }, loaded: false, scan: {}, last: null, cam: null, busy: false, open: false };
  const day = () => (A() && A().isoDay ? A().isoDay() : new Date().toISOString().slice(0, 10)), SK = () => "alyssum_scan_" + day();
  const loadScan = () => { try { S.scan = JSON.parse(localStorage.getItem(SK()) || "{}") || {}; } catch (e) { S.scan = {}; } };
  const saveScan = () => { try { localStorage.setItem(SK(), JSON.stringify(S.scan)); } catch (e) { } };
  const wOfOrder = o => { const W = typeof WILAYAS !== "undefined" ? WILAYAS : []; return W.find(x => x.name === (o && o.wilaya)) || null; };
  const pidOf = o => { const w = wOfOrder(o); return w ? (w.par || w.id) : 0; };
  const cos = () => (A() ? A().allDeliveryCompanies() : {}), en = () => (A() ? A().enabledCompanyKeys() : []), coName = k => (cos()[k] && cos()[k].name) || k;
  const stats = () => perfStats(A().orders, o => A().trackingOf(o), pidOf);

  /* واجهة الاستخدام داخل Admin.orderCompanyKey */
  let memo = { at: 0, n: -1, v: null };
  const statsMemo = () => { const a = A(), n = (a.orders || []).length; if (memo.v && memo.n === n && Date.now() - memo.at < 5000) return memo.v; memo = { at: Date.now(), n, v: stats() }; return memo.v; };
  const todayCounts = () => { const a = A(), day0 = a.isoDay ? a.isoDay() : "", c = {}; (a.orders || []).forEach(x => { const t = a.trackingOf(x); if (t && t.company && String(x.date || "").slice(0, 10) === day0) c[t.company] = (c[t.company] || 0) + 1; }); return c; };
  let cmemo = { at: 0, n: -1, v: null };
  const countsMemo = () => { const a = A(), n = (a.orders || []).length; if (cmemo.v && cmemo.n === n && Date.now() - cmemo.at < 5000) return cmemo.v; cmemo = { at: Date.now(), n, v: todayCounts() }; return cmemo.v; };
  function ctxOf(o, pid) {
    const a = A(); let slugs = []; try { slugs = (a.orderLines(o) || []).map(l => l.p && l.p.slug).filter(Boolean); } catch (e) { }
    const type = o.dtype === "stop" ? "stop" : "home";
    return { id: o.id, total: Number(o.total) || 0, dtype: type, slugs, counts: countsMemo(), fee: k => { try { const pr = ((a.deliveryCfg[k] || {}).prices || {})[pid]; return pr ? Number(type === "stop" ? pr.stop : pr.home) || 0 : 0; } catch (e) { return 0; } } };
  }
  function route(o) {
    if (!S.cfg || !S.cfg.on || !A()) return ""; const pid = pidOf(o); if (!pid) return "";
    return pick(pid, S.cfg, en(), statsMemo(), undefined, ctxOf(o, pid));
  }
  function fallbackOrder(o, rest, def) { return rankFallback(pidOf(o), rest, statsMemo(), def, S.cfg && S.cfg.minSample); }
  async function load() {
    try { const v = typeof Priv !== "undefined" ? await Priv.get("shiprouting", null) : null; if (v && typeof v === "object") S.cfg = Object.assign({ on: false, regions: {}, wil: {}, minSample: 8 }, v); } catch (e) { }
    S.loaded = true; loadScan();
  }
  /* خيارات توجيه خارج المناطق (v1.89.709): استراتيجية عامة، نسب توزيع، حدّ يومي لكل شركة، وقواعد شرطية */
  function ruleRow(r, i) {
    const w = r.when || {}, P = (A().products || []).filter(x => x.active !== false), sel = (v, opts) => opts.map(([k, l]) => `<option value="${esc(k)}"${k === v ? " selected" : ""}>${esc(l)}</option>`).join("");
    return `<div class="dp-rule" data-i="${i}" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.4rem;padding:.55rem;border:1px solid rgba(255,255,255,.14);border-radius:12px;margin-bottom:.5rem">
<label class="dp-chip" style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" data-rf="on"${r.on !== false ? " checked" : ""}> <input data-rf="name" value="${esc(r.name || "")}" placeholder="اسم القاعدة" style="flex:1;min-width:0"></label>
<label class="dp-chip">نوع التوصيل <select data-rf="dtype">${sel(w.dtype || "", [["", "الكل"], ["home", "إلى المنزل"], ["stop", "إلى المكتب (Stop Desk)"]])}</select></label>
<label class="dp-chip">المبلغ من <input data-rf="minTotal" type="number" min="0" value="${esc(w.minTotal == null ? "" : w.minTotal)}" placeholder="—" style="width:90px"></label>
<label class="dp-chip">إلى <input data-rf="maxTotal" type="number" min="0" value="${esc(w.maxTotal == null ? "" : w.maxTotal)}" placeholder="—" style="width:90px"></label>
<label class="dp-chip">ولايات (أرقام) <input data-rf="wilayas" value="${esc((w.wilayas || []).join(","))}" placeholder="16,31,25" dir="ltr" style="width:120px"></label>
<label class="dp-chip">منتجات (slug) <input data-rf="products" list="dp-prods" value="${esc((w.products || []).join(","))}" placeholder="كل المنتجات" dir="ltr" style="width:140px"></label>
<label class="dp-chip">← الشركة <select data-rf="co">${coOptions(r.co || "", [["", "—"], ["auto", "🤖 الأفضل أداءً"], ["cheapest", "💰 الأرخص"]])}</select></label>
<button class="small warn" type="button" data-dp="delrule:${i}">🗑</button><datalist id="dp-prods">${P.map(x => `<option value="${esc(x.slug)}">${esc(x.title)}</option>`).join("")}</datalist></div>`;
  }
  function optionsHtml() {
    const c = S.cfg, ens = en(), rules = Array.isArray(c.rules) ? c.rules : [], so = [["", "بالمناطق فقط (الافتراضي)"], ["auto", "🤖 الأفضل أداءً في كل ولاية"], ["cheapest", "💰 الأرخص (من أسعار الشركات)"], ["split", "⚖ توزيع بنسب"]];
    return `<div class="dp-optin">
<p class="hint" style="margin:.4rem 0">الترتيب: القواعد الشرطية أولاً، ثم تخصيص الولاية/المنطقة أعلاه، ثم الاستراتيجية العامة. «الأرخص» يقارن أسعار الشركات التي جُلبت أسعارها فقط. الحدّ اليومي يحوّل الفائض إلى شركة أخرى.</p>
<div class="dp-row"><label class="dp-chip">الاستراتيجية العامة للباقي <select id="dp-strat">${so.map(([k, l]) => `<option value="${k}"${(c.strategy || "") === k ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label></div>
<div class="dp-g" style="margin-top:.5rem">${ens.map(k => `<label class="dp-chip" title="وزن التوزيع بالنسب (فارغ = لا يدخل) / الحدّ اليومي لطلبات اليوم">${esc(coName(k))}<br>نسبة <input id="dp-sp-${esc(k)}" type="number" min="0" max="100" value="${esc((c.split || {})[k] || "")}" style="width:64px"> % · حدّ يومي <input id="dp-cap-${esc(k)}" type="number" min="0" value="${esc((c.caps || {})[k] || "")}" style="width:72px"></label>`).join("")}</div>
<h4 style="margin:.8rem 0 .3rem">📐 قواعد شرطية (الأولى المطابقة تفوز)</h4>
<div id="dp-rules">${rules.map(ruleRow).join("") || '<p class="hint">لا قواعد بعد.</p>'}</div>
<button class="small blue" type="button" data-dp="addrule">＋ قاعدة جديدة</button></div>`;
  }
  function readRules(keep) {
    const out = []; document.querySelectorAll("#dp-rules .dp-rule").forEach(el => {
      const g = k => { const e = el.querySelector('[data-rf="' + k + '"]'); return e ? (e.type === "checkbox" ? e.checked : String(e.value || "").trim()) : ""; }, num = v => (v === "" ? undefined : Number(v)), list = v => String(v).split(/[,،\s]+/).filter(Boolean);
      const when = {}; if (g("dtype")) when.dtype = g("dtype"); if (num(g("minTotal")) != null) when.minTotal = num(g("minTotal")); if (num(g("maxTotal")) != null) when.maxTotal = num(g("maxTotal"));
      const wl = list(g("wilayas")).map(Number).filter(x => x > 0); if (wl.length) when.wilayas = wl; const pl = list(g("products")); if (pl.length) when.products = pl;
      if (keep || g("co")) out.push({ on: g("on"), name: g("name"), co: g("co"), when });
    }); return out;
  }
  async function save() {
    const g = id => $(id) || {}, cfg = { on: !!g("dp-on").checked, fallback: g("dp-fb").checked === true, minSample: Math.max(3, Math.min(100, Math.round(+g("dp-min").value || 8))), regions: {}, wil: {} };
    Object.keys(REGIONS).forEach(k => { const v = (g("dp-r-" + k).value || ""); if (v) cfg.regions[k] = v; });
    document.querySelectorAll("#dp-wil [data-w]").forEach(s => { if (s.value) cfg.wil[s.dataset.w] = s.value; });
    if ($("dp-strat")) { cfg.strategy = $("dp-strat").value || ""; cfg.split = {}; cfg.caps = {}; en().forEach(k => { const sp = Number((g("dp-sp-" + k) || {}).value) || 0, cp = Math.round(Number((g("dp-cap-" + k) || {}).value) || 0); if (sp > 0) cfg.split[k] = sp; if (cp > 0) cfg.caps[k] = cp; }); cfg.rules = readRules(); }
    else { cfg.strategy = S.cfg.strategy || ""; cfg.split = S.cfg.split || {}; cfg.caps = S.cfg.caps || {}; cfg.rules = S.cfg.rules || []; }
    S.cfg = cfg; await Priv.set("shiprouting", cfg); toast("🧭 حُفظ التوجيه"); draw();
  }

  /* ───── الإرسال والطباعة بنقرة ───── */
  const pending = () => { const a = A(); return a ? (a.orders || []).filter(o => o.status === "confirmee" && !a.trackingOf(o) && !a.isBlacklisted(o.phone) && a.priceCheck(o).ok) : []; };
  /* printable = sent to a company that issues an official PDF label, and still in preparation there */
  const nz = v => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();
  const PREP = /preparation|prepar|pret a|pre expedie|brouillon|draft|nouveau|^en attente$|pending|processing|ready|تم الإرسال|قيد التجهيز/;
  function liveStatus(o, t) {
    const a = A(); let st = ""; try { const raw = ((a.shipRaw || {})[o.id] || {}).raw; if (raw) st = String(raw); } catch (e) { }
    if (t && t.company === "yalidine") { try { const Y = typeof AdminYd !== "undefined" ? AdminYd : null, rows = (Y && Y.S && ((Y.S.raw && Y.S.raw.length) ? Y.S.raw : Y.S.rows)) || []; const r = rows.find(x => String(x.tracking) === String(t.tracking)); if (r && r.status) st = String(r.status); } catch (e) { } }
    return st;
  }
  function printInfo() {
    const a = A(); if (!a) return { ok: [], noLabel: [], gone: [] }; const cos = a.allDeliveryCompanies(), ok = [], noLabel = [], gone = [];
    (a.orders || []).forEach(o => { const t = a.trackingOf(o); if (!t || !(o.status === "confirmee" || o.status === "nouvelle")) return; const co = cos[t.company]; if (!co || !co.labelRequest) { noLabel.push({ o, t }); return; } const st = liveStatus(o, t); if (st && !PREP.test(nz(st))) { gone.push({ o, t }); return; } ok.push({ o, t }); });
    return { ok, noLabel, gone };
  }
  const printable = () => printInfo().ok;
  async function runAll() {
    const a = A(); if (!a || S.busy) return; const list = pending().slice(0, 150); if (!list.length) { toast("ℹ️ لا طلب مؤكَّد بانتظار الإرسال"); return; }
    const w = window.open("", "_blank");                                  // يُفتح الآن (ضمن النقرة) كي لا يحجبه المتصفح بعد الانتظار
    if (w) try { w.document.write('<body dir="rtl" style="font-family:sans-serif;padding:2rem;text-align:center">⏳ جارِ إرسال الطلبات إلى شركات التوصيل…</body>'); } catch (e) { }
    S.busy = true;
    try {
      const go = await a.bulkSend(list, { quiet: true }); const L = a._lastBulk || { sent: [], bad: [] };
      if (!go || !L.sent.length) { if (w) try { w.close(); } catch (e) { } if (L.bad && L.bad.length) a.showNotice("❌ تعذّر الإرسال", L.bad.slice(0, 8).map(x => "• " + esc(x.o.name || "") + ": " + esc(x.why)).join("<br>")); return; }
      if (L.bad.length) toast("⚠️ تعذّر إرسال " + L.bad.length + " طلب — راجعها من «الطلبات»");
      await a.printBordereaux(L.sent.map(o => ({ o, t: a.trackingOf(o) })).filter(x => x.t), w);
    } finally { S.busy = false; draw(); }
  }
  async function printAll() {
    const a = A(), l = printable().slice(0, 150); if (!l.length) { toast("ℹ️ لا طرود قيد التجهيز"); return; }
    const k = await a.bordAsk(l.length); if (!k) return; await a.printBordereaux(l, k.w || undefined, k.fmt);
  }

  /* ───── محطة المسح ───── */
  function beep(ok) { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = ok ? 880 : 220; g.gain.value = .08; o.start(); setTimeout(() => { o.stop(); c.close(); }, ok ? 120 : 380); } catch (e) { } }
  function findByCode(code) {
    const a = A(), k = normScan(code); if (!a || !k) return null;
    for (const o of a.orders || []) { const t = a.trackingOf(o); if ((t && normScan(t.tracking) === k) || normScan(o.id) === k) return { o, t }; }
    return null;
  }
  function onScan(code) {
    const k = normScan(code); if (!k) return; const hit = findByCode(code); let st = "unknown", info = null;
    if (hit) {
      const key = hit.t ? normScan(hit.t.tracking) : normScan(hit.o.id);
      if (!hit.t) st = "notsent"; else if (hit.o.status !== "confirmee" && hit.o.status !== "nouvelle") st = "gone"; else if (S.scan[key]) st = "dup"; else { st = "ok"; S.scan[key] = { ts: Date.now(), id: hit.o.id, co: hit.t.company }; saveScan(); }
      info = hit;
    }
    S.last = { st, info, code: k, at: Date.now() }; beep(st === "ok"); draw();
    const inp = $("dp-scan"); if (inp) { inp.value = ""; inp.focus(); }
  }
  const scannedList = () => Object.keys(S.scan).map(k => Object.assign({ k }, S.scan[k])).sort((a, b) => a.ts - b.ts);
  function undo() { const l = scannedList().pop(); if (!l) return; delete S.scan[l.k]; saveScan(); S.last = null; draw(); toast("↩ أُلغي آخر مسح"); }
  async function camToggle() {
    if (S.cam) { stopCam(); draw(); return; }
    if (!("BarcodeDetector" in window)) { toast("المتصفح لا يدعم قراءة الباركود بالكاميرا — استعمل جهاز الماسح أو اكتب الرقم"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }), v = document.createElement("video"); v.srcObject = stream; v.playsInline = true; await v.play();
      const det = new BarcodeDetector({ formats: ["code_128", "code_39", "ean_13", "qr_code", "itf"] }); let last = "", lastAt = 0;
      S.cam = { stream, v, t: setInterval(async () => { try { const r = await det.detect(v); if (r && r[0]) { const c = r[0].rawValue; if (c !== last || Date.now() - lastAt > 2500) { last = c; lastAt = Date.now(); onScan(c); } } } catch (e) { } }, 300) };
      draw(); const host = $("dp-cam"); if (host) host.appendChild(v), v.style.cssText = "width:100%;max-height:240px;border-radius:12px";
    } catch (e) { toast("تعذّر فتح الكاميرا: " + (e.message || e)); }
  }
  function stopCam() { if (S.cam) { clearInterval(S.cam.t); try { S.cam.stream.getTracks().forEach(t => t.stop()); } catch (e) { } S.cam = null; } }
  function manifest(coKey) {
    const a = A(), rows = scannedList().filter(x => !coKey || x.co === coKey).map(x => ({ x, o: (a.orders || []).find(o => o.id === x.id) })).filter(r => r.o); if (!rows.length) { toast("ℹ️ لا طرود ممسوحة"); return; }
    const by = {}; rows.forEach(r => { (by[r.x.co] = by[r.x.co] || []).push(r); });
    const money = n => (Math.round(+n || 0)).toLocaleString("fr-DZ") + " دج", w = window.open("", "_blank"); if (!w) { toast("⚠️ المتصفح حجب النافذة"); return; }
    const sec = k => { const l = by[k]; return '<section><h2>كشف تسليم الطرود — ' + esc(coName(k)) + '</h2><p>' + esc(new Date().toLocaleString("fr-DZ")) + ' · عدد الطرود: <b>' + l.length + '</b> · مجموع التحصيل عند التسليم: <b>' + money(l.reduce((t, r) => t + (+r.o.total || 0), 0)) + '</b></p><table><thead><tr><th>#</th><th>التتبع</th><th>الزبون</th><th>الولاية</th><th>المبلغ</th><th>✓</th></tr></thead><tbody>' +
      l.map((r, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc((a.trackingOf(r.o) || {}).tracking || r.o.id) + '</td><td>' + esc(r.o.name || "") + '</td><td>' + esc(r.o.wilaya || "") + '</td><td>' + money(r.o.total) + '</td><td></td></tr>').join("") + '</tbody></table><div class="sg"><span>توقيع المسلِّم: ………………</span><span>توقيع مندوب ' + esc(coName(k)) + ': ………………</span></div></section>'; };
    w.document.write('<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>كشف التسليم</title><style>body{font-family:Tahoma,Arial,sans-serif;margin:16px}section{page-break-after:always}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:5px 7px;text-align:right}th{background:#eee}.sg{display:flex;justify-content:space-between;margin-top:40px}.b{position:fixed;top:8px;left:8px}@media print{.b{display:none}}</style></head><body><button class="b" onclick="print()">🖨 طباعة</button>' + Object.keys(by).map(sec).join("") + '</body></html>'); w.document.close();
  }

  /* ───── الرسم ───── */
  const COL = { ok: ["#22c55e", "✅ تم — ضعه في الصندوق"], dup: ["#f59e0b", "⚠ ممسوح سابقاً"], gone: ["#a78bfa", "ℹ طرد خرج/سُلِّم سابقاً"], notsent: ["#f59e0b", "⚠ الطلب لم يُرسل لشركة بعد"], unknown: ["#ef4444", "❌ غير موجود في طلباتك"] };
  function css() {
    if ($("dp-css")) return; const st = document.createElement("style"); st.id = "dp-css";
    st.textContent = `#dp{display:grid;gap:.9rem;max-width:1100px}#dp .card{padding:1rem}#dp h3{margin:.1rem 0 .5rem}.dp-row{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}.dp-big{padding:.9rem 1.2rem;font-size:1.05rem;font-weight:900;min-height:54px}
.dp-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:.5rem}.dp-chip{padding:.35rem .7rem;border-radius:10px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);font-weight:700;font-size:.85rem}
.dp-res{padding:1rem;border-radius:16px;border:2px solid var(--c);background:color-mix(in srgb,var(--c) 14%,transparent)}.dp-res h2{margin:0 0 .4rem}.dp-scan{font-size:1.4rem;padding:.8rem;width:100%;max-width:420px;direction:ltr;text-align:center}
#dp table{width:100%}#dp td,#dp th{padding:.35rem .5rem}.dp-bar{height:8px;border-radius:8px;background:rgba(255,255,255,.14)}.dp-bar i{display:block;height:8px;border-radius:8px;background:#22c55e}`;
    document.head.appendChild(st);
  }
  function coOptions(sel, extra) { return (extra || []).concat(en().map(k => [k, coName(k)])).map(([v, l]) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(l)}</option>`).join(""); }
  function draw() { const h = document.getElementById("dispatch-content"); return window.AdminKeep && h ? window.AdminKeep.run(h, draw0) : draw0(); }      /* لا تقفز الشاشة بعد ضغط زر (إعادة الرسم تحفظ موضع التمرير) */
  function draw0() {
    const host = $("dispatch-content"); if (!host || !A()) return; css(); const a = A(), pend = pending(), prt = printable(), st = stats(), ens = en();
    const split = {}; pend.forEach(o => { const k = a.orderCompanyKey(o) || a.activeCompanyKey(); split[coName(k)] = (split[coName(k)] || 0) + 1; });
    const exp = prt, sc = scannedList(), scSet = new Set(sc.map(x => x.k)), left = exp.filter(x => !scSet.has(normScan(x.t.tracking)));
    const pct = exp.length ? Math.round((exp.length - left.length) / exp.length * 100) : 0;
    const regionRow = k => `<label class="dp-chip" style="display:flex;gap:.4rem;align-items:center">${esc(REGIONS[k].n)} <select id="dp-r-${k}">${coOptions((S.cfg.regions || {})[k] || "", [["", "الافتراضية"], ["auto", "🤖 الأفضل أداءً"]])}</select></label>`;
    const W = typeof WILAYAS !== "undefined" ? WILAYAS.filter(w => !w.par).sort((x, y) => x.id - y.id) : [];
    const perfRows = Object.keys(REGIONS).map(r => `<tr><td>${esc(REGIONS[r].n)}</td>` + ens.map(k => { const c = st[k] || {}; let d = 0, f = 0; REGIONS[r].ids.forEach(i => { if (c[i]) { d += c[i].d; f += c[i].f; } }); return `<td>${d + f ? `<b style="color:${smooth({ d, f }) >= .8 ? "#d4ff4d" : smooth({ d, f }) >= .6 ? "#fcd34d" : "#fca5a5"}">${Math.round(d / (d + f) * 100)}%</b> <small>(${d}/${d + f})</small>` : "—"}</td>`; }).join("") + `</tr>`).join("");
    const L = S.last, c = L ? COL[L.st] : null, o = L && L.info ? L.info.o : null;
    const IC = n => ({
      truck: '<svg viewBox="0 0 24 24"><path d="M2 7h11v9H2zM13 10h4l3 3v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/></svg>',
      box: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></svg>',
      print: '<svg viewBox="0 0 24 24"><path d="M7 9V3h10v6M7 17H4a1 1 0 01-1-1v-6a1 1 0 011-1h16a1 1 0 011 1v6a1 1 0 01-1 1h-3"/><rect x="7" y="14" width="10" height="7" rx="1"/></svg>',
      compass: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
      gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>',
      plus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
      star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
      bars: '<svg viewBox="0 0 24 24"><path d="M5 20V10M10 20V4M15 20v-8M20 20V8"/></svg>',
      bc: '<svg viewBox="0 0 24 24"><path d="M4 5v14M7 5v14M11 5v14M14 5v14M18 5v14M21 5v14"/></svg>',
      cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
      undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
      trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"/></svg>',
      info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    }[n] || "");
    const rate = (d, f) => d + f ? d / (d + f) : null, rcol = r => r >= .85 ? "dp-g" : r >= .6 ? "dp-a" : "dp-r";
    const perfRows2 = Object.keys(REGIONS).map(r => `<tr><th scope="row">${esc(REGIONS[r].n)}</th>` + ens.map(k => { const c = st[k] || {}; let d = 0, f = 0; REGIONS[r].ids.forEach(i => { if (c[i]) { d += c[i].d; f += c[i].f; } }); return `<td>${d + f ? `<b class="${rcol(d / (d + f))}">${Math.round(d / (d + f) * 100)}%</b><small>(${d}/${d + f})</small>` : "—"}</td>`; }).join("") + `</tr>`).join("");
    let totD = 0, totF = 0; ens.forEach(k => { const c = st[k] || {}; Object.keys(c).forEach(i => { totD += c[i].d || 0; totF += c[i].f || 0; }); }); const totR = rate(totD, totF), defK = a.activeCompanyKey();
    const pi = printInfo();
    const comboOn = !!(S.cfg.rules && S.cfg.rules.length || S.cfg.strategy || Object.keys(S.cfg.caps || {}).length);
    host.innerHTML = `<div id="dp" class="dps">
<div class="ord-head"><span class="ord-ic">${IC("truck")}</span><div><h2>التوجيه والبوردورو</h2><p>إرسال الطلبات وتوجيهها لشركات التوصيل</p></div></div>
<div class="card dpc"><h3><i>${IC("truck")}</i>إرسال وطباعة بوردورو</h3><p class="hint">إرسال كل الطلبات المؤكدة والمرسلة (حتى 150 طلب) إلى شركة توصيل وفق قواعد التوجيه المحددة، ثم طباعة بوردرو واحد مجمع.</p>
<div class="dp-pills"><span class="dp-pill"><i>${IC("truck")}</i>بانتظار الإرسال: <b>${pend.length}</b></span><span class="dp-pill"><i>${IC("box")}</i>قيد التجهيز (بوردرو): <b>${prt.length}</b></span></div>
${(pi.noLabel.length + pi.gone.length) ? `<p class="hint dp-skip">لا يُطبع ${pi.noLabel.length + pi.gone.length} طلب مسجَّل: ${pi.noLabel.length ? pi.noLabel.length + " لشركات لا تُصدر بوردرو أصلياً عبر واجهتها (اطبعه من حسابك عندها)" : ""}${pi.noLabel.length && pi.gone.length ? "، " : ""}${pi.gone.length ? pi.gone.length + " لم تعد قيد التجهيز عند شركتها" : ""}.</p>` : ""}
<div class="dp-acts"><button class="dp-lime" data-dp="print"${prt.length ? "" : " disabled"}><i>${IC("print")}</i>اطبع بوردرو قيد التجهيز (${prt.length})</button><button class="dp-lime" data-dp="run"${pend.length ? "" : " disabled"}><i>${IC("truck")}</i>أرسل ${pend.length} طلب ثم اطبع البوردرو</button></div></div>
<div class="card dpc"><h3><i>${IC("compass")}</i>التوجيه الذكي (Auto-Routing)</h3><p class="hint">اختر لكل منطقة شركتها أو «الأفضل أداءً» ليختار النظام الشركة الأعلى نسبة تسليم في الولاية، بناءً على معدلات التسليم المسجلة.</p>
<div class="dp-checks"><label class="dp-ck"><input type="checkbox" id="dp-on"${S.cfg.on ? " checked" : ""}> فعل التوجيه التلقائي</label><label class="dp-ck" title="إن لم تقبل الشركة الطلب (ولاية غير مخدومة، بلدية لا تطابق، أو رفض صريح) يُجرَّب غيرها من المفعّلة تلقائياً ويظهر إشعار دائم بالشركة التي أُرسل إليها؛ وبدونه يبقى الطلب «مؤكَّداً» وتظهر لك الأسباب لتقرّر بنفسك"><input type="checkbox" id="dp-fb"${S.cfg.fallback === true ? " checked" : ""}> أعد توجيه تلقائياً عند الرفض</label></div>
<div class="dp-grid">${Object.keys(REGIONS).map(k => `<label class="dp-f"><span>${esc(REGIONS[k].n)}</span><select id="dp-r-${k}">${coOptions((S.cfg.regions || {})[k] || "", [["", "الافتراضية"], ["auto", "الأفضل أداءً"]])}</select></label>`).join("")}<label class="dp-f dp-min"><span>أقل عينة <i title="أقل عدد طلبات مسجلة لشركة في الولاية قبل أن يعتمد «الأفضل أداءً» على نسبتها (وإلا الافتراضية)">${IC("info")}</i></span><input type="number" id="dp-min" min="3" max="100" value="${Math.max(3, +S.cfg.minSample || 8)}"></label><button type="button" class="dp-opt" data-dp="opts"><i>${IC("gear")}</i>خيارات أخرى للتوجيه</button></div>
<div id="dp-optp" class="dp-optp"${comboOn || S.optOpen ? "" : " hidden"}>${optionsHtml()}
<details><summary>تخصيص ولاية بعينها</summary><div id="dp-wil" class="dp-gw">${W.map(w => `<label class="dp-chip">${w.id} ${esc(w.name)} <select data-w="${w.id}">${coOptions((S.cfg.wil || {})[w.id] || "", [["", "حسب المنطقة"], ["auto", "الأفضل أداءً"]])}</select></label>`).join("")}</div></details>
${fbLog().length ? `<details><summary>آخر إعادات التوجيه (${fbLog().length})</summary><table><tbody>${fbLog().slice(0, 10).map(x => `<tr><td>${esc(new Date(x.at).toLocaleString("fr-DZ"))}</td><td>${esc(x.name)}</td><td>${esc(x.wilaya)}</td><td>${esc(coName(x.from))} ← ${esc(coName(x.to))}</td></tr>`).join("")}</tbody></table></details>` : ""}
<div class="dp-acts one"><button class="dp-lime" data-dp="save">حفظ التوجيه</button>${ens.length < 2 ? '<span class="hint">فعّل شركتين على الأقل من «شركات التوصيل» ليكون للتوجيه معنى.</span>' : ""}</div></div></div>
<div class="card dpc"><h3><i>${IC("bars")}</i>نسبة التسليم لكل شركة حسب المنطقة <small>(مُسلم / مسلم+فاشل)</small></h3>
${ens.length ? `<div class="dp-prog"><i style="width:${totR == null ? 0 : Math.round(totR * 100)}%"></i></div><div class="dp-tw"><table><thead><tr><th>المنطقة</th>${ens.map(k => `<th>${esc(coName(k))}</th>`).join("")}</tr></thead><tbody>${perfRows2}</tbody></table></div>` : '<p class="hint">لا شركة مفعّلة.</p>'}</div>
<div class="card dpc"><h3><i>${IC("box")}</i>محطة المسح (تجهيز الطرود)</h3>
<div class="dp-stats"><span>جهّز اليوم: <b>${sc.length}</b></span><button type="button" class="dp-left" data-dp="left">متبقي: <b>${left.length}</b> من ${exp.length}</button></div>
<div class="dp-scanrow"><button class="dp-lime" data-dp="cam"><i>${IC("cam")}</i>${S.cam ? "أوقف الكاميرا" : "كاميرا"}</button><button class="dp-white" data-dp="undo"><i>${IC("undo")}</i>تراجع</button><label class="dp-scanw"><input id="dp-scan" class="dp-scan" placeholder="امسح أو اكتب رقم التتبع ثم Enter" autocomplete="off"><i>${IC("bc")}</i></label></div>
<div id="dp-cam" style="margin:.5rem 0"></div>
${L ? `<div class="dp-res" style="--c:${c[0]}"><h2>${c[1]}</h2>${o ? `<div><b>${esc(o.name || "")}</b> · <span dir="ltr">${esc(o.phone || "")}</span> · ${esc([o.wilaya, o.commune].filter(Boolean).join(" / "))} · ${o.dtype === "stop" ? "مكتب" : "منزل"}</div><div style="white-space:pre-line;margin:.4rem 0">${esc(a.itemsDisplay(o))}</div><div>التحصيل: <b>${(Math.round(+o.total) || 0).toLocaleString("fr-DZ")} دج</b>${L.info.t ? ` · ${esc(coName(L.info.t.company))} · <span dir="ltr">${esc(L.info.t.tracking)}</span>` : ""}</div>` : `<div dir="ltr">${esc(L.code)}</div>`}</div>` : ""}
<div class="dp-acts"><button class="dp-lime" data-dp="manifest"><i>${IC("print")}</i>كشف التسليم لكل الشركات</button><button class="dp-pink" data-dp="reset"><i>${IC("trash")}</i>مسح سجل اليوم</button></div>
${sc.length ? `<div class="dp-mf">${[...new Set(sc.map(x => x.co))].map(k => `<button class="dp-white" data-dp="manifest:${esc(k)}">كشف ${esc(coName(k))} (${sc.filter(x => x.co === k).length})</button>`).join("")}</div>` : ""}
<div id="dp-leftl"${S.leftOpen ? "" : " hidden"}>${left.length ? `<div style="overflow-x:auto;max-height:260px"><table><tbody>${left.slice(0, 200).map(x => `<tr><td dir="ltr">${esc(x.t.tracking)}</td><td>${esc(x.o.name || "")}</td><td>${esc(x.o.wilaya || "")}</td><td>${esc(coName(x.t.company))}</td></tr>`).join("")}</tbody></table></div>` : ""}</div></div></div>`;
    const inp = $("dp-scan"); if (inp && S.open && !S.cam) inp.focus();
    if (S.cam && S.cam.v) { const h = $("dp-cam"); if (h) { h.appendChild(S.cam.v); S.cam.v.style.cssText = "width:100%;max-height:240px;border-radius:12px"; } }
  }
  const fbLog = () => { try { return JSON.parse(localStorage.getItem("alyssum_fb_log") || "[]") || []; } catch (e) { return []; } };
  function onClick(e) {
    const b = e.target.closest && e.target.closest("[data-dp]"); if (!b || !$("dispatch-content") || !$("dispatch-content").contains(b)) return; const a = b.dataset.dp;
    if (a === "opts") { const p = $("dp-optp"); if (p) { p.hidden = !p.hidden; S.optOpen = !p.hidden; } } else if (a === "left") { const p = $("dp-leftl"); if (p) { p.hidden = !p.hidden; S.leftOpen = !p.hidden; } } else if (a === "run") runAll(); else if (a === "print") printAll(); else if (a === "save") save(); else if (a === "cam") camToggle(); else if (a === "undo") undo(); else if (a === "companies") { const b = document.querySelector('.nav-btn[onclick*="\'delivery\'"]'); if (b) b.click(); else if (A()) A().tab("delivery"); }
    else if (a === "reset") { if (confirm("مسح سجل المسح لهذا اليوم؟")) { S.scan = {}; saveScan(); S.last = null; draw(); } }
    else if (a === "addrule") { S.cfg.rules = readRules(true).concat([{ on: true, name: "", co: "", when: {} }]); draw(); } else if (a.indexOf("delrule:") === 0) { const l = readRules(true); l.splice(+a.slice(8), 1); S.cfg.rules = l; draw(); }
    else if (a === "manifest") manifest(); else if (a.indexOf("manifest:") === 0) manifest(a.slice(9));
  }
  function init() {
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", e => { if (e.target && e.target.id === "dp-scan" && e.key === "Enter") { e.preventDefault(); onScan(e.target.value); } });
    const w = () => {
      if (typeof Admin === "undefined" || !Admin.tab || Admin._dpWrapped) return; const orig = Admin.tab;
      Admin.tab = function (t, btn) { const r = orig.call(this, t, btn), el = $("tab-dispatch"); if (el) el.classList.toggle("hidden", t !== "dispatch"); S.open = t === "dispatch"; if (t === "dispatch") { loadScan(); draw(); } else stopCam(); return r; };
      Admin._dpWrapped = true; load();
    };
    w(); setTimeout(w, 600); setTimeout(w, 2500);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  root.AdminDispatch = Object.assign({ route, fallbackOrder, load, draw, onScan, runAll, manifest, findByCode, _S: S }, model);
})(typeof window !== "undefined" ? window : globalThis);
