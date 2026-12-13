/* عنوان الموقع (المعرّف في النطاق الفرعي): لاتيني فقط. الاسم الظاهر منفصل ويقبل أي لغة. */
export const ADDRESS_RE = /^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])?$/;
export const RESERVED = Object.freeze([
  "www", "admin", "api", "app", "mail", "saas", "platform", "support", "help", "static", "cdn", "ftp", "smtp", "imap", "pop",
  "ns1", "ns2", "alyssum", "alyssumdz", "sdp", "store", "shop", "hub", "login", "account", "auth", "service", "status", "dev",
  "test", "staging", "blog", "docs", "dashboard", "sabyor", "saber", "root", "billing", "checkout", "cart"
]);

/** يتحقق من العنوان. يعيد {ok:true,value} أو {ok:false,error}. لا يحوّل ولا يصلح: الرفض صريح. */
export function validateAddress(input, { isTaken = () => false } = {}) {
  const v = String(input == null ? "" : input).trim().toLowerCase();
  if (!v) return { ok: false, error: "address_required" };
  if (/[^\x00-\x7f]/.test(v)) return { ok: false, error: "address_not_latin" };          // عربي أو أي حرف غير لاتيني
  if (v.startsWith("xn--")) return { ok: false, error: "address_punycode" };
  if (v.length < 3 || v.length > 30) return { ok: false, error: "address_length" };
  if (v.includes("--")) return { ok: false, error: "address_double_hyphen" };
  if (!ADDRESS_RE.test(v)) return { ok: false, error: "address_invalid" };
  if (RESERVED.includes(v)) return { ok: false, error: "address_reserved" };
  if (/^user\d{3,}$/.test(v)) return { ok: false, error: "address_reserved" };           // شكل المقابض الافتراضية محجوز
  if (isTaken(v)) return { ok: false, error: "address_taken" };
  return { ok: true, value: v };
}

const AR = {
  "ا": "a", "أ": "a", "إ": "i", "آ": "a", "ء": "a", "ئ": "i", "ؤ": "o", "ى": "a", "ة": "a", "ب": "b", "ت": "t", "ث": "th", "ج": "j", "ح": "h", "خ": "kh",
  "د": "d", "ذ": "dh", "ر": "r", "ز": "z", "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
  "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "و": "o", "ي": "i", "پ": "p", "گ": "g", "چ": "ch", "ڤ": "v"
};
const DIGITS = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };

/** اقتراح عنوان من الاسم الظاهر (عربي أو لاتيني). مجرد اقتراح تقريبي قابل للتعديل، ولا يُعتمد إلا بعد validateAddress. */
export function suggestAddress(displayName) {
  let s = String(displayName || "").normalize("NFKD").replace(/[ً-ٰٟـ]/g, "");   // تشكيل وتطويل
  let out = "";
  for (const ch of s) out += DIGITS[ch] ?? AR[ch] ?? ch;
  out = out.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-").slice(0, 30).replace(/-+$/g, "");
  return out.length >= 3 ? out : "";
}
