/* توجيه الأدوات حسب النيّة + request_tools + كاش النتائج + تذييل اللغة الثابت البادئة. النموذج: نصّ مبرمج بروتوكولياً (ليس نموذجاً حقيقياً). */
import { makeEnv, Tally } from "./_harness.mjs";
import { commerce } from "../src/modules/commerce.js"; import { carts } from "../src/modules/carts.js"; import { payments } from "../src/modules/payments.js"; import { wallet } from "../src/modules/wallet.js"; import { ads } from "../src/modules/ads.js"; import { laura } from "../src/modules/laura.js";
import { signActor } from "../src/laura/actor.js"; import { KEY } from "./_mock_llm.mjs"; import { route, intents, GROUPS } from "../src/laura/router.js"; import { toOpenAIMessages } from "../src/laura/provider.js";
const { ok, done } = Tally(); const SECRET = "actor-secret-0123456789abcdef";
/* 1) نيّات متعددة اللغات */
const T = [["حلّلي مبيعات اليوم", ["sales"]], ["ما أكثر خمسة منتجات مبيعاً؟", ["sales", "products"]], ["قارني مبيعات هذا الأسبوع بالأسبوع الماضي", ["sales"]], ["ما المنتجات التي قاربت على النفاد؟", ["products"]], ["لماذا تراجعت المبيعات؟", ["sales"]],
  ["شوفيلي واش راهو يبيع مليح، وقارني مع الأسبوع لي فات، وقوليلي واش المنتجات لي لازم نركز عليهم", ["sales", "products"]], ["chhal bi3t lyoum w achno ahsen montaj?", ["sales", "products"]], ["Compare les ventes de cette semaine avec la semaine dernière", ["sales"]], ["Quels produits sont presque en rupture de stock ?", ["products"]],
  ["أكّدي الطلب E-7001", ["orders"]], ["كم رصيد المحفظة؟", ["payments"]], ["من هم أفضل زبائني؟", ["customers"]], ["كم سلة متروكة؟", ["carts"]], ["show my ad spend", ["ads"]], ["فعّلي وضع الصيانة", ["settings"]], ["شحال رسوم التوصيل لوهران؟", ["shipping"]], ["Quel est le bénéfice net ?", ["sales", "dashboard"]]];
