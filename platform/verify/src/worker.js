/* نقطة دخول Cloudflare Worker: HTTP (API + الأصول الثابتة) + معالج البريد (Email Routing) + cron. لا منطق أعمال هنا. */
import { createCtx } from "./core/ctx.js";
import { createApp } from "./api/app.js";
import { ingestEmail } from "./engine/email.js";
import { dohTxt } from "./lib/dns.js";
import { httpOcr } from "./ccp/engine.js";
import { httpOtpSender } from "./antiscam/otp.js";
import { SEC_HEADERS } from "./lib/http.js";

const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com; frame-src https://challenges.cloudflare.com https://accounts.google.com; connect-src 'self' https://accounts.google.com; img-src 'self' data: blob:; style-src 'self' https://accounts.google.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
function build(env) {
  const fetchFn = (...a) => fetch(...a);
  const store = env.PROOFS ? { put: (k, v) => env.PROOFS.put(k, v), get: async (k) => { const o = await env.PROOFS.get(k); return o ? new Uint8Array(await o.arrayBuffer()) : null; }, delete: (k) => env.PROOFS.delete(k) } : null;
  const ctx = createCtx({ d1: env.DB, env, fetchFn, dns: dohTxt(fetchFn), store });
  ctx.ocr = httpOcr(ctx); ctx.otp = httpOtpSender(ctx); return ctx;
}
async function readRaw(message, max = 700_000) {
  if (message.rawSize > max) return null; const reader = message.raw.getReader(), chunks = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max) return null; chunks.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}
export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (!u.pathname.startsWith("/v1/")) { if (!env.ASSETS) return new Response("not found", { status: 404 }); const res = await env.ASSETS.fetch(request), h = new Headers(res.headers); h.set("content-security-policy", CSP); for (const [k, v] of Object.entries(SEC_HEADERS)) if (k !== "cache-control") h.set(k, v); h.set("x-robots-tag", "noindex"); return new Response(res.body, { status: res.status, headers: h }); }
    let res;
    try {
      const ctx = build(env), app = createApp(ctx), headers = {}; request.headers.forEach((v, k) => (headers[k] = v));
      const body = ["GET", "HEAD"].includes(request.method) ? new Uint8Array(0) : new Uint8Array(await request.arrayBuffer()).subarray(0, 4_000_000);
      res = await app.handle({ method: request.method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers, body, ip: request.headers.get("cf-connecting-ip") || "0" });
    } catch (e) { console.error("boot", e?.message); res = { status: 503, headers: { "content-type": "application/json", ...SEC_HEADERS }, body: '{"error":{"code":"unavailable","message":"الخدمة غير جاهزة"}}' }; }
    return new Response(res.status === 204 ? null : res.body, { status: res.status, headers: res.headers });
  },
  /** Cloudflare Email Routing → Email Worker: يستقبل الرسالة تلقائياً دون تدخل بشري */
  async email(message, env) {
    try { const raw = await readRaw(message); if (!raw) return; const r = await ingestEmail(build(env), { to: message.to, raw, receivedAtMs: Date.now() }); console.log("email", r.status, r.reason ?? ""); }
    catch (e) { console.error("email_error", e?.message); }       // لا نرتدّ البريد: الفشل يُسجَّل ويُعالج تقنياً
  },
  async scheduled(_e, env, ectx) { ectx.waitUntil((async () => { const r = await createApp(build(env)).cron(); console.log("cron", JSON.stringify(r)); })().catch((e) => console.error("cron", e?.message))); },
};
