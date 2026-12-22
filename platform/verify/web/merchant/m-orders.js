// Merchant views: overview, orders (+detail drawer), create payment, sessions.
import {
  h, append, mount, clear, icon, ltr, api, errText, money, moneyMinor, fmtDate, fmtDur, nowSec, countdown, copyRow, copyButton, field, input, select, checkbox,
  notice, loading, empty, busy, table, kv, stateBadge, STATES, STATE_KEYS, assuranceBlock, proofInfo, methodLabel, shortId, stateFilterOptions,
  openDrawer, confirmBox, promptBox, transitionInfo, reasonText, CHECK_AR, checkDetail, safeUrl, debounce, pick, toast, unwrapList, ACTIVE_STATES, toSec,
} from '../assets/vf.js';

const CANCELLABLE = ['CREATED', 'IDENTITY_CHECKED', 'DEAL_MATCHED', 'PAYMENT_PENDING'];
const IN_PROGRESS = ['CREATED', 'IDENTITY_CHECKED', 'DEAL_MATCHED', 'PAYMENT_PENDING', 'PROOF_RECEIVED', 'VERIFYING'];

/* ----------------------------------------------------------- overview */
export function viewOverview(box, ctx) {
  mount(box, loading());
  let alive = true;
  (async () => {
    try {
      const [stats, recent] = await Promise.all([api('GET', '/merchant/stats'), api('GET', '/merchant/payments?limit=6')]);
      if (!alive) return;
      const c = stats.counts_by_state || {};
      const total = pick(stats, 'total') ?? Object.values(c).reduce((a, b) => a + b, 0);
      const inprog = IN_PROGRESS.reduce((a, k) => a + (c[k] || 0), 0);
      const rate = stats.success_rate == null ? null : Number(stats.success_rate);
      const stat = (cls, ic, value, label) => h('div', { class: 'stat ' + cls }, h('div', { class: 'ico' }, icon(ic, 'lg')), h('div', { class: 'v', text: value }), h('div', { class: 'l', text: label }));
      const max = Math.max(1, ...STATE_KEYS.map((k) => c[k] || 0));
      const dist = h('div', { class: 'hbars' }, STATE_KEYS.filter((k) => c[k]).map((k) => h('div', { class: 'hb' }, stateBadge(k), h('div', { class: 'bar f-' + (STATES[k].cls || 'b-neutral').slice(2) }, h('i')), h('span', { class: 'num', text: String(c[k]) }))));
      // bar widths through CSSOM (CSP-safe)
      STATE_KEYS.filter((k) => c[k]).forEach((k, i) => { dist.children[i].querySelector('i').style.width = Math.round((c[k] / max) * 100) + '%'; });
      mount(box,
        notice('info', 'info', h('b', { text: 'التحقق الأساسي لا يتطلب اشتراك ECCP. ' }), 'يتم تأكيد إثبات التحويل تلقائياً. إشعارات ECCP عبر تطبيق Android خدمة إضافية اختيارية للتحقق من وصول المبلغ.'),
        h('div', { class: 'stats' },
          stat('s-green', 'shield-check', moneyMinor(stats.confirmed_minor_total || 0), 'إجمالي المبالغ المتحقَّق من إثبات تحويلها'),
          stat('s-blue', 'list', String(total), 'إجمالي الطلبات'),
          stat('s-teal', 'chart', rate == null ? '—' : rate.toFixed(rate % 1 ? 1 : 0) + '%', 'نسبة النجاح (من الطلبات المُحسومة)'),
          stat('s-blue', 'clock', String(inprog), 'قيد التنفيذ'),
          stat('s-amber', 'flag', String(c.REVIEW_REQUIRED || 0), 'بحاجة إلى مراجعة استثنائية'),
          stat('s-red', 'ban', String(c.REJECTED || 0), 'مرفوضة')),
        h('div', { class: 'col gap-l' },
          h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { text: 'توزيع الحالات' })), total ? dist : empty('لا طلبات بعد.')),
          h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', { text: 'آخر الطلبات' }), h('a', { class: 'btn sm', href: '#/orders', text: 'عرض الكل' })),
            unwrapList(recent).length ? ordersTable(unwrapList(recent), (p) => ctx.go('orders', p.id)) : empty('لا طلبات بعد. أنشئ أول طلب دفع.'))));
    } catch (e) { if (alive) mount(box, notice('err', 'alert', errText(e))); }
  })();
  return { dispose: () => { alive = false; } };
}

