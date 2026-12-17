/* تخفيض المنتجات الإضافية (200 دج عن كل منتج إضافي) — تدفّق حقيقي في المتصفح: نموذج المنتج + السلة.
   تشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-extra-discount-flow.js */
const { chromium, devices } = require("playwright");
const OUT = process.env.SHOTS || "";
(async () => {
  const b = await chromium.launch(); let pass = 0, fail = 0;
  const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : "  " + JSON.stringify(x))); };
  const num = s => Number(String(s || "").replace(/[^\d]/g, "")) || 0;
  async function open(path, viewport) {
    const c = await b.newContext(viewport || { ...devices["iPhone 13"] }), p = await c.newPage(), errs = [];
    p.on("pageerror", e => errs.push(String(e)));
    await p.route(/supabase\.co|script\.google\.com|\/functions\/v1\/|googletagmanager|facebook|tiktok/, r => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await p.addInitScript(() => { try { Object.defineProperty(navigator, "webdriver", { get: () => false }); } catch (e) {} });
    await p.goto("http://localhost:8765" + path, { waitUntil: "load" }); await p.mouse.wheel(0, 200); await p.waitForTimeout(2500);
    await p.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); });   // حارس «الوصول الآلي» يغطي الصفحة في الاختبارات
    p._errs = errs; return p;
  }

  /* ── 1) نموذج المنتج ── */
  let p = await open("/p/anti-acne/");
  ok("الملف addmore.js حُمِّل وقاعدة extra_fixed مفعّلة", await p.evaluate(() => !!window.AddMore && AddMore.amount() === 200), await p.evaluate(() => ({ am: !!window.AddMore, rules: AutoDisc.rules })));
  const box = p.locator("#order-form .am-box, .am-box").first();
  await box.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  ok("الشريط ظاهر قبل تأكيد الطلب بنص العرض", await box.isVisible() && /تخفيض\s*200/.test(await box.innerText()), await box.innerText().catch(() => ""));
  ok("الشريط يسبق مربع الإجمالي وزر التأكيد", await p.evaluate(() => { const a = document.querySelector(".am-box"), t = document.querySelector(".total-box"), s = document.querySelector("#order-form .btn-order"); return !!(a && t && s && (a.compareDocumentPosition(t) & 4) && (a.compareDocumentPosition(s) & 4)); }));
  await box.scrollIntoViewIfNeeded(); if (OUT) await p.screenshot({ path: OUT + "/1-banner.png" });
  const base = await p.evaluate(() => { const w = document.getElementById("wilaya"); const o = [...w.options].find(x => x.value); w.value = o.value; w.dispatchEvent(new Event("change", { bubbles: true })); return o.value; }); await p.waitForTimeout(400);
  await p.evaluate(() => { const s = document.getElementById("commune"); const o = [...s.options].filter(x => x.value)[0]; if (o) { s.value = o.value; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await p.waitForTimeout(500);
  const g0 = num(await p.locator("#grand").innerText()), fee0 = num(await p.locator("#fee").innerText());

  await p.locator(".am-box .am-btn").first().click();
  const ov = p.locator("#am-ov"); await ov.waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
  const cards = await p.evaluate(() => [...document.querySelectorAll("#am-ov .am-card")].map(c => ({ s: c.dataset.s, t: (c.querySelector(".am-t") || {}).textContent, img: !!(c.querySelector("img") || {}).src, p: (c.querySelector(".am-p") || {}).textContent })));
  ok("النافذة تعرض منتجات بالصورة والاسم والسعر", cards.length >= 5 && cards.every(c => c.t && c.img && /\d/.test(c.p)), cards.slice(0, 3));
  ok("المنتج الحالي (anti-acne) غير موجود في القائمة", !cards.some(c => c.s === "anti-acne"));
  ok("لا منتج نافد/رقمي/متغيّر في القائمة", await p.evaluate(() => [...document.querySelectorAll("#am-ov .am-card")].every(c => { const q = PRODUCTS.find(x => x.slug === c.dataset.s); return q && !isOutOfStock(q) && !q.digital && productType(q) === "simple"; })));
  ok("السعر المعروض في البطاقة = سعر المنتج − 200 والأصلي مشطوب", await p.evaluate(() => { const c = document.querySelector("#am-ov .am-card"), q = PRODUCTS.find(x => x.slug === c.dataset.s); const p = c.querySelector(".am-p"); return num(p.firstChild.textContent) === Math.max(0, q.price - 200) && num(p.querySelector("s").textContent) === q.price; function num(s) { return Number(String(s).replace(/[^\d]/g, "")); } }));
  if (OUT) await p.screenshot({ path: OUT + "/2-picker.png" });
  const pick = [cards[0], cards[1]];
  for (const c of pick) await p.locator('#am-ov .am-card[data-s="' + c.s + '"]').click();
  ok("زر التأكيد يعرض عدد المختار (2)", /\(2\)/.test(await p.locator("#am-ov .am-ok").innerText()));
  await p.locator("#am-ov .am-ok").click(); await p.waitForTimeout(500);
  ok("النافذة أُغلقت", !(await p.locator("#am-ov").count()));
  const pr = c => p.evaluate(s => PRODUCTS.find(x => x.slug === s).price, c.s);
  const p1 = await pr(pick[0]), p2 = await pr(pick[1]);
  const sum = await p.locator(".am-box .am-sum").innerText();
  ok("الملخص: المنتجان وتخفيض 400 ومجموع المنتجات", /400/.test(sum) && /مجموع التخفيض/.test(sum) && (await p.locator(".am-box .am-row").count()) === 2, sum);
  await p.waitForTimeout(300);
  
  const g1 = num(await p.locator("#grand").innerText());
  ok("الإجمالي ارتفع بمجموع المنتجين ناقص 400 تماماً", g1 === g0 + p1 + p2 - 400, { g0, g1, p1, p2, fee0 });
  const bt = num(await p.locator("#btn-total").innerText()); ok("زر التأكيد يعرض الإجمالي نفسه", bt === g1, { bt, g1 });
  if (OUT) { await p.locator(".am-box").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/3-summary.png" }); }
  // إزالة منتج → خصم 200 فقط
  await p.locator('.am-box .am-x[data-r="' + pick[1].s + '"]').click(); await p.waitForTimeout(300);
  const g2 = num(await p.locator("#grand").innerText());
  ok("إزالة منتج: الخصم يصبح 200 والإجمالي يتبع", g2 === g0 + p1 - 200 && /200/.test(await p.locator(".am-box .am-sum .am-d").innerText()), { g2, expect: g0 + p1 - 200 });
  // أعد الاختيار من النافذة (المختار سابقاً يبقى مُعلَّماً)
  await p.locator(".am-box .am-btn").click(); await p.locator("#am-ov").waitFor({ state: "visible" });
  ok("إعادة الفتح تُبقي المنتج المختار معلَّماً", await p.locator('#am-ov .am-card.on[data-s="' + pick[0].s + '"]').count() === 1);
  await p.locator('#am-ov .am-card[data-s="' + pick[1].s + '"]').click(); await p.locator("#am-ov .am-ok").click(); await p.waitForTimeout(300);

  // إرسال الطلب وفحص ما يُسجَّل
  if (await p.evaluate(() => (typeof OrderSteps !== "undefined" && !!OrderSteps.state.on && OrderSteps.state.step === 1))) { await p.evaluate(() => OrderSteps.state.next.click()); await p.waitForTimeout(500); }   // نموذج بمرحلتين: المرحلة 2 فيها الاسم والهاتف
  await p.fill("#name", "اختبار تلقائي"); await p.fill("#phone", "0551234567");
  await p.evaluate(() => { window.__cap = null; Guard.active = () => false; API.submitOrder = o => { window.__cap = JSON.parse(JSON.stringify(o)); return Promise.resolve({ ok: true }); }; window.open = () => ({ close() {}, location: {} }); });
  await p.evaluate(() => document.querySelector("#order-form .btn-order").click()); await p.waitForTimeout(1500);
  const o = await p.evaluate(() => window.__cap);
  ok("الطلب سُجِّل", !!o, await p.evaluate(() => ({ toast: (document.querySelector(".toast,#toast") || {}).textContent, bad: [...document.querySelectorAll(".fe-bad")].map(e => e.id) })));
  if (o) {
    ok("ثلاثة بنود: الأساسي + المنتجان", o.items.length === 3 && o.items[1].slug === pick[0].s && o.items[2].slug === pick[1].s, o.items.map(i => i.slug));
    ok("سعر كل منتج إضافي في الطلب = سعره − 200", o.items[1].price === p1 - 200 && o.items[2].price === p2 - 200, o.items.map(i => i.price));
    ok("المجموع الفرعي = العرض + الإضافيين بعد التخفيض", o.subtotal === (o.items[0].price * o.items[0].qty) + (p1 - 200) + (p2 - 200), { st: o.subtotal });
    ok("الإجمالي المسجَّل = الإجمالي المعروض", o.total === g1, { t: o.total, g1 });
    ok("إجمالي الطلب = المجموع الفرعي + التوصيل", o.total === o.subtotal + o.fee, { t: o.total, st: o.subtotal, fee: o.fee });
    ok("سطر «تخفيض المنتجات الإضافية» في ملاحظات الطلب", /400/.test(o.extra["🎁 تخفيض المنتجات الإضافية"] || "") , o.extra);
  }
  ok("لا أخطاء JS في الصفحة", p._errs.length === 0, p._errs);
  await p.context().close();

  /* ── 2) منتج واحد فقط: لا خصم ولا ملخص ── */
  p = await open("/p/anti-acne/");
  await p.locator(".am-box").first().waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  ok("بلا اختيار: لا صفوف ولا ملخص خصم", (await p.locator(".am-box .am-row").count()) === 0 && (await p.locator(".am-box .am-sum").count()) === 0);
  await p.context().close();

  /* ── 3) السلة ── */
  p = await open("/shop.html");
  const hasCart = await p.evaluate(() => !!document.getElementById("cart-items"));
  ok("صفحة فيها السلة (cart-items)", hasCart);
  if (hasCart) {
    await p.evaluate(() => { localStorage.setItem("alyssum_cart_v1", JSON.stringify([{ slug: "anti-acne", qty: 1, price: PRODUCTS.find(x => x.slug === "anti-acne").price }])); Cart.render(); }); await p.waitForTimeout(600);
    const cb = p.locator("#am-cartbox"); await cb.waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
    ok("شريط السلة موجود بنص العرض", /تخفيض\s*200/.test(await cb.innerText().catch(() => "")), await cb.innerText().catch(() => ""));
    const t0 = num(await p.evaluate(() => document.getElementById("cart-total").textContent));
    await p.evaluate(() => { document.getElementById("drawer").classList.add("open"); const bg = document.getElementById("bg"); if (bg) bg.classList.add("open"); }); await p.waitForTimeout(500);   // فتح درج السلة كما يفعل الزر
    await p.locator("#am-cartbox .am-btn").evaluate(b => b.click()); await p.locator("#am-ov").waitFor({ state: "visible", timeout: 4000 }).catch(() => {});
    const cc = await p.evaluate(() => [...document.querySelectorAll("#am-ov .am-card")].map(c => c.dataset.s));
    ok("نافذة السلة تستثني ما فيها أصلاً", !cc.includes("anti-acne") && cc.length >= 5, cc.length);
    await p.locator('#am-ov .am-card[data-s="' + cc[0] + '"]').evaluate(b => b.click()); await p.locator('#am-ov .am-card[data-s="' + cc[1] + '"]').evaluate(b => b.click());
    await p.locator("#am-ov .am-ok").evaluate(b => b.click()); await p.waitForTimeout(600);
    const q1 = await p.evaluate(s => PRODUCTS.find(x => x.slug === s).price, cc[0]), q2 = await p.evaluate(s => PRODUCTS.find(x => x.slug === s).price, cc[1]);
    const t1 = num(await p.evaluate(() => document.getElementById("cart-total").textContent));
    const feeNow = num(await p.evaluate(() => document.getElementById("cart-fee") ? document.getElementById("cart-fee").textContent : "0"));
    ok("أُضيف المنتجان إلى السلة", (await p.evaluate(() => Cart.all().length)) === 3);
    ok("إجمالي السلة ينقص 400 عن مجموع الأسعار", t1 - t0 === q1 + q2 - 400 + (0), { t0, t1, q1, q2, feeNow });
    ok("سطر الخصم التلقائي ظاهر (خصم 400)", /400/.test(await p.evaluate(() => (document.getElementById("cart-auto-disc-msg") || {}).textContent || "")), await p.evaluate(() => (document.getElementById("cart-auto-disc-msg") || {}).textContent));
    ok("شريط السلة يعرض «تخفيضك الحالي» 400", /400/.test(await cb.innerText()), await cb.innerText());
    await p.evaluate(() => { const d = document.getElementById("drawer"); d.scrollTop = d.scrollHeight; }); await p.waitForTimeout(300); if (OUT) await p.screenshot({ path: OUT + "/4-cart.png" });
  }
  ok("لا أخطاء JS في السلة", p._errs.length === 0, p._errs);
  await p.context().close();

  /* ── 3ب) نموذج مضمَّن في صفحة هبوط (order-embed.html?embed=1): الاختيار «في الصفحة» لأن قاعدة التضمين تُخفي أي نافذة في body ── */
  p = await open("/order-embed.html?p=anti-acne&embed=1");
  await p.locator(".am-box").first().waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  ok("المضمَّن: الشريط ظاهر", await p.locator(".am-box").first().isVisible());
  await p.evaluate(() => { const w = document.getElementById("wilaya"); const o = [...w.options].find(x => x.value); w.value = o.value; w.dispatchEvent(new Event("change", { bubbles: true })); }); await p.waitForTimeout(400);
  const eg0 = num(await p.locator("#grand").innerText());
  await p.locator(".am-box .am-btn").first().click(); await p.waitForTimeout(600);
  ok("المضمَّن: لوحة الاختيار ظاهرة داخل الصفحة (لا نافذة مخفية)", await p.locator(".am-box #am-ov .am-card").first().isVisible() && (await p.locator("body > #am-ov").count()) === 0);
  const ec = await p.evaluate(() => [...document.querySelectorAll("#am-ov .am-card")].map(c => c.dataset.s));
  await p.locator('#am-ov .am-card[data-s="' + ec[0] + '"]').click(); await p.locator('#am-ov .am-card[data-s="' + ec[1] + '"]').click();
  await p.evaluate(() => { document.getElementById("wilaya").dispatchEvent(new Event("change", { bubbles: true })); }); await p.waitForTimeout(300);   // تحديث النموذج أثناء فتح اللوحة لا يمسحها
  ok("المضمَّن: تحديث النموذج أثناء الاختيار لا يُغلق اللوحة", (await p.locator("#am-ov .am-card.on").count()) === 2);
  await p.locator("#am-ov .am-ok").click(); await p.waitForTimeout(500);
  const e1 = await p.evaluate(s => PRODUCTS.find(x => x.slug === s).price, ec[0]), e2 = await p.evaluate(s => PRODUCTS.find(x => x.slug === s).price, ec[1]);
  const eg1 = num(await p.locator("#grand").innerText());
  ok("المضمَّن: الإجمالي = السابق + المنتجين − 400", eg1 === eg0 + e1 + e2 - 400, { eg0, eg1, e1, e2 });
  ok("المضمَّن: لا أخطاء JS", p._errs.length === 0, p._errs);
  await p.context().close();

  /* ── 4) بلا قاعدة: لا يظهر شيء ── */
  const c4 = await b.newContext({ ...devices["iPhone 13"] }), p4 = await c4.newPage();
  await p4.route(/assets\/data\/autodisc\.json/, r => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await p4.addInitScript(() => { try { Object.defineProperty(navigator, "webdriver", { get: () => false }); } catch (e) {} });
  await p4.goto("http://localhost:8765/p/anti-acne/", { waitUntil: "load" }); await p4.mouse.wheel(0, 200); await p4.waitForTimeout(2500);
  ok("بلا قاعدة extra_fixed: لا شريط ولا نافذة", (await p4.evaluate(() => !!window.AddMore)) && (await p4.locator(".am-box:not([hidden])").count()) === 0);
  await c4.close();

  /* ── 5) نسبة مئوية (mode=percent) من إعدادات نموذج الطلب: الشريط والقائمة والملخص والإجمالي ── */
  {
    const c5 = await b.newContext({ ...devices["iPhone 13"] }), p5 = await c5.newPage(), errs5 = [];
    p5.on("pageerror", e => errs5.push(String(e)));
    await p5.route(/supabase\.co|script\.google\.com|\/functions\/v1\/|googletagmanager|facebook|tiktok/, r => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await p5.route(/assets\/data\/autodisc\.json/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "extra200", kind: "extra_fixed", mode: "percent", value: 20, stack: true, active: true, name: "x" }]) }));
    await p5.addInitScript(() => { try { Object.defineProperty(navigator, "webdriver", { get: () => false }); } catch (e) {} });
    await p5.goto("http://localhost:8765/order-embed.html?p=anti-acne&embed=1", { waitUntil: "load" }); await p5.waitForTimeout(2500);
    await p5.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); const w = document.getElementById("wilaya"); const o = [...w.options].find(x => x.value); w.value = o.value; w.dispatchEvent(new Event("change", { bubbles: true })); }); await p5.waitForTimeout(500);
    ok("نسبة: الشريط يقول 20% عن كل منتج إضافي", /تخفيض 20% عن كل منتج إضافي/.test(await p5.locator(".am-ttl").first().innerText()), await p5.locator(".am-ttl").first().innerText());
    const g0 = num(await p5.locator("#grand").innerText());
    await p5.locator(".am-box .am-btn").first().click(); await p5.waitForTimeout(500);
    const k = await p5.evaluate(() => [...document.querySelectorAll("#am-ov .am-card")].map(c => ({ s: c.dataset.s, txt: c.innerText })));
    const pr = await p5.evaluate(arr => arr.map(s => PRODUCTS.find(x => x.slug === s).price), k.slice(0, 2).map(x => x.s));
    ok("نسبة: سعر البطاقة بعد 20%", num(((k[0].txt.split("\n").find(t => /دج|DA/.test(t)) || "").split(/دج|DA/)[0])) === pr[0] - Math.round(pr[0] * 0.2), k[0].txt);
    await p5.locator('#am-ov .am-card[data-s="' + k[0].s + '"]').click(); await p5.locator('#am-ov .am-card[data-s="' + k[1].s + '"]').click(); await p5.locator("#am-ov .am-ok").click(); await p5.waitForTimeout(500);
    const sum = await p5.locator(".am-sum").innerText();
    ok("نسبة: الملخص يعرض (2 × 20%)", /2 × 20%/.test(sum), sum);
    const exp = Math.round(pr[0] * 0.2) + Math.round(pr[1] * 0.2), g1 = num(await p5.locator("#grand").innerText());
    ok("نسبة: الإجمالي = السابق + المنتجين − مجموع النسب", g1 === g0 + pr[0] + pr[1] - exp, { g0, g1, pr, exp });
    ok("نسبة: لا أخطاء JS", errs5.length === 0, errs5);
    await c5.close();
  }

  /* ── 6) إعداد الصفحة (oc.xd من عنصر «نموذج الطلب» في المطوّر) يتقدّم على إعداد المتجر ── */
  async function embedWith(rules, xd) {
    const c = await b.newContext({ ...devices["iPhone 13"] }), pg = await c.newPage(), er = [];
    pg.on("pageerror", e => er.push(String(e)));
    await pg.route(/supabase\.co|script\.google\.com|\/functions\/v1\/|googletagmanager|facebook|tiktok/, r => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await pg.route(/assets\/data\/autodisc\.json/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rules) }));
    await pg.addInitScript(() => { try { Object.defineProperty(navigator, "webdriver", { get: () => false }); } catch (e) {} });
    await pg.goto("http://localhost:8765/order-embed.html?p=anti-acne&embed=1" + (xd ? "&oc=" + encodeURIComponent(JSON.stringify({ xd })) : ""), { waitUntil: "load" }); await pg.waitForTimeout(2500);
    pg._c = c; pg._er = er; return pg;
  }
  const R200 = [{ id: "extra200", kind: "extra_fixed", value: 200, stack: true, active: true, name: "x" }];
  { const q = await embedWith(R200, { on: false });
    ok("الصفحة: معطّل في هذه الصفحة رغم تفعيله في المتجر", (await q.locator(".am-box:not([hidden])").count()) === 0 && (await q.evaluate(() => AddMore.amount())) === 0);
    await q._c.close(); }
  { const q = await embedWith([], { on: true, m: "percent", v: 25 });
    ok("الصفحة: مفعّل لهذه الصفحة فقط (المتجر بلا قاعدة) بنسبة 25%", /تخفيض 25% عن كل منتج إضافي/.test(await q.locator(".am-ttl").first().innerText()), await q.locator(".am-ttl").first().innerText());
    ok("الصفحة: الحساب بنسبة 25% فعلاً", await q.evaluate(() => AddMore.calc([{ slug: "a", qty: 1, price: 1000 }, { slug: "b", qty: 1, price: 800 }]).discount) === 200);
    ok("الصفحة: لا أخطاء JS", q._er.length === 0, q._er); await q._c.close(); }
  { const q = await embedWith(R200, { on: true, m: "percent" });
    ok("الصفحة: تبديل النوع إلى نسبة بلا قيمة = 10% (لا تُستعمل 200 كنسبة)", await q.evaluate(() => AddMore.amount() === 10 && AddMore.calc([{ slug: "a", qty: 1, price: 1000 }, { slug: "b", qty: 1, price: 800 }]).discount === 80));
    await q._c.close(); }
  { const q = await embedWith(R200, { on: true, m: "fixed", v: 350 });
    ok("الصفحة: مبلغ 350 يتقدّم على 200 للمتجر", await q.evaluate(() => AddMore.amount() === 350 && AddMore.calc([{ slug: "a", qty: 1, price: 1000 }, { slug: "b", qty: 1, price: 800 }]).discount === 350));
    await q._c.close(); }
  { const q = await embedWith(R200, null);
    ok("بلا إعداد للصفحة: يبقى إعداد المتجر 200", await q.evaluate(() => AddMore.amount()) === 200);
    await q._c.close(); }

  console.log(`\nPASS=${pass} FAIL=${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})();
