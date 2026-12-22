/* إثبات CCP الحي: رمز عند الضغط فقط (5 دقائق)، ثلاثة إطارات من بث واحد، التحليل المشترك، الحالات الثلاث المنفصلة، والتزامن. صور اصطناعية فقط. */
import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { parseReceipt } from "../src/ccp/engine.js";
import { analyzeStructure } from "../src/ccp/forensics/index.js";
import { baseFrames, salt } from "./_live-synth.mjs";
import { createApiKey } from "../src/api/auth.js";
import { assuranceOf } from "../src/core/states.js";
const t = Tally("ccp-live");
const B = baseFrames({ seed: 1 }), B2 = baseFrames({ seed: 4 });
const realText = (o = {}) => `Reçu de l'opération\nVERSEMENT ESPCES FOUKA\nBénéficiare ${o.ben ?? "0012345678/45"} MR TEST MERCHANT\nVERSEMENT ${o.vers ?? "1500,00"}\nTAXE 30,00\nTOTAL ${o.total ?? "1530,00"}\nRéférence ${o.ref ?? "310072 Z001 2026 12 20 1105 00001 1500,00"}\nDonneur d'ordre ${o.donor ?? "KARIM BENALI"}\nAdresse ${o.code ?? ""}`;
const readAs = (text) => { const p = parseReceipt(text, { amount_minor: 150000, ccp_number: "0012345678", ccp_key: "45" }), x = analyzeStructure(text, p); return { amount_minor: p.amount_minor, donor: x.donor, ccp_number: p.ccp_numbers[0] ?? null, date_at: p.date_at, op_ref: p.op_ref }; };
let refN = 1;
async function setup({ vision = true, t1 = null, t2 = null, t3 = null, requireLive = true } = {}) {
  const env = await makeEnv({ live: requireLive }), m = await seedMerchant(env), o = await newOrder(env, m), r = await driveBuyer(env, o.token, { method: "ccp" }); if (!r.pay) throw new Error(JSON.stringify(r));
  const S = { env, m, o, pay: r.pay, ref: `310072 Z001 2026 12 20 1105 ${String(refN++).padStart(5, "0")} 1500,00`, texts: { t1, t2, t3 }, st: () => env.q("SELECT * FROM vf_orders WHERE id=?", o.id), nProofs: () => env.q("SELECT COUNT(*) c FROM vf_proofs WHERE order_id=?", o.id).c };
  S.txt = (k) => { const v = S.texts[k]; if (typeof v === "function") return v(); if (v != null) return v; return k === "t2" ? "ALGERIE POSTE" : realText({ code: S.code, ref: S.ref }); };
  let n = 0, nv = 0; await env.ctx.setSetting("sys:ccp_require_visual", true);
  env.ctx.ocr = { read: async () => { const k = ["t1", "t2", "t3"][n++ % 3]; return { text: S.txt(k), confidence: 0.9 }; } };
  if (vision) env.ctx.vision = { read: async () => { const k = ["t1", "t3"][nv++ % 2]; return { fields: { ...readAs(S.txt(k)), code: S.code }, confidence: 0.9 }; } };
  const base = `/v1/pay/${o.token}/ccp/live`;
  S.start = async () => { const [s, j] = await env.call("POST", base + "/start"); if (s === 200) S.code = j.code; return [s, j]; };
  S.frame = (sid, idx, bytes, { stream = "stream-abcdef-0001", offset = idx * 2000, device = null } = {}) => env.call("POST", `${base}/${sid}/frame/${idx}`, null, { rawBody: bytes, headers: { "content-type": "image/jpeg", "x-vf-stream": stream, "x-vf-offset": String(offset), ...(device ? { "x-vf-device": encodeURIComponent(device) } : {}) } });
  S.analyze = (sid) => env.call("POST", `${base}/${sid}/analyze`);
  S.get = () => env.call("GET", base);
  S.run = async ({ frames = [B.full, B.angle, B.detail], device = "Back Camera", stream } = {}) => {
    const [s0, j0] = await S.start(); if (s0 !== 200) return { start: [s0, j0] }; let last;
    for (let i = 0; i < 3; i++) { env.advance(2); last = await S.frame(j0.session_id, i + 1, salt(frames[i]), { device, stream }); if (last[0] !== 200) return { frame: last, sid: j0.session_id, idx: i + 1 }; }
    const a = await S.analyze(j0.session_id); return { sid: j0.session_id, start: j0, last, analyze: a, status: a[1].session?.status, reasons: a[1].session?.result?.reasons ?? [], order: S.st().state };
  };
  return S;
}