/* ------------------------------------------------------------- orders */
function ordersTable(items, onRow) {
  return table([
    { label: 'الطلب', render: (p) => h('div', null, h('b', { text: p.title || '—' }), h('div', { class: 'xs faint' }, ltr(shortId(p.id)))) },
    { label: 'المبلغ', render: (p) => h('span', { class: 'num' }, ltr(money(p))) },
    { label: 'الوسيلة', render: (p) => (p.ccp_code ? h('span', { class: 'row gap-s' }, methodLabel(p.method), h('span', { class: 'chip mono', dir: 'ltr', title: 'رمز الطلب على وصل CCP', text: p.ccp_code })) : methodLabel(p.method)) },
    { label: 'الحالة', render: (p) => h('div', { class: 'col gap-s' }, stateBadge(p.state)) },
    { label: 'التاريخ', render: (p) => h('span', { class: 'nowrap', text: fmtDate(p.created_at) }) },
  ], items, { onRow });
}

export function viewOrders(box, ctx, param) {
  let stateSel = '', q = '', items = [], next = null, drawer = null, openId = null;
  const sel = select(stateFilterOptions(), '', { 'aria-label': 'تصفية بالحالة' });
  const search = input({ type: 'search', placeholder: 'بحث بالعنوان أو المعرّف أو الرمز…', 'aria-label': 'بحث' });
  const refresh = h('button', { type: 'button', class: 'btn sm' }, icon('refresh'), 'تحديث');
  const listBox = h('div');
  const more = h('div', { class: 'pager' });
  mount(box, h('section', { class: 'card' }, h('div', { class: 'toolbar' }, sel, search, refresh), listBox, more));

  async function load(append, silent) {
    if (!append && !silent) { mount(listBox, loading()); items = []; next = null; }
    const qs = new URLSearchParams({ limit: '15' });
    if (stateSel) qs.set('state', stateSel); if (q) qs.set('q', q); if (append && next) qs.set('after', next);
    try {
      const r = await api('GET', '/merchant/payments?' + qs.toString());
      items = (silent && !append ? [] : items).concat(unwrapList(r)); next = r && r.next ? r.next : null;
      mount(listBox, items.length ? ordersTable(items, (p) => ctx.go('orders', p.id)) : empty('لا توجد طلبات مطابقة.'));
      mount(more, next ? h('button', { type: 'button', class: 'btn', text: 'تحميل المزيد', onclick: (e) => busy(e.currentTarget, () => load(true)) }) : null);
    } catch (e) { mount(listBox, notice('err', 'alert', errText(e))); }
  }
  sel.addEventListener('change', () => { stateSel = sel.value; load(); });
  search.addEventListener('input', debounce(() => { q = search.value.trim(); load(); }, 350));
  refresh.addEventListener('click', () => load());

  async function open(id) {
    if (drawer) { const d = drawer; drawer = null; d.close(); }
    openId = id;
    const dr = openDrawer('تفاصيل الطلب', loading(), { onClose: () => { if (drawer === dr) { drawer = null; openId = null; if (location.hash.startsWith('#/orders/')) history.replaceState(null, '', '#/orders'); load(false, true); } } });
    drawer = dr;
    try {
      const p = await api('GET', '/merchant/payments/' + encodeURIComponent(id));
      if (drawer !== dr) return;
      dr.setTitle(p.title || 'تفاصيل الطلب');
      dr.setBody(detailBody(p, ctx, async () => { await load(); await open(id); }));
      dr.lastState = p.state; load(false, true); // the list may be older than this detail view
    } catch (e) { dr.setBody(notice('err', 'alert', errText(e))); }
  }
  // live refresh: keep the list (and an open detail) current while the page is visible
  const tick = setInterval(async () => {
    if (document.hidden || !box.isConnected) return;
    load(false, true);
    if (drawer && openId && !document.querySelector('.modal')) {
      const dr = drawer, id = openId;
      try { const p = await api('GET', '/merchant/payments/' + encodeURIComponent(id)); if (drawer === dr && dr.lastState !== p.state) { dr.lastState = p.state; dr.setBody(detailBody(p, ctx, async () => { await load(); await open(id); })); } } catch { /* ignore */ }
    }
  }, 8000);
  load().then(() => { if (param) open(param); });
  return {
    onParam: (p) => { if (p) { if (p !== openId) open(p); } else { load(false, true); if (drawer) { const d = drawer; drawer = null; openId = null; d.close(); } } },
    dispose: () => { clearInterval(tick); if (drawer) drawer.close(); },
  };
}

