// وسيط تاجر SABYOR لتطبيقات SABYOR Apps (حالياً: SABYOR Verify). نواة نقية: تعمل في Deno وNode بلا اعتماد على بيئة بعينها.
// المبدأ: كل مستخدم SABYOR مؤكَّد البريد ⇒ مستأجر منصة واحد (يُعاد استعمال مستأجر Product Scout إن وُجد) + مفتاح خاص بالتطبيق
// بنطاقات verify:read وverify:write فقط، مشفَّر عند الوسيط بسرّ مستقل ولا يصل المتصفح. الهوية من user.id في استجابة الجلسة فقط.
// لا يقرأ هذا الوسيط مفاتيح المتاجر ولا يفوّض بحقل صلاحية إداري؛ الخادم المركزي هو من يعزل البيانات بالمفتاح.
export const APP = "verify";
export const SCOPES = ["verify:read", "verify:write"];
export const MAX_BODY = 16 * 1024;          // بايت، جسم الطلب
export const MAX_RESPONSE = 500 * 1024;     // حروف، رد المنصة
export const LIMITS = {                     // نافذة منزلقة لكل مستخدم في ذاكرة النسخة
  general: { max: 60, win: 60_000 },
  checkout: { max: 10, win: 60_000 },
  launch: { max: 30, win: 600_000 },
};
const MAX_TRACKED_USERS = 5000;

const ID = "[A-Za-z0-9._:-]{1,80}";
const QKEYS = { orders: ["limit", "after"], order: ["refresh"] };
// (طريقة، مسار، مفاتيح query المسموحة، فئة الحد). لا /admin ولا webhook ولا usage (للخادم فقط).
export const ALLOW = [
  ["GET", /^\/v1\/verify\/(app|catalog|entitlements)$/, [], "general"],
  ["GET", /^\/v1\/verify\/orders$/, QKEYS.orders, "general"],
  ["GET", new RegExp(`^/v1/verify/orders/(${ID})$`), QKEYS.order, "general"],
  ["POST", /^\/v1\/verify\/checkout$/, [], "checkout"],
  ["POST", /^\/v1\/verify\/launch$/, [], "launch"],
];
const rule = (method, path) => {
  const m = String(method).toUpperCase(), p = String(path);
  if (typeof path !== "string" || p.length > 160 || !/^\/v1\/verify\/[A-Za-z0-9._:\/-]+$/.test(p) || p.includes("..") || p.includes("//") || /\/\.(\/|$)/.test(p)) return null;   // يمنع % و\ و?# والمسافات والتحكم
  return ALLOW.find(([vm, re]) => vm === m && re.test(p)) ?? null;
};
export const allowed = (method, path) => !!rule(method, path);

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sha256hex = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
async function aesKey(secret) { return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("sabyor-apps:" + secret)), "AES-GCM", false, ["encrypt", "decrypt"]); }
/** تشفير مفتاح التاجر: AES-GCM بنكهة عشوائية؛ الناتج iv.ct بصيغة base64. المفتاح المشتق مسبوق بـ"sabyor-apps:" فلا يفكّه سرّ Scout حتى لو تطابقت القيم */
export async function sealKey(secret, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(plain)));
  return b64(iv) + "." + b64(ct);
}
export async function openKey(secret, sealed) {
  const [iv, ct] = String(sealed).split(".");
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(secret), unb64(ct)));
}

const fail = (status, error, outcome, extra = {}) => ({ status, json: { error, ...extra }, outcome });
const bad = (error = "bad_request") => fail(400, error, "bad_request");
const idemOf = async (user, key) => {            // يُسبق بمعرّف المستخدم؛ حدّ المنصة 80 حرفاً فالمفاتيح الطويلة تُختزل
  const u8 = String(user.id).replace(/[^A-Za-z0-9]/g, "").slice(0, 8);
  return key.length <= 70 ? `${u8}:${key}` : `${u8}:h${(await sha256hex(key)).slice(0, 64)}`;
};
const scrub = (data, secret) => { try { const s = JSON.stringify(data); return s && s.includes(secret) ? JSON.parse(s.split(secret).join("[redacted]")) : data; } catch { return data; } };

/**
 * deps: {
 *   secret (SABYOR_APPS_KEY_SECRET), now?() -> ms, newId?,
 *   verifyUser(token) -> {id, email_confirmed_at}|null،
 *   loadMap(userId, app) -> {tenant_id,key_enc}|null، saveMap(userId, app, rec) -> bool (false إن سبقه طلب آخر)،
 *   loadScoutTenant?(userId) -> tenantId|null (مستأجر Scout القائم)، saveTenant?(userId, tenantId) -> bool (تسجيله في scout_tenants، تجاهل-التكرار)،
 *   verifyTenant?(tenantId, userId) -> bool (اختياري؛ false ⇒ tenant_mismatch)،
 *   admin(method,path,body) -> {status,data}، call(method,path,query,body,key,idem) -> {status,data}،
 *   audit?({userId,app,method,path,status,outcome})، log?(entry)
 * }
 */
