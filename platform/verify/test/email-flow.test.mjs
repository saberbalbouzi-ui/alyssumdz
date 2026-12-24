import { Tally, makeEnv, makeDkimKey, seedMerchant, newOrder, driveBuyer, trustedMail, mailAddr, buildSigned, mailHeaders, baridiBody, plainMail, T0 } from "./_harness.mjs";
import { ingestEmail } from "../src/engine/email.js";
import { runJobs } from "../src/jobs.js";
const t = Tally("baridimob-flow");
const key = await makeDkimKey("baridimob.test");

async function setup(over = {}, opts = {}) {
  const env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] }, ...opts }), m = await seedMerchant(env, opts.merchant ?? {});
  const o = await newOrder(env, m, over), pay = await driveBuyer(env, o.token); if (!pay.pay) throw new Error("setup: " + JSON.stringify(pay));
  const order = env.q("SELECT * FROM vf_orders WHERE id=?", o.id);
  return { env, m, o, to: mailAddr(env, order), st: () => env.q("SELECT * FROM vf_orders WHERE id=?", o.id), pay: pay.pay };
}
const send = (S, raw, to = S.to) => ingestEmail(S.env.ctx, { to, raw });
const mail = (S, o = {}) => trustedMail(S.env, key, { to: S.to, ...o });

// 1) رسالة صحيحة → TRANSFER_CONFIRMED
{ const S = await setup(); t.ok("proof email shown to buyer", S.pay.proof_email === S.to && S.pay.amount_minor === 150000 && S.pay.rip, S.pay);
  const r = await send(S, await mail(S)); t.eq("valid → confirmed", r.status, "confirmed");
  const o = S.st(); t.ok("state TRANSFER_CONFIRMED, level transfer_email", o.state === "TRANSFER_CONFIRMED" && o.proof_level === "transfer_email", o);
  t.eq("txid consumed once", S.env.q("SELECT COUNT(*) c FROM vf_txids").c, 1);
  const ev = S.env.qa("SELECT to_state FROM vf_order_events WHERE order_id=? ORDER BY id", S.o.id).map((e) => e.to_state); t.ok("full audited path", ["PAYMENT_PENDING", "PROOF_RECEIVED", "VERIFYING", "TRANSFER_CONFIRMED"].every((s) => ev.includes(s)), ev);
  const [, st] = await S.env.call("GET", `/v1/pay/${S.o.token}/status`); t.ok("buyer status shows confirmed, assurance transfer_verified", st.state === "TRANSFER_CONFIRMED" && st.assurance === "transfer_verified", st); }

// 2) مصدر غير موثوق (نطاق غير مُعدّ) → مراجعة، وليس تأكيداً
{ const S = await setup({}, { }); await S.env.setTrusted([]); const r = await send(S, await mail(S)); t.ok("no trusted domains → never auto-confirm; no human queue by default: soft_fail, order back to PAYMENT_PENDING (buyer re-sends directly)", r.status === "soft_fail" && r.technical === "source_unverified" && S.st().state === "PAYMENT_PENDING" && S.st().state_reason === "source_unverified", r);
  const S2 = await setup({}, { }); await S2.env.setTrusted([]); await S2.env.ctx.db.run("UPDATE vf_merchants SET settings=?", JSON.stringify({ protection: { review_unverified: true } })); const r2 = await send(S2, await mail(S2)); t.ok("merchant opt-in review_unverified → REVIEW_REQUIRED", r2.status === "review" && S2.st().state === "REVIEW_REQUIRED", r2); }
{ const S = await setup(); const evil = await makeDkimKey("evil.example"); S.env.dnsMap[evil.dnsName] = [evil.txt];
  const r = await send(S, await buildSigned({ headers: mailHeaders({ from: "BaridiMob <noreply@evil.example>", to: S.to, date: new Date(S.env.clock.t).toUTCString() }), body: baridiBody({ dateText: "20/12/2026 10:59:00" }), key: evil })); t.ok("validly signed by an untrusted domain → not confirmed, retriable (soft_fail)", r.status === "soft_fail" && S.st().state === "PAYMENT_PENDING", r); }
