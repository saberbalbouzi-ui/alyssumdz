/* محلّل MIME مقاوم لاختلاف التنسيق: ترويسات (مع الطيّ)، multipart متداخل، quoted-printable/base64، ترميزات utf-8/latin1/windows-1256، RFC2047. */
import { dec } from "../lib/util.js";

const latin1 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return s; };
export function decodeCharset(u8, cs = "utf-8") {
  cs = String(cs || "utf-8").toLowerCase().replace(/^"|"$/g, "");
  try { return new TextDecoder(cs === "latin1" ? "iso-8859-1" : cs, { fatal: false }).decode(u8); } catch { return new TextDecoder().decode(u8); }
}
const splitHeadBody = (u8) => {
  for (let i = 0; i < u8.length - 1; i++) {
    if (u8[i] === 10 && u8[i + 1] === 10) return [u8.subarray(0, i), u8.subarray(i + 2)];
    if (u8[i] === 13 && u8[i + 1] === 10 && u8[i + 2] === 13 && u8[i + 3] === 10) return [u8.subarray(0, i), u8.subarray(i + 4)];
  }
  return [u8, new Uint8Array(0)];
};
/** ترويسات بالترتيب الأصلي، مع فك الطيّ. المفاتيح بحروف صغيرة؛ القيمة الخام (قبل RFC2047) محفوظة لأن DKIM يوقّع الخام. */
export function parseHeaders(headU8) {
  const text = latin1(headU8), lines = text.split(/\r?\n/), out = []; let cur = null;
  for (const ln of lines) { if (/^[ \t]/.test(ln) && cur) { cur.raw += "\r\n" + ln; cur.value += " " + ln.trim(); } else { const i = ln.indexOf(":"); if (i > 0 && /^[!-9;-~]+$/.test(ln.slice(0, i))) { cur = { name: ln.slice(0, i).toLowerCase(), rawName: ln.slice(0, i), raw: ln, value: ln.slice(i + 1).trim() }; out.push(cur); } } }
  return out;
}
export const hget = (hs, name) => hs.find((h) => h.name === name)?.value ?? "";
export const hall = (hs, name) => hs.filter((h) => h.name === name);
/** RFC 2047: =?utf-8?B?...?= / =?utf-8?Q?...?= */
export function decodeWords(v) {
  return String(v ?? "").replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=(\s+(?==\?))?/g, (_, cs, enc, txt) => {
    try { const bytes = enc.toLowerCase() === "b" ? Uint8Array.from(atob(txt), (c) => c.charCodeAt(0)) : qpBytes(txt.replace(/_/g, " ")); return decodeCharset(bytes, cs); } catch { return txt; }
  });
}
function qpBytes(s) {
  const out = []; const t = s.replace(/=\r?\n/g, "");
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === "=" && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) { out.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; } else out.push(t.charCodeAt(i) & 0xff); }
  return Uint8Array.from(out);
}
const param = (v, name) => { const m = new RegExp(`${name}\\*?=\\s*("([^"]*)"|[^;\\s]+)`, "i").exec(v); return m ? (m[2] ?? m[1]) : ""; };
function decodeBody(bodyU8, cte) {
  cte = String(cte || "7bit").toLowerCase().trim();
  if (cte === "base64") { try { const s = latin1(bodyU8).replace(/[^A-Za-z0-9+/=]/g, ""); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(0); } }
  if (cte === "quoted-printable") return qpBytes(latin1(bodyU8));
  return bodyU8;
}
/** يحلّل الرسالة إلى { headers, parts:[{type, text|bytes}], text, html } بعمق وحجم محدودين */
export function parseMime(u8, depth = 0, budget = { parts: 0 }) {
  const [h, b] = splitHeadBody(u8), headers = parseHeaders(h), ctype = hget(headers, "content-type") || "text/plain; charset=us-ascii", type = ctype.split(";")[0].trim().toLowerCase();
  const res = { headers, parts: [] };
  if (++budget.parts > 60 || depth > 6) return res;
  if (type.startsWith("multipart/")) {
    const boundary = param(ctype, "boundary"); if (!boundary) return res;
    const body = latin1(b), delim = "--" + boundary, chunks = body.split(delim).slice(1);
    for (const ch of chunks) { if (ch.startsWith("--")) break; const bytes = Uint8Array.from(ch.replace(/^\r?\n/, ""), (c) => c.charCodeAt(0)); const sub = parseMime(bytes, depth + 1, budget); res.parts.push(...sub.parts); }
  } else {
    const data = decodeBody(b, hget(headers, "content-transfer-encoding")), disp = hget(headers, "content-disposition");
    if (type.startsWith("text/") && !/^attachment/i.test(disp)) res.parts.push({ type, text: decodeCharset(data, param(ctype, "charset") || "utf-8") });
    else res.parts.push({ type, bytes: data.length <= 5_000_000 ? data : null, filename: decodeWords(param(disp, "filename") || param(ctype, "name")) });
  }
  if (depth === 0) { res.text = res.parts.filter((p) => p.type === "text/plain").map((p) => p.text).join("\n"); res.html = res.parts.filter((p) => p.type === "text/html").map((p) => p.text).join("\n"); }
  return res;
}
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ecirc: "ê", ccedil: "ç", ocirc: "ô", ucirc: "û", icirc: "î", acirc: "â", euro: "€" };
/** HTML ← نص مع الحفاظ على بنية الجداول/الأسطر (خلية ← فاصل، صف ← سطر) */
export function htmlToText(html) {
  return String(html ?? "").replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h[1-6]|table)>/gi, "\n").replace(/<\/(td|th)>/gi, " | ").replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => { if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return " "; } } return ENT[e.toLowerCase()] ?? " "; })
    .replace(/[ \t\f\v\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** نص موحّد للاستخراج: text/plain إن وُجد وإلا HTML المحوّل (ودمج الاثنين عند وجودهما ليتسع الاستخراج) */
export const bodyText = (m) => [m.text, htmlToText(m.html)].filter(Boolean).join("\n");
