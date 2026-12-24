// SABYOR Verify — merchant dashboard: auth, shell and hash router. Views live in m-orders.js / m-config.js.
import {
  h, mount, clear, icon, api, csrf, errText, notice, brandMark, toast, safeUrl, $$,
} from '../assets/vf.js';
import { viewOverview, viewOrders, viewCreate, viewSessions } from './m-orders.js';
import { viewAccounts, viewProtection, viewAndroid, viewApi, viewBilling, viewExport } from './m-config.js';

const root = document.getElementById('root');
const ROUTES = [
  { id: 'overview', label: 'نظرة عامة', ic: 'home', view: viewOverview },
  { id: 'orders', label: 'الطلبات', ic: 'list', view: viewOrders },
  { id: 'create', label: 'إنشاء طلب دفع', ic: 'plus', view: viewCreate },
  { id: 'sessions', label: 'الروابط والجلسات', ic: 'link', view: viewSessions },
  { id: 'accounts', label: 'حسابات الدفع', ic: 'wallet', view: viewAccounts },
  { id: 'protection', label: 'إعدادات الحماية', ic: 'shield', view: viewProtection },
  { id: 'android', label: 'تطبيق Android', ic: 'phone', view: viewAndroid },
  { id: 'api', label: 'Webhooks ومفاتيح API', ic: 'key', view: viewApi },
  { id: 'billing', label: 'الاشتراك والاستهلاك', ic: 'card', view: viewBilling },
  { id: 'export', label: 'تصدير CSV', ic: 'download', view: viewExport },
];
let ctx = null;
let current = null; // { id, inst }
let pageEl = null;
let titleEl = null;