// 3) توقيع غير صالح / انتحال
{ const S = await setup(); const raw = await mail(S, { tamperBody: baridiBody({ amountText: "1 500,00 DA", txid: "FORGED1" }) }); const r = await send(S, raw); t.ok("body altered after signing → not confirmed", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r);
  t.ok("forged-claim logged as fraud signal", S.env.q("SELECT COUNT(*) c FROM vf_fraud_events").c >= 1); }
{ const S = await setup(); const r = await send(S, plainMail({ headers: mailHeaders({ to: S.to, date: new Date(S.env.clock.t).toUTCString() }), body: baridiBody({}) })); t.ok("unsigned mail claiming BaridiMob From → not confirmed", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r); }
// 4) المبلغ
for (const [txt, name] of [["1 000,00 DA", "less"], ["2 000,00 DA", "greater"]]) { const S = await setup(); const r = await send(S, await mail(S, { amountText: txt })); t.ok(`amount ${name} → not confirmed`, r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r); t.eq(`amount ${name}: no txid consumed`, S.env.q("SELECT COUNT(*) c FROM vf_txids").c, 0); }
{ const S = await setup(); const r = await send(S, await mail(S, { amountText: "1500 DZD" })); t.eq("exact amount, other format → confirmed", r.status, "confirmed"); }
// 5) مستفيد/عملة
{ const S = await setup(); const r = await send(S, await mail(S, { rip: "00799999001234567891" })); t.ok("wrong beneficiary → not confirmed", r.status !== "confirmed", r); }
{ const S = await setup(); const r = await send(S, await mail(S, { amountText: "1 500,00 EUR" })); t.ok("wrong currency → not confirmed", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r); }
{ const S = await setup(); const r = await send(S, await mail(S, { rip: "007999990012**567890" })); t.eq("masked beneficiary with enough digits → confirmed", r.status, "confirmed"); }
// 6) معرف مكرر
{ const S = await setup(); const a = await send(S, await mail(S, { txid: "DUPTX001" })); t.eq("first use", a.status, "confirmed");
  const m2 = await newOrder(S.env, S.m, {}); await driveBuyer(S.env, m2.token); const o2 = S.env.q("SELECT * FROM vf_orders WHERE id=?", m2.id), to2 = mailAddr(S.env, o2);
  const b = await ingestEmail(S.env.ctx, { to: to2, raw: await trustedMail(S.env, key, { to: to2, txid: "DUPTX001" }) }); t.ok("same txid on a second order → rejected", b.status !== "confirmed" && S.env.q("SELECT state FROM vf_orders WHERE id=?", m2.id).state !== "TRANSFER_CONFIRMED", b);
  t.ok("reuse attempt recorded", S.env.q("SELECT COUNT(*) c FROM vf_reuse_attempts").c >= 1); t.eq("txid unique row count", S.env.q("SELECT COUNT(*) c FROM vf_txids").c, 1); }
// 7) رسالة موجهة لطلب آخر (عنوان آخر) + بدون طلب
{ const S = await setup(); const o2 = await newOrder(S.env, S.m, {}); await driveBuyer(S.env, o2.token); const to2 = mailAddr(S.env, S.env.q("SELECT * FROM vf_orders WHERE id=?", o2.id));
  await ingestEmail(S.env.ctx, { to: to2, raw: await trustedMail(S.env, key, { to: to2, txid: "CROSS01" }) }); t.eq("order 2 confirmed on its own address", S.env.q("SELECT state FROM vf_orders WHERE id=?", o2.id).state, "TRANSFER_CONFIRMED"); t.eq("order 1 untouched", S.st().state, "PAYMENT_PENDING"); }
{ const S = await setup(); const r = await ingestEmail(S.env.ctx, { to: `pay-zzzzzzzzzz@${S.env.ctx.cfg.MAIL_DOMAIN}`, raw: await mail(S) }); t.ok("no valid order → ignored + orphan logged", r.status === "ignored" && S.env.q("SELECT COUNT(*) c FROM vf_mail_orphans").c === 1, r);
  t.eq("wrong domain ignored", (await ingestEmail(S.env.ctx, { to: "pay-abcdefghij@other.test", raw: await mail(S) })).status, "ignored"); t.eq("non-pay recipient ignored", (await ingestEmail(S.env.ctx, { to: "x@" + S.env.ctx.cfg.MAIL_DOMAIN, raw: await mail(S) })).status, "ignored"); }