const CATEGORY_AR = { electronics: 'إلكترونيات', vehicles: 'مركبات', home: 'أثاث ومنزل', appliances: 'أجهزة منزلية', clothing: 'ملابس وأحذية', beauty: 'تجميل وعناية', food: 'مواد غذائية', realestate: 'عقارات', services: 'خدمات', digital: 'رقمي واشتراكات', education: 'كتب وتعليم', health: 'صحة ومعدات', construction: 'بناء وأدوات', other: 'أخرى' };
const RISK_AR = { low: 'منخفض', medium: 'متوسط', high: 'مرتفع' };
function ccpCodeCell(code) {
  return h('span', { class: 'row gap-s' }, h('b', { class: 'ccp-code mono', dir: 'ltr', text: code }), copyButton(code, 'رمز الطلب'));
}
function detailBody(p, ctx, reload) {
  const wrap = h('div', { class: 'col gap-l' });
  const actions = h('div', { class: 'row' });
  const err = h('div');
  const run = (btn, fn) => busy(btn, async () => { try { await fn(); } catch (e) { mount(err, notice('err', 'alert', errText(e))); } });
  if (CANCELLABLE.includes(p.state)) {
    const b = h('button', { type: 'button', class: 'btn danger' }, icon('x'), 'إلغاء الطلب');
    b.addEventListener('click', () => run(b, async () => { if (await confirmBox('سيُلغى هذا الطلب ولن يستطيع المشتري إكماله. متابعة؟', { danger: true, ok: 'إلغاء الطلب', cancel: 'تراجع' })) { await api('POST', '/merchant/payments/' + encodeURIComponent(p.id) + '/cancel', {}); toast('تم إلغاء الطلب'); await reload(); } }));
    actions.appendChild(b);
  }
  if (p.state === 'REVIEW_REQUIRED') {
    const mk = (decision, label, cls, ic) => {
      const b = h('button', { type: 'button', class: 'btn ' + cls }, icon(ic), label);
      b.addEventListener('click', () => run(b, async () => {
        const note = await promptBox(decision === 'approve' ? 'اعتماد العملية' : 'رفض العملية', { label: 'ملاحظة القرار (إلزامية)', required: true, ok: label });
        if (note === null) return;
        await api('POST', '/merchant/payments/' + encodeURIComponent(p.id) + '/review', { decision, note }); toast('تم تسجيل القرار'); await reload();
      }));
      return b;
    };
    actions.append(mk('approve', 'اعتماد', 'primary', 'check'), mk('reject', 'رفض', 'danger', 'x'));
  }
  const when = (v) => (v ? fmtDate(v) : null);
  append(wrap, [
    h('div', { class: 'row between' }, stateBadge(p.state), p.proof_level && proofInfo(p.proof_level) ? h('span', { class: 'chip', text: 'مستوى الإثبات: ' + proofInfo(p.proof_level).label }) : null),
    assuranceBlock(p),
    statusesBlock(p, reload),
    p.state === 'REVIEW_REQUIRED' ? notice('warn', 'flag', 'يحتاج هذا الطلب إلى قرارك: راجع الفحوص أدناه ثم اعتمد أو ارفض مع ملاحظة.') : null,
    (p.state === 'REJECTED' || p.state === 'EXPIRED' || p.state === 'REVIEW_REQUIRED') && p.state_reason ? notice('warn', 'info', 'السبب: ' + (reasonText(p.state_reason, true))) : null,
    h('section', null, h('h3', { text: 'بيانات الطلب' }), kv([
      ['المبلغ الأصلي', h('b', { class: 'num' }, ltr(money(p)))],
      ['وسيلة الدفع', p.method ? methodLabel(p.method) : 'لم تُختر بعد'],
      p.ccp_code ? ['رمز الطلب (CCP)', ccpCodeCell(p.ccp_code)] : null,
      p.buyer_name ? ['اسم صاحب الطلب', h('span', { class: 'row gap-s' }, h('span', { text: p.buyer_name, dir: 'auto' }), h('span', { class: 'chip', text: { merchant: 'من متجرك', google: 'من حساب Google', declared: 'أدخله المشتري' }[p.buyer_name_src] || '' }))] : null,
      ['المعرّف', ltr(p.id, 'mono')],
      ['اسم السلعة (للمشتري)', p.buyer_label], ['المرجع الخارجي', p.external_ref ? ltr(p.external_ref) : null], ['الفئة', CATEGORY_AR[p.category] || p.category], ['الوصف', p.description],
      ['هاتف المشتري (آخر رقمين)', p.buyer_phone_last2 ? ltr('••••••••' + p.buyer_phone_last2) : null],
      ['مستوى مخاطر المشتري', RISK_AR[p.risk_level] || null],
      ['أُنشئ في', when(p.created_at)], ['فحص الهوية', when(p.identity_at)], ['مطابقة الصفقة', when(p.matched_at)], ['كشف بيانات الدفع', when(p.pending_at)],
      ['ينتهي (قبل الدفع)', ['CREATED', 'IDENTITY_CHECKED', 'DEAL_MATCHED'].includes(p.state) ? when(p.session_expires_at) : null], ['مهلة إرسال الإثبات', p.state === 'PAYMENT_PENDING' ? when(p.proof_deadline) : null],
      ['استُلم الإثبات في', when(p.proof_at)],
      ['وقت التحويل (من الإثبات)', when(p.transfer_at)],
      ['تأكيد إثبات التحويل في', when(p.confirmed_at)],
      ['التأكيد الإضافي (ECCP) في', when(p.settled_at)],
      ['معرّف العملية (بصمة)', p.txid_hash ? ltr(String(p.txid_hash).slice(0, 16) + '…', 'mono') : null],
    ])),
    smsBlock(p, ctx),
    liveBlock(p.live),
    checksBlock(p.checks),
    proofsBlock(p.proofs),
    eventsBlock(p.events),
    err, actions]);
  return wrap;
}


