/* الوضع المتكامل (داخل SABYOR Apps): دخول SSO فقط، الاشتراك والحدود من المنصة، لا تسجيل ولا باقات موازية. */
import { Tally, makeEnv } from "./_harness.mjs";
import { hmacHex, b64u, enc, randHex } from "../src/lib/util.js";
import { signWebhook } from "../src/adapter/outbox.js";
const t = Tally("integrated");
const E = await makeEnv({ env: { DEPLOYMENT: "integrated", APPS_URL: "https://apps.sabyor.test" } });
const secret = E.ctx.cfg.SSO_SECRET, now = () => E.ctx.now();
const assertion = async (c) => { const p = b64u(enc.encode(JSON.stringify({ aud: "sabyor-verify", jti: "j-" + randHex(6), iat: now(), exp: now() + 120, ...c }))); return p + "." + await hmacHex(secret, p); };
const plan = (o = {}) => ({ id: "verify_pro", name: "Verify Pro", ops_limit: 3, ccp: 1, sms_layer: 0, period_start: now() - 100, period_end: now() + 30 * 86400, ...o });
const sync = async (snap, { sig = secret, ts = now() } = {}) => { const body = JSON.stringify(snap); return E.call("POST", "/v1/platform/sync", null, { rawBody: enc.encode(body), headers: { "x-sabyor-signature": await signWebhook(sig, ts, body), "content-type": "application/json" } }); };
const sso = async (c) => { const [s, j, h] = await E.call("POST", "/v1/auth/sso", { assertion: await assertion(c) }); return { s, j, cookie: (h["set-cookie"] ?? "").split(";")[0], csrf: j.csrf }; };
const as = (u) => (m, p, b = null) => E.call(m, p, b, { cookie: u.cookie, csrf: u.csrf });

/* لا تسجيل ولا كلمة مرور للتاجر */
t.eq("register closed in integrated mode", (await E.call("POST", "/v1/auth/register", { email: "a@b.co", password: "x".repeat(14), name: "x" }))[0], 403);
t.eq("register error code is managed_by_sabyor", (await E.call("POST", "/v1/auth/register", {}))[1].error.code, "managed_by_sabyor");

/* دخول SSO بباقة: التاجر يُنشأ آلياً بحدود المنصة */
let u = await sso({ sub: "tenant-1", name: "متجر أ", plan: plan() }); t.ok("SSO with plan → session", u.s === 200 && !!u.cookie, u.j);
let m = E.q("SELECT * FROM vf_merchants WHERE name=?", "متجر أ"); t.ok("merchant auto-provisioned integrated, entitled, plan snapshot", m.mode === "integrated" && m.entitled === 1 && m.plan_id === "sab_verify_pro", m);
t.eq("plan limit from platform", E.q("SELECT ops_limit FROM vf_plans WHERE id='sab_verify_pro'").ops_limit, 3);
t.ok("/v1/me exposes deployment + apps_url", u.j.deployment === "integrated" && u.j.apps_url === "https://apps.sabyor.test", u.j);
t.eq("merchant password login impossible even with known email", (await E.call("POST", "/v1/auth/login", { email: "sabyor+tenant1@sso.invalid", password: "whatever-long-password" }))[0], 403);
t.eq("merchant cannot change plan (managed by SABYOR)", (await as(u)("PUT", "/v1/merchant/subscription", { plan_id: "sab_verify_pro" }))[0], 403);

/* إنشاء الطلبات وحدّ الاستهلاك من المنصة */
await as(u)("POST", "/v1/merchant/accounts", { type: "rip", label: "ر", rip: "00799999001234567890", holder_name: "محمد التاجر", is_default: true });
const mk = (n) => as(u)("POST", "/v1/merchant/payments", { title: "طلب " + n, amount_dzd: "1500.00", category: "digital", methods: ["baridimob"] });
let ok3 = 0; for (let i = 0; i < 3; i++) if ((await mk(i))[0] === 201) ok3++; t.eq("3 orders allowed under platform limit", ok3, 3);
const [s4, j4] = await mk(4); t.ok("4th order blocked by platform-defined limit", s4 === 402 && j4.error.code === "limit_reached", [s4, j4]);