// 1) لا رمز عند كشف بيانات الدفع؛ والمسار القديم (صورة واحدة) مغلق افتراضياً
{ const S = await setup();
  t.ok("code NOT created when payment details are revealed", S.st().ccp_code == null && S.pay.code == null && S.pay.live_proof === true, S.pay);
  t.eq("no live session before the button", (await S.get())[1].session, null);
  const [s, j] = await S.env.call("POST", `/v1/pay/${S.o.token}/ccp-proof`, null, { rawBody: B.full, headers: { "content-type": "image/jpeg" } });
  t.ok("legacy single-image upload is closed while live proof is required", s === 409 && j.error?.code === "live_required", j);
  t.ok("pay view hides any code before the button", (await S.env.call("GET", `/v1/pay/${S.o.token}`))[1].pay?.code == null);
  const [s1, a] = await S.start(); t.ok("start → 200 with a fresh code", s1 === 200 && /^[A-Z]-\d{3}$/.test(a.code) && a.status === "LIVE_PROOF_PENDING", a);
  t.eq("code lifetime is exactly 5 minutes", a.expires_at - a.created_at, 300);
  t.eq("order carries the live code (merchant detail shows it)", S.st().ccp_code, a.code);
  const [, b] = await S.start(); t.ok("second press returns the SAME session and code (no new code, no extension)", b.session_id === a.session_id && b.code === a.code && b.expires_at === a.expires_at, b);
  const [, g] = await S.get(); t.ok("page reload recovers the session", g.session.session_id === a.session_id && g.session.remaining_s > 0 && g.session.next_idx === 1, g);
}
// 2) ضغطات متزامنة = جلسة واحدة
{ const S = await setup(), rs = await Promise.all([1, 2, 3, 4, 5].map(() => S.start())); const ids = new Set(rs.map(([, j]) => j.session_id)), codes = new Set(rs.map(([, j]) => j.code));
  t.ok("5 concurrent presses → one session, one code", rs.every(([s]) => s === 200) && ids.size === 1 && codes.size === 1, rs.map(([s, j]) => s + ":" + (j.error?.code ?? j.code)));
  t.eq("one session row", S.env.q("SELECT COUNT(*) c FROM vf_ccp_sessions WHERE order_id=?", S.o.id).c, 1); }
// 3) انتهاء الصلاحية، ورمز جديد لا يُعاد استعماله
{ const S = await setup(), [, a] = await S.start(); S.env.advance(301 + 181);
  const [s, j] = await S.frame(a.session_id, 1, salt(B.full)); t.ok("frame after expiry → 410 code_expired", s === 410 && j.error?.code === "code_expired", j);
  t.eq("session marked EXPIRED", S.env.q("SELECT status FROM vf_ccp_sessions WHERE id=?", a.session_id).status, "EXPIRED");
  const [s2, b] = await S.start(); t.ok("new press after expiry → new session and a different code", s2 === 200 && b.session_id !== a.session_id && b.code !== a.code, { a: a.code, b: b.code });
  // الرمز المُحترَق (استُعمل) لا يعود: إدراج جلسة بنفس الرمز مرفوض بالفهرس الفريد
  let dup = false; try { await S.env.ctx.db.run("INSERT INTO vf_ccp_sessions (id,order_id,merchant_id,code,status,created_at,expires_at,updated_at) VALUES (?,?,?,?,?,?,?,?)", "lps_x", S.o.id, S.m.id, b.code, "LIVE_PROOF_RECEIVED", 1, 2, 1); } catch { dup = true; }
  t.ok("an issued code can never be issued again (unique index)", dup); }
