// SABYOR Verify — التقاط CCP الحي: ثلاثة إطارات متتالية من MediaStream واحد (كامل ← زاوية ← تفصيل) داخل جلسة كاميرا واحدة.
// بوابة جودة محلية قبل أي رفع: حدّة (نسبية لأفضل حدّة رُصدت للمشهد)، إضاءة، وهج، تباين النص، وظهور الوصل كاملاً؛ لا يُرفع إطار مرفوض محلياً.
// اسم الكاميرا يُرسل إشارةَ مخاطر فقط: getUserMedia لا يمنع الكاميرات الافتراضية ولا ندّعي ذلك. الإطارات ملونة بدقة الكاميرا (لا تسطيح ولا تحسين) كي تبقى آثار التصوير قابلة للفحص.
import { h } from '../assets/vf.js';
import { analyzeFrame, makeFocusMemory, rgbaToGray, regionStats, targetRect, LIMITS } from './docscan.js';
import { MSG, FAINT_TIP } from './capture.js';

const THUMB_MIN_DIFF = 9, RED = '#ff4d4d', GREEN = '#3ddc5a', MAX_SIDE = 2560, MIN_GAP_MS = 1600, STABLE_TICKS = 5;
export const STEPS = [
  { kind: 'full', title: 'الإطار 1 من 3 — الوصل كاملاً', hint: 'ضع الوصل كاملاً بالعرض داخل الإطار بالضبط، ويظهر فيه رمز الطلب المكتوب بقلمك' },
  { kind: 'angle', title: 'الإطار 2 من 3 — أمِل الوصل', hint: 'أمِل الوصل أو الهاتف قليلاً (نحو 20 درجة) مع بقاء الوصل كله ظاهراً' },
  { kind: 'detail', title: 'الإطار 3 من 3 — قرّب من البيانات', hint: 'قرّب الهاتف من المبلغ والمرجع ورمز الطلب المكتوب حتى تظهر الكتابة كبيرة وواضحة' },
];
const EXTRA = { angle_more: 'أمِل الوصل أكثر: يجب أن يظهر ميلان واضح عن الإطار الأول', angle_partial: 'أبقِ الوصل كله ظاهراً داخل الكادر أثناء الإمالة', closer: 'قرّب الهاتف أكثر من البيانات المطبوعة', uploading: 'جارٍ رفع الإطار…', retry: 'انقطع الاتصال… نعيد المحاولة' };
/** مصغّرة رمادية 48 عمود (متوسط صناديق) لمقارنة المشهد الحالي بالإطار الأول */
export function thumbOf(gray, aw, ah, tw = 48) { const th = Math.max(6, Math.round(ah * tw / aw)), out = new Float32Array(tw * th), bw = aw / tw, bh = ah / th; for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let sum = 0, n = 0; for (let yy = Math.floor(y * bh); yy < Math.min(ah, Math.ceil((y + 1) * bh)); yy++) for (let xx = Math.floor(x * bw); xx < Math.min(aw, Math.ceil((x + 1) * bw)); xx++) { sum += gray[yy * aw + xx]; n++; } out[y * tw + x] = n ? sum / n : 0; } return out; }
export const thumbDiff = (a, b) => { if (!a || !b || a.length !== b.length) return null; let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
const blobOf = (canvas, q) => new Promise((res) => canvas.toBlob((b) => res(b), 'image/jpeg', q));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** هندسة رباعي الورقة (إحداثيات مطبّعة 0..1) بنفس صيغ الخادم تقريباً: مساحة، زاوية دوران، فرق الأضلاع المتقابلة، النسبة */
export function quadGeo(q, aw, ah) {
  const p = q.map((x) => ({ x: x.x * aw, y: x.y * ah })), L = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), top = L(p[0], p[1]), bot = L(p[3], p[2]), left = L(p[0], p[3]), right = L(p[1], p[2]);
  const area = Math.abs(p.reduce((s, a, i) => s + a.x * p[(i + 1) % 4].y - p[(i + 1) % 4].x * a.y, 0)) / 2 / (aw * ah);
  return { area, rot: Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) * 180 / Math.PI, aspect: ((top + bot) / 2) / Math.max(1, (left + right) / 2), persp: Math.abs(top - bot) / Math.max(1, Math.max(top, bot)) + Math.abs(left - right) / Math.max(1, Math.max(left, right)) };
}
export function geoChanged(a, b) { return Math.abs(b.area / Math.max(a.area, 1e-6) - 1) > 0.06 || Math.abs(b.rot - a.rot) > 2.5 || Math.abs(b.aspect / Math.max(a.aspect, 1e-6) - 1) > 0.05 || Math.abs(b.persp - a.persp) > 0.04; }
const inside = (q, m = 0.012) => q.every((p) => p.x > m && p.x < 1 - m && p.y > m && p.y < 1 - m);

