/* منسوخ آلياً من assets/js/app.js (نموذج الطلب الخاص بالموقع) بواسطة scripts/gen-ruqya-ship.py — لا تعدّله يدوياً.
   الولايات والبلديات ومكاتب Stop Desk وحساب رسم التوصيل كما في نموذج الطلب نفسه. */
(function(){
"use strict";
function shipBlocked(w, commune, type){
  if(!w) return "";
  if(type === "stop" && __SHIPNOSTOP) return "التوصيل إلى مكتب (Stop Desk) غير متاح حالياً — اختر التوصيل إلى المنزل";
  if(w.xw) return "عذراً، لا يتوفر التوصيل إلى ولاية " + w.name + " حالياً";
  const m = w.xc && commune ? w.xc[commune] : "";
  if(m === "all") return "عذراً، لا يتوفر التوصيل إلى بلدية " + commune + " حالياً";
  if(m === "home" && type !== "stop") return "التوصيل للمنزل غير متاح في بلدية " + commune + (shipDesks(w, null).some(d=>d.commune===commune) ? " — اختر التوصيل إلى مكتب Stop Desk" : "");
  return "";
}
let __OCSC = null, __OCPF = null; const pshipCo = p => __OCSC !== null ? __OCSC : (p && p.shipCo);
let __SHIPCO = null, __SHIPDEF = "", __SHIPSUP = {}, __SHIPCP = {}; let __SHIPNOSTOP = false; let __FLATSHIP = null;     /* «سعر التوصيل الموحّد» من إعدادات نموذج الطلب (checkout.json ⟵ flatShip) */
let __SHIPDK = "", __SHIPDP = [], __SHIPCD = {};
const deskCo = d => (d && d.co) || (/\[(?:Yalidine|EasyAndSpeed)\]\s*$/i.test(String((d && d.name) || "")) ? "yalidine" : "");
const preferDesks = list => { if(!__SHIPDP.length) return list; const by = {}; list.forEach(d => { (by[(d && d.commune) || ""] = by[(d && d.commune) || ""] || []).push(d); });
  return [].concat(...Object.keys(by).map(k => { const g = by[k]; for(const t of __SHIPDP){ const ng = t.charAt(0) === "!", w = ng ? t.slice(1) : t, m = g.filter(d => String((d && d.name) || "").toLowerCase().includes(w) !== ng); if(m.length) return m; }      /* «!كلمة» = كل المكاتب عدا ما يحوي الكلمة */ return g; })); };      /* لكل بلدية على حدة */
const cheapDesks = (list, w) => { try{ const word = (!__SHIPDP.length && w) ? String(__SHIPCD[w.par || w.id] || "").toLowerCase() : ""; if(!word) return list; const m = (list || []).filter(d => String((d && d.name) || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes(word)); return m.length ? m : list; }catch(e){ return list; } };
const deskAddrOf = (w, name, commune) => { try { const all = (w && w.desks) || [], n = String(name || ""), a = all.filter(d => d.name === n), d = a.find(x => commune && x.commune === commune) || a[0]; return d ? String(d.address || "").trim() : ""; } catch (e) { return ""; } };
const shipDesks = (w, p) => { const all = (w && w.desks) ? w.desks : [], pk = typeof pshipCo === "function" ? pshipCo(p) : "", k = (pk && pk !== "zones" && pk !== "free" && pk !== "def") ? pk : __SHIPDK; if(!k) return all;      /* «zones/free/def» مصدر تسعير للصفحة لا شركة: المكاتب تبقى للشركة الافتراضية (كانت «zones» تُعامَل كشركة فتُعرض كل المكاتب) */
  let synced = false; try{ synced = (typeof WILAYAS !== "undefined" ? WILAYAS : []).some(x => (x.desks || []).some(d => deskCo(d) === k)); }catch(e){}
  return synced ? all.filter(d => { const c = deskCo(d); return !c || c === k; }) : all; };     /* شركة التوصيل الافتراضية بلا قائمة مكاتب Stop Desk عبر واجهتها: لا يُعرض التوصيل للمكتب للزبون (يُنشره admin في ship-co.json) */
function applyShipNd(nd, def){
  if(!nd || def !== "yalidine" || typeof WILAYAS === "undefined") return;
  const nz = x=>String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  WILAYAS.forEach(w=>{ const L = nd[w.par || w.id]; if(!L || !L.length) return; const set = new Set(L); (w.communes || []).forEach(c=>{ if(set.has(nz(c))){ w.xc = w.xc || {}; if(!w.xc[c]) w.xc[c] = "all"; } }); });
}
function applyShipList(cos, def){
  if(def !== "yalidine" || typeof WILAYAS === "undefined" || !cos || !cos.yalidine || !cos.yalidine.wl) return;
  const wl = cos.yalidine.wl, nz = x=>String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""), vals = Object.keys(wl).map(k=>wl[k]), find = w=>{ const n = nz(w.name), e = wl[w.id]; return (e && (e[0] === n || e[0].includes(n) || n.includes(e[0]))) ? e : vals.find(v=>v[0] === n); };
  const tops = WILAYAS.filter(w=>!w.par); let hit = 0; tops.forEach(w=>{ if(find(w)) hit++; }); if(hit < 50) return;
  tops.forEach(w=>{ const e = find(w); w.hide = !e || !e[1]; });
  WILAYAS.filter(w=>w.par).forEach(w=>{ const e = find(w); w.hide = !e || !e[1]; });   // الولايات الجديدة 59–69: لا تظهر كولايات إلا إن عدّتها الشركة ولاية (بئر العاتر عند ياليدين ما زالت بلدية تابعة لتبسة)
}
function __adjSkip(w, commune, co){
  if(!co || co.adjMode !== "wilaya") return false; const nk = v => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""), c = nk(commune);
  return !!c && c !== nk(w && w.name);
}
function shipQuote(w, commune, type, sub, co, pf, pa){
  if(!w) return { fee:null, free:false, blocked:false, msg:"" };
  const msg = shipBlocked(w, commune, type); if(msg) return { fee:0, free:false, blocked:true, msg };
  let base = type === "stop" ? w.stop : w.home, flatFree = false, supAdd = 0, adjApplied = 0;
  let src = co || ""; if(src === "free" && !pf) src = "";
  if(src !== "free" && __FLATSHIP && __FLATSHIP.on){ const fv = type === "stop" ? (__FLATSHIP.stop != null ? __FLATSHIP.stop : __FLATSHIP.home) : (__FLATSHIP.home != null ? __FLATSHIP.home : __FLATSHIP.stop); if(fv != null && fv >= 0){ base = Number(fv); src = "zones"; } }     /* سعر موحّد لكل الولايات: يحلّ محلّ أسعار الشركة/المناطق ولا إضافة بلدية؛ التوصيل المجاني بالولاية/الحدّ يبقى */
  if(src === "free"){
    const v = type === "stop" ? (pf.stop !== null ? pf.stop : pf.home) : (pf.home !== null ? pf.home : pf.stop);
    if(v !== null && v >= 0){ base = v; flatFree = v === 0; }
  } else if(src !== "zones"){
    const key = src || __SHIPDEF;
    if(key && __SHIPCO && __SHIPCO[key] && __SHIPCO[key].prices){ const t = __SHIPCO[key].prices[w.id], v = t ? Number(type === "stop" ? t.stop : t.home) : 0; if(v > 0){ base = v; const aj = (pa !== undefined && pa !== null) ? pa : (Number(__SHIPCO[key].adj) || 0); if(aj && !__adjSkip(w, commune, __SHIPCO[key])){ const nb = Math.max(0, base - aj); adjApplied = base - nb; base = nb; } } }   // تعديل سعر التوصيل المعروض للزبون (يُطرح من سعر الشركة؛ سالب = يزيد)
  }
  const kcm = String(commune || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""), ckey = src !== "free" && src !== "zones" ? (src || __SHIPDEF) : "", adjOnly = !!(ckey && __SHIPCO && __SHIPCO[ckey] && __SHIPCO[ckey].adjMode === "wilaya" && kcm), cpd = !adjOnly && ckey === "yalidine" && kcm && __SHIPCP[w.par || w.id] && __SHIPCP[w.par || w.id][kcm];
  if(cpd && (type === "stop" ? cpd[1] : cpd[0]) > 0){      // سعر البلدية المستقل عند الشركة (مطلق) — منفصل عن سعر الولاية؛ يبقى تعديل السعر المعروض (adj) مطبَّقاً عليه
    const wb = base, aj = (pa !== undefined && pa !== null) ? pa : (Number(__SHIPCO[ckey] && __SHIPCO[ckey].adj) || 0), nb = Math.max(0, Number(type === "stop" ? cpd[1] : cpd[0]) - aj);
    supAdd = nb - wb; adjApplied = aj ? Number(type === "stop" ? cpd[1] : cpd[0]) - nb : 0; base = nb;
  } else if(src !== "free" && src !== "zones" && !adjOnly && !(ckey && __SHIPCO && __SHIPCO[ckey] && __SHIPCO[ckey].own)){      /* شركة تعريفتها كاملة (DHD وZR وWeCan…): لا تُضاف إليها إضافات بلديات ياليدين */            // (أسعار المناطق = سعر الولاية فقط بلا إضافة بلدية) إضافة البلدية (Supplément commune) عند شركة التوصيل: تُضاف لسعر الولاية
    const cs = __SHIPSUP[w.par || w.id], k = String(commune || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""), d = cs && k && cs[k];
    if(d){ const add = Number(type === "stop" ? d[1] : d[0]) || 0; if(add){ const nb = Math.max(0, base + add); supAdd = nb - base; base = nb; } }
  }
  const free = flatFree || !!(type === "stop" ? w.fs : w.fh) || !!(w.fo && sub >= w.fo);
  return { fee: free ? 0 : base, free, blocked:false, msg:"", sup: free ? 0 : supAdd, adj: free ? 0 : adjApplied };      // sup: إضافة البلدية داخل fee (لا تُعرض للزبون؛ تُسجَّل في الطلب لمعاينة المدير)
}
function shipOptLabel(w, c){ return (w && w.xc && w.xc[c] === "all") ? c + " (غير متوفر)" : c; }
function commHidden(w, c){
  if(__SHIPDEF !== "yalidine" || !w) return false; const cp = __SHIPCP[w.par || w.id]; if(!cp) return false;
  const nz = x=>String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""), keys = Object.keys(cp), has = n=>{ const k = nz(n); return keys.some(y=>y === k || y.includes(k) || k.includes(y)); };
  const all = w.communes || []; if(all.length && all.filter(has).length / all.length < .7) return false;
  return !has(c);
}
function commOpts(w){
  const out = ((w && w.communes) || []).filter(c=>!commHidden(w, c)).map(c=>({ c, w, kid:false }));
  if(w && !w.par && typeof WILAYAS !== "undefined") WILAYAS.filter(k=>k.par === w.id).forEach(k=>(k.communes || []).forEach(c=>{ if(!commHidden(k, c) && !out.some(x=>x.c === c)) out.push({ c, w:k, kid:!k.hide }); }));
  return out;
}

