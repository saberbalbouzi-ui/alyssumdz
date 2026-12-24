// وسيط تاجر SABYOR لأداة Product Scout (نواة نقية: تعمل في Deno وNode بلا اعتماد على بيئة بعينها).
// المبدأ: كل مستخدم مسجّل في SABYOR ⇒ مستأجر مستقل في المنصة بمفتاحه الخاص (مشفَّر عند الوسيط، لا يصل المتصفح).
// لا مسارات /admin/* للتاجر أبداً؛ التزويد (إنشاء المستأجر والمفتاح) يتم بصلاحية الوسيط نفسه.
export const SCOPES = ["sourcing:read", "sourcing:write", "packs:read", "packs:write", "wallet:read", "wallet:write"];

// (طريقة، مسار) المسموحة للتاجر. لا /admin ولا سحب أموال ولا إعدادات تكامل.
export const ALLOW = [
  ["GET", /^\/v1\/sourcing\/(status|config|feed|alerts)$/],
  ["POST", /^\/v1\/sourcing\/(import|search|check|alerts\/seen)$/],
  ["PUT", /^\/v1\/sourcing\/config$/],
  ["GET", /^\/v1\/scout\/(saved|activity)$/],
  ["PUT", /^\/v1\/scout\/saved$/],
  ["DELETE", /^\/v1\/scout\/saved\/\d{1,12}$/],
  ["POST", /^\/v1\/scout\/activity$/],
  ["GET", /^\/v1\/deals\/(affiliate|suppliers)$/],
  ["POST", /^\/v1\/deals\/(affiliate\/\d{1,12}\/click|suppliers\/\d{1,12}\/lead)$/],
  ["GET", /^\/v1\/packs$/],
  ["GET", /^\/v1\/packs\/(mine|\d{1,12})$/],
  ["GET", /^\/v1\/packs\/mine\/\d{1,12}$/],
  ["POST", /^\/v1\/packs\/\d{1,12}\/buy$/],
  ["GET", /^\/v1\/wallet(\/ledger)?$/],
  ["GET", /^\/v1\/wallet\/deposits$/],
  ["POST", /^\/v1\/wallet\/deposits$/],
];

export const allowed = (method, path) => ALLOW.some(([m, re]) => m === String(method).toUpperCase() && re.test(String(path)));

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function aesKey(secret) { return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode("scout-proxy:" + secret)), "AES-GCM", false, ["encrypt", "decrypt"]); }
/** تشفير مفتاح التاجر: AES-GCM بنكهة عشوائية؛ الناتج iv.ct بصيغة base64 */
export async function sealKey(secret, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(plain)));
  return b64(iv) + "." + b64(ct);
}
export async function openKey(secret, sealed) {
  const [iv, ct] = String(sealed).split(".");
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(secret), unb64(ct)));
}

/**
 * deps: {
 *   secret, verifyUser(token) -> {id,email}|null,
 *   loadMap(userId) -> {tenant_id,key_enc}|null, saveMap(userId,{tenant_id,key_enc}) -> bool (false إن سبقه طلب آخر),
 *   setKey(userId, key_enc) -> bool (يحدّث صفّاً key_enc فيه فارغ فقط؛ false إن سبقه طلب آخر),
 *   admin(method,path,body) -> {status,data}, call(method,path,query,body,key,idem) -> {status,data}
 * }
 */
export function makeHandler(deps) {
  const inflight = new Map();   // لا يُنشأ مستأجران لمستخدم واحد عند طلبين متزامنين
  async function provision(user) {
    const t = await deps.admin("POST", "/admin/tenants", { name: "SABYOR merchant", site_ref: "sabyor:" + user.id, settings: { origin: "sabyor", plan: "trial" } });
    const tid = t.data && (t.data.id ?? t.data.tenant?.id ?? t.data.data?.id);
    if (!(t.status >= 200 && t.status < 300) || !tid) throw Object.assign(new Error("provision_failed"), { code: "provision_failed" });
    const k = await deps.admin("POST", `/admin/tenants/${tid}/keys`, { scopes: SCOPES, label: "sabyor:" + user.id.slice(0, 8) });
    const key = k.data && (k.data.key ?? k.data.data?.key);
    if (!(k.status >= 200 && k.status < 300) || !key) throw Object.assign(new Error("provision_failed"), { code: "provision_failed" });
    const rec = { tenant_id: tid, key_enc: await sealKey(deps.secret, key) };
    if (!(await deps.saveMap(user.id, rec))) { const m = await deps.loadMap(user.id); if (m) return m; throw Object.assign(new Error("provision_failed"), { code: "provision_failed" }); }
    return rec;
  }
  /* مستأجر أنشأه وسيط SABYOR Apps (Verify) قبل أي استعمال لـScout: صفّ بلا مفتاح Scout (key_enc فارغ) ← نُصدر مفتاح Scout على المستأجر نفسه (رصيد مركزي واحد) */
  async function mintKey(user, rec) {
    const k = await deps.admin("POST", `/admin/tenants/${rec.tenant_id}/keys`, { scopes: SCOPES, label: "sabyor:" + user.id.slice(0, 8) });
    const key = k.data && (k.data.key ?? k.data.data?.key);
    if (!(k.status >= 200 && k.status < 300) || !key) throw Object.assign(new Error("provision_failed"), { code: "provision_failed" });
    const next = { tenant_id: rec.tenant_id, key_enc: await sealKey(deps.secret, key) };
    if (deps.setKey && (await deps.setKey(user.id, next.key_enc))) return next;
    const again = await deps.loadMap(user.id);                      // سبقه طلب آخر: نستعمل ما حفظه
    if (again && again.key_enc) return again;
    throw Object.assign(new Error("provision_failed"), { code: "provision_failed" });
  }
  const ensure = (user) => {
    if (!inflight.has(user.id)) inflight.set(user.id, (async () => { const m = await deps.loadMap(user.id); if (m && m.key_enc) return m; if (m) return mintKey(user, m); return provision(user); })().finally(() => inflight.delete(user.id)));
    return inflight.get(user.id);
  };
  return async function handle({ method, headers, body }) {
    if (String(method).toUpperCase() !== "POST") return { status: 405, json: { error: "method" } };
    const m = /^Bearer (.+)$/.exec((headers && (headers.authorization || headers.Authorization)) || "");
    if (!m) return { status: 401, json: { error: "unauthorized" } };
    const user = await deps.verifyUser(m[1]);
    if (!user || !user.id) return { status: 401, json: { error: "unauthorized" } };
    const b = body && typeof body === "object" ? body : {};
    const verb = String(b.method ?? "GET").toUpperCase(), path = String(b.path ?? "");
    if (path.includes("..") || path.includes("//") || !allowed(verb, path)) return { status: 400, json: { error: "path_not_allowed" } };
    let rec;
    try { rec = await ensure(user); } catch (e) { return { status: 502, json: { error: e.code || "provision_failed" } }; }
    let key; try { key = await openKey(deps.secret, rec.key_enc); } catch { return { status: 500, json: { error: "key_unreadable" } }; }
    const q = b.query && typeof b.query === "object" ? Object.fromEntries(Object.entries(b.query).map(([k, v]) => [k, String(v)])) : undefined;
    try {
      const r = await deps.call(verb, path, q, verb === "GET" || verb === "DELETE" ? undefined : b.body, key, b.idempotencyKey ? String(b.idempotencyKey).slice(0, 120) : "");
      return { status: 200, json: { ok: true, status: r.status, data: r.data } };
    } catch { return { status: 502, json: { error: "upstream_failed" } }; }
  };
}
