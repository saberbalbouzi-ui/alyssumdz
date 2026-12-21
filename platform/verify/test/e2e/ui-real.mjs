/* SABYOR Verify — real-backend UI end-to-end (Playwright). Run against `node test/real-server.mjs` (PORT=8788).
   BASE=http://127.0.0.1:8788 OUT=/tmp/shots NODE_PATH=$(npm root -g) node test/e2e/ui-real.mjs
   Drives the three static front-ends against the real createApp (no mock). */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const OUT = (process.env.OUT || '/tmp/claude-0/s/060821941347/scratchpad/verify-ui/real') + '/';
mkdirSync(OUT, { recursive: true });
const FORBIDDEN = 'وصل المال بالتأكيد';
const ADMIN = { email: 'admin@sabyor.test', password: 'admin-password-123' };

let pass = 0, fail = 0; const fails = [];
function check(name, ok, info = '') { if (ok) pass++; else { fail++; fails.push(name); } console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' — ' + info : '')); }
const errs = [];
async function newPage(browser, w, h, tag) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ar-DZ', timezoneId: 'Africa/Algiers' });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${tag}] ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errs.push(`[${tag}] pageerror: ${e.message}`));
  return { page, ctx };
}
const noOverflow = async (page, label) => { const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); check('no h-overflow: ' + label, o.sw <= o.cw, JSON.stringify(o)); };
const rnd = (p) => p + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
const post = async (path, body) => (await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })).json();

/** What SABYOR Apps does on "open SABYOR Verify": a signed one-time SSO assertion in the URL fragment. */
async function launchUrl(body) { const r = await post('/__test/launch', body || {}); if (!r.url) throw new Error('launch failed: ' + JSON.stringify(r)); return BASE + r.url; }
async function merchantLogin(page, body) { await page.goto(await launchUrl(body)); await page.waitForSelector('.app', { timeout: 8000 }); }
async function createPayment(page, { title, amount, category, label }) {
  await page.goto(BASE + '/merchant/#/create'); await page.waitForSelector('#c-title');
  await page.fill('#c-title', title); await page.fill('#c-amount', amount);
  if (category) await page.selectOption('select >> nth=0', category).catch(() => {});
  if (label) await page.fill('#c-label', label);
  await page.click('button[type=submit]');
  await page.waitForSelector('.copy-row .val', { timeout: 8000 });
  const link = (await page.locator('.copy-row .val').first().innerText()).trim();
  await page.getByText('فتح تفاصيل الطلب').click();
  await page.waitForSelector('.drawer .timeline');
  const id = decodeURIComponent(page.url().split('#/orders/')[1] || '');
  return { link, id, drawerOpen: true };
}
async function nextStep(page) {
  await page.locator('.opt, #otp:visible').first().waitFor({ timeout: 8000 }).catch(() => {});
  return (await page.locator('.opt').count()) ? 'opt' : 'otp';
}
async function buyerIdentity(page, link, phone = rnd('05')) {
  await page.goto(link); await page.waitForSelector('#phone', { timeout: 15000 }).catch(async (e) => { console.log('PHONE STUCK link=', link, '| url=', page.url(), '|', (await page.locator('body').innerText().catch(() => '')).replace(/\n/g, ' | ').slice(0, 300)); await page.screenshot({ path: OUT + 'stuck-phone.png' }); throw e; });
  await page.fill('#phone', phone); await page.click('button[type=submit]');
  // OTP may be required by risk policy
  const next = await nextStep(page);
  if (next === 'otp') {
    const sb = page.getByRole('button', { name: 'أرسل رمز التحقق' }); await sb.waitFor({ timeout: 6000 }).then(() => sb.click()).catch(() => {});
    await page.waitForSelector('#otp', { timeout: 15000 }).catch(async (e) => { console.log('IDENTITY STUCK:', (await page.locator('body').innerText()).replace(/\n/g, ' | ').slice(0, 400)); throw e; }); const { code } = await post('/__test/otp'); await page.fill('#otp', code); await page.getByText('تأكيد الرمز').click(); await page.waitForSelector('.opt');
  }
  return next;
}

const expiring = [];
// كاميرا وهمية: Chromium هنا لا يحترم --use-file-for-media-stream، فنستبدل getUserMedia بتدفق canvas.captureStream() يرسم إطارات تركيبية
// (بعيد ← مزاح ← مهزوز ← مضبوط على الإطار). يمر الكود الحقيقي كله (video/ملف الإطارات/التحليل/الالتقاط) عدا جهاز الكاميرا الفعلي. لا صور حقيقية.
const { renderFrame } = await import('../_receipt-synth.mjs');
const CAM_FRAMES = (() => { const W = 640, H = 480, mk = (o) => Buffer.from(renderFrame({ w: W, h: H, rw: 0.88, rh: 0.559, inkDepth: 0.14, noise: 2, ss: 1, ...o })).toString('base64');
  return { W, H, far: mk({ rw: 0.88 * 0.62, rh: 0.559 * 0.62 }), shifted: mk({ cx: 0.64 }), blurred: mk({ blur: 3 }), aligned: mk({}) }; })();
const installFakeCamera = (page) => page.evaluate((F) => {
  const dec = (b64) => { const bin = atob(b64), g = new Uint8ClampedArray(bin.length); for (let i = 0; i < bin.length; i++) g[i] = bin.charCodeAt(i); const rgba = new Uint8ClampedArray(F.W * F.H * 4); for (let i = 0; i < g.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g[i]; rgba[i * 4 + 3] = 255; } return new ImageData(rgba, F.W, F.H); };
  const imgs = { far: dec(F.far), shifted: dec(F.shifted), blurred: dec(F.blurred), aligned: dec(F.aligned) }, c = document.createElement('canvas'); c.width = F.W; c.height = F.H; const x = c.getContext('2d'), t0 = performance.now();
  const paint = () => { const t = performance.now() - t0; x.putImageData(t < 1500 ? imgs.far : t < 3000 ? imgs.shifted : t < 4000 ? imgs.blurred : imgs.aligned, 0, 0); };
  paint(); setInterval(paint, 100);
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(10);
}, CAM_FRAMES);
const browser = await chromium.launch();
const info = await post('/__test/info');
check('real server reachable (/__test/info)', !!info.merchant_id, JSON.stringify(info).slice(0, 80));

