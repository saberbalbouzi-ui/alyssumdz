/* خادم تطوير/اختبار كامل لـ SABYOR Product Scout — للتشغيل المحلي فقط، لا يلمس أي قاعدة حية ولا خدمة خارجية.
   ما هو حقيقي هنا: وحدات المنصة الفعلية (sourcing، scout-ws، scout-deals، packs، wallet) فوق SQLite في الذاكرة،
   ونواة وسيط التاجر الفعلية platform/supabase/functions/scout-proxy/core.js (تزويد مستأجر ومفتاح مشفَّر لكل مستخدم، قائمة بيضاء).
   ما هو محاكاة صريحة (للاختبار فقط): (1) خدمة الحساب GoTrue (/auth/v1/*)، (2) ردود AliExpress Affiliate وOuedkniss
   (عبر fetch الوهمي في الخادم، بنفس شكل الواجهات الرسمية)، (3) إيداع رصيد تجريبي عبر /__dev/*.
   الاستعمال: node scripts/scout-dev-server.mjs <port> */
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { randomUUID } from "node:crypto";
import { makeEnv } from "../platform/api/test/_harness.mjs";
import { wallet } from "../platform/api/src/modules/wallet.js";
import { packs } from "../platform/api/src/modules/packs.js";
import { sourcing } from "../platform/api/src/modules/sourcing.js";
import { scoutDeals } from "../platform/api/src/modules/scout-deals.js";
import { scoutWs } from "../platform/api/src/modules/scout-ws.js";
import { makeHandler } from "../platform/supabase/functions/scout-proxy/core.js";

const PORT = +process.argv[2] || 8770, ROOT = new URL("..", import.meta.url).pathname;
const E = makeEnv([wallet, packs, sourcing, scoutDeals, scoutWs]);
const { app, adm, db } = E;
Object.assign(app.ctx.config, { ALI_APP_KEY: "dev-key", ALI_APP_SECRET: "dev-secret", ALI_TRACKING_ID: "sabyor-dev" });
const T = Math.floor(E.clock.t / 1000);

