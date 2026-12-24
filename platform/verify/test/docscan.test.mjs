import { Tally } from "./_harness.mjs";
import { renderFrame, trueQuad, inkAt } from "./_receipt-synth.mjs";
import { analyzeFrame, makeTracker, warpGray, quadSize, enhanceForOcr, targetRect, expandQuad } from "../web/pay/docscan.js";
const t = Tally("docscan");
const W0 = 384, H0 = 288, TG = { rw: 0.88, rh: 0.88 * 384 / 2.1 / 288 };      // الوصل المضبوط على إطار الهدف (2.1:1، أفقي لأن الإطار أفقي)
const A = (o = {}, opt) => analyzeFrame(renderFrame({ ...TG, ...o }), o.w ?? W0, o.h ?? H0, opt);
const tq = (o = {}) => trueQuad({ ...TG, ...o });
const near = (q, truth, w, h, tol) => q.every((p, i) => Math.hypot(p.x * w - truth[i].x, p.y * h - truth[i].y) <= tol * Math.hypot(w, h));
const show = (r) => ({ ok: r.ok, issues: r.issues, warns: r.warns, m: Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(3) : v])) });

// 1) وصل مضبوط على الإطار بحبر باهت (12%): يُقبل (تحذير خفوت فقط) والزوايا قريبة من الحقيقة
{ const r = A({ inkDepth: 0.12 }); t.ok("receipt on the frame, faint print (12%): accepted", r.ok, show(r)); t.ok("corners within 2.5% of truth", r.quad && near(r.quad, tq(), W0, H0, 0.025), r.quad); }
{ const r = A({ inkDepth: 0.65 }); t.ok("strong print: accepted, no faint warning", r.ok && !r.warns.includes("faint_text"), show(r)); }
{ const r = A({ inkDepth: 0.08 }); t.ok("very faint print (8%) still accepted", r.ok, show(r)); }
{ const r = A({ inkDepth: 0.14, gradient: 0.4, paper: 200 }); t.ok("strong side lighting (40% gradient) accepted", r.ok, show(r)); }
// 2) إرشاد الضبط: كل انحراف عن الإطار يُرفض برمز يحدد اتجاه التصحيح
{ const far = A({ rw: TG.rw * 0.7, rh: TG.rh * 0.7 }); t.ok("receipt smaller than the frame → 'too_far' (come closer)", !far.ok && far.issues.includes("too_far"), show(far)); }
{ const near2 = A({ rw: 0.97, rh: TG.rh * 1.25 }); t.ok("receipt bigger than the frame → 'too_close' (step back)", !near2.ok && near2.issues.includes("too_close"), show(near2)); }
for (const [dx, dy, code] of [[0.1, 0, "shift_left"], [-0.1, 0, "shift_right"], [0, 0.12, "shift_up"], [0, -0.12, "shift_down"]]) { const r = A({ cx: 0.5 + dx, cy: 0.5 + dy }); t.ok(`off-centre (${dx},${dy}) → '${code}'`, !r.ok && r.issues.includes(code), show(r)); }
{ const r = A({ angle: 16 }); t.ok("receipt rotated 16° against the frame → not aligned ('tilt'/'too_close')", !r.ok, show(r)); }
{ const r = A({ angle: 4 }); t.ok("4° misalignment is tolerated (human hands)", r.ok, show(r)); }
// 3) إضاءة/وهج/نص
{ const r = A({ paper: 62, bg: 14, inkDepth: 0.2 }); t.ok("dark paper → 'dark'", !r.ok && r.issues.includes("dark"), show(r)); }
{ const r = A({ glare: 0.12 }); t.ok("glare patch → 'glare'", !r.ok && r.issues.includes("glare"), show(r)); }
{ const r = A({ text: false }); t.ok("blank paper → 'no_text'", !r.ok && r.issues.includes("no_text"), show(r)); }
{ const r = A({ rw: 0, rh: 0, text: false }); t.ok("no receipt in frame → not ok", !r.ok && !r.found, show(r)); }
{ const r = A({ bg: 205, paper: 226 }); t.ok("white receipt on white table → low background contrast", !r.ok, show(r)); }
// 4) الحدّة: لا عتبة مطلقة؛ تُقارن بأفضل حدّة للمشهد نفسه. الطاقة تتناقص مع الضبابية عند كل عمق حبر
for (const d of [0.08, 0.14, 0.5]) { const s = [0, 1, 2, 3].map((b) => A({ inkDepth: d, blur: b, noise: 2 }).metrics.sharp); t.ok(`sharpness falls monotonically with defocus (ink ${d * 100}%)`, s[0] > s[1] && s[1] > s[2] && s[2] > s[3] && s[0] > 1.5 * s[3], s.map((x) => +x.toFixed(2))); }
{ const tr = makeTracker({ need: 3, keep: 0.7 }), sharp = A({ inkDepth: 0.12, noise: 2 }), blurred = A({ inkDepth: 0.12, noise: 2, blur: 1 });
  t.ok("a mildly defocused frame alone passes the geometry (the focus test is relative to the scene)", blurred.ok, show(blurred));
  let s; for (let i = 0; i < 3; i++) s = tr.push(sharp); t.ok("3 sharp steady frames → stable", s.stable, s);
  s = tr.push(blurred); t.ok("then a defocused frame (camera hunting) → rejected as blurry, streak reset", !s.stable && s.blurry && s.streak === 0, s);
  s = tr.push(sharp); t.ok("refocus restarts the count", !s.stable && s.streak === 1, s); }
{ const tr = makeTracker({ need: 3, keep: 0.7 }), faintSharp = A({ inkDepth: 0.07, noise: 2 }); let s; for (let i = 0; i < 3; i++) s = tr.push(faintSharp); t.ok("a consistently faint-but-focused scene becomes stable (faint ink is not mistaken for blur)", s.stable, s); }
// 5) المتتبّع
{ const tr = makeTracker({ need: 4, tol: 0.02 }), good = A({ inkDepth: 0.14 }); let s; for (let i = 0; i < 3; i++) s = tr.push(good); t.ok("3 steady frames: not yet stable", !s.stable, s); s = tr.push(good); t.ok("4th steady frame: stable", s.stable, s);
  s = tr.push(A({ inkDepth: 0.14, cx: 0.62 })); t.ok("leaving the frame resets the streak", !s.stable && s.streak === 0, s);
  s = tr.push({ found: false }); t.ok("receipt out of view resets completely", s.streak === 0 && !s.stable, s); }
