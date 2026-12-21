/* منسّق المحرك الجنائي لوصل CCP: فك الصورة → إشارات (بكسلات/ملف/ختم/بنية) → بصمات → قرار مركزي. مستقل عن بقية Verify (يمكن فصله). */
import { decode, jpegMeta } from "./image.js";
import { analyzeTamper } from "./tamper.js";
import { analyzeMeta } from "./meta.js";
import { analyzeStamp } from "./stamp.js";
import { analyzeStructure } from "./structure.js";
import { imageHashes } from "./replay.js";
import { crossCheck } from "./visual.js";
import { decideForensic } from "./decision.js";
export { decideForensic, crossCheck, analyzeStructure };
export const ENGINE_VERSION = "ccp-forensics/1.0";

/** كل التحليلات على الصورة وحدها (لا قاعدة بيانات ولا سياق طلب) */
export function analyzeImage(u8) {
  const t0 = Date.now(), img = decode(u8);
  if (img.error) return { img: { error: img.error }, meta: { signals: [], info: {} }, tamper: { signals: [] }, stamp: null, hashes: null, ms: Date.now() - t0 };
  const meta = analyzeMeta(img, u8), tamper = analyzeTamper(img), stamp = analyzeStamp(img), hashes = imageHashes(img);
  return { img: { w: img.w, h: img.h, quality: img.meta.quality_est ?? null }, meta, tamper, stamp, hashes, ms: Date.now() - t0 };
}
export { jpegMeta };
