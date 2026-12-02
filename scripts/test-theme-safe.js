/* حفظ theme.json لا يُرجع الصور القديمة: يُطبَّق على أحدث نسخة من الموقع ما غيّره المستخدم فقط. NODE_PATH=/opt/node-tools/node_modules node scripts/test-theme-safe.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const o = {}, A = Admin; const enc = v => btoa(unescape(encodeURIComponent(JSON.stringify(v))));
    let remote = { fontSize: "16px", logo: { url: "assets/img/logo/B.webp", width: "46px", height: "46px" }, ogImage: "assets/img/og/NEW.webp" }, ver = 1, fail409 = 0, puts = [];
    GH.cfg = () => ({ token: "x", owner: "o", repo: "r", branch: "main" });
    GH.getFile = async () => ({ sha: "s" + ver, content: enc(remote) });
    GH.putFile = async (path, b64, sha) => { if (fail409-- > 0) { remote = Object.assign({}, remote, { fontFamily: "Z" }); ver++; throw new Error("تعارض (409)"); } if (sha !== "s" + ver) throw new Error("تعارض (409)"); remote = JSON.parse(decodeURIComponent(escape(atob(b64)))); ver++; puts.push(remote); return { content: { sha: "s" + ver } }; };
    // 1) فشل تحميل المظهر (ذاكرة فارغة) ثم تعديل SEO فقط: لا يُحذف الشعار ولا صورة المشاركة
    A.theme = {}; A.themeBase = {}; A.theme.seoTitle = "عنوان جديد"; await A.themeUpdate(A.theme, "t1");
    o.t1 = JSON.stringify(remote);
    // 2) لوحة بنسخة قديمة (أساس: شعار A) والموقع تغيّر إلى شعار B: تعديل صورة المشاركة فقط يُبقي الشعار B
    A.theme = { logo: { url: "assets/img/logo/A.webp" }, ogImage: "assets/img/og/OLD.webp", seoTitle: "عنوان جديد" }; A.themeBase = JSON.parse(JSON.stringify(A.theme)); A.theme.ogImage = "assets/img/og/NEW2.webp";
    await A.themeUpdate(A.theme, "t2"); o.t2 = JSON.stringify(remote);
    // 3) تعارض 409 ثم إعادة المحاولة على الأحدث دون فقد تغيير الموقع الآخر
    A.theme.logo = Object.assign({}, A.theme.logo, { width: "99px" }); fail409 = 1; await A.themeUpdate(A.theme, "t3"); o.t3 = JSON.stringify(remote);
    // 4) الحذف الصريح يعمل
    delete A.theme.ogImage; await A.themeUpdate(A.theme, "t4"); o.t4 = JSON.stringify(remote);
    // 5) themeRefresh: يجلب الأحدث ويُبقي تعديلاً غير محفوظ
    remote.ogImage = "assets/img/og/FROM_OTHER.webp"; ver++; A.theme.seoDesc = "وصف غير محفوظ"; await A.themeRefresh(); o.t5 = JSON.stringify(A.theme);
    // 5b) حفظ صفحة «المظهر» بحقول SEO قديمة (رُسمت قبل حفظ الوصف) لا يمحو الوصف
    GH.cfg = () => ({ token: "x", owner: "o", repo: "r", branch: "main" }); remote = { fontSize: "16px", seoDesc: "وصفي المختصر", seoTitle: "عنواني" }; ver++; A.theme = { fontSize: "16px", seoDesc: "وصفي المختصر", seoTitle: "عنواني" }; A.themeBase = JSON.parse(JSON.stringify(A.theme)); A.themeSha = "s" + ver;
    try { A.renderTheme(); } catch (e) { } A._thSeoSnap = { seoTitle: "", seoDesc: "" }; document.getElementById("th-seo-desc").value = ""; document.getElementById("th-seo-title").value = "";
    try { await A.publishTheme(); } catch (e) { o.pubErr = String(e); } o.t5b = JSON.stringify({ d: remote.seoDesc, t: remote.seoTitle });
    // 6) بلا ربط نشر: تُقرأ هوية الموقع من ملفه العام لا «فارغة» (كانت تُظهر الصورة الافتراضية القديمة)
    GH.cfg = () => null; A.theme = {}; A.themeBase = {}; await A.loadTheme(); o.t6 = JSON.stringify({ og: A.theme.ogImage || "", logo: !!(A.theme.logo && A.theme.logo.url), fail: !!A.themeFail });
    return o; });
  const j = k => JSON.parse(R[k]);
  t("فشل التحميل ثم حفظ SEO: الشعار وصورة المشاركة محفوظان", j("t1").seoTitle === "عنوان جديد" && j("t1").logo.url.endsWith("B.webp") && j("t1").ogImage.endsWith("NEW.webp"), R.t1);
  t("لوحة بنسخة قديمة: تعديل صورة المشاركة لا يُرجع الشعار القديم", j("t2").ogImage.endsWith("NEW2.webp") && j("t2").logo.url.endsWith("B.webp"), R.t2);
  t("تعارض 409: تُعاد المحاولة على الأحدث ولا يُفقد تغيير الموقع", j("t3").fontFamily === "Z" && j("t3").logo.width === "99px", R.t3);
  t("حذف صورة المشاركة صراحةً يُحذف فعلاً", j("t4").ogImage === undefined && !!j("t4").logo, R.t4);
  t("التحديث من الموقع يأخذ الأحدث ويُبقي التعديل غير المحفوظ", j("t5").ogImage.endsWith("FROM_OTHER.webp") && j("t5").seoDesc === "وصف غير محفوظ", R.t5);
  t("حفظ صفحة المظهر بحقول SEO قديمة لا يمحو الوصف والعنوان", j("t5b").d === "وصفي المختصر" && j("t5b").t === "عنواني", R.t5b);
  t("بلا ربط نشر: المظهر يُقرأ من الملف العام (الشعار وصورة المشاركة المحفوظان)", /og\//.test(j("t6").og) && j("t6").logo && !j("t6").fail, R.t6);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
