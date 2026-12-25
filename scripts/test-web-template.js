/* SABYOR WEB — سيناريو «قالب موقع كامل» على حزمة حقيقية (PHP محلي + Chromium، بلا شبكة ولا أسرار):
   موقع web جديد ← المكتبة تعرض قوالب web فقط ← تثبيت «موقع أعمال وخدمات» (4 صفحات) ← الأصول والصور تُحمَّل ← تعديل المحتوى والطبقات
   والتحريك وتغيير الحجم ← SEO ← نموذج اتصال ورسالة تصل ← 3 مقاسات بلا تمرير أفقي ← حفظ وإعادة فتح ← استرجاع الرئيسية الأصلية ← التجارة لم تُفعَّل.
   التشغيل: NODE_PATH=/opt/node-tools/node_modules node scripts/test-web-template.js [مجلد اللقطات] */
const fs = require("fs"), path = require("path"), os = require("os");
const { chromium } = require("playwright"), S = require("./lib/web-sandbox");
const SHOTS = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "web-tpl-")); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0, total = 0; const ok = (n, c, x) => { total++; if (!c) { fails++; console.log("✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } else console.log("✓", n); };
const tab = (p, t) => p.evaluate(t => Admin.tab(t, [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'" + t + "'"))), t);
(async () => {
  const W = await S.build("web", 9300 + Math.floor(Math.random() * 90), "", "", "tpl");
  const browser = await chromium.launch(); let { p } = await S.login(browser, W.base); await p.waitForTimeout(4500);
  const home0 = fs.readFileSync(path.join(W.dir, "index.html"), "utf8");
  ok("0 الرئيسية الافتراضية لموقع web محايدة: بلا سلة ولا «الدفع عند الاستلام» ولا منتجات ولا سكربتات تجارة", !/الدفع عند الاستلام|cart-btn|bestsellers|assets\/js\/(app|data)\.js|توصيل سريع لـ/.test(home0), { cod: /الدفع عند الاستلام/.test(home0) });
  ok("0 حزمة web بلا صفحات متجر/سلة/حسابي/تتبّع", ["shop.html", "cart.html", "account.html", "suivi"].every(f => !fs.existsSync(path.join(W.dir, f))));

  /* 1) المكتبة */
  await tab(p, "builder"); await p.waitForTimeout(2500);
  const lib = await p.evaluate(async () => { await AdminNav.libOpen(); await new Promise(r => setTimeout(r, 1500)); const m = document.getElementById("tl-lib"); const names = [...m.querySelectorAll(".tl-c")].map(c => (c.querySelector(".ap-h b") || c.querySelector("b") || {}).innerText); const types = [...m.querySelectorAll("select")].map(s => [...s.options].map(o => o.text)); const th = [...m.querySelectorAll("img")].find(i => /web-business/.test(i.src)); return { names, types, thumbOk: th ? th.complete && th.naturalWidth > 0 : null }; });
  ok("1 المكتبة تعرض «موقع أعمال وخدمات» ولا قوالب متاجر ولا نموذج طلب", lib.names.some(n => /موقع أعمال وخدمات/.test(n)) && !lib.names.some(n => /NEXUS|متجر|نموذج الطلب|أليسوم/.test(n)), lib);
  await p.screenshot({ path: path.join(SHOTS, "01-library.png") });
  ok("1 صورة القالب المصغّرة تُحمَّل", lib.thumbOk === true, lib.thumbOk);
  await p.evaluate(() => document.getElementById("tl-lib").style.display = "none");

  /* 2) تثبيت القالب كاملاً */
  await p.evaluate(() => { Admin.askConfirm = async () => true; });
  const t0 = Date.now(), inst = await p.evaluate(() => AdminNav.tplInstallSite("web-business")); const secs = ((Date.now() - t0) / 1000).toFixed(0);
  ok("2 تثبيت الموقع كاملاً ينجح (" + secs + " ث)", inst === true, inst);
  await p.waitForTimeout(1500);
  const idx = await (await S.H(W.base + "/assets/pages/index.json")).json().catch(() => []), slugs = (Array.isArray(idx) ? idx : []).map(x => x.slug);
  ok("2 الصفحات الثلاث سُجّلت في فهرس الصفحات", ["about", "services", "contact"].every(s => slugs.includes(s)), slugs);
  const pages = { "/": /حلول احترافية تساعدك/, "/lp/about/": /نبذة عن نشاطنا/, "/lp/services/": /خدماتنا/, "/lp/contact/": /أرسل لنا رسالة/ }, html = {};
  for (const [u, re] of Object.entries(pages)) { const r = await S.H(W.base + u); html[u] = await r.text(); ok("2 الصفحة " + u + " تُخدَم 200 وبمحتوى القالب", r.status === 200 && re.test(html[u]), { s: r.status, len: html[u].length }); }
  ok("2 لا أثر لنصوص تجارة ولا كود سلة في أي صفحة", Object.values(html).every(h => !/الدفع عند الاستلام|<button class="cart-btn"|assets\/js\/app\.js|توصيل سريع/.test(h)));
  ok("2 الصفحة الرئيسية المنشورة بلا أرقام وهمية (05XX فقط) وبلا أسماء تجارية", !/\b0[567]\d{8}\b/.test(Object.values(html).join(" ")) && /05XX/.test(html["/lp/contact/"]));
  ok("2 مرتبط بالقائمة: روابط التنقل تعمل بين الصفحات (about/services/contact ظاهرة في الرئيسية)", /lp\/about\//.test(html["/"]) && /lp\/services\//.test(html["/"]) && /lp\/contact\//.test(html["/"]), null);
  ok("2 نسخة الرئيسية الأصلية محفوظة للاسترجاع", fs.existsSync(path.join(W.dir, "assets/pages/_conv/home.orig.html")));
  const cfg = fs.readFileSync(path.join(W.dir, "assets/js/config.js"), "utf8"), phpc = fs.readFileSync(path.join(W.dir, "api/config.php"), "utf8");
  ok("2 تثبيت القالب لم يفعّل التجارة (COMMERCE:false في config.js وcommerce=false في config.php)", /COMMERCE:\s*false/.test(cfg) && /'commerce'\s*=>\s*false/.test(phpc));
  const ord = await S.H(W.base + "/api/index.php?r=orders", { headers: { "X-Requested-With": "XMLHttpRequest" } }); ok("2 مسار الطلبات ما زال محجوباً (403)", ord.status === 403, ord.status);

  /* 3) الأصول والعرض على ثلاث مقاسات */
  for (const [nm, w, h] of [["desktop", 1366, 850], ["tablet", 820, 1100], ["phone", 390, 800]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }), pg = await ctx.newPage(), errs = [], reqs = []; pg.on("pageerror", e => errs.push(e.message)); pg.on("request", r => reqs.push(r.url()));
    for (const u of Object.keys(pages)) {
      await pg.goto(W.base + u, { waitUntil: "load" }); await pg.waitForTimeout(2200); await pg.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); });
      const r = await pg.evaluate(() => ({ ov: document.documentElement.scrollWidth - innerWidth, imgs: [...document.images].map(i => [i.currentSrc || i.src, i.complete && i.naturalWidth > 0]), h: document.documentElement.scrollHeight, fonts: document.fonts.status }));
      ok("3 " + nm + " " + u + ": بلا تمرير أفقي ولا صور مكسورة ولا طول فارغ", r.ov <= 1 && r.imgs.every(x => x[1]) && r.h > 500, { ov: r.ov, bad: r.imgs.filter(x => !x[1]).map(x => x[0]), h: r.h });
      if (u === "/" || u === "/lp/contact/") await pg.screenshot({ path: path.join(SHOTS, "03-" + nm + (u === "/" ? "-home" : "-contact") + ".png"), fullPage: true });
    }
    ok("3 " + nm + ": بلا أخطاء JS وبلا طلب لسكربتات/مسارات تجارة", errs.length === 0 && !reqs.some(u => /assets\/js\/(app|wilayas)\.js|r=(orders|track|ship_)/.test(u)), { errs: errs.slice(0, 2), commerce: reqs.filter(u => /assets\/js\/(app|wilayas)\.js|r=(orders|track|ship_)/.test(u)) });
    await ctx.close();
  }

  /* 4) تحرير المحتوى بالمحرر الحر: نص/لون/صورة/ترتيب + عنصر حر (طبقة/حجم/حركة) ثم حفظ وإعادة فتح */
  await tab(p, "builder"); await p.waitForTimeout(1500);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64").toString("base64");
  const up = await S.fileApi(p, "", "PUT", { path: "assets/img/web-tpl/own.png", content: png, message: "t" }); ok("4 رفع صورة جديدة للموقع (Media)", up.status === 200 || up.status === 201, up);
  await p.evaluate(() => PBConvert.edit("home")); await p.waitForSelector("#pbx-pubb", { timeout: 30000 }); await p.waitForTimeout(2500);
  const ed = await p.evaluate(({ img }) => {
    const P = PBApp.E.page, ws = []; P.sections.forEach((s, si) => (s.cols || []).forEach(c => c.widgets.forEach(w => ws.push({ si, w }))));
    const h2 = ws.find(x => x.w.type === "heading" && /خدماتنا/.test(x.w.set.text)); h2.w.set.text = "خدماتنا المحدَّثة EDIT1"; h2.w.set.color = "#c0392b";
    const im = ws.find(x => x.w.type === "image"); im.w.set.src = img; im.w.set.alt = "صورة EDIT2";
    const btn = ws.find(x => x.w.type === "button"); btn.w.set.text = "ابدأ الآن EDIT3";
    /* ترتيب: انقل قسم «خطوات العمل» قبل «لماذا نحن» */
    const a = P.sections.findIndex(s => JSON.stringify(s).includes("لماذا نحن")), b = P.sections.findIndex(s => JSON.stringify(s).includes("خطوات العمل")); const mv = P.sections.splice(b, 1)[0]; P.sections.splice(a, 0, mv);
    /* قماش حر: عنصران بطبقتين وحجم وحركة */
    PBApp.addBlank(); const sec = P.sections[P.sections.length - 1]; sec.free = sec.free || [];
    const t = PB.mkW("heading", { text: "عنصر حر EDIT4", fx: { d: 40 }, fy: { d: 30 }, fwd: { d: 320 }, fh: { d: 60 }, zi: 2, anim: "fade" }), b2 = PB.mkW("shape", { fx: { d: 20 }, fy: { d: 20 }, fwd: { d: 480 }, fh: { d: 120 }, zi: 1 });
    sec.free.push(b2, t); PBApp.render && PBApp.render();
    return { order: P.sections.map(s => (/خطوات العمل/.test(JSON.stringify(s)) ? "steps" : /لماذا نحن/.test(JSON.stringify(s)) ? "why" : "-")).filter(x => x !== "-"), free: sec.free.length };
  }, { img: "assets/img/web-tpl/own.png" });
  ok("4 تعديل نص/لون/صورة/زر وترتيب الأقسام وإضافة عنصرين حرّين بطبقتين", ed.order[0] === "steps" && ed.free === 2, ed);
  await p.evaluate(() => { Admin.askConfirm = async () => true; PBApp.E.dirty = true; return PBApp.publish("direct"); }); await p.waitForTimeout(2500);
  const h1 = fs.readFileSync(path.join(W.dir, "index.html"), "utf8");
  ok("4 النسخة المنشورة تطابق التعديلات (نص/لون/زر/صورة/ترتيب/عنصر حر وحركته وطبقته)", /EDIT1/.test(h1) && /#c0392b/i.test(h1) && /EDIT3/.test(h1) && /web-tpl\/own\.png/.test(h1) && /EDIT4/.test(h1) && h1.indexOf("خطوات العمل") < h1.indexOf("لماذا نحن") && /z-index:\s*2/.test(h1) && /fade|pb-anim|data-anim/i.test(h1), { e1: /EDIT1/.test(h1), col: /#c0392b/i.test(h1), e3: /EDIT3/.test(h1), img: /own\.png/.test(h1), e4: /EDIT4/.test(h1), ord: h1.indexOf("خطوات العمل") < h1.indexOf("لماذا نحن"), z: /z-index:\s*2/.test(h1), an: /fade|pb-anim|data-anim/i.test(h1) });
  /* إعادة فتح: التعديل مستمر في المحرر وفي الموقع */
  /* جلسة جديدة تماماً (كأن التاجر أغلق اللوحة وفتحها من جديد) */
  const L2 = await S.login(browser, W.base); p = L2.p; await p.waitForTimeout(4500); await tab(p, "builder"); await p.waitForTimeout(2500);
  await p.evaluate(() => PBConvert.edit("home")); await p.waitForSelector("#pbx-pubb", { timeout: 30000 }); await p.waitForTimeout(2500);
  const re = await p.evaluate(() => { const j = JSON.stringify(PBApp.E.page.sections); return { e1: /EDIT1/.test(j), e4: /EDIT4/.test(j), e3: /EDIT3/.test(j) }; });
  ok("4 بعد إعادة تحميل اللوحة وفتح الرئيسية: التعديلات محفوظة", re.e1 && re.e3 && re.e4, re);
  const live = await (await S.H(W.base + "/?cb=" + Date.now())).text(); ok("4 الموقع الحي بعد إعادة التحميل يعرض التعديلات", /EDIT1/.test(live) && /EDIT4/.test(live));

  /* php -S لا يستطيع حجب ملف القاعدة (الحماية الحقيقية Nginx/Apache)، والتنبيه سجّل «exposed» فعلاً عند الدخول وبوابة الرسائل أُغلقت كما صُمّمت: نحاكي هنا تطبيق حماية الخادم بتقرير «protected» ثم نختبر النموذج */
  const gs = (await S.api(p, "security_status", "GET")).j; ok("5 قبل المحاكاة: بوابة الرسائل مغلقة فعلاً لأن القاعدة قابلة للتنزيل (السلوك المصمَّم)", gs.state === "exposed" && gs.blocking === true, gs);
  await S.api(p, "security_report", "POST", { state: "protected" });
  /* 5) SEO لصفحة + نموذج الاتصال ورسالة تصل */
  await p.evaluate(() => PBAdmin.edit("about")); await p.waitForSelector("#pbx-pubb", { timeout: 30000 }); await p.waitForTimeout(1800);
  await p.evaluate(() => { const P = PBApp.E.page; P.seoTitle = "من نحن SEOT1"; P.desc = "وصف الصفحة SEOD1"; PBApp.E.dirty = true; });
  await p.evaluate(() => PBApp.publish()); await p.waitForTimeout(3500);
  const ab = await (await S.H(W.base + "/lp/about/?cb=" + Date.now())).text();
  ok("5 SEO الصفحة: العنوان والوصف في الصفحة المنشورة", /SEOT1/.test(ab) && /SEOD1/.test(ab), { t: (/<title>([^<]*)/.exec(ab) || [])[1] });
  const cp = await (await browser.newContext({ viewport: { width: 1100, height: 900 } })).newPage(); await cp.goto(W.base + "/lp/contact/"); await cp.waitForTimeout(2500); await cp.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); });      // حارس «الوصول الآلي» (يُرفَع كما في e2e)
  const fields = await cp.$$eval(".pb-cf [data-f]", els => els.map(e => ({ n: e.name, t: e.type, req: e.hasAttribute("data-req") })));
  for (const f of fields) { const sel = `.pb-cf [name=${f.n}]`; if (f.t === "checkbox") await cp.check(sel); else if (f.t === "tel") await cp.fill(sel, "0555123456"); else if (f.t === "email") await cp.fill(sel, "visitor@example.com"); else if (f.t === "select-one") await cp.selectOption(sel, { index: 1 }).catch(() => { }); else await cp.fill(sel, "رسالة اختبار TPLMSG"); }
  await cp.click(".pb-cf button[type=submit]"); await cp.waitForFunction(() => /تم إرسال/.test((document.querySelector(".pb-cf-msg") || {}).textContent || ""), null, { timeout: 15000 }).catch(() => { });
  const okm = await cp.evaluate(() => (document.querySelector(".pb-cf-msg") || {}).textContent || ""); ok("5 نموذج الاتصال في القالب يرسل ويعرض رسالة النجاح", /تم إرسال/.test(okm), okm);
  const msgs = (await S.api(p, "form_messages", "GET")).j; ok("5 الرسالة وصلت إلى «رسائل الموقع» وتُقرأ من اللوحة", (msgs.messages || []).some(m => m.fields.some(x => /TPLMSG/.test(x.v))), (msgs.messages || []).length);
  await tab(p, "messages"); await p.waitForTimeout(2000);
  const inbox = await p.evaluate(() => (document.getElementById("admin-messages-app") || {}).innerText || ""); ok("5 صندوق الرسائل في اللوحة يعرض الرسالة", /TPLMSG/.test(inbox));
  await p.screenshot({ path: path.join(SHOTS, "05-messages.png") });

  /* 6) استرجاع الرئيسية الأصلية (نسخة احتياطية) */
  await p.evaluate(() => PBConvert.edit("home")); await p.waitForSelector("#pbx-pubb", { timeout: 30000 }); await p.waitForTimeout(1500);
  await p.evaluate(() => { window.confirm = () => true; return PBConvert.restore("home", ""); }); await p.waitForTimeout(2500);
  const rs = await (await S.H(W.base + "/?cb=" + Date.now())).text(); ok("6 استرجاع الرئيسية الأصلية يعيد الصفحة الافتراضية المحايدة", /اكتب هنا عنوان موقعك الرئيسي/.test(rs) && !/EDIT1/.test(rs));
  ok("6 بقيت صفحات القالب الأخرى بعد استرجاع الرئيسية", (await S.H(W.base + "/lp/services/")).status === 200);
  /* 6ب) «Sabyor Studio» غير مفعّلة افتراضياً في web وتُضاف بالاختيار؛ المتاجر لا تتأثر */
  const studioVis = q => q.evaluate(() => { const b = [...document.querySelectorAll(".side-nav .nav-btn")].find(x => (x.getAttribute("onclick") || "").includes("'studio'")); return !!b && b.offsetParent !== null; });
  { const X = await S.build("web", 9380 + Math.floor(Math.random() * 20), "", "", "stw"), { p: q } = await S.login(browser, X.base); await q.waitForTimeout(6000);
    ok("8 web: Sabyor Studio غير ظاهرة في القائمة افتراضياً", !(await studioVis(q)));
    await q.evaluate(() => Admin.tab("studio", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'studio'")))); await q.waitForTimeout(800);
    ok("8 web: فتح قسم Studio برمجياً محجوب (لا ينتقل إليه)", await q.evaluate(() => { const on = document.querySelector(".nav-btn.on"); return !(on && (on.getAttribute("onclick") || "").includes("'studio'")); }));
    const cat0 = await q.evaluate(async () => { const a = AdminAddons.all(); return { studio: a.filter(x => x.id === "studio").map(x => ({ n: x.n, act: AdminNav.usable("studio") })), sd: a.filter(x => /^sd:/.test(x.id)).length }; });
    ok("8 web: «Sabyor Studio» تظهر في الإضافات كغير مثبَّتة وأدواتها مخفية حتى تُثبَّت", cat0.studio.length === 1 && cat0.studio[0].act === false && cat0.sd === 0, cat0);
    await q.evaluate(() => AdminNav.setInstalled("studio", true)); await q.waitForTimeout(1500);
    ok("8 web: بعد التثبيت تظهر Sabyor Studio في القائمة وتُفتح", await studioVis(q));
    const aj = JSON.parse(fs.readFileSync(path.join(X.dir, "assets/data/apps.json"), "utf8")); ok("8 web: التثبيت محفوظ في الموقع نفسه (apps.json) لا في المتصفح فقط", !aj.rm.includes("studio") && !aj.off.includes("studio"), aj);
    await q.evaluate(() => Admin.tab("studio", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'studio'")))); await q.waitForTimeout(1500);
    ok("8 web: قسم Studio يُفتح بعد التثبيت", await q.evaluate(() => { const on = document.querySelector(".nav-btn.on"); return !!(on && (on.getAttribute("onclick") || "").includes("'studio'")); }));
    await q.screenshot({ path: path.join(SHOTS, "08-studio-installed.png") });
    await q.evaluate(() => AdminNav.setInstalled("studio", false)); await q.waitForTimeout(1500);
    ok("8 web: إلغاء التثبيت يخفيها من جديد", !(await studioVis(q)));
    const Y = await S.build("physical", 9400 + Math.floor(Math.random() * 20), "", "", "stp"), { p: r } = await S.login(browser, Y.base); await r.waitForTimeout(6000);
    ok("8 المتجر التجاري: زر Sabyor Studio غير محجوب كما كان (ضمن مجموعة الإضافات) ولا بطاقة «إضافة» جديدة لها", await r.evaluate(() => { const b = [...document.querySelectorAll(".side-nav .nav-btn")].find(x => (x.getAttribute("onclick") || "").includes("'studio'")); return !!b && b.classList.contains("ed-keep") && !b.classList.contains("ed-x") && !AdminAddons.all().some(x => x.id === "studio"); }));
  }

  /* 6ج) تنظيم قائمة web: «المحتوى» (الصفحات) + «النماذج والرسائل» + إخفاء «المتجر»؛ والمتاجر التجارية بقوائمها الأربع كما هي */
  const menu = q => q.evaluate(() => { const vis = e => !!e && e.offsetParent !== null || (!!e && getComputedStyle(e).display !== "none" && e.getClientRects().length > 0); const g = s => [...document.querySelectorAll(s)].filter(vis).map(e => e.textContent.trim().replace(/\s+/g, " ")); const btn = t => [...document.querySelectorAll(".side-nav .nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'" + t + "'")); return { ng: g("#nav-groups .ng b"), gh: g(".side-nav .nav-gh b"), pagesGrp: btn("builder") && btn("builder").dataset.grp, msgGrp: btn("messages") && btn("messages").dataset.grp, msgLbl: btn("messages") && btn("messages").querySelector(".nav-txt b").textContent.trim(), msgShown: vis(btn("messages")), classes: document.documentElement.className }; });
  { const X = await S.build("web", 9420 + Math.floor(Math.random() * 20), "", "", "mnw"), { p: q } = await S.login(browser, X.base); await q.waitForTimeout(6000);
    const m = await menu(q);
    ok("9 web: مجموعة «المتجر» مخفية بالكامل (التبويب القديم والرأس)", ![...m.ng, ...m.gh].some(x => x === "المتجر"), m);
    ok("9 web: «الصفحات» تحت مجموعة «المحتوى» ولا أثر لاسم «المنتجات»", m.pagesGrp === "products" && [...m.ng, ...m.gh].includes("المحتوى") && ![...m.ng, ...m.gh].includes("المنتجات"), m);
    ok("9 web: «الرسائل» صارت «النماذج والرسائل» ضمن المحتوى", m.msgLbl === "النماذج والرسائل" && m.msgGrp === "products", m);
    await q.evaluate(() => { const b = [...document.querySelectorAll(".side-nav .nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'messages'")); Admin.tab("messages", b); }); await q.waitForTimeout(1500);
    ok("9 web: قسم «النماذج والرسائل» يفتح ويعمل (العنوان + البحث + التصفية)", await q.evaluate(() => { const t = document.getElementById("admin-messages-app"); return !!t && /النماذج والرسائل/.test(t.textContent) && !!t.querySelector("#msg-q"); }));
    await q.evaluate(() => { const b = [...document.querySelectorAll(".side-nav .nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'builder'")); Admin.tab("builder", b); }); await q.waitForTimeout(1200);
    ok("9 web: قسم «الصفحات» ما زال يفتح", await q.evaluate(() => { const on = document.querySelector(".nav-btn.on"); return !!on && (on.getAttribute("onclick") || "").includes("'builder'"); }));
    await q.screenshot({ path: path.join(SHOTS, "09-web-menu.png") });
    await q.evaluate(async () => { await AdminI18n.set("fr", true); }); await q.waitForTimeout(1500);
    ok("9 web: الفرنسية: «Contenu» و«Formulaires et messages»", await q.evaluate(() => { const t = document.querySelector(".side-nav").innerText; return /Contenu/.test(t) && /Formulaires et messages/.test(t); }));
  }
  { const Y = await S.build("physical", 9440 + Math.floor(Math.random() * 20), "", "", "mnp"), { p: r } = await S.login(browser, Y.base); await r.waitForTimeout(6000);
    const m = await menu(r);
    ok("9 المتجر (برو): المجموعات كما كانت «المنتجات» و«المتجر» ظاهرتان، والرسائل باسمها", [...m.ng, ...m.gh].includes("المنتجات") && [...m.ng, ...m.gh].includes("المتجر") && m.msgLbl === "الرسائل" && !m.classes.includes("web-ed"), m);
    for (const ed of ["basic", "digital", "design", "pro"]) {
      await r.evaluate(e => { if (!window.__d0) { window.__d0 = AdminStores.data; } window.__ed = e; AdminStores.data = () => Object.assign({}, window.__d0(), { edition: window.__ed }); AdminEdition.apply(); }, ed); await r.waitForTimeout(800);      /* كـtest-edition.js: نُبدّل النسخة بالقيمة لا بالحفظ */
      const o = await r.evaluate(() => ({ shop: [...document.querySelectorAll("#nav-groups .ng")].some(e => e.dataset.g === "shop" && getComputedStyle(e).display !== "none"), msg: [...document.querySelectorAll(".side-nav .nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'messages'")).querySelector(".nav-txt b").textContent.trim(), web: document.documentElement.classList.contains("web-ed"), ed: AdminEdition.edition() }));
      ok("9 النسخة «" + ed + "» على موقع تجاري: لا web-ed، اسم «الرسائل» كما هو" + (ed === "design" ? "" : "، ومجموعة المتجر ظاهرة"), o.ed === ed && !o.web && o.msg === "الرسائل" && (ed === "design" || o.shop), o);
    }
  }

  /* 7) تنبيه حماية القاعدة في اللوحة: web + إصدار تجاري (physical) بلا تغيير في بنيتهما أو صلاحياتهما */
  const dgCase = async (kind, port, tag) => {
    const X = await S.build(kind, port, "", "", tag), { p: q } = await S.login(browser, X.base); await q.waitForTimeout(5000);
    const b1 = await q.evaluate(() => { const e = document.getElementById("dg-banner"); return e ? { t: e.textContent, vis: e.getBoundingClientRect().height > 40 } : null; });
    ok("7 " + kind + ": php -S يكشف ملف القاعدة فيظهر تنبيه الحماية بالخطر والإجراء وتعليمات Nginx", !!b1 && b1.vis && /قابلة للتنزيل/.test(b1.t) && /الخطر/.test(b1.t) && /nginx\/apply-nginx-protection\.sh/.test(b1.t) && /إعادة فحص الحماية/.test(b1.t), b1);
    await q.screenshot({ path: path.join(SHOTS, "07-guard-" + kind + ".png") });
    const nm = await q.evaluate(() => [...document.querySelectorAll(".nav-btn")].map(b => (b.getAttribute("onclick") || "").replace(/\s+/g, "")).filter(Boolean).length);
    ok("7 " + kind + ": التنبيه لا يخفي القائمة ولا يعطّل اللوحة (أزرار التنقل موجودة)", nm > 5, nm);
    await q.route("**/_data/store.db*", r => r.fulfill({ status: 404, body: "no" }));
    await q.evaluate(() => AdminDataGuard.check(false)); await q.waitForTimeout(1500);
    ok("7 " + kind + ": عند رفض الوصول فعلاً (404) يختفي التنبيه", await q.evaluate(() => !document.getElementById("dg-banner")));
    return X;
  };
  await dgCase("web", 9250 + Math.floor(Math.random() * 40), "dgw"); await dgCase("physical", 9290 + Math.floor(Math.random() * 40), "dgp");
  ok("7 لا أخطاء JS في اللوحة طوال السيناريو", p.errs.length === 0, p.errs.slice(0, 3));
  console.log(`\n${total - fails}/${total} ناجح، ${fails} فشل — لقطات: ${SHOTS}`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
