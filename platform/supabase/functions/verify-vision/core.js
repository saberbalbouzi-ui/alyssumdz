// وسيط رؤية SABYOR Verify (نواة نقية: تعمل في Deno وNode بلا اعتماد على بيئة بعينها).
// الغرض: يحمل مفتاح Gemini المركزي (نفس سرّ دالتي ai وai-video؛ لا مفتاح جديد) ويستدعي Gemini نيابةً عن Worker محرك Verify فقط.
// الفصل المحاسبي: لا يخصم من أي رصيد في Supabase (لا saas_sites ولا scout_credits)؛ محاسبة Verify تبقى في vf_ai_usage/vf_charges داخل المحرك.
// التوثيق: X-Verify-Ts (ثوانٍ) + X-Verify-Sig = hex(HMAC-SHA256(secret, ts + "." + sha256hex(body))) بسرّ مشترك مع Worker.
// لا تُسجَّل صور ولا مفتاح ولا توقيعات ولا نص أخطاء Google الخام.

export const MAX_BODY = 6 * 1024 * 1024;          // 6MB
export const SKEW_S = 120;                         // ±120 ثانية
export const DEFAULT_MODELS = ["gemini-2.5-flash"];
export const MAX_IMAGES = 6, MAX_TEXT = 60_000, MAX_SYSTEM = 8_000, MAX_PARTS = 12, MAX_CONTENTS = 2;
const RATE_FLOOR = 20;                             // لا يُسمح بحدّ أدنى من 20 طلباً/دقيقة للمثيل

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256Hex = async (u8) => hex(await crypto.subtle.digest("SHA-256", u8));
async function hmacHex(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
/** مقارنة بزمن ثابت (الأطوال متساوية مسبقاً: hex لـ256 بت). */
function safeEq(a, b) { a = String(a); b = String(b); let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }

/** يحسب توقيع الطلب (يستعمله Worker المحرك والاختبارات؛ الصيغة نفسها). */
export async function signRequest(secret, ts, bodyU8) { return hmacHex(secret, String(ts) + "." + (await sha256Hex(bodyU8))); }

const B64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
const MIMES = /^image\/(png|jpe?g|webp)$/i;
const bad = (error, message) => ({ ok: false, error, message });

/** قائمة سماح لأجزاء المحتوى: نص، أو صورة inline_data (png/jpeg/webp) فقط. لا file_data ولا روابط ولا حقول إضافية. */
export function cleanParts(parts) {
  if (!Array.isArray(parts) || !parts.length || parts.length > MAX_PARTS) return null;
  const out = []; let imgs = 0;
  for (const p of parts) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return null;
    const keys = Object.keys(p);
    if (keys.length !== 1) return null;                                  // جزء واحد = حقل واحد فقط
    if (keys[0] === "text") { if (typeof p.text !== "string" || p.text.length > MAX_TEXT) return null; out.push({ text: p.text }); continue; }
    if (keys[0] !== "inline_data" && keys[0] !== "inlineData") return null;   // file_data / fileData / functionCall … مرفوضة
    const d = p[keys[0]];
    if (!d || typeof d !== "object") return null;
    const mt = d.mime_type ?? d.mimeType, extra = Object.keys(d).filter((k) => !["mime_type", "mimeType", "data"].includes(k));
    if (extra.length || typeof d.data !== "string" || !d.data.length || !B64.test(d.data) || typeof mt !== "string" || !MIMES.test(mt)) return null;
    if (++imgs > MAX_IMAGES) return null;
    out.push({ inline_data: { mime_type: mt.toLowerCase().replace("image/jpg", "image/jpeg"), data: d.data } });
  }
  return out;
}
function cleanContents(contents) {
  if (!Array.isArray(contents) || !contents.length || contents.length > MAX_CONTENTS) return null;
  const out = []; let total = 0;
  for (const c of contents) {
    if (!c || typeof c !== "object" || Array.isArray(c)) return null;
    if (Object.keys(c).some((k) => k !== "role" && k !== "parts")) return null;
    if (c.role !== undefined && c.role !== "user") return null;           // لا model/function: طلب مستخدم واحد
    const parts = cleanParts(c.parts); if (!parts) return null;
    total += parts.length; if (total > MAX_PARTS) return null;
    out.push({ role: "user", parts });
  }
  return out;
}
function cleanSystem(si) {
  if (si === undefined) return undefined;
  if (!si || typeof si !== "object" || Array.isArray(si) || Object.keys(si).some((k) => k !== "parts") || !Array.isArray(si.parts) || si.parts.length !== 1) return null;
  const p = si.parts[0]; if (!p || typeof p !== "object" || Object.keys(p).length !== 1 || typeof p.text !== "string" || !p.text.length || p.text.length > MAX_SYSTEM) return null;
  return { parts: [{ text: p.text }] };
}
const depthOk = (v, d = 0) => (d > 8 ? false : Array.isArray(v) ? v.every((x) => depthOk(x, d + 1)) : v && typeof v === "object" ? Object.values(v).every((x) => depthOk(x, d + 1)) : true);
/** مفاتيح generationConfig المسموحة وحدودها؛ مفتاح غير مسموح يُسقَط، وقيمة غير صالحة لمفتاح مسموح ترفض الطلب. */
export function cleanGenConfig(g, model) {
  if (g === undefined) return {};
  if (!g || typeof g !== "object" || Array.isArray(g)) return null;
  const o = {};
  if (g.temperature !== undefined) { if (typeof g.temperature !== "number" || !(g.temperature >= 0 && g.temperature <= 2)) return null; o.temperature = g.temperature; }
  if (g.topP !== undefined) { if (typeof g.topP !== "number" || !(g.topP >= 0 && g.topP <= 1)) return null; o.topP = g.topP; }
  if (g.maxOutputTokens !== undefined) { if (!Number.isInteger(g.maxOutputTokens) || g.maxOutputTokens < 1 || g.maxOutputTokens > 8192) return null; o.maxOutputTokens = g.maxOutputTokens; }
  if (g.responseMimeType !== undefined) { if (g.responseMimeType !== "application/json" && g.responseMimeType !== "text/plain") return null; o.responseMimeType = g.responseMimeType; }
  if (g.thinkingConfig !== undefined) {
    const t = g.thinkingConfig, b = t && typeof t === "object" ? t.thinkingBudget : NaN;
    if (!Number.isInteger(b) || b < 0 || b > 8192 || Object.keys(t).some((k) => k !== "thinkingBudget")) return null;
    if (/gemini-2\.5/.test(model)) o.thinkingConfig = { thinkingBudget: b };      // نماذج 2.5 فقط (غيرها ترفضها)
  }
  if (g.responseSchema !== undefined) { if (!g.responseSchema || typeof g.responseSchema !== "object" || Array.isArray(g.responseSchema) || JSON.stringify(g.responseSchema).length > 20_000 || !depthOk(g.responseSchema)) return null; o.responseSchema = g.responseSchema; }
  return o;
}

