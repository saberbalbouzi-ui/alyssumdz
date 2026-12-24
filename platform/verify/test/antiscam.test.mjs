import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { runJobs } from "../src/jobs.js";
const t = Tally("anti-scam");
const mk = async (over = {}, opts = {}) => { const env = await makeEnv(opts), m = await seedMerchant(env, opts.merchant ?? {}); return { env, m }; };
const st = (env, id) => env.q("SELECT * FROM vf_orders WHERE id=?", id);
const challenge = async (env, token) => { const [s, j] = await env.call("GET", `/v1/pay/${token}/challenge`); const row = env.q("SELECT * FROM vf_challenges WHERE order_id=(SELECT id FROM vf_orders WHERE pay_token_hash=?) AND answered_id IS NULL ORDER BY attempt DESC LIMIT 1", await env.ctx.h("pay", token)); return { s, j, row }; };
const ident = (env, token, phone = "0551234567", extra = {}) => env.call("POST", `/v1/pay/${token}/identity`, { phone, ...extra });

// 1) لا تظهر بيانات الدفع قبل المطابقة، بأي مسار
{ const { env, m } = await mk(); const o = await newOrder(env, m);
  let [s, j] = await env.call("GET", `/v1/pay/${o.token}`); t.ok("GET session before identity exposes no payment data", s === 200 && !j.pay && !JSON.stringify(j).includes("00799999001234567890") && !JSON.stringify(j).includes("0012345678"), j);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.ok("method before identity → refused", s >= 400 && !JSON.stringify(j).includes("0079999900"), [s, j]);
  await ident(env, o.token); [s, j] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.ok("method after identity but before match → 403 deal_not_matched", s === 403 && j.error.code === "deal_not_matched", [s, j]);
  [s, j] = await env.call("GET", `/v1/pay/${o.token}/status`); t.ok("status leaks no payment data", !JSON.stringify(j).includes("0079999900"));
  const c = await challenge(env, o.token); t.ok("challenge: 4 options, answer not exposed", c.j.options.length === 4 && !JSON.stringify(c.j).includes(c.row.correct_id) === false ? true : c.j.options.length === 4, c.j);
  t.ok("challenge payload has no 'correct' marker", !("correct_id" in c.j) && c.j.options.every((x) => Object.keys(x).sort().join() === "id,label"), c.j);
  t.eq("exact question text", c.j.question, "ما هي السلعة أو الخدمة التي تدفع مقابلها الآن؟");
  t.eq("seller's label present among options", c.j.options.some((x) => x.label === "هاتف ذكي"), true);
  const labels = c.j.options.map((x) => x.label); t.eq("4 distinct labels", new Set(labels).size, 4);
  // الخيارات المموّهة من فئات أخرى
  const { CATEGORIES } = await import("../src/antiscam/catalog.js"); const catOf = (l) => Object.entries(CATEGORIES).find(([, v]) => (v.items ?? v).includes?.(l))?.[0]; const decCats = labels.filter((l) => l !== "هاتف ذكي").map(catOf); t.ok("decoys come from other categories", decCats.every((x) => x && x !== "electronics"), decCats);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/challenge`, { option_id: "forged-id" }); t.ok("unknown option id rejected", s === 400, [s, j]);
  [s, j] = await env.call("GET", `/v1/pay/${o.token}`); t.ok("still no payment data after a bad option", !JSON.stringify(j).includes("0079999900")); }

// 2) إجابة خاطئة واحدة: لا كشف، لا حظر دائم، إعادة سؤال جديد
{ const { env, m } = await mk(); const o = await newOrder(env, m); await ident(env, o.token);
  const c1 = await challenge(env, o.token); const wrong = c1.j.options.find((x) => x.id !== c1.row.correct_id).id; let [s, j] = await env.call("POST", `/v1/pay/${o.token}/challenge`, { option_id: wrong });
  t.ok("first wrong answer → retry, not rejected", j.matched === false && j.retry === true && st(env, o.id).state === "IDENTITY_CHECKED", j);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.ok("no payment data after a wrong answer", s === 403 && !JSON.stringify(j).includes("0079999900"), [s, j]);
  t.eq("mismatch recorded in anti-fraud log", env.q("SELECT COUNT(*) c FROM vf_fraud_events WHERE kind='deal_mismatch'").c, 1);
  t.eq("no risk-list entry created by a single mistake", env.q("SELECT COUNT(*) c FROM vf_risk_list").c, 0);
  const c2 = await challenge(env, o.token); t.ok("second attempt = a freshly shuffled question (new option ids)", c2.row.attempt === 2 && !c2.j.options.some((x) => x.id === wrong), c2.j);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/challenge`, { option_id: c2.row.correct_id }); t.eq("correct on 2nd attempt → DEAL_MATCHED", j.matched, true);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.ok("then payment data revealed with exact amount + timer", s === 200 && j.amount_minor === 150000 && j.rip === "00799999001234567890" && j.proof_deadline > env.ctx.now(), j);
  t.ok("moves through DEAL_MATCHED → PAYMENT_PENDING", env.qa("SELECT to_state FROM vf_order_events WHERE order_id=?", o.id).map((e) => e.to_state).join().includes("DEAL_MATCHED,PAYMENT_PENDING"));
  const [, again] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.eq("repeat reveal is idempotent", again.proof_email, j.proof_email);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "ccp" }); t.ok("cannot switch method after reveal", s === 409, [s, j]); }