// 5b) إطار الهدف: أفقي/عمودي ويبقى داخل الشاشة
{ const A1 = targetRect(720, 1280), P1 = targetRect(720, 1280, { portrait: true }); t.ok("default frame is the landscape strip 2.1:1 (text reads upright for OCR) and fits a portrait screen", Math.abs(((A1.x1 - A1.x0) * 720) / ((A1.y1 - A1.y0) * 1280) - 2.1) < 0.01 && A1.x0 > 0.04 && A1.x1 < 0.96, A1); t.ok("rotating the frame gives the tall strip", Math.abs(((P1.y1 - P1.y0) * 1280) / ((P1.x1 - P1.x0) * 720) - 2.1) < 0.01 && P1.y0 > 0.04 && P1.y1 < 0.96, P1);
  const por = analyzeFrame(renderFrame({ w: 288, h: 384, rw: 0.88 * 384 / 2.1 / 288, rh: 0.88 }), 288, 384, { target: targetRect(288, 384, { portrait: true }) }); t.ok("receipt held lengthwise (frame rotated) is recognised", por.ok, show(por)); }
// 8) تعديل المنظور: وصل مدوَّر 10° بدقة كاميرا (1024×768) يُقتطع فيطابق الوصل المستقيم
{ const W = 1024, H = 768, o = { w: W, h: H, angle: 10, inkDepth: 0.18, ss: 1, noise: 2 }, src = renderFrame(o), q = trueQuad(o), { w: ow, h: oh } = quadSize(q, 900), out = warpGray(src, W, H, q, ow, oh);
  const ref = renderFrame({ w: ow, h: oh, cx: 0.5, cy: 0.5, rw: 1, rh: 1, angle: 0, inkDepth: 0.18, ss: 1, noise: 2 }); // نفس الوصل بلا تدوير بمقاس المخرج (المقياس: RH=rh*h)
  const corr = (a, b) => { let sa = 0, sb = 0, n = a.length; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; } const ma = sa / n, mb = sb / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; c += x * y; va += x * x; vb += y * y; } return c / Math.sqrt(va * vb); };
  t.ok("warp output size is the receipt's own size", Math.abs(ow / oh - (0.72 * W) / (0.62 * H)) < 0.05, { ow, oh });
  t.ok("warp straightens a 10° receipt (correlation with the upright render > 0.8)", corr(out, ref) > 0.8, corr(out, ref)); }
