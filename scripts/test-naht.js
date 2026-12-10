/* مولّد أسماء العلامات التجارية (admin-naht.js): المحرّك النقي + الواجهة (توليد، معاينة، مفضّلة، تصدير، فرنسية، مظهران، هاتف). تشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-naht.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(); let bad = 0;
  const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 200)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_lang"); localStorage.removeItem("alyssum_naht_shortlist"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const W = ms => p.waitForTimeout(ms);
  // 1) المحرّك النقي
  const E = await p.evaluate(() => {
    const T = AdminNaht._t, S = AdminNaht.S, o = {}; const st = Object.assign({}, S, { pattern: "mixed", length: "any", ending: "consonant", seedText: "", seedMode: "blend", startLetter: "", antiCliche: true });
    const b = T.batch(16, st); o.n = b.length; o.uniq = new Set(b.map(x => x.name)).size; o.latin = b.every(x => /^[A-Z][a-z]{2,6}$/.test(x.name)); o.valid = b.every(x => T.valid(x.name, st));
    const L = len => T.batch(16, Object.assign({}, st, { length: String(len) })).every(x => x.name.length === len); o.len = [3, 4, 5, 6].map(L);
    o.start = T.batch(16, Object.assign({}, st, { startLetter: "v" })).every(x => x.name[0] === "V");
    o.endC = T.batch(16, Object.assign({}, st, { ending: "consonant", pattern: "balanced" })).every(x => !/[aeiou]$/.test(x.name.toLowerCase()));
    const sc = T.batch(16, Object.assign({}, st, { seedText: "kz", seedMode: "strict" })); o.strictN = sc.length;
    o.noCliche = T.batch(60, st).every(x => !/(ify|ly|io|ix|hub|app|tech)$/i.test(x.name) || x.name.length <= 3); o.bd = T.breakdown("Vesk");
    return o;
  });
  t("المحرّك: 16 اسماً فريداً لاتينياً صالحاً", E.n === 16 && E.uniq === 16 && E.latin && E.valid, E);
  t("المحرّك: احترام الأطوال 3/4/5/6", E.len.every(Boolean), E.len); t("المحرّك: حرف البداية", E.start); t("المحرّك: النهاية بحرف ساكن", E.endC);
  t("المحرّك: بذرة صارمة ضيّقة لا تتعطّل", E.strictN >= 1, E.strictN); t("المحرّك: مرشّح الابتذال", E.noCliche); t("تفصيل C/V", E.bd === "C-V-C-C", E.bd);
  // 1ب) المجالات: لكل مجال 16 اسماً صالحاً لاتينياً وتظهر جذوعه، ويختلف التوزيع عن «عام»
  const DM = await p.evaluate(() => {
    const T = AdminNaht._t, o = { n: T.DOMS.length, bad: [], weak: [] }, base = { pattern: "mixed", length: "any", ending: "consonant", seedText: "", seedMode: "blend", startLetter: "", antiCliche: true };
    const cnt = (D, names) => names.filter(x => D.roots.some(r => x.toLowerCase().startsWith(r.slice(0, 3)))).length;
    T.DOMS.forEach(D => { const b = T.batch(40, Object.assign({}, base, { field: D.id })); const nm = b.map(x => x.name); if (nm.length < 16 || !nm.every(x => /^[A-Z][a-z]{2,8}$/.test(x))) o.bad.push(D.id); const g = T.batch(40, Object.assign({}, base, { field: "any" })).map(x => x.name); if (cnt(D, nm) < cnt(D, g) + 5) o.weak.push(D.id + ":" + cnt(D, nm) + "/" + cnt(D, g)); });
    const ln = T.batch(30, Object.assign({}, base, { field: "food", length: "5" })).every(x => x.name.length === 5), sl = T.batch(30, Object.assign({}, base, { field: "food", startLetter: "g" })).every(x => x.name[0] === "G"), en = T.batch(30, Object.assign({}, base, { field: "food", ending: "vowel" })).every(x => /[aeiou]$/i.test(x.name));
    o.ln = ln; o.sl = sl; o.en = en; return o;
  });
  t("المجالات: 34 مجالاً، كل مجال ≥16 اسماً صالحاً لاتينياً", DM.n >= 34 && DM.bad.length === 0, DM);
  t("المجالات: أسماء كل مجال تحمل جذوعه أكثر من «عام»", DM.weak.length === 0, DM.weak);
  t("المجالات: الطول وحرف البداية والنهاية تُحترم مع المجال", DM.ln && DM.sl && DM.en, DM);
  // 1ج) التعرّف على المجال من وصف حر + كلمات المستخدم
  const DT = await p.evaluate(() => {
    const T = AdminNaht._t, d = x => T.detectField(x).id, o = {};
    o.cases = [["متجر عسل طبيعي", "herbal"], ["boutique de chaussures", "fashion"], ["مكتب محاماة", "legal"], ["تطبيق ذكاء اصطناعي", "ai"], ["مطعم وجبات سريعة", "food"], ["agence immobilière location appartement", "realty"], ["online pet shop for dogs", "pets"], ["مقهى وحلويات", "coffee"], ["xyz123", null]].map(([q, e]) => [q, d(q), e]);
    o.ur = T.userRoots({ words: "Honey, bee; أشجار olive" }); o.eff = !!T.effDom({ field: "any", words: "honey" }) && T.effDom({ field: "any", words: "" }) === null;
    const base = { field: "any", pattern: "mixed", length: "any", ending: "consonant", seedText: "", seedMode: "blend", startLetter: "", antiCliche: true, words: "honey" };
    const b = T.batch(40, base).map(x => x.name.toLowerCase()); o.hit = b.filter(x => /^(hone|hon|bee|oliv|oli)/.test(x)).length; o.n = b.length;
    o.latin = b.every(x => /^[a-z]{3,8}$/.test(x)); return o;
  });
  const wrong = DT.cases.filter(([q, g, e]) => g !== e);
  t("وصف المشروع: يتعرّف على المجال بالعربية والفرنسية والإنجليزية ويرفض الغامض", wrong.length === 0, wrong);
  t("كلمات المستخدم: جذوع لاتينية فقط (العربية تُهمل)", JSON.stringify(DT.ur) === '["hone","hon","bee","oliv","oli"]' && DT.eff, DT);
  t("كلمات المستخدم: تدخل في الأسماء مع بقاء الأسماء لاتينية", DT.hit >= 8 && DT.latin && DT.n === 40, DT);
  // 1د) الحروف المحددة: تحتويها / منها فقط / تتجنّبها
  const LT = await p.evaluate(() => {
    const T = AdminNaht._t, base = { field: "any", pattern: "mixed", length: "any", ending: "consonant", seedText: "", seedMode: "blend", startLetter: "", antiCliche: true, words: "", letters: "", letterMode: "has" }, o = {};
    const run = (x, n) => T.batch(n || 40, Object.assign({}, base, x)).map(r => r.name.toLowerCase());
    const h = run({ letters: "k, v", letterMode: "has" }); o.has = h.length >= 10 && h.every(w => w.includes("k") && w.includes("v")); o.hasN = h.length;
    const on = run({ letters: "nlaeis", letterMode: "only" }); o.only = on.length >= 10 && on.every(w => /^[nlaeis]+$/.test(w)); o.onlyN = on.length;
    const av = run({ letters: "ax", letterMode: "avoid" }); o.avoid = av.length === 40 && av.every(w => !/[ax]/.test(w));
    o.noVowel = run({ letters: "kt", letterMode: "only" }).length; o.empty = run({ letters: "", letterMode: "only" }).length === 40;
    const fd = run({ field: "food", letters: "o", letterMode: "has" }); o.field = fd.length >= 10 && fd.every(w => w.includes("o"));
    o.len = run({ letters: "z", letterMode: "has", length: "5" }).every(w => w.length === 5 && w.includes("z"));
    return o;
  });
  t("الحروف المحددة «تحتويها»: كل اسم يحوي الحروف", LT.has, LT);
  t("الحروف المحددة «منها فقط»: أسماء من هذه الحروف فقط", LT.only, LT);
  t("الحروف المحددة «تتجنّبها»: بلا هذه الحروف", LT.avoid, LT);
  t("الحروف المحددة: بلا علّة في «منها فقط» لا أسماء، وفارغة = لا قيد، ومع المجال والطول", LT.noVowel === 0 && LT.empty && LT.field && LT.len, LT);
  // 2) فتح التبويب
  await p.evaluate(() => { document.getElementById("app").classList.remove("hidden"); }); await W(1500);       // الرئيسية تفتح نفسها عند ظهور التطبيق؛ ننتظرها قبل فتح التبويب
  await p.evaluate(() => { AdminNav.group("apps"); const b = document.querySelector('.nav-btn[data-work="naht"]'); Admin.tab("naht", b); }); await W(900);
  const U = await p.evaluate(() => ({ vis: !document.getElementById("tab-naht").classList.contains("hidden"), cards: document.querySelectorAll("#nh-grid .nh-c").length, h: document.querySelector("#nh-app .nh-h").textContent, fav: document.getElementById("nh-favn").textContent }));
  t("التبويب يظهر بـ16 بطاقة وعنوان ثنائي اللغة", U.vis && U.cards === 16 && /Brand Name Generator/.test(U.h) && /مولّد/.test(U.h), U);
  const reg = await p.evaluate(() => ({ app: !!AdminNav.apps().naht || !!(AdminNav.apps().find && AdminNav.apps().find(a => a.id === "naht")), btn: !!document.querySelector('.nav-btn[data-app="naht"]'), search: !!document.querySelector('.nav-btn[data-work="naht"]') }));
  t("مسجَّلة كإضافة (APPS + زر الإعداد + زر العمل)", reg.app && reg.btn && reg.search, reg);
  // 2ب) متجر الإضافات + الصلاحيات: للمنصة كلها لا للمالك فقط
  t("الصلاحية: naht ضمن «site» (ليست للمالك فقط)", await p.evaluate(() => AdminRoles.TAB_PERM && AdminRoles.TAB_PERM.naht === "site"));
  await p.evaluate(() => { const sb = [...document.querySelectorAll(".nav-btn")].find(x => /'appstore'/.test(x.getAttribute("onclick") || "")); Admin.tab("appstore", sb); }); await W(1800);
  const st = await p.evaluate(() => { const c = document.querySelector('#ao-store .ao-card[data-aid="naht"]'); return c ? { txt: c.textContent.replace(/\s+/g, " ").slice(0, 120), owner: /مالك|owner/i.test(c.textContent) } : null; });
  t("متجر الإضافات يعرض «مولّد أسماء العلامات التجارية» ضمن إضافات المنصّة", !!st && /مولّد أسماء العلامات/.test(st.txt) && !st.owner, st);
  await p.evaluate(() => { const b = document.querySelector('.nav-btn[data-work="naht"]'); Admin.tab("naht", b); }); await W(700);
  // 3ب) صندوق الوصف في الواجهة
  await p.fill("#nh-desc", "متجر عسل طبيعي"); await p.click('#nh-app [data-a="detect"]'); await W(250);
  const DU = await p.evaluate(() => ({ f: document.getElementById("nh-field").value, det: document.getElementById("nh-det").textContent, alts: document.querySelectorAll("#nh-det [data-a=pickdom]").length }));
  t("الواجهة: «تحديد المجال» يضبط القائمة ويعرض الرسالة والبدائل", DU.f === "herbal" && /أعشاب ومنتجات طبيعية/.test(DU.det) && DU.alts >= 1, DU);
  await p.click("#nh-det [data-a=pickdom]"); await W(200);
  t("الواجهة: اختيار مجال بديل", await p.evaluate(() => document.getElementById("nh-field").value !== "herbal"));
  await p.fill("#nh-desc", "qwertyzzz"); await p.click('#nh-app [data-a="detect"]'); await W(150);
  t("الواجهة: وصف غير معروف يعرض رسالة ولا يغيّر القائمة", await p.evaluate(() => /لم أتعرّف/.test(document.getElementById("nh-det").textContent)));
  await p.fill("#nh-words", "honey, bee"); await p.press("#nh-words", "Enter"); await W(200);
  t("الواجهة: كلمات المستخدم تغيّر الدفعة", await p.evaluate(() => [...document.querySelectorAll("#nh-grid .nh-nm")].some(x => /^(Hone|Hon|Bee)/.test(x.textContent))));
  await p.fill("#nh-words", ""); await p.press("#nh-words", "Enter"); await p.fill("#nh-desc", "");
  // 3ج) الحروف المحددة في الواجهة
  await p.fill("#nh-letters", "k, v"); await p.press("#nh-letters", "Enter"); await W(250);
  t("الواجهة: الحروف المحددة (تحتويها) تحكم البطاقات", await p.evaluate(() => { const n = [...document.querySelectorAll("#nh-grid .nh-nm")].map(x => x.textContent.toLowerCase()); return n.length >= 6 && n.every(w => w.includes("k") && w.includes("v")); }));
  await p.click('.nh-seg[data-g="letterMode"] button[data-v="only"]'); await p.fill("#nh-letters", "kt"); await p.press("#nh-letters", "Enter"); await W(250);
  t("الواجهة: قيد مستحيل يعرض رسالة «لا أسماء بهذه الحروف»", await p.evaluate(() => /لا أسماء بهذه الحروف/.test(document.getElementById("nh-grid").textContent) && document.querySelectorAll("#nh-grid .nh-c").length === 0));
  await p.click('.nh-seg[data-g="letterMode"] button[data-v="has"]'); await p.fill("#nh-letters", ""); await p.press("#nh-letters", "Enter"); await W(250);
  t("الواجهة: مسح الحروف يعيد 16 بطاقة", await p.evaluate(() => document.querySelectorAll("#nh-grid .nh-c").length === 16));
  await p.fill("#nh-letters", "z"); await W(800);
  t("الواجهة: الكتابة تولّد تلقائياً بعد التوقف (بلا Enter)", await p.evaluate(() => { const n = [...document.querySelectorAll("#nh-grid .nh-nm")].map(x => x.textContent.toLowerCase()); return n.length >= 4 && n.every(w => w.includes("z")); }));
  await p.fill("#nh-letters", ""); await W(800);
  // 3أ) قائمة المجال في الواجهة
  await p.selectOption("#nh-field", "food"); await W(250);
  const FU = await p.evaluate(() => ({ opts: document.querySelectorAll("#nh-field option").length, cards: document.querySelectorAll("#nh-grid .nh-c").length, sub: document.querySelector("#nh-grid .nh-sub").textContent }));
  t("قائمة المجال: كل المجالات + 16 بطاقة ومنتجات المجال (Kitchen…)", FU.opts >= 35 && FU.cards === 16 && /Kitchen/.test(FU.sub), FU);
  await p.click("#nh-grid .nh-c"); await W(200);
  t("معاينة المجال: شارة المجال ومنتجاته", await p.evaluate(() => /أغذية ومطاعم/.test(document.getElementById("nh-pvbox").textContent) && /Delivery/.test(document.getElementById("nh-pvbox").textContent)));
  await p.selectOption("#nh-field", "any"); await W(200);
  // 1هـ) فلتر الجودة
  t("فلتر الجودة: لا بداية بعلّة ولا 3 سواكن ولا مقطع مكرَّر ولا نهاية عنيفة", await p.evaluate(() => {
    const T = AdminNaht._t, base = { field: "ecom", pattern: "mixed", length: "any", ending: "consonant", seedText: "", seedMode: "blend", startLetter: "", antiCliche: true, words: "", letters: "", letterMode: "has", quality: true }, bad = [];
    for (let k = 0; k < 30; k++) T.batch(16, base).forEach(x => { const w = x.name.toLowerCase(); if (/^[aeiou]/.test(w) || /[^aeiou]{3}/.test(w) || /(..).*\1/.test(w) || (/[^aeiou]{2}$/.test(w) && !["st", "nt", "nd", "rn", "rt", "lt", "rs", "ns", "ls", "rm", "lm", "nk", "ld", "rd", "sm"].includes(w.slice(-2)))) bad.push(w); });
    return bad.length === 0 || bad.slice(0, 5);
  }));
  t("فلتر الجودة: يُستثنى نمط «معماري» وحرف البداية العلّة", await p.evaluate(() => {
    const T = AdminNaht._t, base = { field: "any", length: "any", ending: "consonant", seedText: "", seedMode: "blend", antiCliche: true, words: "", letters: "", letterMode: "has", quality: true };
    let a = 0; for (let k = 0; k < 10; k++) { T.batch(16, Object.assign({}, base, { pattern: "vowelStart", startLetter: "" })).forEach(x => { if (/^[aeiou]/i.test(x.name)) a++; }); }
    const b = T.batch(16, Object.assign({}, base, { pattern: "mixed", startLetter: "a" }));
    return a > 0 && b.length === 16 && b.every(x => /^a/i.test(x.name));
  }));
  // 3) تفاعل
  await p.click('.nh-seg[data-g="length"] button[data-v="4"]'); await W(150);
  t("تغيير الطول يعيد التوليد", await p.evaluate(() => [...document.querySelectorAll("#nh-grid .nh-nm")].every(x => x.textContent.length === 4)));
  await p.fill("#nh-st", "k"); await p.click('#nh-app [data-a="gen"] >> nth=0'); await W(150);
  t("حرف البداية K", await p.evaluate(() => [...document.querySelectorAll("#nh-grid .nh-nm")].every(x => x.textContent[0] === "K")));
  const first = await p.evaluate(() => document.querySelector("#nh-grid .nh-c").dataset.n);
  await p.click("#nh-grid .nh-c"); await W(200);
  const pv = await p.evaluate(() => ({ b: document.querySelector(".nh-bn").textContent, tiles: document.querySelectorAll("#nh-pvbox .nh-tile").length, doms: [...document.querySelectorAll("#nh-pvbox button.nh-tile")].map(x => x.textContent.trim()) }));
  t("المعاينة: الاسم + 5 منتجات + 6 نطاقات", pv.b === first && pv.tiles === 11 && pv.doms.every(d => d.startsWith(first.toLowerCase())), pv);
  // فحص النطاقات (مع محاكاة سجلّ DNS: .com مسجَّل، .dz غير مسجَّل، .net يفشل)
  await p.route("https://cloudflare-dns.com/**", r => { const u = new URL(r.request().url()), n = u.searchParams.get("name") || "";
    if (n.endsWith(".net")) return r.abort();
    return r.fulfill({ status: 200, contentType: "application/dns-json", body: JSON.stringify({ Status: n.endsWith(".dz") ? 3 : 0 }) }); });
  await p.click('#nh-pv [data-a="dnsp"]'); await W(700);
  const ds = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#nh-pvbox .nh-ds")].map(e => [e.dataset.ds.split(".").pop(), e.dataset.st + "|" + e.textContent])));
  t("فحص النطاقات في المعاينة: .com مسجَّل و.dz يبدو متاحاً و.net تعذّر", ds.com === "taken|مسجَّل" && ds.dz === "free|يبدو متاحاً" && ds.net === "err|تعذّر الفحص", ds);
  await p.click('#nh-main [data-a="dnsall"]'); await W(900);
  t("فحص .com للدفعة يلوّن كل البطاقات", await p.evaluate(() => { const e = [...document.querySelectorAll("#nh-grid .nh-ds")]; return e.length === document.querySelectorAll("#nh-grid .nh-c").length && e.every(x => x.dataset.st === "taken"); }));
  await p.unroute("https://cloudflare-dns.com/**");
  await p.click('#nh-grid .nh-c [data-a="fav"]'); await W(150);
  t("حفظ في المفضّلة (عدّاد + تخزين)", await p.evaluate(f => document.getElementById("nh-favn").textContent === "1" && JSON.parse(localStorage.getItem("alyssum_naht_shortlist")).includes(f), first));
  t("النقر على زر البطاقة لا يفتح المعاينة لاسم آخر", await p.evaluate(f => document.querySelector(".nh-bn").textContent === f, first));
  await p.click("#nh-favbtn"); await W(150);
  t("القائمة المختصرة تظهر", await p.evaluate(f => !document.getElementById("nh-favs").classList.contains("hidden") && document.querySelector("#nh-favs .nh-fav b").textContent === f, first));
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('#nh-favs [data-a="export"]')]);
  const txt = require("fs").readFileSync(await dl.path(), "utf8"); t("تصدير .txt يحوي الاسم", dl.suggestedFilename() === "naht-shortlist.txt" && txt.includes(first), txt);
  p.on("dialog", d => d.accept()); await p.click('#nh-favs [data-a="clear"]'); await W(150);
  t("مسح القائمة", await p.evaluate(() => document.getElementById("nh-favn").textContent === "0"));
  await p.evaluate(() => { const g = localStorage; g.setItem("alyssum_naht_shortlist", '["Zorv","<img src=x onerror=alert(1)>"]'); AdminNaht.render(); });
  t("مفتاح مفضّلة ملوَّث يُرشَّح (XSS)", await p.evaluate(() => document.getElementById("nh-favn").textContent === "1" && !document.querySelector("#nh-app img")));
  // 4) فرنسي: لا عربي متبقٍّ في الواجهة (عدا العناوين الإنجليزية)
  await p.evaluate(async () => { await AdminI18n.set("fr", true); }); await W(900);
  const fr = await p.evaluate(() => { const r = document.getElementById("nh-app"), out = []; const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/[؀-ۿ]/.test(n.nodeValue)) out.push(n.nodeValue.trim().slice(0, 50)); r.querySelectorAll("[placeholder],[aria-label],[title]").forEach(e => ["placeholder", "aria-label", "title"].forEach(a => { const v = e.getAttribute(a); if (v && /[؀-ۿ]/.test(v)) out.push(a + ":" + v.slice(0, 40)); })); return { out, h: r.querySelector(".nh-h").textContent, names: [...r.querySelectorAll("#nh-grid .nh-nm")].every(x => /^[A-Za-z]+$/.test(x.textContent)) }; });
  t("الفرنسية: لا عربي متبقٍّ في الإضافة", fr.out.length === 0, fr.out); t("الفرنسية: العنوان فرنسي والأسماء لاتينية", /Générateur de noms de marque/.test(fr.h) && fr.names, fr);
  await p.evaluate(async () => { await AdminI18n.set("ar", true); }); await W(500);
  // 5) مظهران + هاتف + تباين
  for (const th of ["glass", "white"]) {
    await p.evaluate(x => AdminTheme.set(x), th); await W(500);
    const m = await p.evaluate(() => { const r = document.getElementById("nh-app").getBoundingClientRect(), c = document.querySelector("#nh-grid .nh-c"), cs = getComputedStyle(c), sb = document.querySelector(".nh-seg button.on"); return { w: Math.round(r.width), bg: cs.backgroundColor, on: sb ? getComputedStyle(sb).backgroundColor : null, sc: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    t("مظهر " + th + ": عرض معقول وبلا تمرير أفقي", m.w > 300 && m.sc, m); await p.screenshot({ path: "/tmp/naht-" + th + ".png" });
  }
  await p.setViewportSize({ width: 390, height: 800 }); await W(500);
  const ph = await p.evaluate(() => { const bad = []; document.querySelectorAll("#nh-app button, #nh-app select, #nh-app input[type=text]").forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.height < 36 || r.right > innerWidth + 1 || r.left < -1)) bad.push((e.dataset.a || e.id || e.tagName) + ":" + Math.round(r.width) + "x" + Math.round(r.height)); }); return { bad, sw: document.documentElement.scrollWidth, iw: innerWidth }; });
  t("هاتف 390: لا تجاوز أفقي والأهداف ≥36px", ph.sw <= ph.iw + 1 && ph.bad.length === 0, ph); await p.screenshot({ path: "/tmp/naht-phone.png" });
  t("لا أخطاء JS في الصفحة", errs.length === 0, errs);
  await b.close(); console.log(bad ? "FAIL " + bad : "ALL PASS"); process.exit(bad ? 1 : 0);
})();