/* الحالات الثلاث منفصلة عمداً: تحقق الوصل ≠ وصول المال ≠ إقرار التاجر بالاستلام. لا يُوحي أي منها بالآخر. */
function statusesBlock(p, reload) {
  const st = p.statuses; if (!st) return null;
  const row = (label, on, onText, offText) => h('li', { class: 'row' }, h('span', { class: on ? 'b-confirmed badge' : 'badge', text: on ? 'نعم' : 'لا' }), h('span', { class: 'grow' }, h('b', { text: label }), h('span', { class: 'xs faint' }, ' — ' + (on ? onText : offText))));
  const ack = h('button', { type: 'button', class: 'btn' }, icon('check'), 'أقرّ باستلام المبلغ');
  ack.addEventListener('click', () => busy(ack, async () => { try { await api('POST', '/merchant/payments/' + encodeURIComponent(p.id) + '/acknowledge'); toast('سُجّل إقرارك'); await reload(); } catch (e) { toast(errText(e)); } }));
  return h('section', null, h('h3', { text: 'حالة الإثبات والاستلام' }), h('ul', { class: 'col gap-s list-reset' },
    row('تحقق الوصل', st.receipt_verified, 'اجتاز الوصل الفحص الآلي. هذا ليس تأكيداً مصرفياً لوصول المال.', 'لم يُتحقق منه بعد'),
    row('وصول المال', st.funds_settled, 'وصل إشعار ECCP مطابق للعملية', 'غير مؤكد مصرفياً (ECCP اختياري ولا يمنع قبول الوصل)'),
    row('إقرار التاجر بالاستلام', st.seller_acknowledged, p.seller_ack_at ? 'سجّلتَه في ' + fmtDate(p.seller_ack_at) : 'سجّلتَه', 'لم تقرّ بعد: راجع حسابك ثم أقرّ'),
  ), st.receipt_verified && !st.seller_acknowledged ? h('div', { class: 'row mt-s' }, ack) : null);
}
const LIVE_ST = { LIVE_PROOF_PENDING: 'بانتظار الإطارات', LIVE_PROOF_RECEIVED: 'استُلمت الإطارات', LIVE_PROOF_ANALYZING: 'قيد التحليل', LIVE_PROOF_VERIFIED: 'تحقق', RECAPTURE_REQUIRED: 'طُلبت إعادة التصوير', REVIEW_REQUIRED: 'أُحيل للمراجعة', REJECTED_TAMPERING: 'رُفض: علامات تعديل', REJECTED_MISMATCH: 'رُفض: بيانات لا تطابق الطلب', REJECTED_THIRD_PARTY: 'رُفض: دافع غير صاحب الطلب', REJECTED_DUPLICATE: 'رُفض: إثبات مستخدم سابقاً', EXPIRED: 'انتهت صلاحية الرمز' };
const FRAME_AR = { full: 'كامل', angle: 'مائل', detail: 'تفصيل' };
function liveBlock(live) {
  if (!live || !live.length) return null;
  return h('section', null, h('h3', { text: 'جلسات التصوير الحي (CCP)' }), table([
    { label: 'بدأت', render: (x) => fmtDate(x.created_at) }, { label: 'الحالة', render: (x) => LIVE_ST[x.status] || x.status },
    { label: 'الإطارات', render: (x) => (x.frames ? x.frames.map((f) => FRAME_AR[f.kind] || f.kind).join('، ') : null) },
    { label: 'كاميرا الجهاز', render: (x) => (x.device_label ? h('span', { class: 'row gap-s' }, ltr(x.device_label, 'mono'), x.device_risk && x.device_risk !== 'none' ? h('span', { class: 'chip warn', text: 'إشارة مخاطر فقط' }) : null) : '—') },
  ], live));
}

