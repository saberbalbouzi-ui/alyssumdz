import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { runJobs } from "../src/jobs.js";
import { findOrderCode, parseReceipt, holderNameMatch } from "../src/ccp/engine.js";
import { randHex } from "../src/lib/util.js";
const t = Tally("ccp");
const st = (env, id) => env.q("SELECT * FROM vf_orders WHERE id=?", id);

/** JPEG تجريبي صالح البنية (SOF بأبعاد + EXIF اختياري) بحمولة فريدة لكل صورة */
function jpeg({ w = 1200, h = 1600, exif = "", payload = randHex(24) } = {}) {
  const b = [0xff, 0xd8]; if (exif) { const ex = [...new TextEncoder().encode("Exif\0\0" + exif)]; b.push(0xff, 0xe1, (ex.length + 2) >> 8, (ex.length + 2) & 255, ...ex); }
  b.push(0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0); b.push(0xff, 0xda, 0, 4, 1, 0); b.push(...new TextEncoder().encode(payload), 0xff, 0xd9); return new Uint8Array(b);
}
const receiptText = ({ code = "B-741", amount = "1 500,00 DA", ccp = "0012345678", key = "45", date = "20/12/2026 11:05", ref = "N° opération : 7788991122", extra = "" } = {}) => `ALGERIE POSTE\nVersement CCP\nCompte bénéficiaire : ${ccp} Clé ${key}\nMontant : ${amount}\nDate : ${date}\n${ref}\nMotif: ${code}\n${extra}`;
async function setup({ settings = {}, text = null, conf = 0.9, ocrFail = false } = {}) {
  const env = await makeEnv(), m = await seedMerchant(env, { settings }), o = await newOrder(env, m), r = await driveBuyer(env, o.token, { method: "ccp" }); if (!r.pay) throw new Error(JSON.stringify(r));
  const code = r.pay.ccp_code ?? st(env, o.id).ccp_code; env.ocrText = text; env.ocrConf = conf;
  env.ctx.ocr = { read: async () => { if (ocrFail) throw new Error("ocr down"); return { text: env.ocrText ?? receiptText({ code }), confidence: env.ocrConf }; } };
  const up = (bytes = jpeg(), ct = "image/jpeg") => env.call("POST", `/v1/pay/${o.token}/ccp-proof`, null, { rawBody: bytes, headers: { "content-type": ct } });
  return { env, m, o, code, up, pay: r.pay, st: () => st(env, o.id) };
}

