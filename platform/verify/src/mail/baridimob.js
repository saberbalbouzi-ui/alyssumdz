/* استخراج حقول رسالة تحويل BaridiMob من النص (عربي/فرنسي/إنجليزي) بتسامح مع الاختلافات. صيغة مرجعية حقيقية (لقطة من صاحب المنتج، 2026-12-20): الموضوع «Reçu pour virement» من baridimob@poste.dz، نص عادي بأربعة أسطر فقط: `Montant: 10000.00` / `Target account/card number: <RIP 20 رقماً>` / `Identifiant de la transaction: <12 رقماً>` / `Monnaie de l'Opération: DZD` — **بلا تاريخ في الجسم** (وقت التحويل = ترويسة Date). بقية الصيغ (عربي/إنجليزي/HTML) احتياطية لم تُرَ حقيقية. تحذير صدق: القواميس مبنية على الحقول
   التي حدّدتها المواصفة (Identifiant de la transaction، المبلغ، المستفيد…) ولم تُختبر على رسائل بريد حقيقية من BaridiMob؛ أي اختلاف سيظهر كحالة parse_failed (مراجعة) لا كتأكيد خاطئ. */
import { normDigits, parseAmountMinor } from "../lib/util.js";

const L = (...a) => a.join("|");
export const LABELS = {
  txid: L("identifiant\\s+(?:de\\s+la\\s+)?transaction", "id\\s+(?:de\\s+la\\s+)?transaction", "n°\\s*(?:de\\s+)?transaction", "num[eé]ro\\s+(?:de\\s+)?(?:la\\s+)?transaction", "r[eé]f[eé]rence\\s+(?:de\\s+la\\s+)?transaction", "transaction\\s*id", "transaction\\s+reference", "(?:رقم|معرّ?ف|معرف)\\s*(?:ال)?(?:عملية|معاملة|تحويل)"),
  amount: L("montant(?:\\s+(?:de\\s+(?:la\\s+)?transaction|transf[eé]r[eé]|du\\s+virement))?", "amount", "المبلغ(?:\\s+المحول)?", "مبلغ\\s+(?:العملية|التحويل)"),
  currency: L("monnaie(?:\\s+de\\s+l['’]\\s*op[eé]ration)?", "devise(?:\\s+de\\s+l['’]\\s*op[eé]ration)?", "currency", "العملة"),
  beneficiary: L("target\\s+account(?:\\s*/\\s*card)?(?:\\s+number)?", "account\\s*/\\s*card\\s+number", "(?:compte|rip|carte|n°\\s*de\\s*carte|num[eé]ro\\s+de\\s+carte)\\s+(?:du\\s+)?b[eé]n[eé]ficiaire", "b[eé]n[eé]ficiaire", "destinataire", "compte\\s+destinataire", "carte\\s+destinataire", "beneficiary(?:\\s+account)?", "حساب\\s+المستفيد", "رقم\\s+(?:حساب\\s+)?(?:البطاقة|الحساب)\\s+المستهدف(?:ة)?", "رقم\\s+البطاقة", "المستفيد", "RIP"),
  date: L("date\\s+(?:et\\s+heure\\s+)?(?:de\\s+(?:la\\s+)?(?:transaction|op[eé]ration|virement|transfert))", "date\\s+(?:et\\s+heure)?", "date", "transaction\\s+date", "تاريخ\\s+(?:ال)?(?:عملية|تحويل|معاملة)", "التاريخ"),
};
const SEP = "\\s*(?:[:：]|\\||[-–—]{1,2}|\\s)\\s*";
const lineRe = (labels) => new RegExp(`(?:^|\\n|\\|)\\s*(?:${labels})\\s*${SEP.slice(3)}`, "i");
/** قيمة الحقل: نفس السطر بعد الفاصل (حتى « | » التالية)، وإلا أول سطر غير فارغ بعده */
export function extractLabeled(text, labels, validate = () => true) {
  const re = new RegExp(`(?:^|\\n|\\|)[ \\t]*(?:${labels})[ \\t]*(?:[:：]|\\||[-–—]{1,2}|\\t|[ \\t])*`, "gi");
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length; let rest = text.slice(start), v = rest.split(/\n| \| /)[0].trim();
    if (!v) { const nxt = rest.split("\n").map((x) => x.trim()).filter(Boolean); v = (nxt[0] ?? "").split(" | ")[0].trim(); }
    v = v.replace(/^[|:：\-–—\s]+|[|\s]+$/g, "");
    if (v && validate(v)) return v;
  }
  return null;
}
const CUR = /(?:\b(?:DA|DZD|DINAR(?:S)?)\b|د\.?\s*ج|دينار)/i;
export function parseCurrency(...vals) { for (const v of vals) { if (!v) continue; if (/\b(DZD|DA)\b/i.test(v) || /د\.?\s*ج|دينار|دينار جزائري/.test(v)) return "DZD"; if (/\b(EUR|USD|€|\$|MAD|TND)\b/i.test(v)) return String(v.match(/\b(EUR|USD|MAD|TND)\b/i)?.[1] ?? "OTHER").toUpperCase(); } return null; }
/** رقم/قناع: يُبقي الأرقام ورموز الإخفاء (*, x, •) ويوحّدها إلى '*' */
export function parseMasked(v) { const s = normDigits(v).replace(/[xX•●#·]/g, "*").replace(/[^\d*]/g, ""); return s.length >= 6 && /\d/.test(s) ? s : null; }
/** مطابقة المستفيد: تامة (حرفياً) أو مقنّعة (الأرقام الظاهرة تطابق نظيرتها وعددها ≥ minVisible) */
export function matchBeneficiary(extracted, rip, minVisible = 12) {
  const a = parseMasked(extracted), b = String(rip ?? "").replace(/\D/g, ""); if (!a || !b) return { level: "none" };
  if (a === b) return { level: "exact" };
  if (a.length === b.length && a.includes("*")) { let vis = 0; for (let i = 0; i < a.length; i++) { if (a[i] === "*") continue; if (a[i] !== b[i]) return { level: "none" }; vis++; } return vis >= minVisible ? { level: "masked", visible: vis } : { level: "none", reason: "mask_too_wide" }; }
  // رقم أقصر من RIP (مثلاً رقم الحساب بلا مفتاح البنك): يقبل إن كان لاحقة/وسطاً مطابقاً حرفياً لـ≥10 أرقام
  if (!a.includes("*") && a.length >= 10 && a.length < b.length && b.includes(a)) return { level: "partial_account" };
  return { level: "none" };
}
/** تاريخ بتوقيت الجزائر (UTC+1 بلا توقيت صيفي) ← epoch ثوانٍ. بلا وقت: يعاد dateOnly=true */
export function parseDateAlgiers(v) {
  const s = normDigits(v).replace(/\s+/g, " ").trim();
  let m = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?:[ T,،à@]+(?:at\s+)?(\d{1,2})[:h.](\d{2})(?::(\d{2}))?)?/i.exec(s), y, mo, d, hh, mi, ss;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; hh = m[4]; mi = m[5]; ss = m[6]; }
  else { m = /(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[ T,،]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s); if (!m) return null; y = +m[1]; mo = +m[2]; d = +m[3]; hh = m[4]; mi = m[5]; ss = m[6]; }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2020 || y > 2100) return null;
  const dateOnly = hh == null, ts = Date.UTC(y, mo - 1, d, dateOnly ? 0 : +hh, dateOnly ? 0 : +mi, dateOnly ? 0 : +(ss ?? 0)) / 1000 - 3600;
  if (new Date(ts * 1000 + 3600_000).getUTCDate() !== d) return null;       // يوم غير موجود (31/02)
  return { at: ts, dateOnly };
}
/** يستخرج الحقول المنظمة من نص الرسالة. لا يرمي أبداً؛ يعيد fields + found/missing. */
export function extractTransfer(text) {
  const t = normDigits(String(text ?? "")).replace(/\r/g, ""), f = {}, missing = [];
  const tx = extractLabeled(t, LABELS.txid, (v) => /[A-Za-z0-9]{5,}/.test(v)); if (tx) { const id = tx.replace(/[^A-Za-z0-9._\/-]/g, ""); if (id.length >= 5 && id.length <= 64) f.txid = id.toUpperCase(); }
  const am = extractLabeled(t, LABELS.amount, (v) => parseAmountMinor(v) != null); if (am) { f.amount_minor = parseAmountMinor(am); f.amount_raw = am.slice(0, 40); }
  const cu = extractLabeled(t, LABELS.currency, (v) => !!parseCurrency(v)); f.currency = parseCurrency(cu, am) ?? null;
  const be = extractLabeled(t, LABELS.beneficiary, (v) => !!parseMasked(v)); if (be) f.beneficiary = parseMasked(be);
  const dt = extractLabeled(t, LABELS.date, (v) => !!parseDateAlgiers(v)); if (dt) { const p = parseDateAlgiers(dt); f.transfer_at = p.at; f.transfer_date_only = p.dateOnly; }
  for (const k of ["txid", "amount_minor", "currency", "beneficiary"]) if (f[k] == null) missing.push(k);      // وقت التحويل اختياري في الجسم (الرسالة الحقيقية بلا تاريخ): يُشتق من ترويسة Date في المحرك
  return { fields: f, missing, complete: missing.length === 0 };
}