// 4) الإطارات: الترتيب، البث الواحد، التكرار، السرعة، الإعادة الآمنة
{ const S = await setup(), [, a] = await S.start(), sid = a.session_id;
  let r = await S.frame(sid, 2, salt(B.angle)); t.ok("frame 2 before 1 → 409 frame_order", r[0] === 409 && r[1].error?.code === "frame_order", r[1]);
  S.env.advance(2); r = await S.frame(sid, 1, salt(B.full)); t.ok("frame 1 accepted", r[0] === 200 && r[1].frames.length === 1 && r[1].next_kind === "angle", r[1]);
  const f1 = S.env.q("SELECT sha256 FROM vf_ccp_frames WHERE session_id=? AND idx=1", sid).sha256;
  S.env.advance(2); r = await S.frame(sid, 2, salt(B.angle), { stream: "other-stream-9999" }); t.ok("frame from another camera stream → 409 stream_mismatch", r[0] === 409 && r[1].error?.code === "stream_mismatch", r[1]);
  r = await S.frame(sid, 2, salt(B.angle), { offset: 2100 }); t.ok("frame too soon after the previous → 409 frame_too_fast", r[0] === 409 && r[1].error?.code === "frame_too_fast", r[1]);
  const same = salt(B.angle); S.env.advance(2); r = await S.frame(sid, 2, same, { offset: 4000 }); t.ok("frame 2 accepted", r[0] === 200 && r[1].frames.length === 2, r[1]);
  r = await S.frame(sid, 2, same, { offset: 4000 }); t.ok("retransmitting the same frame after a network drop is idempotent", r[0] === 200 && r[1].duplicate === true && S.env.q("SELECT COUNT(*) c FROM vf_ccp_frames WHERE session_id=?", sid).c === 2, r[1]);
  r = await S.frame(sid, 2, salt(B.detail), { offset: 4000 }); t.ok("different bytes for an accepted slot → 409 frame_conflict", r[0] === 409 && r[1].error?.code === "frame_conflict", r[1]);
  S.env.advance(2); r = await S.frame(sid, 3, S.env.store.get(`ccp/live/${sid}/1`), { offset: 6000 }); t.ok("the same image sent as frame 3 → 409 frame_duplicate", r[0] === 409 && r[1].error?.code === "frame_duplicate", r[1]);
  const [, g] = await S.get(); t.ok("after a dropped connection the session reports frames 1,2 and next=3", g.session.frames.join() === "1,2" && g.session.next_idx === 3, g.session);
  r = await S.analyze(sid); t.ok("analyze with only 2 frames → 409 frames_incomplete", r[0] === 409 && r[1].error?.code === "frames_incomplete", r[1]);
  r = await S.frame(sid, 3, Uint8Array.from([1, 2, 3, 4, 5, 6]), { offset: 6000 }); t.ok("non-JPEG bytes → 415", r[0] === 415, r[1]);
  t.ok("frame hash recorded and image stored", f1.length === 64 && S.env.store.has(`ccp/live/${sid}/1`)); }
