/* كاشفات التلاعب بالبكسلات (طبقة Image Forensics) — خوارزميات كلاسيكية مفتوحة بلا نماذج خارجية.
 * كل كاشف يعيد إشارات { id, level: weak|moderate|strong, score, box?, detail }. لا يوجد كاشف واحد يكفي للرفض وحده إلا بشروط صريحة في decision.js.
 * القيود المعلنة: لا تكشف التلاعب قبل الطباعة/التصوير (تزوير ورقي)، ولا خصماً يطابق الضجيج ويعيد الضغط بإزاحة وتصغير؛ وتضعف بعد تصغير شديد
 * (واتساب) لأن الضجيج المحلي يُمحى. العتبات مضبوطة على بيانات اصطناعية أولاً وتحتاج معايرة بصور حقيقية (docs/CCP-FORENSICS.md). */
import { boxResize } from "./image.js";

const WORK_MAX = 1600;
const clampI = (v, a, b) => (v < a ? a : v > b ? b : v);
export function prepare(img) { // يصغّر عند الحاجة لضبط الكلفة
  const s = Math.max(img.w, img.h) > WORK_MAX ? WORK_MAX / Math.max(img.w, img.h) : 1, w = s === 1 ? img.w : Math.round(img.w * s), h = s === 1 ? img.h : Math.round(img.h * s);
  /* مستوى الصبغة (أعلى قناة − أدنى قناة) بأخذ عيّنة بأقرب جار: يُستعمل لاستبعاد الأحزمة الملوّنة المطبوعة من مقارنة الضجيج */
  let c = null; if (img.rgba) { c = new Float32Array(w * h); for (let y = 0; y < h; y++) { const sy = Math.min(img.h - 1, Math.floor(y / (s === 1 ? 1 : s))); for (let x = 0; x < w; x++) { const sx = Math.min(img.w - 1, Math.floor(x / (s === 1 ? 1 : s))), q = (sy * img.w + sx) * 4, r = img.rgba[q], g = img.rgba[q + 1], b = img.rgba[q + 2]; c[y * w + x] = Math.max(r, g, b) - Math.min(r, g, b); } } }
  return s === 1 ? { w, h, g: img.gray, scale: 1, c } : { w, h, g: boxResize(img.gray, img.w, img.h, w, h), scale: s, c };
}
/** وسيط 3×3 (شبكة فرز) */
function median3(g, w, h) {
  const o = new Float32Array(g.length), v = new Float32Array(9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let k = 0; for (let dy = -1; dy <= 1; dy++) { const yy = clampI(y + dy, 0, h - 1); for (let dx = -1; dx <= 1; dx++) v[k++] = g[yy * w + clampI(x + dx, 0, w - 1)]; }
    for (let i = 1; i < 9; i++) { const t = v[i]; let j = i - 1; while (j >= 0 && v[j] > t) { v[j + 1] = v[j]; j--; } v[j + 1] = t; } o[y * w + x] = v[4]; }
  return o;
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const mad = (a, m) => median(a.map((x) => Math.abs(x - m))) * 1.4826;
const unscale = (b, s) => ({ x: Math.round(b.x / s), y: Math.round(b.y / s), w: Math.round(b.w / s), h: Math.round(b.h / s) });

/** ① خريطة ضجيج الورق: ضجيج الحسّاس على أسطح الورق الملساء يجب أن يتقارب في الصورة كلها؛ منطقة «نظيفة» جداً = مسح/لصق/كتابة رقمية */
function boxBlur(g, w, h, r) { const t = new Float32Array(g.length), o = new Float32Array(g.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += g[y * w + clampI(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += g[y * w + clampI(x + r + 1, 0, w - 1)] - g[y * w + clampI(x - r, 0, w - 1)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clampI(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[clampI(y + r + 1, 0, h - 1) * w + x] - t[clampI(y - r, 0, h - 1) * w + x]; } }
  return o; }
export function noiseMap(P, resid) {
  const { w, h, g, c } = P, gs = boxBlur(g, w, h, 3), T = 24, tx = Math.floor(w / T), ty = Math.floor(h / T), sig = new Float32Array(tx * ty).fill(NaN), chr = new Float32Array(tx * ty).fill(NaN);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const vals = []; for (let y = j * T; y < j * T + T; y += 2) for (let x = i * T; x < i * T + T; x += 2) vals.push(gs[y * w + x]); vals.sort((a, b) => a - b); const L = vals[Math.floor(vals.length * 0.75)]; if (L > 246 || L < 40) continue; // مناطق محروقة/مظلمة بلا ضجيج طبيعي
    let s = 0, s2 = 0, n = 0; for (let y = j * T + 4; y < j * T + T - 4; y++) for (let x = i * T + 4; x < i * T + T - 4; x++) { const p = y * w + x, gx = Math.abs(gs[p + 4] - gs[p - 4]) + Math.abs(gs[p + 4 * w] - gs[p - 4 * w]); if (gs[p] > L - 5 && gx < 5) { const r = resid[p]; s += r; s2 += r * r; n++; } }
    if (n >= 120) { sig[j * tx + i] = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)); if (c) { let cs = 0, cn = 0; for (let y = j * T; y < j * T + T; y += 3) for (let x = i * T; x < i * T + T; x += 3) { cs += c[y * w + x]; cn++; } chr[j * tx + i] = cs / cn; } }
  }
  if (c) { const cv = [...chr].filter((v) => !Number.isNaN(v)); if (cv.length >= 12) { const mc = median(cv); for (let k = 0; k < sig.length; k++) if (chr[k] > mc + 14) sig[k] = NaN; } }
  const ok = [...sig].filter((v) => !Number.isNaN(v)); if (ok.length < 12) return { usable: false, tiles: ok.length, signals: [] };
  const m = median(ok), sd = Math.max(mad(ok, m), 0.06 * m), out = { usable: true, median: +m.toFixed(3), tiles: ok.length, clean: [], noisy: [] };
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) { const v = sig[j * tx + i]; if (Number.isNaN(v)) continue; const z = (v - m) / sd; if (v < 0.5 * m && z < -4) out.clean.push([i, j, v / m]); else if (v > 1.45 * m && z > 4) out.noisy.push([i, j, v / m]); }
  out.T = T; out.tx = tx; out.ty = ty; return out;
}
function clusters(cells, tx) { // مكوّنات متصلة 8-جوار على شبكة البلاط
  const set = new Map(cells.map((c) => [c[1] * tx + c[0], c])), seen = new Set(), res = [];
  for (const [k, c] of set) { if (seen.has(k)) continue; const st = [c], comp = []; seen.add(k); while (st.length) { const [x, y] = st.pop(); comp.push([x, y]); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const kk = (y + dy) * tx + x + dx, n = set.get(kk); if (n && !seen.has(kk)) { seen.add(kk); st.push(n); } } } res.push(comp); }
  return res;
}
export function noiseSignals(nm, scale) {
  const sg = []; if (!nm.usable) return sg;
  for (const kind of ["clean", "noisy"]) for (const comp of clusters(nm[kind], nm.tx)) {
    const xs = comp.map((c) => c[0]), ys = comp.map((c) => c[1]), box = unscale({ x: Math.min(...xs) * nm.T, y: Math.min(...ys) * nm.T, w: (Math.max(...xs) - Math.min(...xs) + 1) * nm.T, h: (Math.max(...ys) - Math.min(...ys) + 1) * nm.T }, scale);
    const n = comp.length; if (kind === "noisy" && n < 6) continue;
    sg.push({ id: kind === "clean" ? "noise_clean_region" : "noise_excess_region", level: n >= 3 ? "strong" : n === 2 ? "moderate" : "weak", score: n, box, detail: { tiles: n } });
  }
  return sg;
}

