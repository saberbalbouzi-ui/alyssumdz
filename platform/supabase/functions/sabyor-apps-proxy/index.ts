// وسيط تاجر SABYOR المستقل لتطبيقات SABYOR Apps (SABYOR Verify). لا يمسّ وسيط أليسوم الإداري ولا scout-proxy.
// الأسرار المطلوبة (بلا قيم في المستودع): PLATFORM_URL، PLATFORM_ADMIN_KEY أو PLATFORM_ADMIN_TOKEN (للتزويد فقط)،
// SABYOR_APPS_KEY_SECRET (سرّ مستقل لتشفير مفاتيح التجار). SUPABASE_URL وSUPABASE_ANON_KEY وSUPABASE_SERVICE_ROLE_KEY تأتي من المنصة.
// لا يقرأ مفاتيح المتاجر ولا يفوّض بحقل إداري. الجداول: sabyor-apps.sql (للمراجعة؛ لا يُطبَّق دون إذن). نشر هذه الدالة يتطلب إذناً مستقلاً مع إطفاء Verify JWT (الدالة تتحقق بنفسها).
import { makeHandler, MAX_BODY } from "./core.js";
const URL_ = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!, SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PF = (Deno.env.get("PLATFORM_URL") ?? "").replace(/\/+$/, ""), ADMIN = Deno.env.get("PLATFORM_ADMIN_KEY") ?? Deno.env.get("PLATFORM_ADMIN_TOKEN") ?? "", SECRET = Deno.env.get("SABYOR_APPS_KEY_SECRET") ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (status: number, o: unknown) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const pf = async (method: string, path: string, query: Record<string, string> | undefined, body: unknown, bearer: string, idem = "") => {
  const q = query ? "?" + new URLSearchParams(query).toString() : "";
  const h: Record<string, string> = { Authorization: "Bearer " + bearer, "Content-Type": "application/json" };
  if (idem) h["Idempotency-Key"] = idem;
  const r = await fetch(PF + path + q, { method, headers: h, body: body == null ? undefined : JSON.stringify(body), redirect: "manual", signal: AbortSignal.timeout(30000) });
  const t = await r.text();
  if (t.length > 500000) throw new Error("response_too_large");
  let data: unknown = t; try { data = JSON.parse(t); } catch { /* نص */ }
  return { status: r.status, data };
};
const sb = (path: string, init: RequestInit = {}) => fetch(URL_ + "/rest/v1/" + path, { ...init, signal: AbortSignal.timeout(10000), headers: { apikey: SRV, Authorization: "Bearer " + SRV, "Content-Type": "application/json", ...(init.headers as object) } });
const rows = async (path: string) => { const r = await sb(path); return r.ok ? await r.json() : []; };
const handle = makeHandler({
  secret: SECRET,
  verifyUser: async (token: string) => {
    const r = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + token }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null; const u = await r.json().catch(() => null);
    return u && u.id ? { id: String(u.id), email_confirmed_at: u.email_confirmed_at ?? null } : null;   // الهوية من استجابة الجلسة فقط
  },
  loadMap: async (uid: string, app: string) => (await rows(`sabyor_app_keys?user_id=eq.${encodeURIComponent(uid)}&app=eq.${encodeURIComponent(app)}&select=tenant_id,key_enc`))[0] ?? null,
  saveMap: async (uid: string, app: string, rec: { tenant_id: number; key_enc: string }) => (await sb("sabyor_app_keys", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, app, ...rec }) })).status === 201,
  // إعادة استعمال مستأجر Product Scout (رصيد مركزي واحد)، وتسجيل المستأجر الجديد فيه. key_enc فارغ = مستأجر بلا مفتاح Scout بعد (انظر sabyor-apps.sql).
  loadScoutTenant: async (uid: string) => (await rows(`scout_tenants?user_id=eq.${encodeURIComponent(uid)}&select=tenant_id`))[0]?.tenant_id ?? null,
  saveTenant: async (uid: string, tid: number) => (await sb("scout_tenants", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, tenant_id: tid, key_enc: "" }) })).status === 201,
  // المنصة لا تعرض قراءة إدارية لمستأجر واحد (لا GET /admin/tenants/:id) فلا يمكن مقارنة site_ref هنا. الفحص المتاح: المستأجر غير مربوط بمستخدم آخر.
  verifyTenant: async (tid: number, uid: string) => {
    const o = await Promise.all([`scout_tenants?tenant_id=eq.${tid}&select=user_id`, `sabyor_app_keys?tenant_id=eq.${tid}&select=user_id`].map(rows));
    return o.flat().every((x: { user_id: string }) => x.user_id === uid);
  },
  admin: (m: string, p: string, b: unknown) => pf(m, p, undefined, b, ADMIN),
  call: (m: string, p: string, q: Record<string, string> | undefined, b: unknown, key: string, idem: string) => pf(m, p, q, b, key, idem),
  audit: async (e: { userId: string | null; app: string; method: string; path: string; status: number; outcome: string }) => {
    await sb("sabyor_app_audit", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: e.userId, app: e.app, method: e.method, path: e.path, status: e.status, outcome: e.outcome }) });
  },
  log: (e: unknown) => console.error(JSON.stringify(e)),     // منظّم: بلا رموز ولا مفاتيح ولا بريد
});
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out(405, { error: "method" });
  if (!PF || !ADMIN || !SECRET) return out(503, { error: "not_configured" });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return out(413, { error: "body_too_large" });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) return out(413, { error: "body_too_large" });
  let body: unknown = null; try { body = JSON.parse(raw); } catch { return out(400, { error: "bad_json" }); }
  const r = await handle({ method: req.method, headers: { authorization: req.headers.get("Authorization") ?? "" }, body });
  return out(r.status, r.json);
});