/* مزامنة خادمية موقَّعة: تجديد/رفع الحد */
let [s, j] = await sync({ sub: "tenant-1", name: "متجر أ", status: "active", as_of: now() + 10, plan: plan({ id: "verify_biz", name: "Verify Biz", ops_limit: 100, period_start: now() - 50, period_end: now() + 60 * 86400 }) }); t.ok("signed sync accepted", s === 200 && !j.stale, [s, j]);
t.eq("merchant moved to new plan", E.q("SELECT plan_id FROM vf_merchants WHERE name=?", "متجر أ").plan_id, "sab_verify_biz"); t.eq("order allowed again with new limit/period", (await mk(5))[0], 201);
t.eq("one merchant only (no duplicate on sync)", E.q("SELECT COUNT(*) c FROM vf_merchants").c, 1);
[s, j] = await sync({ sub: "tenant-1", name: "متجر أ", status: "active", as_of: now() - 500, plan: plan({ id: "verify_old", ops_limit: 1 }) }); t.ok("older snapshot ignored (no rollback)", s === 200 && j.stale === true && E.q("SELECT plan_id FROM vf_merchants WHERE name=?", "متجر أ").plan_id === "sab_verify_biz", [s, j]);
t.eq("bad signature → 401", (await sync({ sub: "tenant-1", status: "active" }, { sig: "z".repeat(40) }))[0], 401);
t.eq("stale timestamp (replay) → 401", (await sync({ sub: "tenant-1", status: "active", plan: plan() }, { ts: now() - 3600 }))[0], 401);
t.eq("invalid plan period → 400", (await sync({ sub: "tenant-1", status: "active", plan: plan({ period_end: 1, period_start: 5 }) }))[0], 400);

/* انتهاء الاشتراك: يبقى الاطلاع، يتوقف الإنشاء */
[s] = await sync({ sub: "tenant-1", name: "متجر أ", status: "active", as_of: now() + 20, plan: null }); t.eq("sync without plan accepted", s, 200);
const [s6, j6] = await mk(6); t.ok("no subscription → 402 subscription_required", s6 === 402 && j6.error.code === "subscription_required", [s6, j6]);
t.eq("history still readable without subscription", (await as(u)("GET", "/v1/merchant/payments"))[0], 200);
u = await sso({ sub: "tenant-1", name: "متجر أ", plan: plan({ id: "verify_pro", ops_limit: 50 }), as_of: now() + 30 }); t.ok("renewal via SSO login re-entitles", u.s === 200 && E.q("SELECT entitled FROM vf_merchants WHERE name=?", "متجر أ").entitled === 1);
t.eq("orders allowed after renewal", (await as(u)("POST", "/v1/merchant/payments", { title: "بعد التجديد", amount_dzd: "900.00", category: "digital", methods: ["baridimob"] }))[0], 201);

/* إيقاف من المنصة / من مشغّل Verify */
await sync({ sub: "tenant-1", name: "متجر أ", status: "suspended", as_of: now() + 40, plan: plan() }); t.eq("platform suspension applied", E.q("SELECT status FROM vf_merchants WHERE name=?", "متجر أ").status, "suspended");
t.eq("suspended merchant cannot write (read-only)", (await mk(77))[0], 403);
await sync({ sub: "tenant-1", name: "متجر أ", status: "active", as_of: now() + 50, plan: plan() }); t.eq("platform lifts its own suspension", E.q("SELECT status FROM vf_merchants WHERE name=?", "متجر أ").status, "active");
E.q("UPDATE vf_merchants SET status='suspended' WHERE name=?", "متجر أ"); await sync({ sub: "tenant-1", name: "متجر أ", status: "active", as_of: now() + 60, plan: plan() });
t.eq("operator suspension (not by platform) is NOT lifted by sync", E.q("SELECT status FROM vf_merchants WHERE name=?", "متجر أ").status, "suspended");

/* عزل بين مستأجرين */
const u2 = await sso({ sub: "tenant-2", name: "متجر ب", plan: plan({ ops_limit: 5 }) }); t.eq("second tenant isolated merchant", E.q("SELECT COUNT(*) c FROM vf_merchants").c, 2);
t.eq("tenant 2 sees no orders of tenant 1", (await as(u2)("GET", "/v1/merchant/payments"))[1].items?.length ?? 0, 0);

/* المدير: كلمة المرور لمشغّلي الخدمة فقط، ولا يعدّل الباقات */
await E.call("POST", "/v1/admin/bootstrap", { email: "root@sabyor.test", password: "a-long-admin-password" }, { headers: { "x-bootstrap-token": E.ctx.cfg.BOOTSTRAP_TOKEN } });
const [as1, aj, ah] = await E.call("POST", "/v1/auth/login", { email: "root@sabyor.test", password: "a-long-admin-password" }); t.eq("operator admin can log in with password", as1, 200);
const A = { cookie: (ah["set-cookie"] ?? "").split(";")[0], csrf: aj.csrf }, aa = as(A);
t.eq("admin cannot create plans (central subscription)", (await aa("POST", "/v1/admin/plans", { id: "x1", name: "x", monthly_price_minor: 1 }))[0], 403);
t.eq("admin cannot override integrated merchant limits", (await aa("PUT", "/v1/admin/merchants/" + m.id, { ops_limit_override: 99999 }))[0], 403);
t.eq("admin can still suspend (abuse control)", (await aa("PUT", "/v1/admin/merchants/" + m.id, { status: "suspended" }))[0], 200);
t.eq("platform sync endpoint disabled when standalone", (await (await makeEnv({ env: { DEPLOYMENT: "standalone" } })).call("POST", "/v1/platform/sync", {}))[0], 404);
t.done();
