/* مراجعة استثنائية من مشغّل الخدمة + رمز CCP للتاجر + CSRF القابل للاستعادة من /v1/me */
import { Tally, makeEnv, makeDkimKey, seedMerchant, newOrder, driveBuyer, trustedMail, mailAddr, buildSigned, mailHeaders } from "./_harness.mjs";
import { ingestEmail } from "../src/engine/email.js";
const t = Tally("review-admin"), key = await makeDkimKey("baridimob.test"), PW = "correct-horse-battery-1";
const env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] } }), m = await seedMerchant(env);
await env.call("POST", "/v1/admin/bootstrap", { email: "root@sabyor.test", password: "a-long-admin-password" }, { headers: { "x-bootstrap-token": env.ctx.cfg.BOOTSTRAP_TOKEN } });
const [, aj, ah] = await env.call("POST", "/v1/auth/login", { email: "root@sabyor.test", password: "a-long-admin-password" }), A = { cookie: (ah["set-cookie"] ?? "").split(";")[0], csrf: aj.csrf }, adm = (mth, p, b) => env.call(mth, p, b, A);
const reviewOrder = async (txid) => { const o = await newOrder(env, m), pay = await driveBuyer(env, o.token); const to = mailAddr(env, env.q("SELECT * FROM vf_orders WHERE id=?", o.id));
  const raw = await buildSigned({ headers: mailHeaders({ from: "BaridiMob <noreply@baridimob.test>", to, date: new Date(env.clock.t).toUTCString() }), body: `Notification\nIdentifiant de la transaction : ${txid}\nCompte bénéficiaire : 00799999001234567890\nDate : 20/12/2026 10:05:30\n`, key });   // بلا مبلغ ⇒ مراجعة
  await ingestEmail(env.ctx, { to, raw }); return o; };
const o1 = await reviewOrder("RV0000000001"); t.eq("ambiguous proof → REVIEW_REQUIRED", env.q("SELECT state FROM vf_orders WHERE id=?", o1.id).state, "REVIEW_REQUIRED");
let [s, j] = await adm("GET", "/v1/admin/review-queue"); const it = j.items.find((x) => x.id === o1.id); t.ok("queue item has merchant name + proof evidence (reasons/fields/checks)", s === 200 && it?.merchant_name && it.proof?.reasons.includes("parse_failed") && it.proof.fields && it.proof.evidence, it);
t.eq("decision requires a note ≥5 chars", (await adm("POST", `/v1/admin/review/${o1.id}`, { decision: "approve", note: "x" }))[0], 400);
t.eq("bad decision rejected", (await adm("POST", `/v1/admin/review/${o1.id}`, { decision: "maybe", note: "ملاحظة صالحة" }))[0], 400);
t.eq("non-admin (no session) refused", (await env.call("POST", `/v1/admin/review/${o1.id}`, { decision: "approve", note: "ملاحظة صالحة" }))[0], 401);
[s] = await adm("POST", `/v1/admin/review/${o1.id}`, { decision: "approve", note: "تحقق يدوي من الكشف" }); const r1 = env.q("SELECT * FROM vf_orders WHERE id=?", o1.id);
t.ok("admin approve → TRANSFER_CONFIRMED with proof_level manual_review (never presented as automatic)", s === 200 && r1.state === "TRANSFER_CONFIRMED" && r1.proof_level === "manual_review", r1);
t.ok("audit trail records admin actor + note", env.qa("SELECT * FROM vf_audit WHERE action='payment.review.approve'").some((a) => /admin:/.test(a.actor) && /تحقق يدوي/.test(a.detail ?? "")));
t.eq("second approve → 409 not_in_review", (await adm("POST", `/v1/admin/review/${o1.id}`, { decision: "approve", note: "ملاحظة صالحة" }))[0], 409);
const o2 = await reviewOrder("RV0000000002"); [s] = await adm("POST", `/v1/admin/review/${o2.id}`, { decision: "reject", note: "الكشف لا يطابق" }); t.ok("admin reject → REJECTED", s === 200 && env.q("SELECT state FROM vf_orders WHERE id=?", o2.id).state === "REJECTED");
t.eq("unknown order 404", (await adm("POST", "/v1/admin/review/pay_nope", { decision: "reject", note: "ملاحظة صالحة" }))[0], 404);

/* رمز CCP ظاهر للتاجر */
{ const o = await newOrder(env, m), pay = await driveBuyer(env, o.token, { method: "ccp" }); const ak = (await (await import("../src/api/auth.js")).createApiKey(env.ctx, m.id, "k")).key;
  const [s2, j2] = await env.call("GET", `/v1/merchant/payments/${o.id}`, null, { headers: { authorization: "Bearer " + ak } }); t.ok("merchant order view shows CCP order code + expires_at", s2 === 200 && /^[A-Z]-\d{3}$/.test(j2.ccp_code ?? j2.order?.ccp_code ?? "") && (j2.expires_at ?? j2.order?.expires_at) > 0, [s2, j2]); }

/* CSRF يُستعاد من /v1/me */
{ const e2 = await makeEnv({ env: { DEPLOYMENT: "integrated" } }), sso = async (sub) => { const { b64u, enc, hmacHex, randHex } = await import("../src/lib/util.js"); const n = e2.ctx.now(), p = b64u(enc.encode(JSON.stringify({ aud: "sabyor-verify", sub, name: "x", jti: "j" + randHex(6), iat: n, exp: n + 100, plan: { id: "p", ops_limit: 0, period_start: n - 10, period_end: n + 86400 } }))); const [, j3, h3] = await e2.call("POST", "/v1/auth/sso", { assertion: p + "." + await hmacHex(e2.ctx.cfg.SSO_SECRET, p) }); return { cookie: (h3["set-cookie"] ?? "").split(";")[0], csrf: j3.csrf }; };
  const u = await sso("a"), [sm, jm] = await e2.call("GET", "/v1/me", null, { cookie: u.cookie }); t.ok("/v1/me returns the same csrf (reload / new tab can resume)", sm === 200 && jm.csrf === u.csrf && !!u.csrf, jm);
  t.eq("POST with csrf from /me succeeds", (await e2.call("POST", "/v1/merchant/accounts", { type: "rip", label: "ر", rip: "00799999001234567890", holder_name: "تاجر" }, { cookie: u.cookie, csrf: jm.csrf }))[0], 201);
  t.eq("POST with wrong csrf refused", (await e2.call("POST", "/v1/merchant/accounts", { type: "rip", label: "ر", rip: "00799999001234567891", holder_name: "تاجر" }, { cookie: u.cookie, csrf: "0".repeat(40) }))[0], 403);
  const u2 = await sso("b"); t.ok("csrf differs per session; session A csrf useless with session B cookie", u2.csrf !== u.csrf && (await e2.call("POST", "/v1/merchant/accounts", { type: "rip", label: "ر", rip: "00799999001234567892", holder_name: "تاجر" }, { cookie: u2.cookie, csrf: u.csrf }))[0] === 403);
  t.eq("/v1/me without session 401", (await e2.call("GET", "/v1/me"))[0], 401); }
t.done();
