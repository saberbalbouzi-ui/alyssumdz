import { HttpError, ok } from "../lib/http.js";
import { hmacHex, safeEq, jsonParse, randToken, sanitizeText, hashPassword } from "../lib/util.js";

/**
 * التكامل مع منصة SABYOR (الوضع المتكامل): الهوية والاشتراك والحدود والفوترة مصدرها المنصة وحدها.
 * Verify لا يُنشئ اشتراكات ولا حسابات تجار بنفسه في هذا الوضع؛ يستقبل «لقطة» موقَّعة من المنصة (تأكيد SSO أو مزامنة خادمية) ويطبّقها.
 * اللقطة: { sub, name, status:'active'|'suspended', as_of, plan:{id,name,ops_limit,ccp,sms_layer,period_start,period_end}|null }
 *  - plan=null ⇒ لا اشتراك فعّال: يبقى التاجر يرى سجلّه لكن لا يُنشئ طلبات جديدة (402 subscription_required).
 *  - as_of رقم متزايد: لقطة أقدم من المطبَّقة تُهمل (لا ارتداد بإعادة بث قديمة).
 */
const SYNC_TOL = 300;
export function parseSnapshot(c) {
  if (!c || typeof c !== "object" || !c.sub || String(c.sub).length > 80) return null;
  const st = c.status === "suspended" ? "suspended" : "active", out = { sub: String(c.sub), name: sanitizeText(c.name, 80) || "SABYOR", status: st, as_of: Math.floor(+c.as_of) || 0, plan: null };
  if (c.plan && typeof c.plan === "object") {
    const p = c.plan, id = String(p.id ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30), n = (v, d, hi) => { const x = Math.floor(+v); return Number.isFinite(x) && x >= 0 && x <= hi ? x : d; };
    if (!id) return null; out.plan = { id: "sab_" + id, name: sanitizeText(p.name, 60) || id, ops_limit: n(p.ops_limit, 0, 10_000_000), ccp: p.ccp ? 1 : 0, sms_layer: p.sms_layer ? 1 : 0, period_start: n(p.period_start, 0, 4e9), period_end: n(p.period_end, 0, 4e9) };
    if (!(out.plan.period_end > out.plan.period_start)) return null;
  }
  return out;
}
/** يطبّق اللقطة: يُنشئ التاجر عند أول مرة (بلا تسجيل ولا كلمة مرور قابلة للاستعمال)، ثم يحدّث الاشتراك والحدود. يعيد merchantId. */
export async function applySnapshot(ctx, snap) {
  const now = ctx.now(); let link = await ctx.db.one("SELECT * FROM vf_identity_links WHERE provider='sabyor' AND external_id=?", snap.sub), created = false;
  if (!link) {
    const email = `sabyor+${snap.sub.replace(/[^A-Za-z0-9]/g, "").slice(0, 40)}@sso.invalid`, { salt, hash } = await hashPassword(randToken(32));
    const [mr] = await ctx.db.batch([["INSERT INTO vf_merchants (name,status,mode,plan_id,settings,created_at) VALUES (?,?,?,?,?,?)", snap.name, "active", "integrated", null, "{}", now]]);
    await ctx.db.run("INSERT INTO vf_users (merchant_id,email,pw_salt,pw_hash,role,created_at) VALUES (?,?,?,?,?,?)", mr.id, email, salt, hash, "merchant", now);
    await ctx.db.run("INSERT INTO vf_identity_links (provider,external_id,merchant_id,created_at) VALUES ('sabyor',?,?,?)", snap.sub, mr.id, now); link = { merchant_id: mr.id }; created = true; await ctx.audit("platform", "merchant.provision", mr.id, { provider: "sabyor" });
  }
  const m = await ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", link.merchant_id); if (!created && snap.as_of && snap.as_of < m.synced_at) return { merchantId: m.id, stale: true };
  const st = jsonParse(m.settings, {}), stmts = [];
  let status = m.status;
  if (snap.status === "suspended") { status = "suspended"; st.suspended_by = "platform"; } else if (m.status === "suspended" && st.suspended_by === "platform") { status = "active"; delete st.suspended_by; }      // لا يُرفع إيقاف قرره مشغّل Verify
  if (snap.plan) {
    const p = snap.plan;
    stmts.push(["INSERT INTO vf_plans (id,name,monthly_price_minor,ops_limit,ccp_allowed,sms_layer_allowed,active,created_at) VALUES (?,?,0,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, ops_limit=excluded.ops_limit, ccp_allowed=excluded.ccp_allowed, sms_layer_allowed=excluded.sms_layer_allowed", p.id, p.name, p.ops_limit, p.ccp, p.sms_layer, now]);
    stmts.push(["UPDATE vf_subscriptions SET status='replaced' WHERE merchant_id=? AND status='active'", m.id], ["INSERT INTO vf_subscriptions (merchant_id,plan_id,period_start,period_end) VALUES (?,?,?,?)", m.id, p.id, p.period_start, p.period_end]);
    stmts.push(["UPDATE vf_merchants SET name=?, status=?, plan_id=?, sms_layer=?, entitled=1, ops_limit_override=NULL, settings=?, synced_at=? WHERE id=?", snap.name, status, p.id, p.sms_layer, JSON.stringify(st), snap.as_of || now, m.id]);
  } else {
    stmts.push(["UPDATE vf_subscriptions SET status='replaced' WHERE merchant_id=? AND status='active'", m.id]);
    stmts.push(["UPDATE vf_merchants SET name=?, status=?, entitled=0, sms_layer=0, settings=?, synced_at=? WHERE id=?", snap.name, status, JSON.stringify(st), snap.as_of || now, m.id]);
  }
  await ctx.db.batch(stmts); if (status === "suspended") await ctx.db.run("UPDATE vf_devices SET status='revoked', revoked_at=? WHERE merchant_id=? AND status='active'", now, m.id);
  return { merchantId: m.id, created };
}
/** مزامنة خادمية موقَّعة من المنصة (تُستدعى عند تغيّر الاشتراك دون انتظار دخول التاجر) */
export function platformRoutes(r, ctx) {
  r.post("/v1/platform/sync", { auth: "public" }, async (req) => {
    if (ctx.cfg.DEPLOYMENT !== "integrated" || !ctx.cfg.SSO_SECRET) throw new HttpError(404, "not_found", "غير متاح"); await ctx.limit("psync:" + req.ip, 300, 60);
    const m = /^t=(\d{9,12}),v1=([0-9a-f]{64})$/.exec(String(req.headers["x-sabyor-signature"] ?? "")), raw = req.text();
    if (!m || Math.abs(ctx.now() - +m[1]) > SYNC_TOL || !safeEq(await hmacHex(ctx.cfg.SSO_SECRET, m[1] + "." + raw), m[2])) throw new HttpError(401, "bad_signature", "توقيع غير صالح");
    const snap = parseSnapshot(jsonParse(raw, null)); if (!snap) throw new HttpError(400, "validation_error", "لقطة غير صالحة"); const r2 = await applySnapshot(ctx, snap); await ctx.audit("platform", "merchant.sync", r2.merchantId, { stale: !!r2.stale });
    return ok({ ok: true, stale: !!r2.stale });
  });
}
