/* قياس Gemini والخصم الأحادي (SABYOR Verify): أرقام التكلفة المعتمدة، الاستدعاء الواحد بثلاثة إطارات، سقف 3، لا خصم إلا عند التحقق وبمرة واحدة،
   التسجيل الفعلي لكل محاولة، وفصل Verify عن بقية التطبيقات. كل الاستدعاءات محاكاة محلية؛ لا اتصال بـGoogle. الأرقام «المقاسة» هنا مأخوذة من usageMetadata المحاكى لا من فاتورة. */
import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { baseFrames, salt } from "./_live-synth.mjs";
import { costUsd, toDzd, referenceCost, postCharges, usageStats, PRICING_USD_PER_M, ASSUMED } from "../src/ai/meter.js";
import { parseReceipt } from "../src/ccp/engine.js";
import { analyzeStructure } from "../src/ccp/forensics/index.js";
const t = Tally("ai-billing"), near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// 1) الحساب النظري بالقيم المعتمدة (افتراض تخطيط وليس فاتورة)
{ const u = costUsd("gemini-2.5-flash", 3000, 300);
  t.ok("3000 in + 300 out = $0.00165", near(u, 0.00165), u); t.ok("= 0.462 DZD at 280", near(toDzd(u, 280), 0.462, 1e-9), toDzd(u, 280));
  t.ok("100 ops = 46.20 DZD", near(referenceCost(100).dzd, 46.2, 1e-6), referenceCost(100)); t.ok("1,000 ops = 462 DZD", near(referenceCost(1000).dzd, 462, 1e-6)); t.ok("10,000 ops = 4,620 DZD", near(referenceCost(10000).dzd, 4620, 1e-5));
  t.ok("avg 1.25 calls = 0.5775 DZD", near(referenceCost(1.25).dzd, 0.5775, 1e-6), referenceCost(1.25)); t.ok("3 calls = 1.386 DZD", near(referenceCost(3).dzd, 1.386, 1e-6));
  t.ok("USD for 100/1000/10000 = 0.165/1.65/16.5", near(referenceCost(100).usd, 0.165, 1e-7) && near(referenceCost(1000).usd, 1.65, 1e-6) && near(referenceCost(10000).usd, 16.5, 1e-5));
  t.eq("pricing table is exactly the approved one", PRICING_USD_PER_M["gemini-2.5-flash"], { in: 0.30, out: 2.50 }); t.eq("planning assumptions are labelled", [ASSUMED.input_tokens, ASSUMED.output_tokens], [3000, 300]);
  t.ok("unknown model has no price (never assumed equal)", costUsd("gemini-3.5-flash-lite", 3000, 300) === null);
}

const B = baseFrames({ seed: 1 }); let refN = 100;
const realText = (o = {}) => `Reçu de l'opération\nVERSEMENT ESPCES FOUKA\nBénéficiare 0012345678/45 MR TEST MERCHANT\nVERSEMENT 1500,00\nTAXE 30,00\nTOTAL 1530,00\nRéférence ${o.ref}\nDonneur d'ordre KARIM BENALI\nAdresse ${o.code ?? ""}`;
async function setup({ envExtra = {}, usage = { promptTokenCount: 3000, candidatesTokenCount: 300, totalTokenCount: 3300 }, status = 200 } = {}) {
  const env = await makeEnv({ live: true, env: { VISION_PROVIDER: "gemini", VISION_API_KEY: "test-key-not-real", ...envExtra } }), m = await seedMerchant(env), o = await newOrder(env, m), r = await driveBuyer(env, o.token, { method: "ccp" });
  const S = { env, m, o, ref: `310072 Z001 2026 12 20 1105 ${String(refN++).padStart(5, "0")} 1500,00`, gemini: [], code: null, usage, status };
  await env.ctx.setSetting("sys:ccp_require_visual", true); let n = 0;
  env.ctx.ocr = { read: async () => { const k = n++ % 3; return { text: k === 1 ? "ALGERIE POSTE" : realText({ code: S.code, ref: S.ref }), confidence: 0.9 }; } };
  env.fake.handler = async (url, init) => {
    if (!/generativelanguage/.test(url)) return [200, "{}"]; const body = JSON.parse(init.body); S.gemini.push({ url, parts: body.contents[0].parts, gen: body.generationConfig }); if (S.status !== 200) return [S.status, "{}"];
    const j = { slip_type: "versement", versement_amount: "1500,00", taxe: "30,00", total: "1530,00", beneficiary_account: "0012345678", beneficiary_key: "45", beneficiary_name: "MR TEST MERCHANT", donor_name: "KARIM BENALI", reference: S.ref, handwritten_code: S.code, confidence: 0.9, legible: true };
    return [200, JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }], ...(S.usage ? { usageMetadata: S.usage } : {}) })];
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

