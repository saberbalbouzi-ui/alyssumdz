// SABYOR Verify — buyer payment flow. Token lives in memory only (stripped from the URL immediately).
import { startCapture } from './capture.js';
import { startLiveCapture } from './livecap.js';
import {
  h, mount, icon, ltr, api, errText, money, fmtDate, countdown, copyRow, copyButton, field, input, notice, loading, busy,
  safeUrl, stateBadge, assuranceBlock, proofInfo, sha256Hex, loadScript, brandMark, nowSec, reasonText,
} from '../assets/vf.js';

const root = document.getElementById('app');
const TERMINAL = ['TRANSFER_CONFIRMED', 'SETTLEMENT_VERIFIED', 'REJECTED', 'EXPIRED', 'REVIEW_REQUIRED'];
const STEP_NAMES = ['الهوية', 'مطابقة الصفقة', 'الدفع', 'التأكيد'];

let token = null;
let session = null;
let status = null;
let cleanups = [];
let viewEl = null;
let stepperEl = null;
let summaryEl = null;
let flash = null; // one-shot notice shown on the next payment view (e.g. receipt could not be read)

/* ---------------------------------------------------------------- shell */
function takeToken() {
  const raw = location.hash.replace(/^#/, '');
  if (raw) { try { token = decodeURIComponent(raw); } catch { token = raw; } }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}
function pth(rest) { return '/pay/' + encodeURIComponent(token) + (rest || ''); }
function runCleanups() { for (const f of cleanups) { try { f(); } catch { /* ignore */ } } cleanups = []; }
function onCleanup(f) { cleanups.push(f); return f; }

function buildShell() {
  summaryEl = h('section', { class: 'card summary mb', 'aria-live': 'polite' });
  stepperEl = h('ol', { class: 'steps', 'aria-label': 'مراحل الدفع' });
  viewEl = h('div', { 'aria-live': 'polite' });
  mount(root,
    h('header', { class: 'pay-top' },
      h('a', { class: 'brand', href: '#', onclick: (e) => e.preventDefault() }, brandMark(), h('span', null, 'SABYOR Verify', h('small', { text: 'تحقق آلي من المدفوعات' }))),
      h('span', { class: 'secure-tag' }, icon('lock'), 'اتصال مشفّر')),
    summaryEl, stepperEl, viewEl,
    h('p', { class: 'center faint xs mt', text: 'SABYOR Verify لا يستلم أموالك: التحويل يتم مباشرة إلى حساب البائع، ونحن نتحقق من إثباته فقط.' }));
}
function paintSummary() {
  const s = session;
  mount(summaryEl,
    h('div', { class: 'muted small', text: s.merchant && s.merchant.name ? 'الدفع إلى: ' + s.merchant.name : 'طلب دفع' }),
    h('div', { class: 'ttl', text: s.title || '' }),
    h('div', { class: 'amt num' }, ltr(money(s))),
    h('div', { class: 'row', style: null }, h('span', { class: 'grow' }), stateBadge(s.state), h('span', { class: 'grow' })));
}
function paintStepper(idx) {
  mount(stepperEl, STEP_NAMES.map((n, i) => h('li', { class: i < idx ? 'done' : i === idx ? 'cur' : '', text: n, 'aria-current': i === idx ? 'step' : null })));
}
function show(...nodes) { mount(viewEl, ...nodes); viewEl.scrollIntoView && window.scrollTo({ top: 0 }); }
const card = (...c) => h('section', { class: 'card' }, ...c);
const errBox = () => h('div', { 'aria-live': 'assertive' });
function setErr(box, msg) { mount(box, msg ? notice('err', 'alert', msg) : null); }

/* ------------------------------------------------------------- loading */
async function loadSession() {
  const s = await api('GET', pth());
  session = s;
  return s;
}
async function loadStatus() { status = await api('GET', pth('/status')); return status; }

async function start() {
  takeToken();
  buildShell();
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
    mount(summaryEl);
    summaryEl.remove(); stepperEl.remove();
    show(card(h('div', { class: 'result r-expired' }, h('div', { class: 'big-ico' }, icon('link')), h('h2', { text: 'رابط الدفع غير صالح' }),
      h('p', { class: 'muted', text: 'افتح رابط الدفع الذي أرسله لك البائع مباشرة. لأسباب أمنية لا تُحفظ شيفرة الرابط في الصفحة، لذا لا يعمل تحديث الصفحة بعد فتحها: أعد فتح الرابط الأصلي.' }))));
    return;
  }
  show(loading('جارٍ تحميل تفاصيل الطلب…'));
  try { await loadSession(); } catch (e) {
    summaryEl.remove(); stepperEl.remove();
    const gone = e.status === 404 || e.status === 410;
    show(card(h('div', { class: 'result r-expired' }, h('div', { class: 'big-ico' }, icon('alert')),
      h('h2', { text: gone ? 'رابط الدفع غير موجود أو انتهت صلاحيته' : 'تعذّر تحميل الطلب' }), h('p', { class: 'muted', text: errText(e) }),
      h('button', { class: 'btn', type: 'button', onclick: () => location.reload(), text: 'إعادة المحاولة' }))));
    return;
  }
  route();
}

/* --------------------------------------------------------------- router */
async function route() {
  runCleanups();
  paintSummary();
  const s = session, st = s.state, steps = s.steps || {};
  if (TERMINAL.includes(st)) { paintStepper(3); return viewResult(); }
  if (st === 'PROOF_RECEIVED' || st === 'VERIFYING' || (st === 'PAYMENT_PENDING' && s.pay)) { paintStepper(2); return viewPay(); }
  if (st === 'CREATED' && !steps.phone_done) { paintStepper(0); return viewIdentity(); }
  // identity leaves the order in CREATED with phone_done only when an OTP is still required
  if (st === 'CREATED') { paintStepper(0); return viewOtp(); }
  const dealDone = steps.challenge_done || st === 'DEAL_MATCHED' || st === 'PAYMENT_PENDING';
  if (!dealDone) { paintStepper(1); return viewChallenge(); }
  if (!s.pay) { paintStepper(2); return viewMethod(); }
  paintStepper(2); return viewPay();
}
async function refreshAndRoute() { await loadSession(); return route(); }
/** Server says the step is no longer valid (expired / wrong state): resync from the server instead of showing a dead end. */
async function resync(ex) {
  if (ex && (ex.status === 410 || ex.code === 'wrong_state' || ex.code === 'expired' || ex.code === 'challenge_exhausted' || ex.code === 'method_locked')) { try { await refreshAndRoute(); return true; } catch { return false; } }
  return false;
}

