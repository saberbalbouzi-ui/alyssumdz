/* المزوّد المركزي (VISION_PROVIDER=central): Worker المحرك ↔ دالة Supabase verify-vision، تكاملاً داخل العملية.
   fetch الخاص بالـWorker يستدعي نواة الدالة الفعلية (supabase/functions/verify-vision/core.js) مباشرةً، وGemini وهمي يعيد usageMetadata معروفاً.
   لا اتصال بـGoogle ولا بـSupabase ولا نشر. الأرقام «المقاسة» هنا مأخوذة من usageMetadata الوهمي المعروف (3000/300)، لا من فاتورة. */
import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { baseFrames, salt } from "./_live-synth.mjs";
import { makeHandler, signRequest } from "../../supabase/functions/verify-vision/core.js";
import { centralVision, geminiFramesVision, visionAdapter } from "../src/ccp/forensics/visual.js";
import { usageStats, PRICING_USD_PER_M, USD_DZD } from "../src/ai/meter.js";
import { SYSTEM_DEFAULTS } from "../src/core/ctx.js";
import { readFileSync } from "node:fs";
const t = Tally("vision-central"), near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const FN_URL = "https://proj.supabase.co/functions/v1/verify-vision", KEY = "fn-central-GEMINI-key-NOT-REAL", FN_SECRET = "vv-shared-secret-0123456789abcdef0123456789", enc = new TextEncoder();
const CENTRAL = { VISION_PROVIDER: "central", VISION_API_URL: FN_URL, VISION_SECRET: FN_SECRET };

/* ───── 1) الإعداد والوحدة ───── */
t.ok("off unless fully configured: provider+https url+secret", centralVision({ cfg: {} }) === null && centralVision({ cfg: { VISION_PROVIDER: "central", VISION_SECRET: FN_SECRET } }) === null && centralVision({ cfg: { VISION_PROVIDER: "central", VISION_API_URL: FN_URL } }) === null && centralVision({ cfg: { ...CENTRAL, VISION_API_URL: "http://proj.supabase.co/x" } }) === null && centralVision({ cfg: { ...CENTRAL, VISION_PROVIDER: "gemini" } }) === null);
t.ok("a direct-Gemini key does NOT activate central, and central does not need/use a Google key", geminiFramesVision({ cfg: CENTRAL }) === null && visionAdapter({ cfg: { ...CENTRAL, VISION_API_KEY: "should-not-matter" } })?.readFrames !== undefined);
t.ok("central wins in the adapter; gemini/anthropic unchanged", visionAdapter({ cfg: CENTRAL }).model === "gemini-2.5-flash" && visionAdapter({ cfg: { VISION_PROVIDER: "gemini", VISION_API_KEY: "k" } }).read !== undefined && visionAdapter({ cfg: {} }) === null);
t.ok("central single-image read refuses to run unmetered (needs an order)", await centralVision({ cfg: CENTRAL }).read(new Uint8Array([1]), "image/jpeg").then(() => false, (e) => e.message === "ai_needs_order"));

