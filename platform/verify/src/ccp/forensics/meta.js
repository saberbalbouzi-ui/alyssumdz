/* إشارات الملف الوصفية: برنامج التحرير، تعارض الصورة المصغّرة، بيانات زائدة. لا تُعتبر وحدها دليل تزوير: تطبيقات المراسلة والتحسين الأمين تُعدّل الملف أيضاً. */
import { dHash, hamming, decode } from "./image.js";
const EDITORS = /photoshop|gimp|canva|snapseed|picsart|lightroom|pixlr|paint\.net|affinity|pixelmator|fotor|photopea|faceapp|remini|meitu|vsco|facetune|inshot/i;
export function analyzeMeta(img, u8) {
  const sg = [], m = img.meta ?? {}, info = { quality_est: m.quality_est ?? null, progressive: !!m.progressive, exif: !!m.exif, trailing: m.trailing ?? 0, soi: m.soi_count ?? 0 };
  const head = new TextDecoder("latin1").decode(u8.subarray(0, Math.min(u8.length, 65536))), mk = EDITORS.exec((m.exif?.software ?? "") + " " + head.replace(/Photoshop 3\.0\0/g, "").replace(/8BIM/g, ""));
  if (mk) sg.push({ id: "edit_software", level: "moderate", score: 1, detail: { tool: mk[0].toLowerCase() } });
  if (m.exif?.thumb && !img.error) { const th = decode(m.exif.thumb); if (!th.error) { const d = hamming(dHash(th.gray, th.w, th.h), dHash(img.gray, img.w, img.h)); info.thumb_dist = d; if (d > 20) sg.push({ id: "exif_thumbnail_mismatch", level: "strong", score: d, detail: { dist: d } }); else if (d > 12) sg.push({ id: "exif_thumbnail_mismatch", level: "moderate", score: d, detail: { dist: d } }); } }
  if ((m.soi_count ?? 1) > 1 + (m.exif?.thumb ? 1 : 0)) sg.push({ id: "multiple_images_in_file", level: "weak", score: m.soi_count, detail: null });
  if ((m.trailing ?? 0) > 64) sg.push({ id: "data_after_eoi", level: "weak", score: m.trailing, detail: { bytes: m.trailing } });
  if (m.exif?.date && /^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}/.test(m.exif.date)) { const d = m.exif.date, t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +d.slice(11, 13), +d.slice(14, 16), +d.slice(17, 19)) / 1000 - 3600; info.exif_at = t; }
  return { signals: sg, info };
}
