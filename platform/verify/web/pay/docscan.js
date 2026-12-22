/* SABYOR Verify — كشف حواف الوصل وفحص جودته وتحسينه. وحدة نقية (بلا DOM) كي تُختبر في Node.
 *
 * الغرض: كاميرا داخل الأداة بإطار يتبع حواف الوصل فيصبح أخضر عند الاستقرار ثم يلتقط تلقائياً، كما تفعل تطبيقات البنوك مع بطاقة الهوية.
 * وُضع التصميم على أن طباعة وصل البريد النقطية خفيفة وباهتة غالباً: لذلك
 *   - الحدّة تُقاس بنسبة طاقة التردد العالي إلى المتوسط (لا بالتباين المطلق) فلا يُرفض نص باهت ما دام في البؤرة؛
 *   - الصورة المرسلة تُحسَّن (تسوية الإضاءة + تعميق الحبر الباهت) قبل OCR؛
 *   - الحبر الباهت تنبيه إرشادي (إضاءة جانبية) لا سبب لمنع الالتقاط.
 * هذا كله مساعد التقاط؛ لا يُثبت أن الصورة غير معدّلة، ولا يغني عن فحوص الخادم. */

export const LIMITS = {
  sizeTol: 0.15, shiftTol: 0.09, cornerTol: 0.11, // مطابقة إطار الهدف: حجم/إزاحة/زوايا (نسب من أبعاد الهدف)
  minFill: 0.78,                           // امتلاء الكتلة داخل رباعيها (شكل مستطيل)
  maxCornerDev: 28,                        // انحراف زوايا الرباعي عن 90° (درجات)
  minAspect: 1.0, maxAspect: 3.4,          // الضلع الطويل/القصير
  minSharp: 0.85,                          // حدّة مطلقة دنيا (عرض تحليل 384): معايَرة على وصولات حقيقية (أدناها 1.35)؛ تمنع قبول بث مهزوز من أول إطار حيث لا يوجد «أفضل سابق» للمقارنة
  minPaper: 70, maxGlare: 0.07,            // سطوع الورق الأدنى ونسبة الوهج القصوى
  minSep: 28,                              // أدنى فرق بين الورق والخلفية
  faintContrast: 0.10,                     // تباين نسبي أقل منه = حبر باهت (تنبيه فقط)
  blankContrast: 0.03,                    // أقل منه = لا نص مقروء (يمنع الالتقاط)
};

export function rgbaToGray(rgba, w, h, out = new Uint8Array(w * h)) {
  for (let i = 0, j = 0; i < w * h; i++, j += 4) out[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return out;
}

/** مصفوفة متوسطات نافذة (2r+1)² بالصورة التكاملية؛ الحواف تُقصّ */
export function boxMean(src, w, h, r) {
  const W = w + 1, I = new Float64Array(W * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += src[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; } }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      out[y * w + x] = (I[(y1 + 1) * W + x1 + 1] - I[y0 * W + x1 + 1] - I[(y1 + 1) * W + x0] + I[y0 * W + x0]) / ((x1 - x0 + 1) * (y1 - y0 + 1));
    }
  }
  return out;
}

function otsu(gray) {
  const hist = new Float64Array(256); for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const n = gray.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wB = 0, sB = 0, best = -1, t = 128, mB = 0, mF = 0;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
    sB += i * hist[i]; const b = sB / wB, f = (sum - sB) / wF, v = wB * wF * (b - f) * (b - f);
    if (v > best) { best = v; t = i; mB = b; mF = f; }
  }
  return { t, sep: mF - mB };
}

