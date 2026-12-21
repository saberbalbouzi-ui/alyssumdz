/* مطابقة اسم المودع (Donneur d'ordre) مع اسم صاحب الطلب — سياسة صارمة بلا قبول تقريبي.
 *
 * السياسة (موثّقة وقابلة للاختبار):
 *  - التطبيع الشكلي فقط: حالة الأحرف، التشكيل/اللكنات، علامات الترقيم والمسافات، تكرار الحرف (Mohammed=Mohamed)،
 *    ouا/u وy/i، أدوات الربط الملتصقة (Ben Ali = BENALI، Abd el Kader = Abdelkader)، وعائلات إملاء معروفة صغيرة ومحصورة.
 *  - ترتيب الأسماء: يُقبل أي ترتيب (لقب/اسم أو اسم/لقب) لكن بالمجموعة نفسها من الكلمات تماماً.
 *  - كلمة ناقصة أو زائدة أو حرف مختلف = ليس تطابقاً. لا يُقبل اسم أب/أخ/قريب.
 *  - «near»: فارق صغير يُرجَّح أنه خطأ قراءة (OCR) → لا قبول ولا رفض نهائي: إعادة تصوير. المطابقة التقريبية لا تمنح القبول أبداً.
 *  - عبر الأبجديتين (عربي ↔ لاتيني) لا مطابقة صارمة ممكنة: لذلك يُدخل الزبون إملاءه اللاتيني كما هو مسجَّل في حسابه لدى البريد (يظهر آلياً على الوصل)، ويُفحص اتساقه مع الاسم
 *    المسجَّل بهيكل صوتي (بوابة إدخال فقط، لا تُستعمل في قرار الوصل). */

