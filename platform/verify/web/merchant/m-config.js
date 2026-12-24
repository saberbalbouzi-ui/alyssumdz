// Merchant views: accounts, protection settings, Android layer, webhooks & API keys, billing, export.
import {
  h, mount, icon, ltr, api, errText, money, moneyMinor, fmtDate, countdown, nowSec, copyRow, copyButton, field, input, select, checkbox,
  notice, loading, empty, busy, table, kv, STATES, STATE_KEYS, confirmBox, toast, unwrapList, pick, toSec, safeUrl, stateFilterOptions,
} from '../assets/vf.js';

const ErrBox = () => h('div', { 'aria-live': 'assertive' });
const showErr = (box, e) => mount(box, notice('err', 'alert', errText(e)));

/* ----------------------------------------------------------- accounts */
export function viewAccounts(box) {
  const list = h('div'); const err = ErrBox();
  const type = select([['rip', 'BaridiMob (RIP)'], ['ccp', 'CCP']], 'rip');
  const label = input({ maxlength: '60', placeholder: 'مثال: حسابي الرئيسي' });
  const rip = input({ class: 'input ltr', dir: 'ltr', inputmode: 'numeric', maxlength: '20', placeholder: '20 رقماً' });
  const ccpNo = input({ class: 'input ltr', dir: 'ltr', inputmode: 'numeric', placeholder: 'رقم الحساب' });
  const ccpKey = input({ class: 'input ltr', dir: 'ltr', inputmode: 'numeric', maxlength: '2', placeholder: 'المفتاح' });
  const holder = input({ maxlength: '80', placeholder: 'كما هو مسجَّل لدى بريد الجزائر' });
  const def = checkbox('اجعله الحساب الافتراضي', false);
  const ripF = field('رقم RIP', rip, '20 رقماً — يظهر في تطبيق بريدي موب.'); const ccpF = h('div', { class: 'form-row' }, field('رقم CCP', ccpNo), field('المفتاح', ccpKey));
  ccpF.classList.add('hidden');
  type.addEventListener('change', () => { ripF.classList.toggle('hidden', type.value !== 'rip'); ccpF.classList.toggle('hidden', type.value !== 'ccp'); });
  const btn = h('button', { type: 'submit', class: 'btn primary' }, icon('plus'), 'إضافة الحساب');
  const form = h('form', { class: 'card', novalidate: true }, h('h2', { text: 'إضافة حساب دفع' }),
    h('div', { class: 'form-row' }, field('النوع', type), field('تسمية الحساب', label)), ripF, ccpF, field('اسم صاحب الحساب', holder), def.node, err, btn);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); mount(err);
    if (!label.value.trim() || !holder.value.trim()) return mount(err, notice('err', 'alert', 'أكمل التسمية واسم صاحب الحساب.'));
    const body = { type: type.value, label: label.value.trim(), holder_name: holder.value.trim(), is_default: def.input.checked };
    if (type.value === 'rip') { if (!/^\d{20}$/.test(rip.value.trim())) return mount(err, notice('err', 'alert', 'رقم RIP يجب أن يتكوّن من 20 رقماً بالضبط.')); body.rip = rip.value.trim(); }
    else { if (!/^\d{6,12}$/.test(ccpNo.value.trim()) || !/^\d{2}$/.test(ccpKey.value.trim())) return mount(err, notice('err', 'alert', 'أدخل رقم CCP صحيحاً ومفتاحاً من رقمين.')); body.ccp_number = ccpNo.value.trim(); body.ccp_key = ccpKey.value.trim(); }
    busy(btn, async () => { try { await api('POST', '/merchant/accounts', body); toast('تمت إضافة الحساب'); form.reset(); type.dispatchEvent(new Event('change')); load(); } catch (ex) { showErr(err, ex); } });
  });
  mount(box, h('div', { class: 'two-col' }, h('section', { class: 'card' }, h('h2', { text: 'حساباتك' }), notice('info', 'shield', 'يحوّل المشتري مباشرة إلى حسابك. SABYOR Verify لا يستلم الأموال ولا يحتفظ بها.'), list), form));
  async function load() {
    mount(list, loading());
    try {
      const items = unwrapList(await api('GET', '/merchant/accounts'));
      mount(list, items.length ? h('div', { class: 'col' }, items.map((a) => h('div', { class: 'card flat tight' }, h('div', { class: 'row between' },
        h('div', { class: 'row' }, icon(a.type === 'rip' ? 'phone' : 'bank', 'lg'), h('div', null, h('b', { text: a.label || (a.type === 'rip' ? 'حساب RIP' : 'حساب CCP') }), h('div', { class: 'small muted', text: a.holder_name || '' }))),
        h('div', { class: 'row' }, a.is_default ? h('span', { class: 'badge b-confirmed', text: 'افتراضي' }) : null,
          h('button', { type: 'button', class: 'btn sm danger', 'aria-label': 'حذف الحساب ' + (a.label || ''), onclick: async (ev) => { const tgt = ev.currentTarget; if (await confirmBox('حذف هذا الحساب؟ لن يظهر للمشترين في الطلبات الجديدة.', { danger: true, ok: 'حذف' })) busy(tgt, async () => { try { await api('DELETE', '/merchant/accounts/' + encodeURIComponent(a.id)); toast('تم الحذف'); load(); } catch (ex) { toast(errText(ex), 'bad'); } }); } }, icon('trash'))),
      ), h('div', { class: 'small mt-s' }, a.type === 'rip' ? ['RIP: ', ltr(a.rip || a.rip_masked || '—', 'mono')] : ['CCP: ', ltr((a.ccp_number || a.ccp_masked || '—') + (a.ccp_key ? ' / ' + a.ccp_key : ''), 'mono')])))) : empty('لا توجد حسابات بعد. أضف حساب RIP أو CCP.'));
    } catch (e) { showErr(list, e); }
  }
  load();
}