/* ------------------------------------------------------------- identity */
function normalizePhone(v) {
  let d = String(v || '').replace(/[\s\-().]/g, '');
  d = d.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660)); // Arabic-Indic digits
  if (d.startsWith('+213')) d = '0' + d.slice(4);
  else if (d.startsWith('00213')) d = '0' + d.slice(5);
  else if (/^213\d{9}$/.test(d)) d = '0' + d.slice(3);
  return /^0[567]\d{8}$/.test(d) ? d : null;
}
async function deviceFp() {
  const parts = [navigator.userAgent, navigator.language, screen.width + 'x' + screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone].join('|');
  try { return await sha256Hex(parts); } catch { return null; }
}

function viewIdentity() {
  const need = session.steps || {};
  let tsToken = null, tsWidget = null, gToken = null;
  const phone = input({ id: 'phone', type: 'tel', inputmode: 'numeric', autocomplete: 'tel', class: 'input ltr', placeholder: '05 51 23 45 67', dir: 'ltr', maxlength: '20', 'aria-describedby': 'phone-h' });
  const phoneErr = h('span', { class: 'err', role: 'alert' });
  const err = errBox();
  const tsBox = h('div', { class: 'mb' });
  const gBox = h('div', { class: 'mb' });
  const gStatus = h('div', { class: 'small' });
  const btn = h('button', { type: 'submit', class: 'btn primary block big' }, 'متابعة', icon('chevron'));

  const form = h('form', { novalidate: true, autocomplete: 'on' },
    h('h2', { text: 'تأكيد هويتك' }),
    h('p', { class: 'muted small', text: 'نطلب رقم هاتفك فقط لحمايتك أنت والبائع من الاحتيال الثلاثي. لن تُعرض بيانات الدفع قبل اجتياز التحقق.' }),
    h('div', { class: 'field' }, h('label', { for: 'phone', text: 'رقم الهاتف' }), phone,
      h('span', { class: 'hint', id: 'phone-h', text: 'رقم جزائري يبدأ بـ 05 أو 06 أو 07 (أو +213).' }), phoneErr),
    need.turnstile && need.turnstile.required ? tsBox : null,
    need.google && need.google.required ? h('div', { class: 'field' }, h('span', { class: 'lbl', text: 'حساب Google' }), gBox, gStatus) : null,
    err, btn,
    h('p', { class: 'faint xs mt-s', text: 'نحسب بصمة جهاز مبسّطة (نوع المتصفح، اللغة، حجم الشاشة، المنطقة الزمنية) ولا نستخدم أي تتبّع مخفي.' }));
  show(card(form));

  if (need.turnstile && need.turnstile.required) {
    mount(tsBox, loading('جارٍ تحميل التحقق الأمني…'));
    loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit').then(() => {
      mount(tsBox);
      if (!window.turnstile) throw new Error('no turnstile');
      tsWidget = window.turnstile.render(tsBox, { sitekey: need.turnstile.site_key, language: 'ar', callback: (t) => { tsToken = t; }, 'expired-callback': () => { tsToken = null; }, 'error-callback': () => { tsToken = null; } });
    }).catch(() => mount(tsBox, notice('err', 'alert', 'تعذّر تحميل التحقق الأمني. تحقق من اتصالك ثم أعد تحميل الصفحة.')));
  }
  if (need.google && need.google.required) {
    mount(gBox, loading('جارٍ تحميل تسجيل Google…'));
    loadScript('https://accounts.google.com/gsi/client').then(() => {
      mount(gBox);
      if (!(window.google && google.accounts && google.accounts.id)) throw new Error('no gsi');
      google.accounts.id.initialize({
        client_id: need.google.client_id,
        callback: (resp) => { gToken = resp && resp.credential; mount(gStatus, notice('ok', 'check', 'تم ربط حساب Google بنجاح.')); },
        auto_select: false, cancel_on_tap_outside: true,
      });
      google.accounts.id.renderButton(gBox, { theme: 'filled_black', size: 'large', type: 'standard', text: 'continue_with', shape: 'pill', locale: 'ar', width: 280 });
    }).catch(() => mount(gBox, notice('err', 'alert', 'تعذّر تحميل تسجيل Google. تحقق من اتصالك ثم أعد تحميل الصفحة.')));
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    setErr(err, null); phoneErr.textContent = ''; phone.removeAttribute('aria-invalid');
    const p = normalizePhone(phone.value);
    if (!p) { phoneErr.textContent = 'أدخل رقماً جزائرياً صحيحاً: 05/06/07 متبوعة بثمانية أرقام.'; phone.setAttribute('aria-invalid', 'true'); phone.focus(); return; }
    if (need.turnstile && need.turnstile.required && !tsToken) { setErr(err, 'أكمل التحقق الأمني أولاً.'); return; }
    if (need.google && need.google.required && !gToken) { setErr(err, 'سجّل الدخول بحساب Google أولاً.'); return; }
    busy(btn, async () => {
      const body = { phone: p, device_fp: await deviceFp() };
      if (tsToken) body.turnstile_token = tsToken;
      if (gToken) body.google_id_token = gToken;
      if (!body.device_fp) delete body.device_fp;
      try {
        await api('POST', pth('/identity'), body);
        await refreshAndRoute();
      } catch (ex) {
        if (ex.code === 'blocked' || (ex.raw && (ex.raw.appeal || (ex.raw.error && ex.raw.error.appeal)))) return viewBlocked(ex);
        if (await resync(ex)) return;
        setErr(err, errText(ex));
        if (tsWidget !== null && window.turnstile) { tsToken = null; try { window.turnstile.reset(tsWidget); } catch { /* ignore */ } }
        gToken = null; mount(gStatus);
      }
    });
  });
  phone.focus();
}

function viewBlocked(ex) {
  paintStepper(0);
  show(card(h('div', { class: 'result r-rejected' }, h('div', { class: 'big-ico' }, icon('ban')), h('h2', { text: 'تعذّر المتابعة في هذا الطلب' }),
    h('p', { class: 'muted', text: 'لأسباب تتعلق بحماية المعاملات لا يمكننا المتابعة الآن. هذا القرار ليس نهائياً: يمكنك تقديم اعتراض وسيُراجَع.' }),
    ex && ex.message ? h('p', { class: 'small faint', text: ex.message }) : null)), appealCard());
}