// 0) الوحدات: رمز الطلب والقراءة
t.eq("code exact", findOrderCode("motif B-741 ok", "B-741").level, "exact"); t.eq("code fuzzy (OCR 8 for B)", findOrderCode("motif 8-741", "B-741").level, "fuzzy"); t.eq("code none", findOrderCode("motif C-741", "B-741").level, "none"); t.eq("code missing", findOrderCode("nothing", "B-741").level, "none");
{ const p = parseReceipt(receiptText({}), { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" }); t.ok("receipt parse", p.amount_minor === 150000 && p.ccp_number_found && p.ccp_key_ok === true && p.date_at && p.op_ref === "7788991122", p); }

// 0b) بنية وصل مكتب البريد الحقيقية (نص تركيبي بلا أسماء حقيقية): VERSEMENT/TAXE/TOTAL وBénéficiaire رقم/مفتاح وRéférence
{ const real = (o = {}) => `Reçu de l'opération\nVERSEMENT ESPECES FOUKA\nBénéficiaire ${o.ben ?? "0012345678/45"} MR TEST MERCHANT\nVERSEMENT ${o.vers ?? "1500,00"}\nTAXE ${o.taxe ?? "30,00"}\nTOTAL ${o.total ?? "1530,00"}\nRéférence ${o.ref ?? "310072 Z001 2026 11 29 1651 00000 1500,00"}\nDonneur d'ordre PERSON ONE\nAdresse ${o.adr ?? "B-741"}`;
  const E = { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" };
  const p = parseReceipt(real(), E);
  t.ok("real layout: amount = VERSEMENT (not TOTAL)", p.amount_minor === 150000 && p.versement_minor === 150000 && p.total_minor === 153000 && p.fee_minor === 3000, p);
  t.ok("real layout: beneficiary NUMBER/KEY read together", p.ccp_number_found && p.ccp_key === "45" && p.ccp_key_ok === true, p);
  t.ok("real layout: Référence parsed to a unique op_ref + date/time (not just the office code)", p.op_ref === "310072-Z001-202611291651-00000" && p.date_at === Date.UTC(2026, 10, 29, 16, 51) / 1000 - 3600, p.op_ref);
  t.eq("order code can sit in the Adresse field", findOrderCode(real(), "B-741").level, "exact");
  const p2 = parseReceipt(real({ vers: "1470,00", total: "1500,00", ref: "310072 Z001 2026 11 29 1651 00000 1470,00" }), E);
  t.ok("TOTAL equal to the order but VERSEMENT lower → amount is the lower VERSEMENT (never accept fee-inclusive total)", p2.amount_minor === 147000, p2.amount_minor);
  const p3 = parseReceipt(real().replace(/VERSEMENT 1500,00\n/, ""), E);
  t.eq("VERSEMENT unreadable → amount = TOTAL − TAXE", p3.amount_minor, 150000);
  const p4 = parseReceipt(real({ vers: "15OO,OO", ben: "OO12345678/45", ref: "31OO72 Z0O1 2026 11 29 1651 OOOOO 15OO,OO" }), E);
  t.ok("faint print: O read for 0 inside numeric fields is repaired", p4.amount_minor === 150000 && p4.ccp_number_found && p4.op_ref === "310072-Z001-202611291651-00000", p4);
  const a = parseReceipt(real({ ref: "310072 Z001 2026 11 29 1651 00001 1500,00" }), E), b = parseReceipt(real({ ref: "310072 Z001 2026 11 29 1652 00002 1500,00" }), E);
  t.ok("two receipts from the same office have different fingerprints", a.op_ref && b.op_ref && a.op_ref !== b.op_ref);
  t.ok("garbled Référence → no short office-only op_ref (would collide across receipts)", !parseReceipt(real({ ref: "310072 Z0?? ####" }), E).op_ref);
  const bad = parseReceipt(real({ ben: "0099999999/45" }), E); t.ok("wrong beneficiary number still detected", !bad.ccp_number_found);
  const badk = parseReceipt(real({ ben: "0012345678/99" }), E); t.ok("wrong key still detected", badk.ccp_number_found && badk.ccp_key_ok === false);
}
// 1) CCP: عرض بيانات الدفع
{ const S = await setup(); t.ok("buyer sees CCP number, key, holder, amount, code B-xxx, 24h window", S.pay.ccp_number === "0012345678" && S.pay.ccp_key === "45" && S.pay.holder_name && S.pay.amount_minor === 150000 && /^[A-Z]-\d{3}$/.test(S.code) && S.pay.proof_deadline - S.env.ctx.now() === 24 * 3600, S.pay); }
// 2) وصل صحيح
{ const S = await setup(); const [s, j] = await S.up(); t.ok("valid receipt → confirmed at level receipt_ocr (NOT transfer_verified)", s === 200 && j.outcome === "confirmed" && S.st().state === "TRANSFER_CONFIRMED" && S.st().proof_level === "receipt_ocr", [s, j]);
  const [, v] = await S.env.call("GET", `/v1/pay/${S.o.token}/status`); t.eq("buyer assurance is 'receipt_read' (honest level)", v.assurance, "receipt_read"); t.eq("image stored in object store", S.env.store.size, 1); }
// 3) صورة رديئة / OCR غير حاسم
{ const S = await setup({ conf: 0.2 }); const [, j] = await S.up(); t.ok("low OCR confidence → retry, nothing confirmed", j.outcome === "retry" && S.st().state === "PAYMENT_PENDING" && j.reasons.length, j); }
{ const S = await setup({ text: "xx" }); const [, j] = await S.up(); t.ok("empty/short OCR text → retry", j.outcome === "retry", j); }
{ const S = await setup({ ocrFail: true }); const [s, j] = await S.up(); t.ok("OCR service down → graceful retry (no crash, no confirm)", s === 200 && j.outcome === "retry" && S.st().state === "PAYMENT_PENDING", [s, j]); }
{ const S = await setup(); const [, j] = await S.up(jpeg({ w: 320, h: 240 })); t.ok("tiny resolution → not auto-confirmed", j.outcome !== "confirmed", j); }
// 4) صورة معدلة
{ const S = await setup(); const [, j] = await S.up(jpeg({ exif: "Adobe Photoshop 25.0 2026:12:20 10:00:00" })); t.ok("EXIF edit software → review (never auto-confirm)", j.outcome === "review" && S.st().state === "REVIEW_REQUIRED" && j.reasons.includes("tamper_signals"), j); }
{ const S = await setup(); const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 176, 0, 0, 6, 64, ...new TextEncoder().encode(randHex(20))]); const [, j] = await S.up(png, "image/png"); t.ok("PNG (screenshot-like) → review", j.outcome === "review", j); }
{ const S = await setup(); const [, j] = await S.up(jpeg({ exif: "Canon 2026:12:19 08:00:00" })); t.ok("photo taken before the session started → flagged for review", j.outcome === "review" && S.st().state === "REVIEW_REQUIRED", j); }
// 5) رمز خاطئ / ناقص
{ const S = await setup({ text: receiptText({ code: "C-999" }) }); const [, j] = await S.up(); t.ok("wrong order code → not confirmed, retry", j.outcome === "retry" && j.reasons.includes("order_code_missing") && S.st().state === "PAYMENT_PENDING", j); }
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code.replace("B", "8").replace(/^[A-Z]/, "8") }); const [, j] = await S.up(); t.ok("OCR-confused code → review, not confirm", j.outcome === "review" || j.outcome === "retry", j); }
// 5b) ربط الوصل بالطلب: الوقت + مبلغ مكرر + اسم المستفيد
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code, date: "20/12/2026 08:05" }); const [, j] = await S.up(); t.ok("receipt dated before the order started → review, not confirmed", j.outcome === "review" && j.reasons.includes("receipt_predates_order") && S.st().state === "REVIEW_REQUIRED", j); }
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code, date: "20/12/2026 10:55" }); const [, j] = await S.up(); t.ok("receipt ≤10 min before start (minute rounding/clock skew) still accepted", j.outcome === "confirmed", j); }
{ const S = await setup(); const o2 = await newOrder(S.env, S.m); await driveBuyer(S.env, o2.token, { method: "ccp" }); const [, j] = await S.up(); t.ok("another open order with the same amount → still confirmed (code binds it)", j.outcome === "confirmed", j);
  const ch = JSON.parse(S.env.q("SELECT evidence FROM vf_proofs WHERE order_id=? ORDER BY id DESC", S.o.id).evidence).checks.find((x) => x.id === "unique_amount"); t.ok("unique_amount signal records 1 other open order", ch && ch.ok === false && ch.detail === 1, ch); }
