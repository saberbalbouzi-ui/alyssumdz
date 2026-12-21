/* مولّد اصطناعي لصور وصولات CCP + تلاعبات مسجّلة — للاختبار وقياس المحرك فقط. لا بيانات حقيقية ولا صور حقيقية.
 * الغرض: أصناف أصلية (كاميرا/واتساب/إضاءة ضعيفة) وأصناف معدّلة مع نوع التعديل ومكانه.
 * تحذير القياس: هذه صور اصطناعية؛ نتائجها لا تُعمَّم على الصور الحقيقية (انظر docs/CCP-FORENSICS.md). */
import encodeJpeg from "../src/vendor/jpeg-js/encoder.js";
import decodeJpeg from "../src/vendor/jpeg-js/decoder.js";

export function rng(seed) { let s = (seed >>> 0) || 1; const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; r.gauss = () => { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; return r; }
const glyphCache = new Map();
function glyph(ch) { // نمط 5×7 ثابت لكل حرف (اصطناعي، يشبه الطباعة النقطية)
  if (glyphCache.has(ch)) return glyphCache.get(ch); const r = rng(ch.charCodeAt(0) * 7919 + 13), g = [];
  for (let y = 0; y < 7; y++) { const row = []; for (let x = 0; x < 5; x++) row.push(ch === " " ? 0 : r() < 0.5 ? 1 : 0); g.push(row); }
  if (ch !== " ") { for (let y = 0; y < 7; y++) g[y][2] = g[y][2] || (y % 2 === 0 ? 1 : 0); }
  glyphCache.set(ch, g); return g;
}
export const W = 1100, H = 540, CELL = 5;

/** يرسم الوصل النظيف (قبل التصوير): مصفوفة RGB عائمة + صناديق الحقول */
export function renderReceipt({ seed = 1, amount = "2000,00", donor = "KARIM BENALI", benef = "0012345678/45 TAHAR MEBAREK", date = "2026 11 29 1651", code = "B-741", stamp = true } = {}) {
  const r = rng(seed), px = new Float32Array(W * H * 3), boxes = {};
  for (let i = 0; i < W * H; i++) { px[i * 3] = 236; px[i * 3 + 1] = 233; px[i * 3 + 2] = 224; }
  const ink = (x, y, a, col = [48, 52, 66]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * (1 - a) + col[c] * a; };
  const dot = (cx, cy, a, rad = 2.0, col) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const d = Math.hypot(dx, dy); if (d <= rad) ink(cx + dx, cy + dy, a * (1 - 0.25 * d / rad), col); } };
  const text = (str, x0, y0, key, scale = 1) => { let x = x0; const pitch = CELL * scale; for (const ch of str.toUpperCase()) { const g = glyph(ch); for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (g[gy][gx]) dot(Math.round(x + gx * pitch), Math.round(y0 + gy * pitch), 0.55 + r() * 0.3, 2.1 * scale); x += 6.4 * pitch; } if (key) boxes[key] = { x: x0 - 4, y: y0 - 6, w: x - x0 + 2, h: 7 * pitch + 6 }; };
  text("RECU DE L OPERATION", 40, 30, "title"); text("BENEFICIAIRE", 40, 100, "lbl_benef"); text(benef, 300, 100, "benef");
  text("VERSEMENT", 40, 160, "lbl_amount"); text(amount, 300, 160, "amount"); text("TAXE", 40, 220); text("00,00", 300, 220); text("TOTAL", 40, 280); text(amount, 300, 280, "total");
  text("REFERENCE", 40, 340); text("310072 Z001 " + date + " 00000 " + amount, 300, 340, "ref"); text("DONNEUR D ORDRE", 40, 400, "lbl_donor"); text(donor, 300, 400, "donor"); text("ADRESSE", 40, 460); text("ALGER CENTRE", 300, 460);
  if (stamp) { const cx = 860, cy = 250, R = 82; boxes.stamp = { x: cx - R - 6, y: cy - R - 6, w: 2 * R + 12, h: 2 * R + 12 };
    for (let a = 0; a < 6.283; a += 0.004) for (let t = -3; t <= 3; t++) { const rr = R + t, x = Math.round(cx + rr * Math.cos(a)), y = Math.round(cy + rr * Math.sin(a)); if (r() < 0.82) ink(x, y, 0.5 + r() * 0.2, [38, 62, 175]); }
    for (let k = 0; k < 5; k++) for (let a = 0.4; a < 2.7; a += 0.12) { const rr = 32 + k * 8, x = Math.round(cx + (rr) * Math.cos(a + k)), y = Math.round(cy + rr * Math.sin(a + k)); if (r() < 0.7) dot(x, y, 0.5, 1.6, [38, 62, 175]); } }
  // رمز الطلب بخط اليد: خطوط قلم متصلة (لا نقاط)
  if (code) { const x0 = 640, y0 = 430; let x = x0; boxes.code = { x: x0 - 6, y: y0 - 18, w: code.length * 38 + 10, h: 56 };
    for (const ch of code) { const g = glyph(ch), jx = r() * 3, jy = r() * 3; for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (g[gy][gx]) for (let t = 0; t < 6; t++) dot(Math.round(x + gx * 6 + jx + t * 0.5), Math.round(y0 + gy * 5 + jy), 0.85, 2.4, [22, 24, 120]); x += 36; } }
  return { px, boxes, truth: { amount, donor, benef, date, code } };
}

