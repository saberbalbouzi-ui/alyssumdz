/* SABYOR Verify — رحلة CCP الحية كاملة في المتصفح (Playwright) على الخادم الحقيقي: التاجر ينشئ الطلب ← المشتري يضغط «دفعت…» ← الرمز + العد ← ثلاثة إطارات من بث واحد
   (بوابة جودة محلية، انقطاع شبكة أثناء الرفع، إعادة) ← تحليل ← نتيجة ← لوحة التاجر بالحالات الثلاث والإقرار. الكاميرا تركيبية (تدفق canvas) والقراءة (OCR/Vision) محاكاة بـLIVE_FAKES؛ لا صور حقيقية.
   PORT=8801 LIVE_FAKES=1 node test/real-server.mjs   ثم   BASE=http://127.0.0.1:8801 OUT=... NODE_PATH=/opt/node22/lib/node_modules node test/e2e/ui-live.mjs */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const BASE = process.env.BASE || 'http://127.0.0.1:8801', OUT = (process.env.OUT || '/tmp/claude-0/s/060821941347/scratchpad/verify-ui/live') + '/'; mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const check = (n, ok, info = '') => { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (info ? ' — ' + info : '')); };
const errs = [], post = async (p, b) => (await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) })).json();
const rnd = (p) => p + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
async function newPage(browser, w, h, tag) { const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ar-DZ', timezoneId: 'Africa/Algiers' }), page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(`[${tag}] pageerror: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') errs.push(`[${tag}] ${m.text()}`); }); return { page, ctx }; }
const noOverflow = async (page, l) => { const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); check('no h-overflow: ' + l, o.sw <= o.cw, JSON.stringify(o)); };
async function createPayment(page, { title, amount }) {
  await page.goto(BASE + '/merchant/#/create'); await page.waitForSelector('#c-title'); await page.fill('#c-title', title); await page.fill('#c-amount', amount); await page.click('button[type=submit]'); await page.waitForSelector('.copy-row .val', { timeout: 8000 });
  const link = (await page.locator('.copy-row .val').first().innerText()).trim(); await page.getByText('فتح تفاصيل الطلب').click(); await page.waitForSelector('.drawer .timeline'); return { link, id: decodeURIComponent(page.url().split('#/orders/')[1] || '') };
}
async function buyerToCcp(page, link, title, donor) {
  await page.goto(link); await page.waitForSelector('#phone', { timeout: 15000 }); await page.fill('#phone', rnd('05')); await page.click('button[type=submit]');
  await page.locator('.opt, #otp:visible').first().waitFor({ timeout: 8000 }).catch(() => {});
  if (!(await page.locator('.opt').count())) { await page.getByRole('button', { name: 'أرسل رمز التحقق' }).click().catch(() => {}); await page.waitForSelector('#otp', { timeout: 15000 }); const { code } = await post('/__test/otp'); await page.fill('#otp', code); await page.locator('button[type=submit]').click(); await page.waitForSelector('.opt', { timeout: 8000 }); }
  await page.locator('.opt', { hasText: title }).click(); await page.waitForSelector('.method'); await page.locator('.method[data-m=ccp]').click(); await page.waitForSelector('form input[autocomplete=name]', { timeout: 8000 });
  await page.fill('form input[autocomplete=name]', donor); await page.locator('form button[type=submit]').click(); await page.waitForSelector('#ccpstart', { timeout: 8000 });
}
/** كاميرا تركيبية: تدفق canvas يرسم المشهد المختار (window.__scene): blur | far | full | angle | detail — من إطارات JPEG تركيبية يخدمها الخادم التجريبي */
const installFakeCamera = (page, F) => page.evaluate(async (F) => {
  const bm = {}; for (const k of ['full', 'angle', 'detail']) { const bin = atob(F[k]), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); bm[k] = await createImageBitmap(new Blob([u], { type: 'image/jpeg' })); }
  const W = 960, H = 720, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); window.__scene = 'blur';
  const paint = () => { const s = window.__scene, img = bm[s === 'blur' || s === 'far' ? 'full' : s]; x.filter = s === 'blur' ? 'blur(12px)' : 'none'; x.fillStyle = '#222'; x.fillRect(0, 0, W, H); const k = s === 'far' ? 0.5 : 1, w = W * k, h = H * k; x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); x.filter = 'none'; for (let i = 0; i < 60; i++) { x.fillStyle = `rgb(${Math.random() * 60 | 0},${Math.random() * 60 | 0},${Math.random() * 60 | 0})`; x.fillRect(Math.random() * W | 0, Math.random() * 12 | 0, 2, 2); } };   // ضجيج حسّاس في الحافة العلوية: يجعل بصمة كل التقاط فريدة كما في كاميرا حقيقية
  paint(); setInterval(paint, 80); navigator.mediaDevices.getUserMedia = async () => c.captureStream(12);
}, F);

