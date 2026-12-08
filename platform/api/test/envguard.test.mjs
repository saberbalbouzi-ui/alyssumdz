/* حارس البيئات: سجل البيئات، التحقق من الإعدادات (فشل مُغلَق)، سياسة الخروج، وخطة النشر. نقي بلا شبكة (LOCAL ONLY لكنه منطق خالص). */
import { readFileSync } from "node:fs";
import REG from "../src/env-registry.js";
import { validateEnvironment, assertEnvironment, egressPolicy, egressAllowed, guardFetch, EgressBlocked, deployPlan, isDenied, envName } from "../src/envguard.js";
import { Tally } from "./_harness.mjs";
const { ok, done } = Tally(); const J = JSON.parse(readFileSync(new URL("../../env/environments.json", import.meta.url), "utf8")); delete J._note;
const codes = (r) => r.errors.map((e) => e.code + (e.var ? "@" + e.var : ""));
/* G1: السجل */
ok("[G1] env-registry.js مطابق لـenvironments.json (شغّل node platform/env/sync.mjs)", JSON.stringify(REG) === JSON.stringify(J));
ok("[G1] نسخة gateway من envguard وenv-registry مطابقتان للأصل", readFileSync(new URL("../src/envguard.js", import.meta.url), "utf8") === readFileSync(new URL("../../gateway/src/envguard.js", import.meta.url), "utf8") && readFileSync(new URL("../src/env-registry.js", import.meta.url), "utf8") === readFileSync(new URL("../../gateway/src/env-registry.js", import.meta.url), "utf8"));
const E = REG.environments, P = E.production, B = E.local;
ok("[G1] أسماء موارد local كلها مختلفة عن Production (worker/d1)", ["cf_worker", "cf_d1", "gateway_worker", "gateway_d1"].every((k) => B[k] !== P[k]));
ok("[G1] السجل: production وlocal فقط (لا بيئة local)؛ local كل أوضاعه sandbox والإنتاج live", Object.keys(E).sort().join() === "local,production" && Object.values(B.modes).every((m) => m === "sandbox") && Object.values(P.modes).every((m) => m === "live"));
/* G2: التحقق */
ok("[G2] ENVIRONMENT غائب = production ضمنياً مع تحذير (توافق مع النشر القائم)", envName({}) === "production" && validateEnvironment(REG, {}).warnings.some((w) => w.code === "environment_implicit_production") && validateEnvironment(REG, {}).errors.length === 0);
ok("[G2] بيئة غير معروفة (staging) أو محذوفة (beta) ← خطأ", codes(validateEnvironment(REG, { ENVIRONMENT: "staging" })).includes("unknown_environment") && codes(validateEnvironment(REG, { ENVIRONMENT: "beta" })).includes("unknown_environment"));
const goodlocal = { ENVIRONMENT: "local", PUBLIC_URL: "http://localhost:8787", CHARGILY_MODE: "test", SUPABASE_URL: "https://abcdefghijklmnop.supabase.co", PLATFORM_SECRET: "x".repeat(40), ADMIN_TOKEN: "y".repeat(40) };
ok("[G2] إعداد local سليم ينجح", validateEnvironment(REG, goodlocal).errors.length === 0, codes(validateEnvironment(REG, goodlocal)));
const bad = (extra, code) => codes(validateEnvironment(REG, { ...goodlocal, ...extra })).some((c) => c.startsWith(code));
ok("[G2] local + SUPABASE_URL = مشروع الإنتاج ← supabase_is_production", bad({ SUPABASE_URL: "https://qvdaiundlkfbmjlummni.supabase.co" }, "supabase_is_production"));
ok("[G2] local + مرجع الإنتاج داخل أي متغير آخر ← production_supabase_ref_in_var", bad({ SOME_URL: "https://qvdaiundlkfbmjlummni.supabase.co/rest/v1" }, "production_supabase_ref_in_var"));
ok("[G2] local + المفتاح العام (publishable) لمشروع الإنتاج في أي متغير ← production_public_key_in_var", bad({ SAAS_KEY: "sb_publishable_1ZtNDbkZ0uLFEdJeGkX0mw_zwXVI59h" }, "production_public_key_in_var") && !bad({ SAAS_KEY: "sb_publishable_OWN_KEY_0000000000000000" }, "production_public_key_in_var"));
ok("[G2] local + مضيف API الإنتاج في أي متغير ← production_host_in_var", bad({ RELAY_URL: "https://api.alyssumhub.fyi/x" }, "production_host_in_var") && bad({ GW: "https://shipping.alyssumhub.fyi" }, "production_host_in_var") && bad({ ORIGIN: "https://alyssumdz.com" }, "production_host_in_var"));
ok("[G2] local + مفتاح حيّ (live_/sk_live/pk_live/gk_live_) ← live_credential_in_nonprod", bad({ CHARGILY_SECRET_KEY: "live_sk_abc" }, "live_credential_in_nonprod") && bad({ STRIPE_SECRET_KEY: "sk_live_abc" }, "live_credential_in_nonprod") && bad({ PLATFORM_KEY: "pk_live_abc" }, "live_credential_in_nonprod") && bad({ GATEWAY_KEY: "gk_live_abc" }, "live_credential_in_nonprod"));
ok("[G2] local + مفتاح تجريبي test_ لا يُرفض", !bad({ CHARGILY_SECRET_KEY: "test_sk_abc" }, "live_credential_in_nonprod"));
ok("[G2] local + CHARGILY_MODE=live ← payments_mode_not_test", bad({ CHARGILY_MODE: "live" }, "payments_mode_not_test"));
ok("[G2] local + PUBLIC_URL غير مضيف local ← public_url_host_mismatch (حتى لو مضيف Production)", bad({ PUBLIC_URL: "https://api.alyssumhub.fyi" }, "public_url_host_mismatch") && bad({ PUBLIC_URL: "https://evil.example" }, "public_url_host_mismatch"));
ok("[G2] local + بيانات Meta بلا NONPROD_ALLOW_META ← مرفوض", bad({ META_APP_SECRET: "s".repeat(32) }, "meta_credentials_in_nonprod") && !bad({ META_APP_SECRET: "s".repeat(32), NONPROD_ALLOW_META: "yes" }, "meta_credentials_in_nonprod"));
ok("[G2] local + EGRESS_ALLOW_EXTRA يضم محظوراً (مضيف/مسار حيّ) ← مرفوض", bad({ EGRESS_ALLOW_EXTRA: "api.alyssumhub.fyi" }, "egress_extra_denied") && bad({ EGRESS_ALLOW_EXTRA: "pay.chargily.net/api/v2" }, "egress_extra_denied") && !bad({ EGRESS_ALLOW_EXTRA: "sandbox.example.test" }, "egress_extra_denied"));
ok("[G2] PUBLIC_URL بمضيف بوابة الشحن مقبول للإنتاج، ومرفوض لـlocal وللإنتاج إن كان مضيفاً غريباً", bad({ PUBLIC_URL: "https://shipping.alyssumhub.fyi" }, "public_url_host_mismatch") && validateEnvironment(REG, { PUBLIC_URL: "https://shipping.alyssumhub.fyi" }).errors.length === 0 && codes(validateEnvironment(REG, { ENVIRONMENT: "production", PUBLIC_URL: "https://evil.example" })).some((c) => c.startsWith("public_url_host_mismatch")));
const secret = "SUPER-SECRET-VALUE-9f3a1c"; const rr = validateEnvironment(REG, { ...goodlocal, CHARGILY_SECRET_KEY: "live_" + secret, RELAY_URL: "https://api.alyssumhub.fyi/" + secret });
ok("[G2] لا يُسرَّب أي قيمة في الأخطاء (أسماء المتغيرات فقط)", rr.errors.length >= 2 && !JSON.stringify(rr).includes(secret));
let thrown = null; try { assertEnvironment(REG, { ...goodlocal, CHARGILY_MODE: "live" }); } catch (e) { thrown = e; } ok("[G2] assertEnvironment يرمي env_guard بالرموز", thrown?.code === "env_guard" && /payments_mode_not_test/.test(thrown.message));
ok("[G2] الإنتاج: PUBLIC_URL غير مضيف الإنتاج ← خطأ", codes(validateEnvironment(REG, { ENVIRONMENT: "production", PUBLIC_URL: "https://evil.example" })).some((c) => c.startsWith("public_url_host_mismatch")));
ok("[G2] الإنتاج السليم بدون ENVIRONMENT وبـPUBLIC_URL الإنتاج ينجح", validateEnvironment(REG, { PUBLIC_URL: "https://api.alyssumhub.fyi" }).errors.length === 0);
/* G3: سياسة الخروج */
const pol = egressPolicy(REG, { ...goodlocal, EGRESS_ALLOW_EXTRA: "pay.chargily.net/test/" });
ok("[G3] الإنتاج: لا حارس (سلوك الإنتاج القائم لا يتغير)", egressPolicy(REG, { ENVIRONMENT: "production" }) === null && egressPolicy(REG, {}) === null);
const A = (u) => egressAllowed(pol, u);
ok("[G3] local يسمح فقط بـChargily التجريبي", A("https://pay.chargily.net/test/api/v2/checkouts") && !A("https://pay.chargily.net/api/v2/checkouts"));
ok("[G3] local يحجب Production (API/الشحن/المتجر/Supabase) ولو سُمح بذلك بالخطأ", !A("https://api.alyssumhub.fyi/admin/cron") && !A("https://shipping.alyssumhub.fyi/") && !A("https://alyssumdz.com/") && !A("https://www.alyssumdz.com/") && !A("https://qvdaiundlkfbmjlummni.supabase.co/rest/v1/orders"));
ok("[G3] local يحجب المزوّدين الحيّين (رسائل/بريد/ميتا/شركات التوصيل/Sheets)", ["https://api.resend.com/emails", "https://graph.facebook.com/v19.0/me", "https://yalidine.app/x", "https://app.noest-dz.com/api", "https://script.google.com/macros/s/x/exec", "https://api.zrexpress.app/x", "https://example.com"].every((u) => !A(u)));
const pol2 = egressPolicy(REG, { ...goodlocal, EGRESS_ALLOW_EXTRA: "sandbox.example.test, api.alyssumhub.fyi" }); ok("[G3] المحظور يغلب قائمة السماح الإضافية دائماً", egressAllowed(pol2, "https://sandbox.example.test/x") && !egressAllowed(pol2, "https://api.alyssumhub.fyi/x"));
ok("[G3] local يسمح بـlocalhost فقط", egressAllowed(egressPolicy(REG, { ENVIRONMENT: "local" }), "http://localhost:8787/x") && !egressAllowed(egressPolicy(REG, { ENVIRONMENT: "local" }), "https://example.com"));
ok("[G3] isDenied يقرأ مضيفي Production ومسار الدفع الحي", isDenied(REG, "api.alyssumhub.fyi/x") && isDenied(REG, "https://pay.chargily.net/api/v2/x") && !isDenied(REG, "pay.chargily.net/test/api/v2") && !isDenied(REG, "localhost") && isDenied(REG, "evil.alyssumdz.com"));
/* G4: guardFetch */
{ const calls = []; const inner = async (u) => { calls.push(u); return { status: 200, text: async () => "{}" }; }; const blocked = []; const g = guardFetch(inner, pol, (h) => blocked.push(h));
  const r1 = await g("https://pay.chargily.net/test/api/v2/checkouts"); let e2 = null; try { await g("https://api.alyssumhub.fyi/admin/events?secret=abc"); } catch (e) { e2 = e; } let e3 = null; try { await g("https://pay.chargily.net/api/v2/checkouts"); } catch (e) { e3 = e; }
  ok("[G4] المسموح يمرّ للـfetch الأصلي", r1.status === 200 && calls.length === 1);
  ok("[G4] المحظور يُرمى EgressBlocked ولا يخرج أي طلب (الاستدعاءات لم تزد)", e2 instanceof EgressBlocked && e3 instanceof EgressBlocked && calls.length === 1);
  ok("[G4] onBlock يستلم اسم المضيف فقط (لا URL ولا استعلام)", blocked.join() === "api.alyssumhub.fyi,pay.chargily.net" && !JSON.stringify(blocked).includes("secret=abc"));
  ok("[G4] السياسة null (إنتاج) ← نفس الدالة بلا تغليف", guardFetch(inner, null) === inner); }
