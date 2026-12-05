/* Customers tab: derived from existing orders; only notes/tags are persisted. */
const AdminCustomers = (() => {
  const FILE = "assets/data/customers.json", LS = "alyssum_customers_notes", THRESHOLD = "alyssum_customers_vip_threshold";
  const $ = id => document.getElementById(id), esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const clone = x => JSON.parse(JSON.stringify(x));
  let notes = { notes:{} }, sha, segment = "all", query = "", sort = "spend", selected = null, threshold = 20000, initialized = false, prodSel = "", picked = new Set();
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
      const amts = []; String(o.items || "").split(/\n/).forEach(l => { if (/^(.+?)\s*×\s*(\d+)\s*=/.test(l)) { const m = l.match(/=\s*([\d\s\u00a0.,]*\d)/); amts.push(m ? (Number(m[1].replace(/[^\d]/g, "")) || 0) : 0); } });
      return raws.map((it, i) => {
        const raw = nz(it.title), qty = Number(it.qty) || 1, sl = can[i] && can[i].slug, p = sl && bySlug(sl);
        const r = p ? { key: "p:" + p.slug, title: p.title, slug: p.slug } : resolve(raw); if (!r || !raw) return null;
        reg(r.key, r.title, r.slug, raw, qty); return { key: r.key, qty, amt: amts[i] || 0 };
      }).filter(Boolean);
    }
    function finish() { groups.forEach(g => { if (g.slug) return; let best = ""; g.names.forEach((q, nm) => { if (!best || q > g.names.get(best)) best = nm; }); g.title = best || g.title; }); }
    return { items, groups, finish, title: k => (groups.get(k) || {}).title || "" };
  }
  let lastCanon = null;
  const loyalSpend = () => { const a = A(); return Math.max(0, Number(a && a.loyalty && a.loyalty.minSpend) || 0); };
  const loyalOn = () => { const a = A(); return !(a && a.loyalty && a.loyalty.on === false); };
  const loyalMin = () => { const a = A(); return Math.max(1, Number(a && a.loyalty && a.loyalty.threshold) || 3); };
  function aggregate(orders, products, blacklist, vipLimit, now) {
    const groups = new Map(), current = now == null ? Date.now() : now, C = canonizer(products, notes.aliases), lmin = loyalMin(), lsp = loyalSpend();
    (orders || []).forEach(o => {
      const key = phone(o.phone); if (!key) return;
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o);
    });
    const out = [...groups.entries()].map(([key, list]) => {
      list.sort((x,y) => (new Date(y.date).getTime() || 0) - (new Date(x.date).getTime() || 0));
      const latest = list.find(o => o.name) || list[0], delivered = list.filter(o => o.status === "livree"), failed = list.filter(o => ["annulee","echec"].includes(o.status));
      const spends = delivered.reduce((n,o) => n + (Number(o.total) || 0), 0), wilayas = new Map(), fav = new Map(), dprods = new Set(), pstat = new Map(); let lastKey = "";
      list.forEach(o => { const seenO = new Set();
        const w = String(o.wilaya || "").trim(); if (w) wilayas.set(w, (wilayas.get(w) || 0) + 1);
        C.items(o).forEach(it => { fav.set(it.key, (fav.get(it.key) || 0) + it.qty); if (o.status === "livree") { dprods.add(it.key); if (!lastKey) lastKey = it.key; const ps = pstat.get(it.key) || { n: 0, qty: 0, spend: 0 }; if (!seenO.has(it.key)) { ps.n++; seenO.add(it.key); } ps.qty += it.qty; ps.spend += it.amt || 0; pstat.set(it.key, ps); } });
      });
      const wilaya = [...wilayas].sort((x,y) => y[1]-x[1] || x[0].localeCompare(y[0]))[0]?.[0] || "";
      const last = new Date(latest.date).getTime(), days = Number.isFinite(last) ? Math.max(0, (current-last)/86400000) : Infinity;
      const blocked = (blacklist || []).some(x => phone(x.phone) === key), segments = [];
      if (list.length === 1 && days <= 30) segments.push("new");
      if (delivered.length >= 2) segments.push("repeat");
      if (loyalOn() && (delivered.length >= lmin || (lsp > 0 && spends >= lsp)) && !blocked) segments.push("loyal");
      if (spends >= vipLimit || delivered.length >= 4) segments.push("vip");
      if (days > 60) segments.push("inactive");
      if (failed.length >= 2 || blocked) segments.push("risk");
      return { key, name:latest.name || "—", phone:latest.phone || key, wilaya, orders:list.length, delivered:delivered.length, failed:failed.length, spend:spends, average:delivered.length ? spends/delivered.length : 0, first:list[list.length-1].date, last:latest.date, days, segments, blocked, _fav:fav, dprods, lastKey, history:list, pstat };
    });
    C.finish(); lastCanon = C;
    out.forEach(c => { const fv = [...c._fav].sort((x,y) => y[1]-x[1]).slice(0,5); c.favorites = fv.map(([k,q]) => [C.title(k), q]); c.pk = fv.map(x => x[0]); c.lastProd = c.lastKey; delete c._fav; });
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
    Object.keys(imp).forEach(k => { if (have.has(k)) return; const i = imp[k] || {}; out.push({ key:k, name:i.name || "—", phone:i.phone || k, wilaya:i.wilaya || "", orders:0, delivered:0, failed:0, spend:0, average:0, first:"", last:"", days:Infinity, segments:[], blocked:false, favorites:[], history:[], dprods:new Set(), lastProd:"", imported:true, pstat:new Map(), pk:[] }); });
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
    const pref = (candPref && candPref.length ? candPref : (prodSel ? [prodSel] : [])).find(k => c.dprods && c.dprods.has(k)), key = pref || c.lastProd, g = lastCanon && key ? lastCanon.groups.get(key) : null;
    return { ph: c.key, name: c.name === "—" ? "" : c.name, phone: c.phone, product: g ? g.title : "طلبك السابق", slug: g ? g.slug : "" };
  }
  function resaleText(c, code, msg) { const a = A(), cand = candidate(c); try { delete a._rpPick[cand.ph]; } catch (_) { } return a.repeatText(cand, code, msg); }
  function loyalText(tpl, c) {
    const a = A(), rw = a && a.rewardText ? a.rewardText({ total: c.spend, orders: c.delivered }) : "";
    return String(tpl || "").replace(/\{name\}/g, firstName(c.name === "—" ? "" : c.name)).replace(/\{orders\}/g, c.delivered).replace(/\{reward\}/g, rw ? " ولك " + rw : "").replace(/\{gift\}/g, rw);
  }
  function giftOn() { const L = LOY(); return !!L.reward && L.reward !== "none"; }
  function markLoyal(key, what) {
    const a = A(); if (!a || !a.saveLoyaltyFlags) return; const f = a.loyaltyFlags(), iso = new Date().toISOString(), cur = f[key] || {};
    if (String(what).startsWith("offer:")) cur.offers = Object.assign({}, cur.offers || {}, { [what.slice(6)]: iso }); else if (what === "gift") cur.rewarded = iso; else cur.notified = iso;
    f[key] = cur; a.saveLoyaltyFlags(f);
  }
  /* يُنفَّذ داخل نقرة المستخدم (فتح واتساب)؛ إعادة البيع قد تنتظر إنشاء الكود الشخصي ثم تُرجع وعداً */
  function act(kind, c) {
    const a = A(); if (!a) return Promise.resolve();
    if (kind === "resale" || kind === "offer") return Promise.resolve(a.sendRepeat(c.key, candidate(c)));
    if (kind === "bulk") { window.open("https://wa.me/" + intl(c.phone) + "?text=" + encodeURIComponent(freeText(c, curTpl)), "_blank", "noopener"); if (bk.offerId) markLoyal(c.key, "offer:" + bk.offerId); return Promise.resolve(); }
    const L = LOY(), text = loyalText(kind === "gift" ? (L.giftMessage || a.loyaltyDefaults().giftMessage) : (L.message || a.loyaltyDefaults().message), c);
    window.open("https://wa.me/" + intl(c.phone) + "?text=" + encodeURIComponent(text), "_blank", "noopener"); markLoyal(c.key, kind); return Promise.resolve();
  }
  const isDone = (kind, c, since) => kind === "resale" ? (repSent()[c.key] || 0) >= since : kind === "gift" ? !!(loyFlags()[c.key] || {}).rewarded : !!(loyFlags()[c.key] || {}).notified;
  const KIND = { resale: "رسالة إعادة بيع", offer: "عرض خاص", bulk: "رسالة جماعية", loyal: "رسالة وفاء", gift: "إرسال الهدية" };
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
  /* ══ إدارة العملاء والتسويق: صفحة واحدة بثلاثة أقسام (العملاء، الرسائل الجماعية، الولاء والمكافآت) ══ */
  const ICP = {
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    cart:'<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    star:'<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    crown:'<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7z"/><path d="M5 20h14"/>',
    bolt:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    tag:'<path d="M12.59 2.59a2 2 0 0 0-1.42-.59H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2 2 0 0 0 2.82 0l7.17-7.17a2 2 0 0 0 0-2.82z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    cube:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    filter:'<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    refresh:'<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>', braces:'<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>', layers:'<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>', ban:'<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>', eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>', pen:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', wa:'<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.4A8.4 8.4 0 1 1 21 11.5z"/><path d="M9 9c0 3 3 6 6 6l1.2-1.6-2-1-1 .7c-.8-.4-1.5-1.1-1.9-1.9l.7-1-1-2z"/>',
    chl:'<path d="m15 18-6-6 6-6"/>', chr:'<path d="m9 18 6-6-6-6"/>', chd:'<path d="m6 9 6 6 6-6"/>',
    user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    adduser:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    check:'<path d="M20 6 9 17l-5-5"/>', pulse:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    mega:'<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    dots:'<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    x:'<path d="M18 6 6 18M6 6l12 12"/>',
    shield:'<path d="M12 3 4 6v6c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>', medal:'<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8"/><path d="m12 6 1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 11.5l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35z"/>', list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
  };
  const IC = (n, s) => '<svg class="cx-i" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICP[n] + '</svg>';
  const fm = n => Number(n || 0).toLocaleString("en-US");
  const VALID = /^0[567]\d{8}$/;
  const dshort = v => { const d = v ? new Date(v) : null; if (!d || isNaN(d)) return "—"; const p2 = n => String(n).padStart(2, "0"), y = String(d.getFullYear()); return p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + '/<span class="yf">' + y + '</span><span class="yh">' + y.slice(2) + "</span>"; };
  let tab = "customers", fOpen = false, pSort = "spend", curTpl = "", candPref = [];
  const bk = { offerId: "", resend: false, aud: "all", mode: "product", seg: "all", kind: "bulk", prods: new Set(), keys: new Set(), text: "", name: "", ok: false, pOpen: false, tplOpen: false, varOpen: false };
  const BK_TEXT = "مرحباً {name}،\nلدينا ما يهمّك من {product}:\n{link}\nيسعدنا خدمتك دائماً.";
  const optedOut = k => !!(((notes.notes || {})[k]) || {}).optout;
  const isBlocked = c => { const a = A(); return !!c.blocked || !!(a && a.isBlacklisted && a.isBlacklisted(c.key)); };
  /* المستلمون الصالحون فقط: رقم جزائري صالح، ليس في القائمة السوداء، لم يوقف الرسائل التسويقية، ولا يتكرر (الزبون مرة واحدة مهما تعددت منتجاته) */
  function eligible(list) {
    const seen = new Set(), ok = [], skip = { phone: 0, blocked: 0, optout: 0, dup: 0 };
    list.forEach(c => { if (seen.has(c.key)) { skip.dup++; return; } seen.add(c.key); if (isBlocked(c)) skip.blocked++; else if (optedOut(c.key)) skip.optout++; else if (!VALID.test(c.key)) skip.phone++; else ok.push(c); });
    return { ok, skip };
  }
  const pimg = k => { const g = lastCanon && lastCanon.groups.get(k), a = A(), p = g && g.slug && a && (a.products || []).find(x => x.slug === g.slug); return p ? (p.cover || (p.images && p.images[0]) || "") : ""; };
  function prodStats(all) {
    const m = new Map();
    all.forEach(c => c.pstat && c.pstat.forEach((s, k) => { let x = m.get(k); if (!x) m.set(k, x = { key: k, n: 0, due: 0, spend: 0 }); x.n++; x.spend += s.spend; if (c.segments.includes("due")) x.due++; }));
    return [...m.values()].map(x => { const g = (lastCanon && lastCanon.groups.get(x.key)) || {}; return Object.assign(x, { title: g.title || "", slug: g.slug || "", img: pimg(x.key) }); }).filter(x => x.title)
      .sort((x, y) => pSort === "n" ? y.n - x.n || y.spend - x.spend : pSort === "name" ? x.title.localeCompare(y.title) : y.spend - x.spend || y.n - x.n);
  }
  function statusOf(c) {
    if (c.blocked) return ["risk", "مخاطرة", "pulse"];
    if (c.segments.includes("loyal")) return ["loyal", "عميل وفي", "crown"];
    if (c.segments.includes("due")) return ["due", "جاهز للشراء", "cart"];
    if (!c.orders) return ["idle", "بلا طلبات", "user"];
    if (c.segments.includes("new")) return ["new", "جديد", "user"];
    if (c.segments.includes("inactive")) return ["idle", "خامل", "pulse"];
    return ["act", "نشط", "pulse"];
  }
  const TABS = [["customers", "العملاء", "users"], ["bulk", "الرسائل الجماعية", "send"], ["loyalty", "الولاء والمكافآت", "gift"]];
  const SEGS = [["all", "الكل"], ["due", "جاهز لإعادة الشراء"], ["loyal", "وفي"], ["new", "جديد"], ["repeat", "متكرر"], ["vip", "VIP"], ["inactive", "خامل"], ["risk", "مخاطرة"]];
  const BTNX = /(\.cx-(?:tab|kpi|k[1-5]|q[1-4]?|pc|ar|flt|chip|bp|bs|kb|xb|md|tbn|sb|rb|sw|oa|dt)(?:\.on|\.r|\.l)?)(?![\w-])/g;
  function css() {
    return CSSX().replace(BTNX, "$1:not(#_)");
  }
  function CSSX() {
    return `<style>
#customers-app{--cx-card:#fff;--cx-line:#e7ebf1;--cx-tx:#0f172a;--cx-mut:#64748b;--cx-soft:#f4f6f9;--cx-g:#0b5d3b;--cx-g2:#1f9d5a;--cx-k1:linear-gradient(135deg,#e6faee,#f6fdf9);--cx-k2:linear-gradient(135deg,#e6f1ff,#f4f9ff);--cx-k3:linear-gradient(135deg,#efe7ff,#f8f4ff);--cx-k4:linear-gradient(135deg,#e3f9d6,#f3fcec);--cx-p0:#efe9fb;--cx-p1:#f7efe3;--cx-p2:#e6f6df;--cx-p3:#fbece2}
html:not(.white) #customers-app{--cx-card:rgba(255,255,255,.06);--cx-line:rgba(255,255,255,.14);--cx-tx:#f2f5f2;--cx-mut:rgba(255,255,255,.62);--cx-soft:rgba(255,255,255,.07);--cx-g:#1c8f58;--cx-g2:#2fbf75;--cx-k1:rgba(47,191,117,.16);--cx-k2:rgba(80,140,230,.16);--cx-k3:rgba(150,110,230,.16);--cx-k4:rgba(150,220,80,.15);--cx-p0:rgba(150,110,230,.14);--cx-p1:rgba(230,190,120,.13);--cx-p2:rgba(47,191,117,.14);--cx-p3:rgba(240,150,100,.13)}
#customers-app{color:var(--cx-tx)}
#customers-app .cx-hd{display:flex;align-items:center;gap:.8rem;margin:.2rem 0 .9rem}#customers-app .cx-hd .cx-logo{flex:0 0 auto;width:58px;height:58px;border-radius:18px;display:grid;place-items:center;color:#fff;background:linear-gradient(145deg,#0f6a41,#1c9a5c);box-shadow:0 8px 18px rgba(11,93,59,.28)}#customers-app .cx-hd h2{margin:0;font-size:1.15rem;line-height:1.3}#customers-app .cx-hd p{margin:.15rem 0 0;color:var(--cx-mut);font-size:.74rem;line-height:1.5}
#customers-app .cx-tabs{display:flex;gap:.4rem;margin:0 0 .8rem}#customers-app .cx-tab{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;gap:.3rem;min-height:44px;padding:.35rem .3rem;border-radius:14px;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);font:inherit;font-size:.66rem;font-weight:800;cursor:pointer;line-height:1.25;text-align:center;box-shadow:0 3px 10px rgba(16,24,40,.05)}#customers-app .cx-tab .cx-i{flex:0 0 auto}#customers-app .cx-tab.on{background:var(--cx-g);color:#fff;border:2px solid var(--cx-g2);box-shadow:0 6px 16px rgba(11,93,59,.3)}
#customers-app .cx-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.45rem;margin:0 0 .8rem}#customers-app .cx-kpi{position:relative;min-width:0;padding:.55rem .45rem .5rem;border-radius:16px;border:1px solid rgba(16,24,40,.07);cursor:default;text-align:start;font:inherit;color:inherit}#customers-app button.cx-kpi{cursor:pointer}#customers-app .cx-kpi .cx-i{display:block;margin-bottom:.25rem}#customers-app .cx-kpi b{display:block;font-size:1.05rem;line-height:1.2;white-space:nowrap}#customers-app .cx-kpi span{display:block;margin-top:.15rem;font-size:.66rem;line-height:1.35;color:var(--cx-mut)}
#customers-app .cx-k1{background:var(--cx-k1);border-color:#c9efd7;color:#12804d}#customers-app .cx-k2{background:var(--cx-k2);border-color:#cfe2fb;color:#2563c9}#customers-app .cx-k3{background:var(--cx-k3);border-color:#ddd0f6;color:#7547c9}#customers-app .cx-k4{background:var(--cx-k4);border-color:#cdeab9;color:#2a8a2a}#customers-app .cx-kpi b{color:var(--cx-tx)}
#customers-app .cx-card{background:var(--cx-card);border:1px solid var(--cx-line);border-radius:22px;padding:.85rem;margin:0 0 .8rem;box-shadow:0 4px 18px rgba(16,24,40,.05)}#customers-app .cx-list{padding-inline:.45rem}#customers-app .cx-list .cx-ct,#customers-app .cx-list .cx-row2,#customers-app .cx-list .cx-fp,#customers-app .cx-list .cx-pb{margin-inline:.4rem}#customers-app .cx-ct{display:flex;align-items:center;gap:.45rem;margin:0 0 .7rem;font-weight:900;font-size:1rem}#customers-app .cx-ct .cx-i{color:var(--cx-g)}#customers-app .cx-ct .sp{flex:1}
#customers-app .cx-qa{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.45rem}#customers-app .cx-q{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.35rem;min-height:84px;padding:.5rem .3rem;border-radius:16px;border:1px solid transparent;font:inherit;font-size:.72rem;font-weight:800;line-height:1.3;text-align:center;cursor:pointer;color:#14301f}#customers-app .cx-q1{background:linear-gradient(160deg,#cdf45a,#a6e82e);color:#173a10}#customers-app .cx-q2{background:#fff0dc;color:#7a4a0a;border-color:#f6dcb6}#customers-app .cx-q3{background:#e0f6e4;color:#14602b;border-color:#c4ebcd}#customers-app .cx-q4{background:#ece5ff;color:#4b2e9c;border-color:#d9ccf7}#customers-app .cx-q .cx-i{width:26px;height:26px}
#customers-app .cx-cw{position:relative}#customers-app .cx-car{display:flex;gap:.5rem;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;-ms-overflow-style:none;padding:.15rem .1rem .3rem}#customers-app .cx-car::-webkit-scrollbar{display:none}#customers-app .cx-pc{position:relative;flex:0 0 31%;min-width:104px;scroll-snap-align:start;padding:.5rem .4rem .45rem;border-radius:16px;border:2px solid transparent;text-align:center;font:inherit;color:inherit;cursor:pointer}#customers-app .cx-pc:nth-child(4n+1){background:var(--cx-p0)}#customers-app .cx-pc:nth-child(4n+2){background:var(--cx-p1)}#customers-app .cx-pc:nth-child(4n+3){background:var(--cx-p2)}#customers-app .cx-pc:nth-child(4n+4){background:var(--cx-p3)}#customers-app .cx-pc.on{border-color:var(--cx-g2);box-shadow:0 6px 16px rgba(31,157,90,.22)}#customers-app .cx-pc .im{display:grid;place-items:center;height:64px;margin-bottom:.3rem}#customers-app .cx-pc img{max-width:100%;max-height:64px;object-fit:contain;mix-blend-mode:multiply}#customers-app .cx-pc .nm{display:block;font-weight:900;font-size:.8rem;line-height:1.3;min-height:2.1em;white-space:normal;overflow-wrap:anywhere;word-break:break-word}#customers-app .cx-pc{white-space:normal}#customers-app .cx-pc .n1{display:block;font-size:.72rem;color:var(--cx-mut);margin-top:.15rem}#customers-app .cx-pc .n1 b{color:var(--cx-tx);font-size:.9rem}#customers-app .cx-pc .n2{display:block;font-size:.72rem;color:var(--cx-mut)}#customers-app .cx-pc .n2 b{color:#169a54;font-size:.9rem}#customers-app .cx-pc .ck{position:absolute;top:.4rem;inset-inline-start:.4rem;width:22px;height:22px;border-radius:50%;background:var(--cx-g);color:#fff;display:grid;place-items:center}
#customers-app .cx-ar{position:absolute;top:34px;width:34px;height:34px;border-radius:50%;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);display:grid;place-items:center;cursor:pointer;box-shadow:0 4px 12px rgba(16,24,40,.14);z-index:2;padding:0}#customers-app .cx-ar.r{right:-8px}#customers-app .cx-ar.l{left:-8px}
#customers-app .cx-sel{min-height:38px;padding:0 .7rem;border-radius:12px;border:1px solid var(--cx-line);background:var(--cx-soft);color:var(--cx-tx);font:inherit;font-size:.82rem;font-weight:700}
#customers-app .cx-row2{display:flex;gap:.5rem;align-items:center;margin:0 0 .6rem}#customers-app .cx-flt{flex:0 0 auto;display:flex;align-items:center;gap:.3rem;min-height:42px;padding:0 .75rem;border-radius:13px;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);font:inherit;font-size:.82rem;font-weight:800;cursor:pointer}#customers-app .cx-flt.on{border-color:var(--cx-g2);color:var(--cx-g)}#customers-app .cx-search{flex:1 1 auto;min-width:0;position:relative}#customers-app .cx-search input{width:100%;min-height:42px;box-sizing:border-box;padding:0 2.3rem 0 .8rem;border-radius:13px;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);font:inherit;font-size:.84rem}#customers-app .cx-search .cx-i{position:absolute;top:50%;right:.7rem;transform:translateY(-50%);color:var(--cx-mut);pointer-events:none}
#customers-app .cx-fp{padding:.7rem;border-radius:16px;background:var(--cx-soft);margin:0 0 .6rem}#customers-app .cx-fp h5{margin:.1rem 0 .4rem;font-size:.78rem;color:var(--cx-mut)}#customers-app .cx-chips{display:flex;flex-wrap:wrap;gap:.35rem;margin-bottom:.6rem}#customers-app .cx-chip{min-height:34px;padding:0 .7rem;border-radius:999px;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);font:inherit;font-size:.78rem;font-weight:700;cursor:pointer}#customers-app .cx-chip.on{background:linear-gradient(180deg,#effe17,#e2fe17);color:#1f2123;border-color:transparent}#customers-app .cx-chip b{margin-inline-start:.2rem}
#customers-app .cx-pb{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;margin:0 0 .6rem;padding:.5rem .7rem;border-radius:14px;background:var(--cx-p2);font-size:.8rem;font-weight:700}#customers-app .cx-xb{margin-inline-start:auto;border:0;background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;gap:.2rem;font:inherit;font-size:.78rem}
#customers-app table.cx-t{width:100%;table-layout:fixed;border-collapse:collapse;font-size:10.5px;min-width:0}#customers-app .cx-t th{padding:.55rem .15rem;background:var(--cx-soft);color:var(--cx-tx);font-weight:800;font-size:9px;text-align:start;border:0;white-space:normal;line-height:1.3}#customers-app .cx-t th:first-child{border-radius:0 12px 12px 0}#customers-app .cx-t th:last-child{border-radius:12px 0 0 12px}#customers-app .cx-t td{padding:.5rem .15rem;border:0;border-bottom:1px solid var(--cx-line);vertical-align:middle;white-space:normal;overflow-wrap:anywhere;text-align:start;background:transparent}#customers-app .cx-t tr[data-customer]{cursor:pointer}#customers-app .cx-t tr[data-customer]:hover td{background:var(--cx-soft)}
#customers-app .cx-t .k{width:5%;text-align:center}#customers-app .cx-t .cu{width:28%}#customers-app .cx-t .pr{width:9%}#customers-app .cx-t .od{width:8%;text-align:center}#customers-app .cx-t .sp{width:13%;font-size:9.5px;white-space:nowrap}#customers-app .cx-t .sp em{font-style:normal;font-size:7.5px;opacity:.75}#customers-app .cx-t .ld{width:15%;font-size:9px;white-space:nowrap;letter-spacing:-.3px}#customers-app .cx-t .st{width:17%}#customers-app .cx-t .km{width:5%;text-align:center}#customers-app .cx-t .ls,#customers-app .cx-t .yh{display:none}@media(max-width:480px){#customers-app .cx-t .lf{display:none}#customers-app .cx-t .ls{display:inline}#customers-app .cx-t .yf{display:none}#customers-app .cx-t .yh{display:inline}}#customers-app .cx-t .cx-nm small{white-space:nowrap;overflow-wrap:normal}#customers-app .cx-t th{white-space:normal!important;overflow-wrap:normal!important;padding:.5rem .1rem!important}
#customers-app .cx-t input[type=checkbox]{width:15px;height:15px;margin:0;accent-color:var(--cx-g)}#customers-app .cx-cu{display:flex;align-items:center;gap:.2rem;min-width:0}#customers-app .cx-av{flex:0 0 auto;width:18px;height:18px;border-radius:50%;background:var(--cx-soft);color:var(--cx-mut);display:grid;place-items:center}#customers-app .cx-av .cx-i{width:12px;height:12px}#customers-app .cx-nm{min-width:0;display:block}#customers-app .cx-nm b{display:block;font-size:11.5px;line-height:1.3}#customers-app .cx-nm small{display:block;color:var(--cx-mut);font-size:9.5px;direction:ltr;text-align:right}
#customers-app .cx-th{display:flex;align-items:center;gap:.1rem;flex-wrap:wrap}#customers-app .cx-th img,#customers-app .cx-th i{width:24px;height:24px;border-radius:7px;object-fit:cover;background:var(--cx-soft);display:inline-grid;place-items:center;font-style:normal;font-size:.6rem;color:var(--cx-mut)}#customers-app .cx-th i.m{font-weight:800}
#customers-app .cx-pl{display:inline-flex;align-items:center;gap:.2rem;padding:.2rem .4rem;border-radius:999px;max-width:100%;box-sizing:border-box;font-size:9.5px;overflow-wrap:normal;word-break:normal;text-align:center;font-weight:800;line-height:1.25}#customers-app .cx-pl .cx-i{width:12px;height:12px;flex:0 0 auto}#customers-app .cx-pl.loyal{background:#dff6d8;color:#1d7a2e}#customers-app .cx-pl.due{background:#e2eefd;color:#1d5fb8}#customers-app .cx-pl.act{background:#ffe9d6;color:#c2570a}#customers-app .cx-pl.new{background:#e5ecf5;color:#334a6b}#customers-app .cx-pl.idle{background:#eceff3;color:#5b6676}#customers-app .cx-pl.risk{background:#fde3e3;color:#a51d1d}
#customers-app .cx-kb{width:18px;height:26px;border:0!important;border-radius:8px;background:transparent!important;color:var(--cx-mut)!important;display:grid;place-items:center;cursor:pointer;padding:0}
#customers-app .cx-bot{display:flex;gap:.5rem;padding:.65rem;border-radius:22px;background:var(--cx-card);border:1px solid var(--cx-line);box-shadow:0 4px 18px rgba(16,24,40,.05);position:sticky;bottom:.5rem;z-index:5}.cx-bot{background:var(--cx-pop,#fff)}#customers-app .cx-bot button{min-height:48px;border-radius:15px;font:inherit;font-size:.86rem;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:.4rem;padding:0 .6rem}#customers-app .cx-bp{flex:1.35 1 0;border:0;background:linear-gradient(180deg,#effe17,#e2fe17);color:#1f2123}#customers-app .cx-bp:disabled{opacity:.5;cursor:not-allowed}#customers-app .cx-bs{flex:1 1 0;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx)}
#customers-app .cx-empty{padding:1.4rem .5rem;text-align:center;color:var(--cx-mut);font-size:.84rem}
#customers-app :is(pre,.cx-prev){font-family:inherit;font-size:.85rem;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;direction:rtl;text-align:right;overflow:hidden;margin:.3rem 0 .6rem;padding:.7rem .85rem;border-radius:14px;background:#f1f5f2;color:#1f2123;border:1px solid var(--cx-line)}#customers-app textarea{overflow:hidden!important;resize:none!important;scrollbar-width:none}#customers-app textarea::-webkit-scrollbar{display:none}#customers-app .cx-fm label{display:block;margin:.6rem 0 .2rem;font-weight:800;font-size:.82rem}#customers-app .cx-fm :is(input:not([type=checkbox]),select,textarea){width:100%;box-sizing:border-box;min-height:42px;padding:.5rem .7rem;border-radius:12px;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);font:inherit}#customers-app .cx-fm textarea{min-height:120px}#customers-app .cx-note{margin:.5rem 0;padding:.6rem .75rem;border-radius:13px;background:var(--cx-soft);font-size:.8rem;line-height:1.6;color:var(--cx-mut)}#customers-app .cx-note b{color:var(--cx-tx)}#customers-app .cx-pre{white-space:pre-wrap;padding:.7rem;border-radius:14px;background:var(--cx-soft);font:inherit;font-size:.84rem;line-height:1.7;margin:.3rem 0}
#customers-app .cx-bar{height:7px;border-radius:99px;background:var(--cx-soft);overflow:hidden;flex:1 1 100%}#customers-app .cx-bar i{display:block;height:100%;background:var(--cx-g2)}
#customers-app button svg{stroke:currentColor!important}#customers-app .cx-pc.on{background:var(--cx-p2)!important;color:var(--cx-tx)}#customers-app .cc-rows>button{width:100%}#customers-app :is(.cx-kb,.cx-xb,.cx-ar,.cx-chip,.cx-q,.cx-kpi,.cx-pc,.cx-flt,.cx-bs,.cx-bp,.cx-tab,.cx-md,.cx-tbn,.cx-sb,.cx-pop button) :is(span,b,i,svg,small,div,code):not(#_){color:inherit}#customers-app :is(.cx-md,.cx-tbn,.cx-sb,.cx-pop button) svg:not(#_){stroke:currentColor!important}#customers-app .cx-sb .l:not(#_){color:var(--cx-mut)}#customers-app .cx-pop code:not(#_){color:var(--cx-mut)}#customers-app .cx-pc .n2 b:not(#_):not(#__){color:#169a54}#customers-app .cx-pc .n1 b:not(#_):not(#__){color:var(--cx-tx)}#customers-app .cx-pc .n1:not(#_):not(#__),#customers-app .cx-pc .n2:not(#_):not(#__){color:var(--cx-mut)}#customers-app :is(.cx-kb,.cx-xb,.cx-ar,.cx-chip,.cx-q,.cx-kpi,.cx-pc,.cx-flt,.cx-bs,.cx-bp){box-shadow:none!important}
#customers-app .cx-t .dl{display:none}
@media(max-width:560px){
#customers-app .cx-t,#customers-app .cx-t tbody{display:block;width:100%}
#customers-app .cx-t thead{display:block}#customers-app .cx-t thead tr{display:flex;align-items:center;gap:.5rem;background:var(--cx-soft);border-radius:12px;padding:.45rem .3rem}
#customers-app .cx-t thead th:not(.k):not(.cu){display:none}#customers-app .cx-t thead th{padding:0!important;background:transparent;font-size:.8rem}
#customers-app .cx-t tbody tr[data-customer]{display:grid;grid-template-columns:26px auto auto 1fr auto 24px;grid-template-areas:"k cu cu cu st km" ". pr od sp ld ld";align-items:center;gap:.3rem .5rem;padding:.6rem .15rem;border-bottom:1px solid var(--cx-line)}
#customers-app .cx-t tbody td{display:block;width:auto!important;padding:0!important;border:0!important;white-space:normal!important}
#customers-app .cx-t td.k{grid-area:k}#customers-app .cx-t td.cu{grid-area:cu;min-width:0}#customers-app .cx-t td.st{grid-area:st}#customers-app .cx-t td.km{grid-area:km}
#customers-app .cx-t td.pr{grid-area:pr}#customers-app .cx-t td.od{grid-area:od;text-align:start}#customers-app .cx-t td.sp{grid-area:sp;font-size:.78rem!important;white-space:nowrap!important}#customers-app .cx-t td.ld{grid-area:ld;font-size:.74rem!important;letter-spacing:0!important;white-space:nowrap!important;text-align:end}
#customers-app .cx-t .dl{display:inline;font-size:.68rem;color:var(--cx-mut);margin-inline-end:.25rem;font-weight:700}
#customers-app .cx-t td.od{font-size:.78rem}#customers-app .cx-t td.od b{font-weight:900}
#customers-app .cx-t .cx-pl{font-size:.7rem}
}
#customers-app{--cx-pop:#ffffff;--cx-hl:#d9f5e3}
html:not(.white) #customers-app{--cx-pop:#16241d;--cx-hl:rgba(47,191,117,.28)}
#customers-app .cx-modes{margin:0 0 .7rem}#customers-app .cx-md{display:inline-flex;align-items:center;gap:.35rem;min-height:40px;padding:0 .8rem;font-size:.82rem}#customers-app .cx-md.on{background:var(--cx-g);color:#fff;border-color:var(--cx-g2)}#customers-app .cx-md .cx-i{flex:0 0 auto}
#customers-app .cx-sr{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;padding:.5rem;border:1px solid var(--cx-line);border-radius:16px;background:var(--cx-card)}
#customers-app .cx-sb{flex:1 1 220px;min-width:0;display:flex;align-items:center;gap:.55rem;min-height:46px;padding:0 .5rem;border:0;background:transparent;color:var(--cx-tx);font:inherit;font-size:.86rem;cursor:pointer;text-align:start;margin:0}#customers-app .cx-sb .l{color:var(--cx-mut);font-weight:700;white-space:nowrap}#customers-app .cx-sb b{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:900}#customers-app .cx-sb img,#customers-app .cx-pth{width:38px;height:38px;border-radius:10px;object-fit:cover;flex:0 0 auto;background:var(--cx-soft);display:grid;place-items:center}
#customers-app .cx-chv{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:var(--cx-soft);flex:0 0 auto;margin-inline-start:auto}
html #customers-app .cx-chv:not(#_){color:var(--cx-tx)}html #customers-app .cx-chv svg:not(#_){color:var(--cx-tx);stroke:var(--cx-tx)}
#customers-app .card.ms h4:not(#_){color:var(--cx-tx);font-weight:900;font-size:1.02rem}
#customers-app select#bk-seg{flex:1;min-height:38px;border:0;background:transparent;color:var(--cx-tx);font:inherit;font-weight:900;appearance:none;min-width:0;padding:0}
#customers-app .cx-pill2{display:inline-flex;align-items:center;gap:.4rem;min-height:38px;padding:0 .8rem;border-radius:12px;background:#d9f5e3;color:#11633b;font-weight:800;font-size:.8rem;white-space:nowrap}html:not(.white) #customers-app .cx-pill2{background:rgba(47,191,117,.2);color:#8ff0b8}
#customers-app .cx-sb select:not(#_){margin:0;align-self:center}#customers-app .cx-pp{margin-top:.55rem;flex-wrap:nowrap;overflow-x:auto;padding-bottom:.35rem;scrollbar-width:thin}#customers-app .cx-pp .cx-chip{flex:none;white-space:nowrap}
#customers-app .cx-tb{display:flex;flex-wrap:wrap;gap:.5rem;margin:.6rem 0}#customers-app .cx-dd{position:relative}
#customers-app .cx-tbn{display:inline-flex;align-items:center;gap:.4rem;min-height:40px;padding:0 .85rem;border-radius:12px;border:1px solid var(--cx-line);background:var(--cx-card);color:var(--cx-tx);font:inherit;font-size:.82rem;font-weight:800;cursor:pointer;box-shadow:0 3px 10px rgba(16,24,40,.06)}
#customers-app .cx-pop{position:absolute;top:calc(100% + 6px);inset-inline-start:0;z-index:20;min-width:190px;padding:.3rem;border-radius:14px;border:1px solid var(--cx-line);background:var(--cx-pop);box-shadow:0 12px 30px rgba(16,24,40,.22)}#customers-app .cx-pop button:not(#_){background-image:none;box-shadow:none;display:flex;align-items:center;justify-content:space-between;gap:.6rem;width:100%;min-height:40px;padding:0 .7rem;border:0;border-radius:10px;background:transparent;color:var(--cx-tx);font:inherit;font-size:.82rem;font-weight:700;cursor:pointer;text-align:start}#customers-app .cx-pop button:hover{background:var(--cx-soft)}#customers-app .cx-pop code{direction:ltr;color:var(--cx-mut);font-size:.74rem}
#customers-app .cx-ta{position:relative;border:1px solid var(--cx-line);border-radius:16px;background:var(--cx-card);overflow:hidden}
#customers-app .cx-ta textarea{display:block;box-sizing:border-box;width:100%;margin:0;padding:.75rem .9rem 2rem;border:0;font:inherit;font-size:.9rem;line-height:1.9;letter-spacing:normal;white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;direction:rtl;text-align:start}
#customers-app .cx-ta textarea{position:relative;background:transparent!important;color:var(--cx-tx);box-shadow:none!important;outline:0;min-height:150px}
#customers-app .cx-cnt{position:absolute;bottom:.5rem;inset-inline-end:.8rem;font-size:.74rem;color:var(--cx-mut);direction:ltr}
#customers-app .cx-wa{display:flex;align-items:flex-start;gap:.6rem;padding:.8rem;border-radius:16px;background:#ece7dd;background-image:radial-gradient(rgba(0,0,0,.04) 1px,transparent 1px);background-size:14px 14px}html:not(.white) #customers-app .cx-wa{background-color:#16241d}
#customers-app .cx-wai{flex:0 0 auto;width:42px;height:42px;border-radius:50%;background:#25d366;color:#fff;display:grid;place-items:center}
#customers-app .cx-wa .cx-pre{flex:1;min-width:0;margin:0;background:#fff;color:#1f2123;border-radius:14px 14px 14px 4px;padding:.65rem .8rem;box-shadow:0 1px 3px rgba(0,0,0,.12)}#customers-app .cx-wa .cx-pre b{font-weight:900}#customers-app .cx-wa .cx-pre .lk{color:#1a56c8;text-decoration:underline;overflow-wrap:anywhere;direction:ltr;unicode-bidi:isolate;display:inline-block;max-width:100%}
#customers-app .cx-okl{display:flex;gap:.5rem;align-items:center;margin:.7rem 0;font-weight:700;font-size:.84rem}#customers-app .cx-okl input{width:auto}
#customers-app .cx-rb{flex:0 0 52px;padding:0;display:grid;place-items:center;border-radius:50%;min-height:52px}
#customers-app .cx-k5{background:linear-gradient(135deg,#fff1d6,#fffaf0);border-color:#f3dfb0;color:#c98a12}html:not(.white) #customers-app .cx-k5{background:rgba(240,180,60,.16);color:#f0c060}
#customers-app .cx-bk .cx-kpi b{margin-top:.1rem}
@media(max-width:559px){#customers-app .cx-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.4rem}#customers-app .cx-md{min-width:0;padding:0 .3rem;font-size:.74rem;justify-content:center}}
@media(min-width:700px){#customers-app .cx-kpi b{font-size:1.4rem}#customers-app .cx-kpi span{font-size:.8rem}#customers-app .cx-tab{font-size:.9rem}#customers-app .cx-q{font-size:.86rem;min-height:104px}#customers-app .cx-pc{flex-basis:19%}#customers-app table.cx-t{font-size:.84rem}#customers-app .cx-t th{font-size:.8rem}#customers-app .cx-nm b{font-size:.92rem}#customers-app .cx-nm small{font-size:.78rem}#customers-app .cx-av{width:34px;height:34px}#customers-app .cx-th img,#customers-app .cx-th i{width:32px;height:32px}#customers-app .cx-pl{font-size:.76rem;padding:.25rem .6rem}}
#customers-app .cx-lh{position:relative;display:flex;align-items:center;gap:.8rem;padding:1rem .95rem;margin:0 0 .8rem;border-radius:22px;color:#fff;background:linear-gradient(135deg,#0b5d3b,#1f9d5a);box-shadow:0 8px 20px rgba(11,93,59,.25);overflow:hidden}
html:not(.white) #customers-app .cx-lh{background:linear-gradient(135deg,#0e6b44,#1c8f58)}
#customers-app .cx-lh h3{margin:0;font-size:1.15rem;color:#fff}#customers-app .cx-lh p{margin:.15rem 0 0;font-size:.8rem;line-height:1.5;color:rgba(255,255,255,.88)}#customers-app .cx-lh>div{position:relative;z-index:1;min-width:0}
html #customers-app .cx-lh h3:not(#_){color:#fff}html #customers-app .cx-lh p:not(#_){color:rgba(255,255,255,.9)}html #customers-app .cx-lh .cx-lhg:not(#_){color:rgba(255,255,255,.2)}
#customers-app .cx-lhi{position:relative;z-index:1;flex:0 0 auto;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.18);color:#fff}#customers-app .cx-lhi .cx-i{color:#fff}
#customers-app .cx-lhg{position:absolute;left:.6rem;bottom:-.7rem;opacity:.13;color:#fff;pointer-events:none}#customers-app .cx-lhg .cx-i{color:#fff}
#customers-app .cx-kpi small{display:block;margin-top:.15rem;font-size:.62rem;line-height:1.3;color:var(--cx-mut)}
#customers-app .cx-rls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem}
#customers-app .cx-rl{display:flex;flex-direction:column;align-items:flex-start;gap:.25rem;min-width:0;padding:.7rem;border-radius:16px;border:1px solid var(--cx-line);background:var(--cx-soft);cursor:pointer}#customers-app .cx-rl.off{opacity:.8}
#customers-app .cx-rl b{font-size:.84rem;color:var(--cx-tx)}#customers-app .cx-rl small{font-size:.7rem;line-height:1.45;color:var(--cx-mut);overflow-wrap:anywhere}
#customers-app .cx-rli,#customers-app .cx-oi{flex:0 0 auto;width:36px;height:36px;border-radius:12px;display:grid;place-items:center;background:var(--cx-p2);color:var(--cx-g)}#customers-app .cx-oi{background:var(--cx-p0);width:38px;height:38px}
#customers-app .cx-rlf{display:flex;align-items:center;gap:.45rem;margin-top:.3rem}
#customers-app .cx-st{display:inline-flex;align-items:center;padding:.15rem .5rem;border-radius:999px;font-size:.68rem;font-weight:800;line-height:1.3;white-space:nowrap;background:var(--cx-soft);color:var(--cx-mut)}#customers-app .cx-st.on{background:var(--cx-p2);color:var(--cx-g)}
#customers-app .cx-sw{position:relative;flex:0 0 auto;width:42px;height:24px;border-radius:999px;border:0!important;background:#cfd6df!important;padding:0;cursor:pointer;box-shadow:none!important}html:not(.white) #customers-app .cx-sw:not(.on){background:rgba(255,255,255,.24)!important}
#customers-app .cx-sw i{position:absolute;top:3px;inset-inline-start:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:inset-inline-start .15s}#customers-app .cx-sw.on{background:var(--cx-g2)!important}#customers-app .cx-sw.on i{inset-inline-start:21px}
#customers-app .cx-of{display:flex;align-items:center;gap:.6rem;padding:.65rem .1rem;border-top:1px solid var(--cx-line)}#customers-app .cx-ct+.cx-of{border-top:0}
#customers-app .cx-ob{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:.1rem}#customers-app .cx-ob b{font-size:.86rem}#customers-app .cx-ob small{font-size:.7rem;line-height:1.45;color:var(--cx-mut);overflow-wrap:anywhere}
#customers-app .cx-oa{display:inline-flex;align-items:center;gap:.25rem;min-height:34px;padding:0 .75rem;border-radius:14px;border:0;font:inherit;font-size:.78rem;font-weight:900;cursor:pointer;background:linear-gradient(180deg,#effe17,#e2fe17);color:#1f2123;box-shadow:none}
#customers-app .cx-dtc{padding:.35rem}#customers-app .cx-dt{width:100%;display:flex;align-items:center;gap:.5rem;min-height:46px;padding:0 .6rem;border:0;background:transparent;color:var(--cx-tx);font:inherit;font-size:.88rem;font-weight:900;cursor:pointer;text-align:start}#customers-app .cx-dt>span:not(.cx-chv){flex:1}
#customers-app .cx-dt[aria-expanded=true] .cx-chv{transform:rotate(180deg)}
#customers-app .cx-lbar .cx-bp{white-space:nowrap;font-size:.8rem;padding:0 .4rem}#customers-app .cx-lbar .cx-bs{flex:0 0 auto;padding:0 .85rem}
@media(min-width:760px){#customers-app .cx-rls{grid-template-columns:repeat(4,minmax(0,1fr))}}
#customers-app .cc-toks{display:flex;flex-wrap:wrap;gap:.35rem;margin:.3rem 0 .6rem}#customers-app .cc-toks .cc-btn:not(#_){min-height:32px;padding:0 .7rem;border-radius:999px;border:1px solid var(--cx-line)!important;background:var(--cx-soft)!important;color:var(--cx-tx)!important;font:inherit;font-size:.76rem;font-weight:800;cursor:pointer;box-shadow:none!important}
</style>`;
  }
  function render() {
    const host = $("customers-app"); if (!host) return;
    const all = dataset(), prods = prodStats(all), q = query.toLowerCase().trim();
    if (prodSel && !prods.some(p => p.key === prodSel)) prodSel = "";
    const keepCar = (host.querySelector(".cx-car") || {}).scrollLeft || 0;
    const rows = all.filter(c => (segment === "all" || c.segments.includes(segment)) && (!prodSel || (c.pstat && c.pstat.has(prodSel))) && (!q || (c.name + " " + c.phone + " " + c.wilaya + " " + c.favorites.map(x => x[0]).join(" ")).toLowerCase().includes(q)))
      .sort((x, y) => { const ps = prodSel ? (z => (z.pstat.get(prodSel) || { spend: 0 }).spend) : (z => z.spend); return sort === "orders" ? y.orders - x.orders || y.spend - x.spend : sort === "last" ? (new Date(y.last) - new Date(x.last)) : ps(y) - ps(x); });
    const cnt = id => id === "all" ? all.length : all.filter(c => c.segments.includes(id)).length;
    const spendAll = all.reduce((n, c) => n + c.spend, 0), pickedRows = rows.filter(c => picked.has(c.key));
    const target = pickedRows.length ? pickedRows : rows, tcount = eligible(target).ok.length, lm = loyalMin();
    const head = `<div class="cx-hd"><div class="cx-logo">${IC("users", 30)}</div><div><h2>إدارة العملاء والتسويق</h2><p>تجميع العملاء حسب المنتج وإنشاء رسائل جماعية</p></div></div>
      <div class="cx-tabs" role="tablist">${TABS.map(t => `<button type="button" role="tab" class="cx-tab ${tab === t[0] ? "on" : ""}" data-tab="${t[0]}" aria-selected="${tab === t[0]}">${IC(t[2], 17)}<span>${t[1]}</span></button>`).join("")}</div>`;
    let body = "";
    if (tab === "customers") {
      const segs = SEGS.concat((notes.segments || []).map(g => ["c:" + g.id, g.name]));
      const selP = prodSel ? prods.find(p => p.key === prodSel) : null;
      const colS = prodSel ? "مشتريات المنتج" : "إجمالي الإنفاق";
      const thumbs = c => { const ks = (c.pk || []).slice(0, 2), more = (c.pk || []).length - ks.length; return ks.length ? '<div class="cx-th">' + ks.map(k => { const im = pimg(k), t = (lastCanon && lastCanon.groups.get(k) || {}).title || ""; return im ? `<img src="${esc(im)}" alt="${esc(t)}" title="${esc(t)}" loading="lazy">` : `<i title="${esc(t)}">${IC("cube", 14)}</i>`; }).join("") + (more > 0 ? `<i class="m">+${more}</i>` : "") + "</div>" : "—"; };
      body = `<div class="cx-kpis">
        <div class="cx-kpi cx-k1">${IC("users", 22)}<b>${fm(all.length)}</b><span>إجمالي العملاء</span></div>
        <div class="cx-kpi cx-k2">${IC("cart", 22)}<b>${fm(spendAll)} دج</b><span>مشتريات العملاء</span></div>
        <button type="button" class="cx-kpi cx-k3" data-kpi="due">${IC("star", 22)}<b>${fm(cnt("due"))}</b><span>جاهزون لإعادة الشراء</span></button>
        <button type="button" class="cx-kpi cx-k4" data-kpi="loyal">${IC("crown", 22)}<b>${fm(cnt("loyal"))}</b><span>عملاء أوفياء (${lm}+ طلبات)</span></button></div>
      <div class="cx-card"><div class="cx-ct">${IC("bolt", 20)}إجراءات سريعة</div><div class="cx-qa">
        <button type="button" class="cx-q cx-q1" data-qa="bulk">${IC("send")}رسالة جماعية</button>
        <button type="button" class="cx-q cx-q2" data-qa="reward">${IC("crown")}مكافأة العملاء الأوفياء</button>
        <button type="button" class="cx-q cx-q3" data-qa="reorder">${IC("tag")}تنشيط إعادة الشراء</button>
        <button type="button" class="cx-q cx-q4" data-qa="offer">${IC("gift")}إرسال عرض خاص</button></div></div>
      <div class="cx-card"><div class="cx-ct">${IC("cube", 20)}تجميع العملاء حسب المنتج<span class="sp"></span><select class="cx-sel" id="cx-psort" aria-label="ترتيب المنتجات"><option value="spend" ${pSort === "spend" ? "selected" : ""}>الأعلى إنفاقاً</option><option value="n" ${pSort === "n" ? "selected" : ""}>الأكثر عملاء</option><option value="name" ${pSort === "name" ? "selected" : ""}>حسب الاسم</option></select></div>
        ${prods.length ? `<div class="cx-cw"><button type="button" class="cx-ar r" data-car="1" aria-label="التالي">${IC("chr", 18)}</button><button type="button" class="cx-ar l" data-car="-1" aria-label="السابق">${IC("chl", 18)}</button><div class="cx-car">${prods.map(p => `<button type="button" class="cx-pc ${prodSel === p.key ? "on" : ""}" data-prod="${esc(p.key)}" aria-pressed="${prodSel === p.key}">${prodSel === p.key ? `<span class="ck">${IC("check", 14)}</span>` : ""}<span class="im">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : IC("cube", 34)}</span><span class="nm">${esc(p.title)}</span><span class="n1">عميل <b>${fm(p.n)}</b></span><span class="n2">جاهز <b>${fm(p.due)}</b></span></button>`).join("")}</div></div>` : '<div class="cx-empty">لا منتجات مُسلَّمة بعد لتجميع العملاء حسبها.</div>'}</div>
      <div class="cx-card cx-list"><div class="cx-ct">${IC("users", 20)}قائمة العملاء (${fm(rows.length)})</div>
        <div class="cx-row2"><button type="button" class="cx-flt ${fOpen ? "on" : ""}" data-act="flt" aria-expanded="${fOpen}">${IC("filter", 16)}تصفية</button><label class="cx-search"><input id="cc-search" type="search" value="${esc(query)}" placeholder="إبحث بالإسم أو الهاتف…" aria-label="بحث">${IC("search", 17)}</label></div>
        ${fOpen ? `<div class="cx-fp"><h5>الشريحة</h5><div class="cx-chips">${segs.map(([id, label]) => `<button type="button" class="cx-chip ${segment === id ? "on" : ""}" data-seg="${id}">${esc(label)}<b>${cnt(id)}</b></button>`).join("")}</div>
          <h5>الترتيب</h5><div class="cx-chips"><select class="cx-sel" id="cc-sort" aria-label="ترتيب العملاء"><option value="spend" ${sort === "spend" ? "selected" : ""}>الأعلى إنفاقاً</option><option value="orders" ${sort === "orders" ? "selected" : ""}>الأكثر طلباً</option><option value="last" ${sort === "last" ? "selected" : ""}>الأحدث طلباً</option></select><label class="cc-muted" style="display:flex;align-items:center;gap:.4rem;font-size:.78rem">حد VIP (دج) <input id="cc-threshold" type="number" min="0" step="1000" value="${threshold}" aria-label="حد الإنفاق لشريحة VIP" style="width:96px;min-height:34px" class="cx-sel"></label></div>
          <h5>أدوات</h5><div class="cx-chips"><button type="button" class="cx-chip" data-act="merge">دمج أسماء المنتجات</button><button type="button" class="cx-chip" data-act="segs">الشرائح المخصّصة</button><button type="button" class="cx-chip" data-act="csv">تصدير CSV</button><button type="button" class="cx-chip" data-act="copy">نسخ أرقام القائمة</button><button type="button" class="cx-chip" data-act="import">استيراد CSV</button><input id="cc-file" type="file" accept=".csv,text/csv" hidden></div></div>` : ""}
        ${selP ? `<div class="cx-pb"><b>${esc(selP.title)}</b><span>${fm(rows.length)} عميل اشتروه · إجمالي ${fm(rows.reduce((n, c) => n + ((c.pstat.get(prodSel) || {}).spend || 0), 0))} دج</span><button type="button" class="cx-xb" data-prod="">${IC("x", 14)}إلغاء</button></div>` : ""}
        ${rows.length ? `<table class="cx-t" data-nomc><thead><tr><th class="k"><input type="checkbox" data-pickall aria-label="تحديد الكل" ${rows.length && pickedRows.length === rows.length ? "checked" : ""}></th><th class="cu">العميل</th><th class="pr"><span class="lf">المنتج(ات)</span><span class="ls">المنتج</span></th><th class="od">${prodSel ? '<span class="lf">مرات الشراء</span><span class="ls">مرات</span>' : '<span class="lf">الطلبات</span><span class="ls">طلبات</span>'}</th><th class="sp">${colS}</th><th class="ld">آخر طلب</th><th class="st">الحالة</th><th class="km"></th></tr></thead><tbody>${rows.map(c => { const s = statusOf(c), ps = prodSel ? (c.pstat.get(prodSel) || { n: 0, spend: 0 }) : null; return `<tr data-customer="${esc(c.key)}"><td class="k"><input type="checkbox" data-pick="${esc(c.key)}" ${picked.has(c.key) ? "checked" : ""} aria-label="تحديد"></td><td class="cu"><div class="cx-cu"><span class="cx-av">${IC("user", 16)}</span><span class="cx-nm"><b>${esc(c.name)}</b><small>${esc(c.phone)}</small></span></div></td><td class="pr">${thumbs(c)}</td><td class="od"><span class="dl">${prodSel ? "مرات الشراء" : "طلبات"}</span><b>${ps ? ps.n : c.orders}</b></td><td class="sp"><span class="dl">الإنفاق</span>${fm(ps ? ps.spend : c.spend)} <em>دج</em></td><td class="ld"><span class="dl">آخر طلب</span>${dshort(c.last)}</td><td class="st"><span class="cx-pl ${s[0]}">${IC(s[2], 12)}${s[1]}</span></td><td class="km"><button type="button" class="cx-kb" data-menu="${esc(c.key)}" aria-label="المزيد">${IC("dots", 17)}</button></td></tr>`; }).join("")}</tbody></table>` : '<div class="cx-empty">لا توجد نتائج</div>'}</div>
      <div class="cx-bot"><button type="button" class="cx-bp" data-qa="bulk-list" ${tcount ? "" : "disabled"}>${IC("send", 18)}إنشاء رسالة جماعية ${pickedRows.length ? "للمحدَّدين" : "لكل القائمة"} (${fm(tcount)} عميل)</button><button type="button" class="cx-bs" data-act="add">${IC("adduser", 18)}إضافة عميل جديد</button></div>`;
    } else if (tab === "bulk") body = viewBulk(all);
    else body = viewLoyalty(all);
    host.innerHTML = css() + head + body;
    const car = host.querySelector(".cx-car"); if (car) car.scrollLeft = keepCar;
    badge(all);
    if (tab === "loyalty") { const lh = $("cx-loy"); if (lh) renderMsgs(lh, all); }
    const fit = t => { try { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; } catch (_) { } }, fitAll = () => host.querySelectorAll("textarea").forEach(fit);
    fitAll(); requestAnimationFrame(fitAll); setTimeout(fitAll, 300);
    host.oninput = e => { if (e.target.tagName === "TEXTAREA") fit(e.target); if (e.target.id === "cc-search") { query = e.target.value; const p = e.target.selectionStart; render(); const x = $("cc-search"); x.focus(); x.setSelectionRange(p, p); } else if (tab === "bulk") bulkInput(e); };
    host.onchange = e => { const t = e.target;
      if (t.id === "cc-file") { const f = t.files[0]; t.value = ""; if (f) { const r = new FileReader(); r.onload = () => importPreview(String(r.result || "")); r.readAsText(f); } return; }
      if (t.id === "cc-sort") { sort = t.value; render(); } else if (t.id === "cx-psort") { pSort = t.value; render(); }
      else if (t.id === "cc-threshold") { threshold = Math.max(0, Number(t.value) || 0); try { localStorage.setItem(THRESHOLD, String(threshold)); } catch (_) { } render(); }
      else if (t.dataset.pick != null) { if (t.checked) picked.add(t.dataset.pick); else picked.delete(t.dataset.pick); render(); }
      else if (t.dataset.pickall != null) { if (t.checked) rows.forEach(c => picked.add(c.key)); else rows.forEach(c => picked.delete(c.key)); render(); }
      else if (tab === "bulk") bulkChange(t); };
    host.onclick = e => {
      setTimeout(fitAll, 0);
      const tg = e.target.closest("[data-tab]"); if (tg) { tab = tg.dataset.tab; render(); window.scrollTo && window.scrollTo(0, 0); return; }
      const s = e.target.closest("[data-send]"); if (s) { e.stopPropagation(); const c = all.find(x => x.key === s.dataset.k); if (c) act(s.dataset.send, c).then(render); return; }
      if (e.target.closest("[data-pick],[data-pickall]")) { e.stopPropagation(); return; }
      if (tab === "bulk" && bulkClick(e, all)) return;
      if (tab === "loyalty" && loyClick(e, all)) return;
      const kb = e.target.closest("[data-kpi]"); if (kb) { segment = segment === kb.dataset.kpi ? "all" : kb.dataset.kpi; picked.clear(); fOpen = false; render(); return; }
      const ca = e.target.closest("[data-car]"); if (ca) { const c = host.querySelector(".cx-car"); if (c) c.scrollBy({ left: -Number(ca.dataset.car) * Math.max(120, c.clientWidth * 0.7), behavior: "smooth" }); return; }
      const pr = e.target.closest("[data-prod]"); if (pr) { prodSel = prodSel === pr.dataset.prod ? "" : pr.dataset.prod; picked.clear(); render(); return; }
      const qa = e.target.closest("[data-qa]"); if (qa) { quick(qa.dataset.qa, target); return; }
      const mn = e.target.closest("[data-menu]"); if (mn) { e.stopPropagation(); rowMenu(all.find(x => x.key === mn.dataset.menu)); return; }
      const b = e.target.closest("[data-act],[data-seg],[data-customer]"); if (!b) return;
      if (b.dataset.seg) { segment = b.dataset.seg; picked.clear(); render(); }
      else if (b.dataset.act === "flt") { fOpen = !fOpen; render(); }
      else if (b.dataset.act === "merge") mergeEditor(); else if (b.dataset.act === "csv") exportCsv(rows); else if (b.dataset.act === "copy") copyPhones(rows); else if (b.dataset.act === "segs") segEditor(); else if (b.dataset.act === "import") { const f = $("cc-file"); if (f) f.click(); }
      else if (b.dataset.act === "add") addCustomer();
      else if (b.dataset.customer) detail(b.dataset.customer);
    };
  }
  /* ── الرسائل الجماعية: تحديد المستلمين ← الرسالة ← معاينة وعدد وتأكيد؛ لا يُرسَل شيء تلقائياً ── */
  function bulkAudience(all) {
    let list = bk.aud === "picked" || bk.aud === "list" ? all.filter(c => bk.keys.has(c.key)) : bk.aud === "all" ? all.slice() : all.filter(c => c.segments.includes(bk.aud)), dups = 0;
    if (bk.prods.size) { let tot = 0; list = list.filter(c => { const n = [...bk.prods].filter(k => c.pstat && c.pstat.has(k)).length; tot += n; return n > 0; }); dups = tot - list.length; }
    let dupSent = 0;
    if (!bk.resend && (bk.kind === "gift" || bk.kind === "loyal" || (bk.kind === "bulk" && bk.offerId))) {   /* منع تكرار المكافأة: من وصلته سابقاً يُستبعد ما لم تُطلب إعادة الإرسال */
      const fl = loyFlags(), got = c => { const f = fl[c.key] || {}; return bk.kind === "gift" ? f.rewarded : bk.kind === "loyal" ? f.notified : (f.offers || {})[bk.offerId]; };
      const keep = list.filter(c => !got(c)); dupSent = list.length - keep.length; list = keep;
    }
    return { list, dups, dupSent };
  }
  const audName = id => id === "all" ? "كل العملاء" : id === "picked" || id === "list" ? "المحدَّدون من القائمة" : segmentName(id);
  function msgFor(kind, c, tpl) {
    const a = A(), L = LOY();
    candPref = [...bk.prods];
    if (kind === "offer") return resaleText(c, "BACK-XXXXXX");
    if (kind === "loyal") return loyalText(L.message || a.loyaltyDefaults().message, c);
    if (kind === "gift") return loyalText(L.giftMessage || a.loyaltyDefaults().giftMessage, c);
    return freeText(c, tpl);
  }
  function freeText(c, tpl) {
    const a = A(), cand = candidate(c), o = a && a.siteOrigin ? a.siteOrigin() : "", link = cand.slug ? o + "/p/" + cand.slug + "/" : o + "/";
    return String(tpl || "").replace(/\{name\}/g, firstName(c.name === "—" ? "" : c.name)).replace(/\{product\}/g, cand.product).replace(/\{link\}/g, link);
  }
  function bulkSummary(all) {
    const { list, dups } = bulkAudience(all), el = eligible(list), s = el.skip, n = el.ok.length, first = el.ok[0], sk = [];
    if (s.phone) sk.push("رقم غير صالح: " + s.phone); if (s.blocked) sk.push("قائمة سوداء: " + s.blocked); if (s.optout) sk.push("أوقفوا الرسائل التسويقية: " + s.optout);
    let prev = ""; try { prev = first ? msgFor(bk.kind, first, bk.text) : ""; } catch (_) { prev = ""; }
    return `<div class="cx-note">المستلمون: <b>${fm(n)} عميل</b>${sk.length ? "<br>استُبعد: " + sk.join(" · ") : ""}${dups > 0 ? "<br>اشتروا أكثر من منتج محدَّد ويُحتسبون مرة واحدة (تكرار " + dups + ")" : ""}</div>
      ${first ? `<div class="cc-muted" style="font-size:.78rem">معاينة الرسالة كما تصل إلى ${esc(first.name === "—" ? first.phone : first.name)}</div><div class="cx-pre">${esc(prev)}</div>` : '<div class="cx-empty">لا يوجد مستلمون صالحون بهذه الاختيارات.</div>'}
      <label style="display:flex;gap:.5rem;align-items:center;margin:.6rem 0;font-weight:700;font-size:.84rem"><input type="checkbox" id="bk-ok" ${bk.ok && n ? "checked" : ""} ${n ? "" : "disabled"} style="width:auto"> راجعتُ الرسالة وعدد المستلمين وأؤكد الإرسال</label>
      <button type="button" class="cx-bp" style="width:100%;min-height:48px;border-radius:15px;border:0;font:inherit;font-weight:900;cursor:pointer" data-bk="start" id="bk-start" ${bk.ok && n ? "" : "disabled"}>بدء الإرسال (${fm(n)} عميل)</button>
      <div class="cx-note" style="margin-bottom:0">لا يُرسَل شيء تلقائياً: تُفتح محادثة واتساب لكل عميل بنقرة منك.</div>`;
  }
  const BK_TPLS = [["ترحيب وعرض", BK_TEXT], ["تذكير بإعادة الشراء", "مرحباً {name}،\nبما أنك جربت {product} من قبل، يسعدنا أن نقدم لك عرضاً خاصاً لإعادة الشراء لفترة محدودة فقط!\nاطلبه الآن من هنا: {link}"], ["شكراً لثقتك", "مرحباً {name}،\nشكراً لثقتك بنا، نتمنى أن يكون {product} قد نال إعجابك.\nيمكنك طلبه مجدداً من هنا: {link}"]];
  const BK_VARS = [["{name}", "الاسم"], ["{product}", "المنتج"], ["{link}", "رابط المنتج"]], BK_MODES = [["product", "حسب المنتج", "cube"], ["segment", "حسب الفئة", "tag"], ["due", "إعادة الشراء", "refresh"], ["loyal", "العملاء الأوفياء", "crown"], ["manual", "تحديد يدوي", "users"]];
  function syncAud() { bk.aud = bk.mode === "product" ? "all" : bk.mode === "segment" ? bk.seg : bk.mode === "manual" ? "list" : bk.mode; if (bk.mode !== "product") bk.prods = new Set(); }
    function bulkSummary(all) {
    const { list, dups, dupSent } = bulkAudience(all), el = eligible(list), s = el.skip, n = el.ok.length, first = el.ok[0], sk = [];
    if (s.phone) sk.push("رقم غير صالح: " + s.phone); if (s.blocked) sk.push("قائمة سوداء: " + s.blocked); if (s.optout) sk.push("أوقفوا الرسائل التسويقية: " + s.optout); if (dupSent) sk.push("سبق أن وصلتهم: " + dupSent);
    let prev = ""; try { prev = first ? msgFor(bk.kind, first, bk.text) : ""; } catch (_) { prev = ""; }
    let hp = esc(prev).replace(/(https?:\/\/[^\s<]+)/g, '<span class="lk">$1</span>'); try { const pn = first && candidate(first).product; if (pn) hp = hp.split(esc(pn)).join("<b>" + esc(pn) + "</b>"); } catch (_) { }
    return `<div class="cx-note">المستلمون: <b>${fm(n)} عميل</b>${sk.length ? "<br>استُبعد: " + sk.join(" · ") : ""}${dups > 0 ? "<br>اشتروا أكثر من منتج محدَّد ويُحتسبون مرة واحدة (تكرار " + dups + ")" : ""}</div>
      ${first ? `<div class="cc-muted" style="font-size:.78rem;margin:.2rem 0">معاينة الرسالة كما تصل إلى ${esc(first.name === "—" ? first.phone : first.name)}</div><div class="cx-wa"><div class="cx-pre">${hp}</div><span class="cx-wai">${IC("wa", 24)}</span></div>` : '<div class="cx-empty">لا يوجد مستلمون صالحون بهذه الاختيارات.</div>'}
      ${bk.kind === "gift" || bk.kind === "loyal" || bk.offerId ? `<label class="cx-okl"><input type="checkbox" id="bk-resend" ${bk.resend ? "checked" : ""}> إعادة الإرسال لمن وصلته الرسالة أو المكافأة سابقاً (غير موصى به)</label>` : ""}
      <label class="cx-okl"><input type="checkbox" id="bk-ok" ${bk.ok && n ? "checked" : ""} ${n ? "" : "disabled"}> راجعتُ الرسالة وعدد المستلمين وأؤكد الإرسال</label>
      <div class="cx-note" style="margin-bottom:0">لا يُرسَل شيء تلقائياً: تُفتح محادثة واتساب لكل عميل بنقرة منك.</div>`;
  }
  function bulkBar(all) { const n = eligible(bulkAudience(all).list).ok.length; return `<button type="button" class="cx-bp" data-bk="start" id="bk-start" ${bk.ok && n ? "" : "disabled"}>${IC("send", 18)}بدء الإرسال (${fm(n)} عميل)</button><button type="button" class="cx-bs cx-rb" data-bk="copy" aria-label="نسخ أرقام المستلمين" ${n ? "" : "disabled"}>${IC("copy", 18)}</button>`; }
  function viewBulk(all) {
    syncAud();
    const prods = prodStats(all), segs = SEGS.slice(1).filter(x => !["risk", "due", "loyal"].includes(x[0])).concat((notes.segments || []).map(g => ["c:" + g.id, g.name]));
    if (!bk.text) bk.text = BK_TEXT;
    const { list } = bulkAudience(all), el = eligible(list), sk = el.skip, ex = (sk.phone || 0) + (sk.blocked || 0) + (sk.optout || 0), sp = el.ok.reduce((n, c) => n + c.spend, 0);
    const kp = `<div class="cx-kpis cx-bk"><div class="cx-kpi cx-k5">${IC("star", 22)}<span>عملاء أوفياء</span><b>${fm(all.filter(c => c.segments.includes("loyal")).length)}</b></div><div class="cx-kpi cx-k1">${IC("cart", 22)}<span>مشتريات سابقة</span><b>${fm(sp)} دج</b></div><div class="cx-kpi cx-k2">${IC("users", 22)}<span>عملاء مستهدفون</span><b>${fm(el.ok.length)}</b></div><div class="cx-kpi cx-k3">${IC("ban", 22)}<span>مستبعدون</span><b>${fm(ex)}</b></div></div>`;
    const sel = prods.filter(x => bk.prods.has(x.key)), one = sel[0];
    const pname = !sel.length ? "كل المنتجات" : sel.length === 1 ? one.title : one.title + " + " + (sel.length - 1);
    const thumb = one && one.img ? `<img src="${esc(one.img)}" alt="">` : `<span class="cx-pth">${IC("cube", 18)}</span>`;
    const pill = '<span class="cx-pill2">' + IC("users", 15) + "العملاء المحدَّدون: " + fm(el.ok.length) + "</span>";
    let inner = "", more = "";
    if (bk.mode === "product") { inner = `<button type="button" class="cx-sb" data-bk="ptoggle" aria-expanded="${bk.pOpen}"><span class="l">المنتج</span>${thumb}<b>${esc(pname)}</b><span class="cx-chv">${IC("chd", 16)}</span></button>`; more = bk.pOpen ? `<div class="cx-chips cx-pp">${prods.length ? prods.map(p => `<button type="button" class="cx-chip ${bk.prods.has(p.key) ? "on" : ""}" data-bkprod="${esc(p.key)}">${esc(p.title)}<b>${fm(p.n)}</b></button>`).join("") : '<span class="cc-muted">لا منتجات مُسلَّمة بعد</span>'}</div>` : ""; }
    else if (bk.mode === "segment") inner = `<label class="cx-sb" for="bk-seg"><span class="l">الفئة</span><select id="bk-seg"><option value="all" ${bk.seg === "all" ? "selected" : ""}>كل العملاء</option>${segs.map(([id, l]) => `<option value="${esc(id)}" ${bk.seg === id ? "selected" : ""}>${esc(l)}</option>`).join("")}</select><span class="cx-chv">${IC("chd", 16)}</span></label>`;
    else if (bk.mode === "manual") inner = `<div class="cx-sb"><span class="l">المحدَّدون من القائمة</span><b>${fm(bk.keys.size)}</b>${bk.keys.size ? "" : `<button type="button" class="cx-chip" data-tab="customers">اختر من قائمة العملاء</button>`}</div>`;
    else inner = `<div class="cx-sb"><span class="l">${bk.mode === "due" ? "جاهزون لإعادة الشراء" : "عملاء أوفياء"}</span></div>`;
    const row = `<div class="cx-sr">${inner}${pill}</div>${more}`;
    const free = bk.kind === "bulk";
    return kp + `<div class="cx-card cx-fm"><div class="cx-ct">${IC("users", 20)}١. اختيار المستلمين</div>
      <div class="cx-chips cx-modes">${BK_MODES.map(m => `<button type="button" class="cx-chip cx-md ${bk.mode === m[0] ? "on" : ""}" data-bkmode="${m[0]}">${IC(m[2], 16)}${m[1]}</button>`).join("")}</div>
      ${row}</div>
    <div class="cx-card cx-fm"><div class="cx-ct">${IC("pen", 20)}٢. محتوى الرسالة</div>
      <label for="bk-kind">نوع الرسالة</label><select id="bk-kind"><option value="bulk" ${bk.kind === "bulk" ? "selected" : ""}>رسالة حرة</option><option value="offer" ${bk.kind === "offer" ? "selected" : ""}>عرض خاص بكود شخصي</option><option value="loyal" ${bk.kind === "loyal" ? "selected" : ""}>رسالة وفاء</option>${giftOn() ? `<option value="gift" ${bk.kind === "gift" ? "selected" : ""}>مكافأة الوفاء</option>` : ""}</select>
      ${free ? `<div class="cx-tb"><div class="cx-dd"><button type="button" class="cx-tbn" data-bk="vtoggle">${IC("braces", 16)}إدراج متغير${IC("chd", 14)}</button>${bk.varOpen ? `<div class="cx-pop">${BK_VARS.map(v => `<button type="button" data-ins="bk-text" data-tok="${v[0]}">${v[1]} <code>${v[0]}</code></button>`).join("")}</div>` : ""}</div>
        <div class="cx-dd"><button type="button" class="cx-tbn" data-bk="ttoggle">${IC("layers", 16)}${(() => { const t = BK_TPLS.find(x => x[1] === bk.text); return t ? esc(t[0]) : "قوالب جاهزة"; })()}${IC("chd", 14)}</button>${bk.tplOpen ? `<div class="cx-pop">${BK_TPLS.map((t, i) => `<button type="button" data-tpl="${i}">${t[0]}</button>`).join("")}</div>` : ""}</div></div>
        <div class="cx-ta"><textarea id="bk-text" rows="5" maxlength="500" aria-label="نص الرسالة">${esc(bk.text)}</textarea><span class="cx-cnt" id="bk-cnt">${bk.text.length} / 500</span></div>`
        : `<div class="cx-note">نص هذه الرسالة وقيمة العرض أو المكافأة تُضبط من قسم «الولاء والمكافآت». <button type="button" class="cx-chip" data-tab="loyalty">فتح الإعدادات</button></div>`}</div>
    <div class="cx-card cx-fm"><div class="cx-ct">${IC("eye", 20)}٣. المعاينة والتأكيد</div><div id="bk-sum">${bulkSummary(all)}</div></div>
    <div class="cx-bot" id="bk-bar">${bulkBar(all)}</div>`;
  }
  function bulkRefresh() { const all = dataset(), s = $("bk-sum"); if (s) s.innerHTML = bulkSummary(all); const b = $("bk-bar"); if (b) b.innerHTML = bulkBar(all); }
  function bulkInput(e) { const id = e.target.id; if (id === "bk-text") { bk.text = e.target.value; bk.ok = false; const c = $("bk-cnt"); if (c) c.textContent = bk.text.length + " / 500"; bulkRefresh(); } }
  function bulkChange(t) { if (t.id === "bk-seg") { bk.seg = t.value; bk.ok = false; render(); } else if (t.id === "bk-kind") { bk.kind = t.value; if (t.value !== "bulk") bk.offerId = ""; bk.resend = false; bk.ok = false; render(); } else if (t.id === "bk-resend") { bk.resend = t.checked; bk.ok = false; render(); } else if (t.id === "bk-ok") { bk.ok = t.checked; const b = $("bk-start"); if (b) b.disabled = !t.checked; } }
  function bulkClick(e, all) {
    const md = e.target.closest("[data-bkmode]"); if (md) { bk.mode = md.dataset.bkmode; bk.ok = false; bk.pOpen = false; if (bk.mode === "manual" && !bk.keys.size) bk.keys = new Set(); render(); return true; }
    const p = e.target.closest("[data-bkprod]"); if (p) { const k = p.dataset.bkprod; if (bk.prods.has(k)) bk.prods.delete(k); else bk.prods.add(k); bk.ok = false; render(); return true; }
    const g = e.target.closest("[data-bk]"); if (g) { const k = g.dataset.bk;
      if (k === "ptoggle") { bk.pOpen = !bk.pOpen; render(); return true; }
      if (k === "vtoggle") { bk.varOpen = !bk.varOpen; bk.tplOpen = false; render(); return true; }
      if (k === "ttoggle") { bk.tplOpen = !bk.tplOpen; bk.varOpen = false; render(); return true; }
      if (k === "copy") { copyPhones(eligible(bulkAudience(all).list).ok); return true; }
      if (k === "start") { startCampaign(all); return true; } }
    const tp = e.target.closest("[data-tpl]"); if (tp) { bk.text = BK_TPLS[Number(tp.dataset.tpl)][1]; bk.tplOpen = false; bk.ok = false; render(); return true; }
    const i = e.target.closest("[data-ins]"); if (i) { const ta = $(i.dataset.ins), tk = i.dataset.tok, s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, en = ta.selectionEnd == null ? s : ta.selectionEnd; const v = (ta.value.slice(0, s) + tk + ta.value.slice(en)).slice(0, 500); bk.text = v; bk.varOpen = false; bk.ok = false; render(); const t2 = $("bk-text"); if (t2) { t2.focus(); t2.setSelectionRange(Math.min(s + tk.length, v.length), Math.min(s + tk.length, v.length)); } return true; }
    return false;
  }
  function startCampaign(all) {
    const el = eligible(bulkAudience(all).list).ok; if (!el.length || !bk.ok) return;
    candPref = [...bk.prods]; curTpl = bk.text;
    bk.ok = false; sendQueue(bk.kind, el);
  }
  /* ── الإجراءات السريعة ── */
  function quick(kind, target) {
    bk.ok = false; bk.name = ""; bk.offerId = ""; bk.resend = false; bk.keys = new Set(); bk.prods = prodSel ? new Set([prodSel]) : new Set(); if (!bk.text) bk.text = BK_TEXT;
    if (kind === "bulk-list") { bk.mode = "manual"; bk.kind = "bulk"; bk.keys = new Set(target.map(c => c.key)); bk.prods = new Set(); }
    else if (kind === "reward") { bk.mode = "loyal"; bk.kind = giftOn() ? "gift" : "loyal"; bk.prods = new Set(); }
    else if (kind === "reorder") { bk.mode = "due"; bk.kind = "offer"; }
    else if (kind === "offer") { bk.mode = "segment"; bk.seg = "all"; bk.kind = "offer"; }
    else { bk.mode = "product"; bk.kind = "bulk"; }
    tab = "bulk"; render(); try { window.scrollTo(0, 0); } catch (_) { }
  }
  /* ── قائمة إجراءات العميل (⋮) ── */
  function rowMenu(c) {
    if (!c) return; const loyal = c.segments.includes("loyal"), oo = optedOut(c.key);
    const m = overlay(`<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">${esc(c.name)}</h3><button class="cc-btn" data-x>إغلاق</button></div><div class="cc-rows">
      <button type="button" class="cc-btn" data-rm="detail">عرض التفاصيل</button><button type="button" class="cc-btn" data-rm="wa">فتح واتساب</button>
      <button type="button" class="cc-btn" data-rm="resale">إرسال عرض إعادة الشراء</button>${loyal ? '<button type="button" class="cc-btn" data-rm="loyal">رسالة وفاء</button>' : ""}${loyal && giftOn() ? '<button type="button" class="cc-btn" data-rm="gift">إرسال المكافأة</button>' : ""}
      <button type="button" class="cc-btn" data-rm="opt">${oo ? "السماح بالرسائل التسويقية" : "إيقاف الرسائل التسويقية"}</button></div>`);
    m.addEventListener("click", async e => {
      const b = e.target.closest("[data-rm]"); if (!b) return; const k = b.dataset.rm;
      if (k === "opt") { try { await setOptout(c.key, !oo); m.remove(); render(); toast(oo ? "يستقبل الرسائل التسويقية" : "أُوقفت الرسائل التسويقية له"); } catch (er) { toast("تعذّر الحفظ: " + (er.message || "")); } return; }
      m.remove(); if (k === "detail") detail(c.key); else if (k === "wa") { const d = c.phone.replace(/\D/g, ""); window.open("https://wa.me/" + (d.startsWith("0") ? "213" + d.slice(1) : d.startsWith("213") ? d : "213" + d), "_blank", "noopener"); } else act(k, c).then(render);
    });
  }
  async function setOptout(key, v) { const old = (notes.notes || {})[key] || { tags: [], note: "" }, nn = { ...notes, notes: { ...(notes.notes || {}), [key]: { ...old, optout: !!v } } }; await persist(nn, "تحديث تفضيل الرسائل التسويقية"); notes = nn; }
  /* ── إضافة عميل جديد يدوياً ── */
  function addCustomer() {
    const m = overlay('<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">إضافة عميل جديد</h3><button class="cc-btn" data-x>إغلاق</button></div><div class="ms"><label for="ad-n">الاسم</label><input id="ad-n" maxlength="60"><label for="ad-p">رقم الهاتف</label><input id="ad-p" type="tel" inputmode="tel" dir="ltr" placeholder="05XXXXXXXX"><label for="ad-w">الولاية (اختياري)</label><input id="ad-w" maxlength="40"></div><div style="margin-top:.8rem"><button type="button" class="small" id="ad-ok">حفظ العميل</button></div>');
    m.querySelector("#ad-ok").onclick = async () => {
      const key = phone(m.querySelector("#ad-p").value), name = m.querySelector("#ad-n").value.trim(), wilaya = m.querySelector("#ad-w").value.trim();
      if (!VALID.test(key)) { toast("أدخل رقم هاتف جزائرياً صالحاً"); return; }
      if (counts().some(c => c.key === key)) { toast("هذا الرقم موجود بين العملاء"); return; }
      try { const next = { ...notes, imported: { ...(notes.imported || {}), [key]: { name, phone: key, wilaya } } }; await persist(next, "إضافة عميل"); notes = next; m.remove(); render(); toast("تمت إضافة العميل"); } catch (e) { toast("تعذّر الحفظ: " + (e.message || "")); }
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
    m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-x]")) { render(); } });
    draw();
  }
  /* ══ الولاء والمكافآت: ملخص ← قواعد ← عروض ← سجل ← إرسال ومراجعة (لا يُرسَل شيء تلقائياً ولا يُنشأ خصم تلقائي) ══ */
  const ly = { det: false, logF: "all" };
  const OFK = [["percent", "خصم بنسبة %"], ["fixed", "خصم بمبلغ ثابت (دج)"], ["code", "كود خاص"], ["gift", "هدية"], ["freeship", "توصيل مجاني"]];
  const OFM = "مرحباً {name}،\nلك عرض خاص من متجرنا: {offer}.\n{terms}\nاطلبه الآن من هنا: {link}";
  const OF_TOK = [["name", "الاسم"], ["offer", "العرض"], ["days", "مدة الصلاحية"], ["code", "الكود"], ["terms", "الشروط"], ["product", "المنتج"], ["link", "الرابط"]];
  const OF_ICO = { percent: "tag", fixed: "tag", code: "braces", gift: "gift", freeship: "send" };
  const offerDesc = o => { const v = Number(o.value) || 0, t = o.kind === "percent" ? "خصم " + v + "%" : o.kind === "fixed" ? "خصم " + fm(v) + " دج" : o.kind === "freeship" ? "توصيل مجاني" : o.kind === "code" ? "كود " + (o.code || "خاص") : (o.gift || "هدية"); return t + (Number(o.validDays) > 0 ? " (صالح " + o.validDays + " يوماً)" : ""); };
  const offerText = o => String(o.message || OFM).replace(/\{offer\}/g, offerDesc(o)).replace(/\{days\}/g, Number(o.validDays) > 0 ? o.validDays + " يوماً" : "").replace(/\{terms\}/g, o.terms || "").replace(/\{code\}/g, o.code || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const audLabel = id => id === "loyal" ? "العملاء الأوفياء" : id === "due" ? "جاهزون لإعادة الشراء" : id === "all" ? "كل العملاء" : String(id).startsWith("p:") ? ((g => g ? "مشترو " + g.title : "منتج")(lastCanon && lastCanon.groups.get(String(id).slice(2)))) : segmentName(id);
  const audMatch = (c, id) => id === "all" ? true : String(id).startsWith("p:") ? !!(c.dprods && c.dprods.has(String(id).slice(2))) : c.segments.includes(id);
  const offerSent = (id, fl) => Object.keys(fl).filter(k => fl[k] && fl[k].offers && fl[k].offers[id]).length;
  const dday = iso => String(iso || "").slice(0, 10);
  function rewardDesc(L) { const a = A(); return L.reward === "none" ? "رسالة شكر بلا مكافأة" : L.reward === "points" ? "نقطة لكل " + fm(L.pointsPer) + " دج من المشتريات" : a.rewardText({ total: 0, orders: 0 }); }
  function repeatDesc(R) { return (R.type === "percent" ? "خصم " + R.value + "%" : R.type === "fixed" ? "خصم " + fm(R.value) + " دج" : "توصيل مجاني") + " (صالح " + R.validDays + " يوماً)"; }
  function loyStats(all) {
    const fl = loyFlags(), gift = giftOn(), loyal = all.filter(c => c.segments.includes("loyal")), got = c => { const f = fl[c.key] || {}; return !!(gift ? f.rewarded : f.notified); }, wait = loyal.filter(c => !got(c));
    const sent = Object.keys(fl).filter(k => { const f = fl[k] || {}; return f.rewarded || f.notified || (f.offers && Object.keys(f.offers).length); }).length;
    return { fl, gift, loyal, wait, ready: eligible(wait).ok.length, sent };
  }
  function viewLoyalty(all) {
    const a = A(), L = Object.assign(a.loyaltyDefaults(), a.loyalty || {}), R = Object.assign(a.repeatDefaults(), a.repeat || {}), W = a.welcome || {}, wr = W.register || {}, reg = W.enabled !== false && wr.enabled !== false && !!W.register;
    const st = loyStats(all), lm = loyalMin(), ms = Number(L.minSpend) || 0, due = all.filter(c => c.segments.includes("due")).length, on = L.on !== false;
    const hero = `<div class="cx-lh"><span class="cx-lhi">${IC("medal", 32)}</span><div><h3>الولاء والمكافآت</h3><p>كافئ عملاءك الأوفياء وشجّعهم على الشراء مجدداً</p></div><span class="cx-lhg" aria-hidden="true">${IC("gift", 70)}</span></div>`;
    const kp = `<div class="cx-kpis cx-lk4"><div class="cx-kpi cx-k1">${IC("users", 22)}<span>إجمالي العملاء</span><b>${fm(all.length)}</b></div><div class="cx-kpi cx-k2">${IC("refresh", 22)}<span>جاهزون لإعادة الشراء</span><b>${fm(due)}</b></div><div class="cx-kpi cx-k5">${IC("star", 22)}<span>عملاء أوفياء</span><b>${fm(st.loyal.length)}</b><small>مستحقون لمكافأة: ${fm(st.wait.length)}</small></div><div class="cx-kpi cx-k3">${IC("gift", 22)}<span>مكافآت مرسلة</span><b>${fm(st.sent)}</b></div></div>`;
    const sw = (k, v, label) => `<button type="button" class="cx-sw ${v ? "on" : ""}" role="switch" aria-checked="${v}" aria-label="${esc(label)}" data-ly="sw" data-k="${k}"><i></i></button>`;
    const rl = (k, ic, t, d, v, label, noSw) => `<div class="cx-rl ${v ? "" : "off"}" data-ly="rule" data-k="${k}"><span class="cx-rli">${IC(ic, 20)}</span><b>${t}</b><small>${d}</small><div class="cx-rlf">${noSw ? "" : sw(k, v, label)}<span class="cx-st ${v ? "on" : ""}">${v ? "مفعّلة" : "معطّلة"}</span></div></div>`;
    const regD = reg ? (wr.type === "percent" ? "خصم " + wr.value + "%" : wr.type === "fixed" ? "خصم " + fm(wr.value) + " دج" : wr.type === "gift" ? "منتج هدية" : "توصيل مجاني") + " عند التسجيل" : "هدية للعميل الجديد";
    const rules = `<div class="cx-card"><div class="cx-ct">${IC("shield", 20)}قواعد الولاء</div><div class="cx-rls">
      ${rl("reg", "gift", "هدية التسجيل", regD, reg, "هدية التسجيل")}${rl("loyal", "crown", "العميل الوفي", lm + " طلبات مسلَّمة فأكثر", on, "العميل الوفي")}${rl("spend", "cart", "إجمالي المشتريات", ms > 0 ? "مشتريات مسلَّمة ≥ " + fm(ms) + " دج" : "غير مفعّلة", ms > 0, "إجمالي المشتريات")}${rl("repeat", "refresh", "مكافأة إعادة الشراء", "تذكير بعد " + R.minDays + " يوماً", !R.off, "مكافأة إعادة الشراء")}</div>
      <div class="cx-note">تُحتسب الطلبات المسلَّمة فقط؛ الطلبات الملغاة أو المرجَعة أو غير المسلَّمة لا تُحتسب. العميل في القائمة السوداء أو الذي أوقف الرسائل التسويقية لا يستلم شيئاً.</div></div>`;
    const fl = st.fl, offs = Array.isArray(L.offers) ? L.offers : [];
    const row = (ic, t, d, aud, n, extra, k) => `<div class="cx-of" ${k ? `data-ly="rule" data-k="${k}"` : ""}><span class="cx-oi">${IC(ic, 20)}</span><div class="cx-ob"><b>${t}</b><small>${d}</small><small><span>الفئة</span>: ${aud} · ${fm(n)} عميل</small></div>${extra}</div>`;
    const built = row("refresh", "عرض إعادة الشراء", esc(repeatDesc(R)), "جاهزون لإعادة الشراء", due, `<span class="cx-st ${R.off ? "" : "on"}">${R.off ? "معطّل" : "تلقائي"}</span>`, "repeat")
      + row("crown", "مكافأة العميل الوفي", esc(rewardDesc(L)), "العملاء الأوفياء", st.loyal.length, `<span class="cx-st ${on ? "on" : ""}">${on ? "تلقائي" : "معطّل"}</span>`, "loyal");
    const custom = offs.map(o => row(OF_ICO[o.kind] || "tag", esc(o.name), esc(offerDesc(o)), esc(audLabel(o.aud)), all.filter(c => audMatch(c, o.aud)).length, `<span class="cx-st">أُرسل: ${fm(offerSent(o.id, fl))}</span>${sw("of-" + o.id, o.on !== false, o.name).replace('data-ly="sw" data-k="of-' + o.id + '"', 'data-ly="of-sw" data-id="' + esc(o.id) + '"')}<button type="button" class="cx-kb" data-ly="of-menu" data-id="${esc(o.id)}" aria-label="خيارات العرض">${IC("dots", 18)}</button>`, "")).join("");
    const offers = `<div class="cx-card"><div class="cx-ct">${IC("tag", 20)}العروض والمكافآت<span class="sp"></span><button type="button" class="cx-oa" data-ly="add">${IC("plus", 15)}إضافة عرض</button></div>${built}${custom || '<div class="cx-note">لم تُنشئ عروضاً مخصّصة بعد: أنشئ عرضاً لمنتج أو لفئة عملاء معيّنة ثم أرسله بعد المراجعة.</div>'}</div>`;
    const det = `<div class="cx-card cx-dtc"><button type="button" class="cx-dt" data-ly="det" aria-expanded="${ly.det}">${IC("pen", 18)}<span>الشروط والرسائل والمكافآت بالتفصيل</span><span class="cx-chv">${IC("chd", 16)}</span></button></div>${ly.det ? '<div id="cx-loy"></div>' : ""}`;
    const bar = `<div class="cx-bot cx-lbar"><button type="button" class="cx-bp" data-ly="send" ${st.ready ? "" : "disabled"}>${IC("send", 18)}${st.gift ? "إرسال المكافأة" : "إرسال رسالة وفاء"} (${fm(st.ready)} عميل)</button><button type="button" class="cx-bs" data-ly="log">${IC("list", 18)}سجل الولاء</button></div>`;
    return hero + kp + rules + offers + det + bar;
  }
  async function loyToggle(k) {
    const a = A(); if (!a) return;
    try {
      if (k === "reg") {
        const W = a.welcome || a.welcomeDefaults(); if (!document.getElementById("wl-register-enabled")) a.renderWelcome(); const cb = document.getElementById("wl-register-enabled"); if (!cb) { toast("افتح صفحة أكواد الخصم مرة واحدة ثم أعد المحاولة"); return; }
        cb.checked = !(W.enabled !== false && (W.register || {}).enabled !== false); const en = document.getElementById("wl-enabled"); if (en && cb.checked) en.checked = true; await a.saveWelcome(); a.renderWelcome();
      } else if (k === "loyal") await a.saveLoyalty(Object.assign({}, a.loyalty || {}, { on: !loyalOn() }));
      else if (k === "spend") { const L = a.loyalty || {}, cur = Number(L.minSpend) || 0; await a.saveLoyalty(Object.assign({}, L, cur > 0 ? { minSpend: 0, spendKeep: cur } : { minSpend: Number(L.spendKeep) || 50000 })); }
      else if (k === "repeat") { const R = Object.assign(a.repeatDefaults(), a.repeat || {}); await a.saveRepeat(true, Object.assign({}, R, { off: !R.off })); }
    } catch (er) { toast("تعذّر الحفظ: " + (er.message || "")); }
    render();
  }
  function openRule(k) {
    if (k === "reg") return; ly.det = true; render();
    const id = k === "repeat" ? "ms-card-r" : "ms-card-l";
    setTimeout(() => { const e = $(id); if (e && e.scrollIntoView) e.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  }
  async function saveOffers(offers) { const a = A(); await a.saveLoyalty(Object.assign({}, a.loyalty || {}, { offers })); }
  async function offerToggle(id) { const a = A(), offs = (a.loyalty && a.loyalty.offers || []).map(o => o.id === id ? Object.assign({}, o, { on: o.on === false }) : o); try { await saveOffers(offs); } catch (er) { toast("تعذّر الحفظ: " + (er.message || "")); } render(); }
  function launchOffer(o) {
    bk.ok = false; bk.name = ""; bk.keys = new Set(); bk.prods = new Set(); bk.resend = false; bk.offerId = o.id; bk.kind = "bulk"; bk.text = offerText(o);
    const au = String(o.aud || "loyal");
    if (au === "loyal" || au === "due") bk.mode = au; else if (au.startsWith("p:")) { bk.mode = "product"; bk.prods = new Set([au.slice(2)]); } else { bk.mode = "segment"; bk.seg = au; }
    tab = "bulk"; render(); try { window.scrollTo(0, 0); } catch (_) { }
  }
  function offerMenu(id, all) {
    const a = A(), o = ((a.loyalty && a.loyalty.offers) || []).find(x => x.id === id); if (!o) return;
    const m = overlay(`<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">${esc(o.name)}</h3><button class="cc-btn" data-x>إغلاق</button></div><div class="cc-rows"><button type="button" class="cc-btn" data-om="send">مراجعة وإرسال العرض</button><button type="button" class="cc-btn" data-om="edit">تعديل العرض</button><button type="button" class="cc-btn" data-om="del">حذف العرض</button></div>`);
    m.addEventListener("click", async e => {
      const b = e.target.closest("[data-om]"); if (!b) return; const k = b.dataset.om; m.remove();
      if (k === "send") launchOffer(o); else if (k === "edit") offerForm(o.id);
      else if (k === "del") { if (!confirm(typeof AdminI18n !== "undefined" && AdminI18n.t ? AdminI18n.t("حذف هذا العرض؟") : "حذف هذا العرض؟")) return; try { await saveOffers(a.loyalty.offers.filter(x => x.id !== id)); } catch (er) { toast("تعذّر الحفظ: " + (er.message || "")); } render(); }
    });
  }
  function offerForm(id) {
    const a = A(), all = dataset(), cur = ((a.loyalty && a.loyalty.offers) || []).find(x => x.id === id) || { id: "", name: "", kind: "percent", value: 10, gift: "", code: "", aud: "loyal", validDays: 14, terms: "", message: OFM, on: true };
    const pr = prodStats(all).slice(0, 40), segs = (notes.segments || []).map(g => ["c:" + g.id, g.name]);
    const auds = [["loyal", "العملاء الأوفياء"], ["due", "جاهزون لإعادة الشراء"], ["all", "كل العملاء"]].concat(SEGS.filter(x => ["vip", "repeat", "new", "inactive"].includes(x[0]))).concat(segs);
    const m = overlay(`<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">${id ? "تعديل العرض" : "إضافة عرض"}</h3><button class="cc-btn" data-x>إغلاق</button></div><div class="ms">
      <label for="of-n">اسم العرض</label><input id="of-n" maxlength="60" value="${esc(cur.name)}" placeholder="مثال: عرض العملاء الأوفياء">
      <label for="of-k">نوع العرض</label><select id="of-k">${OFK.map(k => `<option value="${k[0]}" ${cur.kind === k[0] ? "selected" : ""}>${k[1]}</option>`).join("")}</select>
      <div id="of-vb"><label for="of-v">القيمة</label><input id="of-v" type="number" min="1" value="${esc(cur.value || "")}"></div>
      <div id="of-gb"><label for="of-g">وصف الهدية</label><input id="of-g" maxlength="80" value="${esc(cur.gift || "")}"></div>
      <div id="of-cb"><label for="of-c">الكود (أنشئه من أكواد الخصم ثم اكتبه هنا)</label><input id="of-c" dir="ltr" maxlength="24" style="text-transform:uppercase" value="${esc(cur.code || "")}"></div>
      <label for="of-a">الفئة المستهدفة</label><select id="of-a">${auds.map(x => `<option value="${esc(x[0])}" ${cur.aud === x[0] ? "selected" : ""}>${esc(x[1])}</option>`).join("")}${pr.length ? '<optgroup label="مشترو منتج">' + pr.map(p => `<option value="p:${esc(p.key)}" ${cur.aud === "p:" + p.key ? "selected" : ""}>${esc(p.title)}</option>`).join("") + "</optgroup>" : ""}</select>
      <div class="grid2"><div><label for="of-d">صلاحية العرض (أيام) — 0 بلا حد</label><input id="of-d" type="number" min="0" max="365" value="${esc(cur.validDays)}"></div><div><label for="of-t">شروط الاستعمال (اختياري)</label><input id="of-t" maxlength="160" value="${esc(cur.terms || "")}" placeholder="مثال: لطلب واحد"></div></div>
      <label for="of-m">نص الرسالة</label><textarea id="of-m" rows="5" maxlength="500" style="min-height:8.5em">${esc(cur.message || OFM)}</textarea>${toks("of-m", OF_TOK)}
      <div class="cc-muted">معاينة بعميل حقيقي من الفئة</div><div id="of-p" class="cx-prev"></div>
      <div style="display:flex;gap:.5rem;margin-top:.7rem"><button type="button" class="small" id="of-ok">حفظ العرض</button><button type="button" class="small gray" data-x>إلغاء</button></div></div>`);
    const q = i => m.querySelector("#" + i), rd = () => ({ id: cur.id || ("o" + Date.now().toString(36)), name: q("of-n").value.trim(), kind: q("of-k").value, value: Number(q("of-v").value) || 0, gift: q("of-g").value.trim(), code: q("of-c").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ""), aud: q("of-a").value, validDays: Math.max(0, Number(q("of-d").value) || 0), terms: q("of-t").value.trim(), message: q("of-m").value, on: cur.on !== false });
    const fit = t => { try { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; } catch (_) { } };
    const ui = () => { const o = rd(); q("of-vb").hidden = !(o.kind === "percent" || o.kind === "fixed"); q("of-gb").hidden = o.kind !== "gift"; q("of-cb").hidden = o.kind !== "code"; const c = all.find(x => audMatch(x, o.aud) && x.delivered > 0) || all.find(x => audMatch(x, o.aud)) || all[0]; let t = ""; try { t = c ? freeText(c, offerText(o)) : "لا يوجد عملاء بعد لمعاينة الرسالة."; } catch (_) { } q("of-p").textContent = t; fit(q("of-m")); };
    ui(); setTimeout(ui, 200);
    m.addEventListener("input", ui); m.addEventListener("change", ui);
    m.addEventListener("click", e => { const i = e.target.closest("[data-ins]"); if (!i) return; e.stopPropagation(); const ta = q("of-m"), tk = i.dataset.tok, s0 = ta.selectionStart == null ? ta.value.length : ta.selectionStart, en = ta.selectionEnd == null ? s0 : ta.selectionEnd; ta.value = (ta.value.slice(0, s0) + tk + ta.value.slice(en)).slice(0, 500); ta.focus(); ta.setSelectionRange(s0 + tk.length, s0 + tk.length); ui(); });
    q("of-ok").onclick = async () => {
      const o = rd(); if (!o.name) { toast("اكتب اسم العرض"); return; } if ((o.kind === "percent" || o.kind === "fixed") && !(o.value > 0)) { toast("أدخل قيمة العرض"); return; } if (o.kind === "percent" && o.value > 100) { toast("النسبة لا تتجاوز 100%"); return; } if (o.kind === "code" && !o.code) { toast("أدخل الكود"); return; } if (o.kind === "gift" && !o.gift) { toast("اكتب وصف الهدية"); return; }
      const list = ((a.loyalty && a.loyalty.offers) || []).slice(), i = list.findIndex(x => x.id === o.id); if (i > -1) list[i] = o; else list.push(o);
      try { await saveOffers(list); m.remove(); render(); } catch (er) { toast("تعذّر الحفظ: " + (er.message || "")); }
    };
  }
  /* سجل الولاء: من تأهّل ومن وصلته الرسالة أو المكافأة ومتى (من أعلام الإرسال المحفوظة) */
  function loyLog(all) {
    const fl = loyFlags(), a = A(), offs = (a.loyalty && a.loyalty.offers) || [], nm = id => (offs.find(o => o.id === id) || {}).name || "عرض محذوف";
    const rows = all.filter(c => c.segments.includes("loyal") || fl[c.key]).map(c => { const f = fl[c.key] || {}, os = Object.keys(f.offers || {}); return { c, f, os, q: c.segments.includes("loyal"), got: !!(f.rewarded || f.notified || os.length) }; }).sort((x, y) => (y.got - x.got) || y.c.spend - x.c.spend);
    const F = [["all", "الكل"], ["wait", "مؤهلون لم تصلهم مكافأة"], ["got", "وصلتهم"]], cn = id => rows.filter(r => id === "all" || (id === "wait" ? r.q && !r.got : r.got)).length;
    const m = overlay('<div style="display:flex;gap:.6rem;align-items:center"><h3 style="margin:0;flex:1">سجل الولاء</h3><button class="cc-btn" data-x>إغلاق</button></div><div id="lg-body"></div>');
    const draw = () => {
      const list = rows.filter(r => ly.logF === "all" || (ly.logF === "wait" ? r.q && !r.got : r.got)).slice(0, 200);
      m.querySelector("#lg-body").innerHTML = `<div class="cx-chips">${F.map(f => `<button type="button" class="cx-chip ${ly.logF === f[0] ? "on" : ""}" data-lf="${f[0]}">${f[1]}<b>${fm(cn(f[0]))}</b></button>`).join("")}</div>`
        + (list.length ? `<div class="cc-rows">${list.map(r => `<div class="cc-row"><div class="grow"><b>${esc(r.c.name === "—" ? r.c.phone : r.c.name)}</b> <small dir="ltr" class="cc-muted">${esc(r.c.phone)}</small><div class="cc-muted">${fm(r.c.delivered)} طلب مسلَّم · ${fm(r.c.spend)} دج</div><div>${r.q ? '<span class="cc-pill ok">مؤهل</span> ' : ""}${r.f.notified ? `<span class="cc-pill">رسالة وفاء ${dday(r.f.notified)}</span> ` : ""}${r.f.rewarded ? `<span class="cc-pill ok">مكافأة ${dday(r.f.rewarded)}</span> ` : ""}${r.os.map(i => `<span class="cc-pill">${esc(nm(i))} ${dday(r.f.offers[i])}</span> `).join("")}${r.got ? "" : '<span class="cc-pill warn">لم تصله مكافأة</span>'}</div></div></div>`).join("")}</div>` : '<div class="cx-empty">لا توجد سجلات بهذا الاختيار.</div>')
        + (rows.length > 200 ? '<div class="cx-note">يُعرض أول 200 سجل.</div>' : "");
    };
    m.addEventListener("click", e => { const f = e.target.closest("[data-lf]"); if (f) { e.stopPropagation(); ly.logF = f.dataset.lf; draw(); } });
    draw();
  }
  function loyClick(e, all) {
    const g = e.target.closest("[data-ly]"); if (!g) return false; const k = g.dataset.ly;
    if (k === "sw") { e.stopPropagation(); loyToggle(g.dataset.k); return true; }
    if (k === "of-sw") { e.stopPropagation(); offerToggle(g.dataset.id); return true; }
    if (k === "rule") { openRule(g.dataset.k); return true; }
    if (k === "det") { ly.det = !ly.det; render(); return true; }
    if (k === "send") { quick("reward", []); return true; }
    if (k === "log") { loyLog(all); return true; }
    if (k === "add") { offerForm(""); return true; }
    if (k === "of-menu") { offerMenu(g.dataset.id, all); return true; }
    return false;
  }
  /* ── الرسائل والهدايا: رسالة إعادة البيع، رسالة الزبون الوفي، الهدية ── */
  const TOK_R = [["name","الاسم"],["product","المنتج"],["link","رابط المنتج"],["code","الكود"],["offer","وصف العرض"],["days","صلاحية الكود"],["register","دعوة التسجيل"]];
  const TOK_I = [["link","رابط التسجيل"],["gift","هدية التسجيل"]], TOK_L = [["name","الاسم"],["orders","عدد الطلبات"],["reward","المكافأة"]], TOK_G = [["name","الاسم"],["orders","عدد الطلبات"],["gift","الهدية"]];
  const toks = (id, list) => '<div class="cc-toks">' + list.map(t => `<button type="button" class="cc-btn" data-ins="${id}" data-tok="{${t[0]}}">${t[1]}</button>`).join("") + "</div>";
  function renderMsgs(host, all) {
    const a = A(), R = Object.assign(a.repeatDefaults(), a.repeat || {}), L = Object.assign(a.loyaltyDefaults(), a.loyalty || {});
    const box = document.createElement("div");
    box.innerHTML = `<div class="card ms" id="ms-card-r"><h4 style="margin:0 0 .2rem">رسالة إعادة البيع</h4><p class="cc-muted" style="margin:0">تُرسَل لزبون استلم طلبه ليعيد الشراء، وتتضمن كود تخفيض خاصاً به.</p>
      <label for="ms-rmsg">نص الرسالة</label><textarea id="ms-rmsg" rows="6">${esc(R.message || a.repeatMsgDefault())}</textarea>${toks("ms-rmsg", TOK_R)}
      <div class="grid2"><div><label for="ms-rtype">نوع الخصم</label><select id="ms-rtype"><option value="percent" ${R.type==="percent"?"selected":""}>نسبة %</option><option value="fixed" ${R.type==="fixed"?"selected":""}>مبلغ ثابت (دج)</option><option value="freeship" ${R.type==="freeship"?"selected":""}>توصيل مجاني</option></select></div><div><label for="ms-rval">القيمة</label><input id="ms-rval" type="number" min="0" value="${esc(R.value)}"></div>
      <div><label for="ms-rmin">أول تذكير بعد (أيام من تاريخ الطلب)</label><input id="ms-rmin" type="number" min="1" value="${esc(R.minDays)}"></div><div><label for="ms-rmax">آخر موعد للتذكير (أيام)</label><input id="ms-rmax" type="number" min="1" value="${esc(R.maxDays)}"></div><div><label for="ms-rdays">صلاحية الكود (أيام)</label><input id="ms-rdays" type="number" min="1" value="${esc(R.validDays)}"></div></div>
      <label style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" id="ms-rinv" ${R.invite !== false ? "checked" : ""} style="width:auto"> دعوة الزبون للتسجيل في الموقع تلقائياً</label>
      <div id="ms-rinvbox"><label for="ms-rinvmsg">نص دعوة التسجيل (يُضاف في آخر الرسالة)</label><textarea id="ms-rinvmsg" rows="3">${esc(R.inviteMsg || a.registerLineDefault())}</textarea>${toks("ms-rinvmsg", TOK_I)}</div>
      <div class="cc-muted">معاينة الرسالة كما تصل إلى الزبون</div><div id="ms-rprev" class="cx-prev"></div><button type="button" class="small" data-ms="saveR">حفظ رسالة إعادة البيع</button></div>
    <div class="card ms" id="ms-card-l"><h4 style="margin:0 0 .2rem">رسالة الزبون الوفي</h4><p class="cc-muted" style="margin:0">تُرسَل لمن أتمّ العدد المحدَّد من الطلبات المسلَّمة شكراً على وفائه.</p>
      <label for="ms-lth">عدد الطلبات المسلَّمة ليصبح الزبون وفياً</label><input id="ms-lth" type="number" min="1" value="${esc(L.threshold)}">
      <label for="ms-lms">أو بلوغ إجمالي مشترياته المسلَّمة (دج) — 0 لتعطيل الشرط</label><input id="ms-lms" type="number" min="0" step="1000" value="${esc(L.minSpend || 0)}">
      <label for="ms-lmsg">نص الرسالة</label><textarea id="ms-lmsg" rows="5">${esc(L.message)}</textarea>${toks("ms-lmsg", TOK_L)}<div class="cc-muted">معاينة</div><pre id="ms-lprev"></pre></div>
    <div class="card ms" id="ms-card-g"><h4 style="margin:0 0 .2rem">الهدية</h4><p class="cc-muted" style="margin:0">مكافأة الزبون الوفي ورسالة إرسالها إليه.</p>
      <label for="ms-gtype">نوع الهدية</label><select id="ms-gtype"><option value="none" ${L.reward==="none"?"selected":""}>بدون هدية</option><option value="points" ${L.reward==="points"?"selected":""}>نقاط</option><option value="discount" ${L.reward==="discount"?"selected":""}>تخفيض على الطلب القادم</option><option value="fixed" ${L.reward==="fixed"?"selected":""}>تخفيض بمبلغ ثابت</option><option value="code" ${L.reward==="code"?"selected":""}>كود خصم خاص</option><option value="gift" ${L.reward==="gift"?"selected":""}>هدية</option></select>
      <div id="ms-gpts" ${L.reward==="points"?"":"hidden"}><label for="ms-gper">نقطة واحدة لكل ... دج من المشتريات</label><input id="ms-gper" type="number" min="1" value="${esc(L.pointsPer)}"></div>
      <div id="ms-gpct" ${L.reward==="discount"?"":"hidden"}><label for="ms-gpc">نسبة التخفيض %</label><input id="ms-gpc" type="number" min="1" max="100" value="${esc(L.percent)}"></div>
      <div id="ms-gfix" ${L.reward==="fixed"?"":"hidden"}><label for="ms-gfx">مبلغ التخفيض (دج)</label><input id="ms-gfx" type="number" min="1" value="${esc(L.fixed)}"></div>
      <div id="ms-gcode" ${L.reward==="code"?"":"hidden"}><label for="ms-gcd">الكود (أنشئه من أكواد الخصم ثم اكتبه هنا)</label><input id="ms-gcd" dir="ltr" style="text-transform:uppercase" value="${esc(L.code || "")}" placeholder="VIP20"></div>
      <div id="ms-gcond" ${L.reward==="none"||L.reward==="points"?"hidden":""}><div class="grid2"><div><label for="ms-gvd">صلاحية المكافأة (أيام) — 0 بلا حد</label><input id="ms-gvd" type="number" min="0" max="365" value="${esc(L.validDays)}"></div><div><label for="ms-gtm">شروط الاستعمال (اختياري)</label><input id="ms-gtm" maxlength="160" value="${esc(L.terms || "")}" placeholder="مثال: لطلب واحد، لا تُجمع مع عروض أخرى"></div></div></div>
      <div id="ms-ggift" ${L.reward==="gift"?"":"hidden"}><label for="ms-gdesc">وصف الهدية</label><input id="ms-gdesc" value="${esc(L.gift || "")}" placeholder="مثال: عينة مجانية من منتج جديد"></div>
      <label for="ms-gmsg">رسالة الهدية</label><textarea id="ms-gmsg" rows="5">${esc(L.giftMessage || a.loyaltyDefaults().giftMessage)}</textarea>${toks("ms-gmsg", TOK_G)}<div class="cc-muted">معاينة</div><pre id="ms-gprev"></pre>
      <button type="button" class="small" data-ms="saveL">حفظ رسالة الوفاء والهدية</button></div>`;
    host.innerHTML = ""; host.appendChild(box);
    const v = id => { const e = $(id); return e ? e.value : ""; }, n = (id, d) => { const x = Number(v(id)); return v(id) !== "" && isFinite(x) ? x : d; };
    const readR = () => ({ off: !!R.off, minDays: Math.max(1, n("ms-rmin", 21)), maxDays: Math.max(1, n("ms-rmax", 90)), code: String(R.code || ""), validDays: Math.max(1, n("ms-rdays", 14)), type: v("ms-rtype"), value: n("ms-rval", 0), invite: $("ms-rinv").checked, message: v("ms-rmsg"), inviteMsg: (() => { const t = v("ms-rinvmsg").trim(); return t && t !== a.registerLineDefault().trim() ? t : ""; })() });
    const readL = () => ({ threshold: Math.max(1, n("ms-lth", 3)), minSpend: Math.max(0, n("ms-lms", 0)), reward: v("ms-gtype"), percent: Math.min(100, Math.max(1, n("ms-gpc", 10))), pointsPer: Math.max(1, n("ms-gper", 100)), gift: v("ms-gdesc").trim(), fixed: Math.max(1, n("ms-gfx", 500)), code: v("ms-gcd").trim(), validDays: Math.max(0, n("ms-gvd", 0)), terms: v("ms-gtm").trim(), on: L.on !== false, spendKeep: L.spendKeep, offers: L.offers || [], notify: true, message: v("ms-lmsg"), giftMessage: v("ms-gmsg") });
    const sample = k => all.find(c => c.segments.includes(k)) || all.find(c => c.delivered > 0) || all[0];
    const prev = () => {
      const dl = readL(), keep = a.loyalty; a.loyalty = Object.assign({}, a.loyalty || {}, dl);
      const keepR = a.repeat; a.repeat = Object.assign({}, a.repeat || {}, readR());
      try {
        const ib = $("ms-rinvbox"); if (ib) ib.hidden = !$("ms-rinv").checked;
        const cr = sample("due"), cl = sample("loyal"), pr = $("ms-rprev"), pl = $("ms-lprev"), pg = $("ms-gprev");
        if (pr) pr.textContent = cr ? resaleText(cr, "BACK-XXXXXX", v("ms-rmsg")) : "لا يوجد زبائن بعد لمعاينة الرسالة.";
        if (pl) pl.textContent = cl ? loyalText(v("ms-lmsg"), cl) : "لا يوجد زبائن بعد لمعاينة الرسالة.";
        if (pg) pg.textContent = cl ? loyalText(v("ms-gmsg"), cl) : "لا يوجد زبائن بعد لمعاينة الرسالة.";
      } catch (_) { }
      a.loyalty = keep; a.repeat = keepR;
    };
    prev();
    host.oninput = e => { if (/^ms-/.test(e.target.id || "")) prev(); };
    host.onchange = e => { if (e.target.id === "ms-gtype") { const t = e.target.value; $("ms-gpts").hidden = t !== "points"; $("ms-gpct").hidden = t !== "discount"; $("ms-ggift").hidden = t !== "gift"; $("ms-gfix").hidden = t !== "fixed"; $("ms-gcode").hidden = t !== "code"; $("ms-gcond").hidden = t === "none" || t === "points"; } prev(); };
    host.onclick = async e => {
      const i = e.target.closest("[data-ins]"); if (i) { const ta = $(i.dataset.ins), tk = i.dataset.tok, s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, en = ta.selectionEnd == null ? s : ta.selectionEnd; ta.value = ta.value.slice(0, s) + tk + ta.value.slice(en); ta.focus(); ta.setSelectionRange(s + tk.length, s + tk.length); prev(); return; }
      const b = e.target.closest("[data-ms]"); if (!b) return; const k = b.dataset.ms;
      if (k === "saveR") { await a.saveRepeat(false, readR()); }
      else if (k === "saveL") { await a.saveLoyalty(readL()); render(); }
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
    const modal=document.createElement("div");modal.className="cc-overlay";modal.innerHTML=`<section class="cc-detail" role="dialog" aria-modal="true" aria-label="تفاصيل العميل"><div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><h3 style="margin:.2rem 0;color:#cce8ce">${esc(c.name)}</h3><span dir="ltr">${esc(c.phone)}</span><span style="margin-inline-start:auto"><button class="cc-btn" data-modal="wa">واتساب</button> <button class="cc-btn" data-modal="orders">فتح الطلبات</button> <button class="cc-btn" data-modal="export" title="ملف بكل ما نملكه عن هذا الزبون (طلب الاطلاع على البيانات)">⬇️ بيانات الزبون</button> <button class="cc-btn" data-modal="erase" title="محو رقمه من السلال المتروكة">🧹 محو من السلال</button> <button class="cc-btn" data-modal="optout">${optedOut(key) ? "السماح بالرسائل التسويقية" : "إيقاف الرسائل التسويقية"}</button> <button class="cc-btn" data-modal="close" aria-label="إغلاق">إغلاق</button></span></div>
      <p class="cc-muted">${esc(c.wilaya||"—")} · ${c.orders} طلب · ${c.delivered} مسلّمة · إنفاق ${c.spend.toLocaleString("fr-DZ")} دج · متوسط ${Math.round(c.average).toLocaleString("fr-DZ")} دج</p>
      <div class="grid2"><label>الوسوم (مفصولة بفاصلة)<input id="cc-tags" style="display:block;width:100%;margin-top:.35rem" value="${esc(tags.join(", "))}"></label><label>ملاحظة<textarea id="cc-note">${esc(saved.note||"")}</textarea></label></div>
      <div style="margin:.7rem 0"><button class="cc-btn" data-modal="save">حفظ الوسوم والملاحظة</button> <span id="cc-save-msg" class="cc-muted"></span></div>
      <h4>المنتجات المفضلة</h4><p>${c.favorites.length?c.favorites.map(([n,q])=>`${esc(n)} × ${q}`).join(" · "):"—"}</p><h4>سجل الطلبات</h4><div class="cc-rows">${c.history.map(o=>`<div class="cc-row"><div class="grow"><b>#${esc(o.id||"—")}</b> <span class="cc-muted" style="white-space:nowrap">${esc(o.date?new Date(o.date).toLocaleDateString("fr-DZ"):"—")}</span> <span class="cc-pill">${esc(o.status||"—")}</span><div>${parseItems(o).map(i=>`${esc(i.title)} × ${i.qty}`).join("، ")}</div></div><b style="white-space:nowrap">${(Number(o.total)||0).toLocaleString("fr-DZ")} دج</b></div>`).join("")}</div></section>`;
    $("customers-app").appendChild(modal); modal.onclick=async e=>{if(e.target===modal||e.target.closest('[data-modal="close"]')){modal.remove();return;}const b=e.target.closest("[data-modal]");if(!b)return;
      if(b.dataset.modal==="wa"){const d=c.phone.replace(/\D/g,"");window.open("https://wa.me/"+(d.startsWith("0")?"213"+d.slice(1):d.startsWith("213")?d:"213"+d),"_blank","noopener");}
      if(b.dataset.modal==="orders"){const nav=[...document.querySelectorAll(".nav-btn")].find(x=>(x.getAttribute("onclick")||"").includes("'orders'"));if(nav)nav.click();const q=$("order-filter-q");if(q){q.value=c.phone;try{A().applyOrderFilters();}catch(_){}}modal.remove();}
      if(b.dataset.modal==="export"){const data={exported_at:new Date().toISOString(),name:c.name,phone:c.phone,wilaya:c.wilaya||"",tags,note:saved.note||"",orders:c.history.map(o=>({id:o.id,date:o.date,status:o.status,total:o.total,items:parseItems(o).map(i=>i.title+" x"+i.qty),address:[o.wilaya,o.commune].filter(Boolean).join(" / ")}))},u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="customer-"+c.phone+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
      if(b.dataset.modal==="optout"){try{await setOptout(key,!optedOut(key));modal.remove();render();detail(key);}catch(err){toast("تعذّر الحفظ: "+(err.message||""));}return;}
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
  async function saveNote(key,tags,note){const next={...notes,notes:{...(notes.notes||{}),[key]:{...((notes.notes||{})[key]||{}),tags:[...new Set((tags||[]).map(x=>String(x).trim()).filter(Boolean))],note:String(note||"").trim()}}};await persist(next);notes=next;return clone(next.notes[key]);}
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
      if(t==="repeat"||t==="loyalty"){ segment = t==="repeat" ? "due" : "loyal"; tab = "customers"; picked.clear(); t = "customers"; btn = null; arguments[0] = t; arguments[1] = btn; }
      if(t!=="customers")$("tab-customers")?.classList.add("hidden");const r=oldTab.apply(this,arguments);if(t==="customers"){$("tab-customers")?.classList.remove("hidden");render();}return r;};
    let bt=0; const later=()=>{ clearTimeout(bt); bt=setTimeout(()=>{ try{ badge(); }catch(_){} },700); };
    const oldAll=a.renderAll; if(oldAll)a.renderAll=function(){const r=oldAll.apply(this,arguments);const t=$("tab-customers");if(t&&!t.classList.contains("hidden"))render();else later();return r;};
    load().then(()=>{ render(); later(); }); window.addEventListener("storage",e=>{if(e.key===LS){try{notes=JSON.parse(e.newValue)||{notes:{}};render();}catch(_){}}});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  return { productGroups, aggregate, enrich, matchSeg, render, badge, canonizer, normName, state: () => ({ view: tab, tab, product: prodSel, segment, picked: [...picked], bulk: { aud: bk.aud, kind: bk.kind, prods: [...bk.prods] } }), open:detail, reload:load, saveNote, get notes(){return clone(notes);}, get threshold(){return threshold;} };
})();
window.AdminCustomers = AdminCustomers;
