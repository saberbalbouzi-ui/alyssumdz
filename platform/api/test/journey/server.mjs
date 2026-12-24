/* رحلة التاجر الكاملة (للاختبار والتطوير فقط): منصة SABYOR (platform/api الحقيقي) + SABYOR Verify (platform/verify الحقيقي) في عملية واحدة،
   وصفحة Apps مضيفة تركّب بطاقة Verify وتمرّر الطلبات عبر «وكيل» يحقن مفتاح المستأجر على الخادم كما يفعل platform-proxy (لا مفتاح في الصفحة).
   المحاكى فقط: الشبكة بين الخدمتين (استدعاء مباشر داخل العملية)، رسالة BaridiMob (تنسيقها الحقيقي لكن بتوقيع DKIM اختباري)، وAliExpress. لا يُستورد من src/.
   التشغيل: node test/journey/server.mjs  (PLATFORM_PORT=8802 VERIFY_PORT=8801) */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { makeEnv } from "../_harness.mjs";
import { wallet } from "../../src/modules/wallet.js"; import { appstore } from "../../src/modules/appstore.js"; import { verify } from "../../src/modules/verify.js"; import { sourcing } from "../../src/modules/sourcing.js";
import { makeEnv as makeVerifyEnv, makeDkimKey, seedMerchant, buildSigned, mailHeaders, mailAddr } from "../../../verify/test/_harness.mjs";
import { createApiKey } from "../../../verify/src/api/auth.js";
import { setWebhook } from "../../../verify/src/adapter/outbox.js";
import { ingestEmail } from "../../../verify/src/engine/email.js";
import { runJobs } from "../../../verify/src/jobs.js";

const VP = +(process.env.VERIFY_PORT || 8801), PP = +(process.env.PLATFORM_PORT || 8802);
const VWEB = fileURLToPath(new URL("../../../verify/web/", import.meta.url)), HOST = fileURLToPath(new URL("./host/", import.meta.url));
const key = await makeDkimKey("poste.dz");                               // نطاق المرسل الحقيقي (baridimob@poste.dz)
const config = { VERIFY_API_URL: "https://verify.test", VERIFY_API_KEY: "", VERIFY_WEBHOOK_SECRET: "", VERIFY_SSO_SECRET: "", VERIFY_PUBLIC_URL: "https://verify.test", SCOUT_ENFORCE: "1", ALI_APP_KEY: "k", ALI_APP_SECRET: "s" };
const P = makeEnv([wallet, appstore, verify, sourcing], { config, providers: [] });
const V = await makeVerifyEnv({ trustedDomains: ["poste.dz"], dnsMap: { [key.dnsName]: [key.txt] }, env: { DEPLOYMENT: "integrated", APPS_URL: `http://127.0.0.1:${PP}/apps.html`, PUBLIC_URL: "https://verify.test", ENVIRONMENT: "test" } });
config.VERIFY_SSO_SECRET = V.ctx.cfg.SSO_SECRET; V.clock.t = P.clock.t = Date.now();
const sab = await seedMerchant(V, { name: "SABYOR", ripAcc: "00799999004027432155" });       // حساب SABYOR المستقبِل (يحصّل مدفوعات المنصة)
config.VERIFY_API_KEY = (await createApiKey(V.ctx, sab.id, "sabyor-apps")).key; config.VERIFY_WEBHOOK_SECRET = (await setWebhook(V.ctx, sab.id, "https://api.example/v1/verify/webhook")).secret;
P.fake.handler = async (url, init) => {
  if (url.startsWith("https://verify.test")) { const u = new URL(url), headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])); const r = await V.app.handle({ method: init.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers, body: new TextEncoder().encode(init.body ?? ""), ip: "10.0.0.1" }); return [r.status, r.body]; }
  if (url.startsWith("https://api-sg.aliexpress.com/sync")) return [200, { aliexpress_affiliate_hotproduct_query_response: { resp_result: { resp_code: 200, resp_msg: "call succeeds", result: { products: { product: [{ product_id: 1005001, product_title: "Smart Watch Series 9", target_sale_price: "20.00", target_original_price: "40.00", discount: "50%", evaluate_rate: "97%", lastest_volume: 500, product_detail_url: "https://x/1", product_main_image_url: "https://i/1" }] } } } } }];
  return [404, "{}"];
};
V.fake.handler = async (url, init) => { if (!url.startsWith("https://api.example/v1/verify/webhook")) return [200, "{}"]; const r = await P.app.handle("POST", "/v1/verify/webhook", {}, Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v])), init.body, "1.1.1.1"); return [r.status, r.body]; };
const put = (id, b) => P.adm("PUT", `/admin/verify/catalog/${id}`, b);
await put("verify-pro", { title: "SABYOR Verify — Pro", kind: "subscription", price: 2900, grants: { days: 30, plan: "verify_pro", ops_limit: 100, ccp: true, sms_layer: false } });
await put("pack-s", { title: "باقة منتجات صغيرة", kind: "scout_pack", price: 1500, grants: { credits: 50, valid_days: 60 } });
const tenantA = await P.tenant("متجر النور", ["verify:read", "verify:write", "appstore:read", "sourcing:read", "sourcing:write", "wallet:read"]);

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json" };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const readBody = (req) => new Promise((res) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => res(new Uint8Array(Buffer.concat(c)))); });
async function serveStatic(root, pathname, res, extra = {}) {
  let p = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, ""); if (p.endsWith("/")) p += "index.html"; const f = join(root, p);
  if (!f.startsWith(root) || /dev-mock/.test(f)) { res.writeHead(404); return res.end(); }
  try { const d = await readFile(f); res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream", "content-security-policy": CSP, "x-content-type-options": "nosniff", "cache-control": "no-store", ...extra }); res.end(d); } catch { res.writeHead(404); res.end(); }
}
const json = (res, o, s = 200) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
const body0 = (u8) => (u8.length ? JSON.parse(new TextDecoder().decode(u8)) : {});