/** يحاكي الكاميرا: إضاءة، ألياف ورق، عدسة (ضبابية)، ضجيج حسّاس، ثم JPEG */
export function capture(rec, { seed = 2, noise = 2.4, blur = 1, quality = 90, light = 0.08, scale = 1, shift = 0 } = {}) {
  const r = rng(seed), { px } = rec, out = new Uint8Array(W * H * 4);
  let src = px; if (blur) { const b = new Float32Array(px.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const wgt = dx || dy ? 0.6 : 1.6; s += px[(yy * W + xx) * 3 + c] * wgt; n += wgt; } b[(y * W + x) * 3 + c] = s / n; } src = b; }
  const fiber = new Float32Array(W * H); for (let i = 0; i < fiber.length; i++) fiber[i] = r.gauss() * 1.2; const fb = new Float32Array(fiber.length); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) fb[y * W + x] = (fiber[y * W + x] * 2 + fiber[y * W + x - 1] + fiber[y * W + x + 1] + fiber[(y - 1) * W + x] + fiber[(y + 1) * W + x]) / 6;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = 1 - light + light * (0.5 + 0.5 * Math.cos(Math.PI * (x / W - 0.3))) * 1.6 - light * 0.5 * (y / H), n0 = r.gauss() * noise, i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) { const v = src[(y * W + x) * 3 + c] * g + n0 + r.gauss() * noise * 0.35 + fb[y * W + x]; out[i + c] = v < 0 ? 0 : v > 255 ? 255 : v; } out[i + 3] = 255; }
  return encode(out, W, H, quality);
}
export const encode = (rgba, w, h, q) => encodeJpeg({ data: rgba, width: w, height: h }, q).data;
export const decodeRgba = (jpg) => { const im = decodeJpeg(jpg, { useTArray: true, formatAsRGBA: true }); return { rgba: new Uint8Array(im.data), w: im.width, h: im.height }; };

/** تصغير + إعادة ضغط كما يفعل واتساب/تطبيقات المراسلة (صور أصلية تبقى أصلية) */
export function whatsapp(jpg, { maxSide = 900, quality = 68 } = {}) {
  const { rgba, w, h } = decodeRgba(jpg), k = Math.min(1, maxSide / Math.max(w, h)), nw = Math.round(w * k), nh = Math.round(h * k), o = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const x0 = Math.floor(x / k), y0 = Math.floor(y / k), x1 = Math.min(w - 1, Math.floor((x + 1) / k)), y1 = Math.min(h - 1, Math.floor((y + 1) / k)); for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { s += rgba[(yy * w + xx) * 4 + c]; n++; } o[(y * nw + x) * 4 + c] = s / n; } o[(y * nw + x) * 4 + 3] = 255; }
  return encode(o, nw, nh, quality);
}