/** ② اتساق الحبر: النص المطبوع الأصلي يتفاوت في كثافة النقاط؛ نص مكتوب رقمياً يكاد يكون منتظم الكثافة */
export function inkUniformity(P) {
  const { w, h, g } = P, T = 96, tx = Math.floor(w / T), ty = Math.floor(h / (T / 2)), stats = [];
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const x0 = i * T, y0 = j * (T / 2); let L = 0; const v = []; for (let y = y0; y < y0 + T / 2; y += 2) for (let x = x0; x < x0 + T; x += 2) v.push(g[y * w + x]); v.sort((a, b) => a - b); L = v[Math.floor(v.length * 0.8)];
    const dark = []; // أصغر قيمة محلية داخل كل «نقطة»: نأخذ البكسلات الأغمق من L-30 ونتجمّع بنافذة 5
    for (let y = y0 + 2; y < y0 + T / 2 - 2; y += 3) for (let x = x0 + 2; x < x0 + T - 2; x += 3) { let mn = 255; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = g[(y + dy) * w + x + dx]; if (q < mn) mn = q; } if (mn < L - 30) dark.push(L - mn); }
    if (dark.length >= 12) { const m = dark.reduce((a, b) => a + b, 0) / dark.length, sd = Math.sqrt(dark.reduce((a, b) => a + (b - m) ** 2, 0) / dark.length); stats.push({ i, j, m, sd, cv: sd / Math.max(m, 1), n: dark.length }); }
  }
  if (stats.length < 8) return { usable: false, signals: [] };
  const cvs = stats.map((s) => s.cv), med = median(cvs), sg = [];
  for (const s of stats) if (s.cv < 0.45 * med && med > 0.12) sg.push({ id: "ink_too_uniform", level: "weak", score: +(s.cv / med).toFixed(2), box: { x: s.i * T, y: s.j * (T / 2), w: T, h: T / 2 }, detail: { cv: +s.cv.toFixed(3), median_cv: +med.toFixed(3) } });
  return { usable: true, median_cv: +med.toFixed(3), signals: sg };
}