const SMS_ST = { pending: 'قيد المطابقة', matched: 'مطابق للطلب', resolved: 'حُسم يدوياً', ambiguous: 'ملتبس', unmatched: 'غير مطابق' };
function smsBlock(p, ctx) {
  const sms = p.sms;
  const head = h('h3', { text: 'طبقة التحقق من وصول المبلغ (ECCP) — اختيارية' });
  if (sms && ['matched', 'resolved'].includes(sms.status)) {
    return h('section', { class: 'assure a-settled' }, icon('spark'), h('div', { class: 'grow' }, head,
      kv([['المبلغ في الإشعار', h('span', { class: 'num' }, ltr(moneyMinor(sms.amount_minor)))], ['وقت الإشعار', fmtDate(toSec(sms.sms_at))], ['الحالة', SMS_ST[sms.status]]])));
  }
  if (sms) return h('section', null, head, h('p', { class: 'small muted', text: 'وصل إشعار ECCP بمبلغ ' + moneyMinor(sms.amount_minor) + ' (' + (SMS_ST[sms.status] || sms.status) + '). لا يؤثر هذا على التحقق الأساسي من إثبات التحويل.' }));
  return h('section', null, head, h('p', { class: 'small muted', text: !ctx.merchant || !Number(ctx.merchant.sms_layer)
    ? 'هذه الطبقة غير مفعّلة لحسابك. التحقق الأساسي من إثبات التحويل يعمل بدونها.' : 'لم يصل إشعار ECCP لهذا الطلب. هذا لا يؤثر على التحقق الأساسي من إثبات التحويل.' }));
}
function checksBlock(checks) {
  if (!checks || !checks.length) return null;
  return h('section', null, h('h3', { text: 'فحوص التحقق' }), h('ul', { class: 'col gap-s list-reset' }, checks.map((c) => {
    const ok = c.ok !== undefined ? c.ok : c.passed;
    const d = checkDetail(c.detail);
    return h('li', { class: 'row' }, h('span', { class: ok ? 'b-confirmed badge' : 'b-rejected badge', text: ok ? 'نجح' : 'لم ينجح' }), h('span', { class: 'grow' }, CHECK_AR[c.id] || c.label || c.id || '—', d ? h('span', { class: 'xs faint' }, ' — ' + d) : null));
  })));
}
const VERDICT_AR = { confirm: 'مقبول', reject: 'مرفوض', review: 'أُحيل إلى مراجعة', soft_fail: 'غير حاسم: أُعيدت المحاولة', late: 'وصل متأخراً', verified: 'مقبول' };
function proofsBlock(proofs) {
  if (!proofs || !proofs.length) return null;
  const K = { transfer_email: 'بريد تحويل', ccp_image: 'صورة وصل CCP', email: 'بريد تحويل' };
  return h('section', null, h('h3', { text: 'الإثباتات المستلمة' }), table([
    { label: 'النوع', render: (x) => K[x.kind] || x.kind }, { label: 'وقت الاستلام', render: (x) => fmtDate(x.received_at) },
    { label: 'النتيجة', render: (x) => VERDICT_AR[x.verdict] || x.verdict },
    { label: 'الأسباب', render: (x) => ((x.reasons || []).map((r) => reasonText(r, true)).join('، ') || null) },
  ], proofs));
}
function eventsBlock(events) {
  if (!events || !events.length) return null;
  return h('section', null, h('h3', { text: 'السجل الزمني (التدقيق)' }), h('ul', { class: 'timeline' }, events.map((e) => {
    const info = transitionInfo(e);
    return h('li', { class: info.cls }, h('div', { class: 'tt', text: info.label }), h('div', { class: 'td' }, fmtDate(e.at), e.source ? ' · ' : '', e.source ? ltr(String(e.source).replace(/^(merchant|user):\d+$/, 'التاجر').replace(/^(system|cron)$/, 'النظام')) : ''), info.reason ? h('div', { class: 'small muted break', text: info.reason }) : null);
  })));
}