const browser = await chromium.launch(); let F = await post('/__test/frames', { seed: 1 });
check('real server with LIVE_FAKES reachable', !!F.full && !!F.angle && !!F.detail);
for (const [w, h, tag] of [[390, 844, 'm'], [1280, 800, 'd']]) {
  console.log('\n=== ' + tag + ' ' + w + 'x' + h + ' ===');
  F = await post('/__test/frames', tag === 'm' ? { seed: 1 } : { seed: 7, variant: 1 });   // بذرة مختلفة لكل تشغيل: إعادة استعمال الصورة نفسها في طلب آخر تُرصد (كشف التكرار) ولا يجوز أن يحدث هنا
  const M = await newPage(browser, w, h, 'merchant-' + tag), mp = M.page; await mp.goto(BASE + (await post('/__test/launch', {})).url); await mp.waitForSelector('.app', { timeout: 8000 });
  const title = 'حقيبة حية ' + tag, pay = await createPayment(mp, { title, amount: '2300' });
  const B = await newPage(browser, w, h, 'buyer-' + tag), bp = B.page; await buyerToCcp(bp, pay.link, title, 'Karim Benali');
  const t0 = await bp.locator('body').innerText();
  check(tag + ' no order code and no countdown before the button', (await bp.locator('.order-code').count()) === 0 && !/(^|\s)[A-Z]-\d{3}(\s|$)/.test(t0) && (await bp.locator('#ccpcd').count()) === 0, (/(^|\s)[A-Z]-\d{3}(\s|$)/.exec(t0) || [''])[0]);
  check(tag + ' payment details + start button are shown', /\d{10}/.test(t0) && /دفعت في البريد ولدي الوصل الآن/.test(t0) && /Donneur d'ordre: Karim Benali/.test(t0));
  check(tag + ' no gallery/file upload offered as live proof', (await bp.locator('input[type=file]').count()) === 0);
  await bp.screenshot({ path: OUT + `1-before-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' before start');
  const tStart = Date.now(); await bp.locator('#ccpstart').click(); await bp.waitForSelector('#ccpcode', { timeout: 8000 });
  const code = (await bp.locator('#ccpcode').innerText()).trim(), cd = (await bp.locator('#ccpcd').innerText()).trim();
  check(tag + ' code shown only after the button: format X-123', /^[A-Z]-\d{3}$/.test(code), code); check(tag + ' countdown starts at ~5:00', /^0?[45][:٫]\d\d$|^0?5:00$|^0?4:5\d$/.test(cd.replace(/[^\d:]/g, '')) || /4:5|5:0/.test(cd), cd);
  await bp.screenshot({ path: OUT + `2-code-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' code screen');
  // الكاميرا: حدّة رديئة ← بعيد ← مضبوط؛ لا رفع قبل اجتياز البوابة المحلية
  const reqs = []; bp.on('request', (r) => { if (/\/ccp\/live\/[^/]+\/frame\//.test(r.url())) reqs.push({ t: Date.now(), url: r.url() }); });
  let aborted = 0; await bp.route(/\/ccp\/live\/[^/]+\/frame\/2$/, (route) => { if (aborted++ === 0) return route.abort('connectionreset'); return route.continue(); });
  await installFakeCamera(bp, F); await bp.locator('#ccpopen').click(); await bp.waitForSelector('.vf-cam', { timeout: 8000 });
  const msgs = new Set(); let blurBeforeGood = null, step = -1, shot = {}, t = Date.now(), uploadedWhileBad = 0;
  const sceneFor = { 1: 'full', 2: 'angle', 3: 'detail' };
  await bp.evaluate(() => { window.__scene = 'blur'; }); await bp.waitForTimeout(2500); uploadedWhileBad += reqs.length; msgs.add((await bp.locator('.vf-cam-msg').innerText()).trim());
  await bp.screenshot({ path: OUT + `3-cam-blur-${tag}.png` }); await bp.evaluate(() => { window.__scene = 'far'; }); await bp.waitForTimeout(2000); uploadedWhileBad = reqs.length; msgs.add((await bp.locator('.vf-cam-msg').innerText()).trim());
  await bp.evaluate(() => { window.__scene = 'full'; });
  while (Date.now() - t < 70000 && (await bp.locator('.vf-cam').count())) {
    const title3 = await bp.locator('.vf-cam-top strong').innerText().catch(() => ''), m = /الإطار (\d) من 3/.exec(title3); if (m && +m[1] !== step) { step = +m[1]; await bp.evaluate((s) => { window.__scene = s; }, sceneFor[step]); if (!shot[step]) { shot[step] = true; await bp.screenshot({ path: OUT + `4-cam-step${step}-${tag}.png` }).catch(() => {}); } }
    const mm = await bp.locator('.vf-cam-msg').innerText().catch(() => null); if (mm) msgs.add(mm.replace(/[\d٠-٩]+٪/, '').trim()); await bp.waitForTimeout(150);
  }
  check(tag + ' blurred/far frames: nothing uploaded (local quality gate)', uploadedWhileBad === 0, 'requests before good scene: ' + uploadedWhileBad);
  check(tag + ' buyer is guided while frame is bad', [...msgs].some((x) => /واضح|اهتز|ثبّت|قرّب|حرّك|بعيد/.test(x)), [...msgs].join(' | ').slice(0, 200));
  check(tag + ' camera closed after the 3rd frame', (await bp.locator('.vf-cam').count()) === 0 && !(await bp.evaluate(() => document.body.classList.contains('vf-cam-open'))));
  const byIdx = {}; for (const r of reqs) { const i = /frame\/(\d)/.exec(r.url)[1]; (byIdx[i] ??= []).push(r); }
  check(tag + ' 3 frames uploaded in order from one session', byIdx[1] && byIdx[2] && byIdx[3] && byIdx[1][0].t < byIdx[2][0].t && byIdx[2][0].t < byIdx[3][0].t, Object.keys(byIdx).map((k) => k + ':' + byIdx[k].length).join(' '));
  check(tag + ' network drop during frame 2 upload was retried transparently', aborted >= 2 && byIdx[2] && byIdx[2].length >= 2, 'aborted calls=' + aborted);
  await bp.waitForFunction(() => !!document.querySelector('.result.r-confirmed, .result.r-settled, .result.r-rejected, .result.r-review'), null, { timeout: 40000 }).catch(() => {});
  const res = await bp.locator('body').innerText(); await bp.screenshot({ path: OUT + `5-result-${tag}.png`, fullPage: true }); await noOverflow(bp, tag + ' result');
  check(tag + ' buyer result: verified receipt, with honest wording', /تم التحقق من إثبات|اجتاز/.test(res) && !res.includes('وصل المال بالتأكيد'), res.replace(/\n/g, ' | ').slice(0, 260));
  // لوحة التاجر: الحالات الثلاث المنفصلة + جلسة التصوير + الإقرار
  await mp.goto(BASE + '/merchant/#/orders/' + encodeURIComponent(pay.id)); await mp.reload(); await mp.waitForSelector('.drawer', { timeout: 8000 }); await mp.waitForSelector('text=حالة الإثبات والاستلام', { timeout: 8000 }).catch(() => {});
  let d = await mp.locator('.drawer').innerText();
  check(tag + ' merchant: receipt verified, funds NOT settled, not yet acknowledged (three separate statuses)', /نعم\s*تحقق الوصل/.test(d) && /لا\s*وصول المال/.test(d) && /لا\s*إقرار التاجر بالاستلام/.test(d) && !/مراجعة يدوية/.test(d) && /ليس تأكيداً مصرفياً/.test(d), d.replace(/\n/g, ' ').slice(0, 300));
  check(tag + ' merchant: live session + frames visible, code shown', /جلسات التصوير الحي/.test(d) && /كامل/.test(d) && /مائل/.test(d) && /تفصيل/.test(d) && d.includes(code));
  await mp.screenshot({ path: OUT + `6-merchant-${tag}.png` }); await noOverflow(mp, tag + ' merchant drawer');
  await mp.getByRole('button', { name: 'أقرّ باستلام المبلغ' }).click(); await mp.waitForTimeout(800); d = await mp.locator('.drawer').innerText();
  check(tag + ' merchant acknowledgement recorded, funds status unchanged', /نعم\s*إقرار التاجر بالاستلام/.test(d) && /لا\s*وصول المال/.test(d) && (await mp.getByRole('button', { name: 'أقرّ باستلام المبلغ' }).count()) === 0);
  // انتهاء الرمز بعد 5 دقائق عندما لا يكتمل التصوير
  const title2 = 'سلعة منتهية ' + tag, p2 = await createPayment(mp, { title: title2, amount: '1000' }), B2 = await newPage(browser, w, h, 'buyer2-' + tag), b2 = B2.page; await buyerToCcp(b2, p2.link, title2, 'Karim Benali');
  await b2.locator('#ccpstart').click(); await b2.waitForSelector('#ccpcode'); const c1 = (await b2.locator('#ccpcode').innerText()).trim(); await post('/__test/advance', { seconds: 305 });
  await b2.goto('about:blank'); await b2.goto(p2.link);   // ساعة المتصفح حقيقية والصفحة لا تحفظ رمز الرابط عمداً: إعادة فتح الرابط الأصلي = استعادة الجلسة من الخادم بعد انقضاء الرمز
  await b2.waitForSelector('#ccpstart', { timeout: 15000 }); const tx = await b2.locator('body').innerText();
  check(tag + ' code expires after 5 minutes (new press needed)', /انتهت صلاحية الرمز/.test(tx) && (await b2.locator('#ccpcode').count()) === 0, tx.replace(/\n/g, ' ').slice(0, 160));
  await b2.locator('#ccpstart').click(); await b2.waitForSelector('#ccpcode'); const c2 = (await b2.locator('#ccpcode').innerText()).trim(); check(tag + ' a fresh, different code after expiry', /^[A-Z]-\d{3}$/.test(c2) && c2 !== c1, c1 + ' → ' + c2);
  await B.ctx.close(); await B2.ctx.close(); await M.ctx.close();
}
const real = errs.filter((e) => !/favicon|Failed to load resource.*(404|net::ERR)|connectionreset|ERR_CONNECTION_RESET|ERR_FAILED/.test(e)); check('no unexpected console/page errors', real.length === 0, real.slice(0, 3).join(' || '));
await browser.close(); console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
