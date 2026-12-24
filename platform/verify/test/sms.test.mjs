import { Tally, makeEnv, makeDkimKey, seedMerchant, newOrder, driveBuyer, trustedMail, mailAddr } from "./_harness.mjs";
import { ingestEmail } from "../src/engine/email.js";
import { resolveSms, reconcileSms } from "../src/settle/eccp.js";
import { hmacHex, sha256Hex, enc, randHex } from "../src/lib/util.js";
import { runJobs } from "../src/jobs.js";
const t = Tally("eccp-sms"), key = await makeDkimKey("baridimob.test");
const st = (env, id) => env.q("SELECT * FROM vf_orders WHERE id=?", id);

async function world(over = {}) {
  const env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] } }), m = await seedMerchant(env); if (over.sms !== false) env.raw.exec(`UPDATE vf_merchants SET sms_layer=1 WHERE id=${m.id}`);
  return { env, m };
}
async function pair(env, m) { const code = "ABCD2345"; await env.ctx.db.run("INSERT INTO vf_pairing_codes (code_hash,merchant_id,expires_at) VALUES (?,?,?)", await env.ctx.h("pair", code), m.id, env.ctx.now() + 600); const [s, j] = await env.call("POST", "/v1/device/pair", { code, name: "Redmi" }); return { s, j, code }; }
async function dcall(env, dev, method, path, body = {}, { ts = env.ctx.now(), nonce = randHex(16), secret = dev.secret, sigOverride = null } = {}) {
  const raw = typeof body === "string" ? body : JSON.stringify(body), sig = sigOverride ?? await hmacHex(secret, `${ts}.${nonce}.${await sha256Hex(enc.encode(raw))}`);
  return env.call(method, path, null, { rawBody: enc.encode(raw), headers: { "content-type": "application/json", "x-device-id": dev.device_id, "x-timestamp": String(ts), "x-nonce": nonce, "x-signature": sig } });
}
const confirmed = async (env, m, over = {}) => { const o = await newOrder(env, m, over); await driveBuyer(env, o.token); const to = mailAddr(env, st(env, o.id)); const r = await ingestEmail(env.ctx, { to, raw: await trustedMail(env, key, { to, txid: "TX" + randHex(5).toUpperCase(), amountText: ((st(env, o.id).amount_minor / 100).toFixed(2).replace(".", ",")) + " DA" }) }); if (r.status !== "confirmed") throw new Error("not confirmed " + JSON.stringify(r)); return o; };
const ev = (env, amount, offsetMs = 0, eid = "e-" + randHex(6)) => ({ eid, kind: "eccp_credit", amount_minor: amount, sms_at: env.clock.t + offsetMs });

// 1) الربط
{ const { env, m } = await world(); const p = await pair(env, m); t.ok("pairing code → device id + secret", p.s === 201 && /^dev_[0-9a-f]{20}$/.test(p.j.device_id) && p.j.secret.length >= 32, p.j);
  const again = await env.call("POST", "/v1/device/pair", { code: p.code, name: "x" }); t.ok("pairing code is single-use", again[0] === 403, again[0]);
  t.ok("device secret stored sealed (not in clear)", !JSON.stringify(env.qa("SELECT * FROM vf_devices")).includes(p.j.secret));
  const w = await world({ sms: false }); const q = await pair(w.env, w.m); t.ok("merchant without the optional layer cannot pair", q.s === 403, q.j);
  const exp = await world(); await exp.env.ctx.db.run("INSERT INTO vf_pairing_codes (code_hash,merchant_id,expires_at) VALUES (?,?,?)", await exp.env.ctx.h("pair", "ZZZZ9999"), exp.m.id, exp.env.ctx.now() - 1); t.eq("expired code refused", (await exp.env.call("POST", "/v1/device/pair", { code: "ZZZZ9999" }))[0], 403); }