/* ───── محاكاة AliExpress Affiliate + Ouedkniss (شكل الردّ الرسمي؛ بيانات تجريبية) ───── */
const CATALOG = [
  [1005006123456789, "Smart Watch Series 9 Men Bluetooth Call", 18.5, 37, 96, 2400, "Electronics", "smart watch", [8900, 9400, 10200, 11500]],
  [1005006200000011, "Mini Portable Blender USB Rechargeable", 7.9, 52, 94, 5100, "Home & Kitchen", "blender portable", [3900, 4200, 4500, 5200]],
  [1005006200000022, "LED Ring Light 10 inch with Tripod Stand", 9.6, 45, 95, 3300, "Photography", "ring light", [4800, 5200, 5900, 6500]],
  [1005006200000033, "Wireless Earbuds Bluetooth 5.3 ENC Noise Cancelling", 6.4, 61, 93, 8800, "Electronics", "wireless earbuds", [2900, 3200, 3600, 4300]],
  [1005006200000044, "Car Phone Holder Magnetic Dashboard Mount", 2.1, 48, 96, 12000, "Automobiles", "car phone holder", [900, 1100, 1300, 1800]],
  [1005006200000055, "Posture Corrector Back Support Adjustable Belt", 3.2, 40, 91, 4100, "Health", "posture corrector", [1700, 1900, 2300, 2600]],
  [1005006200000066, "Electric Neck Massager Pulse Heating", 11.8, 35, 92, 1900, "Health", "neck massager", [5400, 5900, 6400, 7200]],
  [1005006200000077, "Kids Drawing Tablet LCD Writing Board 12 inch", 2.9, 55, 95, 9700, "Toys", "lcd writing tablet", [1300, 1500, 1700, 2100]],
];
const prodOf = (c) => ({ product_id: c[0], product_title: c[1], target_sale_price: c[2].toFixed(2), target_original_price: (c[2] * 100 / (100 - c[3])).toFixed(2), discount: c[3] + "%", evaluate_rate: c[4] + "%", lastest_volume: c[5], product_main_image_url: "https://ae01.alicdn.com/kf/dev" + c[0] + ".jpg", product_detail_url: "https://www.aliexpress.com/item/" + c[0] + ".html", first_level_category_name: c[6] });
const wrapAe = (arr, m) => ({ [m]: { resp_result: { resp_code: 200, resp_msg: "call succeeds", result: { products: { product: arr } } } } });
const MODE = { ae: "ok", ok: "ok" };   /* اختبار الأعطال: ae=down يُسقط مزوّد AliExpress · ok=blocked يحجب Ouedkniss */
E.fake.handler = async (url, init) => {
  const u = new URL(url);
  if (u.hostname.endsWith("aliexpress.com")) {
    if (MODE.ae === "down") return [500, "upstream down"];
    const m = u.searchParams.get("method");
    if (m === "aliexpress.affiliate.productdetail.get") { const ids = String(u.searchParams.get("product_ids") || "").split(","); return [200, wrapAe(CATALOG.filter((c) => ids.includes(String(c[0]))).map(prodOf), "aliexpress_affiliate_productdetail_get_response")]; }
    if (m === "aliexpress.affiliate.product.query" || m === "aliexpress.affiliate.hotproduct.query") {
      const q = String(u.searchParams.get("keywords") || "").toLowerCase().split(/\s+/).filter(Boolean);
      const hit = CATALOG.filter((c) => !q.length || q.some((w) => c[1].toLowerCase().includes(w) || c[7].includes(w)));
      return [200, wrapAe(hit.map(prodOf), m.replace(/\./g, "_") + "_response")];
    }
    return [404, "{}"];
  }
  if (u.hostname === "api.ouedkniss.com") {
    if (MODE.ok === "blocked") return [403, "blocked"];
    const b = JSON.parse(init.body || "{}"), q = String(b.variables?.q || "").toLowerCase();
    const words = q.split(/\s+/).filter((w) => w.length > 3), row = CATALOG.find((c) => q && (c[1].toLowerCase().includes(q) || c[7].split(" ").some((k) => words.includes(k))));
    const prices = row ? row[8] : [];
    return [200, { data: { search: { announcements: { data: prices.map((p, i) => ({ id: String(i), title: q, price: p, priceUnit: "DA" })) } } } }];
  }
  return [404, "{}"];
};

/* ───── بيانات منصة تجريبية: حزم منشورة + عروض Affiliate/موردين معتمدة ───── */
const study = (n, o = {}) => ({ name: n, category: "gadgets", summary: "ملخص دراسة " + n, images: ["https://i.example.com/a.jpg"],
  source: { market: "AliExpress", url: "https://www.aliexpress.com/item/1.html", supplier: { name: "Store X", url: "https://store.example.com", verified: true, verified_at: T - 86400, note: "طلبية تجريبية وصلت" } },
  data_status: { buy: "confirmed", shipping: "estimated", landed: "estimated", market: "confirmed", sell: "estimated", profit: "estimated", demand: "unavailable", competition: "unavailable" },
  buy: { price: 4.5, currency: "USD", at: T - 3 * 86400 }, shipping: { cost_dzd: 600, method: "جوي" }, landed: { dzd: 1800 },
  market: { compare: [{ source: "Ouedkniss", price_dzd: 3500, url: "https://www.ouedkniss.com/x", at: T - 86400 }] }, sell: { suggested_dzd: 2900 },
  profit: { net_dzd: 700, margin_pct: 24, assumptions: ["سعر صرف 240", "إرجاع 10%"] }, audience: "شباب", marketing_idea: "فيديو قصير",
  risks: { supply: "تأخر", shipping: "جمارك", quality: "غير مضمونة" }, confidence: { level: "medium", note: "" }, verified_at: T - 86400, ...o });
