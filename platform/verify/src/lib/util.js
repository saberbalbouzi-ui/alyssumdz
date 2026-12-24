/* أدوات مشتركة نقية: تشفير، مقارنة آمنة، توحيد أرقام/مبالغ. بلا اعتماد على مشروع آخر (الخدمة قابلة للفصل). */
export const enc = new TextEncoder(), dec = new TextDecoder();
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const fromHex = (h) => { const s = String(h); if (!/^([0-9a-f]{2})*$/i.test(s)) throw new Error("bad_hex"); return Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16)); };
export const toBytes = (v) => (v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : enc.encode(String(v ?? "")));
export const sha256Hex = async (v) => hex(await crypto.subtle.digest("SHA-256", toBytes(v)));
export async function hmacHex(secret, msg) {
  const k = await crypto.subtle.importKey("raw", toBytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, toBytes(msg)));
}
export const randBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
export const randHex = (n) => hex(randBytes(n));
export const b64u = (buf) => btoa(String.fromCharCode(...toBytes(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s) => { const t = String(s).replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0)); };
export const randToken = (n = 32) => b64u(randBytes(n));             // 32 بايت = 43 حرفاً
/** رمز قصير بأبجدية بلا التباس (بلا 0/O/1/I/L) — اختيار منتظم بلا انحياز (رفض القيم الزائدة) */
export const ALPHA = "abcdefghjkmnpqrstuvwxyz23456789";
export function randString(n, alphabet = ALPHA) { let out = ""; const lim = 256 - (256 % alphabet.length); while (out.length < n) for (const b of randBytes(n * 2)) { if (b < lim && out.length < n) out += alphabet[b % alphabet.length]; } return out; }
export const randInt = (max) => { const lim = 0x100000000 - (0x100000000 % max); for (;;) { const v = new DataView(randBytes(4).buffer).getUint32(0); if (v < lim) return v % max; } };
export function shuffle(a) { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = randInt(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; }
/** مقارنة بزمن ثابت */
export function safeEq(a, b) { a = String(a ?? ""); b = String(b ?? ""); let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
export const nowS = (ms = Date.now()) => Math.floor(ms / 1000);
export const clampInt = (v, d, lo, hi) => { const n = Math.floor(+v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/* ───────── كلمات المرور (PBKDF2-SHA256) ───────── */
const PBKDF2_ITER = 100_000;                 // حدّ Workers لـPBKDF2 هو 100000
export async function hashPassword(password, saltHex = randHex(16), iter = PBKDF2_ITER) {
  const k = await crypto.subtle.importKey("raw", enc.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  return { salt: saltHex, hash: hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: iter }, k, 256)) };
}
export const verifyPassword = async (password, salt, hash) => safeEq((await hashPassword(password, salt)).hash, hash);

/* ───────── تشفير الأسرار في الراحة (AES-GCM) — المفتاح من متغير بيئة، مع سياق مرتبط ───────── */
async function aesKey(secret) { return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("vf-seal:" + secret)), "AES-GCM", false, ["encrypt", "decrypt"]); }
export async function seal(secret, plain, aad = "") { const iv = randBytes(12); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, await aesKey(secret), enc.encode(plain)); return "v1." + b64u(iv) + "." + b64u(ct); }
export async function unseal(secret, blob, aad = "") { const [v, iv, ct] = String(blob).split("."); if (v !== "v1") throw new Error("bad_seal"); return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv), additionalData: enc.encode(aad) }, await aesKey(secret), unb64u(ct))); }

/* ───────── الأرقام والمبالغ ───────── */
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩", FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** يحوّل الأرقام العربية-الهندية/الفارسية إلى لاتينية ويزيل المسافات غير القابلة للكسر والرموز الاتجاهية */
export function normDigits(s) {
  return String(s ?? "").replace(/[٠-٩]/g, (c) => String(AR_DIGITS.indexOf(c))).replace(/[۰-۹]/g, (c) => String(FA_DIGITS.indexOf(c)))
    .replace(/[\u00a0\u202f\u2009\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\u066b/g, ",").replace(/\u066c/g, ".");
}
/** رقم جزائري محمول بصيغة محلية 0[567]XXXXXXXX أو null */
export function localPhone(p) { let d = normDigits(p).replace(/[^\d+]/g, ""); d = d.replace(/^\+/, ""); if (d.startsWith("00213")) d = d.slice(5); else if (d.startsWith("213")) d = d.slice(3); if (d.length === 9) d = "0" + d; return /^0[567]\d{8}$/.test(d) ? d : null; }
export const e164 = (p) => { const l = localPhone(p); return l ? "213" + l.slice(1) : null; };
/** يحلّل نص مبلغ بصيغ متعددة ("1 500,00 DA" / "1.500,00" / "1,500.00" / "1500") إلى سنتيم أو null */
export function parseAmountMinor(raw) {
  let s = normDigits(raw).replace(/[A-Za-z\u0600-\u06ff\s]/g, "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lastC = s.lastIndexOf(","), lastD = s.lastIndexOf(".");
  let intPart = s, frac = "";
  if (lastC >= 0 && lastD >= 0) { const sep = Math.max(lastC, lastD); intPart = s.slice(0, sep).replace(/[.,]/g, ""); frac = s.slice(sep + 1); }          // الأخير هو الفاصلة العشرية
  else if (lastC >= 0 || lastD >= 0) {
    const sep = Math.max(lastC, lastD), ch = s[sep], tail = s.slice(sep + 1), count = s.split(ch).length - 1;
    if (count > 1 || tail.length === 3) intPart = s.replace(/[.,]/g, "");                                                                                // فاصل آلاف («1.500» = 1500)
    else { intPart = s.slice(0, sep); frac = tail; }
  }
  if (!/^\d+$/.test(intPart || "0") || (frac && !/^\d{1,2}$/.test(frac))) return null;
  const n = Number(intPart || "0") * 100 + Number((frac + "00").slice(0, 2)); return Number.isSafeInteger(n) && n > 0 ? n : null;
}
export const minorToDzd = (m) => `${Math.floor(m / 100)}.${String(m % 100).padStart(2, "0")}`;
/** يقبل amount_dzd (نص/رقم بحد أقصى خانتين عشريتين) أو amount_minor صحيحاً */
export function readAmount(b) {
  if (b?.amount_minor != null) { const n = +b.amount_minor; return Number.isSafeInteger(n) && n > 0 && n <= 100_000_000_00 ? n : null; }
  if (b?.amount_dzd != null) { const t = String(b.amount_dzd).trim(); if (!/^\d{1,10}(\.\d{1,2})?$/.test(t)) return null; const [i, f = ""] = t.split("."); const n = Number(i) * 100 + Number((f + "00").slice(0, 2)); return n > 0 ? n : null; }
  return null;
}
export const sanitizeText = (s, max = 200) => String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const jsonParse = (s, d = null) => { try { return JSON.parse(s); } catch { return d; } };
export const safeHttpsUrl = (u) => { try { const p = new URL(u); return p.protocol === "https:" && !p.username && !p.password && (!p.port || p.port === "443") && p.hostname.includes(".") && !/^[\d.]+$/.test(p.hostname) && !/(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(p.hostname); } catch { return false; } };
export const safeReturnUrl = (u) => { try { const p = new URL(u); return (p.protocol === "https:" || p.protocol === "http:") && !p.username && !p.password; } catch { return false; } };