function largestComponent(mask, w, h) {
  const stack = new Int32Array(w * h); let best = null;
  for (let s = 0; s < w * h; s++) {
    if (mask[s] !== 1) continue;
    let sp = 0, area = 0, minX = w, maxX = 0, minY = h, maxY = 0, tl = s, br = s, tr = s, bl = s, vTl = 1e9, vBr = -1e9, vTr = -1e9, vBl = 1e9;
    stack[sp++] = s; mask[s] = 2;
    while (sp) {
      const p = stack[--sp], x = p % w, y = (p / w) | 0; area++;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      const a = x + y, d = x - y;
      if (a < vTl) { vTl = a; tl = p; } if (a > vBr) { vBr = a; br = p; } if (d > vTr) { vTr = d; tr = p; } if (d < vBl) { vBl = d; bl = p; }
      if (x > 0 && mask[p - 1] === 1) { mask[p - 1] = 2; stack[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] === 1) { mask[p + 1] = 2; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - w] === 1) { mask[p - w] = 2; stack[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] === 1) { mask[p + w] = 2; stack[sp++] = p + w; }
    }
    if (!best || area > best.area) best = { area, minX, maxX, minY, maxY, pts: [tl, tr, br, bl].map((p) => ({ x: p % w, y: (p / w) | 0 })) };
  }
  return best;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function polyArea(q) { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; }
function cornerAngle(p, a, b) { const v1 = { x: a.x - p.x, y: a.y - p.y }, v2 = { x: b.x - p.x, y: b.y - p.y }, c = (v1.x * v2.x + v1.y * v2.y) / ((Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)) || 1); return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI; }

/** مقاييس منطقة داخل الوصل. الحدّة sharp = متوسط |ب1−ب2| (طاقة التفاصيل الدقيقة): لا تُقارَن بعتبة مطلقة (تتغير مع عمق الحبر والضجيج)
 *  بل بأفضل قيمة رُصدت لنفس المشهد خلال الجلسة (FocusMemory)، فيبقى النص الباهت المضبوط مقبولاً ويُرفض المهزوز. التباين يُحسب من البواقي المحلية
 *  فلا يُحتسب تدرّج الإضاءة نصاً. */
export function regionStats(gray, w, h, rect) {
  const x0 = Math.max(0, rect.x0 | 0), y0 = Math.max(0, rect.y0 | 0), x1 = Math.min(w, rect.x1 | 0), y1 = Math.min(h, rect.y1 | 0), cw = x1 - x0, ch = y1 - y0;
  if (cw < 24 || ch < 24) return { sharp: 0, contrast: 0, paper: 0, glare: 0 };
  const c = new Float32Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) c[y * cw + x] = gray[(y0 + y) * w + x0 + x];
  const b1 = boxMean(c, cw, ch, 1), b2 = boxMean(c, cw, ch, 2), b4 = boxMean(c, cw, ch, 4), n = c.length;
  let sh = 0, glare = 0; const hv = new Uint32Array(256), hr = new Uint32Array(511);
  for (let i = 0; i < n; i++) { sh += Math.abs(b1[i] - b2[i]); hv[c[i] | 0]++; if (c[i] >= 250) glare++; hr[Math.max(0, Math.min(510, Math.round(b1[i] - b4[i]) + 255))]++; }
  let acc = 0, p50 = 0, p2r = 0; for (let v = 0; v < 256; v++) { acc += hv[v]; if (acc >= n * 0.5) { p50 = v; break; } }
  acc = 0; for (let v = 0; v < 511; v++) { acc += hr[v]; if (acc >= n * 0.02) { p2r = v - 255; break; } }
  const paper = Math.max(p50, 1);
  return { sharp: sh / n, contrast: Math.max(0, -p2r / paper), paper, glare: glare / n };
}

/** نسبة وصل «Reçu de l'opération» الحقيقي (قيست من صور وصولات فعلية: شريط طويل ضيق الطول/العرض ≈ 2.1). */
export const TARGET_ASPECT = 2.1;
/** إطار الهدف: الضلع الطويل أفقي افتراضياً (الوصل يُقرأ أفقياً فتبقى الكتابة مستقيمة لمحرّك OCR)؛ portrait=true يدوّره. نسب من الإطار. */
export function targetRect(w, h, { portrait, aspect = TARGET_ASPECT, fill = 0.88 } = {}) {
  let tw, th; const por = !!portrait;
  if (!por) { tw = fill * w; th = tw / aspect; if (th > fill * h) { th = fill * h; tw = th * aspect; } }
  else { th = fill * h; tw = th / aspect; if (tw > fill * w) { tw = fill * w; th = tw * aspect; } }
  const x0 = (w - tw) / 2 / w, y0 = (h - th) / 2 / h; return { x0, y0, x1: x0 + tw / w, y1: y0 + th / h };
}