/* ------------------------------------------------------------------ OTP */
function viewOtp() {
  const err = errBox();
  const info = h('div');
  const code = input({ type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', class: 'input otp-input', placeholder: '••••••', 'aria-label': 'رمز التحقق' });
  const sendBtn = h('button', { type: 'button', class: 'btn primary block big' }, icon('phone'), 'أرسل رمز التحقق إلى هاتفي');
  const verifyBtn = h('button', { type: 'submit', class: 'btn primary block big' }, 'تأكيد الرمز');
  const resend = h('button', { type: 'button', class: 'btn block', disabled: true });
  const cd = h('span', { class: 'num' });
  const codeForm = h('form', { class: 'hidden', novalidate: true }, h('div', { class: 'field' }, h('label', { for: 'otp', text: 'أدخل الرمز المكوّن من 6 أرقام' }), code), verifyBtn, h('div', { class: 'mt-s' }, resend));
  code.id = 'otp';
  let stopCd = null;
  const startCd = (secs) => {
    if (stopCd) stopCd();
    resend.disabled = true;
    mount(resend, 'إعادة الإرسال بعد ', cd);
    stopCd = countdown(cd, nowSec() + secs, { noWarn: true, onDone: () => { resend.disabled = false; mount(resend, 'إعادة إرسال الرمز'); } });
  };
  onCleanup(() => stopCd && stopCd());
  const send = async (btn) => busy(btn, async () => {
    setErr(err, null);
    try {
      const r = await api('POST', pth('/otp/send'), {});
      sendBtn.classList.add('hidden'); codeForm.classList.remove('hidden');
      mount(info, notice('info', 'phone', 'أرسلنا رمز التحقق برسالة نصية إلى هاتفك.'));
      startCd((r && r.resend_in) || 60);
      code.focus();
    } catch (ex) {
      if (await resync(ex)) return;
      if (ex && ex.code === 'otp_too_soon') { sendBtn.classList.add('hidden'); codeForm.classList.remove('hidden'); mount(info, notice('info', 'phone', 'أُرسل رمز قبل قليل. أدخله أدناه، أو انتظر ثم أعد الإرسال.')); startCd(60); code.focus(); return; }
      setErr(err, errText(ex));
    }
  });
  sendBtn.addEventListener('click', () => send(sendBtn));
  resend.addEventListener('click', () => send(resend));
  codeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.value.trim())) { setErr(err, 'الرمز مكوّن من 6 أرقام.'); return; }
    busy(verifyBtn, async () => {
      setErr(err, null);
      try { await api('POST', pth('/otp/verify'), { code: code.value.trim() }); await refreshAndRoute(); }
      catch (ex) { if (await resync(ex)) return; setErr(err, errText(ex)); code.value = ''; code.focus(); }
    });
  });
  show(card(h('h2', { text: 'رمز التحقق' }), h('p', { class: 'muted small', text: 'خطوة حماية إضافية لهذا الطلب.' }), info, sendBtn, codeForm, err));
  // الخادم يرسل الرمز تلقائياً عند الوصول لهذه الخطوة: لا زر «أرسل» أولاً (كان يعطي 429 otp_too_soon)، بل حقل الرمز مباشرة مع إعادة إرسال بعد المهلة
  sendBtn.classList.add('hidden'); codeForm.classList.remove('hidden'); mount(info, notice('info', 'phone', 'أرسلنا رمز التحقق برسالة نصية إلى هاتفك. إن لم يصل فيمكنك إعادة الإرسال بعد قليل.')); startCd(60); code.focus();
}

/* ------------------------------------------------------------ challenge */
async function viewChallenge(flash) {
  show(loading());
  let ch;
  try { ch = await api('GET', pth('/challenge')); } catch (ex) {
    if (await resync(ex)) return;
    show(card(notice('err', 'alert', errText(ex)), h('button', { class: 'btn', type: 'button', text: 'إعادة المحاولة', onclick: () => viewChallenge() })));
    return;
  }
  const err = errBox();
  const opts = h('div', { class: 'opt-list', role: 'group', 'aria-label': ch.question });
  const letters = ['أ', 'ب', 'ج', 'د'];
  const buttons = (ch.options || []).map((o, i) => h('button', { type: 'button', class: 'opt', dataset: { id: o.id } }, h('span', { class: 'k', text: letters[i] || i + 1 }), h('span', { class: 'grow', text: o.label })));
  for (const b of buttons) {
    b.addEventListener('click', async () => {
      buttons.forEach((x) => { x.disabled = true; });
      setErr(err, null);
      try {
        const r = await api('POST', pth('/challenge'), { option_id: b.dataset.id });
        if (r.matched) return refreshAndRoute();
        if (r.retry) return viewChallenge('لم تتطابق إجابتك مع بيانات الطلب. لا بأس، لنحاول مرة أخرى بخيارات جديدة، وتأكد من السلعة أو الخدمة التي تنوي دفع ثمنها الآن.');
        await loadSession();
        return route();
      } catch (ex) { if (await resync(ex)) return; buttons.forEach((x) => { x.disabled = false; }); setErr(err, errText(ex)); }
    });
    opts.appendChild(b);
  }
  show(card(
    h('h2', { text: 'سؤال أمان سريع' }),
    flash ? notice('warn', 'info', flash) : null,
    h('p', { class: 'ttl', style: null, text: ch.question }),
    h('p', { class: 'faint xs', text: 'المحاولة ' + (ch.attempt || 1) + ' من ' + (ch.max_attempts || '—') }),
    opts, err));
}

/* --------------------------------------------------------------- method */
const METHOD_INFO = {
  baridimob: { name: 'BaridiMob', desc: 'حوّل من تطبيق بريدي موب، ثم مرّر بريد التأكيد ليتحقق منه النظام آلياً.', ic: 'phone' },
  ccp: { name: 'CCP', desc: 'حوّل إلى حساب CCP ثم صوّر وصل التحويل وارفعه.', ic: 'bank' },
};
function viewMethod() {
  const err = errBox();
  const list = h('div', { class: 'method-list' });
  const methods = (session.methods && session.methods.length ? session.methods : []).filter((m) => METHOD_INFO[m]);
  const btns = methods.map((m) => h('button', { type: 'button', class: 'method', dataset: { m } }, h('span', { class: 'ico' }, icon(METHOD_INFO[m].ic, 'lg')), h('span', { class: 'grow' }, h('b', { text: METHOD_INFO[m].name }), h('span', { text: METHOD_INFO[m].desc })), icon('chevron')));
  for (const b of btns) {
    b.addEventListener('click', async () => {
      if (b.dataset.m === 'ccp') { viewCcpName(); return; }
      btns.forEach((x) => { x.disabled = true; }); setErr(err, null);
      try {
        const r = await api('POST', pth('/method'), { method: b.dataset.m });
        const { state, ...pay } = r;
        session.pay = pay; session.state = state || 'PAYMENT_PENDING'; session.state_reason = 'payment_details_revealed';
        route();
      } catch (ex) { if (await resync(ex)) return; btns.forEach((x) => { x.disabled = false; }); setErr(err, errText(ex)); }
    });
    list.appendChild(b);
  }
  show(card(h('h2', { text: 'اختر وسيلة الدفع' }), h('p', { class: 'muted small', text: 'تمت مطابقة الصفقة بنجاح. اختر الطريقة التي ستحوّل بها المبلغ.' }),
    methods.length ? list : notice('warn', 'alert', 'لا توجد وسيلة دفع متاحة لهذا الطلب. تواصل مع البائع.'), err));
}


