// SABYOR Verify — shared front-end module (ES module, no dependencies).
// SECURITY: every node is built with createElement / textContent / setAttribute only.
// There is intentionally NO innerHTML / insertAdjacentHTML / document.write anywhere in the web UI.

const SVG_NS = 'http://www.w3.org/2000/svg';
const TZ = 'Africa/Algiers';

/* ------------------------------------------------------------------ DOM */
export function h(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'dataset') for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html' || k === 'innerHTML' || k === 'outerHTML') throw new Error('html props are forbidden');
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'indeterminate') node[k] = v;
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, String(v));
    }
  }
  append(node, children);
  return node;
}
export function append(node, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(node, c);
    else if (c instanceof Node) node.appendChild(c);
    else node.appendChild(document.createTextNode(String(c)));
  }
  return node;
}
export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
export function mount(node, ...children) { clear(node); append(node, children); return node; }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ICONS = {
  home: 'M3 11l9-8 9 8|M5 10v10h14V10|M10 20v-6h4v6',
  list: 'M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01',
  plus: 'M12 5v14|M5 12h14',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1|M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4|M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z|M16 14h.01',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  'shield-check': 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z|M9 12l2 2 4-4',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z|M11 18h2',
  key: 'M7 15a4 4 0 1 0 0-.01|M10 12l10-10|M16 6l3 3|M13 9l2 2',
  card: 'M3 6h18v12H3z|M3 10h18|M7 15h3',
  download: 'M12 3v12|M7 10l5 5 5-5|M4 21h16',
  upload: 'M12 21V9|M7 14l5-5 5 5|M4 3h16',
  logout: 'M9 21H5V3h4|M16 17l5-5-5-5|M21 12H9',
  copy: 'M9 9h11v11H9z|M5 15V5a1 1 0 0 1 1-1h10',
  check: 'M5 12l5 5L20 7',
  'ring-check': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M8 12l3 3 5-6',
  x: 'M6 6l12 12|M18 6L6 18',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 7v5l3 2',
  alert: 'M12 3l10 18H2z|M12 10v5|M12 18h.01',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 11v6|M12 7.5h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z|M2 21a7 7 0 0 1 14 0|M16 4a3.5 3.5 0 0 1 0 7|M18 14a7 7 0 0 1 4 7',
  settings: 'M4 6h10|M18 6h2|M4 12h4|M12 12h8|M4 18h12|M16 4v4|M10 10v4|M18 16v4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M20 20l-4-4',
  menu: 'M4 6h16|M4 12h16|M4 18h16',
  chevron: 'M15 6l-6 6 6 6',
  trash: 'M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13',
  refresh: 'M20 11a8 8 0 0 0-14-4L4 9|M4 4v5h5|M4 13a8 8 0 0 0 14 4l2-2|M20 20v-5h-5',
  flag: 'M5 21V4|M5 4h12l-2 4 2 4H5',
  file: 'M6 3h8l4 4v14H6z|M14 3v4h4|M9 13h6|M9 17h6',
  lock: 'M6 11h12v10H6z|M8 11V8a4 4 0 0 1 8 0v3',
  camera: 'M4 8h3l2-3h6l2 3h3v12H4z|M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  bank: 'M3 10l9-6 9 6|M5 10v8|M9 10v8|M15 10v8|M19 10v8|M3 21h18',
  mail: 'M3 5h18v14H3z|M3 6l9 7 9-7',
  chart: 'M4 20V4|M4 20h16|M8 16v-5|M12 16V8|M16 16v-3',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M3 12h18|M12 3c3 3 3 15 0 18|M12 3c-3 3-3 15 0 18',
  spark: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',
  ban: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M5.6 5.6l12.8 12.8',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z|M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  scroll: 'M7 4h11v14a2 2 0 0 1-2 2H7|M7 4a2 2 0 0 0-2 2v2h2|M5 8v10a2 2 0 0 0 2 2|M10 9h5|M10 13h5',
};
export function icon(name, cls) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of (ICONS[name] || ICONS.info).split('|')) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

/** LTR island (numbers, RIP, emails…) that stays correct inside RTL text. */
export const ltr = (text, cls) => h('span', { class: 'ltr' + (cls ? ' ' + cls : ''), text: text ?? '' });