/* ── Verify (https://verify.test في المتصفح عبر اعتراض Playwright؛ هنا على VP) ── */
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x"), body = await readBody(req);
    if (url.pathname.startsWith("/__test/")) {
      const j = body0(body);
      if (url.pathname === "/__test/mail") {          // بريد BaridiMob الحقيقي الصيغة (4 أسطر، بلا تاريخ في الجسم) موقَّع poste.dz، إلى بريد إثبات الطلب
        const o = await V.ctx.db.one("SELECT * FROM vf_orders WHERE id=? OR mail_token=?", j.order_id ?? "", String(j.to ?? "").replace(/^pay-/, "").split("@")[0]); if (!o) return json(res, { error: "no_order" }, 404);
        const to = mailAddr(V, o), amount = j.amount ?? (o.amount_minor / 100).toFixed(2), txid = j.txid ?? String(Math.floor(Math.random() * 9e11) + 1e11);
        const text = `Montant: ${amount}\r\nTarget account/card number: ${j.rip ?? "00799999004027432155"}\r\nIdentifiant de la transaction: ${txid}\r\nMonnaie de l'Opération: DZD\r\n`;
        const raw = await buildSigned({ headers: mailHeaders({ from: "baridimob@poste.dz", to, subject: "Reçu pour virement", date: new Date(V.clock.t + 1000).toUTCString(), ct: "text/plain; charset=UTF-8" }), body: text, key });
        return json(res, await ingestEmail(V.ctx, { to, raw }));
      }
      if (url.pathname === "/__test/jobs") { await runJobs(V.ctx); return json(res, { ok: true }); }
      if (url.pathname === "/__test/otp") return json(res, { code: V.otpSent.at(-1)?.code ?? null });
      res.writeHead(404); return res.end();
    }
    if (url.pathname.startsWith("/v1/")) { const r = await V.app.handle({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: req.headers, body, ip: "127.0.0.1" }); res.writeHead(r.status, { ...r.headers }); return res.end(r.body); }
    return serveStatic(VWEB, url.pathname, res);
  } catch (e) { console.error(e); res.writeHead(500); res.end("err"); }
}).listen(VP, "127.0.0.1");

/* ── المنصة + صفحة Apps المضيفة: /v1/* عبر «وكيل» يحقن Authorization (المتصفح لا يحمل مفتاحاً) ── */
const PROXY_OK = [["GET", /^\/v1\/verify\/(app|catalog|entitlements)$/], ["GET", /^\/v1\/verify\/orders(\/[A-Za-z0-9._:-]+)?$/], ["POST", /^\/v1\/verify\/(checkout|launch)$/], ["GET", /^\/v1\/sourcing\/(status|credits)$/], ["POST", /^\/v1\/sourcing\/(scan|check)$/], ["GET", /^\/v1\/appstore\/apps$/]];
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x"), body = await readBody(req);
    if (url.pathname.startsWith("/__test/")) {
      const j = body0(body);
      if (url.pathname === "/__test/flush") { await runJobs(V.ctx); await P.app.cron(); return json(res, { ok: true }); }
      if (url.pathname === "/__test/state") return json(res, { orders: P.sqlAll("SELECT id,item_id,state,proof_level,amount FROM pv_orders ORDER BY created_at"), entitlements: P.sqlAll("SELECT kind,plan,units_total,units_left FROM pv_entitlements"), fin: P.sqlAll("SELECT event FROM pv_fin_log ORDER BY id").map((x) => x.event), tenant: tenantA.id });
      res.writeHead(404); return res.end();
    }
    if (url.pathname.startsWith("/v1/")) {
      if (!PROXY_OK.some(([m, re]) => m === req.method && re.test(url.pathname))) { res.writeHead(403, { "content-type": "application/json" }); return res.end('{"error":{"code":"forbidden"}}'); }
      const h = { authorization: "Bearer " + tenantA.key, "content-type": "application/json", ...(req.headers["idempotency-key"] ? { "idempotency-key": req.headers["idempotency-key"] } : {}) };
      const r = await P.app.handle(req.method, url.pathname, Object.fromEntries(url.searchParams), h, new TextDecoder().decode(body), "127.0.0.1"); res.writeHead(r.status, { "content-type": "application/json" }); return res.end(r.body);
    }
    if (url.pathname.startsWith("/apps-card/")) return serveStatic(join(VWEB, "apps-card") + "/", url.pathname.slice("/apps-card/".length), res);
    return serveStatic(HOST, url.pathname === "/" ? "/apps.html" : url.pathname, res);
  } catch (e) { console.error(e); res.writeHead(500); res.end("err"); }
}).listen(PP, "127.0.0.1", () => console.log(`journey: verify http://127.0.0.1:${VP} (browser sees https://verify.test) · platform+apps http://127.0.0.1:${PP}/apps.html`));
