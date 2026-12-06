/* دقّة أدوات التحليل (sales_summary / sales_compare / top_products): تُقارَن بحساب مرجعي مستقل من بيانات الزرع، مع حدّ «اليوم» بتوقيت الجزائر، والصفر الحقيقي، والاقتطاع. */
import { makeEnv, Tally } from "./_harness.mjs";
import { commerce } from "../src/modules/commerce.js"; import { laura } from "../src/modules/laura.js"; import { signActor } from "../src/laura/actor.js"; import { createMock, KEY } from "./_mock_llm.mjs";
const { ok, done } = Tally(); const SECRET = "actor-secret-0123456789abcdef", mock = createMock();
const E = makeEnv([commerce, laura], { config: { LAURA_LLM_KEY: KEY, LAURA_ACTOR_SECRET: SECRET } }); E.fake.handler = mock.handler;
const { call, adm, tenant, clock } = E, A = await tenant("A"), NOW = Date.parse("2026-12-01T12:00:00Z"), D = 86400000, H = 3600000;
await adm("PATCH", `/admin/tenants/${A.id}`, { settings: { origins: ["https://shop.example"] } });
await call("PUT", "/v1/catalog/products", { products: [{ slug: "honey", title: "عسل", price: 2400, stock: 30, offers: [] }, { slug: "cream", title: "كريم", price: 1500, stock: 20, offers: [] }] }, A.key);
const pk = (await adm("POST", `/admin/tenants/${A.id}/keys`, { scopes: ["order:create"], mode: "pub" }))[1].key;
/* بيانات الزرع: [الوقت ms، بنود، حالة] — الرسوم 600 */
const SEED = [[NOW - 1 * D, [["honey", 2, 2400]], "nouvelle"], [NOW - 2 * D, [["cream", 1, 1500], ["honey", 1, 2400]], "confirmee"], [NOW - 3 * D, [["cream", 3, 1500]], "annulee"], [NOW - 2 * H, [["cream", 1, 1500]], "nouvelle"], [Date.parse("2026-11-30T23:30:00Z"), [["cream", 1, 1500]], "nouvelle"],
  [NOW - 8 * D, [["honey", 3, 2400]], "livree"], [NOW - 10 * D, [["cream", 2, 1500]], "livree"], [NOW - 12 * D, [["honey", 1, 2400]], "confirmee"]];
let n = 0; for (const [t, items, st] of SEED) { clock.t = t; const it = items.map(([slug, qty, price]) => ({ slug, qty, price })), sub = it.reduce((s, x) => s + x.qty * x.price, 0), ref = "Z-" + (5000 + ++n);
  const [s] = await call("POST", "/v1/orders", { ref, customer: { name: "زبون " + n, phone: "05" + String(50000000 + n * 91).padStart(8, "0") }, wilaya: "Alger", commune: "x", dtype: "home", items: it, subtotal: sub, discount: 0, fee: 600, total: sub + 600 }, pk, {}, { origin: "https://shop.example" }); if (s !== 201) throw new Error("seed " + s);
  if (st !== "nouvelle") E.db.prepare("UPDATE cm_orders SET status=? WHERE ref=?").run(st, ref); }
clock.t = NOW;
const OW = async () => ({ "x-laura-actor": await signActor(SECRET, { sub: "o", role: "owner", perms: ["*"], tid: A.id, iat: Math.floor(NOW / 1000) - 5, exp: Math.floor(NOW / 1000) + 240 }) });
const tool = async (name, args) => { clock.t += 6000; const [, b] = await call("POST", "/v1/laura/chat", { message: `TEST_CALL:${name}:${JSON.stringify(args)}`, lang: "ar" }, A.key, {}, await OW()); const r = b.tools?.[0]; return { ok: r?.ok, b }; };
const data = async (name, args) => { /* نتيجة الأداة الخام عبر محرّك LAURA نفسه: نقرأ ما أُرسل للنموذج في الجولة الثانية */ mock.lastBody = null; await tool(name, args); const fr = mock.lastBody?.contents?.at(-1)?.parts?.find((p) => p.functionResponse)?.functionResponse?.response?.result; return fr; };
/* مرجع مستقل */
const ts = (x) => Math.floor(x / 1000), live = (st) => !["annulee", "echec"].includes(st), tot = (items) => items.reduce((s, [, q, p]) => s + q * p, 0) + 600;
const ref = (lo, hi) => { const rows = SEED.filter(([t]) => ts(t) >= ts(lo) && ts(t) < ts(hi)), L = rows.filter(([, , st]) => live(st)); const rev = L.reduce((s, [, it]) => s + tot(it), 0); return { all: rows.length, n: L.length, rev, avg: L.length ? Math.round(rev / L.length) : 0 }; };
const algStart = ts(NOW) - ((ts(NOW) + 3600) % 86400) /* منتصف ليل الجزائر */, WK = 7 * 86400;
/* 1) مبيعات اليوم: حدّ الجزائر (الطلب 23:30 UTC يُحسب اليوم) */
{ const r = await data("sales_summary", { period: "today" }), X = ref(algStart * 1000, NOW + 1000);
  ok("اليوم: عدد الطلبات والإيراد مطابقان للمرجع (حدّ منتصف ليل الجزائر)", r.orders === X.all && r.revenue_dzd === X.rev && r.avg_order_dzd === X.avg, { r, X });
  ok("اليوم: الطلب 23:30 UTC (= 00:30 الجزائر) يُحسب اليوم (وبـUTC لما حُسب)", r.orders === 2 && r.window.tz === "Africa/Algiers" && r.window.from.startsWith("2026-12-01T00:00:00+01:00"), r.window); }