export function makeHandler(deps) {
  const now = deps.now ?? (() => Date.now());
  const inflight = new Map();      // لا يُنشأ مستأجران لمستخدم واحد عند طلبين متزامنين في النسخة نفسها
  const hits = new Map();          // userId -> { general:[ts], checkout:[ts], launch:[ts] }
  const verified = new Map();      // "uid:tid" -> true (تحقق المستأجر مرة لكل نسخة)

  function limitCheck(userId, cls) {
    const t = now();
    if (hits.size >= MAX_TRACKED_USERS && !hits.has(userId)) {
      for (const [u, h] of hits) if (Object.entries(LIMITS).every(([k, l]) => !h[k] || h[k].every((x) => t - x >= l.win))) hits.delete(u);
      if (hits.size >= MAX_TRACKED_USERS) hits.delete(hits.keys().next().value);
    }
    const h = hits.get(userId) ?? { general: [], checkout: [], launch: [] };
    let retry = 0;
    for (const k of ["general", cls]) {
      if (!LIMITS[k] || !h[k]) continue;
      h[k] = h[k].filter((x) => t - x < LIMITS[k].win);
      if (h[k].length >= LIMITS[k].max) retry = Math.max(retry, Math.ceil((h[k][0] + LIMITS[k].win - t) / 1000));
    }
    hits.set(userId, h);
    if (retry) return Math.max(1, retry);
    h.general.push(t); if (cls !== "general" && h[cls]) h[cls].push(t);
    return 0;
  }
  const mismatch = () => Object.assign(new Error("tenant_mismatch"), { code: "tenant_mismatch" });
  const pfail = () => Object.assign(new Error("provision_failed"), { code: "provision_failed" });
  async function checkTenant(user, tid) {
    if (!deps.verifyTenant) return;
    const k = user.id + ":" + tid; if (verified.has(k)) return;
    if (!(await deps.verifyTenant(tid, user.id))) throw mismatch();
    if (verified.size > 5000) verified.clear(); verified.set(k, true);
  }
  async function provision(user) {
    let tid = deps.loadScoutTenant ? await deps.loadScoutTenant(user.id) : null;   // رصيد مركزي واحد: لا مستأجران لمستخدم واحد
    if (tid) await checkTenant(user, tid);
    else {
      const t = await deps.admin("POST", "/admin/tenants", { name: "SABYOR merchant", site_ref: "sabyor:" + user.id, settings: { origin: "sabyor", plan: "trial" } });
      tid = t.data && (t.data.id ?? t.data.tenant?.id ?? t.data.data?.id);
      if (t.status === 409 && deps.loadScoutTenant) { tid = await deps.loadScoutTenant(user.id); if (tid) await checkTenant(user, tid); }   // سبقتنا نسخة أخرى
      if (!(t.status >= 200 && t.status < 300 || t.status === 409) || !tid) throw pfail();
      if (t.status !== 409 && deps.saveTenant) {                       // تسجيل فوري قبل إصدار المفتاح: انقطاع الوسط لا يُيتّم المستأجر
        const saved = await deps.saveTenant(user.id, tid).catch(() => false);
        if (!saved && deps.loadScoutTenant) { const other = await deps.loadScoutTenant(user.id); if (other && String(other) !== String(tid)) { tid = other; await checkTenant(user, tid); } }
      }
    }
    const k = await deps.admin("POST", `/admin/tenants/${tid}/keys`, { scopes: SCOPES, label: "sabyor-" + APP + ":" + String(user.id).slice(0, 8) });
    const key = k.data && (k.data.key ?? k.data.data?.key);
    if (!(k.status >= 200 && k.status < 300) || !key) throw pfail();
    const rec = { tenant_id: tid, key_enc: await sealKey(deps.secret, key) };
    if (!(await deps.saveMap(user.id, APP, rec))) { const m = await deps.loadMap(user.id, APP); if (m) return m; throw pfail(); }
    return rec;
  }
  const ensure = (user) => {
    if (!inflight.has(user.id)) inflight.set(user.id, (async () => {
      const m = await deps.loadMap(user.id, APP);
      if (m) { await checkTenant(user, m.tenant_id); return m; }
      return provision(user);
    })().finally(() => inflight.delete(user.id)));
    return inflight.get(user.id);
  };

  async function run({ method, headers, body }, ctx) {
    if (String(method).toUpperCase() !== "POST") return fail(405, "method", "bad_request");
    const m = /^Bearer (.+)$/.exec((headers && (headers.authorization || headers.Authorization)) || "");
    if (!m) return fail(401, "unauthorized", "auth_failed");
    let user; try { user = await deps.verifyUser(m[1]); } catch { user = null; }
    if (!user || !user.id) return fail(401, "unauthorized", "auth_failed");
    ctx.userId = String(user.id);
    if (!user.email_confirmed_at) return fail(403, "email_not_confirmed", "denied");
    // الجسم: كائن عادي بحقول معروفة فقط (لا user/tenant/site/key من العميل)
    const b = body && typeof body === "object" && !Array.isArray(body) ? body : null;
    if (!b) return bad("bad_json");
    if (Object.keys(b).some((k) => !["method", "path", "query", "body", "idempotencyKey"].includes(k))) return bad("forbidden_field");
    if (b.method != null && typeof b.method !== "string") return bad();
    const verb = String(b.method ?? "GET").toUpperCase(), path = b.path;
    const r = rule(verb, path);
    const retry = limitCheck(user.id, r ? r[3] : "general");   // كل طلب موثَّق يُحتسب، حتى المرفوض
    if (retry) return fail(429, "rate_limited", "rate_limited", { retry_after: retry });
    if (!r) return fail(400, "path_not_allowed", "denied");
    ctx.method = verb; ctx.path = verb === "GET" && /^\/v1\/verify\/orders\/./.test(path) ? "/v1/verify/orders/:id" : path;
    let size = 0; try { size = JSON.stringify(b).length; } catch { return bad(); }
    if (size > MAX_BODY) return fail(413, "body_too_large", "bad_request");
    // query: كائن مسطّح بمفاتيح مسموحة وقيم نصية/رقمية فقط
    let q;
    if (b.query != null) {
      if (typeof b.query !== "object" || Array.isArray(b.query)) return bad();
      const ent = Object.entries(b.query);
      if (ent.some(([k, v]) => !r[2].includes(k) || !["string", "number", "boolean"].includes(typeof v) || String(v).length > 200 || /[\u0000-\u001f]/.test(String(v)))) return bad("query_not_allowed");
      if (ent.length) q = Object.fromEntries(ent.map(([k, v]) => [k, String(v)]));
    }
    // الجسم الداخلي: checkout يقبل item_id فقط، وبقية الطلبات بلا جسم
    let upBody, idem = "";
    if (verb === "POST") {
      const ib = b.body == null ? {} : b.body;
      if (!ib || typeof ib !== "object" || Array.isArray(ib)) return bad();
      if (r[3] === "checkout") {
        if (typeof b.idempotencyKey !== "string" || !/^[A-Za-z0-9._:-]{8,120}$/.test(b.idempotencyKey)) return fail(400, "idempotency_required", "bad_request");
        if (Object.keys(ib).some((k) => k !== "item_id") || typeof ib.item_id !== "string" || !new RegExp(`^${ID}$`).test(ib.item_id)) return bad("invalid_item");
        upBody = { item_id: ib.item_id }; idem = await idemOf(user, b.idempotencyKey);
      } else { if (Object.keys(ib).length) return bad("forbidden_field"); upBody = {}; }
    } else if (b.body != null) return bad("forbidden_field");
    let rec;
    try { rec = await ensure(user); } catch (e) { return e.code === "tenant_mismatch" ? fail(403, "tenant_mismatch", "denied") : fail(502, "provision_failed", "provision_failed"); }
    let key; try { key = await openKey(deps.secret, rec.key_enc); } catch { return fail(500, "key_unreadable", "provision_failed"); }
    try {
      const up = await deps.call(verb, path, q, upBody, key, idem);
      const data = scrub(up.data, key);
      let len = 0; try { len = JSON.stringify(data ?? null).length; } catch { len = Infinity; }
      if (len > MAX_RESPONSE) return fail(502, "upstream_failed", "upstream_failed");
      const status = Number(up.status) || 502;
      ctx.upstream = status;
      return { status: 200, json: { ok: true, status, data }, outcome: status >= 500 ? "upstream_failed" : status === 401 || status === 403 ? "denied" : "ok", auditStatus: status };
    } catch { return fail(502, "upstream_failed", "upstream_failed"); }
  }

  return async function handle(req) {
    const ctx = { userId: null, method: String(req?.method ?? "").toUpperCase().slice(0, 8), path: "-" };
    let res;
    try { res = await run(req ?? {}, ctx); } catch { res = fail(500, "internal", "upstream_failed"); }
    const entry = { userId: ctx.userId, app: APP, method: ctx.method, path: ctx.path, status: res.auditStatus ?? res.status, outcome: res.outcome };
    try { await deps.audit?.(entry); } catch { /* فشل الكتابة لا يكسر الطلب */ }
    if (res.outcome !== "ok") { try { deps.log?.({ event: "sabyor_apps_proxy", uid: ctx.userId ? ctx.userId.slice(0, 8) : null, method: entry.method, path: entry.path, status: entry.status, outcome: entry.outcome, error: res.json?.error }); } catch { /* */ } }
    return { status: res.status, json: res.json };
  };
}
