import { HttpError } from "../lib/http.js";
import { TRANSITIONS, EXPIRY_EXEMPT, assuranceOf, canTransition } from "./states.js";
import { sys } from "./ctx.js";
import { CATEGORY_KEYS } from "../antiscam/catalog.js";
import { jsonParse, minorToDzd, randHex, randString, randToken, readAmount, safeReturnUrl, sanitizeText, clampInt, randInt, sha256Hex } from "../lib/util.js";
import { validateFullName } from "../ccp/forensics/names.js";

const EVENT_TYPES = { TRANSFER_CONFIRMED: "payment.transfer_confirmed", SETTLEMENT_VERIFIED: "payment.settlement_verified", REJECTED: "payment.rejected", EXPIRED: "payment.expired", REVIEW_REQUIRED: "payment.review_required" };
const SETTABLE = new Set(["method", "state_reason", "risk_level", "risk_score", "buyer_phone_hash", "buyer_phone_last2", "google_sub_hash", "device_fp_hash", "otp_done", "challenge_attempts", "proof_attempts", "proof_deadline", "proof_level", "txid_hash", "transfer_at", "identity_at", "matched_at", "pending_at", "proof_at", "confirmed_at", "settled_at", "mail_token", "ccp_code", "session_expires_at", "buyer_name", "buyer_name_latin", "buyer_name_src"]);

export const loadOrder = (ctx, id) => ctx.db.one("SELECT * FROM vf_orders WHERE id=?", id);
export async function loadByToken(ctx, token) { if (typeof token !== "string" || token.length < 20 || token.length > 80) return null; return ctx.db.one("SELECT * FROM vf_orders WHERE pay_token_hash=?", await ctx.h("pay", token)); }

/** بيانات المستفيد الحالية (للـWebhook): لا تتضمن حقولاً غير لازمة */
const payee = (o) => (o.method === "ccp" ? { ccp_number: jsonParse(o.ccp_snapshot, {}).ccp_number ?? null } : o.method === "baridimob" ? { rip: jsonParse(o.rip_snapshot, {}).rip ?? null } : {});
export function webhookData(o, extra = {}) {
  return { payment_id: o.id, external_ref: o.external_ref, state: o.state, state_reason: o.state_reason ?? null, proof_level: o.proof_level ?? null, amount_minor: o.amount_minor, amount_dzd: minorToDzd(o.amount_minor), currency: o.currency, method: o.method,
    payee: payee(o), transfer: { txid_hash: o.txid_hash ?? null, transfer_at: o.transfer_at ?? null }, merchant_id: o.merchant_id, ...extra };
}

/**
 * انتقال ذرّي بتفاؤل التزامن: UPDATE مشروط بـ(state, seq) ثم أوامر إضافية وسجل الحدث وصندوق الـWebhook مشروطة بأن seq الجديد هو الحالي.
 * الكل في batch واحد (معاملة D1)؛ فالفشل في أي أمر (مثل UNIQUE لمعرف المعاملة) يتراجع عن الانتقال كاملاً.
 * يرجع { ok:true, order } أو { ok:false, conflict:true } إن سبقه طلب آخر.
 * extras: [[sql, ...args]] تُنفَّذ فقط إن نجح الانتقال: ابنِها بالمساعد guarded(sql…) أدناه.
 */