// 5) المسار السعيد: 3 إطارات → تحقق → الحالات الثلاث منفصلة → إقرار التاجر مرة واحدة
{ const S = await setup(), r = await S.run();
  t.ok("happy path: LIVE_PROOF_VERIFIED", r.status === "LIVE_PROOF_VERIFIED" && r.order === "TRANSFER_CONFIRMED", { status: r.status, reasons: r.reasons, order: r.order, analyze: r.analyze?.[1]?.error });
  const pr = S.env.q("SELECT * FROM vf_proofs WHERE order_id=? ORDER BY id DESC", S.o.id), ev = JSON.parse(pr.evidence); t.ok("evidence records the live session, three frames and the device", ev.live?.frames?.length === 3 && ev.live.session === r.sid && ev.live.device?.label === "Back Camera", ev.live);
  const a2 = await S.analyze(r.sid); t.ok("analyze again returns the stored result and creates NO second proof", a2[1].session.status === "LIVE_PROOF_VERIFIED" && S.nProofs() === 1, S.nProofs());
  const [, g] = await S.get(); t.ok("final session never shows detection rules", !JSON.stringify(g).match(/forensic|noise|jpeg_grid|checks|signal/i), g.session.result);
  // المفاهيم الثلاثة
  const { merchantView } = await import("../src/core/orders.js"); const v = merchantView(S.st());
  t.ok("RECEIPT_VERIFIED yes · FUNDS_SETTLED no · SELLER_ACKNOWLEDGED no", v.statuses.receipt_verified === true && v.statuses.funds_settled === false && v.statuses.seller_acknowledged === false, v.statuses);
  t.eq("visual verification alone leaves the order below SETTLEMENT_VERIFIED", S.st().state, "TRANSFER_CONFIRMED");
}
// 6) رفض: مبلغ، طرف ثالث، مرجع مكرر (إعادة استعمال وصل)
{ const lessRef = (R) => R.replace("1500,00", "1000,00"); const S = await setup({ t1: () => realText({ code: S0.code, ref: lessRef(S0.ref), vers: "1000,00", total: "1030,00" }), t3: () => realText({ code: S0.code, ref: lessRef(S0.ref), vers: "1000,00", total: "1030,00" }) }); var S0 = S; const r = await S.run();
  t.ok("amount different from the order → REJECTED_MISMATCH", r.status === "REJECTED_MISMATCH" && r.order === "REJECTED", { s: r.status, r: r.reasons }); }
{ const S = await setup({ t1: () => realText({ code: S1.code, ref: S1.ref, donor: "SAMIR HADDAD" }), t3: () => realText({ code: S1.code, ref: S1.ref, donor: "SAMIR HADDAD" }) }); var S1 = S; const r = await S.run();
  t.ok("third-party donor → REJECTED_THIRD_PARTY", r.status === "REJECTED_THIRD_PARTY" && r.order === "REJECTED", { s: r.status, r: r.reasons }); }
{ const env = await makeEnv({ live: true }); const m = await seedMerchant(env); const mk = async () => { const o = await newOrder(env, m); await driveBuyer(env, o.token, { method: "ccp" }); return o; };
  const o1 = await mk(), o2 = await mk(), ref = "310072 Z001 2026 12 20 1105 77777 1500,00", code = {}; let o = o1, n = 0, nv = 0;
  env.ctx.ocr = { read: async () => { const k = n++ % 3; return { text: k === 1 ? "ALGERIE POSTE" : realText({ code: code[o.id], ref }), confidence: 0.9 }; } }; await env.ctx.setSetting("sys:ccp_require_visual", true);
  env.ctx.vision = { read: async () => { nv++; return { fields: { ...readAs(realText({ code: code[o.id], ref })), code: code[o.id] }, confidence: 0.9 }; } };
  const go = async (ord, frames) => { o = ord; const [, a] = await env.call("POST", `/v1/pay/${ord.token}/ccp/live/start`); code[ord.id] = a.code; for (let i = 0; i < 3; i++) { env.advance(2); await env.call("POST", `/v1/pay/${ord.token}/ccp/live/${a.session_id}/frame/${i + 1}`, null, { rawBody: salt(frames[i]), headers: { "content-type": "image/jpeg", "x-vf-stream": "stream-" + ord.id, "x-vf-offset": String((i + 1) * 2000) } }); } return (await env.call("POST", `/v1/pay/${ord.token}/ccp/live/${a.session_id}/analyze`))[1].session.status; };
  const s1 = await go(o1, [B.full, B.angle, B.detail]); const s2 = await go(o2, [B2.full, B2.angle, B2.detail]);
  t.ok("the same receipt (operation reference) used for a second order → REJECTED_DUPLICATE", s1 === "LIVE_PROOF_VERIFIED" && s2 === "REJECTED_DUPLICATE", { s1, s2 }); }
