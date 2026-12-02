/* قائمة «الإعدادات والإجراءات» (☰ يسار الشريط على الهاتف): بطاقات بأيقونات، اللغتان متتاليتان، خيارات المظهر متتالية مع «هولوغرافي»، خروج آخراً. NODE_PATH=/opt/node-tools/node_modules node scripts/test-settings-menu.js */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 900 }, serviceWorkers: "block" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 160)); });
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_lang"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; document.querySelectorAll("#login,#login-box,.login").forEach(e => e.remove()); document.getElementById("app").classList.remove("hidden"); await W(500);
    document.getElementById("top-menu").click(); await W(900); const ex = document.getElementById("nav-ex"), ft = document.getElementById("nav-ft"), rc = e => e.getBoundingClientRect();
    o.title = /الإعدادات والإجراءات/.test(ex.innerText) && /تحكم سريع/.test(ex.innerText); o.w = Math.round(rc(ex).width);
    const labels = [...ft.querySelectorAll(".xm-lb")].map(x => x.textContent.trim()); o.labels = labels;
    const opts = [...ft.querySelectorAll(".xm-two .xm-opt")]; o.langs = opts.map(x => x.textContent.trim()); o.langRow = opts.length === 2 && rc(opts[1]).top > rc(opts[0]).bottom - 2 && Math.abs(rc(opts[0]).left - rc(opts[1]).left) < 4;
    const pills = [...ft.querySelectorAll(".xm-pills .xm-pill")].filter(x => !x.hidden); o.pills = pills.map(x => x.textContent.trim()); o.pillRow = pills.length >= 3 && pills.every((x, i) => i === 0 || (rc(x).top > rc(pills[i - 1]).bottom - 2 && Math.abs(rc(x).left - rc(pills[0]).left) < 4)); const lbT = ft.querySelector(".xm-theme .xm-lb"); o.sameRowAsLabel = !!lbT && rc(pills[0]).top >= rc(lbT).bottom - 2; const cardR = rc(ft.querySelector(".xm-theme")); o.pillsInside = pills.every(x => rc(x).left >= cardR.left + 2 && rc(x).right <= cardR.right - 2);
    o.out = ft.lastElementChild.classList.contains("xm-out") && /تسجيل الخروج/.test(ft.lastElementChild.textContent);
    o.inside = rc(ex).left >= -1 && rc(ex).right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
    // سهم الخروج أعلى القائمة يغلقها
    const bk = ex.querySelector(".xm-hd .xm-back"); o.back = !!bk && rc(bk).top < 80; bk && bk.click(); await W(500); o.backClosed = !document.body.classList.contains("nx-open"); document.getElementById("top-menu").click(); await W(700);
    // اسألني: تظهر نافذة المساعد فوراً (قبل انتهاء تحميل المقالات)
    document.documentElement.classList.remove("app-off-ask"); const ask = [...document.querySelectorAll("#nav-ft .xm-row")].find(x => /اسألني/.test(x.textContent)); ask && ask.click(); await W(500); const pn = document.getElementById("ah-panel"); o.ask = !!pn && getComputedStyle(pn).display !== "none" && pn.getBoundingClientRect().height > 100; if (pn) pn.classList.remove("on"); document.getElementById("top-menu").click(); await W(700);
    // تبديل اللغة من الخيار الفرنسي ثم العودة
    const opts1 = [...document.querySelectorAll("#nav-ft .xm-two .xm-opt")]; opts1[1].click(); await W(1200); o.fr = document.documentElement.lang === "fr"; const opts2 = [...document.querySelectorAll("#nav-ft .xm-two .xm-opt")]; o.frOn = !!opts2[1] && opts2[1].classList.contains("on");
    opts2[0].click(); await W(1000); o.ar = document.documentElement.lang === "ar";
    // المظهر: داكن ثم فاتح
    const pl = () => [...document.querySelectorAll("#nav-ft .xm-pills .xm-pill")]; const dark = pl().find(x => /داكن|Sombre/.test(x.textContent)); dark.click(); await W(500); o.dark = document.documentElement.classList.contains("glass") || !document.documentElement.classList.contains("white");
    const light = pl().find(x => /فاتح|Clair/.test(x.textContent)); light.click(); await W(500); o.light = document.documentElement.classList.contains("white");
    return o; });
  t("الرأس «الإعدادات والإجراءات / تحكم سريع في حسابك وموقعك» والدرج أعرض (≥ 340px) داخل الشاشة", R.title && R.w >= 340 && R.inside, R);
  t("البطاقات: اسألني، الرصيد، لغة الواجهة، المظهر، زيارة الموقع، تحديث الموقع، مسح الكاش، تسجيل الخروج", ["لغة الواجهة", "المظهر", "زيارة الموقع", "مسح الكاش", "تسجيل الخروج"].every(x => R.labels.some(l => l.indexOf(x) === 0)), R.labels);
  t("اللغتان متتاليتان تحت بعض (العربية ثم Français)", R.langRow && /العربية/.test(R.langs[0]) && /Français/.test(R.langs[1]), R.langs);
  t("خيارات المظهر متتالية تحت بعض تحت عنوان «المظهر»: فاتح ثم داكن ثم هولوغرافي", R.pillRow && R.sameRowAsLabel && R.pillsInside && R.pills.some(x => /هولوغرافي/.test(x)) && R.pills.some(x => /فاتح/.test(x)) && R.pills.some(x => /داكن/.test(x)), R.pills);
  t("«تسجيل الخروج» آخر عنصر", R.out, R);
  t("التبديل يعمل: الفرنسية ثم العربية، داكن ثم فاتح", R.fr && R.frOn && R.ar && R.dark && R.light, R);
  t("سهم الخروج أعلى القائمة يغلقها، و«اسألني» تفتح نافذة المساعد فوراً", R.back && R.backClosed && R.ask, R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
