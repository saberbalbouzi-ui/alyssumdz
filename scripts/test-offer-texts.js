/* نصوص العروض الثمانية في خانة واحدة (إضافة نموذج الطلب + المحرر): التخزين يبقى lo1..losp */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const c = await b.newContext({ ...devices["Pixel 7"], colorScheme: "dark" }), p = await c.newPage(); const errs = [];
  p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "dark"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000));
    AdminNav.app("checkout"); await new Promise(r => setTimeout(r, 4000));
    const o = {}, ta = document.querySelector('#tab-checkout textarea[data-of="lotx"]');
    o.hasTa = !!ta; o.oldInputs = ["lo1", "lo2", "lon", "lofr", "lou", "lov", "lof", "losp"].filter(k => document.querySelector('#tab-checkout [data-of="' + k + '"]')).length;
    o.text = ta ? ta.value : ""; o.lines = o.text.split("\n").length;
    ta.value = o.text.replace("قطعتان: قطعتان", "قطعتان: عرض الاثنين").replace("وفر: وفر", "وفر: ربحت"); 
    const d = Admin.ofdCollect(); o.d = { lo2: d.lo2, lov: d.lov, lo1: d.lo1, lotx: d.lotx }; const oc = Admin.ofdToOc(d); o.L = oc && oc.L;
    /* إعادة الرسم من الإعداد المحفوظ تُظهر القيم المعدَّلة في الخانة */
    Admin.checkout = Object.assign({}, Admin.checkout || {}, { ofd: d }); Admin.renderCheckoutSettings(); await new Promise(r => setTimeout(r, 300));
    o.again = document.querySelector('#tab-checkout textarea[data-of="lotx"]').value.split("\n").filter(l => /عرض الاثنين|ربحت/.test(l)).length;
    /* الاسترجاع الافتراضي */ Admin.ofdReset("co-of-a"); await new Promise(r => setTimeout(r, 300));
    o.afterReset = document.querySelector('#tab-checkout textarea[data-of="lotx"]').value === o.text;
    /* المحرر: lotx يُفكّ إلى L؛ والقديم lo* يعمل */
    const q = k => { const m = String(PB.ofParam(k) || "").match(/oc=([^&]+)/); return m ? JSON.parse(decodeURIComponent(m[1])).L || {} : {}; };
    o.pbNew = q({ fof: true, lotx: "قطعتان: X\nوفر: Y\nمجاناً: مجاناً داخل العرض" }); o.pbOld = q({ fof: true, lo2: "Z" });
    o.pbDefaultOnly = q({ fof: true, lotx: o.text });
    return o; });
  t("خانة واحدة بثمانية أسطر بدل ثمانية حقول", r.hasTa && r.oldInputs === 0 && r.lines === 8, r);
  t("تعديل سطرين يُحفظ في lo2 وlov فقط (والأسطر الافتراضية لا تُخزَّن)", r.d.lo2 === "عرض الاثنين" && r.d.lov === "ربحت" && !r.d.lo1 && !r.d.lotx, r.d);
  t("oc.L المشتق يحمل o2 وov كما يقرؤهما المتجر", r.L && r.L.o2 === "عرض الاثنين" && r.L.ov === "ربحت", r.L);
  t("إعادة الرسم من الإعداد المحفوظ تُظهر القيم المعدَّلة", r.again === 2, r.again);
  t("الاسترجاع الافتراضي يعيد النصوص الأصلية", r.afterReset === true, r.afterReset);
  t("المحرر: lotx يُفكّ إلى L (والسطر الافتراضي لا يُصدَّر)", r.pbNew.o2 === "X" && r.pbNew.ov === "Y" && !r.pbNew.of, r.pbNew);
  t("المحرر: lo2 القديم ما زال يعمل", r.pbOld.o2 === "Z", r.pbOld);
  t("المحرر: النص الافتراضي كله لا يُصدَّر شيئاً", Object.keys(r.pbDefaultOnly).length === 0, r.pbDefaultOnly);
  t("بلا أخطاء JS", errs.length === 0, errs);
  console.log(bad ? "FAIL=" + bad : "PASS"); await b.close(); process.exit(bad ? 1 : 0);
})();