/** يحلّل إطاراً رمادياً مصغّراً (نحو 384 عرضاً) ويقارن حواف الوصل المكتشفة بإطار الهدف. الإحداثيات مطبّعة 0..1.
 *  issues الحاجبة: none, low_contrast_bg, too_far, too_close, shift_*, tilt, shape, dark, glare, no_text. warns: faint_text. */
export function analyzeFrame(gray, w, h, opt = {}) {
  const L = { ...LIMITS, ...opt }, tg = opt.target ?? targetRect(w, h), r = { found: false, ok: false, quad: null, target: tg, issues: [], warns: [], hint: null, metrics: {} };
  const blur = boxMean(gray, w, h, 1), g8 = new Uint8Array(w * h); for (let i = 0; i < g8.length; i++) g8[i] = blur[i];
  const { t, sep } = otsu(g8); r.metrics.sep = sep;
  if (sep < L.minSep) { r.issues.push("low_contrast_bg"); return r; }
  const mask = new Uint8Array(w * h); for (let i = 0; i < mask.length; i++) mask[i] = g8[i] > t ? 1 : 0;
  const comp = largestComponent(mask, w, h);
  if (!comp || comp.area < w * h * 0.04) { r.issues.push("none"); return r; }
  r.found = true;
  const q = comp.pts, qa = polyArea(q), fill = comp.area / Math.max(qa, 1), bw = comp.maxX - comp.minX + 1, bh = comp.maxY - comp.minY + 1;
  const ang = [cornerAngle(q[0], q[1], q[3]), cornerAngle(q[1], q[2], q[0]), cornerAngle(q[2], q[3], q[1]), cornerAngle(q[3], q[0], q[2])], dev = Math.max(...ang.map((x) => Math.abs(x - 90)));
  r.quad = q.map((p) => ({ x: p.x / w, y: p.y / h }));
  // مقارنة بالهدف: مساحة الكتلة نسبةً لمساحة الهدف، وإزاحة المركز، وانحراف الزوايا عن زوايا الهدف
  const TW = (tg.x1 - tg.x0) * w, TH = (tg.y1 - tg.y0) * h, size = Math.sqrt(qa / (TW * TH)), tcx = (tg.x0 + tg.x1) / 2 * w, tcy = (tg.y0 + tg.y1) / 2 * h;
  const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4, dx = (cx - tcx) / TW, dy = (cy - tcy) / TH;
  const tq = [[tg.x0, tg.y0], [tg.x1, tg.y0], [tg.x1, tg.y1], [tg.x0, tg.y1]].map(([x, y]) => ({ x: x * w, y: y * h })), cornerErr = Math.max(...q.map((p, i) => Math.hypot(p.x - tq[i].x, p.y - tq[i].y))) / Math.hypot(TW, TH);
  Object.assign(r.metrics, { size, dx, dy, cornerErr, fill, dev, threshold: t });
  if (fill < L.minFill || dev > L.maxCornerDev) r.issues.push("shape");
  else if (size < 1 - L.sizeTol) r.issues.push("too_far");
  else if (size > 1 + L.sizeTol) r.issues.push("too_close");
  else if (Math.abs(dx) > L.shiftTol) r.issues.push(dx > 0 ? "shift_left" : "shift_right");   // الوصل إلى يمين الإطار ⇒ حرّك الهاتف يميناً (يتحرك المحتوى يساراً)
  else if (Math.abs(dy) > L.shiftTol) r.issues.push(dy > 0 ? "shift_up" : "shift_down");
  else if (cornerErr > L.cornerTol) r.issues.push("tilt");
  const cx0 = tg.x0 * w + TW * 0.15, cx1 = tg.x1 * w - TW * 0.15, cy0 = tg.y0 * h + TH * 0.15, cy1 = tg.y1 * h - TH * 0.15;
  const st = regionStats(gray, w, h, { x0: cx0, x1: cx1, y0: cy0, y1: cy1 }); Object.assign(r.metrics, st);
  if (st.paper && st.paper < L.minPaper) r.issues.push("dark");
  if (st.glare > L.maxGlare) r.issues.push("glare");
  if (st.contrast < L.blankContrast) r.issues.push("no_text"); else if (st.contrast < L.faintContrast) r.warns.push("faint_text");
  r.ok = r.issues.length === 0; return r;
}