t.ok("holder name check: tolerant to accents/case/order", holderNameMatch("BENEFICIAIRE: BELHADJ Mohamed amine", "Mohamed Amine Belhadj") === true && holderNameMatch("Bénéficiaire: SALIM KARIM", "Mohamed Amine Belhadj") === false && holderNameMatch("x", "") === null);
{ const S = await setup(); const nm = JSON.parse(S.st().ccp_snapshot).holder_name; S.env.ocrText = receiptText({ code: S.code, extra: "Bénéficiaire " + nm }); const [, j] = await S.up(); const ch = JSON.parse(S.env.q("SELECT evidence FROM vf_proofs WHERE order_id=? ORDER BY id DESC", S.o.id).evidence).checks.find((x) => x.id === "beneficiary_name"); t.ok("name on receipt matches → check ok + confirmed", j.outcome === "confirmed" && ch?.ok === true, ch); }
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code, extra: "Bénéficiaire ZZZ QQQ" }); const [, j] = await S.up(); const ch = JSON.parse(S.env.q("SELECT evidence FROM vf_proofs WHERE order_id=? ORDER BY id DESC", S.o.id).evidence).checks.find((x) => x.id === "beneficiary_name"); t.ok("different name → recorded as a signal only, number/key still decide (never blocks)", j.outcome === "confirmed" && ch?.ok === false, ch); }
// 6) مبلغ خاطئ
for (const [amt, why] of [["1 000,00 DA", "amount_less"], ["2 000,00 DA", "amount_greater"]]) { const S = await setup(); S.env.ocrText = receiptText({ code: S.code, amount: amt }); const [, j] = await S.up(); t.ok(`${why} → rejected`, j.outcome === "rejected" && j.reasons.includes(why) && S.st().state === "REJECTED", j); }
// 7) حساب مستفيد خاطئ
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code, ccp: "0099999999" }); const [, j] = await S.up(); t.ok("wrong beneficiary account → not confirmed", j.outcome !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", j); }
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code, key: "99" }); const [, j] = await S.up(); t.ok("wrong CCP key → not confirmed", j.outcome !== "confirmed", j); }
// 8) وصل مستخدم سابقاً (الصورة نفسها / المحتوى نفسه)
{ const S = await setup(); const img = jpeg(); await S.up(img); const o2 = await newOrder(S.env, S.m); const p2 = await driveBuyer(S.env, o2.token, { method: "ccp" }); const code2 = st(S.env, o2.id).ccp_code; S.env.ocrText = receiptText({ code: code2 });
  const [, j] = await S.env.call("POST", `/v1/pay/${o2.token}/ccp-proof`, null, { rawBody: img, headers: { "content-type": "image/jpeg" } }); t.ok("same image on another order → rejected as reuse", j.outcome === "rejected" && j.reasons.includes("proof_already_used") && st(S.env, o2.id).state === "REJECTED", j); t.ok("reuse attempt + fraud event recorded", S.env.q("SELECT COUNT(*) c FROM vf_reuse_attempts").c === 1 && S.env.q("SELECT COUNT(*) c FROM vf_fraud_events WHERE kind='receipt_reused'").c === 1); }
{ const S = await setup(); await S.up(jpeg()); const o2 = await newOrder(S.env, S.m); await driveBuyer(S.env, o2.token, { method: "ccp" }); const code2 = st(S.env, o2.id).ccp_code; S.env.ocrText = receiptText({ code: code2 });
  const [, j] = await S.env.call("POST", `/v1/pay/${o2.token}/ccp-proof`, null, { rawBody: jpeg(), headers: { "content-type": "image/jpeg" } }); t.ok("re-photographed same slip (same op ref) on another order → rejected (content fingerprint)", j.outcome === "rejected" && st(S.env, o2.id).state === "REJECTED", j); }