for (const [w, h, tag] of [[390, 844, 'm'], [1280, 800, 'd']]) {
  console.log('\n=== viewport ' + tag + ' ' + w + 'x' + h + ' ===');
  const M = await newPage(browser, w, h, 'merchant-' + tag); const mp = M.page;
  // --- merchant: no sign-in form at all; SSO only
  await mp.goto(BASE + '/merchant/'); await mp.waitForSelector('.auth-card');
  const lt = await mp.locator('body').innerText();
  check(tag + ' merchant without assertion/session -> "open from SABYOR Apps" screen', lt.includes('افتح SABYOR Verify من صفحة SABYOR Apps') && (await mp.locator('input').count()) === 0 && (await mp.locator('a[href]', { hasText: 'SABYOR Apps' }).count()) >= 1, lt.replace(/\n/g, ' | ').slice(0, 120));
  check(tag + ' merchant launch screen: no register/login wording', !/كلمة المرور|إنشاء حساب|تسجيل الدخول/.test(lt));
  await mp.screenshot({ path: OUT + `m-0-launch-${tag}.png`, fullPage: true }); await noOverflow(mp, tag + ' merchant launch screen');
  const url1 = await launchUrl();
  await mp.goto(url1); await mp.waitForSelector('.stats', { timeout: 8000 }); check(tag + ' merchant SSO landing -> dashboard', true);
  check(tag + ' SSO assertion stripped from URL', !mp.url().includes('sso='), mp.url());
  const hist = await mp.evaluate(() => history.length); void hist;
  const pw = await fetch(BASE + '/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'demo@merchant.test', password: 'merchant-password-123' }) });
  check(tag + ' backend refuses merchant password login (403 managed_by_sabyor)', pw.status === 403, 'status ' + pw.status);
  const replay = await newPage(browser, w, h, 'replay-' + tag); await replay.page.goto(url1); await replay.page.waitForSelector('.auth-card', { timeout: 8000 });
  check(tag + ' replayed SSO assertion refused -> launch screen with reason', (await replay.page.locator('.notice.warn').innerText()).includes('تعذّر الدخول'), (await replay.page.locator('.notice.warn').innerText()).replace(/\n/g, ' '));
  await replay.ctx.close();
  await mp.reload(); await mp.waitForSelector('.stats, .tbl, .app', { timeout: 8000 });
  await mp.evaluate(() => sessionStorage.clear()); await mp.reload(); await mp.waitForSelector('.stats, .app', { timeout: 8000 });
  check(tag + ' reload WITHOUT sessionStorage restores the session via /v1/me csrf', (await mp.locator('.app').count()) === 1 && (await mp.evaluate(() => !!sessionStorage.getItem('vf_csrf'))));
  { const tab2 = await mp.context().newPage(); await tab2.goto(BASE + '/merchant/'); await tab2.waitForSelector('.app, .auth-card', { timeout: 8000 }); check(tag + ' new tab (same cookie) opens the dashboard directly', (await tab2.locator('.app').count()) === 1); await tab2.close(); }
  const st = await mp.evaluate(() => fetch('/v1/me', { credentials: 'same-origin' }).then((r) => r.status));
  { const mee = await mp.evaluate(() => fetch('/v1/me', { credentials: 'same-origin' }).then((r) => r.json())); check(tag + ' /v1/me returns csrf', typeof mee.csrf === 'string' && mee.csrf.length > 10); }
  check(tag + ' session survives reload (Secure cookie + sessionStorage csrf on http://127.0.0.1)', st === 200, 'status ' + st);
  const me = await mp.evaluate(() => fetch('/v1/me', { credentials: 'same-origin' }).then((r) => r.json()));
  check(tag + ' /v1/me exposes deployment/apps_url/entitled', me.deployment === 'integrated' && !!me.apps_url && me.merchant && 'entitled' in me.merchant, JSON.stringify({ d: me.deployment, a: me.apps_url, e: me.merchant && me.merchant.entitled }));
  await mp.screenshot({ path: OUT + `m-1-overview-${tag}.png`, fullPage: true }); await noOverflow(mp, tag + ' merchant overview');

  // --- create validation errors
  await mp.goto(BASE + '/merchant/#/create'); await mp.waitForSelector('#c-title');
  await mp.fill('#c-amount', 'abc'); await mp.click('button[type=submit]');
  check(tag + ' create: client validation (title+amount)', (await mp.locator('.err:not(:empty)').count()) >= 2);
  await mp.fill('#c-title', 'x'); await mp.fill('#c-amount', '0.001'); await mp.click('button[type=submit]');
  check(tag + ' create: bad amount rejected', (await mp.locator('.err:not(:empty)').count()) >= 1);
  await mp.fill('#c-title', 'سلعة اختبار'); await mp.fill('#c-amount', '1500'); await mp.fill('input[type=url]', 'javascript:alert(1)'); await mp.click('button[type=submit]');
  check(tag + ' create: javascript: return_url refused', (await mp.locator('.err:not(:empty)').count()) >= 1);
  await mp.fill('input[type=url]', '');
  await mp.screenshot({ path: OUT + `m-2-create-errors-${tag}.png`, fullPage: true });

  // --- create the real payment in UI
  const title = 'سماعات لاسلكية ' + tag;
  const { link, id } = await createPayment(mp, { title, amount: '1500', category: 'electronics', label: title });
  check(tag + ' create: pay_url is /pay/#token', /\/pay\/#[A-Za-z0-9_-]{20,}$/.test(link), link.slice(0, 70));
  check(tag + ' create: order id parsed from drawer', /^pay_/.test(id), id);
  await mp.screenshot({ path: OUT + `m-3-created-detail-${tag}.png` }); await noOverflow(mp, tag + ' merchant drawer (created)');
  const dtCreated = await mp.locator('.drawer').innerText(); check(tag + ' drawer shows CREATED label & amount', /1[\s,.٬]?500/.test(dtCreated) || dtCreated.includes('1500'), dtCreated.slice(0, 80).replace(/\n/g, ' | '));
  await mp.getByText('إغلاق').click();

  // --- buyer
  const B = await newPage(browser, w, h, 'buyer-' + tag); const bp = B.page;
  await bp.goto(link); await bp.waitForSelector('#phone');
  check(tag + ' buyer: token stripped from URL bar', !bp.url().includes('#'), bp.url());
  const sumTxt = await bp.locator('body').innerText(); check(tag + ' buyer: summary shows title + merchant + amount, no payment data yet', sumTxt.includes(title) && !/pay-[a-z0-9]+@/i.test(sumTxt) && !/\d{20}/.test(sumTxt));
  await bp.screenshot({ path: OUT + `b-1-identity-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' buyer identity');
  await bp.fill('#phone', '12345'); await bp.click('button[type=submit]'); check(tag + ' buyer: invalid phone rejected locally', await bp.locator('.err').first().isVisible());
  await bp.fill('#phone', '+213 ' + rnd('5').slice(0, 9)); await bp.click('button[type=submit]');
  const path = await nextStep(bp);
  if (path === 'otp') { const sb = bp.getByRole('button', { name: 'أرسل رمز التحقق' }); await sb.waitFor({ timeout: 6000 }).then(() => sb.click()).catch(() => {}); await bp.waitForSelector('#otp'); await bp.screenshot({ path: OUT + `b-1b-otp-${tag}.png`, fullPage: true }); const { code } = await post('/__test/otp'); await bp.fill('#otp', code); await bp.getByText('تأكيد الرمز').click(); await bp.waitForSelector('.opt'); }
  check(tag + ' buyer: reached deal-matching question (' + path + ')', await bp.locator('.opt').count() >= 2, 'options=' + await bp.locator('.opt').count());
  await bp.screenshot({ path: OUT + `b-2-challenge-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' buyer challenge');
  const opts = await bp.locator('.opt .grow').allTextContents(); check(tag + ' buyer: correct option (buyer_label) is offered', opts.some((t) => t.includes(title)), opts.join(' | '));
  // wrong answer once -> calm retry (default max 2 attempts)
  await bp.locator('.opt', { hasNotText: title }).first().click();
  await bp.waitForSelector('.notice.warn, .notice.err, .result', { timeout: 6000 });
  const afterWrong = await bp.locator('.result').count() ? 'terminal' : 'retry';
  check(tag + ' buyer: wrong answer -> calm retry (not instant rejection)', afterWrong === 'retry');
  if (afterWrong === 'retry') {
    await bp.screenshot({ path: OUT + `b-2b-retry-${tag}.png`, fullPage: true });
    await bp.waitForSelector('.opt'); const o2 = await bp.locator('.opt .grow').allTextContents();
    await bp.locator('.opt', { hasText: title }).click().catch(() => check(tag + ' buyer: correct option present on retry', false, o2.join('|')));
  }
  await bp.waitForSelector('.method', { timeout: 8000 }); await bp.screenshot({ path: OUT + `b-3-method-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' buyer method');
  await bp.locator('.method[data-m=baridimob]').click(); await bp.waitForSelector('.copy-row', { timeout: 8000 });
  const payTxt = await bp.locator('body').innerText();
  const rip = payTxt.match(/\b\d{20}\b/); const mail = payTxt.match(/pay-[a-z0-9]+@[a-z0-9.-]+/i);
  check(tag + ' buyer: pay screen shows RIP, exact amount, temp proof email (@' + info.mail_domain + ')', !!rip && !!mail && mail[0].endsWith('@' + info.mail_domain) && /1[\s,.٬]?500/.test(payTxt), (rip && rip[0]) + ' ' + (mail && mail[0]));
  check(tag + ' buyer: 15-minute countdown visible', /1[0-5]:\d\d|1[0-5]\s*:\s*\d\d|14:|15:00/.test(payTxt) || (await bp.locator('.countdown').count()) > 0);
  const gd = await bp.locator('details.guide').innerText().catch(() => '');
  check(tag + ' buyer: "كيف أرسل الإثبات؟" guide (Reçu pour virement, pièce jointe, inline->re-send, copy button, no instant promise)', gd.includes('كيف أرسل الإثبات؟') && gd.includes('Reçu pour virement') && gd.includes('baridimob@poste.dz') && gd.includes('Transférer en tant que pièce jointe') && gd.includes('تطبيق BaridiMob') && gd.includes('مباشرة بتوقيع البنك') && gd.includes('أعد الإرسال') && !gd.includes('مراجعة استثنائية') && !/تأكيد فوري/.test(gd) && (await bp.locator('details.guide button').count()) >= 1, gd.replace(/\n/g, ' | ').slice(0, 100));
  await bp.screenshot({ path: OUT + `b-4-pay-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' buyer pay screen');
  // merchant sees PAYMENT_PENDING
  await mp.goto(BASE + '/merchant/#/orders/' + encodeURIComponent(id)); await mp.waitForSelector('.drawer .timeline');
  const dp = await mp.locator('.drawer').innerText(); check(tag + ' merchant drawer shows BaridiMob pending, no confirmed wording yet', /BaridiMob|بريدي/i.test(dp) && !dp.includes('تم التحقق من إثبات التحويل'));
  await mp.getByText('إغلاق').click();

  // --- inject the trusted transfer email
  const inj = await post('/__test/mail', { order_id: id }); check(tag + ' /__test/mail accepted', !!inj, JSON.stringify(inj).slice(0, 120));
  await post('/__test/jobs');
  await bp.waitForSelector('text=تم التحقق من إثبات التحويل وبيانات العملية', { timeout: 20000 });
  const bt = await bp.locator('body').innerText();
  check(tag + ' buyer: TRANSFER_CONFIRMED honest wording', bt.includes('تم التحقق من إثبات التحويل وبيانات العملية') && !bt.includes(FORBIDDEN));
  await bp.screenshot({ path: OUT + `b-5-confirmed-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' buyer confirmed');
  // merchant dashboard shows it
  await mp.goto(BASE + '/merchant/#/orders'); await mp.waitForSelector('.tbl');
  const row = mp.locator('tbody tr', { hasText: title }).first(); await row.waitFor();
  await mp.waitForFunction((t) => { const r = [...document.querySelectorAll('tbody tr')].find((x) => x.innerText.includes(t)); return r && /تم التحقق من إثبات التحويل/.test(r.innerText); }, title, { timeout: 15000 }).catch(() => {});
  check(tag + ' merchant list: row shows confirmed badge (live refresh)', /تم التحقق من إثبات التحويل|إثبات التحويل/.test(await row.innerText()), (await row.innerText()).replace(/\n/g, ' | '));
  await row.click(); await mp.waitForSelector('.drawer .timeline');
  const dc = await mp.locator('.drawer').innerText();
  check(tag + ' merchant drawer: confirmed + proof_level + audit timeline + no forbidden phrase', dc.includes('تم التحقق من إثبات التحويل') && dc.includes('السجل الزمني') && !dc.includes(FORBIDDEN), dc.slice(0, 120).replace(/\n/g, ' | '));
  check(tag + ' merchant drawer: no raw reason codes / "undefined" / "null"', !/undefined|\bnull\b|\[object/.test(dc));
  await mp.screenshot({ path: OUT + `m-4-confirmed-detail-${tag}.png` }); await noOverflow(mp, tag + ' merchant drawer (confirmed)');
  await mp.locator('.drawer').evaluate((d) => d.scrollTo(0, d.scrollHeight)); await mp.screenshot({ path: OUT + `m-4b-confirmed-detail-bottom-${tag}.png` });
  await mp.getByText('إغلاق').click();
  // overview stats reflect it
  await mp.goto(BASE + '/merchant/#/overview'); await mp.waitForSelector('.stats'); await mp.waitForTimeout(400);
  await mp.screenshot({ path: OUT + `m-5-overview-after-${tag}.png`, fullPage: true });
  await B.ctx.close();

  // --- wrong-answer path -> rejected + appeal (use fresh order). Need attempts exhausted.
  const wr = await createPayment(mp, { title: 'ساعة يد ' + tag, amount: '4200', category: 'other' });
  const W = await newPage(browser, w, h, 'wrong-' + tag); const wp = W.page;
  await buyerIdentity(wp, wr.link, rnd('06'));
  for (let i = 0; i < 4; i++) {
    if (await wp.locator('.result').count()) break;
    if (await wp.locator('.opt').count()) { await wp.locator('.opt', { hasNotText: 'ساعة يد ' + tag }).first().click(); await wp.waitForTimeout(500); }
  }
  await wp.waitForSelector('text=لم يُقبل طلب الدفع', { timeout: 8000 }).catch(() => {});
  const rej = await wp.locator('body').innerText();
  check(tag + ' wrong answers -> REJECTED screen with appeal form', rej.includes('لم يُقبل طلب الدفع') && await wp.locator('#appeal-msg').isVisible().catch(() => false), rej.slice(0, 100).replace(/\n/g, ' | '));
  await wp.screenshot({ path: OUT + `b-6-rejected-${tag}.png`, fullPage: true }); await noOverflow(wp, tag + ' buyer rejected');
  if (await wp.locator('#appeal-msg').count()) { await wp.fill('#appeal-msg', 'أنا المشتري الفعلي وأريد إعادة المحاولة.'); await wp.getByText('إرسال الاعتراض').click(); await wp.waitForSelector('text=تم إرسال اعتراضك', { timeout: 6000 }).then(() => check(tag + ' appeal submitted', true), () => check(tag + ' appeal submitted', false, ''));}
  await W.ctx.close();

  // --- CCP upload path (OCR not configured -> honest retry/review, never a fake confirmation)
  const cc = await createPayment(mp, { title: 'حقيبة ظهر ' + tag, amount: '2300', category: 'clothing' });
  const C = await newPage(browser, w, h, 'ccp-' + tag); const cp = C.page;
  await buyerIdentity(cp, cc.link, rnd('07'));
  await cp.locator('.opt', { hasText: 'حقيبة ظهر ' + tag }).click(); await cp.waitForSelector('.method');
  await cp.locator('.method[data-m=ccp]').click(); await cp.waitForSelector('form input[autocomplete=name]', { timeout: 8000 });
  check(tag + ' ccp: name step shown BEFORE any payment details (no CCP number yet)', !/\b\d{10}\b/.test(await cp.locator('body').innerText()) && /Donneur/.test(await cp.locator('body').innerText()));
  await cp.locator('form button[type=submit]').click(); await cp.waitForTimeout(400);
  check(tag + ' ccp: empty name refused client-side, details still hidden', (await cp.locator('.order-code').count()) === 0);
  await cp.locator('form input[autocomplete=name]').fill('Karim Benali'); await cp.locator('form button[type=submit]').click(); await cp.waitForSelector('.order-code', { timeout: 8000 });
  check(tag + ' ccp: page states the exact donor name expected on the receipt', /Donneur d'ordre: Karim Benali/.test(await cp.locator('body').innerText()));
  const ctxt = await cp.locator('body').innerText();
  check(tag + ' ccp: shows CCP number+key, exact amount, order code', /\d{6,12}/.test(ctxt) && /2[\s,.٬]?300/.test(ctxt) && (await cp.locator('.order-code').innerText()).trim().length >= 3, (await cp.locator('.order-code').innerText()).trim());
  { const code = (await cp.locator('.order-code').innerText()).trim();
    await mp.getByText('إغلاق').click(); await mp.goto(BASE + '/merchant/#/orders/' + encodeURIComponent(cc.id)); await mp.waitForSelector('.drawer .ccp-code', { timeout: 10000 }).catch(() => {});
    const dd = await mp.locator('.drawer').innerText();
    check(tag + ' merchant drawer shows CCP order code (= buyer code) with copy button', dd.includes(code) && (await mp.locator('.drawer .ccp-code').count()) === 1 && (await mp.locator('.drawer .ccp-code ~ button, .drawer .row:has(.ccp-code) button').count()) >= 1, code);
    await mp.screenshot({ path: OUT + `m-4c-ccp-code-${tag}.png` }); await noOverflow(mp, tag + ' merchant drawer (ccp)');
    await mp.getByText('إغلاق').click(); await mp.goto(BASE + '/merchant/#/orders'); await mp.waitForSelector('.tbl');
    check(tag + ' merchant list: small CCP code chip on ccp order row', (await mp.locator('tbody tr', { hasText: 'حقيبة ظهر ' + tag }).first().innerText()).includes(code));
  }
  await cp.screenshot({ path: OUT + `b-7-ccp-${tag}.png`, fullPage: true }); await noOverflow(cp, tag + ' buyer ccp');
  // --- كاميرا داخل الأداة: إطار هدف + إرشاد حي + أخضر عند الضبط + التقاط تلقائي (الفيديو تركيبي؛ لا يُثبت أداء الكاميرا الحقيقية)
  { await installFakeCamera(cp); await cp.locator('#ccpcam').click(); await cp.waitForSelector('.vf-cam', { timeout: 8000 });
    const seen = new Set(), t0 = Date.now(); let greenShot = false, farShot = false, captured = false, redFrame = null, greenFrame = null;
    const frameColor = (pg) => pg.evaluate(() => { const c = document.querySelector('.vf-cam-overlay'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let r = 0, g = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 200) { if (d[i] > 200 && d[i + 1] < 120) r++; else if (d[i + 1] > 180 && d[i] < 120) g++; } } return { red: r, green: g }; });
    while (Date.now() - t0 < 30000) {
      const m = await cp.locator('.vf-cam-msg').innerText().catch(() => null), cls = await cp.locator('.vf-cam-msg').getAttribute('class').catch(() => '');
      if (m) { seen.add(m.replace(/[\d٠-٩]+٪/, '').trim()); if (!farShot && m.includes('قرّب')) { redFrame = await frameColor(cp); farShot = true; await cp.screenshot({ path: OUT + `cam-1-too-far-${tag}.png` }); } if (!greenShot && m.includes('الوصل مضبوط')) { greenFrame = await frameColor(cp); greenShot = true; await cp.screenshot({ path: OUT + `cam-2-aligned-green-${tag}.png` }); } }
      if (await cp.locator('canvas.preview').count()) { captured = true; break; }
      await cp.waitForTimeout(100);
    }

    const msgs = [...seen].join(' | ');
    check(tag + ' camera: guides the buyer while the receipt is not on the frame (closer / move)', /قرّب/.test(msgs) && /حرّك/.test(msgs), msgs.slice(0, 240));
    check(tag + ' camera: frame is RED while not aligned and GREEN once aligned (only the frame changes colour)', redFrame && greenFrame && redFrame.red > 50 && redFrame.green < 5 && greenFrame.green > 50 && greenFrame.red < 5, JSON.stringify({ redFrame, greenFrame }));
    check(tag + ' camera: frame turns green when aligned, then captures by itself', greenShot && captured, JSON.stringify({ greenShot, captured }));
    check(tag + ' camera: overlay closed and stream released after capture', (await cp.locator('.vf-cam').count()) === 0 && !(await cp.evaluate(() => document.body.classList.contains('vf-cam-open'))));
    if (captured) {
      const st = await cp.evaluate(() => { const c = document.querySelector('canvas.preview'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let s = 0, ink = 0, n = 0; for (let i = 0; i < d.length; i += 16) { s += d[i]; if (d[i] < 128) ink++; n++; } return { w: c.width, h: c.height, mean: s / n, ink: ink / n }; });
      check(tag + ' camera: result is the straightened receipt (≈2.1:1, like the real postal slip), white paper, dark text', Math.abs(st.w / st.h - 2.1) < 0.25 && st.mean > 170 && st.ink > 0.005 && st.ink < 0.4, JSON.stringify(st));
      await cp.screenshot({ path: OUT + `cam-3-preview-${tag}.png`, fullPage: true });
    }
  }
  const buf = await cp.evaluate(async () => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d'); x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, 2400, 1800); x.fillStyle = '#111'; x.font = '90px sans-serif'; x.fillText('CCP 2300.00 DA', 100, 300); const b = await new Promise((r) => c.toBlob(r, 'image/png')); return Array.from(new Uint8Array(await b.arrayBuffer())); });
  await cp.setInputFiles('#ccpfile', { name: 'slip.png', mimeType: 'image/png', buffer: Buffer.from(buf) });
  await cp.waitForSelector('canvas.preview'); const dims = await cp.evaluate(() => { const c = document.querySelector('canvas.preview'); return [c.width, c.height]; });
  check(tag + ' ccp: client downscale to <=1600px', dims[0] <= 1600, JSON.stringify(dims));
  await cp.getByText('إرسال الوصل للتحقق').click();
  await cp.waitForTimeout(2500);
  const ct = await cp.locator('body').innerText();
  check(tag + ' ccp: honest outcome (retry/review), never claims confirmation without OCR', !ct.includes('تم التحقق من إثبات التحويل وبيانات العملية') && !ct.includes(FORBIDDEN) && /تعذّر|أعد|مراجعة|لم نتمكن|قراءة/.test(ct), ct.replace(/\n/g, ' | ').slice(0, 220));
  await cp.screenshot({ path: OUT + `b-8-ccp-result-${tag}.png`, fullPage: true }); await noOverflow(cp, tag + ' buyer ccp result');
  await C.ctx.close();

  expiring.push({ link: (await createPayment(mp, { title: 'كتاب ' + tag, amount: '900', category: 'education' })).link, w, h, tag }); // expiry is checked after all clock-sensitive flows (see NOTE below)

  // --- every merchant section loads with real data
  for (const r of ['orders', 'sessions', 'accounts', 'protection', 'android', 'api', 'billing', 'export']) {
    await mp.goto(BASE + '/merchant/#/' + r); await mp.waitForTimeout(900);
    const bad = await mp.locator('.notice.err').count(); const txt = await mp.locator('main, .page, body').first().innerText();
    check(tag + ' merchant ' + r + ': loads without error notice', bad === 0 && !/undefined|\[object/.test(txt), bad ? (await mp.locator('.notice.err').first().innerText()) : '');
    if (r === 'billing') {
      const bt = await mp.locator('body').innerText();
      check(tag + ' billing: read-only (plan, limit, used, renewal) + manage button -> apps_url, no plan-change buttons', /الباقة الحالية/.test(bt) && /الحد الشهري/.test(bt) && /المستهلَك/.test(bt) && /تاريخ التجديد/.test(bt) && !/اختيار هذه الباقة|تغيير الباقة/.test(bt) && (await mp.locator('a.btn', { hasText: 'إدارة الاشتراك والرصيد' }).getAttribute('href')) === me.apps_url, (await mp.locator('a.btn', { hasText: 'إدارة الاشتراك والرصيد' }).getAttribute('href')));
    }
    await mp.screenshot({ path: OUT + `m-6-${r}-${tag}.png`, fullPage: true }); await noOverflow(mp, tag + ' merchant ' + r);
  }
  await M.ctx.close();
}

// --- exceptional review: unsigned (inline-forwarded) BaridiMob mail -> REVIEW_REQUIRED
const reviewOrders = [];
{
  console.log('\n=== review setup ===');
  const { page, ctx } = await newPage(browser, 1280, 800, 'review-setup'); await merchantLogin(page);
  for (const [k, title] of [['approve', 'ثلاجة صغيرة'], ['reject', 'مكنسة كهربائية']]) {
    const o = await createPayment(page, { title, amount: k === 'approve' ? '3100' : '2750', category: 'appliances' });
    const B = await newPage(browser, 1280, 800, 'review-buyer'); await buyerIdentity(B.page, o.link, rnd('05'));
    await B.page.locator('.opt', { hasText: title }).click(); await B.page.waitForSelector('.method'); await B.page.locator('.method[data-m=baridimob]').click(); await B.page.waitForSelector('.copy-row');
    const r = await post('/__test/review', { order_id: o.id }); check('review setup: unsigned forwarded mail -> status review (' + k + ')', r.status === 'review', JSON.stringify(r).slice(0, 120));
    await B.page.waitForSelector('text=مراجعة استثنائية', { timeout: 15000 }).then(() => check('buyer sees "بحاجة إلى مراجعة استثنائية" (' + k + ')', true), () => check('buyer sees "بحاجة إلى مراجعة استثنائية" (' + k + ')', false, ''));
    if (k === 'approve') { await B.page.screenshot({ path: OUT + 'b-10-review-d.png', fullPage: true }); const bt = await B.page.locator('body').innerText(); check('buyer review screen: no confirmation claim', !bt.includes('تم التحقق من إثبات التحويل وبيانات العملية') && !bt.includes(FORBIDDEN)); }
    reviewOrders.push({ ...o, title, k }); await B.ctx.close();
  }
  // الافتراضي (بلا تفعيل المراجعة): رسالة غير موقَّعة لا تُؤكَّد ولا تُحال لبشر؛ يُطلب من المشتري إعادة الإرسال المباشر ضمن المهلة
  { const title = 'غسالة صحون'; const o = await createPayment(page, { title, amount: '5200', category: 'appliances' });
    const B = await newPage(browser, 1280, 800, 'retry-buyer'); await buyerIdentity(B.page, o.link, rnd('06'));
    await B.page.locator('.opt', { hasText: title }).click(); await B.page.waitForSelector('.method'); await B.page.locator('.method[data-m=baridimob]').click(); await B.page.waitForSelector('.copy-row');
    const r = await post('/__test/review', { order_id: o.id, opt_in: false }); check('default policy: unsigned forwarded mail -> soft_fail (no human review)', r.status === 'soft_fail' && r.technical === 'source_unverified', JSON.stringify(r).slice(0, 120));
    await B.page.waitForSelector('text=أعد إرسال وصل', { timeout: 20000 }).then(() => check('buyer sees the re-send-directly notice (no review wording)', true), () => check('buyer sees the re-send-directly notice (no review wording)', false));
    const bt = await B.page.locator('body').innerText(); check('retry screen: pay details still shown, no confirmation or review claim', /pay-[a-z0-9]+@/i.test(bt) && !bt.includes('مراجعة استثنائية') && !bt.includes('تم التحقق من إثبات التحويل'));
    await B.page.screenshot({ path: OUT + 'b-11-resend.png', fullPage: true }); await B.ctx.close(); }
  await ctx.close();
}

// --- expired links. NOTE: /__test/advance moves the server clock but /__test/mail stamps mails with the real Date.now(),
// so every flow that injects mail must run BEFORE the clock is advanced (backend test-helper quirk, reported).
await post('/__test/advance', { seconds: 60 * 61 });
for (const x of expiring) {
  const E = await newPage(browser, x.w, x.h, 'exp-' + x.tag); await E.page.goto(x.link);
  await E.page.waitForSelector('.result, .notice', { timeout: 8000 });
  const et = await E.page.locator('body').innerText(); check(x.tag + ' expired link -> expired screen, no identity form', /انتهت|منتهي|منتهية/.test(et) && !(await E.page.locator('#phone').count()), et.replace(/\n/g, ' | ').slice(0, 140));
  await E.page.screenshot({ path: OUT + `b-9-expired-${x.tag}.png`, fullPage: true }); await noOverflow(E.page, x.tag + ' buyer expired'); await E.ctx.close();
}

// --- merchant isolation, no-subscription, suspended
{
  console.log('\n=== merchant isolation / entitlement ===');
  const { page, ctx } = await newPage(browser, 390, 844, 'iso');
  await merchantLogin(page, { sub: 'other-' + Date.now(), name: 'متجر العزل' });
  await page.goto(BASE + '/merchant/#/orders'); await page.waitForTimeout(900);
  const t = await page.locator('body').innerText();
  check('isolation: second SABYOR account sees none of the first merchant orders', !t.includes('سماعات لاسلكية') && !t.includes('ساعة يد') && !t.includes('كتاب'), '');
  await page.goto(BASE + '/merchant/#/create'); await page.waitForSelector('#c-title'); await page.fill('#c-title', 'سلعة'); await page.fill('#c-amount', '1000'); await page.click('button[type=submit]');
  await page.waitForSelector('.notice.err', { timeout: 6000 }); const ne = await page.locator('.notice.err').innerText(); check('create without payment account -> clear Arabic guidance (409 no_payment_account)', /حساب/.test(ne), ne.trim());
  await page.screenshot({ path: OUT + 'm-7-no-account.png', fullPage: true });
  await page.goto(BASE + '/merchant/#/accounts'); await page.waitForSelector('form');
  await page.fill('input[placeholder="مثال: حسابي الرئيسي"]', 'حسابي'); await page.fill('input[placeholder="20 رقماً"]', '12345678901234567890'); await page.fill('input[placeholder="كما هو مسجَّل لدى بريد الجزائر"]', 'متجر العزل');
  await page.click('button[type=submit]'); await page.waitForSelector('text=12345678901234567890', { timeout: 6000 }).then(() => check('account CRUD: RIP account added & listed', true), () => check('account CRUD: RIP account added & listed', false));
  await page.fill('input[placeholder="مثال: حسابي الرئيسي"]', 'قصير'); await page.fill('input[placeholder="20 رقماً"]', '123'); await page.fill('input[placeholder="كما هو مسجَّل لدى بريد الجزائر"]', 'متجر العزل'); await page.click('button[type=submit]');
  check('account validation: short RIP refused', (await page.locator('.notice.err').count()) >= 1);
  await ctx.close();
}
{
  const { page, ctx } = await newPage(browser, 390, 844, 'nosub');
  await merchantLogin(page, { plan: null, sub: 'nosub-' + Date.now(), name: 'متجر بلا اشتراك' });
  const bn = await page.locator('.page-banner').innerText().catch(() => '');
  check('no subscription: banner "لا اشتراك فعّال" with link to SABYOR Apps', bn.includes('لا اشتراك فعّال') && (await page.locator('.page-banner a[href]').count()) === 1, bn.replace(/\n/g, ' '));
  await page.screenshot({ path: OUT + 'm-8-nosub-overview.png', fullPage: true }); await noOverflow(page, 'no-sub overview');
  await page.goto(BASE + '/merchant/#/create'); await page.waitForSelector('#c-title');
  check('no subscription: create button disabled + explanation', await page.locator('button[type=submit]').isDisabled() && (await page.locator('.notice.warn').count()) >= 1);
  await page.screenshot({ path: OUT + 'm-8-nosub-create.png', fullPage: true });
  const r402 = await page.evaluate(() => fetch('/v1/merchant/payments', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'X-CSRF': sessionStorage.getItem('vf_csrf') || '' }, body: JSON.stringify({ title: 'x1', amount_dzd: '1000', category: 'other' }) }).then(async (r) => [r.status, (await r.json()).error?.code]));
  check('no subscription: server answers 402 subscription_required', r402[0] === 402 && r402[1] === 'subscription_required', JSON.stringify(r402));
  await page.goto(BASE + '/merchant/#/billing'); await page.waitForSelector('.card'); await page.waitForTimeout(500);
  check('no subscription: billing page shows "لا اشتراك" and manage button', (await page.locator('body').innerText()).includes('لا اشتراك فعّال'));
  await ctx.close();
}
{
  const { page, ctx } = await newPage(browser, 390, 844, 'susp');
  await page.goto(await launchUrl({ status: 'suspended', sub: 'susp-' + Date.now(), name: 'متجر موقوف' })); await page.waitForTimeout(2000);
  const t = await page.locator('body').innerText();
  console.log('INFO suspended merchant screen:', t.replace(/\n/g, ' | ').slice(0, 200));
  await page.screenshot({ path: OUT + 'm-9-suspended.png', fullPage: true });
  check('suspended merchant: no uncaught crash, shows something actionable', t.length > 20);
  await ctx.close();
}

// --- admin
for (const [w, h, tag] of [[390, 844, 'm'], [1280, 800, 'd']]) {
  console.log('\n=== admin ' + tag + ' ===');
  const { page, ctx } = await newPage(browser, w, h, 'admin-' + tag);
  await page.goto(BASE + '/admin/'); await page.waitForSelector('#email');
  await page.fill('#email', 'demo@merchant.test'); await page.fill('#pass', 'merchant-password-123'); await page.click('button[type=submit]');
  await page.waitForSelector('.notice.err, .notice.warn'); check(tag + ' admin: merchant credentials refused', (await page.locator('.notice').first().innerText()).trim().length > 3, (await page.locator('.notice').first().innerText()).trim());
  await page.fill('#email', ADMIN.email); await page.fill('#pass', ADMIN.password); await page.click('button[type=submit]');
  await page.waitForSelector('.app', { timeout: 8000 }); await page.waitForSelector('.stats', { timeout: 8000 }); check(tag + ' admin login OK', true);
  await page.screenshot({ path: OUT + `a-1-overview-${tag}.png`, fullPage: true }); await noOverflow(page, tag + ' admin overview');
  for (const r of ['overview', 'merchants', 'plans', 'payments', 'review', 'reuse', 'fraud', 'risk', 'appeals', 'settings', 'devices', 'audit']) {
    await page.goto(BASE + '/admin/#/' + r); await page.waitForTimeout(900);
    const bad = await page.locator('.notice.err').count(); const txt = await page.locator('.page').innerText();
    check(tag + ' admin ' + r + ': loads, no error notice, no undefined', bad === 0 && !/undefined|\[object|NaN/.test(txt), bad ? await page.locator('.notice.err').first().innerText() : txt.slice(0, 60).replace(/\n/g, ' | '));
    await page.screenshot({ path: OUT + `a-2-${r}-${tag}.png`, fullPage: true }); await noOverflow(page, tag + ' admin ' + r);
  }
  if (tag === 'd') {
    // real-data assertions
    await page.goto(BASE + '/admin/#/merchants'); await page.waitForSelector('.tbl');
    check('admin merchants lists seeded + created merchants', (await page.locator('.tbl tbody tr').count()) >= 2);
    await page.goto(BASE + '/admin/#/payments'); await page.waitForSelector('.tbl');
    check('admin payments shows cross-merchant orders with merchant names', (await page.locator('.tbl tbody tr', { hasText: 'متجر النور' }).count()) >= 1);
    // exceptional review page (cards, checks/reasons, decisions with mandatory note)
    await page.goto(BASE + '/admin/#/review'); await page.waitForSelector('.review-card', { timeout: 8000 });
    check('admin review: one card per review order', (await page.locator('.review-card').count()) >= 2, 'cards=' + await page.locator('.review-card').count());
    const rc = page.locator('.review-card', { hasText: 'ثلاجة صغيرة' }).first(); const rtxt = await rc.innerText();
    check('admin review card: merchant name, amount, method, proof time, Arabic reasons (no raw codes), manual-level warning on page', rtxt.includes('متجر النور') && /3[\s,.٬]?100/.test(rtxt) && rtxt.includes('BaridiMob') && rtxt.includes('وقت الإثبات') && /أسباب الإحالة/.test(rtxt) && !/source_unverified|authenticity|transfer_window/.test(rtxt) && (await page.locator('.page').innerText()).includes('مراجعة يدوية'), rtxt.replace(/\n/g, ' | ').slice(0, 200));
    await page.screenshot({ path: OUT + 'a-4-review-cards-d.png', fullPage: true });
    await rc.getByRole('button', { name: 'اعتماد' }).click(); await page.waitForSelector('.modal textarea');
    check('admin review: approve dialog warns about "مراجعة يدوية" level', (await page.locator('.modal').innerText()).includes('مراجعة يدوية'));
    await page.fill('.modal textarea', 'قصير'); await page.locator('.modal .btn.primary').click(); await page.waitForSelector('.modal .notice.err', { timeout: 4000 }).then(() => check('admin review: note shorter than 5 chars refused (client)', true), () => check('admin review: note shorter than 5 chars refused (client)', false));
    await page.screenshot({ path: OUT + 'a-4b-review-modal-d.png' });
    await page.fill('.modal textarea', 'تمت المطابقة مع كشف الحساب البنكي للتاجر'); await page.locator('.modal .btn.primary').click();
    await page.waitForFunction(() => !document.body.innerText.includes('ثلاجة صغيرة'), null, { timeout: 8000 }).then(() => check('admin review: approved card leaves the queue', true), () => check('admin review: approved card leaves the queue', false));
    const rc2 = page.locator('.review-card', { hasText: 'مكنسة كهربائية' }).first(); await rc2.getByRole('button', { name: 'رفض' }).click(); await page.waitForSelector('.modal textarea');
    await page.fill('.modal textarea', 'الإثبات لا يطابق حساب التاجر'); await page.locator('.modal .btn.danger').click();
    await page.waitForFunction(() => !document.body.innerText.includes('مكنسة كهربائية'), null, { timeout: 8000 }).then(() => check('admin review: rejected card leaves the queue', true), () => check('admin review: rejected card leaves the queue', false));
    check('admin review: empty state after decisions', (await page.locator('.page').innerText()).includes('لا توجد حالات') || (await page.locator('.review-card').count()) === 0);
    // merchant side: manual-review wording, never the automatic one
    { const mctx = await newPage(browser, 1280, 800, 'review-merchant'); await merchantLogin(mctx.page);
      for (const o of reviewOrders) {
        await mctx.page.goto(BASE + '/merchant/#/orders/' + encodeURIComponent(o.id)); await mctx.page.waitForSelector('.drawer .timeline'); await mctx.page.waitForTimeout(400);
        const dt = await mctx.page.locator('.drawer').innerText();
        if (o.k === 'approve') check('merchant sees manual-review approval (TRANSFER_CONFIRMED, level manual, not automatic)', dt.includes('تم التحقق من إثبات التحويل') && /مراجعة يدوية/.test(dt) && !/بريد تحويل موثَّق/.test(dt), dt.replace(/\n/g, ' | ').slice(0, 220));
        else check('merchant sees rejected order after admin rejection', /مرفوض/.test(dt), dt.replace(/\n/g, ' | ').slice(0, 120));
        if (o.k === 'approve') await mctx.page.screenshot({ path: OUT + 'm-4d-review-approved-d.png' });
      }
      await mctx.ctx.close(); }
    // integrated deployment: plans are owned by SABYOR billing -> read-only
    await page.goto(BASE + '/admin/#/plans'); await page.waitForSelector('.tbl');
    const pt = await page.locator('.page').innerText();
    check('admin: plans read-only in integrated deployment (notice, no create/edit buttons)', pt.includes('تُدار مركزياً') && !pt.includes('باقة جديدة') && (await page.locator('.tbl button', { hasText: 'تعديل' }).count()) === 0, pt.slice(0, 90).replace(/\n/g, ' | '));
    const pr = await page.evaluate(() => fetch('/v1/admin/plans', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'X-CSRF': sessionStorage.getItem('vf_csrf') || '' }, body: JSON.stringify({ id: 'zz', name: 'x' }) }).then((r) => r.status));
    check('backend: POST /admin/plans -> 403 in integrated deployment', pr === 403, 'status ' + pr);
    // risk list add + lift
    await page.goto(BASE + '/admin/#/risk'); await page.waitForSelector('text=إضافة إدراج'); await page.getByText('إضافة إدراج').click();
    await page.fill('.modal input[placeholder="05XXXXXXXX"]', '0555000111'); const inputs = page.locator('.modal input:not([type=number])');
    await page.fill('.modal input[maxlength="200"]', 'بلاغ احتيال مؤكد من تاجر'); await page.fill('.modal input[maxlength="100"]', 'بلاغ تاجر'); await page.locator('.modal .btn.primary').click();
    await page.waitForSelector('.tbl tbody tr', { timeout: 6000 }).then(() => check('admin: risk-list entry added (source+reason+expiry shown)', true), () => check('admin: risk-list entry added', false));
    const rt = await page.locator('.page').innerText(); check('admin: risk list shows severity + status + appeal status, not absolute', /مراقبة/.test(rt) && /ساري/.test(rt) && /لا اعتراض/.test(rt));
    await page.screenshot({ path: OUT + 'a-3-risk-added-d.png', fullPage: true });
    await page.getByText('رفع الإدراج').first().click(); await page.locator('.modal .btn.primary').click(); await page.waitForSelector('text=مرفوع', { timeout: 6000 }).then(() => check('admin: risk entry lifted', true), () => check('admin: risk entry lifted', false));
    // settings save round trip
    await page.goto(BASE + '/admin/#/settings'); await page.waitForSelector('form');
    const ta = page.locator('textarea').first(); const origDkim = await ta.inputValue(); await ta.fill('example-bank.dz'); await page.getByText('حفظ الإعدادات').click(); await page.waitForTimeout(700);
    await page.reload(); await page.waitForSelector('form'); check('admin: settings persisted (trusted sender domain saved)', (await page.locator('textarea').first().inputValue()).includes('example-bank.dz'));
    // restore the seeded trusted DKIM domain we overwrote
    await page.locator('textarea').first().fill(origDkim); await page.getByText('حفظ الإعدادات').click(); await page.waitForTimeout(500);
    // merchant suspend/activate
    await page.goto(BASE + '/admin/#/merchants'); await page.waitForSelector('.tbl');
    const iso = page.locator('tbody tr', { hasText: 'متجر العزل' }).first(); await iso.getByText('إيقاف').click(); await page.locator('.modal .btn.danger, .modal .btn.primary').last().click(); await page.waitForSelector('text=موقوف', { timeout: 6000 }).then(() => check('admin: merchant suspended', true), () => check('admin: merchant suspended', false));
    await page.locator('tbody tr', { hasText: 'متجر العزل' }).first().getByText('تفعيل').click(); await page.locator('.modal .btn.primary').last().click(); await page.waitForTimeout(600);
    check('admin: merchant re-activated', (await page.locator('tbody tr', { hasText: 'متجر العزل' }).first().innerText()).includes('نشط'));
  }
  await ctx.close();
}

await browser.close();
const csp = errs.filter((e) => /Content Security Policy|Refused to/.test(e));
const other = errs.filter((e) => !/Content Security Policy|Refused to|willReadFrequently/.test(e));
console.log('\nconsole CSP violations:', csp.length); csp.slice(0, 8).forEach((e) => console.log('  ' + e));
// Expected: failed network responses (4xx the tests provoke deliberately) are reported by Chromium as console errors.
const unexpected = other.filter((e) => !/status of (400|401|403|404|409|410|422|429)|Failed to load resource/.test(e));
console.log('console other (all):', other.length, ' unexpected:', unexpected.length); unexpected.slice(0, 10).forEach((e) => console.log('  ' + e));
check('no CSP violations', csp.length === 0); check('no unexpected console errors / page errors', unexpected.length === 0);
console.log(`\nRESULT: ${pass} passed, ${fail} failed`); if (fails.length) console.log('FAILED:\n - ' + fails.join('\n - '));
process.exit(fail ? 1 : 0);