/** بوابة الجودة المحلية لإطار واحد. تعيد { ok, issue, geo? }. لا تمسّ الشبكة. */
export function gateFrame(step, res, ctxInfo) {
  const m = res.metrics || {}, L = LIMITS;
  const lighting = () => (m.paper != null && m.paper < L.minPaper ? 'dark' : m.glare > L.maxGlare ? 'glare' : m.contrast != null && m.contrast < L.blankContrast ? 'no_text' : null);
  if (step === 0) return res.ok ? { ok: true, geo: res.quad ? quadGeo(res.quad, ctxInfo.aw, ctxInfo.ah) : null } : { ok: false, issue: res.issues[0] || 'none' };
  if (step === 1) {
    if (!res.found || !res.quad) return { ok: false, issue: res.issues[0] === 'low_contrast_bg' ? 'low_contrast_bg' : 'none' };
    if (!inside(res.quad)) return { ok: false, issue: 'angle_partial' };
    if (res.issues.includes('shape')) return { ok: false, issue: 'shape' };
    if (m.size != null && (m.size < 0.6 || m.size > 1.35)) return { ok: false, issue: m.size < 0.6 ? 'too_far' : 'too_close' };
    const l = lighting(); if (l) return { ok: false, issue: l };
    const geo = quadGeo(res.quad, ctxInfo.aw, ctxInfo.ah); if (ctxInfo.first && !geoChanged(ctxInfo.first, geo)) return { ok: false, issue: 'angle_more' };
    return { ok: true, geo };
  }
  // تفصيل: لا يُشترط ظهور حواف الورقة (قد تتجاوز الإطار) ولا يُعتمد على رباعي الورقة هنا؛ المطلوب فقط أن يختلف المشهد بوضوح عن الإطار الأول (تقريب فعلي)، والحكم الأدق للخادم (دلائل التقريب بين الإطارين)
  if (ctxInfo.thumbDiff != null && ctxInfo.thumbDiff < THUMB_MIN_DIFF) return { ok: false, issue: 'closer' };
  // الإضاءة والنص من الإطار كله (لا من مستطيل الهدف): قد تكون منطقة المركز في التقريب فراغاً من الورق بينما النص في جانبها
  const w = ctxInfo.wide || {};
  if (w.paper != null && w.paper < L.minPaper) return { ok: false, issue: 'dark' };
  if (w.glare != null && w.glare > L.maxGlare) return { ok: false, issue: 'glare' };
  if (w.contrast != null && w.contrast < L.blankContrast * 0.6) return { ok: false, issue: 'no_text' };
  return { ok: true };
}

/** يفتح الكاميرا مرة واحدة ويقود الإطارات الثلاثة. onFrame({idx,kind,blob,offset,stream,device,quality}) يعيد Promise الرفع (يتولى المستدعي إعادة المحاولة).
 *  onDone() بعد الإطار الثالث؛ onCancel() عند الإغلاق؛ onError(msg) إن تعذّرت الكاميرا أو رُفض الرفع نهائياً. */
