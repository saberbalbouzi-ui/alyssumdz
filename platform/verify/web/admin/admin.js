// SABYOR Verify — admin console (role === "admin"). Same-origin session cookie + X-CSRF.
import {
  h, append, mount, clear, icon, ltr, api, csrf, errText, money, fmtDate, field, input, select, checkbox, notice, loading, empty, busy, table, kv,
  stateBadge, stateFilterOptions, methodLabel, shortId, openModal, confirmBox, promptBox, toast, unwrapList, pick, toSec, brandMark, $$, moneyMinor, reasonText, CHECK_AR, checkDetail,
} from '../assets/vf.js';

const root = document.getElementById('root');
const ROUTES = [
  { id: 'overview', label: 'نظرة عامة', ic: 'home' },
  { id: 'merchants', label: 'التجار', ic: 'users' },
  { id: 'plans', label: 'الاشتراكات والباقات', ic: 'card' },
  { id: 'payments', label: 'العمليات', ic: 'list' },
  { id: 'review', label: 'الحالات الاستثنائية', ic: 'flag' },
  { id: 'reuse', label: 'محاولات إعادة الاستخدام', ic: 'refresh' },
  { id: 'fraud', label: 'إشارات الاحتيال', ic: 'alert' },
  { id: 'risk', label: 'المراقبة والقائمة السوداء', ic: 'ban' },
  { id: 'appeals', label: 'الاعتراضات', ic: 'mail' },
  { id: 'settings', label: 'إعدادات النظام', ic: 'settings' },
  { id: 'devices', label: 'الأجهزة المرتبطة', ic: 'phone' },
  { id: 'audit', label: 'سجل التدقيق', ic: 'scroll' },
];
const VIEWS = { overview, merchants, plans, payments, review, reuse, fraud, risk, appeals, settings, devices, audit };
let pageEl, titleEl, current = null, signedIn = false, deployment = 'standalone';
const integrated = () => deployment === 'integrated'; // plans/limits/ECCP entitlement are owned by SABYOR billing there
const ErrBox = () => h('div', { 'aria-live': 'assertive' });
const showErr = (box, e) => mount(box, notice('err', 'alert', errText(e)));
const nowrap = (t) => h('span', { class: 'nowrap', text: t });

/* ------------------------------------------------------------ boot/auth */
async function boot() {
  try {
    const me = await api('GET', '/me', null, { noAuthEvent: true });
        if (me.user && me.user.role === 'admin' && csrf.get()) return enter(me);
    if (me.user && me.user.role !== 'admin') return loginScreen('هذا الحساب ليس حساب إدارة.');
    return loginScreen(csrf.get() ? '' : 'انتهت الجلسة. سجّل الدخول من جديد.');
  } catch { return loginScreen(); }
}
window.addEventListener('vf:unauth', () => { if (signedIn) { signedIn = false; csrf.set(''); loginScreen('انتهت الجلسة. سجّل الدخول من جديد.'); } });

function loginScreen(msg) {
  signedIn = false; current = null;
  let boot_ = false;
  const err = ErrBox();
  const email = input({ id: 'email', type: 'email', autocomplete: 'username', class: 'input ltr', dir: 'ltr' });
  const pass = input({ id: 'pass', type: 'password', autocomplete: 'current-password', class: 'input ltr', dir: 'ltr' });
  const bt = input({ id: 'btok', type: 'password', autocomplete: 'off', class: 'input ltr', dir: 'ltr' });
  const btF = field('رمز التهيئة (Bootstrap token)', bt, 'يوفّره مسؤول الخادم لمرة واحدة فقط.'); btF.classList.add('hidden');
  const btn = h('button', { type: 'submit', class: 'btn primary block big', text: 'دخول' });
  const toggle = h('button', { type: 'button', class: 'btn ghost sm', text: 'التهيئة الأولى للنظام' });
  toggle.addEventListener('click', () => { boot_ = !boot_; btF.classList.toggle('hidden', !boot_); btn.textContent = boot_ ? 'إنشاء حساب المدير' : 'دخول'; toggle.textContent = boot_ ? 'العودة لتسجيل الدخول' : 'التهيئة الأولى للنظام'; pass.setAttribute('autocomplete', boot_ ? 'new-password' : 'current-password'); mount(err); });
  const form = h('form', { novalidate: true }, boot_ ? null : null, field('البريد الإلكتروني', email), field('كلمة المرور', pass), btF, err, btn);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!email.value.trim() || !pass.value) return mount(err, notice('err', 'alert', 'أكمل الحقول.'));
    busy(btn, async () => {
      try {
        if (boot_) {
          if (!bt.value) return mount(err, notice('err', 'alert', 'أدخل رمز التهيئة.'));
          await api('POST', '/admin/bootstrap', { email: email.value.trim(), password: pass.value }, { headers: { 'X-Bootstrap-Token': bt.value }, noAuthEvent: true, noCsrf: true });
        }
        const r = await api('POST', '/auth/login', { email: email.value.trim(), password: pass.value }, { noAuthEvent: true });
        if (!r.user || r.user.role !== 'admin') { await api('POST', '/auth/logout', {}, { noAuthEvent: true }).catch(() => {}); return mount(err, notice('err', 'alert', 'هذا الحساب ليس حساب إدارة.')); }
        csrf.set(r.csrf); enter(r);
      } catch (ex) { showErr(err, ex); }
    });
  });
  mount(root, h('div', { class: 'auth-wrap' }, h('div', { class: 'auth-card' },
    h('div', { class: 'brand center' }, brandMark(), h('span', null, 'SABYOR Verify', h('small', { text: 'لوحة الإدارة' }))),
    h('div', { class: 'card mt' }, msg ? notice('warn', 'info', msg) : null, form, h('div', { class: 'center mt-s' }, toggle)))));
  email.focus();
}