// 2) نجاح: استدعاء واحد بثلاثة إطارات، تسجيل فعلي، خصم واحد
{ const S = await setup(), r = await S.run();
  t.ok("verified end to end", r.order === "TRANSFER_CONFIRMED", { st: r.order, s: r.status, reasons: r.a?.[1]?.session?.result?.reasons });
  t.eq("exactly ONE Gemini request for the three frames", S.gemini.length, 1); t.eq("that request carries 3 images + 1 instruction", [S.gemini[0].parts.filter((p) => p.inline_data).length, S.gemini[0].parts.filter((p) => p.text).length], [3, 1]);
  t.ok("model id is the approved one and thinking is off", /gemini-2\.5-flash:generateContent/.test(S.gemini[0].url) && S.gemini[0].gen.thinkingConfig?.thinkingBudget === 0, S.gemini[0]);
  t.ok("no order/buyer data in the request", !/KARIM|BENALI|order|buyer/i.test(JSON.stringify(S.gemini[0].parts.filter((p) => p.inline_data).map((p) => Object.keys(p)))));
  const [u] = S.rows(); t.eq("one usage row", S.rows().length, 1);
  t.ok("row identity", u.application === "sabyor_verify" && u.feature === "ccp_receipt_analysis" && u.model_id === "gemini-2.5-flash" && u.attempt_number === 1 && /^aic_/.test(u.request_id) && u.order_id === S.o.id && u.status === "ok", u);
  t.ok("actual tokens from usageMetadata", u.input_tokens === 3000 && u.output_tokens === 300 && u.token_source === "provider", u);
  t.ok("actual provider cost $0.00165 / 0.462 DZD @280", near(u.provider_cost_usd, 0.00165) && u.exchange_rate === 280 && near(u.provider_cost_dzd, 0.462, 1e-9), u);
  t.ok("latency recorded", Number.isFinite(u.latency_ms) && u.latency_ms >= 0);
  t.eq("ONE charge, pending until posted", S.charges().map((c) => [c.units, c.status]), [[1, "pending"]]);
  t.ok("merchant charge on the call row is 0 until the unit is posted", u.merchant_charge === 0);
  await postCharges(S.env.ctx); t.eq("standalone: charge settles locally once", S.charges().map((c) => c.status), ["local"]); t.eq("merchant_charge recorded on the verified call", S.rows()[0].merchant_charge, 1);
  await postCharges(S.env.ctx); t.eq("second posting pass changes nothing", S.charges().length, 1);
  // إعادة التحليل بعد التحقق لا تولّد خصماً ثانياً ولا استدعاء جديداً
  const again = await S.env.call("POST", `/v1/pay/${S.o.token}/ccp/live/${r.sid}/analyze`); t.ok("re-analyze after verified: no second charge, no new Gemini call", S.charges().length === 1 && S.gemini.length === 1 && S.rows().length === 1, { s: again[0] });
  // محاولة إدراج خصم مكرر مباشرة (إعادة إرسال/Webhook مكرر): الفريد يمنعه
  await S.env.ctx.db.run("INSERT OR IGNORE INTO vf_charges (order_id,merchant_id,units,status,created_at) VALUES (?,?,1,'pending',?)", S.o.id, S.m.merchant_id ?? S.m.id, 1); t.eq("duplicate insert is ignored", S.charges().length, 1);
  let dup = false; try { await S.env.ctx.db.run("INSERT INTO vf_charges (order_id,merchant_id,units,status,created_at) VALUES (?,?,1,'pending',?)", S.o.id, 1, 1); } catch { dup = true; } t.ok("hard UNIQUE(order_id) at the database", dup);
  t.eq("units can only be 1 per order", (() => { try { S.env.raw.prepare("INSERT INTO vf_charges (order_id,merchant_id,units,created_at) VALUES ('x',1,2,1)").run(); return "accepted"; } catch { return "rejected"; } })(), "rejected");
}

// 3) إعادة التصوير: لا خصم؛ الاستدعاء مسجَّل؛ والسقف 3 لكل طلب
{ const S = await setup(), static3 = [B.full, B.full, B.full], seen = [];
  for (let i = 0; i < 4; i++) { const r = await S.run(static3); seen.push(r.status ?? r.start?.[0]); S.env.advance(1); }
  t.ok("recapture never charges", S.charges().length === 0 && S.env.q("SELECT state FROM vf_orders WHERE id=?", S.o.id).state === "PAYMENT_PENDING", { st: seen });
  t.eq("Gemini called at most 3 times for the order (4th analysis made no call)", S.gemini.length, 3); t.eq("every real attempt is logged with its number", S.rows().map((x) => x.attempt_number), [1, 2, 3]);
  t.ok("capped analysis did not touch the provider", S.gemini.length === S.rows().length);
  t.ok("(the call stays on the log even though no unit is charged)", S.rows().every((x) => x.merchant_charge === 0 && x.status === "ok"));
}

