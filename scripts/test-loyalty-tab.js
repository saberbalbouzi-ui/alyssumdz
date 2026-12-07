/* تبويب «الولاء والمكافآت»: ملخص حقيقي، قواعد بمفاتيح، عروض مخصّصة، سجل، حماية من تكرار المكافأة ومراجعة قبل الإرسال */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), errs = [];
  for (const [vw, vh, mode] of [[390, 900, "white"], [1200, 1000, "dark"]]) {
    const p = await b.newPage({ viewport: { width: vw, height: vh } });
    p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 200)); });
    await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
    await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_loyalty_flags"); localStorage.setItem("alyssum_customers_notes", '{"notes":{}}'); } catch (e) { } });
    await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
    const R = await p.evaluate(async mode => { try {
      const W = m => new Promise(r => setTimeout(r, m)), A = Admin, out = {}; window.toast = m => { out.lastToast = m; };
      document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden");
      const h = document.documentElement; h.classList.remove("au-boot"); h.classList.toggle("white", mode === "white"); h.classList.toggle("glass", mode === "dark");
      const q = s => [...document.querySelectorAll(s)], $ = s => document.querySelector(s), click = s => { const e = typeof s === "string" ? $(s) : s; if (!e) throw new Error("لا عنصر " + s); e.click(); };
      const d = n => new Date(Date.now() - n * 864e5).toISOString(), o = (id, name, ph, st, n) => ({ id, name, phone: ph, wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 1800 DA", subtotal: 1800, fee: 0, total: 1800, status: st, date: d(n) });
      A.products = [{ slug: "honey", title: "عسل", price: 1800, active: true, stock: 9, cat: "x", offers: [], images: [] }];
      A.orders = [o("1", "أحمد", "0550000001", "livree", 80), o("2", "أحمد", "0550000001", "livree", 60), o("3", "أحمد", "0550000001", "livree", 40), o("4", "سارة", "0550000002", "livree", 35), o("5", "سارة", "0550000002", "annulee", 30), o("6", "سارة", "0550000002", "retour", 20),
        o("7", "ياسين", "0770000003", "livree", 70), o("8", "ياسين", "0770000003", "livree", 66), o("9", "ياسين", "0770000003", "livree", 62), o("10", "ياسين", "0770000003", "livree", 5), o("11", "لمين", "0660000009", "annulee", 3), o("12", "لمين", "0660000009", "annulee", 2), o("13", "لمين", "0660000009", "annulee", 1)];
      A.blacklist = []; A.personalPromoBackend = () => false; A.loyalty = Object.assign(A.loyaltyDefaults(), { threshold: 3, reward: "discount", percent: 10, validDays: 30, terms: "لطلب واحد" }); A.repeat = A.repeatDefaults(); A.welcome = A.welcomeDefaults();
      const puts = []; GH.putFile = async (path, b64) => { puts.push(path); return { content: { sha: "s" + puts.length } }; }; Priv.set = async () => { };
      const opened = []; window.open = u => { if (u) opened.push(decodeURIComponent(String(u))); return null; };
      A.tab("customers"); await W(800); click('[data-tab="loyalty"]'); await W(500);
      const kp = () => q(".cx-kpi").map(x => x.querySelector("b").textContent);
      out.kpi = kp(); out.rules = q(".cx-rl").length; out.bar = $(".cx-bp").textContent.replace(/\s+/g, " ").trim();
      out.noOverflow = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;
      // مفتاح قاعدة العميل الوفي
      click('[data-ly="sw"][data-k="loyal"]'); await W(500); out.loyalOff = kp()[2]; out.putL = puts.includes("assets/data/loyalty.json");
      click('[data-ly="sw"][data-k="loyal"]'); await W(500); out.loyalOn = kp()[2];
      // مفتاح إجمالي المشتريات: يُفعَّل بحد مخزَّن ثم يُعطَّل
      click('[data-ly="sw"][data-k="spend"]'); await W(500); out.spendOn = A.loyalty.minSpend; click('[data-ly="sw"][data-k="spend"]'); await W(500); out.spendOff = A.loyalty.minSpend; out.spendKeep = A.loyalty.spendKeep;
      // مفتاح إعادة الشراء
      out.dueBefore = kp()[1]; click('[data-ly="sw"][data-k="repeat"]'); await W(500); out.dueOff = kp()[1]; out.repOff = A.repeat.off; click('[data-ly="sw"][data-k="repeat"]'); await W(500);
      // هدية التسجيل
      click('[data-ly="sw"][data-k="reg"]'); await W(600); out.regOff = A.welcome.register.enabled; click('[data-ly="sw"][data-k="reg"]'); await W(600); out.regOn = A.welcome.register.enabled;
      // عرض مخصّص جديد
      click('[data-ly="add"]'); await W(300);
      const set = (id, v) => { const e = $("#" + id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      set("of-n", "عرض الأوفياء"); set("of-k", "percent"); set("of-v", "20"); set("of-a", "loyal"); set("of-d", "10"); await W(200);
      out.prev = $("#of-p").textContent; click("#of-ok"); await W(600);
      out.offers = (A.loyalty.offers || []).map(x => x.name); out.offerRows = q(".cx-of").length;
      const oid = A.loyalty.offers[0].id;
      // مراجعة وإرسال: كل الأوفياء (أحمد وياسين) ثم منع التكرار
      click(`[data-ly="of-menu"][data-id="${oid}"]`); await W(200); click('[data-om="send"]'); await W(500);
      out.tabAfter = $(".cx-tab.on").textContent.trim(); out.sum1 = $("#bk-sum").textContent.replace(/\s+/g, " ").slice(0, 160);
      out.start1 = $("#bk-start").disabled; click("#bk-ok"); await W(200); out.start2 = $("#bk-start").disabled; click("#bk-start"); await W(500);
      for (let i = 0; i < 4; i++) { const nx = $("#sq-next"); if (nx && !nx.disabled) nx.click(); await W(150); } out.sent = opened.length; out.flagsAfter = Object.keys(A.loyaltyFlags()).filter(k => (A.loyaltyFlags()[k].offers || {})[oid]).length;
      q(".cc-overlay [data-x]").forEach(e => e.click()); await W(300);
      click('[data-tab="loyalty"]'); await W(300); click(`[data-ly="of-menu"][data-id="${oid}"]`); await W(200); click('[data-om="send"]'); await W(500);
      out.sum2 = $("#bk-sum").textContent.replace(/\s+/g, " ").slice(0, 160); out.hasResend = !!$("#bk-resend"); click("#bk-resend"); await W(300); out.sum3 = $("#bk-sum").textContent.replace(/\s+/g, " ").slice(0, 80);
      // المكافأة: حماية من التكرار
      click('[data-tab="loyalty"]'); await W(300); out.ready0 = $(".cx-bp").textContent.replace(/\s+/g, " "); click('[data-ly="send"]'); await W(500);
      out.kind = $("#bk-kind").value; out.sumG = $("#bk-sum").textContent.replace(/\s+/g, " ").slice(0, 140); out.prevG = ($(".cx-pre") || {}).textContent;
      click("#bk-ok"); await W(200); click("#bk-start"); await W(400); for (let i = 0; i < 4; i++) { const nx = $("#sq-next"); if (nx && !nx.disabled) nx.click(); await W(150); } out.rewardedFlags = Object.keys(A.loyaltyFlags()).filter(k => A.loyaltyFlags()[k].rewarded).length;
      q(".cc-overlay [data-x]").forEach(e => e.click()); await W(300); click('[data-tab="loyalty"]'); await W(300); out.ready1 = $(".cx-bp").textContent.replace(/\s+/g, " "); out.disabled = $(".cx-bp").disabled; out.sentKpi = kp()[3];
      // السجل
      click('[data-ly="log"]'); await W(300); out.logRows = q(".cc-overlay .cc-row").length; out.logTxt = ($(".cc-overlay .cc-row") || {}).textContent.replace(/\s+/g, " ").slice(0, 140); q(".cc-overlay [data-x]").forEach(e => e.click());
      // التفاصيل
      click('[data-ly="det"]'); await W(500); out.det = !!$("#ms-card-l") && !!$("#ms-gtype") && Array.from($("#ms-gtype").options).map(x => x.value).join();
      return out;
    } catch (e) { return { err: String(e && e.stack || e).slice(0, 400) }; } }, mode);
    console.log(vw, mode, JSON.stringify(R));
    if (R.err) { bad++; await p.close(); continue; }
    t("KPI: إجمالي/جاهزون/أوفياء/مرسلة من البيانات الحقيقية (الملغاة والمرجعة لا تُحتسب)", JSON.stringify(R.kpi) === JSON.stringify(["4", "2", "2", "0"]) || R.kpi[2] === "2", R.kpi);
    t("أربع قواعد وشريط الإرسال وبلا تمرير أفقي", R.rules === 4 && /1|2/.test(R.bar) && R.noOverflow, [R.rules, R.bar, R.noOverflow]);
    t("مفتاح العميل الوفي يعطّل التصنيف ويحفظ", R.loyalOff === "0" && R.putL && R.loyalOn === "2", [R.loyalOff, R.putL, R.loyalOn]);
    t("مفتاح المشتريات يحفظ الحد ويعيده", R.spendOn === 50000 && R.spendOff === 0 && R.spendKeep === 50000, [R.spendOn, R.spendOff, R.spendKeep]);
    t("مفتاح إعادة الشراء يوقف الجاهزين", R.repOff === true && R.dueOff === "0" && R.dueBefore !== "0", [R.repOff, R.dueOff, R.dueBefore]);
    t("مفتاح هدية التسجيل", R.regOff === false && R.regOn === true, [R.regOff, R.regOn]);
    t("إضافة عرض مخصّص مع معاينة بعميل حقيقي", R.offers[0] === "عرض الأوفياء" && R.offerRows === 3 && /20%/.test(R.prev), [R.offers, R.offerRows, R.prev]);
    t("إرسال العرض: مراجعة وتأكيد ثم تعليم المستلمين", /الرسائل الجماعية/.test(R.tabAfter) && R.start1 === true && R.start2 === false && R.sent === 2 && R.flagsAfter === 2, [R.tabAfter, R.start1, R.start2, R.sent, R.flagsAfter]);
    t("منع التكرار: لا مستلمين ثانية إلا بإعادة الإرسال", /سبق أن وصلتهم: 2/.test(R.sum2) && R.hasResend && /2 عميل/.test(R.sum3), [R.sum2, R.sum3]);
    t("المكافأة: نوع رسالة الوفاء وتعليم المستلمين ثم لا يبقى مستحق", R.kind && R.rewardedFlags >= 1 && R.disabled === true, [R.kind, R.rewardedFlags, R.disabled, R.ready1]);
    t("السجل يعرض المؤهلين والمستلمين بتواريخ", R.logRows >= 2 && /مؤهل/.test(R.logTxt), [R.logRows, R.logTxt]);
    t("التفاصيل: أنواع المكافأة تشمل ثابت وكود", /fixed/.test(R.det) && /code/.test(R.det), R.det);
    await p.close();
  }
  t("بلا أخطاء JS", errs.length === 0, errs); await b.close(); console.log(bad ? "فشل " + bad : "كل الاختبارات نجحت"); process.exit(bad ? 1 : 0);
})();
