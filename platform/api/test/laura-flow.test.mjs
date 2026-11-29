/* دورة LAURA الكاملة على محرّك الـWorker: تحليل مبيعات ← الأكثر مبيعاً ← عرض مقترح ← انتظار الموافقة ← تنفيذ اللوحة ← تحقق من الحفظ، + البثّ التدريجي SSE.
   النموذج: محاكاة بروتوكولية محلية (ليست نموذجاً حقيقياً). التشغيل: node platform/api/test/laura-flow.test.mjs */
import { makeEnv, Tally } from "./_harness.mjs";
import { commerce } from "../src/modules/commerce.js"; import { carts } from "../src/modules/carts.js"; import { payments } from "../src/modules/payments.js"; import { wallet } from "../src/modules/wallet.js"; import { ads } from "../src/modules/ads.js"; import { laura } from "../src/modules/laura.js";
import { signActor } from "../src/laura/actor.js"; import { KEY } from "./_mock_llm.mjs";
const { ok, done } = Tally(); const SECRET = "actor-secret-0123456789abcdef";
const gem = (parts) => ({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20 } });
/* نموذج محاكى يدعم generateContent وstreamGenerateContent (SSE مقطّع عمداً في منتصف الأسطر): خطة ثابتة ← أدوات الجولة ← صياغة */
const state = { plan: [], streamCalls: 0, plainCalls: 0, fail: null };
const sse = (objs, split) => { const txt = objs.map((o) => "data: " + JSON.stringify(o) + "\r\n\r\n").join(""), enc = new TextEncoder(), bytes = enc.encode(txt); let i = 0; return new ReadableStream({ pull(c) { if (i >= bytes.length) return c.close(); c.enqueue(bytes.slice(i, i + split)); i += split; } }); };
const handler = async (url, init) => {
  const key = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))["x-goog-api-key"]; if (key !== KEY) return [401, { error: "bad" }];
  if (state.fail) return [state.fail, "boom"];
  const streaming = /streamGenerateContent/.test(url); streaming ? state.streamCalls++ : state.plainCalls++;
  const b = JSON.parse(init.body), last = b.contents[b.contents.length - 1], step = state.plan.shift() ?? { text: "تم." }, resp = step.calls ? gem(step.calls.map((c) => ({ functionCall: c }))) : gem([{ text: typeof step.text === "function" ? step.text(last) : step.text }]);
  if (!streaming) return [200, resp]; const parts = resp.candidates[0].content.parts, chunks = parts.flatMap((p) => p.text ? p.text.match(/.{1,6}/gs).map((t) => ({ candidates: [{ content: { role: "model", parts: [{ text: t }] } }] })) : [{ candidates: [{ content: { role: "model", parts: [p] } }] }]);
  chunks[chunks.length - 1].usageMetadata = resp.usageMetadata; return [200, "", {}, sse(chunks, 17)];
};
const E = makeEnv([commerce, carts, payments, wallet, ads, laura], { config: { LAURA_LLM_KEY: KEY, LAURA_ACTOR_SECRET: SECRET, LAURA_TIMEOUT_MS: "800", LAURA_WRITES: "on" } }); E.fake.handler = handler;
const { call, adm, tenant, clock } = E, A = await tenant("A"), nowS = () => Math.floor(clock.t / 1000);
await adm("PATCH", `/admin/tenants/${A.id}`, { settings: { origins: ["https://shop.example"] } });
await call("PUT", "/v1/catalog/products", { products: [{ slug: "honey", title: "عسل السدر", price: 2400, stock: 30, offers: [] }, { slug: "cream", title: "كريم", price: 1500, stock: 20, offers: [] }] }, A.key);
let seq = 0; const order = (items, o = {}) => ({ ref: "F-" + (2000 + ++seq), customer: { name: "أمين بن علي", phone: "0551234567" }, wilaya: "Alger", commune: "Kouba", dtype: "home", items, subtotal: items.reduce((s, i) => s + i.qty * i.price, 0), discount: 0, fee: 600, total: items.reduce((s, i) => s + i.qty * i.price, 0) + 600, ...o });
const [, pk] = await adm("POST", `/admin/tenants/${A.id}/keys`, { scopes: ["order:create"], mode: "pub" });
for (const o of [order([{ slug: "honey", qty: 2, price: 2400 }]), order([{ slug: "honey", qty: 1, price: 2400 }, { slug: "cream", qty: 1, price: 1500 }]), order([{ slug: "cream", qty: 1, price: 1500 }])]) await call("POST", "/v1/orders", o, pk.key, {}, { origin: "https://shop.example" });
const OW = async () => ({ "x-laura-actor": await signActor(SECRET, { sub: "u-owner", role: "owner", perms: ["*"], tid: A.id, iat: nowS() - 5, exp: nowS() + 300 }) });
const mkKey = async (scopes) => (await adm("POST", `/admin/tenants/${A.id}/keys`, { scopes }))[1].key; const wk = await mkKey(["laura:chat", "orders:read", "catalog:read", "catalog:write"]);
const chat = async (body, k = wk) => { clock.t += 6000; return call("POST", "/v1/laura/chat", { caps: ["client_exec"], lang: "ar", ...body }, k, {}, await OW()); };
const readSSE = async (r) => { const out = []; const rd = r.stream.getReader(), dec = new TextDecoder(); let buf = ""; for (;;) { const { done: d, value } = await rd.read(); if (d) break; buf += dec.decode(value, { stream: true }); } for (const blk of buf.split("\n\n")) { const m = /^event: (\w+)\ndata: (.*)$/s.exec(blk.trim()); if (m) out.push([m[1], JSON.parse(m[2])]); } return out; };