/** ②ب خريطة الحدّة: تمويه موضعي لإخفاء بيانات أصلية يخفض حدة حواف الحبر في نافذة واحدة فقط */
export function sharpnessMap(P) {
  const { w, h, g } = P, T = 48, tx = Math.floor(w / T), ty = Math.floor(h / T), st = new Float32Array(tx * ty).fill(NaN);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) { const gr = []; for (let y = j * T + 1; y < j * T + T - 1; y++) for (let x = i * T + 1; x < i * T + T - 1; x++) { const p = y * w + x, d = Math.abs(g[p + 1] - g[p - 1]) + Math.abs(g[p + w] - g[p - w]); if (d > 22) gr.push(d); } if (gr.length >= 90) { gr.sort((a, b) => a - b); st[j * tx + i] = gr[Math.floor(gr.length * 0.9)]; } }
  const ok = [...st].filter((v) => !Number.isNaN(v)); if (ok.length < 8) return { usable: false, signals: [] }; const m = median(ok), cells = [];
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) { const v = st[j * tx + i]; if (!Number.isNaN(v) && v < 0.4 * m) cells.push([i, j, 1]); }
  const sg = []; for (const comp of clusters(cells, tx)) if (comp.length >= 2) { const xs = comp.map((c) => c[0]), ys = comp.map((c) => c[1]); sg.push({ id: "local_blur", level: "weak", score: comp.length, box: { x: Math.min(...xs) * T, y: Math.min(...ys) * T, w: (Math.max(...xs) - Math.min(...xs) + 1) * T, h: (Math.max(...ys) - Math.min(...ys) + 1) * T }, detail: { windows: comp.length } }); }
  return { usable: true, signals: sg };
}

/** ③ شبكة JPEG: إن وُجدت شبكة 8×8 واضحة في الصورة، فالبلاط ذو الإزاحة المختلفة جاء من مصدر آخر/قصّ. نقيس الانقطاع عند حدود الكتل
 *   في الجوار الأملس فقط (النص المطبوع يُنتج دورية خاصة به لا علاقة لها بالشبكة). */