/* --------------------------------------------------------- protection */
export function viewProtection(box) {
  mount(box, loading());
  (async () => {
    let s;
    try { s = await api('GET', '/merchant/settings'); } catch (e) { return mount(box, notice('err', 'alert', errText(e))); }
    const pr = s.protection || {};
    const name = input({ value: s.display_name || '', maxlength: '80' });
    const ttl = input({ type: 'number', class: 'input ltr', dir: 'ltr', min: '5', max: '1440', value: String(s.session_ttl_min || 60) });
    const ts = checkbox('Cloudflare Turnstile', pr.turnstile, s.turnstile_available === false ? 'غير متاح حالياً: لم تُهيَّأ خدمة Turnstile على خادم SABYOR.' : 'اختبار بشري غير مزعج قبل كشف بيانات الدفع.');
    if (s.turnstile_available === false) ts.input.disabled = true;
    const gg = checkbox('اشتراط حساب Google للمشتري', pr.require_google, s.google_available === false ? 'غير متاح حالياً: لم يُهيَّأ تسجيل الدخول بـ Google على خادم SABYOR.' : 'يرفع الحماية من الاحتيال الثلاثي لكنه يضيف خطوة للمشتري.');
    if (s.google_available === false) gg.input.disabled = true;
    const otp = select([['auto', 'تلقائي (حسب مستوى المخاطر)'], ['always', 'دائماً'], ['never', 'أبداً']], pr.otp || 'auto');
    const att = input({ type: 'number', class: 'input ltr', dir: 'ltr', min: '1', max: '3', value: String(pr.max_challenge_attempts || 2) });
    const ccp = select([['auto', 'قبول آلي عند اجتياز كل الفحوص'], ['review', 'مراجعة استثنائية دائماً لوصل CCP']], pr.ccp_policy || 'auto');
    const mask = checkbox('السماح بإخفاء اسم المستفيد في إثبات التحويل', pr.allow_masked_beneficiary, 'بعض رسائل بريدي موب تُخفي جزءاً من اسم المستفيد؛ فعّله لقبولها بعد مطابقة بقية البيانات.');
    const rvu = checkbox('إحالة الرسائل غير الموقَّعة إلى مراجعة استثنائية', pr.review_unverified, 'افتراضياً: إن وصلت رسالة تبدو صحيحة لكن أصالتها غير مثبتة (مثل توجيه مضمَّن) يُطلب من المشتري إعادة الإرسال مباشرة من تطبيق بريدي موب ضمن المهلة، دون تدخل بشري. فعّل هذا الخيار لتصلك هذه الحالات للمراجعة بدل ذلك.');
    const err = ErrBox(); const btn = h('button', { type: 'submit', class: 'btn primary' }, 'حفظ الإعدادات');
    const form = h('form', { novalidate: true },
      h('section', { class: 'card mb' }, h('h2', { text: 'عام' }), h('div', { class: 'form-row' }, field('اسم العرض للمشتري', name), field('مدة صلاحية الجلسة (بالدقائق)', ttl))),
      h('section', { class: 'card mb' }, h('h2', { text: 'الحماية من الاحتيال الثلاثي' }), ts.node, gg.node, h('div', { class: 'form-row' }, field('رمز OTP عبر SMS', otp), field('أقصى محاولات لمطابقة الصفقة', att, 'بعدها تُرفض الجلسة ويُتاح للمشتري الاعتراض.'))),
      h('section', { class: 'card mb' }, h('h2', { text: 'سياسة التحقق' }), field('وصل CCP', ccp, 'وصل CCP يُقرأ آلياً ولا يُتحقق من تنفيذ التحويل لدى المصدر، لذلك يمكنك طلب مراجعة استثنائية دائماً.'), mask.node, rvu.node),
      err, btn);
    form.addEventListener('submit', (e) => {
      e.preventDefault(); mount(err);
      const t = Number(ttl.value), a = Number(att.value);
      if (!name.value.trim()) return mount(err, notice('err', 'alert', 'أدخل اسم العرض.'));
      if (!(t >= 5 && t <= 1440)) return mount(err, notice('err', 'alert', 'مدة الصلاحية بين 5 دقائق و24 ساعة (1440 دقيقة).'));
      if (!(a >= 1 && a <= 3)) return mount(err, notice('err', 'alert', 'عدد المحاولات بين 1 و3.'));
      busy(btn, async () => {
        try {
          await api('PUT', '/merchant/settings', { display_name: name.value.trim(), session_ttl_min: t, protection: { turnstile: ts.input.checked, require_google: gg.input.checked, otp: otp.value, max_challenge_attempts: a, ccp_policy: ccp.value, allow_masked_beneficiary: mask.input.checked, review_unverified: rvu.input.checked } });
          toast('تم حفظ الإعدادات');
        } catch (ex) { showErr(err, ex); }
      });
    });
    mount(box, form);
  })();
}

