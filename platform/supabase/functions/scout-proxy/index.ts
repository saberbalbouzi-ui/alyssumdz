// وسيط تاجر SABYOR لـ Product Scout. الأسرار: PLATFORM_URL، PLATFORM_ADMIN_KEY أو PLATFORM_ADMIN_TOKEN (رمز إدارة المنصة نفسه الذي تستعمله platform-admin)، SCOUT_KEY_SECRET (تشفير مفاتيح التجار).
// يستعمل جدول scout_tenants (scout-tenants.sql، طُبِّق على الحيّ 2026-12-21). نُشرت بإذن مالك صريح؛ مع إطفاء Verify JWT (الدالة تتحقق بنفسها).
import { makeHandler } from "./core.js";
const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!, SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PF = (Deno.env.get("PLATFORM_URL") ?? "").replace(/\/+$/, ""), ADMIN = Deno.env.get("PLATFORM_ADMIN_KEY") ?? Deno.env.get("PLATFORM_ADMIN_TOKEN") ?? "", SECRET = Deno.env.get("SCOUT_KEY_SECRET") ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (status: number, o: unknown) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const pf = async (method: string, path: string, query: Record<string, string> | undefined, body: unknown, bearer: string, idem = "") => {
  const q = query ? "?" + new URLSearchParams(query).toString() : "";
  const h: Record<string, string> = { Authorization: "Bearer " + bearer, "Content-Type": "application/json" };
  if (idem) h["Idempotency-Key"] = idem;
  const r = await fetch(PF + path + q, { method, headers: h, body: body == null ? undefined : JSON.stringify(body), redirect: "manual" });
  const t = (await r.text()).slice(0, 500000); let data: unknown = t; try { data = JSON.parse(t); } catch { /* نص */ }
  return { status: r.status, data };
};
const sb = (path: string, init: RequestInit = {}) => fetch(URL_ + "/rest/v1/" + path, { ...init, headers: { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json", ...(init.headers as object) } });
const handle = makeHandler({
  secret: SECRET,
  verifyUser: async (token: string) => { const r = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + token } }); if (!r.ok) return null; const u = await r.json().catch(() => null); return u && u.id ? { id: String(u.id), email: u.email } : null; },
  loadMap: async (uid: string) => { const r = await sb(`scout_tenants?user_id=eq.${encodeURIComponent(uid)}&select=tenant_id,key_enc`); const a = r.ok ? await r.json() : []; return a[0] ?? null; },
  saveMap: async (uid: string, rec: { tenant_id: number; key_enc: string }) => { const r = await sb("scout_tenants", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, ...rec }) }); return r.status === 201; },
  setKey: async (uid: string, key_enc: string) => { const r = await sb(`scout_tenants?user_id=eq.${encodeURIComponent(uid)}&key_enc=eq.`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ key_enc }) }); const a = r.ok ? await r.json().catch(() => []) : []; return Array.isArray(a) && a.length === 1; },
  admin: (m: string, p: string, b: unknown) => pf(m, p, undefined, b, ADMIN),
  call: (m: string, p: string, q: Record<string, string> | undefined, b: unknown, key: string, idem: string) => pf(m, p, q, b, key, idem),
});
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!PF || !ADMIN || !SECRET) return out(503, { error: "not_configured" });
  let body: unknown = null; try { body = await req.json(); } catch { return out(400, { error: "bad_json" }); }
  const r = await handle({ method: req.method, headers: { authorization: req.headers.get("Authorization") ?? "" }, body });
  return out(r.status, r.json);
});
