import { HttpError, ok } from "../lib/http.js";
import { validateFullName, crossScriptConsistent, scriptOf, compareNames } from "../ccp/forensics/names.js";
import { jsonParse, localPhone, minorToDzd, randString, sanitizeText } from "../lib/util.js";
import { loadByToken, transition, transitionFrom, loadOrder } from "../core/orders.js";
import { assuranceOf } from "../core/states.js";
import { sys } from "../core/ctx.js";
import { verifyTurnstile, verifyGoogleIdToken } from "../antiscam/external.js";
import { scoreRisk, otpRequired, riskListHit, observe, gatherSignals } from "../antiscam/risk.js";
import { currentChallenge, answerChallenge } from "../antiscam/challenge.js";
import { sendOtp, verifyOtp, resendTarget } from "../antiscam/otp.js";
import { processCcpProof, publicReasons } from "../ccp/engine.js";
import { startLive, currentLive, acceptFrame, analyzeLive } from "../ccp/live.js";
import { DB } from "../lib/db.js";

const PRE = ["CREATED", "IDENTITY_CHECKED", "DEAL_MATCHED"];
const PUBLIC_REASON = (r) => ({ txid_reused: "proof_already_used", receipt_reused: "proof_already_used", dkim_invalid_for_trusted_domain: "source_unverified" }[r] ?? r ?? null);