// 2) إشعار صحيح → SETTLEMENT_VERIFIED
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const o = await confirmed(env, m); t.eq("TRANSFER_CONFIRMED before any SMS", st(env, o.id).state, "TRANSFER_CONFIRMED");
  env.advance(90); const [s, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.ok("valid notice accepted + matched", s === 200 && j.accepted === 1 && j.matched.length === 1, [s, j]);
  const row = st(env, o.id); t.ok("→ SETTLEMENT_VERIFIED", row.state === "SETTLEMENT_VERIFIED" && row.settled_at, row); t.eq("proof level of confirmation unchanged", row.proof_level, "transfer_email");
  t.eq("buyer assurance now settlement_verified", (await env.call("GET", `/v1/pay/${o.token}/status`))[1].assurance, "settlement_verified");
  const evs = env.qa("SELECT to_state FROM vf_order_events WHERE order_id=?", o.id).map((e) => e.to_state); t.ok("both TRANSFER_CONFIRMED and SETTLEMENT_VERIFIED recorded as separate events", evs.includes("TRANSFER_CONFIRMED") && evs.includes("SETTLEMENT_VERIFIED"), evs); }
// 3) مكرر
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; await confirmed(env, m); const e = ev(env, 150000); await dcall(env, dev, "POST", "/v1/device/events", { events: [e] }); const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [e] }); t.ok("same eid again → duplicate, no 2nd settlement", j.duplicates === 1 && j.accepted === 0, j); t.eq("one sms row", env.q("SELECT COUNT(*) c FROM vf_sms_events").c, 1); }
// 4) مبلغ مختلف / لا طلب مطابق
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const o = await confirmed(env, m); const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 140000)] }); t.ok("different amount → unmatched, order untouched", j.matched.length === 0 && st(env, o.id).state === "TRANSFER_CONFIRMED", j); t.eq("event stored as unmatched", env.q("SELECT status FROM vf_sms_events").status, "unmatched"); }
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.eq("no order at all → unmatched, no crash", env.q("SELECT status FROM vf_sms_events").status, "unmatched"); }
// 5) متأخر (خارج النافذة)
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const o = await confirmed(env, m); env.advance(4 * 3600); const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.ok("notice 4h after transfer (outside window) → not matched", j.matched.length === 0 && st(env, o.id).state === "TRANSFER_CONFIRMED", j); }
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const o = await confirmed(env, m); env.advance(60 * 60); const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000, -3000_000)] }); t.eq("late delivery but SMS time inside window → matched", j.matched.length, 1); }
// 6) إشعار قبل البريد (يصل SMS أولاً) ثم يُسوَّى بالـcron
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const o = await newOrder(env, m); await driveBuyer(env, o.token); const to = mailAddr(env, st(env, o.id));
  await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000, 30_000)] }); t.eq("SMS before transfer mail is parked", env.q("SELECT status FROM vf_sms_events").status, "unmatched");
  await ingestEmail(env.ctx, { to, raw: await trustedMail(env, key, { to, txid: "EARLYSMS1", sentAt: env.clock.t + 20_000 }) }); env.advance(60); await runJobs(env.ctx); t.eq("cron reconciles → SETTLEMENT_VERIFIED", st(env, o.id).state, "SETTLEMENT_VERIFIED"); }
// 7) طلبان بالمبلغ نفسه → غامض، لا ربط عشوائي
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const a = await confirmed(env, m), b = await confirmed(env, m); env.advance(60);
  const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.ok("two same-amount candidates → ambiguous, nobody settled", j.matched.length === 0 && st(env, a.id).state === "TRANSFER_CONFIRMED" && st(env, b.id).state === "TRANSFER_CONFIRMED", j);
  const row = env.q("SELECT * FROM vf_sms_events"); t.ok("ambiguous with both candidates recorded", row.status === "ambiguous" && JSON.parse(row.candidates).length === 2, row);
  await runJobs(env.ctx); t.eq("cron never auto-picks one", st(env, a.id).state + "/" + st(env, b.id).state, "TRANSFER_CONFIRMED/TRANSFER_CONFIRMED");
  const bad = await resolveSms(env.ctx, m.id, row.id, a.id.replace(/.$/, "x"), "m"); t.eq("resolve with unknown order refused", bad.ok, false);
  const r = await resolveSms(env.ctx, m.id, row.id, b.id, "merchant:1"); t.ok("merchant resolves explicitly → that order SETTLEMENT_VERIFIED", r.ok && st(env, b.id).state === "SETTLEMENT_VERIFIED" && st(env, a.id).state === "TRANSFER_CONFIRMED", r);
  const other = await world(); const om = other.m; const x = await resolveSms(env.ctx, om.id, row.id, a.id, "z"); t.eq("another merchant cannot resolve it", x.ok, false);
  const [, j2] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000, 1000)] }); t.ok("next same-amount SMS now has exactly one candidate (a) → matched", j2.matched.length === 1 && st(env, a.id).state === "SETTLEMENT_VERIFIED", j2); }