/* ------------------------------------------------------------ android */
export function viewAndroid(box, ctx) {
  const stops = [];
  const pairBox = h('div'); const devBox = h('div'); const smsBox = h('div');
  const layerOn = ctx.merchant ? Boolean(Number(ctx.merchant.sms_layer)) : true;
  const pairBtn = h('button', { type: 'button', class: 'btn primary' }, icon('phone'), 'توليد رمز ربط');
  if (!layerOn) pairBtn.disabled = true;
  pairBtn.addEventListener('click', () => busy(pairBtn, async () => {
    try {
      const r = await api('POST', '/merchant/devices/pairing-code', {});
      const cd = h('span', { class: 'countdown' });
      stops.forEach((s) => s()); stops.length = 0;
      stops.push(countdown(cd, r.expires_at, { onDone: () => mount(pairBox, notice('warn', 'clock', 'انتهت صلاحية الرمز. ولِّد رمزاً جديداً.')) }));
      mount(pairBox, h('div', { class: 'card flat center' }, h('div', { class: 'muted small', text: 'أدخل هذا الرمز في تطبيق SABYOR Verify على هاتف المتجر' }), h('div', { class: 'big-code', text: r.code }),
        h('div', { class: 'row' }, h('span', { class: 'grow' }), copyButton(r.code, 'الرمز'), h('span', { class: 'muted small', text: 'ينتهي خلال' }), cd, h('span', { class: 'grow' }))));
    } catch (e) { showErr(pairBox, e); }
  }));
  mount(box,
    notice('info', 'info', h('b', { text: 'طبقة اختيارية. ' }), 'التحقق الأساسي من إثبات التحويل يعمل دون هذا التطبيق ودون اشتراك في إشعارات ECCP. يضيف التطبيق تأكيداً إضافياً لوصول المبلغ عبر قراءة إشعارات ECCP على هاتفك (المبلغ والوقت فقط، دون نص الرسالة أو رقم المرسل).'),
    layerOn ? null : notice('warn', 'lock', 'هذه الطبقة غير مفعّلة لحسابك حالياً. تواصل مع إدارة SABYOR لتفعيلها.'),
    h('div', { class: 'two-col' }, h('section', { class: 'card' }, h('h2', { text: 'ربط جهاز جديد' }), h('ol', { class: 'how' }, h('li', { text: 'ثبّت تطبيق SABYOR Verify على هاتف Android الذي يستقبل رسائل ECCP.' }), h('li', { text: 'ولِّد رمز الربط أدناه.' }), h('li', { text: 'أدخل الرمز في التطبيق خلال مدة صلاحيته.' })), pairBtn, h('div', { class: 'mt' }, pairBox)),
      h('section', { class: 'card' }, h('h2', { text: 'الأجهزة المرتبطة' }), devBox)),
    h('section', { class: 'card mt' }, h('div', { class: 'card-head' }, h('h2', { text: 'أحداث الرسائل (ECCP)' }), h('button', { type: 'button', class: 'btn sm', onclick: () => loadSms() }, icon('refresh'), 'تحديث')), smsBox));
  async function loadDev() {
    mount(devBox, loading());
    try {
      const items = unwrapList(await api('GET', '/merchant/devices'));
      mount(devBox, items.length ? table([{ label: 'الجهاز', key: 'name' }, { label: 'الإصدار', render: (d) => ltr(d.app_version || '—') }, { label: 'آخر اتصال', render: (d) => (d.last_seen ? fmtDate(toSec(d.last_seen)) : 'لم يتصل بعد') },
        { label: 'الحالة', render: (d) => h('span', { class: 'badge ' + (d.status === 'active' ? 'b-confirmed' : 'b-neutral'), text: d.status === 'active' ? 'نشط' : 'مُلغى' }) },
        { label: '', cls: 'no-label', render: (d) => d.status !== 'active' ? null : h('button', { type: 'button', class: 'btn sm danger', text: 'إلغاء الربط', onclick: async (ev) => { const tgt = ev.currentTarget; if (await confirmBox('إلغاء ربط هذا الجهاز؟ سيتوقف عن إرسال الأحداث فوراً.', { danger: true, ok: 'إلغاء الربط' })) busy(tgt, async () => { try { await api('DELETE', '/merchant/devices/' + encodeURIComponent(d.id)); toast('تم إلغاء الربط'); loadDev(); } catch (ex) { toast(errText(ex), 'bad'); } }); } }) }], items) : empty('لا توجد أجهزة مرتبطة.'));
    } catch (e) { showErr(devBox, e); }
  }
  async function loadSms() {
    mount(smsBox, loading());
    try {
      const items = unwrapList(await api('GET', '/merchant/sms-events'));
      const ST = { pending: ['قيد المطابقة', 'b-progress'], matched: ['مطابق لطلب', 'b-settled'], resolved: ['حُسم يدوياً', 'b-settled'], ambiguous: ['ملتبس: اختر الطلب', 'b-review'], unmatched: ['غير مطابق', 'b-neutral'] };
      mount(smsBox, items.length ? table([
        { label: 'المبلغ', render: (e) => ltr(moneyMinor(e.amount_minor), 'num') },
        { label: 'وقت الإشعار', render: (e) => fmtDate(toSec(pick(e, 'sms_at', 'at'))) },
        { label: 'الحالة', render: (e) => { const s = ST[e.status] || [e.status, 'b-neutral']; return h('span', { class: 'badge ' + s[1], text: s[0] }); } },
        { label: 'الطلب', render: (e) => (e.order_id ? ltr(e.order_id, 'mono') : e.status === 'ambiguous' ? resolver(e) : '—') },
      ], items) : empty('لا توجد أحداث بعد.'));
    } catch (e) { showErr(smsBox, e); }
  }
  function resolver(e) {
    const cands = e.candidates || [];
    const ctl = cands.length ? select(cands.map((c) => { const id = typeof c === 'object' ? c.id : c; return [id, id]; }), typeof cands[0] === 'object' ? cands[0].id : cands[0], { 'aria-label': 'اختيار الطلب' }) : input({ class: 'input ltr', dir: 'ltr', placeholder: 'معرّف الطلب', 'aria-label': 'معرّف الطلب' });
    const b = h('button', { type: 'button', class: 'btn sm primary', text: 'تأكيد' });
    b.addEventListener('click', () => busy(b, async () => { if (!ctl.value.trim()) return; try { await api('POST', '/merchant/sms-events/' + encodeURIComponent(e.id) + '/resolve', { order_id: ctl.value.trim() }); toast('تم ربط الحدث بالطلب'); loadSms(); } catch (ex) { toast(errText(ex), 'bad'); } }));
    return h('div', { class: 'row' }, ctl, b);
  }
  loadDev(); loadSms();
  return { dispose: () => stops.forEach((s) => s()) };
}

