/* محوّل المزوّد الموحّد: OpenAI-compatible (Groq) + gemini + سلسلة احتياط + 429/مهلة/أخطاء + بثّ. بلا شبكة (fetch وهمي). */
import { Tally } from "./_harness.mjs"; import { generate, generateStream, llmChain, llmConfig, toOpenAIMessages, LlmError } from "../src/laura/provider.js";
const { ok, done } = Tally(); const KEY = "gsk_TEST_SECRET_0123456789";
const J = (status, body, headers = {}) => ({ status, headers: new Map(Object.entries(headers)), text: async () => (typeof body === "string" ? body : JSON.stringify(body)), json: async () => body, body: null });
const SSE = (objs, split = 11) => { const b = new TextEncoder().encode(objs.map((o) => "data: " + (typeof o === "string" ? o : JSON.stringify(o)) + "\n\n").join("")); let i = 0; return { status: 200, headers: new Map(), text: async () => "", body: new ReadableStream({ pull(c) { if (i >= b.length) return c.close(); c.enqueue(b.slice(i, i + split)); i += split; } }) }; };
const cfg = (o = {}) => ({ LAURA_PROVIDER: "openai", LAURA_LLM_KEY: KEY, LAURA_MODEL: "openai/gpt-oss-120b", LAURA_TIMEOUT_MS: "2000", ...o });
const req = { system: "SYS", contents: [{ role: "user", parts: [{ text: "كم طلب؟" }] }], tools: [{ name: "orders_stats", description: "d", parameters: { type: "object", properties: {} } }] };