// 8) طلبان بنفس المبلغ لكن زمنهما متباعد → كل إشعار لطلبه
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const a = await confirmed(env, m); env.advance(5 * 3600); const b = await confirmed(env, m); const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.ok("only the order inside the time window is candidate", j.matched.length === 1 && j.matched[0].order_id === b.id && st(env, a.id).state === "TRANSFER_CONFIRMED", j); }
// 9) مبلغ مختلف بين طلبين → تطابق صحيح لكل منهما
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const a = await confirmed(env, m, { amount_dzd: "1500.00" }), b = await confirmed(env, m, { amount_dzd: "2500.00" }); const [, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 250000), ev(env, 150000)] }); t.ok("different amounts matched to their own orders", j.matched.length === 2 && st(env, a.id).state === "SETTLEMENT_VERIFIED" && st(env, b.id).state === "SETTLEMENT_VERIFIED", j); }
// 10) عزل التجار
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const m2 = await seedMerchant(env, { name: "آخر" }); env.raw.exec(`UPDATE vf_merchants SET sms_layer=1 WHERE id=${m2.id}`); const other = await confirmed(env, m2); await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.eq("device of merchant A cannot settle merchant B's order", st(env, other.id).state, "TRANSFER_CONFIRMED"); }
// 11) تحقق الحدث
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const bads = [{ eid: "x", kind: "eccp_credit", amount_minor: 1, sms_at: env.clock.t }, { eid: "good-eid-1", kind: "eccp_credit", amount_minor: -5, sms_at: env.clock.t }, { eid: "good-eid-2", kind: "eccp_credit", amount_minor: 1.5, sms_at: env.clock.t }, { eid: "good-eid-3", kind: "other", amount_minor: 100, sms_at: env.clock.t }, { eid: "good-eid-4", kind: "eccp_credit", amount_minor: 100, sms_at: env.clock.t + 3600_000 }, { eid: "good-eid-5", kind: "eccp_credit", amount_minor: 100, sms_at: env.clock.t - 40 * 86400_000 }, "str", null];
  const [s, j] = await dcall(env, dev, "POST", "/v1/device/events", { events: bads }); t.ok("malformed / future / ancient / wrong-kind events rejected", s === 200 && j.rejected === bads.length && j.accepted === 0, j);
  const [, big] = await dcall(env, dev, "POST", "/v1/device/events", { events: Array.from({ length: 80 }, (_, i) => ev(env, 100 + i)) }); t.ok("batch capped at 50", big.accepted <= 50, big);
  t.ok("no raw SMS text column exists (privacy)", !env.qa("PRAGMA table_info(vf_sms_events)").some((c) => /body|text|content|raw|sender/i.test(c.name)), env.qa("PRAGMA table_info(vf_sms_events)").map((c) => c.name)); }