for (const [q, exp] of T) { const g = intents(q); ok(`نيّة «${q.slice(0, 34)}» ⊇ ${exp.join("+")}`, exp.every((x) => g.includes(x)), g); }
ok("بلا تطابق: مجموعة أساسية صغيرة", route("مرحبا").names.size === 3 && route("مرحبا").reason === "core");
ok("متابعة قصيرة ترث نيّة الرسالة السابقة", route("وأمس؟", "قارني مبيعات هذا الأسبوع").reason === "followup" && route("وأمس؟", "قارني مبيعات هذا الأسبوع").groups.includes("sales"));
ok("كل أسماء المجموعات تشير لأدوات موجودة", await import("../src/laura/tools.js").then((m) => Object.values(GROUPS).flat().every((n) => m.TOOLS.some((t) => t.name === n))));
/* 2) المحرّك: التعريفات المُرسَلة حسب النيّة، request_tools شبكة أمان */
const state = { plan: [], seen: [] };
const gem = (parts) => ({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 10 } });
const E = makeEnv([commerce, carts, payments, wallet, ads, laura], { config: { LAURA_LLM_KEY: KEY, LAURA_ACTOR_SECRET: SECRET, LAURA_TIMEOUT_MS: "800", LAURA_WRITES: "on" } });
E.fake.handler = async (url, init) => { const b = JSON.parse(init.body); state.seen.push({ tools: (b.tools?.[0]?.functionDeclarations ?? []).map((d) => d.name), system: b.systemInstruction.parts[0].text, last: b.contents.at(-1) }); const st = state.plan.shift() ?? { text: "تم." }; return [200, gem(st.calls ? st.calls.map((c) => ({ functionCall: c })) : [{ text: st.text }])]; };
const { call, adm, tenant, clock } = E, A = await tenant("A"), nowS = () => Math.floor(clock.t / 1000);
await call("PUT", "/v1/catalog/products", { products: [{ slug: "honey", title: "عسل", price: 2400, stock: 30, offers: [] }] }, A.key);
const OW = async () => ({ "x-laura-actor": await signActor(SECRET, { sub: "o", role: "owner", perms: ["*"], tid: A.id, iat: nowS() - 5, exp: nowS() + 240 }) });
const chat = async (message, o = {}) => { clock.t += 6000; state.seen = []; return call("POST", "/v1/laura/chat", { message, caps: ["client_exec"], ...o }, A.key, {}, await OW()); };
state.plan = [{ text: "ok" }]; let [, b] = await chat("حلّلي مبيعات اليوم");
ok("«مبيعات»: تعريفات أقل من نصف الأدوات (≤ 8 مع request_tools) وتحوي sales_summary", state.seen[0].tools.length <= 8 && state.seen[0].tools.includes("sales_summary") && state.seen[0].tools.includes("request_tools") && !state.seen[0].tools.includes("wallet_summary"), state.seen[0].tools);
ok("توجيه ملحوظ في الردّ (route/tools_sent/رموز)", JSON.stringify(b.llm.route) === '["sales"]' && b.llm.tools_sent === state.seen[0].tools.length && b.llm.in_tokens === 50, b.llm);
state.plan = [{ text: "ok" }]; [, b] = await chat("كم رصيد المحفظة؟"); ok("«محفظة»: wallet_summary مُرسَلة وsales_compare غير مُرسَلة", state.seen[0].tools.includes("wallet_summary") && !state.seen[0].tools.includes("sales_compare"), state.seen[0].tools);
/* خطأ التوجيه: السؤال عن المبيعات لكن النموذج يحتاج أداة المحفظة ← request_tools ثم الأداة */
state.plan = [{ calls: [{ name: "request_tools", args: { groups: ["payments"] } }] }, { calls: [{ name: "wallet_summary", args: {} }] }, { text: "الرصيد جاهز." }]; [, b] = await chat("حلّلي مبيعات اليوم");
ok("request_tools: الجولة التالية تعرض أدوات المجموعة المطلوبة ثم تنفَّذ الأداة فعلاً", state.seen.length === 3 && !state.seen[0].tools.includes("wallet_summary") && state.seen[1].tools.includes("wallet_summary") && b.tools.some((s) => s.name === "wallet_summary" && s.ok) && b.reply === "الرصيد جاهز.", [state.seen.map((x) => x.tools.length), b.tools]);
state.plan = [{ calls: [{ name: "request_tools", args: { groups: ["bogus", 5] } }] }, { text: "x" }]; [, b] = await chat("حلّلي مبيعات اليوم"); ok("request_tools بمجموعة غير موجودة: لا أدوات جديدة ولا خطأ", b.state === "done" && state.seen[1].tools.length === state.seen[0].tools.length, state.seen.map((x) => x.tools.length));
/* الصلاحيات لم تتغيّر: أداة غير مُرسَلة لكن مُتاحة لا تُنفَّذ إلا بصلاحياتها؛ ومفتاح ضيّق لا يراها حتى بـrequest_tools */
const narrow = (await adm("POST", `/admin/tenants/${A.id}/keys`, { scopes: ["laura:chat", "orders:read"] }))[1].key;
state.plan = [{ calls: [{ name: "request_tools", args: { groups: ["payments"] } }] }, { calls: [{ name: "wallet_summary", args: {} }] }, { text: "x" }]; clock.t += 6000; state.seen = []; [, b] = await call("POST", "/v1/laura/chat", { message: "حلّلي مبيعات اليوم" }, narrow, {}, await OW());
ok("مفتاح ضيّق: request_tools لا يمنح أداة خارج نطاقه (الأداة محجوبة)", !state.seen[1]?.tools.includes("wallet_summary") && b.tools.some((s) => s.name === "wallet_summary" && s.ok === false), [state.seen.map((x) => x.tools.length), b.tools]);
/* 3) تذييل اللغة: system ثابت، والتذييل متغيّر */
state.plan = [{ text: "ok" }]; await chat("حلّلي مبيعات اليوم"); const s1 = state.seen[0].system; state.plan = [{ text: "ok" }]; await chat("Compare les ventes de cette semaine"); const s2 = state.seen[0].system;
ok("gemini: system الأساسي ثابت بين اللغات والتذييل يضيف اللغة", s2.startsWith(s1.split("\nConversation language")[0].split("\nUI language")[0].trim()) && /Conversation language: French/.test(s2) && /Conversation language: Arabic/.test(s1));
{ const m = toOpenAIMessages("SYS", [{ role: "user", parts: [{ text: "سؤال" }] }, { role: "model", parts: [{ functionCall: { name: "a", args: {} } }] }, { role: "user", parts: [{ functionResponse: { name: "a", response: { r: 1 } } }] }], "Conversation language: French."); ok("openai: system بلا تغيير والتذييل على آخر رسالة مستخدم (يثبت عبر الجولات)", m[0].content === "SYS" && m[1].content.endsWith("[Conversation language: French.]") && !m.at(-1).content.includes("French"), m); }
/* 4) كاش النتائج */
state.plan = [{ calls: [{ name: "top_products", args: { period: "7d" } }] }, { text: "a" }]; [, b] = await chat("أكثر المنتجات مبيعاً"); const first = b.tools.find((s) => s.name === "top_products");
state.plan = [{ calls: [{ name: "top_products", args: { period: "7d" } }] }, { text: "b" }]; [, b] = await chat("أكثر المنتجات مبيعاً"); const second = b.tools.find((s) => s.name === "top_products");
ok("كاش: الاستدعاء نفسه خلال 45ث يُخدَم من الكاش", !first.cached && second.cached === true, [first, second]);
state.plan = [{ calls: [{ name: "top_products", args: { period: "7d" } }] }, { text: "c" }]; [, b] = await chat("أكثر المنتجات مبيعاً الآن"); ok("كاش: «الآن/مباشر» يتجاوز الكاش", !b.tools.find((s) => s.name === "top_products").cached);
state.plan = [{ calls: [{ name: "top_products", args: { period: "30d" } }] }, { text: "d" }]; [, b] = await chat("أكثر المنتجات مبيعاً"); ok("كاش: فترة مختلفة = مفتاح مختلف (لا إعادة استعمال لفترة أخرى)", !b.tools.find((s) => s.name === "top_products").cached);
clock.t += 60000; state.plan = [{ calls: [{ name: "top_products", args: { period: "7d" } }] }, { text: "e" }]; [, b] = await chat("أكثر المنتجات مبيعاً"); ok("كاش: بعد انتهاء المدة (45ث) تُجلب بيانات جديدة", !b.tools.find((s) => s.name === "top_products").cached);
/* بعد تنفيذ كتابة (موافقة) يُمسح الكاش */
state.plan = [{ calls: [{ name: "top_products", args: { period: "7d" } }] }, { text: "f" }]; await chat("أكثر المنتجات مبيعاً");
state.plan = [{ calls: [{ name: "product_set_offer", args: { slug: "honey", qty: 2, price: 4300 } }] }, { text: "p" }]; [, b] = await chat("أنشئي عرضاً على العسل"); const P = b.pending[0];
await call("POST", "/v1/laura/confirm", { id: P.id, approve: true }, A.key, {}, await OW());
state.plan = [{ calls: [{ name: "top_products", args: { period: "7d" } }] }, { text: "g" }]; [, b] = await chat("أكثر المنتجات مبيعاً"); ok("كاش: يُمسح للمتجر بعد تنفيذ كتابة", !b.tools.find((s) => s.name === "top_products").cached);
done();
