/* وسيط رؤية Verify (supabase/functions/verify-vision/core.js): التوقيع، الختم الزمني، الإعادة، قوائم السماح، الحجم، التمرير الأمين لـusageMetadata،
   503 عند غياب المفتاح/السرّ، وعدم تسريب أي سرّ في رد أو سجل. Gemini وهمي بالكامل؛ لا اتصال بـGoogle ولا نشر. */
import { Tally } from "./_harness.mjs";
import { makeHandler, signRequest, cleanParts, cleanGenConfig, parseModels, MAX_BODY, DEFAULT_MODELS } from "../../supabase/functions/verify-vision/core.js";
const { ok, done } = Tally();
const SECRET = "vv-secret-0123456789abcdef0123456789ab", KEY = "AIza-FAKE-CENTRAL-KEY-do-not-leak", enc = new TextEncoder();
const IMG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64");
const USAGE = { promptTokenCount: 3000, candidatesTokenCount: 300, totalTokenCount: 3300 };
const gem = (text = '{"ok":1}', usage = USAGE) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }], ...(usage ? { usageMetadata: usage } : {}), modelVersion: "gemini-2.5-flash" });

function mk(over = {}) {
  const S = { clock: 1_800_000_000, calls: [], logs: [], gemini: () => ({ status: 200, text: JSON.stringify(gem()) }) };
  const deps = { apiKey: KEY, secret: SECRET, models: DEFAULT_MODELS, now: () => S.clock, log: (e) => S.logs.push(e),
    callGemini: async (model, payload) => { S.calls.push({ model, payload }); return S.gemini(model, payload); }, ...over };
  S.h = makeHandler(deps);
  S.req = async (obj, { ts = S.clock, secret = SECRET, headers = {}, raw = null, method = "POST" } = {}) => {
    const body = raw ?? enc.encode(typeof obj === "string" ? obj : JSON.stringify(obj)), sig = await signRequest(secret, ts, body);
    return S.h({ method, headers: { "x-verify-ts": String(ts), "x-verify-sig": sig, ...headers }, body });
  };
  return S;
}
const good = (extra = {}) => ({ model: "gemini-2.5-flash", systemInstruction: { parts: [{ text: "sys" }] }, contents: [{ role: "user", parts: [{ inline_data: { mime_type: "image/jpeg", data: IMG } }, { text: "read it" }] }], generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 700, thinkingConfig: { thinkingBudget: 0 } }, ...extra });

/* 1) المسار السعيد: تمرير أمين لاستجابة Gemini بما فيها usageMetadata */
{ const S = mk(), r = await S.req(good());
  ok("200 على طلب موقَّع صحيح", r.status === 200, r);
  ok("usageMetadata تمرّ كما هي بلا تعديل", JSON.stringify(r.json.usageMetadata) === JSON.stringify(USAGE), r.json.usageMetadata);
  ok("candidates كما هي + model_used", JSON.stringify(r.json.candidates) === JSON.stringify(gem().candidates) && r.json.model_used === "gemini-2.5-flash");
  ok("استدعاء Gemini واحد بالنموذج المعتمد", S.calls.length === 1 && S.calls[0].model === "gemini-2.5-flash");
  const p = S.calls[0].payload;
  ok("الحمولة المُمرَّرة: contents + generationConfig + systemInstruction فقط", JSON.stringify(Object.keys(p).sort()) === '["contents","generationConfig","systemInstruction"]', Object.keys(p));
  ok("thinkingConfig يمرّ لنموذج 2.5", p.generationConfig.thinkingConfig.thinkingBudget === 0);
  const ev = S.logs.at(-1); ok("السجل: حقول خشنة فقط (رموز فعلية، عدد صور، نموذج)", ev.ev === "ok" && ev.in_tokens === 3000 && ev.out_tokens === 300 && ev.imgs === 1 && ev.model === "gemini-2.5-flash", ev);
}
{ const S = mk({ models: ["gemini-2.5-flash"] }); S.gemini = () => ({ status: 200, text: JSON.stringify({ ...gem(), model_used: "spoof" }) }); const r = await S.req(good()); ok("model_used من الدالة لا من Google", r.json.model_used === "gemini-2.5-flash"); }
{ const S = mk(); S.gemini = () => ({ status: 200, text: JSON.stringify(gem("x", { promptTokenCount: 4100, candidatesTokenCount: 250, thoughtsTokenCount: 50 })) }); const r = await S.req({ contents: good().contents });
  ok("النموذج الافتراضي عند غيابه من الجسم + thoughtsTokenCount يمرّ", r.status === 200 && S.calls[0].model === "gemini-2.5-flash" && r.json.usageMetadata.thoughtsTokenCount === 50); }
{ const S = mk(); S.gemini = () => ({ status: 200, text: JSON.stringify(gem("x", null)) }); const r = await S.req(good()); ok("غياب usageMetadata من Google لا يُخترع", r.status === 200 && r.json.usageMetadata === undefined && S.logs.at(-1).in_tokens === null); }