async function enter(me) {
  signedIn = true;
  try { deployment = (me.deployment || (await api('GET', '/me', null, { noAuthEvent: true })).deployment) || 'standalone'; } catch { /* keep default */ }
  const logout = () => h('button', { type: 'button', class: 'btn sm', onclick: async () => { try { await api('POST', '/auth/logout', {}); } catch { /* ignore */ } csrf.set(''); loginScreen(); } }, icon('logout'), 'خروج');
  const links = () => ROUTES.map((r) => h('a', { href: '#/' + r.id, dataset: { r: r.id } }, icon(r.ic), h('span', { text: r.label })));
  titleEl = h('h1'); pageEl = h('div', { class: 'page' });
  const who = (me.user && me.user.email) || 'admin';
  mount(root, h('div', { class: 'app' },
    h('aside', { class: 'sidebar' }, h('a', { class: 'brand', href: '#/overview' }, brandMark(), h('span', null, 'SABYOR Verify', h('small', { text: 'لوحة الإدارة' }))), h('nav', { class: 'nav', 'aria-label': 'الأقسام' }, links()),
      h('div', { class: 'side-foot' }, h('div', { class: 'user-chip' }, h('span', { class: 'avatar', text: 'م' }), h('span', { class: 'grow small break', text: who })), h('div', { class: 'mt-s' }, logout()))),
    h('div', { class: 'main' }, h('div', { class: 'mobile-nav' }, h('div', { class: 'mn-top' }, h('b', { text: 'إدارة SABYOR Verify' }), logout()), h('nav', { class: 'strip', 'aria-label': 'الأقسام' }, links())),
      h('div', { class: 'topbar' }, titleEl, h('span', { class: 'chip break', text: who })), pageEl)));
  window.removeEventListener('hashchange', onHash); window.addEventListener('hashchange', onHash);
  if (!location.hash.startsWith('#/')) history.replaceState(null, '', location.pathname + location.search + '#/overview');
  onHash();
}
function onHash() {
  if (!signedIn) return;
  const id = location.hash.replace(/^#\//, '').split('/')[0] || 'overview';
  const r = ROUTES.find((x) => x.id === id) || ROUTES[0];
  if (current && current.dispose) { try { current.dispose(); } catch { /* ignore */ } }
  for (const a of $$('[data-r]')) { if (a.dataset.r === r.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  titleEl.textContent = r.label; document.title = r.label + ' — إدارة SABYOR Verify';
  clear(pageEl); current = VIEWS[r.id](pageEl) || null; window.scrollTo({ top: 0 });
  const sel = document.querySelector('.strip [aria-current="page"]'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ------------------------------------------------------------ helpers */
const card = (title, ...c) => h('section', { class: 'card' }, title ? h('div', { class: 'card-head' }, h('h2', { text: title })) : null, ...c);
const sevBadge = (s) => h('span', { class: 'badge ' + ({ high: 'b-rejected', block: 'b-rejected', warn: 'b-review', medium: 'b-review', watch: 'b-review', info: 'b-neutral', low: 'b-neutral' }[s] || 'b-neutral'), text: { high: 'مرتفعة', warn: 'تحذير', info: 'معلومة', medium: 'متوسطة', low: 'منخفضة', block: 'حظر مؤقت', watch: 'مراقبة' }[s] || s || '—' });
const when = (v) => nowrap(fmtDate(v));
const PAGE = 50;
let merchantCache = null;
async function merchantNames() {
  if (merchantCache) return merchantCache;
  const map = {};
  try { for (let off = 0; off < 1000; off += 200) { const r = unwrapList(await api('GET', '/admin/merchants?limit=200&offset=' + off)); r.forEach((m) => { map[m.id] = m.name; }); if (r.length < 200) break; } } catch { /* names are cosmetic */ }
  merchantCache = map; return map;
}
const mName = (names, id) => (names && names[id] ? names[id] : id == null ? '—' : '#' + id);
/** Offset-paged list with a "load more" button (the admin API returns `items` only). */
function pagedList(box, path, render, emptyMsg, params) {
  let items = [], off = 0, names = {}; const list = h('div'); const more = h('div', { class: 'pager' });
  mount(box, list, more);
  async function load(app) {
    if (!app) { mount(list, loading()); items = []; off = 0; }
    const q = new URLSearchParams(Object.assign({ limit: String(PAGE), offset: String(off) }, params ? params() : {}));
    try {
      names = await merchantNames();
      const got = unwrapList(await api('GET', path + '?' + q)); items = items.concat(got); off += got.length;
      mount(list, items.length ? render(items, names) : empty(emptyMsg));
      mount(more, got.length >= PAGE ? h('button', { type: 'button', class: 'btn', text: 'تحميل المزيد', onclick: (e) => busy(e.currentTarget, () => load(true)) }) : null);
    } catch (e) { showErr(list, e); }
  }
  load();
  return { reload: () => load() };
}

/* ----------------------------------------------------------- overview */
function overview(box) {
  mount(box, loading());
  api('GET', '/admin/overview').then((o) => {
    const stat = (cls, ic, v, l) => h('div', { class: 'stat ' + cls }, h('div', { class: 'ico' }, icon(ic, 'lg')), h('div', { class: 'v', text: String(v) }), h('div', { class: 'l', text: l }));
    const by = o.counts_by_state || {};
    const rate = o.success_rate == null ? '—' : Number(o.success_rate).toFixed(Number(o.success_rate) % 1 ? 1 : 0) + '%';
    mount(box, h('div', { class: 'stats' },
      stat('s-blue', 'users', o.merchants ?? '—', 'إجمالي التجار'), stat('s-green', 'check', o.active_merchants ?? '—', 'تجار نشطون'),
      stat('s-blue', 'list', o.orders ?? '—', 'إجمالي العمليات'), stat('s-teal', 'chart', rate, 'نسبة النجاح (من المُحسومة)'),
      stat('s-green', 'check', (by.TRANSFER_CONFIRMED || 0) + (by.SETTLEMENT_VERIFIED || 0), 'إثباتات تحويل مؤكَّدة'),
      stat('s-amber', 'flag', o.review_queue ?? by.REVIEW_REQUIRED ?? 0, 'بحاجة إلى مراجعة استثنائية'), stat('s-red', 'ban', by.REJECTED || 0, 'عمليات مرفوضة'),
      stat('s-amber', 'refresh', o.reuse_attempts ?? 0, 'محاولات إعادة استخدام معرّف'), stat('s-red', 'alert', o.fraud_events_24h ?? 0, 'إشارات احتيال (24 ساعة)'),
      stat('s-blue', 'phone', o.devices ?? 0, 'أجهزة Android مرتبطة'), stat('s-blue', 'mail', o.outbox_pending ?? 0, 'Webhooks بانتظار الإرسال'), stat('s-red', 'x', o.outbox_dead ?? 0, 'Webhooks فشلت نهائياً')),
      notice('info', 'info', 'المنصة لا تعالج الأموال: تتحقق فقط من إثبات التحويل. التحقق الإضافي من وصول المبلغ (ECCP) اختياري لكل تاجر.'));
  }).catch((e) => showErr(box, e));
}

/* ----------------------------------------------------------- merchants */
function merchants(box) {
  const body = h('div');
  mount(box, integrated() ? notice('info', 'info', 'باقة التاجر وحدّه وطبقة ECCP تأتي من اشتراكه في SABYOR Apps ولا تُعدَّل من هنا. يمكنك إيقاف التاجر أو تفعيله فقط.') : null, card('التجار', body));
  async function load() {
    mount(body, loading());
    try {
      const plans = unwrapList(await api('GET', '/admin/plans').catch(() => ({ items: [] }))); const pn = Object.fromEntries(plans.map((p) => [p.id, p.name]));
      pagedList(body, '/admin/merchants', (items) => table([
        { label: 'التاجر', render: (m) => h('div', null, h('b', { text: m.name }), h('div', { class: 'xs faint' }, ltr('#' + m.id), ' · ', m.mode === 'integrated' ? 'مدمج مع SABYOR' : 'مستقل')) },
        { label: 'الحالة', render: (m) => h('span', { class: 'badge ' + (m.status === 'active' ? 'b-confirmed' : 'b-rejected'), text: m.status === 'active' ? 'نشط' : 'موقوف' }) },
        { label: 'الباقة', render: (m) => (m.plan_id ? pn[m.plan_id] || m.plan_id : 'بلا باقة') },
        { label: 'طبقة ECCP', render: (m) => h('span', { class: 'badge ' + (Number(m.sms_layer) ? 'b-settled' : 'b-neutral'), text: Number(m.sms_layer) ? 'مفعّلة' : 'غير مفعّلة' }) },
        { label: 'العمليات / حد خاص', render: (m) => ltr((m.orders ?? 0) + ' / ' + (m.ops_limit_override == null ? 'حسب الباقة' : m.ops_limit_override), 'num') },
        { label: 'التسجيل', render: (m) => when(m.created_at) },
        { label: '', cls: 'no-label', render: (m) => h('div', { class: 'row' },
          integrated() && m.mode === 'integrated' ? null : h('button', { type: 'button', class: 'btn sm', text: 'تعديل', onclick: () => editMerchant(m, plans, load) }),
          h('button', { type: 'button', class: 'btn sm ' + (m.status === 'active' ? 'danger' : 'primary'), text: m.status === 'active' ? 'إيقاف' : 'تفعيل', onclick: async (e) => {
            const to = m.status === 'active' ? 'suspended' : 'active';
            if (await confirmBox((to === 'suspended' ? 'إيقاف التاجر «' : 'تفعيل التاجر «') + m.name + '»؟', { danger: to === 'suspended', ok: to === 'suspended' ? 'إيقاف' : 'تفعيل' })) busy(e.target, async () => { try { await api('PUT', '/admin/merchants/' + encodeURIComponent(m.id), { status: to }); toast('تم التحديث'); merchantCache = null; load(); } catch (ex) { toast(errText(ex), 'bad'); } });
          } })) },
      ], items), 'لا يوجد تجار.');
    } catch (e) { showErr(body, e); }
  }
  load();
}
function editMerchant(m, plans, done) {
  const plan = select([['', 'بلا باقة']].concat(plans.map((p) => [p.id, p.name])), m.plan_id || '');
  const sms = checkbox('تفعيل طبقة التحقق من وصول المبلغ (ECCP عبر Android)', Number(m.sms_layer) === 1, 'اختيارية ولا تؤثر على التحقق الأساسي.');
  const ops = input({ type: 'number', min: '0', class: 'input ltr', dir: 'ltr', value: m.ops_limit_override == null ? '' : String(m.ops_limit_override), placeholder: 'حسب الباقة' });
  const err = ErrBox(); const ok = h('button', { type: 'button', class: 'btn primary', text: 'حفظ' });
  let mod;
  ok.addEventListener('click', () => busy(ok, async () => {
    const body = { sms_layer: sms.input.checked, ops_limit_override: ops.value === '' ? null : Number(ops.value) };
    if (plan.value) body.plan_id = plan.value; else if (m.plan_id) return mount(err, notice('err', 'alert', 'اختر باقة للتاجر.'));
    try { await api('PUT', '/admin/merchants/' + encodeURIComponent(m.id), body); toast('تم الحفظ'); mod.close(); done(); } catch (ex) { showErr(err, ex); }
  }));
  mod = openModal('تعديل: ' + m.name, h('div', null, field('الباقة', plan), sms.node, field('حد العمليات الشهرية الخاص بهذا التاجر', ops, 'اتركه فارغاً لاعتماد حد الباقة.'), err, h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', text: 'إلغاء', onclick: () => mod.close() }), ok)));
}

/* --------------------------------------------------------------- plans */
function plans(box) {
  const body = h('div');
  const add = integrated() ? null : h('button', { type: 'button', class: 'btn primary', onclick: () => editPlan(null, load) }, icon('plus'), 'باقة جديدة');
  mount(box, integrated() ? notice('info', 'info', 'الباقات والاشتراكات والفوترة تُدار مركزياً من منصة SABYOR (SABYOR Apps). هذه القائمة للاطلاع فقط.') : null, h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { text: 'الباقات' }), add), body));
  function load() {
    mount(body, loading());
    api('GET', '/admin/plans').then((r) => { const items = unwrapList(r); mount(body, items.length ? table([
      { label: 'الباقة', render: (p) => h('div', null, h('b', { text: p.name }), h('div', { class: 'xs faint' }, ltr(p.id))) }, { label: 'السعر الشهري', render: (p) => ltr(moneyMinor(p.monthly_price_minor), 'num') },
      { label: 'حد العمليات', render: (p) => (p.ops_limit ? ltr(String(p.ops_limit), 'num') : 'غير محدود') },
      { label: 'الميزات', render: (p) => h('div', { class: 'row gap-s' }, Number(p.ccp_allowed) ? h('span', { class: 'chip', text: 'CCP' }) : null, Number(p.sms_layer_allowed) ? h('span', { class: 'chip', text: 'طبقة ECCP' }) : null) },
      { label: 'الحالة', render: (p) => h('span', { class: 'badge ' + (Number(p.active) ? 'b-confirmed' : 'b-expired'), text: Number(p.active) ? 'فعّالة' : 'معطّلة' }) },
      { label: '', cls: 'no-label', render: (p) => (integrated() ? null : h('button', { type: 'button', class: 'btn sm', text: 'تعديل', onclick: () => editPlan(p, load) })) },
    ], items) : empty('لا توجد باقات.')); }).catch((e) => showErr(body, e));
  }
  load();
}
function editPlan(p, done) {
  const id = input({ value: p ? p.id : '', class: 'input ltr', dir: 'ltr', maxlength: '30', placeholder: 'pro', disabled: !!p });
  const name = input({ value: p ? p.name : '' }); const price = input({ type: 'number', min: '0', step: '0.01', class: 'input ltr', dir: 'ltr', value: p ? String(p.monthly_price_minor / 100) : '0' });
  const lim = input({ type: 'number', min: '0', class: 'input ltr', dir: 'ltr', value: p ? String(p.ops_limit ?? 0) : '50' });
  const ccp = checkbox('الدفع عبر CCP', p ? Number(p.ccp_allowed) === 1 : true); const sms = checkbox('طبقة ECCP الاختيارية', p ? Number(p.sms_layer_allowed) === 1 : false, 'لا تُشترط للتحقق الأساسي.'); const act = checkbox('الباقة فعّالة', p ? Number(p.active) === 1 : true);
  const err = ErrBox(); const ok = h('button', { type: 'button', class: 'btn primary', text: 'حفظ' }); let mod;
  ok.addEventListener('click', () => busy(ok, async () => {
    mount(err);
    if (!name.value.trim()) return mount(err, notice('err', 'alert', 'أدخل اسم الباقة.'));
    if (!p && !/^[a-z0-9_-]{2,30}$/.test(id.value.trim().toLowerCase())) return mount(err, notice('err', 'alert', 'المعرّف: 2 إلى 30 حرفاً لاتينياً صغيراً أو أرقاماً أو - أو _.'));
    const body = { name: name.value.trim(), monthly_price_minor: Math.round(Number(price.value || 0) * 100), ops_limit: Number(lim.value || 0), ccp_allowed: ccp.input.checked, sms_layer_allowed: sms.input.checked, active: act.input.checked };
    try { if (p) await api('PUT', '/admin/plans/' + encodeURIComponent(p.id), body); else await api('POST', '/admin/plans', Object.assign({ id: id.value.trim().toLowerCase() }, body)); toast('تم الحفظ'); mod.close(); done(); }
    catch (ex) { showErr(err, ex && ex.code === 'exists' ? { message: 'معرّف الباقة مستخدم من قبل.' } : ex); }
  }));
  mod = openModal(p ? 'تعديل الباقة' : 'باقة جديدة', h('div', null, field('المعرّف', id, p ? 'لا يمكن تغييره.' : 'يُستخدم داخلياً، مثل: starter'), field('الاسم', name), h('div', { class: 'form-row' }, field('السعر الشهري (دج)', price), field('حد العمليات (0 = غير محدود)', lim)), ccp.node, sms.node, act.node, err, h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', text: 'إلغاء', onclick: () => mod.close() }), ok)));
}

/* ------------------------------------------------------------ payments */
function payments(box) {
  let st = ''; const sel = select(stateFilterOptions(), ''); const body = h('div'); let pl;
  mount(box, h('section', { class: 'card' }, h('div', { class: 'toolbar' }, sel), body));
  const go = () => { pl = pagedList(body, '/admin/payments', (items, names) => opsTable(items, names), 'لا توجد عمليات.', () => (st ? { state: st } : {})); };
  sel.addEventListener('change', () => { st = sel.value; go(); }); go();
}
const opsTable = (items, names) => table([
  { label: 'العملية', render: (p) => h('div', null, h('b', { text: p.title }), h('div', { class: 'xs faint' }, ltr(shortId(p.id)))) },
  { label: 'التاجر', render: (p) => mName(names, p.merchant_id) },
  { label: 'المبلغ', render: (p) => ltr(money(p), 'num') }, { label: 'الوسيلة', render: (p) => (p.method ? methodLabel(p.method) : '—') },
  { label: 'الحالة', render: (p) => h('div', null, stateBadge(p.state), (p.state === 'REJECTED' || p.state === 'EXPIRED' || p.state === 'REVIEW_REQUIRED') && p.state_reason ? h('div', { class: 'xs faint', text: reasonText(p.state_reason, true) }) : null) }, { label: 'التاريخ', render: (p) => when(p.created_at) },
], items);

const FIELD_AR = { amount_minor: 'المبلغ المقروء', ccp_number_found: 'رقم CCP ظاهر في الوصل', ccp_key_ok: 'مفتاح CCP صحيح', code_match: 'مطابقة رمز الطلب', op_ref_tail: 'نهاية مرجع العملية', txid: 'معرّف العملية', txid_tail: 'نهاية معرّف العملية', currency: 'العملة', beneficiary_tail: 'نهاية حساب المستفيد (RIP)', beneficiary_match: 'مطابقة المستفيد', transfer_at: 'وقت التحويل', transfer_date_only: 'التاريخ فقط (بلا وقت)', amount: 'المبلغ', sender: 'المرسل', recipient: 'المستفيد', date: 'تاريخ العملية', rip: 'RIP' };
const fieldVal = (k, v) => (k === 'amount_minor' && v != null ? moneyMinor(v) : k === 'transfer_at' && Number(v) > 1e9 ? fmtDate(Number(v)) : k === 'currency' && v === 'DZD' ? 'دج' : typeof v === 'boolean' ? (v ? 'نعم' : 'لا') : v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : k === 'code_match' || k === 'beneficiary_match' ? ({ exact: 'مطابق تماماً', fuzzy: 'تطابق تقريبي', none: 'غير ظاهر' }[v] || String(v)) : String(v));
function reviewCard(p, names, done) {
  const pr = p.proof || {};
  const checks = (pr.evidence && Array.isArray(pr.evidence.checks)) ? pr.evidence.checks : [];
  const fields = Object.entries(pr.fields || {}).filter(([, v]) => v !== undefined);
  const reasons = (pr.reasons && pr.reasons.length ? pr.reasons : (p.state_reason ? [p.state_reason] : [])).map((r) => reasonText(r, true));
  const act = (decision) => {
    const note = h('textarea', { class: 'textarea', maxlength: '300', rows: '3', 'aria-label': 'ملاحظة القرار' }); const err = ErrBox(); let mod;
    const ok = h('button', { type: 'button', class: 'btn ' + (decision === 'approve' ? 'primary' : 'danger'), text: decision === 'approve' ? 'تأكيد الاعتماد' : 'تأكيد الرفض' });
    ok.addEventListener('click', () => busy(ok, async () => {
      if (note.value.trim().length < 5) return mount(err, notice('err', 'alert', 'اكتب ملاحظة من 5 أحرف على الأقل لتوثيق القرار.'));
      try { await api('POST', '/admin/review/' + encodeURIComponent(p.id), { decision, note: note.value.trim() }); toast(decision === 'approve' ? 'تم الاعتماد' : 'تم الرفض'); mod.close(); done(); } catch (ex) { showErr(err, ex); }
    }));
    mod = openModal(decision === 'approve' ? 'اعتماد العملية يدوياً' : 'رفض العملية', h('div', null,
      notice(decision === 'approve' ? 'warn' : 'info', 'alert', decision === 'approve' ? 'الاعتماد اليدوي يُسجَّل بمستوى «مراجعة يدوية» وليس «تحقق آلي»، ويُمنح الاستحقاق للتاجر بناءً على قرارك.' : 'سيُرفض الطلب ولن يُؤكَّد التحويل. يُسجَّل القرار والملاحظة في سجل التدقيق.'),
      h('p', { class: 'small', text: p.title + ' — ' + money(p) }), field('ملاحظة القرار (إلزامية)', note), err,
      h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', text: 'إلغاء', onclick: () => mod.close() }), ok)));
  };
  return h('section', { class: 'card review-card' },
    h('div', { class: 'row between' }, h('div', null, h('h3', { text: p.title }), h('div', { class: 'small muted' }, 'التاجر: ', h('b', { text: p.merchant_name || mName(names, p.merchant_id) }), ' · ', ltr(shortId(p.id), 'mono'))), stateBadge(p.state)),
    kv([['المبلغ', ltr(money(p), 'num')], ['الوسيلة', p.method ? methodLabel(p.method) : '—'], p.ccp_code ? ['رمز الطلب (CCP)', h('b', { class: 'ccp-code mono', dir: 'ltr', text: p.ccp_code })] : null, p.buyer_name ? ['اسم صاحب الطلب', h('span', { class: 'row gap-s' }, h('span', { text: p.buyer_name, dir: 'auto' }), h('span', { class: 'chip', text: { merchant: 'من التاجر', google: 'من Google', declared: 'أدخله المشتري' }[p.buyer_name_src] || '' }))] : null,
      ['وقت الإثبات', pr.received_at ? fmtDate(pr.received_at) : '—'], ['نوع الإثبات', pr.kind ? ({ transfer_email: 'بريد تحويل', email: 'بريد تحويل', ccp_image: 'صورة وصل CCP' }[pr.kind] || pr.kind) : '—'],
      pr.technical ? ['الحالة الفنية', reasonText(pr.technical, true)] : null]),
    reasons.length ? h('div', { class: 'mt-s' }, h('h4', { text: 'أسباب الإحالة' }), h('ul', { class: 'list-reset col gap-s' }, reasons.map((r) => h('li', null, h('span', { class: 'badge b-review', text: r }))))) : null,
    checks.length ? h('div', { class: 'mt-s' }, h('h4', { text: 'الفحوص' }), h('ul', { class: 'list-reset col gap-s' }, checks.map((c) => h('li', { class: 'row' }, h('span', { class: 'badge ' + (c.ok ? 'b-confirmed' : 'b-rejected'), text: c.ok ? 'ناجح' : 'فاشل' }), h('span', { class: 'grow' }, CHECK_AR[c.id] || c.id, c.detail != null && checkDetail(c.detail) ? h('span', { class: 'xs faint' }, ' — ' + checkDetail(c.detail)) : null))))) : null,
    fields.length ? h('div', { class: 'mt-s' }, h('h4', { text: 'الحقول المستخرجة' }), kv(fields.map(([k, v]) => [FIELD_AR[k] || k, h('span', { class: 'break' }, ltr(fieldVal(k, v)))]))) : null,
    h('div', { class: 'row end mt' }, h('button', { type: 'button', class: 'btn danger', text: 'رفض', onclick: () => act('reject') }), h('button', { type: 'button', class: 'btn primary', text: 'اعتماد', onclick: () => act('approve') })));
}
function review(box) {
  const body = h('div', { class: 'col gap-l' }); const more = h('div', { class: 'pager' }); let items = [], off = 0, names = {};
  mount(box, notice('info', 'flag', 'عمليات تعذّر الجزم بها آلياً (مثل بريد مُعاد توجيهه دون توقيع، أو وصل CCP غير واضح). راجع الإثبات ثم اعتمد أو ارفض. ', h('b', { text: 'الاعتماد اليدوي يُسجَّل بمستوى «مراجعة يدوية» وليس «تحقق آلي».' })), h('div', { class: 'mt' }), body, more);
  async function load(app) {
    if (!app) { mount(body, loading()); items = []; off = 0; }
    try {
      names = await merchantNames();
      const got = unwrapList(await api('GET', '/admin/review-queue?limit=20&offset=' + off)); items = items.concat(got); off += got.length;
      mount(body, items.length ? items.map((p) => reviewCard(p, names, () => load())) : card('', empty('لا توجد حالات قيد المراجعة.')));
      mount(more, got.length >= 20 ? h('button', { type: 'button', class: 'btn', text: 'تحميل المزيد', onclick: (e) => busy(e.currentTarget, () => load(true)) }) : null);
    } catch (e) { showErr(body, e); }
  }
  load();
}
function reuse(box) {
  const body = h('div'); mount(box, notice('info', 'info', 'محاولات استخدام معرّف عملية أو بريد أو وصل سبق قبوله لطلب آخر.'), h('div', { class: 'mt' }), card('محاولات إعادة استخدام المعرّفات', body));
  pagedList(body, '/admin/reuse-attempts', (items, names) => table([{ label: 'الوقت', render: (r) => when(r.at) }, { label: 'نوع المعرّف', render: (r) => ltr(r.kind || '—') }, { label: 'الطلب المحاوِل', render: (r) => ltr(r.order_id || '—', 'mono') },
    { label: 'الطلب الأصلي', render: (r) => ltr(r.original_order_id || '—', 'mono') }, { label: 'التاجر', render: (r) => mName(names, r.merchant_id) }, { label: 'بصمة المعرّف', render: (r) => ltr(r.txid_hash ? String(r.txid_hash).slice(0, 12) + '…' : '—', 'mono') }, { label: 'التفاصيل', render: (r) => h('span', { class: 'break small', text: r.detail || '' }) }], items), 'لا توجد محاولات.');
}
const detailText = (d) => { if (d == null || d === '') return ''; if (typeof d !== 'object') return String(d); return Object.entries(d).map(([k, v]) => k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(' · '); };
function fraud(box) {
  const body = h('div'); mount(box, card('إشارات الاحتيال', body));
  pagedList(body, '/admin/fraud-events', (items, names) => table([{ label: 'الوقت', render: (r) => when(r.at) }, { label: 'النوع', render: (r) => ltr(r.kind || '—') }, { label: 'الخطورة', render: (r) => sevBadge(r.severity) }, { label: 'الطلب', render: (r) => ltr(r.order_id || '—', 'mono') }, { label: 'التاجر', render: (r) => mName(names, r.merchant_id) }, { label: 'التفاصيل', render: (r) => h('span', { class: 'break small', dir: 'ltr', text: detailText(r.detail) }) }], items), 'لا توجد إشارات.');
}

/* ------------------------------------------------------------- risk list */
const RISK_KIND = { phone: 'هاتف', device: 'جهاز', google: 'حساب Google' };
function risk(box) {
  const body = h('div'); let pl;
  const add = h('button', { type: 'button', class: 'btn primary', onclick: () => addRisk(() => pl.reload()) }, icon('plus'), 'إضافة إدراج');
  mount(box, notice('warn', 'info', h('b', { text: 'ليس حكماً مطلقاً. ' }), '«مراقبة» ترفع مستوى التحقق على صاحب القيمة، و«حظر مؤقت» يوقف طلباته حتى تاريخ الانتهاء. لكل إدراج مصدر وتاريخ وانتهاء، ويحق لصاحبه تقديم اعتراض من صفحة الدفع، فيُراجَع في قسم «الاعتراضات». القيم محفوظة كبصمة مشفّرة ولا تُعرض.'), h('div', { class: 'mt' }),
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { text: 'القائمة' }), add), body));
  const AP = { none: ['لا اعتراض', 'b-neutral'], open: ['اعتراض مفتوح', 'b-review'], accepted: ['اعتراض مقبول', 'b-confirmed'], rejected: ['اعتراض مرفوض', 'b-expired'] };
  const now = () => Math.floor(Date.now() / 1000);
  pl = pagedList(body, '/admin/risk-list', (items) => table([
    { label: 'النوع', render: (r) => RISK_KIND[r.kind] || r.kind }, { label: 'البصمة', render: (r) => ltr(r.value_hash ? String(r.value_hash).slice(0, 10) + '…' : '—', 'mono') },
    { label: 'المستوى', render: (r) => sevBadge(r.severity) }, { label: 'المصدر', render: (r) => r.source }, { label: 'السبب', render: (r) => h('span', { class: 'break', text: r.reason || '' }) },
    { label: 'أُدرج في', render: (r) => when(r.created_at) }, { label: 'ينتهي', render: (r) => (r.expires_at ? when(r.expires_at) : 'بلا انتهاء') },
    { label: 'الحالة', render: (r) => { const lifted = r.status === 'lifted', expired = r.expires_at && r.expires_at <= now(); return h('span', { class: 'badge ' + (lifted ? 'b-neutral' : expired ? 'b-expired' : 'b-review'), text: lifted ? 'مرفوع' : expired ? 'منتهٍ' : 'ساري' }); } },
    { label: 'الاعتراض', render: (r) => { const a = AP[r.appeal_status] || AP.none; return h('span', { class: 'badge ' + a[1], text: a[0] }); } },
    { label: '', cls: 'no-label', render: (r) => (r.status === 'lifted' ? null : h('button', { type: 'button', class: 'btn sm danger', text: 'رفع الإدراج', onclick: async (e) => { const tgt = e.currentTarget; if (await confirmBox('رفع هذا الإدراج؟ سيعود التعامل مع صاحبه بشكل عادي.', { ok: 'رفع الإدراج' })) busy(tgt, async () => { try { await api('PUT', '/admin/risk-list/' + encodeURIComponent(r.id), { status: 'lifted' }); toast('تم الرفع'); pl.reload(); } catch (ex) { toast(errText(ex), 'bad'); } }); } })) },
  ], items), 'القائمة فارغة.');
}
function addRisk(done) {
  const kind = select(Object.entries(RISK_KIND), 'phone'); const val = input({ class: 'input ltr', dir: 'ltr', placeholder: '05XXXXXXXX' });
  const sev = select([['watch', 'مراقبة (ترفع مستوى التحقق)'], ['block', 'حظر مؤقت']], 'watch'); const reason = input({ maxlength: '200' }); const source = input({ maxlength: '100', placeholder: 'مثال: بلاغ تاجر، مراجعة داخلية' });
  const days = input({ type: 'number', min: '1', max: '365', class: 'input ltr', dir: 'ltr', value: '30' });
  const err = ErrBox(); const ok = h('button', { type: 'button', class: 'btn primary', text: 'إضافة' }); let mod;
  kind.addEventListener('change', () => { val.placeholder = { phone: '05XXXXXXXX', device: 'بصمة الجهاز (SHA-256)', google: 'معرّف حساب Google (sub)' }[kind.value]; });
  ok.addEventListener('click', () => busy(ok, async () => {
    mount(err);
    if (!val.value.trim()) return mount(err, notice('err', 'alert', 'أدخل القيمة.'));
    if (reason.value.trim().length < 5) return mount(err, notice('err', 'alert', 'السبب 5 أحرف على الأقل.'));
    if (source.value.trim().length < 3) return mount(err, notice('err', 'alert', 'المصدر 3 أحرف على الأقل.'));
    try { await api('POST', '/admin/risk-list', { kind: kind.value, value: val.value.trim(), severity: sev.value, reason: reason.value.trim(), source: source.value.trim(), expires_in_days: Number(days.value || 30) }); toast('تمت الإضافة'); mod.close(); done(); } catch (ex) { showErr(err, ex); }
  }));
  mod = openModal('إضافة إدراج', h('div', null, h('div', { class: 'form-row' }, field('النوع', kind), field('المستوى', sev)), field('القيمة', val, 'تُحفظ كبصمة مشفّرة ولا يمكن استرجاعها.'), field('السبب (يُسجَّل في التدقيق)', reason), field('المصدر', source), field('مدة الإدراج (أيام)', days, 'ينتهي تلقائياً؛ الحظر المؤقت حتى 180 يوماً.'), err, h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', text: 'إلغاء', onclick: () => mod.close() }), ok)));
}

/* --------------------------------------------------------------- appeals */
const APS = { open: ['مفتوح', 'b-review'], accepted: ['قُبل', 'b-confirmed'], rejected: ['رُفض', 'b-expired'] };
function appeals(box) {
  const body = h('div'); mount(box, card('الاعتراضات', body)); let pl;
  pl = pagedList(body, '/admin/appeals', (items) => table([
    { label: 'الطلب', render: (a) => (a.order_id ? ltr(a.order_id, 'mono') : '—') }, { label: 'الإدراج', render: (a) => (a.risk_id ? ltr('#' + a.risk_id) : '—') },
    { label: 'الرسالة', render: (a) => h('span', { class: 'break', text: a.message }) }, { label: 'التاريخ', render: (a) => when(a.created_at) },
    { label: 'الحالة', render: (a) => { const x = APS[a.status] || [a.status, 'b-neutral']; return h('div', null, h('span', { class: 'badge ' + x[1], text: x[0] }), a.resolution ? h('div', { class: 'xs faint break', text: a.resolution }) : null); } },
    { label: '', cls: 'no-label', render: (a) => (a.status === 'open' ? h('button', { type: 'button', class: 'btn sm primary', text: 'البتّ', onclick: () => resolveAppeal(a, () => pl.reload()) }) : null) },
  ], items), 'لا توجد اعتراضات.');
}
function resolveAppeal(a, done) {
  const dec = select([['accept', 'قبول الاعتراض (رفع القيد)'], ['reject', 'رفض الاعتراض']], 'accept'); const note = h('textarea', { class: 'textarea', maxlength: '300' }); const err = ErrBox();
  const ok = h('button', { type: 'button', class: 'btn primary', text: 'تأكيد' }); let mod;
  ok.addEventListener('click', () => busy(ok, async () => { try { await api('POST', '/admin/appeals/' + encodeURIComponent(a.id) + '/resolve', { decision: dec.value, note: note.value.trim() }); toast('تم البتّ'); mod.close(); done(); } catch (ex) { showErr(err, ex); } }));
  mod = openModal('البتّ في الاعتراض', h('div', null, h('p', { class: 'small muted break', text: a.message }), field('القرار', dec), field('ملاحظة (تُسجَّل في التدقيق)', note), err, h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', text: 'إلغاء', onclick: () => mod.close() }), ok)));
}

/* -------------------------------------------------------------- settings */
const SET_LABELS = {
  trusted_sender_domains: 'نطاقات DKIM الموثوقة لرسائل التحويل (سطر لكل نطاق)', accept_upstream_auth: 'قبول نتيجة التوثيق من خادم البريد الأعلى', upstream_authserv_id: 'معرّف خادم التوثيق الأعلى',
  proof_window_min: 'مهلة إرسال إثبات BaridiMob (دقائق)', ccp_window_hours: 'مهلة وصل CCP (ساعات)', late_grace_min: 'سماح التأخر (دقائق)', transfer_skew_min: 'فارق الساعة المسموح (دقائق)', transfer_max_age_min: 'أقصى عمر للتحويل قبل الإثبات (دقائق)',
  max_proof_attempts: 'أقصى محاولات الإثبات', challenge_max_attempts: 'أقصى محاولات سؤال المطابقة (1–3)', otp_ttl_min: 'صلاحية OTP (دقائق)', otp_max_attempts: 'أقصى محاولات OTP', settle_window_min: 'مهلة مطابقة إشعار ECCP (دقائق)',
  eccp_sender_patterns: 'أنماط مرسلي رسائل ECCP (سطر لكل نمط)', eccp_body_hints: 'كلمات دالة في نص إشعار ECCP (سطر لكل كلمة)', min_masked_digits: 'أدنى عدد أرقام ظاهرة في الحساب المُقنَّع', ocr_min_confidence: 'أدنى ثقة لقراءة الوصل (0.3–1)',
  registration_open: 'التسجيل المستقل للتجار مفتوح', min_app_version: 'أدنى إصدار لتطبيق Android', max_image_bytes: 'أقصى حجم لصورة الوصل (بايت) — للقراءة فقط', retention_days: 'مدد الاحتفاظ بالبيانات (أيام) — للقراءة فقط',
};
const SETTABLE = ['trusted_sender_domains', 'accept_upstream_auth', 'upstream_authserv_id', 'proof_window_min', 'ccp_window_hours', 'late_grace_min', 'transfer_skew_min', 'transfer_max_age_min', 'max_proof_attempts', 'challenge_max_attempts', 'settle_window_min', 'eccp_sender_patterns', 'eccp_body_hints', 'min_masked_digits', 'ocr_min_confidence', 'otp_ttl_min', 'otp_max_attempts', 'registration_open', 'min_app_version'];
/** Build a generic form control for a JSON value. Returns { node, read() }. */
function jsonField(key, value, readonly) {
  const label = SET_LABELS[key] || key;
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return { node: field(label, h('pre', { class: 'ltr', dir: 'ltr', text: JSON.stringify(value, null, 2) })), read: () => value };
  }
  if (typeof value === 'boolean') { const c = checkbox(label, value); if (readonly) c.input.disabled = true; return { node: c.node, read: () => c.input.checked }; }
  if (typeof value === 'number') { const i = input({ type: 'number', step: 'any', class: 'input ltr', dir: 'ltr', value: String(value), disabled: !!readonly }); return { node: field(label, i), read: () => (i.value === '' ? 0 : Number(i.value)) }; }
  if (Array.isArray(value)) { const t = h('textarea', { class: 'textarea ltr', dir: 'ltr', value: value.join('\n'), rows: String(Math.min(8, Math.max(2, value.length + 1))) }); return { node: field(label, t, 'قيمة واحدة في كل سطر'), read: () => t.value.split('\n').map((x) => x.trim()).filter(Boolean) }; }
  const i = input({ value: String(value ?? ''), class: 'input ltr', dir: 'ltr', disabled: !!readonly }); return { node: field(label, i), read: () => i.value };
}
function settings(box) {
  mount(box, loading());
  api('GET', '/admin/settings').then((r) => {
    const s = r.settings || r;
    const fields = Object.entries(s).map(([k, v]) => [k, jsonField(k, v, !SETTABLE.includes(k))]);
    const err = ErrBox(); const btn = h('button', { type: 'submit', class: 'btn primary', text: 'حفظ الإعدادات' });
    const form = h('form', { class: 'json-form', novalidate: true }, fields.map(([, f]) => f.node), err, btn);
    form.addEventListener('submit', (e) => {
      e.preventDefault(); mount(err);
      const out = {}; for (const [k, f] of fields) if (SETTABLE.includes(k)) out[k] = f.read();
      busy(btn, async () => { try { const res = await api('PUT', '/admin/settings', out); toast('تم حفظ إعدادات النظام'); mount(err, res && res.changed ? notice('ok', 'check', 'تم الحفظ. القيم المعتمدة حسب حدود الخادم قد تختلف قليلاً عمّا أدخلته؛ أعد فتح الصفحة للتأكد.') : null); } catch (ex) { showErr(err, ex); } });
    });
    mount(box, notice('warn', 'alert', 'تغييرات هذه الصفحة تؤثر على كل التجار وتُسجَّل في سجل التدقيق. إن بقيت قائمة نطاقات DKIM الموثوقة فارغة فلن يُؤكَّد أي تحويل آلياً.'), h('div', { class: 'mt' }), h('section', { class: 'card' }, form));
  }).catch((e) => showErr(box, e));
}

/* --------------------------------------------------------- devices / audit */
function devices(box) {
  const body = h('div'); mount(box, card('الأجهزة المرتبطة (طبقة ECCP)', body)); let pl;
  pl = pagedList(body, '/admin/devices', (items, names) => table([{ label: 'الجهاز', key: 'name' }, { label: 'التاجر', render: (d) => mName(names, d.merchant_id) }, { label: 'الحالة', render: (d) => h('span', { class: 'badge ' + (d.status === 'active' ? 'b-confirmed' : 'b-neutral'), text: d.status === 'active' ? 'نشط' : 'مُلغى' }) },
    { label: 'الإصدار', render: (d) => ltr(d.app_version || '—') }, { label: 'ارتُبط في', render: (d) => when(d.paired_at) }, { label: 'آخر اتصال', render: (d) => (d.last_seen ? when(d.last_seen) : 'لم يتصل') },
    { label: '', cls: 'no-label', render: (d) => (d.status !== 'active' ? null : h('button', { type: 'button', class: 'btn sm danger', text: 'إلغاء الربط', onclick: async (e) => { const tgt = e.currentTarget; if (await confirmBox('إلغاء ربط الجهاز «' + d.name + '»؟', { danger: true, ok: 'إلغاء الربط' })) busy(e.target, async () => { try { await api('DELETE', '/admin/devices/' + encodeURIComponent(d.id)); toast('تم الإلغاء'); pl.reload(); } catch (ex) { toast(errText(ex), 'bad'); } }); } })) }], items), 'لا توجد أجهزة.');
}
function audit(box) {
  let items = [], next = null; const list = h('div'); const more = h('div', { class: 'pager' });
  mount(box, card('سجل التدقيق', list, more));
  async function load(app) {
    if (!app) mount(list, loading());
    const q = new URLSearchParams({ limit: '100' }); if (app && next) q.set('after', next);
    try { const r = await api('GET', '/admin/audit?' + q); items = (app ? items : []).concat(unwrapList(r)); next = r && r.next ? r.next : null;
      mount(list, items.length ? table([{ label: 'الوقت', render: (a) => when(a.at) }, { label: 'المنفِّذ', render: (a) => ltr(a.actor || '—') }, { label: 'الإجراء', render: (a) => ltr(a.action || '—', 'mono') }, { label: 'الهدف', render: (a) => ltr(a.target == null ? '—' : String(a.target), 'mono') }, { label: 'التفاصيل', render: (a) => h('span', { class: 'break small', dir: 'ltr', text: detailText(a.detail) }) }], items) : empty('لا سجلات.'));
      mount(more, next ? h('button', { type: 'button', class: 'btn', text: 'تحميل المزيد', onclick: (e) => busy(e.currentTarget, () => load(true)) }) : null);
    } catch (e) { showErr(list, e); }
  }
  load();
}

boot();
