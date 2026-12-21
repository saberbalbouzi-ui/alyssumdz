/* تحليل الختم (حبر أزرق أو أحمر/أرجواني كما في وصولات البريد الحقيقية): وجود شكل دائري حلقي بحجم معقول. وجود الختم وحده ليس دليل أصالة؛ تلاعب الختم يُكتشف من تراكب إشارات الضجيج/النسخ مع صندوقه (decision.js). */
export function analyzeStamp(img) {
  const { w, h, rgba } = img, s = Math.max(1, Math.floor(Math.max(w, h) / 700)), mw = Math.floor(w / s), mh = Math.floor(h / s), mask = new Uint8Array(mw * mh); let blue = 0;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = ((y * s) * w + x * s) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]; if ((b > 80 && b - Math.max(r, g) >= 26) || (r > 110 && r - g >= 45 && r - b >= 12)) { mask[y * mw + x] = 1; blue++; } }
  const seen = new Uint8Array(mw * mh), comps = [];
  for (let p = 0; p < mask.length; p++) { if (!mask[p] || seen[p]) continue; const st = [p]; seen[p] = 1; let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0, sy = 0;
    while (st.length) { const q = st.pop(), x = q % mw, y = (q / mw) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= mw || yy >= mh) continue; const k = yy * mw + xx; if (mask[k] && !seen[k]) { seen[k] = 1; st.push(k); } } }
    comps.push({ n, box: { x: x0 * s, y: y0 * s, w: (x1 - x0 + 1) * s, h: (y1 - y0 + 1) * s }, cx: sx / n, cy: sy / n, x0, y0, x1, y1 }); }
  let best = null; for (const c of comps) { const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1; if (bw * s < 70 || bw * s > Math.max(w, h) * 0.5 || c.n < 120) continue; const aspect = bw / bh, fill = c.n / (bw * bh), cen = Math.hypot(c.cx - (c.x0 + bw / 2), c.cy - (c.y0 + bh / 2)) / bw; if (aspect > 0.78 && aspect < 1.28 && fill < 0.55 && cen < 0.12 && (!best || c.n > best.n)) best = { ...c, aspect: +aspect.toFixed(2), fill: +fill.toFixed(2) }; }
  return { present: !!best, count: comps.filter((c) => c.n >= 120).length, box: best?.box ?? null, aspect: best?.aspect ?? null, fill: best?.fill ?? null, blue_share: +(blue / (mw * mh)).toFixed(4) };
}