// 8) رسالتان متطابقتان / إعادة تسليم
{ const S = await setup(); const raw = await mail(S, { txid: "TWICE01" }); const a = await send(S, raw), b = await send(S, raw); t.eq("first confirmed", a.status, "confirmed"); t.eq("byte-identical redelivery → duplicate (no second processing)", b.status, "duplicate"); t.eq("one proof row", S.env.q("SELECT COUNT(*) c FROM vf_proofs").c, 1); }
{ const S = await setup(); await send(S, await mail(S, { txid: "TWICE02" })); const r = await send(S, await mail(S, { txid: "TWICE02", sentAt: S.env.clock.t + 1000 })); t.ok("same txid, different bytes, order already confirmed → ignored", r.status === "ignored" && S.env.q("SELECT COUNT(*) c FROM vf_txids").c === 1, r); }
// 9) التوقيت
{ const S = await setup(); S.env.advance(16 * 60); const r = await send(S, await mail(S, { sentAt: S.env.clock.t })); t.ok("sent AFTER deadline, arrived after → late, not confirmed", ["late", "ignored"].includes(r.status) && S.st().state !== "TRANSFER_CONFIRMED", r); }
{ const S = await setup(); const sent = S.env.clock.t + 5 * 60_000; const raw = await mail(S, { sentAt: sent, dateText: null }); S.env.advance(18 * 60); await S.env.ctx.db.run("UPDATE vf_orders SET state=state WHERE id=?", S.o.id); const { expireDue } = await import("../src/core/orders.js"); await expireDue(S.env.ctx);
  t.eq("session expired w/o proof", S.st().state, "EXPIRED"); const r = await ingestEmail(S.env.ctx, { to: S.to, raw, receivedAtMs: S.env.clock.t }); t.eq("proof sent before deadline, arrived within grace → confirmed", r.status, "confirmed"); t.eq("order TRANSFER_CONFIRMED", S.st().state, "TRANSFER_CONFIRMED"); }
{ const S = await setup(); const sent = S.env.clock.t + 5 * 60_000; const raw = await mail(S, { sentAt: sent }); S.env.advance(120 * 60); const { expireDue } = await import("../src/core/orders.js"); await expireDue(S.env.ctx); const r = await ingestEmail(S.env.ctx, { to: S.to, raw, receivedAtMs: S.env.clock.t }); t.ok("arrival far beyond grace → not confirmed", r.status !== "confirmed" && S.st().state === "EXPIRED", r); }
{ const S = await setup(); const old = await mail(S, { sentAt: S.env.clock.t - 3 * 3600_000 }); const r = await send(S, old); t.ok("transfer older than allowed window → not confirmed", r.status !== "confirmed", r); }
// 10) تنسيقات
for (const [fmt, extra] of [["html", {}], ["ar", { amountText: "١٬٥٠٠٫٠٠ دج" }]]) { const S = await setup(); const r = await send(S, await mail(S, { format: fmt, ...extra })); t.eq(`format ${fmt} → confirmed`, r.status, "confirmed"); }
// 11) فشل المحلل
{ const S = await setup(); const r = await send(S, await buildSigned({ headers: mailHeaders({ to: S.to, date: new Date(S.env.clock.t).toUTCString() }), body: "مرحباً، تم التحويل بنجاح. شكراً.", key })); t.ok("parser failure on trusted mail → review (technical state), not confirmed/rejected", r.status === "review" && S.st().state === "REVIEW_REQUIRED", r); t.ok("reason recorded", S.env.q("SELECT reasons FROM vf_proofs ORDER BY id DESC").reasons.includes("parse_failed")); }
{ const S = await setup(); t.eq("garbage bytes don't throw", (await send(S, new Uint8Array([0, 1, 2, 255, 254]))).status !== undefined, true); }
// 12) محاولات ثم حدّ
{ const S = await setup(); for (let i = 0; i < 3; i++) await send(S, await mail(S, { amountText: "1 000,00 DA", txid: "LOW" + i })); const r = await send(S, await mail(S, { txid: "OKAFTER" })); t.ok("attempts cap reached → good proof ignored", r.status === "ignored" && S.st().state !== "TRANSFER_CONFIRMED", r); }
// 13) تزامن: تأكيد واحد فقط (مرتان بنفس الرسالة بحروف مختلفة، وطلبان بنفس txid)
{ const S = await setup(); const raws = await Promise.all([0, 1, 2, 3].map((i) => mail(S, { txid: "RACE0001", sentAt: S.env.clock.t + i * 1000 }))); const rs = await Promise.allSettled(raws.map((r) => send(S, r)));
  const confirmed = rs.filter((x) => x.status === "fulfilled" && x.value.status === "confirmed").length; t.eq("4 concurrent emails for one order → exactly 1 confirmed", confirmed, 1); t.eq("one txid row", S.env.q("SELECT COUNT(*) c FROM vf_txids").c, 1); t.eq("one TRANSFER_CONFIRMED event", S.env.q("SELECT COUNT(*) c FROM vf_order_events WHERE to_state='TRANSFER_CONFIRMED'").c, 1); }
{ const env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] } }), m = await seedMerchant(env), sets = []; for (let i = 0; i < 2; i++) { const o = await newOrder(env, m, {}); await driveBuyer(env, o.token); sets.push({ o, to: mailAddr(env, env.q("SELECT * FROM vf_orders WHERE id=?", o.id)) }); }
  const rs = await Promise.allSettled(sets.map(async (s) => ingestEmail(env.ctx, { to: s.to, raw: await trustedMail(env, key, { to: s.to, txid: "SAMETX99" }) }))); const ok = rs.filter((x) => x.status === "fulfilled" && x.value.status === "confirmed").length;
  t.eq("2 orders racing with the same txid → exactly 1 confirmed", ok, 1); t.eq("txid row count 1", env.q("SELECT COUNT(*) c FROM vf_txids").c, 1); t.eq("exactly one order TRANSFER_CONFIRMED", env.q("SELECT COUNT(*) c FROM vf_orders WHERE state='TRANSFER_CONFIRMED'").c, 1); }