/** قائمة النماذج المسموحة من VERIFY_VISION_MODELS (فواصل)؛ الافتراضي gemini-2.5-flash. معرّف غير صالح الشكل يُهمَل. */
export function parseModels(v) {
  const l = String(v ?? "").split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9][a-z0-9._-]{0,60}$/i.test(s) && !s.includes(".."));
  return l.length ? [...new Set(l)] : DEFAULT_MODELS.slice();
}

/**
 * deps: {
 *   apiKey, secret, models (مصفوفة)، callGemini(model, payload) -> {status, text}  (يضيف المفتاح والمهلة؛ الاستثناء = فشل)،
 *   now() -> ثوانٍ، log(evt)، rateMax (افتراضي 30، لا يقل عن 20)
 * }
 * الطلب: { method, headers (بأسماء صغيرة), body: Uint8Array }. الرد: { status, json }.
 */
export function makeHandler(deps) {
  const models = deps.models && deps.models.length ? deps.models : DEFAULT_MODELS, rateMax = Math.max(RATE_FLOOR, Math.floor(+deps.rateMax) || 30);
  const seen = new Map(), hits = [], SEEN_MAX = 2000;                    // ذاكرة محدودة للمثيل (الحد الدائم = نافذة الختم الزمني)
  const log = (evt) => { try { deps.log && deps.log({ fn: "verify-vision", ...evt }); } catch { /* السجل لا يكسر الطلب */ } };
  const done = (status, json, evt = {}) => { log({ status, ...evt }); return { status, json }; };
  const configured = () => typeof deps.apiKey === "string" && deps.apiKey.length > 0 && typeof deps.secret === "string" && deps.secret.length >= 32;

  return async function handle(req) {
    const t0 = Date.now();
    if (String(req.method).toUpperCase() !== "POST") return done(405, { error: "method" }, { ev: "reject", reason: "method" });
    if (!configured()) return done(503, { error: "not_configured" }, { ev: "reject", reason: "not_configured" });
    const body = req.body instanceof Uint8Array ? req.body : enc.encode(String(req.body ?? ""));
    if (body.length > MAX_BODY) return done(413, { error: "too_large" }, { ev: "reject", reason: "too_large" });
    const h = req.headers ?? {}, ts = String(h["x-verify-ts"] ?? ""), sig = String(h["x-verify-sig"] ?? "").toLowerCase();
    if (!/^\d{9,12}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) return done(401, { error: "unauthorized" }, { ev: "reject", reason: "no_auth" });
    const want = await signRequest(deps.secret, ts, body);
    if (!safeEq(want, sig)) return done(401, { error: "unauthorized" }, { ev: "reject", reason: "bad_sig" });
    const now = Math.floor(deps.now());
    if (Math.abs(now - Number(ts)) > SKEW_S) return done(401, { error: "stale" }, { ev: "reject", reason: "stale" });
    for (const [k, exp] of seen) if (exp <= now) seen.delete(k);          // تنظيف ما خرج من النافذة
    if (seen.has(sig)) return done(409, { error: "replay" }, { ev: "reject", reason: "replay" });
    const cut = Date.now() - 60_000; while (hits.length && hits[0] < cut) hits.shift();
    if (hits.length >= rateMax) return done(429, { error: "rate_limited" }, { ev: "reject", reason: "rate_limited" });
    hits.push(Date.now());
    if (seen.size >= SEEN_MAX) seen.delete(seen.keys().next().value);
    seen.set(sig, Number(ts) + SKEW_S + 1);                                // يُسجَّل بعد التوثيق فقط (لا يمكن لغير حامل السرّ ملؤها)

    let b; try { b = JSON.parse(new TextDecoder().decode(body)); } catch { return done(400, { error: "bad_json" }, { ev: "reject", reason: "bad_json" }); }
    if (!b || typeof b !== "object" || Array.isArray(b)) return done(400, { error: "bad_request" }, { ev: "reject", reason: "bad_request" });
    let model = models[0];
    if (b.model !== undefined) { if (typeof b.model !== "string" || !models.includes(b.model)) return done(400, { error: "model_not_allowed" }, { ev: "reject", reason: "model" }); model = b.model; }
    const contents = cleanContents(b.contents); if (!contents) return done(400, { error: "bad_contents" }, { ev: "reject", reason: "contents" });
    const si = cleanSystem(b.systemInstruction ?? b.system_instruction); if (si === null) return done(400, { error: "bad_system" }, { ev: "reject", reason: "system" });
    const gc = cleanGenConfig(b.generationConfig ?? b.generation_config, model); if (gc === null) return done(400, { error: "bad_config" }, { ev: "reject", reason: "config" });
    const imgs = contents.reduce((n, c) => n + c.parts.filter((p) => p.inline_data).length, 0);
    const payload = { contents, generationConfig: gc, ...(si ? { systemInstruction: si } : {}) };   // لا tools ولا safetySettings ولا cachedContent: لا يُمرَّر غير ما سبق

    let r;
    try { r = await deps.callGemini(model, payload); } catch { return done(502, { error: "upstream_failed", upstream_status: 504 }, { ev: "upstream", model, imgs, ok: false, upstream_status: 504, ms: Date.now() - t0 }); }
    if (!r || r.status !== 200) { const us = r && Number.isInteger(r.status) ? r.status : 502; return done(502, { error: "upstream_failed", upstream_status: us }, { ev: "upstream", model, imgs, ok: false, upstream_status: us, ms: Date.now() - t0 }); }
    let j; try { j = JSON.parse(r.text); } catch { j = null; }
    if (!j || typeof j !== "object" || Array.isArray(j)) return done(502, { error: "upstream_failed", upstream_status: 200 }, { ev: "upstream", model, imgs, ok: false, upstream_status: 200, ms: Date.now() - t0 });
    const um = j.usageMetadata || {};
    return done(200, { ...j, model_used: model }, { ev: "ok", model, imgs, in_tokens: Number.isFinite(um.promptTokenCount) ? um.promptTokenCount : null, out_tokens: Number.isFinite(um.candidatesTokenCount) ? um.candidatesTokenCount + (um.thoughtsTokenCount ?? 0) : null, ms: Date.now() - t0 });
  };
}
