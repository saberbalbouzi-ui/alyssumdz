/* عرض LAURA المحلي الكامل: الـWorker الحقيقي (workerd) + D1 محلية ببيانات طلبات ومنتجات + «وسيط» محلي يوقّع هوية المالك (كما يفعل platform-proxy) + صفحة لوحة تحمّل laura.js وlaura-actions.js الحقيقيين.
   النموذج: laura-demo-model.mjs (مخطِّط قواعد، ليس ذكاءً حقيقياً). لا Cloudflare ولا Supabase ولا إنتاج. التشغيل: WRANGLER_BIN=<wrangler> node platform/api/tools/laura-demo.mjs  ← ثم افتح http://127.0.0.1:8766/ */
import http from "node:http"; import { readFileSync, existsSync, statSync } from "node:fs"; import { join, extname, dirname, normalize } from "node:path"; import { fileURLToPath } from "node:url";
import { startStack, ASECRET, BASE } from "./laura-local-stack.mjs"; import { startDemoModel } from "./laura-demo-model.mjs"; import { signActor } from "../src/laura/actor.js";
const here = dirname(fileURLToPath(import.meta.url)), ROOT = join(here, "../../.."), PORT = +process.env.DEMO_PORT || 8766;
const READ = ["laura:chat", "orders:read", "catalog:read", "carts:read", "payments:read", "wallet:read", "sms:read", "ads:read", "sources:read", "digital:read", "appstore:read", "marketplace:read", "agency:read", "modules:read"];
export async function startDemo({ orders = 11 } = {}) {
  const stack = process.env.DEMO_REAL ? await startStack({ vars: { LAURA_LLM_KEY: process.env.LAURA_LLM_KEY || "proxy-injected", LAURA_LLM_ENDPOINT: process.env.LAURA_LLM_ENDPOINT || "https://generativelanguage.googleapis.com", LAURA_MODEL: process.env.LAURA_MODEL || "", LAURA_TIMEOUT_MS: "30000" } }) : await startStack({ startMock: (p) => startDemoModel(p) });   // DEMO_REAL=1: نموذج حقيقي (المفتاح من بيئتك لا من الملفات)
  const store = new Function(readFileSync(join(ROOT, "assets/js/data.js"), "utf8") + ";return {PRODUCTS,CATEGORIES}")(), prods = store.PRODUCTS.filter((p) => !(p.type === "variable" || p.type === "grouped" || (p.variants || []).length || (p.variations || []).length)).slice(0, 4);
  const t = (await stack.admin("POST", "/admin/tenants", { name: "Demo Store", settings: { origins: ["https://shop.example"] } })).j, key = (await stack.admin("POST", `/admin/tenants/${t.id}/keys`, { scopes: [...READ, "catalog:write"] })).j.key, site = (await stack.admin("POST", `/admin/tenants/${t.id}/keys`, { scopes: ["*"] })).j.key;
  await stack.http("PUT", "/v1/catalog/products", { key: site, body: { products: prods.map((p) => ({ slug: p.slug, title: p.title, price: p.price, stock: 50, offers: [] })) } });
  const pk = (await stack.admin("POST", `/admin/tenants/${t.id}/keys`, { scopes: ["order:create"], mode: "pub" })).j.key, W = [0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3];
  for (let i = 0; i < orders; i++) { const p = prods[W[i % W.length]], q = 1 + (i % 2), it = [{ slug: p.slug, qty: q, price: p.price }]; if (i % 4 === 3) it.push({ slug: prods[1].slug, qty: 1, price: prods[1].price }); const sub = it.reduce((s, x) => s + x.qty * x.price, 0);
    await stack.http("POST", "/v1/orders", { key: pk, headers: { Origin: "https://shop.example" }, body: { ref: "D-" + (4000 + i), customer: { name: ["أمين بن علي", "ليلى سعدي", "كريم حداد"][i % 3], phone: "05" + String(51000000 + i * 137).padStart(8, "0") }, wilaya: ["Alger", "Oran", "Blida"][i % 3], commune: "x", dtype: "home", items: it, subtotal: sub, discount: 0, fee: 600, total: sub + 600 } }); }
  const actor = () => signActor(ASECRET, { sub: "owner@demo.local", role: "owner", perms: ["*"], tid: t.id, iat: Math.floor(Date.now() / 1000) - 5, exp: Math.floor(Date.now() / 1000) + 240 });
  const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
  const srv = http.createServer(async (req, res) => {
    try {
      if (req.method === "POST" && req.url === "/pf") {                                                   /* وسيط محلي: كما platform-proxy (هوية موقَّعة + مفتاح الموقع من جهة الخادم، لا شيء منهما في المتصفح) */
        const chunks = []; for await (const c of req) chunks.push(c); const b = JSON.parse(Buffer.concat(chunks).toString() || "{}"), stream = b.body?.stream === true && /^\/v1\/laura\/chat$/.test(b.path);
        const r = await fetch(BASE + b.path, { method: b.method, headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Laura-Actor": await actor() }, body: b.method === "GET" || b.body == null ? undefined : JSON.stringify(b.body) });
        if (stream && /event-stream/.test(r.headers.get("content-type") || "") && r.body) { res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" }); for await (const c of r.body) res.write(c); res.end(); return; }
        const tx = await r.text(); let data; try { data = JSON.parse(tx); } catch { data = tx; } res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, status: r.status, data })); return;
      }
      if (req.method === "GET" && req.url === "/__store.json") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ products: prods, categories: store.CATEGORIES })); return; }
      let p = decodeURIComponent((req.url || "/").split("?")[0]); if (p === "/") p = "/platform/api/tools/laura-demo/index.html"; const f = normalize(join(ROOT, p)); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end("404"); return; }
      res.writeHead(200, { "content-type": MIME[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
    } catch (e) { res.writeHead(500); res.end(String(e?.message || e)); }
  });
  await new Promise((ok) => srv.listen(PORT, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${PORT}/`, tenant: t, products: prods, stack, stop: () => { srv.close(); stack.stop(); } };
}
if (process.argv[1].endsWith("laura-demo.mjs")) { const d = await startDemo(); console.log("LAURA demo →", d.url, "(Ctrl+C للإيقاف)"); process.on("SIGINT", () => { d.stop(); process.exit(0); }); }
