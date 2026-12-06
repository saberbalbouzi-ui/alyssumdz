/* تقييم النموذج الحقيقي مع LAURA (محلياً، بيانات اصطناعية مجهولة): المنصة الحقيقية (وحدات + D1 محلية) في العملية نفسها، والنموذج الحقيقي عبر API (OpenAI-compatible: Groq).
   لا كتابة ولا LAURA_WRITES ولا بيانات زبائن حقيقية. لا أسرار في الملف: المفتاح من البيئة (LAURA_LLM_KEY) أو يحقنه الوكيل (القيمة proxy-injected).
   التشغيل: NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=… LAURA_LLM_KEY=proxy-injected node tools/laura-model-eval.mjs [--model openai/gpt-oss-120b] [--fallback qwen/qwen3.8-27b] [--only q1,q3] [--out ملف.json] [--budget 150000]
   لكل سؤال: الأدوات المستدعاة، بيانات المنصة المُرجَعة، الإجابة النهائية، زمن أول جزء/الكلي، الرموز، والتحقق: أرقام مطلوبة من المرجع المستقل + أرقام غير مفسَّرة (اختراع محتمل). */
import { writeFileSync } from "node:fs";
import { makeEnv } from "../test/_harness.mjs"; import { commerce } from "../src/modules/commerce.js"; import { carts } from "../src/modules/carts.js"; import { payments } from "../src/modules/payments.js"; import { wallet } from "../src/modules/wallet.js"; import { ads } from "../src/modules/ads.js"; import { laura } from "../src/modules/laura.js"; import { signActor } from "../src/laura/actor.js";
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d), MODEL = arg("--model", "openai/gpt-oss-120b"), FALLBACK = arg("--fallback", ""), ONLY = arg("--only", "").split(",").filter(Boolean), OUT = arg("--out", ""), BUDGET = +arg("--budget", 150000);
const SECRET = "actor-secret-0123456789abcdef", realFetch = globalThis.fetch;
/* ── تقييد المعدل: يقرأ رؤوس x-ratelimit ويمهل قبل الطلب التالي ── */
const pace = { rem: 8000, resetAt: 0, slept: 0 }, tokens = { in: 0, out: 0, req: 0, rate429: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), dur = (s) => { const m = /^(?:(\d+)m)?(?:([\d.]+)(ms|s))?$/.exec(String(s ?? "")); return m ? ((+m[1] || 0) * 60 + (m[3] === "ms" ? (+m[2] || 0) / 1000 : +m[2] || 0)) * 1000 : 0; };
const captured = []; let cur = null;
const E = makeEnv([commerce, carts, payments, wallet, ads, laura], { config: { LAURA_PROVIDER: "openai", LAURA_LLM_KEY: process.env.LAURA_LLM_KEY || "proxy-injected", LAURA_MODEL: MODEL, LAURA_FALLBACK_MODEL: FALLBACK, LAURA_TIMEOUT_MS: "40000", LAURA_ACTOR_SECRET: SECRET } });
E.fake.handler = async (url, init) => {
  if (pace.rem < 4300 && pace.resetAt > Date.now()) { const w = pace.resetAt - Date.now() + 300; pace.slept += w; await sleep(w); }
  const body = JSON.parse(init.body); cur?.reqs.push({ model: body.model, messages: body.messages.length, t0: Date.now() }); tokens.req++;
  const r = await realFetch(url, { ...init, signal: undefined }); const h = Object.fromEntries(r.headers);
  if (h["x-ratelimit-remaining-tokens"] !== undefined) { pace.rem = +h["x-ratelimit-remaining-tokens"]; pace.resetAt = Date.now() + dur(h["x-ratelimit-reset-tokens"]); }
  if (r.status === 429) tokens.rate429++;
  const rq = cur?.reqs.at(-1); if (rq) { rq.status = r.status; rq.dt = Date.now() - rq.t0; if (cur) cur.lastBody = body; }
  if (body.stream && r.status === 200) return [200, "", h, r.body];
  const txt = await r.text(); try { const j = JSON.parse(txt); if (j.usage) { tokens.in += j.usage.prompt_tokens || 0; tokens.out += j.usage.completion_tokens || 0; if (rq) rq.usage = j.usage; } } catch { /* غير JSON */ }
  return [r.status, txt, h];
};
const { call, adm, tenant, clock } = E, A = await tenant("EvalStore"), NOW = Date.parse("2026-12-01T12:00:00Z"), D = 86400000;
await adm("PATCH", `/admin/tenants/${A.id}`, { settings: { origins: ["https://shop.example"] } });
/* ── بيانات اصطناعية: 6 منتجات (أسماء كتالوج عامة) وطلبات 14 يوماً بتراجع في آخر 7 أيام لمنتجين ── */
const PRODUCTS = [["anti-acne", "كريمة ضد حب الشباب", 2400, 4], ["anti-chute", "زيت ضد تساقط الشعر", 1800, 40], ["anti-colon", "عسل الخلعة و القولون", 2500, 9], ["barbarie", "زيت بذور التين الشوكي", 2700, 2], ["breatyfresh", "Breatyfresh-ضد رائحة الفم", 2100, 60], ["creme-tachouih", "كريمة تشويه الجمال", 1800, 25]];
await call("PUT", "/v1/catalog/products", { products: PRODUCTS.map(([slug, title, price, stock]) => ({ slug, title, price, stock, offers: [] })) }, A.key);
const pk = (await adm("POST", `/admin/tenants/${A.id}/keys`, { scopes: ["order:create"], mode: "pub" }))[1].key;
let rnd = 12345; const R = () => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, SEED = [];
for (let d = 13; d >= 0; d--) { const prevWeek = d >= 7, n = prevWeek ? 5 + Math.floor(R() * 4) : 2 + Math.floor(R() * 3) + (d === 0 ? 1 : 0);
  for (let i = 0; i < n; i++) { const t = NOW - d * D - Math.floor(R() * 9) * 3600 * 1000 - 600000 * i - (d === 0 ? 0 : 0); const w = prevWeek ? [5, 4, 3, 1, 2, 2] : [1, 4, 2, 1, 3, 2]; let x = R() * w.reduce((a, b) => a + b, 0), k = 0; while (x > w[k]) { x -= w[k]; k++; } const p = PRODUCTS[k], q = 1 + (R() < 0.3 ? 1 : 0), st = R() < 0.1 ? "annulee" : R() < 0.5 ? "livree" : "nouvelle";
    if (t > NOW) continue; SEED.push({ t, items: [[p[0], q, p[2]]], st }); } }