/** بيانات الدفع تُبنى هنا فقط وتُسلَّم بعد DEAL_MATCHED واختيار الوسيلة */
export function payInfo(o, { live = false } = {}) {
  if (!o.method) return null;
  const base = { method: o.method, amount_minor: o.amount_minor, amount_dzd: minorToDzd(o.amount_minor), proof_deadline: o.proof_deadline };
  if (o.method === "baridimob") { const r = jsonParse(o.rip_snapshot, {}); return { ...base, rip: r.rip, holder_name: r.holder_name ?? o.holder_name, proof_email: `pay-${o.mail_token}@${process_domain}` }; }
  const c = jsonParse(o.ccp_snapshot, {}); return { ...base, ccp_number: c.ccp_number, ccp_key: c.ccp_key, holder_name: c.holder_name ?? o.holder_name, code: live ? null : o.ccp_code, live_proof: live, donor_name_expected: o.buyer_name_latin ?? null };
}
let process_domain = "";
/** يحسم اسم صاحب الطلب والإملاء اللاتيني المتوقع على الوصل (Donneur d'ordre). أخطاء 400: name_required | name_invalid | name_mismatch */
function resolveBuyerNames(o, b) {
  let name = o.buyer_name ?? null, src = o.buyer_name_src ?? null, latin = o.buyer_name_latin ?? null; const set = {};
  if (!name) {
    const raw = sanitizeText(b.buyer_name ?? b.buyer_name_latin, 80); if (!raw) throw new HttpError(400, "name_required", "اكتب اسمك الكامل كما هو مسجَّل في حسابك لدى البريد (يظهر على الوصل)");
    const v = validateFullName(raw); if (!v.ok) throw new HttpError(400, "name_invalid", "الاسم غير صالح: اسمان على الأقل بحروف فقط");
    name = raw; src = "declared"; set.buyer_name = name; set.buyer_name_src = src; if (v.script === "lat") latin = name;
  }
  if (!latin) {
    const raw = sanitizeText(b.buyer_name_latin, 80); if (!raw) throw new HttpError(400, "name_required", "اكتب إملاء اسمك بالحروف اللاتينية كما هو مسجَّل في حسابك لدى البريد", { field: "buyer_name_latin" });
    const v = validateFullName(raw); if (!v.ok || v.script !== "lat") throw new HttpError(400, "name_invalid", "الإملاء اللاتيني غير صالح: اسمان على الأقل بحروف لاتينية فقط", { field: "buyer_name_latin" });
    if (!crossScriptConsistent(name, raw)) throw new HttpError(400, "name_mismatch", "الإملاء اللاتيني لا يطابق الاسم المسجَّل لهذا الطلب", { field: "buyer_name_latin" });
    latin = raw;
  }
  const holders = [o.holder_name, (() => { try { return JSON.parse(o.ccp_snapshot ?? "{}").holder_name; } catch { return null; } })()].filter(Boolean);
  for (const n of [name, latin]) if (n && holders.some((h) => ["exact", "near"].includes(compareNames(n, h).level))) throw new HttpError(400, "self_payment", "لا يُقبل الدفع من صاحب الحساب المستفيد نفسه");
  if (latin !== o.buyer_name_latin) set.buyer_name_latin = latin;
  return set;
}
export function buyerRoutes(r, ctx) {
  process_domain = ctx.cfg.MAIL_DOMAIN;
  /** تحميل الجلسة وتطبيق انتهاء الصلاحية قبل أي إجراء */
  async function load(req) {
    await ctx.limit("buy:" + req.ip, 600, 300);   // عناوين الجوال في الجزائر مشتركة (CGNAT): حدّ ضيّق يحجب مشترين حقيقيين
    let o = await loadByToken(ctx, req.params.token); if (!o) { await ctx.limit("badtok:" + req.ip, 30, 300); throw new HttpError(404, "not_found", "الرابط غير صالح"); }   // تخمين الروابط: حدّ ضيّق مستقل
    await ctx.limit("buyt:" + o.id, 240, 300);
    if (PRE.includes(o.state) && ctx.now() > o.session_expires_at) { const t = await transitionFrom(ctx, o.id, o.state, "EXPIRED", { reason: "session_expired", source: "buyer" }); o = t.order ?? (await loadOrder(ctx, o.id)); }
    const m = await ctx.db.one("SELECT id,name,status,settings FROM vf_merchants WHERE id=?", o.merchant_id); return { o, m, prot: jsonParse(m.settings, {}).protection ?? {} };
  }
  const view = async ({ o, m, prot }) => {
    const turnstile = !!ctx.cfg.TURNSTILE_SECRET && prot.turnstile !== false, google = !!prot.require_google && !!ctx.cfg.GOOGLE_CLIENT_ID, mode = prot.otp ?? "auto";
    const showPay = ["PAYMENT_PENDING", "PROOF_RECEIVED", "VERIFYING", "REVIEW_REQUIRED"].includes(o.state);
    return { id: o.id, merchant: { name: jsonParse(m.settings, {}).display_name || m.name }, title: o.title, amount_minor: o.amount_minor, amount_dzd: minorToDzd(o.amount_minor), currency: o.currency, state: o.state, state_reason: PUBLIC_REASON(o.state_reason), methods: jsonParse(o.methods, []),
      steps: { turnstile: { required: turnstile, site_key: turnstile ? ctx.cfg.TURNSTILE_SITE_KEY : null }, google: { required: google, client_id: google ? ctx.cfg.GOOGLE_CLIENT_ID : null }, otp_required: o.risk_level !== "low" ? otpRequired(o.risk_level, mode) : otpRequired("low", mode), phone_done: !!o.buyer_phone_hash, otp_done: !!o.otp_done, challenge_done: !PRE.slice(0, 2).includes(o.state) && o.state !== "CREATED" },
      expires_at: o.state === "PAYMENT_PENDING" ? o.proof_deadline : o.session_expires_at, proof_level: o.proof_level, assurance: assuranceOf(o.state, o.proof_level), return_url: ["TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED"].includes(o.state) ? o.return_url : null, buyer_name: o.buyer_name ?? null, buyer_name_latin: o.buyer_name_latin ?? null, pay: showPay ? payInfo(o, { live: !!(await sys(ctx, "ccp_live_required")) }) : null };
  };
  const requireState = (o, ...states) => { if (o.state === "EXPIRED") throw new HttpError(410, "expired", "انتهت صلاحية الجلسة"); if (!states.includes(o.state)) throw new HttpError(409, "wrong_state", "الخطوة غير متاحة في الحالة الحالية: " + o.state); };

  r.get("/v1/pay/:token", { auth: "public" }, async (req) => ok(await view(await load(req))));
  r.get("/v1/pay/:token/status", { auth: "public" }, async (req) => { const s = await load(req), v = await view(s); return ok({ state: v.state, state_reason: v.state_reason, proof_level: v.proof_level, assurance: v.assurance, return_url: v.return_url, proof_deadline: s.o.proof_deadline }); });

  r.post("/v1/pay/:token/identity", { auth: "public" }, async (req) => {
    const S = await load(req), { o, prot } = S; requireState(o, "CREATED", "IDENTITY_CHECKED"); if (o.state === "IDENTITY_CHECKED") return ok({ state: o.state, otp_required: false, risk_level: o.risk_level });
    const b = req.json(), phone = localPhone(b.phone); if (!phone) throw new HttpError(400, "validation_error", "رقم هاتف جزائري غير صالح", { phone: "invalid" });
    let tsResult = "skipped"; if (ctx.cfg.TURNSTILE_SECRET && prot.turnstile !== false) { const t = await verifyTurnstile(ctx, b.turnstile_token, req.ip); tsResult = t.ok ? "ok" : "failed"; if (!t.ok) { await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", ctx.now(), o.id, o.merchant_id, "bot_check_failed", "info", JSON.stringify({ reason: t.reason })); throw new HttpError(403, "bot_check_failed", "فشل التحقق من أنك لست روبوتاً"); } }
    let googleHash = null, googleOk = false, googleName = null; if (b.google_id_token) { const g = await verifyGoogleIdToken(ctx, b.google_id_token); if (g.ok) { googleOk = true; googleHash = await ctx.h("google", g.sub); googleName = g.name; } else if (prot.require_google) throw new HttpError(403, "google_failed", "تعذّر التحقق من حساب Google"); }
    else if (prot.require_google && ctx.cfg.GOOGLE_CLIENT_ID) throw new HttpError(403, "google_required", "تسجيل الدخول بـGoogle مطلوب");
    const phoneHash = await ctx.h("phone", phone), fpHash = b.device_fp ? await ctx.h("device", String(b.device_fp).slice(0, 128)) : null;
    const hits = [...(await riskListHit(ctx, "phone", phoneHash)), ...(fpHash ? await riskListHit(ctx, "device", fpHash) : []), ...(googleHash ? await riskListHit(ctx, "google", googleHash) : [])];
    if (hits.some((h) => h.severity === "block")) { await ctx.db.run("UPDATE vf_orders SET buyer_phone_hash=?, device_fp_hash=? WHERE id=? AND state='CREATED'", phoneHash, fpHash, o.id); await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", ctx.now(), o.id, o.merchant_id, "risk_list_block", "warn", JSON.stringify({ risk_ids: hits.map((h) => h.id) })); throw new HttpError(403, "blocked", "تعذّر المتابعة. يمكنك تقديم اعتراض.", { appeal: true }); }
    await observe(ctx, o, "phone", phoneHash); await observe(ctx, o, "device", fpHash);
    const sig = await gatherSignals(ctx, o, { phoneHash, fpHash }), risk = scoreRisk({ ...sig, watchHit: hits.length > 0, turnstile: tsResult, googleOk, googleRequired: !!prot.require_google, amountMinor: o.amount_minor });
    const needOtp = otpRequired(risk.level, prot.otp ?? "auto");
    if (risk.signals.length) await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", ctx.now(), o.id, o.merchant_id, "risk_signals", risk.level === "high" ? "warn" : "info", JSON.stringify({ signals: risk.signals, score: risk.score }));
    const set = { ...(!o.buyer_name && googleName && validateFullName(sanitizeText(googleName, 80)).ok ? { buyer_name: sanitizeText(googleName, 80), buyer_name_src: "google", ...(scriptOf(googleName) === "lat" ? { buyer_name_latin: sanitizeText(googleName, 80) } : {}) } : {}), buyer_phone_hash: phoneHash, buyer_phone_last2: phone.slice(-2), google_sub_hash: googleHash, device_fp_hash: fpHash, risk_level: risk.level, risk_score: risk.score, otp_done: 0 };
    if (needOtp) { if (set.buyer_name) await ctx.db.run("UPDATE vf_orders SET buyer_name=?, buyer_name_src=?, buyer_name_latin=? WHERE id=? AND buyer_name IS NULL", set.buyer_name, set.buyer_name_src, set.buyer_name_latin ?? null, o.id); await ctx.db.run("UPDATE vf_orders SET buyer_phone_hash=?, buyer_phone_last2=?, google_sub_hash=?, device_fp_hash=?, risk_level=?, risk_score=?, updated_at=? WHERE id=? AND state='CREATED'", phoneHash, phone.slice(-2), googleHash, fpHash, risk.level, risk.score, ctx.now(), o.id); await sendOtpSafe(o, phone); return ok({ state: "CREATED", otp_required: true, risk_level: risk.level }); }
    const t = await transitionFrom(ctx, o.id, "CREATED", "IDENTITY_CHECKED", { reason: "identity_ok", source: "buyer", set: { ...set, identity_at: ctx.now(), otp_done: 1 } });
    return ok({ state: t.ok ? "IDENTITY_CHECKED" : (t.order?.state ?? o.state), otp_required: false, risk_level: risk.level });
    async function sendOtpSafe(order, ph) { const fresh = await loadOrder(ctx, order.id); await sendOtp(ctx, fresh, ph); }
  });
  r.post("/v1/pay/:token/otp/send", { auth: "public" }, async (req) => {
    const { o } = await load(req); requireState(o, "CREATED"); if (!o.buyer_phone_hash) throw new HttpError(409, "identity_first", "أدخل رقم الهاتف أولاً");
    const phone = await resendTarget(ctx, o); if (!phone) throw new HttpError(409, "identity_first", "أعد إدخال الهاتف"); return ok(await sendOtp(ctx, o, phone));
  });
  r.post("/v1/pay/:token/otp/verify", { auth: "public" }, async (req) => {
    const { o } = await load(req); requireState(o, "CREATED"); await verifyOtp(ctx, o, req.json().code);
    const t = await transitionFrom(ctx, o.id, "CREATED", "IDENTITY_CHECKED", { reason: "identity_otp_ok", source: "buyer", set: { identity_at: ctx.now(), otp_done: 1 } }); return ok({ verified: true, state: t.order?.state ?? o.state });
  });
  r.get("/v1/pay/:token/challenge", { auth: "public" }, async (req) => { const { o } = await load(req); requireState(o, "IDENTITY_CHECKED"); return ok(await currentChallenge(ctx, o, await sys(ctx, "challenge_max_attempts"))); });
  r.post("/v1/pay/:token/challenge", { auth: "public" }, async (req) => {
    const { o } = await load(req); requireState(o, "IDENTITY_CHECKED"); const max = await sys(ctx, "challenge_max_attempts"), res = await answerChallenge(ctx, o, String(req.json().option_id ?? ""));
    if (res.correct) { const t = await transitionFrom(ctx, o.id, "IDENTITY_CHECKED", "DEAL_MATCHED", { reason: "deal_matched", source: "buyer", set: { matched_at: ctx.now(), challenge_attempts: res.attempt } }); return ok({ matched: true, state: t.order?.state ?? "DEAL_MATCHED" }); }
    await ctx.db.run("INSERT INTO vf_fraud_events (at,order_id,merchant_id,kind,severity,detail) VALUES (?,?,?,?,?,?)", ctx.now(), o.id, o.merchant_id, "deal_mismatch", "warn", JSON.stringify({ attempt: res.attempt }));
    await observe(ctx, o, "challenge_fail", o.buyer_phone_hash);
    const retry = res.attempt < max && o.risk_level !== "high";
    if (retry) { await ctx.db.run("UPDATE vf_orders SET challenge_attempts=?, updated_at=? WHERE id=?", res.attempt, ctx.now(), o.id); return ok({ matched: false, retry: true }); }
    await transitionFrom(ctx, o.id, "IDENTITY_CHECKED", "REJECTED", { reason: "deal_mismatch", source: "buyer", set: { challenge_attempts: res.attempt } }); return ok({ matched: false, retry: false, state: "REJECTED" });
  });
  /* كشف بيانات الدفع: لا يتم إلا بعد DEAL_MATCHED. الاستدعاء المتكرر بالوسيلة نفسها يعيد النتيجة نفسها (لا إعادة توليد). */
  r.post("/v1/pay/:token/method", { auth: "public" }, async (req) => {
    const { o } = await load(req), method = String(req.json().method ?? ""), methods = jsonParse(o.methods, []);
    if (!["baridimob", "ccp"].includes(method) || !methods.includes(method)) throw new HttpError(400, "validation_error", "وسيلة دفع غير متاحة");
    const liveReq = !!(await sys(ctx, "ccp_live_required"));
    if (o.state === "PAYMENT_PENDING") { if (o.method !== method) throw new HttpError(409, "method_locked", "تم اختيار وسيلة أخرى"); return ok({ ...payInfo(o, { live: liveReq }), state: o.state }); }
    if (o.state !== "DEAL_MATCHED") throw new HttpError(403, "deal_not_matched", "لا تُكشف بيانات الدفع قبل مطابقة الصفقة");
    // CCP: لا إيداع باسم طرف ثالث ← يجب أن نعرف اسم صاحب الطلب وإملاءه اللاتيني قبل كشف بيانات الدفع
    let nameSet = {}; if (method === "ccp") nameSet = resolveBuyerNames(o, req.json());
    const now = ctx.now(), deadline = method === "baridimob" ? now + (await sys(ctx, "proof_window_min")) * 60 : now + (await sys(ctx, "ccp_window_hours")) * 3600;
    for (let i = 0; i < 6; i++) {
      const code = method === "ccp" && !liveReq ? `${randString(1, "ACDEFGHJKMNPRSTUVWXY")}-${String(100 + Math.floor(Math.random() * 900))}`.toUpperCase() : null;
      try { const cur = await loadOrder(ctx, o.id), t = await transition(ctx, cur, "PAYMENT_PENDING", { reason: "payment_details_revealed", source: "buyer", set: { method, pending_at: now, proof_deadline: deadline, ccp_code: code, ...nameSet } }); if (!t.ok) { const f = await loadOrder(ctx, o.id); if (f.state === "PAYMENT_PENDING" && f.method === method) return ok({ ...payInfo(f, { live: liveReq }), state: f.state }); throw new HttpError(409, "conflict", "تعارض؛ أعد المحاولة"); } return ok({ ...payInfo(t.order, { live: liveReq }), state: "PAYMENT_PENDING" }); }
      catch (e) { if (DB.isUnique(e) && method === "ccp") continue; throw e; }
    }
    throw new HttpError(503, "code_unavailable", "تعذر توليد رمز الطلب");
  });
  r.post("/v1/pay/:token/ccp-proof", { auth: "public", raw: true }, async (req) => {
    const { o } = await load(req); if (await sys(ctx, "ccp_live_required")) throw new HttpError(409, "live_required", "إثبات CCP يتم بالتصوير الحي المباشر داخل الأداة"); await ctx.limit("ccp:" + o.id, 6, 3600); if (o.method !== "ccp") throw new HttpError(409, "wrong_method", "هذه الجلسة ليست CCP"); requireState(o, "PAYMENT_PENDING");
    const max = await sys(ctx, "max_image_bytes"), u8 = req.bytes; if (!u8.length || u8.length > max) throw new HttpError(413, "image_size", `حجم الصورة غير مقبول (حتى ${Math.floor(max / 1e6)}MB)`);
    const ct = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase(), magicOk = (u8[0] === 0xff && u8[1] === 0xd8) || (u8[0] === 0x89 && u8[1] === 0x50) || (u8[0] === 0x52 && u8[8] === 0x57);
    if (!["image/jpeg", "image/png", "image/webp"].includes(ct) || !magicOk) throw new HttpError(415, "image_type", "صورة JPEG/PNG/WebP فقط");
    if (ctx.now() > o.proof_deadline) throw new HttpError(410, "expired", "انتهت مهلة الدفع");
    const out = await processCcpProof(ctx, o, u8, ct); const fresh = await loadOrder(ctx, o.id); return ok({ state: fresh.state, outcome: out.outcome, reasons: out.reasons?.map(PUBLIC_REASON) ?? [] });
  });
  /* ── إثبات CCP الحي: الرمز يُنشأ عند الضغط على «دفعت في البريد ولدي الوصل الآن» فقط، ثم ثلاثة إطارات متتالية ثم تحليل واحد ── */
  r.post("/v1/pay/:token/ccp/live/start", { auth: "public" }, async (req) => { const { o } = await load(req); return ok(await startLive(ctx, o, { restart: req.json().restart === true })); });
  r.get("/v1/pay/:token/ccp/live", { auth: "public" }, async (req) => { const { o } = await load(req); return ok({ session: await currentLive(ctx, o), state: o.state }); });
  r.post("/v1/pay/:token/ccp/live/:sid/frame/:idx", { auth: "public", raw: true }, async (req) => {
    const { o } = await load(req); await ctx.limit("ccpf:" + o.id, 40, 3600);
    return ok(await acceptFrame(ctx, o, String(req.params.sid), +req.params.idx, req.bytes, { stream: req.headers["x-vf-stream"], device: req.headers["x-vf-device"] ? decodeURIComponent(String(req.headers["x-vf-device"])).slice(0, 160) : "", offset: req.headers["x-vf-offset"], quality: req.headers["x-vf-quality"] ? decodeURIComponent(String(req.headers["x-vf-quality"])).slice(0, 600) : "{}" }));
  });
  r.post("/v1/pay/:token/ccp/live/:sid/analyze", { auth: "public" }, async (req) => {
    const { o } = await load(req); await ctx.limit("ccpa:" + o.id, 12, 3600); const v = await analyzeLive(ctx, o, String(req.params.sid)), fresh = await loadOrder(ctx, o.id);
    return ok({ session: { ...v, result: v.result ? { ...v.result, reasons: (v.result.reasons ?? []).map(PUBLIC_REASON) } : null }, state: fresh.state });
  });
  r.post("/v1/pay/:token/appeal", { auth: "public" }, async (req) => {
    const { o } = await load(req); await ctx.limit("appeal:" + o.id, 3, 86400); const msg = sanitizeText(req.json().message, 500); if (msg.length < 5) throw new HttpError(400, "validation_error", "اكتب رسالة الاعتراض");
    await ctx.db.run("INSERT INTO vf_appeals (order_id,message,created_at) VALUES (?,?,?)", o.id, msg, ctx.now()); await ctx.db.run("UPDATE vf_risk_list SET appeal_status='open' WHERE appeal_status='none' AND status='active' AND ((kind='phone' AND value_hash=?) OR (kind='device' AND value_hash=?))", o.buyer_phone_hash ?? "-", o.device_fp_hash ?? "-"); return ok({ ok: true });
  });
}
