// =====================================================================
//  DEV ONLY — SABYOR Verify UI mock server.
//  Canned in-memory data implementing enough of docs/API.md to drive the
//  three web front-ends (pay / merchant / admin) from the same origin.
//  NEVER deploy or reference this file from the pages. No real data here.
//
//  Run:   node platform/verify/web/dev-mock.mjs        (PORT=8787 by default)
//  Env:   MOCK_NO_ADMIN=1  -> start without an admin (to test /admin/bootstrap)
//         CONFIRM_MS=6000  -> delay before BaridiMob auto-confirms
// =====================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const WEB = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const CONFIRM_MS = Number(process.env.CONFIRM_MS || 6000);
const now = () => Math.floor(Date.now() / 1000);
const rid = (p, n = 8) => p + crypto.randomBytes(n).toString('hex').slice(0, n);
const tok = (name) => (name + '-').padEnd(43, 'x');

/* ------------------------------------------------------------- seed data */
const db = {
  users: [
    { id: 'u1', email: 'demo@merchant.test', password: 'demo1234', role: 'merchant', merchant_id: 'm1' },
    { id: 'u2', email: 'rim@merchant.test', password: 'demo1234', role: 'merchant', merchant_id: 'm2' },
  ],
  merchants: [
    { id: 'm1', name: 'متجر النور للإلكترونيات', email: 'demo@merchant.test', status: 'active', plan_id: 'plan_pro', sms_layer: true, created_at: now() - 86400 * 40, limits: { ops_per_month: 500, api_keys: 5 }, ops_count: 128 },
    { id: 'm2', name: 'مكتبة الأمل', email: 'rim@merchant.test', status: 'active', plan_id: 'plan_free', sms_layer: false, created_at: now() - 86400 * 12, limits: { ops_per_month: 50, api_keys: 1 }, ops_count: 31 },
    { id: 'm3', name: 'عطور الصحراء', email: 'sahara@merchant.test', status: 'suspended', plan_id: 'plan_free', sms_layer: false, created_at: now() - 86400 * 5, limits: { ops_per_month: 50, api_keys: 1 }, ops_count: 4 },
  ],
  plans: [
    { id: 'plan_free', name: 'مجاني', price_dzd: '0.00', ops_limit: 50, features: { sms_layer: false, ccp: true }, active: true },
    { id: 'plan_pro', name: 'احترافي', price_dzd: '2900.00', ops_limit: 500, features: { sms_layer: true, ccp: true }, active: true },
    { id: 'plan_biz', name: 'أعمال', price_dzd: '9900.00', ops_limit: 5000, features: { sms_layer: true, ccp: true }, active: true },
  ],
  accounts: [
    { id: 'acc1', merchant_id: 'm1', type: 'rip', label: 'حساب بريدي موب الرئيسي', rip: '00799999000123456789', holder_name: 'محمد الأمين بن علي', is_default: true },
    { id: 'acc2', merchant_id: 'm1', type: 'ccp', label: 'CCP المتجر', ccp_number: '0012345678', ccp_key: '42', holder_name: 'محمد الأمين بن علي', is_default: false },
  ],
  apiKeys: [{ id: 'key1', merchant_id: 'm1', name: 'متجر ووكومرس', prefix: 'vk_live_a1b2c3', created_at: now() - 86400 * 9, last_used_at: now() - 3600 }],
  devices: [{ id: 'dev1', merchant_id: 'm1', name: 'هاتف المتجر (Samsung A14)', paired_at: now() - 86400 * 6, last_seen_at: now() - 120, app_version: '1.2.0', status: 'active' }],
  smsEvents: [
    { id: 'sms1', merchant_id: 'm1', device_id: 'dev1', amount_minor: 450000, sms_at: Date.now() - 3600e3, status: 'matched', matched_payment_id: 'pay_seed07', kind: 'eccp_credit' },
    { id: 'sms2', merchant_id: 'm1', device_id: 'dev1', amount_minor: 120000, sms_at: Date.now() - 1800e3, status: 'ambiguous', kind: 'eccp_credit', candidates: [{ id: 'pay_seed03', title: 'سماعات لاسلكية', amount_dzd: '1200.00' }, { id: 'pay_seed04', title: 'كابل شحن سريع', amount_dzd: '1200.00' }] },
  ],
  risk: [
    { id: 'rk1', kind: 'phone', value_masked: '0551****67', severity: 'watch', source: 'auto: محاولات مطابقة فاشلة', reason: 'ثلاث إجابات خاطئة متتالية', created_at: now() - 86400 * 2, expires_at: now() + 86400 * 5, appeal_status: 'none', active: true },
    { id: 'rk2', kind: 'device', value_masked: 'fp:9a3c…e21', severity: 'block', source: 'admin', reason: 'إعادة استخدام بريد إثبات', created_at: now() - 86400 * 8, expires_at: null, appeal_status: 'open', active: true },
  ],
  appeals: [
    { id: 'ap1', source: 'buyer', payment_id: 'pay_seed05', merchant_name: 'متجر النور للإلكترونيات', message: 'أنا المشتري الفعلي وأخطأت في اختيار السلعة، أرجو إعادة فتح الطلب.', created_at: now() - 7200, status: 'open' },
    { id: 'ap2', source: 'risk', payment_id: null, merchant_name: '—', message: 'أطلب رفع المراقبة عن جهازي.', created_at: now() - 86400, status: 'resolved', resolution: 'accepted' },
  ],
  reuse: [{ id: 'ru1', at: now() - 5400, kind: 'txid_hash', payment_id: 'pay_seed06', original_payment_id: 'pay_seed01', merchant_id: 'm1', detail: 'نفس معرّف العملية استُخدم لطلب آخر' }],
  fraud: [
    { id: 'fr1', at: now() - 4000, kind: 'amount_mismatch', severity: 'medium', payment_id: 'pay_seed06', detail: 'المبلغ في الإثبات لا يطابق الطلب' },
    { id: 'fr2', at: now() - 90000, kind: 'third_party_pattern', severity: 'high', payment_id: 'pay_seed05', detail: 'فشل مطابقة الصفقة 3 مرات' },
  ],
  settings: {
    mail_domain: 'mail.sabyor-verify.test',
    trusted_dkim_domains: ['bpost.dz', 'mail.baridimob.dz'],
    sender_patterns: ['no-reply@baridimob.dz', 'notification@bpost.dz'],
    thresholds: { max_amount_dzd: 500000, otp_resend_seconds: 60, ocr_min_confidence: 0.82, proof_window_min: 15 },
    require_dkim: true,
    notes: 'قيم تجريبية للاختبار فقط',
  },
  audit: Array.from({ length: 45 }, (_, i) => ({ id: 'au' + i, at: now() - i * 1700, actor: i % 3 ? 'admin@sabyor.test' : 'system', action: ['merchant.update', 'plan.update', 'risk.create', 'appeal.resolve', 'settings.update'][i % 5], target: ['m1', 'plan_pro', 'rk1', 'ap1', 'settings'][i % 5], detail: 'تغيير تجريبي رقم ' + i })),
  sessions: new Map(),
  payments: [],
  adminBootstrapped: !process.env.MOCK_NO_ADMIN,
};
if (db.adminBootstrapped) db.users.push({ id: 'u0', email: 'admin@sabyor.test', password: 'admin1234', role: 'admin', merchant_id: null });