/* ------------------------------------------------------------------ API */
export class VfError extends Error {
  constructor(code, message, status, fields, raw) {
    super(message || code);
    this.name = 'VfError';
    this.code = code;
    this.status = status;
    this.fields = fields || null;
    this.raw = raw || null;
  }
}
const CSRF_KEY = 'vf_csrf';
export const csrf = {
  get: () => { try { return sessionStorage.getItem(CSRF_KEY) || ''; } catch { return ''; } },
  set: (v) => { try { v ? sessionStorage.setItem(CSRF_KEY, v) : sessionStorage.removeItem(CSRF_KEY); } catch { /* ignore */ } },
};
function apiBase() {
  const m = document.querySelector('meta[name="vf-api-base"]');
  return (m && m.content) || '/v1';
}
export async function api(method, path, body, opts = {}) {
  method = method.toUpperCase();
  const headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
  let payload;
  if (opts.raw) { payload = opts.raw; headers['Content-Type'] = opts.contentType || opts.raw.type || 'application/octet-stream'; }
  else if (body !== undefined && body !== null) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (method !== 'GET' && method !== 'HEAD' && !opts.noCsrf) { const t = csrf.get(); if (t) headers['X-CSRF'] = t; }
  let res;
  try {
    res = await fetch(apiBase() + path, { method, headers, body: payload, credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer', signal: opts.signal });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new VfError('network', 'تعذّر الاتصال بالخادم. تحقق من الإنترنت وحاول من جديد.', 0);
  }
  if (res.status === 204) return null;
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (opts.text) data = await res.text();
  else if (ct.includes('json')) { try { data = await res.json(); } catch { data = null; } }
  if (!res.ok) {
    const e = (data && data.error) || {};
    if (res.status === 401 && !opts.noAuthEvent) window.dispatchEvent(new CustomEvent('vf:unauth'));
    throw new VfError(e.code || 'http_' + res.status, e.message || 'حدث خطأ غير متوقع (' + res.status + ').', res.status, e.fields, data);
  }
  return data;
}
/** Server lists are `{items:[…]}` or a bare array; be tolerant about the wrapper key. */
export function unwrapList(res, key) {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];
  if (key && Array.isArray(res[key])) return res[key];
  if (Array.isArray(res.items)) return res.items;
  for (const v of Object.values(res)) if (Array.isArray(v)) return v;
  return [];
}
export const errText = (e) => (e && e.message) || 'حدث خطأ غير متوقع.';

/* ------------------------------------------------------------ formatting */
export function money(p, minor) {
  let s;
  if (p && typeof p === 'object') s = p.amount_dzd != null ? p.amount_dzd : (p.amount_minor != null ? (p.amount_minor / 100).toFixed(2) : null);
  else if (p !== undefined && p !== null) s = p;
  else if (minor !== undefined) s = (minor / 100).toFixed(2);
  if (s === null || s === undefined || s === '') return '—';
  const n = Number(s);
  if (!Number.isFinite(n)) return '—';
  const [i, d] = n.toFixed(2).split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + '.' + d + ' دج';
}
export const moneyMinor = (m) => money(null, m == null ? undefined : m);
let dtf, dtfDate;
function mkFmt(opts) {
  for (const loc of ['ar-DZ-u-nu-latn', 'ar-u-nu-latn', 'ar']) {
    try { return new Intl.DateTimeFormat(loc, Object.assign({ timeZone: TZ }, opts)); } catch { /* next */ }
  }
  return null;
}
export function fmtDate(sec, dateOnly) {
  if (sec === null || sec === undefined || sec === '' || !Number.isFinite(Number(sec))) return '—';
  const d = new Date(Number(sec) * 1000);
  if (dateOnly) { dtfDate = dtfDate || mkFmt({ dateStyle: 'medium' }); return dtfDate ? dtfDate.format(d) : d.toISOString(); }
  dtf = dtf || mkFmt({ dateStyle: 'medium', timeStyle: 'short' });
  return dtf ? dtf.format(d) : d.toISOString();
}
export function fmtDur(totalSec) {
  totalSec = Math.max(0, Math.floor(totalSec));
  const hh = Math.floor(totalSec / 3600), mm = Math.floor((totalSec % 3600) / 60), ss = totalSec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return (hh ? p(hh) + ':' : '') + p(mm) + ':' + p(ss);
}
export const nowSec = () => Math.floor(Date.now() / 1000);

/** countdown(el, targetEpochSec, {onTick(remaining), onDone}) -> stop() */
export function countdown(el, target, opts = {}) {
  let stopped = false, done = false;
  const tick = () => {
    const rem = Number(target) - Date.now() / 1000;
    el.textContent = fmtDur(Math.max(0, rem));
    el.classList.toggle('low', rem <= 120 && rem > 0 && !opts.noWarn);
    el.classList.toggle('out', rem <= 0);
    if (opts.onTick) opts.onTick(rem);
    if (rem <= 0 && !done) { done = true; if (opts.onDone) opts.onDone(); stop(); }
  };
  const iv = setInterval(tick, 1000);
  const stop = () => { if (!stopped) { stopped = true; clearInterval(iv); } };
  tick();
  return stop;
}

export function safeUrl(u) {
  try {
    const x = new URL(String(u), location.href);
    return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : null;
  } catch { return null; }
}

/* ----------------------------------------------------------- state mapping */
export const STATES = {
  CREATED: { label: 'تم إنشاء الطلب', cls: 'b-neutral', order: 0 },
  IDENTITY_CHECKED: { label: 'تم التحقق من الهوية', cls: 'b-progress', order: 1 },
  DEAL_MATCHED: { label: 'تمت مطابقة الصفقة', cls: 'b-progress', order: 2 },
  PAYMENT_PENDING: { label: 'بانتظار الدفع', cls: 'b-progress', order: 3 },
  PROOF_RECEIVED: { label: 'استُلم الإثبات', cls: 'b-progress', order: 4 },
  VERIFYING: { label: 'قيد التحقق', cls: 'b-progress', order: 5 },
  TRANSFER_CONFIRMED: { label: 'تم التحقق من إثبات التحويل', cls: 'b-confirmed', order: 6 },
  SETTLEMENT_VERIFIED: { label: 'تحقق إضافي: وصول المبلغ', cls: 'b-settled', order: 7 },
  REJECTED: { label: 'مرفوض', cls: 'b-rejected', order: 8 },
  EXPIRED: { label: 'منتهي الصلاحية', cls: 'b-expired', order: 8 },
  REVIEW_REQUIRED: { label: 'بحاجة إلى مراجعة استثنائية', cls: 'b-review', order: 8 },
};
export const STATE_KEYS = Object.keys(STATES);
export const stateLabel = (s) => (STATES[s] ? STATES[s].label : String(s || '—'));
export function stateBadge(state) {
  const s = STATES[state];
  return h('span', { class: 'badge ' + (s ? s.cls : 'b-neutral'), text: s ? s.label : String(state || '—') });
}
export const PROOF_LEVELS = {
  transfer_email: { label: 'بريد تحويل موثَّق', desc: 'بريد تأكيد التحويل موقَّع (DKIM) وطابقت بياناته الطلب.' },
  receipt_ocr: { label: 'وصل مقروء آلياً', desc: 'تمت قراءة الوصل آلياً ولم يُتحقق من تنفيذ التحويل لدى المصدر.' },
  receipt_read: { label: 'وصل مقروء آلياً', desc: 'تمت قراءة الوصل آلياً ولم يُتحقق من تنفيذ التحويل لدى المصدر.' },
  receipt_forensic: { label: 'وصل CCP اجتاز الفحص الآلي', desc: 'قُرئ الوصل بقارئين مستقلين وطابقت بياناته الطلب واجتاز فحص التلاعب والتكرار. هذا ليس تأكيداً مصرفياً لوصول المال.' },
  manual_review: { label: 'مراجعة يدوية', desc: 'اعتُمدت العملية بقرار مراجعة يدوية، وليس بتحقق آلي من أصالة الإثبات.' },
  manual: { label: 'مراجعة يدوية', desc: 'اعتُمدت العملية بقرار مراجعة يدوية، وليس بتحقق آلي من أصالة الإثبات.' },
};
export const proofInfo = (l) => PROOF_LEVELS[l] || null;
export const ASSURANCE = {
  transfer_verified: { label: 'إثبات التحويل موثَّق ومطابق لبيانات الطلب', cls: 'a-confirmed', ic: 'shield-check' },
  receipt_read: { label: 'تمت قراءة الوصل آلياً', cls: 'a-review', ic: 'file' },
  receipt_forensic: { label: 'اجتاز الوصل الفحص الآلي (قراءة مزدوجة + كشف تلاعب)', cls: 'a-confirmed', ic: 'shield-check' },
  manual: { label: 'اعتُمد بمراجعة يدوية', cls: 'a-review', ic: 'flag' },
  settlement_verified: { label: 'طبقة إضافية: تأكيد وصول المبلغ (إشعار ECCP)', cls: 'a-settled', ic: 'spark' },
};
/** Assurance block: base proof + (separately) the optional settlement layer. */
export function assuranceBlock(p) {
  const out = [];
  const level = p.proof_level;
  const assurance = p.assurance;
  const state = p.state;
  const base = [];
  if (state === 'TRANSFER_CONFIRMED' || state === 'SETTLEMENT_VERIFIED') {
    const key = assurance && assurance !== 'settlement_verified' ? assurance : (level === 'transfer_email' ? 'transfer_verified' : level === 'receipt_forensic' ? 'receipt_forensic' : level === 'receipt_ocr' || level === 'receipt_read' ? 'receipt_read' : level ? 'manual' : 'transfer_verified');
    base.push(ASSURANCE[key] || ASSURANCE.transfer_verified);
  } else if (state === 'REVIEW_REQUIRED') base.push({ label: 'بحاجة إلى مراجعة استثنائية', cls: 'a-review', ic: 'flag' });
  else if (state === 'REJECTED') base.push({ label: 'مرفوض', cls: 'a-rejected', ic: 'ban' });
  else if (state === 'EXPIRED') base.push({ label: 'منتهي الصلاحية', cls: 'a-expired', ic: 'clock' });
  for (const a of base) {
    const info = proofInfo(level);
    out.push(h('div', { class: 'assure ' + a.cls }, icon(a.ic), h('div', null, h('b', { text: a.label }),
      info ? h('span', { class: 'small muted', text: 'مستوى الإثبات: ' + info.label + ' — ' + info.desc }) : null)));
  }
  if (state === 'SETTLEMENT_VERIFIED' || assurance === 'settlement_verified') {
    out.push(h('div', { class: 'assure ' + ASSURANCE.settlement_verified.cls }, icon('spark'), h('div', null,
      h('b', { text: ASSURANCE.settlement_verified.label }),
      h('span', { class: 'small muted', text: 'طبقة اختيارية منفصلة عن التحقق الأساسي من إثبات التحويل.' }))));
  }
  return h('div', null, out);
}

/* ------------------------------------------------------------- UI helpers */
let toastBox;
export function toast(msg, kind) {
  if (!toastBox) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastBox); }
  const t = h('div', { class: 'toast' + (kind === 'bad' ? ' bad' : ''), text: msg });
  toastBox.appendChild(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 6000 : 2800);
}
export async function copy(text, label) {
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else {
      const ta = h('textarea', { 'aria-hidden': 'true', tabindex: '-1', readonly: true });
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast(label ? 'تم نسخ ' + label : 'تم النسخ');
    return true;
  } catch { toast('تعذّر النسخ، انسخ يدوياً.', 'bad'); return false; }
}
export function copyButton(text, label) {
  return h('button', { type: 'button', class: 'btn sm', onclick: () => copy(text, label), 'aria-label': 'نسخ ' + (label || '') }, icon('copy'), 'نسخ');
}
/** Label + LTR value + copy button row. */
export function copyRow(label, value, { mono = true, copyLabel, plain } = {}) {
  return h('div', { class: 'copy-row' },
    h('div', { class: 'grow' }, h('span', { class: 'lbl', text: label }), h('span', { class: 'val' + (mono ? ' mono' : '') }, plain ? String(value) : ltr(value))),
    copyButton(String(value), copyLabel || label));
}
export function field(label, control, hint, err) {
  const id = control.id || (control.id = 'f' + Math.random().toString(36).slice(2, 8));
  return h('div', { class: 'field' }, h('label', { for: id, text: label }), control, hint ? h('span', { class: 'hint', text: hint }) : null, err ? h('span', { class: 'err', role: 'alert', text: err }) : null);
}
export const input = (props) => h('input', Object.assign({ class: 'input', type: 'text' }, props));
export function select(options, value, props) {
  const s = h('select', Object.assign({ class: 'select' }, props));
  for (const o of options) { const [v, t] = Array.isArray(o) ? o : [o, o]; s.appendChild(h('option', { value: v, text: t, selected: String(v) === String(value) })); }
  return s;
}
export function checkbox(label, checked, desc) {
  const i = h('input', { type: 'checkbox', checked: !!checked });
  return { node: h('label', { class: 'check' }, i, h('span', { class: 't' }, h('span', { text: label }), desc ? h('small', { text: desc }) : null)), input: i };
}
export function notice(kind, ic, ...content) {
  return h('div', { class: 'notice ' + kind, role: kind === 'err' ? 'alert' : null }, icon(ic || 'info'), h('div', { class: 'grow' }, ...content));
}
export function loading(msg) { return h('div', { class: 'loading' }, h('span', { class: 'spinner' }), h('span', { text: msg || 'جارٍ التحميل…' })); }
export function empty(msg) { return h('div', { class: 'empty', text: msg }); }
export async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  try { return await fn(); } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}

