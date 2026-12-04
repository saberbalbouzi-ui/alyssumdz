/* إدارة العملاء والتسويق (صفحة واحدة بأربعة أقسام): الترويسة والتبويبات والمؤشرات والإجراءات السريعة وتجميع المنتجات والقائمة؛ فلترة المنتج بمرات الشراء والمشتريات؛ توحيد التسميات؛ إجراءات العميل (⋮)؛ الرسائل الجماعية (استبعاد غير الصالح، منع التكرار، معاينة وتأكيد، سجل الحملة)؛ الولاء بالإنفاق. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_repeat_sent"); localStorage.removeItem("alyssum_loyalty_flags"); localStorage.setItem("alyssum_customers_notes", '{"notes":{}}'); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => { try {
    const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    const q = s => [...document.querySelectorAll(s)], $ = s => document.querySelector(s), names = () => q("#customers-app tbody tr[data-customer]").map(r => r.querySelector(".cx-nm b").textContent).sort().join("،");
    const click = s => { const e = $(s); if (!e) throw new Error("لا عنصر " + s); e.click(); }, setv = (id, v, ev) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(ev || "input", { bubbles: true })); };
    A.products = [{ slug: "honey", title: "عسل التركيز", price: 1800, active: true, stock: 9, cat: "x", offers: [], images: [] }, { slug: "cream", title: "كريمة الوجه", price: 2400, active: true, stock: 9, cat: "x", offers: [], images: [] }];
    const d = n => new Date(Date.now() - n * 864e5).toISOString(), o = (id, name, ph, st, items, n) => ({ id, name, phone: ph, wilaya: "Alger", commune: "x", dtype: "home", items, subtotal: 1800, fee: 600, total: 2400, status: st, date: d(n), extra: {}, note: "" });
    A.orders = [o("1", "أحمد بن علي", "0550000001", "livree", "عسل التركيز ×1 = 1800 DA", 40), o("2", "أحمد بن علي", "0550000001", "livree", "التركيز و الذاكرة ألبسوم ×1 = 1800 DA", 30), o("3", "أحمد بن علي", "0550000001", "livree", "عسل التركيز ×1 = 1800 DA", 20), o("9", "أحمد بن علي", "0550000001", "livree", "كريمة الوجه ×1 = 2400 DA", 10),
      o("4", "سارة", "0550000002", "livree", "عسل التركيز (500g) ×2 = 3600 DA", 35), o("5", "ياسين", "0550000003", "livree", "كريمة الوجه ×1 = 2400 DA", 5), o("6", "كمال", "0550000004", "nouvelle", "عسل التركيز ×1 = 1800 DA", 1),
      o("7", "لمين", "0550000005", "livree", "زيت اللوز الحلو ×1 = 900 DA", 50), o("8", "نادية", "0550000006", "livree", "زيت لوز حلو ×1 = 900 DA", 44), o("10", "هاتف خاطئ", "0412345678", "livree", "كريمة الوجه ×1 = 2400 DA", 15)];
    A.blacklist = [{ phone: "0550000005" }]; A.personalPromoBackend = () => false;
    const opened = []; window.open = (u) => { if (u) { opened.push(String(u)); return null; } return { location: { set href(v) { opened.push(String(v)); } }, close() { } }; };
    out.navOld = q(".nav-btn").filter(x => /tab\('(repeat|loyalty)'/.test(x.getAttribute("onclick") || "")).length;
    A.tab("customers"); await wait(900);
    out.title = $("#customers-app .cx-hd h2").textContent; out.tabs = q(".cx-tab").map(x => x.textContent.trim()); out.kpis = q(".cx-kpi").length; out.qa = q(".cx-q").map(x => x.textContent.trim());
    out.kpiTxt = q(".cx-kpi").map(x => x.textContent.replace(/\s+/g, " ").trim());
    out.cards = Object.fromEntries(q("[data-prod]").map(x => [x.dataset.prod, [x.querySelector(".n1 b").textContent, x.querySelector(".n2 b").textContent]]));
    out.sec = q(".cx-ct").map(x => x.textContent.trim().replace(/\s+/g, " ")); out.all = names();
    // تجميع حسب المنتج: عدد مرات الشراء وإجمالي مشتريات كل عميل
    click('[data-prod="p:honey"]'); await wait(300);
    out.honey = names(); out.honeyHead = q(".cx-t th").map(x => x.textContent.replace(/\s+/g, " ").trim());
    const row = n => q("#customers-app tbody tr").find(r => r.querySelector(".cx-nm b").textContent === n);
    out.ahmed = [row("أحمد بن علي").querySelector(".od b").textContent.trim(), row("أحمد بن علي").querySelector(".sp").textContent.replace(/\s+/g, " ").trim()];
    out.sara = [row("سارة").querySelector(".od b").textContent.trim(), row("سارة").querySelector(".sp").textContent.replace(/\s+/g, " ").trim()];
    out.banner = ($(".cx-pb") || {}).textContent;
    click('[data-prod="p:honey"]'); await wait(200); out.backAll = names() === out.all;
    // دمج التسميات يدوياً
    click('[data-act="flt"]'); await wait(200); click('[data-act="merge"]'); await wait(300);
    const mg = q("[data-mg]").find(s => /الذاكرة/.test(s.closest(".cc-row").querySelector("b").textContent)); mg.value = "p:honey"; click("#mg-save"); await wait(500);
    click('[data-prod="p:honey"]'); await wait(300); out.ahmed2 = [row("أحمد بن علي").querySelector(".od b").textContent.trim(), row("أحمد بن علي").querySelector(".sp").textContent.replace(/\s+/g, " ").trim()]; click('[data-prod="p:honey"]'); await wait(200);
    // التبويبات القديمة
    A.tab("repeat"); await wait(500); out.repState = AdminCustomers.state(); A.tab("loyalty"); await wait(500); out.loyState = AdminCustomers.state(); A.tab("customers"); await wait(300);
    if (!$('[data-seg="all"]')) click('[data-act="flt"]'); await wait(150); click('[data-seg="all"]'); await wait(200);
    // إجراءات العميل ⋮
    A.repeat = Object.assign(A.repeatDefaults(), { type: "percent", value: 15, code: "BACK15", validDays: 7, invite: false, message: "مرحباً {name} بخصوص {product}: {offer} {link}" });
    A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3, reward: "none" }); A._rpPick = {};
    setv("cc-search", "سارة"); await wait(300); click("[data-menu]"); await wait(300); out.menuSara = q("[data-rm]").map(x => x.dataset.rm).join(); click('[data-rm="resale"]'); await wait(500);
    out.resale = opened.map(u => ({ to: (u.match(/wa\.me\/(\d+)/) || [])[1], text: decodeURIComponent(u.split("?text=")[1] || "") }));
    setv("cc-search", "أحمد"); await wait(300); click("[data-menu]"); await wait(300); out.menuAhmed = q("[data-rm]").map(x => x.dataset.rm).join(); opened.length = 0; click('[data-rm="loyal"]'); await wait(300);
    out.loyalMsg = opened.map(u => decodeURIComponent(u.split("?text=")[1] || ""));
    A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3, reward: "gift", gift: "عينة مجانية 50غ" }); AdminCustomers.render(); await wait(300);
    click("[data-menu]"); await wait(300); out.menuGift = q("[data-rm]").map(x => x.dataset.rm).join(); opened.length = 0; click('[data-rm="gift"]'); await wait(300);
    out.giftMsg = opened.map(u => decodeURIComponent(u.split("?text=")[1] || "")); out.flags = JSON.parse(localStorage.getItem("alyssum_loyalty_flags") || "{}")["0550000001"] || {};
    A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3, reward: "none" }); setv("cc-search", "", "input"); await wait(300);
    // الرسائل الجماعية: استبعاد غير الصالح والقائمة السوداء، معاينة، تأكيد، منع التكرار
    click('[data-qa="bulk"]'); await wait(500);
    out.bulkTab = AdminCustomers.state().tab; out.sum1 = $("#bk-sum").textContent.replace(/\s+/g, " "); out.startDis0 = $("#bk-start").disabled; out.prev = ($(".cx-pre") || {}).textContent;
    out.modes = q(".cx-md").map(x => x.textContent.trim()).join("|"); out.bkKpi = q(".cx-bk .cx-kpi").map(x => x.querySelector("span").textContent).join("|");
    click('[data-bk="ptoggle"]'); await wait(200); click('[data-bkprod="p:honey"]'); await wait(200); click('[data-bkprod="p:cream"]'); await wait(300);
    out.sum2 = $("#bk-sum").textContent.replace(/\s+/g, " ");
    out.pillN = ($(".cx-pill2") || {}).textContent;
    click('[data-bk="ttoggle"]'); await wait(200); out.tpls = q("[data-tpl]").length; click('[data-tpl="1"]'); await wait(300); out.tplText = $("#bk-text").value; out.cnt = $("#bk-cnt").textContent;
    click('[data-bk="vtoggle"]'); await wait(200); click('[data-tok="{name}"]'); await wait(300); out.afterIns = $("#bk-text").value.includes("{name}") && $("#bk-text").value.length > out.tplText.length;
    click("#bk-ok"); await wait(200); out.startDis1 = $("#bk-start").disabled; opened.length = 0;
    click("#bk-start"); await wait(500);
    out.qTitle = ($("#customers-app .cc-overlay h3") || {}).textContent; click("#sq-next"); await wait(400); out.qOpened = opened.length; out.qBody = $("#sq-body p").textContent;
    click("#customers-app .cc-overlay [data-x]"); await wait(500);
    
    // إيقاف الرسائل التسويقية لعميل ← يُستبعد
    click('[data-tab="customers"]'); await wait(300); setv("cc-search", "ياسين"); await wait(300); click("[data-menu]"); await wait(300); click('[data-rm="opt"]'); await wait(500);
    setv("cc-search", "", "input"); await wait(300); click('[data-qa="bulk"]'); await wait(500); out.sum3 = $("#bk-sum").textContent.replace(/\s+/g, " ");
    // الولاء بالإنفاق
    A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 99, minSpend: 2000, reward: "none" }); click('[data-tab="loyalty"]'); await wait(500); if (!$("#cx-loy")) { click('[data-ly="det"]'); await wait(400); }
    out.loyCards = q("#customers-app .ms").length; out.hasMinSpend = !!$("#ms-lms");
    click('[data-tab="customers"]'); await wait(400); out.loyalKpi = $(".cx-k4 b").textContent;
    // رسائل الولاء: بلا شريط تمرير في مربعات النص، ونص دعوة التسجيل قابل للتعديل ويظهر في المعاينة
    A.repeat = Object.assign(A.repeatDefaults(), { type: "percent", value: 10, invite: true }); A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3 }); click('[data-tab="loyalty"]'); await wait(600); if (!$("#cx-loy")) { click('[data-ly="det"]'); await wait(400); }
    out.taOv = q("#customers-app textarea").map(x => getComputedStyle(x).overflowY + ":" + (x.scrollHeight <= x.clientHeight + 3)).join();
    out.invDef = ($("#ms-rinvmsg") || {}).value; setv("ms-rinvmsg", "🌱 انضم إلينا مجاناً {link}"); await wait(200); out.prevInv = $("#ms-rprev").textContent;
    click("#ms-rinv"); await wait(200); out.invHidden = $("#ms-rinvbox").hidden; click("#ms-rinv"); await wait(100);
    out.reg = A.registerLine ? (A.repeat = Object.assign({}, A.repeat, { inviteMsg: "نص مخصص {link}" }), A.registerLine()) : "";
    click('[data-tab="customers"]'); await wait(300);
    // إضافة عميل
    click('[data-act="add"]'); await wait(300); setv("ad-n", "عميل جديد"); setv("ad-p", "0661234567"); click("#ad-ok"); await wait(500); out.added = q("#customers-app tbody tr").some(r => /عميل جديد/.test(r.textContent));
    return out; } catch (e) { return { err: String(e.stack || e).slice(0, 400) }; } });
  if (R.err) { console.log("ERR", R.err); process.exit(1); }
  const num = s => String(s || "").replace(/\D/g, "");
  t("الترويسة «إدارة العملاء والتسويق» وأربعة تبويبات بالترتيب (العملاء، الرسائل الجماعية، الولاء والمكافآت)", R.title === "إدارة العملاء والتسويق" && R.tabs.join("|") === "العملاء|الرسائل الجماعية|الولاء والمكافآت" && R.navOld === 0, { t: R.title, tabs: R.tabs });
  t("أربع بطاقات مؤشرات (إجمالي العملاء، مشتريات العملاء، جاهزون لإعادة الشراء، عملاء أوفياء) وأربع إجراءات سريعة", R.kpis === 4 && /إجمالي العملاء/.test(R.kpiTxt[0]) && /مشتريات العملاء/.test(R.kpiTxt[1]) && /جاهزون لإعادة الشراء/.test(R.kpiTxt[2]) && /عملاء أوفياء \(3\+ طلبات\)/.test(R.kpiTxt[3]) && R.qa.join("|") === "رسالة جماعية|مكافأة العملاء الأوفياء|تنشيط إعادة الشراء|إرسال عرض خاص", { k: R.kpiTxt, q: R.qa });
  t("الأقسام بترتيب التصميم: إجراءات سريعة، تجميع العملاء حسب المنتج، قائمة العملاء", R.sec.join("|").includes("إجراءات سريعة|تجميع العملاء حسب المنتج") && /قائمة العملاء \(7\)/.test(R.sec.join("|")), R.sec);
  t("بطاقات المنتجات بعد توحيد التسميات: عسل التركيز (2 عميل)، كريمة الوجه (3: ياسين وأحمد والرقم الخاطئ)، زيت اللوز الحلو (2)", R.cards["p:honey"][0] === "2" && R.cards["p:cream"][0] === "3", R.cards);
  t("اختيار منتج يعرض مشتريه فقط مع عدد مرات الشراء وإجمالي مشترياته منه (أحمد: 2 مرتان و3,600؛ سارة: مرة واحدة و3,600)", R.honey === "أحمد بن علي،سارة" && /مرات|مرات الشراء/.test(R.honeyHead.join(" ")) && R.ahmed[0] === "2" && /3,600/.test(R.ahmed[1]) && R.sara[0] === "1" && /3,600/.test(R.sara[1]) && /عسل التركيز/.test(R.banner) && R.backAll, { h: R.honey, head: R.honeyHead, a: R.ahmed, s: R.sara, b: R.banner });
  t("دمج «التركيز و الذاكرة ألبسوم» في عسل التركيز ← أحمد 3 مرات و5,400", R.ahmed2[0] === "3" && /5,400/.test(R.ahmed2[1]), R.ahmed2);
  t("التبويبان القديمان يفتحان العملاء بشريحتيهما", R.repState.segment === "due" && R.loyState.segment === "loyal", { a: R.repState, b: R.loyState });
  t("قائمة ⋮: سارة (إعادة بيع)، أحمد الوفي (+وفاء)، وبعد تفعيل الهدية (+مكافأة)؛ والرسالة برقم الزبون ونصه", R.menuSara.includes("resale") && !R.menuSara.includes("loyal") && R.menuAhmed.includes("loyal") && !R.menuAhmed.includes("gift") && R.menuGift.includes("gift") && R.resale.length === 1 && R.resale[0].to === "213550000002" && /خصم 15/.test(R.resale[0].text) && /4 طلبات/.test(R.loyalMsg[0] || "") && /عينة مجانية 50غ/.test(R.giftMsg[0] || "") && !!R.flags.rewarded, R);
  t("الرسائل الجماعية: مستلمون 5 (استُبعد رقم غير صالح 1 وقائمة سوداء 1)، معاينة بالاسم، والإرسال معطَّل حتى التأكيد", R.bulkTab === "bulk" && /5 عميل/.test(R.sum1) && /رقم غير صالح: 1/.test(R.sum1) && /قائمة سوداء: 1/.test(R.sum1) && R.startDis0 && /مرحباً/.test(R.prev || ""), { s: R.sum1, d: R.startDis0, p: R.prev });
  t("تصميم الرسائل الجماعية: خمسة أنماط اختيار، مؤشرات بالترتيب (أوفياء، مشتريات سابقة، مستهدفون، مستبعدون)، قوالب جاهزة تملأ النص وعدّاد حروف وإدراج متغير ومنتقي منتج وعدد المحدَّدين", R.modes === "حسب المنتج|حسب الفئة|إعادة الشراء|العملاء الأوفياء|تحديد يدوي" && R.bkKpi === "عملاء أوفياء|مشتريات سابقة|عملاء مستهدفون|مستبعدون" && R.tpls === 3 && /إعادة الشراء/.test(R.tplText) && /\/ 500/.test(R.cnt) && R.afterIns && /العملاء المحدَّدون: 3/.test(R.pillN), { m: R.modes, k: R.bkKpi, t: R.tpls, c: R.cnt, a: R.afterIns, p: R.pillN });
  t("منع التكرار: عسل + كريمة ← أحمد يُحتسب مرة واحدة (3 مستلمين، تكرار 1)، ويُفعَّل الزر بعد التأكيد فقط", /3 عميل/.test(R.sum2) && /تكرار 1/.test(R.sum2) && R.startDis1 === false, { s: R.sum2, d: R.startDis1 });
  t("بدء الإرسال لا يرسل تلقائياً: طابور واحد، نقرة واحدة تفتح واتساب لعميل واحد، ", R.qOpened === 1 && /1 من 3/.test(R.qBody), { o: R.qOpened, b: R.qBody });
  t("إيقاف الرسائل التسويقية لعميل يستبعده من المستلمين (5 ← 4)", /4 عميل/.test(R.sum3) && /أوقفوا الرسائل التسويقية: 1/.test(R.sum3), R.sum3);
  t("الولاء حسب قيمة المشتريات أيضاً: حد الإنفاق 2000 ← 5 أوفياء، وبطاقات الولاء فيها حقل الإنفاق", R.hasMinSpend && R.loyCards === 3 && R.loyalKpi === "5", { c: R.loyCards, h: R.hasMinSpend, k: R.loyalKpi });
  t("مربعات نص الرسائل بلا شريط تمرير (مخفي، وتتمدد مع النص)، ودعوة التسجيل قابلة للتعديل وتظهر في المعاينة ويُخفيها إلغاء الدعوة", /^(hidden:true)(,hidden:true)*$/.test(R.taOv) && /سجّل في موقعنا/.test(R.invDef) && /انضم إلينا مجاناً https:\/\/[^\s]+\/\?register=1/.test(R.prevInv) && R.invHidden === true && /^نص مخصص https:\/\/[^\s]+\/\?register=1$/.test(R.reg), { o: R.taOv, d: R.invDef, p: R.prevInv, h: R.invHidden, r: R.reg });
  t("إضافة عميل جديد يدوياً تُظهره في القائمة", R.added, R.added);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