/* 2) 7 أيام + مقارنة */
{ const r = await data("sales_summary", { period: "7d" }), X = ref((NOW - 7 * D), NOW + 1000);
  ok("7 أيام: الطلبات الكلية (مع الملغاة) والإيراد دون الملغاة مطابقان", r.orders === X.all && r.revenue_dzd === X.rev && r.by_status.annulee === 1, { r, X }); }
{ const r = await data("sales_compare", { period: "7d" }), C = ref(NOW - 7 * D, NOW + 1000), P = ref(NOW - 14 * D, NOW - 7 * D);
  ok("المقارنة: الفترتان مطابقتان للمرجع", r.current.orders_counted === C.n && r.current.revenue_dzd === C.rev && r.previous.orders_counted === P.n && r.previous.revenue_dzd === P.rev, { r: [r.current, r.previous], C, P });
  ok("المقارنة: نسب التغيّر صحيحة (واحد عشري) والفترات صريحة", r.change.revenue_pct === Math.round(((C.rev - P.rev) / P.rev) * 1000) / 10 && r.change.orders_pct === Math.round(((C.n - P.n) / P.n) * 1000) / 10 && !!r.current.window.from && !!r.previous.window.to, r.change);
  ok("المقارنة: لا بيانات تكلفة (cost_data_available=false) فلا ربح", r.cost_data_available === false);
  ok("المقارنة: أكبر المتراجعين/الصاعدين من البيانات (عسل تراجع)", r.top_decliners.some((m) => m.slug === "honey" && m.units_change < 0), r.top_decliners); }
/* 3) أكثر المنتجات: وحدات مقابل إيراد */
{ const u = await data("top_products", { period: "all", limit: 5 }), v = await data("top_products", { period: "all", limit: 5, sort: "revenue" });
  const units = {}, revs = {}; for (const [, it, st] of SEED) if (live(st)) for (const [s, q, p] of it) { units[s] = (units[s] ?? 0) + q; revs[s] = (revs[s] ?? 0) + q * p; }
  ok("الأكثر وحدات: الترتيب والأرقام مطابقة", u.products.every((x) => x.units === units[x.slug] && x.revenue_dzd === revs[x.slug]) && u.sorted_by === "units" && u.products[0].units === Math.max(...Object.values(units)), u);
  ok("الأعلى إيراداً: الترتيب بالإيراد (sort=revenue)", v.sorted_by === "revenue" && v.products[0].revenue_dzd === Math.max(...Object.values(revs)) && v.products[0].slug === Object.entries(revs).sort((a, b) => b[1] - a[1])[0][0], v); }
/* 4) الصفر الحقيقي مقابل نقص البيانات: متجر فارغ */
{ const B = await tenant("B"); const [, b] = await call("POST", "/v1/laura/chat", { message: 'TEST_CALL:sales_summary:{"period":"today"}', lang: "ar" }, B.key, {}, { "x-laura-actor": await signActor(SECRET, { sub: "o", role: "owner", perms: ["*"], tid: B.id, iat: Math.floor(NOW / 1000) - 5, exp: Math.floor(NOW / 1000) + 240 }) });
  const fr = mock.lastBody?.contents?.at(-1)?.parts?.find((p) => p.functionResponse)?.functionResponse?.response?.result; ok("متجر بلا طلبات: صفر حقيقي بملاحظة صريحة (لا اقتطاع)", fr?.orders === 0 && fr.truncated === false && /صفرية حقيقية/.test(fr.note ?? ""), fr); }
done();