/* ------------------------------------------------------ webhooks & keys */
export function viewApi(box) {
  const hookBox = h('div'); const keyBox = h('div'); const secretOut = h('div'); const keyOut = h('div');
  mount(box, h('div', { class: 'two-col' }, h('section', { class: 'card' }, h('h2', { text: 'Webhook' }), hookBox, secretOut), h('section', { class: 'card' }, h('h2', { text: 'مفاتيح API' }), keyBox, keyOut)),
    h('section', { class: 'card mt' }, h('h2', { text: 'التكامل مع متجرك' }),
      h('p', { class: 'muted small', text: 'من خادم متجرك أنشئ الطلبات عبر المفتاح مع ترويسة Idempotency-Key، واستقبل نتيجة التحقق على Webhook موقَّع.' }),
      h('pre', { class: 'card flat ltr mono small', text: 'POST /v1/payments\nAuthorization: Bearer vk_live_…\nIdempotency-Key: <uuid>\n\nX-Sabyor-Signature: t=<epoch>,v1=<hmac-sha256(secret, t + "." + body)>' })));
  async function loadHook() {
    try {
      const s = await api('GET', '/merchant/settings'); const wh = s.webhook || {};
      const url = input({ type: 'url', class: 'input ltr', dir: 'ltr', value: wh.url || '', placeholder: 'https://shop.example.com/sabyor/webhook' }); const err = ErrBox();
      const save = h('button', { type: 'submit', class: 'btn primary', text: 'حفظ' });
      const rot = h('button', { type: 'button', class: 'btn', text: 'توليد سر توقيع جديد' });
      const doSave = (rotate) => async () => {
        mount(err); const u = url.value.trim();
        if (u && !/^https:\/\//i.test(u)) return mount(err, notice('err', 'alert', 'الرابط يجب أن يبدأ بـ https://'));
        try {
          const r = await api('PUT', '/merchant/settings', { webhook: rotate ? { url: u, rotate_secret: true } : { url: u } });
          toast('تم الحفظ');
          const sec = r && (r.webhook_secret || (r.webhook && r.webhook.secret));
          mount(secretOut, sec ? h('div', { class: 'secret-box mt' }, h('b', { text: 'سر التوقيع — يظهر مرة واحدة فقط، احفظه الآن' }), copyRow('Webhook secret', sec, { copyLabel: 'السر' })) : null);
        } catch (ex) { showErr(err, ex); }
      };
      const form = h('form', { novalidate: true }, field('عنوان استقبال الأحداث (HTTPS)', url, 'تُرسل الأحداث: تأكيد التحويل، التحقق الإضافي، الرفض، الانتهاء، المراجعة. تُعاد المحاولة تلقائياً عند الفشل، فأزل التكرار بمعرّف الحدث.'), err, h('div', { class: 'row' }, save, rot));
      form.addEventListener('submit', (e) => { e.preventDefault(); busy(save, doSave(false)); }); rot.addEventListener('click', () => busy(rot, doSave(true)));
      mount(hookBox, form);
    } catch (e) { showErr(hookBox, e); }
  }
  async function loadKeys() {
    try {
      const items = unwrapList(await api('GET', '/merchant/api-keys')).sort((a, b) => Number(!!a.revoked_at) - Number(!!b.revoked_at));
      const name = input({ placeholder: 'اسم المفتاح (مثال: متجر ووكومرس)', maxlength: '60', 'aria-label': 'اسم المفتاح' }); const add = h('button', { type: 'submit', class: 'btn primary' }, icon('plus'), 'مفتاح جديد');
      const f = h('form', { class: 'row', novalidate: true }, h('div', { class: 'grow' }, name), add);
      f.addEventListener('submit', (e) => { e.preventDefault(); busy(add, async () => { try { const r = await api('POST', '/merchant/api-keys', { label: name.value.trim() || 'مفتاح' }); mount(keyOut, h('div', { class: 'secret-box mt' }, h('b', { text: 'المفتاح الجديد — يظهر مرة واحدة فقط' }), copyRow('API key', r.key, { copyLabel: 'المفتاح' }))); loadKeys(); } catch (ex) { toast(errText(ex), 'bad'); } }); });
      mount(keyBox, f, h('div', { class: 'mt' }, items.length ? table([{ label: 'الاسم', render: (k) => k.label || '—' }, { label: 'البادئة', render: (k) => ltr((k.prefix || '') + '…', 'mono') }, { label: 'أُنشئ', render: (k) => fmtDate(toSec(k.created_at), true) }, { label: 'آخر استخدام', render: (k) => (k.last_used ? fmtDate(toSec(k.last_used)) : 'لم يُستخدم') },
        { label: '', cls: 'no-label', render: (k) => k.revoked_at ? h('span', { class: 'badge b-neutral', text: 'مُبطَل' }) : h('button', { type: 'button', class: 'btn sm danger', text: 'إبطال', onclick: async (ev) => { const tgt = ev.currentTarget; if (await confirmBox('إبطال هذا المفتاح؟ ستتوقف الأنظمة التي تستخدمه فوراً.', { danger: true, ok: 'إبطال' })) busy(tgt, async () => { try { await api('DELETE', '/merchant/api-keys/' + encodeURIComponent(k.id)); toast('تم الإبطال'); loadKeys(); } catch (ex) { toast(errText(ex), 'bad'); } }); } }) }], items) : empty('لا توجد مفاتيح.')));
    } catch (e) { showErr(keyBox, e); }
  }
  mount(hookBox, loading()); mount(keyBox, loading()); loadHook(); loadKeys();
}

/* ------------------------------------------------------------ billing (read-only: managed in SABYOR Apps) */
export function viewBilling(box, ctx) {
  mount(box, loading());
  (async () => {
    try {
      const sub = await api('GET', '/merchant/subscription');
      const plan = sub.plan && typeof sub.plan === 'object' ? sub.plan : null;
      const u = sub.usage || {}; const limit = Number(u.limit || 0), ops = Number(u.ops || 0);
      const pct = limit ? Math.min(100, Math.round((ops / limit) * 100)) : 0;
      const bar = h('div', { class: 'bar' + (pct >= 100 ? ' bad' : pct >= 80 ? ' warn' : ''), role: 'progressbar', 'aria-label': 'الاستهلاك', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i'));
      bar.firstChild.style.width = pct + '%';
      const manage = h('a', { class: 'btn primary', href: ctx.appsUrl(), rel: 'noopener' }, icon('card'), 'إدارة الاشتراك والرصيد');
      mount(box, h('section', { class: 'card' }, h('h2', { text: 'اشتراكك' }),
        notice('info', 'info', 'الاشتراك والرصيد والفوترة تُدار مركزياً من حسابك في SABYOR Apps. هنا تتابع الاستهلاك فقط.'),
        h('div', { class: 'kv-list mt' },
          h('div', { class: 'row between' }, h('span', { class: 'muted', text: 'الباقة الحالية' }), h('b', { text: plan ? plan.name : 'لا اشتراك فعّال' })),
          h('div', { class: 'row between' }, h('span', { class: 'muted', text: 'الحد الشهري' }), h('b', { class: 'num' }, ltr(limit ? String(limit) : 'غير محدود'), limit ? ' عملية' : '')),
          h('div', { class: 'row between' }, h('span', { class: 'muted', text: 'المستهلَك في الفترة الحالية' }), h('b', { class: 'num' }, ltr(String(ops)), ' عملية')),
          sub.period ? h('div', { class: 'row between' }, h('span', { class: 'muted', text: 'تاريخ التجديد' }), h('b', { text: fmtDate(sub.period.end, true) })) : null),
        limit ? h('div', { class: 'mt' }, bar) : null,
        pct >= 80 && limit ? notice(pct >= 100 ? 'err' : 'warn', 'alert', pct >= 100 ? 'بلغت حدّ الباقة. لن تُنشأ طلبات جديدة حتى التجديد أو ترقية الباقة من SABYOR Apps.' : 'اقتربت من حدّ الباقة.') : null,
        !plan ? notice('warn', 'lock', 'لا اشتراك فعّال في SABYOR Verify. فعّله من SABYOR Apps لإنشاء طلبات جديدة.') : null,
        h('div', { class: 'mt' }, manage)));
    } catch (e) { mount(box, notice('err', 'alert', errText(e))); }
  })();
}

/* ------------------------------------------------------------- export */
export function viewExport(box) {
  const from = input({ type: 'date', class: 'input ltr', dir: 'ltr' }); const to = input({ type: 'date', class: 'input ltr', dir: 'ltr' });
  const st = select(stateFilterOptions(), '');
  const meta = document.querySelector('meta[name="vf-api-base"]'); const base = (meta && meta.content) || '/v1';
  const a = h('a', { class: 'btn primary big', download: 'payments.csv', rel: 'noopener' }, icon('download'), 'تنزيل ملف CSV');
  const upd = () => { const q = new URLSearchParams(); if (from.value) q.set('from', String(Math.floor(Date.parse(from.value + 'T00:00:00+01:00') / 1000))); if (to.value) q.set('to', String(Math.floor(Date.parse(to.value + 'T23:59:59+01:00') / 1000))); if (st.value) q.set('state', st.value); a.setAttribute('href', base + '/merchant/payments/export.csv' + (q.toString() ? '?' + q : '')); };
  [from, to, st].forEach((x) => x.addEventListener('change', upd)); upd();
  mount(box, h('section', { class: 'card' }, h('h2', { text: 'تصدير الطلبات' }), h('p', { class: 'muted small', text: 'يُصدَّر سجل الطلبات بصيغة CSV لاستخدامه في المحاسبة. اترك الحقول فارغة لتصدير كل الطلبات.' }),
    h('div', { class: 'form-row' }, field('من تاريخ', from), field('إلى تاريخ', to), field('الحالة', st)), a));
}