/* CCP: لا إيداع باسم طرف ثالث ← نعرف اسم المودِع كما سيُكتب في خانة Donneur d'ordre قبل كشف بيانات الدفع */
function viewCcpName() {
  const err = errBox(), registered = session.buyer_name || '', latin = session.buyer_name_latin || '';
  const isLatinRegistered = !!registered && !!latin && registered === latin;
  const needInput = !latin;
  const inp = input({ type: 'text', dir: 'ltr', autocomplete: 'name', placeholder: 'Karim Benali', maxlength: 80, inputmode: 'text' });
  const go = h('button', { type: 'submit', class: 'btn primary block', text: 'متابعة إلى بيانات الدفع' });
  const form = h('form', { novalidate: true },
    registered && !isLatinRegistered ? h('div', { class: 'copy-row' }, h('div', { class: 'grow' }, h('span', { class: 'lbl', text: 'الاسم المسجَّل لهذا الطلب' }), h('span', { class: 'val', text: registered }))) : null,
    isLatinRegistered ? h('div', { class: 'copy-row' }, h('div', { class: 'grow' }, h('span', { class: 'lbl', text: 'الاسم المسجَّل لهذا الطلب' }), h('span', { class: 'val', dir: 'ltr', text: registered }))) : null,
    needInput ? field(registered ? 'اسمك بالحروف اللاتينية كما هو مسجَّل في حسابك لدى بريد الجزائر (يظهر آلياً في خانة Donneur d\'ordre)' : 'اسمك الكامل كما هو مسجَّل في حسابك لدى بريد الجزائر، وهو ما يظهر آلياً في خانة Donneur d\'ordre (بالحروف اللاتينية)', inp, 'الاسم واللقب المسجَّلان لدى البريد (كما في بطاقة التعريف)، مثال: Karim Benali') : null,
    notice('info', 'info', 'يجب أن تكون أنت المودِع بنفسك: وصل CCP الذي يحمل اسماً آخر يُرفض آلياً، حتى لو كان الاسم لأحد أقاربك، ولا يستطيع البائع تجاوز ذلك.'),
    err, go);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault(); setErr(err, null);
    const body = { method: 'ccp' };
    if (needInput) { const v = inp.value.trim(); if (!v) { setErr(err, 'اكتب اسمك الكامل بالحروف اللاتينية.'); inp.focus(); return; } if (registered) body.buyer_name_latin = v; else body.buyer_name = v; }
    go.disabled = true;
    try {
      const r = await api('POST', pth('/method'), body);
      const { state, ...pay } = r;
      session.pay = pay; session.state = state || 'PAYMENT_PENDING'; session.state_reason = 'payment_details_revealed';
      if (!session.buyer_name) session.buyer_name = body.buyer_name || null;
      route();
    } catch (ex) { if (await resync(ex)) return; go.disabled = false; setErr(err, errText(ex)); }
  });
  show(card(h('h2', { text: 'من سيودِع المبلغ؟' }), h('p', { class: 'muted small', text: 'قبل عرض بيانات الحساب، نحتاج اسم المودِع كما سيظهر على وصل CCP.' }), form,
    h('button', { type: 'button', class: 'btn', text: 'رجوع', onclick: () => viewMethod() })));
  if (needInput) inp.focus();
}

/* ----------------------------------------------------------- payment view */
function viewPay() {
  const pay = session.pay;
  const waiting = session.state === 'PROOF_RECEIVED' || session.state === 'VERIFYING';
  const nodes = [];
  if (flash) { nodes.push(notice(flash.kind || 'warn', 'alert', flash.text)); flash = null; }
  if (waiting) {
    nodes.push(card(h('div', { class: 'result r-wait' }, h('div', { class: 'big-ico pulse' }, icon('clock')), h('h2', { text: session.state === 'VERIFYING' ? 'جارٍ التحقق من إثبات التحويل…' : 'استلمنا الإثبات' }),
      h('p', { class: 'muted', text: 'لا تُغلق هذه الصفحة. ستظهر النتيجة تلقائياً خلال لحظات، ولا حاجة لإعادة الدفع.' }))));
  }
  if (!waiting && session.state === 'PAYMENT_PENDING' && session.state_reason === 'source_unverified') nodes.push(notice('warn', 'alert', 'وصلتنا رسالة لكن لم نستطع إثبات أنها صادرة من بريدي موب مباشرة (قد تكون أُعيد توجيهها فضاع توقيع البنك). لم يُحتسب الدفع بعد: أعد إرسال وصل «Reçu pour virement» من تطبيق بريدي موب إلى العنوان المؤقت أدناه، أو أرسلها كمرفق، ضمن مهلة الإثبات.'));
  if (pay && pay.method === 'baridimob') nodes.push(payBaridi(pay, waiting));
  else if (pay && pay.method === 'ccp') nodes.push(payCcp(pay, waiting));
  else if (!waiting) nodes.push(card(notice('warn', 'alert', 'بيانات الدفع غير متاحة. أعد فتح الرابط.')));
  show(...nodes);
  startPolling();
}