const AR_DIAC = /[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g;
const hasAr = (s) => /[\u0600-\u06FF]/.test(s), hasLat = (s) => /[A-Za-z\u00C0-\u024F]/.test(s);
export function scriptOf(s) { s = String(s ?? ""); const a = hasAr(s), l = hasLat(s); return a && l ? "mixed" : a ? "ar" : l ? "lat" : "none"; }

/* عائلات إملاء معروفة (قائمة صغيرة صريحة؛ أي اسم خارجها يخضع للتطبيع الشكلي وحده) */
const FAMILIES = [
  [/^(?:mohamm?[ae]d|muhamm?[ae]d|mouhamm?[ae]d|mhamm?ed|mohamad|mohammad)$/, "mohamed"],
  [/^(?:ahm[ae]d)$/, "ahmed"], [/^(?:mustaph?a|mostef?a|mustaf?a|mostapha)$/, "mustafa"],
  [/^(?:youssef|youcef|yousef|yusuf|youssouf|yussef)$/, "yusuf"], [/^(?:brahim|ibrahim|ibrahem)$/, "ibrahim"],
  [/^(?:aissa|aisa|issa|aicha?)$/, (m) => (m === "aicha" || m === "aich" ? "aicha" : "aissa")],
  [/^(?:fatima|fatma|fatiha)$/, (m) => (m === "fatiha" ? "fatiha" : "fatima")], [/^(?:khadidja|khadija|khadidjah)$/, "khadija"],
  [/^(?:abdelkader|abdelkadir|abdulkader|abdalkader)$/, "abdelkader"], [/^(?:abderrahmane|abderrahman|abdurrahman|abdelrahman|abderahmane)$/, "abderrahman"],
];
const PARTICLES = new Set(["ben", "bin", "ibn", "bent", "bint", "ould", "ouled", "ait", "ath", "bou", "abou", "abu", "el", "al", "ed", "es", "ez", "en", "ech"]);
const stripLat = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function canonLatTok(t) {
  let x = t.replace(/(.)\1+/g, "$1"); // Mohammed → Mohamed
  x = x.replace(/ou/g, "u").replace(/y/g, "i").replace(/ph/g, "f").replace(/w/g, "u").replace(/k(?=[ae])/g, "k");
  for (const [re, to] of FAMILIES) { const r = re.exec(t) || re.exec(x); if (r) return typeof to === "function" ? to(t) : to; }
  return x;
}
/** يعيد قائمة الكلمات المطبّعة (لاتيني): أدوات الربط تُلصق بما بعدها، وabd+el+X تُلصق في كلمة واحدة، ثم تُرتَّب */
export function latinTokens(s) {
  let x = stripLat(s).replace(/[’'`´]/g, " ").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim(); if (!x) return [];
  x = x.replace(/\babd(?:e|u|a)?l?\s+(?:el|al|ul)?\s*/g, "abdel").replace(/\babd(?:e|u|a)l\s*/g, "abdel").replace(/\b(abdel)\s+/g, "$1");
  const raw = x.split(" "), out = [];
  for (let i = 0; i < raw.length; i++) { let w = raw[i]; if (!w) continue; while (PARTICLES.has(w) && i + 1 < raw.length) { w += raw[++i]; } out.push(canonLatTok(w)); }
  return out.sort();
}
const AR_MAP = { أ: "ا", إ: "ا", آ: "ا", ٱ: "ا", ى: "ي", ئ: "ي", ؤ: "و", ة: "ه", گ: "ك", ڤ: "ف", پ: "ب", چ: "ج" };
export function arabicTokens(s) {
  const x = String(s).replace(AR_DIAC, "").replace(/[أإآٱىئؤةگڤپچ]/g, (c) => AR_MAP[c]).replace(/[^\u0621-\u064A\s]/g, " ").replace(/\s+/g, " ").trim(); if (!x) return [];
  const AR_P = new Set(["بن", "ابن", "بنت", "ال", "ابو", "ولد", "اولاد", "ايت", "عبد"]), raw = x.split(" "), out = [];
  for (let i = 0; i < raw.length; i++) { let w = raw[i]; while (AR_P.has(w) && i + 1 < raw.length) w += raw[++i]; if (w.startsWith("ال") && w.length > 4) w = w.slice(2); out.push(w); }
  return out.sort();
}
export function nameTokens(s) { const sc = scriptOf(s); return sc === "ar" ? { script: "ar", tokens: arabicTokens(s) } : sc === "lat" ? { script: "lat", tokens: latinTokens(s) } : { script: sc, tokens: [] }; }
export const normalizeName = (s) => nameTokens(s).tokens.join(" ");

/* ── أخطاء القراءة الشائعة في الطباعة النقطية الباهتة: تُستعمل لتمييز «قراءة مشكوك فيها» عن «اسم مختلف» فقط ── */
const OCR_FOLD = (t) => t.replace(/rn/g, "m").replace(/cl/g, "d").replace(/vv/g, "w").replace(/[0]/g, "o").replace(/[1|]/g, "l").replace(/5/g, "s").replace(/8/g, "b");
function lev(a, b) { const m = a.length, n = b.length; if (!m || !n) return Math.max(m, n); let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
/** مقارنة بعد التطبيع: exact | near | mismatch | unknown
 *  near = فارق يُشتبه أنه خطأ قراءة (حرف/حرفان في كلمة، أو كلمة ناقصة/زائدة) → إعادة تصوير، لا قبول. */
export function compareNames(expected, observed) {
  // نص الوصل المقروء: الأرقام الملتبسة بالحروف تُحوَّل قبل التقطيع (0MAR → OMAR) وإلا سقطت كلمة كاملة
  const obs = hasAr(String(observed ?? "")) ? observed : String(observed ?? "").replace(/(?<=[A-Za-z])0|0(?=[A-Za-z])/g, "O").replace(/(?<=[A-Za-z])1|1(?=[A-Za-z])/g, "I").replace(/(?<=[A-Za-z])5|5(?=[A-Za-z])/g, "S").replace(/(?<=[A-Za-z])8|8(?=[A-Za-z])/g, "B");
  const repaired = obs !== String(observed ?? ""), a = nameTokens(expected), b = nameTokens(obs);
  if (!a.tokens.length || !b.tokens.length) return { level: "unknown", reason: "empty" };
  if (a.script !== b.script) return { level: "unknown", reason: "script_differs" };
  if (a.tokens.length === b.tokens.length && a.tokens.every((t, i) => t === b.tokens[i])) return repaired ? { level: "near", reason: "ocr_digit_repair" } : { level: "exact" }; // رقم داخل حرف = ضجيج قراءة: لا نقبل نصاً أصلحناه بأنفسنا
  // قريب؟ نزاوج كل كلمة مرصودة بأقرب كلمة متوقعة (مرة واحدة) ونحسب الفروق
  const pool = [...a.tokens]; let diff = 0, unmatchedObs = 0;
  for (const w of b.tokens) { let bi = -1, bd = 99; pool.forEach((t, i) => { const d = Math.min(lev(t, w), lev(OCR_FOLD(t), OCR_FOLD(w))); if (d < bd) { bd = d; bi = i; } }); const lim = w.length >= 7 ? 2 : w.length >= 4 ? 1 : 0; if (bi >= 0 && bd <= lim) { diff += bd; pool.splice(bi, 1); } else unmatchedObs++; }
  const missing = pool.length, extra = unmatchedObs;
  if (extra === 0 && missing === 0 && diff <= 2) return { level: "near", reason: "ocr_confusable", diff };
  if (diff + missing + extra <= 1 && (missing + extra) <= 1 && b.tokens.length >= 2) return { level: "near", reason: missing ? "missing_word" : extra ? "extra_word" : "one_char", diff };
  return { level: "mismatch", reason: "different_name", missing, extra, diff };
}

/* ── بوابة الإدخال: اتساق الاسم العربي المسجَّل مع الإملاء اللاتيني بهيكل صوتي (لا تُستعمل في قرار الوصل) ── */
const AR_SK = { ب: "B", ت: "T", ط: "T", ث: "T", ج: "J", ح: "H", ه: "H", خ: "H", د: "D", ض: "D", ذ: "D", ر: "R", ز: "Z", ظ: "Z", س: "S", ص: "S", ش: "S", غ: "K", ق: "K", ك: "K", ف: "F", ل: "L", م: "M", ن: "N" };
const arSkeleton = (w) => [...w.replace(/^ال/, "")].map((c) => AR_SK[c] ?? "").join("");
function latSkeleton(w) {
  let x = (w.length > 4 ? w.replace(/^(?:el|al|ed|es|ez|en|ech)/, "") : w).replace(/dj/g, "J").replace(/kh/g, "H").replace(/sh|ch/g, "S").replace(/th/g, "T").replace(/gh/g, "K").replace(/dh/g, "D").replace(/ou|ee|oo/g, "u");
  return [...x].map((c) => ({ b: "B", p: "B", t: "T", j: "J", g: "K", c: "K", k: "K", q: "K", d: "D", r: "R", z: "Z", s: "S", f: "F", v: "F", l: "L", m: "M", n: "N", h: "H", x: "K", B: "B", T: "T", J: "J", H: "H", S: "S", K: "K", D: "D" }[c] ?? "")).join("").replace(/(.)\1+/g, "$1");
}
export function skeletonOf(s) { const sc = scriptOf(s); const ts = sc === "ar" ? arabicTokens(s).map(arSkeleton) : sc === "lat" ? latinTokens(s).map(latSkeleton) : []; return ts.map((t) => t.replace(/(.)\1+/g, "$1")).filter(Boolean).sort(); }
export function crossScriptConsistent(arabicName, latinName) { const a = skeletonOf(arabicName), b = skeletonOf(latinName); return a.length > 0 && a.length === b.length && a.every((t, i) => t === b[i]); }
/** تحقق شكلي من اسم يُدخله الزبون: كلمتان على الأقل، بحروف فقط، بلا أرقام/رموز غريبة */
export function validateFullName(s) { const v = String(s ?? "").trim(); if (v.length < 5 || v.length > 80) return { ok: false, reason: "length" }; if (/[0-9@#$%^*=_+<>{}\[\]\\\/|~]/.test(v)) return { ok: false, reason: "chars" }; const t = nameTokens(v); if (t.script === "mixed" || t.script === "none") return { ok: false, reason: "script" }; if (t.tokens.length < 2) return { ok: false, reason: "words" }; return { ok: true, script: t.script }; }