export function gridConsistency(img) {
  const { w, h, gray: g } = img, prof = (x0, y0, x1, y1) => { const px = new Float64Array(8), py = new Float64Array(8), cx = new Float64Array(8), cy = new Float64Array(8);
    for (let y = Math.max(y0, 3); y < Math.min(y1, h - 3); y++) for (let x = Math.max(x0, 3); x < Math.min(x1, w - 3); x++) { const p = y * w + x, flat = Math.abs(g[p + 2] - g[p - 3]) < 9 && Math.abs(g[p + 2 * w] - g[p - 3 * w]) < 9; if (!flat) continue; px[x & 7] += Math.abs(g[p] - g[p - 1]); cx[x & 7]++; py[y & 7] += Math.abs(g[p] - g[p - w]); cy[y & 7]++; }
    const fx = Array.from(px, (v, i) => v / Math.max(1, cx[i])), fy = Array.from(py, (v, i) => v / Math.max(1, cy[i])), n = Math.min(cx.reduce((a, b) => a + b, 0), cy.reduce((a, b) => a + b, 0)), best = (f) => { let bi = 0; for (let i = 1; i < 8; i++) if (f[i] > f[bi]) bi = i; const mean = f.reduce((a, b) => a + b, 0) / 8; return { off: bi, strength: f[bi] / Math.max(mean, 1e-6) }; };
    return { x: best(fx), y: best(fy), n }; };
  const G = prof(0, 0, w, h); if (G.x.strength < 1.12 && G.y.strength < 1.12) return { present: false, signals: [] };
  const T = 96, tx = Math.floor(w / T), ty = Math.floor(h / T), bad = [];
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) { const L = prof(i * T, j * T, i * T + T, j * T + T); if (L.n < 1500) continue; const sx = L.x.strength > 1.45 && G.x.strength >= 1.12 && L.x.off !== G.x.off, sy = L.y.strength > 1.45 && G.y.strength >= 1.12 && L.y.off !== G.y.off; if (sx || sy) bad.push([i, j, 1]); }
  const sg = []; for (const comp of clusters(bad, tx)) if (comp.length >= 2) { const xs = comp.map((c) => c[0]), ys = comp.map((c) => c[1]); sg.push({ id: "jpeg_grid_misaligned", level: "moderate", score: comp.length, box: { x: Math.min(...xs) * T, y: Math.min(...ys) * T, w: (Math.max(...xs) - Math.min(...xs) + 1) * T, h: (Math.max(...ys) - Math.min(...ys) + 1) * T }, detail: { tiles: comp.length } }); }
  return { present: true, global: G, signals: sg };
}

/** ④ نسخ-نقل: كتل متطابقة *بكسلاً ببكسل* (بعد تصحيح إزاحة ±3) مقارنةً بأقرب تشابه معتاد في الصورة نفسها.
 *   تكرار الحروف المطبوعة الأصلي لا يتطابق ضجيجه فيبقى أبعد؛ التطابق التام المتجانس الإزاحة عبر كتل كثيرة = نسخ. ويضعف بعد التصغير/إعادة الضغط الشديد. */
