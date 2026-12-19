/* ماسح المنتجات المربحة (admin-sourcing.js): الحسابات + الواجهة (فاحص، مقارنة، طرد، محفوظ، تلقائي بخادم مُحاكى) + هاتف + مظهران.
   تشغيل: python3 -m http.server 8765 ثم NODE_PATH=/opt/node-tools/node_modules node scripts/test-sourcing.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(); let bad = 0;
  const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_lang"); ["set", "saved", "parcel", "sales"].forEach(k => localStorage.removeItem("alyssum_src_" + k)); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const W = ms => p.waitForTimeout(ms);
  const txt = sel => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ""; }, sel);
  // 0) الملف محمَّل (للمالك CONFIG.SELLER) وإلا يُحقن للاختبار
  if (!(await p.evaluate(() => typeof AdminSourcing !== "undefined"))) { await p.addScriptTag({ url: "/assets/js/src-grab.js" }); await p.addScriptTag({ url: "/assets/js/admin-sourcing.js" }); }
  await p.evaluate(() => { document.getElementById("app").classList.remove("hidden"); }); await W(1500);
  await p.evaluate(() => { AdminNav.group("apps"); Admin.tab("sourcing", document.querySelector('.nav-btn[onclick*="\'sourcing\'"]')); }); await W(900);
  t("الزر في القائمة (apps) ولوحة التبويب ظاهرة", await p.evaluate(() => !!document.querySelector('.nav-btn[data-grp="apps"][data-owner="1"][onclick*="\'sourcing\'"]') && getComputedStyle(document.querySelector('.nav-btn[onclick*="\'sourcing\'"]')).display !== "none" && !document.getElementById("tab-sourcing").classList.contains("hidden")));
  t("خمسة تبويبات والشريط العام", await p.evaluate(() => document.querySelectorAll("#src-app .sr-tabs button").length === 5 && document.querySelectorAll("#src-app .sr-glob input").length === 5));
  // 1) فاحص: مثال RØDE → ممتاز 7/7
  await p.click('[data-a="preset"][data-v="rode"]'); await W(200);
  t("مثال RØDE: حكم ممتاز و7/7", /7\/7/.test(await txt("#src-out .sr-score")) && await p.evaluate(() => !!document.querySelector("#src-out .sr-verdict.go")));
  const kp = await p.evaluate(() => [...document.querySelectorAll("#src-out .sr-kpi")].map(k => k.innerText.replace(/\s+/g, " ")));
  const landed = 84 * 278.5 * 1.022 + 1500 + 500;
  t("التكلفة واصلة صحيحة", kp[0].replace(/\D/g, "").includes(String(Math.round(landed))), kp);
  t("ربح موجب أخضر وعبارة العائد", /sr-pos/.test(await p.evaluate(() => document.querySelector("#src-out .sr-kpis .sr-kpi:nth-child(3) b").className)));
  // كتابة سعر شراء كبير لا تُفقد التركيز وتحدّث الحكم
  await p.focus('[data-k="F.buy"]'); await p.fill('[data-k="F.buy"]', "400"); await W(150);
  t("التركيز باقٍ في الحقل بعد الحساب", await p.evaluate(() => document.activeElement && document.activeElement.dataset.k === "F.buy"));
  t("سعر شراء 400€ → توقف (الربح سالب) وكلمة «عجز»", await p.evaluate(() => !!document.querySelector("#src-out .sr-verdict.stop") && /عجز/.test(document.querySelector("#src-out").innerText)));
  await p.fill('[data-k="F.buy"]', "84"); await W(100);
  // بطاقة PayPal التلقائي تعطي تحذيراً
  await p.selectOption('[data-k="F.card"]', "paypal_auto"); await W(150);
  t("PayPal التلقائي: تحذير 4%", /4\.0%/.test(await txt("#src-out")) && await p.evaluate(() => !!document.querySelector("#src-out .sr-note.warn")));
  await p.selectOption('[data-k="F.card"]', "redotpay"); await W(100);
  // حفظ ← تبويب المقارنة والهدف
  await p.click('[data-a="save"]'); await W(100);
  await p.click('[data-a="tab"][data-v="saved"]'); await W(150);
  t("المنتج المحفوظ في الجدول", /RØDE/.test(await txt("#src-out")) && await p.evaluate(() => JSON.parse(localStorage.getItem("alyssum_src_saved")).length === 1));
  const dl = p.waitForEvent("download"); await p.click('[data-a="csv"]'); const d = await dl; t("تصدير CSV", /products-profit\.csv/.test(d.suggestedFilename()));
  // هدف الشهر
  await p.fill('[data-k="X.name"]', "ساعة"); await p.fill('[data-k="X.buy"]', "5000"); await p.fill('[data-k="X.sell"]', "9000"); await p.click('[data-a="sadd"]'); await W(150);
  t("بيعة مسجّلة وتقدّم الهدف 4%", /4\.0%/.test(await txt("#src-body")) && await p.evaluate(() => JSON.parse(localStorage.getItem("alyssum_src_sales")).length === 1), await txt("#src-body"));
  // 2) المقارنة
  await p.click('[data-a="tab"][data-v="cmp"]'); await W(150);
  await p.fill('[data-k="C.sell"]', "80000"); await p.fill('[data-k="C.frPrice"]', "100"); await p.fill('[data-k="C.dzPrice"]', "300"); await W(150);
  t("المقارنة: فائز ورسم جمركي 30% للجزائر (>50000 دج)", /الفائز/.test(await txt("#src-out")) && /رسم جمركي جزافي 30%/.test(await txt("#src-out")), await txt("#src-out"));
  // 3) الطرد
  await p.click('[data-a="tab"][data-v="parcel"]'); await W(150);
  await p.fill('[data-k="P.box"]', "800"); await p.fill('[data-k="M.name"]', "أ"); await p.fill('[data-k="M.buy"]', "3000"); await p.fill('[data-k="M.sell"]', "9000"); await p.fill('[data-k="M.weight"]', "100"); await p.click('[data-a="padd"]'); await W(150);
  await p.fill('[data-k="M.name"]', "ب"); await p.fill('[data-k="M.buy"]', "2000"); await p.fill('[data-k="M.sell"]', "7000"); await p.fill('[data-k="M.weight"]', "300"); await p.click('[data-a="padd"]'); await W(150);
  t("طرد: صفّان وحصّة الشحن بالوزن (200 و600)", await p.evaluate(() => { const r = [...document.querySelectorAll("#src-out tbody tr")].map(x => x.innerText.replace(/\s+/g, " ")); return r.length === 2 && /200 دج/.test(r[0]) && /600 دج/.test(r[1]); }));
  t("إعلان عربي ثم فرنسي بسعر المنتج", await p.evaluate(async () => { const a = document.getElementById("src-ad1").value; document.querySelector('[data-a="adlang"][data-v="fr"]').click(); await new Promise(r => setTimeout(r, 100)); return /أصلي/.test(a) && /Livraison/.test(document.getElementById("src-ad1").value); }));
  // 4) تلقائي: خادم مُحاكى
  await p.evaluate(() => {
    window.__calls = []; const FEED = { items: [{ pid: "1", title: "Mic <img src=x onerror=window.__xss=1>", img: "javascript:alert(1)", url: "https://www.aliexpress.com/item/1.html", price: 12, orig: 20, discount: 40, rating: 4.8, volume: 900, w_g: 120, w_src: "est", q: "wireless mic", truth: "confirmed", landed: 3600, market: { avg3: 9000, n: 3, status: "ok" }, profit: 5400, roi: 150, pass: true, hit: true }, { pid: "2", title: "Heavy chair", img: "https://x.test/a.jpg", url: "https://www.aliexpress.com/item/2.html", price: 40, orig: 60, discount: 33, rating: 4.7, volume: 100, w_g: 0, q: "", truth: "unknown", landed: 10700, market: null, profit: null, roi: null, pass: false, hit: false }], total: 2 };
    API.sb.token = async () => "t"; API.sb.url = x => "https://mock.test" + x; API.sb.headers = () => ({ "Content-Type": "application/json" });
    const orig = window.fetch; window.fetch = async (u, o) => { if (String(u).includes("/functions/v1/platform-proxy")) { const b = JSON.parse(o.body); window.__calls.push(b.method + " " + b.path); let d = {}; const k = b.method + " " + b.path;
      if (k === "GET /v1/sourcing/status") d = { configured: true, enabled: true, last_scan: { day: "2026-12-19", ok: true, added: 5, at: Math.floor(Date.now() / 1000) - 3600 }, items: 2, pending_checks: 1, unseen_alerts: 1 };
      else if (k === "GET /v1/sourcing/config") d = { config: { enabled: true, alerts: true, targetProfit: 10000, minDiscount: 25, minRating: 4.7, minSales: 50, maxWeight: 600, minPriceUsd: 2, maxPriceUsd: 180, rateUSD: 255, cardFeePct: 1, shipDzd: 0, bufferDzd: 500, keywords: ["mic"] } };
      else if (k === "GET /v1/sourcing/feed") d = FEED; else if (k === "GET /v1/sourcing/alerts") d = { alerts: [{ id: 1, pid: "1", profit: 5400, seen: 0, title: "Mic", url: "javascript:alert(2)" }], unseen: 1 };
      else if (k === "PUT /v1/sourcing/config") d = { ok: true, config: b.body }; else if (k === "POST /v1/sourcing/check") d = { ok: true, market: { status: "ok", avg3: 9500, n: 3 } }; else d = { ok: true };
      return new Response(JSON.stringify({ ok: true, status: 200, data: d }), { status: 200, headers: { "Content-Type": "application/json" } }); }
      return orig.apply(this, arguments); };
  });
  await p.click('[data-a="tab"][data-v="auto"]'); await W(900);
  const A1 = await txt("#src-auto");
  t("تلقائي: الحالة والعداد وبطاقتا المنتج", /الربط بالمصدر: جاهز/.test(A1) && /Heavy chair/.test(A1) && /فرصة تحقق هدفك/.test(A1), A1.slice(0, 200));
  t("تلقائي: ربح متوقع ومتوسط أرخص 3 أسعار", /5 400 دج/.test(A1) && /متوسط أرخص 3 أسعار/.test(A1));
  t("تلقائي: لا حقن HTML ولا روابط javascript:", await p.evaluate(() => window.__xss !== 1 && !document.querySelector('#src-auto a[href^="javascript"], #src-auto img[src^="javascript"]') && !document.querySelector("#src-auto img[onerror]")));
  await p.fill('[data-pk="2"]', "chaise bureau"); await p.click('[data-a="chk"][data-v="2"]'); await W(700);
  t("تلقائي: فحص السوق يرسل الكلمات", await p.evaluate(() => window.__calls.includes("POST /v1/sourcing/check")));
  await p.click('[data-a="acfg"]'); await W(500);
  t("تلقائي: حفظ الإعدادات يمرّ بـPUT", await p.evaluate(() => window.__calls.includes("PUT /v1/sourcing/config")));
  await p.click('[data-a="tofilter"][data-v="1"]'); await W(300);
  t("«أرسل للفاحص»: ينقل الاسم والسعر والوزن وسعر السوق", await p.evaluate(() => { const F = AdminSourcing.S.F; return F.market === "CN" && F.buy === 12 && F.weight === 120 && F.sell === 9000 && F.realDisc === "yes" && AdminSourcing.S.tab === "scan"; }));
  // 4ب) الالتقاط: زر المفضلة ← صفحة منتج اصطناعية ← رابط اللوحة ← تعبئة الفاحص تلقائياً
  const bmCode = await p.evaluate(() => decodeURIComponent(AdminSourcing._t.bookmarklet().replace(/^javascript:/, "")));
  t("كود زر المفضلة يتضمن الالتقاط وأصل اللوحة", /srcGrab|function\s*\(d,\s*l\)/.test(bmCode) && bmCode.includes("localhost:8765") && /#src=/.test(bmCode), bmCode.slice(0, 120));
  const pg = await ctx.newPage(); await pg.setContent(`<html><head><script type="application/ld+json">{"@type":"Product","name":"Mic <b>X</b>","offers":{"price":"15.5","priceCurrency":"EUR"},"aggregateRating":{"ratingValue":"4.9","reviewCount":"300"}}</script></head><body><h1>Mic</h1></body></html>`);
  const opened = await pg.evaluate(code => { let u = ""; window.open = x => { u = x; }; (0, eval)(code); return u; }, bmCode); await pg.close();
  t("الزر يفتح رابط اللوحة بـ #src=", /^http:\/\/localhost:8765\/admin\.html#src=/.test(opened), opened.slice(0, 80));
  const p2 = await ctx.newPage(); await p2.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort()); await p2.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p2.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p2.goto(opened, { waitUntil: "commit" }); await p2.waitForTimeout(6500);
  t("الجزء # يُمسح من الرابط بعد القراءة", await p2.evaluate(() => location.hash === ""));
  await p2.evaluate(() => { setInterval(() => document.getElementById("app").classList.remove("hidden"), 150); }); await p2.waitForFunction(() => { const e = document.getElementById("tab-sourcing"); return e && !e.classList.contains("hidden"); }, null, { timeout: 15000 }).catch(() => { }); await p2.waitForTimeout(800);
  const G2 = await p2.evaluate(() => ({ tab: !document.getElementById("tab-sourcing").classList.contains("hidden"), F: AdminSourcing.S.F, res: AdminSourcing.S.ex.res, inbox: localStorage.getItem("alyssum_src_inbox") }));
  t("اللوحة تفتح تبويب الماسح تلقائياً وتملأ الفاحص (يورو ← فرنسا)", G2.tab && G2.F.market === "FR" && G2.F.buy === 15.5 && G2.F.rating === 4.9 && G2.F.sales === 300 && /Mic/.test(G2.F.name) && !/</.test(G2.F.name) && G2.inbox === null, G2);
  t("رسالة «التُقط من الصفحة» مع الناقص", /التُقط من الصفحة/.test(G2.res || "") && /الوزن/.test(G2.res || ""), G2.res);
  const mk = await p2.evaluate(() => { const T = AdminSourcing._t; T.applyGrab({ t: "market", q: "micro", prices: [12000, 9500, 15000, 8700, 100000, 60], n: 6 }); return { sell: AdminSourcing.S.F.sell, res: AdminSourcing.S.ex.res, c: T.cheap3([12000, 9500, 15000, 8700, 100000, 60]) }; });
  t("سوق Ouedkniss: أرخص 3 بعد حذف الشاذ (60 < 30% وسيط) والتقريب 500", mk.c.avg3 === 10067 && mk.sell === 10000 && /أرخص 3/.test(mk.res), mk);
  const badG = await p2.evaluate(() => { const T = AdminSourcing._t; return [T.cleanGrab({ v: 2 }), T.cleanGrab({ v: 1, t: "x" }), T.cleanGrab({ v: 1, t: "product", name: "<img onerror=1>", price: "9", cur: "BTC", url: "javascript:1", rating: 99 })]; });
  t("تنقية الوارد: إصدار/نوع مجهول مرفوض، وجافاسكربت/عملة/HTML تُنزع", badG[0] === null && badG[1] === null && badG[2].url === "" && badG[2].cur === "" && !/[<>]/.test(badG[2].name) && badG[2].rating === 5, badG);
  await p2.close();
  // 5) هاتف 390: بلا تمرير أفقي للصفحة
  await p.setViewportSize({ width: 390, height: 844 }); await W(300);
  for (const tb of ["scan", "cmp", "parcel", "saved", "auto"]) { await p.evaluate(v => document.querySelector('[data-a="tab"][data-v="' + v + '"]').click(), tb); await W(300);
    t("هاتف: " + tb + " بلا تمرير أفقي", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])); }
  await p.screenshot({ path: "/tmp/src-mobile.png" });
  // 6) المظهر الفاتح: لا نص بلا تباين (الحكم والمؤشرات مقروءة)
  await p.setViewportSize({ width: 1300, height: 900 }); await p.evaluate(() => { AdminTheme.set("white"); document.querySelector('[data-a="tab"][data-v="scan"]').click(); }); await W(400);
  t("المظهر الفاتح يرسم بلا أخطاء", await p.evaluate(() => !!document.querySelector("#src-out .sr-verdict")));
  await p.screenshot({ path: "/tmp/src-white.png" });
  t("لا أخطاء JS في الصفحة", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAIL " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
