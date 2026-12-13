/* الرئيسية على الهاتف: تبديل الفترة (اليوم/7 أيام/30) لا يُكبِّر الأزرار ولا الشريط العلوي لصفحة الرئيسية ولا يقفز بها. السبب القديم: scrollkeep يثبّت min-height أثناء إعادة الرسم و#ahome شبكة فتتمدّد صفوفها فتتضخّم الأزرار ثم تنكمش.
   python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-home-period-stable.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: "block" }), p = await cx.newPage();
  let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : "   ← " + (typeof x === "string" ? x : JSON.stringify(x)))); };
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  await p.evaluate(() => { window.toast = () => { }; Admin.orders = []; try { Admin.tab("home"); } catch (e) { } AdminHome.S.days = 1; AdminHome.render(); const l = document.getElementById("login"); if (l) l.style.display = "none"; const a = document.getElementById("app"); a.classList.remove("hide", "hidden"); a.style.display = "block"; const t = document.getElementById("tab-home"); t.classList.remove("hide"); t.style.display = "block"; });
  await p.waitForTimeout(1500);
  const snap = () => p.evaluate(() => { const q = s => [...document.querySelectorAll("#ahome " + s)].map(e => Math.round(e.getBoundingClientRect().height)).join(","); return { nav: q(".ah-nav"), nc: q(".ah-nc"), quick: q(".ah-quick .ah-btn"), hd: q(".ah-hd"), y: Math.round(scrollY) }; });
  ok("#ahome لا تمدّد صفوف الشبكة (align-content:start)", await p.evaluate(() => getComputedStyle(document.getElementById("ahome")).alignContent) === "start");
  await p.evaluate(() => window.scrollTo(0, 300)); await p.waitForTimeout(200);
  for (const d of [7, 30, 1]) {
    const before = await snap(); await p.tap('#ahome [data-d="' + d + '"]'); await p.waitForTimeout(300); const early = await snap(); await p.waitForTimeout(2300); const late = await snap();
    ok("فترة " + d + ": أزرار الأقسام والشريط والأزرار السريعة لا تتغيّر بعد إعادة الرسم (300ms ثم 2.6ث)", early.nav === late.nav && early.nc === late.nc && early.quick === late.quick && early.hd === late.hd, { early, late });
    ok("فترة " + d + ": الحجم نفسه قبل النقر وبعده", before.nc === early.nc && before.quick === early.quick, { before, early });
    ok("فترة " + d + ": التمرير لا يقفز", Math.abs(early.y - before.y) <= 2 && Math.abs(late.y - before.y) <= 2, { before: before.y, early: early.y, late: late.y });
  }
  const realErrs = errs.filter(e => !/serviceWorker/.test(e)); ok("لا أخطاء JS", realErrs.length === 0, realErrs.slice(0, 2).join(" | "));
  await b.close(); console.log(`\nPASS=${pass} FAIL=${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(3); });