/* ------------------------------------------------------------ boot */
// SABYOR Verify lives inside SABYOR Apps: merchants never register or sign in here. The only way in is the
// signed SSO assertion SABYOR Apps puts in the URL fragment (#sso=...), exchanged once for a session.
const APPS_KEY = 'vf_apps_url';
function appsUrl(me) {
  const meta = document.querySelector('meta[name="sabyor-apps-url"]');
  const cand = [window.SABYOR_APPS_URL, me && me.apps_url, sessionStorage.getItem(APPS_KEY), meta && meta.content, '/'];
  for (const c of cand) { if (c && (c === '/' || safeUrl(String(c)))) return String(c); }
  return '/';
}
async function boot() {
  const m = location.hash.match(/^#sso=([^&]+)/);
  if (m) {
    const assertion = decodeURIComponent(m[1]);
    history.replaceState(null, '', location.pathname + location.search); // never leave the assertion in the URL/history
    mount(root, h('div', { class: 'auth-wrap' }, h('div', { class: 'auth-card card' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), h('span', { text: 'جارٍ الدخول عبر حساب SABYOR…' })))));
    try { const r = await api('POST', '/auth/sso', { assertion }, { noAuthEvent: true }); csrf.set(r.csrf); if (r.apps_url) sessionStorage.setItem(APPS_KEY, r.apps_url); return enter(r); }
    catch (e) { return launchScreen('تعذّر الدخول: ' + errText(e) + ' افتح الخدمة من جديد من صفحة SABYOR Apps.'); }
  }
  try {
    const me = await api('GET', '/me', null, { noAuthEvent: true });
    if (me.apps_url) sessionStorage.setItem(APPS_KEY, me.apps_url);
    if (me.user && me.user.role === 'admin') return launchScreen('هذه الصفحة للتجار. لوحة إدارة المنصة في /admin/.', me);
    if (me.csrf) csrf.set(me.csrf); // /me re-issues the (session-derived) csrf token, so a reload or a new tab restores the session from the cookie
    if (!csrf.get()) return launchScreen('انتهت الجلسة. افتح SABYOR Verify من جديد من صفحة SABYOR Apps.', me);
    return enter(me);
  } catch { return launchScreen(); } // 401: no valid session
}
// re-launching from SABYOR Apps while this tab is already open only changes the fragment
window.addEventListener('hashchange', () => { if (/^#sso=/.test(location.hash)) boot(); });
window.addEventListener('vf:unauth', () => { if (ctx) { ctx = null; csrf.set(''); launchScreen('انتهت الجلسة. افتح SABYOR Verify من جديد من صفحة SABYOR Apps.'); } });

/* ------------------------------------------------------------ launch screen (no sign-in form) */
function launchScreen(msg, me) {
  ctx = null; current = null;
  const back = h('a', { class: 'btn primary block big', href: appsUrl(me), rel: 'noopener' }, 'العودة إلى SABYOR Apps');
  mount(root, h('div', { class: 'auth-wrap' }, h('div', { class: 'auth-card' },
    h('div', { class: 'brand center' }, brandMark(), h('span', null, 'SABYOR Verify', h('small', { text: 'لوحة التاجر' }))),
    h('div', { class: 'card mt center' },
      msg ? notice('warn', 'info', msg) : null,
      h('h2', { text: 'افتح SABYOR Verify من صفحة SABYOR Apps في حسابك' }),
      h('p', { class: 'muted small', text: 'SABYOR Verify خدمة ضمن منصة SABYOR. تدخل إليها بحساب SABYOR نفسه دون تسجيل منفصل أو كلمة مرور إضافية.' }),
      back),
    h('p', { class: 'center faint xs mt', text: 'التحقق الآلي من تحويلات BaridiMob وCCP. التحقق الأساسي لا يتطلب أي اشتراك في إشعارات ECCP.' }))));
}

/* ------------------------------------------------------------ shell */
function enter(me) {
  ctx = { me, merchant: me.merchant || {}, user: me.user, appsUrl: () => appsUrl(me), entitled: !(me.merchant && Number(me.merchant.entitled) === 0) && !(me.merchant && me.merchant.status && me.merchant.status !== 'active'), go: (id, p) => { location.hash = '#/' + id + (p ? '/' + encodeURIComponent(p) : ''); } };
  const nav = h('nav', { class: 'nav', 'aria-label': 'الأقسام' }, ROUTES.map((r) => h('a', { href: '#/' + r.id, dataset: { r: r.id } }, icon(r.ic), h('span', { text: r.label }))));
  const strip = h('nav', { class: 'strip', 'aria-label': 'الأقسام' }, ROUTES.map((r) => h('a', { href: '#/' + r.id, dataset: { r: r.id } }, icon(r.ic), h('span', { text: r.label }))));
  const logout = h('button', { type: 'button', class: 'btn sm' }, icon('logout'), 'خروج');
  logout.addEventListener('click', async () => { try { await api('POST', '/auth/logout', {}); } catch { /* ignore */ } csrf.set(''); launchScreen('تم الخروج. للعودة افتح SABYOR Verify من صفحة SABYOR Apps.', me); });
  const merchantName = (ctx.merchant && ctx.merchant.name) || (me.user && me.user.email) || 'التاجر';
  titleEl = h('h1', { text: '' });
  const suspended = !!(me.merchant && me.merchant.status && me.merchant.status !== 'active');
  const banner = h('div', { class: 'page-banner' }, suspended ? notice('err', 'lock', h('b', { text: 'الحساب موقوف. ' }), 'لا يمكن إنشاء طلبات جديدة حالياً. للاستفسار تواصل مع دعم SABYOR من صفحة SABYOR Apps.') : ctx.entitled ? null : notice('warn', 'lock', h('b', { text: 'لا اشتراك فعّال في SABYOR Verify. ' }), 'يمكنك الاطلاع على سجلّك، لكن إنشاء طلبات جديدة متوقف. فعّل الاشتراك من SABYOR Apps. ', h('a', { class: 'btn sm', href: appsUrl(me), rel: 'noopener', text: 'فتح SABYOR Apps' })));
  pageEl = h('div', { class: 'page', id: 'page' });
  mount(root, h('div', { class: 'app' },
    h('aside', { class: 'sidebar' },
      h('a', { class: 'brand', href: '#/overview' }, brandMark(), h('span', null, 'SABYOR Verify', h('small', { text: 'لوحة التاجر' }))),
      nav,
      h('div', { class: 'side-foot' }, h('div', { class: 'user-chip' }, h('span', { class: 'avatar', text: merchantName.slice(0, 1) }), h('span', { class: 'grow small break', text: merchantName })), h('div', { class: 'mt-s' }, logout.cloneNode(true)))),
    h('div', { class: 'main' },
      h('div', { class: 'mobile-nav' }, h('div', { class: 'mn-top' }, h('span', { class: 'row gap-s' }, brandMark(), h('b', { text: merchantName })), logout), strip),
      h('div', { class: 'topbar' }, titleEl, h('span', { class: 'chip', text: merchantName })),
      banner,
      pageEl)));
  // sidebar logout clone has no listener: wire it
  const sideLogout = $$('.side-foot button')[0]; if (sideLogout) sideLogout.addEventListener('click', () => logout.click());
  window.removeEventListener('hashchange', onHash); window.addEventListener('hashchange', onHash);
  if (!location.hash.startsWith('#/')) history.replaceState(null, '', location.pathname + location.search + '#/overview');
  onHash();
}

function onHash() {
  if (!ctx) return;
  const parts = location.hash.replace(/^#\//, '').split('/');
  const id = parts[0] || 'overview';
  const param = parts[1] ? decodeURIComponent(parts[1]) : undefined;
  const r = ROUTES.find((x) => x.id === id) || ROUTES[0];
  if (current && current.id === r.id && current.inst && current.inst.onParam) { current.inst.onParam(param); return; }
  if (current && current.inst && current.inst.dispose) { try { current.inst.dispose(); } catch { /* ignore */ } }
  for (const a of $$('[data-r]')) { if (a.dataset.r === r.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  titleEl.textContent = r.label; document.title = r.label + ' — SABYOR Verify';
  clear(pageEl);
  const inst = r.view(pageEl, ctx, param) || {};
  current = { id: r.id, inst };
  window.scrollTo({ top: 0 });
  const sel = document.querySelector('.strip [aria-current="page"]'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
}

boot();