export function startLiveCapture({ code, onFrame, onDone, onCancel, onError, startIdx = 1 }) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) { onError('الكاميرا غير متاحة في هذا المتصفح. افتح الصفحة من هاتف يدعم الكاميرا عبر اتصال آمن.'); return { close() {} }; }
  const video = h('video', { class: 'vf-cam-video', playsinline: '', muted: '', autoplay: '' }); video.muted = true; video.setAttribute('playsinline', '');
  const overlay = h('canvas', { class: 'vf-cam-overlay', 'aria-hidden': 'true' });
  const title = h('strong', { text: STEPS[startIdx - 1].title }), codeTag = h('span', { class: 'vf-cam-code', text: code ? 'الرمز: ' + code : '' });
  const msg = h('div', { class: 'vf-cam-msg', role: 'status', 'aria-live': 'polite', text: 'جارٍ تشغيل الكاميرا…' });
  const tip = h('div', { class: 'vf-cam-tip hidden', text: FAINT_TIP }), hint = h('div', { class: 'vf-cam-hint', text: STEPS[startIdx - 1].hint });
  const dots = [1, 2, 3].map((i) => h('i', { class: 'vf-cam-dot' + (i < startIdx ? ' done' : i === startIdx ? ' on' : '') }));
  const closeBtn = h('button', { type: 'button', class: 'vf-cam-btn', 'aria-label': 'إغلاق الكاميرا', text: 'إغلاق' }), torchBtn = h('button', { type: 'button', class: 'vf-cam-btn hidden', text: 'الفلاش' }), manualBtn = h('button', { type: 'button', class: 'vf-cam-btn primary hidden', text: 'التقط الآن' });
  const root = h('div', { class: 'vf-cam', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'تصوير وصل CCP: ثلاثة إطارات' }, video, overlay,
    h('div', { class: 'vf-cam-top' }, h('div', { class: 'vf-cam-top-in' }, title, codeTag, h('div', { class: 'vf-cam-dots' }, ...dots)), closeBtn), hint, msg, tip, h('div', { class: 'vf-cam-bar' }, torchBtn, manualBtn));
  document.body.appendChild(root); document.body.classList.add('vf-cam-open');

  const stream = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 32);
  let firstThumb = null, mediaStream = null, closed = false, timer = 0, track = null, torchOn = false, busy = false, step = startIdx - 1, streak = 0, lastAt = 0, first = null, t0 = 0, stepAt = 0, last = null, deviceLabel = '';
  const an = document.createElement('canvas'), actx = an.getContext('2d', { willReadFrequently: true }), focus = makeFocusMemory({ keep: 0.7 }); let gray = null;

  const close = (cancel) => {
    if (closed) return; closed = true; clearTimeout(timer);
    try { if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    root.remove(); document.body.classList.remove('vf-cam-open'); document.removeEventListener('keydown', onKey); if (cancel) onCancel && onCancel();
  };
  const onKey = (e) => { if (String(e.key || '') === 'Escape') close(true); };
  document.addEventListener('keydown', onKey); closeBtn.addEventListener('click', () => close(true));
  torchBtn.addEventListener('click', async () => { if (!track) return; torchOn = !torchOn; try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); torchBtn.classList.toggle('on', torchOn); } catch { torchOn = false; torchBtn.classList.add('hidden'); } });
  const setMsg = (text, cls = '') => { if (msg.textContent !== text) msg.textContent = text; msg.className = 'vf-cam-msg ' + cls; };
  const geometry = () => { const cw = root.clientWidth, ch = root.clientHeight, vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null; const k = Math.min(cw / vw, ch / vh), dw = vw * k, dh = vh * k; return { cw, ch, vw, vh, dw, dh, ox: (cw - dw) / 2, oy: (ch - dh) / 2 }; };
  const draw = (res, color) => {
    const g = geometry(); if (!g) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (overlay.width !== Math.round(g.cw * dpr) || overlay.height !== Math.round(g.ch * dpr)) { overlay.width = Math.round(g.cw * dpr); overlay.height = Math.round(g.ch * dpr); }
    const c = overlay.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.cw, g.ch); const X = (nx) => g.ox + nx * g.dw, Y = (ny) => g.oy + ny * g.dh;
    if (step === 0) {   // الإطار الأول فقط له هدف ثابت؛ الزاوية والتفصيل يتبعان الورقة نفسها
      const tg = targetRect(g.vw, g.vh, {}), x0 = X(tg.x0), y0 = Y(tg.y0), x1 = X(tg.x1), y1 = Y(tg.y1); c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.rect(0, 0, g.cw, g.ch); c.rect(x0, y0, x1 - x0, y1 - y0); c.fill('evenodd');
      c.lineWidth = 3; c.strokeStyle = color; c.setLineDash([]); const L = Math.min(34, (x1 - x0) / 5); for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { c.beginPath(); c.moveTo(px + sx * L, py); c.lineTo(px, py); c.lineTo(px, py + sy * L); c.stroke(); }
      c.lineWidth = 1.5; c.setLineDash([6, 6]); c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (res && res.quad && step < 2) { c.setLineDash([]); c.lineWidth = 3; c.strokeStyle = color; c.beginPath(); res.quad.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y)))); c.closePath(); c.stroke(); }
    if (step === 2) { const x0 = g.ox + g.dw * 0.08, y0 = g.oy + g.dh * 0.18, w = g.dw * 0.84, hh = g.dh * 0.64; c.setLineDash([8, 6]); c.lineWidth = 2; c.strokeStyle = color; c.strokeRect(x0, y0, w, hh); }
  };
  const centerRect = (w, hh) => ({ x0: w * 0.1, x1: w * 0.9, y0: hh * 0.18, y1: hh * 0.82 });

  /** أفضل إطار من ثلاثة بدقة الكاميرا الكاملة (الحدّة الأعلى). لا تسطيح ولا تحسين: يبقى الإطار صورة الكاميرا نفسها. */
  async function grabBest() {
    const vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, MAX_SIDE / Math.max(vw, vh)), w = Math.round(vw * k), hh = Math.round(vh * k); let best = null;
    for (let i = 0; i < 3; i++) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(video, 0, 0, w, hh);
      const sw = 640, sh = Math.max(8, Math.round(sw * hh / w)), sm = document.createElement('canvas'); sm.width = sw; sm.height = sh; const sx = sm.getContext('2d', { willReadFrequently: true }); sx.drawImage(cv, 0, 0, sw, sh);
      const gr = rgbaToGray(sx.getImageData(0, 0, sw, sh).data, sw, sh), st = regionStats(gr, sw, sh, centerRect(sw, sh)); if (!best || st.sharp > best.st.sharp) best = { cv, st };
      if (i < 2) await sleep(70);
    }
    return best;
  }
  /** ضغط تكيفي: يحافظ على الدقة وجودة النص أولاً، ويخفّض الجودة تدريجياً ثم الأبعاد فقط إن لزم. لا حد ثابت يُفقد تفاصيل OCR. */
  async function encode(cv, maxBytes) {
    let c = cv; for (let pass = 0; pass < 3; pass++) { for (const q of [0.92, 0.86, 0.8, 0.72]) { const b = await blobOf(c, q); if (b && b.size <= maxBytes) return b; }
      const n = document.createElement('canvas'); n.width = Math.round(c.width * 0.85); n.height = Math.round(c.height * 0.85); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n; }
    return null;
  }
  async function capture(res, gate) {
    if (busy || closed) return; busy = true; const idx = step + 1; setMsg('جارٍ التصوير… ثبّت الهاتف'); draw(res, GREEN);
    try {
      const best = await grabBest(), offset = Math.round(performance.now() - t0), blob = await encode(best.cv, 2_900_000);
      if (!blob) throw new Error('حجم الإطار كبير. حاول من جديد.');
      try { navigator.vibrate && navigator.vibrate(50); } catch { /* ignore */ }
      if (idx === 1) { if (gate.geo) first = gate.geo; firstThumb = gate.thumb; }
      setMsg(EXTRA.uploading + ' ' + idx + ' من 3', 'busy'); lastAt = performance.now();
      await onFrame({ idx, kind: STEPS[step].kind, blob, offset, stream, device: deviceLabel, quality: { sharp: best.st.sharp, contrast: best.st.contrast, paper: best.st.paper, glare: best.st.glare, size: res && res.metrics ? res.metrics.size ?? 0 : 0 } });
      dots[step].className = 'vf-cam-dot done'; step++; streak = 0; focus.reset(); stepAt = performance.now();
      if (step >= 3) { close(false); onDone && onDone(); return; }
      title.textContent = STEPS[step].title; hint.textContent = STEPS[step].hint; dots[step].className = 'vf-cam-dot on'; manualBtn.classList.add('hidden'); setMsg(STEPS[step].hint);
    } catch (e) { close(false); onError(String(e && e.message || e)); return; }
    busy = false;
  }
  function tick() {
    if (closed) return; timer = setTimeout(tick, 120); const g = geometry(); if (!g || busy || video.readyState < 2) return;
    const aw = 384, ah = Math.max(64, Math.round(aw * g.vh / g.vw)); if (an.width !== aw || an.height !== ah) { an.width = aw; an.height = ah; gray = new Uint8Array(aw * ah); }
    actx.drawImage(video, 0, 0, aw, ah); rgbaToGray(actx.getImageData(0, 0, aw, ah).data, aw, ah, gray);
    const res = analyzeFrame(gray, aw, ah, { target: targetRect(aw, ah, {}) }), cur = thumbOf(gray, aw, ah), gate = gateFrame(step, res, { aw, ah, first, wide: step === 2 ? regionStats(gray, aw, ah, { x0: aw * 0.04, x1: aw * 0.96, y0: ah * 0.06, y1: ah * 0.94 }) : null, thumbDiff: step === 2 ? thumbDiff(firstThumb, cur) : null }); gate.thumb = cur;
    /* الحدّة المطلقة للإطارين 1 و2 فقط (وصل كامل بكثافة نص ثابتة)؛ التقريب يكبّر الحروف فتقلّ كثافة الحواف فيُكتفى بالمقارنة النسبية */
    const st = regionStats(gray, aw, ah, centerRect(aw, ah)), fm = focus.check(st.sharp ?? 0), sharpOk = fm.ok && (step === 2 || (st.sharp ?? 0) >= LIMITS.minSharp); last = { res, gate };
    if (gate.ok && sharpOk) { streak++; draw(res, GREEN); const wait = performance.now() - lastAt < MIN_GAP_MS; if (streak >= STABLE_TICKS && !wait) { setMsg('ممتاز — ثبّت الهاتف'); capture(res, gate); return; } setMsg('مضبوط — ثبّت الهاتف… ' + Math.min(100, Math.round(streak / STABLE_TICKS * 100)) + '٪'); }
    else { streak = 0; draw(res, RED); setMsg(gate.ok ? MSG.blurry : (EXTRA[gate.issue] || MSG[gate.issue] || STEPS[step].hint)); }
    tip.classList.toggle('hidden', !(res.warns && res.warns.includes('faint_text')));
    if (performance.now() - stepAt > 9000) manualBtn.classList.remove('hidden');
  }
  manualBtn.addEventListener('click', () => { if (last && last.gate.ok) capture(last.res, last.gate); else setMsg(last && last.gate && !last.gate.ok ? (EXTRA[last.gate.issue] || MSG[last.gate.issue] || 'الإطار غير مناسب بعد') : MSG.blurry); });

  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(async (s) => {
    if (closed) { s.getTracks().forEach((t) => t.stop()); return; }
    mediaStream = s; video.srcObject = s; track = s.getVideoTracks()[0]; t0 = performance.now(); stepAt = t0;
    // اسم الجهاز إشارة مخاطر فقط (قد يكون فارغاً إن لم يمنح المتصفح الصلاحية)
    try { deviceLabel = (track && track.label) || ''; if (!deviceLabel && navigator.mediaDevices.enumerateDevices) { const id = track && track.getSettings && track.getSettings().deviceId, list = await navigator.mediaDevices.enumerateDevices(); deviceLabel = (list.find((d) => d.kind === 'videoinput' && d.deviceId === id) || {}).label || ''; } } catch { deviceLabel = ''; }
    try { const caps = track.getCapabilities ? track.getCapabilities() : {}; if (caps.focusMode && caps.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); if (caps.torch) torchBtn.classList.remove('hidden'); } catch { /* optional */ }
    try { await video.play(); } catch { /* muted autoplay */ }
    setMsg(STEPS[step].hint); timer = setTimeout(tick, 200);
  }).catch((e) => { close(false); onError(e && e.name === 'NotAllowedError' ? 'لم يُسمح باستخدام الكاميرا. اسمح بها من إعدادات المتصفح ثم أعد المحاولة.' : 'تعذّر تشغيل الكاميرا على هذا الجهاز.'); });
  return { close: () => close(false), stream };
}
