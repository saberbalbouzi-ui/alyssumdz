/* التحقق البصري المستقل: قارئ ثانٍ (Vision) يقرأ الحقول الأساسية من الصورة نفسها، ثم تُقارن قراءته بقراءة OCR حقلاً حقلاً.
 * لا يُسمح لأي قارئ بتصحيح الآخر؛ التعارض على حقل إلزامي = لا قبول ولا رفض بل إعادة تصوير. غياب القارئ الثاني = لا VERIFIED (إعداد ccp_require_visual).
 * واجهة المحوّل: ctx.vision.read(u8, contentType) → { fields:{ amount_minor, donor, benef_name, ccp_number, ccp_key, date_at, op_ref, code }, confidence, boxes? }.
 * لا تُرسل صور حقيقية إلى مزوّد خارجي إلا بعد موافقة صريحة وتهيئة VISION_ENDPOINT. */
import { compareNames } from "./names.js";

export const MANDATORY = ["amount", "donor", "ccp_number", "date"];
export function httpVision(ctx) {
  if (!ctx.cfg.VISION_ENDPOINT) return null;
  return { async read(u8, contentType) { const r = await ctx.fetchFn(ctx.cfg.VISION_ENDPOINT, { method: "POST", headers: { "content-type": contentType || "application/octet-stream", ...(ctx.cfg.VISION_TOKEN ? { authorization: "Bearer " + ctx.cfg.VISION_TOKEN } : {}) }, body: u8 }); if (r.status !== 200) throw new Error("vision_http_" + r.status); const j = JSON.parse(await r.text()); return { fields: j.fields ?? {}, confidence: Number(j.confidence ?? 0), boxes: j.boxes ?? null }; } };
}
const digits = (s) => String(s ?? "").replace(/\D/g, "");
/** يقارن قراءة OCR (مفسَّرة) بقراءة Vision حقلاً حقلاً: agree | disagree | missing */
export function crossCheck(ocr, vision) {
  if (!vision) return { available: false, fields: {}, disagree: [], agree: [] };
  const v = vision.fields ?? {}, res = {};
  const cmp = (name, a, b, eq) => { res[name] = a == null || b == null || a === "" || b === "" ? "missing" : eq(a, b) ? "agree" : "disagree"; };
  cmp("amount", ocr.amount_minor, v.amount_minor, (a, b) => Number(a) === Number(b));
  cmp("donor", ocr.donor, v.donor, (a, b) => compareNames(a, b).level === "exact");
  cmp("ccp_number", ocr.ccp_number, v.ccp_number, (a, b) => digits(a) === digits(b));
  cmp("date", ocr.date_at, v.date_at, (a, b) => Math.abs(Number(a) - Number(b)) <= 60);
  cmp("op_ref", ocr.op_ref, v.op_ref, (a, b) => String(a).replace(/\W/g, "") === String(b).replace(/\W/g, ""));
  cmp("code", ocr.code, v.code, (a, b) => String(a).toUpperCase().replace(/\s/g, "") === String(b).toUpperCase().replace(/\s/g, ""));
  const entries = Object.entries(res); return { available: true, confidence: vision.confidence ?? null, fields: res, disagree: entries.filter(([, s]) => s === "disagree").map(([k]) => k), agree: entries.filter(([, s]) => s === "agree").map(([k]) => k) };
}