/** حدّة نسبية: تُقارَن حدّة الإطار الحالي بأفضل حدّة حديثة لنفس المشهد (تتلاشى ببطء كي يتبع تغيّر المشهد). */
export function makeFocusMemory({ keep = 0.7, decay = 0.985 } = {}) {
  let best = 0;
  return { check(sharp) { best = Math.max(best * decay, sharp); return { best, sharp, ok: best <= 0 || sharp >= best * keep }; }, reset() { best = 0; }, get best() { return best; } };
}

/** متتبّع الاستقرار: إطار صالح ومضبوط على الهدف وبحدّة مقبولة (نسبياً) ولم تتحرك زواياه أكثر من tol، N مرات متتالية */
export function makeTracker({ need = 6, tol = 0.02, keep = 0.7 } = {}) {
  let prev = null, streak = 0; const focus = makeFocusMemory({ keep });
  return {
    push(res) {
      if (!res || !res.found) { prev = null; streak = 0; return { streak, stable: false, need, blurry: false }; }
      const f = focus.check(res.metrics.sharp ?? 0), blurry = res.ok && !f.ok;
      if (!res.ok || blurry) { prev = null; streak = 0; return { streak, stable: false, need, blurry }; }
      const moved = prev ? Math.max(...res.quad.map((p, i) => Math.hypot(p.x - prev[i].x, p.y - prev[i].y))) : 0;
      streak = prev && moved > tol ? 1 : streak + 1; prev = res.quad; return { streak, stable: streak >= need, need, blurry: false };
    },
    reset() { prev = null; streak = 0; focus.reset(); },
  };
}

/** يوسّع الرباعي من مركزه بنسبة k (هامش أمان كي لا يُقصّ طرف الوصل عند الاقتطاع) */
export function expandQuad(q, k = 0.03) { const cx = q.reduce((s, p) => s + p.x, 0) / 4, cy = q.reduce((s, p) => s + p.y, 0) / 4; return q.map((p) => ({ x: cx + (p.x - cx) * (1 + k), y: cy + (p.y - cy) * (1 + k) })); }

/** تحويل إسقاطي من مستطيل الوحدة إلى الرباعي (TL,TR,BR,BL) — Heckbert */
export function unitToQuad(q) {
  const [p0, p1, p2, p3] = q, dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) return { a: p1.x - p0.x, b: p2.x - p1.x, c: p0.x, d: p1.y - p0.y, e: p2.y - p1.y, f: p0.y, g: 0, h: 0 };
  const den = dx1 * dy2 - dy1 * dx2, g = (dx3 * dy2 - dy3 * dx2) / den, hh = (dx1 * dy3 - dy1 * dx3) / den;
  return { a: p1.x - p0.x + g * p1.x, b: p3.x - p0.x + hh * p3.x, c: p0.x, d: p1.y - p0.y + g * p1.y, e: p3.y - p0.y + hh * p3.y, f: p0.y, g, h: hh };
}