/* 2) التوقيع */
{ const S = mk(); const body = enc.encode(JSON.stringify(good()));
  let r = await S.h({ method: "POST", headers: {}, body }); ok("بلا ترويسات = 401", r.status === 401 && r.json.error === "unauthorized");
  r = await S.h({ method: "POST", headers: { "x-verify-ts": String(S.clock) }, body }); ok("بلا توقيع = 401", r.status === 401);
  r = await S.h({ method: "POST", headers: { "x-verify-ts": String(S.clock), "x-verify-sig": "0".repeat(64) }, body }); ok("توقيع خاطئ = 401", r.status === 401);
  r = await S.req(good(), { secret: "another-secret-0123456789abcdef012345" }); ok("سرّ آخر = 401", r.status === 401);
  const sig = await signRequest(SECRET, S.clock, body); r = await S.h({ method: "POST", headers: { "x-verify-ts": String(S.clock), "x-verify-sig": sig }, body: enc.encode(JSON.stringify(good({ model: "gemini-2.5-flash", extra: 1 }))) }); ok("جسم معدَّل بعد التوقيع = 401", r.status === 401);
  r = await S.h({ method: "POST", headers: { "x-verify-ts": String(S.clock + 1), "x-verify-sig": sig }, body }); ok("ختم معدَّل بعد التوقيع = 401", r.status === 401);
  r = await S.h({ method: "POST", headers: { "x-verify-ts": "abc", "x-verify-sig": sig }, body }); ok("ختم غير رقمي = 401", r.status === 401);
  ok("لا استدعاء لـGemini مع أي رفض توثيق", S.calls.length === 0);
  r = await S.h({ method: "POST", headers: { "x-verify-ts": String(S.clock), "x-verify-sig": sig.toUpperCase() }, body }); ok("hex بأحرف كبيرة مقبول (نفس القيمة)", r.status === 200);
  ok("الصيغة المعتمدة: HMAC-SHA256(secret, ts + '.' + sha256hex(body)) كما في الوثائق", sig === await (async () => { const { createHmac, createHash } = await import("node:crypto"); return createHmac("sha256", SECRET).update(S.clock + "." + createHash("sha256").update(body).digest("hex")).digest("hex"); })());
}

/* 3) الختم الزمني ±120 ث */
{ const S = mk();
  for (const [name, d, want] of [["+0", 0, 200], ["-119", -119, 200], ["+119", 119, 200], ["-121 قديم", -121, 401], ["+121 مستقبلي", 121, 401], ["-3600", -3600, 401]]) {
    const body = { ...good(), n: d }; const r = await S.req(body, { ts: S.clock + d }); ok(`ختم ${name} → ${want}`, r.status === want, r);
    if (want === 401) ok(`ختم ${name}: السبب stale`, r.json.error === "stale"); }
  const S2 = mk(); const r = await S2.req(good(), { ts: S2.clock - 500, secret: "x".repeat(40) }); ok("ختم قديم + توقيع خاطئ = unauthorized لا stale (لا تسريب)", r.json.error === "unauthorized");
}