/** table(cols, rows, {onRow}) — cols: [{label, key|render(row), cls}]; renders a responsive table (cards on phones). */
export function table(cols, rows, opts = {}) {
  const tb = h('tbody');
  for (const r of rows) {
    const tr = h('tr', { class: opts.onRow ? 'clickable' : null, tabindex: opts.onRow ? '0' : null });
    if (opts.onRow) {
      tr.addEventListener('click', (e) => { if (!e.target.closest('button,a,input,select')) opts.onRow(r); });
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === tr) opts.onRow(r); });
    }
    for (const c of cols) {
      const v = c.render ? c.render(r) : r[c.key];
      tr.appendChild(h('td', { 'data-label': c.label, class: c.cls || null }, v === null || v === undefined || v === '' ? '—' : v));
    }
    tb.appendChild(tr);
  }
  return h('div', { class: 'table-wrap' }, h('table', { class: 'tbl rt' }, h('thead', null, h('tr', null, cols.map((c) => h('th', { scope: 'col', text: c.label })))), tb));
}
export function kv(pairs) {
  const dl = h('dl', { class: 'kv' });
  for (const pair of pairs) {
    if (!pair) continue;
    const [k, v] = pair;
    if (v === undefined || v === null || v === '') continue;
    dl.appendChild(h('dt', { text: k }));
    dl.appendChild(h('dd', null, v));
  }
  return dl;
}

