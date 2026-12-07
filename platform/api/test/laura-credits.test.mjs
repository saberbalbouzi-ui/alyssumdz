/* أرصدة LAURA: خصم بعد النجاح فقط، idempotency، رصيد غير كافٍ، لا سالب، احتياطي بلا رسم إضافي، عزل المتاجر، تقرير الربحية. النموذج مبرمج بروتوكولياً. */
import { makeEnv, Tally } from "./_harness.mjs";
import { commerce } from "../src/modules/commerce.js"; import { carts } from "../src/modules/carts.js"; import { payments } from "../src/modules/payments.js"; import { wallet } from "../src/modules/wallet.js"; import { ads } from "../src/modules/ads.js"; import { laura } from "../src/modules/laura.js";
import { signActor } from "../src/laura/actor.js"; import { KEY } from "./_mock_llm.mjs"; import { classify, llmCostUsd, COSTS, PACKAGES } from "../src/laura/credits.js";
const { ok, done } = Tally(); const SECRET = "actor-secret-0123456789abcdef";
ok("تسعير: 1 رصيد=0.01$ والباقات الأربع والتكاليف 1/2/3/5", COSTS.simple === 1 && COSTS.medium === 2 && COSTS.compound === 3 && COSTS.deep === 5 && PACKAGES.map((p) => p.credits + ":" + p.usd).join() === "500:5,1200:10,3000:25,7000:50");
ok("تصنيف: 0/1 أداة بسيط، مقارنة أو 2 متوسط، 3–4 مركّب، ≥5 عميق", classify([], 1).op_class === "simple" && classify([{ name: "a" }], 2).op_class === "simple" && classify([{ name: "sales_compare" }], 2).op_class === "medium" && classify([{ name: "a" }, { name: "b" }], 2).op_class === "medium" && classify([{}, {}, {}], 3).op_class === "compound" && classify([{}, {}, {}, {}, {}], 4).op_class === "deep");
ok("تكلفة 120b: 1000 دخل+100 خرج = 0.00040100$", llmCostUsd([{ model: "openai/gpt-oss-120b", in: 1000, out: 100 }]) === 0.000401 && llmCostUsd([{ model: "unknown", in: 1, out: 1 }]) === null);
const st = { plan: [], fail: false, seen: 0 };
const gem = (parts) => ({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 10 } });
const E = makeEnv([commerce, carts, payments, wallet, ads, laura], { config: { LAURA_LLM_KEY: KEY, LAURA_ACTOR_SECRET: SECRET, LAURA_TIMEOUT_MS: "800", LAURA_CREDITS: "on" } });
E.fake.handler = async () => { st.seen++; if (st.fail) return [500, "boom"]; const p = st.plan.shift() ?? { text: "تم." }; return [200, gem(p.calls ? p.calls.map((c) => ({ functionCall: c })) : [{ text: p.text }])]; };
const { call, adm, tenant, clock } = E, A = await tenant("A"), B = await tenant("B"), nowS = () => Math.floor(clock.t / 1000);
const OW = async (t) => ({ "x-laura-actor": await signActor(SECRET, { sub: "o" + t.id, role: "owner", perms: ["*"], tid: t.id, iat: nowS() - 5, exp: nowS() + 240 }) });
const chat = async (t, message, req_id) => { clock.t += 6000; return call("POST", "/v1/laura/chat", { message, ...(req_id ? { req_id } : {}) }, t.key, {}, await OW(t)); };
const bal = async (t) => (await call("GET", "/v1/laura/credits", null, t.key, {}, await OW(t)))[1];
const grant = (t, credits, ref) => adm("POST", `/admin/tenants/${t.id}/laura-credits`, { credits, ref });
/* رصيد صفر */
let [s, b] = await chat(A, "حلّلي مبيعات اليوم", "req-aaaa-0001"); ok("رصيد صفر ← 402 insufficient_credits قبل أي نموذج", s === 402 && b.error?.code === "insufficient_credits" && st.seen === 0, [s, b, st.seen]);
let g = await grant(A, 500, "pay-0001"); ok("منح 500 رصيد", g[0] === 200 && g[1].balance === 500, g);
g = await grant(A, 500, "pay-0001"); ok("منح بنفس ref لا يتكرر", g[1].duplicate === true && g[1].balance === 500);
ok("منح غير صالح مرفوض", (await grant(A, -5, "pay-0002"))[0] === 400 && (await grant(A, 1.5, "pay-0003"))[0] === 400);
ok("لا رصيد مشترك: المتجر B ما زال 0", (await bal(B)).balance === 0);
/* خصم بسيط */
st.plan = [{ text: "مرحباً" }]; [s, b] = await chat(A, "مرحبا", "req-aaaa-0002"); ok("استعلام بسيط يخصم 1 ويُرجع credits", s === 200 && b.credits.charged === 1 && b.credits.balance === 499 && b.credits.op_class === "simple", b.credits);
/* idempotency: نفس req_id ← الردّ المحفوظ بلا نموذج ولا خصم */
const seen0 = st.seen; [s, b] = await chat(A, "مرحبا", "req-aaaa-0002"); ok("إعادة الإرسال: بلا استدعاء نموذج ولا خصم، الردّ نفسه", s === 200 && b.replayed === true && b.credits.charged === 0 && b.credits.balance === 499 && st.seen === seen0 && b.reply === "مرحباً", b);
/* مركّب: 3 أدوات */
st.plan = [{ calls: [{ name: "sales_summary", args: { period: "7d" } }, { name: "top_products", args: { period: "7d" } }, { name: "orders_stats", args: {} }] }, { text: "ملخص" }]; [s, b] = await chat(A, "ملخصاً لأداء المتجر", "req-aaaa-0003"); ok("تحليل مركب (3 أدوات) يخصم 3", s === 200 && b.credits.charged === 3 && b.credits.op_class === "compound" && b.credits.balance === 496, b.credits);
/* فشل النموذج لا يخصم */
st.fail = true; const b0 = (await bal(A)).balance; [s, b] = await chat(A, "حلّلي مبيعات اليوم", "req-aaaa-0004"); st.fail = false; ok("فشل النموذج: خطأ بلا خصم", s >= 500 && (await bal(A)).balance === b0, [s, b]);
const [, lg] = await call("GET", "/v1/laura/credits", null, A.key, {}, await OW(A)); ok("سجل الفشل مُسجَّل بلا أرصدة", lg.log.some((x) => x.kind === "fail" && x.credits === 0 && x.status === "failed"));
/* إعادة المحاولة بعد الفشل بنفس req_id تنجح وتخصم مرة واحدة */
st.plan = [{ text: "ok" }]; [s, b] = await chat(A, "حلّلي مبيعات اليوم", "req-aaaa-0004"); ok("إعادة المحاولة بنفس req_id بعد فشل: تنجح وتخصم مرة واحدة", s === 200 && b.credits.charged === 1 && (await bal(A)).balance === b0 - 1);
/* لا رصيد سالب: رصيد 1 وعملية مركّبة تخصم المتاح فقط */
await adm("POST", `/admin/tenants/${B.id}/laura-credits`, { credits: 1, ref: "pay-b-1" }); st.plan = [{ calls: [{ name: "sales_summary", args: {} }, { name: "top_products", args: {} }, { name: "orders_stats", args: {} }] }, { text: "x" }];
[s, b] = await chat(B, "ملخصاً لأداء المتجر", "req-bbbb-0001"); ok("رصيد 1 وتكلفة 3: يخصم المتاح فقط ولا سالب", s === 200 && b.credits.charged === 1 && b.credits.balance === 0 && b.credits.partial === true, b.credits);
[s, b] = await chat(B, "مرحبا", "req-bbbb-0002"); ok("بعد النفاد: 402", s === 402);
/* عزل */
ok("رصيد A لم يتأثر بمتجر B", (await bal(A)).balance === b0 - 1 && (await bal(B)).balance === 0);
const lb = (await call("GET", "/v1/laura/credits", null, B.key, {}, await OW(B)))[1]; ok("سجل B لا يحوي عمليات A", lb.log.every((x) => !x.req_id.startsWith("req-aaaa")));
/* ربحية */
const [, rp] = await call("GET", "/v1/laura/credits/report", null, A.key, {}, await OW(A)); ok("تقرير: الإيراد=أرصدة×0.01، الهامش null عند جهل التكلفة/تكاليف تشغيلية", rp.revenue_usd > 0 && rp.gross_margin_final_pct === null && rp.operating_costs_included === false && rp.gross_margin_model_only_pct === null, rp);
/* بدون LAURA_CREDITS: لا فرض ولا خصم */
const E2 = makeEnv([commerce, carts, payments, wallet, ads, laura], { config: { LAURA_LLM_KEY: KEY, LAURA_ACTOR_SECRET: SECRET, LAURA_TIMEOUT_MS: "800" } }); E2.fake.handler = E.fake.handler;
const C = await E2.tenant("C"); st.plan = [{ text: "hi" }]; const [s2, b2] = await E2.call("POST", "/v1/laura/chat", { message: "مرحبا" }, C.key, {}, { "x-laura-actor": await signActor(SECRET, { sub: "o", role: "owner", perms: ["*"], tid: C.id, iat: Math.floor(E2.clock.t / 1000) - 5, exp: Math.floor(E2.clock.t / 1000) + 240 }) });
ok("افتراضياً (LAURA_CREDITS غير مفعّل): يعمل بلا رصيد ولا خصم", s2 === 200 && b2.credits.charged === 0 && b2.credits.enforced === false, b2.credits);
/* احتياطي: الأساسي يفشل ← qwen؛ الرسم نفسه (1) والتكلفة بسعر النموذج الفعلي */
{ const E3 = makeEnv([commerce, carts, payments, wallet, ads, laura], { config: { LAURA_PROVIDER: "openai", LAURA_LLM_KEY: "k", LAURA_MODEL: "openai/gpt-oss-120b", LAURA_FALLBACK_MODEL: "qwen/qwen3.8-27b", LAURA_ACTOR_SECRET: SECRET, LAURA_TIMEOUT_MS: "800", LAURA_CREDITS: "on" } }), seenM = [];
  E3.fake.handler = async (u, init) => { const m = JSON.parse(init.body).model; seenM.push(m); return m.startsWith("openai/") ? [500, "down"] : [200, { choices: [{ message: { role: "assistant", content: "جاهز" }, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 100 } }]; };
  const D = await E3.tenant("D"); await E3.adm("POST", `/admin/tenants/${D.id}/laura-credits`, { credits: 10, ref: "pay-d-1" }); const t = Math.floor(E3.clock.t / 1000);
  const [s3, b3] = await E3.call("POST", "/v1/laura/chat", { message: "مرحبا", req_id: "req-dddd-0001" }, D.key, {}, { "x-laura-actor": await signActor(SECRET, { sub: "o", role: "owner", perms: ["*"], tid: D.id, iat: t - 5, exp: t + 240 }) });
  const [, l3] = await E3.call("GET", "/v1/laura/credits", null, D.key, {}, { "x-laura-actor": await signActor(SECRET, { sub: "o", role: "owner", perms: ["*"], tid: D.id, iat: t - 5, exp: t + 240 }) }); const row = l3.log.find((x) => x.kind === "charge");
  ok("احتياطي: ينجح بخصم 1 فقط (بلا رسم إضافي) ويسجّل النموذج الاحتياطي وتكلفته الفعلية", s3 === 200 && b3.credits.charged === 1 && b3.llm.fell_back === true && row.model === "qwen/qwen3.8-27b" && row.fell_back === 1 && Math.abs(row.cost_usd - 0.0012) < 1e-9 && l3.balance === 9, [s3, b3.credits, row, seenM]); }
process.exit(done() ? 0 : 1);