/* 4) الإعادة (replay) */
{ const S = mk(), body = enc.encode(JSON.stringify(good())), sig = await signRequest(SECRET, S.clock, body), hd = { "x-verify-ts": String(S.clock), "x-verify-sig": sig };
  const a = await S.h({ method: "POST", headers: hd, body }), b = await S.h({ method: "POST", headers: hd, body });
  ok("الأول 200 والثاني (نفس التوقيع) 409 replay", a.status === 200 && b.status === 409 && b.json.error === "replay", { a: a.status, b: b.status });
  ok("الإعادة لا تستدعي Gemini ثانية", S.calls.length === 1);
  S.clock += 130; const c = await S.h({ method: "POST", headers: hd, body }); ok("بعد النافذة: stale لا replay (التوقيع القديم لا يُقبل أبداً)", c.status === 401 && c.json.error === "stale");
  const d = await S.req(good()); ok("طلب جديد بختم جديد مقبول", d.status === 200);
  // ذاكرة محدودة: لا تنمو بلا حدّ مع طلبات مرفوضة
  const S3 = mk(); for (let i = 0; i < 300; i++) await S3.h({ method: "POST", headers: { "x-verify-ts": String(S3.clock), "x-verify-sig": "f".repeat(63) + (i % 10) }, body }); ok("طلبات غير موثَّقة لا تُسجَّل في ذاكرة الإعادة (لا تملأها)", (await S3.req(good())).status === 200);
}

/* 5) الحجم والطريقة */
{ const S = mk(); const big = new Uint8Array(MAX_BODY + 1).fill(97); let r = await S.req(null, { raw: big }); ok("جسم > 6MB = 413", r.status === 413 && r.json.error === "too_large");
  ok("لا يُحسب توقيع ولا يُستدعى Gemini لجسم ضخم", S.calls.length === 0);
  r = await S.req(null, { raw: new Uint8Array(MAX_BODY).fill(32) }); ok("جسم بحجم الحدّ بالضبط لا يُرفض بالحجم (يُرفض كـJSON تالف)", r.status === 400 && r.json.error === "bad_json", r);
  r = await S.req(good(), { method: "GET" }); ok("GET = 405", r.status === 405);
  r = await S.req("not json"); ok("JSON تالف = 400", r.status === 400 && r.json.error === "bad_json");
  r = await S.req([1, 2]); ok("مصفوفة بدل كائن = 400", r.status === 400);
}

/* 6) قوائم السماح: النماذج */
{ const S = mk(); let r = await S.req(good({ model: "gemini-3.8-flash" })); ok("نموذج خارج القائمة = 400 model_not_allowed", r.status === 400 && r.json.error === "model_not_allowed");
  r = await S.req(good({ model: "gemini-2.5-flash/../../evil" })); ok("اجتياز مسار في النموذج مرفوض", r.status === 400);
  r = await S.req(good({ model: ["gemini-2.5-flash"] })); ok("نموذج غير نصي مرفوض", r.status === 400);
  ok("لا استدعاء لأي نموذج مرفوض", S.calls.length === 0);
  const S2 = mk({ models: parseModels("gemini-2.5-flash, gemini-3.8-flash ,bad name,../x") }); ok("VERIFY_VISION_MODELS يُحلَّل ويُهمل الشاذ", JSON.stringify(parseModels("gemini-2.5-flash, gemini-3.8-flash ,bad name,../x")) === '["gemini-2.5-flash","gemini-3.8-flash"]');
  r = await S2.req(good({ model: "gemini-3.8-flash" })); ok("نموذج مضاف عبر VERIFY_VISION_MODELS يُقبل", r.status === 200 && S2.calls[0].model === "gemini-3.8-flash");
  r = await S2.req(good({ model: "gemini-3.8-flash", generationConfig: { thinkingConfig: { thinkingBudget: 0 } }, n: 1 })); ok("thinkingConfig يُسقَط لنموذج ليس 2.5 (يرفضه Google)", r.status === 200 && S2.calls[1].payload.generationConfig.thinkingConfig === undefined);
  ok("الافتراضي عند قائمة فارغة", JSON.stringify(parseModels("")) === '["gemini-2.5-flash"]' && JSON.stringify(parseModels(undefined)) === '["gemini-2.5-flash"]');
}