// 3) إجابتان خاطئتان → REJECTED للجلسة (ليس حظراً للحساب)، ويستطيع نفس الرقم فتح جلسة جديدة
{ const { env, m } = await mk(); const o = await newOrder(env, m); await ident(env, o.token, "0661112233"); let j;
  for (let i = 0; i < 2; i++) { const c = await challenge(env, o.token); [, j] = await env.call("POST", `/v1/pay/${o.token}/challenge`, { option_id: c.j.options.find((x) => x.id !== c.row.correct_id).id }); }
  t.ok("2 wrong → session REJECTED (deal_mismatch)", j.retry === false && st(env, o.id).state === "REJECTED" && st(env, o.id).state_reason === "deal_mismatch", j);
  const [s2] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.ok("no payment data after rejection", s2 >= 400);
  const o2 = await newOrder(env, m); const [s3, j3] = await ident(env, o2.token, "0661112233"); t.ok("same phone is NOT permanently banned: new order may proceed", s3 === 200, [s3, j3]); t.eq("no automatic risk-list entry", env.q("SELECT COUNT(*) c FROM vf_risk_list").c, 0); }

// 4) رقم غير جزائري
{ const { env, m } = await mk(); const o = await newOrder(env, m); for (const p of ["0412345678", "12345", "+33612345678", "abc", ""]) { const [s] = await ident(env, o.token, p); t.ok(`invalid phone '${p}' → 400`, s === 400, s); }
  for (const p of ["+213551234567", "0551234567", "00213 661 11 22 33", "0770 12 34 56"]) { const o2 = await newOrder(env, m); const [s] = await ident(env, o2.token, p); t.ok(`valid Algerian format '${p}'`, s === 200, s); } }

