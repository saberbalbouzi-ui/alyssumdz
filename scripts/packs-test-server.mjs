/* خادم اختبار محلي لحزم الدراسات: يخدم المستودع كملفات ثابتة + منصة حقيقية (وحدتا wallet وpacks فوق SQLite في الذاكرة) +
   وكيلاً يحاكي platform-proxy بنفس قائمة المسارات المسموحة المقروءة من ملف الوكيل الفعلي (فمسارات /admin/* تُرفض كما في الإنتاج).
   لا يلمس أي قاعدة حية. الاستعمال: node scripts/packs-test-server.mjs <port> */
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { makeEnv } from "../platform/api/test/_harness.mjs";
import { wallet } from "../platform/api/src/modules/wallet.js";
import { packs } from "../platform/api/src/modules/packs.js";

const PORT = +process.argv[2] || 8766, ROOT = new URL("..", import.meta.url).pathname;
const E = makeEnv([wallet, packs]); const { app, adm, tenant } = E;
const proxySrc = readFileSync(join(ROOT, "platform/supabase/functions/platform-proxy/index.ts"), "utf8");
const ALLOW = [...proxySrc.matchAll(/\["(GET|POST|PUT|PATCH|DELETE)",\s*(\/\^.*?\$\/)\]/g)].map((m) => [m[1], eval(m[2])]);
const T = Math.floor(E.clock.t / 1000);
const study = (n, o = {}) => ({ name: n, category: "gadgets", summary: "ملخص " + n, images: ["https://i.example.com/a.jpg"],
  source: { market: "AliExpress", url: "https://www.aliexpress.com/item/1.html", supplier: { name: "Store X", url: "https://store.example.com", verified: true, verified_at: T - 86400, note: "طلبية تجريبية" } },
  data_status: { buy: "confirmed", shipping: "estimated", landed: "estimated", market: "confirmed", sell: "estimated", profit: "estimated", demand: "unavailable", competition: "unavailable" },
  buy: { price: 4.5, currency: "USD", at: T - 3 * 86400 }, shipping: { cost_dzd: 600, method: "جوي" }, landed: { dzd: 1800 },
  market: { compare: [{ source: "Ouedkniss", price_dzd: 3500, url: "https://www.ouedkniss.com/x", at: T - 86400 }] }, sell: { suggested_dzd: 2900 },
  profit: { net_dzd: 700, margin_pct: 24, assumptions: ["سعر صرف 240", "إرجاع 10%"] }, audience: "شباب", marketing_idea: "فيديو قصير",
  risks: { supply: "تأخر", shipping: "جمارك", quality: "غير مضمونة" }, confidence: { level: "medium", note: "" }, verified_at: T - 86400, ...o });
const ids = {}; const keys = {};
{
  const A = await tenant("A"), B = await tenant("B"); keys.A = A.key; keys.B = B.key; ids.A = A.id; ids.B = B.id;
  await adm("POST", `/admin/wallet/${A.id}/deposit`, { amount: 20000, ref: "BANK-A-1" });
  const mk = async (n, o) => { const [, b] = await adm("POST", "/admin/packs/studies", study(n, o)); await adm("POST", `/admin/packs/studies/${b.id}/status`, { status: "ready" }); return b.id; };
  ids.s1 = await mk("منتج أول"); ids.s2 = await mk("<img src=x onerror=\"window.__xss=1\"> منتج ثانٍ"); ids.s3 = await mk("منتج ثالث");
  const [, p] = await adm("POST", "/admin/packs", { title: "حزمة الاختبار", category: "gadgets", description: "ثلاث دراسات منتجات موثقة بتاريخ تحقق وافتراضات معلنة", price: 3500, items: [ids.s1, ids.s2, ids.s3] }); ids.pack = p.id;
  await adm("POST", `/admin/packs/${ids.pack}/publish`, { note: "أول نسخة" });
}
const CT = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const body = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
const send = (res, st, data, h = {}) => { res.writeHead(st, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization,Content-Type,Idempotency-Key", "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", ...h }); res.end(data); };
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), path = decodeURIComponent(u.pathname);
  if (req.method === "OPTIONS") return send(res, 204, "");
  if (path === "/__info") return send(res, 200, JSON.stringify({ ids, keys }), { "Content-Type": "application/json" });
  if (path === "/sbproxy") { /* محاكاة platform-proxy: التاجر بمفتاحه (t=A|B) ومسارات مسموحة فقط */
    const b = JSON.parse((await body(req)) || "{}"), k = keys[u.searchParams.get("t")] || keys.A, m = String(b.method || "GET").toUpperCase(), p = String(b.path || "");
    if (!ALLOW.some(([mm, r]) => mm === m && r.test(p))) return send(res, 200, JSON.stringify({ ok: false, status: 403, error: "forbidden_path" }), { "Content-Type": "application/json" });
    const r = await app.handle(m, p, b.query || {}, { authorization: "Bearer " + k }, b.body == null ? "" : JSON.stringify(b.body), "9.9.9.9"); let d = {}; try { d = JSON.parse(r.body); } catch { }
    return send(res, 200, JSON.stringify({ ok: true, status: r.status, data: d }), { "Content-Type": "application/json" });
  }
  if (path.startsWith("/api/")) { /* منصة مباشرة (للإدارة بتوكنها): /api/admin/packs/... */
    const q = Object.fromEntries(u.searchParams), r = await app.handle(req.method, path.slice(4), q, { authorization: req.headers.authorization || "" }, await body(req), "9.9.9.9");
    return send(res, r.status, r.body, { "Content-Type": "application/json" });
  }
  const f = normalize(join(ROOT, path === "/" ? "index.html" : path)); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) return send(res, 404, "nf");
  send(res, 200, readFileSync(f), { "Content-Type": CT[extname(f)] || "application/octet-stream" });
}).listen(PORT, "127.0.0.1", () => console.log("READY " + PORT));