/* ───── 2) تركيب البيئة: Worker → دالة (نواة حقيقية) → Gemini وهمي ───── */
const B = baseFrames({ seed: 1 }); let refN = 700;
async function setup({ envExtra = {}, fn = {}, usage = { promptTokenCount: 3000, candidatesTokenCount: 300, totalTokenCount: 3300 }, status = 200 } = {}) {
  const env = await makeEnv({ live: true, env: { ...CENTRAL, ...envExtra } }), m = await seedMerchant(env), o = await newOrder(env, m), r = await driveBuyer(env, o.token, { method: "ccp" }); if (!r.pay) throw new Error(JSON.stringify(r));
  const S = { env, m, o, ref: `310072 Z001 2026 12 20 1105 ${String(refN++).padStart(5, "0")} 1500,00`, gemini: [], fnCalls: [], fnLogs: [], fnReplies: [], code: null, usage, status, skew: 0 };
  await env.ctx.setSetting("sys:ccp_require_visual", true); let n = 0;
  const text = (code) => `Reçu de l'opération\nVERSEMENT ESPCES FOUKA\nBénéficiare 0012345678/45 MR TEST MERCHANT\nVERSEMENT 1500,00\nTAXE 30,00\nTOTAL 1530,00\nRéférence ${S.ref}\nDonneur d'ordre KARIM BENALI\nAdresse ${code ?? ""}`;
  env.ctx.ocr = { read: async () => ({ text: n++ % 3 === 1 ? "ALGERIE POSTE" : text(S.code), confidence: 0.9 }) };
  S.fn = makeHandler({ apiKey: KEY, secret: FN_SECRET, models: ["gemini-2.5-flash"], now: () => env.ctx.now() + S.skew, log: (e) => S.fnLogs.push(e), ...fn,
    callGemini: async (model, payload) => {                                  // Gemini وهمي: يعيد قراءة سليمة + usageMetadata معروفة
      S.gemini.push({ model, payload }); if (S.status !== 200) return { status: S.status, text: "provider says: bad key AIza-LEAK" };
      const j = { slip_type: "versement", versement_amount: "1500,00", taxe: "30,00", total: "1530,00", beneficiary_account: "0012345678", beneficiary_key: "45", beneficiary_name: "MR TEST MERCHANT", donor_name: "KARIM BENALI", reference: S.ref, handwritten_code: S.code, confidence: 0.9, legible: true };
      return { status: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }], ...(S.usage ? { usageMetadata: S.usage } : {}) }) };
    } });
  env.fake.handler = async (url, init) => {
    if (!/\/functions\/v1\/verify-vision$/.test(url)) return [200, "{}"];
    S.fnCalls.push({ url, init }); const headers = {}; for (const [k, v] of Object.entries(init.headers ?? {})) headers[k.toLowerCase()] = v;
    const res = await S.fn({ method: init.method, headers, body: enc.encode(init.body) }); S.fnReplies.push(res); return [res.status, res.json];
  };
  const base = `/v1/pay/${o.token}/ccp/live`;
  S.run = async (frames = [B.full, B.angle, B.detail]) => {
    const [s0, j0] = await env.call("POST", base + "/start"); if (s0 !== 200) return { start: [s0, j0] }; S.code = j0.code;
    for (let i = 0; i < 3; i++) { env.advance(2); const [s] = await env.call("POST", `${base}/${j0.session_id}/frame/${i + 1}`, null, { rawBody: salt(frames[i]), headers: { "content-type": "image/jpeg", "x-vf-stream": "stream-abcdef-0001", "x-vf-offset": String((i + 1) * 2000), "x-vf-device": encodeURIComponent("Back Camera") } }); if (s !== 200) return { frame: s }; }
    const a = await env.call("POST", `${base}/${j0.session_id}/analyze`); return { sid: j0.session_id, a, status: a[1].session?.status, order: env.q("SELECT state FROM vf_orders WHERE id=?", o.id).state };
  };
  S.rows = () => env.qa("SELECT * FROM vf_ai_usage WHERE order_id=? ORDER BY attempt_number", o.id); S.charges = () => env.qa("SELECT * FROM vf_charges WHERE order_id=?", o.id);
  return S;
}

