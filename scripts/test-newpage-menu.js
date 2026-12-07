/* الصفحات: قائمة «＋ صفحة جديدة» (صفحة ويب / صورة إشهارية / استعمال قالب / استيراد قالب). NODE_PATH=/opt/node-tools/node_modules node scripts/test-newpage-menu.js */
const { chromium } = require("playwright"); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : "  " + JSON.stringify(x))); if (!ok) bad++; };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 420, height: 900 } }); const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis|fonts\.gstatic/, r => r.abort()); await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const w = m => new Promise(r => setTimeout(r, m)), o = {}, $ = id => document.getElementById(id), vis = e => !!e && getComputedStyle(e).display !== "none" && !e.hidden;
    $("app").classList.remove("hidden"); Admin.tab("builder", null); await w(900); $("tab-builder").classList.remove("hidden"); $("pb-web").classList.remove("hidden");
    o.closed0 = !vis($("pbx-nmenu")); o.oldImport = ![...document.querySelectorAll("#pb-web .search-bar button")].some(b => /استيراد صفحة/.test(b.textContent));
    $("pbx-nbtn").click(); await w(100); o.open = vis($("pbx-nmenu")); o.items = [...$("pbx-nmenu").querySelectorAll("button b")].map(e => e.textContent);
    const rr = $("pbx-nmenu").getBoundingClientRect(); o.inView = rr.left >= 0 && rr.right <= innerWidth + 1; o.bg = getComputedStyle($("pbx-nmenu")).backgroundColor; o.aria = $("pbx-nbtn").getAttribute("aria-expanded");
    document.body.click(); await w(50); o.outside = !vis($("pbx-nmenu"));
    /* صفحة ويب */
    $("pbx-nbtn").click(); await w(50); $("pbx-nmenu").querySelectorAll("button")[0].click(); await w(300);
    o.webTitle = (document.querySelector("#pbnp h3") || {}).textContent; o.webType = !!document.querySelector("#pbnp .np-t").offsetParent; o.webMenuClosed = !vis($("pbx-nmenu")); o.webSize = vis(document.getElementById("np-sz"));
    document.querySelector('#pbnp [data-np="x"]').click(); await w(100);
    /* صورة إشهارية */
    $("pbx-nbtn").click(); await w(50); $("pbx-nmenu").querySelectorAll("button")[1].click(); await w(300);
    o.adTitle = (document.querySelector("#pbnp h3") || {}).textContent; o.adSize = vis(document.getElementById("np-sz")); o.adTypeHidden = !document.querySelector("#pbnp .np-t").offsetParent;
    document.querySelector('#pbnp [data-np="x"]').click(); await w(100);
    /* استعمال قالب */
    $("pbx-nbtn").click(); await w(50); $("pbx-nmenu").querySelectorAll("button")[2].click(); await w(800);
    o.tpl = !$("tab-tpl").classList.contains("hidden");
    /* استيراد قالب: ينشئ مدخل ملف ويضغطه */
    Admin.tab("builder", null); await w(300); let clicked = 0; const oc = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === "file") clicked++; };
    $("pbx-nbtn").click(); await w(50); $("pbx-nmenu").querySelectorAll("button")[3].click(); await w(100); HTMLInputElement.prototype.click = oc; o.file = clicked;
    return o;
  });
  t("القائمة مغلقة أولاً ولا زر «استيراد صفحة» قديم", R.closed0 && R.oldImport, R);
  t("تفتح بأربعة خيارات بالترتيب", R.open && R.items.join("|") === "صفحة ويب|صورة إشهارية|استعمال قالب|استيراد قالب" && R.aria === "true", [R.open, R.items, R.aria]);
  t("خلفية القائمة معتمة", !/rgba\(.*,\s*0(\.\d+)?\)$/.test(R.bg) && R.bg !== "rgba(0, 0, 0, 0)", R.bg);
  t("القائمة داخل الشاشة (لا تُقصّ على الهاتف)", R.inView, R.inView);
  t("تُغلق بالنقر خارجها", R.outside, R.outside);
  t("«صفحة ويب»: نافذة بعنوانها ودون اختيار النوع ودون خيارات المقاس", /صفحة ويب جديدة/.test(R.webTitle) && !R.webType && !R.webSize && R.webMenuClosed, [R.webTitle, R.webType, R.webSize]);
  t("«صورة إشهارية»: نافذة المقاس مفتوحة دون اختيار النوع", /صورة إشهارية جديدة/.test(R.adTitle) && R.adSize && R.adTypeHidden, [R.adTitle, R.adSize, R.adTypeHidden]);
  t("«استعمال قالب» يفتح مكتبة القوالب", R.tpl, R.tpl);
  t("«استيراد قالب» يفتح منتقي ملفات الجهاز", R.file === 1, R.file);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAILED " + bad : "ALL OK"); process.exit(bad ? 1 : 0);
})();
