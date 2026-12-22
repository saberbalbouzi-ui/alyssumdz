// وسيط رؤية SABYOR Verify: يستدعي Gemini بالمفتاح المركزي نفسه نيابةً عن Worker محرك Verify فقط (توقيع HMAC بسرّ مشترك)، بلا خصم من أي رصيد في Supabase.
// الأسرار (Edge Functions ← Secrets): GEMINI_API_KEY (المركزي نفسه، بأسمائه البديلة «Gemini API Key» أو GEMINI_KEY كما في ai/ai-video؛ لا مفتاح جديد)،
//   VERIFY_VISION_SECRET (مشترك مع سرّ Worker: VISION_SECRET؛ 32 حرفاً فأكثر)، VERIFY_VISION_MODELS (اختياري، افتراضي gemini-2.5-flash).
// النشر: Verify JWT مُطفأ (الدالة توثّق الطلب بنفسها بالتوقيع): supabase functions deploy verify-vision --no-verify-jwt   (لا يُنفَّذ إلا بإذن المالك).
// بلا CORS عمداً: لا يُستدعى من متصفح أبداً (المفتاح لا يصل المتصفح).
import { makeHandler, parseModels, MAX_BODY } from "./core.js";

const GKEY = [Deno.env.get("GEMINI_API_KEY"), Deno.env.get("Gemini API Key"), Deno.env.get("GEMINI_KEY")].map((x) => String(x ?? "").trim()).find(Boolean) ?? "";
const SECRET = String(Deno.env.get("VERIFY_VISION_SECRET") ?? "").trim();
const MODELS = parseModels(Deno.env.get("VERIFY_VISION_MODELS"));

const handle = makeHandler({
  apiKey: GKEY, secret: SECRET, models: MODELS, rateMax: 30,
  now: () => Date.now() / 1000,
  log: (evt: unknown) => console.log(JSON.stringify(evt)),     // حقول خشنة فقط (حالة، نموذج، عدد صور، رموز، زمن): لا صور ولا مفتاح ولا توقيع
  callGemini: (model: string, payload: unknown) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": GKEY },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(60_000), redirect: "manual",
    }).then(async (r) => ({ status: r.status, text: r.status === 200 ? await r.text() : "" })),   // نص أخطاء Google لا يُقرأ ولا يُمرَّر
});

Deno.serve(async (req) => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return new Response(JSON.stringify({ error: "too_large" }), { status: 413, headers: { "Content-Type": "application/json" } });   // قبل قراءة الجسم
  const body = new Uint8Array(await req.arrayBuffer());
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  const r = await handle({ method: req.method, headers, body });
  return new Response(JSON.stringify(r.json), { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
