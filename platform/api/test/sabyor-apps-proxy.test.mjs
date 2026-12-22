/* وسيط SABYOR Apps المستقل (sabyor-apps-proxy/core.js): قائمة بيضاء، تشفير بسرّ مستقل، ربط مستأجر واحد لكل مستخدم (وإعادة استعمال مستأجر Scout)،
   عزل بين مستأجرين، رفض البريد غير المؤكَّد، منع حقن الهوية، Idempotency، Rate limiting، التدقيق، حدود الأحجام، tenant_mismatch.
   الأقسام 1-13 بتبعيات ومنصة وهمية؛ القسم 14 يشغّل منصة SABYOR الحقيقية داخل العملية (D1 في الذاكرة) خلف الوسيط الحقيقي. لا نشر ولا Supabase ولا شبكة. */
import { readFileSync } from "node:fs";
import { Tally, makeEnv } from "./_harness.mjs";
import { ALLOW, APP, SCOPES, LIMITS, allowed, sealKey, openKey, makeHandler } from "../../supabase/functions/sabyor-apps-proxy/core.js";
import { sealKey as scoutSeal, openKey as scoutOpen } from "../../supabase/functions/scout-proxy/core.js";
import { sourcing } from "../src/modules/sourcing.js"; import { wallet } from "../src/modules/wallet.js"; import { appstore } from "../src/modules/appstore.js"; import { verify } from "../src/modules/verify.js";
const { ok, done } = Tally();

/* ── 1) القائمة البيضاء ── */
ok("المسارات المسموحة", [["GET", "/v1/verify/app"], ["GET", "/v1/verify/catalog"], ["GET", "/v1/verify/entitlements"], ["GET", "/v1/verify/orders"], ["GET", "/v1/verify/orders/pvo_abc123"], ["GET", "/v1/verify/orders/a.b:c-d_e"], ["POST", "/v1/verify/checkout"], ["POST", "/v1/verify/launch"], ["get", "/v1/verify/app"]].every(([m, p]) => allowed(m, p)));
ok("ممنوع: admin وwebhook وusage ومسارات أخرى", [["GET", "/admin/tenants"], ["POST", "/admin/tenants/1/keys"], ["GET", "/admin/verify/orders"], ["POST", "/v1/verify/webhook"], ["POST", "/v1/verify/usage"], ["GET", "/v1/verify/usage"], ["GET", "/v1/wallet"], ["GET", "/v1/sourcing/status"], ["GET", "/v1/orders"], ["GET", "/v1/verify"], ["GET", "/v1/verify/"], ["GET", "/v1/verify/apps"]].every(([m, p]) => !allowed(m, p)));
ok("ممنوع: طرق خاطئة", [["POST", "/v1/verify/app"], ["GET", "/v1/verify/checkout"], ["GET", "/v1/verify/launch"], ["DELETE", "/v1/verify/orders/x"], ["PUT", "/v1/verify/orders"], ["PATCH", "/v1/verify/catalog"], ["POST", "/v1/verify/orders"], ["POST", "/v1/verify/orders/x"]].every(([m, p]) => !allowed(m, p)));
ok("ممنوع: التفافات المسار", ["/v1/verify/app/../../admin/tenants", "/v1/verify/../admin/tenants", "/v1/verify//app", "//v1/verify/app", "/v1/verify/%61pp", "/v1/verify/app%2f..%2f", "/v1/verify/orders/%2e%2e", "/v1/verify\\app", "/v1/verify/app?x=1", "/v1/verify/app#x", "/v1/verify/app ", "/v1/verify/app\n", "/v1/verify/orders/.", "/v1/verify/orders/./x", "/v1/verify/orders/" + "a".repeat(81), "/v1/verify/orders/a/b", "v1/verify/app", "/V1/verify/app", "/v1/verify/orders/é"].every((p) => !allowed("GET", p)));
ok("غير نصي: مسار كائن/مصفوفة/null", !allowed("GET", null) && !allowed("GET", ["/v1/verify/app"]) && !allowed("GET", { toString: () => "/v1/verify/app" }));
ok("لا قاعدة تسمح بـ/admin ولا webhook ولا usage", !ALLOW.some(([, re]) => ["/admin/x", "/v1/verify/webhook", "/v1/verify/usage"].some((p) => re.test(p))));
ok("نطاقات المفتاح verify:read وverify:write فقط (لا * ولا wallet ولا sourcing)", JSON.stringify(SCOPES) === JSON.stringify(["verify:read", "verify:write"]) && APP === "verify");

