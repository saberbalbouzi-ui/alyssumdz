// SABYOR Verify — كاميرا التقاط وصل CCP داخل الأداة: إطار هدف يوضع الوصل داخله بالضبط، فيصبح أخضر عند الضبط والثبات ثم يلتقط تلقائياً.
// لا مكتبات خارجية ولا رفع للإطارات: المعالجة كلها في الجهاز، ولا يُرسل إلا الصورة النهائية بعد قبول المشتري لها.
// التصوير الحي مساعد جودة لا إثبات: الخادم لا يفترض أنه يمنع الصور المعدّلة أو المأخوذة من المعرض.
import { h } from '../assets/vf.js';
import { analyzeFrame, makeTracker, rgbaToGray, regionStats, targetRect, warpGray, quadSize, enhanceForOcr, expandQuad } from './docscan.js';

const RED = '#ff4d4d', GREEN = '#3ddc5a';   // الإطار وحده يتلوّن: أحمر حتى يُضبط الوصل، أخضر عند الضبط
const MAX_BYTES = 3 * 1024 * 1024;
export const MSG = {
  none: 'ضع الوصل بالعرض (الكتابة مستقيمة) داخل الإطار فوق سطح داكن',
  low_contrast_bg: 'ضع الوصل فوق سطح داكن ليظهر بوضوح داخل الإطار',
  too_far: 'قرّب الهاتف قليلاً حتى يملأ الوصل الإطار',
  too_close: 'أبعد الهاتف قليلاً ليظهر الوصل كاملاً داخل الإطار',
  shift_left: 'الوصل مزاح إلى اليمين: حرّك الهاتف قليلاً نحو اليمين',
  shift_right: 'الوصل مزاح إلى اليسار: حرّك الهاتف قليلاً نحو اليسار',
  shift_up: 'الوصل منخفض في الإطار: حرّك الهاتف قليلاً للأسفل',
  shift_down: 'الوصل مرتفع في الإطار: حرّك الهاتف قليلاً للأعلى',
  tilt: 'عدّل الوصل أو الهاتف ليصبح موازياً للإطار',
  shape: 'افرد الوصل على سطح مستوٍ ليظهر بكامل حوافه',
  dark: 'الإضاءة ضعيفة: اقترب من مصدر ضوء أو شغّل الفلاش',
  glare: 'يوجد انعكاس ضوء على الوصل: غيّر زاوية الهاتف قليلاً',
  no_text: 'لا تظهر كتابة على الوصل: تأكد أنك تصوّر الوجه المطبوع',
  blurry: 'ثبّت الهاتف لحظة حتى تتضح الكتابة',
};
export const FAINT_TIP = 'الكتابة باهتة: وجّه ضوءاً قوياً من الجانب أو شغّل الفلاش وتجنّب الظل، وسيُحسَّن التباين تلقائياً';

