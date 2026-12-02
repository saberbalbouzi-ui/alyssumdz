/* شعار الموقع في «إعدادات الموقع ← هوية الموقع»: رفع وتحويل تلقائي إلى WebP، قياسات العرض/الارتفاع، معاينة ونسبة، نشر theme.json بالشعار دون المساس ببقية المظهر. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), p = await c.newPage(); const errs = []; p.on("pageerror", e => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 140)); });
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; document.getElementById("app").classList.remove("hidden"); window.__ts = []; window.toast = m => window.__ts.push(String(m));
    const puts = []; GH.cfg = () => ({ token: "x", owner: "o", repo: "r" }); GH.putFile = async (path, b64, sha, msg) => { puts.push({ path, txt: /\.html$/.test(path) ? decodeURIComponent(escape(atob(b64))) : "", len: b64.length, json: /\.json$/.test(path) ? JSON.parse(decodeURIComponent(escape(atob(b64)))) : null }); return { content: { sha: "s" + puts.length } }; };
    const IDX = '<html><head><title>قديم</title><meta name="description" content="وصف قديم"><meta property="og:image" content="https://x.com/old.webp"><meta property="og:title" content="قديم"></head></html>'; GH.getFile = async p => { if (p === "index.html") return { sha: "i0", content: btoa(unescape(encodeURIComponent(IDX))) }; throw new Error("404"); };
    Admin.theme = { fontFamily: "Cairo", colors: { bg: "#fff" } }; Admin.themeSha = "s0";
    Admin.tab("store"); await W(2500); try { AdminStores.tog("cur"); } catch (e) { } await W(800);
    o.card = !!document.getElementById("stp-lg-h") && !!document.getElementById("stp-lg-w") && !!document.querySelector("#stp-lg-prev input[type=file]");
    o.noLogoPreview = (!!document.querySelector("#stp-lg-prev .mys-ph") && !document.querySelector("#stp-lg-prev img"));
    // صورة PNG شفافة 600×150
    const cv = document.createElement("canvas"); cv.width = 600; cv.height = 150; const x = cv.getContext("2d"); x.fillStyle = "#e11"; x.fillRect(0, 0, 600, 150);
    const png = await new Promise(r => cv.toBlob(r, "image/png")), file = new File([png], "logo.png", { type: "image/png" });
    await AdminStores.logoFile({ files: [file], value: "x" }); await W(500);
    { const c2 = document.createElement("canvas"); c2.width = 1000; c2.height = 1000; const x2 = c2.getContext("2d"); x2.fillStyle = "#124"; x2.fillRect(300, 400, 400, 200); const p2 = await new Promise(r => c2.toBlob(r, "image/png")); await AdminStores.logoFile({ files: [new File([p2], "padded.png", { type: "image/png" })], value: "x" }); await W(500);
      const m = /(\d+)×(\d+)/.exec(document.getElementById("stp-lg-info").textContent || ""); o.trim = m ? [+m[1], +m[2]] : null; Admin.theme.logo = Object.assign({}, Admin.theme.logo); }
    await AdminStores.logoFile({ files: [file], value: "x" }); await W(500);
    const lp = puts.find(q => /assets\/img\/logo\/logo-\d+\.webp$/.test(q.path)); o.webp = !!lp; o.logo = JSON.parse(JSON.stringify(Admin.theme.logo || {}));
    { const n0 = puts.length; await AdminStores.favFile({ files: [file], value: "x" }); await W(500); o.fav = puts.slice(n0).map(q => q.path); }
    o.blobLogo = /^blob:/.test((document.querySelector("#stp-lg-prev img") || {}).src || "");
    await AdminStores.ogFile({ files: [file], value: "x" }); await W(500); o.blobOg = /^blob:/.test((document.querySelector("#stp-og-prev-i img") || {}).src || ""); o.ogSaved = /^assets\/img\/og\/og-\d+\.webp$/.test((Admin.theme || {}).ogImage || "");
    o.preview = !!document.querySelector("#stp-lg-prev img"); o.info = document.getElementById("stp-lg-info").textContent;
    o.autoW = document.getElementById("stp-lg-w").value;
    // تغيير الارتفاع
    const h = document.getElementById("stp-lg-h"); h.value = "60"; h.dispatchEvent(new Event("input", { bubbles: true })); await W(200); o.h60 = Admin.theme.logo.height;
    AdminStores.logoFit(); await W(200); o.fitW = Admin.theme.logo.width;
    o.oldInputs = [document.getElementById("th-logo-height").value, document.getElementById("th-logo-width").value];
    o.dirty = !document.getElementById("stp-dirty").hidden;
    await AdminStores.save(); await W(800);
    o.ts = window.__ts.slice(-6);
    o.idx = (puts.filter(q => q.path === "index.html").pop() || {}).txt || "";
    const tj = puts.filter(q => q.path === "assets/data/theme.json").pop(); o.pub = tj && tj.json; o.dirtyAfter = !!(window.AdminStores && 0);
    // إزالة
    AdminStores.logoClear(); await W(200); o.cleared = !Admin.theme.logo && (!!document.querySelector("#stp-lg-prev .mys-ph") && !document.querySelector("#stp-lg-prev img"));
    return o;
  });
  t("بطاقة الشعار في هوية الموقع: رفع + ارتفاع + عرض", R.card, R); t("بلا شعار: يظهر اسم المتجر في المعاينة", R.noLogoPreview, R);
  t("الرفع يحوّل إلى WebP تلقائياً في assets/img/logo", R.webp, R); t("الأيقونة: تُكتب في favicon وapple-touch-icon وicon-192 وicon-512", ["assets/img/favicon.png", "assets/img/apple-touch-icon.png", "assets/img/icon-192.png", "assets/img/icon-512.png"].every(x => (R.fav || []).includes(x)), R); t("صورة مرفوعة للتوّ تظهر فوراً (نسخة محلية) قبل اكتمال النشر: الشعار وصورة المشاركة", R.blobLogo && R.blobOg && R.ogSaved, R); t("قصّ هوامش الشعار الفارغة قبل الرفع (صورة 1000×1000 بمحتوى 400×200 تُرفع نحو 424×224)", R.trim && R.trim[0] <= 460 && R.trim[1] <= 260 && R.trim[0] >= 400, R); t("المعاينة والنسبة تظهران بعد الرفع", R.preview && /4\.0:1/.test(R.info), R);
  t("العرض يُضبط تلقائياً بنسبة الصورة (46×4=184)", R.logo.height === "46px" && R.logo.width === "184px" && R.autoW === "184", R);
  t("تغيير الارتفاع ثم «ضبط العرض» (60→240)", R.h60 === "60px" && R.fitW === "240px", R); t("حقول تبويب المظهر القديمة تتزامن", R.oldInputs[0] === "60px" && R.oldInputs[1] === "240px", R);
  t("«تعديلات غير محفوظة» بعد التغيير", R.dirty, R);
  t("الحفظ ينشر الشعار والقياسات في theme.json ويبقي الخطوط والألوان", R.pub && R.pub.logo && /^assets\/img\/logo\/logo-\d+\.webp$/.test(R.pub.logo.url) && R.pub.logo.height === "60px" && R.pub.logo.width === "240px" && R.pub.fontFamily === "Cairo" && R.pub.colors && R.pub.colors.bg === "#fff", R);
  t("الحفظ يكتب صورة المشاركة في وسوم الصفحة الرئيسية الثابتة (ما تقرؤه واتساب وفيسبوك) ويبقي بقية الوسوم", /<meta property="og:image" content="https:\/\/[^"]+\/assets\/img\/og\/og-\d+\.webp">/.test(R.idx) && /<title>قديم<\/title>/.test(R.idx), R);
  t("الإزالة تعيد اسم المتجر", R.cleared, R); t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