const ids = {};
{
  const mk = async (n) => { const [, b] = await adm("POST", "/admin/packs/studies", study(n)); await adm("POST", `/admin/packs/studies/${b.id}/status`, { status: "ready" }); return b.id; };
  ids.s = [await mk("ساعة ذكية رياضية"), await mk("خلاط محمول"), await mk("<img src=x onerror=\"window.__xss=1\"> حلقة إضاءة")];
  const [, p] = await adm("POST", "/admin/packs", { title: "حزمة الإلكترونيات الرابحة", category: "gadgets", description: "ثلاث دراسات منتجات موثقة بتاريخ تحقق وافتراضات معلنة وتكلفة وصول وربح صافٍ تقديري.", price: 4900, items: ids.s });
  ids.pack = p.id; await adm("POST", `/admin/packs/${ids.pack}/publish`, { note: "أول نسخة" });
  db.prepare("INSERT INTO sd_aff_items (pid,title,img,url,cat,price,currency,weight_g,weight_src,market_price,program,verified,status,source_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,'active',?,?,?)").run("1005006123456789", "ساعة ذكية — عرض إحالة", "", "https://s.click.aliexpress.com/e/_dev", "Electronics", 18.5, "USD", 90, "estimated", 9400, "AliExpress Affiliate", T, T, T);
  db.prepare("INSERT INTO sd_suppliers (name,about,city,regions,contact_public,agreement,verified_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)").run("مورّد سطيف للإكسسوارات", "مخزون محلي وتسليم خلال 48 ساعة", "سطيف", "الجزائر كاملة", "https://wa.me/213550000000", "approved", T, T, T);
  db.prepare("INSERT INTO sd_sup_offers (supplier_id,title,cat,price_special,price_regular,weight_g,min_qty,stock,regions,payment_terms,lead_days,status,created_at,updated_at) VALUES (1,?,?,?,?,?,?,?,?,?,?,'active',?,?)").run("حامل هاتف مغناطيسي للسيارة", "Automobiles", 650, 900, 120, 10, 400, "الجزائر كاملة", "دفع عند الاستلام للتجار", 2, T, T);
}

/* ───── محاكاة GoTrue (للاختبار فقط) ───── */
const USERS = new Map(), TOKENS = new Map();   // email → {id,pw}, token → id
const MAPS = new Map();                         // user_id → {tenant_id,key_enc} (مكان جدول scout_tenants)
const issue = (u) => { const t = "dev." + randomUUID(); TOKENS.set(t, u.id); return { access_token: t, refresh_token: "r." + randomUUID(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: u.id, email: u.email } }; };
const userOf = (tok) => { const id = TOKENS.get(tok); return id ? [...USERS.values()].find((u) => u.id === id) : null; };
const seedUser = (email, pw) => { const u = { id: randomUUID(), email: email.toLowerCase(), pw }; USERS.set(u.email, u); return u; };

const SECRET = "dev-scout-secret-0123456789";
const proxy = makeHandler({
  secret: SECRET,
  verifyUser: async (tok) => { const u = userOf(tok); return u ? { id: u.id, email: u.email } : null; },
  loadMap: async (uid) => MAPS.get(uid) ?? null,
  saveMap: async (uid, rec) => { if (MAPS.has(uid)) return false; MAPS.set(uid, rec); return true; },
  admin: async (m, p, b) => { const [st, j] = await adm(m, p, b); return { status: st, data: j }; },
  call: async (m, p, q, b, key, idem) => { const r = await app.handle(m, p, q || {}, { authorization: "Bearer " + key, ...(idem ? { "idempotency-key": idem } : {}) }, b == null ? "" : JSON.stringify(b), "9.9.9.9"); let d = {}; try { d = JSON.parse(r.body); } catch { /* ليس JSON */ } return { status: r.status, data: d }; },
});