export async function transition(ctx, order, to, { reason = null, source = "system", detail = null, set = {}, extras = [] } = {}) {
  if (!canTransition(order.state, to)) throw new HttpError(409, "illegal_transition", `انتقال غير مسموح: ${order.state} → ${to}`);
  const cols = Object.keys(set); for (const c of cols) if (!SETTABLE.has(c)) throw new Error("unsettable_column:" + c);
  const now = ctx.now(), newSeq = order.seq + 1, stateReason = "state_reason" in set ? set.state_reason : reason;
  const merged = { ...order, ...set, state: to, state_reason: stateReason, seq: newSeq };
  const wh = EVENT_TYPES[to] ? await ctx.db.one("SELECT 1 AS x FROM vf_webhooks WHERE merchant_id=?", order.merchant_id) : null;
  const guard = "EXISTS (SELECT 1 FROM vf_orders WHERE id=? AND seq=?)";
  const stmts = [
    [`UPDATE vf_orders SET state=?, seq=seq+1, updated_at=?, state_reason=?${cols.filter((c) => c !== "state_reason").map((c) => `, ${c}=?`).join("")} WHERE id=? AND state=? AND seq=?`, to, now, stateReason, ...cols.filter((c) => c !== "state_reason").map((c) => set[c]), order.id, order.state, order.seq],
    ...extras.map(([sql, ...a]) => [sql.replace("{GUARD}", guard), ...a.map((x) => (x === "{ID}" ? order.id : x === "{SEQ}" ? newSeq : x))]),
    [`INSERT INTO vf_order_events (order_id,at,from_state,to_state,reason,source,detail) SELECT ?,?,?,?,?,?,? WHERE ${guard}`, order.id, now, order.state, to, stateReason, source, detail == null ? null : JSON.stringify(detail).slice(0, 1500), order.id, newSeq],
  ];
  if (wh) { const evId = "evt_" + randHex(12), type = EVENT_TYPES[to]; stmts.push([`INSERT INTO vf_outbox (merchant_id,event_id,type,payload,state,attempts,next_at,created_at) SELECT ?,?,?,?,'pending',0,?,? WHERE ${guard}`, order.merchant_id, evId, type, JSON.stringify({ id: evId, type, created_at: now, data: webhookData(merged) }), now, now, order.id, newSeq]); }
  const res = await ctx.db.batch(stmts);
  if (!res[0].changes) return { ok: false, conflict: true };
  return { ok: true, order: merged };
}
/** مساعد: يعيد المحاولة على التعارض (قراءة حديثة ← محاولة) ويتحقق أن الحالة الحالية ضمن `from` */
export async function transitionFrom(ctx, id, from, to, opts = {}) {
  const froms = Array.isArray(from) ? from : [from];
  for (let i = 0; i < 4; i++) {
    const o = await loadOrder(ctx, id); if (!o) return { ok: false, missing: true };
    if (!froms.includes(o.state)) return { ok: false, wrongState: true, order: o };
    const r = await transition(ctx, o, to, opts); if (r.ok) return r; if (!r.conflict) return r;
  }
  return { ok: false, conflict: true };
}
export const guarded = (sql, ...args) => [sql, ...args, "{ID}", "{SEQ}"];