const CATS = ['سلعة', 'خدمة', 'اشتراك'];
function mkPayment(o) {
  const t = now() - (o.age || 600);
  const p = Object.assign({
    id: o.id || rid('pay_'), merchant_id: 'm1', title: 'منتج', amount_minor: 150000, currency: 'DZD', state: 'CREATED', method: null,
    buyer_label: null, external_ref: null, category: 'سلعة', created_at: t, updated_at: t, expires_at: t + 3600, proof_level: null, assurance: null,
    order_code: null, token: tok('t' + (o.id || rid(''))), flags: { phone_done: false, otp_done: false, challenge_done: false, otp_required: false },
    events: [], proofs: [], checks: [], sms: null, state_reason: null, pay: null, chal: null, return_url: null,
  }, o);
  p.amount_dzd = (p.amount_minor / 100).toFixed(2);
  if (!p.events.length) p.events = [{ at: p.created_at, type: 'payment.created', actor: 'merchant', detail: 'تم إنشاء الطلب' }];
  return p;
}
const ev = (p, type, detail, actor = 'system') => { p.events.push({ at: now(), type, actor, detail }); p.updated_at = now(); };
const T = (s) => now() - s;
const seed = [
  mkPayment({ id: 'pay_seed01', title: 'هاتف Redmi Note 12', amount_minor: 4500000, state: 'SETTLEMENT_VERIFIED', method: 'baridimob', proof_level: 'transfer_email', assurance: 'settlement_verified', age: 86400 * 3, buyer_label: 'كريم ب.', external_ref: 'WC-1042',
    txid_hash: 'a91f0c33be7d', proof_received_at: T(86400 * 3 - 300), transfer_confirmed_at: T(86400 * 3 - 330),
    sms: { matched: true, amount_minor: 4500000, sms_at: T(86400 * 3 - 600) * 1000, device_name: 'هاتف المتجر (Samsung A14)' },
    checks: [{ code: 'dkim', label: 'توقيع DKIM للبريد', passed: true, detail: 'bpost.dz' }, { code: 'amount', label: 'مطابقة المبلغ', passed: true, detail: '45000.00 دج' }, { code: 'rip', label: 'مطابقة الحساب المستفيد', passed: true }, { code: 'reuse', label: 'عدم إعادة استخدام المعرّف', passed: true }],
    proofs: [{ id: 'pr1', kind: 'transfer_email', received_at: T(86400 * 3 - 300), status: 'accepted' }] }),
  mkPayment({ id: 'pay_seed02', title: 'حقيبة جلدية', amount_minor: 780000, state: 'TRANSFER_CONFIRMED', method: 'baridimob', proof_level: 'transfer_email', assurance: 'transfer_verified', age: 7200, buyer_label: 'سارة م.', txid_hash: '77ce19ab02f1', proof_received_at: T(6800), transfer_confirmed_at: T(6760),
    checks: [{ code: 'dkim', label: 'توقيع DKIM للبريد', passed: true }, { code: 'amount', label: 'مطابقة المبلغ', passed: true }], proofs: [{ id: 'pr2', kind: 'transfer_email', received_at: T(6800), status: 'accepted' }] }),
  mkPayment({ id: 'pay_seed03', title: 'سماعات لاسلكية', amount_minor: 120000, state: 'PAYMENT_PENDING', method: 'baridimob', age: 900 }),
  mkPayment({ id: 'pay_seed04', title: 'كابل شحن سريع', amount_minor: 120000, state: 'PAYMENT_PENDING', method: 'ccp', age: 1500, order_code: 'B-318' }),
  mkPayment({ id: 'pay_seed05', title: 'ساعة ذكية', amount_minor: 1990000, state: 'REJECTED', state_reason: 'فشلت مطابقة الصفقة بعد 3 محاولات', age: 86400, events: [{ at: T(86400), type: 'payment.created', actor: 'merchant', detail: 'تم إنشاء الطلب' }, { at: T(86300), type: 'challenge.failed', actor: 'buyer', detail: 'محاولة 3 من 3' }, { at: T(86290), type: 'payment.rejected', actor: 'system', detail: 'مرفوض' }] }),
  mkPayment({ id: 'pay_seed06', title: 'كتاب الطبخ الجزائري', amount_minor: 250000, state: 'REVIEW_REQUIRED', method: 'ccp', proof_level: 'receipt_ocr', age: 4000, order_code: 'B-902', proof_received_at: T(3500),
    checks: [{ code: 'ocr_conf', label: 'ثقة قراءة الوصل', passed: false, detail: '0.61 (الحد 0.82)' }, { code: 'amount', label: 'مطابقة المبلغ', passed: true }, { code: 'reuse', label: 'عدم إعادة استخدام المعرّف', passed: false, detail: 'معرّف مكرّر مع pay_seed01' }],
    proofs: [{ id: 'pr6', kind: 'receipt_image', received_at: T(3500), status: 'needs_review' }] }),
  mkPayment({ id: 'pay_seed07', title: 'طابعة حرارية', amount_minor: 450000, state: 'TRANSFER_CONFIRMED', method: 'ccp', proof_level: 'receipt_ocr', assurance: 'receipt_read', age: 9000, order_code: 'B-441', proof_received_at: T(8800), transfer_confirmed_at: T(8780),
    sms: { matched: true, amount_minor: 450000, sms_at: Date.now() - 3600e3, device_name: 'هاتف المتجر (Samsung A14)' }, proofs: [{ id: 'pr7', kind: 'receipt_image', received_at: T(8800), status: 'accepted' }] }),
  mkPayment({ id: 'pay_seed08', title: 'اشتراك سنوي', amount_minor: 990000, state: 'EXPIRED', age: 86400 * 2, state_reason: 'انتهت صلاحية الجلسة دون دفع' }),
  mkPayment({ id: 'pay_seed09', title: 'علبة عطر', amount_minor: 310000, state: 'VERIFYING', method: 'baridimob', age: 300, proof_received_at: T(100) }),
];
// buyer demo sessions (tokens used by tests): fresh flows
const demo = (name, o) => { const p = mkPayment(Object.assign({ id: 'pay_demo_' + name, token: tok('demo-' + name) }, o)); seed.push(p); return p; };
demo('fresh', { title: 'سماعات لاسلكية', amount_minor: 125000, age: 60 });
demo('ccp', { title: 'حقيبة ظهر', amount_minor: 350050, age: 60 });
demo('full', { title: 'حقيبة ظهر', amount_minor: 350050, age: 60 });
demo('otp', { title: 'ساعة ذكية', amount_minor: 1990000, age: 60, flags: { phone_done: false, otp_done: false, challenge_done: false, otp_required: true } });
demo('fail', { title: 'طقم أواني', amount_minor: 540000, age: 60 });
demo('rejected', { title: 'ساعة ذكية', amount_minor: 1990000, state: 'REJECTED', state_reason: 'فشلت مطابقة الصفقة بعد 3 محاولات.', return_url: 'https://shop.example.test/orders/1' });
demo('expired', { title: 'اشتراك سنوي', amount_minor: 990000, state: 'EXPIRED', return_url: 'https://shop.example.test/orders/2' });
demo('review', { title: 'كتاب', amount_minor: 250000, state: 'REVIEW_REQUIRED', method: 'ccp', proof_level: 'receipt_ocr' });
demo('confirmed', { title: 'حقيبة جلدية', amount_minor: 780000, state: 'TRANSFER_CONFIRMED', method: 'baridimob', proof_level: 'transfer_email', assurance: 'transfer_verified', return_url: 'https://shop.example.test/orders/3' });
demo('confirmed-ocr', { title: 'حقيبة جلدية', amount_minor: 780000, state: 'TRANSFER_CONFIRMED', method: 'ccp', proof_level: 'receipt_ocr', assurance: 'receipt_read' });
demo('settled', { title: 'هاتف', amount_minor: 4500000, state: 'SETTLEMENT_VERIFIED', method: 'baridimob', proof_level: 'transfer_email', assurance: 'settlement_verified' });
db.payments.push(...seed);

