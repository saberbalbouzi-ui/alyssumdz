/* تحقق DKIM ذاتي (RFC 6376) بـWebCrypto: لا نثق بأي ترويسة نتيجة مصادقة قادمة مع الرسالة. rsa-sha256 فقط، canonicalization relaxed/simple للرأس والجسم. */
import { b64u, enc, sha256Hex, unb64u } from "../lib/util.js";
import { parseHeaders } from "./mime.js";

const fromLatin1 = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
const latin1 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return s; };
const tags = (v) => { const o = {}; for (const part of v.split(";")) { const i = part.indexOf("="); if (i > 0) o[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).replace(/\s+/g, "").trim(); } return o; };
function relaxHeaderLine(h) { const v = h.raw.slice(h.raw.indexOf(":") + 1).replace(/\r\n(?=[ \t])/g, "").replace(/[ \t]+/g, " ").trim(); return h.name + ":" + v + "\r\n"; }
const simpleHeaderLine = (h) => h.raw + "\r\n";
function canonBody(bodyStr, mode) {
  let b = bodyStr.replace(/\r?\n/g, "\r\n");
  if (mode === "relaxed") { b = b.split("\r\n").map((l) => l.replace(/[ \t]+$/, "").replace(/[ \t]+/g, " ")).join("\r\n"); }
  b = b.replace(/(\r\n)+$/, ""); return b ? b + "\r\n" : mode === "simple" ? "\r\n" : "";
}
const splitRaw = (u8) => { for (let i = 0; i < u8.length - 1; i++) { if (u8[i] === 10 && u8[i + 1] === 10) return [u8.subarray(0, i), u8.subarray(i + 2)]; if (u8[i] === 13 && u8[i + 1] === 10 && u8[i + 2] === 13 && u8[i + 3] === 10) return [u8.subarray(0, i), u8.subarray(i + 4)]; } return [u8, new Uint8Array(0)]; };
/** يستخرج مفتاح RSA العام من سجل TXT: "v=DKIM1; k=rsa; p=BASE64" ← CryptoKey */
async function importKey(txt) {
  const t = tags(txt); if (!t.p) throw new Error("key_revoked_or_missing"); if (t.k && t.k.toLowerCase() !== "rsa") throw new Error("key_type_unsupported");
  const der = Uint8Array.from(atob(t.p), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("spki", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
}
/**
 * يتحقق من كل توقيعات DKIM-Signature ويعيد قائمة نتائج: { domain, selector, pass, reason, signed:{from,date,subject,to}, bodyLengthLimited }.
 * dns(name) ← قائمة نصوص TXT (تحقن؛ الإنتاج: DoH).
 * قواعد صارمة: rsa-sha256 فقط؛ يجب أن يغطي h= الحقل from؛ ترفض l= (إلحاق جسم)؛ انتهاء x= يُحترم؛ المفتاح المسحوب مرفوض.
 */
export async function verifyDkim(raw, dns, nowS = Math.floor(Date.now() / 1000)) {
  const [headU8, bodyU8] = splitRaw(raw), headers = parseHeaders(headU8), sigs = headers.filter((h) => h.name === "dkim-signature"), results = [];
  for (const sig of sigs.slice(0, 5)) {
    const val = sig.raw.slice(sig.raw.indexOf(":") + 1), t = tags(val), r = { domain: (t.d || "").toLowerCase(), selector: t.s || "", pass: false, reason: "", signed: {}, bodyLengthLimited: false };
    try {
      if (t.v !== "1") throw new Error("bad_version"); if ((t.a || "").toLowerCase() !== "rsa-sha256") throw new Error("alg_unsupported");
      if (!t.d || !t.s || !t.b || !t.bh || !t.h) throw new Error("missing_tags");
      if (t.l) { r.bodyLengthLimited = true; throw new Error("body_length_limit_rejected"); }
      if (t.x && +t.x < nowS) throw new Error("signature_expired");
      const [hc, bc] = (t.c || "simple/simple").toLowerCase().split("/"), headerCanon = hc || "simple", bodyCanon = bc || "simple";
      const signedNames = t.h.toLowerCase().split(":").map((x) => x.trim()).filter(Boolean); if (!signedNames.includes("from")) throw new Error("from_not_signed");
      // 1) hash الجسم
      const bh = b64u(await crypto.subtle.digest("SHA-256", fromLatin1(canonBody(latin1(bodyU8), bodyCanon))));
      if (bh !== t.bh.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")) throw new Error("body_hash_mismatch");
      // 2) سلسلة الرؤوس الموقّعة (من الأسفل للأعلى لكل اسم متكرر) + ترويسة التوقيع نفسها بلا قيمة b=
      const used = new Map(), lines = [];
      for (const name of signedNames) { const cands = headers.filter((h) => h.name === name && h !== sig), k = used.get(name) ?? 0, h = cands[cands.length - 1 - k]; used.set(name, k + 1); if (h) lines.push(headerCanon === "relaxed" ? relaxHeaderLine(h) : simpleHeaderLine(h)); }
      const sigNoB = sig.raw.replace(/(\bb=)[^;]*/i, "$1"), sigLine = headerCanon === "relaxed" ? relaxHeaderLine({ name: "dkim-signature", raw: sigNoB }) : sigNoB + "\r\n";
      const data = fromLatin1(lines.join("") + sigLine.replace(/\r\n$/, ""));
      // 3) مفتاح DNS
      const recs = await dns(`${t.s}._domainkey.${t.d}`); if (!recs?.length) throw new Error("key_not_found");
      let verified = false, keyErr = "";
      for (const rec of recs) { try { const key = await importKey(rec); if (await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(t.b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")), data)) { verified = true; break; } } catch (e) { keyErr = e.message; } }
      if (!verified) throw new Error(keyErr || "signature_invalid");
      r.pass = true; r.signed = { from: signedNames.includes("from"), date: signedNames.includes("date"), subject: signedNames.includes("subject"), to: signedNames.includes("to"), message_id: signedNames.includes("message-id") };
    } catch (e) { r.reason = String(e.message || e).slice(0, 60); }
    results.push(r);
  }
  return results;
}
/** مُحاذاة نطاق From مع d= (relaxed: يكفي أن يكون d= هو النطاق نفسه أو نطاقاً أب له) */
export const aligned = (fromDomain, d) => { fromDomain = String(fromDomain).toLowerCase(); d = String(d).toLowerCase(); return !!d && (fromDomain === d || fromDomain.endsWith("." + d)); };
export const fromDomainOf = (fromHeader) => { const m = /<([^>]+)>/.exec(fromHeader) || [null, fromHeader]; const a = String(m[1]).trim().toLowerCase(); const i = a.lastIndexOf("@"); return i > 0 ? a.slice(i + 1).replace(/[^a-z0-9.-]/g, "") : ""; };
/** Authentication-Results الواردة: نسجّلها معلومةً فقط؛ لا تُعتمد دليلاً إلا عند تفعيل accept_upstream_auth مع تطابق authserv-id وكونها الأعلى */
export function parseAuthResults(headers, wantedServId) {
  const first = headers.find((h) => h.name === "authentication-results"); if (!first) return { present: false };
  const v = first.value, servId = v.split(";")[0].trim().toLowerCase(), res = {}; for (const m of v.matchAll(/\b(spf|dkim|dmarc)=(\w+)/gi)) res[m[1].toLowerCase()] ??= m[2].toLowerCase();
  const d = /dkim=pass[^;]*header\.d=([\w.-]+)/i.exec(v); return { present: true, servId, trusted_authserv: !!wantedServId && servId === String(wantedServId).toLowerCase(), ...res, dkim_domain: d?.[1]?.toLowerCase() ?? null };
}