/** يقتطع الوصل ويعدّل المنظور إلى مستطيل outW×outH (رمادي). src رمادي بأبعاد sw×sh، quad بالبكسل */
export function warpGray(src, sw, sh, quad, outW, outH) {
  const T = unitToQuad(quad), out = new Uint8Array(outW * outH);
  for (let y = 0; y < outH; y++) {
    const v = (y + 0.5) / outH;
    for (let x = 0; x < outW; x++) {
      const u = (x + 0.5) / outW, den = T.g * u + T.h * v + 1, sx = (T.a * u + T.b * v + T.c) / den - 0.5, sy = (T.d * u + T.e * v + T.f) / den - 0.5;
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const xa = Math.min(sw - 1, Math.max(0, x0)), xb = Math.min(sw - 1, Math.max(0, x0 + 1)), ya = Math.min(sh - 1, Math.max(0, y0)), yb = Math.min(sh - 1, Math.max(0, y0 + 1));
      out[y * outW + x] = (src[ya * sw + xa] * (1 - fx) + src[ya * sw + xb] * fx) * (1 - fy) + (src[yb * sw + xa] * (1 - fx) + src[yb * sw + xb] * fx) * fy + 0.5;
    }
  }
  return out;
}
export function quadSize(q, maxSide = 1800) {
  const wd = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, ht = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2, k = Math.min(1, maxSide / Math.max(wd, ht, 1));
  return { w: Math.max(32, Math.round(wd * k)), h: Math.max(32, Math.round(ht * k)) };
}

/** تحسين للقراءة الآلية: (1) تسوية الإضاءة بقسمة الصورة على خلفية الورق المقدَّرة (تزيل الظل والتدرج)، (2) تعميق الحبر الباهت بمنحنى γ.
 *  الورق يبقى أبيض. لا يضيف معلومات ولا يخترع نصاً: يرفع التباين الموجود فقط. */
export function enhanceForOcr(gray, w, h) {
  const bs = Math.max(8, Math.round(Math.min(w, h) / 36)), gw = Math.ceil(w / bs), gh = Math.ceil(h / bs);
  const sm = boxMean(gray, w, h, 1), grid = new Float32Array(gw * gh);
  for (let by = 0; by < gh; by++) for (let bx = 0; bx < gw; bx++) { let mx = 0; for (let y = by * bs; y < Math.min(h, (by + 1) * bs); y++) for (let x = bx * bs; x < Math.min(w, (bx + 1) * bs); x++) { const v = sm[y * w + x]; if (v > mx) mx = v; } grid[by * gw + bx] = mx; }
  let bg = boxMean(grid, gw, gh, 1); bg = boxMean(bg, gw, gh, 1);
  const norm = new Float32Array(w * h), hist = new Float64Array(256);
  for (let y = 0; y < h; y++) {
    const gy = Math.min(gh - 1, Math.max(0, (y + 0.5) / bs - 0.5)), y0 = Math.floor(gy), y1 = Math.min(gh - 1, y0 + 1), fy = gy - y0;
    for (let x = 0; x < w; x++) {
      const gx = Math.min(gw - 1, Math.max(0, (x + 0.5) / bs - 0.5)), x0 = Math.floor(gx), x1 = Math.min(gw - 1, x0 + 1), fx = gx - x0;
      const B = (bg[y0 * gw + x0] * (1 - fx) + bg[y0 * gw + x1] * fx) * (1 - fy) + (bg[y1 * gw + x0] * (1 - fx) + bg[y1 * gw + x1] * fx) * fy;
      const v = Math.min(255, gray[y * w + x] * 255 / Math.max(B, 24)); norm[y * w + x] = v; hist[v | 0]++;
    }
  }
  // منحنى γ من عمق الحبر الفعلي (المئين 2 من الصورة المسوّاة): الحبر الباهت يُعمَّق، والقوي لا يُمَسّ (γ=1)، والورق يبقى أبيض.
  // جُرّب منحنى عتبة صارم (يمحو خشونة الورق والعلامة المائية) على صورة وصل حقيقي فأتلف الخطوط الرفيعة وأبقى تجاعيد الورق بقعاً، فاعتُمد γ المعتدل.
  let acc = 0, p2 = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= w * h * 0.02) { p2 = v; break; } }
  const depth = Math.max(0.02, p2 / 255), gamma = depth >= 0.9 ? 6 : Math.min(6, Math.max(1, Math.log(0.35) / Math.log(depth)));
  const out = new Uint8Array(w * h), lut = new Uint8Array(256); for (let v = 0; v < 256; v++) lut[v] = Math.round(255 * Math.pow(v / 255, gamma));
  for (let i = 0; i < out.length; i++) out[i] = lut[norm[i] | 0];
  return { gray: out, gamma, depth };
}
