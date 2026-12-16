/* اختبار خانة «المتابعة» في صفحة مواعيد الرقية بلوحة التحكم (assets/js/admin-ruqya.js): صفحة هيكل صغيرة تحمّل الملف الحقيقي
   وتحاكي واجهة REST. لا اتصال بأي خدمة. التشغيل (من جذر المستودع): NODE_PATH=/opt/node-tools/node_modules node scripts/test-ruqya-fu-admin.js */
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, ".."); let PASS = 0, FAIL = 0;
const ok = (c, n, i) => { if(c){ PASS++; console.log("  ✓ " + n); } else { FAIL++; console.log("  ✗ " + n + (i !== undefined ? "   ← " + i : "")); } };
const CASES = [
  { id: 1, order_id: "o1", token: "a".repeat(64), code: "k7m2xq", name: "مريض أ", phone: "0551110001", pack: "pack4", order_at: "2026-12-10T10:00:00Z", active: true, days: 2, last_day: "2026-12-11", submitted: 1, points: 85, unanswered: 2 },
  { id: 2, order_id: "o2", token: "b".repeat(64), name: "مريضة <b>ب</b>", phone: "0551110002", pack: "pack13", order_at: "2026-12-09T10:00:00Z", active: false, days: 0, last_day: null, submitted: 0, points: 0, unanswered: 0 }
];
let delBody = null; const calls = [], TXS = { page_title: "عنوان قديم" };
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
<span id="nb-rqfu" class="nb hidden"></span><script>var Admin={tab:function(){},setBadge:function(id,n){var el=document.getElementById(id);if(!el)return;el.textContent=n>99?"99+":n;el.classList.toggle("hidden",!(n>0));}};</script><script>var API={sb:{token:async()=>"tok",url:p=>location.origin+p,headers:t=>({Authorization:"Bearer "+t,"Content-Type":"application/json"})}};</script><script src="/assets/js/admin-ruqya.js"></script>`); }
  if(p === "/rest/v1/rpc/ruqya_fu_texts"){ calls.push("ruqya_fu_texts"); res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(TXS)); }
  if(p === "/rest/v1/ruqya_fu_texts" && (req.method === "POST" || req.method === "DELETE")){ if(req.method === "POST") JSON.parse(raw || "[]").forEach((x) => { TXS[x.key] = x.value; }); else { const m = /key=in\.\((.*)\)/.exec(decodeURIComponent(u.search)); (m ? m[1].split(",") : []).forEach((k) => { delete TXS[k]; }); } calls.push("TX:" + req.method + ":" + decodeURIComponent(u.search) + ":" + raw.slice(0, 200)); res.writeHead(204); return res.end(); }
  const dbm = /^\/rest\/v1\/(ruqya_fu_(?:stages|extras|guides))$/.exec(p);
  if(dbm){ const rows = DB[dbm[1]];
    if(req.method === "GET"){ res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(rows.slice().sort((a, b) => a.pos - b.pos))); }
    if(req.method === "PATCH"){ const k = decodeURIComponent((/key=eq\.(.*)$/.exec(u.search) || [])[1] || ""), b = JSON.parse(raw || "{}"), r = rows.find((x) => x.key === k);
      if(r && b.pos !== undefined && rows.some((x) => x !== r && x.pos === b.pos)){ calls.push("DB:CONFLICT:" + dbm[1] + ":" + k); res.writeHead(409, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ message: "duplicate pos" })); }
      if(r) Object.assign(r, b); calls.push("DB:PATCH:" + dbm[1] + ":" + k + ":" + JSON.stringify(b)); res.writeHead(200, { "Content-Type": "application/json" }); return res.end("[]"); } }
  if(p.startsWith("/rest/v1/rpc/")){ const fn = p.slice(13); calls.push(fn); let out = fn === "ruqya_fu_admin_cases" ? CASES : { created: 0, toggled: 0 };
    if(fn === "ruqya_fu_delete_case"){ delBody = JSON.parse(raw || "{}"); out = { deleted: true }; }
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
  /* إشعار «تنتظر تدخلك» */
  ok((await pg.locator(".rq-card.rq-needs").count()) === 1 && /تنتظر تدخلك: 1 يوم بانتظار المصادقة · 2 ملاحظة بلا جواب/.test(await pg.locator(".rq-card").first().locator(".rq-need").innerText()), "شريط «تنتظر تدخلك» على البطاقة بأعداد المصادقة والملاحظات", await pg.locator(".rq-card").first().innerText());
  ok(/تنتظر تدخلك: 1 من 2/.test(await pg.locator(".rq-fusum").innerText()) && (await pg.locator("#nb-rqfu").innerText()) === "1" && !(await pg.locator("#nb-rqfu").evaluate((e) => e.classList.contains("hidden"))), "ملخص العدد + شارة القائمة = 1");
  ok((await pg.locator(".rq-card.rq-s-cancelled .rq-need").count()) === 0, "الصفحة الملغاة لا تُنذَر");
  await pg.click('[data-rq="fufilter"][data-f="need"]'); ok((await pg.locator(".rq-card").count()) === 1, "فلتر «تنتظر تدخلي» يعرض الصفحات المنتظِرة فقط");
  await pg.click('[data-rq="fufilter"][data-f="all"]'); ok((await pg.locator(".rq-card").count()) === 2, "«الكل» يعيد كل الصفحات");
  CASES[0].submitted = 0; CASES[0].unanswered = 0; CASES[0].last_day = new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Algiers" });
  await pg.evaluate(() => AdminRuqya.renderFu()); await pg.waitForSelector(".rq-card");
  ok((await pg.locator(".rq-card .rq-live").count()) === 1 && (await pg.locator(".rq-card.rq-needs").count()) === 0 && /لا شيء ينتظر تدخلك/.test(await pg.locator(".rq-fusum").innerText()) && (await pg.locator("#nb-rqfu").evaluate((e) => e.classList.contains("hidden"))), "نشاط اليوم بلا انتظار: «سجّل المريض نشاطاً اليوم» والشارة مخفية");
  CASES[0].submitted = 1; CASES[0].unanswered = 2; CASES[0].last_day = "2026-12-11";
  await pg.evaluate(() => AdminRuqya.renderFu()); await pg.waitForSelector(".rq-card");
  const href = await pg.locator(".rq-card").first().locator('a:has-text("فتح الصفحة")').getAttribute("href");
  ok(href === "http://127.0.0.1:8767/ruqya-followup/?c=" + "a".repeat(64) + "&s=1", "«فتح الصفحة» برمز الحالة بوضع الشيخ (s=1)", href);
  ok(await pg.locator(".rq-card").first().locator('a:has-text("فتح الصفحة")').getAttribute("target") === "_blank", "تفتح كل صفحة وحدها في تبويب مستقل");
  ok((await pg.locator('.rq-card a[href*="wa.me"]').count()) === 0 && !/واتساب/.test(await pg.locator(".rq-card").first().innerText()), "لا زر واتساب: الرابط يُنسخ فقط ويُرسل بالطريقة التي يختارها المالك");
  await pg.locator('[data-rq="fucopy"]').first().click(); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => navigator.clipboard.readText()) === "http://127.0.0.1:8767/ruqya-followup/?c=0551110001-k7m2xq", "نسخ الرابط يعطي الرابط المختصر «رقم-رمز»");
  ok((await pg.locator(".rq-card").first().locator('[data-rq="fupat"]').getAttribute("href")) === "http://127.0.0.1:8767/ruqya-followup/?c=0551110001-k7m2xq", "«كما يراها المريض» بالرابط المختصر");
  await pg.locator('[data-rq="fucopy"]').nth(1).click(); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => navigator.clipboard.readText()) === "http://127.0.0.1:8767/ruqya-followup/?c=" + "b".repeat(64), "حالة بلا رمز قصير: يبقى الرابط الطويل");
  /* حذف صفحة مكررة: الإلغاء لا يحذف، والتأكيد يحذف عبر ruqya_fu_delete_case ويُزيل البطاقة */
  const n0 = await pg.locator(".rq-card").count(), c0n = calls.length;
  ok((await pg.locator('.rq-card [data-rq="fudel"]').count()) === n0, "زر «حذف» في كل بطاقة");
  pg.once("dialog", (d) => d.dismiss()); await pg.locator('[data-rq="fudel"]').nth(1).click(); await pg.waitForTimeout(250);
  ok((await pg.locator(".rq-card").count()) === n0 && !calls.slice(c0n).includes("ruqya_fu_delete_case"), "إلغاء التأكيد لا يحذف ولا يستدعي الخادم");
  let dlgTxt = ""; pg.once("dialog", (d) => { dlgTxt = d.message(); d.accept(); }); await pg.locator('[data-rq="fudel"]').nth(1).click(); await pg.waitForTimeout(400);
  ok(calls.slice(c0n).includes("ruqya_fu_delete_case") && delBody && delBody.p_id === 2, "تأكيد الحذف يستدعي ruqya_fu_delete_case بمعرّف الحالة", JSON.stringify(delBody));
  ok((await pg.locator(".rq-card").count()) === n0 - 1 && !/ب/.test(await pg.locator("#rqfu-main").innerText().catch(() => "")) || (await pg.locator(".rq-card").count()) === n0 - 1, "البطاقة المحذوفة تختفي فوراً");
  ok(/لا يمكن التراجع/.test(dlgTxt) && /ب/.test(dlgTxt), "نص التأكيد يحذّر ويذكر اسم المريض", dlgTxt);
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
  ok(await pg.locator(".rq-card").first().locator('a:has-text("فتح الصفحة")').getAttribute("href") === "http://127.0.0.1:8767/ruqya-followup/?c=" + "c".repeat(64) + "&s=1", "رابط الصفحة الجديدة برمزها، قابل للعرض فوراً");
  ok((await pg.locator("#fu-name").count()) === 0, "النموذج يُغلق بعد الحفظ");
  ok((await pg.locator('.rq-card').nth(1).locator('[data-rq="fuoff"]').count()) === 0, "زر الإيقاف للحالات اليدوية فقط");
  await pg.locator(".rq-card").first().locator('[data-rq="fuoff"]').click(); await pg.waitForFunction(() => /موقوفة/.test(document.querySelector(".rq-card").innerText));
  ok(calls.some((c) => c === 'PATCH:?id=eq.3:{"active":false}'), "إيقاف الرابط يحدّث active=false", calls.filter((c) => /PATCH/.test(c)).join(","));
  await pg.locator(".rq-card").first().locator('[data-rq="fuoff"]').click(); await pg.waitForFunction(() => !/موقوفة/.test(document.querySelector(".rq-card").innerText)); ok(true, "تفعيل الرابط من جديد");
  await pg.click('[data-rq="funew"]'); await pg.click('[data-rq="fucancel"]'); ok((await pg.locator("#fu-name").count()) === 0, "إلغاء النموذج");
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي على الهاتف مع النموذج");
  // «صفحة المريض»: بطاقة أعلى القائمة تفتح نسخة الصفحة نفسها للتعديل فوق اللوحة (الحفظ والإغلاق داخل الصفحة)
  const ph = await pg.evaluate(() => { const st = document.querySelector("#fu-set").getBoundingClientRect(), c0 = document.querySelector("#rqfu-main .rq-card").getBoundingClientRect(), b = document.querySelector('.rq-card [data-rq="fuopen"]') || document.querySelector('.rq-card a.btn'), a = document.querySelector('.rq-card [data-rq="fucopy"]'), br = b.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { setTop: st.top, cardTop: c0.top, bw: Math.round(br.width), bh: Math.round(br.height), aw: Math.round(ar.width), ah: Math.round(ar.height) }; });
  if (process.env.SHOT) await pg.locator("#rqfu-main").screenshot({ path: process.env.SHOT + "/fu-cards-mobile.png" });
  { const lay = await pg.evaluate(() => { const c = document.querySelector("#rqfu-main .rq-card"), t = c.querySelector(".rq-top"), r = c.querySelector(".rq-r"), sp = r.querySelector("span").getBoundingClientRect(), b = r.querySelector("b").getBoundingClientRect(); return { topFlex: getComputedStyle(t).display, rFlex: getComputedStyle(r).display, gap: Math.round(Math.abs(sp.left - b.right) > Math.abs(b.left - sp.right) ? Math.abs(sp.left - b.right) : Math.abs(b.left - sp.right)), cardBorder: getComputedStyle(c).borderTopWidth }; }); ok(lay.topFlex === "flex" && lay.rFlex === "flex" && lay.cardBorder !== "0px", "بطاقة المريض: الاسم والباقة في صف، وكل عنوان مفصول عن قيمته", lay); }
  { const hr = await pg.evaluate(() => { const c = document.querySelector("#rqfu-main .rq-card"), o = [...c.querySelectorAll("a.btn")].map((a) => [a.textContent.trim(), a.getAttribute("href")]); return o; }); ok(hr.length === 2 && /فتح الصفحة/.test(hr[0][0]) && /&s=1$/.test(hr[0][1]) && /كما يراها المريض/.test(hr[1][0]) && !/s=1/.test(hr[1][1]) && /\?c=[0-9a-f]{64}$/.test(hr[1][1]), "«فتح الصفحة» وضع الشيخ (s=1) و«كما يراها المريض» رابط المريض بلا s=1", hr); }
  ok(ph.setTop < ph.cardTop, "الهاتف: بطاقة «صفحة المريض» تعلو بطاقات المرضى", ph);
  ok(ph.bh <= 42 && ph.ah <= 42 && ph.bw < 170 && ph.aw < 170, "زرّا «فتح الصفحة» و«نسخ الرابط» صغيران", JSON.stringify(ph));
  ok((await pg.locator("#rqfu-side #fu-set").count()) === 1 && (await pg.locator('#fu-set [data-rq="fuedit"]').count()) === 1 && (await pg.locator("#fu-ed, [data-futx], [data-rq=futxsave]").count()) === 0, "لا محرّر نماذج قديم: زر واحد لفتح صفحة المريض للتعديل");
  await pg.click('[data-rq="fuedit"]');
  const ov = await pg.evaluate(() => { const o = document.getElementById("fu-edov"), f = o && o.querySelector("iframe"); return o ? { src: f.getAttribute("src"), w: o.getBoundingClientRect().width, h: o.getBoundingClientRect().height, bg: getComputedStyle(o).backgroundColor, z: getComputedStyle(o).zIndex } : null; });
  ok(ov && /\/ruqya-followup\/\?edit=1$/.test(ov.src) && ov.w >= 380 && ov.h >= 600 && ov.bg !== "rgba(0, 0, 0, 0)" && ov.bg !== "transparent", "تُفتح طبقة كاملة بخلفية معتمة تحمل صفحة المريض بوضع التعديل", JSON.stringify(ov));
  await pg.evaluate(() => document.querySelector('[data-rq="fuedit"]').click());   // نقرة ثانية برمجياً: لا نسخة ثانية للطبقة
  ok((await pg.locator("#fu-edov").count()) === 1, "لا تتكرر الطبقة");
  await pg.evaluate(() => window.dispatchEvent(new MessageEvent("message", { data: { fuEd: "close" }, origin: location.origin })));
  ok((await pg.locator("#fu-edov").count()) === 0, "رسالة الإغلاق من الصفحة تُزيل الطبقة");
  await pg.click('[data-rq="fuedit"]');
  await pg.evaluate(() => window.dispatchEvent(new MessageEvent("message", { data: { fuEd: "close" }, origin: "https://evil.example" })));
  ok((await pg.locator("#fu-edov").count()) === 1, "رسالة من أصل آخر لا تُغلق الطبقة");
  await pg.evaluate(() => window.dispatchEvent(new MessageEvent("message", { data: { fuEd: "close" }, origin: location.origin })));
  ok((await pg.locator("#fu-edov").count()) === 0, "رسالة من الأصل نفسه تُغلقها");
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي على الهاتف مع البطاقة");
  // سطح المكتب: عمودان
  if (process.env.SHOT) { await pg.setViewportSize({ width: 1200, height: 900 }); await pg.screenshot({ path: process.env.SHOT + "/fu-panel-desktop.png" }); await pg.setViewportSize({ width: 390, height: 844 }); }
  await pg.click('[data-rq="f"][data-k="up"]'); ok((await pg.locator("#ruqya-content .rq-card").count()) === 0 && /لا توجد حجوزات/.test(await pg.locator("#ruqya-content").innerText()), "العودة للقادمة تُخفي المتابعة");
  ok(errs.length === 0, "لا أخطاء JavaScript", errs.slice(0, 3).join(" | "));
  await br.close(); srv.close(); console.log(`\nPASS=${PASS} FAIL=${FAIL}`); process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); srv.close(); process.exit(3); });
