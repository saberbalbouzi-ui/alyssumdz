/* اختبار واجهتي حزم الدراسات (التاجر + الإدارة الداخلية) على منصة حقيقية محلية: شراء، صلاحيات، تسليم المحتوى، تحديث النسخ، تهريب XSS، صدق «غير متوفر».
   الخادم: scripts/packs-test-server.mjs (يحاكي platform-proxy بقائمة المسارات الفعلية). لا اتصال بأي خدمة حيّة. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright"); const { spawn } = require("child_process");
const PORT = 8766, B = "http://127.0.0.1:" + PORT; let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log("✗ " + n + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 300))); } };
(async () => {
  const srv = spawn("node", ["scripts/packs-test-server.mjs", String(PORT)], { stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((r, j) => { srv.stdout.on("data", d => /READY/.test(String(d)) && r()); srv.on("exit", () => j(new Error("server exited"))); setTimeout(() => j(new Error("server timeout")), 20000); });
  const info = await (await fetch(B + "/__info")).json(); const adm = (m, p, b) => fetch(B + "/api" + p, { method: m, headers: { Authorization: "Bearer adm-tok", "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined }).then(async r => [r.status, await r.json().catch(() => ({}))]);
  const br = await chromium.launch(); const errs = [];
  const mk = async (tn, vp) => { const c = await br.newContext({ viewport: vp || { width: 1100, height: 900 }, locale: "ar" }); await c.addInitScript(t => { window.API = { sb: { token: async () => "t", url: () => "/sbproxy?t=" + t, headers: () => ({ "Content-Type": "application/json" }) } }; window.__t = t; }, tn); const p = await c.newPage(); p.on("pageerror", e => errs.push(String(e))); return { c, p }; };
  const txt = p => p.evaluate(() => document.body.innerText);

  /* ───── التاجر B بلا رصيد ───── */
  let { c: cB, p: pB } = await mk("B"); await pB.goto(B + "/assets/tools/product-packs.html"); await pB.waitForSelector(".pk-pack");
  let t = await txt(pB);
  ok("بطاقة الحزمة: الاسم والسعر والعدد والتغطية", /حزمة الاختبار/.test(t) && /3 500 دج/.test(t) && /3 دراسات/.test(t) && /سعر شراء/.test(t));
  ok("قبل الشراء: لا أسماء منتجات ولا مصادر ولا موردين", !/منتج أول|منتج ثالث|AliExpress|Store X|Ouedkniss/.test(t), t.slice(0, 200));
  ok("لا ادّعاء مبيعات/أرباح مضمونة، والصفحة تعلن «لا ضمان»", /لا ضمان/.test(t));
  await pB.click('[data-a="ask"]'); ok("الشراء يتطلب تأكيداً صريحاً (لا شراء بنقرة واحدة)", await pB.locator(".pk-confirm").count() === 1 && (await (await fetch(B + "/api/admin/packs/" + info.ids.pack + "/purchases", { headers: { Authorization: "Bearer adm-tok" } })).json()).purchases.length === 0);
  await pB.click('[data-a="cancel"]'); ok("الإلغاء يُغلق التأكيد دون شراء", await pB.locator(".pk-confirm").count() === 0);
  await pB.click('[data-a="ask"]'); await pB.click('[data-a="buy"]'); await pB.waitForSelector(".pk-banner.bad");
  ok("رصيد غير كافٍ: رسالة واضحة ولا حق وصول", /لا يكفي/.test(await txt(pB)) && (await (await fetch(B + "/api/admin/packs/" + info.ids.pack + "/purchases", { headers: { Authorization: "Bearer adm-tok" } })).json()).purchases.length === 0);
  const deny = await pB.evaluate(async () => { const o = {}; for (const [m, p] of [["GET", "/admin/packs"], ["POST", "/admin/packs"], ["POST", "/admin/packs/1/publish"], ["GET", "/admin/packs/studies"]]) { const r = await ScoutDeals.call(m, p, m === "POST" ? {} : null); o[m + p] = r.ok; } return o; });
  ok("الوكيل يرفض كل مسارات /admin/packs/* للتاجر", Object.values(deny).every(v => v === false), deny);
  const noC = await pB.evaluate(async () => (await ScoutDeals.call("GET", "/v1/packs/mine/1")).ok);
  ok("محتوى حزمة غير مشتراة مرفوض للتاجر B", noC === false);
  await cB.close();

  /* ───── التاجر A يشتري ───── */
  let { c: cA, p: pA } = await mk("A", { width: 390, height: 800 }); await pA.goto(B + "/assets/tools/product-packs.html"); await pA.waitForSelector(".pk-pack");
  await pA.click('[data-a="ask"]'); await pA.click('[data-a="buy"]'); await pA.waitForSelector(".pk-banner.ok");
  ok("الشراء ينجح ويبدّل إلى «مشترياتي» بسجل السعر والتاريخ", /اشتريت|تم الشراء/.test(await txt(pA)) && /3 500 دج/.test(await txt(pA)));
  const bal = await (await fetch(B + "/api/admin/packs/" + info.ids.pack + "/purchases", { headers: { Authorization: "Bearer adm-tok" } })).json();
  ok("حق وصول واحد مسجَّل ومدفوع", bal.purchases.length === 1 && bal.purchases[0].status === "paid" && bal.purchases[0].price === 3500);
  await pA.click('[data-a="open"]'); await pA.waitForSelector(".pk-study"); t = await txt(pA);
  ok("بعد الشراء: ثلاث دراسات كاملة بأسمائها ومصادرها", (await pA.locator(".pk-study").count()) === 3 && /منتج أول/.test(t) && /Store X/.test(t) && /Ouedkniss/.test(t));
  ok("الأقسام غير المتوفرة تظهر «غير متوفر» (لا إخفاء ولا اختلاق)", (t.match(/غير متوفر/g) || []).length >= 6 && !/طلب مرتفع|المنافسة منخفضة/.test(t));
  ok("وسوم الصدق: مؤكَّد وتقدير على الأرقام + افتراضات الربح مكتوبة", /مؤكَّد/.test(t) && /تقدير/.test(t) && /سعر صرف 240/.test(t));
  ok("XSS: اسم دراسة بوسم HTML يظهر نصاً ولا ينفَّذ", (await pA.evaluate(() => window.__xss)) === undefined && /onerror/.test(t) && (await pA.locator(".pk-study img[src='x']").count()) === 0);
  ok("روابط المصدر https فقط مع noopener", await pA.locator(".pk-study a[href^='https://'][rel*='noopener']").count() >= 3 && await pA.locator(".pk-study a[href^='javascript']").count() === 0);
  const ovf = await pA.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok("لا تمرير أفقي على الهاتف (390px)", ovf <= 1, ovf);
  await pA.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/packs-merchant-mobile.png" : "/tmp/packs-merchant-mobile.png", fullPage: false });

  /* ───── تحديث النسخ يصل التاجر بوضوح ───── */
  await adm("PUT", "/admin/packs/studies/" + info.ids.s1, { name: "منتج أول — محدَّث", category: "gadgets", source: { market: "AliExpress" }, data_status: { buy: "confirmed" }, buy: { price: 9, currency: "USD", at: Math.floor(Date.now() / 1000) }, verified_at: Math.floor(Date.now() / 1000) });
  let [c1, b1] = await adm("POST", "/admin/packs/" + info.ids.pack + "/publish", { note: "أسعار جديدة", free_update: false }); ok("نشر نسخة 2 بلا ترقية مجانية", c1 === 201 && b1.version === 2 && b1.upgraded === 0, b1);
  await pA.reload(); await pA.waitForSelector(".pk-pack, .pk-li"); await pA.click('[data-t="mine"]'); t = await txt(pA);
  ok("«مشترياتي» تعرض تحديثاً متاحاً دون تغيير ما اشتراه", /تحديث متاح/.test(t) && /النسخة 1/.test(t));
  await pA.click('[data-a="open"]'); await pA.waitForSelector(".pk-study"); t = await txt(pA);
  ok("المحتوى المشترى يبقى النسخة 1 مع تنبيه التحديث وملاحظته", /منتج أول/.test(t) && !/محدَّث/.test(t) && /تحديث متاح/.test(t) && /أسعار جديدة/.test(t));
  [c1, b1] = await adm("POST", "/admin/packs/" + info.ids.pack + "/publish", { note: "ترقية", free_update: true }); ok("نشر نسخة 3 بترقية مجانية", b1.upgraded === 1, b1);
  await pA.reload(); await pA.click('[data-t="mine"]'); await pA.click('[data-a="open"]'); await pA.waitForSelector(".pk-study"); t = await txt(pA);
  ok("بعد الترقية المجانية يرى التاجر المحتوى المحدَّث", /منتج أول — محدَّث/.test(t) && !/تحديث متاح \(النسخة/.test(t));
  await cA.close();

  /* ───── واجهة الإدارة الداخلية ───── */
  const ca = await br.newContext({ viewport: { width: 1200, height: 1000 }, locale: "ar" }); const pa = await ca.newPage(); pa.on("pageerror", e => errs.push(String(e)));
  await pa.addInitScript(() => { localStorage.setItem("alyssum_src_profiles", JSON.stringify({ profiles: [{ id: "p1", name: "افتراضي", maxWeight: 2000, minNetProfit: 300, minMargin: 15, targetSell: 4000 }], active: "p1", items: [{ id: "i1", name: "سماعة بلوتوث", market: "CN", cat: "electronics", buy: 4, weight: 150 }] })); });
  await pa.goto(B + "/assets/tools/product-packs-admin.html"); await pa.waitForSelector("#l-tok");
  await pa.fill("#l-base", B + "/api"); await pa.fill("#l-tok", "wrong-token"); await pa.click('[data-a="login"]'); await pa.waitForSelector(".pk-banner.bad");
  ok("توكن خاطئ: رفض برسالة واضحة والبقاء في شاشة الدخول", /غير صالح/.test(await txt(pa)) && await pa.locator("#l-tok").count() === 1);
  await pa.fill("#l-tok", "adm-tok"); await pa.click('[data-a="login"]'); await pa.waitForSelector('[data-a="s-new"]');
  ok("دخول صحيح يعرض الدراسات الموجودة", (await pa.locator(".pk-li").count()) >= 3);
  const leaked = await pa.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href + document.cookie);
  ok("التوكن لا يُخزَّن ولا يظهر في الرابط/التخزين", !/adm-tok/.test(leaked));
  /* دراسة جديدة: الربح بلا افتراضات يرفضه الخادم برسالة */
  await pa.click('[data-a="s-new"]'); await pa.fill("#f-name", "دراسة اختبار"); await pa.fill("#f-mk", "AliExpress"); await pa.fill("#f-vat", "2026-12-10");
  await pa.selectOption("#f-st-buy", "confirmed"); await pa.fill("#f-bp", "5"); await pa.fill("#f-ba", "2026-12-09");
  await pa.selectOption("#f-st-profit", "estimated"); await pa.fill("#f-pn", "500"); await pa.fill("#f-pm", "20"); await pa.click('[data-a="s-save"]'); await pa.waitForSelector(".pk-banner.bad");
  ok("ربح بلا افتراضات: يُرفض برسالة (لا اختلاق)", /افتراضات/.test(await txt(pa)));
  await pa.fill("#f-pa", "سعر بيع 3000\nمرتجعات 10%"); await pa.click('[data-a="s-save"]'); await pa.waitForSelector(".pk-banner.ok");
  ok("بعد كتابة الافتراضات تُحفظ الدراسة", /حُفظت الدراسة/.test(await txt(pa)));
  const li = pa.locator(".pk-li", { hasText: "دراسة اختبار" }); ok("تظهر في القائمة كمسودة", await li.count() === 1 && /draft/.test(await li.innerText()));
  await li.locator('[data-v="ready"]').click(); await pa.waitForFunction(() => [...document.querySelectorAll(".pk-li")].some(x => /دراسة اختبار/.test(x.innerText) && /ready/.test(x.innerText)), null, { timeout: 8000 }).catch(() => { }); ok("تصير «جاهزة» عند اكتمالها", /ready/.test(await pa.locator(".pk-li", { hasText: "دراسة اختبار" }).innerText()));
  /* استيراد من Scout */
  await pa.click('[data-t="import"]'); await pa.waitForSelector('[data-a="imp"]'); ok("منتجات Scout تظهر مع حكمها وثقتها", /سماعة بلوتوث/.test(await txt(pa)));
  await pa.click('[data-a="imp"]'); await pa.waitForSelector("#f-name"); const imp = await pa.evaluate(() => ({ n: document.getElementById("f-name").value, buy: document.getElementById("f-st-buy").value, dem: document.getElementById("f-st-demand").value, cmp: document.getElementById("f-st-competition").value, prof: document.getElementById("f-st-profit").value }));
  ok("الدراسة المستوردة: أرقامها «تقدير» والطلب/المنافسة «غير متوفر» (لا اختلاق)", imp.n === "سماعة بلوتوث" && imp.buy === "estimated" && imp.dem === "unavailable" && imp.cmp === "unavailable", imp);
  await pa.click('[data-a="s-close"]');
  /* حزمة */
  await pa.click('[data-t="packs"]'); await pa.click('[data-a="p-new"]'); await pa.fill("#p-title", "حزمة الإدارة"); await pa.fill("#p-desc", "وصف حزمة الإدارة للاختبار الكامل"); await pa.fill("#p-price", "5");
  await pa.locator(".p-it").first().check(); await pa.click('[data-a="p-save"]'); await pa.waitForSelector(".pk-banner.ok"); await pa.click('[data-a="p-pub"]'); await pa.waitForSelector(".pk-banner.bad");
  ok("سعر خارج النطاق يمنع النشر", /السعر/.test(await txt(pa)));
  await pa.fill("#p-price", "1500"); await pa.click('[data-a="p-save"]'); await pa.waitForSelector(".pk-banner.ok");
  await pa.click('[data-a="p-prev"][data-m="listing"]'); await pa.waitForSelector(".pk-banner.ok"); ok("معاينة قبل الشراء بلا أسماء منتجات", /معاينة قبل الشراء/.test(await txt(pa)) && !/دراسة اختبار — /.test(await pa.locator(".sc-card", { hasText: "معاينة قبل الشراء" }).innerText().then(x => x.split("\n").slice(2).join(" ")).catch(() => "")));
  await pa.click('[data-a="p-pub"]'); await pa.waitForFunction(() => /نُشرت النسخة/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => { }); ok("نشر الحزمة", /نُشرت النسخة 1/.test(await txt(pa)), (await txt(pa)).slice(0, 200));
  await pa.click('[data-a="p-mv"][data-v="pause"]'); await pa.waitForFunction(() => /paused/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => { }); ok("إيقاف الحزمة", /paused/.test(await txt(pa)));
  const [, mine] = await (async () => { const r = await fetch(B + "/sbproxy?t=A", { method: "POST", body: JSON.stringify({ method: "GET", path: "/v1/packs" }) }); return [r.status, await r.json()]; })();
  ok("الحزمة الموقوفة لا تظهر لتاجر لم يشترِها", !mine.data.packs.some(p => p.title === "حزمة الإدارة"));
  ok("لا أخطاء JS في أي صفحة", errs.length === 0, errs);
  await ca.close(); await br.close(); srv.kill();
  console.log(fail ? "✗ فشل " + fail + " من " + (pass + fail) : "ALL OK " + pass); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("CRASH", e.message); process.exit(1); });