function payBaridi(pay, waiting) {
  const cdEl = h('span', { class: 'countdown' });
  const late = h('div');
  onCleanup(countdown(cdEl, pay.proof_deadline, { onDone: () => mount(late, notice('warn', 'clock', 'انتهت مهلة الـ 15 دقيقة لإرسال الإثبات. إن كنت قد حوّلت وأرسلت البريد فسنتحقق منه، وإلا ستنتهي صلاحية الطلب.')) }));
  return card(
    h('div', { class: 'card-head' }, h('h2', { text: 'الدفع عبر BaridiMob' }), waiting ? null : h('div', { class: 'center' }, h('div', { class: 'xs muted', text: 'مهلة إرسال الإثبات' }), cdEl)),
    waiting ? null : h('div', null,
      h('ol', { class: 'how mb' },
        h('li', null, h('b', { text: 'حوّل المبلغ بالضبط' }), ' إلى الحساب أدناه من تطبيق بريدي موب.'),
        h('li', null, h('b', { text: 'أرسل الوصل من التطبيق مباشرة:' }), ' في تطبيق بريدي موب اختر إرسال الوصل بالبريد واكتب العنوان المؤقت أدناه بدل بريدك، خلال 15 دقيقة.'),
        h('li', null, h('b', { text: 'انتظر هنا:' }), ' يتحقق النظام تلقائياً وتتحدّث الصفحة وحدها.')),
      copyRow('رقم الحساب (RIP)', pay.rip, { copyLabel: 'رقم RIP' }),
      pay.holder_name ? h('div', { class: 'copy-row' }, h('div', { class: 'grow' }, h('span', { class: 'lbl', text: 'اسم صاحب الحساب' }), h('span', { class: 'val', text: pay.holder_name }))) : null,
      copyRow('المبلغ بالضبط (دج)', Number(pay.amount_dzd).toFixed(2), { copyLabel: 'المبلغ' }),
      copyRow('بريد الإثبات المؤقت', pay.proof_email, { copyLabel: 'البريد' }),
      notice('warn', 'alert', 'حوّل المبلغ بالضبط (', ltr(money(pay)), ') ولا تغيّر المبلغ أو الحساب. أي اختلاف يمنع التحقق الآلي.'),
      proofGuide(pay),
      late));
}

/** How to deliver the BaridiMob receipt e-mail so the bank signature survives: type the temp address in the BaridiMob app itself (direct, signed). */
function proofGuide(pay) {
  const d = h('details', { class: 'guide' },
    h('summary', { text: 'كيف أرسل الإثبات؟' }),
    h('ol', { class: 'how' },
      h('li', null, h('b', null, 'الأفضل والأسرع (من الهاتف): '), 'بعد إتمام التحويل، في تطبيق BaridiMob اختر إرسال الوصل بالبريد الإلكتروني واكتب هذا العنوان المؤقت بدل بريدك: ', ltr(pay.proof_email, 'mono'), ' ', copyButton(pay.proof_email, 'العنوان'), '. تصل رسالة ', h('b', null, '«', ltr('Reçu pour virement'), '»'), ' الأصلية من ', ltr('baridimob@poste.dz'), ' إلينا مباشرة بتوقيع البنك، فيتحقق النظام منها آلياً دون أي خطوة أخرى.'),
      h('li', null, 'إن أرسلتَ الوصل إلى بريدك أنت: وجّه الرسالة الأصلية إلى العنوان نفسه بـ«', ltr('Transférer en tant que pièce jointe'), '» (من Gmail على الحاسوب أو متصفح الهاتف بوضع سطح المكتب). هذه الطريقة تحفظ توقيع البنك أيضاً.'),
      h('li', null, 'التوجيه المضمَّن العادي (من تطبيق Gmail على الجوال) يُغيّر الرسالة فيتعذّر إثبات أصالتها فلا نؤكّدها آلياً. إن حدث ذلك ', h('b', { text: 'أعد الإرسال' }), ' مباشرة من تطبيق بريدي موب أو كمرفق، ضمن مهلة الإثبات.')),
    h('p', { class: 'xs muted', text: 'لا ترسل لقطة شاشة. يجب أن تكون الرسالة الأصلية نفسها.' }));
  d.open = true;
  return d;
}


function payCcp(pay, waiting) {
  const cdEl = h('span', { class: 'countdown' });
  const late = h('div');
  onCleanup(countdown(cdEl, pay.proof_deadline, { noWarn: true, onDone: () => mount(late, notice('warn', 'clock', 'انتهت مهلة الـ 24 ساعة. إن كنت قد رفعت الوصل فسنتحقق منه، وإلا ستنتهي صلاحية الطلب.')) }));
  const box = h('div');
  const live = pay.live_proof === true;
  if (!waiting) mount(box, live ? ccpLive(pay) : ccpUploader());
  return card(
    h('div', { class: 'card-head' }, h('h2', { text: 'الدفع عبر CCP' }), waiting ? null : h('div', { class: 'center' }, h('div', { class: 'xs muted', text: 'مهلة رفع الوصل' }), cdEl)),
    waiting ? null : h('div', null,
      live ? h('ol', { class: 'how mb' },
        h('li', null, h('b', { text: 'حوّل المبلغ بالضبط' }), ' إلى حساب CCP أدناه، بعد فتح هذه الصفحة (يجب أن يكون وقت الوصل بعد بدء الطلب).'),
        h('li', null, h('b', { text: 'عندما يصبح الوصل بيدك اضغط «دفعت في البريد ولدي الوصل الآن»' }), ': يظهر رمز مؤقت صالح 5 دقائق فقط من لحظة الضغط.'),
        h('li', null, h('b', { text: 'اكتب الرمز بيدك على الوصل' }), ' بقلم داكن وبحروف وأرقام كبيرة في مساحة فارغة بعيداً عن الأرقام المطبوعة وعن الختم.'),
        h('li', null, h('b', { text: 'صوّر الوصل بالكاميرا من هنا في ثلاثة إطارات متتالية' }), ': الوصل كاملاً، ثم مائلاً قليلاً، ثم قريباً من البيانات والرمز. لا يُقبل رفع صورة قديمة من المعرض.'))
      : h('ol', { class: 'how mb' },
        h('li', null, h('b', { text: 'حوّل المبلغ بالضبط' }), ' إلى حساب CCP أدناه، بعد فتح هذه الصفحة (يجب أن يكون وقت الوصل بعد بدء الطلب).'),
        h('li', null, h('b', { text: 'اكتب رمز الطلب بيدك على الوصل' }), ' قبل التصوير: بقلم داكن وبحروف وأرقام كبيرة واضحة في مساحة فارغة (مثل B-741) بعيداً عن الأرقام المطبوعة وعن الختم.'),
        h('li', null, h('b', { text: 'صوّر الوصل من هنا' }), ' خلال 24 ساعة: ضعه على سطح داكن داخل الإطار بالضبط، فيصبح الإطار أخضر ويلتقط التطبيق الصورة وحده. الطباعة باهتة عادةً فسيُحسَّن تباينها تلقائياً.')),
      pay.donor_name_expected ? h('div', { class: 'mb' }, notice('warn', 'alert', 'يجب أن يظهر على الوصل في خانة Donneur d\'ordre: ' + pay.donor_name_expected + ' — بلا اختصار ولا إضافة. أي اسم آخر يُرفض.')) : null,
      copyRow('رقم CCP', pay.ccp_number, { copyLabel: 'رقم CCP' }),
      copyRow('المفتاح', pay.ccp_key, { copyLabel: 'المفتاح' }),
      pay.holder_name ? h('div', { class: 'copy-row' }, h('div', { class: 'grow' }, h('span', { class: 'lbl', text: 'اسم صاحب الحساب' }), h('span', { class: 'val', text: pay.holder_name }))) : null,
      copyRow('المبلغ بالضبط (دج)', Number(pay.amount_dzd).toFixed(2), { copyLabel: 'المبلغ' }),
      live ? null : h('div', { class: 'mb' }, h('div', { class: 'small muted center', text: 'رمز الطلب — اكتبه بيدك على الوصل' }), h('div', { class: 'order-code', text: pay.code })),
      notice('info', 'info', 'مستوى التحقق من وصل CCP: تُقرأ صورة الوصل آلياً، ولا يتم التحقق من تنفيذ التحويل لدى المصدر.'),
      box, late));
}

