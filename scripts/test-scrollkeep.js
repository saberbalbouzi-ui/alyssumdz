/* منع قفز الصفحة عند إعادة رسم قسم (innerHTML) — عام لكل اللوحة. NODE_PATH=/opt/node-tools/node_modules node scripts/test-scrollkeep.js */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 430, height: 800 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => { try {
    const W = ms => new Promise(r => setTimeout(r, ms)), o = {};
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    document.querySelectorAll("[id^=tab-]").forEach(x => x.classList.add("hidden")); window.__admTabAt = 0;
    const host = document.createElement("div"); host.id = "zzhost"; document.getElementById("app").appendChild(host);
    const tall = n => '<div style="height:' + n + 'px;background:#ddd">x</div><div class="sc" style="height:100px;overflow:auto"><div style="height:400px">in</div></div>';
    host.innerHTML = tall(3000); await W(50); window.scrollTo(0, 1200); await W(100); o.y0 = Math.round(scrollY);
    const sc = host.querySelector(".sc"); sc.scrollTop = 150;
    host.innerHTML = ""; await W(300);                 /* رسم بخطوتين: هيكل فارغ ثم بيانات متأخرة */
    o.yMid = Math.round(scrollY);
    host.innerHTML = tall(3000); await W(100); o.y1 = Math.round(scrollY); host.querySelector(".sc").scrollTop = 150; host.innerHTML = tall(3000); await W(50); o.inner = host.querySelector(".sc").scrollTop;
    await W(1500); o.minH = host.style.minHeight;
    /* انتقال قسم قبل لحظات: لا استعادة */
    window.__admTabAt = Date.now(); host.innerHTML = '<div style="height:200px">y</div>'; await W(50); o.afterTab = Math.round(scrollY); o.minAfterTab = host.style.minHeight;
    return o; } catch (e) { return { fatal: String(e) }; } });
  console.log(JSON.stringify(R));
  t("الصفحة تبقى في موضعها بعد إفراغ الحاوية (الخطوة الأولى)", R.y0 > 1000 && Math.abs(R.yMid - R.y0) <= 12, R);
  t("وتبقى بعد وصول البيانات المتأخرة", Math.abs(R.y1 - R.y0) <= 12, R);
  t("قائمة التمرير الداخلية تحفظ موضعها", R.inner === 150, R);
  t("التثبيت يُرفع بعد المهلة", R.minH === "", R);
  t("بعد انتقال قسم لا يُثبَّت الارتفاع", R.minAfterTab === "", R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); process.exit(bad ? 1 : 0);
})();