function __load(base){
  var a = fetch(base + "assets/data/ship-co.json", {cache:"no-store"}).then(r=>r.ok?r.json():null).then(j=>{ if(j && j.companies){ __SHIPCO = j.companies; __SHIPDEF = j.def || ""; __SHIPDK = j.dk || ""; __SHIPDP = String(j.dp || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean); __SHIPCD = (j.cd && typeof j.cd === "object") ? j.cd : {}; __SHIPNOSTOP = !!j.noStop; __SHIPSUP = j.sup || {}; __SHIPCP = j.cp || {}; try{ applyShipNd(j.nd, j.def); applyShipList(j.companies, j.def); }catch(e){} } }).catch(()=>{});
  var b = fetch(base + "assets/data/checkout.json", {cache:"no-store"}).then(r=>r.ok?r.json():null).then(cfg=>{ if(!cfg) return; try{ const fs = cfg.flatShip, nn = v=>(v === undefined || v === null || v === "" || !isFinite(Number(v)) || Number(v) < 0) ? null : Number(v); __FLATSHIP = (fs && typeof fs === "object" && fs.on && (nn(fs.home) !== null || nn(fs.stop) !== null)) ? { on:true, home:nn(fs.home), stop:nn(fs.stop) } : null; }catch(e){ __FLATSHIP = null; } window.RQ_WA = String(cfg.waNumber || "").replace(/[^\d]/g, ""); }).catch(()=>{});
  return Promise.all([a, b]);
}
let __PRODS = {}, __ZONES = false;
var API = {
  load: __load,
  wilayas: function(){ return (typeof WILAYAS === "undefined" ? [] : WILAYAS).filter(function(w){ return !w.hide; }); },
  byId: function(id){ return (typeof WILAYAS === "undefined" ? [] : WILAYAS).find(function(w){ return w.id == id; }) || null; },
  communes: function(w){ return commOpts(w).map(function(x){ return { name: x.c, label: shipOptLabel(x.w, x.c) + (x.kid ? " — ولاية " + x.w.name : ""), kid: x.kid ? x.w.id : 0, off: !!(x.w.xc && x.w.xc[x.c] === "all") }; }); },
  desks: function(w, commune){ if(!w) return []; var all = shipDesks(w, null), d0 = commune ? all.filter(function(d){ return d.commune === commune; }) : all; return cheapDesks(preferDesks(d0), w); },
  deskAddr: deskAddrOf,
  blocked: shipBlocked,
  /* إعدادات توصيل منتجات الكتالوج (مثل app.js: cartShipCo/cartShipPf/cartShipAdj): المنتج قد يحدّد مصدر تسعيره (zones أو free أو شركة) وأسعاراً حرّة وخصماً؛ تُمرَّر شرائح السلة فيطابق الرسم رسم الموقع */
  setProducts: function(m){ __PRODS = m || {}; },
  /* قرار المالك: متجر صفحة المتابعة يعتمد توصيل المناطق (أسعار الولايات من إعداد الموقع) لكل السلة، لا تعريفة شركة ولا إعداد المنتج */
  useZones: function(on){ __ZONES = !!on; },
  quote: function(w, commune, type, sub, slugs){
    if(__ZONES) return shipQuote(w, commune, type, sub, "zones", null, null);
    var P = __PRODS || {}, ss = (slugs || []).filter(Boolean), num = function(v){ return (v === undefined || v === null || v === "" || isNaN(Number(v))) ? null : Number(v); };
    var set = {}, co = ""; ss.forEach(function(k){ set[(P[k] && P[k].co) || ""] = 1; }); if(Object.keys(set).length === 1) co = Object.keys(set)[0];
    var one = (function(){ var u = {}; ss.forEach(function(k){ u[k] = 1; }); var ks = Object.keys(u); return ks.length === 1 ? (P[ks[0]] || null) : null; })(), pf = null, pa = null;
    if(one){ if(one.co === "free"){ var f = { home: num(one.fh), stop: num(one.fs) }; pf = (f.home === null && f.stop === null) ? null : f; } var a = num(one.adj); pa = a === null ? null : Math.round(a); }
    return shipQuote(w, commune, type, sub, co, pf, pa);
  },
  noStop: function(){ return __SHIPNOSTOP; }
};
window.RQShip = API;
})();