const CT = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const body = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
const send = (res, st, data, h = {}) => { res.writeHead(st, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization,Content-Type,Idempotency-Key,apikey", "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS", ...h }); res.end(data); };
const jsn = (res, st, o) => send(res, st, JSON.stringify(o), { "Content-Type": "application/json" });
const tenantOfEmail = (email) => { const u = USERS.get(String(email).toLowerCase()); const m = u && MAPS.get(u.id); return m ? m.tenant_id : null; };

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), path = decodeURIComponent(u.pathname);
  if (req.method === "OPTIONS") return send(res, 204, "");
  if (path === "/scout-cfg.js") return send(res, 200, `window.SCOUT_CFG=${JSON.stringify({ auth: "", anon: "dev", proxy: "/scout-proxy", dev: true })};`, { "Content-Type": "text/javascript" });
  if (path === "/scout-proxy") { /* نواة الوسيط الفعلية */
    let b = null; try { b = JSON.parse((await body(req)) || "null"); } catch { return jsn(res, 400, { error: "bad_json" }); }
    const r = await proxy({ method: req.method, headers: { authorization: req.headers.authorization || "" }, body: b });
    return jsn(res, r.status, r.json);
  }
  /* محاكاة GoTrue: signup / token / user */
  if (path === "/auth/v1/signup" && req.method === "POST") { const b = JSON.parse((await body(req)) || "{}"), em = String(b.email || "").toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || String(b.password || "").length < 8) return jsn(res, 422, { error_code: "weak_or_invalid", msg: "invalid" }); if (USERS.has(em)) return jsn(res, 422, { error_code: "user_already_exists", msg: "exists" }); return jsn(res, 200, issue(seedUser(em, String(b.password)))); }
  if (path === "/auth/v1/token" && req.method === "POST") { const b = JSON.parse((await body(req)) || "{}"), usr = USERS.get(String(b.email || "").toLowerCase()); if (!usr || usr.pw !== b.password) return jsn(res, 400, { error_code: "invalid_credentials", msg: "invalid" }); return jsn(res, 200, issue(usr)); }
  if (path === "/auth/v1/user") { const m = /^Bearer (.+)$/.exec(req.headers.authorization || ""), usr = m && userOf(m[1]); return usr ? jsn(res, 200, { id: usr.id, email: usr.email }) : jsn(res, 401, { error_code: "bad_jwt" }); }
  /* أدوات اختبار (dev فقط) */
  if (path === "/__dev/deposit") { const tid = tenantOfEmail(u.searchParams.get("email")); if (!tid) return jsn(res, 404, { error: "no_tenant_yet" }); const [st, j] = await adm("POST", `/admin/wallet/${tid}/deposit`, { amount: +u.searchParams.get("amount") || 0, ref: "DEV-" + Date.now() }); return jsn(res, st, j); }
  if (path === "/__dev/mode") { for (const k of ["ae", "ok"]) if (u.searchParams.get(k)) MODE[k] = u.searchParams.get(k); return jsn(res, 200, MODE); }
  if (path === "/__dev/tenant") return jsn(res, 200, { tenant_id: tenantOfEmail(u.searchParams.get("email")) });
  if (path === "/__dev/info") return jsn(res, 200, { ids, trial: { email: "trial@sabyor.test", password: "Trial#2026dev" }, users: USERS.size, mapped: MAPS.size });
  if (path === "/__dev/sql") { const q = u.searchParams.get("q") || ""; if (!/^select /i.test(q)) return jsn(res, 400, { error: "select_only" }); return jsn(res, 200, { rows: db.prepare(q).all() }); }
  if (path === "/__dev/ae-calls") return jsn(res, 200, { n: E.fake.calls.filter((c) => /aliexpress/.test(c.url)).length });
  const f = normalize(join(ROOT, path === "/" ? "index.html" : path)); if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) return send(res, 404, "nf");
  send(res, 200, readFileSync(f), { "Content-Type": CT[extname(f)] || "application/octet-stream" });
}).listen(PORT, "127.0.0.1", async () => {
  /* تاجر تجريبي جاهز: يُنشأ حسابه ومستأجره ومفتاحه عبر نواة الوسيط الفعلية عند أول طلب، ثم يُودَع رصيد */
  const t = seedUser("trial@sabyor.test", "Trial#2026dev"), tok = issue(t).access_token;
  await proxy({ method: "POST", headers: { authorization: "Bearer " + tok }, body: { method: "GET", path: "/v1/wallet" } });
  await adm("POST", `/admin/wallet/${MAPS.get(t.id).tenant_id}/deposit`, { amount: 20000, ref: "DEV-TRIAL" });
  console.log("READY " + PORT);
});