export function copyMove(P) {
  const { w, h, g } = P, B = 12, S = 4, blocks = [];
  for (let y = 0; y + B <= h; y += S) for (let x = 0; x + B <= w; x += S) { let s = 0, s2 = 0; for (let yy = 0; yy < B; yy += 2) for (let xx = 0; xx < B; xx += 2) { const v = g[(y + yy) * w + x + xx]; s += v; s2 += v * v; } if (s2 / 36 - (s / 36) ** 2 < 220) continue;
    const q = [0, 0, 0, 0]; for (let yy = 0; yy < B; yy++) for (let xx = 0; xx < B; xx++) q[(yy >= 6 ? 2 : 0) + (xx >= 6 ? 1 : 0)] += g[(y + yy) * w + x + xx]; blocks.push({ x, y, m: s / 36, q: q.map((v) => v / 36) }); }
  if (blocks.length < 40) return { usable: false, candidates: blocks.length, signals: [] };
  const D = (ax, ay, bx, by, cap) => { let d = 0; for (let yy = 0; yy < B; yy++) { for (let xx = 0; xx < B; xx++) d += Math.abs(g[(ay + yy) * w + ax + xx] - g[(by + yy) * w + bx + xx]); if (d > cap) return d; } return d; };
  // خط الأساس: أصغر اختلاف نموذجي لكتلة عشوائية مع كتل أخرى (يقيس «التشابه الطبيعي» في هذه الصورة)
  const r = (() => { let s = 7; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })(), base = [];
  for (let k = 0; k < 24; k++) { const a = blocks[Math.floor(r() * blocks.length)]; let best = 1e9; for (let t = 0; t < 400; t++) { const b = blocks[Math.floor(r() * blocks.length)]; if (Math.hypot(a.x - b.x, a.y - b.y) < 18) continue; const d = D(a.x, a.y, b.x, b.y, best); if (d < best) best = d; } base.push(best / (B * B)); }
  const D0 = median(base), thr = Math.min(2.4, Math.max(1.0, 0.2 * D0)), votes = new Map(); let refined = 0;
  const sorted = blocks.map((b, i) => i).sort((i, j) => blocks[i].m - blocks[j].m);
  for (let ii = 0; ii < sorted.length && refined < 200000; ii++) { const a = blocks[sorted[ii]]; for (let jj = ii + 1; jj < sorted.length; jj++) { const b = blocks[sorted[jj]]; if (b.m - a.m > 5) break;
      if (Math.abs(a.q[0] - b.q[0]) > 10 || Math.abs(a.q[1] - b.q[1]) > 10 || Math.abs(a.q[2] - b.q[2]) > 10 || Math.abs(a.q[3] - b.q[3]) > 10) continue; if (Math.hypot(a.x - b.x, a.y - b.y) < 18) continue;
      refined++; let best = 1e9, bo = null; for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) { const bx = b.x + ox, by = b.y + oy; if (bx < 0 || by < 0 || bx + B > w || by + B > h) continue; const d = D(a.x, a.y, bx, by, Math.min(best, thr * B * B * 1.5)); if (d < best) { best = d; bo = [ox, oy]; } }
      if (best / (B * B) <= thr) { const dx = b.x + bo[0] - a.x, dy = b.y + bo[1] - a.y, sgn = dx < 0 || (dx === 0 && dy < 0) ? -1 : 1, k = Math.round(dx * sgn / 2) + "," + Math.round(dy * sgn / 2), e = votes.get(k) ?? { n: 0, A: [], Bp: [] }; e.n++; e.A.push(sgn > 0 ? a : { x: b.x + bo[0], y: b.y + bo[1] }); e.Bp.push(sgn > 0 ? { x: b.x + bo[0], y: b.y + bo[1] } : a); votes.set(k, e); } } }
  const sg = []; let best = null; for (const [k, e] of votes) if (e.n >= 14 && (!best || e.n > best.n)) best = e;
  const bb = (arr) => ({ x: Math.min(...arr.map((p) => p.x)), y: Math.min(...arr.map((p) => p.y)), w: Math.max(...arr.map((p) => p.x)) - Math.min(...arr.map((p) => p.x)) + B, h: Math.max(...arr.map((p) => p.y)) - Math.min(...arr.map((p) => p.y)) + B });
  if (best) { const sb = bb(best.A), tb = bb(best.Bp), ix = Math.max(0, Math.min(sb.x + sb.w, tb.x + tb.w) - Math.max(sb.x, tb.x)), iy = Math.max(0, Math.min(sb.y + sb.h, tb.y + tb.h) - Math.max(sb.y, tb.y)), inter = ix * iy / Math.max(1, Math.min(sb.w * sb.h, tb.w * tb.h)), patch = Math.min(sb.w, sb.h, tb.w, tb.h) >= 2 * B;
    // التكرار الدوري للطباعة والملمس يعطي مصدراً وهدفاً متداخلين أو خطاً رفيعاً؛ اللصق الحقيقي رقعة منفصلة المصدر عن الهدف
    if (inter < 0.2 && patch) sg.push({ id: "copy_move", level: best.n >= 30 ? "strong" : "moderate", score: best.n, box: bb(best.A), detail: { blocks: best.n, source: sb, target: tb, baseline_D: +D0.toFixed(2) } }); }
  return { usable: true, candidates: blocks.length, baseline_D: +D0.toFixed(2), refined, signals: sg };
}