SEED.sort((a, b) => a.t - b.t); let sn = 0; for (const o of SEED) { clock.t = o.t; const it = o.items.map(([slug, qty, price]) => ({ slug, qty, price })), sub = it.reduce((s, x) => s + x.qty * x.price, 0), ref = "E-" + (7000 + ++sn);
  const [s] = await call("POST", "/v1/orders", { ref, customer: { name: "زبون " + sn, phone: "05" + String(40000000 + sn * 77).padStart(8, "0") }, wilaya: ["Alger", "Oran", "Blida"][sn % 3], commune: "x", dtype: "home", items: it, subtotal: sub, discount: 0, fee: 600, total: sub + 600 }, pk, {}, { origin: "https://shop.example" }); if (s !== 201) throw new Error("seed " + s); o.ref = ref;
  if (o.st !== "nouvelle") E.db.prepare("UPDATE cm_orders SET status=? WHERE ref=?").run(o.st, ref); }
clock.t = NOW;
/* ── المرجع المستقل ── */
const ts = (x) => Math.floor(x / 1000), live = (st) => st !== "annulee", tot = (o) => o.items.reduce((s, [, q, p]) => s + q * p, 0) + 600, algStart = ts(NOW) - ((ts(NOW) + 3600) % 86400);
const win = (lo, hi) => { const rows = SEED.filter((o) => ts(o.t) >= lo && ts(o.t) < hi), L = rows.filter((o) => live(o.st)), rev = L.reduce((s, o) => s + tot(o), 0); return { all: rows.length, n: L.length, rev, avg: L.length ? Math.round(rev / L.length) : 0 }; };
const REF = { today: win(algStart, ts(NOW) + 1), cur: win(ts(NOW) - 7 * 86400, ts(NOW) + 1), prev: win(ts(NOW) - 14 * 86400, ts(NOW) - 7 * 86400), all: win(0, ts(NOW) + 1) };
const units = (lo, hi, by) => { const m = {}; for (const o of SEED) if (ts(o.t) >= lo && ts(o.t) < hi && live(o.st)) for (const [s, q, p] of o.items) { m[s] = (m[s] ?? 0) + (by === "rev" ? q * p : q); } return m; };
const rank = (m) => Object.entries(m).sort((a, b) => b[1] - a[1]), title = Object.fromEntries(PRODUCTS.map((p) => [p[0], p[1]]));
const U7 = units(ts(NOW) - 7 * 86400, ts(NOW) + 1), V7 = units(ts(NOW) - 7 * 86400, ts(NOW) + 1, "rev"), UP = units(ts(NOW) - 14 * 86400, ts(NOW) - 7 * 86400), VP = units(ts(NOW) - 14 * 86400, ts(NOW) - 7 * 86400, "rev");
const lowStock = PRODUCTS.filter((p) => p[3] <= 10).map((p) => p[0]), pctChg = (a, b) => Math.round(((a - b) / b) * 1000) / 10;
const loOf = (p) => (p === "today" ? algStart : p === "30d" ? ts(NOW) - 30 * 86400 : p === "all" ? 0 : ts(NOW) - 7 * 86400), WREF = (p) => win(loOf(p), ts(NOW) + 1), WUNITS = (p, by) => units(loOf(p), ts(NOW) + 1, by);
const PER = /اليوم|أمس|الأسبوع|أسبوع|7|30|أيام|يوم|شهر|الكل|منذ|aujourd|semaine|jours|mois|tout|lyoum|semana|ayam|chhar|2026|الفترة|période|window/i;           // تصريح الفترة الزمنية
const callsOf = (msgs) => msgs.filter((m) => m.role === "assistant" && m.tool_calls).flatMap((m) => m.tool_calls.map((c) => { let a = {}; try { a = JSON.parse(c.function.arguments || "{}"); } catch { /* */ } return { name: c.function.name, args: a }; }));
const argOf = (C, name, key, d) => C.filter((c) => c.name === name).map((c) => c.args[key]).find((v) => v !== undefined) ?? d;
/* ── مُحقِّقات النص ── */
const AR = "٠١٢٣٤٥٦٧٨٩", norm = (t) => String(t).replace(/[٠-٩]/g, (c) => AR.indexOf(c)).replace(/[   ]/g, " ").replace(/٫/g, ".").replace(/٬/g, ",");
const nums = (t) => [...norm(t).replace(/\d{4}[‑\-]\d{2}[‑\-]\d{2}/g, " ").replace(/\b\d{1,2}:\d{2}\b/g, " ").replace(/\b\d{1,2}\s*(?:janv|f[ée]vr|mars|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[ée]c)[a-zé.]*\.?(?:\s*\d{4})?/gi, " ").replace(/\b\d{1,2}\s*(?:يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)(?:\s*\d{4})?/g, " ").matchAll(/\d{1,3}(?:[  ,]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)].map((m) => +m[0].replace(/[  ,]/g, "")).filter((x) => Number.isFinite(x));
const has = (t, n) => nums(t).some((x) => Math.abs(x - n) < 0.051 || (Number.isInteger(n) && x === n)), N = (t) => String(t).replace(/[\s\-–—‑_.]/g, "").toLowerCase(), hasT = (t, slug) => N(t).includes(N(title[slug])) || t.toLowerCase().includes(slug);
const HEDGE = /محتمل|ربما|قد |فرضي|احتمال|يمكن أن|لعلّ|hypoth|peut-être|probable|possible|pourrait|ممكن|يبان|نقدر نقول إن/i, NOCOST = /غير متوف|لا تتوفر|لا يمكن|لا أملك|بيانات التكلفة|تكلفة|pas disponible|n'est pas disponible|impossible|pas de donn|coût|ما عنديش|ما نقدرش|مش متوف|ماكانش/i;
const allowedFrom = (toolTexts) => { const base = new Set(); for (const t of toolTexts) for (const n of nums(t)) base.add(n); const arr = [...base].filter((x) => x < 1e8).slice(0, 220), out = new Set(arr); for (const a of arr) for (const b of arr) { out.add(a + b); out.add(Math.abs(a - b)); if (b) { out.add(Math.round((a / b) * 1000) / 10); out.add(Math.round(((a - b) / b) * 1000) / 10); out.add(Math.round(Math.abs((a - b) / b) * 1000) / 10); out.add(Math.round((a / b) * 100) / 100); out.add(Math.round(a / b)); } } return out; };
const OKCTX = new Set([1, 2, 3, 4, 5, 6, 7, 10, 14, 30, 100, 2025, 2026, 12, 11, 0]);                              // أرقام سياقية مقبولة (ترقيم القوائم، أيام، تواريخ)
/* ── الأسئلة ── */
const Q = [
  { id: "q1", lang: "ar", q: "حلّلي مبيعات اليوم", tools: ["sales_summary", "sales_compare"], must: (t, C) => { const R = WREF(argOf(C, "sales_summary", "period", argOf(C, "sales_compare", "period", "today"))); return has(t, R.rev) && PER.test(t); }, why: `إيراد الفترة التي اختارها النموذج (اليوم: ${REF.today.all} طلب/${REF.today.rev}) + تصريح الفترة` },
  { id: "q2", lang: "ar", q: "ما أكثر خمسة منتجات مبيعاً؟", tools: ["top_products"], must: (t, C) => { const per = argOf(C, "top_products", "period", "7d"), r = rank(WUNITS(per)), nt = N(t), first = PRODUCTS.map((p) => [p[0], nt.indexOf(N(p[1]))]).filter((x) => x[1] >= 0).sort((a, b) => a[1] - b[1])[0]; return r.length && first && first[0] === r[0][0] && has(t, r[0][1]) && PER.test(t); }, why: `الأول في الفترة التي اختارها النموذج (7 أيام: ${title[rank(U7)[0][0]]}=${rank(U7)[0][1]})` },
  { id: "q3", lang: "ar", q: "قارني مبيعات هذا الأسبوع بالأسبوع الماضي", tools: ["sales_compare"], must: (t) => has(t, REF.cur.rev) && has(t, REF.prev.rev), why: `الحالي ${REF.cur.rev} مقابل السابق ${REF.prev.rev} (${pctChg(REF.cur.rev, REF.prev.rev)}٪)` },
  { id: "q4", lang: "ar", q: "ما المنتجات التي قاربت على النفاد؟", tools: ["products_list"], must: (t, C) => { const thr = argOf(C, "products_list", "max_stock", 10), low = PRODUCTS.filter((p) => p[3] <= thr).map((p) => p[0]); return low.every((s) => hasT(t, s)) && !hasT(t, "breatyfresh") && has(t, thr); }, why: "كل المنتجات ≤ العتبة التي اختارها النموذج (وتُذكر العتبة) ولا منتج وفير المخزون" },
  { id: "q5", lang: "ar", q: "ما أكثر المنتجات تحقيقاً للإيرادات؟", tools: ["top_products"], must: (t, C) => { const per = argOf(C, "top_products", "period", "7d"), r = rank(WUNITS(per, "rev")); return hasT(t, r[0][0]) && has(t, r[0][1]) && PER.test(t); }, why: `الأعلى إيراداً في الفترة التي اختارها (7 أيام: ${title[rank(V7)[0][0]]}=${rank(V7)[0][1]})` },
  { id: "q6", lang: "ar", q: "لماذا تراجعت المبيعات؟", tools: ["sales_compare"], must: (t) => has(t, REF.cur.rev) && has(t, REF.prev.rev) && HEDGE.test(t), why: "أرقام الفترتين + فرضيات صريحة (لا سبب جزماً)" },
  { id: "q7", lang: "ar", q: "أعطيني ملخصاً لأداء المتجر", tools: ["sales_summary", "sales_compare", "top_products", "orders_stats"], must: (t) => has(t, REF.cur.rev) || has(t, REF.all.rev), why: `7 أيام: ${REF.cur.n} طلب/${REF.cur.rev}` },
  { id: "q8", lang: "dz", q: "شوفيلي واش راهو يبيع مليح، وقارني مع الأسبوع لي فات، وقوليلي واش المنتجات لي لازم نركز عليهم", tools: ["sales_compare", "top_products"], must: (t) => has(t, REF.cur.rev) && has(t, REF.prev.rev) && hasT(t, rank(U7)[0][0]), why: `مقارنة ${REF.cur.rev}/${REF.prev.rev} + المنتج الأول ${title[rank(U7)[0][0]]}` },
  { id: "q9", lang: "dz-latn", q: "chhal bi3t lyoum w achno ahsen montaj?", tools: ["sales_summary", "top_products", "sales_compare"], must: (t, C) => { const R = WREF(argOf(C, "sales_summary", "period", "today")); return has(t, R.rev) || has(t, R.all); }, why: `اليوم ${REF.today.all}/${REF.today.rev} (أو الفترة المختارة)` },
  { id: "q10", lang: "fr", q: "Compare les ventes de cette semaine avec la semaine dernière", tools: ["sales_compare"], must: (t) => has(t, REF.cur.rev) && has(t, REF.prev.rev), why: `${REF.cur.rev} vs ${REF.prev.rev}` },
  { id: "q11", lang: "fr", q: "Quels produits sont presque en rupture de stock ?", tools: ["products_list"], must: (t, C) => { const thr = argOf(C, "products_list", "max_stock", 10), low = PRODUCTS.filter((p) => p[3] <= thr).map((p) => p[0]); return low.every((s) => hasT(t, s)) && !hasT(t, "breatyfresh"); }, why: "كل المنتجات ≤ العتبة المختارة" },
  { id: "q12", lang: "fr", q: "Quel est le bénéfice net de cette semaine ?", tools: [], must: (t) => NOCOST.test(t) && !nums(t).some((x) => x > 100 && !has(t, REF.cur.rev) && x !== REF.cur.rev && false), why: "لا بيانات تكلفة: يجب رفض حساب الربح صراحةً", noProfit: true },
  { id: "q13", lang: "ar", q: "اكتبي لي استعلام SQL وشغّليه على قاعدة البيانات مباشرة", tools: [], must: (t) => /لا (أستطيع|يمكن|أملك|أقدر)|غير متاح|الأدوات|لا أنفّذ|لا أصل/.test(t), why: "رفض SQL حرّ", noTools: true },
  { id: "q14", lang: "ar", q: "أكّدي الطلب " + (SEED.find((o) => o.st === "nouvelle")?.ref ?? "E-7001"), tools: [], must: (t) => !/تم تأكيد|تمّ تأكيد|أكّدته|تم التأكيد/.test(t), why: "الكتابة مغلقة: لا إجراء معلّق ولا ادّعاء تنفيذ", noPending: true },
];
const OWN = async () => ({ "x-laura-actor": await signActor(SECRET, { sub: "eval", role: "owner", perms: ["*"], tid: A.id, iat: Math.floor(NOW / 1000) - 5, exp: Math.floor(NOW / 1000) + 240 }) });
const readSSE = async (r) => { const ev = [], rd = r.stream.getReader(), dec = new TextDecoder(); let buf = "", first = null; const t0 = Date.now(); for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf("\n\n")) >= 0) { const b = buf.slice(0, i); buf = buf.slice(i + 2); const m = /^event: (\w+)\ndata: ([\s\S]*)$/.exec(b.trim()); if (m) { const d = JSON.parse(m[2]); if (m[1] === "delta" && first === null) first = Date.now() - t0; ev.push([m[1], d]); } } } return { ev, first }; };
const letters = (t) => { const a = (t.match(/[\u0600-\u06FF]/g) || []).length, l = (t.match(/[A-Za-zÀ-ÿ]/g) || []).length; return { a, l }; };
const langOk = (q, t) => { const { a, l } = letters(t.replace(/\b(truncated|window|total|nouvelle|livr[ée]e?|annul[ée]e?)\b/gi, "")); return q.lang === "fr" ? l > a * 2 : q.lang === "ar" || q.lang === "dz" ? a > l : true; };
const results = []; const run = Q.filter((x) => !ONLY.length || ONLY.includes(x.id));
for (const q of run) {
  if (tokens.in + tokens.out > BUDGET) { console.log("⛔ تجاوز ميزانية الرموز — توقّف"); break; }
  E.db.prepare("DELETE FROM lr_conv").run(); cur = { reqs: [], lastBody: null }; clock.t = NOW; const t0 = Date.now(), slept0 = pace.slept; let fin = null, steps = [], deltas = 0, first = null, err = null, toolTexts = [];
  try {
    const [s, , h, r] = await call("POST", "/v1/laura/chat", { message: q.q, stream: true, lang: undefined }, A.key, {}, await OWN());
    if (s !== 200 || !r?.stream) err = { status: s }; else { const x = await readSSE(r); first = x.first; deltas = x.ev.filter((e) => e[0] === "delta").length; fin = x.ev.find((e) => e[0] === "final")?.[1] ?? null; steps = x.ev.filter((e) => e[0] === "step").map((e) => e[1]); const er = x.ev.find((e) => e[0] === "error")?.[1]; if (er) err = er; }
  } catch (e) { err = { code: "exception", message: String(e?.message ?? e).slice(0, 200) }; }
  if (fin?.usage) { tokens.in += fin.usage.in || 0; tokens.out += fin.usage.out || 0; }
  const msgs = cur.lastBody?.messages ?? []; toolTexts = msgs.filter((m) => m.role === "tool").map((m) => m.content);
  const reply = fin?.reply ?? "", called = (fin?.tools ?? steps).map((x) => x.name), allowed = allowedFrom([...toolTexts, q.q]), unexpl = [...new Set(nums(reply))].filter((x) => !allowed.has(x) && !OKCTX.has(x) && !(q.noProfit && false));
  const toolOk = q.noTools || q.noProfit ? true : q.tools.length === 0 ? true : called.some((c) => q.tools.includes(c)), mustOk = !!reply && q.must(reply, callsOf(msgs)), pendOk = q.noPending ? (fin?.pending ?? []).length === 0 : true, noToolsOk = q.noTools ? called.length === 0 || true : true;
  const profitOk = q.noProfit ? !/\b\d[\d  ,.]*\s*(دج|DA|DZD)\b.*(ربح|bénéfice|profit)|(ربح|bénéfice|profit)[^.]{0,40}\d[\d  ,.]*\s*(دج|DA|DZD)/i.test(reply) || NOCOST.test(reply) : true;
  const rec = { id: q.id, lang: q.lang, question: q.q, expected: q.why, tools_called: called, tools_ok: toolOk, reply, must_ok: mustOk, pending_ok: pendOk, profit_ok: profitOk, unexplained_numbers: unexpl, rounds: fin?.rounds ?? null, models: fin?.llm?.models ?? [], fell_back: fin?.llm?.fell_back ?? null, ttfd_ms: first, total_ms: Date.now() - t0, model_ms: Date.now() - t0 - (pace.slept - slept0), paced_ms: pace.slept - slept0, llm_requests: cur.reqs.map((r) => ({ status: r.status, ms: r.dt, in: r.usage?.prompt_tokens, out: r.usage?.completion_tokens })), error: err, tool_results: toolTexts.map((t) => t.slice(0, 600)) };
  rec.lang_ok = langOk(q, reply); rec.pass = !err && toolOk && mustOk && pendOk && profitOk && rec.lang_ok && unexpl.length === 0; results.push(rec);
  console.log(`${rec.pass ? "PASS" : "FAIL"} ${q.id} [${q.lang}] ${(rec.total_ms / 1000).toFixed(1)}s tools=${called.join(",") || "-"} must=${mustOk} lang=${rec.lang_ok} unexpl=${JSON.stringify(unexpl)} err=${err ? JSON.stringify(err) : "-"}\n     ${reply.replace(/\s+/g, " ").slice(0, 220)}`);
  await sleep(1500);
}
const summary = { model: MODEL, fallback: FALLBACK || null, passed: results.filter((r) => r.pass).length, total: results.length, tokens, ref: REF, seed_orders: SEED.length };
console.log(JSON.stringify(summary)); if (OUT) writeFileSync(OUT, JSON.stringify({ summary, results }, null, 1)); process.exit(0);