/** إنشاء طلب دفع (من لوحة التاجر أو واجهة المحوّل). idemKey يمنع التكرار؛ external_ref فريد لكل تاجر. */
export async function createOrder(ctx, merchant, b, { idemKey = null, source = "merchant" } = {}) {
  if (merchant.status !== "active") throw new HttpError(403, "merchant_suspended", "حساب التاجر موقوف");
  const title = sanitizeText(b.title, 120); if (title.length < 2) throw new HttpError(400, "validation_error", "title مطلوب (2–120 حرفاً)", { title: "required" });
  const buyerLabel = sanitizeText(b.buyer_label || b.title, 60) || title.slice(0, 60);
  if (b.category != null && b.category !== "" && !CATEGORY_KEYS.includes(b.category)) throw new HttpError(400, "validation_error", "فئة السلعة غير معروفة", { category: "invalid" });
  const category = CATEGORY_KEYS.includes(b.category) ? b.category : "other";
  const amount = readAmount(b); if (!amount) throw new HttpError(400, "validation_error", "المبلغ غير صالح (amount_dzd بخانتين عشريتين كحد أقصى)", { amount: "invalid" });
  const methods = Array.isArray(b.methods) && b.methods.length ? [...new Set(b.methods)].filter((m) => m === "baridimob" || m === "ccp") : ["baridimob", "ccp"]; if (!methods.length) throw new HttpError(400, "validation_error", "methods: baridimob|ccp");
  const returnUrl = b.return_url ? (safeReturnUrl(b.return_url) ? String(b.return_url).slice(0, 500) : (() => { throw new HttpError(400, "validation_error", "return_url غير صالح"); })()) : null;
  // اسم صاحب الطلب (اختياري من التاجر): هو مرجع مطابقة المودِع على وصل CCP؛ يُسجَّل مصدره
  let buyerName = null, buyerLatin = null, buyerSrc = null;
  if (b.buyer_name != null && String(b.buyer_name).trim() !== "") { const v = validateFullName(sanitizeText(b.buyer_name, 80)); if (!v.ok) throw new HttpError(400, "validation_error", "buyer_name غير صالح (اسم كامل بحروف عربية أو لاتينية فقط)", { buyer_name: v.reason }); buyerName = sanitizeText(b.buyer_name, 80); buyerSrc = "merchant"; if (v.script === "lat") buyerLatin = buyerName; }
  const externalRef = b.external_ref == null ? null : sanitizeText(b.external_ref, 80) || null;
  const metadata = b.metadata && typeof b.metadata === "object" && !Array.isArray(b.metadata) ? JSON.stringify(b.metadata).slice(0, 1000) : "{}";
  if (merchant.entitled === 0) throw new HttpError(402, "subscription_required", "لا يوجد اشتراك فعّال في SABYOR Verify؛ فعّله من صفحة SABYOR Apps");
  const plan = merchant.plan_id ? await ctx.db.one("SELECT * FROM vf_plans WHERE id=?", merchant.plan_id) : null;
  const m = jsonParse(merchant.settings, {}), ttlMin = clampInt(b.session_ttl_min ?? m.session_ttl_min, 60, 5, 1440);
  if (plan && !plan.ccp_allowed && methods.includes("ccp")) { methods.splice(methods.indexOf("ccp"), 1); if (!methods.length) throw new HttpError(403, "plan_no_ccp", "باقتك لا تتضمن CCP"); }
  // حسابات المستفيد (لقطة مجمَّدة)
  let rip = null, ccp = null, holder = "";
  const pickAcc = async (type) => { const id = b.account_id ? +b.account_id : null; const row = id ? await ctx.db.one("SELECT * FROM vf_accounts WHERE id=? AND merchant_id=? AND type=? AND status='active'", id, merchant.id, type) : await ctx.db.one("SELECT * FROM vf_accounts WHERE merchant_id=? AND type=? AND status='active' ORDER BY is_default DESC, id LIMIT 1", merchant.id, type); return row; };
  if (methods.includes("baridimob")) { const a = await pickAcc("rip"); if (a) { rip = { rip: a.rip, holder_name: a.holder_name }; holder = a.holder_name; } else methods.splice(methods.indexOf("baridimob"), 1); }
  if (methods.includes("ccp")) { const a = await pickAcc("ccp"); if (a) { ccp = { ccp_number: a.ccp_number, ccp_key: a.ccp_key, holder_name: a.holder_name }; holder = holder || a.holder_name; } else methods.splice(methods.indexOf("ccp"), 1); }
  if (!methods.length) throw new HttpError(409, "no_payment_account", "أضف حساب RIP أو CCP أولاً");
  // الاستهلاك والحدود: فترة الاشتراك الحالية
  const limit = merchant.ops_limit_override ?? plan?.ops_limit ?? 0;
  const now = ctx.now(), period = await currentPeriod(ctx, merchant);
  if (limit > 0) { const used = await ctx.db.val("SELECT COUNT(*) FROM vf_usage WHERE merchant_id=? AND period_start=?", merchant.id, period.start); if (used >= limit) throw new HttpError(402, "limit_reached", "بلغت حد العمليات في باقتك", { limit }); }
  const id = "pay_" + randHex(10), token = randToken(32), tokenHash = await ctx.h("pay", token);
  const mailToken = methods.includes("baridimob") ? randString(10) : null;
  const row = [id, merchant.id, externalRef, title, buyerLabel, category, sanitizeText(b.description, 300), amount, JSON.stringify(methods), tokenHash, mailToken, rip ? JSON.stringify(rip) : null, ccp ? JSON.stringify(ccp) : null, holder, returnUrl, metadata, now + ttlMin * 60, now, now, buyerName, buyerLatin, buyerSrc];
  const stmts = [
    ["INSERT INTO vf_orders (id,merchant_id,external_ref,title,buyer_label,category,description,amount_minor,methods,pay_token_hash,mail_token,rip_snapshot,ccp_snapshot,holder_name,return_url,metadata,session_expires_at,created_at,updated_at,buyer_name,buyer_name_latin,buyer_name_src) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", ...row],
    ["INSERT INTO vf_usage (merchant_id,order_id,period_start,at) VALUES (?,?,?,?)", merchant.id, id, period.start, now],
    ["INSERT INTO vf_order_events (order_id,at,from_state,to_state,reason,source,detail) VALUES (?,?,?,?,?,?,?)", id, now, null, "CREATED", "created", source, null],
  ];
  try { await ctx.db.batch(stmts); }
  catch (e) {
    if (externalRef && /vf_orders.*external_ref|external_ref/i.test(String(e?.message))) { const ex = await ctx.db.one("SELECT * FROM vf_orders WHERE merchant_id=? AND external_ref=?", merchant.id, externalRef); if (ex) throw new HttpError(409, "duplicate_external_ref", "external_ref مستخدم", { payment_id: ex.id }); }
    throw e;
  }
  return { order: await loadOrder(ctx, id), pay_token: token, pay_url: `${ctx.cfg.PUBLIC_URL}/pay/#${token}` };
}
export async function currentPeriod(ctx, merchant) {
  const now = ctx.now(), s = await ctx.db.one("SELECT * FROM vf_subscriptions WHERE merchant_id=? AND status='active' AND period_start<=? AND period_end>? ORDER BY id DESC LIMIT 1", merchant.id, now, now);
  if (s) return { start: s.period_start, end: s.period_end };
  const d = new Date(now * 1000), start = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000), end = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000); return { start, end };
}

