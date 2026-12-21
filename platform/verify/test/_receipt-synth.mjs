/* مولّد وصل تركيبي (بلا أي بيانات أو أسماء حقيقية): ورق فاتح بطباعة نقطية خفيفة على خلفية داكنة، مع تدوير وإضاءة متدرجة وضجيج وضبابية.
 * يُستعمل في اختبار وحدة الكاشف وفي توليد فيديو الكاميرا الوهمية. */
import { boxMean } from "../web/pay/docscan.js";
const hash = (a, b) => { let x = (a * 374761393 + b * 668265263) | 0; x = (x ^ (x >>> 13)) * 1274126177 | 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
/** الحبر عند إحداثيات الوصل (u,v∈0..1): أسطر نص بخانات نقطية شبه عشوائية، مع رأس أسمك */
export function inkAt(u, v, seed = 1) {
  if (u < 0.06 || u > 0.94 || v < 0.08 || v > 0.92) return 0;
  const rows = 14, rv = (v - 0.08) / 0.84 * rows, row = Math.floor(rv), fv = rv - row;
  if (fv < 0.22 || fv > 0.78) return 0;
  const cellsPerRow = 46 - (row % 3) * 6, cu = (u - 0.06) / 0.88 * cellsPerRow, cell = Math.floor(cu), fu = cu - cell;
  if (row === 0 && cell % 2) return 0;
  if (hash(row * 97 + seed, cell) < 0.32) return 0;                    // فراغات بين الكلمات
  const gx = Math.floor(fu * 3), gy = Math.floor((fv - 0.22) / 0.56 * 5);   // شبكة نقاط 3×5 داخل الخانة
  return hash(cell * 7 + gx + seed, row * 11 + gy) < 0.55 ? 1 : 0;
}
/** يرسم إطاراً رمادياً. opts: {w,h,cx,cy,rw,rh (بالنسبة لعرض الإطار),angle(deg),paper,bg,inkDepth,gradient,noise,blur,text,glare,seed,ss} */
export function renderFrame(o = {}) {
  const { w = 384, h = 288, cx = 0.5, cy = 0.5, rw = 0.72, rh = 0.62, angle = 0, paper = 225, bg = 45, inkDepth = 0.18, gradient = 0.15, noise = 3, blur = 0, text = true, glare = 0, seed = 1, ss = 2 } = o;
  const f = new Float32Array(w * h), rad = angle * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad), RW = rw * w, RH = rh * h * (w / w), X0 = cx * w, Y0 = cy * h;
  let rnd = seed * 9301 + 49297; const rand = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const px = x + (sx + 0.5) / ss - X0, py = y + (sy + 0.5) / ss - Y0, rx = px * cs + py * sn, ry = -px * sn + py * cs, u = rx / RW + 0.5, v = ry / RH + 0.5;
      if (u < 0 || u > 1 || v < 0 || v > 1) { acc += bg; continue; }
      const light = 1 - gradient * (u - 0.5) * 2 * 0.5 - gradient * 0.3 * (v - 0.5), ink = text ? inkAt(u, v, seed) : 0;
      acc += paper * light * (1 - inkDepth * ink);
    }
    f[y * w + x] = acc / (ss * ss);
  }
  let out = f; if (blur > 0) out = boxMean(boxMean(f, w, h, blur), w, h, blur);
  const g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) { let v = out[i] + (rand() - 0.5) * 2 * noise * 1.7; g[i] = Math.max(0, Math.min(255, v)); }
  if (glare) { const gw = Math.round(w * Math.sqrt(glare) * 0.9), gh = Math.round(h * Math.sqrt(glare) * 0.9), gx = Math.round(X0 - gw / 2), gy = Math.round(Y0 - gh / 2); for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) if (x >= 0 && y >= 0 && x < w && y < h) g[y * w + x] = 252; }
  return g;
}
/** الزوايا الحقيقية (بالبكسل) TL,TR,BR,BL */
export function trueQuad(o = {}) {
  const { w = 384, h = 288, cx = 0.5, cy = 0.5, rw = 0.72, rh = 0.62, angle = 0 } = o, rad = angle * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad), RW = rw * w, RH = rh * h;
  return [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => ({ x: cx * w + u * RW * cs - v * RH * sn, y: cy * h + u * RW * sn + v * RH * cs }));
}