// 7) كشف الكاميرا الافتراضية: إشارة تُجمع ولا ترفض وحدها
{ const S = await setup(), r = await S.run({ device: "OBS Virtual Camera" });
  t.ok("virtual-camera label alone with genuinely different frames does NOT reject or hold", r.status === "LIVE_PROOF_VERIFIED", { s: r.status, r: r.reasons });
  t.eq("the label is recorded as a risk signal", S.env.q("SELECT device_risk FROM vf_ccp_sessions WHERE id=?", r.sid).device_risk, "virtual_label"); }
{ const S = await setup(), r = await S.run({ frames: [B.full, B.full, B.detail], device: "ManyCam Virtual Webcam" });
  t.ok("virtual-camera label + identical frames → REVIEW_REQUIRED (combined evidence)", r.status === "REVIEW_REQUIRED" && r.order === "REVIEW_REQUIRED", { s: r.status, r: r.reasons }); }
{ const S = await setup(), r = await S.run({ frames: [B.full, B.full, B.detail], device: "Back Camera" });
  t.ok("identical frames from a normal camera → RECAPTURE_REQUIRED (ask for a tilt), not a rejection", r.status === "RECAPTURE_REQUIRED" && r.order === "PAYMENT_PENDING", { s: r.status, r: r.reasons });
  const r2 = await S.run(); t.ok("a fresh session with a new code can then succeed", r2.status === "LIVE_PROOF_VERIFIED" && r2.start.code !== r.start.code, { s: r2.status, a: r.start.code, b: r2.start.code }); }
{ const S = await setup(), r = await S.run({ frames: [B.full, B.angle, B.full] });
  t.ok("detail frame not closer than frame 1 → RECAPTURE_REQUIRED", r.status === "RECAPTURE_REQUIRED", { s: r.status, r: r.reasons }); }
// 8) تناقض الحقول بين الإطارين، وغياب الرمز
{ const S = await setup({ t3: () => realText({ code: S2.code, ref: S2.ref, vers: "1600,00", total: "1630,00" }) }); var S2 = S; let r = await S.run();
  t.ok("fields that differ between full and detail frames → RECAPTURE first", r.status === "RECAPTURE_REQUIRED" && r.reasons.includes("recapture_needed"), { s: r.status, r: r.reasons }); }
{ const S = await setup({ t1: () => realText({ code: "", ref: S3.ref }), t3: () => realText({ code: "", ref: S3.ref }) }); var S3 = S; const r = await S.run();
  t.ok("handwritten code absent from all frames → RECAPTURE (code_missing)", r.status === "RECAPTURE_REQUIRED" && r.reasons.includes("code_missing"), { s: r.status, r: r.reasons }); }
{ const S = await setup({ t1: () => realText({ code: "", ref: S4.ref }) }); var S4 = S; S4.texts.t3 = () => realText({ code: S4.code, ref: S4.ref }); const r = await S.run();
  t.ok("code visible only in the detail frame is accepted", r.status === "LIVE_PROOF_VERIFIED", { s: r.status, r: r.reasons }); }
{ const S = await setup({ t1: () => "x", t2: () => "x", t3: () => "x" }); const r = await S.run();
  t.ok("unreadable frames → RECAPTURE_REQUIRED (never a guess)", r.status === "RECAPTURE_REQUIRED" && r.order === "PAYMENT_PENDING", { s: r.status, r: r.reasons }); }
// 9) إعادة استعمال إطار في طلب آخر
{ const env = await makeEnv({ live: true }), m = await seedMerchant(env), oa = await newOrder(env, m), ob = await newOrder(env, m); await driveBuyer(env, oa.token, { method: "ccp" }); await driveBuyer(env, ob.token, { method: "ccp" });
  const [, a] = await env.call("POST", `/v1/pay/${oa.token}/ccp/live/start`), [, b] = await env.call("POST", `/v1/pay/${ob.token}/ccp/live/start`), bytes = salt(B.full); env.advance(2);
  const up = (o, sid, by) => env.call("POST", `/v1/pay/${o.token}/ccp/live/${sid}/frame/1`, null, { rawBody: by, headers: { "content-type": "image/jpeg", "x-vf-stream": "stream-" + o.id, "x-vf-offset": "2000" } });
  const r1 = await up(oa, a.session_id, bytes), r2 = await up(ob, b.session_id, bytes);
  t.ok("a frame already used in another order → 409 proof_already_used + a recorded attempt", r1[0] === 200 && r2[0] === 409 && r2[1].error?.code === "proof_already_used" && env.q("SELECT COUNT(*) c FROM vf_reuse_attempts WHERE order_id=?", ob.id).c === 1, { r2: r2[1] }); }
