import { DB } from "../lib/db.js";
import { hmacHex, nowS, safeEq, seal, unseal } from "../lib/util.js";
import { HttpError } from "../lib/http.js";

/** إعداد الخدمة من متغيرات البيئة (الأسرار لا تدخل المستودع أبداً). الفشل مُغلق: مفاتيح قصيرة = رفض الإقلاع. */
export function readConfig(env = {}) {
  const s = (k, d = "") => (typeof env[k] === "string" ? env[k] : d);
  const cfg = { ENVIRONMENT: s("ENVIRONMENT", "production"), PUBLIC_URL: s("PUBLIC_URL").replace(/\/+$/, ""), MAIL_DOMAIN: s("MAIL_DOMAIN").toLowerCase(),
    HASH_KEY: s("HASH_KEY"), SEAL_KEY: s("SEAL_KEY"), SSO_SECRET: s("SSO_SECRET"), DEPLOYMENT: s("DEPLOYMENT", "integrated") === "standalone" ? "standalone" : "integrated", APPS_URL: s("APPS_URL").replace(/\/+$/, ""), BOOTSTRAP_TOKEN: s("BOOTSTRAP_TOKEN"),
    TURNSTILE_SECRET: s("TURNSTILE_SECRET"), TURNSTILE_SITE_KEY: s("TURNSTILE_SITE_KEY"), GOOGLE_CLIENT_ID: s("GOOGLE_CLIENT_ID"),
    OTP_URL: s("OTP_URL"), OTP_TOKEN: s("OTP_TOKEN"), OCR_ENDPOINT: s("OCR_ENDPOINT"), OCR_TOKEN: s("OCR_TOKEN"), OCR_MODEL: s("OCR_MODEL"), PLATFORM_API_URL: s("PLATFORM_API_URL").replace(/\/+$/, ""), VISION_PROVIDER: s("VISION_PROVIDER"), VISION_API_KEY: s("VISION_API_KEY"), VISION_SECRET: s("VISION_SECRET"), VISION_API_URL: s("VISION_API_URL"), VISION_MODEL: s("VISION_MODEL"), DOH_URL: s("DOH_URL", "https://cloudflare-dns.com/dns-query") };
  const problems = [];
  if (cfg.HASH_KEY.length < 32) problems.push("HASH_KEY"); if (cfg.SEAL_KEY.length < 32) problems.push("SEAL_KEY"); if (!cfg.MAIL_DOMAIN) problems.push("MAIL_DOMAIN"); if (!/^https:\/\//.test(cfg.PUBLIC_URL) && cfg.ENVIRONMENT === "production") problems.push("PUBLIC_URL");
  if (problems.length) throw new Error("verify_config_invalid:" + problems.join(","));
  return cfg;
}

/** السياق: كل الاعتماديات الخارجية تُحقن (قاعدة، ساعة، fetch، DNS، OCR، تخزين الصور، مرسل OTP) فيمكن اختبارها بلا شبكة. */
export function createCtx({ d1, env, clock = () => Date.now(), fetchFn = (...a) => fetch(...a), dns = null, ocr = null, store = null, otp = null }) {
  const cfg = readConfig(env), db = new DB(d1);
  const ctx = { cfg, db, clock, fetchFn, dns, ocr, store, otp, now: () => nowS(clock()), nowMs: () => clock(), _settings: null,
    /** تجزئة مفتاحية لأي قيمة حساسة (هاتف، بصمة جهاز، معرف معاملة…): لا تُخزَّن القيم الخام */
    h: (kind, value) => hmacHex(cfg.HASH_KEY, kind + ":" + String(value)),
    seal: (plain, aad = "") => seal(cfg.SEAL_KEY, plain, aad), unseal: (blob, aad = "") => unseal(cfg.SEAL_KEY, blob, aad),
    async audit(actor, action, target = null, detail = null) { await db.run("INSERT INTO vf_audit (at,actor,action,target,detail) VALUES (?,?,?,?,?)", ctx.now(), String(actor).slice(0, 80), action, target == null ? null : String(target).slice(0, 80), detail == null ? null : JSON.stringify(detail).slice(0, 800)); },
    /** نافذة معدّل ذرّية: الإدراج مشروط بالعدّ في أمر واحد (الطلبات المتزامنة لا تتجاوز السقف). ترجع null أو ثواني الانتظار. */
    async rate(key, max, win) {
      const now = ctx.now(), ins = await db.run("INSERT INTO vf_rate (k,t) SELECT ?,? WHERE (SELECT COUNT(*) FROM vf_rate WHERE k=? AND t>?) < ?", key, now, key, now - win, max);
      if (ins.changes === 0) { const r = await db.one("SELECT MIN(t) AS o FROM vf_rate WHERE k=? AND t>?", key, now - win); return Math.max(1, (r?.o ?? now) + win - now); }
      return null;
    },
    async limit(key, max, win) { const w = await ctx.rate(key, max, win); if (w) throw new HttpError(429, "rate_limited", "محاولات كثيرة؛ حاول لاحقاً", null, { "retry-after": String(w) }); },
    async setting(k, d) { if (arguments.length < 2) d = null; if (!ctx._settings) { ctx._settings = {}; for (const r of await db.all("SELECT k,v FROM vf_settings")) { try { ctx._settings[r.k] = JSON.parse(r.v); } catch { /* قيمة تالفة تُتجاهل */ } } } return k in ctx._settings ? ctx._settings[k] : d; },
    async setSetting(k, v) { await db.run("INSERT INTO vf_settings (k,v,updated_at) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated_at=excluded.updated_at", k, JSON.stringify(v), ctx.now()); if (ctx._settings) ctx._settings[k] = v; },
    isProd: () => cfg.ENVIRONMENT === "production", safeEq };
  return ctx;
}
/** إعدادات النظام الافتراضية (تُدمج فوقها قيم الإدارة) */
export const SYSTEM_DEFAULTS = Object.freeze({
  ai_max_calls_per_order: 3, ai_usd_dzd: 280,   // سقف استدعاءات Gemini لكل طلب CCP، وسعر الصرف المعتمد للحساب
  ccp_pricing: { enforced: false, payg_dzd: 15, pack100_dzd: 1000, monthly_dzd: 2000, monthly_ops: 250 },   // أسعار بيع مرجعية قابلة للضبط؛ لا تُفرض قبل تفعيل سياسة التسعير
  trusted_sender_domains: [],            // نطاقات DKIM الموثوقة لرسائل التحويل (d=). فارغة = لا تأكيد آلي (يُحال للمراجعة) حتى تُضبط
  accept_upstream_auth: false, upstream_authserv_id: "",
  proof_window_min: 15, ccp_window_hours: 24, late_grace_min: 30, transfer_skew_min: 3, transfer_max_age_min: 60,
  max_proof_attempts: 3, challenge_max_attempts: 2, otp_ttl_min: 5, otp_max_attempts: 5,
  settle_window_min: 180, eccp_sender_patterns: ["ECCP", "AlgeriePoste", "Algérie Poste", "CCP"], eccp_body_hints: ["crédit", "credit", "versement", "دائن", "إيداع"],
  min_masked_digits: 12, ocr_min_confidence: 0.6, ccp_require_visual: true, max_image_bytes: 3_000_000, ccp_live_required: true, ccp_code_ttl_s: 300, ccp_upload_grace_s: 180, ccp_frame_min_gap_ms: 1200, ccp_live_max_sessions: 5, ccp_live_vision_frames: [1, 3], retention_days: { proof_excerpt: 30, buyer_obs: 30, mail_orphans: 14, images: 90, images_open_max: 180 },
});
export async function sys(ctx, k) { const v = await ctx.setting("sys:" + k, undefined); return v === undefined ? SYSTEM_DEFAULTS[k] : v; }
