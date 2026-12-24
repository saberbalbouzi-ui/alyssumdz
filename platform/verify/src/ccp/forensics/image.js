/* أساسيات الصورة للمحرك الجنائي: فك JPEG إلى بكسلات، بيانات JPEG الوصفية، تدرّج رمادي، بصمات إدراكية.
 * كل شيء JS صرف يعمل داخل Worker (jpeg-js مُضمَّن في src/vendor). لا يُرسل أي شيء إلى خارج النظام. */
import decodeJpeg from "../../vendor/jpeg-js/decoder.js";

export const MAX_PIXELS = 12_000_000;

/** يقرأ مقاطع JPEG: الجداول، الأبعاد، النوع (تدريجي؟)، EXIF (برنامج/كاميرا/وقت/صورة مصغّرة)، بايتات زائدة بعد EOI */
export function jpegMeta(u8) {
  const m = { ok: false, progressive: false, width: 0, height: 0, quant: [], markers: [], app: [], exif: null, trailing: 0, soi_count: 0, quality_est: null, subsampling: null };
  if (u8.length < 4 || u8[0] !== 0xff || u8[1] !== 0xd8) return m;
  let i = 2, eoi = -1; m.soi_count = 1;
  while (i + 4 <= u8.length) {
    if (u8[i] !== 0xff) { i++; continue; }
    const mk = u8[i + 1]; if (mk === 0xff) { i++; continue; } if (mk === 0xd8) { m.soi_count++; i += 2; continue; }
    if (mk === 0xd9) { eoi = i + 2; break; } if (mk >= 0xd0 && mk <= 0xd7 || mk === 0x01 || mk === 0x00) { i += 2; continue; }
    const len = (u8[i + 2] << 8) | u8[i + 3]; if (len < 2 || i + 2 + len > u8.length) break;
    m.markers.push(mk);
    if (mk === 0xdb) { let p = i + 4; const end = i + 2 + len; while (p < end) { const pq = u8[p] >> 4, id = u8[p] & 15, n = pq ? 128 : 64, tab = []; for (let k = 0; k < 64 && p + 1 + k * (pq ? 2 : 1) < u8.length; k++) tab.push(pq ? (u8[p + 1 + k * 2] << 8) | u8[p + 2 + k * 2] : u8[p + 1 + k]); m.quant[id] = tab; p += 1 + n; } }
    else if (mk === 0xc0 || mk === 0xc1 || mk === 0xc2) { m.progressive = mk === 0xc2; m.height = (u8[i + 5] << 8) | u8[i + 6]; m.width = (u8[i + 7] << 8) | u8[i + 8]; const nc = u8[i + 9]; if (nc === 3) m.subsampling = u8[i + 11].toString(16); }
    else if (mk >= 0xe0 && mk <= 0xef) { const body = u8.subarray(i + 4, i + 2 + len); m.app.push({ mk, len, id: String.fromCharCode(...body.subarray(0, Math.min(body.length, 5)).filter((x) => x >= 32 && x < 127)) }); if (mk === 0xe1 && body[0] === 0x45 && body[1] === 0x78 && body[2] === 0x69 && body[3] === 0x66) m.exif = parseExif(body.subarray(6)); }
    if (mk === 0xda) { // بدء بيانات الضغط: نبحث عن EOI حقيقي بتخطي الحشو
      let p = i + 2 + len; while (p + 1 < u8.length) { if (u8[p] === 0xff && u8[p + 1] !== 0 && !(u8[p + 1] >= 0xd0 && u8[p + 1] <= 0xd7) && u8[p + 1] !== 0xff) break; p++; }
      if (u8[p + 1] === 0xd9) { eoi = p + 2; break; } i = p; continue;
    }
    i += 2 + len;
  }
  m.ok = m.width > 0 && m.height > 0; if (eoi > 0) m.trailing = Math.max(0, u8.length - eoi);
  if (m.quant[0]) m.quality_est = estimateQuality(m.quant[0]);
  return m;
}
const STD_LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
/** تقدير جودة JPEG من جدول الكمّ (مقياس libjpeg) */
export function estimateQuality(tab) { if (!tab || tab.length < 64) return null; let s = 0; for (let k = 0; k < 64; k++) s += tab[k] * 100 / STD_LUMA[ZZ[k]]; s /= 64; return Math.round(s <= 100 ? 100 - s / 2 : 5000 / s); }

