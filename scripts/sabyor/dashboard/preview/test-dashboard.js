// اختبار لوحة المدير العام في Chromium حقيقي ضد بيئة المعاينة المحلية (run.sh). كل تحقق من البيانات يقرأ القاعدة مباشرة (psql) لا الواجهة.
// المحاكاة: خادم REST/GoTrue اختباري (shim.py) فوق PostgreSQL 16 حقيقي مبنيّ من ملفات المستودع؛ ليس PostgREST ولا Supabase الحي.
// التشغيل:  node scripts/sabyor/dashboard/preview/test-dashboard.js [مجلد اللقطات]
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
  pg.on("dialog", d => d.accept());
  const url = creds.url;
  const shot = async n => { await sleep(350); await pg.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false }); };
  const go = async h => { await pg.evaluate(x => { location.hash = x; }, "#/" + h); await sleep(900); };
  const login = async (email, pw) => { await pg.fill('input[name=email]', email); await pg.fill('input[name=password]', pw); await pg.click('#lg-slot button[type=submit]'); await sleep(1200); };

  // ── 1) الدخول ──
  await pg.goto(url); await pg.waitForSelector("#lg-slot form", { timeout: 8000 });
  ok(await pg.isVisible("#v-login") && await pg.isHidden("#v-app"), "الدخول: تظهر شاشة الدخول وتُخفى اللوحة بلا جلسة");
  await shot("01-login-desktop");
  await login("admin@sabyor.test", "wrong-password"); ok(/غير صحيحة|Invalid/i.test(await pg.textContent("#lg-msg")), "كلمة مرور خاطئة تُرفض برسالة");
  await login("notadmin@sabyor.test", creds.password);
  ok(/ليس مدير منصة/.test(await pg.textContent("#lg-msg")) && await pg.isHidden("#v-app"), "حساب عادي (غير مدير) يُرفض بعد التحقق من الخادم ولا تُفتح اللوحة");
  ok(!(await pg.evaluate(() => localStorage.getItem("sabyor_admin_session"))), "رفض غير المدير لا يترك جلسة محفوظة");
  await login("admin@sabyor.test", creds.password); await pg.waitForSelector("#v-app:not([hidden])", { timeout: 8000 });
  ok(await pg.isVisible("#v-app") && /admin@sabyor\.test/.test(await pg.textContent("#who")), "دخول المدير يفتح اللوحة ويعرض بريده");

  // ── 2) الرئيسية: أرقام من القاعدة لا ثابتة ──
  await sleep(900); const kp = await pg.$$eval(".kpi .n", e => e.map(x => x.textContent.trim())), kl = await pg.$$eval(".kpi .l", e => e.map(x => x.textContent.trim()));
  const val = l => kp[kl.findIndex(x => x.includes(l))];
  ok(val("المواقع (غير") === sql("select count(*) from saas_sites where status<>'deleted'"), "الرئيسية: عدد المواقع يطابق القاعدة (" + val("المواقع (غير") + ")");
  ok(val("التجار") === sql("select count(*) from saas_customers"), "الرئيسية: عدد التجار يطابق القاعدة (" + val("التجار") + ")");
  ok(val("إشعارات فاشلة") === sql("select count(*) from saas_outbox where status='failed'"), "الرئيسية: الإشعارات الفاشلة تطابق القاعدة");
  await shot("02-overview-desktop");

  // ── 3) التجار: بحث + تعديل + إنشاء ──
  await go("merchants"); ok(await pg.locator("tbody tr").count() === +sql("select count(*) from saas_customers"), "التجار: كل التجار معروضون");
  await pg.fill("#mq", "النخيل"); await sleep(900); ok(await pg.locator("tbody tr").count() === 1, "التجار: البحث يصفّي النتائج");
  await shot("03-merchants-desktop");
  await pg.click("tbody tr"); await pg.waitForSelector("#mbox [data-f=name]");
  ok((await pg.locator("#mbox .card[data-a=site]").count()) === 2, "التاجر: تُعرض مواقعه (2)");
  await shot("04-merchant-modal-desktop");
  await pg.fill("#mbox [data-f=phone]", "0661112233"); await pg.selectOption("#mbox [data-f=status]", "suspended"); await pg.click("[data-a=savecust]"); await sleep(900);
  ok(sql("select phone||'|'||status from saas_customers where email='nakhil@merchant.test'") === "0661112233|suspended", "التاجر: التعديل حُفظ في القاعدة (هاتف + حالة)");
  await pg.fill("#mq", ""); await sleep(900); await pg.click("[data-a=newcust]"); await pg.fill("#mbox [data-f=name]", "تاجر أنشأه الاختبار"); await pg.fill("#mbox [data-f=email]", "created@merchant.test"); await pg.click("[data-a=savecust]"); await sleep(900);
  ok(sql("select count(*) from saas_customers where email='created@merchant.test'") === "1", "التاجر: إنشاء تاجر جديد يظهر في القاعدة");

  // ── 4) المواقع: إنشاء لتاجر + تفعيل ──
  await go("sites"); ok(await pg.locator("tbody tr").count() === +sql("select count(*) from saas_sites"), "المواقع: كل المواقع معروضة");
  await pg.selectOption("#sst", "requested"); await sleep(900); ok(await pg.locator("tbody tr").count() === +sql("select count(*) from saas_sites where status='requested'"), "المواقع: فلتر الحالة يعمل");
  await shot("05-sites-desktop");
  await pg.selectOption("#sst", ""); await sleep(700); await pg.click("[data-a=newsite]"); await pg.waitForSelector("#mbox [data-f=name]");
  await pg.fill("#mbox [data-f=name]", "متجر الاختبار الجديد"); await pg.fill("#mbox [data-f=sub]", "test-new"); await pg.selectOption("#mbox [data-f=customer_id]", { label: "تاجر أنشأه الاختبار" }); await pg.selectOption("#mbox [data-f=plan]", "starter");
  await shot("06-site-modal-desktop"); await pg.click("[data-a=savesite]"); await sleep(1000);
  ok(sql("select status||'|'||sub||'|'||plan from saas_sites where name='متجر الاختبار الجديد'") === "requested|test-new|starter", "المواقع: إنشاء موقع لتاجر محدد (requested، sub، plan) في القاعدة");
  ok(sql("select count(*) from saas_sites s join saas_customers c on c.id=s.customer_id where s.name='متجر الاختبار الجديد' and c.email='created@merchant.test'") === "1", "المواقع: الموقع مرتبط بالتاجر الصحيح");
  await pg.fill("#sq", "test-new"); await sleep(900); await pg.click("tbody tr"); await pg.waitForSelector("[data-a=activate]"); await pg.click("[data-a=activate]"); await sleep(1000);
  ok(sql("select status||'|'||(activated_at is not null) from saas_sites where sub='test-new'") === "active|true", "المواقع: «تفعيل الموقع الآن» يفعّل ويسجّل activated_at");
  await go("sites"); await pg.fill("#sq", "test-new"); await sleep(900); await pg.click("tbody tr"); await pg.waitForSelector("#mbox [data-f=sub]"); await pg.fill("#mbox [data-f=sub]", "nakhil"); await pg.click("[data-a=savesite]"); await sleep(1000);
  ok(/المعرّف أو العنوان مستعمل/.test(await pg.textContent("#toast")), "المواقع: تكرار المعرّف الفرعي يُرفض برسالة واضحة"); await pg.click("[data-a=close]").catch(() => {});

  // ── 5) الباقات والاشتراكات ──
  await go("plans"); await shot("07-plans-desktop");
  await pg.click('tr[data-v=pro]'); await pg.waitForSelector("#mbox [data-f=price]"); await pg.fill("#mbox [data-f=price]", "4900"); await pg.fill("#mbox [data-f=max_sites]", "12"); await pg.click("[data-a=saveplan]"); await sleep(900);
  ok(sql("select price||'|'||max_sites from saas_plans where plan='pro'") === "4900|12", "الباقات: تعديل السعر وحدّ المواقع حُفظ في القاعدة (pro: 4900 / 12)");
  await pg.click("[data-a=newplan]"); await pg.fill("#mbox [data-f=plan]", "vip"); await pg.fill("#mbox [data-f=label]", "VIP"); await pg.fill("#mbox [data-f=max_sites]", "50"); await pg.click("[data-a=saveplan]"); await sleep(900);
  ok(sql("select max_sites from saas_plans where plan='vip'") === "50", "الباقات: إنشاء باقة جديدة");
  await pg.click('tr[data-v=vip]'); await pg.click("[data-a=delplan]"); await sleep(900); ok(sql("select count(*) from saas_plans where plan='vip'") === "0", "الباقات: حذف باقة غير مستعملة");
  const b4 = sql("select extract(epoch from sub_ends_at)::bigint from saas_sites where sub='nakhil'");
  await pg.locator('tr:has(td.b:text-is("متجر النخيل"))').locator('[data-a=extend]').click(); await sleep(1000);
  const gap = (+sql("select extract(epoch from sub_ends_at)::bigint from saas_sites where sub='nakhil'") - +b4) / 86400;
  ok(Math.abs(gap - 30) < 0.01, "الاشتراكات: «تمديد 30 يوماً» يضيف 30 يوماً بالضبط لموقع النخيل (" + gap.toFixed(2) + ")");

  // ── 6) المحافظ + API ──
  await go("wallets"); await shot("08-wallets-desktop"); const t0 = sql("select ai_text_left from saas_sites where sub='boutique'");
  await pg.locator('tr:has(td.b:text-is("بوتيك الأمل"))').locator("[data-a=topup]").click(); await pg.fill("#mbox [data-f=t]", "50"); await pg.fill("#mbox [data-f=i]", "5"); await pg.click("[data-a=dotopup]"); await sleep(1000);
  ok(+sql("select ai_text_left from saas_sites where sub='boutique'") === +t0 + 50, "المحافظ: شحن الرصيد عبر saas_ai_topup (" + t0 + " → +50)");
  await go("api"); await shot("09-api-desktop"); const tok0 = sql("select api_token from saas_sites where sub='boutique'");
  await pg.locator('tr:has(td.b:text-is("بوتيك الأمل"))').locator("[data-a=rot]").click(); await sleep(1100);
  ok(sql("select api_token from saas_sites where sub='boutique'") !== tok0, "API: تدوير الرمز غيّر الرمز في القاعدة");
  ok(!(await pg.content()).includes(tok0), "API: الرمز مقنّع افتراضياً في الصفحة");

  // ── 7) الفوترة ──
  await go("billing"); await shot("10-billing-desktop"); ok(await pg.locator("tbody tr").count() >= 3, "الفوترة: تُعرض تذاكر billing والاشتراكات القريبة");
  await pg.locator("[data-a=tkdone]").first().click(); await sleep(900); ok(sql("select count(*) from saas_tickets where kind='billing' and status='resolved'") === "2", "الفوترة: إغلاق تذكرة فوترة في القاعدة");

  // ── 8) الإشعارات ──
  await go("notices"); await shot("11-notices-desktop");
  await pg.locator("tr", { hasText: "فشل" }).locator("[data-a=obretry]").click(); await sleep(900); ok(sql("select count(*) from saas_outbox where status='failed'") === "0", "الإشعارات: «إعادة» تحوّل الفاشل إلى بانتظار الإرسال");
  await pg.click("[data-a=sendnow]"); await sleep(1100); ok(/غير منشورة|تعذّر/.test(await pg.textContent("#toast")), "الإشعارات: «إرسال الآن» تعرض فشلاً صريحاً (saas-notify غير منشورة محلياً) لا نجاحاً وهمياً");
  await pg.locator("tr", { hasText: "أُرسل" }).locator("[data-a=obdel]").click(); await sleep(900); ok(sql("select count(*) from saas_outbox where status='sent'") === "0", "الإشعارات: حذف إشعار");

  // ── 9) الإعدادات + التدقيق ──
  await go("settings"); await shot("12-settings-desktop"); await pg.fill('#f-tenancy [data-f=grace_days]', "21"); await pg.click("[data-a=savetn]"); await sleep(900);
  ok(sql("select value->>'grace_days' from saas_settings where key='tenancy'") === "21", "الإعدادات: حفظ سياسة الخمول (grace_days=21) في القاعدة");
  await pg.fill('[data-json=notify]', "{ not json"); await pg.click('[data-a=savejson][data-v=notify]'); await sleep(500); ok(/غير صالح/.test(await pg.textContent("#toast")), "الإعدادات: JSON غير صالح يُرفض قبل الإرسال");
  sql("insert into saas_site_events (site_id, customer_id, kind, detail, actor) select id, customer_id, 'inactivity_notice', '{\"days\":30}'::jsonb, 'system' from saas_sites where sub='shorouk'");
  await go("audit"); await shot("13-audit-desktop"); ok(await pg.locator("tbody tr").count() >= 1 && /inactivity_notice/.test(await pg.textContent("tbody")), "التدقيق: يعرض أحداث saas_site_events");

  // ── 10) الجلسة ──
  await pg.reload(); await sleep(1500); ok(await pg.isVisible("#v-app"), "الجلسة: إعادة التحميل تبقي المدير داخل اللوحة");
  const stor = await pg.evaluate(() => Object.keys(localStorage)); ok(stor.includes("sabyor_admin_session") && !stor.some(k => /^sb-|alyssum|sabyor_session$/.test(k)), "الجلسة: مفتاح مستقل عن لوحة التاجر (sabyor_admin_session)");
  await pg.click("[data-a=logout]"); await sleep(500); ok(await pg.isVisible("#v-login") && !(await pg.evaluate(() => localStorage.getItem("sabyor_admin_session"))), "الجلسة: تسجيل الخروج يمسح الجلسة");

  // ── 11) هاتف ──
  const mctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "ar", isMobile: true, hasTouch: true }); const mp = await mctx.newPage();
  mp.on("pageerror", e => errs.push("mobile: " + e.message)); await mp.goto(url); await mp.waitForSelector("#lg-slot form");
  const S2 = async n => { await sleep(450); await mp.screenshot({ path: path.join(SHOTS, n + ".png") }); };
  await S2("20-login-mobile"); await mp.fill('input[name=email]', "admin@sabyor.test"); await mp.fill('input[name=password]', creds.password); await mp.click('#lg-slot button[type=submit]'); await mp.waitForSelector("#v-app:not([hidden])"); await sleep(1000);
  await S2("21-overview-mobile"); ok(await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "الهاتف: لا تمرير أفقي في الرئيسية");
  await mp.click("[data-a=menu]"); await S2("22-menu-mobile");
  for (const [h, n] of [["merchants", "23-merchants-mobile"], ["sites", "24-sites-mobile"], ["plans", "25-plans-mobile"]]) { await mp.evaluate(x => { location.hash = x; }, "#/" + h); await sleep(1000); await S2(n); ok(await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "الهاتف: لا تمرير أفقي في " + h); }
  const small = await mp.evaluate(() => { const bad = []; document.querySelectorAll("#view *, #sb *, #lg-slot *").forEach(e => { if (e.childNodes.length && [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.5) bad.push(e.tagName + "." + e.className + "=" + getComputedStyle(e).fontSize); }); return bad; });
  ok(small.length === 0, "الهاتف: لا نص أصغر من 12.5px" + (small.length ? " — " + small.slice(0, 4).join(", ") : ""));
  await br.close();

  ok(errs.length === 0, "لا أخطاء JS/console" + (errs.length ? " — " + errs.slice(0, 3).join(" | ") : ""));
  ok(cspErr.length === 0, "لا مخالفات CSP" + (cspErr.length ? " — " + cspErr.slice(0, 2).join(" | ") : ""));
  console.log(log.join("\n")); console.log(`\nالنتيجة: ${pass} نجح / ${fail} فشل`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(log.join("\n")); console.error("CRASH", e); process.exit(2); });