/** انتهاء المهلات (cron): الجلسات قبل الكشف تنتهي بـsession_expires_at، وبعد الكشف بـproof_deadline؛ ما استُلم له إثبات لا يُلغى. */
export async function expireDue(ctx, limit = 200) {
  const now = ctx.now(); let n = 0;
  const rows = await ctx.db.all("SELECT id,state FROM vf_orders WHERE ((state IN ('CREATED','IDENTITY_CHECKED','DEAL_MATCHED') AND session_expires_at<=?) OR (state='PAYMENT_PENDING' AND proof_deadline IS NOT NULL AND proof_deadline<=?)) LIMIT ?", now, now, limit);
  for (const r of rows) { if (EXPIRY_EXEMPT.includes(r.state)) continue; const t = await transitionFrom(ctx, r.id, r.state, "EXPIRED", { reason: r.state === "PAYMENT_PENDING" ? "proof_window_elapsed" : "session_expired", source: "cron" }); if (t.ok) n++; }
  return n;
}

/** تسلسل العرض: للتاجر (كامل) وللمشتري (محدود، بلا بيانات دفع قبل الكشف) */
export function merchantView(o) {
  return { buyer_name: o.buyer_name ?? null, buyer_name_latin: o.buyer_name_latin ?? null, buyer_name_src: o.buyer_name_src ?? null, id: o.id, external_ref: o.external_ref, title: o.title, buyer_label: o.buyer_label, category: o.category, description: o.description, amount_minor: o.amount_minor, amount_dzd: minorToDzd(o.amount_minor), currency: o.currency, methods: jsonParse(o.methods, []), method: o.method, ccp_code: o.ccp_code ?? null, expires_at: o.proof_deadline ?? o.session_expires_at ?? null,
    state: o.state, state_reason: o.state_reason, proof_level: o.proof_level, assurance: assuranceOf(o.state, o.proof_level), risk_level: o.risk_level, buyer_phone_last2: o.buyer_phone_last2, return_url: o.return_url, metadata: jsonParse(o.metadata, {}),
    txid_hash: o.txid_hash, transfer_at: o.transfer_at, session_expires_at: o.session_expires_at, proof_deadline: o.proof_deadline, created_at: o.created_at, updated_at: o.updated_at, identity_at: o.identity_at, matched_at: o.matched_at, pending_at: o.pending_at, proof_at: o.proof_at, confirmed_at: o.confirmed_at, settled_at: o.settled_at, seller_ack_at: o.seller_ack_at ?? null, statuses: receiptStatuses(o) };
}
/** ثلاثة مفاهيم منفصلة لا تُخلط: تحقق الإثبات ≠ ثبوت وصول المال ≠ إقرار التاجر. التحقق البصري/البريدي لا يعني أن المال دخل الحساب. */
export const receiptStatuses = (o) => ({ receipt_verified: ["TRANSFER_CONFIRMED", "SETTLEMENT_VERIFIED"].includes(o.state), funds_settled: o.state === "SETTLEMENT_VERIFIED" || (!!o.settled_at && o.state === "SETTLEMENT_VERIFIED"), seller_acknowledged: !!o.seller_ack_at });
export const TRANSITION_TABLE = TRANSITIONS;
