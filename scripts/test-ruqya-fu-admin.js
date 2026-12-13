/* اختبار خانة «المتابعة» في صفحة مواعيد الرقية بلوحة التحكم (assets/js/admin-ruqya.js): صفحة هيكل صغيرة تحمّل الملف الحقيقي
   وتحاكي واجهة REST. لا اتصال بأي خدمة. التشغيل (من جذر المستودع): NODE_PATH=/opt/node-tools/node_modules node scripts/test-ruqya-fu-admin.js */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."); let PASS = 0, FAIL = 0;
const ok = (c, n, i) => { if(c){ PASS++; console.log("  ✓ " + n); } else { FAIL++; console.log("  ✗ " + n + (i !== undefined ? "   ← " + i : "")); } };
const CASES = [
  { id: 1, order_id: "o1", token: "a".repeat(64), name: "مريض أ", phone: "0551110001", pack: "pack4", order_at: "2026-12-10T10:00:00Z", active: true, days: 2, last_day: "2026-12-11", submitted: 1, points: 85, unanswered: 2 },
  { id: 2, order_id: "o2", token: "b".repeat(64), name: "مريضة <b>ب</b>", phone: "0551110002", pack: "pack13", order_at: "2026-12-09T10:00:00Z", active: false, days: 0, last_day: null, submitted: 0, points: 0, unanswered: 0 }
];
const calls = [], TXS = { page_title: "عنوان قديم" };
const DB = {
  ruqya_fu_stages: [{ key: "fajr", pos: 1, grp: "قبل الفجر", title: "صلاة الفجر", body: "في وقتها" }, { key: "adhkar_am", pos: 2, grp: "بعد الفجر", title: "أذكار الصباح", body: "" }, { key: "honey_am", pos: 3, grp: "بعد الفجر", title: "ملعقة عسل", body: "ملعقة متوسطة" }],
  ruqya_fu_extras: [{ key: "fast", pos: 1, title: "الصوم", body: "الاثنين والخميس" }, { key: "alms", pos: 2, title: "الصدقة", body: "" }],
  ruqya_fu_guides: [{ key: "p1", pos: 1, kind: "pack", title: "زيت الشعر", body: "اغسلي شعرك" }, { key: "p2", pos: 2, kind: "pack", title: "المسك", body: "قبل النوم" }, { key: "f1", pos: 3, kind: "forbid", title: "الموسيقى", body: "" }, { key: "c1", pos: 4, kind: "closing", title: "شفى الله كل مريض", body: "" }]
};
const bodies = [];
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"), p = u.pathname; let raw = ""; req.on("data", (d) => raw += d);
  req.on("end", () => handle(req, res, u, p, raw));
});
function handle(req, res, u, p, raw) {
  if(p === "/t"){ res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(`<!doctype html><meta charset=utf-8><body dir=rtl><div id="tab-ruqya"><div id="ruqya-content"></div></div><div id="tab-rqfu"><div id="rqfu-content"></div></div>
<script>var API={sb:{token:async()=>"tok",url:p=>location.origin+p,headers:t=>({Authorization:"Bearer "+t,"Content-Type":"application/json"})}};</script><script src="/assets/js/admin-ruqya.js"></script>`); }
  if(p === "/rest/v1/rpc/ruqya_fu_texts"){ calls.push("ruqya_fu_texts"); res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(TXS)); }
  if(p === "/rest/v1/ruqya_fu_texts" && (req.method === "POST" || req.method === "DELETE")){ if(req.method === "POST") JSON.parse(raw || "[]").forEach((x) => { TXS[x.key] = x.value; }); else { const m = /key=in\.\((.*)\)/.exec(decodeURIComponent(u.search)); (m ? m[1].split(",") : []).forEach((k) => { delete TXS[k]; }); } calls.push("TX:" + req.method + ":" + decodeURIComponent(u.search) + ":" + raw.slice(0, 200)); res.writeHead(204); return res.end(); }
  const dbm = /^\/rest\/v1\/(ruqya_fu_(?:stages|extras|guides))$/.exec(p);
  if(dbm){ const rows = DB[dbm[1]];
    if(req.method === "GET"){ res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(rows.slice().sort((a, b) => a.pos - b.pos))); }
    if(req.method === "PATCH"){ const k = decodeURIComponent((/key=eq\.(.*)$/.exec(u.search) || [])[1] || ""), b = JSON.parse(raw || "{}"), r = rows.find((x) => x.key === k);
      if(r && b.pos !== undefined && rows.some((x) => x !== r && x.pos === b.pos)){ calls.push("DB:CONFLICT:" + dbm[1] + ":" + k); res.writeHead(409, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ message: "duplicate pos" })); }
      if(r) Object.assign(r, b); calls.push("DB:PATCH:" + dbm[1] + ":" + k + ":" + JSON.stringify(b)); res.writeHead(200, { "Content-Type": "application/json" }); return res.end("[]"); } }
  if(p.startsWith("/rest/v1/rpc/")){ const fn = p.slice(13); calls.push(fn); let out = fn === "ruqya_fu_admin_cases" ? CASES : { created: 0, toggled: 0 };
    if(fn === "ruqya_fu_create_case"){ const b = JSON.parse(raw || "{}"); bodies.push(b); const c = { id: 3, order_id: "manual-x", token: "c".repeat(64), name: b.p_name, phone: b.p_phone, pack: b.p_pack, order_at: null, active: true, manual: true, days: 0, last_day: null, submitted: 0, points: 0, unanswered: 0 }; CASES.unshift(c); out = { id: 3, token: c.token, name: c.name, pack: c.pack, manual: true }; }
    res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(out)); }
  if(p.startsWith("/rest/v1/ruqya_fu_cases") && req.method === "PATCH"){ const b = JSON.parse(raw || "{}"); calls.push("PATCH:" + u.search + ":" + JSON.stringify(b)); CASES.forEach((c) => { if("?id=eq." + c.id === u.search) c.active = b.active; }); res.writeHead(200, { "Content-Type": "application/json" }); return res.end("[]"); }
  if(p.startsWith("/rest/v1/")){ res.writeHead(200, { "Content-Type": "application/json" }); return res.end("[]"); }
  const f = path.join(ROOT, decodeURIComponent(p)); if(!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": p.endsWith(".js") ? "application/javascript" : "text/plain" }); fs.createReadStream(f).pipe(res);
}
(async () => {
  await new Promise((r) => srv.listen(8767, "127.0.0.1", r));
  const br = await chromium.launch(), errs = [];
  const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] }), pg = await ctx.newPage();
  pg.on("pageerror", (e) => errs.push(e.message)); pg.on("console", (m) => { if(m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await pg.goto("http://127.0.0.1:8767/t"); await pg.evaluate(() => AdminRuqya.render()); await pg.waitForSelector('[data-rq="f"][data-k="up"]');
  ok((await pg.locator('[data-rq="f"][data-k="fu"]').count()) === 0, "«المتابعة» لم تعد مرشّحاً داخل المواعيد (صارت صفحة مستقلة)");
  ok(!calls.includes("ruqya_fu_sync"), "لا مزامنة قبل فتح الخانة");
  await pg.evaluate(() => AdminRuqya.renderFu()); await pg.waitForSelector("#rqfu-content .rq-card");
  ok(calls.includes("ruqya_fu_sync") && calls.includes("ruqya_fu_admin_cases") && calls.indexOf("ruqya_fu_sync") < calls.indexOf("ruqya_fu_admin_cases"), "فتح الخانة يزامن الطلبات ثم يجلب الحالات", calls.join(","));
  ok((await pg.locator(".rq-card").count()) === 2, "صفحة متابعة لكل حالة", await pg.locator(".rq-card").count());
  await pg.setViewportSize({ width: 1200, height: 900 });
  const cols = await pg.evaluate(() => getComputedStyle(document.getElementById("rqfu-g")).gridTemplateColumns.split(" ").length), pos = await pg.evaluate(() => { const a = document.getElementById("rqfu-main").getBoundingClientRect(), b = document.getElementById("rqfu-side").getBoundingClientRect(); return { sameRow: Math.abs(a.top - b.top) < 40, sideRight: b.left < a.left }; });
  ok(cols === 2 && pos.sameRow, "الشاشة عمودان على الحاسوب: صفحات المرضى | الإعدادات", { cols, pos });
  await pg.setViewportSize({ width: 390, height: 800 });
  ok(await pg.evaluate(() => getComputedStyle(document.getElementById("rqfu-g")).gridTemplateColumns.split(" ").length) === 1, "عمود واحد على الهاتف");
  const t0 = await pg.locator(".rq-card").first().innerText();
  ok(/مريض أ/.test(t0) && /باقة الأدوية الأربعة/.test(t0) && /85/.test(t0) && /بانتظار المصادقة/.test(t0) && /ملاحظات بلا جواب/.test(t0), "بطاقة الحالة: الاسم والباقة والنقاط والمصادقة والملاحظات", t0.replace(/\s+/g, " "));
  const t1 = await pg.locator(".rq-card").nth(1).innerText(); ok(/الباقة الكاملة/.test(t1) && /الطلب ملغى/.test(t1), "الباقة الكاملة + وسم الطلب الملغى");
  ok((await pg.locator(".rq-card b b").count()) === 0, "اسم يحوي وسوماً يُهرَّب ولا يُنفَّذ");
  const href = await pg.locator(".rq-card").first().locator('a:has-text("فتح الصفحة")').getAttribute("href");
  ok(href === "http://127.0.0.1:8767/ruqya-followup/?c=" + "a".repeat(64), "رابط فتح الصفحة برمز الحالة", href);
  ok(await pg.locator(".rq-card").first().locator('a:has-text("فتح الصفحة")').getAttribute("target") === "_blank", "تفتح كل صفحة وحدها في تبويب مستقل");
  ok((await pg.locator('.rq-card a[href*="wa.me"]').count()) === 0 && !/واتساب/.test(await pg.locator(".rq-card").first().innerText()), "لا زر واتساب: الرابط يُنسخ فقط ويُرسل بالطريقة التي يختارها المالك");
  await pg.locator('[data-rq="fucopy"]').first().click(); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => navigator.clipboard.readText()) === "http://127.0.0.1:8767/ruqya-followup/?c=" + "a".repeat(64), "نسخ الرابط إلى الحافظة");
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي على الهاتف 390px");
  /* إنشاء صفحة متابعة يدوياً */
  ok((await pg.locator('[data-rq="funew"]').innerText()).trim() === "＋ صفحة متابعة جديدة" && (await pg.locator("#fu-name").count()) === 0, "زر «＋ صفحة متابعة جديدة» والنموذج مخفي");
  await pg.click('[data-rq="funew"]'); await pg.waitForSelector("#fu-name");
  ok((await pg.locator("#fu-pack option").count()) === 2 && (await pg.locator("#fu-pack").inputValue()) === "pack13", "النموذج: الاسم والهاتف والباقة (الكاملة افتراضياً)");
  await pg.click('[data-rq="fusave"]'); ok(/اكتب اسم المريض/.test(await pg.locator("#rqfu-content").innerText()) && !calls.includes("ruqya_fu_create_case"), "حفظ بلا اسم مرفوض قبل الإرسال");
  await pg.click('[data-rq="funew"]').catch(() => {}); await pg.fill("#fu-name", "  مريضة جديدة  "); await pg.fill("#fu-phone", "0552223344"); await pg.selectOption("#fu-pack", "pack4"); await pg.click('[data-rq="fusave"]');
  await pg.waitForFunction(() => document.querySelectorAll(".rq-card").length === 3);
  ok(bodies.length === 1 && bodies[0].p_name === "مريضة جديدة" && bodies[0].p_phone === "0552223344" && bodies[0].p_pack === "pack4", "«حفظ ونشر» يرسل الاسم المنظَّف والهاتف والباقة", JSON.stringify(bodies));
  const tn = await pg.locator(".rq-card").first().innerText();
  ok(/مريضة جديدة/.test(tn) && /باقة الأدوية الأربعة/.test(tn) && /يدوية/.test(tn) && /تم إنشاء الصفحة ونشرها/.test(tn), "الصفحة الجديدة تظهر أولاً، موسومة «يدوية» مع رسالة النشر", tn.replace(/\s+/g, " "));
  ok(await pg.locator(".rq-card").first().locator('a:has-text("فتح الصفحة")').getAttribute("href") === "http://127.0.0.1:8767/ruqya-followup/?c=" + "c".repeat(64), "رابط الصفحة الجديدة برمزها، قابل للعرض فوراً");
  ok((await pg.locator("#fu-name").count()) === 0, "النموذج يُغلق بعد الحفظ");
  ok((await pg.locator('.rq-card').nth(1).locator('[data-rq="fuoff"]').count()) === 0, "زر الإيقاف للحالات اليدوية فقط");
  await pg.locator(".rq-card").first().locator('[data-rq="fuoff"]').click(); await pg.waitForFunction(() => /موقوفة/.test(document.querySelector(".rq-card").innerText));
  ok(calls.some((c) => c === 'PATCH:?id=eq.3:{"active":false}'), "إيقاف الرابط يحدّث active=false", calls.filter((c) => /PATCH/.test(c)).join(","));
  await pg.locator(".rq-card").first().locator('[data-rq="fuoff"]').click(); await pg.waitForFunction(() => !/موقوفة/.test(document.querySelector(".rq-card").innerText)); ok(true, "تفعيل الرابط من جديد");
  await pg.click('[data-rq="funew"]'); await pg.click('[data-rq="fucancel"]'); ok((await pg.locator("#fu-name").count()) === 0, "إلغاء النموذج");
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي على الهاتف مع النموذج");
  // إعدادات صفحات المتابعة (تسري على كل المرضى)
  // الهاتف: الإعدادات أعلى القائمة (لا في آخرها)، مطويّة، وتُفتح بنقرة؛ وزرّا الفتح/النسخ صغيران
  const ph = await pg.evaluate(() => { const sm = document.querySelector("#fu-set summary").getBoundingClientRect(), c0 = document.querySelector("#rqfu-main .rq-card").getBoundingClientRect(), b = document.querySelector('.rq-card [data-rq="fucopy"]').getBoundingClientRect(), a = document.querySelector('.rq-card a.btn').getBoundingClientRect(); return { sumTop: sm.top, cardTop: c0.top, open: document.getElementById("fu-set").open, bh: Math.round(b.height), bw: Math.round(b.width), ah: Math.round(a.height), aw: Math.round(a.width) }; });
  ok(ph.sumTop < ph.cardTop, "الهاتف: «محرّر صفحة المريض» يعلو بطاقات المرضى", ph);
  ok(ph.open === false, "الهاتف: الإعدادات مطويّة افتراضياً", ph);
  ok(ph.bh <= 42 && ph.ah <= 42 && ph.bw < 170 && ph.aw < 170, "زرّا «فتح الصفحة» و«نسخ الرابط» صغيران", JSON.stringify(ph));
  await pg.click("#fu-set summary"); ok(await pg.evaluate(() => document.getElementById("fu-set").open), "الهاتف: النقر على العنوان يفتح الإعدادات");
  ok((await pg.locator("#fu-set").count()) === 1 && /محرّر صفحة المريض/.test(await pg.locator("#fu-set summary").innerText()), "بطاقة «محرّر صفحة المريض» قبل قائمة المرضى");
  ok((await pg.locator("#rqfu-side #fu-set").count()) === 1 && (await pg.locator("#rqfu-main .rq-card").count()) >= 2, "الإعدادات في العمود الجانبي وبطاقات المرضى في العمود الرئيسي");
  const nTx = await pg.evaluate(() => document.querySelectorAll("[data-futx]").length); ok(nTx === 51, "كل نصوص الصفحة (51) قابلة للتعديل في المحرر", nTx);
  const pageKeys = [...fs.readFileSync(path.join(ROOT, "ruqya-followup/index.html"), "utf8").split("var OV = {};")[0].split("var TX = {")[1].matchAll(/(\w+): \["/g)].map((m) => m[1]).sort().join(","), panelKeys = await pg.evaluate(() => [...document.querySelectorAll("[data-futx]")].map((x) => x.getAttribute("data-futx")).sort().join(","));
  ok(pageKeys === panelKeys, "مفاتيح الإعدادات مطابقة لنصوص صفحة المريض (لا انحراف)", pageKeys.length + " vs " + panelKeys.length);
  ok(await pg.locator('[data-futx="page_title"]').inputValue() === "عنوان قديم", "النص المعدَّل الحالي يظهر في الخانة");
  await pg.locator('[data-futx="page_title"]').fill("متابعتك اليومية"); await pg.locator('[data-futx="btn_done"]').fill("أنجزتها"); await pg.locator('[data-futx="btn_post"]').fill("مؤجّلة");   // مؤجّلة = الافتراضي → لا تُحفظ
  await pg.click('[data-rq="futxsave"]'); await pg.waitForFunction(() => /حُفظ، وتسري/.test(document.getElementById("fu-set").innerText));
  const txp = calls.find((c) => /^TX:POST/.test(c)) || "", txd = calls.find((c) => /^TX:DELETE/.test(c)) || "";
  ok(/متابعتك اليومية/.test(txp) && /أنجزتها/.test(txp) && !/مؤجّلة/.test(txp), "الحفظ يرفع المعدَّل فقط (ما طابق الافتراضي لا يُحفظ)", txp);
  ok(/btn_post/.test(txd) && !/btn_done/.test(txd), "ما رجع للافتراضي يُحذف من القاعدة", txd);
  ok(TXS.page_title === "متابعتك اليومية" && TXS.btn_done === "أنجزتها" && !("btn_post" in TXS), "الجدول المشترك صار بالقيم الجديدة (تراها كل صفحات المرضى)", JSON.stringify(TXS));
  ok(await pg.evaluate(() => document.getElementById("fu-set").open), "الإعدادات تبقى مفتوحة بعد الحفظ");
  // محرّر الصفحة: ترتيب الأقسام والعناصر وتعديل عناوين المراحل
  if (process.env.SHOT) { await pg.setViewportSize({ width: 1200, height: 1000 }); await pg.screenshot({ path: process.env.SHOT + "/fu-editor-desktop.png" }); await pg.locator("#rqfu-side").screenshot({ path: process.env.SHOT + "/fu-editor-side.png" }); await pg.setViewportSize({ width: 390, height: 800 }); await pg.screenshot({ path: process.env.SHOT + "/fu-editor-phone.png", fullPage: false }); }
  const ordNow = () => pg.evaluate(() => [...document.querySelectorAll("#fu-ed .fe-sec[data-sec]")].map((x) => x.getAttribute("data-sec")).join(","));
  ok((await ordNow()) === "head,day,stages,extras,submit,guides,history,shop", "الترتيب الافتراضي لأقسام الصفحة", await ordNow());
  ok((await pg.locator('#fu-ed [data-fudb^="stages|"]').count()) === 9 && (await pg.locator('#fu-ed [data-fudb^="guides|"]').count()) === 6, "مراحل ومستحبات وإرشادات الصفحة تظهر في المحرر قابلة للتعديل");
  await pg.locator('[data-futx="btn_done"]').fill("خلصتها");
  await pg.click('[data-rq="fusec"][data-s="guides"][data-d="-1"]');
  ok((await ordNow()) === "head,day,stages,extras,guides,submit,history,shop", "السهم ▲ ينقل قسم الإرشادات قبل زر الإنهاء", await ordNow());
  ok(await pg.locator('[data-futx="btn_done"]').inputValue() === "خلصتها", "ما كُتب لا يضيع عند إعادة الترتيب");
  await pg.locator('[data-fudb="stages|adhkar_am|title"]').fill("أذكار الصباح (معدّلة)");
  await pg.click('[data-rq="fuit"][data-s="stages|adhkar_am"][data-d="-1"]');
  ok((await pg.evaluate(() => [...document.querySelectorAll('#fu-ed [data-fudb$="|title"][data-fudb^="stages|"]')].map((x) => x.getAttribute("data-fudb").split("|")[1]).join(","))) === "adhkar_am,fajr,honey_am", "ترتيب المراحل بعد ▲");
  ok(await pg.locator('[data-fudb="stages|adhkar_am|title"]').inputValue() === "أذكار الصباح (معدّلة)", "العنوان المعدَّل يبقى بعد الترتيب");
  await pg.click('[data-rq="fuit"][data-s="guides|p2"][data-d="-1"]');
  await pg.click('[data-rq="futxsave"]'); for (let i = 0; i < 60 && !calls.some((c) => /^DB:PATCH:ruqya_fu_guides:p1:\{"pos":2/.test(c)); i++) await pg.waitForTimeout(100);
  await pg.waitForFunction(() => /حُفظ، وتسري/.test(document.getElementById("fu-set").innerText)); await pg.waitForTimeout(300);
  ok(TXS.sec_order === "head,day,stages,extras,guides,submit,history,shop", "ترتيب الأقسام محفوظ في الجدول المشترك", TXS.sec_order);
  const by = (k) => DB.ruqya_fu_stages.find((x) => x.key === k), gb = (k) => DB.ruqya_fu_guides.find((x) => x.key === k);
  ok(by("adhkar_am").pos === 1 && by("fajr").pos === 2 && by("honey_am").pos === 3 && by("adhkar_am").title === "أذكار الصباح (معدّلة)", "ترتيب المراحل وعنوانها محفوظان في جدولها", JSON.stringify(DB.ruqya_fu_stages.map((x) => x.key + ":" + x.pos)));
  ok(gb("p2").pos === 1 && gb("p1").pos === 2 && gb("f1").pos === 3 && gb("c1").pos === 4, "الإرشادات: الباقتان تبدّلتا وبقية المجموعات في مواضعها", JSON.stringify(DB.ruqya_fu_guides.map((x) => x.key + ":" + x.pos)));
  ok(!calls.some((c) => /^DB:CONFLICT/.test(c)), "إعادة الترتيب بمرحلتين بلا تعارض في المواضع الفريدة");
  ok(!calls.some((c) => /^DB:PATCH:ruqya_fu_extras/.test(c)), "ما لم يتغيّر لا يُكتب (المستحبات)");
  ok((await ordNow()) === "head,day,stages,extras,guides,submit,history,shop" && (await pg.locator('#fu-ed [data-fudb^="stages|"]').first().getAttribute("data-fudb")).startsWith("stages|adhkar_am"), "المحرر يعيد قراءة الترتيب المحفوظ");
  pg.once("dialog", (d) => d.accept()); await pg.click('[data-rq="futxreset"]'); await pg.waitForFunction(() => /استُعيدت النصوص/.test(document.getElementById("fu-set").innerText));
  ok(Object.keys(TXS).length === 0, "الاستعادة تمسح كل التعديلات", JSON.stringify(TXS));
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي على الهاتف مع الإعدادات");
  await pg.click('[data-rq="f"][data-k="up"]'); ok((await pg.locator("#ruqya-content .rq-card").count()) === 0 && /لا توجد حجوزات/.test(await pg.locator("#ruqya-content").innerText()), "العودة للقادمة تُخفي المتابعة");
  ok(errs.length === 0, "لا أخطاء JavaScript", errs.slice(0, 3).join(" | "));
  await br.close(); srv.close(); console.log(`\nPASS=${PASS} FAIL=${FAIL}`); process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); srv.close(); process.exit(3); });