/* ── إثبات CCP الحي: الرمز عند الضغط فقط ← كاميرا واحدة بثلاثة إطارات ← رفع قابل للاستئناف ← تحليل ← نتيجة ── */
const LIVE_FINAL_OK = ['LIVE_PROOF_VERIFIED', 'REVIEW_REQUIRED', 'REJECTED_TAMPERING', 'REJECTED_MISMATCH', 'REJECTED_THIRD_PARTY', 'REJECTED_DUPLICATE'];
function ccpLive(pay) {
  const err = errBox(), body = h('div'); let sess = null, cam = null, cdStop = null, polling = 0, analyzing = false, note = null;
  onCleanup(() => { if (cam) cam.close(); if (cdStop) cdStop(); clearTimeout(polling); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), isNet = (e) => e && (e.code === 'network' || e.status === 0);
  const stopCd = () => { if (cdStop) { cdStop(); cdStop = null; } };
  async function load() { try { const r = await api('GET', pth('/ccp/live')); sess = r && r.session; } catch (e) { if (await resync(e)) return; setErr(err, errText(e)); } paint(); }
  async function start(restart) { setErr(err, null); note = null; try { sess = await api('POST', pth('/ccp/live/start'), { restart: !!restart }); paint(); } catch (ex) { if (await resync(ex)) return; setErr(err, errText(ex)); } }
  async function sendFrame(f) {
    for (let a = 0; ; a++) {
      try { sess = await api('POST', pth('/ccp/live/' + sess.session_id + '/frame/' + f.idx), null, { raw: f.blob, contentType: 'image/jpeg', headers: { 'X-VF-Stream': f.stream, 'X-VF-Offset': String(f.offset), 'X-VF-Device': encodeURIComponent(f.device || ''), 'X-VF-Quality': encodeURIComponent(JSON.stringify(f.quality || {})) } }); return; }
      catch (e) { if (isNet(e) && a < 3) { await sleep(900 * 2 ** a); continue; } throw e; }   // الخادم يعامل إعادة رفع الإطار نفسه كعملية واحدة
    }
  }
  function openCamera() {
    setErr(err, null); if (cam) cam.close(); stopCd();
    cam = startLiveCapture({ code: sess.code, onFrame: sendFrame, onDone: () => { cam = null; analyze(); }, onCancel: () => { cam = null; load(); },
      onError: (m) => { cam = null; setErr(err, m); load(); } });
  }
  async function analyze() {
    if (analyzing || !sess) return; analyzing = true; paint();
    try {
      for (let a = 0; ; a++) {
        try { const r = await api('POST', pth('/ccp/live/' + sess.session_id + '/analyze')); sess = r.session; analyzing = false; if (r.state && r.state !== 'PAYMENT_PENDING') { await refreshAndRoute(); return; } break; }
        catch (e) { if ((isNet(e) || e.status === 503) && a < 3) { await sleep(1200 * 2 ** a); continue; } throw e; }
      }
      if (sess && sess.status === 'RECAPTURE_REQUIRED') { const why = ((sess.result && sess.result.reasons) || []).map((x) => reasonText(x)).filter(Boolean)[0]; note = { kind: 'warn', text: 'لم يكتمل التحقق' + (why ? ': ' + why : '') + '. ابدأ إثباتاً جديداً برمز جديد وصوّر الوصل بوضوح.' }; }
    } catch (ex) { analyzing = false; if (await resync(ex)) return; setErr(err, errText(ex)); }
    paint();
  }
  function paint() {
    stopCd(); clearTimeout(polling); const st = sess && sess.status;
    if (analyzing || st === 'LIVE_PROOF_ANALYZING' || st === 'LIVE_PROOF_RECEIVED') {
      mount(body, h('div', { class: 'center mt-s' }, loading('جارٍ رفع الإطارات وتحليلها… لا تغلق الصفحة')));
      if (!analyzing) { if (st === 'LIVE_PROOF_RECEIVED') analyze(); else polling = setTimeout(load, 2500); }
      return;
    }
    if (st && LIVE_FINAL_OK.includes(st)) { refreshAndRoute(); return; }
    if (st === 'LIVE_PROOF_PENDING' && sess.remaining_s > 0) {
      const partial = (sess.frames || []).length > 0, cd = h('span', { class: 'countdown', id: 'ccpcd' });
      if (partial) {
        mount(body, h('div', { class: 'mt-s' }, notice('warn', 'alert', 'انقطعت جلسة الكاميرا بعد الإطار ' + sess.frames.length + ' من 3. الإطارات الثلاثة تُلتقط في جلسة كاميرا واحدة، لذلك ابدأ من جديد برمز جديد.'),
          h('button', { type: 'button', class: 'btn primary block big mt-s', id: 'ccprestart', onclick: () => start(true) }, icon('camera'), 'ابدأ من جديد')));
        return;
      }
      cdStop = countdown(cd, nowSec() + sess.remaining_s, { onDone: () => { load(); } });
      mount(body, h('div', { class: 'mt-s' },
        h('div', { class: 'center' }, h('div', { class: 'small muted', text: 'رمز الطلب — اكتبه بيدك الآن على الوصل' }), h('div', { class: 'order-code', id: 'ccpcode', text: sess.code }), h('div', { class: 'xs muted mt-xs' }, 'صالح لمدة ', cd)),
        h('p', { class: 'small muted center', text: 'بعد كتابة الرمز افتح الكاميرا: ستلتقط الأداة ثلاثة إطارات تلقائياً (كامل، مائل، قريب).' }),
        h('button', { type: 'button', class: 'btn primary block big', id: 'ccpopen', onclick: openCamera }, icon('camera'), 'كتبت الرمز — افتح الكاميرا')));
      return;
    }
    // لا جلسة فعّالة (لم تبدأ، أو انتهى الرمز، أو طُلبت إعادة التصوير)
    const expired = st === 'EXPIRED' || (st === 'LIVE_PROOF_PENDING' && sess.remaining_s <= 0), again = !!st;   /* الجلسة تبقى PENDING خلال مهلة الرفع بعد انقضاء الرمز؛ للمشتري الرمز انتهى */
    mount(body, h('div', { class: 'mt-s' }, note ? notice(note.kind, 'alert', note.text) : null, expired ? notice('warn', 'clock', 'انتهت صلاحية الرمز (5 دقائق). ابدأ من جديد للحصول على رمز جديد.') : null,
      h('p', { class: 'small muted center', text: 'عندما يصبح الوصل بيدك اضغط الزر: لن يظهر الرمز ولن تبدأ مهلة الدقائق الخمس قبل ذلك.' }),
      h('button', { type: 'button', class: 'btn primary block big', id: 'ccpstart', onclick: () => start(again) }, icon('camera'), again ? 'ابدأ إثباتاً جديداً' : 'دفعت في البريد ولدي الوصل الآن')));
  }
  load();
  return h('div', null, h('hr', { class: 'divider' }), h('h3', { text: 'إثبات الدفع بالتصوير الحي' }), body, err);
}

/* CCP receipt capture: downscale to <=1600px JPEG before upload, <=3MB guard */
const MAX_BYTES = 3 * 1024 * 1024;
function canvasBlob(canvas, q) { return new Promise((res) => canvas.toBlob((b) => res(b), 'image/jpeg', q)); }
async function prepareImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('الملف المختار ليس صورة.');
  if (file.size > 25 * 1024 * 1024) throw new Error('الصورة كبيرة جداً. التقط صورة بدقة أقل.');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch {
    bmp = await new Promise((res, rej) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => rej(new Error('تعذّرت قراءة الصورة.')); im.src = u; });
  }
  const w = bmp.width || bmp.naturalWidth, hh = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, 1600 / Math.max(w, hh));
  const canvas = h('canvas', { class: 'preview', role: 'img', 'aria-label': 'معاينة صورة الوصل' });
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(hh * k));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  if (bmp.close) bmp.close();
  for (const q of [0.85, 0.7, 0.55]) {
    const blob = await canvasBlob(canvas, q);
    if (blob && blob.size <= MAX_BYTES) return { blob, canvas };
  }
  throw new Error('حجم الصورة بعد الضغط يتجاوز 3 ميغابايت. جرّب التقاط صورة أوضح بدقة أقل.');
}
function ccpUploader() {
  const err = errBox();
  const prevBox = h('div', { class: 'mb' });
  let blob = null;
  const fileIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr-only', id: 'ccpfile' });
  const camBtn = h('button', { type: 'button', class: 'btn primary block big', id: 'ccpcam' }, icon('camera'), 'افتح الكاميرا وصوّر الوصل');
  const pickBtn = h('label', { class: 'btn block mt-s', for: 'ccpfile', tabindex: '0' }, icon('upload'), 'أو ارفع صورة من الجهاز');
  pickBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
  let cam = null;
  onCleanup(() => { if (cam) cam.close(); });
  camBtn.addEventListener('click', () => {
    setErr(err, null); if (cam) cam.close();
    cam = startCapture({
      onDone: ({ blob: b, canvas }) => { cam = null; blob = b; canvas.className = 'preview'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'معاينة صورة الوصل'); mount(prevBox, canvas, h('p', { class: 'xs faint center', text: 'صورة محسّنة للقراءة · ' + (b.size / 1024).toFixed(0) + ' ك.ب. إن لم تكن الكتابة واضحة أعد التصوير.' })); camBtn.replaceChildren(icon('camera'), 'أعد التصوير'); sendBtn.classList.remove('hidden'); },
      onCancel: () => { cam = null; },
      onError: (m) => { cam = null; setErr(err, m); },
    });
  });
  const sendBtn = h('button', { type: 'button', class: 'btn primary block big hidden' }, icon('upload'), 'إرسال الوصل للتحقق');
  fileIn.addEventListener('change', async () => {
    setErr(err, null); mount(prevBox); sendBtn.classList.add('hidden'); blob = null;
    const f = fileIn.files && fileIn.files[0];
    if (!f) return;
    mount(prevBox, loading('جارٍ تجهيز الصورة…'));
    try {
      const r = await prepareImage(f);
      blob = r.blob;
      mount(prevBox, r.canvas, h('p', { class: 'xs faint center', text: 'حجم الصورة بعد الضغط: ' + (blob.size / 1024).toFixed(0) + ' ك.ب' }));
      sendBtn.classList.remove('hidden');
    } catch (ex) { mount(prevBox); setErr(err, ex.message); }
  });
  sendBtn.addEventListener('click', () => busy(sendBtn, async () => {
    if (!blob) return;
    setErr(err, null);
    try {
      const r = await api('POST', pth('/ccp-proof'), null, { raw: blob, contentType: 'image/jpeg' });
      if (r && r.outcome === 'retry') {
        const why = (r.reasons || []).map((x) => reasonText(x)).filter(Boolean)[0];
        flash = { kind: 'warn', text: 'لم نتمكن من قراءة الوصل بوضوح' + (why ? ' (' + why + ')' : '') + '. يمكنك تصويره من جديد بإضاءة جيدة مع ظهور رمز الطلب والمبلغ ورقم الحساب. لا يزال بإمكانك المحاولة ضمن المهلة.' };
      } else if (r && r.outcome === 'ignored') {
        flash = { kind: 'warn', text: (r.reasons || []).includes('attempts_exhausted') ? 'استُنفدت محاولات رفع الوصل لهذا الطلب. تواصل مع البائع.' : 'تعذّر معالجة الصورة الآن. حدّث الصفحة بعد لحظات.' };
      }
      await refreshAndRoute();
    } catch (ex) { if (await resync(ex)) return; setErr(err, errText(ex)); }
  }));
  return h('div', null, h('hr', { class: 'divider' }), h('h3', { text: 'تصوير الوصل' }), fileIn, camBtn, pickBtn, h('div', { class: 'mt-s' }), prevBox, sendBtn, err);
}