/* 7) قوائم السماح: الأجزاء */
{ const S = mk(); const c = (parts, over = {}) => good({ contents: [{ role: "user", parts }], ...over }); const rej = async (name, body) => { const r = await S.req({ ...body, nonce: name }); ok(`مرفوض: ${name}`, r.status === 400 && r.json.error === "bad_contents", r); };
  await rej("file_data (رابط)", c([{ file_data: { mime_type: "image/jpeg", file_uri: "https://evil.example/x.jpg" } }]));
  await rej("fileData", c([{ fileData: { mimeType: "image/jpeg", fileUri: "gs://b/x" } }]));
  await rej("صورة بنوع pdf", c([{ inline_data: { mime_type: "application/pdf", data: IMG } }]));
  await rej("صورة svg", c([{ inline_data: { mime_type: "image/svg+xml", data: IMG } }]));
  await rej("فيديو", c([{ inline_data: { mime_type: "video/mp4", data: IMG } }]));
  await rej("data ليست base64", c([{ inline_data: { mime_type: "image/png", data: "http://evil/x?y=<script>" } }]));
  await rej("data فارغة", c([{ inline_data: { mime_type: "image/png", data: "" } }]));
  await rej("7 صور", c(Array.from({ length: 7 }, () => ({ inline_data: { mime_type: "image/png", data: IMG } }))));
  await rej("نص > 60k", c([{ text: "x".repeat(60_001) }]));
  await rej("جزء بحقلين (text + inline_data)", c([{ text: "a", inline_data: { mime_type: "image/png", data: IMG } }]));
  await rej("functionCall", c([{ functionCall: { name: "x", args: {} } }]));
  await rej("executableCode", c([{ executableCode: { code: "x" } }]));
  await rej("حقل زائد داخل inline_data", c([{ inline_data: { mime_type: "image/png", data: IMG, display_name: "x" } }]));
  await rej("دور model", { contents: [{ role: "model", parts: [{ text: "x" }] }] });
  await rej("حقل زائد في المحتوى", { contents: [{ role: "user", parts: [{ text: "x" }], cachedContent: "c" }] });
  await rej("contents فارغة", { contents: [] }); await rej("contents غائبة", {}); await rej("parts فارغة", c([]));
  await rej("أكثر من 12 جزءاً", c(Array.from({ length: 13 }, () => ({ text: "x" }))));
  ok("لا استدعاء لـGemini مع أي رفض", S.calls.length === 0);
  ok("6 صور + نص مقبولة", cleanParts([...Array.from({ length: 6 }, () => ({ inline_data: { mime_type: "image/PNG", data: IMG } })), { text: "x" }]) !== null);
  ok("inlineData/mimeType (camelCase) تُطبَّع إلى inline_data/mime_type", JSON.stringify(cleanParts([{ inlineData: { mimeType: "image/jpg", data: IMG } }])) === JSON.stringify([{ inline_data: { mime_type: "image/jpeg", data: IMG } }]));
  ok("نص 60k بالضبط مقبول", cleanParts([{ text: "x".repeat(60_000) }]) !== null);
}