/* ------------------------------------------------------- drawer & modal */
function trapFocus(container, onEsc) {
  const prev = document.activeElement;
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onEsc(); }
    else if (e.key === 'Tab') {
      const f = $$('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])', container).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  document.addEventListener('keydown', key, true);
  return () => { document.removeEventListener('keydown', key, true); if (prev && prev.focus) try { prev.focus(); } catch { /* gone */ } };
}
export function openDrawer(title, bodyNode, opts = {}) {
  const scrim = h('div', { class: 'scrim' });
  const body = h('div', { class: 'drawer-body' }, bodyNode);
  const titleEl = h('h2', { text: title });
  const closeBtn = h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': 'إغلاق' }, icon('x'), 'إغلاق');
  const dr = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'drawer-head' }, titleEl, closeBtn), body);
  let release;
  let closed = false;
  const close = () => { if (closed) return; closed = true; scrim.remove(); dr.remove(); if (release) release(); document.body.style.overflow = ''; if (opts.onClose) opts.onClose(); };
  scrim.addEventListener('click', close); closeBtn.addEventListener('click', close);
  document.body.append(scrim, dr);
  document.body.style.overflow = 'hidden';
  release = trapFocus(dr, close);
  closeBtn.focus();
  return { close, body, setTitle: (t) => { titleEl.textContent = t; }, setBody: (n) => mount(body, n) };
}
export function openModal(title, bodyNode) {
  const scrim = h('div', { class: 'scrim' });
  const wrap = h('div', { class: 'modal' }, h('div', { class: 'box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', { text: title }), bodyNode));
  let release;
  const close = () => { scrim.remove(); wrap.remove(); if (release) release(); };
  scrim.addEventListener('click', close);
  document.body.append(scrim, wrap);
  release = trapFocus(wrap, close);
  const f = $('input,select,textarea,button', wrap); if (f) f.focus();
  return { close };
}
export function confirmBox(message, { danger = false, ok = 'تأكيد', cancel = 'تراجع', title = 'تأكيد الإجراء' } = {}) {
  return new Promise((resolve) => {
    let m;
    const done = (v) => { m.close(); resolve(v); };
    const okBtn = h('button', { type: 'button', class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => done(true), text: ok });
    const body = h('div', null, h('p', { text: message }), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', onclick: () => done(false), text: cancel }), okBtn));
    m = openModal(title, body);
    okBtn.focus();
  });
}
/** Prompt for a short text; resolves string|null. */
export function promptBox(message, { label = '', multiline = true, ok = 'إرسال', required = false } = {}) {
  return new Promise((resolve) => {
    let m;
    const ctl = multiline ? h('textarea', { class: 'textarea' }) : input();
    const err = h('span', { class: 'err' });
    const okBtn = h('button', { type: 'button', class: 'btn primary', text: ok, onclick: () => { const v = ctl.value.trim(); if (required && !v) { err.textContent = 'هذا الحقل مطلوب.'; return; } m.close(); resolve(v); } });
    m = openModal(message, h('div', null, field(label || message, ctl), err, h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', text: 'تراجع', onclick: () => { m.close(); resolve(null); } }), okBtn)));
  });
}

/* ------------------------------------------------------------- misc utils */
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const pick = (o, ...keys) => { for (const k of keys) if (o && o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return undefined; };
export async function sha256Hex(str) {
  if (!(window.crypto && crypto.subtle)) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = $$('script').find((s) => s.src === src);
    if (existing) { if (existing.dataset.loaded) resolve(); else existing.addEventListener('load', () => resolve()); return; }
    const s = h('script', { src, async: true, defer: true });
    s.addEventListener('load', () => { s.dataset.loaded = '1'; resolve(); });
    s.addEventListener('error', () => reject(new Error('script_load_failed')));
    document.head.appendChild(s);
  });
}
export const brandMark = () => h('span', { class: 'logo' }, icon('shield-check', 'lg'));

/* ------------------------------------------------- shared labels (merchant/admin) */
export const METHODS = { baridimob: 'BaridiMob', ccp: 'CCP' };
export const methodLabel = (m) => METHODS[m] || (m ? String(m) : '—');
export const shortId = (id) => { const s = String(id || ''); return s.length > 14 ? s.slice(0, 6) + '…' + s.slice(-6) : s; };
export const TERMINAL_STATES = ['TRANSFER_CONFIRMED', 'SETTLEMENT_VERIFIED', 'REJECTED', 'EXPIRED'];
export const ACTIVE_STATES = ['CREATED', 'IDENTITY_CHECKED', 'DEAL_MATCHED', 'PAYMENT_PENDING', 'PROOF_RECEIVED', 'VERIFYING'];
export const stateFilterOptions = () => [['', 'كل الحالات'], ...STATE_KEYS.map((k) => [k, STATES[k].label])];
/** Arabic wording for the reason codes the backend puts in state_reason / proofs.reasons (never show raw codes to buyers). */
export const REASONS = {
  created: 'تم إنشاء الطلب', session_expired: 'انتهت مهلة الجلسة قبل إتمام الدفع', proof_window_elapsed: 'انتهت مهلة إرسال الإثبات', cancelled_by_merchant: 'ألغى التاجر الطلب',
  identity_ok: 'اجتاز المشتري الفحص التقني', identity_otp_ok: 'تم التحقق من رمز الهاتف', deal_matched: 'أجاب المشتري على سؤال المطابقة بشكل صحيح', deal_mismatch: 'فشلت مطابقة الصفقة (إجابات غير مطابقة للطلب)',
  payment_details_revealed: 'كُشفت بيانات الدفع وبدأت مهلة الإثبات', receipt_uploaded: 'رفع المشتري صورة الوصل', ocr: 'قراءة الوصل آلياً', receipt_read: 'قُرئ الوصل آلياً ووافقت بياناته الطلب',
  verified: 'تم التحقق من إثبات التحويل', verifying: 'بدأ التحقق', review_approved: 'اعتمد التاجر العملية في المراجعة الاستثنائية', review_rejected: 'رفض التاجر العملية في المراجعة الاستثنائية',
  receipt_reused: 'صورة الوصل أو بياناته سبق استخدامها في عملية أخرى', txid_reused: 'معرّف التحويل سبق استخدامه في عملية أخرى', proof_already_used: 'الإثبات سبق استخدامه في عملية أخرى',
  source_unverified: 'تعذّر إثبات أصالة مصدر الإثبات', dkim_invalid_for_trusted_domain: 'توقيع البريد غير صالح', amount_less: 'المبلغ في الإثبات أقل من المطلوب', amount_greater: 'المبلغ في الإثبات أكبر من المطلوب',
  amount_unreadable: 'تعذّرت قراءة المبلغ بوضوح', ocr_inconclusive: 'تعذّرت قراءة الوصل بوضوح', order_code_missing: 'رمز الطلب غير ظاهر على الوصل', order_code_fuzzy: 'رمز الطلب غير واضح تماماً',
  beneficiary_unclear: 'بيانات المستفيد غير واضحة في الوصل', masked_beneficiary: 'اسم المستفيد مخفي جزئياً في الإثبات', date_unclear: 'تاريخ الوصل غير واضح', low_resolution: 'دقة الصورة منخفضة',
  tamper_signals: 'ظهرت علامات تعديل على الصورة', merchant_policy_review: 'سياسة التاجر تتطلب مراجعة وصول CCP', parse_failed: 'تعذّرت قراءة بيانات الإثبات', proof_late: 'وصل الإثبات بعد انتهاء المهلة',
  bad_recipient: 'المستفيد في الإثبات لا يطابق حساب الطلب', order_not_pending: 'الطلب ليس في مرحلة انتظار الإثبات', attempts_exhausted: 'استُنفدت محاولات إرسال الإثبات', concurrent: 'تعارض مؤقت، أعد المحاولة',
  merchant_suspended: 'حساب التاجر موقوف', no_order: 'لا يوجد طلب مطابق',
  // محرك الفحص الجنائي لوصل CCP (صياغة المشتري عامة ولا تكشف قواعد الكشف)
  proof_not_accepted: 'لم يُقبل هذا الإثبات. تواصل مع التاجر إن كنت دفعت فعلاً', self_deposit: 'لا يُقبل الدفع من صاحب الحساب المستفيد نفسه.', third_party_deposit: 'يجب أن يكون المودِع (Donneur d\'ordre) هو صاحب الطلب نفسه؛ إيداع شخص آخر غير مقبول',
  recapture_needed: 'أعد تصوير الوصل كاملاً وبوضوح داخل الإطار', pending_review: 'تعذّر الحسم آلياً؛ الطلب قيد المراجعة', receipt_type_not_deposit: 'هذا الوصل ليس وصل إيداع (VERSEMENT)',
  donor_missing: 'اسم المودِع (Donneur d\'ordre) غير ظاهر في الصورة', donor_unclear: 'اسم المودِع غير واضح تماماً؛ أعد التصوير', donor_unverifiable: 'تعذّر التحقق من اسم المودِع', name_unverifiable: 'اسم صاحب الطلب غير مسجّل للتحقق من المودِع',
  code_missing: 'رمز الطلب غير ظاهر؛ اكتبه بيدك على الوصل قبل التصوير', code_unclear: 'رمز الطلب غير واضح؛ اكتبه بخط أكبر وأوضح', order_code_wrong: 'الرمز المكتوب لا يطابق رمز هذا الطلب',
  receipt_predates_order: 'الوصل يسبق كشف بيانات الدفع لهذا الطلب؛ ادفع بعد فتح الصفحة', date_missing: 'تاريخ الوصل غير ظاهر', reference_missing: 'مرجع العملية (Référence) غير ظاهر', beneficiary_key_mismatch: 'مفتاح حساب المستفيد لا يطابق الطلب',
  date_in_future: 'تاريخ الوصل غير منطقي', screenshot_not_accepted: 'صورة شاشة غير مقبولة؛ صوّر الوصل الورقي', image_unreadable: 'تعذّرت قراءة ملف الصورة', image_too_large: 'الصورة كبيرة جداً', operation_reference_reused: 'مرجع هذه العملية سبق استخدامه في طلب آخر',
  receipt_content_reused: 'بيانات هذا الوصل سبق استخدامها في طلب آخر', near_duplicate_image: 'الصورة قريبة جداً من إثبات سابق', near_duplicate_same_content: 'صورة مشابهة لإثبات سابق بالبيانات نفسها', readers_disagree: 'تعارضت قراءتا الوصل (المطابقة البصرية)',
  visual_check_unavailable: 'لا يتوفر قارئ بصري مستقل للتحقق', code_added_digitally: 'ظهرت علامات تعديل على الصورة', forensic_weak_cluster: 'ظهرت علامات تعديل على الصورة', screen_recapture: 'الصورة ملتقطة من شاشة؛ صوّر الوصل الورقي',
};
Object.assign(REASONS, {
  angle_not_changed: 'أمِل الوصل قليلاً في الإطار الثاني ليظهر اختلاف الزاوية', detail_not_closer: 'قرّب الهاتف من البيانات في الإطار الثالث', frames_incomplete: 'أكمل الإطارات الثلاثة أولاً',
  code_expired: 'انتهت صلاحية الرمز؛ ابدأ إثباتاً جديداً', live_required: 'إثبات CCP يتم بالتصوير الحي المباشر داخل الأداة', stream_mismatch: 'يجب التقاط الإطارات الثلاثة في جلسة كاميرا واحدة', frame_order: 'الإطارات تُرسل بالترتيب: كامل ثم مائل ثم قريب',
  frame_duplicate: 'الإطار مطابق لإطار سابق؛ غيّر زاوية الوصل أو قرّب الهاتف', live_sessions_exhausted: 'تجاوزت عدد محاولات الإثبات المسموح بها لهذا الطلب', analysis_unavailable: 'تعذّر التحليل الآن، أعد المحاولة بعد لحظات', frame_too_fast: 'انتظر لحظة بين الإطارات',
});
export function reasonText(code, rawFallback) {
  if (!code) return null;
  const c = String(code);
  if (REASONS[c]) return REASONS[c];
  if (/^(forensic_|structure_|copy_move|noise_|jpeg_grid|edit_software|exif_)/.test(c)) return 'ظهرت علامات تعديل على الصورة';
  if (c.startsWith('transfer_window')) return 'وقت التحويل خارج المدة المسموحة لهذا الطلب';
  return rawFallback ? c : null;
}
const TO_LABEL = {
  CREATED: 'تم إنشاء الطلب', IDENTITY_CHECKED: 'تم فحص هوية المشتري التقنية', DEAL_MATCHED: 'تمت مطابقة الصفقة', PAYMENT_PENDING: 'بانتظار إثبات الدفع', PROOF_RECEIVED: 'استُلم الإثبات', VERIFYING: 'قيد التحقق',
  TRANSFER_CONFIRMED: 'تم التحقق من إثبات التحويل وبيانات العملية', SETTLEMENT_VERIFIED: 'تأكيد إضافي: طُوبق إشعار دخول الأموال (ECCP)', REJECTED: 'مرفوض', EXPIRED: 'منتهٍ', REVIEW_REQUIRED: 'يحتاج مراجعة استثنائية',
};
const TO_CLS = { TRANSFER_CONFIRMED: 't-ok', SETTLEMENT_VERIFIED: 't-gold', REJECTED: 't-bad', EXPIRED: '', REVIEW_REQUIRED: 't-warn' };
/** A backend order event is a state transition: {at, from_state, to_state, reason, source}. */
export function transitionInfo(e) {
  let label = TO_LABEL[e.to_state] || String(e.to_state || '—');
  let cls = TO_CLS[e.to_state] || '';
  if (e.from_state === 'VERIFYING' && e.to_state === 'PAYMENT_PENDING') { label = 'لم يُقبل الإثبات: عاد الطلب للانتظار (محاولة أخرى ضمن المهلة)'; cls = 't-warn'; }
  if (e.to_state === 'EXPIRED' && e.reason === 'cancelled_by_merchant') cls = 't-bad';
  return { label, cls, reason: reasonText(e.reason, true) };
}
/** epoch value that may be seconds or milliseconds -> seconds */
export const toSec = (v) => (v == null ? null : Number(v) > 1e11 ? Number(v) / 1000 : Number(v));

export const CHECK_AR = { image_quality: 'جودة الصورة وقابلية القراءة', order_code: 'ظهور رمز الطلب على الوصل', amount: 'مطابقة المبلغ', beneficiary: 'مطابقة المستفيد', date: 'تاريخ التحويل', tamper_signals: 'سلامة الصورة (لا علامات تعديل)',
  authenticity: 'أصالة مصدر الإثبات (توقيع البنك)', parsed: 'قراءة بيانات الإثبات', currency: 'العملة', txid_present: 'وجود معرّف العملية', transfer_window: 'وقت التحويل ضمن المدة المسموحة', proof_deadline: 'وصول الإثبات ضمن المهلة', source: 'أصالة مصدر البريد (DKIM)', dkim: 'توقيع DKIM للبريد', sender: 'المرسل المعتمد', recipient: 'العنوان المستلِم', time: 'وقت التحويل', txid: 'عدم إعادة استخدام المعرّف', rip: 'مطابقة الحساب المستفيد' };

const DETAIL_AR = { equal: 'مساوٍ للمطلوب', exact: 'مطابق تماماً', fuzzy: 'تطابق تقريبي', none: 'غير ظاهر', ok: 'سليم', on_time: 'في الوقت', late: 'متأخر', DZD: 'دج', less: 'أقل من المطلوب', greater: 'أكبر من المطلوب' };
/** Human text for a check's `detail` value (string or small object). */
export function checkDetail(d) {
  if (d == null || d === '') return '';
  if (typeof d === 'object') { if (d.forged === false) return 'لا علامات تزوير'; if (d.forged === true) return 'علامات تزوير'; return Object.entries(d).map(([k, x]) => k + ': ' + x).join(' · '); }
  return DETAIL_AR[String(d)] || String(d);
}