/* ------------------------------------------------------------- create */
export function viewCreate(box, ctx) {
  let accounts = [];
  const f = {
    title: input({ id: 'c-title', required: true, maxlength: '120', placeholder: 'مثال: سماعات لاسلكية' }),
    amount: input({ id: 'c-amount', type: 'text', inputmode: 'decimal', class: 'input ltr', dir: 'ltr', placeholder: '1500.00' }),
    category: select(Object.entries(CATEGORY_AR), 'other'),
    buyer: input({ id: 'c-label', maxlength: '60', placeholder: 'يُستخدم عنوان الطلب إن تُرك فارغاً' }),
    desc: h('textarea', { class: 'textarea', maxlength: '500' }),
    ref: input({ class: 'input ltr', dir: 'ltr', placeholder: 'رقم الطلب في متجرك' }),
    ret: input({ type: 'url', class: 'input ltr', dir: 'ltr', placeholder: 'https://shop.example.com/thanks' }),
    ttl: select([['30', '30 دقيقة'], ['60', 'ساعة'], ['180', '3 ساعات'], ['1440', '24 ساعة']], '60'),
  };
  const mBari = checkbox('BaridiMob', true, 'تحقق آلي عبر بريد التأكيد'); const mCcp = checkbox('CCP', true, 'تحقق من الوصل المصوَّر');
  const err = h('div'); const out = h('div');
  const btn = h('button', { type: 'submit', class: 'btn primary big' }, icon('plus'), 'إنشاء رابط الدفع');
  if (ctx.entitled === false) { btn.disabled = true; btn.title = 'لا اشتراك فعّال'; }
  const fieldErr = {};
  const mk = (label, ctl, key, hint) => { const e = h('span', { class: 'err', role: 'alert' }); fieldErr[key] = e; const fl = field(label, ctl, hint); fl.appendChild(e); return fl; };
  const form = h('form', { novalidate: true, class: 'card' },
    h('div', { class: 'form-row' }, mk('عنوان الطلب (السلعة أو الخدمة)', f.title, 'title', 'يُعرض للمشتري ويُستخدم في سؤال مطابقة الصفقة.'), mk('المبلغ (دج)', f.amount, 'amount')),
    h('div', { class: 'form-row' }, field('الفئة', f.category), field('مدة صلاحية الرابط', f.ttl)),
    h('div', { class: 'field' }, h('span', { class: 'lbl', text: 'وسائل الدفع المتاحة' }), mBari.node, mCcp.node),
    h('div', { class: 'form-row' }, field('اسم السلعة كما يعرفها المشتري (اختياري)', f.buyer, 'هو الجواب الصحيح لسؤال مطابقة الصفقة الذي يظهر للمشتري.'), field('مرجع متجرك (اختياري)', f.ref)),
    field('وصف (اختياري)', f.desc), mk('رابط العودة بعد الدفع (اختياري)', f.ret, 'return_url'), err, btn);
  mount(box, ctx.entitled === false ? notice('warn', 'lock', 'لا يمكن إنشاء طلبات جديدة حالياً: لا اشتراك فعّال في SABYOR Verify أو الحساب موقوف. تحقق من SABYOR Apps.') : null, h('div', { class: 'two-col' }, form, h('div', null, out, notice('info', 'info', 'سيظهر رابط الدفع مرة واحدة فقط بعد الإنشاء. انسخه وأرسله للمشتري؛ لا يمكن استرجاعه لاحقاً.'))));

  form.addEventListener('submit', (e) => {
    e.preventDefault(); mount(err); Object.values(fieldErr).forEach((x) => { x.textContent = ''; });
    const title = f.title.value.trim(), amt = f.amount.value.replace(',', '.').trim();
    let bad = false;
    if (title.length < 2) { fieldErr.title.textContent = 'أدخل عنواناً للطلب.'; bad = true; }
    if (!/^\d+(\.\d{1,2})?$/.test(amt) || Number(amt) <= 0) { fieldErr.amount.textContent = 'أدخل مبلغاً صحيحاً (حتى منزلتين عشريتين).'; bad = true; }
    let ret = f.ret.value.trim(); if (ret && !safeUrl(ret)) { fieldErr.return_url.textContent = 'يجب أن يبدأ الرابط بـ http:// أو https://'; bad = true; }
    const methods = []; if (mBari.input.checked) methods.push('baridimob'); if (mCcp.input.checked) methods.push('ccp');
    if (!methods.length) { mount(err, notice('err', 'alert', 'اختر وسيلة دفع واحدة على الأقل.')); bad = true; }
    if (bad) return;
    busy(btn, async () => {
      const body = { amount_dzd: Number(amt).toFixed(2), title, category: f.category.value, methods, session_ttl_min: Number(f.ttl.value) };
      if (f.buyer.value.trim()) body.buyer_label = f.buyer.value.trim(); if (f.desc.value.trim()) body.description = f.desc.value.trim();
      if (f.ref.value.trim()) body.external_ref = f.ref.value.trim(); if (ret) body.return_url = ret;
      try {
        const r = await api('POST', '/merchant/payments', body);
        mount(out, h('section', { class: 'card mb' }, h('div', { class: 'notice ok' }, icon('check'), h('div', null, h('b', { text: 'تم إنشاء الطلب.' }), ' أرسل الرابط التالي إلى المشتري:')),
          copyRow('رابط الدفع (يظهر مرة واحدة)', r.pay_url, { copyLabel: 'رابط الدفع', mono: false }),
          h('div', { class: 'kv-row small muted' }, 'المبلغ: ', ltr(money(r)), ' · ينتهي: ', fmtDate(r.expires_at)),
          h('div', { class: 'row mt-s' }, h('button', { type: 'button', class: 'btn sm', onclick: () => ctx.go('orders', r.id) }, 'فتح تفاصيل الطلب'), h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { mount(out); form.reset(); f.title.focus(); } }, 'إنشاء طلب آخر'))));
        out.scrollIntoView({ block: 'nearest' });
      } catch (ex) {
        const FE = { title: 'العنوان غير صالح (حرفان على الأقل).', amount: 'المبلغ غير صالح.', category: 'الفئة غير صالحة.', return_url: 'رابط العودة غير صالح (يجب أن يكون https).' };
        let shown = false;
        if (ex.fields) for (const k of Object.keys(ex.fields)) if (fieldErr[k]) { fieldErr[k].textContent = FE[k] || 'قيمة غير صالحة.'; shown = true; }
        if (ex.code === 'subscription_required') { mount(err, notice('err', 'lock', 'لا اشتراك فعّال في SABYOR Verify. فعّله من SABYOR Apps.', ' ', h('a', { class: 'btn sm', href: ctx.appsUrl(), rel: 'noopener', text: 'فتح SABYOR Apps' }))); return; }
        if (ex.code === 'no_payment_account') { mount(err, notice('err', 'alert', 'لا يوجد حساب دفع فعّال. أضف حساب RIP أو CCP من «حسابات الدفع» أولاً.')); return; }
        if (ex.code === 'limit_reached') { mount(err, notice('err', 'alert', 'بلغت حد العمليات في باقتك لهذه الفترة. راجع «الاشتراك والاستهلاك» وإدارة الاشتراك من SABYOR Apps.')); return; }
        if (shown) { mount(err, notice('err', 'alert', 'تحقق من الحقول المظللة.')); return; }
        mount(err, notice('err', 'alert', errText(ex)));
      }
    });
  });
}