/* 8) قوائم السماح: systemInstruction وgenerationConfig، وما لا يُمرَّر */
{ const S = mk(); let r;
  r = await S.req(good({ systemInstruction: { parts: [{ inline_data: { mime_type: "image/png", data: IMG } }] } })); ok("systemInstruction بصورة مرفوضة", r.status === 400 && r.json.error === "bad_system");
  r = await S.req(good({ systemInstruction: "string" })); ok("systemInstruction نصية خام مرفوضة", r.status === 400);
  r = await S.req(good({ systemInstruction: { parts: [{ text: "x".repeat(8001) }] } })); ok("systemInstruction > 8k مرفوضة", r.status === 400);
  for (const [n, g] of [["temperature=5", { temperature: 5 }], ["maxOutputTokens=1e6", { maxOutputTokens: 1e6 }], ["maxOutputTokens عشري", { maxOutputTokens: 1.5 }], ["responseMimeType شاذ", { responseMimeType: "text/x-evil" }], ["topP=2", { topP: 2 }], ["thinkingBudget سالب", { thinkingConfig: { thinkingBudget: -1 } }], ["thinkingConfig بحقل زائد", { thinkingConfig: { thinkingBudget: 0, includeThoughts: true } }], ["responseSchema نص", { responseSchema: "x" }], ["generationConfig مصفوفة", [1]]]) {
    r = await S.req({ ...good({ generationConfig: g }), n }); ok(`generationConfig مرفوضة: ${n}`, r.status === 400 && r.json.error === "bad_config", r); }
  ok("لا استدعاء Gemini للمرفوضات", S.calls.length === 0);
  r = await S.req(good({ generationConfig: { temperature: 0.2, topP: 0.9, responseSchema: { type: "OBJECT", properties: { a: { type: "STRING" } } }, responseModalities: ["IMAGE"], imageConfig: { x: 1 }, candidateCount: 8, stopSequences: ["x"], seed: 1 } }));
  ok("مفاتيح غير مسموحة تُسقَط ولا تُمرَّر (responseModalities, imageConfig, candidateCount…)", r.status === 200 && JSON.stringify(Object.keys(S.calls[0].payload.generationConfig).sort()) === '["responseSchema","temperature","topP"]', Object.keys(S.calls[0]?.payload.generationConfig ?? {}));
  r = await S.req(good({ tools: [{ googleSearch: {} }], safetySettings: [{ category: "X", threshold: "BLOCK_NONE" }], cachedContent: "cachedContents/x", toolConfig: {}, token: "t", key: "k", url: "https://evil" }));
  const p = S.calls[1].payload; ok("tools وsafetySettings وcachedContent وأي مفتاح علوي آخر لا يُمرَّر أبداً", r.status === 200 && JSON.stringify(Object.keys(p).sort()) === '["contents","generationConfig","systemInstruction"]', Object.keys(p));
  ok("cleanGenConfig: غياب القيمة = {}", JSON.stringify(cleanGenConfig(undefined, "gemini-2.5-flash")) === "{}");
}

/* 9) فشل Google: 502 بلا تسريب النص الخام */
{ const LEAK = "API key AIzaSy-LEAK-123 invalid; quota exceeded for project 99887766";
  for (const [name, impl] of [["429", () => ({ status: 429, text: LEAK })], ["500", () => ({ status: 500, text: LEAK })], ["401", () => ({ status: 401, text: LEAK })], ["اتصال يرمي", () => { throw new Error(LEAK); }], ["200 غير JSON", () => ({ status: 200, text: LEAK })], ["200 مصفوفة", () => ({ status: 200, text: "[1]" })]]) {
    const S = mk(); S.gemini = impl; const r = await S.req(good()), s = JSON.stringify(r) + JSON.stringify(S.logs);
    ok(`فشل Google (${name}) → 502 upstream_failed`, r.status === 502 && r.json.error === "upstream_failed", r);
    ok(`(${name}) لا نص خام ولا مفتاح في الرد أو السجل`, !s.includes("LEAK") && !s.includes("quota") && !s.includes(KEY), s);
    ok(`(${name}) usageMetadata لا تُخترع في رد فاشل`, r.json.usageMetadata === undefined && r.json.candidates === undefined); }
  const S = mk(); S.gemini = () => ({ status: 429, text: "" }); const r = await S.req(good()); ok("حالة Google الرقمية فقط تُمرَّر للمعلومة", r.json.upstream_status === 429);
}

/* 10) غياب المفتاح أو السرّ = 503 not_configured (وهذا ما سيحدث في البيئة الحالية: لا مفتاح في البيئة) */
{ for (const [name, o] of [["بلا مفتاح", { apiKey: "" }], ["مفتاح undefined", { apiKey: undefined }], ["بلا سرّ", { secret: "" }], ["سرّ قصير", { secret: "short" }], ["كلاهما", { apiKey: "", secret: "" }]]) {
    const S = mk(o); const r = await S.h({ method: "POST", headers: {}, body: enc.encode("{}") }); ok(`${name} → 503 not_configured قبل أي معالجة`, r.status === 503 && r.json.error === "not_configured", r);
    ok(`${name}: لا استدعاء Gemini`, S.calls.length === 0); }
  const S = mk({ apiKey: "" }); const r = await S.req(good()); ok("حتى طلب موقَّع صحيح لا ينجح بلا مفتاح (لا ادعاء نجاح)", r.status === 503 && S.calls.length === 0); }

