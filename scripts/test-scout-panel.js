/* ربط «تأهيل المنتجات والمجموعات» بلوحة التحكم: زر في الماسح ← نافذة بالصفحة المستقلة (نفس الأصل)، جسر العروض عبر جلسة اللوحة
   (مسارات /v1/deals/* فقط)، مزامنة alyssum_src_profiles مع PrivSync، وسلامة الماسح الحالي. تشغيل: python3 -m http.server 8765 ثم node scripts/test-scout-panel.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }), p = await ctx.newPage(); let bad = 0, n = 0;
  const t = (m, c, x) => { n++; console.log((c ? "✓ " : "✗ ") + m + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_lang"); ["set", "saved", "parcel", "sales", "profiles"].forEach(k => localStorage.removeItem("alyssum_src_" + k)); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const W = ms => p.waitForTimeout(ms);
  if (!(await p.evaluate(() => typeof AdminSourcing !== "undefined"))) { await p.addScriptTag({ url: "/assets/js/src-grab.js" }); await p.addScriptTag({ url: "/assets/js/admin-sourcing.js" }); }
  await p.evaluate(() => { document.getElementById("app").classList.remove("hidden"); }); await W(1500);
  await p.evaluate(() => { AdminNav.group("apps"); Admin.tab("sourcing", document.querySelector('.nav-btn[onclick*="\'sourcing\'"]')); }); await W(900);
  await p.evaluate(() => {
    window.__calls = []; API.sb.token = async () => "t"; API.sb.url = x => "https://mock.test" + x; API.sb.headers = () => ({ "Content-Type": "application/json" });
    const orig = window.fetch; window.fetch = async (u, o) => { if (String(u).includes("/functions/v1/platform-proxy")) { const bd = JSON.parse(o.body); window.__calls.push(bd.method + " " + bd.path); let d = {}; const k = bd.method + " " + bd.path;
      if (k === "GET /v1/deals/affiliate") d = { items: [{ kind: "affiliate", id: 1, title: "عرض شراكة", link: "https://example.com/a", price: 20, currency: "USD", weight_g: 150 }] };
      else if (k === "GET /v1/deals/suppliers") d = { suppliers: [{ kind: "supplier", id: 5, name: "مورد", offers: [{ id: 7, title: "عرض مورد", price_special: 3000, min_qty: 2 }] }] };
      else d = { ok: true };
      return new Response(JSON.stringify({ ok: true, status: 200, data: d }), { status: 200, headers: { "Content-Type": "application/json" } }); }
      return orig.apply(this, arguments); };
    window.__ps = []; PrivSync.ready = true; Priv.set = (k, v) => { window.__ps.push([k, v]); };
  });
  /* 1) الماسح الحالي سليم */
  t("الماسح: الأقسام الخمسة والشريط العام كما هي", await p.evaluate(() => document.querySelectorAll("#src-app .sr-tabs button").length === 5 && document.querySelectorAll("#src-app .sr-glob input").length === 5));
  t("زر «تأهيل المنتجات والمجموعات» ظاهر في رأس الماسح", await p.evaluate(() => { const b = document.querySelector('#src-app [data-a="scoutq"]'); return !!b && b.offsetParent !== null; }));
  t("مفتاح مزامنة ملفات الشروط مسجّل في PrivSync", await p.evaluate(() => PrivSync.KEYS.alyssum_src_profiles === "s_src_prof"));
  /* 2) فتح النافذة */
  await p.click('#src-app [data-a="scoutq"]'); await p.waitForSelector("#scq iframe"); await W(1500);
  const fr = p.frames().find(f => /product-scout\.html/.test(f.url())); t("الصفحة المستقلة تُفتح داخل نافذة بنفس الأصل", !!fr && fr.url().startsWith("http://localhost:8765/assets/tools/product-scout.html"));
  await fr.waitForSelector("#sc-psel"); t("لا زر «رجوع» داخل الإطار (النافذة لها إغلاقها)", await fr.locator('a[href*="admin.html"]').count() === 0);
  /* 3) جسر العروض عبر جلسة اللوحة */
  await fr.waitForSelector(".sc-of", { timeout: 6000 }); t("العروض تصل عبر جلسة اللوحة (affiliate)", await fr.locator(".sc-of").count() === 1);
  await fr.locator('[data-otab="sup"]').click(); t("عروض الموردين منفصلة وتصل عبر الجسر", /مورد/.test(await fr.locator(".sc-of").textContent()));
  const calls = await p.evaluate(() => window.__calls); t("طلبات الخادم من الجسر هي /v1/deals/* فقط", calls.filter(c => /deals/.test(c)).length >= 2 && calls.every(c => !/orders|admin|kv/.test(c)), calls);
  const forbidden = await fr.evaluate(() => ScoutDeals.call("GET", "/v1/orders")); t("الجسر يرفض أي مسار خارج /v1/deals (403)", forbidden && forbidden.ok === false && forbidden.st === 403, forbidden);
  const bad2 = await fr.evaluate(() => ScoutDeals.call("POST", "/v1/deals/suppliers/5/lead/../../orders", {})); t("مسار مموَّه بـ.. مرفوض", bad2 && bad2.st === 403, bad2);
  /* 4) مزامنة ملفات الشروط والمجموعات */
  await fr.locator("details.sc-d summary", { hasText: "إضافة منتج" }).click(); await fr.fill("#sa-name", "ميكروفون"); await fr.fill("#sa-buy", "84"); await fr.fill("#sa-w", "200"); await fr.fill("#sa-sell", "52000"); await fr.click("#sa-go");
  await W(1800);
  const ps = await p.evaluate(() => window.__ps.filter(x => x[0] === "s_src_prof").map(x => x[1]));
  t("حفظ الصفحة يُرفع إلى تخزين المدير (s_src_prof) متضمناً المنتج المضاف", ps.length >= 1 && /ميكروفون/.test(ps[ps.length - 1]), ps.map(x => x.slice(0, 80)));
  t("المفتاح في localStorage اللوحة نفسه (مشترك)", await p.evaluate(() => /ميكروفون/.test(localStorage.getItem("alyssum_src_profiles") || "")));
  /* 5) إغلاق + الماسح سليم */
  await p.click("#scq .scq-x"); t("الإغلاق بزر النافذة", await p.locator("#scq").count() === 0);
  await p.click('#src-app [data-a="scoutq"]'); await p.waitForSelector("#scq iframe"); await p.keyboard.press("Escape"); await W(200); t("الإغلاق بمفتاح Escape", await p.locator("#scq").count() === 0);
  /* 6) حزم الدراسات: زر التاجر + جسر آمن + زر الإدارة الداخلية للبائع فقط */
  t("زر «حزم الدراسات» ظاهر", await p.evaluate(() => { const b = document.querySelector('#src-app [data-a="packsq"]'); return !!b && b.offsetParent !== null; }));
  t("زر «إدارة الحزم (داخلي)» مخفي لغير البائع", await p.evaluate(() => { CONFIG.SELLER = false; AdminSourcing.render(); return !document.querySelector('#src-app [data-a="packsa"]'); }));
  await p.click('#src-app [data-a="packsq"]'); await p.waitForSelector("#scq iframe"); await W(1200);
  const pf = p.frameLocator("#scq iframe");
  t("النافذة تفتح صفحة الحزم نفسها", /product-packs\.html/.test(await p.evaluate(() => document.querySelector("#scq iframe").getAttribute("src"))));
  const frp = p.frames().find(f => /product-packs\.html/.test(f.url()));
  const pk1 = await frp.evaluate(() => ScoutDeals.call("GET", "/v1/packs")); t("الجسر يمرّر قراءة /v1/packs", pk1 && pk1.ok === true, pk1);
  for (const [m, pth] of [["GET", "/admin/packs"], ["POST", "/admin/packs/1/publish"], ["GET", "/v1/packs/../admin/packs"], ["POST", "/v1/packs"], ["DELETE", "/v1/packs/1"]]) { const r = await frp.evaluate(a => ScoutDeals.call(a[0], a[1], a[0] === "GET" ? null : {}), [m, pth]); t("الجسر يرفض " + m + " " + pth + " (403)", r && r.ok === false && r.st === 403, r); }
  const before = await p.evaluate(() => window.__calls.length); await frp.evaluate(() => ScoutDeals.call("POST", "/v1/packs/3/buy", {})); t("الجسر يمرّر شراء حزمة فقط عبر مسار /v1/packs/:id/buy", await p.evaluate(n => window.__calls.slice(n).includes("POST /v1/packs/3/buy"), before));
  await p.click("#scq .scq-x"); t("إغلاق نافذة الحزم", await p.locator("#scq").count() === 0);
  await p.evaluate(() => { CONFIG.SELLER = true; AdminSourcing.render && AdminSourcing.render(); }); await W(400);
  t("زر الإدارة الداخلية يظهر للبائع فقط (CONFIG.SELLER)", await p.evaluate(() => !!document.querySelector('#src-app [data-a="packsa"]')));
  await p.click('#src-app [data-a="preset"][data-v="rode"]'); await W(200); t("الماسح يعمل بعد الإغلاق (مثال RØDE 7/7)", /7\/7/.test(await p.evaluate(() => (document.querySelector("#src-out .sr-score") || {}).innerText || "")));
  t("بلا أخطاء JS في اللوحة", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAIL " + bad + " / " + n : "ALL OK " + n); process.exit(bad ? 1 : 0);
})();