// 9) بيانات ناقصة
{ const S = await setup(); S.env.ocrText = "ALGERIE POSTE versement reçu merci de votre confiance cher client bonne journée"; const [, j] = await S.up(); t.ok("image without the required data → not confirmed", j.outcome !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", j); }
{ const S = await setup(); S.env.ocrText = receiptText({ code: S.code, date: "" }).replace("Date : \n", ""); const [, j] = await S.up(); t.ok("missing date → review (never silent confirm)", j.outcome === "review", j); }
// 10) سياسة التاجر: مراجعة دائماً
{ const S = await setup({ settings: { protection: { ccp_policy: "review" } } }); const [, j] = await S.up(); t.ok("merchant policy=review → perfect receipt still goes to review", j.outcome === "review" && S.st().state === "REVIEW_REQUIRED", j); }
// 11) حد المحاولات + أنواع الملفات + حجم
{ const S = await setup({ conf: 0.1 }); const outs = []; for (let i = 0; i < 4; i++) { const [, j] = await S.up(jpeg()); outs.push(j.outcome); } t.ok("attempts capped", outs.slice(0, 3).every((x) => x === "retry") && outs[3] === "ignored", outs); }
{ const S = await setup(); let [s] = await S.up(new Uint8Array([1, 2, 3, 4, 5]), "image/jpeg"); t.eq("non-image bytes refused (magic check)", s, 415); [s] = await S.up(jpeg(), "application/pdf"); t.eq("wrong content-type refused", s, 415); [s] = await S.up(new Uint8Array(0)); t.ok("empty body refused", s === 413 || s === 400, s); [s] = await S.up(new Uint8Array([0xff, 0xd8, ...new Uint8Array(3_100_000)])); t.eq("oversize refused", s, 413); t.eq("nothing changed by refused uploads", S.st().state, "PAYMENT_PENDING"); }
// 12) انتهاء المهلة 24 ساعة
{ const S = await setup(); S.env.advance(25 * 3600); const [s] = await S.up(); t.ok("after 24h window upload refused", s === 410 || s >= 400, s); await runJobs(S.env.ctx); t.eq("order EXPIRED", S.st().state, "EXPIRED"); }
{ const S = await setup(); S.env.advance(23 * 3600); const [, j] = await S.up(); t.eq("within 24h still accepted", j.outcome, "confirmed"); }
// 13) رفع على جلسة BaridiMob/حالة خاطئة
{ const env = await makeEnv(), m = await seedMerchant(env), o = await newOrder(env, m); await driveBuyer(env, o.token, { method: "baridimob" }); const [s] = await env.call("POST", `/v1/pay/${o.token}/ccp-proof`, null, { rawBody: jpeg(), headers: { "content-type": "image/jpeg" } }); t.eq("CCP upload on a BaridiMob session refused", s, 409);
  const o2 = await newOrder(env, m); const [s2] = await env.call("POST", `/v1/pay/${o2.token}/ccp-proof`, null, { rawBody: jpeg(), headers: { "content-type": "image/jpeg" } }); t.ok("upload before reveal refused", s2 >= 400, s2); }
// 14) تزامن: رفعان متزامنان لنفس الطلب
{ const S = await setup(); const rs = await Promise.all([S.up(jpeg()), S.up(jpeg()), S.up(jpeg())]); t.eq("3 concurrent valid uploads → exactly one confirmation", S.env.q("SELECT COUNT(*) c FROM vf_order_events WHERE order_id=? AND to_state='TRANSFER_CONFIRMED'", S.o.id).c, 1); t.eq("one receipt row", S.env.q("SELECT COUNT(*) c FROM vf_receipts").c <= 1, true); }
// 15) كود مفتوح فريد لكل تاجر
{ const env = await makeEnv(), m = await seedMerchant(env); const codes = new Set(); for (let i = 0; i < 12; i++) { const o = await newOrder(env, m); await driveBuyer(env, o.token, { method: "ccp" }); codes.add(st(env, o.id).ccp_code); } t.eq("12 open CCP orders → 12 distinct codes", codes.size, 12); }
// 16) مراجعة استثنائية تُحسم من التاجر (غير إلزامية للمسار الطبيعي)
{ const S = await setup({ settings: { protection: { ccp_policy: "review" } } }); await S.up(); t.eq("sits in REVIEW_REQUIRED until merchant decides", S.st().state, "REVIEW_REQUIRED"); const ok = await setup(); await ok.up(); t.eq("normal receipts never need review", ok.st().state, "TRANSFER_CONFIRMED"); }
t.done();