/* ── تلاعبات رقمية بعد التصوير (النموذج الأول: تعديل ملف الصورة ثم حفظه بجودة أخرى) ── */
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
function paperLevel(rgba, w, h, b) { let s = [0, 0, 0], n = 0; for (let y = b.y; y < b.y + b.h; y += 2) for (let x = b.x; x < b.x + b.w; x += 2) { const i = (Math.min(h - 1, y) * w + Math.min(w - 1, x)) * 4; if (rgba[i] + rgba[i + 1] + rgba[i + 2] > 600) { s[0] += rgba[i]; s[1] += rgba[i + 1]; s[2] += rgba[i + 2]; n++; } } return n ? s.map((v) => v / n) : [230, 228, 220]; }
/** يستبدل نص حقل: يمسح بلون الورق (نظيف) ثم يكتب نصاً جديداً. noiseMatch: يضيف ضجيجاً مطابقاً (خصم أذكى) */
export function editField(jpg, box, newText, { quality = 92, noiseMatch = 0, seed = 5, cleanInk = true } = {}) {
  const { rgba, w, h } = decodeRgba(jpg), r = rng(seed), lvl = paperLevel(rgba, w, h, { x: box.x, y: box.y + box.h, w: box.w, h: 10 });
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w + 30; x++) { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) rgba[i + c] = clamp(lvl[c] + (noiseMatch ? r.gauss() * noiseMatch : 0)); }
  let x = box.x + 4; const y0 = box.y + 8; for (const ch of newText.toUpperCase()) { const g = glyph(ch); for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) if (g[gy][gx]) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { if (Math.hypot(dx, dy) > 2.1) continue; const xx = Math.round(x + gx * CELL + dx), yy = Math.round(y0 + gy * CELL + dy), i = (yy * w + xx) * 4, a = cleanInk ? 0.85 : 0.7; for (let c = 0; c < 3; c++) rgba[i + c] = clamp(rgba[i + c] * (1 - a) + [40, 44, 58][c] * a + (noiseMatch ? r.gauss() * noiseMatch : 0)); } x += 6.4 * CELL; }
  return encode(rgba, w, h, quality);
}
/** يلصق منطقة من صورة أخرى (التقاط مختلف) فوق المنطقة */
export function pasteForeign(jpg, foreignJpg, box, { quality = 92 } = {}) { const a = decodeRgba(jpg), b = decodeRgba(foreignJpg); for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) { const i = (y * a.w + x) * 4, j = (y * b.w + x) * 4; for (let c = 0; c < 3; c++) a.rgba[i + c] = b.rgba[j + c]; } return encode(a.rgba, a.w, a.h, quality); }
/** ينسخ منطقة إلى مكان آخر من الصورة نفسها (نسخ-نقل) */
export function copyMove(jpg, from, to, { quality = 92 } = {}) { const { rgba, w, h } = decodeRgba(jpg); for (let y = 0; y < from.h; y++) for (let x = 0; x < from.w; x++) { const i = ((to.y + y) * w + to.x + x) * 4, j = ((from.y + y) * w + from.x + x) * 4; for (let c = 0; c < 3; c++) rgba[i + c] = rgba[j + c]; } return encode(rgba, w, h, quality); }
/** تمويه موضعي (إخفاء بيانات أصلية) */
export function blurRegion(jpg, box, { quality = 92 } = {}) { const { rgba, w, h } = decodeRgba(jpg), c0 = new Uint8Array(rgba); for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { s += c0[(Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))) * 4 + c]; n++; } rgba[(y * w + x) * 4 + c] = s / n; } return encode(rgba, w, h, quality); }
/** يضيف رمز الطلب رقمياً (لم يُكتب بخط اليد على الورق): خطوط نظيفة بلا ضجيج */
export function addDigitalCode(jpg, box, code = "B-741", { quality = 92 } = {}) { return editField(jpg, { x: box.x, y: box.y + 10, w: box.w, h: 36 }, code, { quality }); }
/** ختم منسوخ/منقول: ينسخ منطقة الختم إلى موضع آخر */
export const moveStamp = (jpg, stampBox, dx, dy, o) => copyMove(jpg, stampBox, { ...stampBox, x: stampBox.x + dx, y: stampBox.y + dy }, o);
/** إعادة ضغط مزدوجة/قص يُزيح شبكة JPEG */
export function cropShiftRecompress(jpg, { dx = 3, dy = 5, quality = 85 } = {}) { const { rgba, w, h } = decodeRgba(jpg), nw = w - dx, nh = h - dy, o = new Uint8Array(nw * nh * 4); for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { const i = (y * nw + x) * 4, j = ((y + dy) * w + x + dx) * 4; o[i] = rgba[j]; o[i + 1] = rgba[j + 1]; o[i + 2] = rgba[j + 2]; o[i + 3] = 255; } return encode(o, nw, nh, quality); }
/** تصوير شاشة: شبكة بكسلات/تموّج (moiré) فوق الصورة */
export function screenRecapture(jpg, { period = 3.2, amp = 9, quality = 88 } = {}) { const { rgba, w, h } = decodeRgba(jpg); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const m = amp * (Math.sin(2 * Math.PI * x / period) * Math.sin(2 * Math.PI * y / (period * 1.07)) + 0.5 * Math.sin(2 * Math.PI * (x + y) / (period * 2.3))); const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) rgba[i + c] = clamp(rgba[i + c] + m); } return encode(rgba, w, h, quality); }