// 12) توقيع/Replay/انتهاء الطابع
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const body = { events: [] }; const n = randHex(16), ts = env.ctx.now();
  let r = await dcall(env, dev, "POST", "/v1/device/events", body, { ts, nonce: n }); t.eq("signed request ok", r[0], 200); r = await dcall(env, dev, "POST", "/v1/device/events", body, { ts, nonce: n }); t.ok("same nonce replay refused", r[0] === 401 && r[1].error.code === "replayed", r[1]);
  r = await dcall(env, dev, "POST", "/v1/device/events", body, { secret: "wrong-secret" }); t.eq("wrong secret → 401", r[0], 401);
  r = await dcall(env, dev, "POST", "/v1/device/events", body, { ts: env.ctx.now() - 400 }); t.eq("stale timestamp → 401", r[1].error?.code, "stale_timestamp"); r = await dcall(env, dev, "POST", "/v1/device/events", body, { ts: env.ctx.now() + 400 }); t.eq("future timestamp → 401", r[0], 401);
  const raw = JSON.stringify(body), nn = randHex(16), sig = await hmacHex(dev.secret, `${env.ctx.now()}.${nn}.${await sha256Hex(enc.encode(raw))}`); r = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 1500)] }, { nonce: nn, sigOverride: sig }); t.eq("signature over a different body → 401 (tamper)", r[0], 401);
  r = await env.call("POST", "/v1/device/events", { events: [] }); t.eq("no signature at all → 401", r[0], 401);
  r = await dcall(env, { device_id: "dev_" + "0".repeat(20), secret: "x" }, "POST", "/v1/device/events", body); t.eq("unknown device → 401", r[0], 401); }
// 13) إلغاء الربط
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; const o = await confirmed(env, m); let r = await dcall(env, dev, "POST", "/v1/device/unpair", {}); t.eq("unpair ok", r[0], 200); r = await dcall(env, dev, "POST", "/v1/device/events", { events: [ev(env, 150000)] }); t.ok("revoked device refused", r[0] === 403 && r[1].error.code === "device_revoked", r[1]); t.eq("order stays TRANSFER_CONFIRMED (not downgraded)", st(env, o.id).state, "TRANSFER_CONFIRMED"); }
// 14) تعطيل الطبقة / انقطاع التطبيق لا يؤثر على الأساس
{ const { env, m } = await world(); const dev = (await pair(env, m)).j; env.raw.exec(`UPDATE vf_merchants SET sms_layer=0 WHERE id=${m.id}`); const r = await dcall(env, dev, "POST", "/v1/device/events", { events: [] }); t.eq("layer switched off → device refused", r[1].error?.code, "sms_layer_disabled");
  const o = await confirmed(env, m); env.advance(3 * 86400); await runJobs(env.ctx); t.eq("no device ever online: TRANSFER_CONFIRMED stays valid and final", st(env, o.id).state, "TRANSFER_CONFIRMED"); }
{ const { env, m } = await world({ sms: false }); const o = await confirmed(env, m); t.ok("merchant WITHOUT ECCP layer: full flow completes (TRANSFER_CONFIRMED, no devices, no sms rows)", st(env, o.id).state === "TRANSFER_CONFIRMED" && env.q("SELECT COUNT(*) c FROM vf_devices").c === 0 && env.q("SELECT COUNT(*) c FROM vf_sms_events").c === 0); }
// 15) تزامن: نفس الإشعار من جهازين/طلبين
{ const { env, m } = await world(); const d1 = (await pair(env, m)).j; await env.ctx.db.run("INSERT INTO vf_pairing_codes (code_hash,merchant_id,expires_at) VALUES (?,?,?)", await env.ctx.h("pair", "QRST5678"), m.id, env.ctx.now() + 600); const d2 = (await env.call("POST", "/v1/device/pair", { code: "QRST5678" }))[1]; const o = await confirmed(env, m);
  const rs = await Promise.all([dcall(env, d1, "POST", "/v1/device/events", { events: [ev(env, 150000, 0, "same-eid-1")] }), dcall(env, d2, "POST", "/v1/device/events", { events: [ev(env, 150000, 0, "other-eid-22")] })]);
  t.eq("two devices report the same credit concurrently → order settled exactly once", env.q("SELECT COUNT(*) c FROM vf_order_events WHERE order_id=? AND to_state='SETTLEMENT_VERIFIED'", o.id).c, 1); t.eq("order SETTLEMENT_VERIFIED", st(env, o.id).state, "SETTLEMENT_VERIFIED"); }
t.done();