// 10) تحليلان متزامنان = تحليل واحد
{ const S = await setup(), [, a] = await S.start(); for (let i = 0; i < 3; i++) { S.env.advance(2); await S.frame(a.session_id, i + 1, salt([B.full, B.angle, B.detail][i])); }
  const rs = await Promise.all([S.analyze(a.session_id), S.analyze(a.session_id), S.analyze(a.session_id)]);
  t.ok("3 concurrent analyze calls → one proof and one confirmed state", S.nProofs() === 1 && S.st().state === "TRANSFER_CONFIRMED" && rs.every(([s]) => s === 200), { proofs: S.nProofs(), st: rs.map(([s, j]) => s + ":" + (j.session?.status ?? j.error?.code)) }); }
// 11) فشل تقني أثناء التحليل لا يستهلك محاولة
{ const S = await setup(), [, a] = await S.start(); for (let i = 0; i < 3; i++) { S.env.advance(2); await S.frame(a.session_id, i + 1, salt([B.full, B.angle, B.detail][i])); }
  const real = S.env.ctx.ocr.read; S.env.ctx.ocr = { read: async () => { throw new Error("ocr_down"); } }; const r = await S.analyze(a.session_id);
  t.ok("OCR outage during analysis does not burn the proof attempt and stays retryable", r[0] === 200 && ["RECAPTURE_REQUIRED", "REVIEW_REQUIRED"].includes(r[1].session.status) || r[0] === 503, { s: r[0], st: r[1].session?.status });
}
// 12) واجهة التاجر: التفاصيل (الرمز، الجلسة، الإطارات، القرار) والحالات الثلاث وإقرار الاستلام (مرة واحدة، بعد التحقق فقط)
{ const S = await setup(), ak = (await createApiKey(S.env.ctx, S.m.id, "k")).key, H = { headers: { authorization: "Bearer " + ak } }, id = S.o.id;
  const early = await S.env.call("POST", `/v1/merchant/payments/${id}/acknowledge`, {}, H); t.ok("acknowledging before verification → 409 not_verified", early[0] === 409 && early[1].error?.code === "not_verified", early[1]);
  const [, d0] = await S.env.call("GET", `/v1/merchant/payments/${id}`, null, H); t.ok("before the button: no code and no live session in the merchant view", d0.ccp_code == null && d0.live.length === 0 && d0.statuses.receipt_verified === false, d0.statuses);
  const r = await S.run(); t.eq("verified", r.status, "LIVE_PROOF_VERIFIED");
  const [, d] = await S.env.call("GET", `/v1/merchant/payments/${id}`, null, H);
  t.ok("merchant detail shows the order code", /^[A-Z]-\d{3}$/.test(d.ccp_code ?? ""), d.ccp_code);
  t.ok("merchant detail shows the live session, its device label, and the three frames", d.live[0]?.status === "LIVE_PROOF_VERIFIED" && d.live[0].device_label === "Back Camera" && d.live[0].frames?.length === 3, d.live[0]);
  t.ok("merchant detail carries the extracted fields and decision evidence", d.proofs.at(-1)?.fields?.amount_minor === 150000 && Array.isArray(d.checks) && d.checks.some((c) => c.id === "live_frames"), d.proofs.at(-1)?.fields);
  t.ok("RECEIPT_VERIFIED=true, FUNDS_SETTLED=false, SELLER_ACKNOWLEDGED=false", d.statuses.receipt_verified && !d.statuses.funds_settled && !d.statuses.seller_acknowledged, d.statuses);
  const a1 = await S.env.call("POST", `/v1/merchant/payments/${id}/acknowledge`, {}, H), a2 = await S.env.call("POST", `/v1/merchant/payments/${id}/acknowledge`, {}, H);
  t.ok("acknowledge → 200 once, then idempotent", a1[0] === 200 && a1[1].already === false && a2[0] === 200 && a2[1].already === true && a2[1].seller_ack_at === a1[1].seller_ack_at, { a1: a1[1], a2: a2[1] });
  t.eq("one audit event for the acknowledgement", S.env.q("SELECT COUNT(*) c FROM vf_order_events WHERE order_id=? AND reason='seller_acknowledged'", id).c, 1);
  const [, d2] = await S.env.call("GET", `/v1/merchant/payments/${id}`, null, H); t.ok("acknowledging changes only its own flag", d2.state === "TRANSFER_CONFIRMED" && d2.statuses.seller_acknowledged && !d2.statuses.funds_settled, d2.statuses);
  // الدفع الفعلي (ECCP) يرفع FUNDS_SETTLED وحده
  await S.env.ctx.db.run("UPDATE vf_orders SET state='SETTLEMENT_VERIFIED', settled_at=? WHERE id=?", S.env.ctx.now(), id);
  const [, d3] = await S.env.call("GET", `/v1/merchant/payments/${id}`, null, H); t.ok("a trusted settlement source is what raises FUNDS_SETTLED", d3.statuses.funds_settled === true && d3.statuses.receipt_verified === true, d3.statuses); }
