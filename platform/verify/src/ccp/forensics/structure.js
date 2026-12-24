/* تحليل بنية الوثيقة (طبقة Document Structure) على نص الوصل المقروء + اتساق داخلي بين حقوله.
 * قالب وصل «Reçu de l'opération» لبريد الجزائر: ترتيب الحقول، VERSEMENT+TAXE=TOTAL، مرجع العملية (مكتب·طرفية·تاريخ·ساعة·تسلسل·مبلغ).
 * أي تعديل لحقل واحد دون الحقول المرتبطة به يترك تناقضاً داخلياً لا يحتاج صورة لاكتشافه — لكنه لا يُعتمد للرفض إلا بقراءتين متفقتين (decision.js). */
import { parseAmountMinor, normDigits } from "../../lib/util.js";

export const TEMPLATE_ID = "ccp_receipt_v1";
const LABELS = [["recu", /re[cç]u\s+de\s+l['’ ]?op[eé]ration/i], ["benef", /b[eé]n[eé]fici(?:ai?|a)?re/i], ["versement", /\bversement\b(?!\s+esp)/i], ["taxe", /\btaxe\b/i], ["total", /\btotal\b/i], ["reference", /r[eé]f[eé]rence/i], ["donneur", /donneur\s*d['’ ]?\s*ordre/i], ["adresse", /\badresse\b/i]];
const ORDER = ["recu", "benef", "versement", "taxe", "total", "reference", "donneur", "adresse"];

export function extractFields(text) {
  const t = normDigits(String(text ?? "")).replace(/\r/g, ""), out = { donor: null, benef_name: null, ref: null, labels: {}, order: [] };
  for (const [k, re] of LABELS) { const m = re.exec(t); if (m) { out.labels[k] = m.index; } }
  out.order = Object.entries(out.labels).sort((a, b) => a[1] - b[1]).map((e) => e[0]);
  const d = /donneur\s*d['’ ]?\s*ordre\s*[:：]?\s*([^\n]{2,70})/i.exec(t); if (d) out.donor = d[1].replace(/\badresse\b.*$/i, "").replace(/[^A-Za-z\u00C0-\u024F\u0600-\u06FF'’\- 0-9]/g, " ").replace(/\s+/g, " ").trim() || null;
  const b = /b[eé]n[eé]fici(?:ai?|a)?re\s*[:：]?\s*[\dOo]{7,10}\s*[\/\\-]\s*[\dOo]{2}\s+([^\n]{2,70})/i.exec(t); if (b) out.benef_name = b[1].replace(/[^A-Za-z\u00C0-\u024F\u0600-\u06FF'’\- ]/g, " ").replace(/\s+/g, " ").trim() || null;
  const r = /r[eé]f[eé]rence\s*[:：]?\s*([\dOo]{4,8})\s*([A-Z])\s*([\dOo]{3})\s*(20\d{2})\s*(\d{2})\s*(\d{2})\s*(\d{2})\s*(\d{2})\s*([\dOo]{3,6})\s*([\d\s.,]{3,14})?/i.exec(t);
  if (r) out.ref = { office: r[1], terminal: r[2] + r[3], y: +r[4], mo: +r[5], d: +r[6], hh: +r[7], mi: +r[8], seq: r[9], amount_minor: r[10] ? parseAmountMinor(r[10].replace(/[Oo]/g, "0")) : null };
  return out;
}

/** تحقق البنية والاتساق. يعيد { template, score(0..1), checks[], inconsistencies[] } — inconsistencies حقول متناقضة بالاسم لا بالقيمة */
export function analyzeStructure(text, parsed) {
  const ex = extractFields(text), checks = [], inc = [], c = (id, ok, detail) => checks.push({ id, ok: !!ok, ...(detail != null ? { detail } : {}) });
  const present = LABELS.filter(([k]) => ex.labels[k] != null).length, template = present >= 5;
  c("template_recognized", template, { labels: present });
  const idx = ORDER.map((k) => ex.labels[k]).filter((v) => v != null); c("field_order", idx.every((v, i) => i === 0 || v > idx[i - 1]), ex.order.join(">"));
  if (parsed.total_minor != null && parsed.versement_minor != null && parsed.fee_minor != null) { const ok = parsed.versement_minor + parsed.fee_minor === parsed.total_minor; c("total_equals_versement_plus_taxe", ok, { versement: parsed.versement_minor, taxe: parsed.fee_minor, total: parsed.total_minor }); if (!ok) inc.push({ fields: ["versement", "taxe", "total"], kind: "arithmetic" }); }
  if (ex.ref?.amount_minor != null && parsed.versement_minor != null) { const ok = ex.ref.amount_minor === parsed.versement_minor; c("reference_amount_equals_versement", ok, { ref: ex.ref.amount_minor, versement: parsed.versement_minor }); if (!ok) inc.push({ fields: ["reference", "versement"], kind: "amount" }); }
  if (ex.ref && parsed.date_at != null && parsed.op_ref) { c("reference_has_valid_date", ex.ref.hh < 24 && ex.ref.mi < 60 && ex.ref.mo >= 1 && ex.ref.mo <= 12 && ex.ref.d >= 1 && ex.ref.d <= 31, null); }
  if (ex.ref) c("reference_format", /^\d{6}$/.test(String(ex.ref.office).replace(/[Oo]/g, "0")) && /^[A-Z]\d{3}$/i.test(ex.ref.terminal.replace(/[Oo]/g, "0")), { office_len: String(ex.ref.office).length });
  // تاريخ مطبوع منفصل (إن وُجد) يجب أن يطابق تاريخ المرجع
  const pd = /(?:date|le)\s*[:：]?\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2})/i.exec(normDigits(String(text ?? "")));
  if (pd && ex.ref) { const ok = +pd[1] === ex.ref.d && +pd[2] === ex.ref.mo && +pd[3] === ex.ref.y; c("printed_date_equals_reference_date", ok, null); if (!ok) inc.push({ fields: ["date", "reference"], kind: "date" }); }
  const okN = checks.filter((x) => x.ok).length;
  const kind = /\bRETRAIT\b/i.test(text) && !/\bVERSEMENT\b/i.test(text) ? "withdrawal" : "deposit";
  return { template, kind, template_id: TEMPLATE_ID, score: checks.length ? +(okN / checks.length).toFixed(2) : 0, checks, inconsistencies: inc, donor: ex.donor, benef_name: ex.benef_name, ref: ex.ref };
}