/* G5: خطة النشر */
const tr = (fn) => { try { fn(); return null; } catch (e) { return String(e.message); } };
const V = { CF_ACCOUNT_ID: "acct-x", CF_ZONE_ID: "zone-x" };
ok("[G5] بلا --env ← يُرفض", /--env/.test(tr(() => deployPlan(REG, { kind: "api", vars: V }))) && /--env/.test(tr(() => deployPlan(REG, { kind: "api", env: "staging", vars: V }))));
ok("[G5] production بلا --production وبلا ALLOW_PRODUCTION_DEPLOY=yes ← يُرفض (كلاهما مطلوب)", /production/.test(tr(() => deployPlan(REG, { kind: "api", env: "production", vars: V }))) && /production/.test(tr(() => deployPlan(REG, { kind: "api", env: "production", flags: { production: true }, vars: V }))) && /production/.test(tr(() => deployPlan(REG, { kind: "api", env: "production", vars: { ...V, ALLOW_PRODUCTION_DEPLOY: "yes" } }))));
ok("[G5] أي بيئة غير production (local/beta/staging) لا تُنشر إلى Cloudflare ولو مع التأكيدين", ["local", "beta", "staging"].every((e) => !!tr(() => deployPlan(REG, { kind: "api", env: e, flags: { production: true }, vars: { ...V, ALLOW_PRODUCTION_DEPLOY: "yes" } }))));
ok("[G5] local لا يُنشر لـCloudflare", /local/.test(tr(() => deployPlan(REG, { kind: "api", env: "local", vars: V }))));
const pp = deployPlan(REG, { kind: "api", env: "production", flags: { production: true }, vars: { ALLOW_PRODUCTION_DEPLOY: "yes", CF_ACCOUNT_ID: "a", CF_ZONE_ID: "z" } }); ok("[G5] production بالتأكيدين المنفصلين ← خطة بأسماء الإنتاج", pp.worker === P.cf_worker && pp.host === P.api_host);
/* تطابق عبر نسخة مجرّد: أسماء السجل تُطابق ما تستعمله أدوات النشر الحالية للإنتاج (حتى لا ينقلب الإنتاج) */
ok("[G5] أسماء Production في السجل = ثوابت أدوات النشر الحالية (platform/api & gateway) في الالتزام الأساسي", P.cf_worker === "alyssum-platform-api" && P.api_host === "api.alyssumhub.fyi" && P.gateway_worker === "alyssum-shipping-gateway" && P.gateway_host === "shipping.alyssumhub.fyi");
done();