/* 11) حدّ المعدّل لكل مثيل */
{ const S = mk({ rateMax: 20 }); let n200 = 0, first429 = -1;
  for (let i = 0; i < 25; i++) { const r = await S.req({ ...good(), i }); if (r.status === 200) n200++; if (r.status === 429 && first429 < 0) first429 = i; }
  ok("20 طلباً في الدقيقة تمرّ ثم 429", n200 === 20 && first429 === 20, { n200, first429 });
  const S2 = mk({ rateMax: 1 }); let c = 0; for (let i = 0; i < 25; i++) if ((await S2.req({ ...good(), i })).status === 200) c++; ok("لا يُسمح بحدّ أقل من 20/دقيقة", c === 20, c);
  const S3 = mk(); c = 0; for (let i = 0; i < 40; i++) if ((await S3.req({ ...good(), i })).status === 200) c++; ok("الافتراضي 30/دقيقة (≥ 20)", c === 30, c);
  ok("الرفض بالمعدّل لا يستدعي Gemini", S.calls.length === 20 && S.logs.some((e) => e.reason === "rate_limited"));
}

/* 12) لا تسريب لأي سرّ أو صورة أو توقيع في أي رد أو سجل (كل المسارات) */
{ const S = mk(), body = enc.encode(JSON.stringify(good())), sig = await signRequest(SECRET, S.clock, body), out = [];
  out.push(await S.req(good())); out.push(await S.h({ method: "POST", headers: { "x-verify-ts": String(S.clock), "x-verify-sig": sig }, body })); out.push(await S.req(good({ model: "x" }))); out.push(await S.req(good(), { secret: "q".repeat(40) })); out.push(await S.req(good(), { ts: S.clock - 999 }));
  S.gemini = () => ({ status: 500, text: "x" }); out.push(await S.req({ ...good(), z: 1 }));
  const all = JSON.stringify(out) + JSON.stringify(S.logs);
  ok("لا مفتاح مركزي ولا سرّ الدالة ولا توقيع ولا بايتات صورة في أي رد أو سجل", !all.includes(KEY) && !all.includes(SECRET) && !all.includes(sig) && !all.includes(IMG) && !/x-verify|x-goog/i.test(all), all.slice(0, 300));
  ok("كل حدث سجل يحمل fn وحالة وبلا حقول حرة", S.logs.every((e) => e.fn === "verify-vision" && Number.isInteger(e.status) && Object.keys(e).every((k) => ["fn", "status", "ev", "reason", "model", "imgs", "in_tokens", "out_tokens", "ms", "ok", "upstream_status"].includes(k))), S.logs);
  ok("ردود الأخطاء رموز ثابتة فقط", out.every((r) => r.status === 200 || (Object.keys(r.json).every((k) => ["error", "upstream_status"].includes(k)))));
}

/* 13) فصل المحاسبة: النواة لا تعرف رصيداً ولا تستدعي أي شيء غير Gemini */
{ const S = mk(); await S.req(good()); ok("النواة لا تقبل تبعية خصم/رصيد أصلاً: تستدعي Gemini فقط", S.calls.length === 1);
  const src = (await import("node:fs")).readFileSync(new URL("../../supabase/functions/verify-vision/core.js", import.meta.url), "utf8") + (await import("node:fs")).readFileSync(new URL("../../supabase/functions/verify-vision/index.ts", import.meta.url), "utf8");
  ok("لا إشارة إلى saas_ai_charge/saas_sites/scout_credits/service_role في الدالة", !/saas_ai_charge|saas_sites|scout_credits|SERVICE_ROLE|rest\/v1/i.test(src.replace(/\/\/.*$/gm, "")));
  ok("المفتاح المركزي بالأسماء نفسها في ai/ai-video: GEMINI_API_KEY و«Gemini API Key» و GEMINI_KEY", /GEMINI_API_KEY/.test(src) && /Gemini API Key/.test(src) && /GEMINI_KEY/.test(src));
  ok("لا مفتاح Google حرفي (AIza…) في الشيفرة", !/AIza[0-9A-Za-z_-]{20,}/.test(src));
}
done();