/** ⑤ تموّج (moiré) تصوير الشاشة: طاقة دورية عالية التردد في طيف الصورة */
export function moire(P) {
  const N = 256; if (P.w < N || P.h < N) return { usable: false, signals: [] };
  const x0 = (P.w - N) >> 1, y0 = (P.h - N) >> 1, re = new Float64Array(N * N), im = new Float64Array(N * N); let mean = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) mean += P.g[(y0 + y) * P.w + x0 + x]; mean /= N * N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const win = 0.5 * (1 - Math.cos(2 * Math.PI * x / (N - 1))) * 0.5 * (1 - Math.cos(2 * Math.PI * y / (N - 1))); re[y * N + x] = (P.g[(y0 + y) * P.w + x0 + x] - mean) * win; }
  fft2(re, im, N);
  const mag = new Float64Array(N * N); for (let i = 0; i < N * N; i++) mag[i] = Math.hypot(re[i], im[i]);
  // نطاق دورات 2–5 بكسل (تردد 51..128 من 256)، نتجاهل المحور ونبحث عن ذروة معزولة مقابل وسيط الجوار
  // نبذة الطباعة النقطية: أقوى ذروة في 25..60 (خطوة النقاط) ومضاعفاتها تُستثنى لأنها طبيعية في الوصل الورقي
  let p0 = 0, p0m = 0; for (let v = 0; v < N / 2; v++) for (let u = 0; u < N; u++) { const fu = u > N / 2 ? u - N : u, f = Math.hypot(fu, v); if (f >= 20 && f <= 62 && mag[v * N + u] > p0m) { p0m = mag[v * N + u]; p0 = f; } }
  const nearHarm = (f, fu, fv) => { for (let k = 1; k <= 4; k++) if (p0 && Math.abs(f - k * p0) < 5) return true; for (const a of [fu, fv]) { const m = Math.abs(a) % 32; if (Math.abs(a) >= 28 && (m < 3 || m > 29)) return true; } return false; }; // مضاعفات شبكة JPEG (كل 32 دورة) طبيعية أيضاً
  let peak = 0, pk = null; const band = []; for (let v = 0; v < N / 2; v++) for (let u = 0; u < N; u++) { const fu = u > N / 2 ? u - N : u, f = Math.hypot(fu, v); if (f < 51 || f > 118 || nearHarm(f, fu, v)) continue; band.push(mag[v * N + u]); if (mag[v * N + u] > peak) { peak = mag[v * N + u]; pk = [fu, v]; } }
  const med = median(band), ratio = peak / Math.max(med, 1e-6);
  return { usable: true, ratio: +ratio.toFixed(1), peak: pk, signals: ratio > 85 ? [{ id: "screen_recapture", level: ratio > 125 ? "strong" : "moderate", score: +ratio.toFixed(0), detail: { ratio: +ratio.toFixed(1) } }] : [] };
}
function fft2(re, im, N) { // FFT 2D جذر-2 بسيط (في المكان)
  const fft = (r, i, stride, off) => { const n = N; for (let a = 1, b = 0; a < n; a++) { let bit = n >> 1; for (; b & bit; bit >>= 1) b ^= bit; b ^= bit; if (a < b) { const ia = off + a * stride, ib = off + b * stride; [r[ia], r[ib]] = [r[ib], r[ia]]; [i[ia], i[ib]] = [i[ib], i[ia]]; } }
    for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let s = 0; s < n; s += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const u = off + (s + k) * stride, v = off + (s + k + len / 2) * stride, tr = r[v] * cr - i[v] * ci, ti = r[v] * ci + i[v] * cr; r[v] = r[u] - tr; i[v] = i[u] - ti; r[u] += tr; i[u] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } } } };
  for (let y = 0; y < N; y++) fft(re, im, 1, y * N); for (let x = 0; x < N; x++) fft(re, im, N, x);
}