/* ------------------------------------------------------------- helpers */
const json = (res, code, body, extra = {}) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra)); res.end(JSON.stringify(body)); };
const err = (res, code, ecode, message, extra) => json(res, code, { error: Object.assign({ code: ecode, message }, extra || {}) });
async function readBody(req, raw) {
  const chunks = []; let n = 0;
  for await (const c of req) { chunks.push(c); n += c.length; if (n > 4 * 1024 * 1024) throw new Error('too_big'); }
  const buf = Buffer.concat(chunks);
  if (raw) return buf;
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { return {}; }
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const sessOf = (req) => db.sessions.get(cookies(req).vf_sid) || null;
const pubPayment = (p) => { const { token, events, proofs, checks, sms, flags, pay, chal, merchant_id, ...rest } = p; return rest; };
const detailPayment = (p) => Object.assign(pubPayment(p), { events: p.events, proofs: p.proofs, checks: p.checks, sms: p.sms || undefined });
const merchantOf = (id) => db.merchants.find((m) => m.id === id);
const planOf = (id) => db.plans.find((p) => p.id === id);
const paginate = (arr, url, key = 'id') => {
  const limit = Math.min(Number(url.searchParams.get('limit') || 20), 100);
  const after = url.searchParams.get('after');
  let start = 0;
  if (after) { const i = arr.findIndex((x) => x[key] === after); start = i >= 0 ? i + 1 : 0; }
  const items = arr.slice(start, start + limit);
  return { items, next: start + limit < arr.length ? items[items.length - 1][key] : null };
};

function advance(p, state, extra = {}) { p.state = state; Object.assign(p, extra); p.updated_at = now(); }
function finishBaridi(p) {
  setTimeout(() => { if (p.state === 'PAYMENT_PENDING') { advance(p, 'PROOF_RECEIVED', { proof_received_at: now() }); ev(p, 'proof.received', 'استُلم بريد الإثبات'); } }, CONFIRM_MS);
  setTimeout(() => { if (p.state === 'PROOF_RECEIVED') { advance(p, 'VERIFYING'); ev(p, 'verify.started', 'بدأ التحقق'); } }, CONFIRM_MS + 2000);
  setTimeout(() => { if (p.state === 'VERIFYING') { advance(p, 'TRANSFER_CONFIRMED', { proof_level: 'transfer_email', assurance: 'transfer_verified', transfer_confirmed_at: now(), txid_hash: crypto.randomBytes(6).toString('hex') }); ev(p, 'payment.transfer_confirmed', 'تم التحقق من إثبات التحويل'); } }, CONFIRM_MS + 4500);
}

/* ------------------------------------------------------------- routes */
const routes = [];
const R = (method, re, fn, opts = {}) => routes.push({ method, re: new RegExp('^' + re + '$'), fn, opts });

// ---- buyer
const byToken = (t) => db.payments.find((p) => p.token === t);
const buyerView = (p) => {
  const m = merchantOf(p.merchant_id);
  return { id: p.id, merchant: { name: m ? m.name : '—' }, title: p.title, amount_minor: p.amount_minor, amount_dzd: p.amount_dzd, currency: 'DZD', state: p.state,
    methods: p.methods || ['baridimob', 'ccp'],
    steps: { turnstile: p.token.startsWith('demo-full') ? { required: true, site_key: '0x4AAAAAAA-dev-sitekey' } : { required: false, site_key: '' }, google: p.token.startsWith('demo-full') ? { required: true, client_id: 'dev.apps.googleusercontent.com' } : { required: false, client_id: '' }, otp_required: p.flags.otp_required, phone_done: p.flags.phone_done, otp_done: p.flags.otp_done, challenge_done: p.flags.challenge_done },
    expires_at: p.expires_at, pay: p.pay };
};
const withTok = (fn) => async (ctx) => { const p = byToken(ctx.m[1]); if (!p) return err(ctx.res, 404, 'not_found', 'رابط الدفع غير موجود.'); return fn(ctx, p); };
R('GET', '/v1/pay/([\\w-]+)', withTok((c, p) => {
  if (p.token.startsWith('demo-full')) { /* never used */ }
  json(c.res, 200, buyerView(p));
}));
R('POST', '/v1/pay/([\\w-]+)/identity', withTok(async (c, p) => {
  const b = await readBody(c.req);
  if (!/^0[567]\d{8}$/.test(b.phone || '')) return err(c.res, 400, 'invalid_phone', 'رقم الهاتف غير صالح.');
  if (p.token.startsWith('demo-fail')) return err(c.res, 403, 'blocked', 'لا يمكن المتابعة في هذا الطلب حالياً.', { appeal: true });
  p.flags.phone_done = true; p.state = 'IDENTITY_CHECKED'; ev(p, 'identity.checked', 'تم التحقق من الهوية', 'buyer');
  json(c.res, 200, { state: p.state, otp_required: p.flags.otp_required, risk_level: 'low' });
}));
R('POST', '/v1/pay/([\\w-]+)/otp/send', withTok((c, p) => json(c.res, 200, { sent: true, resend_in: 6 })));
R('POST', '/v1/pay/([\\w-]+)/otp/verify', withTok(async (c, p) => {
  const b = await readBody(c.req);
  if (b.code !== '123456') return err(c.res, 400, 'otp_invalid', 'رمز التحقق غير صحيح.');
  p.flags.otp_done = true; json(c.res, 200, { verified: true });
}));
const DECOYS = ['بطاقة شحن هاتف', 'دورة تدريبية', 'قطع غيار سيارة', 'تذكرة سفر', 'ملابس رياضية', 'أثاث منزلي'];
R('GET', '/v1/pay/([\\w-]+)/challenge', withTok((c, p) => {
  p.chal = p.chal || { attempts: 0, max: 3 };
  const decoys = DECOYS.filter((d) => d !== p.title).sort(() => Math.random() - 0.5).slice(0, 3);
  const opts = [...decoys.map((l) => ({ label: l, ok: false })), { label: p.title, ok: true }].sort(() => Math.random() - 0.5).map((o, i) => ({ id: 'o' + (i + 1) + rid('', 3), label: o.label, ok: o.ok }));
  p.chal.opts = opts;
  json(c.res, 200, { question: 'ما هي السلعة أو الخدمة التي تدفع مقابلها الآن؟', options: opts.map(({ id, label }) => ({ id, label })), attempt: p.chal.attempts + 1, max_attempts: p.chal.max });
}));
R('POST', '/v1/pay/([\\w-]+)/challenge', withTok(async (c, p) => {
  const b = await readBody(c.req);
  const o = ((p.chal && p.chal.opts) || []).find((x) => x.id === b.option_id);
  if (!o) return err(c.res, 400, 'invalid_option', 'خيار غير صالح.');
  if (o.ok) { p.flags.challenge_done = true; p.state = 'DEAL_MATCHED'; ev(p, 'deal.matched', 'تمت مطابقة الصفقة', 'buyer'); return json(c.res, 200, { matched: true, state: 'DEAL_MATCHED' }); }
  p.chal.attempts++;
  if (p.chal.attempts >= p.chal.max) { advance(p, 'REJECTED', { state_reason: 'فشلت مطابقة الصفقة بعد ' + p.chal.max + ' محاولات.' }); ev(p, 'payment.rejected', 'فشل مطابقة الصفقة'); return json(c.res, 200, { matched: false, retry: false, state: 'REJECTED' }); }
  json(c.res, 200, { matched: false, retry: true });
}));
R('POST', '/v1/pay/([\\w-]+)/method', withTok(async (c, p) => {
  const b = await readBody(c.req);
  if (!p.flags.challenge_done) return err(c.res, 403, 'deal_not_matched', 'لم تتم مطابقة الصفقة بعد.');
  if (b.method === 'baridimob') {
    p.pay = { method: 'baridimob', rip: '00799999000123456789', holder_name: 'محمد الأمين بن علي', amount_minor: p.amount_minor, amount_dzd: p.amount_dzd, proof_email: 'pay-' + p.id.slice(-8).toLowerCase() + '@mail.sabyor-verify.test', proof_deadline: now() + 900 };
    finishBaridi(p);
  } else if (b.method === 'ccp') {
    p.order_code = p.order_code || 'B-' + (100 + Math.floor(Math.random() * 899));
    p.pay = { method: 'ccp', ccp_number: '0012345678', ccp_key: '42', holder_name: 'محمد الأمين بن علي', amount_minor: p.amount_minor, amount_dzd: p.amount_dzd, code: p.order_code, proof_deadline: now() + 86400 };
  } else return err(c.res, 400, 'invalid_method', 'وسيلة دفع غير مدعومة.');
  p.method = b.method; advance(p, 'PAYMENT_PENDING'); ev(p, 'method.chosen', 'اختيار ' + b.method, 'buyer');
  json(c.res, 200, Object.assign({}, p.pay, { state: 'PAYMENT_PENDING' }));
}));
R('POST', '/v1/pay/([\\w-]+)/ccp-proof', withTok(async (c, p) => {
  const buf = await readBody(c.req, true);
  const ct = c.req.headers['content-type'] || '';
  if (!/^image\/(jpeg|png|webp)/.test(ct)) return err(c.res, 415, 'bad_type', 'نوع الملف غير مدعوم.');
  if (buf.length > 3 * 1024 * 1024) return err(c.res, 413, 'too_large', 'الصورة أكبر من 3 ميغابايت.');
  advance(p, 'VERIFYING', { proof_received_at: now() }); ev(p, 'proof.received', 'استُلم وصل CCP (' + buf.length + ' بايت)', 'buyer');
  setTimeout(() => { if (p.state === 'VERIFYING') { advance(p, 'TRANSFER_CONFIRMED', { proof_level: 'receipt_ocr', assurance: 'receipt_read', transfer_confirmed_at: now() }); ev(p, 'payment.transfer_confirmed', 'تمت قراءة الوصل آلياً'); } }, 3500);
  json(c.res, 200, { state: 'VERIFYING', outcome: 'queued' });
}));
R('GET', '/v1/pay/([\\w-]+)/status', withTok((c, p) => json(c.res, 200, { state: p.state, state_reason: p.state_reason || undefined, proof_level: p.proof_level || undefined, assurance: p.assurance || undefined, return_url: p.return_url || undefined })));
R('POST', '/v1/pay/([\\w-]+)/appeal', withTok(async (c, p) => {
  const b = await readBody(c.req);
  if (!b.message || b.message.length < 10) return err(c.res, 400, 'invalid', 'الرسالة قصيرة.');
  db.appeals.unshift({ id: rid('ap'), source: 'buyer', payment_id: p.id, merchant_name: (merchantOf(p.merchant_id) || {}).name, message: String(b.message).slice(0, 1000), created_at: now(), status: 'open' });
  json(c.res, 200, { ok: true });
}));

// ---- auth
const startSession = (res, user) => {
  const sid = crypto.randomBytes(24).toString('hex'), csrf = crypto.randomBytes(16).toString('hex');
  db.sessions.set(sid, { user, csrf });
  return { cookie: 'vf_sid=' + sid + '; HttpOnly; SameSite=Strict; Path=/', csrf };
};
const userView = (u) => ({ id: u.id, email: u.email, role: u.role, merchant_id: u.merchant_id });
const loginResp = (res, u) => {
  const s = startSession(res, u);
  json(res, 200, { csrf: s.csrf, user: userView(u), merchant: u.merchant_id ? merchantOf(u.merchant_id) : null }, { 'Set-Cookie': s.cookie });
};
R('POST', '/v1/auth/login', async (c) => {
  const b = await readBody(c.req);
  const u = db.users.find((x) => x.email === String(b.email || '').toLowerCase() && x.password === b.password);
  if (!u) return err(c.res, 401, 'invalid_credentials', 'البريد أو كلمة المرور غير صحيحة.');
  if (u.merchant_id && merchantOf(u.merchant_id).status === 'suspended') return err(c.res, 403, 'suspended', 'تم تعليق هذا الحساب.');
  loginResp(c.res, u);
}, { public: true });
R('POST', '/v1/auth/register', async (c) => {
  const b = await readBody(c.req);
  if (!b.email || !b.password || b.password.length < 8 || !b.name) return err(c.res, 422, 'validation', 'تحقق من الحقول.', { fields: { password: 'كلمة المرور 8 أحرف على الأقل' } });
  if (db.users.some((x) => x.email === b.email)) return err(c.res, 409, 'email_taken', 'هذا البريد مسجّل مسبقاً.');
  const m = { id: rid('m'), name: b.name, email: b.email, status: 'active', plan_id: 'plan_free', sms_layer: false, created_at: now(), limits: { ops_per_month: 50, api_keys: 1 }, ops_count: 0 };
  db.merchants.push(m);
  const u = { id: rid('u'), email: b.email, password: b.password, role: 'merchant', merchant_id: m.id }; db.users.push(u);
  loginResp(c.res, u);
}, { public: true });
R('POST', '/v1/auth/sso', async (c) => {
  const b = await readBody(c.req);
  if (b.assertion !== 'sso-demo') return err(c.res, 401, 'invalid_assertion', 'تأكيد الدخول غير صالح أو منتهٍ.');
  loginResp(c.res, db.users[0]);
}, { public: true });
R('POST', '/v1/auth/logout', async (c) => { db.sessions.delete(cookies(c.req).vf_sid); json(c.res, 200, { ok: true }, { 'Set-Cookie': 'vf_sid=; Max-Age=0; Path=/' }); }, { public: true });
R('GET', '/v1/me', (c) => { if (!c.s) return err(c.res, 401, 'unauthorized', 'سجّل الدخول.'); json(c.res, 200, { csrf: c.s.csrf, user: userView(c.s.user), merchant: c.s.user.merchant_id ? merchantOf(c.s.user.merchant_id) : null }); }, { public: true });
R('POST', '/v1/admin/bootstrap', async (c) => {
  if (db.adminBootstrapped) return err(c.res, 409, 'already_bootstrapped', 'تمت التهيئة الأولى مسبقاً.');
  if (c.req.headers['x-bootstrap-token'] !== 'bootstrap-demo') return err(c.res, 403, 'bad_bootstrap_token', 'رمز التهيئة غير صحيح.');
  const b = await readBody(c.req);
  if (!b.email || !b.password || b.password.length < 10) return err(c.res, 422, 'validation', 'كلمة المرور 10 أحرف على الأقل.');
  const u = { id: 'u0', email: b.email, password: b.password, role: 'admin', merchant_id: null }; db.users.push(u); db.adminBootstrapped = true;
  loginResp(c.res, u);
}, { public: true });

// ---- merchant
const mid = (c) => c.s.user.merchant_id;
const mine = (c, arr) => arr.filter((x) => x.merchant_id === mid(c));
R('GET', '/v1/merchant/settings', (c) => {
  const m = merchantOf(mid(c)); m.settings = m.settings || { display_name: m.name, session_ttl_min: 60, protection: { turnstile: true, require_google: false, otp: 'auto', max_challenge_attempts: 3, ccp_policy: 'auto', allow_masked_beneficiary: false }, webhook: { url: '' } };
  json(c.res, 200, Object.assign({}, m.settings, { sms_layer: m.sms_layer }));
});
R('PUT', '/v1/merchant/settings', async (c) => {
  const b = await readBody(c.req); const m = merchantOf(mid(c)); m.settings = m.settings || {};
  const out = {};
  if (b.display_name !== undefined) { m.settings.display_name = String(b.display_name); m.name = String(b.display_name); }
  if (b.session_ttl_min !== undefined) m.settings.session_ttl_min = Number(b.session_ttl_min);
  if (b.protection) m.settings.protection = Object.assign({}, m.settings.protection, b.protection);
  if (b.webhook) { m.settings.webhook = { url: b.webhook.url || '' }; if (b.webhook.url && (b.webhook.rotate_secret || b.webhook.regenerate_secret)) out.webhook = { url: b.webhook.url, secret: 'whsec_' + crypto.randomBytes(16).toString('hex') }; }
  json(c.res, 200, Object.assign({}, m.settings, { sms_layer: m.sms_layer }, out));
});
R('GET', '/v1/merchant/accounts', (c) => json(c.res, 200, { items: mine(c, db.accounts) }));
R('POST', '/v1/merchant/accounts', async (c) => {
  const b = await readBody(c.req);
  if (b.type === 'rip' && !/^\d{20}$/.test(b.rip || '')) return err(c.res, 422, 'validation', 'رقم RIP يجب أن يكون 20 رقماً.', { fields: { rip: 'رقم RIP يجب أن يكون 20 رقماً.' } });
  const a = { id: rid('acc'), merchant_id: mid(c), type: b.type, label: b.label, rip: b.rip, ccp_number: b.ccp_number, ccp_key: b.ccp_key, holder_name: b.holder_name, is_default: !!b.is_default };
  db.accounts.push(a); json(c.res, 201, a);
});
R('DELETE', '/v1/merchant/accounts/([\\w-]+)', (c) => { db.accounts = db.accounts.filter((a) => !(a.id === c.m[1] && a.merchant_id === mid(c))); json(c.res, 200, { ok: true }); });
R('POST', '/v1/merchant/payments', async (c) => {
  const b = await readBody(c.req);
  const minor = b.amount_minor != null ? Number(b.amount_minor) : Math.round(Number(b.amount_dzd) * 100);
  const fields = {};
  if (!Number.isFinite(minor) || minor < 10000) fields.amount_dzd = 'الحد الأدنى 100.00 دج';
  if (!b.title || String(b.title).trim().length < 2) fields.title = 'أدخل عنواناً للطلب';
  if (Object.keys(fields).length) return err(c.res, 422, 'validation', 'تحقق من الحقول.', { fields });
  const p = mkPayment({ merchant_id: mid(c), title: String(b.title).trim(), amount_minor: minor, buyer_label: b.buyer_label || null, category: b.category || 'سلعة', external_ref: b.external_ref || null, return_url: b.return_url || null, methods: b.methods, age: 0, token: crypto.randomBytes(32).toString('base64url') });
  p.expires_at = now() + (Number(b.session_ttl_min) || 60) * 60;
  db.payments.unshift(p);
  const origin = 'http://' + c.req.headers.host;
  json(c.res, 201, Object.assign(pubPayment(p), { pay_url: origin + '/pay/#' + p.token, pay_token: p.token }));
});
R('GET', '/v1/merchant/payments/export.csv', (c) => {
  const rows = mine(c, db.payments).map((p) => [p.id, p.title, p.amount_dzd, p.state, p.method || '', new Date(p.created_at * 1000).toISOString()].join(','));
  c.res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="payments.csv"' });
  c.res.end('\ufeffid,title,amount_dzd,state,method,created_at\n' + rows.join('\n'));
});
R('GET', '/v1/merchant/payments', (c) => {
  const st = c.url.searchParams.get('state'), q = (c.url.searchParams.get('q') || '').toLowerCase();
  let arr = mine(c, db.payments).filter((p) => !p.id.startsWith('pay_demo_') || p.created_at > now() - 100000 || true);
  arr = arr.filter((p) => !p.id.startsWith('pay_demo_'));
  if (st) arr = arr.filter((p) => p.state === st);
  if (q) arr = arr.filter((p) => (p.title + ' ' + p.id + ' ' + (p.buyer_label || '') + ' ' + (p.external_ref || '') + ' ' + (p.order_code || '')).toLowerCase().includes(q));
  arr = arr.slice().sort((a, b) => b.created_at - a.created_at);
  const r = paginate(arr, c.url); json(c.res, 200, { items: r.items.map(pubPayment), next: r.next });
});
R('GET', '/v1/merchant/payments/([\\w-]+)', (c) => { const p = db.payments.find((x) => x.id === c.m[1] && x.merchant_id === mid(c)); if (!p) return err(c.res, 404, 'not_found', 'الطلب غير موجود.'); json(c.res, 200, detailPayment(p)); });
R('POST', '/v1/merchant/payments/([\\w-]+)/cancel', (c) => {
  const p = db.payments.find((x) => x.id === c.m[1] && x.merchant_id === mid(c)); if (!p) return err(c.res, 404, 'not_found', 'الطلب غير موجود.');
  if (['TRANSFER_CONFIRMED', 'SETTLEMENT_VERIFIED', 'REJECTED', 'EXPIRED'].includes(p.state)) return err(c.res, 409, 'invalid_state', 'لا يمكن إلغاء طلب في هذه الحالة.');
  advance(p, 'EXPIRED', { state_reason: 'ألغاه التاجر' }); ev(p, 'payment.cancelled', 'ألغى التاجر الطلب', 'merchant'); json(c.res, 200, detailPayment(p));
});
R('POST', '/v1/merchant/payments/([\\w-]+)/review', async (c) => {
  const b = await readBody(c.req);
  const p = db.payments.find((x) => x.id === c.m[1] && x.merchant_id === mid(c)); if (!p) return err(c.res, 404, 'not_found', 'الطلب غير موجود.');
  if (p.state !== 'REVIEW_REQUIRED') return err(c.res, 409, 'invalid_state', 'الطلب ليس قيد المراجعة.');
  if (b.decision === 'approve') advance(p, 'TRANSFER_CONFIRMED', { proof_level: 'manual_review', assurance: 'manual', transfer_confirmed_at: now() });
  else advance(p, 'REJECTED', { state_reason: b.note || 'رُفض بقرار مراجعة' });
  ev(p, 'review.' + b.decision, b.note || '', 'merchant'); json(c.res, 200, detailPayment(p));
});
R('POST', '/v1/merchant/devices/pairing-code', (c) => json(c.res, 201, { code: String(Math.floor(100000 + Math.random() * 899999)), expires_at: now() + 600 }));
R('GET', '/v1/merchant/devices', (c) => json(c.res, 200, { items: mine(c, db.devices) }));
R('DELETE', '/v1/merchant/devices/([\\w-]+)', (c) => { db.devices = db.devices.filter((d) => !(d.id === c.m[1] && d.merchant_id === mid(c))); json(c.res, 200, { ok: true }); });
R('GET', '/v1/merchant/sms-events', (c) => json(c.res, 200, { items: mine(c, db.smsEvents) }));
R('POST', '/v1/merchant/sms-events/([\\w-]+)/resolve', async (c) => {
  const b = await readBody(c.req); const e = db.smsEvents.find((x) => x.id === c.m[1] && x.merchant_id === mid(c)); if (!e) return err(c.res, 404, 'not_found', 'الحدث غير موجود.');
  e.status = 'matched'; e.matched_payment_id = b.order_id; delete e.candidates; json(c.res, 200, e);
});
R('GET', '/v1/merchant/api-keys', (c) => json(c.res, 200, { items: mine(c, db.apiKeys) }));
R('POST', '/v1/merchant/api-keys', async (c) => {
  const b = await readBody(c.req); const secret = 'vk_live_' + crypto.randomBytes(20).toString('hex');
  const k = { id: rid('key'), merchant_id: mid(c), name: b.name || 'مفتاح', prefix: secret.slice(0, 14), created_at: now(), last_used_at: null }; db.apiKeys.push(k);
  json(c.res, 201, Object.assign({}, k, { key: secret }));
});
R('DELETE', '/v1/merchant/api-keys/([\\w-]+)', (c) => { db.apiKeys = db.apiKeys.filter((k) => !(k.id === c.m[1] && k.merchant_id === mid(c))); json(c.res, 200, { ok: true }); });
R('GET', '/v1/merchant/subscription', (c) => {
  const m = merchantOf(mid(c)); const pl = planOf(m.plan_id);
  json(c.res, 200, { plan: { id: pl.id, name: pl.name, price_dzd: pl.price_dzd }, period: { start: now() - 86400 * 11, end: now() + 86400 * 19 }, usage: { ops: m.ops_count, limit: pl.ops_limit }, features: pl.features, available_plans: db.plans.filter((x) => x.active).map(({ id, name, price_dzd, ops_limit, features }) => ({ id, name, price_dzd, ops_limit, features })) });
});
R('PUT', '/v1/merchant/subscription', async (c) => { const b = await readBody(c.req); if (!planOf(b.plan_id)) return err(c.res, 404, 'not_found', 'الباقة غير موجودة.'); merchantOf(mid(c)).plan_id = b.plan_id; json(c.res, 200, { ok: true }); });
R('GET', '/v1/merchant/usage', (c) => json(c.res, 200, { items: Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.now() - (6 - i) * 86400e3).toISOString().slice(0, 10), ops: [4, 9, 6, 12, 7, 15, 11][i] })) }));
R('GET', '/v1/merchant/stats', (c) => {
  const arr = mine(c, db.payments).filter((p) => !p.id.startsWith('pay_demo_')); const counts = {};
  for (const p of arr) counts[p.state] = (counts[p.state] || 0) + 1;
  const conf = arr.filter((p) => ['TRANSFER_CONFIRMED', 'SETTLEMENT_VERIFIED'].includes(p.state));
  const done = arr.filter((p) => ['TRANSFER_CONFIRMED', 'SETTLEMENT_VERIFIED', 'REJECTED', 'EXPIRED'].includes(p.state)).length;
  json(c.res, 200, { counts_by_state: counts, success_rate: done ? conf.length / done : 0, confirmed_minor_total: conf.reduce((s, p) => s + p.amount_minor, 0), total: arr.length });
});

