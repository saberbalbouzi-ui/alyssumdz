import { Router, HttpError, ok, errBody, requestHelpers, SEC_HEADERS } from "../lib/http.js";
import { authRoutes, sessionAuth, apiKeyAuth } from "./auth.js";
import { merchantRoutes } from "./merchant.js";
import { buyerRoutes } from "./buyer.js";
import { adminRoutes } from "./admin.js";
import { deviceRoutes, deviceAuth } from "./device.js";
import { adapterRoutes } from "./adapter.js";
import { platformRoutes } from "./platform.js";
import { runJobs } from "../jobs.js";

export function createApp(ctx) {
  const r = new Router();
  authRoutes(r, ctx); platformRoutes(r, ctx); const { create } = merchantRoutes(r, ctx); buyerRoutes(r, ctx); adminRoutes(r, ctx); deviceRoutes(r, ctx); adapterRoutes(r, ctx, create);
  r.get("/v1/health", { auth: "public" }, async () => ok({ ok: true, service: "sabyor-verify" }));
  async function handle({ method, path, query = {}, headers = {}, body = new Uint8Array(0), ip = "0" }) {
    const hdrs = {}; for (const [k, v] of Object.entries(headers)) hdrs[k.toLowerCase()] = v;
    try {
      if (method === "OPTIONS") return { status: 204, headers: { ...SEC_HEADERS }, body: "" };
      const { route, params, pathHit } = r.match(method, path); if (!route) throw new HttpError(pathHit ? 405 : 404, pathHit ? "method_not_allowed" : "not_found", pathHit ? "الطريقة غير مسموحة" : "غير موجود");
      const req = { method, path, query, headers: hdrs, ip, params, ...requestHelpers(body) }, o = route.opts;
      await ctx.limit("ip:" + ip, 600, 60);
      if (o.auth === "session" || o.auth === "admin" || o.auth === "merchant") {
        const key = o.auth === "merchant" && !o.session_only ? await apiKeyAuth(ctx, req) : null, s = key ? null : await sessionAuth(ctx, req);
        if (!key && !s) throw new HttpError(401, "unauthorized", "يلزم تسجيل الدخول");
        if (o.auth === "admin" && s?.user.role !== "admin") throw new HttpError(s ? 403 : 401, s ? "forbidden" : "unauthorized", "صلاحية المدير مطلوبة");
        if (o.auth === "merchant") {
          if (s && s.user.role !== "merchant") throw new HttpError(403, "forbidden", "حساب التاجر مطلوب"); if (o.api_only && !key) throw new HttpError(401, "api_key_required", "مفتاح API مطلوب");
          const merchantId = key ? key.merchant_id : s.user.merchant_id; if (key && o.scope && !key.scopes.includes(o.scope)) throw new HttpError(403, "insufficient_scope", "نطاق المفتاح لا يسمح");
          const mm = await ctx.db.one("SELECT status FROM vf_merchants WHERE id=?", merchantId); if (!mm) throw new HttpError(403, "forbidden", "تاجر غير معروف"); if (mm.status !== "active" && method !== "GET") throw new HttpError(403, "merchant_suspended", "حساب التاجر موقوف");
          req.merchantId = merchantId; req.actor = key ? `key:${key.key.id}` : `user:${s.user.id}`; req.user = s?.user ?? null;
        } else { req.user = s.user; req.session = s; req.actor = `admin:${s.user.id}`; }
        if (o.auth === "session") { if (!s) throw new HttpError(401, "unauthorized", "يلزم تسجيل الدخول"); req.user = s.user; req.session = s; req.actor = `user:${s.user.id}`; }
      } else if (o.auth === "device") req.device = await deviceAuth(ctx, req);
      if (o.limit) await ctx.limit(`${o.limit.key}:${req.merchantId ?? req.user?.id ?? ip}`, o.limit.max, o.limit.win);
      return await route.handler(req);
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, headers: { "content-type": "application/json; charset=utf-8", ...SEC_HEADERS, ...e.headers }, body: JSON.stringify(errBody(e)) };
      console.error("verify_error", e?.stack ?? e);
      return { status: 500, headers: { "content-type": "application/json; charset=utf-8", ...SEC_HEADERS }, body: JSON.stringify({ error: { code: "internal", message: "خطأ داخلي" } }) };
    }
  }
  return { handle, cron: () => runJobs(ctx), router: r };
}
