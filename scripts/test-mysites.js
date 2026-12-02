/* مواقعي: رأس موحّد + بطاقة الموقع + أربعة تبويبات (محتوى واحد)، حالات الدومين الفعلية، معاينة SEO، حفظ theme.json وrobots.txt، بلا تمرير أفقي. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  for (const th of ["white", "glass"]) {
    const c = await b.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 1400 }, serviceWorkers: "block" }), p = await c.newPage(); const errs = []; p.on("pageerror", e => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 160)); });
    await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
    await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_mys_tab"); } catch (e) { } });
    await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8500);
    const R = await p.evaluate(async (th) => {
      const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; document.querySelectorAll("#login,#login-box,.login").forEach(e => e.remove()); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("glass", "white"); document.documentElement.classList.add(th); window.toast = () => { };
      const puts = []; GH.cfg = () => ({ token: "x", owner: "o", repo: "r" }); GH.putFile = async (path, b64, sha) => { puts.push({ path, txt: decodeURIComponent(escape(atob(b64))) }); return { content: { sha: "s" + puts.length } }; };
      GH.getFile = async p => { if (p === "robots.txt") return { sha: "r0", content: btoa("User-agent: *\nAllow: /\nDisallow: /admin\n") }; throw new Error("404"); };
      Admin.theme = { fontFamily: "Cairo", colors: { bg: "#fff" }, logo: { url: "assets/img/alyssum-logo.webp", width: "97px", height: "56px" } }; Admin.themeSha = "s0";
      const show = () => { document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); document.getElementById("tab-store").classList.remove("hidden"); };
      show(); AdminStores.render(); await W(700); show();
      const vis = e => !!e && !e.hidden && e.getBoundingClientRect().height > 0;
      o.head = !!document.querySelector(".mys-top") && /مواقعي/.test(document.querySelector(".mys-top").textContent) && !!document.querySelector(".mys-site") && !!document.querySelector(".mys-new");
      o.tabs = [...document.querySelectorAll(".mys-tab")].map(x => x.dataset.mt).join(","); o.activeOnly = [...document.querySelectorAll(".mys-pane")].filter(p => !p.hidden).length;
      o.idVisible = vis(document.querySelector('.mys-pane[data-p="id"]')); o.logoShown = !!document.querySelector("#stp-lg-prev img");
      o.listHidden = document.getElementById("mys-list").hidden; AdminStores.list(); o.listOpen = !document.getElementById("mys-list").hidden; AdminStores.list(); o.listClosed = document.getElementById("mys-list").hidden;
      AdminStores.newSite(); o.addOpen = !document.getElementById("mys-add").hidden; AdminStores.newSite();
      o.noX = document.documentElement.scrollWidth <= innerWidth + 1;
      // المظهر يصل متأخراً (بعد رسم الصفحة): صورة المشاركة المحفوظة تحلّ محل الافتراضية وتُملأ حقول SEO
      { const keepT = Admin.theme; Admin.theme = { ogImage: "assets/img/alyssum-logo.webp", seoTitle: "عنوان متأخر", seoDesc: "وصف متأخر", logo: { url: "assets/img/alyssum-logo.webp", width: "120px", height: "50px" } }; try { Admin.renderTheme(); } catch (e) { o.rtErr = String(e).slice(0, 100); } await W(300);
        o.lateSync = { og: ((document.querySelector("#stp-og-prev-i img") || {}).getAttribute && document.querySelector("#stp-og-prev-i img").getAttribute("src")) || "", seo: (document.getElementById("stp-seo-title") || {}).value, w: (document.getElementById("stp-lg-w") || {}).value }; Admin.theme = keepT; }
      // الهوية
      const nm = document.getElementById("stp-name"); nm.value = "ALYSSUM Test"; nm.dispatchEvent(new Event("input", { bubbles: true })); o.dirty = !document.getElementById("stp-dirty").hidden;
      const tg = document.getElementById("stp-tagline"); tg.value = "عسل طبيعي"; tg.dispatchEvent(new Event("input", { bubbles: true })); o.tgN = document.getElementById("stp-tg-n").textContent;
      // الدومين
      AdminStores.tab("dom"); await W(300); o.domOnly = [...document.querySelectorAll(".mys-pane")].filter(p => !p.hidden).map(p => p.dataset.p).join(",");
      o.statuses = [...document.querySelectorAll(".mys-sc")].length; o.radios = document.querySelectorAll('input[name="stp-dm"]').length;
      const dm = AdminStores.data().domain; dm.mode = "own"; dm.value = "boutique-test.com"; dm.dns = { at: new Date().toISOString(), a: "ok", w: "ok", dnsOk: true, live: false, ok: false, found: [] }; AdminStores.render(); await W(300); show(); AdminStores.tab("dom"); await W(200);
      o.dnsRows = document.querySelectorAll(".mys-dns .mys-tr:not(.h)").length; o.noFakeIp = !/76\.76\.21\.21/.test(document.getElementById("stores-app").innerText); o.cpBtn = !!document.querySelector(".mys-cp");
      o.stTexts = [...document.querySelectorAll(".mys-sc .mys-sv")].map(x => x.textContent.trim()); o.notConnected = !/متصل/.test(document.querySelector(".mys-cur .mys-pill").textContent) || /بانتظار|غير/.test(document.querySelector(".mys-cur .mys-pill").textContent);
      const bad = document.getElementById("stp-dv-own"); bad.value = "not a domain"; AdminStores.domCheck(bad); o.domErr = !document.getElementById("stp-dv-err").hidden; bad.value = "boutique-test.com"; AdminStores.domCheck(bad);
      // الدومين الحالي = المضيف الفعلي ⟵ مربوط/DNS/SSL
      { const d2 = AdminStores.data().domain, keep = JSON.stringify(d2); d2.mode = "own"; d2.value = location.hostname; d2.dns = undefined; d2.status = ""; AdminStores.render(); show(); AdminStores.tab("dom"); await W(300);
        o.liveDom = { pill: document.querySelector(".mys-cur .mys-pill").textContent.trim(), cur: document.querySelector(".mys-cur").classList.contains("ok"), sv: [...document.querySelectorAll(".mys-sc .mys-sv")].map(x => x.textContent.trim()) };
        Object.assign(d2, JSON.parse(keep)); AdminStores.render(); show(); AdminStores.tab("dom"); await W(200); }
      // SEO
      await W(300); const st = document.getElementById("stp-seo-title"), sd = document.getElementById("stp-seo-desc");
      st.value = "عنوان تجريبي للمتجر"; st.dispatchEvent(new Event("input", { bubbles: true })); sd.value = "وصف تجريبي"; sd.dispatchEvent(new Event("input", { bubbles: true }));
      o.prevT = document.getElementById("mys-sr-t").textContent; o.prevD = document.getElementById("mys-sr-d").textContent; o.cnt = document.getElementById("stp-seo-tn").textContent;
      AdminStores.seoDev("d"); o.devD = document.getElementById("mys-sr").classList.contains("d"); AdminStores.seoPrev(); o.prevHide = document.getElementById("mys-sr").hidden; AdminStores.seoPrev();
      o.idxOn = document.getElementById("stp-index").checked; const ix = document.getElementById("stp-index"); ix.checked = false; ix.dispatchEvent(new Event("change", { bubbles: true }));
      o.noDupIdx = document.querySelectorAll("#stp-index").length === 1 && !document.querySelector("#stp-noindex");
      AdminStores.tab("id"); { const n2 = document.getElementById("stp-name"); n2.value = "ALYSSUM Test"; n2.dispatchEvent(new Event("input", { bubbles: true })); } 
      await AdminStores.save(); await W(600);
      const tj = puts.filter(x => x.path === "assets/data/theme.json").pop(), rb = puts.filter(x => x.path === "robots.txt").pop(), sj = puts.filter(x => /store\.json$/.test(x.path)).pop();
      o.th = tj && JSON.parse(tj.txt); o.robots = rb && rb.txt; o.store = sj && JSON.parse(sj.txt);
      // المتقدمة
      await W(300); o.adv = ["الأداء والسرعة", "الأمان والحماية", "إعدادات التشغيل"].every(x => document.querySelector('#gset-app').textContent.includes(x));
      o.advNoIndex = !document.querySelector('#gset-app #stp-index') && !document.querySelector('.mys-pane[data-p="seo"],.mys-pane[data-p="adv"]'); o.maint = !!document.getElementById("stp-maintenance") && !!document.querySelector('.mys-pane[data-p="id"] #stp-country') && !!document.querySelector('.mys-pane[data-p="id"] #stp-tz') && !!document.querySelector('.mys-pane[data-p="id"] #stp-kind'); o.noGo = !document.querySelector(".mys-go"); o.idHas = ["الدولة واللغة والعملة والتوقيت", "نوع المتجر", "الاتصال بالمتجر"].every(x => document.querySelector('.mys-pane[data-p="id"]').textContent.includes(x));
      o.noX2 = document.documentElement.scrollWidth <= innerWidth + 1;
      { const navs = [...document.querySelectorAll(".side-nav .nav-btn")].map(b => (/Admin\.tab\('([a-z0-9]+)'/.exec(b.getAttribute("onclick") || "") || [])[1]); const i1 = navs.indexOf("store"); o.navOrder = navs[i1 + 1] === "siteseo" && navs[i1 + 2] === "gset";
        document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); Admin.tab("siteseo"); await W(300); const ts = document.getElementById("tab-siteseo"), tg = document.getElementById("tab-gset"), tr = document.getElementById("tab-store");
        o.seoPage = vis(ts) && !!ts.querySelector("#stp-seo-title") && !!ts.querySelector("#stp-index") && !ts.querySelector("#stp-maintenance") && !vis(tg) && !vis(tr);
        Admin.tab("gset"); await W(300); o.gsetPage = vis(tg) && !!tg.querySelector("#stp-maintenance") && !tg.querySelector("#stp-seo-title") && !vis(ts); o.gsetTitle = /إعدادات عامة/.test(tg.textContent);
        Admin.tab("store"); await W(300); o.storeOnly = vis(tr) && !vis(ts) && !vis(tg) && !tr.querySelector("#stp-seo-title") && !tr.querySelector("#stp-maintenance") && !!tr.querySelector("#stp-name") && !!tr.querySelector("#stp-dv, .mys-pane[data-p=dom]"); }
      return o;
    }, th);
    const T = th + ": ";
    t(T + "الرأس: عنوان «مواقعي» + بطاقة الموقع + زر الإنشاء", R.head, R); t(T + "تبويبان (الهوية والدومين) بمحتوى نشط واحد، والهوية أولاً بشعار الموقع", R.tabs === "id,dom" && R.activeOnly === 1 && R.idVisible && R.logoShown, R);
    t(T + "SEO الموقع وإعدادات عامة صفحتان مستقلتان بعد مواقعي في القائمة، ومواقعي تبقى بالهوية والدومين فقط", R.navOrder && R.seoPage && R.gsetPage && R.gsetTitle && R.storeOnly, R);
    t(T + "قائمة المواقع تُفتح وتُغلق، وبطاقة الإنشاء تُفتح", R.listHidden && R.listOpen && R.listClosed && R.addOpen, R); t(T + "بلا تمرير أفقي (الهوية)", R.noX, R);
    t(T + "تعديل الهوية يظهر «غير محفوظة» وعدّاد الوصف", R.dirty && /9 \/ 160/.test(R.tgN), R);
    t(T + "الدومين: محتوى واحد، ثلاث حالات، ثلاثة خيارات", R.domOnly === "dom" && R.statuses === 3 && R.radios === 3, R);
    t(T + "سجلات DNS الفعلية (لا IP تجريبي) مع نسخ، ولا «متصل» بمجرد إدخال الدومين", R.dnsRows >= 1 && R.noFakeIp && R.cpBtn && R.notConnected && R.stTexts.length === 3, R);
    t(T + "التحقق من صيغة الدومين", R.domErr, R);
    t(T + "وصول المظهر متأخراً يحدّث صورة المشاركة وحقول SEO والقياسات (لا تبقى الصورة الافتراضية)", R.lateSync && /alyssum-logo\.webp$/.test(R.lateSync.og) && R.lateSync.seo === "عنوان متأخر" && R.lateSync.w === "120", R);
    t(T + "الدومين الذي تُخدَّم منه الصفحة يظهر «متصل» ومربوطاً وDNS مفعّلاً (دليل فعلي)", R.liveDom && /متصل/.test(R.liveDom.pill) && R.liveDom.cur && R.liveDom.sv[0] === "مربوط" && R.liveDom.sv[1] === "مفعّل", R);
    t(T + "معاينة SEO تتحدّث مع الحقول والعدّاد وتبديل الجهاز والإخفاء", R.prevT === "عنوان تجريبي للمتجر" && R.prevD === "وصف تجريبي" && /19 \/ 60/.test(R.cnt) && R.devD && R.prevHide, R);
    t(T + "الفهرسة مفتاح واحد في SEO فقط وغير مكرَّر في المتقدمة", R.idxOn && R.noDupIdx && R.advNoIndex, R);
    t(T + "الحفظ ينشر theme.json (العنوان/الوصف/noindex/الشعار) ويبقي الخطوط", R.th && R.th.seoTitle === "عنوان تجريبي للمتجر" && R.th.seoDesc === "وصف تجريبي" && R.th.noindex === true && R.th.logo && R.th.fontFamily === "Cairo", R);
    t(T + "إيقاف الفهرسة يكتب robots.txt (Disallow: /) ويحفظ الاسم", R.robots && /Disallow: \/\s*$/m.test(R.robots) && !/Allow: \//.test(R.robots) && R.store && R.store.name === "ALYSSUM Test", R);
    t(T + "الهوية تضمّ الدولة/اللغة/العملة/التوقيت ونوع المتجر بلا صفوف مكرَّرة للتبويبات، والمتقدمة ثلاث مجموعات + الصيانة، بلا تمرير أفقي", R.adv && R.maint && R.noGo && R.idHas && R.noX2, R);
    t(T + "بلا أخطاء JS", errs.length === 0, errs); await c.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