/** يبني EXIF (APP1) اختيارياً: برنامج/كاميرا/تاريخ + صورة مصغّرة JPEG اختيارية */
export function withExif(jpg, { software, make, model, date, thumb } = {}) {
  const parts = [], ifd0 = [], strs = []; let strOff = 0;
  const entries = []; const addStr = (tag, v) => { if (v) entries.push({ tag, type: 2, str: v + "\0" }); }; addStr(0x010f, make); addStr(0x0110, model); addStr(0x0131, software); addStr(0x0132, date);
  const n = entries.length, ifd0Len = 2 + n * 12 + 4, base = 8, dataStart = base + ifd0Len + (thumb ? 2 + 2 * 12 + 4 : 0);
  const buf = []; const w16 = (v) => buf.push(v & 255, v >> 8), w32 = (v) => buf.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255);
  buf.push(0x49, 0x49, 42, 0); w32(8); w16(n); let off = dataStart; const data = [];
  for (const e of entries) { w16(e.tag); w16(2); w32(e.str.length); if (e.str.length <= 4) { for (let k = 0; k < 4; k++) buf.push(e.str.charCodeAt(k) || 0); } else { w32(off); for (const ch of e.str) data.push(ch.charCodeAt(0)); off += e.str.length; } }
  if (thumb) { const ifd1 = base + ifd0Len; w32(ifd1); w16(2); w16(0x0201); w16(4); w32(1); w32(off); w16(0x0202); w16(4); w32(1); w32(thumb.length); w32(0); for (const b of data) buf.push(b); for (const b of thumb) buf.push(b); } else { w32(0); for (const b of data) buf.push(b); }
  const exif = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, ...buf]), seg = new Uint8Array(4 + exif.length); seg[0] = 0xff; seg[1] = 0xe1; seg[2] = (exif.length + 2) >> 8; seg[3] = (exif.length + 2) & 255; seg.set(exif, 4);
  const out = new Uint8Array(jpg.length + seg.length); out.set(jpg.subarray(0, 2)); out.set(seg, 2); out.set(jpg.subarray(2), 2 + seg.length); return out;
}
/** صورة مصغّرة صغيرة (JPEG) من صورة ما، لتركيبها في EXIF */
export function makeThumb(jpg, tw = 160) { const { rgba, w, h } = decodeRgba(jpg), th = Math.round(tw * h / w), o = new Uint8Array(tw * th * 4); for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const j = (Math.floor(y * h / th) * w + Math.floor(x * w / tw)) * 4, i = (y * tw + x) * 4; o[i] = rgba[j]; o[i + 1] = rgba[j + 1]; o[i + 2] = rgba[j + 2]; o[i + 3] = 255; } return encode(o, tw, th, 70); }