/* ----------------------------------------------------------- sessions */
export function viewSessions(box, ctx) {
  let tab = 'active', all = [], stops = [];
  const body = h('div');
  const tActive = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', text: 'جلسات نشطة' });
  const tExp = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', text: 'منتهية أو مُلغاة' });
  const setTab = (t) => { tab = t; tActive.setAttribute('aria-selected', String(t === 'active')); tExp.setAttribute('aria-selected', String(t !== 'active')); paint(); };
  tActive.addEventListener('click', () => setTab('active')); tExp.addEventListener('click', () => setTab('expired'));
  mount(box, h('section', { class: 'card' }, h('div', { class: 'tabs', role: 'tablist' }, tActive, tExp),
    notice('info', 'info', 'روابط الدفع تظهر مرة واحدة عند الإنشاء. من هنا يمكنك متابعة صلاحية الجلسات وإلغاءها.'), body));
  const deadline = (p) => (p.state === 'PAYMENT_PENDING' ? (p.proof_deadline || p.session_expires_at) : p.session_expires_at);
  const WAIT = ['CREATED', 'IDENTITY_CHECKED', 'DEAL_MATCHED', 'PAYMENT_PENDING'];
  const isActive = (p) => WAIT.includes(p.state) && (!deadline(p) || deadline(p) > nowSec());
  function paint() {
    stops.forEach((s) => s()); stops = [];
    const rows = all.filter((p) => (tab === 'active' ? isActive(p) : (p.state === 'EXPIRED' || p.state === 'CANCELLED' || (WAIT.includes(p.state) && deadline(p) && deadline(p) <= nowSec()))));
    if (!rows.length) return mount(body, empty(tab === 'active' ? 'لا توجد جلسات نشطة.' : 'لا توجد جلسات منتهية.'));
    mount(body, table([
      { label: 'الطلب', render: (p) => h('div', null, h('b', { text: p.title }), h('div', { class: 'xs faint' }, ltr(shortId(p.id)))) },
      { label: 'المبلغ', render: (p) => ltr(money(p), 'num') },
      { label: 'الحالة', render: (p) => stateBadge(p.state) },
      { label: tab === 'active' ? 'المتبقي' : 'انتهت في', render: (p) => { if (tab !== 'active') return fmtDate(deadline(p)); const s = h('span', { class: 'num' }); stops.push(countdown(s, deadline(p), { noWarn: true, onDone: () => load() })); return s; } },
      { label: '', cls: 'no-label', render: (p) => h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => ctx.go('orders', p.id), text: 'تفاصيل' }),
        tab === 'active' ? h('button', { type: 'button', class: 'btn sm danger', text: 'إلغاء', onclick: async (e) => { const tgt = e.currentTarget; if (await confirmBox('إلغاء هذه الجلسة؟ لن يتمكن المشتري من الدفع عبر رابطها.', { danger: true, ok: 'إلغاء الجلسة' })) busy(e.target, async () => { try { await api('POST', '/merchant/payments/' + encodeURIComponent(p.id) + '/cancel', {}); toast('تم إلغاء الجلسة'); load(); } catch (ex) { toast(errText(ex), 'bad'); } }); } }) : null) },
    ], rows));
  }
  async function load() {
    try { const r = await api('GET', '/merchant/payments?limit=100'); all = unwrapList(r); paint(); } catch (e) { mount(body, notice('err', 'alert', errText(e))); }
  }
  mount(body, loading()); load();
  return { dispose: () => stops.forEach((s) => s()) };
}
