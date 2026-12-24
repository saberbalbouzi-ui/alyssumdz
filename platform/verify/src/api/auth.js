import { HttpError, ok, parseCookies } from "../lib/http.js";
import { applySnapshot, parseSnapshot } from "./platform.js";
import { hashPassword, verifyPassword, randToken, sanitizeText, hmacHex, safeEq, jsonParse, b64u, unb64u, sha256Hex, fromHex } from "../lib/util.js";

const COOKIE = "vf_sid", SESSION_TTL = 12 * 3600;
const EMAIL_RE = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,24}$/;
const originOf = (u) => { try { return new URL(u).origin; } catch { return ""; } };

/** رمز CSRF مشتق من معرّف الجلسة (HMAC): يمكن إعادة إصداره من /v1/me لتبويب جديد/إعادة تحميل دون تخزين ولا تدوير يكسر تبويباً آخر. لا يقرؤه موقع آخر (SameSite=Strict + لا CORS). */
export const csrfOf = async (ctx, sid) => (await ctx.h("csrfv", sid)).slice(0, 40);
export async function createSession(ctx, user, ip) {
  const sid = randToken(32), csrf = await csrfOf(ctx, sid), now = ctx.now();
  await ctx.db.run("INSERT INTO vf_sessions (sid_hash,user_id,csrf_hash,created_at,expires_at,ip_hash) VALUES (?,?,?,?,?,?)", await ctx.h("sid", sid), user.id, await ctx.h("csrf", csrf), now, now + SESSION_TTL, ip ? await ctx.h("ip", ip) : null);
  return { sid, csrf, cookie: `${COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL}` };
}
/** جلسة من الكوكي: تتحقق من الصلاحية، وCSRF (ترويسة X-CSRF) وOrigin لغير GET. */
export async function sessionAuth(ctx, req) {
  const sid = parseCookies(req.headers.cookie)[COOKIE]; if (!sid) return null;
  const row = await ctx.db.one("SELECT s.*, u.email, u.role, u.merchant_id, u.status AS ustatus FROM vf_sessions s JOIN vf_users u ON u.id=s.user_id WHERE s.sid_hash=?", await ctx.h("sid", sid));
  if (!row || row.expires_at < ctx.now() || row.ustatus !== "active") return null;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const o = req.headers.origin; if (o && ctx.cfg.PUBLIC_URL && originOf(o) !== originOf(ctx.cfg.PUBLIC_URL)) throw new HttpError(403, "bad_origin", "أصل الطلب غير مسموح");
    if (!(await ctx.h("csrf", String(req.headers["x-csrf"] ?? ""))).length || !safeEq(await ctx.h("csrf", String(req.headers["x-csrf"] ?? "")), row.csrf_hash)) throw new HttpError(403, "csrf", "رمز CSRF غير صالح");
  }
  return { user: { id: row.user_id, email: row.email, role: row.role, merchant_id: row.merchant_id }, sid_hash: row.sid_hash };
}
export async function apiKeyAuth(ctx, req) {
  const m = /^Bearer\s+(vk_[A-Za-z0-9_-]{20,80})$/.exec(String(req.headers.authorization ?? "")); if (!m) return null;
  const row = await ctx.db.one("SELECT * FROM vf_api_keys WHERE key_hash=? AND revoked_at IS NULL", await ctx.h("key", m[1])); if (!row) return null;
  await ctx.db.run("UPDATE vf_api_keys SET last_used=? WHERE id=?", ctx.now(), row.id); return { key: row, merchant_id: row.merchant_id, scopes: jsonParse(row.scopes, []) };
}
export async function createApiKey(ctx, merchantId, label, scopes = ["payments:write", "payments:read"]) {
  const key = "vk_live_" + randToken(24), prefix = key.slice(0, 12);
  const r = await ctx.db.run("INSERT INTO vf_api_keys (merchant_id,key_hash,prefix,scopes,label,created_at) VALUES (?,?,?,?,?,?)", merchantId, await ctx.h("key", key), prefix, JSON.stringify(scopes), sanitizeText(label, 60), ctx.now()); return { id: r.id, key, prefix };
}
async function newMerchantWithUser(ctx, { name, email, password, mode = "standalone" }) {
  const now = ctx.now(), { salt, hash } = await hashPassword(password), plan = await ctx.db.one("SELECT id FROM vf_plans WHERE active=1 ORDER BY monthly_price_minor, id LIMIT 1");
  const [mr] = await ctx.db.batch([["INSERT INTO vf_merchants (name,status,mode,plan_id,settings,created_at) VALUES (?,?,?,?,?,?)", sanitizeText(name, 80) || "متجر", "active", mode, plan?.id ?? null, "{}", now]]);
  const merchantId = mr.id; const u = await ctx.db.run("INSERT INTO vf_users (merchant_id,email,pw_salt,pw_hash,role,created_at) VALUES (?,?,?,?,?,?)", merchantId, email, salt, hash, "merchant", now);
  return { merchantId, userId: u.id };
}
const meView = async (ctx, user) => { const merchant = user.merchant_id ? await ctx.db.one("SELECT id,name,status,mode,plan_id,sms_layer,entitled FROM vf_merchants WHERE id=?", user.merchant_id) : null; return { user, merchant, deployment: ctx.cfg.DEPLOYMENT, apps_url: ctx.cfg.APPS_URL || null }; };