/* 1) الإعداد */
ok("الافتراضي gemini (توافق رجعي)", llmConfig({ LAURA_LLM_KEY: "k" }).provider === "gemini" && llmChain({ LAURA_LLM_KEY: "k" }).length === 1);
ok("openai: افتراضي Groq وgpt-oss-120b", llmConfig(cfg({ LAURA_MODEL: "" })).endpoint === "https://api.groq.com/openai/v1" && llmConfig(cfg({ LAURA_MODEL: "" })).model === "openai/gpt-oss-120b");
ok("سلسلة بنموذج احتياطي بالمفتاح نفسه ما لم يُحدَّد غيره", (() => { const c = llmChain(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" })); return c.length === 2 && c[1].model === "qwen/qwen3.8-27b" && c[1].key === KEY && c[1].provider === "openai"; })());
/* 2) ترجمة الرسائل: contents ← OpenAI مع مطابقة معرّفات النداءات */
{ const m = toOpenAIMessages("S", [{ role: "user", parts: [{ text: "q" }] }, { role: "model", parts: [{ text: "سأحلل" }, { functionCall: { name: "a", args: { x: 1 } } }, { functionCall: { name: "b", args: {} } }] }, { role: "user", parts: [{ functionResponse: { name: "a", response: { result: { n: 1 } } } }, { functionResponse: { name: "b", response: { error: "e" } } }] }]);
  ok("ترجمة: system+user+assistant(tool_calls)+tool×2 بمعرّفات متطابقة", m.length === 5 && m[0].role === "system" && m[2].tool_calls.length === 2 && m[2].content === "سأحلل" && m[3].tool_call_id === m[2].tool_calls[0].id && m[4].tool_call_id === m[2].tool_calls[1].id && JSON.parse(m[2].tool_calls[0].function.arguments).x === 1 && JSON.parse(m[3].content).result.n === 1, m); }
/* 3) طلب عادي */
{ let seen; const f = async (url, init) => { seen = { url, init, body: JSON.parse(init.body) }; return J(200, { choices: [{ message: { content: null, tool_calls: [{ function: { name: "orders_stats", arguments: "{}" } }] }, finish_reason: "tool_calls" }], usage: { prompt_tokens: 321, completion_tokens: 12 } }); };
  const r = await generate(cfg(), f, req);
  ok("openai: يستدعي chat/completions بترويسة Bearer وtools بصيغة function", seen.url === "https://api.groq.com/openai/v1/chat/completions" && seen.init.headers.Authorization === "Bearer " + KEY && seen.body.tools[0].type === "function" && seen.body.tool_choice === "auto" && seen.body.reasoning_effort === "low");
  ok("openai: نداء أداة + استهلاك رموز + meta", r.calls[0].name === "orders_stats" && r.usage.in === 321 && r.usage.out === 12 && r.meta.model === "openai/gpt-oss-120b" && r.meta.fellBack === false && typeof r.meta.ms === "number"); }
/* 4) بثّ: نص تدريجي + نداء أداة مجزّأ + تجاهل التفكير */
{ const ch = (d, extra = {}) => ({ choices: [{ delta: d }], ...extra }); const f = async () => SSE([ch({ reasoning: "أفكّر..." }), ch({ content: "لديك " }), ch({ content: "12 طلباً" }), ch({ tool_calls: [{ index: 0, id: "c1", function: { name: "orders_", arguments: '{"a"' } }] }), ch({ tool_calls: [{ index: 0, function: { name: "stats", arguments: ":1}" } }] }), { choices: [], usage: { prompt_tokens: 50, completion_tokens: 9 } }, "[DONE]"], 7);
  const got = []; const r = await generateStream(cfg(), f, { ...req, onText: (t) => got.push(t) });
  ok("بثّ openai: أجزاء النص تصل تدريجياً ولا يُبثّ التفكير", got.length === 2 && got.join("") === "لديك 12 طلباً" && !got.join("").includes("أفكّر"), got);
  ok("بثّ openai: تجميع اسم/وسائط الأداة المجزّأة + الاستهلاك", r.calls[0].name === "orders_stats" && r.calls[0].args.a === 1 && r.usage.in === 50 && r.text === "لديك 12 طلباً", r); }
/* 5) أخطاء وانتقال للاحتياطي */
const fc = (mods) => async (url, init) => { const m = JSON.parse(init.body).model, x = mods[m]; return typeof x === "function" ? x(init) : x; };
const OKR = (t) => J(200, { choices: [{ message: { content: t } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
{ const r = await generate(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" }), fc({ "openai/gpt-oss-120b": J(429, { error: "rl" }), "qwen/qwen3.8-27b": OKR("من الاحتياطي") }), req);
  ok("429 بلا retry-after ← الاحتياطي فوراً (fellBack)", r.text === "من الاحتياطي" && r.meta.fellBack === true && r.meta.model === "qwen/qwen3.8-27b" && r.meta.errors[0].code === "llm_rate_limited", r.meta); }
{ const r = await generate(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" }), fc({ "openai/gpt-oss-120b": J(400, { error: { code: "tool_use_failed", failed_generation: "<bad>" } }), "qwen/qwen3.8-27b": OKR("ok") }), req); ok("tool_use_failed ← الاحتياطي", r.meta.fellBack && r.meta.errors[0].code === "llm_tool_failed"); }
{ const r = await generate(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" }), fc({ "openai/gpt-oss-120b": J(503, "x"), "qwen/qwen3.8-27b": OKR("ok") }), req); ok("5xx ← الاحتياطي", r.meta.fellBack && r.meta.errors[0].code === "llm_unavailable"); }
{ let n = 0; const e = await generate(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" }), async () => { n++; return J(401, { error: "bad key " + KEY }); }, req).then(() => null, (x) => x);
  ok("401 ← لا احتياطي (خلل إعداد) وبلا تسريب للمفتاح", e instanceof LlmError && e.code === "llm_auth" && n === 1 && !JSON.stringify([e.message, e.meta]).includes(KEY), [n, e?.code]); }
{ let n = 0; const r = await generate(cfg(), async () => (++n === 1 ? J(429, { e: 1 }, { "retry-after": "0.05" }) : OKR("بعد الانتظار")), req); ok("429 مع retry-after قصير ونموذج وحيد: ينتظر ثم ينجح", r.text === "بعد الانتظار" && n === 2 && r.meta.waited_ms >= 50, r.meta); }
{ let n = 0; const e = await generate(cfg(), async () => { n++; return J(429, { e: 1 }, { "retry-after": "30" }); }, req).then(() => null, (x) => x); ok("429 مع انتظار طويل ونموذج وحيد: يفشل بسرعة (لا تعليق الطلب)", e?.code === "llm_rate_limited" && n === 1 && e.status === 429, [n, e?.code]); }
{ const e = await generate(cfg(), async (u, init) => new Promise((_, rej) => init.signal.addEventListener("abort", () => rej(new Error("aborted")))), req).then(() => null, (x) => x); ok("مهلة ← llm_timeout", e?.code === "llm_timeout"); }
{ const e = await generate(cfg({ LAURA_LLM_KEY: "" }), async () => J(200, {}), req).then(() => null, (x) => x); ok("بلا مفتاح ← llm_unconfigured", e?.code === "llm_unconfigured"); }
/* بثّ: فشل بعد بدء النص لا ينتقل للاحتياطي (لا تكرار) */
{ const ch = (d) => ({ choices: [{ delta: d }] }); let calls = 0; const broken = { status: 200, headers: new Map(), text: async () => "", body: (() => { let k = 0; return new ReadableStream({ pull(c) { if (k++ === 0) c.enqueue(new TextEncoder().encode("data: " + JSON.stringify(ch({ content: "بداية" })) + "\n\n")); else c.error(new Error("cut")); } }); })() };
  const got = []; const e = await generateStream(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" }), async () => { calls++; return broken; }, { ...req, onText: (t) => got.push(t) }).then(() => null, (x) => x);
  ok("انقطاع بعد بدء النص: خطأ مصنَّف بلا انتقال للاحتياطي", e?.code === "llm_unavailable" && calls === 1 && got.join("") === "بداية", [calls, e?.code]); }
{ const r = await generateStream(cfg({ LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b" }), fc({ "openai/gpt-oss-120b": J(429, {}), "qwen/qwen3.8-27b": SSE([{ choices: [{ delta: { content: "احتياط" } }] }, "[DONE]"]) }), { ...req, onText: () => { } }); ok("بثّ: 429 قبل بدء النص ← الاحتياطي يبثّ", r.text === "احتياط" && r.meta.fellBack); }
/* gemini لم يتغيّر */
{ const f = async () => J(200, { candidates: [{ content: { parts: [{ text: "gemini ok" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } }); const r = await generate({ LAURA_LLM_KEY: "k" }, f, req); ok("gemini: يعمل عبر الواجهة الموحّدة كما كان", r.text === "gemini ok" && r.meta.provider === "gemini"); }
done();
