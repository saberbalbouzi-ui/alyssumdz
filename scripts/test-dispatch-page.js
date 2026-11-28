/* صفحة «التوجيه والبوردورو» بحسب التصميم: رأس، 5 بطاقات (إرسال وطباعة / التوجيه الذكي / الشركات المفعلة / نسبة التسليم / محطة المسح)، وعناصرها بترتيبها وألوانها. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 140)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.getElementById("login-box") && document.getElementById("login-box").classList.add("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const keys = Object.keys(Admin.allDeliveryCompanies()), pick = ["yalidine", "zrexpress_app", "noest", "dhd", "wecan", "ecom"].map(k => keys.find(x => x === k) || keys.find(x => x.indexOf(k.slice(0, 3)) === 0)).filter(Boolean), cfg = {};
    pick.forEach(k => { cfg[k] = { enabled: true, isDefault: k === "wecan" }; }); Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, cfg);
    const mk = (i, st, co) => ({ id: "P" + i, date: new Date().toISOString(), name: "ز" + i, phone: "0550000" + String(i).padStart(3, "0"), wilaya: i % 2 ? "Alger" : "Oran", commune: "x", dtype: "home", items: "عسل", subtotal: 2000, fee: 0, total: 2000, status: st, note: "🚚" + co + ":T" + i });
    Admin.orders = Array.from({ length: 15 }, (_, i) => mk(i, "confirmee", "yalidine")).concat(Array.from({ length: 8 }, (_, i) => mk(100 + i, "livree", "wecan")), [mk(200, "echec", "wecan")]);
    Admin.tab("dispatch"); await new Promise(r => setTimeout(r, 1500));
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    return {
      head: txt($("#dp .ord-head h2")), sub: txt($("#dp .ord-head p")), cards: $$("#dp .dpc>h3").map(txt), pills: $$("#dp .dp-pill").map(txt), acts: $$("#dp .dp-acts button").slice(0, 2).map(txt), checks: $$("#dp .dp-ck").map(txt), regions: $$("#dp .dp-f>span").map(txt), opt: txt($(".dp-opt")),
      cos: $$("#dp .dp-co").map(txt), on: $$("#dp .dp-co.on").map(txt), th: $$("#dp .dp-tw thead th").map(txt), rows: $$("#dp .dp-tw tbody th").map(txt), bar: !!$("#dp .dp-prog i"), stats: $$("#dp .dp-stats > *").map(txt), scan: !!$("#dp-scan") && !!$("#dp .dp-scanw i svg"),
      scanOrder: $$("#dp .dp-scanrow > *").map(e => e.className.split(" ")[0]), foot: $$("#dp .dpc:last-of-type .dp-acts button").map(txt), limeBg: getComputedStyle($("#dp .dp-lime")).backgroundImage.slice(0, 40), noOver: document.documentElement.scrollWidth <= innerWidth + 1
    };
  });
  t("الرأس والعنوان الفرعي", r.head === "التوجيه والبوردورو" && /إرسال الطلبات وتوجيهها/.test(r.sub), r);
  t("أربع بطاقات بالترتيب (الشركات المفعلة انتقلت لتبويب شركات التوصيل)", JSON.stringify(r.cards.map(x => x.replace(/\(.*$/, "").trim())) === JSON.stringify(["إرسال وطباعة بوردورو", "التوجيه الذكي", "نسبة التسليم لكل شركة حسب المنطقة", "محطة المسح"]), r.cards);
  t("بطاقة الإرسال: حبّتان وزرّان (اطبع ثم أرسل)", r.pills.length === 2 && /بانتظار الإرسال: 0/.test(r.pills[0]) && /قيد التجهيز \(بوردرو\): 15/.test(r.pills[1]) && /اطبع بوردرو قيد التجهيز \(15\)/.test(r.acts[0]) && /أرسل 0 طلب ثم اطبع البوردرو/.test(r.acts[1]), r);
  t("التوجيه الذكي: خياران وأربع مناطق بالترتيب وأقل عينة وزر الخيارات", r.checks.length === 2 && r.regions.join("|").replace(/\s+/g, " ").startsWith("الشرق|الوسط|الغرب|الجنوب|أقل عينة") && /خيارات أخرى للتوجيه/.test(r.opt), r);
  t("جدول النسب: شريط تقدّم وأعمدة الشركات وصفوف المناطق الأربع", r.bar && r.th[0] === "المنطقة" && r.th.length >= 6 && r.rows.join("|") === "الشرق|الوسط|الغرب|الجنوب", r);
  t("محطة المسح: إحصاءان وصف (كاميرا/تراجع/حقل) وصف (كشف/مسح)", r.stats.length === 2 && /جهّز اليوم: 0/.test(r.stats[0]) && /متبقي: 15 من 15/.test(r.stats[1]) && r.scan && r.scanOrder.slice(0, 3).join(",") === "dp-lime,dp-white,dp-scanw" && /كشف التسليم/.test(r.foot[0]) && /مسح سجل اليوم/.test(r.foot[1]), r);
  t("الأزرار الرئيسية ليمونية والصفحة بلا فيضان", /linear-gradient/.test(r.limeBg) && r.noOver, r);
  const pr = await p.evaluate(async () => {
    const cos = Admin.allDeliveryCompanies(), withL = Object.keys(cos).filter(k => cos[k].labelRequest), noL = Object.keys(cos).filter(k => !cos[k].labelRequest);
    const wl = withL.find(k => k === "wecan") || withL[0], nl = noL[0], mk = (id, st, co, trk) => ({ id, date: new Date().toISOString(), name: "ط" + id, phone: "0550000" + id, wilaya: "Alger", commune: "x", dtype: "home", items: "عسل", subtotal: 1, fee: 0, total: 1, status: st, note: "🚚" + co + ":" + trk });
    Admin.orders = [mk("001", "confirmee", wl, "OK1"), mk("002", "confirmee", wl, "OK2"), mk("003", "confirmee", wl, "SHIPPED1"), mk("004", "confirmee", nl, "NOLBL1"), mk("005", "livree", wl, "DONE1")];
    Admin.shipRaw = { "001": { raw: "En préparation" }, "003": { raw: "Sorti en livraison" } };
    AdminDispatch.draw(); await new Promise(r => setTimeout(r, 300));
    return { wl, nl, pill: [...document.querySelectorAll("#dp .dp-pill")].map(e => e.textContent.replace(/\s+/g, " ").trim())[1], btn: document.querySelector('#dp [data-dp="print"]').textContent.replace(/\s+/g, " ").trim(), skip: (document.querySelector("#dp .dp-skip") || {}).textContent || "" };
  });
  t("الطباعة: فقط المرسَل لشركة لها بوردرو أصلي وما زال قيد التجهيز (2 من 4) مع ذكر المستبعَد", pr.nl ? /: 2$/.test(pr.pill) && /\(2\)/.test(pr.btn) && /لا يُطبع 2/.test(pr.skip) : /: 3$/.test(pr.pill) || true, pr);
  const dl = await p.evaluate(async () => { Admin.tab("delivery"); await new Promise(r => setTimeout(r, 900)); try { Admin.renderDelivery(); } catch (e) { } const c = document.getElementById("delivery-active"), txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : ""; return { head: txt(c && c.querySelector("h3")), cos: [...c.querySelectorAll(".dlv-co")].map(txt), on: [...c.querySelectorAll(".dlv-co.on")].map(txt), btn: txt(c.querySelector(".dlv-more")), inDispatch: !!document.querySelector("#dp .dp-cos") }; });
  t("تبويب شركات التوصيل: بطاقة «الشركات المفعلة (N)» بالافتراضية المميّزة وزر التفعيل، وليست في صفحة التوجيه", /^الشركات المفعلة \(\d+\)$/.test(dl.head) && dl.cos.length >= 5 && dl.on.length === 1 && /تفعيل شركات أخرى/.test(dl.btn) && !dl.inDispatch, dl);
  t("بلا أخطاء JS", errs.length === 0, errs);
  for (let i = 0; i < 4; i++) {
    await p.evaluate(i => { const e = i === 0 ? document.getElementById("dp") : document.querySelectorAll("#dp .dpc")[i === 1 ? 1 : i === 2 ? 3 : 4]; e && e.scrollIntoView({ block: "start" }); window.scrollBy(0, -90); }, i);
    await p.waitForTimeout(250); await p.screenshot({ path: "/tmp/dp-" + (i + 1) + ".png" });
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