export function authRoutes(r, ctx) {
  r.post("/v1/auth/register", { auth: "public" }, async (req) => {
    if (ctx.cfg.DEPLOYMENT === "integrated") throw new HttpError(403, "managed_by_sabyor", "الحساب يُنشأ تلقائياً من حساب SABYOR؛ افتح الخدمة من صفحة SABYOR Apps");
    if ((await ctx.setting("registration_open", true)) === false) throw new HttpError(403, "registration_closed", "التسجيل مغلق");
    await ctx.limit("reg:" + req.ip, 10, 3600); const b = req.json(), email = String(b.email ?? "").trim().toLowerCase(), pw = String(b.password ?? "");
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "validation_error", "بريد غير صالح", { email: "invalid" }); if (pw.length < 10 || pw.length > 200) throw new HttpError(400, "validation_error", "كلمة المرور 10 أحرف فأكثر", { password: "weak" });
    if (await ctx.db.one("SELECT 1 FROM vf_users WHERE email=?", email)) throw new HttpError(409, "email_taken", "البريد مستخدم");
    const { merchantId, userId } = await newMerchantWithUser(ctx, { name: b.name, email, password: pw }); await ctx.audit("user:" + userId, "merchant.register", merchantId);
    return ok({ ok: true, merchant_id: merchantId }, 201);
  });
  r.post("/v1/auth/login", { auth: "public" }, async (req) => {
    const b = req.json(), email = String(b.email ?? "").trim().toLowerCase(); await ctx.limit("login:" + req.ip, 20, 600); await ctx.limit("loginu:" + email, 10, 900);
    const u = await ctx.db.one("SELECT * FROM vf_users WHERE email=?", email), fail = () => new HttpError(401, "invalid_credentials", "بيانات الدخول غير صحيحة");
    if (ctx.cfg.DEPLOYMENT === "integrated" && u?.role !== "admin") { await hashPassword("x", "00".repeat(16)); throw new HttpError(403, "managed_by_sabyor", "ادخل من صفحة SABYOR Apps بحساب SABYOR"); }      // التجار بلا كلمات مرور هنا؛ كلمة المرور لمشغّلي الخدمة فقط
    if (!u || u.status !== "active") { await hashPassword("x", "00".repeat(16)); throw fail(); }                      // تسوية زمن الرد
    if (u.locked_until > ctx.now()) throw new HttpError(423, "locked", "الحساب مقفل مؤقتاً بعد محاولات فاشلة");
    if (!(await verifyPassword(String(b.password ?? ""), u.pw_salt, u.pw_hash))) { const n = u.failed_logins + 1; await ctx.db.run("UPDATE vf_users SET failed_logins=?, locked_until=? WHERE id=?", n >= 5 ? 0 : n, n >= 5 ? ctx.now() + 900 : 0, u.id); throw fail(); }
    await ctx.db.run("UPDATE vf_users SET failed_logins=0, locked_until=0, last_login=? WHERE id=?", ctx.now(), u.id);
    const s = await createSession(ctx, u, req.ip), user = { id: u.id, email: u.email, role: u.role, merchant_id: u.merchant_id }; await ctx.audit("user:" + u.id, "login", u.id);
    return ok({ csrf: s.csrf, ...(await meView(ctx, user)) }, 200, { "set-cookie": s.cookie });
  });
  r.post("/v1/auth/logout", { auth: "session" }, async (req) => { await ctx.db.run("DELETE FROM vf_sessions WHERE sid_hash=?", req.session.sid_hash); return ok({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` }); });
  r.get("/v1/me", { auth: "session" }, async (req) => { const sid = parseCookies(req.headers.cookie)[COOKIE]; return ok({ csrf: await csrfOf(ctx, sid), ...(await meView(ctx, req.user)) }); });
  /* الوضع A: تأكيد هوية SABYOR الموقَّع (HMAC) — مرة واحدة (jti)، صلاحية قصيرة، aud ثابتة. الحساب يُنشأ آلياً عند أول دخول بلا تسجيل جديد. */
  r.post("/v1/auth/sso", { auth: "public" }, async (req) => {
    if (!ctx.cfg.SSO_SECRET) throw new HttpError(503, "sso_disabled", "الدخول الموحّد غير مفعّل"); await ctx.limit("sso:" + req.ip, 30, 600);
    const [p, sig] = String(req.json().assertion ?? "").split("."); if (!p || !sig) throw new HttpError(400, "bad_assertion", "تأكيد غير صالح");
    if (!safeEq(await hmacHex(ctx.cfg.SSO_SECRET, p), sig)) throw new HttpError(401, "bad_signature", "توقيع غير صالح");
    const c = jsonParse(new TextDecoder().decode(unb64u(p)), null), now = ctx.now(); if (!c || c.aud !== "sabyor-verify" || !c.sub || !c.jti || !(c.exp > now) || c.exp - now > 600 || (c.iat && c.iat > now + 60)) throw new HttpError(401, "bad_assertion", "تأكيد منتهٍ أو غير صالح");
    try { await ctx.db.run("INSERT INTO vf_sso_jti (jti,exp) VALUES (?,?)", String(c.jti).slice(0, 80), c.exp); } catch { throw new HttpError(401, "replayed", "تأكيد مستخدم سابقاً"); }
    await ctx.db.run("DELETE FROM vf_sso_jti WHERE exp<?", now - 60);
    const snap = parseSnapshot({ ...c, as_of: c.as_of ?? c.iat }); if (!snap) throw new HttpError(400, "bad_assertion", "تأكيد غير مكتمل"); const { merchantId } = await applySnapshot(ctx, snap);
    const user = await ctx.db.one("SELECT * FROM vf_users WHERE merchant_id=? AND role='merchant' ORDER BY id LIMIT 1", merchantId); if (!user || user.status !== "active") throw new HttpError(403, "disabled", "الحساب معطّل");
    const s = await createSession(ctx, user, req.ip); return ok({ csrf: s.csrf, ...(await meView(ctx, { id: user.id, email: user.email, role: user.role, merchant_id: user.merchant_id })) }, 200, { "set-cookie": s.cookie });
  });
  r.post("/v1/admin/bootstrap", { auth: "public" }, async (req) => {
    await ctx.limit("boot:" + req.ip, 5, 3600); if (!ctx.cfg.BOOTSTRAP_TOKEN || !safeEq(String(req.headers["x-bootstrap-token"] ?? ""), ctx.cfg.BOOTSTRAP_TOKEN)) throw new HttpError(403, "forbidden", "ممنوع");
    if (await ctx.db.one("SELECT 1 FROM vf_users WHERE role='admin'")) throw new HttpError(409, "already_bootstrapped", "تمت التهيئة سابقاً");
    const b = req.json(), email = String(b.email ?? "").trim().toLowerCase(), pw = String(b.password ?? ""); if (!EMAIL_RE.test(email) || pw.length < 12) throw new HttpError(400, "validation_error", "بريد صالح وكلمة مرور 12 حرفاً فأكثر");
    const { salt, hash } = await hashPassword(pw); const u = await ctx.db.run("INSERT INTO vf_users (merchant_id,email,pw_salt,pw_hash,role,created_at) VALUES (NULL,?,?,?,?,?)", email, salt, hash, "admin", ctx.now()); await ctx.audit("bootstrap", "admin.create", u.id); return ok({ ok: true }, 201);
  });
}
export { sha256Hex, b64u, fromHex };