/** قراءة EXIF/TIFF: Software، Make، Model، DateTime(Original)، وصورة مصغّرة (IFD1) */
function parseExif(t) {
  const out = { software: null, make: null, model: null, date: null, thumb: null, tags: 0 }; if (t.length < 8) return out;
  const le = t[0] === 0x49, u16 = (o) => (le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]), u32 = (o) => (le ? (t[o] | (t[o + 1] << 8) | (t[o + 2] << 16) | (t[o + 3] << 24)) >>> 0 : ((t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0);
  const str = (o, n) => { let s = ""; for (let k = 0; k < n && o + k < t.length && t[o + k]; k++) s += String.fromCharCode(t[o + k]); return s; };
  const readIfd = (off, isThumb) => {
    if (!off || off + 2 > t.length) return 0; const n = Math.min(u16(off), 200); let jpegOff = 0, jpegLen = 0;
    for (let k = 0; k < n; k++) { const e = off + 2 + k * 12; if (e + 12 > t.length) break; const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4), val = cnt * ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 }[type] ?? 1) <= 4 ? e + 8 : u32(e + 8); out.tags++;
      if (!isThumb) { if (tag === 0x0131) out.software = str(val, cnt); else if (tag === 0x010f) out.make = str(val, cnt); else if (tag === 0x0110) out.model = str(val, cnt); else if (tag === 0x0132 || tag === 0x9003) out.date = str(val, cnt); else if (tag === 0x8769) readIfd(u32(e + 8), false); }
      if (tag === 0x0201) jpegOff = u32(e + 8); else if (tag === 0x0202) jpegLen = u32(e + 8); }
    const next = u32(off + 2 + n * 12); if (!isThumb && next) { const th = readIfd(next, true); if (th && th.len) out.thumb = t.subarray(th.off, th.off + th.len); }
    return isThumb ? { off: jpegOff, len: jpegLen } : 1;
  };
  try { readIfd(u32(4), false); } catch { /* EXIF مشوّه: يُسجَّل بغياب الحقول */ }
  if (out.thumb && (out.thumb.length < 4 || out.thumb[0] !== 0xff || out.thumb[1] !== 0xd8)) out.thumb = null;
  return out;
}

/** فك الضغط → { w,h,gray(Float32/Uint8),rgba } أو null عند الفشل/الحجم المفرط */
export function decode(u8) {
  try { const meta = jpegMeta(u8); if (!meta.ok || meta.width * meta.height > MAX_PIXELS) return { error: meta.ok ? "too_large" : "not_jpeg", meta };
    const im = decodeJpeg(u8, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 512, tolerantDecoding: true }); const w = im.width, h = im.height, rgba = im.data, gray = new Float32Array(w * h);
    for (let p = 0, q = 0; p < w * h; p++, q += 4) gray[p] = 0.299 * rgba[q] + 0.587 * rgba[q + 1] + 0.114 * rgba[q + 2];
    return { w, h, gray, rgba, meta };
  } catch (e) { return { error: "decode_failed:" + String(e.message).slice(0, 40), meta: jpegMeta(u8) }; }
}

/** تصغير صندوقي (متوسط) إلى أبعاد ثابتة */
export function boxResize(gray, w, h, tw, th) {
  const out = new Float32Array(tw * th);
  for (let y = 0; y < th; y++) { const y0 = Math.floor(y * h / th), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / th)); for (let x = 0; x < tw; x++) { const x0 = Math.floor(x * w / tw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / tw)); let s = 0, n = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { s += gray[yy * w + xx]; n++; } out[y * tw + x] = s / n; } }
  return out;
}
const toHex = (bits) => { let s = ""; for (let i = 0; i < 64; i += 4) s += (bits[i] * 8 + bits[i + 1] * 4 + bits[i + 2] * 2 + bits[i + 3]).toString(16); return s; };
/** dHash 64 بت: يقاوم تغيير الحجم والضغط */
export function dHash(gray, w, h) { const g = boxResize(gray, w, h, 9, 8), b = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) b.push(g[y * 9 + x] > g[y * 9 + x + 1] ? 1 : 0); return toHex(b); }
/** pHash 64 بت: DCT 32×32 → أدنى 8×8 مقابل الوسيط */
export function pHash(gray, w, h) {
  const N = 32, g = boxResize(gray, w, h, N, N), c = []; for (let k = 0; k < N; k++) { const row = new Float32Array(N); for (let n = 0; n < N; n++) row[n] = Math.cos(Math.PI * (2 * n + 1) * k / (2 * N)); c.push(row); }
  const tmp = new Float32Array(8 * N), co = new Float32Array(64);
  for (let u = 0; u < 8; u++) for (let y = 0; y < N; y++) { let s = 0; for (let x = 0; x < N; x++) s += g[y * N + x] * c[u][x]; tmp[u * N + y] = s; }
  for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { let s = 0; for (let y = 0; y < N; y++) s += tmp[u * N + y] * c[v][y]; co[v * 8 + u] = s; }
  const sorted = [...co].slice(1).sort((a, b) => a - b), med = sorted[31], b = []; for (let i = 0; i < 64; i++) b.push(co[i] > med ? 1 : 0); return toHex(b);
}
export function hamming(a, b) { let d = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } } return d; }
/** 8 أشرطة × 8 بت لبحث LSH: أي بصمتين بمسافة ≤7 تتفقان في شريط واحد على الأقل */
export const hashBands = (hex) => Array.from({ length: 8 }, (_, k) => parseInt(hex.slice(k * 2, k * 2 + 2), 16));