/* 1) top_products: تجميع حقيقي من بنود الطلبات */
state.plan = [{ calls: [{ name: "top_products", args: { period: "all", limit: 3 } }] }, { text: (l) => "التحليل: " + JSON.stringify(l.parts[0].functionResponse.response.result.products.map((p) => p.slug + ":" + p.units)) }];
let [s, b] = await chat({ message: "ما أكثر المنتجات مبيعاً؟" });
ok("top_products: عسل 3 وحدات ثم كريم 2 (من الطلبات الفعلية) مع العناوين", s === 200 && b.reply === 'التحليل: ["honey:3","cream:2"]' && b.tools[0].name === "top_products" && b.tools[0].ok, b);
/* 2) عرض: معلّق بلا تنفيذ، ثم موافقة ← أمر موقَّع للوحة، تقرير بما قرأته ← done بعد مطابقة الخادم */
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 2, price: 4300, free: 0 } }] }, { text: "اقترحتُ العرض وبانتظار موافقتك." }];
[s, b] = await chat({ message: "أنشئي عرضاً على عسل السدر" }); const P = b.pending?.[0];
ok("العرض: إجراء معلّق وحساس بملخّص واضح، لا تنفيذ", !!P && P.tool === "product_set_offer" && P.sensitive === true && /2 قطع بـ4300/.test(P.summary) && b.state === "awaiting_approval", b);
let [s2, d] = await call("POST", "/v1/laura/confirm", { id: P.id, approve: true }, wk, {}, await OW()); ok("الموافقة: أمر موقَّع للوحة (الخادم لا يكتب المنتجات)", s2 === 200 && d.state === "client_exec" && d.action.tool === "product_set_offer" && d.action.args.qty === 2, d);
[, d] = await call("POST", "/v1/laura/report", { id: P.id, ok: true, observed: { slug: "honey", qty: 2, price: 4000, free: 0, source: "store_file" } }, wk, {}, await OW()); ok("تقرير بسعر مختلف عمّا طُلب ← لا يُعدّ منفَّذاً (unverified)", d.state === "unverified" && d.verified === false, d);
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "cream", qty: 3, price: 4000, free: 1 } }] }, { text: "ok" }]; [, b] = await chat({ message: "عرض على الكريم" }); const P2 = b.pending[0];
await call("POST", "/v1/laura/confirm", { id: P2.id, approve: true }, wk, {}, await OW()); [, d] = await call("POST", "/v1/laura/report", { id: P2.id, ok: true, observed: { slug: "cream", qty: 3, price: 4000, free: 1, source: "store_file" } }, wk, {}, await OW());
ok("تقرير مطابق (من ملف المتجر المنشور) ← done مُتحقَّق", d.state === "done" && d.verified === true, d);
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 1, price: 100 } }] }, { text: "x" }]; [, b] = await chat({ message: "عرض غير صالح" }); ok("qty=1 مرفوض (عرض كمّية يبدأ من 2)", b.pending.length === 0 && /invalid_args/.test(JSON.stringify(b.tools)), b);
const ro = await mkKey(["laura:chat", "orders:read", "catalog:read"]); state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 2, price: 4300 } }] }, { text: "x" }]; [, b] = await chat({ message: "عرض" }, ro);
ok("مفتاح قراءة: أداة العرض غير متاحة ولا معلّق", b.pending.length === 0 && /!(forbidden|unknown_tool)/.test(b.tools.map((t) => t.name + (t.ok ? "" : "!" + t.code)).join()), b);