/* ── 2) التشفير بسرّ مستقل ── */
const sealed = await sealKey("sec-apps", "pk_live_abc123");
ok("المفتاح لا يظهر نصاً والفكّ بنفس السرّ يعيده", !sealed.includes("pk_live") && (await openKey("sec-apps", sealed)) === "pk_live_abc123");
ok("سرّ خاطئ يفشل + عبث بالنص يفشل + IV عشوائي", await openKey("other", sealed).then(() => false, () => true) && await openKey("sec-apps", sealed.slice(0, -2) + "AA").then(() => false, () => true) && (await sealKey("s", "x")) !== (await sealKey("s", "x")));
ok("سرّ Scout نفسه (بالقيمة ذاتها) لا يفكّ مفتاح sabyor-apps والعكس", await scoutOpen("sec-apps", sealed).then(() => false, () => true) && await openKey("sec-apps", await scoutSeal("sec-apps", "pk_live_zzz")).then(() => false, () => true));
{ const code = readFileSync(new URL("../../supabase/functions/sabyor-apps-proxy/core.js", import.meta.url), "utf8"), idx = readFileSync(new URL("../../supabase/functions/sabyor-apps-proxy/index.ts", import.meta.url), "utf8");
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/.*$/gm, "");
  ok("الكود لا يستعمل سرّ Scout ولا PLATFORM_KEY ولا is_admin", ![code, idx].some((s) => /SCOUT_KEY_SECRET|\bPLATFORM_KEY\b|is_admin/.test(strip(s))));
  ok("index.ts يقرأ الأسرار المقررة فقط ويطبّق مهلة 30 ث وحدّ 16KB", /SABYOR_APPS_KEY_SECRET/.test(idx) && /PLATFORM_ADMIN_KEY/.test(idx) && /timeout\(30000\)/.test(idx) && /MAX_BODY/.test(idx) && /POST, OPTIONS/.test(idx) && !/Access-Control-Allow-Origin["']?\s*:\s*(req|origin)/i.test(idx)); }

/* ── منصة وهمية تعزل بالمفتاح وتحترم Idempotency-Key وتتحقق من النطاقات ── */
const mkPlatform = () => {
  const P = { tenants: new Map(), keys: new Map(), orders: [], idem: new Map(), adminCalls: [], calls: [], seq: 100, keySeq: 0 };
  P.admin = async (m, p, b) => {
    P.adminCalls.push([m, p, b]);
    if (p === "/admin/tenants") { if ([...P.tenants.values()].some((t) => t.site_ref === b.site_ref)) return { status: 409, data: { error: { code: "site_ref_taken" } } }; const id = ++P.seq; P.tenants.set(id, { id, site_ref: b.site_ref }); return { status: 201, data: { id } }; }
    const mm = /^\/admin\/tenants\/(\d+)\/keys$/.exec(p); if (mm && P.tenants.has(+mm[1])) { const key = `pk_live_k${++P.keySeq}x${"0".repeat(10)}`; P.keys.set(key, { tid: +mm[1], scopes: b.scopes }); return { status: 201, data: { key, scopes: b.scopes } }; }
    return { status: 404, data: {} };
  };
  P.call = async (m, p, q, b, key, idem) => {
    P.calls.push({ m, p, q, b, key, idem }); const k = P.keys.get(key); if (!k) return { status: 401, data: { error: "bad_key" } };
    const need = m === "GET" ? "verify:read" : "verify:write"; if (!p.startsWith("/v1/verify/") || !k.scopes.includes(need)) return { status: 403, data: { error: "scope" } };
    if (p === "/v1/verify/app") return { status: 200, data: { tenant: k.tid, slug: "sabyor-verify" } };
    if (p === "/v1/verify/orders") return { status: 200, data: { orders: P.orders.filter((o) => o.tid === k.tid) } };
    const mo = /^\/v1\/verify\/orders\/(.+)$/.exec(p); if (mo) { const o = P.orders.find((x) => x.id === mo[1] && x.tid === k.tid); return o ? { status: 200, data: o } : { status: 404, data: { error: "not_found" } }; }
    if (p === "/v1/verify/checkout") { const ik = `${k.tid}:${idem}`; if (idem && P.idem.has(ik)) return { status: 201, data: P.idem.get(ik), replay: true }; const o = { id: "pvo_" + (P.orders.length + 1), tid: k.tid, item: b.item_id }; P.orders.push(o); if (idem) P.idem.set(ik, o); return { status: 201, data: o }; }
    return { status: 200, data: { ok: true, echoKey: key } };
  };
  return P;
};
const U = { uA: { id: "aaaaaaaa-1111-4111-8111-111111111111", email_confirmed_at: "2026-01-01T00:00:00Z" }, uB: { id: "bbbbbbbb-2222-4222-8222-222222222222", email_confirmed_at: "2026-01-01T00:00:00Z" } };
const mkDeps = (over = {}) => {
  const P = mkPlatform(), maps = new Map(), scout = new Map(), audits = [], logs = [], clock = { t: 1_000_000 };
  const deps = { secret: "SS", P, maps, scout, audits, logs, clock, now: () => clock.t,
    verifyUser: async (t) => (t === "tokA" ? U.uA : t === "tokB" ? U.uB : t === "tokUnconf" ? { id: "cccccccc-3333-4333-8333-333333333333", email_confirmed_at: null } : t === "tokAnon" ? { id: "dddddddd", email_confirmed_at: undefined } : null),
    loadMap: async (u, a) => maps.get(u + "|" + a) ?? null, saveMap: async (u, a, r) => { if (maps.has(u + "|" + a)) return false; maps.set(u + "|" + a, r); return true; },
    loadScoutTenant: async (u) => scout.get(u) ?? null, saveTenant: async (u, t) => { if (scout.has(u)) return false; scout.set(u, t); return true; },
    admin: P.admin, call: P.call, audit: async (e) => { audits.push(e); }, log: (e) => logs.push(e), ...over };
  return deps;
};
const post = (h, tok, body, headers = {}) => h({ method: "POST", headers: tok ? { authorization: "Bearer " + tok, ...headers } : headers, body });
const orderBody = (item = "verify-pro", k = "idem-key-0001") => ({ method: "POST", path: "/v1/verify/checkout", body: { item_id: item }, idempotencyKey: k });

/* ── 3) المصادقة والأخطاء ── */
{ const d = mkDeps(), h = makeHandler(d);
  ok("بلا توكن: 401 ولا نداء ولا تزويد", (await post(h, "", { path: "/v1/verify/app" })).status === 401 && d.P.calls.length === 0 && d.P.adminCalls.length === 0);
  ok("توكن غير صالح: 401 auth_failed ولا تزويد", (await post(h, "nope", { path: "/v1/verify/app" })).status === 401 && d.audits.at(-1).outcome === "auth_failed" && d.P.adminCalls.length === 0);
  ok("verifyUser يرمي ⇒ 401 لا انهيار", (await post(makeHandler(mkDeps({ verifyUser: async () => { throw new Error("net"); } })), "x", { path: "/v1/verify/app" })).status === 401);
  const un = await post(h, "tokUnconf", { path: "/v1/verify/app" });
  ok("بريد غير مؤكَّد: 403 email_not_confirmed ولا تزويد", un.status === 403 && un.json.error === "email_not_confirmed" && d.P.adminCalls.length === 0 && d.audits.at(-1).outcome === "denied");
  ok("مستخدم مجهول (بلا email_confirmed_at): 403", (await post(h, "tokAnon", { path: "/v1/verify/app" })).status === 403);
  ok("GET بدل POST: 405", (await h({ method: "GET", headers: { authorization: "Bearer tokA" }, body: {} })).status === 405);
  const b1 = await post(h, "tokA", { method: "GET", path: "/admin/tenants" });
  ok("مسار /admin: 400 path_not_allowed ولا تزويد ولا نداء", b1.status === 400 && b1.json.error === "path_not_allowed" && d.P.adminCalls.length === 0 && d.P.calls.length === 0);
  ok("جسم ليس كائناً: 400", (await post(h, "tokA", null)).status === 400 && (await post(h, "tokA", [1])).status === 400 && (await post(h, "tokA", "x")).status === 400);
  ok("method غير نصي: 400", (await post(h, "tokA", { method: ["GET"], path: "/v1/verify/app" })).status === 400);
  ok("query غير مسموح/غير نصي: 400 ولا نداء", (await Promise.all([{ evil: "1" }, { limit: { a: 1 } }, { limit: ["1"] }, { limit: null }].map((q) => post(h, "tokA", { path: "/v1/verify/orders", query: q })))).every((r) => r.status === 400) && (await post(h, "tokA", { path: "/v1/verify/orders", query: "x" })).status === 400 && d.P.calls.length === 0);
  ok("query سليم يمرّ (limit/after/refresh)", (await post(h, "tokA", { path: "/v1/verify/orders", query: { limit: 5, after: "pvo_1" } })).status === 200 && d.P.calls.at(-1).q.limit === "5" && (await post(h, "tokA", { path: "/v1/verify/orders/pvo_1", query: { refresh: "1" } })).status === 200 && (await post(h, "tokA", { path: "/v1/verify/app", query: { refresh: "1" } })).status === 400);
  ok("GET بجسم داخلي مرفوض", (await post(h, "tokA", { path: "/v1/verify/app", body: { x: 1 } })).status === 400);
  ok("launch بجسم غير فارغ مرفوض، وفارغ يمرّ", (await post(h, "tokA", { method: "POST", path: "/v1/verify/launch", body: { tenant_id: 1 } })).status === 400 && (await post(h, "tokA", { method: "POST", path: "/v1/verify/launch" })).status === 200);
}

/* ── 4) التزويد: مستأجر واحد لمستخدم واحد، نطاقات verify فقط، مفتاح مشفَّر ── */
{ const d = mkDeps(), h = makeHandler(d);
  const r1 = await post(h, "tokA", { path: "/v1/verify/app" });
  ok("أول طلب: مستأجر ومفتاح مرة واحدة، site_ref=sabyor:<uid>", r1.status === 200 && d.P.adminCalls.length === 2 && d.P.adminCalls[0][2].site_ref === "sabyor:" + U.uA.id, d.P.adminCalls);
  ok("المفتاح بنطاقي verify فقط", JSON.stringify(d.P.adminCalls[1][2].scopes) === JSON.stringify(["verify:read", "verify:write"]) && !d.P.adminCalls[1][2].scopes.includes("*"));
  ok("المفتاح المخزَّن مشفَّر لا نص، والمنصة تستلم المفتاح المفكوك", !JSON.stringify([...d.maps.values()]).includes("pk_live") && d.P.calls[0].key.startsWith("pk_live_k1"));
  ok("المستأجر سُجِّل في scout_tenants عبر saveTenant", d.scout.get(U.uA.id) === 101);
  await post(h, "tokA", { path: "/v1/verify/catalog" }); ok("الطلب الثاني لا يزوّد من جديد", d.P.adminCalls.length === 2);
  const rb = await post(h, "tokB", { path: "/v1/verify/app" });
  ok("مستخدم آخر ⇒ مستأجر ومفتاح مختلفان", rb.status === 200 && d.maps.size === 2 && d.P.calls.at(-1).key !== d.P.calls[0].key && d.scout.get(U.uB.id) === 102);
}
{ const d = mkDeps(), h = makeHandler(d); /* تزامن */
  const rs = await Promise.all(Array.from({ length: 10 }, () => post(h, "tokA", { path: "/v1/verify/app" })));
  ok("10 طلبات متوازية لأول مرة ⇒ مستأجر واحد ومفتاح واحد", rs.every((r) => r.status === 200) && d.P.adminCalls.length === 2 && d.maps.size === 1 && d.P.keys.size === 1, d.P.adminCalls.length); }
{ const d = mkDeps(); d.scout.set(U.uA.id, 55); d.P.tenants.set(55, { id: 55, site_ref: "sabyor:" + U.uA.id }); const h = makeHandler(d);
  const r = await post(h, "tokA", { path: "/v1/verify/app" });
  ok("إعادة استعمال مستأجر scout_tenants: لا إنشاء مستأجر جديد، مفتاح verify فقط على المستأجر القائم", r.status === 200 && !d.P.adminCalls.some((c) => c[1] === "/admin/tenants") && d.P.adminCalls[0][1] === "/admin/tenants/55/keys" && d.maps.get(U.uA.id + "|verify").tenant_id === 55, d.P.adminCalls); }
{ /* سباق بين نسختين: الأولى أنشأت المستأجر وسجّلته، الثانية تلقى 409 فتقرأ المسجَّل */
  const d = mkDeps(); d.P.tenants.set(77, { id: 77, site_ref: "sabyor:" + U.uA.id }); let calls = 0; d.loadScoutTenant = async () => (++calls >= 2 ? 77 : null);
  const r = await post(makeHandler(d), "tokA", { path: "/v1/verify/app" });
  ok("409 site_ref_taken ⇒ يُستعمل المستأجر الذي سجّلته النسخة الأخرى", r.status === 200 && d.P.adminCalls.some((c) => c[1] === "/admin/tenants/77/keys"), d.P.adminCalls); }
{ /* سباق على saveMap: يُستعمل سجل الفائز */
  const d = mkDeps(); const win = { tenant_id: 9, key_enc: await sealKey("SS", "pk_live_winner") }; let first = true;
  d.loadMap = async (u, a) => { if (first) { first = false; return null; } return d.maps.get(u + "|" + a) ?? null; }; d.saveMap = async () => false; d.maps.set(U.uA.id + "|verify", win);
  const r = await post(makeHandler(d), "tokA", { path: "/v1/verify/app" });
  ok("سباق تزويد: يُستعمل سجل الفائز لا مفتاح الخاسر", r.status === 200 && d.P.calls.at(-1).key === "pk_live_winner", r.json); }
{ const h = makeHandler(mkDeps({ admin: async () => ({ status: 500, data: {} }) })), r = await post(h, "tokA", { path: "/v1/verify/app" });
  ok("فشل التزويد: 502 provision_failed", r.status === 502 && r.json.error === "provision_failed");
  const d = mkDeps({ admin: async (m, p, b) => (p.endsWith("/keys") ? { status: 201, data: {} } : { status: 201, data: { id: 5 } }) });
  ok("لا مفتاح في رد التزويد: 502", (await post(makeHandler(d), "tokA", { path: "/v1/verify/app" })).status === 502 && d.maps.size === 0);
  const d3 = mkDeps(); d3.maps.set(U.uA.id + "|verify", { tenant_id: 1, key_enc: "garbage.garbage" });
  const r3 = await post(makeHandler(d3), "tokA", { path: "/v1/verify/app" }); ok("مفتاح مخزَّن تالف: 500 key_unreadable", r3.status === 500 && r3.json.error === "key_unreadable"); }

/* ── 5) عزل المستأجرين A وB ── */
{ const d = mkDeps(), h = makeHandler(d);
  const co = await post(h, "tokA", orderBody("verify-pro", "idem-A-0001")); const oid = co.json.data.id;
  ok("A ينشئ طلباً", co.status === 200 && co.json.status === 201 && oid.startsWith("pvo_"), co.json);
  const bl = await post(h, "tokB", { path: "/v1/verify/orders" }), bo = await post(h, "tokB", { path: "/v1/verify/orders/" + oid }), al = await post(h, "tokA", { path: "/v1/verify/orders" });
  ok("B لا يرى طلب A في القائمة", bl.json.data.orders.length === 0 && al.json.data.orders.length === 1);
  ok("B لا يقرأ طلب A بالمعرّف: 404 من المنصة", bo.json.status === 404 && !JSON.stringify(bo.json).includes("verify-pro"), bo.json);
  ok("A وB بمفتاحين ومستأجرين مختلفين", [...d.maps.values()].length === 2 && new Set(d.P.calls.map((c) => c.key)).size === 2);
  const leak = JSON.stringify([co.json, bl.json, bo.json, al.json]); ok("لا تسرب لمفتاح أو سرّ أو مستأجر في أي رد", !/pk_live|key_enc|"SS"/.test(leak), leak.slice(0, 300));
}
{ /* عدم قبول هوية من العميل: body/headers */
  const d = mkDeps(), h = makeHandler(d);
  await post(h, "tokA", { path: "/v1/verify/app" }); const keyA = d.P.calls.at(-1).key;
  for (const extra of [{ tenant_id: 999 }, { user_id: U.uB.id }, { site_ref: "sabyor:" + U.uB.id }, { userId: "x" }, { key: "pk_live_stolen" }, { apiKey: "pk_live_stolen" }, { tenant: 1 }]) {
    const r = await post(h, "tokA", { path: "/v1/verify/app", ...extra }); ok("حقل هوية في الجسم مرفوض: " + Object.keys(extra)[0], r.status === 400 && r.json.error === "forbidden_field");
  }
  const rc = await post(h, "tokA", { method: "POST", path: "/v1/verify/checkout", body: { item_id: "verify-pro", tenant_id: 2 }, idempotencyKey: "idem-0000001" }); ok("حقل زائد داخل جسم checkout مرفوض", rc.status === 400);
  const rh = await post(h, "tokA", { path: "/v1/verify/app" }, { "x-tenant-id": "2", "x-user-id": U.uB.id, "x-platform-key": "pk_live_stolen", apikey: "x", Authorization: "Bearer tokA" });
  ok("ترويسات هوية/مفتاح من العميل تُتجاهل: نفس مفتاح A والهوية من الرمز", rh.status === 200 && d.P.calls.at(-1).key === keyA && d.maps.size === 1);
  ok("ما وصل المنصة لا يحمل ترويسات العميل", !JSON.stringify(d.P.calls).includes("stolen"));
}

/* ── 6) مستأجر لا يطابق (tenant_mismatch) ── */
{ const d = mkDeps({ verifyTenant: async (tid, uid) => d.P.tenants.get(tid)?.site_ref === "sabyor:" + uid }), h = makeHandler(d);
  d.P.tenants.set(500, { id: 500, site_ref: "alyssum:store-1" });                                       // مستأجر متجر أليسوم
  d.maps.set(U.uA.id + "|verify", { tenant_id: 500, key_enc: await sealKey("SS", "pk_live_alyssum") });   // سجل ملوَّث
  const r = await post(h, "tokA", { path: "/v1/verify/orders" });
  ok("سجل مستأجر لا يطابق sabyor:<uid>: 403 tenant_mismatch ولا نداء للمنصة", r.status === 403 && r.json.error === "tenant_mismatch" && d.P.calls.length === 0 && d.audits.at(-1).outcome === "denied", r);
  d.scout.set(U.uB.id, 500); const r2 = await post(h, "tokB", { path: "/v1/verify/orders" });
  ok("مستأجر Scout لا يطابق ⇒ يُرفض قبل إصدار أي مفتاح", r2.status === 403 && !d.P.adminCalls.some((c) => c[1].endsWith("/keys")), d.P.adminCalls);
  const d2 = mkDeps({ verifyTenant: async (tid, uid) => d2.P.tenants.get(tid)?.site_ref === "sabyor:" + uid }); const r3 = await post(makeHandler(d2), "tokA", { path: "/v1/verify/app" });
  ok("المستأجر المنشأ حديثاً يمرّ (site_ref مطابق)", r3.status === 200);
  ok("بلا verifyTenant: لا يفعل شيئاً ويمرّ", (await post(makeHandler(mkDeps()), "tokA", { path: "/v1/verify/app" })).status === 200);
}

/* ── 7) Idempotency ── */
{ const d = mkDeps(), h = makeHandler(d);
  const r0 = await post(h, "tokA", { method: "POST", path: "/v1/verify/checkout", body: { item_id: "verify-pro" } });
  ok("checkout بلا idempotencyKey: 400 idempotency_required ولا تزويد", r0.status === 400 && r0.json.error === "idempotency_required" && d.P.calls.length === 0 && d.P.adminCalls.length === 0);
  ok("مفتاح قصير/برموز غير مسموحة: 400 idempotency_required", (await Promise.all(["short", "has space 1234", "x".repeat(121), "emoji-\u{1F600}-key1", 12345678, ["abcdefgh"]].map((k) => post(h, "tokA", orderBody("verify-pro", k))))).every((r) => r.status === 400 && r.json.error === "idempotency_required"));
  ok("item_id غير صالح: 400", (await post(h, "tokA", orderBody("a b"))).status === 400 && (await post(h, "tokA", { method: "POST", path: "/v1/verify/checkout", body: {}, idempotencyKey: "idem-key-0002" })).status === 400);
  d.clock.t += 61_000;
  const a = await post(h, "tokA", orderBody("verify-pro", "idem-key-0003")), a2 = await post(h, "tokA", orderBody("verify-pro", "idem-key-0003"));
  ok("إعادة المحاولة بالمفتاح نفسه لا تنشئ طلباً ثانياً", a.json.data.id === a2.json.data.id && d.P.orders.length === 1, d.P.orders);
  ok("المفتاح يُمرَّر مسبوقاً بمعرّف المستخدم (<uid8>:<key>)", d.P.calls.at(-1).idem === "aaaaaaaa:idem-key-0003");
  const b = await post(h, "tokB", orderBody("verify-pro", "idem-key-0003"));
  ok("المفتاح نفسه من مستخدم آخر: مفتاحان مختلفان ولا تصادم (طلبان)", b.json.data.id !== a.json.data.id && d.P.calls.at(-1).idem === "bbbbbbbb:idem-key-0003" && d.P.orders.length === 2);
  await post(h, "tokA", orderBody("verify-pro", "k".repeat(120))); ok("مفتاح طويل: يبقى ≤ 80 حرفاً (حدّ المنصة) وببادئة المستخدم", d.P.calls.at(-1).idem.length <= 80 && d.P.calls.at(-1).idem.startsWith("aaaaaaaa:") && /^[A-Za-z0-9._:-]{1,80}$/.test(d.P.calls.at(-1).idem));
  await post(h, "tokA", { method: "POST", path: "/v1/verify/launch" }); ok("launch لا يمرّر idempotency", d.P.calls.at(-1).idem === "");
}

/* ── 8) Rate limiting ── */
{ const d = mkDeps(), h = makeHandler(d); let last;
  for (let i = 0; i < LIMITS.general.max; i++) { last = await post(h, "tokA", { path: "/v1/verify/catalog" }); }
  ok("60 طلباً/دقيقة مسموحة", last.status === 200);
  const over = await post(h, "tokA", { path: "/v1/verify/catalog" });
  ok("الـ61: 429 rate_limited مع retry_after", over.status === 429 && over.json.error === "rate_limited" && over.json.retry_after >= 1 && over.json.retry_after <= 60 && d.audits.at(-1).outcome === "rate_limited", over.json);
  ok("المستخدم الآخر غير متأثر", (await post(h, "tokB", { path: "/v1/verify/catalog" })).status === 200);
  d.clock.t += 61_000; ok("يتعافى بعد النافذة (ساعة وهمية)", (await post(h, "tokA", { path: "/v1/verify/catalog" })).status === 200);
  }
{ const d = mkDeps(), h = makeHandler(d); let st = [];
  for (let i = 0; i < 11; i++) st.push((await post(h, "tokA", orderBody("verify-pro", "idem-rl-" + String(i).padStart(4, "0")))).status);
  ok("checkout: 10/دقيقة ثم 429", st.slice(0, 10).every((s) => s === 200) && st[10] === 429, st);
  ok("طلبات الـ429 لم تصل المنصة", d.P.orders.length === 10);
  d.clock.t += 61_000; ok("checkout يتعافى بعد دقيقة", (await post(h, "tokA", orderBody("verify-pro", "idem-rl-9999"))).status === 200); }
{ const d = mkDeps(), h = makeHandler(d); const st = [];
  for (let i = 0; i < 31; i++) { st.push((await post(h, "tokA", { method: "POST", path: "/v1/verify/launch" })).status); if (i % 20 === 19) d.clock.t += 61_000; }   // يتجاوز حدّ 60/دقيقة العام بالتقسيط
  ok("launch: 30/10 دقائق ثم 429 (الحدّ الأضيق)", st.slice(0, 30).every((s) => s === 200) && st[30] === 429, st);
  d.clock.t += 601_000; ok("launch يتعافى بعد 10 دقائق", (await post(h, "tokA", { method: "POST", path: "/v1/verify/launch" })).status === 200); }
{ const d = mkDeps(), h = makeHandler(d); for (let i = 0; i < 60; i++) await post(h, "tokA", { path: "/admin/x" });
  ok("الطلبات المرفوضة تُحتسب أيضاً في الحدّ العام", (await post(h, "tokA", { path: "/v1/verify/app" })).status === 429);
  /* سقف الذاكرة: لا نمو بلا حدّ */
  const d2 = mkDeps({ verifyUser: async (t) => ({ id: t, email_confirmed_at: "x" }) }), h2 = makeHandler(d2); for (let i = 0; i < 5200; i++) await post(h2, "u" + i, { path: "/admin/x" });
  ok("5200 مستخدماً: يعمل بلا انهيار (تنظيف بسقف حجم)", (await post(h2, "u0", { path: "/admin/x" })).status === 400); }

/* ── 9) الأحجام والمهلة والأخطاء الأمامية ── */
{ const d = mkDeps(), h = makeHandler(d);
  const big = await post(h, "tokA", { method: "POST", path: "/v1/verify/checkout", body: { item_id: "x".repeat(20000) }, idempotencyKey: "idem-key-0009" });
  ok("جسم > 16KB: 413 ولا نداء", big.status === 413 && d.P.calls.length === 0 && d.P.adminCalls.length === 0);
  const huge = makeHandler(mkDeps({ call: async () => ({ status: 200, data: { blob: "x".repeat(600_000) } }) }));
  const r = await post(huge, "tokA", { path: "/v1/verify/catalog" }); ok("رد > 500KB: 502 upstream_failed", r.status === 502 && r.json.error === "upstream_failed");
  const ok2 = makeHandler(mkDeps({ call: async () => ({ status: 200, data: { blob: "x".repeat(400_000) } }) })); ok("رد 400KB يمرّ", (await post(ok2, "tokA", { path: "/v1/verify/catalog" })).status === 200);
  const thr = makeHandler(mkDeps({ call: async () => { throw new Error("secret-internal-host.example boom"); } })), r2 = await post(thr, "tokA", { path: "/v1/verify/app" });
  ok("فشل المنصة: 502 upstream_failed بلا نص الاستثناء", r2.status === 502 && !JSON.stringify(r2.json).includes("secret-internal"));
  const st5 = mkDeps({ call: async () => ({ status: 500, data: { e: 1 } }) }); await post(makeHandler(st5), "tokA", { path: "/v1/verify/app" }); ok("5xx من المنصة يُدقَّق upstream_failed", st5.audits.at(-1).outcome === "upstream_failed" && st5.audits.at(-1).status === 500);
  const st4 = mkDeps(); const rr = await post(makeHandler(st4), "tokA", { path: "/v1/verify/orders/none" }); ok("404 من المنصة يمرّ كبيانات ok (status داخل الرد)", rr.status === 200 && rr.json.status === 404 && st4.audits.at(-1).outcome === "ok" && st4.audits.at(-1).status === 404); }

/* ── 10) التدقيق والتسجيل: سطر لكل طلب وبلا أسرار ── */
{ const d = mkDeps(), h = makeHandler(d); const before = d.audits.length;
  await post(h, "", { path: "/v1/verify/app" }); await post(h, "tokUnconf", { path: "/v1/verify/app" }); await post(h, "tokA", { path: "/admin/tenants" }); await post(h, "tokA", { path: "/v1/verify/orders/pvo_secret_id_9" }); await post(h, "tokA", orderBody("verify-pro", "idem-audit-001")); await h({ method: "GET", headers: {}, body: {} });
  ok("سطر تدقيق لكل طلب (6)", d.audits.length - before === 6 && d.audits.every((e) => e.app === "verify" && typeof e.status === "number" && ["ok", "denied", "rate_limited", "auth_failed", "provision_failed", "upstream_failed", "bad_request"].includes(e.outcome)), d.audits);
  ok("المسار المرفوض لا يُسجَّل نصاً، والمسموح يُطبَّع (orders/:id)", d.audits.filter((e) => e.status === 400).every((e) => e.path === "-") && d.audits.some((e) => e.path === "/v1/verify/orders/:id"), d.audits);
  const dump = JSON.stringify([d.audits, d.logs]);
  ok("لا مفتاح ولا رمز ولا سرّ ولا بريد في التدقيق والسجل", !/pk_live|tokA|tokUnconf|Bearer|"SS"|key_enc|@/.test(dump) && !dump.includes("idem-audit-001") && !dump.includes("pvo_secret_id_9"), dump.slice(0, 400));
  ok("سجل الأخطاء منظّم بـuid8 لا uid كاملاً", d.logs.length >= 4 && d.logs.every((l) => l.uid === null || l.uid.length === 8) && d.logs.every((l) => l.outcome !== "ok"));
  const bad = makeHandler(mkDeps({ audit: async () => { throw new Error("db down"); } })); ok("فشل كتابة التدقيق لا يكسر الطلب", (await post(bad, "tokA", { path: "/v1/verify/app" })).status === 200);
  const echo = mkDeps({ call: async (m, p, q, b, key) => ({ status: 200, data: { leaked: key, nested: { k: [key] } } }) }); const re = await post(makeHandler(echo), "tokA", { path: "/v1/verify/app" });
  ok("لو أعادت المنصة المفتاح نفسه يُحجب في رد المتصفح", re.status === 200 && !JSON.stringify(re.json).includes("pk_live") && JSON.stringify(re.json).includes("[redacted]"), re.json); }

/* ── 11) الوسيط لا يستعمل غير ما يحقن ── */
{ const d = mkDeps(); const seen = new Set(); const h = makeHandler({ ...d, admin: async (...a) => { seen.add(a[1]); return d.P.admin(...a); } });
  await post(h, "tokA", { path: "/v1/verify/app" }); ok("نداءات الإدارة محصورة في إنشاء المستأجر والمفتاح فقط", [...seen].every((p) => p === "/admin/tenants" || /^\/admin\/tenants\/\d+\/keys$/.test(p)), [...seen]);
  ok("لا نداء upstream إلا لمسارات /v1/verify/", d.P.calls.every((c) => c.p.startsWith("/v1/verify/"))); }

/* ── 14) رحلة حقيقية: منصة SABYOR الحقيقية (worker/D1 في الذاكرة) خلف الوسيط الحقيقي ── */
{ const config = { VERIFY_API_URL: "https://verify.test", VERIFY_API_KEY: "vk", VERIFY_WEBHOOK_SECRET: "whs", VERIFY_SSO_SECRET: "sso", VERIFY_PUBLIC_URL: "https://verify.test" };
  const E = makeEnv([wallet, appstore, sourcing, verify], { config, providers: [] }); let verifyCreates = 0;
  E.fake.handler = async (url, init) => { if (url === "https://verify.test/v1/payments") { verifyCreates++; return [201, { id: "vp_" + verifyCreates, pay_url: "https://verify.test/pay/#tok" + verifyCreates }]; } return [200, "{}"]; };
  await E.adm("PUT", "/admin/verify/catalog/verify-pro", { title: "SABYOR Verify Pro", kind: "subscription", price: 4900, grants: { days: 30, plan: "verify_pro", ops_limit: 2, ccp: 1, sms_layer: 0 } });
  const maps = new Map(), scout = new Map(), audits = [], tokens = { tokA: U.uA, tokB: U.uB };
  const adminHist = [];
  const deps = { secret: "real-secret", verifyUser: async (t) => tokens[t] ?? null, loadMap: async (u, a) => maps.get(u + a) ?? null, saveMap: async (u, a, r) => (maps.has(u + a) ? false : (maps.set(u + a, r), true)),
    loadScoutTenant: async (u) => scout.get(u) ?? null, saveTenant: async (u, t) => (scout.has(u) ? false : (scout.set(u, t), true)),
    verifyTenant: async (tid, uid) => (await E.sql("SELECT site_ref FROM pf_tenants WHERE id=?", tid))?.site_ref === "sabyor:" + uid,
    admin: async (m, p, b) => { adminHist.push(p); const [s, j] = await E.adm(m, p, b); return { status: s, data: j }; },
    call: async (m, p, q, b, key, idem) => { const [s, j] = await E.call(m, p, b, key, q ?? {}, idem ? { "idempotency-key": idem } : {}); return { status: s, data: j }; },
    audit: async (e) => { audits.push(e); } };
  const h = makeHandler(deps);
  const a = await post(h, "tokA", { path: "/v1/verify/app" }), b = await post(h, "tokB", { path: "/v1/verify/app" });
  ok("(حقيقي) تزويد A وB عبر /admin/tenants ومفتاحين مختلفين", a.status === 200 && b.status === 200 && a.json.status === 200 && b.json.status === 200 && a.json.data.slug === "sabyor-verify" && maps.size === 2 && adminHist.length === 4, [a.json, b.json]);
  const tA = E.sql("SELECT * FROM pf_tenants WHERE site_ref=?", "sabyor:" + U.uA.id), tB = E.sql("SELECT * FROM pf_tenants WHERE site_ref=?", "sabyor:" + U.uB.id);
  ok("(حقيقي) مستأجران بـsite_ref صحيح، والمفتاح بنطاقي verify فقط", tA && tB && tA.id !== tB.id && E.sqlAll("SELECT scopes FROM pf_keys").every((k) => k.scopes === "verify:read,verify:write"), E.sqlAll("SELECT tenant_id,scopes FROM pf_keys"));
  ok("(حقيقي) المفتاح المخزَّن مشفَّر، والحالة لا تعرض المفتاح", ![...maps.values()].some((r) => /pk_live/.test(r.key_enc)) && !JSON.stringify([a.json, b.json]).includes("pk_live"));
  const c1 = await post(h, "tokA", orderBody("verify-pro", "real-idem-0001")), c2 = await post(h, "tokA", orderBody("verify-pro", "real-idem-0001")), cA = c1.json.data;
  ok("(حقيقي) checkout عبر الوسيط ينشئ طلباً ويعيد pay_url", c1.status === 200 && c1.json.status === 201 && cA.state === "PAYMENT_PENDING" && /^https:\/\/verify\.test\/pay\//.test(cA.pay_url), c1.json);
  ok("(حقيقي) إعادة المحاولة بالمفتاح نفسه: لا طلب ثانٍ ولا استدعاء ثانٍ لـVerify", c2.json.data.id === cA.id && E.sqlAll("SELECT id FROM pv_orders").length === 1 && verifyCreates === 1, c2.json);
  const oA = await post(h, "tokA", { path: "/v1/verify/orders" }), oB = await post(h, "tokB", { path: "/v1/verify/orders" }), gB = await post(h, "tokB", { path: "/v1/verify/orders/" + cA.id }), gA = await post(h, "tokA", { path: "/v1/verify/orders/" + cA.id });
  ok("(حقيقي) A يرى طلبه، وB لا يرى طلب A في القائمة", oA.json.data.orders.length === 1 && oA.json.data.orders[0].id === cA.id && oB.json.data.orders.length === 0, [oA.json, oB.json]);
  ok("(حقيقي) B لا يقرأ طلب A بالمعرّف: 404 من المنصة الحقيقية، وA يقرؤه", gB.json.status === 404 && gA.json.status === 200 && gA.json.data.id === cA.id, [gB.json, gA.json]);
  ok("(حقيقي) الطلب مسجَّل في مستأجر A وحده في قاعدة المنصة", E.sql("SELECT tenant_id FROM pv_orders WHERE id=?", cA.id).tenant_id === tA.id);
  const cat = await post(h, "tokB", { path: "/v1/verify/catalog" }), ent = await post(h, "tokB", { path: "/v1/verify/entitlements" }), ln = await post(h, "tokA", { method: "POST", path: "/v1/verify/launch" });
  ok("(حقيقي) catalog وentitlements تعملان، وlaunch يرجع حالة المنصة (503 الخدمة غير مفعّلة بلا SSO كامل) لا خطأ وسيط", cat.json.status === 200 && cat.json.data.items.length === 1 && ent.json.status === 200 && ent.json.data.entitlements.length === 0 && ln.status === 200 && [200, 503].includes(ln.json.status), [cat.json.status, ent.json.status, ln.json]);
  /* المنصة الحقيقية ترفض نفسها ما يتجاوز النطاق: الوسيط لا يملك مفتاحاً بنطاق آخر */
  const keyA = [...maps.values()][0], rawKey = await openKey("real-secret", keyA.key_enc);
  const [s1] = await E.call("GET", "/v1/wallet", null, rawKey), [s2] = await E.call("GET", "/v1/sourcing/status", null, rawKey);
  ok("(حقيقي) مفتاح التاجر لا يفتح wallet ولا sourcing ولا admin في المنصة", s1 === 403 && s2 === 403 && [401, 403].includes((await E.call("POST", "/admin/tenants", { name: "evil" }, rawKey))[0]) && E.sqlAll("SELECT id FROM pf_tenants").length === 2);
  /* التدقيق وحدود الحقيقي */
  ok("(حقيقي) التدقيق: سطر لكل طلب عبر الوسيط (11)، وكلها ok عدا launch غير المفعّل (503 ⇒ upstream_failed)", audits.length === 11 && audits.every((e) => e.app === "verify" && (e.outcome === "ok" || e.path === "/v1/verify/launch")), audits);
  ok("(حقيقي) لا مفتاح خام في التدقيق", !JSON.stringify(audits).includes(rawKey));
  /* مستأجر غير مطابق عبر قاعدة المنصة الحقيقية */
  const al = await E.tenant("alyssum-store", ["*"], "live", "alyssum:main2"); maps.set(U.uB.id + "verify", { tenant_id: al.id, key_enc: await sealKey("real-secret", al.key) });
  const bad = await post(makeHandler(deps), "tokB", { path: "/v1/verify/orders" });
  ok("(حقيقي) سجل يشير لمستأجر ALYSSUM: tenant_mismatch ولا يُستعمل مفتاحه", bad.status === 403 && bad.json.error === "tenant_mismatch");
}
done();
