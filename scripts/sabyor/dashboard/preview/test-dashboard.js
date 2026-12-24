// اختبار لوحة المدير العام (مركز التحكم) في Chromium حقيقي ضد بيئة المعاينة المحلية (run.sh). كل تحقق من البيانات يقرأ القاعدة مباشرة (psql) لا الواجهة.
// المحاكاة: خادم REST/GoTrue اختباري (shim.py) فوق PostgreSQL 16 حقيقي مبنيّ من ملفات المستودع؛ ليس PostgREST ولا Supabase الحي.
// التشغيل (قاعدة نظيفة كل مرة):  bash scripts/sabyor/dashboard/preview/run.sh && node scripts/sabyor/dashboard/preview/test-dashboard.js [مجلد اللقطات]
const { chromium } = require("playwright");
const cp = require("child_process"), fs = require("fs"), path = require("path");
const W = process.env.PREVIEW_DIR || "/tmp/sabyor-dash-preview", SHOTS = process.argv[2] || path.join(W, "shots");
const creds = Object.fromEntries(fs.readFileSync(path.join(W, "creds.txt"), "utf8").trim().split("\n").map(l => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1)]; }));
const PGB = cp.execSync("ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1", { encoding: "utf8" }).trim();
const sql = q => cp.execFileSync(PGB + "/psql", ["-h", W + "/pg", "-p", "55601", "-X", "-q", "-U", "postgres", "-d", "t", "-At", "-c", q], { encoding: "utf8" }).trim();
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const log = [];
function ok(c, m) { if (c) { pass++; log.push("✓ " + m); } else { fail++; log.push("✗ " + m); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1, locale: "ar" });
  const pg = await ctx.newPage(); const errs = [], cspErr = [];
  pg.on("pageerror", e => errs.push(String(e.message || e)));
  pg.on("console", m => { const t = m.text(); if (m.type() === "error" && !/Failed to load resource/.test(t)) errs.push(t); if (/Content Security Policy/i.test(t)) cspErr.push(t); });
  const url = creds.url;
  const shot = async n => { await sleep(400); await pg.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false }); };
  const go = async h => { await pg.evaluate(x => { location.hash = x; }, "#/" + h); await sleep(900); };
  const yes = async () => { await pg.waitForSelector("#cbox [data-cf='1']"); await pg.click("#cbox [data-cf='1']"); await sleep(900); };
  const login = async (email, pw) => { await pg.fill("input[name=email]", email); await pg.fill("input[name=password]", pw); await pg.click("form button[type=submit]"); await sleep(1300); };
  const rows = () => pg.locator("#view tbody tr").count();
  const cid = e => sql(`select id from saas_customers where email='${e}'`), sid = s => sql(`select id from saas_sites where sub='${s}'`);

  // ── 1) الدخول ──
  await pg.goto(url); await pg.waitForSelector("#root form", { timeout: 8000 });
  ok(await pg.isVisible("#root .lg") && !(await pg.$("#app")), "الدخول: تظهر شاشة الدخول وتغيب اللوحة بلا جلسة");
  await shot("01-login");
  await login("admin@sabyor.test", "wrong-password"); ok(/غير صحيحة/.test(await pg.textContent("#lg-msg")), "كلمة مرور خاطئة تُرفض برسالة");
  await login("notadmin@sabyor.test", creds.password);
  ok(/ليس مدير منصة/.test(await pg.textContent("#lg-msg")) && !(await pg.$("#app")), "حساب عادي يُرفض بعد التحقق من الخادم ولا تُفتح اللوحة");
  ok(!(await pg.evaluate(() => localStorage.getItem("sabyor_admin_session"))), "رفض غير المدير لا يترك جلسة محفوظة");
  await login("admin@sabyor.test", creds.password); await pg.waitForSelector("#app", { timeout: 8000 }); await sleep(900);
  ok(/admin@sabyor\.test/.test(await pg.textContent(".amb")), "دخول المدير: يفتح اللوحة ويعرض بريده في قائمة الحساب");
  ok((await pg.locator(".sb .nv").count()) === 10, "القائمة الجانبية: 10 أقسام (API والخدمات صارت داخل بطاقة التاجر)");
  ok(await pg.evaluate(() => document.documentElement.dir === "rtl" && document.documentElement.lang === "ar"), "الاتجاه الافتراضي RTL والعربية");

  // ── 2) نظرة عامة: جداول انتباه لا بطاقات أرقام ولا مخططات ──
  await go("overview");
  ok((await pg.locator("#view .kpi, #view .bars, #view canvas, #view svg.chart").count()) === 0, "الرئيسية: لا بطاقات إحصاء ولا رسوم بيانية");
  ok((await pg.locator("#view .cd").count()) >= 3, "الرئيسية: بطاقات جداول الانتباه");
  const sub1 = await pg.textContent("#view .pt p"); ok(sub1.includes(sql("select count(*) from saas_customers")) && sub1.includes(sql("select count(*) from saas_sites where status<>'deleted'")), "الرئيسية: سطر الملخص يطابق أعداد القاعدة");
  ok(+(await pg.textContent(".bn")) === +sql("select (select count(*) from saas_tickets where not admin_read and status not in ('resolved','rejected')) + (select count(*) from saas_sites where status in ('requested','provisioning')) + (select count(*) from saas_outbox where status='failed')"), "الجرس: العدد = تذاكر غير مقروءة + طلبات مواقع + إشعارات فاشلة (حقيقي)");
  await shot("02-overview");

  // ── 3) التجار: قائمة + بحث + تصفية + تصدير + صفحة تفاصيل ──
  await go("accounts"); ok(await rows() === +sql("select count(*) from saas_customers"), "التجار: كل التجار معروضون");
  ok((await pg.locator("#view thead th").allTextContents()).length === 6, "التجار: 6 أعمدة (الاسم، البريد، الهاتف، التسجيل، الحالة، المواقع)");
  await pg.fill("[data-q=accounts]", "النخيل"); await sleep(700); ok(await rows() === 1, "التجار: البحث يصفّي");
  await pg.fill("[data-q=accounts]", ""); await sleep(600);
  await pg.selectOption("[data-flt='accounts|status']", "suspended"); await sleep(500); ok(await rows() === +sql("select count(*) from saas_customers where status='suspended'"), "التجار: مرشّح الحالة");
  await pg.selectOption("[data-flt='accounts|status']", ""); await sleep(400);
  const dl = pg.waitForEvent("download"); await pg.click("[data-a=csv][data-v=accounts]"); const d1 = await dl; const csv = fs.readFileSync(await d1.path(), "utf8");
  ok(csv.includes("amal@merchant.test") && csv.split("\r\n").length === 6, "التجار: تصدير CSV يحوي الصفوف (5 + رأس)");
  await shot("03-accounts");
  const nk = cid("nakhil@merchant.test");
  await pg.click("tbody tr:has-text('النخيل')"); await sleep(900);
  ok(pg.url().endsWith("#/accounts/" + nk), "التاجر: النقر على الصف يفتح صفحة التفاصيل");
  ok(await pg.locator("#view .cd").count() >= 5 && /تمور النخيل/.test(await pg.textContent("#view")), "التاجر: صفحة تفاصيل بمواقعه ورصيده وتذاكره وأحداثه");
  await shot("04-account-detail");
  await pg.fill("[data-form=cust] [data-f=phone]", "0661112233"); await pg.selectOption("[data-form=cust] [data-f=plan]", "business"); await pg.click("[data-a=cust-save]"); await sleep(900);
  ok(sql("select phone||'|'||plan from saas_customers where email='nakhil@merchant.test'") === "0661112233|business", "التاجر: تعديل الهاتف والباقة حُفظ في القاعدة");
  await pg.click("[data-a=cust-status]"); await yes(); ok(sql("select status from saas_customers where email='nakhil@merchant.test'") === "suspended", "التاجر: إيقاف الحساب بعد تأكيد");
  ok(sql("select count(*) from saas_customers where email='nakhil@merchant.test'") === "1" && sql("select count(*) from saas_sites where customer_id='" + nk + "'") === "2", "التاجر: الإيقاف لا يحذف الحساب ولا مواقعه");
  await pg.click("[data-a=cust-status]"); await yes(); ok(sql("select status from saas_customers where email='nakhil@merchant.test'") === "active", "التاجر: إعادة التفعيل");
  // ---- حماية متجر العرض (باقة owner): لا إيقاف ولا حذف من اللوحة ----
  const SH = sid("nakhil"), SHC = nk, plan0 = sql("select plan from saas_sites where id='" + SH + "'");
  const stC0 = sql("select status from saas_customers where id='" + SHC + "'"), stS0 = sql("select status from saas_sites where id='" + SH + "'");
  sql("update saas_sites set plan='owner' where id='" + SH + "'"); await go("overview"); await sleep(1500);
  await go("accounts/" + SHC);
  ok(await pg.locator("#view .note b").count() >= 1 && await pg.locator("[data-a=cust-status]").count() === 0, "الحماية: حساب مالك متجر owner بلا زر إيقاف + شارة محمي ");
  ok(await pg.locator("[data-form=cust] [data-f=status]").isDisabled(), "الحماية: حقل حالة الحساب معطّل");
  await go("sites/" + SH);
  ok(await pg.locator("[data-a=site-state]").count() === 0 && await pg.locator("#view .note b").count() >= 1, "الحماية: صفحة موقع owner بلا إيقاف ولا جدولة حذف");
  ok(sql("select status from saas_customers where id='" + SHC + "'") === stC0 && sql("select status from saas_sites where id='" + SH + "'") === stS0, "الحماية: لم تتغير الحالة في القاعدة");
  sql("update saas_sites set plan='" + plan0 + "' where id='" + SH + "'"); await go("overview"); await sleep(1500);
  await go("accounts/" + SHC);
  ok(await pg.locator("[data-a=cust-status]").count() === 1, "الحماية: تُرفع الحماية بزوال باقة owner (الحساب العادي بزر الإيقاف)");
  await pg.locator("details.sx > summary").first().click(); await pg.locator("details.sx [data-a=topup]").first().click(); await pg.fill("#mbox [data-f=tx]", "40"); await pg.fill("#mbox [data-f=im]", "7"); const sidTop = await pg.getAttribute("#mbox [data-a=topup-do]", "data-v"); const before = sql("select ai_text_left||'|'||ai_image_left from saas_sites where id='" + sidTop + "'");
  await pg.click("[data-a=topup-do]"); await yes(); const after = sql("select ai_text_left||'|'||ai_image_left from saas_sites where id='" + sidTop + "'");
  ok(+after.split("|")[0] === +before.split("|")[0] + 40 && +after.split("|")[1] === +before.split("|")[1] + 7, "التاجر: شحن رصيد الذكاء من صفحته (بعد تأكيد)");
  await go("accounts"); await pg.click("[data-a=cust-new]"); await pg.fill("#mbox [data-f=name]", "تاجر أنشأه الاختبار"); await pg.fill("#mbox [data-f=email]", "created@merchant.test"); await pg.selectOption("#mbox [data-f=plan]", "starter"); await pg.click("[data-a=cust-create]"); await sleep(1100);
  ok(sql("select plan||'|'||status from saas_customers where email='created@merchant.test'") === "starter|active", "التاجر: إنشاء تاجر جديد يظهر في القاعدة");
  ok(/accounts\/[0-9a-f-]{36}$/.test(pg.url()), "التاجر: بعد الإنشاء تُفتح صفحته");

  // ── 4) المواقع: قائمة + نطاقات + تفاصيل + إنشاء + دورة حياة ──
  await go("sites"); ok(await rows() === +sql("select count(*) from saas_sites"), "المواقع: كل المواقع معروضة");
  await pg.selectOption("[data-flt='sites|status']", "requested"); await sleep(500); ok(await rows() === +sql("select count(*) from saas_sites where status='requested'"), "المواقع: مرشّح الحالة");
  await pg.selectOption("[data-flt='sites|status']", ""); await shot("05-sites");
  await go("sites/domains"); ok(await rows() === +sql("select count(*) from saas_sites where status<>'deleted' and domain_mode='own'"), "النطاقات: تبويب النطاقات يعرض المواقع ذات النطاق المستقل فقط"); await shot("06-domains");
  await go("sites"); await pg.click("[data-a=site-new]"); await pg.selectOption("#mbox [data-f=customer_id]", { label: "تاجر أنشأه الاختبار" }); await pg.fill("#mbox [data-f=name]", "متجر الاختبار الجديد"); await pg.fill("#mbox [data-f=sub]", "Bad Name");
  await pg.click("[data-a=site-create]"); await sleep(600); ok(sql("select count(*) from saas_sites where name='متجر الاختبار الجديد'") === "0", "الموقع: عنوان غير لاتيني/غير صالح يُرفض قبل الإرسال");
  await pg.fill("#mbox [data-f=sub]", "test-new"); await pg.selectOption("#mbox [data-f=plan]", "starter"); await pg.click("[data-a=site-create]"); await sleep(1100);
  ok(sql("select status||'|'||sub||'|'||plan from saas_sites where name='متجر الاختبار الجديد'") === "provisioning|test-new|starter", "الموقع: إنشاء موقع لتاجر بعنوان لاتيني");
  const tn = sid("test-new"); ok(pg.url().endsWith("#/sites/" + tn), "الموقع: بعد الإنشاء تُفتح صفحته");
  await pg.click("[data-a=site-state][data-v$='|active']"); await yes(); ok(sql("select status||'|'||(activated_at is not null) from saas_sites where sub='test-new'") === "active|true", "الموقع: تفعيل بعد تأكيد ويسجّل activated_at");
  await shot("07-site-detail");
  await pg.fill("[data-form=site] [data-f=name]", "اسم معدَّل"); await pg.fill("[data-form=site2] [data-f=sub_ends_at]", "2027-03-01"); await pg.selectOption("[data-form=site] [data-f=domain_mode]", "own"); await pg.fill("[data-form=site] [data-f=domain]", "boutique-test.com");
  await pg.click("[data-form=site2] .tgl:has([data-f=svc_order_confirm]) .sw"); await pg.click("[data-a=site-save]"); await sleep(900);
  ok(sql("select name||'|'||sub_ends_at::date||'|'||domain_mode||'|'||domain||'|'||(services->>'order_confirm') from saas_sites where sub='test-new'") === "اسم معدَّل|2027-03-01|own|boutique-test.com|true", "الموقع: حفظ الهوية والاشتراك والنطاق والخدمة");
  await pg.click("[data-a=site-state][data-v$='|deleting']"); await yes();
  ok(sql("select status||'|'||(deletion_at is not null) from saas_sites where sub='test-new'") === "deleting|true", "الموقع: جدولة الحذف تضبط deletion_at (الزناد)");
  ok(sql("select count(*) from saas_sites where sub='test-new'") === "1", "الموقع: الجدولة لا تحذف السجل");
  await pg.click("[data-a=site-state][data-v$='|active']"); await yes(); ok(sql("select status||'|'||(deletion_at is null) from saas_sites where sub='test-new'") === "active|true", "الموقع: إلغاء الحذف يعيد التفعيل ويمسح الموعد");
  await pg.click("[data-a=site-state][data-v$='|suspended']"); await yes(); ok(sql("select status from saas_sites where sub='test-new'") === "suspended", "الموقع: الإيقاف بعد تأكيد");
  await pg.click("[data-a=reveal]"); await pg.waitForSelector("#mbox .code"); ok((await pg.textContent("#mbox .code")).trim() === sql("select api_token from saas_sites where sub='test-new'"), "API: «إظهار الرمز» يعرض الرمز الحقيقي"); await pg.click("#mbox [data-a=close]");
  const tok0 = sql("select api_token from saas_sites where sub='test-new'"); await pg.click("[data-a=rotate]"); await yes(); const tok1 = sql("select api_token from saas_sites where sub='test-new'");
  ok(tok1 && tok1 !== tok0, "API: تدوير الرمز يغيّره في القاعدة");

  // ── 5) الاشتراكات والباقات ──
  await go("subscriptions"); ok(await rows() === +sql("select count(*) from saas_sites where status<>'deleted' and sub_ends_at < now() + interval '30 days'"), "الاشتراكات: طابور التجديد فقط (منتهٍ أو خلال 30 يوماً)");
  await pg.fill("[data-q=subs]", "الشروق"); await sleep(600); await pg.click("[data-a=renew][data-v$='|30']"); await yes();
  const e1 = sql("select (sub_ends_at::date - now()::date) from saas_sites where name='مكتبة الشروق'"); ok(+e1 >= 29 && +e1 <= 31, "الاشتراكات: تمديد +30 يوماً من اليوم (" + e1 + " يوماً متبقياً)");
  await go("settings/plans"); ok(await pg.locator("#view .pcard").count() === +sql("select count(*) from saas_plans where plan<>'owner'"), "الباقات: كل الباقات (عدا باقة المالك) معروضة بطاقات"); await shot("08-plans");
  await pg.click(".pcard:has-text('Starter') >> text=تعديل"); await sleep(900); await pg.fill("[data-form=plan] [data-f=price]", "1500"); await pg.fill("[data-form=plan] [data-f=max_sites]", "4"); await pg.fill("[data-form=feat] [data-f=products]", "300");
  await pg.click("[data-a=plan-save]"); await sleep(900);
  ok(sql("select price||'|'||max_sites from saas_plans where plan='starter'") === "1500|4", "الباقة: تعديل السعر وحد المواقع حُفظ");
  ok(sql("select value->'starter'->>'products' from saas_settings where key='plan_features'") === "300", "الباقة: الحدود التعريفية تُحفظ في الإعدادات");
  await go("settings/plans"); await pg.click("[data-a=plan-new]"); await pg.fill("#mbox [data-f=plan]", "growth"); await pg.fill("#mbox [data-f=label]", "Growth"); await pg.fill("#mbox [data-f=price]", "3000"); await pg.fill("#mbox [data-f=max_sites]", "15"); await pg.click("[data-a=plan-create]"); await sleep(1000);
  ok(sql("select label||'|'||price||'|'||max_sites from saas_plans where plan='growth'") === "Growth|3000|15", "الباقة: إنشاء باقة جديدة");
  await pg.click("[data-a=plan-del]"); await yes(); ok(sql("select count(*) from saas_plans where plan='growth'") === "0", "الباقة: حذف باقة بلا مواقع بعد تأكيد");
  await go("subscriptions/plan/pro"); await pg.click("[data-a=plan-del]"); await sleep(700); ok(sql("select count(*) from saas_plans where plan='pro'") === "1", "الباقة: باقة عليها مواقع لا تُحذف");

  // ── 6) المحافظ والفوترة ──
  await go("wallets"); ok(await rows() === +sql("select count(*) from saas_ai_usage"), "الفوترة والاستهلاك: سجل الاستهلاك هو الافتراضي (لا قائمة أرصدة مكرّرة)"); await go("wallets/money"); ok(/غير مدعوم/.test(await pg.textContent("#view")) && (await rows()) === 0, "الفوترة المالية: تُعلن غير مدعومة ولا بيانات وهمية");
  await go("wallets/billing"); const bt = +sql("select count(*) from saas_tickets where kind='billing'"); ok(await rows() === bt, "الفوترة: تذاكر الفوترة (" + bt + ")");
  if (bt) { const o = sql("select id from saas_tickets where kind='billing' and status not in ('resolved','rejected') limit 1"); await pg.click("[data-a=tk-resolve][data-v='" + o + "']"); await yes(); ok(sql("select status from saas_tickets where id='" + o + "'") === "resolved", "الفوترة: إغلاق تذكرة بعد تأكيد"); }

  // ── 7) إعدادات الموقع داخل بطاقة التاجر (API والخدمات والرصيد) ──
  await pg.evaluate(x => { location.hash = x; }, "#/accounts/" + cid("nakhil@merchant.test")); await sleep(1100);
  ok(await pg.locator("details.sx").count() === 2 && await pg.locator("details.sx[open]").count() === 0, "بطاقة التاجر: كل موقع في كتلة قابلة للطيّ ومطويّة افتراضياً");
  ok(!(await pg.locator("details.sx .sbox").first().isVisible()), "بطاقة التاجر: إعدادات الموقع مخفيّة قبل الفتح");
  await pg.locator("details.sx > summary").first().click(); await sleep(300);
  const sidA = await pg.evaluate(() => document.querySelector("details.sx .sbox").dataset.site), sidB = await pg.evaluate(() => document.querySelectorAll("details.sx .sbox")[1].dataset.site);
  const svA0 = sql("select coalesce(services->>'order_confirm','false') from saas_sites where id='" + sidA + "'"), svB0 = sql("select coalesce(services->>'order_confirm','false') from saas_sites where id='" + sidB + "'");
  await pg.locator("details.sx").first().locator(".tgl:has([data-f=svc_order_confirm]) .sw").click(); await pg.locator("details.sx").first().locator("[data-a=site-save]").click(); await sleep(1000);
  ok(sql("select coalesce(services->>'order_confirm','false') from saas_sites where id='" + sidA + "'") !== svA0 && sql("select coalesce(services->>'order_confirm','false') from saas_sites where id='" + sidB + "'") === svB0, "بطاقة التاجر: تبديل خدمة موقع يُحفظ له وحده (الموقع الآخر لم يتأثر)");
  ok(await pg.locator("details.sx").first().locator("[data-a=reveal],[data-a=rotate],[data-a=topup]").count() === 3, "بطاقة التاجر: رمز API (إظهار/تدوير) وشحن الرصيد داخل كتلة الموقع");

  // ── 8) الإشعارات ──
  await go("notices"); ok(await rows() === +sql("select count(*) from saas_outbox"), "الإشعارات: كل رسائل الصندوق");
  await pg.click("[data-a=ob-retry][data-v='2']"); await sleep(900); ok(sql("select status||'|'||attempts from saas_outbox where id=2") === "pending|0", "الإشعارات: إعادة رسالة فاشلة إلى الانتظار");
  await pg.click("[data-a=ob-skip][data-v='2']"); await sleep(900); ok(sql("select status from saas_outbox where id=2") === "skipped", "الإشعارات: تخطّي رسالة");
  await pg.click("[data-a=ob-del][data-v='3']"); await yes(); ok(sql("select count(*) from saas_outbox where id=3") === "0", "الإشعارات: حذف رسالة بعد تأكيد");
  await pg.click("[data-a=ob-send]"); await sleep(1200); ok(/./.test(await pg.textContent("#toast")), "الإشعارات: «إرسال الآن» تعرض نتيجة صريحة (خدمة الإرسال غير منشورة محلياً)");
  await go("notices/templates"); await pg.fill("[data-form=tpl-warn] [data-f=subject]", "تنبيه معدَّل {site}"); await pg.click("[data-a=tpl-save][data-v=warn]"); await sleep(900);
  ok(sql("select value->'warn'->>'subject' from saas_settings where key='templates'") === "تنبيه معدَّل {site}", "القوالب: تعديل قالب يُحفظ في الإعدادات");
  await go("notices/channels"); await pg.click("[data-form=notify] .tgl:has([data-f=ch_whatsapp]) .sw"); await pg.click("[data-a=notify-save]"); await sleep(900);
  ok(sql("select value->>'channels' from saas_settings where key='notify'") === '["email"]', "القنوات: تعطيل واتساب يُحفظ");
  await go("notices/announce"); await pg.fill("[data-form=ann] [data-f=subject]", "إعلان"); await pg.fill("[data-form=ann] [data-f=body]", "نص الإعلان"); const rc = +sql("select count(*) from saas_customers where email is not null and status<>'churned'"); const ob0 = +sql("select count(*) from saas_outbox");
  await pg.click("[data-a=announce-do]"); await yes(); ok(+sql("select count(*) from saas_outbox") === ob0 + rc && sql("select count(*) from saas_outbox where kind='announcement' and status='pending'") === String(rc), "التنبيه العام: رسالة معلّقة لكل تاجر (" + rc + ") بعد تأكيد");

  // ── 9) التقارير ──
  await go("reports"); await go("reports/tickets"); ok(await rows() === +sql("select count(*) from saas_tickets"), "التقارير: تذاكر كاملة"); await go("reports/usage");

  // ── 10) الفريق والأمن والتدقيق ──
  await go("team"); ok(await rows() === 1, "الفريق: مدير واحد (المالك)");
  await pg.click("[data-a=adm-new]"); await pg.fill("#mbox [data-f=email]", "support1@sabyor.test"); await pg.fill("#mbox [data-f=name]", "دعم 1"); await pg.selectOption("#mbox [data-f=role]", "support"); await pg.click("[data-a=adm-save]"); await sleep(1000);
  ok(sql("select role from saas_admins where email='support1@sabyor.test'") === "support", "الفريق: إضافة مدير بدور دعم");
  await pg.click("[data-a=adm-del][data-v='support1@sabyor.test']"); await yes(); ok(sql("select count(*) from saas_admins where email='support1@sabyor.test'") === "0", "الفريق: إزالة مدير بعد تأكيد");
  ok(await pg.locator("[data-a=adm-del][data-v='admin@sabyor.test']").count() === 0, "الفريق: لا زر إزالة للمدير نفسه");
  await go("security"); const au = +sql("select count(*) from saas_admin_audit"); ok(au > 10 && await rows() === Math.min(au, 50), "التدقيق: تعديلات المدير مسجّلة وتظهر (" + au + ")");
  ok(+sql("select count(*) from saas_admin_audit where actor='admin@sabyor.test'") === au, "التدقيق: كل السجلات باسم المدير الفاعل");
  ok(!sql("select coalesce(string_agg(diff::text, ' '), '') from saas_admin_audit where tbl='saas_sites' and diff ? 'api_token'").includes(tok1), "التدقيق: رمز API لا يُسجَّل بقيمته");
  await shot("09-audit"); await go("security/sensitive"); ok(await rows() > 0, "التدقيق: تبويب العمليات الحساسة"); await go("security/access"); ok(/غير مدعوم/.test(await pg.textContent("#view")), "الأمن: سجل الدخول يُعلَن غير مدعوم");

  // ── 11) الإعدادات ──
  await go("settings"); await shot("10-settings-hub");
  ok(await pg.locator(".hubg .hcard").count() === 9 && await pg.locator(".hubs .hc").count() === 3 && await pg.locator(".hubart").count() === 1, "الإعدادات: البوابة = 9 بطاقات + شريط معلومات من 3 خلايا + رسم الترس");
  ok((await pg.locator(".hubg .hn").allTextContents()).join(",") === "01,02,03,04,05,06,07,08,09", "الإعدادات: ترقيم البطاقات 01 إلى 09");
  ok(await pg.locator(".tp .tlogo img").count() === 1 && /sabyor-logo\.png/.test(await pg.getAttribute(".tp .tlogo img", "src")), "الشريط العلوي: يحمل شعار Sabyor");
  ok(await pg.locator('.sb[data-m=settings] a.nv[data-nav]').count() === 9 && await pg.locator('.sb[data-m=settings] a.sbk').count() === 1 && /مركز إعدادات المنصة/.test(await pg.textContent(".sb .brand")), "الإعدادات: الشريط الجانبي يتحول إلى قائمة الأقسام الثمانية + رجوع إلى لوحة المنصة");
  await go("settings/apps");
  ok(await pg.locator("#view .cstats .cst").count() === 4 && await pg.locator("#view .tw tbody tr").count() === 4 && /09/.test(await pg.textContent("#view .shn")), "SABYOR Apps: 4 إحصاءات + 4 تطبيقات من الكتالوج الواحد (قراءة فقط)");
  ok(await pg.locator('#view .tw a[href$="apps/product-scout/"]').count() === 1 && await pg.locator("#view .tw .pill.ok").count() === 3 && await pg.locator('#view .tw tbody tr:has-text("AI Content") .pill.ok').count() === 0, "SABYOR Apps: حالات التطبيقات (3 متاحة وواحد قريباً) وروابط الصفحات");
  ok(!(await pg.locator("#view").textContent()).match(/\$|دج|DZD|%/), "SABYOR Apps: لا أسعار ولا أرقام مختلقة");
  await shot("apps-settings");
  await go("settings");
  for (const k of ["general", "ecommerce", "plans", "catalog", "fulfilment", "ai", "notices", "security"]) { await go("settings/" + k); if (k === "general") await shot("10-settings"); ok(await pg.locator("#view .kleg .kc").count() === 4 && await pg.locator("#view .crumbs a").count() === 2 && await pg.locator("#view .crumbs [aria-current=page]").count() === 1 && await pg.locator("#view h1 .shn").count() === 1 && (await pg.getAttribute(".sb a.nv.on", "data-nav")) === k, "الإعدادات: صفحة القسم " + k + " (فتات خبز + رقم + عنصر نشط في القائمة الجانبية + وسم الفئات الأربع)"); }
  await pg.click(".sb a.sbk"); await sleep(900); ok(await pg.locator('.sb[data-m=main] a.nv[data-nav]').count() === 10 && /#\/overview/.test(pg.url()), "الإعدادات: «العودة إلى لوحة المنصة» تعيد القائمة الرئيسية (10 أقسام)");
  await go("settings/notices"); await pg.fill("[data-form=platform] [data-f=contact_email]", "hello@sabyor.test"); await pg.click("[data-a=set-save][data-v=platform]"); await sleep(900);
  ok(sql("select value->>'contact_email' from saas_settings where key='platform'") === "hello@sabyor.test", "الإعدادات: جهات التواصل تُحفظ (قسم الإشعارات)");
  await go("settings/plans/subscription"); await pg.fill("[data-form=tenancy] [data-f=inactive_days]", "45"); await pg.click("[data-form=tenancy]:has([data-f=inactive_days]) [data-a=set-save]"); await sleep(900);
  ok(sql("select value->>'inactive_days' from saas_settings where key='tenancy'") === "45", "الإعدادات: مهلة الخمول 45");
  await go("settings/plans/subscription"); await pg.fill("[data-form=tenancy] [data-f=rename_cap]", "5"); await pg.click("[data-form=tenancy]:has([data-f=rename_cap]) [data-a=set-save]"); await sleep(900);
  ok(sql("select value->>'rename_cap' from saas_settings where key='tenancy'") === "5" && sql("select value->>'grace_days' from saas_settings where key='tenancy'") === "14" && sql("select value->>'inactive_days' from saas_settings where key='tenancy'") === "45", "الإعدادات: حفظ بطاقة العناوين لا يعيد مهلة الخمول وبقية مفاتيح tenancy إلى الافتراضي");
  ok(await pg.locator("[data-form=defaults] [data-f=plan]").count() === 1 && await pg.locator("[data-form=defaults] [data-f=lang]").count() === 0, "الإعدادات: الباقة الافتراضية في قسم الباقات، واللغة والعملة في الإعدادات العامة");
  await pg.click("[data-a=set-reset][data-v=tenancy]"); await yes(); ok(sql("select value->>'inactive_days' from saas_settings where key='tenancy'") === "30", "الإعدادات: استعادة القيم الافتراضية");
  await pg.click("[data-a=lc-run]"); await yes(); ok(/./.test(await pg.textContent("#toast")), "الإعدادات: تشغيل دورة الحياة ينفّذ الدالة فعلياً");
  await go("settings/security"); ok(await pg.locator("[data-form=ops] [data-f=maintenance]").count() === 1, "الإعدادات: وضع الصيانة في قسم الأمان");
  // ── 11-ب) الإعدادات العامة حسب النموذج ──
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  await go("settings/general"); const G = "#view [data-form=general]";
  ok(await pg.locator(G + " .gen > .cd").count() === 6 && await pg.locator(G + " .savebar [data-a=gen-save]").count() === 1 && await pg.locator(G + " .savebar [data-a=gen-reset]").count() === 1, "العامة: 6 بطاقات (معلومات، هوية بألوانها، نطاق، لغة، عملة، منطقة زمنية) + شريط حفظ واستعادة");
  ok((await pg.locator(G + " .gen > .cd > header h3").allTextContents()).join("|") === "معلومات المنصة|الهوية البصرية|النطاق الأساسي للمنصة|اللغة والواجهة|العملة الافتراضية|المنطقة الزمنية", "العامة: ترتيب البطاقات وعناوينها كما في النموذج");
  ok(await pg.locator(G + " .gen > .cd:nth-child(2) .clg [data-f]").count() === 3 && await pg.locator(G + " .gen > .cd:nth-child(2) .lgv").count() === 1 && await pg.locator(G + " .gen > .cd:nth-child(3).w6").count() === 1, "العامة: الألوان الثلاثة داخل بطاقة الهوية البصرية مع الشعار والـFavicon، والنطاق بعرض كامل");
  for (const f of ["name", "tagline", "description", "platform_domain", "primary", "secondary", "accent", "timezone", "dst_auto", "lang", "dir", "currency", "price_format"]) ok(await pg.locator(G + ' [data-f="' + f + '"]').count() === 1, "العامة: الحقل " + f);
  ok(await pg.locator(G + " .req").count() >= 4 && await pg.locator(G + " .lgv img").count() === 1 && await pg.locator(G + " .pen").count() === 1 && await pg.locator(G + " .fav").count() === 1 && await pg.locator(G + " .seg button").count() === 2 && await pg.locator(G + " .dps").count() === 1 && await pg.locator(G + " .dom .dpre").count() === 1, "العامة: علامات الإلزام + معاينة الشعار وقلم التعديل + Favicon + مفتاح RTL/LTR + حالة النطاق + https://");
  ok(await pg.locator(G + " .dps.no").count() === 1, "العامة: «معتمد» لا يظهر إلا إذا طابق النطاق المضيف الفعلي للوحة (هنا 127.0.0.1 فتظهر حالة عدم التطابق)");
  /* معاينة الشعار: رفض ملف غير مدعوم، وقبول PNG صغير دون حفظ */
  await pg.setInputFiles("#gen-file-logo", { name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }); await sleep(300);
  ok(!/^data:/.test(await pg.getAttribute("#gen-logo", "src")), "العامة: ملف غير مدعوم لا يغيّر معاينة الشعار");
  await pg.setInputFiles("#gen-file-logo", { name: "l.png", mimeType: "image/png", buffer: PNG }); await sleep(400);
  ok(/^data:image\/png;base64,/.test(await pg.getAttribute("#gen-logo", "src")) && sql("select count(*) from saas_settings where key='brand' and value ? 'logo'") === "0", "العامة: اختيار PNG يعرض معاينة فورية ولا يحفظ قبل «حفظ التغييرات»");
  /* لون غير صالح يُرفض */
  await pg.fill(G + " [data-f=primary]", "zzz"); await pg.click("[data-a=gen-save]"); await sleep(700);
  ok(sql("select count(*) from saas_settings where key='brand'") === "0" && /#RRGGBB/.test(await pg.textContent("#toast")), "العامة: لون غير صالح يُرفض برسالة ولا يُكتب شيء");
  /* مزامنة اللون والعملة */
  await pg.fill(G + " [data-f=primary]", "#112233"); ok((await pg.inputValue(G + ' [data-c=primary]')) === "#112233", "العامة: حقل اللون يزامن عيّنة اللون");
  await pg.selectOption(G + " [data-f=currency]", "EUR"); ok(/€/.test(await pg.textContent(G + " [data-f=price_format] option:first-child")), "العامة: تغيير العملة يحدّث أمثلة تنسيق الأسعار");
  /* حفظ شامل */
  await pg.fill(G + " [data-f=name]", "Sabyor QA"); await pg.fill(G + " [data-f=tagline]", "شعار اختباري"); await pg.fill(G + " [data-f=secondary]", "#001122"); await pg.fill(G + " [data-f=accent]", "#00e676");
  await pg.selectOption(G + " [data-f=timezone]", "Africa/Tunis"); await pg.selectOption(G + " [data-f=lang]", "fr"); await pg.selectOption(G + " [data-f=price_format]", "2"); await pg.click(G + " [data-a=gdir][data-v=ltr]"); await pg.click(G + " .tgl");
  await pg.click("[data-a=gen-save]"); await sleep(1100);
  ok(sql("select value->>'name'||'|'||(value->>'timezone')||'|'||(value->>'dir')||'|'||(value->>'dst_auto')||'|'||(value->>'price_format')||'|'||(value->>'contact_email') from saas_settings where key='platform'") === "Sabyor QA|Africa/Tunis|ltr|false|2|hello@sabyor.test", "العامة: الحفظ يكتب الاسم والمنطقة الزمنية والاتجاه والتوقيت الصيفي وتنسيق السعر ويُبقي جهة التواصل");
  ok(sql("select value->>'primary'||'|'||(value->>'secondary')||'|'||(value->>'accent')||'|'||(length(value->>'logo')>20) from saas_settings where key='brand'") === "#112233|#001122|#00E676|true", "العامة: الألوان (بحروف كبيرة) والشعار المعاين يُحفظان في brand");
  ok(sql("select value->>'lang'||'|'||(value->>'currency') from saas_settings where key='defaults'") === "fr|EUR" && sql("select count(*) from saas_settings where key='tenancy' and coalesce(value->>'platform_domain','sabyor.com') <> 'sabyor.com'") === "0", "العامة: اللغة والعملة الافتراضيتان تُحفظان والنطاق لا يتغيّر دون طلب");
  ok(await pg.getAttribute("#gen-logo", "src").then(v => /^data:image\/png/.test(v)) && (await pg.inputValue(G + " [data-f=name]")) === "Sabyor QA" && (await pg.getAttribute(G + " .seg button.on", "data-v")) === "ltr", "العامة: بعد الحفظ تُعاد القيم من قاعدة البيانات");
  /* تغيير النطاق يتطلب تأكيداً */
  await pg.fill(G + " [data-f=platform_domain]", "example.test"); await pg.click("[data-a=gen-save]"); await yes(); await sleep(500);
  ok(sql("select value->>'platform_domain' from saas_settings where key='tenancy'") === "example.test", "العامة: تغيير النطاق يمرّ عبر نافذة تأكيد ثم يُحفظ");
  await pg.fill(G + " [data-f=platform_domain]", "not a domain"); await pg.click("[data-a=gen-save]"); await sleep(600); ok(sql("select value->>'platform_domain' from saas_settings where key='tenancy'") === "example.test", "العامة: نطاق غير صالح يُرفض");
  /* استعادة الافتراضي */
  await pg.click("[data-a=gen-reset]"); await yes(); await sleep(500);
  ok(sql("select value->>'name'||'|'||(value->>'timezone')||'|'||(value->>'dir') from saas_settings where key='platform'") === "Sabyor|Africa/Algiers|rtl" && sql("select value->>'primary'||'|'||(value ? 'logo') from saas_settings where key='brand'") === "#E2FE17|false" && sql("select value->>'lang'||'|'||(value->>'currency') from saas_settings where key='defaults'") === "ar|DZD" && sql("select value->>'platform_domain' from saas_settings where key='tenancy'") === "sabyor.com", "العامة: «استعادة الافتراضي» تعيد الهوية والألوان واللغة والعملة والنطاق وتحذف الشعار المرفوع");
  ok(await pg.locator(G + " .dps.no").count() === 1 && (await pg.inputValue(G + " [data-f=platform_domain]")) === "sabyor.com", "العامة: بعد الاستعادة يعود النطاق sabyor.com");
  // ── 11-ج) قواعد التجارة الإلكترونية ──
  await go("settings/ecommerce"); const E = "#view [data-form=commerce]";
  ok((await pg.locator(E + " .gen > .cd > header h3").allTextContents()).join("|") === "المتجر والمنتجات|السلة والشراء|الطلبات|الدفع|الشحن والتوصيل|الضرائب والرسوم", "التجارة: ست مجموعات بترتيب النموذج");
  for (const f of ["stock_unit", "allow_oos", "show_stock", "max_images", "min_order", "max_cart_items", "reserve_stock", "reserve_hours", "order_prefix", "unconfirmed_hours", "guest_checkout", "auto_confirm", "pay_cod", "pay_online", "pay_bank", "ship_enabled", "ship_method", "ship_calc", "show_eta", "tax_enabled", "tax_rate", "service_fee"]) ok(await pg.locator(E + ' [data-f="' + f + '"]').count() === 1, "التجارة: الحقل " + f);
  ok(await pg.locator(E + " .inf").count() === 20 && await pg.locator(E + " .pays .pay").count() === 3 && await pg.locator(E + " .savebar [data-a=com-save]").count() === 1 && await pg.locator("#view .hubart").count() === 1, "التجارة: 20 أيقونة شرح + 3 طرق دفع + شريط حفظ + رسم المتجر");
  ok(await pg.isHidden(E + " .tip >> nth=0"), "التجارة: نص الشرح مطويّ افتراضياً"); await pg.click(E + " .inf >> nth=0"); ok(await pg.isVisible(E + " .tip >> nth=0") && (await pg.getAttribute(E + " .inf >> nth=0", "aria-expanded")) === "true", "التجارة: أيقونة (i) تفتح الشرح");
  ok((await pg.inputValue(E + " [data-f=order_prefix]")) === "SAB-" && (await pg.inputValue(E + " [data-f=reserve_hours]")) === "72" && (await pg.inputValue(E + " [data-f=max_cart_items]")) === "50" && await pg.isChecked(E + " [data-f=pay_cod]") && !(await pg.isChecked(E + " [data-f=pay_bank]")), "التجارة: القيم الافتراضية كما في النموذج (SAB- / 72 ساعة / 50 / COD مفعّل)");
  /* رفض القيم غير الصالحة: لا يُكتب شيء */
  const cmCount = () => sql("select count(*) from saas_settings where key='commerce'");
  await pg.fill(E + " [data-f=min_order]", "-5"); await pg.click("[data-a=com-save]"); await sleep(500); ok(cmCount() === "0" && /./.test(await pg.textContent("#toast")), "التجارة: حد أدنى سالب يُرفض");
  await pg.fill(E + " [data-f=min_order]", "0"); await pg.fill(E + " [data-f=order_prefix]", "BAD PREFIX!"); await pg.click("[data-a=com-save]"); await sleep(500); ok(cmCount() === "0", "التجارة: بادئة طلب غير صالحة تُرفض");
  await pg.fill(E + " [data-f=order_prefix]", "SAB-"); await pg.fill(E + " [data-f=tax_rate]", "150"); await pg.click("[data-a=com-save]"); await sleep(500); ok(cmCount() === "0", "التجارة: نسبة ضريبة فوق 100 تُرفض");
  await pg.fill(E + " [data-f=tax_rate]", "0"); await pg.fill(E + " [data-f=max_cart_items]", "2.5"); await pg.click("[data-a=com-save]"); await sleep(500); ok(cmCount() === "0", "التجارة: عدد منتجات كسري يُرفض");
  await pg.fill(E + " [data-f=max_cart_items]", "50"); for (const k of ["pay_cod", "pay_online"]) await pg.click(E + ' [data-f="' + k + '"]', { force: true }); await pg.click("[data-a=com-save]"); await sleep(500); ok(cmCount() === "0" && /./.test(await pg.textContent("#toast")), "التجارة: إلغاء كل طرق الدفع يُرفض (طريقة واحدة على الأقل)");
  /* حفظ شامل */
  await pg.click(E + ' [data-f="pay_online"]', { force: true }); await pg.selectOption(E + " [data-f=stock_unit]", "kg"); await pg.click(E + ' [data-f="allow_oos"]', { force: true }); await pg.fill(E + " [data-f=min_order]", "1500.5"); await pg.fill(E + " [data-f=max_cart_items]", "30"); await pg.selectOption(E + " [data-f=reserve_hours]", "24");
  await pg.fill(E + " [data-f=order_prefix]", "QA-"); await pg.click(E + ' [data-f="auto_confirm"]', { force: true }); await pg.click(E + ' [data-f="pay_bank"]', { force: true }); await pg.selectOption(E + " [data-f=ship_calc]", "weight"); await pg.click(E + ' [data-f="tax_enabled"]', { force: true }); await pg.fill(E + " [data-f=tax_rate]", "19"); await pg.fill(E + " [data-f=service_fee]", "2.5");
  await pg.click("[data-a=com-save]"); await sleep(1000);
  ok(sql("select concat_ws('|', value->>'stock_unit', value->>'allow_oos', value->>'min_order', value->>'max_cart_items', value->>'reserve_hours', value->>'order_prefix', value->>'auto_confirm', value->>'pay_cod', value->>'pay_online', value->>'pay_bank', value->>'ship_calc', value->>'tax_enabled', value->>'tax_rate', value->>'service_fee') from saas_settings where key='commerce'") === "kg|true|1500.5|30|24|QA-|true|false|true|true|weight|true|19|2.5", "التجارة: الحفظ يكتب الست مجموعات في مفتاح commerce (أنواع صحيحة)");
  ok((await pg.inputValue(E + " [data-f=order_prefix]")) === "QA-" && (await pg.inputValue(E + " [data-f=stock_unit]")) === "kg" && await pg.isChecked(E + " [data-f=pay_bank]") && !(await pg.isChecked(E + " [data-f=pay_cod]")), "التجارة: بعد الحفظ تُعاد القيم من قاعدة البيانات");
  await pg.click("[data-a=com-reset]"); await yes(); await sleep(400);
  ok(sql("select concat_ws('|', value->>'order_prefix', value->>'pay_cod', value->>'reserve_hours', value->>'tax_enabled') from saas_settings where key='commerce'") === "SAB-|true|72|false" && (await pg.inputValue(E + " [data-f=stock_unit]")) === "piece", "التجارة: «استعادة الافتراضي» تعيد القيم");

  // ── 11-د) الباقات والحصص (03) ──
  await go("settings/plans"); const PQL = "select count(*) from saas_plans where plan<>'owner'";
  ok(/الباقات والحصص/.test(await pg.textContent("#view h1")) && (await pg.textContent("#view .shn")) === "03" && await pg.locator("#view .crumbs").count() === 1 && await pg.locator("#view .hubart").count() === 1, "الباقات: عنوان + رقم 03 + مسار تنقل + رسم");
  ok((await pg.locator("#view nav.tabs a").allTextContents()).map(x => x.trim()).join("|") === "الباقات والميزات|الحصص والاستهلاك|إعدادات الاشتراك|الترقيات والتقسيمات", "الباقات: أربعة تبويبات بترتيب النموذج");
  const PG = "#view [data-form=plans-cfg]";
  ok(await pg.locator(PG + " .pgen .rw").count() === 7 && await pg.locator(PG + " .pgen .inf").count() === 7 && await pg.locator("#view .sum3 > div").count() === 3 && await pg.locator("#view [data-a=plan-new]").count() === 1, "الباقات: سبعة إعدادات عامة بأيقونات شرح + ملخص بثلاث أرقام + زر إضافة");
  for (const f of ["enabled", "trial_on", "trial_days", "auto_renew", "cycle_days", "invoice", "allow_change"]) ok(await pg.locator(PG + ' [data-f="' + f + '"]').count() === 1, "الباقات: حقل " + f);
  const nPlans = +sql(PQL);
  ok(await pg.locator("#view .qt tbody tr").count() === 5 && await pg.locator("#view .qt thead th").count() === nPlans + 1, "الباقات: جدول الحصص 5 صفوف × " + nPlans + " باقات");
  ok(/غير محدود/.test(await pg.textContent("#view .qt")) , "الباقات: الحصة الفارغة تُعرض «غير محدود»");
  /* الإعدادات العامة: حفظ + رفض + استعادة */
  const pcCount = () => sql("select count(*) from saas_settings where key='plans_cfg'");
  await pg.selectOption(PG + " [data-f=trial_days]", "14"); await pg.click(PG + " [data-f=auto_renew]", { force: true }); await pg.selectOption(PG + " [data-f=invoice]", "yearly"); await pg.click(PG + " [data-f=allow_change]", { force: true });
  await pg.click(PG + " [data-a=pcfg-save]"); await sleep(900);
  ok(sql("select concat_ws('|', value->>'trial_days', value->>'auto_renew', value->>'invoice', value->>'allow_change', value->>'enabled', value->>'cycle_days') from saas_settings where key='plans_cfg'") === "14|true|yearly|false|true|30", "الباقات: حفظ الإعدادات العامة");
  ok((await pg.inputValue(PG + " [data-f=trial_days]")) === "14" && (await pg.inputValue(PG + " [data-f=invoice]")) === "yearly" && await pg.isChecked(PG + " [data-f=auto_renew]") && !(await pg.isChecked(PG + " [data-f=allow_change]")), "الباقات: القيم تعود من قاعدة البيانات");
  await pg.click(PG + " [data-a=pcfg-reset]"); await yes(); await sleep(500);
  ok(sql("select concat_ws('|', value->>'trial_days', value->>'auto_renew', value->>'invoice', value->>'allow_change') from saas_settings where key='plans_cfg'") === "7|false|yearly_discount|true", "الباقات: «استعادة الافتراضي» تعيد القيم");
  /* بطاقة الباقة + قائمة (...) + الأكثر شيوعاً */
  ok(await pg.locator("#view .pcard .pfl li").count() >= nPlans * 3 && await pg.locator("#view .pcard a[href^='#/subscriptions/plan/']").count() === nPlans, "الباقات: بطاقات بمزايا وزر تعديل");
  await pg.click(".pcard:has-text('Starter') summary"); await pg.click(".pcard:has-text('Starter') [data-a=plan-tgl]"); await sleep(800);
  ok(sql("select active from saas_plans where plan='starter'") === "f" && await pg.locator("#view .pcard.off").count() === 1, "الباقات: تعطيل باقة من قائمة (...)");
  await pg.click(".pcard:has-text('Starter') summary"); await pg.click(".pcard:has-text('Starter') [data-a=plan-tgl]"); await sleep(800); ok(sql("select active from saas_plans where plan='starter'") === "t", "الباقات: إعادة تفعيلها");
  await go("subscriptions/plan/starter"); await pg.click("[data-form=feat] [data-f=popular]", { force: true }); await pg.fill("[data-form=feat] [data-f=tier]", "أساسي"); await pg.fill("[data-form=feat] [data-f=team]", "2"); await pg.fill("[data-form=feat] [data-f=upload_mb]", "50"); await pg.click("[data-a=plan-save]"); await sleep(900);
  ok(sql("select concat_ws('|', value->'starter'->>'popular', value->'starter'->>'tier', value->'starter'->>'team', value->'starter'->>'upload_mb') from saas_settings where key='plan_features'") === "true|أساسي|2|50", "الباقة: الفئة والفريق وحجم الرفع والأكثر شيوعاً تُحفظ");
  await go("subscriptions/plan/pro"); await pg.click("[data-form=feat] [data-f=popular]", { force: true }); await pg.click("[data-a=plan-save]"); await sleep(900);
  ok(sql("select count(*) from jsonb_each((select value from saas_settings where key='plan_features')) e where e.value->>'popular'='true'") === "1" && sql("select value->'pro'->>'popular' from saas_settings where key='plan_features'") === "true", "الباقة: باقة واحدة فقط «الأكثر شيوعاً»");
  await go("settings/plans"); ok(await pg.locator("#view .pcard.pop").count() === 1 && await pg.locator("#view .pcard.pop .ptag").count() === 1 && await pg.locator(".pcard:has-text('Pro').pop").count() === 1, "الباقات: الشارة على الباقة المحددة فقط");
  /* تبويب الحصص */
  await go("settings/plans/quotas"); const QB = "#view [data-form=quotas]";
  ok(await pg.locator(QB + " input[data-qp]").count() === nPlans * 5 && await pg.locator("#view progress.pb").count() >= 1, "الحصص: مصفوفة حقول 5×" + nPlans + " + شريط استهلاك فعلي");
  const qCount = () => sql("select coalesce(value->'starter'->>'products','-')||'|'||(select max_sites from saas_plans where plan='starter') from saas_settings where key='plan_features'");
  const q0 = qCount();
  await pg.fill(QB + " input[data-qp=starter][data-qk=products]", "-1"); await pg.click(QB + " [data-a=quota-save]"); await sleep(600); ok(qCount() === q0, "الحصص: قيمة سالبة تُرفض ولا يُكتب شيء");
  await pg.fill(QB + " input[data-qp=starter][data-qk=products]", "12.5"); await pg.click(QB + " [data-a=quota-save]"); await sleep(600); ok(qCount() === q0, "الحصص: قيمة كسرية تُرفض");
  await pg.fill(QB + " input[data-qp=starter][data-qk=products]", "300"); await pg.fill(QB + " input[data-qp=starter][data-qk=storage]", "100"); await pg.fill(QB + " input[data-qp=starter][data-qk=upload_mb]", "500"); await pg.click(QB + " [data-a=quota-save]"); await sleep(600);
  ok(qCount() === q0, "الحصص: حجم الرفع أكبر من التخزين يُرفض");
  await pg.fill(QB + " input[data-qp=starter][data-qk=upload_mb]", "50"); await pg.fill(QB + " input[data-qp=starter][data-qk=products]", "777"); await pg.fill(QB + " input[data-qp=starter][data-qk=max_sites]", "6"); await pg.fill(QB + " input[data-qp=starter][data-qk=team]", ""); await pg.click(QB + " [data-a=quota-save]"); await sleep(1000);
  ok(qCount() === "777|6" && sql("select coalesce(value->'starter'->>'team','NULL') from saas_settings where key='plan_features'") === "NULL" && sql("select value->'starter'->>'storage' from saas_settings where key='plan_features'") === "100", "الحصص: حفظ الحدود وحد المتاجر في الجدول، والحقل الفارغ = غير محدود");
  ok((await pg.inputValue(QB + " input[data-qp=starter][data-qk=products]")) === "777", "الحصص: القيم تعود من قاعدة البيانات");
  /* تبويب إعدادات الاشتراك */
  await go("settings/plans/subscription"); const SB = "#view [data-form=plans-cfg]";
  ok(await pg.locator(SB + " [data-f=trial_per_account]").count() === 1 && await pg.locator(SB + " [data-f=yearly_discount]").count() === 1 && await pg.locator("#view [data-form=tenancy]").count() >= 1 && await pg.locator("#view [data-form=defaults]").count() === 1, "الاشتراك: بطاقات التجربة والانتهاء + سياسة الخمول والباقة الافتراضية");
  await pg.fill(SB + " [data-f=yearly_discount]", "150"); await pg.click(SB + " [data-a=pcfg-save]"); await sleep(600); ok(sql("select coalesce(value->>'yearly_discount','-') from saas_settings where key='plans_cfg'") === "20", "الاشتراك: خصم 150% يُرفض (يبقى الافتراضي 20)");
  await pg.fill(SB + " [data-f=yearly_discount]", "25"); await pg.selectOption(SB + " [data-f=expiry_action]", "readonly"); await pg.selectOption(SB + " [data-f=expiry_grace]", "14"); await pg.click(SB + " [data-a=pcfg-save]"); await sleep(900);
  ok(sql("select concat_ws('|', value->>'yearly_discount', value->>'expiry_action', value->>'expiry_grace', value->>'trial_days') from saas_settings where key='plans_cfg'") === "25|readonly|14|7", "الاشتراك: حفظ الخصم والانتهاء دون المساس بإعدادات التبويب الآخر");
  /* تبويب الترقيات */
  await go("settings/plans/upgrades"); const UB = "#view [data-form=plans-cfg]";
  ok(await pg.locator("#view .lvl").count() === nPlans && await pg.locator(UB + " [data-f=proration]").count() === 1 && await pg.locator(UB + " [data-f=downgrade_guard]").count() === 1, "الترقيات: سياسة الانتقال + مستويات الباقات");
  const ord = () => sql("select string_agg(plan, ',' order by sort, plan) from saas_plans where plan<>'owner'"); const o0 = ord();
  await pg.click("#view .lvl:nth-child(1) [data-a=plan-move][data-v$='|1']"); await sleep(1200); const o1 = ord(); ok(o1 !== o0 && o1.split(",")[1] === o0.split(",")[0], "الترقيات: خفض مستوى باقة يبدّل ترتيبها");
  await pg.click("#view .lvl:nth-child(2) [data-a=plan-move][data-v$='|-1']"); await sleep(1200); ok(ord() === o0, "الترقيات: رفع المستوى يعيد الترتيب");
  ok(await pg.isDisabled("#view .lvl:nth-child(1) [data-a=plan-move][data-v$='|-1']"), "الترقيات: لا رفع للمستوى الأول");
  await pg.selectOption(UB + " [data-f=proration]", "now"); await pg.click(UB + " [data-f=downgrade_guard]", { force: true }); await pg.click(UB + " [data-a=pcfg-save]"); await sleep(900);
  ok(sql("select concat_ws('|', value->>'proration', value->>'downgrade_guard', value->>'yearly_discount') from saas_settings where key='plans_cfg'") === "now|false|25", "الترقيات: حفظ سياسة الانتقال دون المساس بباقي المفاتيح");
  await go("subscriptions/plans"); ok(await pg.locator("#view a[href='#/settings/plans']").count() >= 1, "الاشتراكات: رابط «الباقات» القديم يحيل إلى إعدادات المنصة");
  await go("settings/advanced"); const nf0 = sql("select value::text from saas_settings where key='notify'"); await pg.click("summary:text-is('notify')"); await pg.fill("[data-raw=notify]", "{bad json"); await pg.click("[data-a=raw-save][data-v=notify]"); await sleep(700); ok(sql("select value::text from saas_settings where key='notify'") === nf0, "الإعدادات المتقدمة: JSON غير صالح يُرفض ولا يغيّر المفتاح");
  await go("settings/notifications"); await pg.fill("[data-form=lifecycle] [data-f=warn_days]", "x,y"); await pg.click("[data-a=set-save][data-v=lifecycle]"); await sleep(700); ok(sql("select value->>'warn_days' from saas_settings where key='lifecycle'").indexOf("x") < 0, "الإعدادات: أيام تنبيه غير صالحة تُرفض");

  // ── 11-هـ) كتالوج خدمات SABYOR (04) ──
  await go("settings/catalog"); const CG = "#view #catgrid", CQ = "select count(*) from saas_settings where key='catalog'", CJ = "select value::text from saas_settings where key='catalog'";
  ok(/كتالوج خدمات/.test(await pg.textContent("#view h1")) && (await pg.textContent("#view .shn")) === "04" && await pg.locator("#view .crumbs").count() === 1 && await pg.locator("#view .hubart").count() === 1, "الكتالوج: العنوان و04 والمسار وصورة الغلاف");
  ok((await pg.locator("#view .cstats .cst").allTextContents()).map(x => x.replace(/\s+/g, "")).join("|").match(/9/g).length >= 2 && await pg.locator("#view .cstats .cst").count() === 4, "الكتالوج: 4 مؤشرات (الإجمالي والنشطة وغير النشطة والتصنيفات)");
  ok(await pg.locator(CG + " .scard").count() === 8 && await pg.locator("#view .catl .cit").count() === 8 && +(await pg.locator("#view .catl .cit").first().textContent()).replace(/\D/g, "") === 9, "الكتالوج: 8 بطاقات في الصفحة الأولى و8 تصنيفات (الكل + 7) والكل = 9");
  ok(sql(CQ) === "0", "الكتالوج: العرض الافتراضي لا يكتب في القاعدة");
  /* بحث وتصفية */
  await pg.fill("#cat-q", "SEO"); await sleep(500); const nSeo = await pg.locator(CG + " .scard").count();
  ok(nSeo >= 1 && nSeo < 9, "الكتالوج: البحث يضيّق القائمة (" + nSeo + ")"); await pg.fill("#cat-q", "zzzz-لا-شيء"); await sleep(400);
  ok(await pg.locator(CG + " .scard").count() === 0 && /لا خدمات مطابقة/.test(await pg.textContent(CG)), "الكتالوج: بحث بلا نتيجة يعرض رسالة"); await pg.fill("#cat-q", ""); await sleep(400);
  await pg.selectOption("#view [data-cs=st]", "off"); await sleep(500); ok(await pg.locator(CG + " .scard").count() === 0, "الكتالوج: لا خدمات متوقفة افتراضياً"); await pg.selectOption("#view [data-cs=st]", ""); await sleep(500);
  await pg.click("#view .catl .cit >> nth=3"); await sleep(600); const nCat = await pg.locator(CG + " .scard").count();
  ok(nCat === 3, "الكتالوج: التصفية بتصنيف «المحتوى والفيديو» = 3 خدمات (" + nCat + ")"); await pg.click("#view .catl .cit >> nth=0"); await sleep(500);
  /* ترقيم الصفحات */
  await pg.click("#view .pgs [data-a=cat-pg][data-v='2']"); await sleep(400); ok(await pg.locator(CG + " .scard").count() === 1, "الكتالوج: الصفحة 2 فيها خدمة واحدة"); await pg.click("#view .pgs [data-a=cat-pg][data-v='1']"); await sleep(300);
  await pg.selectOption("#view [data-cs=per]", "16"); await sleep(500); ok(await pg.locator(CG + " .scard").count() === 9, "الكتالوج: 16 في الصفحة تعرض الـ9 كلها"); await pg.selectOption("#view [data-cs=per]", "8"); await sleep(400);
  /* إضافة + رفض */
  await pg.click("[data-a=cat-new]"); await pg.fill("#mbox [data-f=name]", "x"); await pg.click("[data-a=cat-save]"); await sleep(500);
  ok(sql(CQ) === "0" && await pg.locator("#mbox").count() === 1, "الكتالوج: اسم قصير يُرفض بلا كتابة");
  await pg.fill("#mbox [data-f=name]", "خدمة اختبار"); await pg.fill("#mbox [data-f=price]", "-5"); await pg.click("[data-a=cat-save]"); await sleep(500);
  ok(sql(CQ) === "0", "الكتالوج: سعر سالب يُرفض");
  await pg.fill("#mbox [data-f=price]", "12500"); await pg.fill("#mbox [data-f=desc]", "وصف اختبار"); await pg.selectOption("#mbox [data-f=cat]", "training"); await pg.click("[data-a=cat-save]"); await sleep(1000);
  ok(sql(CQ) === "1" && sql("select jsonb_array_length(value->'services') from saas_settings where key='catalog'") === "10" && /12500/.test(sql(CJ)), "الكتالوج: الإضافة تحفظ الإعداد (10 خدمات بسعر 12500)");
  ok(await pg.locator("#view .cstats .cst").first().textContent().then(x => /10/.test(x)), "الكتالوج: المؤشر يتحدّث إلى 10");
  /* تعديل */
  await pg.click("#view .catl .cit >> nth=6"); await sleep(500); ok(await pg.locator(CG + " .scard").count() === 1 && /12[\s,.٬]?500/.test(await pg.textContent(CG)), "الكتالوج: بطاقة الخدمة الجديدة تظهر بسعرها داخل تصنيف التدريب");
  await pg.click(CG + " [data-a=cat-edit]"); await pg.fill("#mbox [data-f=name]", "خدمة اختبار معدّلة"); await pg.fill("#mbox [data-f=price]", ""); await pg.click("[data-a=cat-save]"); await sleep(900);
  ok(/خدمة اختبار معدّلة/.test(sql(CJ)) && /السعر عند الطلب/.test(await pg.textContent(CG)), "الكتالوج: التعديل وإفراغ السعر يعيد «السعر عند الطلب»");
  /* معاينة + إيقاف + حذف */
  await pg.click(CG + " [data-a=cat-prev]"); await sleep(400); ok(await pg.locator("#mbox .spv").count() === 1, "الكتالوج: المعاينة تفتح نافذة"); await pg.click("#mbox [data-a=close]"); await sleep(300);
  await pg.click(CG + " .mn summary"); await pg.click(CG + " [data-a=cat-tgl]"); await sleep(900);
  ok(/"active": false/.test(sql(CJ)) && await pg.locator("#view .cstats .cst").nth(2).textContent().then(x => /1/.test(x)), "الكتالوج: الإيقاف يحدّث الحالة والمؤشر");
  await pg.click(CG + " .mn summary"); await pg.click(CG + " [data-a=cat-del]"); await yes();
  ok(sql("select jsonb_array_length(value->'services') from saas_settings where key='catalog'") === "9", "الكتالوج: الحذف يعيد العدد إلى 9");
  /* التصنيفات */
  await pg.click("[data-a=cat-cats]"); await pg.fill("#mbox [data-cn=__new]", "تصنيف اختبار"); await pg.click("[data-a=cat-cats-save]"); await sleep(1000);
  ok(+sql("select jsonb_array_length(value->'cats') from saas_settings where key='catalog'") === 8 && await pg.locator("#view .catl .cit").count() === 9, "الكتالوج: إضافة تصنيف تحفظ (8 تصنيفات)");
  await pg.click("[data-a=cat-cats]"); await pg.fill("#mbox [data-cn=__new]", "ك"); await pg.click("[data-a=cat-cats-save]"); await sleep(500);
  ok(+sql("select jsonb_array_length(value->'cats') from saas_settings where key='catalog'") === 8, "الكتالوج: اسم تصنيف قصير يُرفض");
  ok(await pg.locator("#mbox [data-a=cat-cdel]").count() >= 1 && await pg.locator("#mbox [data-cn]").count() === 9, "الكتالوج: نافذة التصنيفات فيها حذف لكل تصنيف + حقل جديد"); await pg.click("#mbox [data-a=close]"); await sleep(300);
  /* إعدادات العرض */
  await pg.click("#view [data-cv=show_prices]", { force: true }); await sleep(800);
  ok(/"show_prices": false/.test(sql(CJ)) && !/ابتداءً|السعر عند الطلب/.test(await pg.textContent(CG)), "الكتالوج: إخفاء الأسعار يحفظ الإعداد ويخفيها من البطاقات");
  await pg.click("#view [data-cv=show_portal]", { force: true }); await sleep(800); ok(/"show_portal": false/.test(sql(CJ)), "الكتالوج: إخفاء الكتالوج عن بوابة العميل يحفظ الإعداد");
  await pg.click("#view [data-cv=show_prices]", { force: true }); await sleep(800); await pg.click("#view [data-cv=show_portal]", { force: true }); await sleep(800);
  ok(/"show_prices": true/.test(sql(CJ)) && /"show_portal": true/.test(sql(CJ)), "الكتالوج: إعادة الإظهار");
  /* حذف التصنيف المضاف (فارغ فيُحذف) */
  await pg.click("[data-a=cat-cats]"); await pg.click("#mbox .crow:has([data-cn]:not([data-cn=__new])) >> nth=7 >> [data-a=cat-cdel]"); await yes();
  ok(+sql("select jsonb_array_length(value->'cats') from saas_settings where key='catalog'") === 7, "الكتالوج: حذف تصنيف فارغ يعيد العدد إلى 7"); await pg.click("#mbox [data-a=close]"); await sleep(300);
  await shot("09-catalog");

  // ── 11-و) تنفيذ الخدمات (05) ──
  await go("settings/fulfilment"); const FQ = "select value::text from saas_settings where key='fulfilment'", FJ = () => { const r = sql(FQ); return r ? JSON.parse(r) : null; }, FL = "#ful-list tbody tr", FR = id => "#ful-list tr:has-text('" + id + "')";
  ok(/تنفيذ الخدمات/.test(await pg.textContent("#view h1")) && (await pg.textContent("#view .shn")) === "05" && await pg.locator("#view .crumbs").count() === 1 && await pg.locator("#view .hubart").count() === 1, "التنفيذ: العنوان و05 والمسار وصورة الغلاف");
  const fst = (await pg.locator("#view .cstats .cst b").allTextContents()).map(x => x.replace(/\s+/g, " ").trim());
  ok(fst.length === 5 && fst[0] === "7" && fst[1] === "2" && fst[2] === "5" && fst[3] === "1" && /2\.5|2,5|٢٫٥/.test(fst[4]), "التنفيذ: المؤشرات الخمسة (7 إجمالي، 2 مكتملة، 5 قيد التنفيذ، 1 متأخر، 2.5 يوم): " + fst.join("|"));
  ok(await pg.locator("#view .f4 .fcard").count() === 4, "التنفيذ: أربع بطاقات (سير العمل، المراحل، التوزيع، SLA)");
  for (const f of ["mode", "team", "external", "review", "days", "grace", "warn", "escalate"]) ok(await pg.locator('[data-form=ful-cfg] [data-f="' + f + '"]').count() === 1, "التنفيذ: حقل " + f);
  ok((await pg.inputValue("[data-form=ful-cfg] [data-f=mode]")) === "manual" && (await pg.inputValue("[data-form=ful-cfg] [data-f=days]")) === "3" && (await pg.inputValue("[data-form=ful-cfg] [data-f=grace]")) === "1" && await pg.isChecked("[data-form=ful-cfg] [data-f=external]") && await pg.isChecked("[data-form=ful-cfg] [data-f=warn]") && !(await pg.isChecked("[data-form=ful-cfg] [data-f=escalate]")) && !(await pg.isChecked("[data-form=ful-cfg] [data-f=review]")), "التنفيذ: القيم الافتراضية");
  ok(await pg.locator("#view .fstg li").count() === 5 && sql("select count(*) from saas_settings where key='fulfilment'") === "0", "التنفيذ: 5 مراحل افتراضية ولا كتابة في القاعدة عند العرض");
  /* القائمة: ترقيم وتصفية وبحث */
  ok(await pg.locator(FL).count() === 5 && await pg.locator("#ful-list .pgb").count() === 2, "التنفيذ: 5 صفوف في الصفحة الأولى وصفحتان");
  await pg.click("#ful-list .pgb[data-v='2']"); await sleep(300); ok(await pg.locator(FL).count() === 2, "التنفيذ: الصفحة 2 فيها صفّان"); await pg.click("#ful-list .pgb[data-v='1']"); await sleep(200);
  await pg.selectOption("[data-fo=per]", "10"); await sleep(300); ok(await pg.locator(FL).count() === 7, "التنفيذ: 10 في الصفحة تعرض الـ7"); await pg.selectOption("[data-fo=per]", "5"); await sleep(200);
  await pg.selectOption("[data-fo=st]", "delivered"); await sleep(300); ok(await pg.locator(FL).count() === 2, "التنفيذ: تصفية «مكتملة» = 2"); await pg.selectOption("[data-fo=st]", ""); await sleep(200);
  await pg.selectOption("[data-fo=svc]", "blog"); await sleep(300); ok(await pg.locator(FL).count() === 1 && /SRV-0157/.test(await pg.textContent(FL)), "التنفيذ: تصفية بالخدمة"); await pg.selectOption("[data-fo=svc]", ""); await sleep(200);
  await pg.fill("#ful-q", "SRV-0153"); await sleep(300); ok(await pg.locator(FL).count() === 1 && /متأخر/.test(await pg.textContent(FL)), "التنفيذ: البحث برقم الطلب والطلب المتأخر يُعلَّم"); await pg.fill("#ful-q", "zzz-لا-شيء"); await sleep(300);
  ok(await pg.locator(FL).count() === 0 && /لا طلبات مطابقة/.test(await pg.textContent("#ful-list")), "التنفيذ: بحث بلا نتيجة يعرض رسالة"); await pg.fill("#ful-q", ""); await sleep(300);
  /* حفظ الإعدادات + رفض */
  await pg.selectOption("[data-form=ful-cfg] [data-f=mode]", "team"); await pg.selectOption("[data-form=ful-cfg] [data-f=team]", "design"); await pg.selectOption("[data-form=ful-cfg] [data-f=days]", "7"); await pg.selectOption("[data-form=ful-cfg] [data-f=grace]", "2");
  await pg.click("[data-form=ful-cfg] [data-f=warn]", { force: true }); await pg.click("[data-form=ful-cfg] [data-f=escalate]", { force: true }); await pg.click("[data-form=ful-cfg] [data-f=review]", { force: true });
  await pg.evaluate(() => { const s = document.querySelector("[data-form=ful-cfg] [data-f=days]"); const o = document.createElement("option"); o.value = "99"; s.appendChild(o); s.value = "99"; });
  await pg.click("[data-a=ful-save]"); await sleep(600); ok(sql("select count(*) from saas_settings where key='fulfilment'") === "0", "التنفيذ: قيمة SLA غير مسموحة تُرفض بلا كتابة");
  await pg.selectOption("[data-form=ful-cfg] [data-f=days]", "7"); await pg.click("[data-a=ful-save]"); await sleep(900);
  { const j = FJ(); ok(j && j.dist.mode === "team" && j.dist.team === "design" && j.dist.review === true && j.dist.external === true && j.sla.days === 7 && j.sla.grace === 2 && j.sla.warn === false && j.sla.escalate === true, "التنفيذ: الحفظ يخزّن التوزيع وSLA"); }
  await go("overview"); await go("settings/fulfilment"); ok((await pg.inputValue("[data-form=ful-cfg] [data-f=team]")) === "design" && (await pg.inputValue("[data-form=ful-cfg] [data-f=days]")) === "7" && await pg.isChecked("[data-form=ful-cfg] [data-f=escalate]"), "التنفيذ: القيم المحفوظة تعود بعد إعادة الفتح");
  /* تعديل المراحل */
  await pg.click("[data-a=ful-stages]"); await pg.fill("#fstg-rows [data-sn=doing]", "ك"); await pg.click("[data-a=ful-stages-save]"); await sleep(500); ok(FJ().stages.map(x => x.id).join() === "recv,prep,doing,review,deliver", "التنفيذ: اسم مرحلة قصير يُرفض (الترتيب لم يتغير)");
  await pg.fill("#fstg-rows [data-sn=doing]", "التنفيذ الفعلي"); await pg.click("#fstg-rows .crow[data-sid=review] [data-a=ful-mv][data-v='-1']"); await pg.click("[data-a=ful-stages-save]"); await sleep(900);
  { const j = FJ(); ok(j.stages.map(x => x.id).join() === "recv,prep,review,doing,deliver" && j.stages[3].name === "التنفيذ الفعلي" && j.stages[0].id === "recv" && j.stages[4].id === "deliver" && j.dist.team === "design", "التنفيذ: إعادة التسمية والترتيب تُحفظ والمراحل الثابتة ثابتة ولا يضيع الباقي"); }
  ok((await pg.locator("#view .fstg li b").allTextContents()).map(x => x.trim()).join("|") === "استقبال الطلب|التحضير والبدء|المراجعة والتعديلات|التنفيذ الفعلي|التسليم النهائي", "التنفيذ: القائمة تعرض الترتيب الجديد");
  /* مسار خدمة */
  await pg.selectOption("[data-fo=wf]", "blog"); await sleep(300); ok(await pg.locator("#ful-chain .fchain li").count() === 5, "التنفيذ: مسار الخدمة الافتراضي 5 مراحل");
  await pg.click("[data-a=ful-wf]"); ok(await pg.locator("#fwf-rows input[disabled]").count() === 2, "التنفيذ: المرحلتان الأولى والأخيرة ثابتتان"); await pg.click("#fwf-rows [data-wf=prep]", { force: true }); await pg.click("[data-a=ful-wf-save]"); await sleep(900);
  ok(JSON.stringify(FJ().workflows.blog) === JSON.stringify(["recv", "review", "doing", "deliver"]) && await pg.locator("#ful-chain .fchain li").count() === 4, "التنفيذ: مسار مخصّص لخدمة المدونة بلا «تحضير»");
  /* عمليات الطلبات */
  await pg.click(FR("SRV-0157") + " [data-a=fo-view]"); ok(/SRV-0157/.test(await pg.textContent("#mbox h3")) && await pg.locator("#mbox .kv li").count() >= 6, "التنفيذ: عرض تفاصيل الطلب"); await pg.click("#mbox [data-a=close]"); await sleep(300);
  await pg.click(FR("SRV-0157") + " [data-a=fo-edit]"); ok((await pg.locator("#mbox [data-f=stage] option").allTextContents()).length === 4, "التنفيذ: خيارات المرحلة تتبع مسار الخدمة المخصّص (4)");
  await pg.selectOption("#mbox [data-f=assignee]", "dev"); await pg.selectOption("#mbox [data-f=stage]", "deliver"); await pg.fill("#mbox [data-f=note]", "تم التسليم"); await pg.click("[data-a=fo-save]"); await sleep(900);
  ok(sql("select concat_ws('|', status, stage, assignee, note) from saas_service_orders where ref='SRV-0157'") === "delivered|deliver|dev|تم التسليم", "التنفيذ: تعديل الطلب يشتق الحالة «مكتملة» من المرحلة الأخيرة");
  await pg.click(FR("SRV-0152") + " details summary"); await pg.click(FR("SRV-0152") + " [data-a=fo-next]"); await sleep(900);
  ok(sql("select concat_ws('|', status, stage) from saas_service_orders where ref='SRV-0152'") === "prep|prep", "التنفيذ: «المرحلة التالية» تنقل الطلب إلى التحضير");
  await pg.click(FR("SRV-0156") + " details summary"); await pg.click(FR("SRV-0156") + " [data-a=fo-cancel]"); await yes();
  ok(sql("select status from saas_service_orders where ref='SRV-0156'") === "cancelled" && /ملغاة/.test(await pg.textContent(FR("SRV-0156"))), "التنفيذ: إلغاء الطلب بتأكيد");
  ok(+sql("select count(*) from saas_service_orders") === 7 && sql("select count(*) from saas_admin_audit where tbl='saas_service_orders'") !== null, "التنفيذ: لا حذف للطلبات (7 باقية)");
  const fk = (await pg.locator("#view .cstats .cst b").allTextContents()).map(x => x.trim()); ok(fk[1] === "3" && fk[2] === "3", "التنفيذ: المؤشرات تتحدّث (3 مكتملة، 3 قيد التنفيذ): " + fk.join("|"));
  /* استعادة الافتراضي */
  await pg.click("[data-a=ful-reset]"); await yes(); { const j = FJ(); ok(j && j.stages.map(x => x.id).join() === "recv,prep,doing,review,deliver" && Object.keys(j.workflows).length === 0 && j.dist.mode === "manual" && j.sla.days === 3, "التنفيذ: استعادة الافتراضي تعيد المراحل والتوزيع وSLA والمسارات"); }
  await shot("10-fulfilment");

  // ── 11-ز) الذكاء الاصطناعي والتكاملات (06) ──
  await go("settings/ai"); const AQ = "select value::text from saas_settings where key='ai_cfg'", AJ = () => { const r = sql(AQ); return r ? JSON.parse(r) : null; }, AF = "[data-form=ai-cfg] ";
  ok(/الذكاء الاصطناعي والتكاملات/.test(await pg.textContent("#view h1")) && (await pg.textContent("#view .shn")) === "06" && await pg.locator("#view .crumbs").count() === 1 && await pg.locator("#view .hubart").count() === 1, "الذكاء: العنوان و06 والمسار وصورة الغلاف");
  ok(await pg.locator("#view .aitabs button").count() === 5 && await pg.locator("#view .aipc").count() === 8 && await pg.locator("#view .aiir").count() === 4 && await pg.locator("#view .aikt tbody tr").count() === 8, "الذكاء: 5 تبويبات و8 مزودين و4 تكاملات و8 صفوف مفاتيح");
  ok(await pg.locator("#view .aipc button[disabled]").count() === 8, "الذكاء: أزرار اختبار المزودين معطَّلة (لا اختبار وهمي)");
  const pon = id => pg.isChecked(AF + '[data-f="p_' + id + '"]'), ion = id => pg.isChecked(AF + '[data-f="i_' + id + '"]');
  ok(["openai", "anthropic", "google", "groq", "replicate", "runway"].every(x => true) && (await Promise.all(["openai", "anthropic", "google", "groq", "replicate", "runway"].map(pon))).every(Boolean) && !(await pon("mistral")) && !(await pon("stability")), "الذكاء: حالات المزودين الافتراضية (6 مفعّلة، Mistral وStability متوقفان)");
  ok((await ion("supabase")) && (await ion("cloudflare")) && !(await ion("payments")) && !(await ion("whatsapp")), "الذكاء: التكاملات الافتراضية");
  ok(await pg.isChecked(AF + "[data-f=g_enabled]") && await pg.isChecked(AF + "[data-f=g_merchants]") && !(await pg.isChecked(AF + "[data-f=g_logs]")) && (await pg.inputValue(AF + "[data-f=l_month]")) === "100000" && (await pg.inputValue(AF + "[data-f=l_req]")) === "8000" && (await pg.inputValue(AF + "[data-f=l_rpm]")) === "20" && (await pg.inputValue(AF + "[data-f=l_free]")) === "5000" && await pg.locator('[data-cost=platform].on').count() === 1, "الذكاء: الإعدادات العامة والحدود وسياسة التكلفة الافتراضية");
  ok(await pg.locator("#view .aikt .fst.st-new").count() === 8 && await pg.locator("#ai-mon .kv li").count() === 4, "الذكاء: كل المفاتيح «غير مضبوط» ومراقبة الاستهلاك فيها 4 أرقام");
  ok(sql("select count(*) from saas_settings where key='ai_cfg'") === "0", "الذكاء: العرض لا يكتب في القاعدة");
  await pg.click('[data-a=ai-go][data-v=ai-keys]'); await sleep(300); ok(/واجهات API/.test(await pg.textContent("#view .aitabs button.on")), "الذكاء: نقر التبويب يحدّد القسم");
  /* حفظ + رفض */
  await pg.click(AF + '[data-f="p_mistral"]', { force: true }); await pg.click(AF + '[data-f="p_groq"]', { force: true }); await pg.click(AF + "[data-f=g_logs]", { force: true }); await pg.click(AF + '[data-f="i_payments"]', { force: true });
  await pg.fill(AF + "[data-f=l_month]", "250000"); await pg.fill(AF + "[data-f=l_rpm]", "40"); await pg.click("[data-a=ai-cost][data-v=byok]");
  await pg.fill(AF + "[data-f=l_req]", "-5"); await pg.click("[data-a=ai-save]"); await sleep(600); ok(sql("select count(*) from saas_settings where key='ai_cfg'") === "0", "الذكاء: حد سالب يُرفض بلا كتابة");
  await pg.fill(AF + "[data-f=l_req]", ""); await pg.click("[data-a=ai-save]"); await sleep(500); ok(sql("select count(*) from saas_settings where key='ai_cfg'") === "0", "الذكاء: حد فارغ يُرفض");
  await pg.fill(AF + "[data-f=l_req]", "12000"); await pg.click("[data-a=ai-save]"); await sleep(900);
  { const j = AJ(); ok(j && j.providers.mistral.on === true && j.providers.groq.on === false && j.providers.openai.on === true && j.integrations.payments.on === true && j.general.logs === true && j.limits.month === 250000 && j.limits.req === 12000 && j.limits.rpm === 40 && j.limits.free === 5000 && j.cost === "byok", "الذكاء: الحفظ يخزّن المزودين والتكاملات والحدود وسياسة BYOK"); }
  await go("overview"); await go("settings/ai"); ok(await pon("mistral") && !(await pon("groq")) && (await pg.inputValue(AF + "[data-f=l_month]")) === "250000" && await pg.locator('[data-cost=byok].on').count() === 1, "الذكاء: القيم المحفوظة تعود بعد إعادة الفتح");
  /* نوافذ الإعدادات + حماية الأسرار */
  await pg.click('[data-a=ai-cfg][data-v="p:openai"]'); await pg.fill("#mbox [data-f=val]", "sk-abcdefghijklmnopqrstuvwxyz0123456789"); await pg.click("[data-a=ai-cfg-save]"); await sleep(500);
  ok(!/sk-/.test(sql(AQ)) && await pg.locator("#mbox").count() === 1, "الذكاء: نص يشبه مفتاحاً سرياً يُرفض ولا يُخزَّن");
  await pg.fill("#mbox [data-f=val]", "x".repeat(61)); await pg.click("[data-a=ai-cfg-save]"); await sleep(500); ok(!/xxxxxxxxxxxxxxxxxxxx/.test(sql(AQ)), "الذكاء: نص أطول من 60 يُرفض");
  await pg.fill("#mbox [data-f=val]", "gpt-4o"); await pg.click("[data-a=ai-cfg-save]"); await sleep(900); { const j = AJ(); ok(j.providers.openai.model === "gpt-4o" && j.providers.mistral.on === true && j.limits.month === 250000 && j.cost === "byok", "الذكاء: النموذج الافتراضي يُحفظ ولا يضيع الباقي"); }
  ok(/gpt-4o/.test(await pg.textContent("#view .aipc >> nth=0")), "الذكاء: البطاقة تعرض النموذج المحفوظ");
  await pg.click('[data-a=ai-cfg][data-v="i:whatsapp"]'); await pg.fill("#mbox [data-f=val]", "رقم تجريبي للمتجر"); await pg.click("[data-a=ai-cfg-save]"); await sleep(900); ok(AJ().integrations.whatsapp.note === "رقم تجريبي للمتجر", "الذكاء: ملاحظة التكامل تُحفظ");
  /* حالة المفتاح */
  await pg.click("#view .aikt tbody tr >> nth=0 >> details summary"); await pg.click('#view .aikt [data-a=ai-key][data-v="openai:set"]'); await sleep(900);
  { const j = AJ(); ok(j.keys.openai.state === "set" && /^\d{4}-\d{2}-\d{2}/.test(j.keys.openai.at) && j.providers.openai.model === "gpt-4o", "الذكاء: تعليم مفتاح OpenAI كمضبوط يسجّل الحالة والتاريخ فقط"); }
  ok(await pg.locator("#view .aikt .fst.st-delivered").count() === 1 && !/sk-|api_key|secret/i.test(sql(AQ)), "الذكاء: الجدول يعرض «مضبوط» ولا أسرار في القاعدة");
  /* استعادة الافتراضي */
  await pg.click("[data-a=ai-reset]"); await yes(); { const j = AJ(); ok(j && j.providers.mistral.on === false && j.providers.openai.model === "" && Object.keys(j.keys).length === 0 && j.limits.month === 100000 && j.cost === "platform" && j.integrations.whatsapp.note === "", "الذكاء: استعادة الافتراضي تعيد الكل وتمسح الحالات"); }
  await shot("11-ai");
  // ── 11-ح) الإشعارات والتواصل (07) ──
  await go("settings/notices"); const tgl = async (sel, want) => { if ((await pg.isChecked(sel)) !== want) await pg.locator(NF + "label.tgl:has(" + sel.slice(NF.length) + ")").click(); if ((await pg.isChecked(sel)) !== want) throw new Error("toggle " + sel); }, NQ = "select value::text from saas_settings where key='notice_cfg'", NJ = () => { const r = sql(NQ); return r ? JSON.parse(r) : null; }, NF = "[data-form=nt-cfg] ", SJ = k => { const r = sql("select value::text from saas_settings where key='" + k + "'"); return r ? JSON.parse(r) : null; };
  ok(/الإشعارات والتواصل/.test(await pg.textContent("#view h1")) && (await pg.textContent("#view .shn")) === "07" && await pg.locator("#view .crumbs").count() === 1 && await pg.locator("#view .hubart").count() === 1, "الإشعارات: العنوان و07 والمسار وصورة الغلاف");
  ok(await pg.locator("#view .aitabs button").count() === 5 && await pg.locator("#view .aipc").count() === 4 && await pg.locator("#view .aipc input[disabled]").count() === 1 && await pg.locator("#nt-auto .tgl").count() === 6, "الإشعارات: 5 تبويبات و4 قنوات (SMS معطّلة) و6 سيناريوهات أتمتة");
  { const kv = await pg.locator("#view .cside .kv li b").allTextContents(), q = w => +sql("select count(*) from saas_outbox where created_at > now() - interval '30 days'" + w), tot = q(""), snt = q(" and status='sent'"), fld = q(" and status='failed'"), pnd = q(" and status='pending'"), rate = snt + fld > 0 ? (Math.round(snt * 1000 / (snt + fld)) / 10) + "%" : "—"; ok(kv.join("|") === [tot, snt, rate, fld, pnd].join("|"), "الإشعارات: الإحصاء يطابق صندوق الإرسال الفعلي في القاعدة — حصل: " + kv.join("|")); }
  ok(await pg.locator("#nt-log tbody tr").count() === Math.min(8, +sql("select count(*) from saas_outbox")) && await pg.locator("#view svg.ntch rect").count() === 7, "الإشعارات: سجل الإرسال حتى 8 صفوف ومخطط 7 أيام");
  ok(await pg.locator('.ntp[data-grp=platform] tbody tr').count() === 8 && await pg.locator('.ntp[data-grp=commerce] tbody tr').count() === 3 && await pg.locator('.ntp[data-grp=services] tbody tr').count() === 3 && await pg.locator('.ntp[hidden]').count() === 2, "الإشعارات: القوالب 8 للمنصة و3 للتجارة و3 للخدمات والمخفي اثنان");
  ok(await pg.locator('[data-form=platform]').count() === 1 && await pg.locator('[data-form=lifecycle]').count() === 1, "الإشعارات: جهات التواصل وتنبيهات دورة الحياة الحقيقية محفوظة في الصفحة");
  ok(sql("select count(*) from saas_settings where key='notice_cfg'") === "0", "الإشعارات: العرض لا يكتب في القاعدة");
  await pg.click('[data-a=nt-grp][data-v=commerce]'); await sleep(250); ok(await pg.locator('.ntp[data-grp=commerce]:not([hidden])').count() === 1 && await pg.locator('.ntp[data-grp=platform][hidden]').count() === 1, "الإشعارات: تبديل مجموعة القوالب يعمل");
  /* قالب: رفض نص فارغ ثم حفظ */
  await pg.click('[data-a=nt-tpl][data-v=order_received]'); await pg.fill("#mbox [data-f=subject]", "طلبك رقم {name}"); await pg.fill("#mbox [data-f=body]", ""); await pg.click("[data-a=nt-tpl-save]"); await sleep(500); ok(!(SJ("templates") || {}).order_received, "الإشعارات: قالب بلا نص يُرفض بلا كتابة");
  await pg.fill("#mbox [data-f=body]", "وصل طلبك {name} وسنتواصل قريباً."); await pg.click("[data-a=nt-tpl-save]"); await sleep(900);
  { const j = SJ("templates"); ok(j && j.order_received && j.order_received.body.indexOf("وصل طلبك") === 0 && /^\d{4}-/.test(j.order_received.at), "الإشعارات: حفظ قالب التجارة بنصه وتاريخ التعديل"); }
  await go("overview"); await go("settings/notices"); await pg.click('[data-a=nt-grp][data-v=commerce]'); await sleep(250); ok(await pg.locator('.ntp[data-grp=commerce] .fst.st-delivered').count() === 1, "الإشعارات: القالب المعدَّل يظهر «مخصّص» بعد إعادة الفتح");
  /* إعداد البريد وواتساب */
  await pg.click('[data-a=nt-cfg][data-v=email]'); await pg.fill("#mbox [data-f=from_email]", "ليس بريداً"); await pg.click("[data-a=nt-cfg-save]"); await sleep(500); ok(!SJ("mail") || SJ("mail").from_email !== "ليس بريداً", "الإشعارات: بريد مرسل غير صالح يُرفض");
  await pg.fill("#mbox [data-f=from_name]", "SABYOR QA"); await pg.fill("#mbox [data-f=from_email]", "noreply@sabyor.test"); await pg.click("[data-a=nt-cfg-save]"); await sleep(900); { const j = SJ("mail"); ok(j && j.from_name === "SABYOR QA" && j.from_email === "noreply@sabyor.test", "الإشعارات: إعداد البريد يُحفظ في إعداد mail"); }
  await pg.click('[data-a=nt-cfg][data-v=whatsapp]'); await pg.fill("#mbox [data-f=country]", "abc"); await pg.click("[data-a=nt-cfg-save]"); await sleep(500); ok(!SJ("notify") || SJ("notify").country !== "abc", "الإشعارات: رمز دولة غير صالح يُرفض");
  await pg.fill("#mbox [data-f=country]", "216"); await pg.click("[data-a=nt-cfg-save]"); await sleep(900); ok(SJ("notify") && SJ("notify").country === "216", "الإشعارات: رمز الدولة يُحفظ");
  /* حفظ ورفض */
  await tgl(NF + "[data-f=c_email]", false); await tgl(NF + "[data-f=c_whatsapp]", false); await pg.click("[data-a=nt-save]"); await sleep(600); ok(!NJ(), "الإشعارات: إيقاف البريد وواتساب معاً يُرفض بلا كتابة");
  await tgl(NF + "[data-f=c_email]", true); await tgl(NF + "[data-f=a_promo]", true); await tgl(NF + "[data-f=a_signup]", false); await tgl(NF + "[data-f=g_quiet]", true);
  await pg.fill(NF + "[data-f=g_per]", "0"); await pg.click("[data-a=nt-save]"); await sleep(600); ok(!NJ(), "الإشعارات: حد يومي صفر يُرفض");
  await pg.fill(NF + "[data-f=g_per]", ""); await pg.click("[data-a=nt-save]"); await sleep(500); ok(!NJ(), "الإشعارات: حد يومي فارغ يُرفض");
  await pg.fill(NF + "[data-f=g_per]", "9"); await pg.fill(NF + "[data-f=g_retry]", "2"); await pg.fill(NF + "[data-f=expiry_days]", "5"); await pg.fill(NF + "[data-f=g_from]", "21:30"); await pg.click("[data-a=nt-save]"); await sleep(900);
  { const j = NJ(), n = SJ("notify"); ok(j && j.auto.promo === true && j.auto.signup === false && j.auto.order_status === true && j.expiry_days === 5 && j.policy.per_day === 9 && j.policy.retries === 2 && j.policy.quiet === true && j.policy.from === "21:30" && j.policy.to === "08:00" && n.channels.length === 1 && n.channels[0] === "email" && n.country === "216", "الإشعارات: الحفظ يسجّل الأتمتة والسياسة ويُبقي رمز الدولة وقناة البريد فقط — " + JSON.stringify([j, n])); }
  await go("overview"); await go("settings/notices"); ok((await pg.inputValue(NF + "[data-f=g_per]")) === "9" && !(await pg.isChecked(NF + "[data-f=a_signup]")) && await pg.isChecked(NF + "[data-f=a_promo]") && !(await pg.isChecked(NF + "[data-f=c_whatsapp]")), "الإشعارات: القيم المحفوظة تُعرض بعد إعادة الفتح");
  /* اختبار الإشعارات: يُضيف صفاً معلّقاً فقط */
  await pg.click("[data-a=nt-test]"); await yes(); ok(sql("select count(*) from saas_outbox where kind='test' and to_addr='admin@sabyor.test' and status='pending' and channel='email'") === "1" && await pg.locator("#nt-log tbody tr").count() === Math.min(8, +sql("select count(*) from saas_outbox")), "الإشعارات: زر الاختبار يضيف رسالة معلّقة إلى بريد المدير ويظهر في السجل (لا إرسال وهمي)");
  /* استعادة الافتراضي */
  await pg.click("[data-a=nt-reset]"); await yes(); { const j = NJ(); ok(j && j.auto.signup === true && j.auto.promo === false && j.policy.per_day === 5 && j.policy.quiet === false && j.expiry_days === 3, "الإشعارات: استعادة الافتراضي تعيد الأتمتة والحدود"); }
  ok(!/sk-|api_key|secret|password/i.test(sql("select coalesce(string_agg(value::text,' '),'') from saas_settings where key in ('notice_cfg','mail','notify','templates')")), "الإشعارات: لا أسرار في القاعدة");
  await shot("11-notices");
  // ── 11-ط) الأمان والصلاحيات (08) ──
  await go("settings/security"); const SQ = "select value::text from saas_settings where key='sec_cfg'", SCJ = () => { const r = sql(SQ); return r ? JSON.parse(r) : null; }, SF = "[data-form=sc-cfg] ", stg = async (nm, want) => { const sel = SF + "[data-f=" + nm + "]"; if ((await pg.isChecked(sel)) !== want) await pg.locator(SF + "label:has([data-f=" + nm + "])").click(); if ((await pg.isChecked(sel)) !== want) throw new Error("toggle " + nm); }, nAdm = () => +sql("select count(*) from saas_admins"), nAud = () => +sql("select count(*) from saas_admin_audit");
  ok(/الأمان والصلاحيات/.test(await pg.textContent("#view h1")) && (await pg.textContent("#view .shn")) === "08" && await pg.locator("#view .crumbs").count() === 1 && await pg.locator("#view .hubart").count() === 1, "الأمان: العنوان و08 والمسار وصورة الغلاف");
  ok(await pg.locator("#view .aitabs button").count() === 5 && await pg.locator("#view .scrb").count() === 6 && await pg.locator("#view .scm .scr").count() === 8 && await pg.locator("#view .scm input").count() === 42 && await pg.locator("#view .scm input[disabled]").count() === 7 && await pg.locator("#view .scd").count() === 4, "الأمان: 5 تبويبات و6 أدوار ومصفوفة 7×6 (عمود المالك مقفل) و4 حمايات");
  { const kv = await pg.locator("#sc-top .cst b").allTextContents(); ok(kv.length === 5 && +kv[0] === nAdm() && +kv[1] === +sql("select count(distinct role) from saas_admins") && kv[2] === "—" && kv[3] === "—" && /متوسط/.test(kv[4]), "الأمان: المؤشرات من المديرين الفعليين، والجلسات/المرفوضة «—» بلا أرقام وهمية، والمستوى «متوسط» افتراضياً — حصل: " + kv.join("|")); }
  ok(await pg.locator("#view .scu").count() === nAdm() && await pg.locator("#sc-log tbody tr").count() === Math.min(5, nAud()) && await pg.locator("#sc-log .fst.st-delivered").count() === Math.min(5, nAud()), "الأمان: قائمة المستخدمين وسجل النشاط من القاعدة الفعلية");
  ok(await pg.locator('[data-form=ops] [data-f=maintenance]').count() === 1 && sql("select count(*) from saas_settings where key='sec_cfg'") === "0", "الأمان: إعداد الصيانة الحقيقي باقٍ والعرض لا يكتب في القاعدة");
  await pg.click('[data-a=sc-role][data-v=ops]'); await sleep(250); ok(await pg.locator('.scm .scc.hl[data-r=ops]').count() === 7 && /مدير العمليات/.test(await pg.textContent(".scrb.on")), "الأمان: اختيار دور يظلّل عموده في المصفوفة");
  /* مستخدم: إضافة ثم إزالة (حقيقيان) */
  const n0 = nAdm(); await pg.click("[data-a=adm-new]"); await pg.fill("#mbox [data-f=email]", "sc1@sabyor.test"); await pg.fill("#mbox [data-f=name]", "Sec One"); await pg.selectOption("#mbox [data-f=role]", "support"); await pg.click("[data-a=adm-save]"); await sleep(1100);
  ok(sql("select role from saas_admins where email='sc1@sabyor.test'") === "support" && nAdm() === n0 + 1 && await pg.locator("#view .scu").count() === n0 + 1, "الأمان: إضافة مستخدم بدور دعم تظهر في القائمة فوراً");
  await pg.locator('.scu:has-text("sc1@sabyor.test") summary').click(); await pg.click("[data-a=adm-del][data-v='sc1@sabyor.test']"); await yes(); ok(sql("select count(*) from saas_admins where email='sc1@sabyor.test'") === "0" && await pg.locator("#view .scu").count() === n0, "الأمان: إزالة المستخدم بعد تأكيد");
  /* مصفوفة وسياسات وحماية */
  await stg("m_viewer_settings", true); await stg("m_ops_settings", true); await stg("m_team_security", true); await stg("p_ip", false); await stg("r_waf", true); await stg("r_rate", true);
  await pg.selectOption(SF + "[data-f=p_session]", "60"); await pg.selectOption(SF + "[data-f=p_rotation]", "180");
  await pg.evaluate(() => { const s = document.querySelector("[data-f=p_session]"); const o = document.createElement("option"); o.value = "7"; o.textContent = "7"; s.appendChild(o); s.value = "7"; }); await pg.click("[data-a=sc-save]"); await sleep(600); ok(sql("select count(*) from saas_settings where key='sec_cfg'") === "0", "الأمان: مهلة جلسة خارج القائمة تُرفض بلا كتابة");
  await pg.selectOption(SF + "[data-f=p_session]", "60"); await pg.click("[data-a=sc-save]"); await sleep(900);
  { const j = SCJ(); ok(j && j.matrix.viewer.settings === true && j.matrix.ops.settings === true && j.matrix.team.security === true && j.matrix.support.settings === false && j.pol.ip === false && j.pol.twofa === true && j.pol.session === 60 && j.pol.rotation === 180 && j.prot.waf === true && j.prot.rate === true && j.prot.brute === false && Object.values(j.matrix.platform).every(Boolean), "الأمان: الحفظ يسجّل المصفوفة والسياسات والحماية والمالك كامل الصلاحيات"); }
  await go("overview"); await go("settings/security"); ok(await pg.isChecked(SF + "[data-f=m_viewer_settings]") && !(await pg.isChecked(SF + "[data-f=p_ip]")) && (await pg.inputValue(SF + "[data-f=p_session]")) === "60" && await pg.isChecked(SF + "[data-f=r_waf]") && /متوسط/.test(await pg.textContent("#sc-top .cst:last-child b")), "الأمان: القيم المحفوظة تُعرض بعد إعادة الفتح والمستوى «متوسط»");
  await stg("p_ip", true); await stg("r_brute", true); await stg("r_monitor", true); await pg.click("[data-a=sc-save]"); await sleep(900); ok(/مرتفع/.test(await pg.textContent("#sc-top .cst:last-child b")) && await pg.locator(".scok.on").count() === 4, "الأمان: تفعيل كل الحمايات والسياسات يرفع المستوى إلى «مرتفع»");
  /* استعادة الافتراضي */
  await pg.click("[data-a=sc-reset]"); await yes(); { const j = SCJ(); ok(j && j.matrix.viewer.settings === false && j.pol.session === 30 && j.pol.rotation === 90 && j.prot.waf === false && j.pol.ip === true && nAdm() === n0, "الأمان: استعادة الافتراضي تعيد الإعدادات وتُبقي المستخدمين"); }
  ok(!/sk-|api_key|secret|password/i.test(sql("select value::text from saas_settings where key='sec_cfg'")), "الأمان: لا أسرار في القاعدة");
  await shot("11-security");

  // ── 12) البحث العام والجرس واللغات ──
  await go("overview"); await pg.fill("#gq", "الشروق"); await sleep(500); ok(await pg.locator("#gres a.gr").count() >= 1, "البحث العام: يجد التاجر والموقع");
  await pg.keyboard.press("Enter"); await sleep(800); ok(/#\/(accounts|sites)\//.test(pg.url()), "البحث العام: Enter يفتح أول نتيجة");
  await pg.click(".amb"); await pg.click("#amd [data-a=lang][data-v=fr]"); await sleep(900);
  ok(await pg.evaluate(() => document.documentElement.dir === "ltr" && document.documentElement.lang === "fr"), "اللغة: الفرنسية تقلب الاتجاه LTR");
  ok(/Vue d'ensemble/.test(await pg.textContent(".sb")), "اللغة: القائمة بالفرنسية"); await go("accounts"); ok(/Marchands/.test(await pg.textContent("#view h1")) && /Nom/.test(await pg.textContent("#view thead")), "اللغة: عناوين الصفحة والجدول بالفرنسية"); await shot("11-accounts-fr");
  await go("settings"); ok(!/[؀-ۿ]/.test(await pg.textContent("#view")), "اللغة: صفحة الإعدادات بالفرنسية بلا نص عربي متبقٍّ");
  await go("settings/ecommerce"); { const t2 = await pg.evaluate(() => document.querySelector("#view").textContent) + " " + await pg.textContent(".sb"); const m2 = t2.match(/[؀-ۿ][؀-ۿ ]{0,30}/g); ok(!m2, "اللغة: قواعد التجارة بالفرنسية بلا نص عربي" + (m2 ? " — " + JSON.stringify(m2.slice(0, 4)) : "")); }
  for (const tb of ["plans", "plans/quotas", "plans/subscription", "plans/upgrades"]) { await go("settings/" + tb); const t3 = await pg.evaluate(() => document.querySelector("#view").textContent) + " " + await pg.textContent(".sb"); const m3 = (t3.match(/[؀-ۿ][؀-ۿ ]{0,30}/g) || []).filter(x => !["عام", "أساسي", "مالك المنصة"].includes(x.trim())); ok(!m3.length, "اللغة: الباقات (" + tb + ") بالفرنسية بلا نص عربي" + (m3 ? " — " + JSON.stringify(m3.slice(0, 4)) : "")); }
  await go("settings/ai"); { const t6 = (await pg.evaluate(() => document.querySelector("#view").textContent) + " " + await pg.textContent(".sb")); const m6 = t6.match(/[؀-ۿ][؀-ۿ ]{0,30}/g); ok(!m6, "اللغة: الذكاء والتكاملات بالفرنسية بلا نص عربي" + (m6 ? " — " + JSON.stringify(m6.slice(0, 4)) : "")); }
  await go("settings/notices"); { const t7 = (await pg.evaluate(() => document.querySelector("#view").textContent) + " " + await pg.textContent(".sb")).replace(/عميل بلا حساب|متجر النخيل|بوتيك الأمل|تنبيه: اشتراك موقعك انتهى|تنبيه خمول|مرحباً بموقعك|نص اختبار/g, ""); const m7 = t7.match(/[\u0600-\u06ff][\u0600-\u06ff ]{0,30}/g); ok(!m7, "اللغة: الإشعارات والتواصل بالفرنسية بلا نص عربي" + (m7 ? " — " + JSON.stringify(m7.slice(0, 4)) : "")); }
  await go("settings/security"); { const nm8 = sql("select coalesce(string_agg(name, '|'), '') from saas_admins where name is not null"), t8 = (await pg.evaluate(() => { const c = document.querySelector("#view").cloneNode(true); c.querySelectorAll(".scav").forEach(e => e.remove()); return c.textContent; }) + " " + await pg.textContent(".sb")).split("|").join(" "); const ex8 = nm8 ? nm8.split("|").filter(Boolean) : []; let u8 = t8; ex8.forEach(n => { u8 = u8.split(n).join(""); }); const m8 = u8.match(/[\u0600-\u06ff][\u0600-\u06ff ]{0,30}/g); ok(!m8, "اللغة: الأمان والصلاحيات بالفرنسية بلا نص عربي" + (m8 ? " — " + JSON.stringify(m8.slice(0, 4)) : "")); }
  await go("settings/fulfilment"); { const t5 = (await pg.evaluate(() => document.querySelector("#view").textContent) + " " + await pg.textContent(".sb")).replace(/\(اختبار\)|عميل بلا حساب|متجر النخيل|بوتيك الأمل/g, ""); const m5 = t5.match(/[؀-ۿ][؀-ۿ ]{0,30}/g); ok(!m5, "اللغة: تنفيذ الخدمات بالفرنسية بلا نص عربي" + (m5 ? " — " + JSON.stringify(m5.slice(0, 4)) : "")); }
  await go("settings/catalog"); { const t4 = await pg.evaluate(() => document.querySelector("#view").textContent) + " " + await pg.textContent(".sb"); const m4 = t4.match(/[؀-ۿ][؀-ۿ ]{0,30}/g); ok(!m4, "اللغة: الكتالوج بالفرنسية بلا نص عربي" + (m4 ? " — " + JSON.stringify(m4.slice(0, 4)) : "")); }
  await go("settings/general"); { const txt = await pg.evaluate(() => { const c = document.querySelector("#view").cloneNode(true); c.querySelectorAll("textarea").forEach(x => x.remove()); return c.textContent + " " + [...c.querySelectorAll("select")].filter(x => x.dataset.f !== "lang").map(x => x.selectedOptions[0].textContent).join(" "); }) + " " + await pg.textContent(".sb"); const m = txt.replace(/العربية \(AR\)/g, "").match(/[؀-ۿ][؀-ۿ ]{0,30}/g); ok(!m, "اللغة: الإعدادات العامة والشريط الجانبي بالفرنسية بلا نص عربي (عدا قيم البيانات المخزّنة)" + (m ? " — " + JSON.stringify(m.slice(0, 4)) : "")); }
  await pg.click(".amb"); await pg.click("#amd [data-a=lang][data-v=en]"); await sleep(900); ok(await pg.evaluate(() => document.documentElement.lang === "en") && /Platform settings center/.test(await pg.textContent(".sb")) && /General platform settings/.test(await pg.textContent(".sb")), "اللغة: الإنجليزية (القائمة الجانبية لقسم الإعدادات)");
  ok((await pg.evaluate(() => localStorage.getItem("sabyor_admin_lang"))) === "en", "اللغة: الاختيار يُحفظ");
  await pg.click(".amb"); await pg.click("#amd [data-a=lang][data-v=ar]"); await sleep(800);

  // ── 13) الجلسة ──
  await pg.reload(); await sleep(1600); ok(await pg.isVisible("#app") && /admin@sabyor\.test/.test(await pg.textContent(".amb")), "الجلسة: تبقى بعد إعادة التحميل");
  await pg.click(".amb"); await pg.click("#amd [data-a=logout]"); await sleep(600); ok(await pg.isVisible("#root .lg") && !(await pg.evaluate(() => localStorage.getItem("sabyor_admin_session"))), "تسجيل الخروج يمسح الجلسة");
  ok(!(await pg.evaluate(() => Object.keys(localStorage).some(k => /^(sb-|sabyor_session|alyssum)/.test(k)))), "جلسة اللوحة مستقلة عن جلسات التاجر");

  // ── 14) الهاتف ──
  const mp = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "ar", isMobile: true, hasTouch: true })).newPage(); const merr = [];
  mp.on("pageerror", e => merr.push(String(e.message || e)));
  await mp.goto(url); await mp.waitForSelector("#root form"); await mp.fill("input[name=email]", "admin@sabyor.test"); await mp.fill("input[name=password]", creds.password); await mp.click("form button[type=submit]"); await mp.waitForSelector("#app"); await sleep(1100);
  const small = async n => { const a = await mp.evaluate(() => [...document.querySelectorAll("body *")].filter(e => e.childNodes.length && [...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) && !e.closest("[hidden]") && e.offsetParent !== null && parseFloat(getComputedStyle(e).fontSize) < 12.5).map(e => e.tagName + ":" + e.textContent.trim().slice(0, 20) + ":" + getComputedStyle(e).fontSize).slice(0, 5)); ok(a.length === 0, "الهاتف (" + n + "): لا نص أصغر من 12.5px" + (a.length ? " — " + JSON.stringify(a) : "")); };
  const noscroll = async n => ok(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "الهاتف (" + n + "): لا تمرير أفقي للصفحة");
  for (const [h, n] of [["overview", "الرئيسية"], ["accounts", "التجار"], ["sites", "المواقع"], ["settings", "الإعدادات"], ["settings/general", "الإعدادات العامة"], ["settings/ecommerce", "قواعد التجارة"], ["settings/plans", "الباقات"], ["settings/plans/quotas", "الحصص"], ["settings/plans/subscription", "الاشتراك"], ["settings/plans/upgrades", "الترقيات"], ["settings/catalog", "الكتالوج"], ["settings/fulfilment", "التنفيذ"], ["settings/ai", "الذكاء"], ["settings/notices", "الإشعارات"], ["settings/security", "الأمان"]]) { await mp.evaluate(x => { location.hash = x; }, "#/" + h); await sleep(900); await noscroll(n); await small(n); await mp.screenshot({ path: path.join(SHOTS, "m-" + h.replace(/\//g, "-") + ".png") }); }
  await mp.evaluate(x => { location.hash = x; }, "#/accounts/" + cid("amal@merchant.test")); await sleep(1000); await noscroll("تفاصيل تاجر"); await small("تفاصيل تاجر"); await mp.screenshot({ path: path.join(SHOTS, "m-account-detail.png") });
  await mp.click(".mb"); await sleep(400); ok(await mp.evaluate(() => { const r = document.querySelector("#sb").getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; }), "الهاتف: زر القائمة يفتح الشريط الجانبي"); await mp.screenshot({ path: path.join(SHOTS, "m-menu.png") });
  /* بطاقات القوائم على الهاتف: مطويّة (الاسم + سهم) وتُفتح بالضغط وفيها زر «فتح التفاصيل» */
  await mp.evaluate(() => { location.hash = "#/accounts"; }); await sleep(900); await mp.waitForSelector("tr.xc");
  const xs = await mp.evaluate(() => { const tr = document.querySelector("tr.xc"), vis = (e) => e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== "none"; return { closed: [...tr.children].map((c) => vis(c)), xp: vis(tr.querySelector(".xp")), h: Math.round(tr.getBoundingClientRect().height) }; });
  ok(xs.closed[0] && xs.closed.slice(1).every((v) => !v) && xs.xp && xs.h < 90, "الهاتف: بطاقة التاجر مطويّة (الاسم + سهم فقط)", JSON.stringify(xs));
  const hashBefore = await mp.evaluate(() => location.hash); await mp.click("tr.xc .xp"); await sleep(250);
  const xo = await mp.evaluate(() => { const tr = document.querySelector("tr.xc"), vis = (e) => e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== "none"; return { open: tr.classList.contains("open"), cells: [...tr.children].filter(vis).length, total: tr.children.length, aria: tr.querySelector(".xp").getAttribute("aria-expanded"), go: vis(tr.querySelector(".xgo a")), hash: location.hash }; });
  ok(xo.open && xo.cells === xo.total && xo.aria === "true" && xo.go && xo.hash === hashBefore, "الهاتف: السهم يفتح البطاقة كاملة ولا ينتقل", JSON.stringify(xo));
  await noscroll("بطاقة مفتوحة"); await mp.click("tr.xc .xp"); await sleep(250); ok(await mp.evaluate(() => !document.querySelector("tr.xc").classList.contains("open")), "الهاتف: السهم يطوي البطاقة");
  await mp.click("tr.xc .nm"); await sleep(250); ok(await mp.evaluate(() => document.querySelector("tr.xc").classList.contains("open")), "الهاتف: الضغط على الاسم يفتح البطاقة");
  await mp.click("tr.xc .xgo a"); await sleep(900); ok(/#\/accounts\/[0-9a-f-]{36}$/.test(await mp.evaluate(() => location.hash)), "الهاتف: «فتح التفاصيل» ينتقل لصفحة التاجر");
  ok(merr.length === 0, "الهاتف: لا أخطاء JS" + (merr.length ? " — " + merr[0] : ""));

  ok(errs.length === 0, "لا أخطاء JS/console في الصفحة" + (errs.length ? " — " + errs.slice(0, 3).join(" | ").slice(0, 300) : ""));
  ok(cspErr.length === 0, "لا مخالفات CSP" + (cspErr.length ? " — " + cspErr[0].slice(0, 160) : ""));
  await br.close();
  console.log(log.join("\n")); console.log(`\nنجح ${pass} / فشل ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(log.join("\n")); console.error("CRASH", e); process.exit(2); });
