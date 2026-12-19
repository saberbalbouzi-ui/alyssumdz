/* ScoutDeals — عرض عروض Affiliate وعروض الموردين للتاجر داخل صفحة تأهيل المنتجات (قراءة + تتبّع نقرة + طلب عرض).
   الخادم هو المرجع: لا يُرجع إلا المعتمد، وهنا دفاع إضافي: إسقاط بقائمة بيضاء، وhttps فقط للروابط، وkind صحيح، ولا حقول عمولة/اتفاق مهما وصل.
   النوعان منفصلان تماماً (affiliate ≠ supplier). لا بيانات وهمية: بلا مصدر متاح تكون النتيجة قائمة فارغة وحالة صريحة. التحميل يمرّ بنفس بوابة الماسح (API.sb → platform-proxy). */
(function (root, factory) { const D = factory(); if (typeof module !== "undefined" && module.exports) module.exports = D; if (root) root.ScoutDeals = D; })(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  /* داخل نافذة اللوحة: Escape في الإطار لا يصل النافذة الأم، فيُمرَّر إليها لتُغلق */
  try { if (typeof window !== "undefined" && window.parent !== window) document.addEventListener("keydown", function (e) { if (String(e.key || "") === "Escape") window.parent.postMessage({ scoutClose: true }, window.location.origin); }); } catch (x) { }
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
  const https = u => (/^https:\/\/[^\s]+$/i.test(String(u || "")) ? String(u) : "");
  const CUR = { USD: "CN", EUR: "FR", AED: "UAE" };

  function cleanAff(x) {
    if (!x || x.kind !== "affiliate" || !https(x.link)) return null;
    return { kind: "affiliate", id: Math.round(num(x.id)), title: str(x.title, 160), img: https(x.img), link: https(x.link), cat: str(x.cat, 40), price: Math.max(0, num(x.price)), currency: CUR[x.currency] ? x.currency : "USD", weight_g: Math.max(0, Math.round(num(x.weight_g))), weight_src: x.weight_src === "estimated" ? "estimated" : (num(x.weight_g) > 0 ? "entered" : "unknown"), market_price: Math.max(0, Math.round(num(x.market_price))), program: str(x.program, 60), updated_at: Math.round(num(x.updated_at)), disclosure: true };
  }
  function cleanOffer(o) { return o ? { id: Math.round(num(o.id)), title: str(o.title, 160), img: https(o.img), cat: str(o.cat, 40), price_special: Math.max(0, num(o.price_special)), price_regular: Math.max(0, num(o.price_regular)), weight_g: Math.max(0, Math.round(num(o.weight_g))), min_qty: Math.max(1, Math.round(num(o.min_qty))), stock: o.stock == null ? null : Math.max(0, Math.round(num(o.stock))), regions: str(o.regions, 120), payment_terms: str(o.payment_terms, 120), lead_days: Math.max(0, Math.round(num(o.lead_days))), discount_note: str(o.discount_note, 160), updated_at: Math.round(num(o.updated_at)) } : null; }
  function cleanSup(s) {
    if (!s || s.kind !== "supplier") return null;
    return { kind: "supplier", id: Math.round(num(s.id)), name: str(s.name, 80), about: str(s.about, 300), city: str(s.city, 60), regions: str(s.regions, 160), contact_public: str(s.contact_public, 120), verified_at: Math.round(num(s.verified_at)), offers: (Array.isArray(s.offers) ? s.offers : []).map(cleanOffer).filter(Boolean).slice(0, 100) };
  }
  const cleanAll = d => ({ affiliate: (Array.isArray(d && d.affiliate) ? d.affiliate : []).map(cleanAff).filter(Boolean), suppliers: (Array.isArray(d && d.suppliers) ? d.suppliers : []).map(cleanSup).filter(Boolean) });

  /* تحويل عرض إلى منتج للمحرك. Affiliate = مستورد (عملة المصدر + شحن مخصص تقديري)، المورد = محلي بالدينار */
  function affItem(d, shipDzd) {
    const market = CUR[d.currency] || "CN";
    return { id: "aff" + d.id, name: d.title, cat: d.cat, market, shipId: "custom", customShip: shipDzd > 0 ? shipDzd : 0, buy: d.price, weight: d.weight_g, sell: d.market_price || 0, src: { weight: d.weight_src === "estimated" ? "estimated" : undefined, sell: d.market_price ? "actual" : undefined, ship: "estimated" } };
  }
  function offerItem(sup, o) { return { id: "sup" + sup.id + "-" + o.id, name: o.title, cat: o.cat, local: true, buy: o.price_special, ship: 0, weight: o.weight_g, sell: 0 }; }

  /* ───────── الشبكة (نفس بوابة الماسح) ───────── */
  /* داخل إطار اللوحة لا يصل المتصفح إلى API اللوحة مباشرة: يمرّ النداء عبر رسالة إلى النافذة الأم (مسارات /v1/deals/* فقط، بنفس الأصل) */
  function bridge(method, path, body, query) {
    return new Promise(res => {
      const w = typeof window !== "undefined" ? window : null; if (!w || w.parent === w) return res({ ok: false, off: true });
      const id = "sd" + Math.random().toString(36).slice(2);
      const h = e => { if (e.source !== w.parent || e.origin !== w.location.origin || !e.data || e.data.scoutCallId !== id) return; clearTimeout(to); w.removeEventListener("message", h); res(e.data.result || { ok: false, off: true }); };
      const to = setTimeout(() => { w.removeEventListener("message", h); res({ ok: false, off: true }); }, 8000);
      w.addEventListener("message", h); try { w.parent.postMessage({ scoutCall: { id, method, path, body, query } }, w.location.origin); } catch (x) { clearTimeout(to); res({ ok: false, off: true }); }
    });
  }
  async function call(method, path, body, query) {
    try {
      if (typeof API === "undefined" || !API.sb || !API.sb.token) return bridge(method, path, body, query);
      const t = await API.sb.token(); if (!t) return { ok: false, st: 401 };
      const r = await fetch(API.sb.url("/functions/v1/platform-proxy"), { method: "POST", headers: API.sb.headers(t), body: JSON.stringify({ method, path, body, query }) });
      if (r.status === 404) return { ok: false, off: true };
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) return { ok: false, st: r.status, j };
      return { ok: j.status >= 200 && j.status < 300, st: j.status, j: j.data || {} };
    } catch (e) { return { ok: false, st: 0 }; }
  }
  /* يُعيد { state: "ok"|"off"|"error", affiliate, suppliers }؛ src اختياري لحقن مصدر آخر (اختبارات/تكاملات مستقبلية) */
  async function load(src) {
    const get = src || call;
    const [a, s] = await Promise.all([get("GET", "/v1/deals/affiliate", null, { limit: 100 }), get("GET", "/v1/deals/suppliers", null, { limit: 50 })]);
    if ((a && a.off) || (s && s.off)) return { state: "off", affiliate: [], suppliers: [] };
    if (!(a && a.ok) && !(s && s.ok)) return { state: "error", affiliate: [], suppliers: [] };
    return Object.assign({ state: "ok" }, cleanAll({ affiliate: a && a.ok ? a.j.items : [], suppliers: s && s.ok ? s.j.suppliers : [] }));
  }
  async function click(id) { const r = await call("POST", "/v1/deals/affiliate/" + Math.round(num(id)) + "/click", {}); return r.ok ? https(r.j.link) : ""; }
  async function lead(supId, offerId, message) { const r = await call("POST", "/v1/deals/suppliers/" + Math.round(num(supId)) + "/lead", { offer_id: offerId || undefined, message: str(message, 500) }); return !!r.ok; }

  return { cleanAff, cleanSup, cleanAll, affItem, offerItem, load, click, lead, call };
});
