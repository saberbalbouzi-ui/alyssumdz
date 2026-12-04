/* Customers tab: derived from existing orders; only notes/tags are persisted. */
const AdminCustomers = (() => {
  const FILE = "assets/data/customers.json", LS = "alyssum_customers_notes", THRESHOLD = "alyssum_customers_vip_threshold";
  const $ = id => document.getElementById(id), esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const clone = x => JSON.parse(JSON.stringify(x));
  let notes = { notes:{} }, sha, segment = "all", query = "", sort = "spend", selected = null, threshold = 20000, initialized = false, view = "list", prodSel = "", picked = new Set();
  const A = () => typeof Admin === "undefined" ? null : Admin;
  function phone(value) { const a = A(); return a && a.normalizePhone ? a.normalizePhone(value) : String(value || "").replace(/\D/g, "").replace(/^213/, "0").replace(/^(?!0)/, "0"); }
  function parseItems(order) { const a = A(); try { return a && a.parseOrderItems ? a.parseOrderItems(order.items) : []; } catch (_) { return []; } }
  /* العملاء من كل الطلبات حتى المؤرشفة (هوية العميل لا تتبع الفترة) */
  function ALL(a) { return (typeof AdminArchive !== "undefined" && a && a.orders) ? AdminArchive.allOrders() : ((a && a.orders) || []); }
  /* ══ توحيد أسماء المنتجات: المنتج الواحد قد يردّ في الطلبات بتسميات مختلفة (عنوان قديم، صفحة هبوط، عرض، حجم…) فتتفرّق مبيعاته؛ نجمعها في منتج واحد بالرمز المحفوظ مع البند، ثم بمطابقة الاسم المطبَّع، ثم بدمج يحدّده صاحب المتجر (notes.aliases) ══ */
  const nz = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  function normName(s) { return nz(s).toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s[—–-]\s.*$/, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/(^|\s)ال(?=\S)/g, "$1").replace(/\s+/g, " ").trim(); }
  function canonizer(products, aliases) {
    const P = (products || []).filter(p => p && p.title), al = aliases || {}, groups = new Map(), pn = P.map(p => ({ p, n: normName(p.title), b: p.bord ? normName(p.bord) : "" }));
    const bySlug = s => P.find(x => x.slug === s);
    function reg(key, title, slug, raw, qty) { let g = groups.get(key); if (!g) groups.set(key, g = { key, title: title || raw, slug: slug || "", names: new Map() }); g.names.set(raw, (g.names.get(raw) || 0) + qty); }
    function resolve(raw) {
      const t = nz(raw), n = normName(t); if (!t) return null;
      const a = al[t];
      if (a && a.startsWith("p:")) { const p = bySlug(a.slice(2)); if (p) return { key: a, title: p.title, slug: p.slug }; }
      else if (a && a.startsWith("u:")) return { key: a, title: "", slug: "" };
      let hit = pn.filter(x => n && (x.n === n || (x.b && x.b === n)));
      if (!hit.length && n.length >= 4) hit = pn.filter(x => x.n.length >= 4 && (x.n.startsWith(n) || n.startsWith(x.n)));
      if (hit.length === 1) return { key: "p:" + hit[0].p.slug, title: hit[0].p.title, slug: hit[0].p.slug };
      return { key: "u:" + (n || t), title: t, slug: "" };
    }
    function items(o) {
      const a = A(), raws = parseItems(o); let can = []; try { can = a && a.orderItemsCanon ? a.orderItemsCanon(o) : []; } catch (_) { can = []; }
      return raws.map((it, i) => {
        const raw = nz(it.title), qty = Number(it.qty) || 1, sl = can[i] && can[i].slug, p = sl && bySlug(sl);
        const r = p ? { key: "p:" + p.slug, title: p.title, slug: p.slug } : resolve(raw); if (!r || !raw) return null;
        reg(r.key, r.title, r.slug, raw, qty); return { key: r.key, qty };
      }).filter(Boolean);
    }
    function finish() { groups.forEach(g => { if (g.slug) return; let best = ""; g.names.forEach((q, nm) => { if (!best || q > g.names.get(best)) best = nm; }); g.title = best || g.title; }); }
    return { items, groups, finish, title: k => (groups.get(k) || {}).title || "" };
  }
  let lastCanon = null;
  const loyalMin = () => { const a = A(); return Math.max(1, Number(a && a.loyalty && a.loyalty.threshold) || 3); };
  function aggregate(orders, products, blacklist, vipLimit, now) {
    const groups = new Map(), current = now == null ? Date.now() : now, C = canonizer(products, notes.aliases), lmin = loyalMin();
    (orders || []).forEach(o => {
      const key = phone(o.phone); if (!key) return;
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o);
    });
    const out = [...groups.entries()].map(([key, list]) => {
      list.sort((x,y) => (new Date(y.date).getTime() || 0) - (new Date(x.date).getTime() || 0));
      const latest = list.find(o => o.name) || list[0], delivered = list.filter(o => o.status === "livree"), failed = list.filter(o => ["annulee","echec"].includes(o.status));
      const spends = delivered.reduce((n,o) => n + (Number(o.total) || 0), 0), wilayas = new Map(), fav = new Map(), dprods = new Set(); let lastKey = "";
      list.forEach(o => {
        const w = String(o.wilaya || "").trim(); if (w) wilayas.set(w, (wilayas.get(w) || 0) + 1);
        C.items(o).forEach(it => { fav.set(it.key, (fav.get(it.key) || 0) + it.qty); if (o.status === "livree") { dprods.add(it.key); if (!lastKey) lastKey = it.key; } });
      });
      const wilaya = [...wilayas].sort((x,y) => y[1]-x[1] || x[0].localeCompare(y[0]))[0]?.[0] || "";
      const last = new Date(latest.date).getTime(), days = Number.isFinite(last) ? Math.max(0, (current-last)/86400000) : Infinity;
      const blocked = (blacklist || []).some(x => phone(x.phone) === key), segments = [];
      if (list.length === 1 && days <= 30) segments.push("new");
      if (delivered.length >= 2) segments.push("repeat");
      if (delivered.length >= lmin && !blocked) segments.push("loyal");
      if (spends >= vipLimit || delivered.length >= 4) segments.push("vip");
      if (days > 60) segments.push("inactive");
      if (failed.length >= 2 || blocked) segments.push("risk");
      return { key, name:latest.name || "—", phone:latest.phone || key, wilaya, orders:list.length, delivered:delivered.length, failed:failed.length, spend:spends, average:delivered.length ? spends/delivered.length : 0, first:list[list.length-1].date, last:latest.date, days, segments, blocked, _fav:fav, dprods, lastKey, history:list };
    });
    C.finish(); lastCanon = C;
    out.forEach(c => { c.favorites = [...c._fav].sort((x,y) => y[1]-x[1]).slice(0,5).map(([k,q]) => [C.title(k), q]); c.lastProd = c.lastKey; delete c._fav; });
    return out;
  }
  function segmentName(s) { if (String(s).startsWith("c:")) { const g = (notes.segments || []).find(x => "c:" + x.id === s); return g ? g.name : s; } return ({new:"جديد",repeat:"متكرر",loyal:"وفي",due:"جاهز لإعادة الشراء",vip:"VIP",inactive:"خامل",risk:"مخاطرة"})[s] || "الكل"; }
  const num = v => { const n = Number(v); return v !== "" && v != null && Number.isFinite(n) && n >= 0 ? n : null; };
  function matchSeg(c, cond, tags) {
    const k = cond || {}, sp = num(k.spendMin), oc = num(k.ordersMin), dy = num(k.inactiveDays), fr = num(k.failRateMin), w = String(k.wilaya || "").trim().toLowerCase(), t = String(k.tag || "").trim().toLowerCase();
    if (sp == null && oc == null && dy == null && fr == null && !w && !t) return false;
    if (sp != null && c.spend < sp) return false;
    if (oc != null && c.orders < oc) return false;
    if (dy != null && !(c.orders > 0 && c.days >= dy)) return false;
    if (fr != null && !(c.orders > 0 && c.failed / c.orders * 100 >= fr)) return false;
    if (w && !String(c.wilaya || "").toLowerCase().includes(w)) return false;
    if (t && !tags.some(x => String(x).toLowerCase() === t)) return false;
    return true;
  }
  function enrich(list) {
    const segs = Array.isArray(notes.segments) ? notes.segments : [], imp = notes.imported || {}, have = new Set(list.map(c => c.key)), out = list.slice();
    Object.keys(imp).forEach(k => { if (have.has(k)) return; const i = imp[k] || {}; out.push({ key:k, name:i.name || "—", phone:i.phone || k, wilaya:i.wilaya || "", orders:0, delivered:0, failed:0, spend:0, average:0, first:"", last:"", days:Infinity, segments:[], blocked:false, favorites:[], history:[], dprods:new Set(), lastProd:"", imported:true }); });
    out.forEach(c => { c.segments = c.segments.slice(); const tags = ((notes.notes || {})[c.key] || {}).tags || []; segs.forEach(g => { if (matchSeg(c, g.cond, Array.isArray(tags) ? tags : [])) c.segments.push("c:" + g.id); }); });
    return out;
  }
  function counts() { const a=A(); return enrich(aggregate(ALL(a), a?.products || [], a?.blacklist || [], threshold)); }
  /* ══ الصفحة الموحَّدة: كل الزبائن + فلترة بالمنتج (بعد توحيد تسمياته) + إعادة البيع والوفاء والهدية (كانت ثلاث صفحات) ══ */
  const SEND_DAY = 86400000, firstName = n => String(n || "").trim().split(/\s+/)[0] || "";
  const dueKeys = () => { const a = A(); try { return new Set((a && a.repeatCandidates ? a.repeatCandidates(false) : []).map(x => x.ph)); } catch (_) { return new Set(); } };
  const repSent = () => { const a = A(); try { return a && a.repeatSent ? a.repeatSent() : {}; } catch (_) { return {}; } };
  const loyFlags = () => { const a = A(); try { return a && a.loyaltyFlags ? a.loyaltyFlags() : {}; } catch (_) { return {}; } };
  const REP = () => { const a = A(); return (a && (a.repeat || (a.repeatDefaults && a.repeatDefaults()))) || {}; };
  const LOY = () => { const a = A(); return (a && (a.loyalty || (a.loyaltyDefaults && a.loyaltyDefaults()))) || {}; };
  const intl = v => { const d = String(v || "").replace(/\D/g, ""); return d.startsWith("0") ? "213" + d.slice(1) : d.startsWith("213") ? d : "213" + d; };
  function dataset() { const a = A(); const all = enrich(aggregate(ALL(a), (a && a.products) || [], (a && a.blacklist) || [], threshold)), due = dueKeys(); all.forEach(c => { if (due.has(c.key)) c.segments.push("due"); }); return all; }
  function prodOptions(all) {
    const cnt = new Map(); all.forEach(c => c.dprods && c.dprods.forEach(k => cnt.set(k, (cnt.get(k) || 0) + 1)));
    return (lastCanon ? [...lastCanon.groups.values()] : []).filter(g => cnt.get(g.key)).map(g => ({ key: g.key, title: g.title, slug: g.slug, n: cnt.get(g.key), names: g.names.size })).sort((x, y) => y.n - x.n || x.title.localeCompare(y.title));
  }
  /* مستلمو كل منتج (للتوافق مع الاختبارات والأدوات الأخرى) */
  function productGroups() {
    const all = dataset(), bl = new Set(((A() || {}).blacklist || []).map(x => phone(x.phone)));
    return prodOptions(all).map(p => ({ title: p.title, slug: p.slug, customers: all.filter(c => c.dprods.has(p.key) && !bl.has(c.key)).map(c => ({ key: c.key, name: c.name, phone: c.phone, wilaya: c.wilaya, last: c.last })) })).filter(g => g.customers.length);
  }
  function candidate(c) {
    const key = prodSel && c.dprods && c.dprods.has(prodSel) ? prodSel : c.lastProd, g = lastCanon && key ? lastCanon.groups.get(key) : null;
    return { ph: c.key, name: c.name === "—" ? "" : c.name, phone: c.phone, product: g ? g.title : "طلبك السابق", slug: g ? g.slug : "" };
  }
  function resaleText(c, code, msg) { const a = A(), cand = candidate(c); try { delete a._rpPick[cand.ph]; } catch (_) { } return a.repeatText(cand, code, msg); }
  function loyalText(tpl, c) {
    const a = A(), rw = a && a.rewardText ? a.rewardText({ total: c.spend, orders: c.delivered }) : "";
    return String(tpl || "").replace(/\{name\}/g, firstName(c.name === "—" ? "" : c.name)).replace(/\{orders\}/g, c.delivered).replace(/\{reward\}/g, rw ? " ولك " + rw : "").replace(/\{gift\}/g, rw);
  }
  function giftOn() { const L = LOY(); return !!L.reward && L.reward !== "none"; }
  function markLoyal(key, what) { const a = A(); if (!a || !a.saveLoyaltyFlags) return; const f = a.loyaltyFlags(); f[key] = Object.assign(f[key] || {}, what === "gift" ? { rewarded: new Date().toISOString() } : { notified: new Date().toISOString() }); a.saveLoyaltyFlags(f); }
  /* يُنفَّذ داخل نقرة المستخدم (فتح واتساب)؛ إعادة البيع قد تنتظر إنشاء الكود الشخصي ثم تُرجع وعداً */
  function act(kind, c) {
    const a = A(); if (!a) return Promise.resolve();
    if (kind === "resale") return Promise.resolve(a.sendRepeat(c.key, candidate(c)));
    const L = LOY(), text = loyalText(kind === "gift" ? (L.giftMessage || a.loyaltyDefaults().giftMessage) : (L.message || a.loyaltyDefaults().message), c);
    window.open("https://wa.me/" + intl(c.phone) + "?text=" + encodeURIComponent(text), "_blank", "noopener"); markLoyal(c.key, kind); return Promise.resolve();
  }
  const isDone = (kind, c, since) => kind === "resale" ? (repSent()[c.key] || 0) >= since : kind === "gift" ? !!(loyFlags()[c.key] || {}).rewarded : !!(loyFlags()[c.key] || {}).notified;
  const KIND = { resale: "رسالة إعادة بيع", loyal: "رسالة وفاء", gift: "إرسال الهدية" };
  function pill(t, cls) { return '<span class="cc-pill ' + (cls || "") + '">' + t + '</span>'; }
  function statusCell(c, sent, fl) {
    const o = [], s = sent[c.key], f = fl[c.key] || {};
    if (c.segments.includes("due")) o.push(pill("جاهز لإعادة الشراء", "ok"));
    if (s) o.push(pill("راسلتَه منذ " + Math.max(0, Math.floor((Date.now() - s) / SEND_DAY)) + " يوماً", "mut"));
    if (c.segments.includes("loyal")) { o.push(pill("وفي", "gold")); if (f.notified) o.push(pill("أُشعر", "mut")); if (giftOn()) o.push(f.rewarded ? pill("هدية مُنحت", "ok") : pill("لم تُمنح الهدية", "mut")); }
    return o.join("") || "—";
  }
  function actionCell(c) {
    const loyal = c.segments.includes("loyal");
    return '<button type="button" class="cc-btn" data-send="resale" data-k="' + esc(c.key) + '">إعادة بيع</button>' + (loyal ? ' <button type="button" class="cc-btn" data-send="loyal" data-k="' + esc(c.key) + '">وفاء</button>' + (giftOn() ? ' <button type="button" class="cc-btn" data-send="gift" data-k="' + esc(c.key) + '">هدية</button>' : "") : "");
  }
  function badge(list) {
    const a = A(); if (!a || !a.setBadge) return;
    try { const all = list || dataset(), fl = loyFlags(); a.setBadge("nb-customers", all.filter(c => c.segments.includes("due")).length + all.filter(c => c.segments.includes("loyal") && !(fl[c.key] || {}).notified).length); } catch (_) { }
  }
  function render() {
    const host = $("customers-app"); if (!host) return;
    const all = dataset(), prods = prodOptions(all), q = query.toLowerCase().trim();
    if (prodSel && !prods.some(p => p.key === prodSel)) prodSel = "";
    const rows = all.filter(c => (segment === "all" || c.segments.includes(segment)) && (!prodSel || c.dprods.has(prodSel)) && (!q || (c.name + " " + c.phone + " " + c.wilaya + " " + c.favorites.map(x => x[0]).join(" ")).toLowerCase().includes(q)))
      .sort((x, y) => sort === "orders" ? y.orders - x.orders || y.spend - x.spend : sort === "last" ? (new Date(y.last) - new Date(x.last)) : y.spend - x.spend);
    const names = [["all","الكل"],["due","جاهز لإعادة الشراء"],["loyal","وفي"],["new","جديد"],["repeat","متكرر"],["vip","VIP"],["inactive","خامل"],["risk","مخاطرة"],...(notes.segments || []).map(g => ["c:" + g.id, g.name])];
    const cnt = id => id === "all" ? all.length : all.filter(c => c.segments.includes(id)).length, sent = repSent(), fl = loyFlags();
    const pickedRows = rows.filter(c => picked.has(c.key)), pLoyal = pickedRows.filter(c => c.segments.includes("loyal"));
    const spendAll = all.reduce((n, c) => n + c.spend, 0), got = all.filter(c => c.delivered > 0).length;
    host.innerHTML = `<style>
      #customers-app{color:var(--text,#f5f7f4)}#customers-app .cc-toolbar,#customers-app .cc-filters,#customers-app .cc-bar{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.6rem 0}#customers-app .cc-toolbar>*,#customers-app .cc-filters>*,#customers-app .cc-bar>*{flex:0 0 auto;max-width:100%}#customers-app .cc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.6rem;margin:.7rem 0}
      #customers-app .cc-toolbar input,#customers-app .cc-toolbar select,#customers-app .cc-detail input,#customers-app .cc-detail textarea{min-height:40px;padding:.55rem .7rem;border:1px solid rgba(255,255,255,.17);border-radius:11px;background:rgba(255,255,255,.07);color:inherit}
      #customers-app .cc-toolbar input[type=number]{width:130px}#customers-app .cc-sel{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.7rem 0}#customers-app .cc-sel input,#customers-app .cc-sel select{min-height:40px;max-width:100%;box-sizing:border-box;padding:.55rem .7rem;border:1px solid rgba(255,255,255,.17);border-radius:11px;background:rgba(255,255,255,.07);color:inherit}#customers-app .cc-sel input[type=number]{width:110px}#customers-app .cc-sel label{display:flex;align-items:center;gap:.4rem}#customers-app .cc-btn{cursor:pointer;padding:.55rem .85rem;border-radius:12px;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.17);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 5px 14px rgba(0,0,0,.14);transition:.16s}
      #customers-app .cc-btn:hover{transform:translateY(-2px);background:rgba(93,180,114,.25)}#customers-app .cc-btn.on{background:rgba(99,190,118,.29);border-color:rgba(117,218,142,.55)}
      #customers-app table{width:100%;min-width:0;border-collapse:collapse}#customers-app th,#customers-app td{padding:.65rem .5rem;text-align:right;border-bottom:1px solid rgba(255,255,255,.1);white-space:normal;overflow-wrap:anywhere;vertical-align:top}#customers-app th{color:#cce8ce;font-size:.86rem}
      #customers-app tr[data-customer]{cursor:pointer}#customers-app tr[data-customer]:hover{background:rgba(255,255,255,.06)}#customers-app .cc-tag{display:inline-block;padding:.15rem .45rem;margin:.1rem;border-radius:999px;background:rgba(117,218,142,.16);font-size:.78rem}
      #customers-app .cc-kpi{padding:.7rem .95rem;border-radius:16px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14)}#customers-app .cc-kpi b{display:block;font-size:1.35rem;line-height:1.2}#customers-app .cc-kpi span{font-size:.78rem;opacity:.78}
      #customers-app .cc-pill{display:inline-block;padding:.12rem .5rem;margin:.08rem;border-radius:999px;font-size:.76rem;background:rgba(255,255,255,.1)}#customers-app .cc-pill.ok{background:rgba(99,190,118,.28)}#customers-app .cc-pill.gold{background:rgba(228,200,127,.3)}
      #customers-app .cc-overlay{position:fixed;inset:0;z-index:100020;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,8,5,.78);backdrop-filter:blur(7px)}#customers-app .cc-detail{width:min(760px,100%);max-height:88vh;overflow:auto;background:rgba(9,24,18,.985);border:1px solid rgba(255,255,255,.18);border-radius:20px;padding:1rem}
      #customers-app .cc-detail textarea{width:100%;min-height:90px;box-sizing:border-box}#customers-app .cc-detail input{box-sizing:border-box}#customers-app .cc-detail table{min-width:0}#customers-app .cc-muted{color:rgba(255,255,255,.64)}
      #customers-app .ms label{display:block;margin:.55rem 0 .15rem;font-weight:700;font-size:.86rem}#customers-app .ms textarea,#customers-app .ms input:not([type=checkbox]),#customers-app .ms select{width:100%;box-sizing:border-box;min-height:42px;padding:.55rem .7rem;border:1px solid rgba(255,255,255,.17);border-radius:11px;background:rgba(255,255,255,.07);color:inherit;font:inherit}#customers-app .ms textarea{min-height:120px}
      #customers-app .ms .cc-toks{display:flex;gap:.35rem;flex-wrap:wrap;margin:.35rem 0}#customers-app .ms pre{white-space:pre-wrap;padding:.6rem;border-radius:12px;background:rgba(127,127,127,.12);font:inherit;color:inherit;margin:.3rem 0}
      @media(max-width:640px){#customers-app th,#customers-app td{padding:.5rem .35rem}}
      #customers-app .cc-head{display:flex;align-items:baseline;gap:.4rem .8rem;flex-wrap:wrap}#customers-app .cc-head b{font-size:1.15rem;color:var(--green)}
      #customers-app .cc-panel{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1.4fr) minmax(0,1fr);gap:.5rem;align-items:center;margin:.7rem 0}#customers-app .cc-panel>*{min-width:0}#customers-app .cc-panel input,#customers-app .cc-panel select{width:100%;min-height:42px;box-sizing:border-box;padding:.5rem .7rem;border:1px solid rgba(255,255,255,.17);border-radius:12px;background:rgba(255,255,255,.07);color:inherit}#customers-app .cc-panel label{display:flex;align-items:center;gap:.4rem;white-space:nowrap}#customers-app .cc-vipf{margin-inline-start:auto;display:flex;align-items:center;gap:.4rem;white-space:nowrap}#customers-app .cc-vipf input{width:100px;min-height:38px;box-sizing:border-box;padding:.3rem .6rem;border:1px solid rgba(255,255,255,.17);border-radius:12px;background:rgba(255,255,255,.07);color:inherit}
      #customers-app .cc-sec{margin:.9rem 0 .25rem;font-size:.78rem;font-weight:800;opacity:.62}
      #customers-app .cc-filters .cc-btn,#customers-app .cc-toolbar .cc-btn{min-height:38px;padding:.35rem .8rem;font-size:.86rem}
      #customers-app .cc-bar{padding:.55rem .7rem;border-radius:14px;background:rgba(127,127,127,.09)}#customers-app .cc-bar .cc-count{font-weight:800}
      #customers-app .cc-t td.c-ord,#customers-app .cc-t td.c-spend,#customers-app .cc-t td.c-last{white-space:nowrap;overflow-wrap:normal}#customers-app .cc-t td{background:transparent}#customers-app .cc-t .cc-l{display:none}#customers-app .cc-t small{display:block;opacity:.7;font-size:.78rem}#customers-app .cc-t td.c-prod .cc-tag{margin:.1rem .1rem .1rem 0}#customers-app .cc-t td.c-act{white-space:normal}#customers-app .cc-t td.c-act .cc-btn{margin:.1rem}
      #customers-app .cc-rows{display:grid;gap:.5rem;margin-top:.5rem}#customers-app .cc-row{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .7rem;padding:.7rem .8rem;border:1px solid rgba(127,127,127,.22);border-radius:14px}#customers-app .cc-row>.grow{flex:1 1 160px;min-width:0;overflow-wrap:anywhere}#customers-app .cc-row select{width:100%;min-width:0}
      @media(max-width:900px){#customers-app .cc-panel{grid-template-columns:1fr 1fr}#customers-app .cc-panel #cc-search,#customers-app .cc-panel #cc-prod{grid-column:1/-1}
        #customers-app table.cc-t,#customers-app .cc-t tbody{display:block}#customers-app .cc-t thead{display:none}
        #customers-app .cc-t tr{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem .8rem;padding:.8rem .85rem;margin:.55rem 0;border:1px solid rgba(127,127,127,.24);border-radius:16px;background:rgba(127,127,127,.05)}
        #customers-app .cc-t td{display:block;padding:0;border:0;min-width:0}#customers-app .cc-t td.c-ck{flex:0 0 auto}#customers-app .cc-t td.c-name{flex:1 1 70%;font-size:1rem}
        #customers-app .cc-t td.c-ord,#customers-app .cc-t td.c-spend,#customers-app .cc-t td.c-last{flex:1 1 26%;padding:.35rem .5rem;border-radius:11px;background:rgba(127,127,127,.09);font-weight:700}#customers-app .cc-t .cc-l{display:block;font-weight:500;font-size:.72rem;opacity:.7}
        #customers-app .cc-t td.c-prod,#customers-app .cc-t td.c-st,#customers-app .cc-t td.c-act{flex:1 1 100%}#customers-app .cc-t td.c-st:empty,#customers-app .cc-t td.c-st.none{display:none}#customers-app .cc-t td.c-act .cc-btn{margin:.1rem .1rem .1rem .3rem}}
      @media(max-width:640px){#customers-app .cc-kpis{grid-template-columns:1fr 1fr;gap:.5rem}#customers-app .cc-kpi{padding:.55rem .7rem}#customers-app .cc-kpi b{font-size:1.1rem}}
    </style>
    <div class="card"><div class="cc-head"><b>العملاء</b><span class="cc-muted">${all.length} عميل حسب رقم الهاتف</span><label class="cc-muted cc-vipf" title="الزبون VIP إذا بلغ إنفاقه هذا الحد أو أتم 4 طلبات مسلّمة">حد VIP (دج) <input id="cc-threshold" type="number" min="0" step="1000" value="${threshold}" aria-label="حد الإنفاق لشريحة VIP"></label></div>
      <div class="cc-kpis"><div class="cc-kpi"><b>${cnt("due")}</b><span>جاهز لإعادة الشراء</span></div><div class="cc-kpi"><b>${cnt("loyal")}</b><span>زبون وفي</span></div><div class="cc-kpi"><b>${got}</b><span>استلموا طلباتهم</span></div><div class="cc-kpi"><b>${spendAll.toLocaleString("fr-DZ")} دج</b><span>مشتريات المسلَّم</span></div></div>
      <div class="cc-panel"><input id="cc-search" type="search" value="${esc(query)}" placeholder="بحث بالاسم أو الهاتف أو المنتج">
      <select id="cc-prod" aria-label="تصفية حسب المنتج"><option value="">كل المنتجات</option>${prods.map(p => `<option value="${esc(p.key)}" ${prodSel === p.key ? "selected" : ""}>${esc(p.title)} (${p.n})</option>`).join("")}</select>
      <select id="cc-sort" aria-label="ترتيب العملاء"><option value="spend" ${sort==="spend"?"selected":""}>الأعلى إنفاقاً</option><option value="orders" ${sort==="orders"?"selected":""}>الأكثر طلباً</option><option value="last" ${sort==="last"?"selected":""}>الأحدث طلباً</option></select></div>
      <div class="cc-filters">${names.map(([id,label])=>`<button type="button" class="cc-btn ${segment===id?"on":""}" data-seg="${id}">${label} <b>${cnt(id)}</b></button>`).join("")}</div>
      <div class="cc-toolbar"><button type="button" class="cc-btn" data-act="msgs">الرسائل والهدايا</button><button type="button" class="cc-btn" data-act="merge">دمج أسماء المنتجات</button><button type="button" class="cc-btn" data-act="segs">الشرائح المخصّصة</button><button type="button" class="cc-btn" data-act="csv">تصدير CSV</button><button type="button" class="cc-btn" data-act="copy">نسخ أرقام الشريحة</button><button type="button" class="cc-btn" data-act="import">استيراد CSV</button><input id="cc-file" type="file" accept=".csv,text/csv" hidden></div>
      <div class="cc-bar"><span class="cc-muted cc-count">${pickedRows.length} زبون محدَّد</span><button type="button" class="cc-btn" data-act="pickall">${rows.length && pickedRows.length === rows.length ? "إلغاء التحديد" : "تحديد كل النتائج"}</button>
        <button type="button" class="small" data-bulk="resale" ${pickedRows.length ? "" : "disabled"}>رسالة إعادة بيع (${pickedRows.length})</button><button type="button" class="small" data-bulk="loyal" ${pLoyal.length ? "" : "disabled"}>رسالة وفاء (${pLoyal.length})</button>${giftOn() ? `<button type="button" class="small" data-bulk="gift" ${pLoyal.length ? "" : "disabled"}>إرسال الهدية (${pLoyal.length})</button>` : ""}</div>
      <div class="cc-wrap"><table class="cc-t" data-nomc><thead><tr><th></th><th>العميل</th><th>الطلبات</th><th>الإنفاق</th><th>آخر طلب</th><th>المنتجات</th><th>الحالة</th><th>إرسال</th></tr></thead><tbody>${rows.length?rows.map(c=>{ const st = statusCell(c, sent, fl); return `<tr data-customer="${esc(c.key)}"><td class="c-ck"><input type="checkbox" data-pick="${esc(c.key)}" ${picked.has(c.key) ? "checked" : ""} style="width:auto" aria-label="تحديد"></td><td class="c-name"><b>${esc(c.name)}</b><small dir="ltr" style="text-align:right;white-space:nowrap">${esc(c.phone)}</small>${c.wilaya ? "<small>" + esc(c.wilaya) + "</small>" : ""}</td><td class="c-ord"><span class="cc-l">الطلبات</span>${c.orders}<small>${c.delivered} مسلّمة</small></td><td class="c-spend"><span class="cc-l">الإنفاق</span>${c.spend.toLocaleString("fr-DZ")} دج</td><td class="c-last"><span class="cc-l">آخر طلب</span>${esc(c.last?new Date(c.last).toLocaleDateString("fr-DZ"):"—")}</td><td class="c-prod">${c.favorites.length?c.favorites.slice(0,3).map(f=>`<span class="cc-tag">${esc(f[0])}</span>`).join("") + (c.favorites.length > 3 ? '<span class="cc-muted" title="' + esc(c.favorites.slice(3).map(f=>f[0]).join("، ")) + '">+' + (c.favorites.length - 3) + "</span>" : ""):"—"}</td><td class="c-st ${st === "—" ? "none" : ""}">${st}</td><td class="c-act">${actionCell(c)}</td></tr>`; }).join(""):`<tr><td colspan="8" class="cc-muted" style="text-align:center;padding:1.5rem">لا توجد نتائج</td></tr>`}</tbody></table></div>
    </div>`;
    badge(all);
    host.oninput = e => { if(e.target.id==="cc-search"){query=e.target.value;const p=e.target.selectionStart;render();const x=$("cc-search");x.focus();x.setSelectionRange(p,p);} };
    host.onchange = e => { const t = e.target;
      if (t.id === "cc-file") { const f=t.files[0]; t.value=""; if(f){const r=new FileReader();r.onload=()=>importPreview(String(r.result||""));r.readAsText(f);} return; }
      if (t.id === "cc-sort") { sort = t.value; render(); } else if (t.id === "cc-prod") { prodSel = t.value; picked.clear(); render(); }
      else if (t.id === "cc-threshold") { threshold = Math.max(0, Number(t.value) || 0); try { localStorage.setItem(THRESHOLD, String(threshold)); } catch (_) { } render(); }
      else if (t.dataset.pick != null) { if (t.checked) picked.add(t.dataset.pick); else picked.delete(t.dataset.pick); render(); } };
    if (view === "msgs") return renderMsgs(host, all);
    host.onclick = e => {
      const s = e.target.closest("[data-send]"); if (s) { e.stopPropagation(); const c = all.find(x => x.key === s.dataset.k); if (c) act(s.dataset.send, c).then(render); return; }
      if (e.target.closest("[data-pick]")) { e.stopPropagation(); return; }
      const bk = e.target.closest("[data-bulk]"); if (bk) { const k = bk.dataset.bulk, list = k === "resale" ? pickedRows : pLoyal; if (list.length) sendQueue(k, list); return; }
      const b = e.target.closest("[data-act],[data-seg],[data-customer]"); if(!b)return;
      if(b.dataset.seg){segment=b.dataset.seg;picked.clear();render();} else if(b.dataset.act==="msgs"){view="msgs";render();} else if(b.dataset.act==="merge") mergeEditor(); else if(b.dataset.act==="pickall"){ if (rows.length && pickedRows.length === rows.length) rows.forEach(c => picked.delete(c.key)); else rows.forEach(c => picked.add(c.key)); render(); }
      else if(b.dataset.act==="csv") exportCsv(rows); else if(b.dataset.act==="copy") copyPhones(rows); else if(b.dataset.act==="segs") segEditor(); else if(b.dataset.act==="import") { const f=$("cc-file"); if(f) f.click(); }
      else if(b.dataset.customer) detail(b.dataset.customer);
    };
  }
  /* طابور الإرسال: كل نقرة تفتح واتساب برسالة زبون واحد (لا نوافذ متعددة دفعة واحدة)؛ والمُرسَل يُعرف من حالة الزبون نفسها فلا يتكرّر */
  function sendQueue(kind, list) {
    const since = Date.now() - 1000, mine = new Set();
    const draw = () => {
      const n = list.filter(r => mine.has(r.key)).length;
      m.querySelector("#sq-body").innerHTML = `<p class="cc-muted">أُرسل ${n} من ${list.length}</p><div class="cc-rows">${list.map(r => `<div class="cc-row"><div class="grow"><b>${esc(r.name || "—")}</b> <small dir="ltr" class="cc-muted">${esc(r.phone)}</small><div class="cc-muted">${esc(candidate(r).product)}</div></div>${mine.has(r.key) ? '<span class="cc-pill ok">أُرسل</span>' : `<button type="button" class="cc-btn" data-sq="${esc(r.key)}">إرسال</button>`}</div>`).join("")}</div>`;
      const nb = m.querySelector("#sq-next"); if (nb) nb.disabled = n >= list.length;
    }, open = r => { mine.add(r.key); const p = act(kind, r); draw(); p.then(() => { try { badge(); } catch (_) { } }); };
    const m = overlay('<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">' + KIND[kind] + '</h3><button class="cc-btn" data-x>إغلاق</button></div><div style="margin:.6rem 0"><button type="button" class="small" id="sq-next">إرسال للزبون التالي</button></div><div id="sq-body"></div>');
    m.addEventListener("click", e => { const b = e.target.closest("[data-sq]"); if (b) { const r = list.find(x => x.key === b.dataset.sq); if (r && !mine.has(r.key)) open(r); return; } if (e.target.closest("#sq-next")) { const r = list.find(x => !mine.has(x.key)); if (r) open(r); } });
    m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-x]")) render(); });
    draw();
  }
  /* ── الرسائل والهدايا: رسالة إعادة البيع، رسالة الزبون الوفي، الهدية ── */
  const TOK_R = [["name","الاسم"],["product","المنتج"],["link","رابط المنتج"],["code","الكود"],["offer","وصف العرض"],["days","صلاحية الكود"],["register","دعوة التسجيل"]];
  const TOK_L = [["name","الاسم"],["orders","عدد الطلبات"],["reward","المكافأة"]], TOK_G = [["name","الاسم"],["orders","عدد الطلبات"],["gift","الهدية"]];
  const toks = (id, list) => '<div class="cc-toks">' + list.map(t => `<button type="button" class="cc-btn" data-ins="${id}" data-tok="{${t[0]}}">${t[1]}</button>`).join("") + "</div>";
  function renderMsgs(host, all) {
    const a = A(), R = Object.assign(a.repeatDefaults(), a.repeat || {}), L = Object.assign(a.loyaltyDefaults(), a.loyalty || {});
    const box = document.createElement("div"), st = host.querySelector("style");
    box.innerHTML = `<div class="card ms"><div style="display:flex;align-items:center;gap:.7rem;flex-wrap:wrap"><b style="color:var(--green)">الرسائل والهدايا</b><span class="cc-muted">ثلاث رسائل جاهزة لزبائنك تُرسَل من قائمة العملاء بنقرة</span><span style="flex:1"></span><button type="button" class="cc-btn" data-ms="back">← رجوع إلى العملاء</button></div></div>
    <div class="card ms"><h4 style="margin:0 0 .2rem">رسالة إعادة البيع</h4><p class="cc-muted" style="margin:0">تُرسَل لزبون استلم طلبه ليعيد الشراء، وتتضمن كود تخفيض خاصاً به.</p>
      <label for="ms-rmsg">نص الرسالة</label><textarea id="ms-rmsg" rows="6">${esc(R.message || a.repeatMsgDefault())}</textarea>${toks("ms-rmsg", TOK_R)}
      <div class="grid2"><div><label for="ms-rtype">نوع الخصم</label><select id="ms-rtype"><option value="percent" ${R.type==="percent"?"selected":""}>نسبة %</option><option value="fixed" ${R.type==="fixed"?"selected":""}>مبلغ ثابت (دج)</option><option value="freeship" ${R.type==="freeship"?"selected":""}>توصيل مجاني</option></select></div><div><label for="ms-rval">القيمة</label><input id="ms-rval" type="number" min="0" value="${esc(R.value)}"></div>
      <div><label for="ms-rmin">أول تذكير بعد (أيام من تاريخ الطلب)</label><input id="ms-rmin" type="number" min="1" value="${esc(R.minDays)}"></div><div><label for="ms-rmax">آخر موعد للتذكير (أيام)</label><input id="ms-rmax" type="number" min="1" value="${esc(R.maxDays)}"></div><div><label for="ms-rdays">صلاحية الكود (أيام)</label><input id="ms-rdays" type="number" min="1" value="${esc(R.validDays)}"></div></div>
      <label style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" id="ms-rinv" ${R.invite !== false ? "checked" : ""} style="width:auto"> دعوة الزبون للتسجيل في الموقع تلقائياً</label>
      <div class="cc-muted">معاينة</div><pre id="ms-rprev"></pre><button type="button" class="small" data-ms="saveR">حفظ رسالة إعادة البيع</button></div>
    <div class="card ms"><h4 style="margin:0 0 .2rem">رسالة الزبون الوفي</h4><p class="cc-muted" style="margin:0">تُرسَل لمن أتمّ العدد المحدَّد من الطلبات المسلَّمة شكراً على وفائه.</p>
      <label for="ms-lth">عدد الطلبات المسلَّمة ليصبح الزبون وفياً</label><input id="ms-lth" type="number" min="1" value="${esc(L.threshold)}">
      <label for="ms-lmsg">نص الرسالة</label><textarea id="ms-lmsg" rows="5">${esc(L.message)}</textarea>${toks("ms-lmsg", TOK_L)}<div class="cc-muted">معاينة</div><pre id="ms-lprev"></pre></div>
    <div class="card ms"><h4 style="margin:0 0 .2rem">الهدية</h4><p class="cc-muted" style="margin:0">مكافأة الزبون الوفي ورسالة إرسالها إليه.</p>
      <label for="ms-gtype">نوع الهدية</label><select id="ms-gtype"><option value="none" ${L.reward==="none"?"selected":""}>بدون هدية</option><option value="points" ${L.reward==="points"?"selected":""}>نقاط</option><option value="discount" ${L.reward==="discount"?"selected":""}>تخفيض على الطلب القادم</option><option value="gift" ${L.reward==="gift"?"selected":""}>هدية</option></select>
      <div id="ms-gpts" ${L.reward==="points"?"":"hidden"}><label for="ms-gper">نقطة واحدة لكل ... دج من المشتريات</label><input id="ms-gper" type="number" min="1" value="${esc(L.pointsPer)}"></div>
      <div id="ms-gpct" ${L.reward==="discount"?"":"hidden"}><label for="ms-gpc">نسبة التخفيض %</label><input id="ms-gpc" type="number" min="1" max="100" value="${esc(L.percent)}"></div>
      <div id="ms-ggift" ${L.reward==="gift"?"":"hidden"}><label for="ms-gdesc">وصف الهدية</label><input id="ms-gdesc" value="${esc(L.gift || "")}" placeholder="مثال: عينة مجانية من منتج جديد"></div>
      <label for="ms-gmsg">رسالة الهدية</label><textarea id="ms-gmsg" rows="5">${esc(L.giftMessage || a.loyaltyDefaults().giftMessage)}</textarea>${toks("ms-gmsg", TOK_G)}<div class="cc-muted">معاينة</div><pre id="ms-gprev"></pre>
      <button type="button" class="small" data-ms="saveL">حفظ رسالة الوفاء والهدية</button></div>`;
    host.innerHTML = ""; if (st) host.appendChild(st); host.appendChild(box);
    const v = id => { const e = $(id); return e ? e.value : ""; }, n = (id, d) => { const x = Number(v(id)); return v(id) !== "" && isFinite(x) ? x : d; };
    const readR = () => ({ minDays: Math.max(1, n("ms-rmin", 21)), maxDays: Math.max(1, n("ms-rmax", 90)), code: String(R.code || ""), validDays: Math.max(1, n("ms-rdays", 14)), type: v("ms-rtype"), value: n("ms-rval", 0), invite: $("ms-rinv").checked, message: v("ms-rmsg") });
    const readL = () => ({ threshold: Math.max(1, n("ms-lth", 3)), reward: v("ms-gtype"), percent: Math.min(100, Math.max(1, n("ms-gpc", 10))), pointsPer: Math.max(1, n("ms-gper", 100)), gift: v("ms-gdesc").trim(), notify: true, message: v("ms-lmsg"), giftMessage: v("ms-gmsg") });
    const sample = k => all.find(c => c.segments.includes(k)) || all.find(c => c.delivered > 0) || all[0];
    const prev = () => {
      const dl = readL(), keep = a.loyalty; a.loyalty = Object.assign({}, a.loyalty || {}, dl);
      const keepR = a.repeat; a.repeat = Object.assign({}, a.repeat || {}, readR());
      try {
        const cr = sample("due"), cl = sample("loyal"), pr = $("ms-rprev"), pl = $("ms-lprev"), pg = $("ms-gprev");
        if (pr) pr.textContent = cr ? resaleText(cr, "BACK-XXXXXX", v("ms-rmsg")) : "لا يوجد زبائن بعد لمعاينة الرسالة.";
        if (pl) pl.textContent = cl ? loyalText(v("ms-lmsg"), cl) : "لا يوجد زبائن بعد لمعاينة الرسالة.";
        if (pg) pg.textContent = cl ? loyalText(v("ms-gmsg"), cl) : "لا يوجد زبائن بعد لمعاينة الرسالة.";
      } catch (_) { }
      a.loyalty = keep; a.repeat = keepR;
    };
    prev();
    host.oninput = e => { if (/^ms-/.test(e.target.id || "")) prev(); };
    host.onchange = e => { if (e.target.id === "ms-gtype") { const t = e.target.value; $("ms-gpts").hidden = t !== "points"; $("ms-gpct").hidden = t !== "discount"; $("ms-ggift").hidden = t !== "gift"; } prev(); };
    host.onclick = async e => {
      const i = e.target.closest("[data-ins]"); if (i) { const ta = $(i.dataset.ins), tk = i.dataset.tok, s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, en = ta.selectionEnd == null ? s : ta.selectionEnd; ta.value = ta.value.slice(0, s) + tk + ta.value.slice(en); ta.focus(); ta.setSelectionRange(s + tk.length, s + tk.length); prev(); return; }
      const b = e.target.closest("[data-ms]"); if (!b) return; const k = b.dataset.ms;
      if (k === "back") { view = "list"; render(); }
      else if (k === "saveR") { await a.saveRepeat(false, readR()); }
      else if (k === "saveL") { await a.saveLoyalty(readL()); }
    };
  }
  /* ── دمج أسماء المنتجات: كل تسمية غير مطابقة لمنتج من المتجر تُدمج في منتج واحد ── */
  function mergeEditor() {
    const a = A(), all = dataset(), P = ((a && a.products) || []).filter(p => p && p.title), groups = lastCanon ? [...lastCanon.groups.values()].sort((x, y) => y.names.size - x.names.size || x.title.localeCompare(y.title)) : [], un = groups.filter(g => !g.slug);
    const optsFor = g => '<option value="">منتج مستقل</option><optgroup label="منتجات المتجر">' + P.map(p => `<option value="p:${esc(p.slug)}">${esc(p.title)}</option>`).join("") + '</optgroup>' + (un.length > 1 ? '<optgroup label="تسميات أخرى">' + un.filter(x => x.key !== g.key).map(x => `<option value="${esc(x.key)}">${esc(x.title)}</option>`).join("") + '</optgroup>' : "");
    const m = overlay('<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">دمج أسماء المنتجات</h3><button class="cc-btn" data-x>إغلاق</button></div><p class="cc-muted">المنتج الذي تعدّدت تسمياته في الطلبات يُجمَع تحت اسم واحد. التسميات المطابقة لمنتج من متجرك تُدمج تلقائياً، وما لم يُطابَق يمكنك دمجه في منتج بنفسك.</p>'
      + (groups.length ? '<div class="cc-rows">' + groups.map(g => `<div class="cc-row"><div class="grow"><b>${esc(g.title)}</b>${g.slug ? ' <span class="cc-pill ok">منتج من المتجر</span>' : ""}<div>${[...g.names.keys()].map(x => `<span class="cc-tag">${esc(x)}</span>`).join("")}</div></div>${g.slug ? "" : `<div style="flex:1 1 100%"><select data-mg="${esc(g.key)}" aria-label="دمج في">${optsFor(g)}</select></div>`}</div>`).join("") + '</div>' : '<p class="cc-muted">لا توجد منتجات في الطلبات بعد.</p>')
      + '<div style="margin-top:.7rem"><button class="small" id="mg-save">حفظ الدمج</button></div>');
    const al = notes.aliases || {};
    m.querySelectorAll("[data-mg]").forEach(s => { const g = groups.find(x => x.key === s.dataset.mg), cur = g && [...g.names.keys()].map(x => al[x]).find(Boolean); if (cur) s.value = cur; });
    const sv = m.querySelector("#mg-save"); if (sv) sv.onclick = async () => {
      const next = Object.assign({}, al);
      m.querySelectorAll("[data-mg]").forEach(s => { const g = groups.find(x => x.key === s.dataset.mg); if (!g) return; [...g.names.keys()].forEach(x => { if (s.value) next[x] = s.value; else delete next[x]; }); });
      try { const nn = Object.assign({}, notes, { aliases: next }); await persist(nn, "دمج أسماء المنتجات"); notes = nn; m.remove(); render(); toast("تم حفظ الدمج"); } catch (e) { toast("تعذّر الحفظ: " + (e.message || "")); }
    };
  }
  function csvCell(v) { return '"' + String(v == null ? "" : v).replace(/"/g,'""') + '"'; }
  function exportCsv(rows) {
    const data=[["phone","name","wilaya","orders","delivered","failed","spend","average","first_order","last_order","segments","favorite_products"],...rows.map(c=>[c.phone,c.name,c.wilaya,c.orders,c.delivered,c.failed,c.spend,Math.round(c.average),c.first,c.last,c.segments.join("|"),c.favorites.map(x=>x[0]+" x"+x[1]).join("; ")])];
    const blob=new Blob(["\uFEFF"+data.map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="customers-"+new Date().toISOString().slice(0,10)+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  async function copyPhones(rows) { const text=[...new Set(rows.map(c=>c.phone))].join("\n"); try{await navigator.clipboard.writeText(text);toast("✅ نُسخت "+rows.length+" أرقام");}catch(_){prompt("انسخ الأرقام:",text);} }
  function detail(key) {
    const c=counts().find(x=>x.key===key); if(!c)return;
    selected=key; const saved=notes.notes[key]||{tags:[],note:""}, tags=Array.isArray(saved.tags)?saved.tags:[];
    const modal=document.createElement("div");modal.className="cc-overlay";modal.innerHTML=`<section class="cc-detail" role="dialog" aria-modal="true" aria-label="تفاصيل العميل"><div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><h3 style="margin:.2rem 0;color:#cce8ce">${esc(c.name)}</h3><span dir="ltr">${esc(c.phone)}</span><span style="margin-inline-start:auto"><button class="cc-btn" data-modal="wa">واتساب</button> <button class="cc-btn" data-modal="orders">فتح الطلبات</button> <button class="cc-btn" data-modal="export" title="ملف بكل ما نملكه عن هذا الزبون (طلب الاطلاع على البيانات)">⬇️ بيانات الزبون</button> <button class="cc-btn" data-modal="erase" title="محو رقمه من السلال المتروكة">🧹 محو من السلال</button> <button class="cc-btn" data-modal="close" aria-label="إغلاق">إغلاق</button></span></div>
      <p class="cc-muted">${esc(c.wilaya||"—")} · ${c.orders} طلب · ${c.delivered} مسلّمة · إنفاق ${c.spend.toLocaleString("fr-DZ")} دج · متوسط ${Math.round(c.average).toLocaleString("fr-DZ")} دج</p>
      <div class="grid2"><label>الوسوم (مفصولة بفاصلة)<input id="cc-tags" style="display:block;width:100%;margin-top:.35rem" value="${esc(tags.join(", "))}"></label><label>ملاحظة<textarea id="cc-note">${esc(saved.note||"")}</textarea></label></div>
      <div style="margin:.7rem 0"><button class="cc-btn" data-modal="save">حفظ الوسوم والملاحظة</button> <span id="cc-save-msg" class="cc-muted"></span></div>
      <h4>المنتجات المفضلة</h4><p>${c.favorites.length?c.favorites.map(([n,q])=>`${esc(n)} × ${q}`).join(" · "):"—"}</p><h4>سجل الطلبات</h4><div class="cc-rows">${c.history.map(o=>`<div class="cc-row"><div class="grow"><b>#${esc(o.id||"—")}</b> <span class="cc-muted" style="white-space:nowrap">${esc(o.date?new Date(o.date).toLocaleDateString("fr-DZ"):"—")}</span> <span class="cc-pill">${esc(o.status||"—")}</span><div>${parseItems(o).map(i=>`${esc(i.title)} × ${i.qty}`).join("، ")}</div></div><b style="white-space:nowrap">${(Number(o.total)||0).toLocaleString("fr-DZ")} دج</b></div>`).join("")}</div></section>`;
    $("customers-app").appendChild(modal); modal.onclick=async e=>{if(e.target===modal||e.target.closest('[data-modal="close"]')){modal.remove();return;}const b=e.target.closest("[data-modal]");if(!b)return;
      if(b.dataset.modal==="wa"){const d=c.phone.replace(/\D/g,"");window.open("https://wa.me/"+(d.startsWith("0")?"213"+d.slice(1):d.startsWith("213")?d:"213"+d),"_blank","noopener");}
      if(b.dataset.modal==="orders"){const nav=[...document.querySelectorAll(".nav-btn")].find(x=>(x.getAttribute("onclick")||"").includes("'orders'"));if(nav)nav.click();const q=$("order-filter-q");if(q){q.value=c.phone;try{A().applyOrderFilters();}catch(_){}}modal.remove();}
      if(b.dataset.modal==="export"){const data={exported_at:new Date().toISOString(),name:c.name,phone:c.phone,wilaya:c.wilaya||"",tags,note:saved.note||"",orders:c.history.map(o=>({id:o.id,date:o.date,status:o.status,total:o.total,items:parseItems(o).map(i=>i.title+" x"+i.qty),address:[o.wilaya,o.commune].filter(Boolean).join(" / ")}))},u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="customer-"+c.phone+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
      if(b.dataset.modal==="erase"){if(!confirm("محو رقم هذا الزبون من قائمة السلال المتروكة؟"))return;const r=typeof AdminCarts!=="undefined"?await AdminCarts.call("DELETE","/v1/carts/phone/"+encodeURIComponent(c.phone)):null;toast(r&&r.ok?"✅ مُحي ("+((r.j&&r.j.removed)||0)+")":"⚠️ الخدمة غير متاحة على هذا الموقع");}
      if(b.dataset.modal==="save"){
        try{await saveNote(key,$("cc-tags").value.split(",").map(x=>x.trim()).filter(Boolean),$("cc-note").value);const m=$("cc-save-msg");if(m)m.textContent="تم الحفظ";render();setTimeout(()=>detail(key),0);}catch(err){const m=$("cc-save-msg");if(m)m.textContent="تعذّر الحفظ: "+err.message;}
      }
    };
  }
  async function load() {
    try{threshold=Math.max(0,Number(localStorage.getItem(THRESHOLD))||20000);}catch(_){}
    let hasLocal=false;try{const raw=localStorage.getItem(LS);if(raw){notes=JSON.parse(raw)||{notes:{}};hasLocal=true;}}catch(_){}
    const a=A(), configured=typeof PHPAPI!=="undefined"&&PHPAPI.on()||(a&&typeof GH!=="undefined"&&GH.cfg&&GH.cfg()?.token);
    if(configured){try{const f=await GH.getFile(FILE);sha=f.sha;const remote=JSON.parse(decodeURIComponent(escape(atob((f.content||"").replace(/\n/g,"")))));if(remote&&remote.notes)notes=remote;}catch(_){sha=undefined;}}
    else if(!hasLocal){try{const r=await fetch(FILE+"?t="+Date.now(),{cache:"no-store"});if(r.ok){const j=await r.json();if(j&&j.notes)notes=j;}}catch(_){} }
    try{localStorage.setItem(LS,JSON.stringify(notes));}catch(_){}
  }
  async function persist(next, msg) {
    if (window.AdminRoles && AdminRoles.isReadOnly()) throw new Error("عرض فقط — التعديل للمالك");
    const a=A(), configured=typeof PHPAPI!=="undefined"&&PHPAPI.on()||(a&&typeof GH!=="undefined"&&GH.cfg&&GH.cfg()?.token), json=JSON.stringify(next,null,2);
    if(configured){const b64=btoa(unescape(encodeURIComponent(json))),res=await GH.putFile(FILE,b64,sha,msg || "حفظ ملاحظات العملاء والوسوم");sha=res&&res.content?res.content.sha:sha;}
    else localStorage.setItem(LS,json);
  }
  async function saveNote(key,tags,note){const next={...notes,notes:{...(notes.notes||{}),[key]:{tags:[...new Set((tags||[]).map(x=>String(x).trim()).filter(Boolean))],note:String(note||"").trim()}}};await persist(next);notes=next;return clone(next.notes[key]);}
  function overlay(html) {
    const m = document.createElement("div"); m.className = "cc-overlay"; m.innerHTML = '<section class="cc-detail" role="dialog" aria-modal="true">' + html + '</section>';
    $("customers-app").appendChild(m); m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-x]")) m.remove(); }); return m;
  }
  function condText(k) { const o = []; if (num(k.spendMin) != null) o.push("إنفاق ≥ " + k.spendMin); if (num(k.ordersMin) != null) o.push("طلبات ≥ " + k.ordersMin); if (num(k.inactiveDays) != null) o.push("آخر طلب منذ ≥ " + k.inactiveDays + " يوم"); if (num(k.failRateMin) != null) o.push("فشل ≥ " + k.failRateMin + "%"); if (k.wilaya) o.push("ولاية: " + k.wilaya); if (k.tag) o.push("وسم: " + k.tag); return o.join(" + ") || "—"; }
  function segEditor(editId) {
    const segs = notes.segments || [], cur = segs.find(g => g.id === editId) || { cond:{} }, k = cur.cond || {};
    const m = overlay('<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">⚙ الشرائح المخصّصة</h3><button class="cc-btn" data-x>إغلاق</button></div><p class="cc-muted">كل الشروط المملوءة يجب أن تتحقق معاً. اتركها فارغة لتجاهلها.</p>'
      + (segs.length ? '<div>' + segs.map(g => '<div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.3rem 0"><b>' + esc(g.name) + '</b><span class="cc-muted">' + esc(condText(g.cond)) + '</span><button class="cc-btn" data-edit="' + esc(g.id) + '">تعديل</button><button class="cc-btn" data-del="' + esc(g.id) + '">حذف</button></div>').join("") + '</div>' : '')
      + '<h4>' + (editId ? "تعديل الشريحة" : "شريحة جديدة") + '</h4><div class="grid2"><label>الاسم<input id="sg-name" value="' + esc(cur.name || "") + '"></label><label>إجمالي الإنفاق ≥ (دج)<input id="sg-sp" type="number" min="0" value="' + esc(k.spendMin ?? "") + '"></label><label>عدد الطلبات ≥<input id="sg-oc" type="number" min="0" value="' + esc(k.ordersMin ?? "") + '"></label><label>آخر طلب منذ ≥ (يوم)<input id="sg-dy" type="number" min="0" value="' + esc(k.inactiveDays ?? "") + '"></label><label>نسبة الفشل ≥ (%)<input id="sg-fr" type="number" min="0" max="100" value="' + esc(k.failRateMin ?? "") + '"></label><label>الولاية<input id="sg-w" value="' + esc(k.wilaya || "") + '"></label><label>الوسم<input id="sg-t" value="' + esc(k.tag || "") + '"></label></div><div style="margin-top:.7rem"><button class="cc-btn" id="sg-save">' + (editId ? "حفظ التعديل" : "إضافة الشريحة") + '</button> <span id="sg-msg" class="cc-muted"></span></div>');
    m.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { m.remove(); segEditor(b.dataset.edit); });
    m.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (!confirm("حذف الشريحة؟")) return; try { const next = { ...notes, segments:(notes.segments || []).filter(g => g.id !== b.dataset.del) }; await persist(next, "حذف شريحة عملاء"); notes = next; if (segment === "c:" + b.dataset.del) segment = "all"; m.remove(); render(); segEditor(); } catch (e) { toast("تعذّر الحذف: " + (e.message || "")); } });
    m.querySelector("#sg-save").onclick = async () => {
      const g = x => m.querySelector(x).value.trim(), name = g("#sg-name"), cond = { spendMin:g("#sg-sp"), ordersMin:g("#sg-oc"), inactiveDays:g("#sg-dy"), failRateMin:g("#sg-fr"), wilaya:g("#sg-w"), tag:g("#sg-t") };
      Object.keys(cond).forEach(x => { if (cond[x] === "") delete cond[x]; });
      if (!name) { toast("أدخل اسم الشريحة"); return; }
      if (!Object.keys(cond).length) { toast("أضف شرطاً واحداً على الأقل"); return; }
      const list = (notes.segments || []).slice(), id = editId || "s" + Date.now().toString(36), item = { id, name, cond };
      const i = list.findIndex(x => x.id === id); if (i >= 0) list[i] = item; else list.push(item);
      try { const next = { ...notes, segments:list }; await persist(next, "حفظ شريحة عملاء"); notes = next; m.remove(); render(); toast("تم حفظ الشريحة"); } catch (e) { toast("تعذّر الحفظ: " + (e.message || "")); }
    };
  }
  function parseCsv(text) {
    const out = []; let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i]; if (q && c === '"' && text[i+1] === '"') { f += '"'; i++; } else if (c === '"') q = !q; else if ((c === "," || c === ";") && !q) { row.push(f); f = ""; } else if ((c === "\n" || c === "\r") && !q) { if (c === "\r" && text[i+1] === "\n") i++; row.push(f); f = ""; if (row.some(x => x.trim())) out.push(row); row = []; } else f += c; }
    row.push(f); if (row.some(x => x.trim())) out.push(row); return out;
  }
  let importRows = [];
  function importPreview(text) {
    const rows = parseCsv(text.replace(/^\uFEFF/, "")); if (!rows.length) { toast("الملف فارغ"); return; }
    const head = rows[0].map(x => x.trim().toLowerCase()), find = (...ns) => head.findIndex(h => ns.includes(h)), hasHead = find("phone","هاتف","tel","mobile","téléphone","telephone") >= 0;
    const ip = hasHead ? find("phone","هاتف","tel","mobile","téléphone","telephone") : 1, inm = hasHead ? find("name","اسم","الاسم","nom") : 0, it = hasHead ? find("tags","وسوم","tag","الوسوم") : 2, iw = hasHead ? find("wilaya","ولاية","الولاية") : -1;
    const existing = new Set(enrich(aggregate(ALL(A() || {}), (A() || {}).products || [], (A() || {}).blacklist || [], threshold)).filter(c => !c.imported).map(c => c.key)), seen = new Set(), res = { add:[], merge:[], invalid:0, dup:0 };
    rows.slice(hasHead ? 1 : 0).forEach(r => {
      const key = phone(r[ip] || ""); if (!/^0\d{8,9}$/.test(key)) { res.invalid++; return; }
      if (seen.has(key)) { res.dup++; return; } seen.add(key);
      const item = { key, name:(r[inm] || "").trim(), wilaya:iw >= 0 ? (r[iw] || "").trim() : "", tags:(r[it] || "").split(/[|،]/).map(x => x.trim()).filter(Boolean) };
      (existing.has(key) || (notes.imported || {})[key] ? res.merge : res.add).push(item);
    });
    importRows = res.add.concat(res.merge);
    const m = overlay('<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">⬆ معاينة الاستيراد</h3><button class="cc-btn" data-x>إلغاء</button></div><p>' + res.add.length + ' عميل جديد · ' + res.merge.length + ' موجود (تُدمج وسومه فقط) · ' + res.invalid + ' رقم غير صالح · ' + res.dup + ' مكرّر في الملف</p><p class="cc-muted">الأعمدة: اسم، هاتف، وسوم (مفصولة بـ | )، ولاية اختيارية. لا تُعدَّل الطلبات.</p><div class="cc-wrap" style="max-height:40vh;overflow-y:auto"><table data-nomc><thead><tr><th>الهاتف</th><th>الاسم</th><th>الوسوم</th><th></th></tr></thead><tbody>' + importRows.slice(0, 50).map(x => '<tr><td dir="ltr">' + esc(x.key) + '</td><td>' + esc(x.name || "—") + '</td><td>' + esc(x.tags.join(", ") || "—") + '</td><td>' + (res.merge.includes(x) ? "دمج" : "جديد") + '</td></tr>').join("") + '</tbody></table></div><div style="margin-top:.7rem"><button class="cc-btn" id="im-ok" ' + (importRows.length ? "" : "disabled") + '>تطبيق الاستيراد (' + importRows.length + ')</button></div>');
    m.querySelector("#im-ok").onclick = async () => {
      const imp = { ...(notes.imported || {}) }, nn = { ...(notes.notes || {}) };
      importRows.forEach(x => {
        if (res.add.includes(x)) imp[x.key] = { name:x.name, phone:x.key, wilaya:x.wilaya };
        else if (imp[x.key]) { if (!imp[x.key].name && x.name) imp[x.key].name = x.name; }
        if (x.tags.length) { const old = nn[x.key] || { tags:[], note:"" }; nn[x.key] = { ...old, tags:[...new Set([...(old.tags || []), ...x.tags])] }; }
      });
      try { const next = { ...notes, imported:imp, notes:nn }; await persist(next, "استيراد عملاء CSV"); notes = next; m.remove(); render(); toast("تم استيراد " + importRows.length + " عميل"); } catch (e) { toast("تعذّر الاستيراد: " + (e.message || "")); }
    };
  }
  function init() {
    if(initialized)return; const a=A(); if(!a||!Array.isArray(a.orders))return setTimeout(init,250);
    initialized=true; try{threshold=Math.max(0,Number(localStorage.getItem(THRESHOLD))||20000);}catch(_){}
    const oldTab=a.tab; a.tab=function(t,btn){
      /* «إعادة الشراء» و«الزبائن الأوفياء» صارتا جزءاً من هذه الصفحة: أي استدعاء قديم (بحث/صوت/رابط) يفتحها مع الشريحة المناسبة */
      if(t==="repeat"||t==="loyalty"){ segment = t==="repeat" ? "due" : "loyal"; view = "list"; picked.clear(); t = "customers"; btn = null; arguments[0] = t; arguments[1] = btn; }
      if(t!=="customers")$("tab-customers")?.classList.add("hidden");const r=oldTab.apply(this,arguments);if(t==="customers"){$("tab-customers")?.classList.remove("hidden");render();}return r;};
    let bt=0; const later=()=>{ clearTimeout(bt); bt=setTimeout(()=>{ try{ badge(); }catch(_){} },700); };
    const oldAll=a.renderAll; if(oldAll)a.renderAll=function(){const r=oldAll.apply(this,arguments);const t=$("tab-customers");if(t&&!t.classList.contains("hidden"))render();else later();return r;};
    load().then(()=>{ render(); later(); }); window.addEventListener("storage",e=>{if(e.key===LS){try{notes=JSON.parse(e.newValue)||{notes:{}};render();}catch(_){}}});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  return { productGroups, aggregate, enrich, matchSeg, render, badge, canonizer, normName, state: () => ({ view, product: prodSel, segment, picked: [...picked] }), open:detail, reload:load, saveNote, get notes(){return clone(notes);}, get threshold(){return threshold;} };
})();
window.AdminCustomers = AdminCustomers;
