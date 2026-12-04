/* العملاء الموحَّد (كان: إعادة الشراء + العملاء + الزبائن الأوفياء): (1) لا أزرار قديمة في القائمة وشارة للعملاء، والتبويبان القديمان يفتحان العملاء بشريحتهما؛ (2) توحيد تسميات المنتج في منتج واحد (بالمطابقة وبالدمج اليدوي)؛ (3) فلترة بالمنتج للمسلَّمين فقط؛ (4) رسالة إعادة البيع ورسالة الوفاء والهدية تُفتح بواتساب بنصوصها وتُسجَّل؛ (5) طابور جماعي؛ (6) حفظ الرسائل والإعدادات */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_repeat_sent"); localStorage.removeItem("alyssum_loyalty_flags"); localStorage.setItem("alyssum_customers_notes", '{"notes":{}}'); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => {
    const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    const q = s => [...document.querySelectorAll(s)], names = () => q("#customers-app tbody tr[data-customer]").map(r => r.children[1].querySelector("b").textContent).sort().join("،");
    A.products = [{ slug: "honey", title: "عسل التركيز", price: 1800, active: true, stock: 9, cat: "x", offers: [], images: [] }, { slug: "cream", title: "كريمة الوجه", price: 2400, active: true, stock: 9, cat: "x", offers: [], images: [] }];
    const d = n => new Date(Date.now() - n * 864e5).toISOString(), o = (id, name, ph, st, items, n) => ({ id, name, phone: ph, wilaya: "Alger", commune: "x", dtype: "home", items, subtotal: 1800, fee: 600, total: 2400, status: st, date: d(n), extra: {}, note: "" });
    A.orders = [o("1", "أحمد بن علي", "0550000001", "livree", "عسل التركيز ×1 = 1800 DA", 40), o("2", "أحمد بن علي", "0550000001", "livree", "التركيز و الذاكرة ألبسوم ×1 = 1800 DA", 30), o("3", "أحمد بن علي", "0550000001", "livree", "عسل التركيز ×1 = 1800 DA", 20),
      o("4", "سارة", "0550000002", "livree", "عسل التركيز (500g) ×2 = 3600 DA", 35), o("5", "ياسين", "0550000003", "livree", "كريمة الوجه ×1 = 2400 DA", 5), o("6", "كمال", "0550000004", "nouvelle", "عسل التركيز ×1 = 1800 DA", 1),
      o("7", "لمين", "0550000005", "livree", "زيت اللوز الحلو ×1 = 900 DA", 50), o("8", "نادية", "0550000006", "livree", "زيت لوز حلو ×1 = 900 DA", 44)];
    A.personalPromoBackend = () => false;
    out.navOld = q(".nav-btn").filter(x => /tab\('(repeat|loyalty)'/.test(x.getAttribute("onclick") || "")).length;
    out.tabsOld = ["tab-repeat", "tab-loyalty"].map(i => !!document.getElementById(i));
    A.tab("customers"); await wait(900);
    out.opts = q("#cc-prod option").map(x => x.textContent); out.badge = (document.getElementById("nb-customers") || {}).textContent;
    out.all = names();
    // 1) التبويبان القديمان
    A.tab("repeat"); await wait(500); out.repState = AdminCustomers.state(); out.repRows = names(); out.repVisible = !document.getElementById("tab-customers").classList.contains("hidden");
    A.tab("loyalty"); await wait(500); out.loyState = AdminCustomers.state(); out.loyRows = names();
    A.tab("customers"); await wait(300); document.querySelector('[data-seg="all"]').click(); await wait(200);
    // 2) فلترة المنتج: مسلَّم فقط
    const pick = v => { const s = document.getElementById("cc-prod"); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); };
    pick("p:honey"); await wait(300); out.honey = names();
    pick("p:cream"); await wait(300); out.cream = names();
    // 3) الدمج اليدوي: «التركيز و الذاكرة ألبسوم» ← عسل التركيز
    pick(""); await wait(200); document.querySelector('[data-act="merge"]').click(); await wait(300);
    const sel = document.querySelector('[data-mg]'); out.mergeRows = q("[data-mg]").length;
    const mg = q("[data-mg]").find(s => /الذاكرة/.test(s.closest(".cc-row").querySelector("b").textContent)); mg.value = "p:honey"; document.getElementById("mg-save").click(); await wait(500);
    out.optsAfter = q("#cc-prod option").map(x => x.textContent);
    pick("p:honey"); await wait(300); out.honey2 = names(); pick(""); await wait(200);
    // 4) إرسال إعادة البيع
    A.repeat = Object.assign(A.repeatDefaults(), { type: "percent", value: 15, code: "BACK15", validDays: 7, invite: false, message: "مرحباً {name} بخصوص {product}: {offer} {link}" });
    A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3, reward: "none" }); A._rpPick = {};
    const opened = []; window.open = (u) => { if (u) { opened.push(String(u)); return null; } return { location: { set href(v) { opened.push(String(v)); } }, close() { } }; };
    document.getElementById("cc-search").value = "سارة"; document.getElementById("cc-search").dispatchEvent(new Event("input", { bubbles: true })); await wait(300);
    document.querySelector('[data-send="resale"]').click(); await wait(500);
    out.resale = opened.map(u => ({ to: (u.match(/wa\.me\/(\d+)/) || [])[1], text: decodeURIComponent(u.split("?text=")[1] || "") }));
    out.sentMark = !!JSON.parse(localStorage.getItem("alyssum_repeat_sent") || "{}")["0550000002"];
    // 5) وفاء وهدية
    document.getElementById("cc-search").value = "أحمد"; document.getElementById("cc-search").dispatchEvent(new Event("input", { bubbles: true })); await wait(300);
    out.btnsNoGift = q("[data-send]").map(b => b.dataset.send);
    opened.length = 0; document.querySelector('[data-send="loyal"]').click(); await wait(300);
    out.loyalMsg = opened.map(u => decodeURIComponent(u.split("?text=")[1] || ""));
    A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3, reward: "gift", gift: "عينة مجانية 50غ" }); AdminCustomers.render(); await wait(300);
    out.btnsGift = q("[data-send]").map(b => b.dataset.send);
    opened.length = 0; document.querySelector('[data-send="gift"]').click(); await wait(300);
    out.giftMsg = opened.map(u => decodeURIComponent(u.split("?text=")[1] || ""));
    out.flags = JSON.parse(localStorage.getItem("alyssum_loyalty_flags") || "{}")["0550000001"] || {};
    // 6) طابور جماعي لإعادة البيع
    document.getElementById("cc-search").value = ""; document.getElementById("cc-search").dispatchEvent(new Event("input", { bubbles: true })); await wait(300);
    document.querySelector('[data-act="pickall"]').click(); await wait(300);
    out.bulkLabel = document.querySelector('[data-bulk="resale"]').textContent; opened.length = 0;
    document.querySelector('[data-bulk="resale"]').click(); await wait(300);
    out.q0 = document.querySelector("#sq-body p").textContent; document.getElementById("sq-next").click(); await wait(400); document.getElementById("sq-next").click(); await wait(400);
    out.qOpened = opened.length; out.q1 = document.querySelector("#sq-body p").textContent;
    document.querySelector("#customers-app [data-x]").click(); await wait(200);
    // 7) حفظ الرسائل
    const puts = []; const oldPut = GH.putFile; GH.putFile = async (f, b64, sha, m) => { puts.push([f, JSON.parse(decodeURIComponent(escape(atob(b64))))]); return { content: { sha: "x" } }; };
    document.querySelector('[data-act="msgs"]').click(); await wait(400);
    out.msgCards = q("#customers-app .ms").length; out.prevR = document.getElementById("ms-rprev").textContent.slice(0, 80);
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
    set("ms-rmsg", "رسالة جديدة {name} {offer}"); set("ms-rval", "20");
    document.querySelector('[data-ms="saveR"]').click(); await wait(500);
    set("ms-lth", "4"); set("ms-lmsg", "شكراً {name} على {orders}"); const gt = document.getElementById("ms-gtype"); gt.value = "discount"; gt.dispatchEvent(new Event("change", { bubbles: true })); set("ms-gpc", "12"); set("ms-gmsg", "هديتك {gift}");
    out.prevG = document.getElementById("ms-gprev").textContent;
    document.querySelector('[data-ms="saveL"]').click(); await wait(500); GH.putFile = oldPut;
    out.puts = puts.map(x => [x[0], x[1]]);
    document.querySelector('[data-ms="back"]').click(); await wait(300); out.back = !!document.querySelector("#cc-prod");
    return out; });
  t("القائمة بلا «إعادة الشراء» و«الزبائن الأوفياء» وصفحاتهما القديمة محذوفة، وللعملاء شارة", R.navOld === 0 && R.tabsOld.every(x => !x) && /^\d+$/.test(R.badge || ""), { n: R.navOld, tabs: R.tabsOld, b: R.badge });
  t("توحيد التسميات: «عسل التركيز» و«عسل التركيز (500g)» منتج واحد (2 زبون)، و«زيت اللوز الحلو»=«زيت لوز حلو» (2)", R.opts.includes("عسل التركيز (2)") && R.opts.includes("زيت اللوز الحلو (2)") && R.opts.length === 5, R.opts);
  t("تبويب «إعادة الشراء» القديم يفتح العملاء بشريحة «جاهز لإعادة الشراء»، و«الأوفياء» بشريحة «وفي»", R.repVisible && R.repState.segment === "due" && R.loyState.segment === "loyal" && R.loyRows === "أحمد بن علي" && !/كمال/.test(R.repRows), { r: R.repState, l: R.loyState, rr: R.repRows, lr: R.loyRows });
  t("فلترة المنتج: «عسل التركيز» ← المسلَّمون فقط (أحمد، سارة؛ لا كمال غير المسلَّم)، و«كريمة الوجه» ← ياسين", R.honey === "أحمد بن علي،سارة" && R.cream === "ياسين", { h: R.honey, c: R.cream });
  t("الدمج اليدوي: تسمية «التركيز و الذاكرة ألبسوم» تُدمج في «عسل التركيز» فتختفي من القائمة ويبقى أحمد وسارة", R.mergeRows >= 1 && R.optsAfter.length === 4 && !R.optsAfter.some(x => /الذاكرة/.test(x)) && R.honey2 === "أحمد بن علي،سارة", { m: R.mergeRows, o: R.optsAfter, h: R.honey2 });
  t("إعادة البيع: يفتح واتساب برقم الزبون برسالته (الاسم والمنتج والعرض ورابط المنتج) ويُسجَّل", R.resale.length === 1 && R.resale[0].to === "213550000002" && /سارة/.test(R.resale[0].text) && /عسل التركيز/.test(R.resale[0].text) && /خصم 15%/.test(R.resale[0].text) && /\/p\/honey\//.test(R.resale[0].text) && R.sentMark, R.resale);
  t("الوفاء: زر «وفاء» للوفي فقط، و«هدية» لا يظهر بلا هدية؛ ورسالة الوفاء بعدد الطلبات", R.btnsNoGift.join() === "resale,loyal" && /3 طلبات/.test(R.loyalMsg[0] || ""), { b: R.btnsNoGift, m: R.loyalMsg });
  t("الهدية: بعد تفعيلها يظهر زر «هدية»، والرسالة تحمل وصفها، ويُعلَّم «مُنحت»", R.btnsGift.join() === "resale,loyal,gift" && /عينة مجانية 50غ/.test(R.giftMsg[0] || "") && !!R.flags.rewarded, { b: R.btnsGift, m: R.giftMsg, f: R.flags });
  t("الطابور الجماعي: تحديد كل النتائج ← زر بعددهم، وكل نقرة تفتح واتساب لزبون واحد", /\(6\)/.test(R.bulkLabel) && /0 من 6/.test(R.q0) && R.qOpened === 2 && /2 من 6/.test(R.q1), { l: R.bulkLabel, q0: R.q0, o: R.qOpened, q1: R.q1 });
  t("الرسائل والهدايا: ثلاث بطاقات مع معاينة، والحفظ يكتب إعدادات إعادة البيع (الرسالة والقيمة) ثم الوفاء والهدية (الحد والنوع والنسبة والرسالتين)", R.msgCards === 4 && R.puts.length === 2 && R.puts[0][0] === "assets/data/repeat.json" && R.puts[0][1].message === "رسالة جديدة {name} {offer}" && R.puts[0][1].value === 20 && R.puts[1][0] === "assets/data/loyalty.json" && R.puts[1][1].threshold === 4 && R.puts[1][1].reward === "discount" && R.puts[1][1].percent === 12 && R.puts[1][1].giftMessage === "هديتك {gift}" && R.puts[1][1].message === "شكراً {name} على {orders}", { c: R.msgCards, p: R.puts });
  t("الزر «رجوع إلى العملاء» يعيد القائمة", R.back, R.back);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
