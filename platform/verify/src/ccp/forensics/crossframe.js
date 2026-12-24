/* مقارنة الإطارات الثلاثة (كامل / زاوية / تفصيل) من جلسة كاميرا واحدة. نقية: لا قاعدة بيانات ولا شبكة.
 * الهدف: كشف إطار ثابت مكرَّر (صورة واحدة تُغذّى بكاميرا افتراضية)، وتناقض الحقول بين الإطارات، وإطارات لا تنتمي إلى وثيقة واحدة.
 * اختلاف الإضاءة والمنظور الطبيعي ليس دليل تزوير: نقيسه ونسجّله فقط، والقرار لـ decision.js. */
import { decode, boxResize, pHash, hamming } from "./image.js";
import { analyzeFrame } from "../../../web/pay/docscan.js";   // الكاشف نفسه المستعمل في واجهة المشتري (دالة نقية)

const W = 320;
/** هندسة إطار واحد: رباعي الورقة، المنظور (انحراف الزوايا)، الزاوية، النسبة، المساحة، متوسط الإضاءة، بصمة إدراكية */
export function frameGeometry(u8) {
  const d = decode(u8); if (d.error) return { error: d.error };
  const tw = Math.min(W, d.w), th = Math.max(8, Math.round(d.h * tw / d.w)), g = boxResize(d.gray, d.w, d.h, tw, th);
  let lum = 0; for (let i = 0; i < g.length; i++) lum += g[i]; lum /= g.length;
  const a = analyzeFrame(g, tw, th), out = { w: d.w, h: d.h, found: !!a.found, lum: Math.round(lum * 10) / 10, ph: pHash(d.gray, d.w, d.h), sharp: a.metrics?.sharp ?? null };
  if (a.found && a.quad) {
    const q = a.quad.map((p) => ({ x: p.x * tw, y: p.y * th })), L = (p, r) => Math.hypot(p.x - r.x, p.y - r.y);
    const top = L(q[0], q[1]), bot = L(q[3], q[2]), left = L(q[0], q[3]), right = L(q[1], q[2]);
    out.area = Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0)) / 2 / (tw * th);
    out.aspect = ((top + bot) / 2) / Math.max(1, (left + right) / 2); out.rot = Math.atan2(q[1].y - q[0].y, q[1].x - q[0].x) * 180 / Math.PI;
    out.persp = Math.abs(top - bot) / Math.max(1, Math.max(top, bot)) + Math.abs(left - right) / Math.max(1, Math.max(left, right));   // اختلاف الأضلاع المتقابلة = منظور
    out.dev = a.metrics?.dev ?? null;
  }
  return out;
}
/** هل تغيّر المنظور/الزاوية/الحجم بين إطارين؟ (يتطلب اكتشاف الورقة في كليهما، وإلا غير معروف) */
export function geometryDelta(a, b) {
  if (!a?.found || !b?.found || a.area == null || b.area == null) return { known: false, changed: null };
  const area = Math.abs(b.area / Math.max(a.area, 1e-6) - 1), rot = Math.abs(b.rot - a.rot), aspect = Math.abs(b.aspect / Math.max(a.aspect, 1e-6) - 1), persp = Math.abs(b.persp - a.persp);
  return { known: true, area: +area.toFixed(3), rot: +rot.toFixed(2), aspect: +aspect.toFixed(3), persp: +persp.toFixed(3), changed: area > 0.06 || rot > 2.5 || aspect > 0.05 || persp > 0.04 };
}
const digitsOf = (t) => new Set(String(t ?? "").replace(/[Oo]/g, "0").match(/\d{5,}/g) ?? []);
const wordsOf = (t) => new Set((String(t ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !["reçu", "recu", "operation", "versement", "montant", "total", "taxe", "date", "heure", "algerie", "poste"].includes(w)));
/** تناقض الحقول المقروءة من الإطارين 1 و3 (كلاهما قُرئ وكانا مختلفين): مبلغ، مرجع، تاريخ، رقم حساب */
export function fieldConflicts(p1, p3) {
  const out = []; if (!p1 || !p3) return out;
  if (p1.amount_minor != null && p3.amount_minor != null && p1.amount_minor !== p3.amount_minor) out.push("amount");
  if (p1.op_ref && p3.op_ref && p1.op_ref !== p3.op_ref) out.push("op_ref");
  if (p1.date_at != null && p3.date_at != null && Math.abs(p1.date_at - p3.date_at) > 90) out.push("date");
  const n1 = p1.ccp_numbers ?? [], n3 = p3.ccp_numbers ?? [];
  if (n1.length && n3.length && !n1.some((a) => n3.some((b) => a === b || a.endsWith(b) || b.endsWith(a)))) out.push("ccp_number");
  return out;
}
/** انتماء الإطارين لوثيقة واحدة: تقاطع الأرقام الطويلة والكلمات اللاتينية. false = لا تقاطع رغم وجود نص كافٍ في الإطارين */
export function sameDocument(t1, t3) {
  const d1 = digitsOf(t1), d3 = digitsOf(t3), w1 = wordsOf(t1), w3 = wordsOf(t3);
  if ((d1.size + w1.size) < 3 || (d3.size + w3.size) < 3) return null;   // نص غير كافٍ للحكم
  for (const x of d1) for (const y of d3) if (x === y || x.includes(y) || y.includes(x)) return true;
  for (const x of w1) if (w3.has(x)) return true;
  return false;
}
/** المقارنة الكاملة. frames: [{idx,u8}] بترتيب 1..3؛ texts: نصوص OCR لكل إطار؛ parsed: نتائج parseReceipt للإطارين 1 و3 */
export function compareFrames(geos, { texts = [], parsed = [] } = {}) {
  const [g1, g2, g3] = geos, pairs = {}, ph = (a, b) => (a?.ph && b?.ph ? hamming(a.ph, b.ph) : null);
  pairs["1-2"] = { ph: ph(g1, g2), geo: geometryDelta(g1, g2), lum: g1 && g2 ? +Math.abs(g1.lum - g2.lum).toFixed(1) : null };
  pairs["1-3"] = { ph: ph(g1, g3), geo: geometryDelta(g1, g3), lum: g1 && g3 ? +Math.abs(g1.lum - g3.lum).toFixed(1) : null };
  pairs["2-3"] = { ph: ph(g2, g3), geo: geometryDelta(g2, g3), lum: g2 && g3 ? +Math.abs(g2.lum - g3.lum).toFixed(1) : null };
  const p12 = pairs["1-2"], p13 = pairs["1-3"];
  // زاوية متغيّرة: إما تغيّر هندسة الورقة المقيس، أو اختلاف بصمة إدراكية واضح
  const angleChanged = p12.geo.known ? !!p12.geo.changed || (p12.ph ?? 0) >= 6 : (p12.ph ?? 0) >= 6;
  // إطار ثابت: الإطاران 1 و2 متطابقان تقريباً بصمةً وهندسةً وإضاءةً (صورة واحدة مُغذّاة)، أو متطابقان تماماً
  const staticFrames = (p12.ph ?? 99) <= 2 && !(p12.geo.known && p12.geo.changed) && (p12.lum ?? 99) < 1.2;
  // تفصيل أقرب: بصمة مختلفة عن الإطار الكامل أو مساحة ورقة أكبر
  const detailCloser = (p13.ph ?? 0) >= 5 || (p13.geo.known && p13.geo.area >= 0.15);
  return { pairs, angle_changed: angleChanged, static: staticFrames, detail_closer: detailCloser,
    conflicts: fieldConflicts(parsed[0], parsed[2]), same_document: sameDocument(texts[0], texts[2]) };
}