/* -------------------------------------------------------------- polling */
function startPolling() {
  let stopped = false, inflight = false;
  // سبب الحالة يُقارَن بما عُرض به المشهد فعلاً (يُحدَّث بعد اختيار الطريقة)؛ مقارنته بقيمة قديمة كانت تعيد رسم الصفحة بعد 4 ثوانٍ فتُغلق الكاميرا وتضيع المعاينة.
  let baseReason = session.state_reason !== undefined ? session.state_reason ?? null : undefined;
  const tick = async () => {
    if (stopped || inflight || document.hidden) return;
    inflight = true;
    try {
      const s = await loadStatus(), r = s ? s.state_reason ?? null : null;
      if (!stopped && s && s.state && baseReason === undefined && s.state === session.state) baseReason = r;
      else if (!stopped && s && s.state && (s.state !== session.state || r !== baseReason)) { stopped = true; await refreshAndRoute(); }
    } catch { /* transient: next tick */ } finally { inflight = false; }
  };
  // استعلام متدرّج: كل 4 ث في أول دقيقة ثم 8 ث ثم 15 ث — يخفّف الحمل ويبقي المشتري تحت حدود المعدّل حتى خلف عنوان IP مشترك
  const t0 = Date.now(); let tm = 0;
  const loop = () => { if (stopped) return; const age = Date.now() - t0; tm = setTimeout(async () => { await tick(); loop(); }, age < 60_000 ? 4000 : age < 240_000 ? 8000 : 15000); };
  loop();
  const vis = () => { if (!document.hidden) tick(); };
  document.addEventListener('visibilitychange', vis);
  onCleanup(() => { stopped = true; clearTimeout(tm); document.removeEventListener('visibilitychange', vis); });
}

