/* خادم اختبار/تطوير محلي: الـAPI الحقيقي (createApp) فوق D1 في الذاكرة + ملفات web/ على المنفذ نفسه.
   للاختبار والتطوير فقط (ليس للإنتاج): بيانات تجريبية، ونقطة /__test/ لحقن بريد DKIM موقّع وتقديم الساعة. لا يُستورد من src/.
   التشغيل: node test/real-server.mjs   (PORT=8788) */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { makeEnv, makeDkimKey, seedMerchant, trustedMail, mailAddr, plainMail, mailHeaders, baridiBody } from "./_harness.mjs";
import { ingestEmail } from "../src/engine/email.js";
import { runJobs } from "../src/jobs.js";
import { createApiKey } from "../src/api/auth.js";
import { hashPassword, hmacHex, b64u, enc, randHex } from "../src/lib/util.js";
import { applySnapshot, parseSnapshot } from "../src/api/platform.js";

const WEB = fileURLToPath(new URL("../web/", import.meta.url)), PORT = +(process.env.PORT || 8788);
const key = await makeDkimKey("baridimob.test"), env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] }, env: { ENVIRONMENT: "test", DEPLOYMENT: "integrated", APPS_URL: "https://apps.sabyor.test", PUBLIC_URL: `http://127.0.0.1:${+(process.env.PORT || 8788)}` } });
{ let skew = 0; Object.defineProperty(env.clock, "t", { get: () => Date.now() + skew, set: (v) => { skew = v - Date.now(); } }); }   // ساعة تجري بالزمن الحقيقي؛ /__test/advance تُزيحها (فجوات الإطارات والعدّاد حقيقية)
const ctx = env.ctx;
await ctx.setSetting("sys:ccp_live_required", true);                      // الإنتاج: إثبات CCP بالتصوير الحي فقط (المحاكي الافتراضي للاختبارات القديمة يطفئه)
// بذور: مدير + تاجر (RIP+CCP، طبقة ECCP مفعّلة) + خطة
await ctx.db.run("INSERT OR IGNORE INTO vf_plans (id,name,monthly_price_minor,ops_limit,ccp_allowed,sms_layer_allowed,active,created_at) VALUES ('pro','احترافي',290000,500,1,1,1,?)", ctx.now());
const adm = await hashPassword("admin-password-123"); await ctx.db.run("INSERT INTO vf_users (merchant_id,email,pw_salt,pw_hash,role,created_at) VALUES (NULL,'admin@sabyor.test',?,?,'admin',?)", adm.salt, adm.hash, ctx.now());
// التاجر يأتي من حساب SABYOR (الوضع المتكامل): لقطة اشتراك موقَّعة بدل التسجيل. لا كلمة مرور للتاجر.
const planSnap = (o = {}) => ({ id: "verify_pro", name: "SABYOR Verify Pro", ops_limit: 500, ccp: 1, sms_layer: 1, period_start: ctx.now() - 86400, period_end: ctx.now() + 29 * 86400, ...o });
const { merchantId } = await applySnapshot(ctx, parseSnapshot({ sub: "demo-tenant", name: "متجر النور", status: "active", as_of: ctx.now(), plan: planSnap() }));
const m = { id: merchantId };
await ctx.db.run("INSERT INTO vf_accounts (merchant_id,type,label,rip,holder_name,is_default,created_at) VALUES (?,?,?,?,?,?,?)", m.id, "rip", "الرئيسي", "00799999001234567890", "محمد التاجر", 1, ctx.now());
await ctx.db.run("INSERT INTO vf_accounts (merchant_id,type,label,ccp_number,ccp_key,holder_name,is_default,created_at) VALUES (?,?,?,?,?,?,?,?)", m.id, "ccp", "CCP", "0012345678", "45", "محمد التاجر", 1, ctx.now());
// LIVE_FAKES=1 (اختبار المتصفح فقط): قارئا OCR وVision وهميان يقرآن «وصلاً تركيبياً» مشتقاً من أحدث جلسة تصوير حي (رمزها ومبلغ طلبها وحساب CCP واسم الدافع)،
// وإطارات تركيبية جاهزة عبر /__test/frames. لا صور حقيقية ولا مزوّد خارجي؛ ما يُختبر هو مسار التطبيق كله عدا الكاميرا والقراءة الفعلية.
let FRAMES = null; const SEEDED = {};
if (process.env.LIVE_FAKES) {
  const { parseReceipt } = await import("../src/ccp/engine.js"), { analyzeStructure } = await import("../src/ccp/forensics/index.js"), { baseFrames } = await import("./_live-synth.mjs");
  FRAMES = baseFrames({ seed: 1 }); await ctx.setSetting("sys:ccp_require_visual", true); const refs = new Map(); let seq = 1000, n = 0, nv = 0;
  const cur = async () => { const s = await ctx.db.one("SELECT code, order_id FROM vf_ccp_sessions ORDER BY created_at DESC, rowid DESC LIMIT 1"); if (!s) return null; const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=?", s.order_id), snap = JSON.parse(o.ccp_snapshot || "{}");
    if (!refs.has(o.id)) { const d = new Date(env.clock.t + 3600e3 - 30e3), z = (x, l = 2) => String(x).padStart(l, "0"); refs.set(o.id, `310072 Z001 ${d.getUTCFullYear()} ${z(d.getUTCMonth() + 1)} ${z(d.getUTCDate())} ${z(d.getUTCHours())}${z(d.getUTCMinutes())} ${String(seq++).padStart(5, "0")} ${(o.amount_minor / 100).toFixed(2).replace(".", ",")}`); }
    return { code: s.code, o, snap, ref: refs.get(o.id) }; };
  const textOf = async () => { const c = await cur(); if (!c) return ""; const amt = (c.o.amount_minor / 100).toFixed(2).replace(".", ","), tot = ((c.o.amount_minor + 3000) / 100).toFixed(2).replace(".", ",");
    return `Reçu de l'opération\nVERSEMENT ESPCES FOUKA\nBénéficiare ${c.snap.ccp_number}/${c.snap.ccp_key} MR TEST MERCHANT\nVERSEMENT ${amt}\nTAXE 30,00\nTOTAL ${tot}\nRéférence ${c.ref}\nDonneur d'ordre ${c.o.buyer_name_latin || c.o.buyer_name || ""}\nAdresse ${c.code}`; };
  ctx.ocr = { read: async () => { const k = n++ % 3; return { text: k === 1 ? "ALGERIE POSTE" : await textOf(), confidence: 0.9 }; } };
  ctx.vision = { read: async () => { const text = await textOf(), c = await cur(), p = parseReceipt(text, { amount_minor: c.o.amount_minor, ccp_number: c.snap.ccp_number, ccp_key: c.snap.ccp_key }), x = analyzeStructure(text, p); nv++; return { fields: { amount_minor: p.amount_minor, donor: x.donor, ccp_number: p.ccp_numbers[0] ?? null, date_at: p.date_at, op_ref: p.op_ref, code: c.code }, confidence: 0.9 }; } };
}
const mkAssertion = async (c) => { const p = b64u(enc.encode(JSON.stringify({ aud: "sabyor-verify", jti: "tj-" + randHex(8), iat: ctx.now(), exp: ctx.now() + 120, ...c }))); return p + "." + await hmacHex(ctx.cfg.SSO_SECRET, p); };
const apiKey = (await createApiKey(ctx, m.id, "e2e")).key;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com/gsi/client; style-src 'self' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const readBody = (req) => new Promise((res) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => res(new Uint8Array(Buffer.concat(c)))); });
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x"), body = await readBody(req);
    if (url.pathname.startsWith("/__test/")) {
      const j = body.length ? JSON.parse(new TextDecoder().decode(body)) : {}, send = (o) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
      if (url.pathname === "/__test/launch") return send({ url: `/merchant/#sso=${await mkAssertion({ sub: j.sub ?? "demo-tenant", name: j.name ?? "متجر النور", status: j.status ?? "active", plan: j.plan === null ? null : planSnap(j.plan ?? {}) })}` });   // ما تفعله المنصة عند «فتح SABYOR Verify»
      if (url.pathname === "/__test/frames" && FRAMES) { const F = j.seed ? (SEEDED[j.seed + ":" + (j.variant ?? 0)] ??= (await import("./_live-synth.mjs")).baseFrames({ seed: j.seed, variant: j.variant ?? 0 })) : FRAMES; return send({ full: Buffer.from(F.full).toString("base64"), angle: Buffer.from(F.angle).toString("base64"), detail: Buffer.from(F.detail).toString("base64") }); }
      if (url.pathname === "/__test/info") return send({ merchant_id: m.id, api_key: apiKey, mail_domain: ctx.cfg.MAIL_DOMAIN });
      if (url.pathname === "/__test/mail") { const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=?", j.order_id), to = mailAddr(env, o); const raw = await trustedMail(env, key, { to, txid: j.txid ?? "E2E" + Math.random().toString(36).slice(2, 9).toUpperCase(), amountText: j.amountText ?? (o.amount_minor / 100).toFixed(2).replace(".", ",") + " DA", sentAt: env.clock.t }); return send(await ingestEmail(ctx, { to, raw, receivedAtMs: env.clock.t })); }
      // مراجعة استثنائية حقيقية: بريد BaridiMob بلا توقيع DKIM (توجيه مضمَّن) → source_unverified → REVIEW_REQUIRED
      if (url.pathname === "/__test/review") { const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=?", j.order_id); await ctx.db.run("UPDATE vf_merchants SET settings=json_set(COALESCE(settings,'{}'),'$.protection.review_unverified',json(?)) WHERE id=?", j.opt_in === false ? "false" : "true", o.merchant_id); const to = mailAddr(env, o), pad = (n) => String(n).padStart(2, "0"), l = new Date(env.clock.t - 60_000 + 3600_000); const body = baridiBody({ txid: j.txid ?? "RV" + Math.random().toString(36).slice(2, 9).toUpperCase(), amountText: (o.amount_minor / 100).toFixed(2).replace(".", ",") + " DA", dateText: `${pad(l.getUTCDate())}/${pad(l.getUTCMonth() + 1)}/${l.getUTCFullYear()} ${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}:${pad(l.getUTCSeconds())}` }); const raw = plainMail({ headers: mailHeaders({ to, date: new Date(env.clock.t).toUTCString() }), body }); return send(await ingestEmail(ctx, { to, raw, receivedAtMs: env.clock.t })); }
      if (url.pathname === "/__test/advance") { env.clock.t += (j.seconds ?? 60) * 1000; await runJobs(ctx); return send({ ok: true }); }
      if (url.pathname === "/__test/live-debug") return send({ rows: await ctx.db.all("SELECT p.verdict, p.technical_status, p.reasons, substr(p.evidence,1,1400) AS ev FROM vf_proofs p WHERE p.kind='ccp_image' ORDER BY p.created_at DESC, p.id DESC LIMIT 2") });
      if (url.pathname === "/__test/jobs") { await runJobs(ctx); return send({ ok: true }); }
      if (url.pathname === "/__test/otp") return send({ code: env.otpSent.at(-1)?.code ?? null });
      res.writeHead(404); return res.end();
    }
    if (url.pathname.startsWith("/v1/")) {
      const query = Object.fromEntries(url.searchParams), headers = req.headers;
      const r = await env.app.handle({ method: req.method, path: url.pathname, query, headers, body, ip: "127.0.0.1" });
      const h = { ...r.headers }; res.writeHead(r.status, h); return res.end(r.body);
    }
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ""); if (p.endsWith("/")) p += "index.html"; let f = join(WEB, p);
    if (!f.startsWith(WEB) || /dev-mock/.test(f)) { res.writeHead(404); return res.end(); }
    try { const data = await readFile(f); res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream", "content-security-policy": CSP, "x-content-type-options": "nosniff", "cache-control": "no-store" }); res.end(data); } catch { res.writeHead(404); res.end("not found"); }
  } catch (e) { console.error(e); res.writeHead(500); res.end("err"); }
}).listen(PORT, "127.0.0.1", () => console.log(`real-server http://127.0.0.1:${PORT}  merchant: افتح POST /__test/launch (SSO)  admin admin@sabyor.test / admin-password-123`));