/* ───── 3) نجاح كامل عبر مسار CCP: الاستهلاك الفعلي والخصم الأحادي ───── */
{ const S = await setup(), r = await S.run();
  t.ok("verified end to end through the central function", r.order === "TRANSFER_CONFIRMED", { st: r.order, s: r.status, reasons: r.a?.[1]?.session?.result?.reasons });
  t.eq("exactly ONE call to the function and ONE to Gemini for the three frames", [S.fnCalls.length, S.gemini.length], [1, 1]);
  const c = S.fnCalls[0], b = JSON.parse(c.init.body);
  t.ok("request goes to VISION_API_URL, POST, signed headers, no redirect", c.url === FN_URL && c.init.method === "POST" && /^\d{10}$/.test(c.init.headers["x-verify-ts"]) && /^[0-9a-f]{64}$/.test(c.init.headers["x-verify-sig"]) && c.init.redirect === "manual");
  t.ok("signature = HMAC-SHA256(secret, ts + '.' + sha256hex(body)) (verifiable with the function's own signer)", c.init.headers["x-verify-sig"] === await signRequest(FN_SECRET, c.init.headers["x-verify-ts"], enc.encode(c.init.body)));
  t.ok("ts is the worker clock in seconds", +c.init.headers["x-verify-ts"] === Math.floor(S.env.ctx.nowMs() / 1000) || Math.abs(+c.init.headers["x-verify-ts"] - S.env.ctx.now()) <= 20);
  t.ok("body: approved model, 3 images + 1 fixed instruction, thinking off, JSON mode", b.model === "gemini-2.5-flash" && b.contents[0].parts.filter((p) => p.inline_data).length === 3 && b.contents[0].parts.filter((p) => p.text).length === 1 && b.generationConfig.thinkingConfig.thinkingBudget === 0 && b.generationConfig.responseMimeType === "application/json");
  t.ok("no Google key, no function secret, no signature, no order/buyer data on the Worker→function request", !JSON.stringify(c).includes(KEY) && !JSON.stringify(c).includes(FN_SECRET) && !/x-goog|api[-_]?key|authorization/i.test(JSON.stringify(c.init.headers)) && !/KARIM|BENALI|order|buyer|0012345678/i.test(JSON.stringify(b.contents[0].parts.map((p) => Object.keys(p)))) && !c.url.includes("?"));
  t.ok("the function forwards only allow-listed fields to Gemini", JSON.stringify(Object.keys(S.gemini[0].payload).sort()) === '["contents","generationConfig","systemInstruction"]' && S.gemini[0].model === "gemini-2.5-flash");
  t.eq("function reply is the Gemini reply untouched + model_used", [S.fnReplies[0].status, S.fnReplies[0].json.usageMetadata, S.fnReplies[0].json.model_used], [200, { promptTokenCount: 3000, candidatesTokenCount: 300, totalTokenCount: 3300 }, "gemini-2.5-flash"]);
  const [u] = S.rows(); t.eq("one usage row", S.rows().length, 1);
  t.ok("row identity (Verify-only accounting)", u.application === "sabyor_verify" && u.feature === "ccp_receipt_analysis" && u.model_id === "gemini-2.5-flash" && u.attempt_number === 1 && u.order_id === S.o.id && u.status === "ok", u);
  t.ok("actual tokens from the function's usageMetadata pass-through", u.input_tokens === 3000 && u.output_tokens === 300 && u.token_source === "provider", u);
  t.ok("MEASURED (mock usageMetadata 3000/300): $0.00165 = 0.462 DZD at 280", near(u.provider_cost_usd, 0.00165) && u.exchange_rate === 280 && near(u.provider_cost_dzd, 0.462, 1e-9), u);
  t.eq("ONE charge unit only on TRANSFER_CONFIRMED", S.charges().map((x) => [x.units, x.status]), [[1, "pending"]]);
  t.ok("function log carries coarse fields only (tokens, images, model) and no secret/signature/image", (() => { const l = JSON.stringify(S.fnLogs), ok = S.fnLogs.at(-1); return ok.ev === "ok" && ok.in_tokens === 3000 && ok.out_tokens === 300 && ok.imgs === 3 && !l.includes(KEY) && !l.includes(FN_SECRET) && !l.includes(c.init.headers["x-verify-sig"]) && !/\/9j\//.test(l); })());
  const again = await S.env.call("POST", `/v1/pay/${S.o.token}/ccp/live/${r.sid}/analyze`); t.ok("re-analyze after verified: no new function/Gemini call, no 2nd charge", S.fnCalls.length === 1 && S.gemini.length === 1 && S.charges().length === 1 && S.rows().length === 1, { s: again[0] });
  // إعادة تشغيل الطلب نفسه حرفياً ضد الدالة = إعادة (409) ولا استدعاء Gemini جديد
  const rep = await S.fn({ method: "POST", headers: { "x-verify-ts": c.init.headers["x-verify-ts"], "x-verify-sig": c.init.headers["x-verify-sig"] }, body: enc.encode(c.init.body) });
  t.ok("replaying the captured request is rejected by the function (409) with no extra Gemini call", rep.status === 409 && S.gemini.length === 1, rep);
  const s = await usageStats(S.env.ctx); t.ok("Verify stats: measured averages", s.calls === 1 && s.avg_input_tokens === 3000 && s.avg_output_tokens === 300 && near(s.total_cost_usd, 0.00165) && near(s.total_cost_dzd, 0.462, 1e-9) && s.verified_orders === 1 && near(s.cost_per_1000_verified_dzd, 462, 1e-6), s);
}

/* ───── 4) فشل الدالة/المزوّد: لا خصم، لا أرقام مخترعة، الفشل مسجَّل ───── */
const failCase = async (name, opts, tweak) => {
  const S = await setup(opts); if (tweak) tweak(S); const r = await S.run(), [u] = S.rows();
  t.ok(`${name}: never verifies and never charges`, r.order !== "TRANSFER_CONFIRMED" && S.charges().length === 0, { st: r.order });
  t.ok(`${name}: failed call logged without invented tokens/cost`, u && u.status === "failed" && u.input_tokens === null && u.output_tokens === null && u.provider_cost_usd === null && u.provider_cost_dzd === null && u.token_source === "unreported", u);
  return S;
};
{ const S = await failCase("function not configured (503)", { fn: { apiKey: "" } }); t.ok("503 from the function surfaces as http_503; Gemini untouched", S.rows()[0].error === "vision_http_503" && S.gemini.length === 0, S.rows()[0]); }
await failCase("wrong shared secret (401)", { envExtra: { VISION_SECRET: "x".repeat(40) } }).then((S) => t.ok("401: Gemini untouched", S.rows()[0].error === "vision_http_401" && S.gemini.length === 0));
await failCase("clock skew beyond ±120s (stale)", {}, (S) => { S.skew = 400; }).then((S) => t.ok("stale → http_401, Gemini untouched", S.rows()[0].error === "vision_http_401" && S.gemini.length === 0));
{ const S = await failCase("Google down (502 upstream_failed)", { status: 500 }); t.ok("502 reaches the Worker; raw Google text never leaves the function", S.rows()[0].error === "vision_http_502" && !JSON.stringify(S.fnReplies).includes("LEAK") && !JSON.stringify(S.fnReplies).includes("bad key")); const us = await usageStats(S.env.ctx); t.ok("stats: failed, no fabricated average cost", us.failed_calls === 1 && us.avg_cost_usd === null, us); }
{ const S = await failCase("model not on the function allow-list", { fn: { models: ["gemini-9.9-other"] } }); t.ok("→ http_400, Gemini untouched", S.rows()[0].error === "vision_http_400" && S.gemini.length === 0); }
{ const S = await failCase("function rate-limited (429)", {}, (S) => { S.fn = async () => ({ status: 429, json: { error: "rate_limited" } }); }); t.ok("→ http_429", S.rows()[0].error === "vision_http_429"); }
{ const S = await setup({ envExtra: { VISION_MODEL: "gemini-3.5-flash-lite" } }), r = await S.run(); t.ok("an unpriced model never reaches the function (meter refuses first)", S.fnCalls.length === 0 && S.gemini.length === 0 && S.rows().length === 0 && r.order !== "TRANSFER_CONFIRMED"); }
{ const S = await setup({ usage: null }), r = await S.run(), [u] = S.rows(); t.ok("Gemini without usageMetadata: verified, tokens NOT invented, flagged unreported", r.order === "TRANSFER_CONFIRMED" && u.input_tokens === null && u.token_source === "unreported" && u.provider_cost_usd === null && S.charges().length === 1 && (await usageStats(S.env.ctx)).calls_without_usage === 1, u); }

/* ───── 5) إعادة التصوير وسقف 3 ───── */
{ const S = await setup(), static3 = [B.full, B.full, B.full], seen = [];
  for (let i = 0; i < 4; i++) { const r = await S.run(static3); seen.push(r.status ?? r.start?.[0]); S.env.advance(1); }
  t.ok("recapture never charges", S.charges().length === 0 && S.env.q("SELECT state FROM vf_orders WHERE id=?", S.o.id).state === "PAYMENT_PENDING", { st: seen });
  t.eq("function and Gemini called at most 3 times for the order (4th analysis made no call)", [S.fnCalls.length, S.gemini.length], [3, 3]); t.eq("every real attempt logged with its number", S.rows().map((x) => x.attempt_number), [1, 2, 3]);
  t.ok("each call used a fresh signature (no replay between attempts)", new Set(S.fnCalls.map((c) => c.init.headers["x-verify-sig"])).size === 3 && S.fnReplies.every((x) => x.status === 200)); }

/* ───── 6) التسعير وسعر الصرف من الإعدادات (لا 250 ولا ثابت مخفي) ───── */
{ t.eq("approved table: input 0.30 / output 2.50 USD per 1M", PRICING_USD_PER_M["gemini-2.5-flash"], { in: 0.30, out: 2.50 }); t.ok("default rate is 280 (meter constant and system default)", USD_DZD === 280 && SYSTEM_DEFAULTS.ai_usd_dzd === 280);
  const S = await setup(); await S.env.ctx.setSetting("sys:ai_usd_dzd", 300); await S.run(); const [u] = S.rows(); t.ok("the exchange rate is read from settings (300 → 0.495 DZD), stored per row", u.exchange_rate === 300 && near(u.provider_cost_dzd, 0.00165 * 300, 1e-9), u);
  const S2 = await setup(); await S2.env.ctx.setSetting("sys:ai_max_calls_per_order", 1); await S2.run([B.full, B.full, B.full]); S2.env.advance(1); await S2.run([B.full, B.full, B.full]); t.eq("ai_max_calls_per_order is honoured from settings", S2.fnCalls.length, 1);
  const src = ["../src/ai/meter.js", "../src/ccp/forensics/visual.js"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  t.ok("no 250-based cost arithmetic in the metering/vision code", !/\b250\b/.test(src)); }

/* ───── 7) المسار القديم (صورة واحدة) عبر central: مقيس أيضاً ───── */
{ const GEN = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
  const env = await makeEnv({ env: CENTRAL }), m = await seedMerchant(env), o = await newOrder(env, m); await driveBuyer(env, o.token, { method: "ccp" });
  const calls = []; const fn = makeHandler({ apiKey: KEY, secret: FN_SECRET, now: () => env.ctx.now(), callGemini: async (model, p) => { calls.push(p); return { status: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ slip_type: "versement", versement_amount: "1500,00", donor_name: "OMAR HADDAD" }) }] } }], usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 80 } }) }; } });
  env.fake.handler = async (url, init) => { if (!/verify-vision/.test(url)) return [200, "{}"]; const h = {}; for (const [k, v] of Object.entries(init.headers)) h[k.toLowerCase()] = v; const r = await fn({ method: "POST", headers: h, body: enc.encode(init.body) }); return [r.status, r.json]; };
  env.ctx.ocr = { read: async () => ({ text: "x", confidence: 0.9 }) };
  await env.call("POST", `/v1/pay/${o.token}/ccp-proof`, null, { rawBody: GEN(), headers: { "content-type": "image/jpeg" } });
  const rows = env.qa("SELECT * FROM vf_ai_usage WHERE order_id=?", o.id);
  t.ok("legacy single-image proof through central is metered too (one row, actual tokens, one image, no 3-frame wording)", rows.length === 1 && rows[0].input_tokens === 1200 && rows[0].output_tokens === 80 && calls.length === 1 && calls[0].contents[0].parts.filter((p) => p.inline_data).length === 1 && !/three photographs/i.test(JSON.stringify(calls[0])), { rows, n: calls.length }); }

/* ───── 8) المزوّدان الآخران لم يتغيّرا ───── */
{ const S = await setup({ envExtra: { VISION_PROVIDER: "gemini", VISION_API_KEY: "direct-dev-key", VISION_API_URL: "" } }); let direct = 0, gen = null;
  const hs = S.env.fake.handler; S.env.fake.handler = async (url, init) => { if (/generativelanguage/.test(url)) { direct++; gen = init.headers["x-goog-api-key"]; return [200, JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 1 } })]; } return hs(url, init); };
  await S.run(); t.ok("VISION_PROVIDER=gemini still goes straight to Google with the dev key (not the function)", direct === 1 && gen === "direct-dev-key" && S.fnCalls.length === 0); }
t.done();