// 4) فشل المزوّد: لا خصم؛ لا أرقام مُفترضة؛ الفشل مسجَّل
{ const S = await setup({ status: 503 }), r = await S.run();
  t.ok("provider outage never verifies and never charges", r.order !== "TRANSFER_CONFIRMED" && S.charges().length === 0, { st: r.order });
  const [u] = S.rows(); t.ok("failed call logged without invented tokens or cost", u && u.status === "failed" && u.input_tokens === null && u.output_tokens === null && u.provider_cost_usd === null && u.provider_cost_dzd === null && u.token_source === "unreported", u);
  const s = await usageStats(S.env.ctx); t.ok("stats count it as failed, with no fabricated average cost", s.failed_calls === 1 && s.avg_cost_usd === null, s);
}

// 5) نجاح بلا usageMetadata: نُسجّل «غير مُبلَّغ» ولا نملأ 3000/300
{ const S = await setup({ usage: null }), r = await S.run(); const [u] = S.rows();
  t.ok("verified, but tokens not invented when the provider reports none", r.order === "TRANSFER_CONFIRMED" && u.input_tokens === null && u.token_source === "unreported" && u.provider_cost_usd === null, u);
  t.eq("charge still exactly one", S.charges().length, 1); t.eq("stats flag the unmetered call", (await usageStats(S.env.ctx)).calls_without_usage, 1);
}

// 6) استهلاك فعلي مختلف عن الافتراض يُحاسَب كما هو (بما فيه رموز التفكير كإخراج)
{ const S = await setup({ usage: { promptTokenCount: 4100, candidatesTokenCount: 250, thoughtsTokenCount: 50, totalTokenCount: 4400 } }); await S.run(); const [u] = S.rows(), want = (4100 * 0.30 + 300 * 2.5) / 1e6;
  t.ok("actual usage replaces the assumption (thoughts counted as output)", u.input_tokens === 4100 && u.output_tokens === 300 && near(u.provider_cost_usd, want) && near(u.provider_cost_dzd, want * 280, 1e-9), u);
  const s = await usageStats(S.env.ctx); t.ok("measured averages", s.avg_input_tokens === 4100 && s.avg_output_tokens === 300 && near(s.total_cost_usd, want) && s.verified_orders === 1 && near(s.cost_per_1000_verified_dzd, want * 280 * 1000, 1e-6), s);
}

// 7) نموذج غير مسعَّر لا يُستدعى، ولا يُستبدل تلقائياً
{ const S = await setup({ envExtra: { VISION_MODEL: "gemini-3.5-flash-lite" } }), r = await S.run();
  t.ok("an unpriced model is never called and never substituted", S.gemini.length === 0 && S.rows().length === 0 && r.order !== "TRANSFER_CONFIRMED", { calls: S.gemini.length });
}

// 8) فصل Verify عن بقية التطبيقات في الإحصاءات
{ const S = await setup(); await S.run(); await S.env.ctx.db.run("INSERT INTO vf_ai_usage (application,feature,model_id,request_id,order_id,merchant_id,attempt_number,exchange_rate,status,token_source,input_tokens,output_tokens,provider_cost_usd,provider_cost_dzd,created_at) VALUES ('design_studio','img','gemini-2.5-flash','aic_other','zz',9,1,280,'ok','provider',9999,9999,9,9,?)", S.env.ctx.now());
  const s = await usageStats(S.env.ctx); t.ok("another application's usage does not leak into Verify stats", s.calls === 1 && s.avg_input_tokens === 3000, s);
}

// 9) ترحيل الخصم إلى رصيد المنصة المركزي: موقَّع، مرة واحدة، وإعادة المحاولة عند الفشل دون تكرار
{ const S = await setup({ envExtra: { DEPLOYMENT: "integrated", PLATFORM_API_URL: "https://api.platform.test" } });
  await S.env.ctx.db.run("INSERT INTO vf_identity_links (provider,external_id,merchant_id,created_at) VALUES ('sabyor','t42',?,1)", S.o.merchant_id ?? S.env.q("SELECT merchant_id FROM vf_orders WHERE id=?", S.o.id).merchant_id);
  let posts = [], mode = 500; const old = S.env.fake.handler; S.env.fake.handler = async (url, init) => { if (/\/v1\/verify\/usage/.test(url)) { posts.push({ url, init }); return [mode, "{}"]; } return old(url, init); };
  const r = await S.run(); t.eq("verified", r.order, "TRANSFER_CONFIRMED"); t.eq("nothing posted before the job runs", posts.length, 0);
  t.eq("platform outage → still pending, retried later", [await postCharges(S.env.ctx), S.charges()[0].status], [0, "pending"]);
  S.env.advance(120); mode = 200; t.eq("recovered → posted once", [await postCharges(S.env.ctx), S.charges()[0].status], [1, "posted"]); t.eq("never posted again", await postCharges(S.env.ctx), 0);
  const last = posts.at(-1), body = JSON.parse(last.init.body); t.ok("signed body: event id bound to the order, sub, 1 unit", body.event_id === "chg_" + S.o.id && body.sub === "t42" && body.units === 1 && /^t=\d+,v1=[0-9a-f]{64}$/.test(last.init.headers["x-sabyor-signature"]), body);
  t.ok("no buyer data or image in the platform post", !/KARIM|BENALI|phone|image/i.test(last.init.body));
}
t.done();