/** تشغيل كل الكاشفات ودمج الإشارات المتراكبة مكانياً (تعزيز مشروط) */
export function analyzeTamper(img) {
  const t0 = Date.now(), P = prepare(img), med = median3(P.g, P.w, P.h), resid = new Float32Array(P.g.length); for (let i = 0; i < resid.length; i++) resid[i] = P.g[i] - med[i];
  const nm = noiseMap(P, resid), ink = inkUniformity(P), sh = sharpnessMap(P), grid = gridConsistency(img), cm = copyMove(P), mo = moire(P);
  const signals = [...noiseSignals(nm, P.scale), ...ink.signals.map((s) => ({ ...s, box: unscale(s.box, P.scale) })), ...sh.signals.map((s) => ({ ...s, box: unscale(s.box, P.scale) })), ...grid.signals, ...cm.signals.map((s) => ({ ...s, box: unscale(s.box, P.scale) })), ...mo.signals];
  // حافة الورقة والخلفية والخطوط المطبوعة تُنتج اختلافاً موضعياً طبيعياً: لا تُعدّ لصقاً (الإشارة تبقى في الأدلة بلا وزن)
  const W = img.w, H = img.h, mg = Math.max(16, Math.round(0.02 * Math.min(W, H))), EDGE = new Set(["noise_clean_region", "noise_excess_region", "jpeg_grid_misaligned", "ink_too_uniform", "local_blur"]);
  for (const s of signals) if (EDGE.has(s.id) && s.box) { const b = s.box, edge = b.x <= mg || b.y <= mg || b.x + b.w >= W - mg || b.y + b.h >= H - mg, thin = s.id === "noise_excess_region" && Math.min(b.w, b.h) < 40; if (edge || thin) { s.level = "weak"; s.ignored = edge ? "edge" : "thin"; } }
  // تعزيز: إشارتان مستقلتان متراكبتان مكانياً → تُرقّى الأضعف إلى moderate على الأقل
  const ov = (a, b) => a.box && b.box && Math.min(a.box.x + a.box.w, b.box.x + b.box.w) > Math.max(a.box.x, b.box.x) && Math.min(a.box.y + a.box.h, b.box.y + b.box.h) > Math.max(a.box.y, b.box.y);
  const rank = { weak: 1, moderate: 2, strong: 3 }, up = (l) => (l === "weak" ? "moderate" : l === "moderate" ? "strong" : l);
  for (let i = 0; i < signals.length; i++) for (let j = 0; j < signals.length; j++) if (i !== j && signals[i].id !== signals[j].id && !signals[i].ignored && !signals[j].ignored && signals[i].id !== "ink_too_uniform" && ov(signals[i], signals[j]) && !signals[i].fused && rank[signals[j].level] >= 2) { signals[i].level = up(signals[i].level); signals[i].fused = true; }
  return { ms: Date.now() - t0, work: { w: P.w, h: P.h, scale: +P.scale.toFixed(3) }, noise: { usable: nm.usable, median: nm.median ?? null, tiles: nm.tiles }, ink: { usable: ink.usable, median_cv: ink.median_cv ?? null }, grid: { present: grid.present, global: grid.global ?? null }, copy_move: { usable: cm.usable, candidates: cm.candidates ?? 0 }, moire: { ratio: mo.ratio ?? null }, signals };
}
