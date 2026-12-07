/* محوّل مزوّد النموذج (بروتوكول generateContent مع استدعاء الدوال). المفتاح من أسرار الـWorker فقط (LAURA_LLM_KEY) ولا يخرج منه أبداً — لا في ردّ ولا خطأ ولا سجلّ.
   الاتصال عبر ctx.fetchFn (فيخضع لحارس الخروج في البيئات غير الإنتاجية). أخطاء مصنَّفة بلا نصّ المزوّد الخام (قد يحوي أجزاء من الطلب). */
export class LlmError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
export const DEFAULT_ENDPOINT = "https://generativelanguage.googleapis.com", DEFAULT_MODEL = "gemini-flash-latest";
/** إعداد المرشّح الأساسي: LAURA_PROVIDER = gemini (الافتراضي) | openai (أي مزوّد متوافق مع OpenAI: Groq وغيره). المفتاح من أسرار الـWorker فقط. */
const DEFAULTS = { gemini: { endpoint: "https://generativelanguage.googleapis.com", model: "gemini-flash-latest" }, openai: { endpoint: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" } };
const providerOf = (v) => (/^(openai|groq)$/i.test(String(v ?? "")) ? "openai" : "gemini");
export function llmConfig(config) { const c = config ?? {}, provider = providerOf(c.LAURA_PROVIDER), d = DEFAULTS[provider]; return { provider, key: String(c.LAURA_LLM_KEY ?? ""), endpoint: String(c.LAURA_LLM_ENDPOINT || d.endpoint).replace(/\/+$/, ""), model: String(c.LAURA_MODEL || d.model).replace(/[^A-Za-z0-9._\/-]/g, ""), reasoning: String(c.LAURA_REASONING || "").replace(/[^a-z]/g, ""), timeoutMs: Math.min(60000, Math.max(200, +c.LAURA_TIMEOUT_MS || 20000)) }; }
/** سلسلة المرشّحين: الأساسي ثم الاحتياطي (LAURA_FALLBACK_MODEL، وبشكل اختياري مزوّد/نقطة/مفتاح مختلفة). حدود Groq لكل نموذج على حدة، فالاحتياطي يخفّف 429. */
export function llmChain(config) {
  const c = config ?? {}, a = llmConfig(c), out = [a]; if (!c.LAURA_FALLBACK_MODEL) return out;
  const provider = c.LAURA_FALLBACK_PROVIDER ? providerOf(c.LAURA_FALLBACK_PROVIDER) : a.provider, d = DEFAULTS[provider];
  out.push({ ...a, provider, model: String(c.LAURA_FALLBACK_MODEL).replace(/[^A-Za-z0-9._\/-]/g, ""), endpoint: String(c.LAURA_FALLBACK_ENDPOINT || (provider === a.provider ? a.endpoint : d.endpoint)).replace(/\/+$/, ""), key: String(c.LAURA_FALLBACK_KEY || a.key) }); return out;
}
export const llmConfigured = (config) => !!llmConfig(config).key;
/** contents: [{role:"user"|"model", parts:[{text}|{functionCall}|{functionResponse}]}] ؛ tools: [{name,description,parameters}] — يُرجع { text, calls:[{name,args}], raw_parts } */
async function geminiGenerate(cand, fetchFn, { system, tail, contents, tools, maxTokens = 700 }) {
  const c = cand; if (!c.key) throw new LlmError(503, "llm_unconfigured", "نموذج LAURA غير مُهيّأ على الخادم");
  const body = { systemInstruction: { parts: [{ text: system + (tail ? "\n" + tail : "") }] }, contents, generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens }, ...(tools?.length ? { tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: "AUTO" } } } : {}) };
  let last = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), c.timeoutMs); let res;
    try { res = await fetchFn(`${c.endpoint}/v1beta/models/${c.model}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": c.key }, body: JSON.stringify(body), signal: ac.signal }); }
    catch (e) { last = ac.signal.aborted ? new LlmError(504, "llm_timeout", "انتهت مهلة النموذج") : new LlmError(502, "llm_unavailable", "تعذّر الاتصال بالنموذج"); clearTimeout(timer); if (attempt === 0 && !ac.signal.aborted) { await new Promise((r) => setTimeout(r, 250)); continue; } throw last; }
    clearTimeout(timer);
    if (res.status === 429) throw new LlmError(429, "llm_rate_limited", "النموذج مشغول مؤقتاً");
    if (res.status === 401 || res.status === 403) throw new LlmError(502, "llm_auth", "رفض مزوّد النموذج الاعتماد (راجع إعداد الخادم)");
    if (res.status >= 500) { last = new LlmError(502, "llm_unavailable", "خطأ في مزوّد النموذج"); if (attempt === 0) { await new Promise((r) => setTimeout(r, 250)); continue; } throw last; }
    if (res.status < 200 || res.status >= 300) throw new LlmError(502, "llm_bad_request", "طلب النموذج مرفوض");
    let j; try { j = JSON.parse(await res.text()); } catch { throw new LlmError(502, "llm_bad_response", "ردّ النموذج غير صالح"); }
    const cand = j?.candidates?.[0]; const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    if (!cand || (!parts.length && cand.finishReason && cand.finishReason !== "STOP")) throw new LlmError(502, "llm_blocked", "لم يُنتج النموذج ردّاً");
    const text = parts.filter((p) => typeof p.text === "string").map((p) => p.text).join("").trim(), calls = parts.filter((p) => p.functionCall && typeof p.functionCall.name === "string").map((p) => ({ name: p.functionCall.name, args: p.functionCall.args && typeof p.functionCall.args === "object" ? p.functionCall.args : {} }));
    return { text, calls, parts, usage: j.usageMetadata ? { in: j.usageMetadata.promptTokenCount ?? 0, out: j.usageMetadata.candidatesTokenCount ?? 0 } : null };
  }
  throw last ?? new LlmError(502, "llm_unavailable", "تعذّر الاتصال بالنموذج");
}

/** نسخة تدفّقية (SSE): streamGenerateContent?alt=sse — تستدعي onText(delta) لكل جزء نصّي فور وصوله، وتعيد النتيجة نفسها كـgenerate. مهلة الاتصال كالعادة؛ لا إعادة محاولة بعد بدء التدفّق (لا تكرار نص). */
async function geminiStream(cand, fetchFn, { system, tail, contents, tools, maxTokens = 700, onText }) {
  const c = cand; if (!c.key) throw new LlmError(503, "llm_unconfigured", "نموذج LAURA غير مُهيّأ على الخادم");
  const body = { systemInstruction: { parts: [{ text: system + (tail ? "\n" + tail : "") }] }, contents, generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens }, ...(tools?.length ? { tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: "AUTO" } } } : {}) };
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), c.timeoutMs * 3); let res;
  try { res = await fetchFn(`${c.endpoint}/v1beta/models/${c.model}:streamGenerateContent?alt=sse`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": c.key }, body: JSON.stringify(body), signal: ac.signal }); }
  catch (e) { clearTimeout(timer); throw ac.signal.aborted ? new LlmError(504, "llm_timeout", "انتهت مهلة النموذج") : new LlmError(502, "llm_unavailable", "تعذّر الاتصال بالنموذج"); }
  if (res.status === 429) { clearTimeout(timer); throw new LlmError(429, "llm_rate_limited", "النموذج مشغول مؤقتاً"); }
  if (res.status === 401 || res.status === 403) { clearTimeout(timer); throw new LlmError(502, "llm_auth", "رفض مزوّد النموذج الاعتماد (راجع إعداد الخادم)"); }
  if (res.status >= 500) { clearTimeout(timer); throw new LlmError(502, "llm_unavailable", "خطأ في مزوّد النموذج"); }
  if (res.status < 200 || res.status >= 300 || !res.body) { clearTimeout(timer); throw new LlmError(502, "llm_bad_request", "طلب النموذج مرفوض"); }
  const parts = [], dec = new TextDecoder(); let buf = "", usage = null, finish = null, text = "";
  const eat = (line) => {
    if (!line.startsWith("data:")) return; const raw = line.slice(5).trim(); if (!raw || raw === "[DONE]") return; let j; try { j = JSON.parse(raw); } catch { throw new LlmError(502, "llm_bad_response", "ردّ النموذج غير صالح"); }
    const cand = j?.candidates?.[0]; if (j?.usageMetadata) usage = { in: j.usageMetadata.promptTokenCount ?? 0, out: j.usageMetadata.candidatesTokenCount ?? 0 }; if (cand?.finishReason) finish = cand.finishReason;
    for (const p of Array.isArray(cand?.content?.parts) ? cand.content.parts : []) { if (typeof p.text === "string" && p.text) { text += p.text; const last = parts[parts.length - 1]; if (last && typeof last.text === "string" && !last.thought) last.text += p.text; else parts.push({ text: p.text }); try { onText?.(p.text); } catch { /* العرض لا يكسر التوليد */ } } else if (p.functionCall && typeof p.functionCall.name === "string") parts.push(p); }
  };
  try {
    const reader = res.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.search(/\r?\n/)) >= 0) { const line = buf.slice(0, i); buf = buf.slice(buf[i] === "\r" && buf[i + 1] === "\n" ? i + 2 : i + 1); eat(line); } }
    if (buf.trim()) eat(buf.trim());
  } catch (e) { if (e instanceof LlmError) throw e; throw ac.signal.aborted ? new LlmError(504, "llm_timeout", "انتهت مهلة النموذج") : new LlmError(502, "llm_unavailable", "انقطع تدفّق النموذج"); }
  finally { clearTimeout(timer); }
  const calls = parts.filter((p) => p.functionCall).map((p) => ({ name: p.functionCall.name, args: p.functionCall.args && typeof p.functionCall.args === "object" ? p.functionCall.args : {} }));
  if (!parts.length && finish && finish !== "STOP") throw new LlmError(502, "llm_blocked", "لم يُنتج النموذج ردّاً");
  return { text: text.trim(), calls, parts, usage };
}

/* ───── مزوّد متوافق مع OpenAI (Groq وغيره): chat/completions مع tools ─────
   المحرّك يتعامل داخلياً بصيغة contents (generateContent)؛ المحوّل يترجمها إلى رسائل OpenAI ويعيد النتيجة بالشكل نفسه: لا مساس بمحرّك الأدوات. */
const MAX_OUT = 1600;                                                                                   // رموز الخرج (تشمل التفكير لدى gpt-oss)
export function toOpenAIMessages(system, contents, tail = "") {
  const msgs = [{ role: "system", content: system }]; let pend = [], n = 0;                            // pend: معرّفات نداءات النموذج بانتظار ردودها (بالترتيب)
  for (const c of contents ?? []) {
    const parts = Array.isArray(c.parts) ? c.parts : [];
    if (c.role === "model") {
      const text = parts.filter((p) => typeof p.text === "string").map((p) => p.text).join(""), calls = parts.filter((p) => p.functionCall).map((p) => ({ id: "call_" + ++n, type: "function", function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args ?? {}) } }));
      pend = calls.map((x) => x.id); msgs.push({ role: "assistant", content: text || (calls.length ? null : ""), ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      const frs = parts.filter((p) => p.functionResponse), txt = parts.filter((p) => typeof p.text === "string").map((p) => p.text).join("\n");
      frs.forEach((p, i) => msgs.push({ role: "tool", tool_call_id: pend[i] ?? "call_x" + i, content: JSON.stringify(p.functionResponse.response ?? {}) })); pend = [];
      if (txt) msgs.push({ role: "user", content: txt });
    }
  }
  if (tail) { for (let i = msgs.length - 1; i > 0; i--) if (msgs[i].role === "user") { msgs[i] = { ...msgs[i], content: msgs[i].content + "\n[" + tail + "]" }; break; } }      // التذييل المتغيّر آخر رسالة مستخدم: البادئة (system+tools) تبقى ثابتة لتخزين Groq المؤقت
  return msgs;
}
const oaBody = (c, { system, tail, contents, tools, maxTokens }, stream) => ({ model: c.model, messages: toOpenAIMessages(system, contents, tail), temperature: 0.2, max_completion_tokens: Math.min(maxTokens || 700, MAX_OUT) + (/gpt-oss|qwen/i.test(c.model) ? 700 : 0),
  ...(tools?.length ? { tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters ?? { type: "object", properties: {} } } })), tool_choice: "auto" } : {}),
  ...(c.reasoning ? { reasoning_effort: c.reasoning } : /gpt-oss/i.test(c.model) ? { reasoning_effort: "low" } : {}), ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}) });
const retryAfterMs = (res) => { const ra = +res.headers?.get?.("retry-after"); if (ra > 0) return Math.min(ra * 1000, 60000); const t = String(res.headers?.get?.("x-ratelimit-reset-tokens") ?? ""), m = /^(?:(\d+)m)?(?:([\d.]+)s)?$/.exec(t); return m && (m[1] || m[2]) ? Math.min(((+m[1] || 0) * 60 + (+m[2] || 0)) * 1000, 60000) : 0; };
function oaErr(res, bodyText) {
  if (res.status === 429) { const e = new LlmError(429, "llm_rate_limited", "النموذج مشغول مؤقتاً"); e.retryAfterMs = retryAfterMs(res); return e; }
  if (res.status === 401 || res.status === 403) return new LlmError(502, "llm_auth", "رفض مزوّد النموذج الاعتماد (راجع إعداد الخادم)");
  if (res.status === 400 && /tool_use_failed|failed_generation/.test(String(bodyText ?? ""))) return new LlmError(502, "llm_tool_failed", "أخفق النموذج في صياغة استدعاء الأداة");
  if (res.status >= 500) return new LlmError(502, "llm_unavailable", "خطأ في مزوّد النموذج");
  return new LlmError(502, "llm_bad_request", "طلب النموذج مرفوض");
}
const fromOpenAI = (msg, usage) => {
  const text = typeof msg?.content === "string" ? msg.content.trim() : "", calls = [];
  for (const t of msg?.tool_calls ?? []) { let args = {}; try { args = JSON.parse(t.function?.arguments || "{}"); } catch { args = {}; } if (typeof t.function?.name === "string") calls.push({ name: t.function.name, args: args && typeof args === "object" ? args : {} }); }
  return { text, calls, parts: [...(text ? [{ text }] : []), ...calls.map((c) => ({ functionCall: c }))], usage: usage ? { in: usage.prompt_tokens ?? 0, out: usage.completion_tokens ?? 0, cached: usage.prompt_tokens_details?.cached_tokens ?? 0, reasoning: usage.completion_tokens_details?.reasoning_tokens ?? 0 } : null };
};
async function openaiGenerate(c, fetchFn, req) {
  if (!c.key) throw new LlmError(503, "llm_unconfigured", "نموذج LAURA غير مُهيّأ على الخادم");
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), c.timeoutMs); let res, txt;
  try { res = await fetchFn(`${c.endpoint}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + c.key }, body: JSON.stringify(oaBody(c, req, false)), signal: ac.signal }); txt = await res.text(); }
  catch { throw ac.signal.aborted ? new LlmError(504, "llm_timeout", "انتهت مهلة النموذج") : new LlmError(502, "llm_unavailable", "تعذّر الاتصال بالنموذج"); } finally { clearTimeout(timer); }
  if (res.status < 200 || res.status >= 300) throw oaErr(res, txt);
  let j; try { j = JSON.parse(txt); } catch { throw new LlmError(502, "llm_bad_response", "ردّ النموذج غير صالح"); }
  const ch = j?.choices?.[0]; if (!ch?.message) throw new LlmError(502, "llm_blocked", "لم يُنتج النموذج ردّاً");
  const out = fromOpenAI(ch.message, j.usage); if (!out.text && !out.calls.length) throw new LlmError(502, "llm_blocked", "لم يُنتج النموذج ردّاً"); return out;
}
async function openaiStream(c, fetchFn, req) {
  if (!c.key) throw new LlmError(503, "llm_unconfigured", "نموذج LAURA غير مُهيّأ على الخادم");
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), c.timeoutMs * 3); let res;
  try { res = await fetchFn(`${c.endpoint}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + c.key }, body: JSON.stringify(oaBody(c, req, true)), signal: ac.signal }); }
  catch { clearTimeout(timer); throw ac.signal.aborted ? new LlmError(504, "llm_timeout", "انتهت مهلة النموذج") : new LlmError(502, "llm_unavailable", "تعذّر الاتصال بالنموذج"); }
  if (res.status < 200 || res.status >= 300 || !res.body) { clearTimeout(timer); let t = ""; try { t = await res.text(); } catch { /* بلا نص */ } throw oaErr(res, t); }
  const dec = new TextDecoder(), tcs = [], pieces = []; let buf = "", usage = null, text = "";
  const eat = (line) => {
    if (!line.startsWith("data:")) return; const raw = line.slice(5).trim(); if (!raw || raw === "[DONE]") return; let j; try { j = JSON.parse(raw); } catch { throw new LlmError(502, "llm_bad_response", "ردّ النموذج غير صالح"); }
    const u = j.usage ?? j.x_groq?.usage; if (u) usage = u; const d = j.choices?.[0]?.delta; if (!d) return;
    if (typeof d.content === "string" && d.content) { text += d.content; try { req.onText?.(d.content); } catch { /* العرض لا يكسر التوليد */ } }          // التفكير (reasoning) لا يُبثّ للمستخدم
    for (const t of d.tool_calls ?? []) { const i = t.index ?? 0, x = (tcs[i] ??= { name: "", arguments: "" }); if (t.function?.name) x.name += t.function.name; if (t.function?.arguments) x.arguments += t.function.arguments; }
  };
  try { const rd = res.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.search(/\r?\n/)) >= 0) { const line = buf.slice(0, i); buf = buf.slice(buf[i] === "\r" && buf[i + 1] === "\n" ? i + 2 : i + 1); eat(line); } } if (buf.trim()) eat(buf.trim()); }
  catch (e) { if (e instanceof LlmError) throw e; throw ac.signal.aborted ? new LlmError(504, "llm_timeout", "انتهت مهلة النموذج") : new LlmError(502, "llm_unavailable", "انقطع تدفّق النموذج"); } finally { clearTimeout(timer); }
  const out = fromOpenAI({ content: text, tool_calls: tcs.filter((x) => x?.name).map((x) => ({ function: x })) }, usage); if (!out.text && !out.calls.length) throw new LlmError(502, "llm_blocked", "لم يُنتج النموذج ردّاً"); return out;
}

/* ───── الواجهة الموحّدة: سلسلة نماذج + إعادة محاولة مضبوطة + قياس ─────
   لكل مرشّح محاولة واحدة (والمحاولة الثانية الداخلية لـgemini عند 5xx كما كانت). 429: ينتظر ≤ 8ث إن وُجد retry-after وكان قصيراً ثم يجرّب مرة واحدة، وإلا ينتقل فوراً للاحتياطي.
   أخطاء تستحق الانتقال للاحتياطي: 429 · 5xx/انقطاع · مهلة · فشل صياغة أداة. أما llm_auth/llm_unconfigured/طلب مرفوض فلا (خلل إعداد لا ينفع معه نموذج آخر).
   الناتج يحمل meta: { provider, model, ms, attempts, fellBack, waited_ms } للتسجيل (بلا نصوص ولا مفاتيح). */
const FALLBACKABLE = new Set(["llm_rate_limited", "llm_unavailable", "llm_timeout", "llm_tool_failed", "llm_bad_response", "llm_blocked"]), sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(config, fetchFn, req, stream) {
  const chain = llmChain(config), errs = []; let attempts = 0, waited = 0, emitted = false; const r0 = stream && req.onText ? { ...req, onText: (t) => { emitted = true; req.onText(t); } } : req;   // بعد بدء بثّ النص لا انتقال لنموذج آخر (لا تكرار نص عند المستخدم)
  for (let i = 0; i < chain.length; i++) {
    const c = chain[i];
    for (let k = 0; k < 2; k++) {
      attempts++; const t0 = Date.now();
      try {
        const f = c.provider === "openai" ? (stream ? openaiStream : openaiGenerate) : (stream ? geminiStream : geminiGenerate), out = await f(c, fetchFn, r0);
        return { ...out, meta: { provider: c.provider, model: c.model, ms: Date.now() - t0, attempts, fellBack: i > 0, waited_ms: waited, errors: errs } };
      } catch (e) {
        if (!(e instanceof LlmError)) throw e; errs.push({ model: c.model, code: e.code });
        if (e.code === "llm_rate_limited" && k === 0 && e.retryAfterMs > 0 && e.retryAfterMs <= 8000 && (chain.length === 1 || i === chain.length - 1)) { await sleepMs(e.retryAfterMs + 150); waited += e.retryAfterMs + 150; continue; }   // آخر مرشّح: انتظار قصير ثم محاولة
        if (emitted || !FALLBACKABLE.has(e.code) || i === chain.length - 1) { e.meta = { attempts, errors: errs, waited_ms: waited }; throw e; }
        break;                                                                                                                                                  // إلى المرشّح التالي
      }
    }
  }
  throw new LlmError(502, "llm_unavailable", "تعذّر الاتصال بالنموذج");
}
export const generate = (config, fetchFn, req) => run(config, fetchFn, req, false);
export const generateStream = (config, fetchFn, req) => run(config, fetchFn, req, true);