// 14) لا تعتمد على SMS
{ const S = await setup(); await send(S, await mail(S)); t.ok("confirmed without any device/SMS; no settlement", S.st().state === "TRANSFER_CONFIRMED" && S.env.q("SELECT COUNT(*) c FROM vf_sms_events").c === 0); await runJobs(S.env.ctx); t.eq("cron does not downgrade or cancel it", S.st().state, "TRANSFER_CONFIRMED"); }
// 15) التدقيق غير قابل للتعديل
{ const S = await setup(); await send(S, await mail(S)); S.env.raw.exec("INSERT INTO vf_audit (at,actor,action) VALUES (strftime('%s','now'),'system','probe')"); let blocked = 0; for (const sql of ["UPDATE vf_order_events SET reason='x'", "DELETE FROM vf_order_events", "UPDATE vf_audit SET action='x'", "DELETE FROM vf_audit"]) { try { S.env.raw.exec(sql); } catch { blocked++; } } t.eq("order events + audit are immutable (4/4 mutations blocked)", blocked, 4); }
// 16) طلب ينتهي بدون إثبات
{ const S = await setup(); S.env.advance(16 * 60); await runJobs(S.env.ctx); t.eq("no proof → EXPIRED by cron", S.st().state, "EXPIRED"); }
// 17) تأجيل: طلب تحقق قيد المعالجة لا يلغى بالانتهاء
{ const S = await setup(); S.env.raw.exec(`UPDATE vf_orders SET state='VERIFYING', seq=seq+1 WHERE id='${S.o.id}'`); S.env.advance(60 * 60); await runJobs(S.env.ctx); t.eq("order in VERIFYING is never expired by clock", S.st().state, "VERIFYING"); }
t.done();