const blobOf = (canvas, q) => new Promise((res) => canvas.toBlob((b) => res(b), 'image/jpeg', q));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** يفتح الكاميرا. يعيد { close() }. onDone({blob, canvas, meta}) عند الالتقاط؛ onCancel() عند الإغلاق؛ onError(msg) إن تعذّرت الكاميرا (يُستعمل الرفع العادي بديلاً). */
export function startCapture({ onDone, onCancel, onError }) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.isSecureContext) { onError('الكاميرا غير متاحة في هذا المتصفح. استعمل رفع صورة من الجهاز.'); return { close() {} }; }
  const video = h('video', { class: 'vf-cam-video', playsinline: '', muted: '', autoplay: '' });
  video.muted = true; video.setAttribute('playsinline', '');
  const overlay = h('canvas', { class: 'vf-cam-overlay', 'aria-hidden': 'true' });
  const msg = h('div', { class: 'vf-cam-msg', role: 'status', 'aria-live': 'polite', text: 'جارٍ تشغيل الكاميرا…' });
  const tip = h('div', { class: 'vf-cam-tip hidden' });
  const closeBtn = h('button', { type: 'button', class: 'vf-cam-btn', 'aria-label': 'إغلاق الكاميرا', text: 'إغلاق' });
  const rotBtn = h('button', { type: 'button', class: 'vf-cam-btn', text: 'تدوير الإطار' });
  const torchBtn = h('button', { type: 'button', class: 'vf-cam-btn hidden', text: 'الفلاش' });
  const manualBtn = h('button', { type: 'button', class: 'vf-cam-btn primary hidden', text: 'التقط الآن' });
  const root = h('div', { class: 'vf-cam', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'تصوير وصل CCP' },
    video, overlay,
    h('div', { class: 'vf-cam-top' }, h('strong', { text: 'ضع الوصل بالعرض داخل الإطار بالضبط' }), closeBtn),
    msg, tip, h('div', { class: 'vf-cam-bar' }, rotBtn, torchBtn, manualBtn));
  document.body.appendChild(root); document.body.classList.add('vf-cam-open');

  let stream = null, closed = false, timer = 0, portrait = false, state = 'scan', lastRes = null, track = null, torchOn = false, capturing = false;
  const an = document.createElement('canvas'), actx = an.getContext('2d', { willReadFrequently: true }), tracker = makeTracker({ need: 6, tol: 0.02, keep: 0.7 });
  let lockedAt = 0, gray = null;

  const close = (cancel) => {
    if (closed) return; closed = true; clearTimeout(timer);
    try { if (stream) stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    root.remove(); document.body.classList.remove('vf-cam-open'); document.removeEventListener('keydown', onKey);
    if (cancel) onCancel && onCancel();
  };
  const onKey = (e) => { if (String(e.key || '') === 'Escape') close(true); };
  document.addEventListener('keydown', onKey);
  closeBtn.addEventListener('click', () => close(true));
  rotBtn.addEventListener('click', () => { portrait = !portrait; tracker.reset(); state = 'scan'; });
  torchBtn.addEventListener('click', async () => { if (!track) return; torchOn = !torchOn; try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); torchBtn.classList.toggle('on', torchOn); } catch { torchOn = false; torchBtn.classList.add('hidden'); } });

  const geometry = () => {
    const cw = root.clientWidth, ch = root.clientHeight, vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
    const k = Math.min(cw / vw, ch / vh), dw = vw * k, dh = vh * k, ox = (cw - dw) / 2, oy = (ch - dh) / 2; return { cw, ch, vw, vh, dw, dh, ox, oy };
  };
  const draw = (res, color) => {
    const g = geometry(); if (!g) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (overlay.width !== Math.round(g.cw * dpr) || overlay.height !== Math.round(g.ch * dpr)) { overlay.width = Math.round(g.cw * dpr); overlay.height = Math.round(g.ch * dpr); }
    const c = overlay.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, g.cw, g.ch);
    const tg = targetRect(g.vw, g.vh, { portrait }), X = (nx) => g.ox + nx * g.dw, Y = (ny) => g.oy + ny * g.dh, x0 = X(tg.x0), y0 = Y(tg.y0), x1 = X(tg.x1), y1 = Y(tg.y1);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.rect(0, 0, g.cw, g.ch); c.rect(x0, y0, x1 - x0, y1 - y0); c.fill('evenodd');
    c.lineWidth = 3; c.strokeStyle = color; c.setLineDash([]); const L = Math.min(34, (x1 - x0) / 5);
    for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { c.beginPath(); c.moveTo(px + sx * L, py); c.lineTo(px, py); c.lineTo(px, py + sy * L); c.stroke(); }
    c.lineWidth = 1.5; c.setLineDash([6, 6]); c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    if (res && res.quad) { c.setLineDash([]); c.lineWidth = 3; c.strokeStyle = color; c.beginPath(); res.quad.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y)))); c.closePath(); c.stroke(); }
  };
  const setMsg = (text) => { if (msg.textContent !== text) msg.textContent = text; msg.className = 'vf-cam-msg'; };

  async function grab() {
    const vw = video.videoWidth, vh = video.videoHeight, cv = document.createElement('canvas'); cv.width = vw; cv.height = vh; const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(video, 0, 0, vw, vh); const d = cx.getImageData(0, 0, vw, vh); return { gray: rgbaToGray(d.data, vw, vh), vw, vh };
  }
  async function capture(res) {
    if (capturing || closed) return; capturing = true; state = 'capturing'; let result = null;
    try {
      setMsg('جارٍ التصوير… لا تحرّك الهاتف'); draw(res, GREEN);
      // أفضل إطار من ثلاثة بدقة الكاميرا الكاملة (الحدّة الأعلى)، ثم اقتطاع الوصل وتعديل المنظور وتحسين التباين
      const g = geometry(), tg = targetRect(g.vw, g.vh, { portrait }); let best = null;
      for (let i = 0; i < 3; i++) { const f = await grab(), s = regionStats(f.gray, f.vw, f.vh, { x0: (tg.x0 + 0.1 * (tg.x1 - tg.x0)) * f.vw, x1: (tg.x1 - 0.1 * (tg.x1 - tg.x0)) * f.vw, y0: (tg.y0 + 0.1 * (tg.y1 - tg.y0)) * f.vh, y1: (tg.y1 - 0.1 * (tg.y1 - tg.y0)) * f.vh }).sharp; if (!best || s > best.s) best = { ...f, s }; if (i < 2) await sleep(70); }
      let q = (res && res.quad ? res.quad : [{ x: tg.x0, y: tg.y0 }, { x: tg.x1, y: tg.y0 }, { x: tg.x1, y: tg.y1 }, { x: tg.x0, y: tg.y1 }]).map((p) => ({ x: p.x * best.vw, y: p.y * best.vh }));
      q = expandQuad(q, 0.03);
      const { w, h: hh } = quadSize(q, 1800), flat = warpGray(best.gray, best.vw, best.vh, q, w, hh), enh = enhanceForOcr(flat, w, hh);
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = hh; const cx = canvas.getContext('2d'), id = cx.createImageData(w, hh);
      for (let i = 0, j = 0; i < enh.gray.length; i++, j += 4) { const v = enh.gray[i]; id.data[j] = v; id.data[j + 1] = v; id.data[j + 2] = v; id.data[j + 3] = 255; }
      cx.putImageData(id, 0, 0);
      let blob = null; for (const qlt of [0.9, 0.8, 0.7, 0.55]) { blob = await blobOf(canvas, qlt); if (blob && blob.size <= MAX_BYTES) break; }
      if (!blob || blob.size > MAX_BYTES) throw new Error('حجم الصورة كبير. حاول من جديد.');
      try { navigator.vibrate && navigator.vibrate(60); } catch { /* ignore */ }
      result = { blob, canvas, meta: { live: true, width: w, height: hh, gamma: enh.gamma } };
    } catch (e) { capturing = false; state = 'scan'; tracker.reset(); setMsg('تعذّر التصوير. حاول مرة أخرى.'); }
    if (result) { close(false); onDone(result); }
  }

  function tick() {
    if (closed) return; timer = setTimeout(tick, 120);
    const g = geometry(); if (!g || capturing || video.readyState < 2) return;
    const aw = 384, ah = Math.max(64, Math.round(aw * g.vh / g.vw)); if (an.width !== aw || an.height !== ah) { an.width = aw; an.height = ah; gray = new Uint8Array(aw * ah); }
    actx.drawImage(video, 0, 0, aw, ah); const d = actx.getImageData(0, 0, aw, ah); rgbaToGray(d.data, aw, ah, gray);
    const res = analyzeFrame(gray, aw, ah, { target: targetRect(aw, ah, { portrait }) }); lastRes = res; const tr = tracker.push(res);
    if (res.ok && !tr.blurry) {
      const progress = Math.min(1, tr.streak / tr.need);
      draw(res, GREEN);
      if (tr.stable) { setMsg('ممتاز — ثبّت الهاتف'); capture(res); return; }
      setMsg('الوصل مضبوط — ثبّت الهاتف… ' + Math.round(progress * 100) + '٪');
    } else {
      draw(res, RED);
      const code = tr.blurry ? 'blurry' : res.issues[0]; setMsg(MSG[code] || MSG.none);
    }
    const faint = res.warns.includes('faint_text'); tip.textContent = FAINT_TIP; tip.classList.toggle('hidden', !(faint && res.found));
  }

  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(async (s) => {
    if (closed) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s; video.srcObject = s; track = s.getVideoTracks()[0];
    try { const caps = track.getCapabilities ? track.getCapabilities() : {}; if (caps.focusMode && caps.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); if (caps.torch) torchBtn.classList.remove('hidden'); } catch { /* optional */ }
    try { await video.play(); } catch { /* autoplay policy: muted should pass */ }
    setMsg('ضع الوصل داخل الإطار بالضبط'); timer = setTimeout(tick, 200); setTimeout(() => { if (!closed) manualBtn.classList.remove('hidden'); }, 9000);
  }).catch((e) => { close(false); onError(e && e.name === 'NotAllowedError' ? 'لم يُسمح باستخدام الكاميرا. اسمح بها من إعدادات المتصفح أو ارفع صورة من الجهاز.' : 'تعذّر تشغيل الكاميرا. ارفع صورة من الجهاز بدلاً من ذلك.'); });
  manualBtn.addEventListener('click', () => capture(lastRes && lastRes.found ? lastRes : null));
  return { close: () => close(false) };
}