// ---- admin
const A = (method, re, fn) => R(method, re, (c) => { if (c.s.user.role !== 'admin') return err(c.res, 403, 'forbidden', 'صلاحية المدير مطلوبة.'); return fn(c); });
A('GET', '/v1/admin/overview', (c) => {
  const pay = db.payments.filter((p) => !p.id.startsWith('pay_demo_'));
  const ok = pay.filter((p) => ['TRANSFER_CONFIRMED', 'SETTLEMENT_VERIFIED'].includes(p.state)).length;
  json(c.res, 200, { merchants: { total: db.merchants.length, active: db.merchants.filter((m) => m.status === 'active').length, suspended: db.merchants.filter((m) => m.status === 'suspended').length }, ops: { total: pay.length, today: 7, in_review: pay.filter((p) => p.state === 'REVIEW_REQUIRED').length }, success_rate: pay.length ? ok / pay.length : 0, rejected: pay.filter((p) => p.state === 'REJECTED').length, open_appeals: db.appeals.filter((a) => a.status === 'open').length });
});
A('GET', '/v1/admin/merchants', (c) => json(c.res, 200, { items: db.merchants.map((m) => Object.assign({}, m, { plan_name: planOf(m.plan_id).name })) }));
A('PUT', '/v1/admin/merchants/([\\w-]+)', async (c) => {
  const m = merchantOf(c.m[1]); if (!m) return err(c.res, 404, 'not_found', 'التاجر غير موجود.'); const b = await readBody(c.req);
  for (const k of ['status', 'plan_id', 'sms_layer']) if (b[k] !== undefined) m[k] = b[k];
  if (b.limits) m.limits = Object.assign({}, m.limits, b.limits);
  db.audit.unshift({ id: rid('au'), at: now(), actor: c.s.user.email, action: 'merchant.update', target: m.id, detail: JSON.stringify(b) });
  json(c.res, 200, Object.assign({}, m, { plan_name: planOf(m.plan_id).name }));
});
A('GET', '/v1/admin/payments', (c) => {
  const st = c.url.searchParams.get('state'); let arr = db.payments.filter((p) => !p.id.startsWith('pay_demo_')); if (st) arr = arr.filter((p) => p.state === st);
  arr = arr.slice().sort((a, b) => b.created_at - a.created_at); const r = paginate(arr, c.url);
  json(c.res, 200, { items: r.items.map((p) => Object.assign(pubPayment(p), { merchant_id: p.merchant_id, merchant_name: (merchantOf(p.merchant_id) || {}).name })), next: r.next });
});
A('GET', '/v1/admin/review-queue', (c) => json(c.res, 200, { items: db.payments.filter((p) => p.state === 'REVIEW_REQUIRED').map((p) => Object.assign(pubPayment(p), { merchant_name: (merchantOf(p.merchant_id) || {}).name, checks: p.checks })) }));
A('GET', '/v1/admin/reuse-attempts', (c) => json(c.res, 200, { items: db.reuse }));
A('GET', '/v1/admin/fraud-events', (c) => json(c.res, 200, { items: db.fraud }));
A('GET', '/v1/admin/risk-list', (c) => json(c.res, 200, { items: db.risk }));
A('POST', '/v1/admin/risk-list', async (c) => {
  const b = await readBody(c.req); const v = String(b.value || ''); if (!v) return err(c.res, 422, 'validation', 'أدخل القيمة.');
  const e = { id: rid('rk'), kind: b.kind || 'phone', value_masked: v.length > 6 ? v.slice(0, 4) + '****' + v.slice(-2) : '****', severity: b.severity || 'watch', source: 'admin', reason: b.reason || '', created_at: now(), expires_at: b.expires_at || null, appeal_status: 'none', active: true };
  db.risk.unshift(e); json(c.res, 201, e);
});
A('PUT', '/v1/admin/risk-list', async (c) => { const b = await readBody(c.req); const e = db.risk.find((x) => x.id === b.id); if (!e) return err(c.res, 404, 'not_found', 'غير موجود.'); for (const k of ['severity', 'active', 'expires_at', 'reason']) if (b[k] !== undefined) e[k] = b[k]; json(c.res, 200, e); });
A('GET', '/v1/admin/appeals', (c) => json(c.res, 200, { items: db.appeals }));
A('POST', '/v1/admin/appeals/([\\w-]+)/resolve', async (c) => { const a = db.appeals.find((x) => x.id === c.m[1]); if (!a) return err(c.res, 404, 'not_found', 'غير موجود.'); const b = await readBody(c.req); a.status = 'resolved'; a.resolution = b.decision; a.note = b.note; json(c.res, 200, a); });
A('GET', '/v1/admin/settings', (c) => json(c.res, 200, db.settings));
A('PUT', '/v1/admin/settings', async (c) => { db.settings = await readBody(c.req); json(c.res, 200, db.settings); });
A('GET', '/v1/admin/plans', (c) => json(c.res, 200, { items: db.plans }));
A('POST', '/v1/admin/plans', async (c) => { const b = await readBody(c.req); const p = { id: rid('plan_'), name: b.name, price_dzd: Number(b.price_dzd || 0).toFixed(2), ops_limit: Number(b.ops_limit || 0), features: b.features || {}, active: b.active !== false }; db.plans.push(p); json(c.res, 201, p); });
A('PUT', '/v1/admin/plans', async (c) => { const b = await readBody(c.req); const p = planOf(b.id); if (!p) return err(c.res, 404, 'not_found', 'غير موجود.'); Object.assign(p, b, { price_dzd: Number(b.price_dzd ?? p.price_dzd).toFixed(2) }); json(c.res, 200, p); });
A('GET', '/v1/admin/devices', (c) => json(c.res, 200, { items: db.devices.map((d) => Object.assign({}, d, { merchant_name: (merchantOf(d.merchant_id) || {}).name })) }));
A('DELETE', '/v1/admin/devices/([\\w-]+)', (c) => { db.devices = db.devices.filter((d) => d.id !== c.m[1]); json(c.res, 200, { ok: true }); });
A('GET', '/v1/admin/audit', (c) => { const r = paginate(db.audit, c.url); json(c.res, 200, r); });
A('GET', '/v1/admin/usage', (c) => json(c.res, 200, { items: db.merchants.map((m) => ({ merchant_id: m.id, name: m.name, ops: m.ops_count })) }));