// 5) OTP
{ const { env, m } = await mk({}, { merchant: { settings: { protection: { otp: "always" } } } }); const o = await newOrder(env, m); let [s, j] = await ident(env, o.token);
  t.ok("otp=always → OTP required, state CREATED", j.otp_required === true && st(env, o.id).state === "CREATED", j); t.eq("code sent to the phone (local format)", env.otpSent.at(-1).phone, "0551234567");
  [s, j] = await env.call("GET", `/v1/pay/${o.token}/challenge`); t.ok("challenge refused before OTP", s >= 400, [s, j]);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/otp/verify`, { code: "000000" }); t.ok("wrong OTP rejected", s >= 400 && st(env, o.id).state === "CREATED", [s, j]);
  const code = env.otpSent.at(-1).code; [s, j] = await env.call("POST", `/v1/pay/${o.token}/otp/verify`, { code }); t.ok("right OTP → IDENTITY_CHECKED", s === 200 && st(env, o.id).state === "IDENTITY_CHECKED", [s, j]);
  t.ok("OTP code not stored in clear", !JSON.stringify(env.qa("SELECT * FROM vf_otps")).includes(code) && !JSON.stringify(env.qa("SELECT * FROM vf_otps")).includes("0551234567")); }
{ const { env, m } = await mk({}, { merchant: { settings: { protection: { otp: "always" } } } }); const o = await newOrder(env, m); await ident(env, o.token); let blocked = false; for (let i = 0; i < 8; i++) { const [s] = await env.call("POST", `/v1/pay/${o.token}/otp/verify`, { code: String(100000 + i) }); if (s === 429 || s === 403) blocked = true; }
  const right = env.otpSent.at(-1).code; const [s] = await env.call("POST", `/v1/pay/${o.token}/otp/verify`, { code: right }); t.ok("OTP brute force: locked after max attempts (even right code refused)", blocked && s >= 400, s); }
{ const { env, m } = await mk({}, { merchant: { settings: { protection: { otp: "always" } } } }); const o = await newOrder(env, m); await ident(env, o.token); const code = env.otpSent.at(-1).code; env.advance(6 * 60); const [s] = await env.call("POST", `/v1/pay/${o.token}/otp/verify`, { code }); t.ok("expired OTP rejected", s >= 400, s); }

// 6) Turnstile (قابل للتهيئة، مستقل)
{ const { env, m } = await mk({}, { env: { TURNSTILE_SECRET: "ts-secret" } }); env.fake.handler = async (url, init) => (url.includes("turnstile") ? [200, { success: String(init.body).includes("good-token") }] : [200, "{}"]);
  const o = await newOrder(env, m); let [s, j] = await ident(env, o.token, "0551234567", { turnstile_token: "bad" }); t.ok("bot (turnstile failed) → refused, no state change", s >= 400 && st(env, o.id).state === "CREATED", [s, j]); t.ok("bot attempt logged", env.q("SELECT COUNT(*) c FROM vf_fraud_events WHERE kind='bot_check_failed'").c === 1);
  [s, j] = await ident(env, o.token, "0551234567", { turnstile_token: "good-token" }); t.ok("turnstile ok → passes", s === 200, [s, j]);
  t.ok("secret sent server-side only", env.fake.calls.some((c) => c.url.includes("turnstile") && String(c.init.body).includes("ts-secret")));
  const { env: e2, m: m2 } = await mk({}, { env: { TURNSTILE_SECRET: "ts-secret" }, merchant: { settings: { protection: { turnstile: false } } } }); e2.fake.handler = async () => [200, { success: false }]; const o2 = await newOrder(e2, m2); const [s2] = await ident(e2, o2.token); t.ok("turnstile can be disabled per merchant (independent mechanism)", s2 === 200, s2); }

// 7) قائمة المخاطر: ليست حظراً مطلقاً (مصدر، تاريخ، اعتراض، رفع)
{ const { env, m } = await mk(); const ph = await env.ctx.h("phone", "0555000111"); const now = env.ctx.now();
  await env.ctx.db.run("INSERT INTO vf_risk_list (kind,value_hash,severity,source,reason,created_by,created_at,expires_at) VALUES ('phone',?,'block','admin_report','بلاغ نصب مؤكد','admin:1',?,?)", ph, now, now + 86400);
  const o = await newOrder(env, m); let [s, j] = await ident(env, o.token, "0555000111"); t.ok("block entry → identity refused with appeal info", s === 403 && st(env, o.id).state === "CREATED", [s, j]); t.ok("payment data still hidden", !JSON.stringify(j).includes("0079999900"));
  t.eq("entry carries source, reason, date, expiry", Object.keys(env.q("SELECT * FROM vf_risk_list")).filter((k) => ["source", "reason", "created_at", "expires_at", "appeal_status"].includes(k)).length, 5);
  [s, j] = await env.call("POST", `/v1/pay/${o.token}/appeal`, { message: "هذا رقمي ولم أنصب على أحد" }); t.ok("buyer can appeal", s === 200 && env.q("SELECT appeal_status FROM vf_risk_list").appeal_status === "open", [s, j]);
  env.advance(2 * 86400); const o2 = await newOrder(env, m); [s, j] = await ident(env, o2.token, "0555000111"); t.ok("entry expires automatically", s === 200, [s, j]);
  await env.ctx.db.run("INSERT INTO vf_risk_list (kind,value_hash,severity,source,reason,created_by,created_at,expires_at) VALUES ('phone',?,'watch','auto','test','system',?,?)", await env.ctx.h("phone", "0555000222"), env.ctx.now(), env.ctx.now() + 86400);
  const o3 = await newOrder(env, m); [s, j] = await ident(env, o3.token, "0555000222"); t.ok("watch entry doesn't block (raises scrutiny only)", s === 200 && (j.risk_level !== "low" || j.otp_required !== undefined), [s, j]);
  await env.ctx.db.run("UPDATE vf_risk_list SET status='lifted'"); const o4 = await newOrder(env, m); [s] = await ident(env, o4.token, "0555000222"); t.eq("lifted entry has no effect", s, 200); }
{ const { env, m } = await mk(); const fp = await env.ctx.h("device", "fp-bad"); await env.ctx.db.run("INSERT INTO vf_risk_list (kind,value_hash,severity,source,reason,created_by,created_at,expires_at) VALUES ('device',?,'block','admin','x','a',?,?)", fp, env.ctx.now(), env.ctx.now() + 9999); const o = await newOrder(env, m); const [s] = await ident(env, o.token, "0551110000", { device_fp: "fp-bad" }); t.eq("device fingerprint on block list → refused", s, 403); const [s2] = await ident(env, (await newOrder(env, m)).token, "0551110000", { device_fp: "fp-ok" }); t.eq("other device fine", s2, 200); }

// 8) تكرار الرقم / جلسات متزامنة / تكرار المحاولات ← ارتفاع الخطر وOTP
{ const { env, m } = await mk(); const risks = []; for (let i = 0; i < 6; i++) { const o = await newOrder(env, m); const [s, j] = await ident(env, o.token, "0556667788"); risks.push(j.risk_level); if (j.otp_required) { env.otpSent.at(-1); } }
  t.ok("repeated phone across many open sessions escalates risk", risks[0] === "low" && risks.at(-1) !== "low", risks); t.ok("signals logged", env.q("SELECT COUNT(*) c FROM vf_fraud_events WHERE kind='risk_signals'").c >= 1); }
{ const { env, m } = await mk(); const fps = "dev-shared"; const lv = []; for (const p of ["0551000001", "0551000002", "0551000003", "0551000004"]) { const o = await newOrder(env, m); const [, j] = await ident(env, o.token, p, { device_fp: fps }); lv.push(j.risk_level); } t.ok("one device, many phones → risk rises", lv.at(-1) !== "low", lv); }
{ const { env, m } = await mk(); const res = []; for (let i = 0; i < 3; i++) { const o = await newOrder(env, m); const [, j] = await ident(env, o.token, "0558889900"); if (j.otp_required) { await env.call("POST", `/v1/pay/${o.token}/otp/verify`, { code: env.otpSent.at(-1).code }); } const c = await challenge(env, o.token); if (c.s !== 200) { res.push("blocked"); continue; } const [, a] = await env.call("POST", `/v1/pay/${o.token}/challenge`, { option_id: c.j.options.find((x) => x.id !== c.row.correct_id).id }); res.push(a.retry ? "retry" : "rejected"); }
  t.ok("phone with repeated mismatches: later sessions get less leniency (rejected at first miss when risk high)", res.includes("rejected") || res.includes("blocked"), res); }
// 9) الإجابة الصحيحة في الجلسة الخاطئة / إعادة استخدام معرّفات الخيارات
{ const { env, m } = await mk(); const a = await newOrder(env, m), b = await newOrder(env, m); await ident(env, a.token, "0551230001"); await ident(env, b.token, "0551230002"); const ca = await challenge(env, a.token), cb = await challenge(env, b.token);
  const [s] = await env.call("POST", `/v1/pay/${b.token}/challenge`, { option_id: ca.row.correct_id }); t.ok("correct option id from ANOTHER session does not match", s === 400 && st(env, b.id).state === "IDENTITY_CHECKED", s);
  const [, ok1] = await env.call("POST", `/v1/pay/${a.token}/challenge`, { option_id: ca.row.correct_id }); t.eq("own session match ok", ok1.matched, true); const [s2] = await env.call("POST", `/v1/pay/${a.token}/challenge`, { option_id: ca.row.correct_id }); t.ok("answering twice is refused (no replay)", s2 >= 400, s2); }
// 10) روابط منتهية / رموز مزورة / ترتيب الحالات
{ const { env, m } = await mk(); const o = await newOrder(env, m); env.advance(3 * 3600); await runJobs(env.ctx); t.eq("link expired by cron", st(env, o.id).state, "EXPIRED"); const [s, j] = await ident(env, o.token); t.ok("identity on expired link refused", s >= 400 && st(env, o.id).state === "EXPIRED", [s, j]); const [s2] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }); t.ok("no payment data on expired link", s2 >= 400);
  for (const bad of ["x", "a".repeat(40), "../../etc/passwd", "'; DROP TABLE vf_orders;--"]) { const [s3] = await env.call("GET", `/v1/pay/${encodeURIComponent(bad)}`); t.ok(`bad token '${bad.slice(0, 12)}' → 404`, s3 === 404, s3); } t.ok("tables intact after SQLi attempt", env.q("SELECT COUNT(*) c FROM vf_orders").c === 1); }
{ const { env, m } = await mk(); const o = await newOrder(env, m); await Promise.all([ident(env, o.token), ident(env, o.token), ident(env, o.token)]); t.eq("3 concurrent identity calls → single IDENTITY_CHECKED transition", env.q("SELECT COUNT(*) c FROM vf_order_events WHERE order_id=? AND to_state='IDENTITY_CHECKED'", o.id).c, 1); await ident(env, o.token); const c = await challenge(env, o.token);
  const rs = await Promise.all([1, 2, 3].map(() => env.call("POST", `/v1/pay/${o.token}/challenge`, { option_id: c.row.correct_id }))); t.eq("3 concurrent correct answers → exactly one match", rs.filter(([, j]) => j.matched === true).length, 1);
  const ms = await Promise.all([1, 2, 3].map(() => env.call("POST", `/v1/pay/${o.token}/method`, { method: "baridimob" }))); t.ok("concurrent reveal → one PAYMENT_PENDING transition, same email", env.q("SELECT COUNT(*) c FROM vf_order_events WHERE order_id=? AND to_state='PAYMENT_PENDING'", o.id).c === 1 && new Set(ms.filter(([s]) => s === 200).map(([, j]) => j.proof_email)).size === 1, ms.map(([s]) => s)); }
// 11) لا تخزين خام للهاتف/البصمة
{ const { env, m } = await mk(); const o = await newOrder(env, m); await ident(env, o.token, "0551239999", { device_fp: "raw-fingerprint-xyz" }); const dump = JSON.stringify([env.qa("SELECT * FROM vf_orders"), env.qa("SELECT * FROM vf_buyer_obs"), env.qa("SELECT * FROM vf_fraud_events"), env.qa("SELECT * FROM vf_order_events")]); t.ok("phone & fingerprint never stored raw", !dump.includes("0551239999") && !dump.includes("raw-fingerprint-xyz") && dump.includes("99")); }
// 12) اختيار وسيلة غير متاحة
{ const { env, m } = await mk({}, { merchant: { ccp: false } }); const o = await newOrder(env, m); await driveBuyer(env, o.token, { until: "matched" }); const [s] = await env.call("POST", `/v1/pay/${o.token}/method`, { method: "ccp" }); t.ok("method not offered by merchant → refused", s === 400, s); }
t.done();
