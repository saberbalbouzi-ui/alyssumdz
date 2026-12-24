/* مشاهد اصطناعية لإطارات الإثبات الحي (وصل على سطح داكن بزاوية/منظور/تقريب مختلف). للاختبار فقط؛ لا صور حقيقية ولا بيانات شخصية. */
import * as F from "./_forensic-synth.mjs";
import { encode } from "./_forensic-synth.mjs";

/** يركّب وصلاً (JPEG مسطّح) على خلفية داكنة: scale نسبة عرض الوصل من الإطار، rot بالدرجات، persp ضغط الحافة العليا، tx/ty إزاحة مركز */
export function scene(recJpg, { w = 960, h = 720, scale = 0.82, rot = 0, tx = 0, ty = 0, persp = 0, seed = 3, noise = 2, q = 88 } = {}) {
  const { rgba: src, w: sw, h: sh } = F.decodeRgba(recJpg), out = new Uint8Array(w * h * 4), r = F.rng(seed);
  const dw = scale * w, dh = dw * sh / sw, cx = w / 2 + tx, cy = h / 2 + ty, a = -rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x - cx, py = y - cy, ux = px * ca - py * sa, uy = px * sa + py * ca; let u = ux / dw + 0.5; const v = uy / dh + 0.5, k = 1 - persp * (1 - v); if (k > 0.2) u = 0.5 + (u - 0.5) / k;
    const i = (y * w + x) * 4; let R = 30, G = 32, B = 36;
    if (u >= 0 && u < 1 && v >= 0 && v < 1) { const fx = u * (sw - 1), fy = v * (sh - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0, s = (xx, yy, c) => src[(Math.min(sh - 1, yy) * sw + Math.min(sw - 1, xx)) * 4 + c];
      const m = (c) => (s(x0, y0, c) * (1 - dx) + s(x0 + 1, y0, c) * dx) * (1 - dy) + (s(x0, y0 + 1, c) * (1 - dx) + s(x0 + 1, y0 + 1, c) * dx) * dy; R = m(0); G = m(1); B = m(2); }
    const n = r.gauss() * noise; out[i] = Math.max(0, Math.min(255, R + n)); out[i + 1] = Math.max(0, Math.min(255, G + n)); out[i + 2] = Math.max(0, Math.min(255, B + n)); out[i + 3] = 255;
  }
  return encode(out, w, h, q);
}
let saltN = 0;
/** يغيّر بصمة SHA-256 دون لمس البكسلات (مقطع تعليق JPEG): لإنتاج «إطار جديد» لكل طلب بسرعة */
export function salt(jpg, tag = null) { const t = new TextEncoder().encode(tag ?? ("s" + (++saltN) + "-" + Math.random().toString(36).slice(2, 10))), len = t.length + 2, o = new Uint8Array(jpg.length + 4 + t.length); o.set(jpg.subarray(0, 2), 0); o.set([0xff, 0xfe, len >> 8, len & 255], 2); o.set(t, 6); o.set(jpg.subarray(2), 6 + t.length); return o; }
/** مجموعة الإطارات الاصطناعية الأساسية: كامل، زاوية (دوران+منظور+تقريب مختلف)، تفصيل (تقريب قوي على منطقة البيانات) */
export function baseFrames({ seed = 1, variant = 0 } = {}) {
  /* variant>0: وصل آخر فعلاً (مبلغ/تاريخ/كود مختلف) وتركيب مختلف: لتجارب لا يجوز فيها أن تُرصد الصورة «مكررة» من طلب سابق */
  const rec = F.renderReceipt(variant ? { seed, amount: "1500,00", date: "2026 11 30 0912", code: "C-263" } : { seed }), flat = F.capture(rec, { seed: seed + 1 }), sh = variant ? 0.05 : 0;
  return { full: scene(flat, { scale: 0.84 - sh, tx: variant * 18, ty: variant * -14, seed: 11 }), angle: scene(flat, { scale: 0.72 - sh, rot: 11 + variant * 3, persp: 0.14, tx: 40, ty: -25, seed: 12 }), detail: scene(flat, { scale: 2.3, tx: -110 + variant * 30, ty: 10, seed: 13 }) };
}