/* ------------------------------------------------------------ static + server */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com; style-src 'self' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://challenges.cloudflare.com https://accounts.google.com/gsi/; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
const SEC = { 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/v1/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re); if (!m) continue;
        const ctx = { req, res, url, m, s: sessOf(req) };
        const isPublicPay = url.pathname.startsWith('/v1/pay/');
        if (!r.opts.public && !isPublicPay) {
          if (!ctx.s) return err(res, 401, 'unauthorized', 'سجّل الدخول للمتابعة.');
          if (req.method !== 'GET' && req.headers['x-csrf'] !== ctx.s.csrf) return err(res, 403, 'csrf', 'رمز الحماية غير صالح. أعد تحميل الصفحة.');
        }
        return await r.fn(ctx);
      }
      return err(res, 404, 'not_found', 'المسار غير موجود.');
    }
    if (url.pathname === '/') { res.writeHead(302, { Location: '/merchant/' }); return res.end(); }
    let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    let file = path.join(WEB, p);
    if (!file.startsWith(WEB)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) { if (!url.pathname.endsWith('/')) { res.writeHead(302, { Location: url.pathname + '/' }); return res.end(); } file = path.join(file, 'index.html'); }
    if (path.basename(file) === 'dev-mock.mjs' || !fs.existsSync(file)) { res.writeHead(404, SEC); return res.end('not found'); }
    res.writeHead(200, Object.assign({ 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }, SEC));
    fs.createReadStream(file).pipe(res);
  } catch (e) { console.error(e); if (!res.headersSent) err(res, 500, 'server_error', 'خطأ داخلي في الخادم التجريبي.'); }
}).listen(PORT, '127.0.0.1', () => {
  console.log('SABYOR Verify DEV MOCK (not for production) on http://127.0.0.1:' + PORT);
  console.log('  buyer    : /pay/#' + tok('demo-fresh') + '   (also demo-ccp, demo-otp[123456], demo-fail, demo-rejected, demo-expired, demo-review, demo-confirmed, demo-settled)');
  console.log('  merchant : /merchant/   demo@merchant.test / demo1234   (SSO: /merchant/#sso=sso-demo)');
  console.log('  admin    : /admin/      admin@sabyor.test / admin1234   (bootstrap token: bootstrap-demo, with MOCK_NO_ADMIN=1)');
});