/* --------------------------------------------------------------- result */
function appealCard() {
  const err = errBox();
  const msg = h('textarea', { class: 'textarea', id: 'appeal-msg', maxlength: '1000', placeholder: 'اشرح ما حدث (مثلاً: أنا المشتري الفعلي وأريد دفع ثمن الطلب المذكور).' });
  const btn = h('button', { type: 'submit', class: 'btn primary' }, 'إرسال الاعتراض');
  const form = h('form', { novalidate: true }, h('h3', { text: 'تقديم اعتراض' }), h('p', { class: 'muted small', text: 'إن كنت ترى أن القرار خاطئ، أرسل اعتراضاً وسيُراجَع.' }), field('رسالتك', msg), err, btn);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const m = msg.value.trim();
    if (m.length < 10) { setErr(err, 'اكتب رسالة لا تقل عن 10 أحرف.'); return; }
    busy(btn, async () => {
      try { await api('POST', pth('/appeal'), { message: m }); mount(form, notice('ok', 'check', 'تم إرسال اعتراضك. سنراجعه ونُعلم البائع بالنتيجة.')); }
      catch (ex) { setErr(err, errText(ex)); }
    });
  });
  return h('section', { class: 'card mt' }, form);
}

async function viewResult() {
  show(loading('جارٍ جلب النتيجة…'));
  let st = {};
  try { st = await loadStatus(); } catch { st = { state: session.state }; }
  const state = st.state || session.state;
  const level = st.proof_level, assurance = st.assurance;
  const retUrl = st.return_url ? safeUrl(st.return_url) : null;
  const common = { state, proof_level: level, assurance };
  const R = {
    TRANSFER_CONFIRMED: { cls: 'r-confirmed', ic: 'check', title: 'تم التحقق من إثبات التحويل وبيانات العملية',
      text: 'طابقت بيانات إثبات التحويل بيانات هذا الطلب. هذا التحقق يخصّ إثبات التحويل وبياناته؛ أما التأكد من وصول المبلغ إلى حساب البائع فهو طبقة إضافية اختيارية قد لا تكون مفعّلة لدى البائع.' },
    SETTLEMENT_VERIFIED: { cls: 'r-settled', ic: 'spark', title: 'تم التحقق من إثبات التحويل، وتأكّد وصول المبلغ',
      text: 'إضافةً إلى التحقق من إثبات التحويل، تأكّد وصول المبلغ عبر طبقة التحقق الإضافية لدى البائع.' },
    REVIEW_REQUIRED: { cls: 'r-review', ic: 'flag', title: 'طلبك بحاجة إلى مراجعة استثنائية',
      text: 'تعذّر الجزم آلياً في هذه العملية. لا تُعد الدفع: ستُراجَع العملية وسيتواصل معك البائع بالنتيجة.' },
    EXPIRED: { cls: 'r-expired', ic: 'clock', title: 'انتهت صلاحية طلب الدفع',
      text: 'انتهت مهلة هذا الطلب. إن كنت قد حوّلت المبلغ فعلاً فتواصل مع البائع واذكر رقم الطلب أدناه، ولا تُعد التحويل.' },
    REJECTED: { cls: 'r-rejected', ic: 'ban', title: 'لم يُقبل طلب الدفع', text: 'تم إيقاف هذا الطلب.' },
  }[state] || { cls: 'r-wait', ic: 'clock', title: 'جارٍ المعالجة', text: '' };
  const nodes = [card(h('div', { class: 'result ' + R.cls },
    h('div', { class: 'big-ico' }, icon(R.ic)),
    h('h2', { text: R.title }),
    h('p', { class: 'muted', text: R.text }),
    reasonText(st.state_reason) && state !== 'TRANSFER_CONFIRMED' && state !== 'SETTLEMENT_VERIFIED' ? h('p', { class: 'small', text: (state === 'REJECTED' ? 'السبب: ' : 'ملاحظة: ') + reasonText(st.state_reason) }) : null,
    h('div', { class: 'mt', style: null }, assuranceBlock(common)),
    level && proofInfo(level) && state !== 'TRANSFER_CONFIRMED' && state !== 'SETTLEMENT_VERIFIED' ? h('p', { class: 'small muted', text: proofInfo(level).desc }) : null,
    session.id ? h('p', { class: 'xs faint' }, 'رقم الطلب: ', ltr(String(session.id))) : null,
    retUrl ? h('a', { class: 'btn primary big', href: retUrl, rel: 'noopener noreferrer' }, 'العودة إلى ' + (session.merchant && session.merchant.name ? session.merchant.name : 'المتجر')) : null))];
  if (state === 'REJECTED') nodes.push(appealCard());
  show(...nodes);
}

start();