// 13) مراجعة مقيَّدة: لا يستطيع التاجر الموافقة عليها (قرار التزوير ليس للتاجر)
{ const S = await setup(), ak = (await createApiKey(S.env.ctx, S.m.id, "k")).key, H = { headers: { authorization: "Bearer " + ak } }, r = await S.run({ frames: [B.full, B.full, B.detail], device: "OBS Virtual Camera" });
  t.eq("held for review", r.status, "REVIEW_REQUIRED");
  const ap = await S.env.call("POST", `/v1/merchant/payments/${S.o.id}/review`, { decision: "approve" }, H); t.ok("merchant cannot approve a forensic (restricted) review", ap[0] >= 400 && S.st().state === "REVIEW_REQUIRED", { s: ap[0], e: ap[1].error, st: S.st().state }); }
// 14) إعادة التصوير بعد انقطاع الجلسة: restart=true يُنهي الجلسة المفتوحة ويُصدر رمزاً جديداً (لا يُعاد استعمال القديم)، والضغط العادي لا يفعل ذلك
{ const S = await setup(), [, a] = await S.start(), [, again] = await S.start();
  t.eq("a plain second press returns the SAME open session (no new code)", again.session_id + again.code, a.session_id + a.code);
  const [st, b] = await S.env.call("POST", `/v1/pay/${S.o.token}/ccp/live/start`, { restart: true });
  t.ok("restart=true gives a NEW session and a different code", st === 200 && b.session_id !== a.session_id && b.code !== a.code, [st, b.code, a.code]);
  t.eq("the old session is closed as restarted", S.env.q("SELECT status || ':' || ended_reason AS v FROM vf_ccp_sessions WHERE id=?", a.session_id).v, "EXPIRED:restarted");
  t.eq("exactly one open session remains", S.env.q("SELECT COUNT(*) c FROM vf_ccp_sessions WHERE order_id=? AND status='LIVE_PROOF_PENDING'", S.o.id).c, 1); }
// 15) وسم الضمان: وصل اجتاز المحرك الجنائي لا يُعرض «مراجعة يدوية» (خلل واجهة سابق) ولا «تأكيداً مصرفياً»
{ t.eq("assurance of a forensic-verified receipt", assuranceOf("TRANSFER_CONFIRMED", "receipt_forensic"), "receipt_forensic");
  t.ok("not mapped to manual review / settlement", assuranceOf("TRANSFER_CONFIRMED", "receipt_forensic") !== "manual" && assuranceOf("TRANSFER_CONFIRMED", "receipt_forensic") !== "settlement_verified");
  t.eq("settlement layer still wins only on SETTLEMENT_VERIFIED", assuranceOf("SETTLEMENT_VERIFIED", "receipt_forensic"), "settlement_verified"); }
t.done();