// 9) التحسين: يسوّي الإضاءة ويعمّق الحبر الباهت ويُبقي الورق أبيض
{ const o = { w: 640, h: 480, rw: 1, rh: 1, inkDepth: 0.1, gradient: 0.5, ss: 1, noise: 2 }, g = renderFrame(o), { gray: e, gamma } = enhanceForOcr(g, 640, 480);
  const stat = (img, inkOnly) => { let s = 0, n = 0; for (let y = 8; y < 472; y += 2) for (let x = 8; x < 632; x += 2) { const ink = inkAt((x + 0.5) / 640, (y + 0.5) / 480, 1); if (!!ink === inkOnly) { s += img[y * 640 + x]; n++; } } return s / n; };
  const half = (img, left) => { let s = 0, n = 0; for (let y = 60; y < 420; y += 3) for (let x = left ? 40 : 360; x < (left ? 280 : 600); x += 3) if (!inkAt((x + 0.5) / 640, (y + 0.5) / 480, 1)) { s += img[y * 640 + x]; n++; } return s / n; };
  const before = stat(g, true) / stat(g, false), after = stat(e, true) / stat(e, false);
  t.ok("faint ink (10%) becomes clearly dark relative to the paper", before > 0.85 && after < 0.6, { before: +before.toFixed(2), after: +after.toFixed(2), gamma: +gamma.toFixed(2) });
  t.ok("paper stays white after enhancement", stat(e, false) > 235, stat(e, false));
  const sh0 = Math.abs(half(g, true) - half(g, false)) / Math.max(half(g, true), half(g, false)), sh1 = Math.abs(half(e, true) - half(e, false)) / Math.max(half(e, true), half(e, false));
  t.ok("uneven lighting is flattened (left/right paper difference falls below 6%)", sh0 > 0.2 && sh1 < 0.06, { before: +sh0.toFixed(3), after: +sh1.toFixed(3) });
  const strong = enhanceForOcr(renderFrame({ ...o, inkDepth: 0.7, gradient: 0.1 }), 640, 480); t.ok("strong ink is not over-processed (gamma stays 1)", strong.gamma === 1, strong.gamma); t.ok("faint ink gets more gain than strong ink", gamma > strong.gamma, { faint: +gamma.toFixed(2), strong: +strong.gamma.toFixed(2) }); }
{ const q = trueQuad({ ...TG }), e = expandQuad(q.map((p) => ({ x: p.x, y: p.y })), 0.03), poly = (a) => { let s = 0; for (let i = 0; i < 4; i++) { const p = a[i], r = a[(i + 1) % 4]; s += p.x * r.y - r.x * p.y; } return Math.abs(s) / 2; }; t.ok("expandQuad adds a ~6% area safety margin and keeps the centre", poly(e) / poly(q) > 1.05 && poly(e) / poly(q) < 1.08, poly(e) / poly(q)); }
// 10) الأداء (في Node؛ الهاتف أبطأ، والتحليل 7 إطارات/ث فقط)
{ const g = renderFrame({ inkDepth: 0.14 }); const t0 = performance.now(); for (let i = 0; i < 20; i++) analyzeFrame(g, 384, 288); const ms = (performance.now() - t0) / 20; t.ok(`analysis ≤ 60 ms per 384×288 frame in Node (measured ${ms.toFixed(1)} ms)`, ms < 60, ms); }
t.done();
