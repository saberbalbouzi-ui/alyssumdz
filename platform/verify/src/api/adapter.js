import { HttpError, ok } from "../lib/http.js";
import { merchantView } from "../core/orders.js";
import { sha256Hex } from "../lib/util.js";

/** واجهة المحوّل: إنشاء/استعلام مدفوعات بمفتاح API. Idempotency-Key إلزامي في الإنشاء: نفس المفتاح+نفس الجسم = نفس الرد، ونفس المفتاح بجسم مختلف = 409. */
export function adapterRoutes(r, ctx, create) {
  r.post("/v1/payments", { auth: "merchant", scope: "payments:write", api_only: true, limit: { key: "apay", max: 300, win: 3600 } }, async (req) => {
    const key = String(req.headers["idempotency-key"] ?? ""); if (!/^[A-Za-z0-9._:-]{8,100}$/.test(key)) throw new HttpError(400, "idempotency_key_required", "Idempotency-Key مطلوب (8–100 حرفاً)");
    const reqHash = await sha256Hex(req.bytes), prior = await ctx.db.one("SELECT * FROM vf_idem WHERE merchant_id=? AND k=?", req.merchantId, key);
    if (prior) { if (prior.req_hash !== reqHash) throw new HttpError(409, "idempotency_conflict", "مفتاح Idempotency مستخدم بجسم مختلف"); return { status: 201, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "idempotent-replay": "true" }, body: await ctx.unseal(prior.response, "idem:" + req.merchantId) }; }
    const { body } = await create(req), text = JSON.stringify(body);
    try { await ctx.db.run("INSERT INTO vf_idem (merchant_id,k,req_hash,response,created_at) VALUES (?,?,?,?,?)", req.merchantId, key, reqHash, await ctx.seal(text, "idem:" + req.merchantId), ctx.now()); } catch { /* سباق: المنفّذ الآخر سبق؛ يبقى طلب واحد بفضل external_ref/المفتاح */ }
    return { status: 201, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, body: text };
  });
  r.get("/v1/payments/:id", { auth: "merchant", scope: "payments:read", api_only: true }, async (req) => { const o = await ctx.db.one("SELECT * FROM vf_orders WHERE id=? AND merchant_id=?", req.params.id, req.merchantId); if (!o) throw new HttpError(404, "not_found", "غير موجود"); return ok(merchantView(o)); });
  r.get("/v1/payments", { auth: "merchant", scope: "payments:read", api_only: true }, async (req) => {
    const ref = String(req.query.external_ref ?? ""); if (!ref) throw new HttpError(400, "validation_error", "external_ref مطلوب"); const o = await ctx.db.one("SELECT * FROM vf_orders WHERE merchant_id=? AND external_ref=?", req.merchantId, ref); return ok({ items: o ? [merchantView(o)] : [] });
  });
}
