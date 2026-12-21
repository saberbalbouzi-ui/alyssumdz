/* مزوّدو التحقق الخارجيون: Cloudflare Turnstile وGoogle ID token. كل آلية مستقلة وقابلة للتهيئة؛ لا تُعدّ إثباتاً لهوية مدنية ولا لملكية الهاتف. */
import { b64u, enc, unb64u } from "../lib/util.js";

export const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export async function verifyTurnstile(ctx, token, ip) {
  if (!ctx.cfg.TURNSTILE_SECRET) return { ok: false, reason: "not_configured" };
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) return { ok: false, reason: "missing_token" };
  try {
    const body = new URLSearchParams({ secret: ctx.cfg.TURNSTILE_SECRET, response: token }); if (ip && ip !== "0") body.set("remoteip", ip);
    const r = await ctx.fetchFn(TURNSTILE_URL, { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" } });
    if (r.status !== 200) return { ok: false, reason: "provider_error" };
    const j = JSON.parse(await r.text()); return j.success === true ? { ok: true } : { ok: false, reason: "failed", codes: j["error-codes"] ?? [] };
  } catch { return { ok: false, reason: "provider_unreachable" }; }
}
export const GOOGLE_JWKS = "https://www.googleapis.com/oauth2/v3/certs";
const jwksCache = { t: 0, keys: null };
async function jwks(ctx) {
  if (jwksCache.keys && ctx.nowMs() - jwksCache.t < 3_600_000) return jwksCache.keys;
  const r = await ctx.fetchFn(GOOGLE_JWKS); if (r.status !== 200) throw new Error("jwks_unavailable");
  jwksCache.keys = JSON.parse(await r.text()).keys ?? []; jwksCache.t = ctx.nowMs(); return jwksCache.keys;
}
export const _resetJwksCache = () => { jwksCache.keys = null; jwksCache.t = 0; };
/** يتحقق من ID token لـGoogle (RS256): التوقيع، iss، aud، exp، email_verified. يعيد { ok, sub } — تُخزَّن بصمة sub فقط. */
export async function verifyGoogleIdToken(ctx, idToken) {
  if (!ctx.cfg.GOOGLE_CLIENT_ID) return { ok: false, reason: "not_configured" };
  const parts = String(idToken ?? "").split("."); if (parts.length !== 3 || idToken.length > 4096) return { ok: false, reason: "malformed" };
  try {
    const header = JSON.parse(new TextDecoder().decode(unb64u(parts[0]))), claims = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
    if (header.alg !== "RS256") return { ok: false, reason: "alg" };
    const jwk = (await jwks(ctx)).find((k) => k.kid === header.kid); if (!jwk) return { ok: false, reason: "unknown_kid" };
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(parts[2]), enc.encode(parts[0] + "." + parts[1])))) return { ok: false, reason: "signature" };
    const now = ctx.now(); if (!["accounts.google.com", "https://accounts.google.com"].includes(claims.iss)) return { ok: false, reason: "iss" };
    if (claims.aud !== ctx.cfg.GOOGLE_CLIENT_ID) return { ok: false, reason: "aud" }; if (!(claims.exp > now) || (claims.iat && claims.iat > now + 300)) return { ok: false, reason: "exp" };
    if (claims.email_verified !== true && claims.email_verified !== "true") return { ok: false, reason: "email_unverified" };
    return { ok: true, sub: String(claims.sub), name: typeof claims.name === "string" ? claims.name : null };
  } catch { return { ok: false, reason: "invalid" }; }
}