/* 3) البثّ التدريجي */
state.plan = [{ calls: [{ name: "top_products", args: { period: "all" } }] }, { text: "ملخّص التحليل: عسل السدر الأول بثلاث وحدات." }]; state.streamCalls = 0; state.plainCalls = 0;
{ const [s3, , h3, r] = await chat({ message: "حللي الأكثر مبيعاً", stream: true }); ok("stream:true ← text/event-stream", s3 === 200 && /text\/event-stream/.test(h3["Content-Type"] ?? "") && !!r.stream, h3);
  const ev = await readSSE(r), names = ev.map((e) => e[0]), deltas = ev.filter((e) => e[0] === "delta").map((e) => e[1].t), fin = ev.find((e) => e[0] === "final")?.[1];
  ok("أحداث بالترتيب: round ← tool ← step ← round ← delta… ← final", names[0] === "round" && names.indexOf("tool") < names.indexOf("step") && names.lastIndexOf("round") > names.indexOf("step") && names.indexOf("delta") > names.lastIndexOf("round") && names.at(-1) === "final", names);
  ok("النص يصل تدريجياً في عدة أجزاء ويساوي الردّ النهائي", deltas.length >= 4 && deltas.join("") === fin.reply && fin.reply.includes("عسل السدر"), { n: deltas.length, fin: fin?.reply });
  ok("خطوة الأداة تظهر قبل النص مع نتيجتها", ev.find((e) => e[0] === "step")[1].name === "top_products" && ev.find((e) => e[0] === "step")[1].ok === true);
  ok("استُعمل مسار التدفّق لدى المزوّد لا الطلب الكامل", state.streamCalls === 2 && state.plainCalls === 0, state); }
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 2, price: 4300 } }] }, { text: "بانتظار الموافقة." }];
{ const [, , , r] = await chat({ message: "عرض", stream: true }), ev = await readSSE(r); const pe = ev.find((e) => e[0] === "pending")?.[1], fin = ev.find((e) => e[0] === "final")[1];
  ok("البثّ: حدث pending بالإجراء المعلّق ونفسه في final (لا تنفيذ)", pe?.tool === "product_set_offer" && fin.pending[0].id === pe.id && fin.state === "awaiting_approval"); }
state.fail = 401; { const [, , , r] = await chat({ message: "x", stream: true }), ev = await readSSE(r), er = ev.find((e) => e[0] === "error")?.[1]; ok("فشل المزوّد أثناء البثّ ← حدث error مصنَّف بلا نصّ المزوّد", er?.code === "llm_auth" && !/boom/.test(JSON.stringify(ev)), ev); } state.fail = null;
{ const [s4] = await call("POST", "/v1/laura/chat", { message: "", stream: true }, wk, {}, await OW()); ok("رسالة فارغة مع stream ← 400 قبل بدء البثّ", s4 === 400, s4); }
{ const [s5, , , r5] = await call("POST", "/v1/laura/chat", { message: "x", stream: true }, ro, {}, {}); ok("بلا هوية موقَّعة: لا بثّ ولا بيانات (مرفوض كالعادة)", s5 >= 400 && !r5.stream, s5); }
state.plan = [{ text: "ردّ عادي." }]; [s, b] = await chat({ message: "مرحباً" }); ok("بلا stream: JSON عادي كما كان", s === 200 && b.reply === "ردّ عادي." && state.plainCalls > 0);
/* لغة الدارجة اللاتينية: ملخّص الموافقة بالعربية (لا الإنجليزية)؛ والفرنسية تبقى فرنسية */
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 2, price: 4300 } }] }, { text: "x" }]; [, b] = await chat({ message: "chhal 3andi lyoum, dirli 3ard 3la lawal", lang: undefined }); ok("دارجة لاتينية ← ملخّص عربي", /عرض على/.test(b.pending?.[0]?.summary ?? ""), b.pending);
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 2, price: 4300 } }] }, { text: "x" }]; [, b] = await chat({ message: "Analyse les ventes et crée une offre", lang: undefined }); ok("فرنسية ← ملخّص فرنسي", /Offre sur/.test(b.pending?.[0]?.summary ?? ""), b.pending);
done();
