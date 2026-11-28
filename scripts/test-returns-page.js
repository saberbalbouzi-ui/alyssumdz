/* صفحة «المرتجعات» بحسب التصميم: رأس وزر التسجيل، 4 بطاقات (طرود راجعة/النسبة/Retourné/Retour à récupérer)، بطاقة العدّاد والأكثر إرجاعاً، جدول الطرود بأعمدته الأربعة وأداة التحديد وقائمة Action بعمودين. NODE_PATH=/opt/node-tools/node_modules */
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
    const ks = Object.keys(Admin.allDeliveryCompanies()), wk = ks.find(k => k === "wecan") || ks[0], yk = ks.find(k => k === "yalidine") || ks[1]; Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { [wk]: { enabled: true, isDefault: true }, [yk]: { enabled: true, isDefault: false } });
    Object.keys(Admin.deliveryCfg).forEach(k => { if (k !== wk && k !== yk && Admin.deliveryCfg[k]) Admin.deliveryCfg[k].isDefault = false; });
    const mk = (i, st) => ({ id: "R" + i, date: new Date().toISOString(), name: "زبون" + i, phone: "05500000" + String(i).padStart(2, "0"), wilaya: "Biskra", commune: "x", dtype: "home", items: "عسل التركيز و تنشيط الذاكرة ×1 = 3200 DA", subtotal: 3200, fee: 0, total: 3200, status: st, note: "🚚" + wk + ":WS-" + i });
    const old = mk(5, "echec"); old.date = new Date(Date.now() - 40 * 864e5).toISOString(); const oth = mk(6, "echec"); oth.note = "🚚" + yk + ":YL-6";
    Admin.orders = [mk(1, "echec"), mk(2, "echec"), mk(3, "echec"), mk(4, "livree"), old, oth];
    window.__wk = wk; window.__yk = yk; Admin.shipRaw = { R1: { raw: "Retourné au vendeur" }, R2: { raw: "Retourné au vendeur" }, R3: { raw: "Retour à récupérer" }, R5: { raw: "Retourné au vendeur" }, R6: { raw: "Retourné au vendeur" } };
    Admin.tab("returns"); await new Promise(r => setTimeout(r, 1800));
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], txt = e => e ? e.textContent.replace(/\s+/g, " ").trim() : "";
    const out = { head: txt($("#rt .ord-head h2")), sub: txt($("#rt .ord-head p")), newBtn: txt($("#rt .rts-new")), stats: $$("#rt .rts-st").map(e => txt(e.querySelector("span")) + "=" + txt(e.querySelector("b"))), cls: $$("#rt .rts-st").map(e => e.className.replace("rts-st ", "")),
      halves: $$("#rt .rts-two h3").map(txt), cnts: $$("#rt .rts-cnts .rt-cnt").map(txt), set: txt($("#rt #rt-bl-set")), listTitle: txt($("#rt .rts-list h3")), th: $$("#rt .rts-list thead th:not(.ts-c)").map(txt), rows: $$("#rt .rts-list tbody tr").length, bar: !!$("#rt .ts-bar"), prog: !!$("#rt .rts-prog i"), manual: !!$("#rt .rt-manual"), noOver: document.documentElement.scrollWidth <= innerWidth + 1 };
    out.prodRight = (() => { const x = $$("#rt .rts-list thead th:not(.ts-c)").map(e => e.getBoundingClientRect().left); return x[0] > x[1] && x[1] > x[2] && x[2] > x[3]; })();
    out.firstCell = txt($("#rt .rts-list tbody tr .rts-id"));
    out.oneLine = $$("#rt .rts-list tbody tr").every(tr => [...tr.children].every(td => td.getBoundingClientRect().height < 60)); const rtw = $("#rt .rts-list .rt-table"); out.scrolls = rtw.scrollWidth > rtw.clientWidth;
    const ck = $("#rt tbody .ts-ck"); if (ck) ck.click(); await new Promise(r => setTimeout(r, 1700)); out.selTxt = txt($("#rt .ts-bar")); out.progW = $("#rt .rts-prog i").style.width;
    $("#rt .ts-btn").click(); await new Promise(r => setTimeout(r, 300)); const m = $("#rt .ts-menu"), cs = getComputedStyle(m); out.menu = { open: !m.hidden, cols: cs.columnCount, groups: $$("#rt .ts-menu .ts-g").map(txt), items: $$("#rt .ts-menu .ts-i").map(txt) };
    const fc = $("#rt-f-c"), fp = $("#rt-f-p"); out.f = { co: !!fc && fc.value === window.__wk, per: !!fp && fp.value === "all", n: $$("#rt .rts-list tbody tr").length, opts: fc ? [...fc.options].map(o => o.value) : [] };
    fp.value = "30"; fp.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); out.f.n30 = $$("#rt .rts-list tbody tr").length; out.f.stat30 = txt($$("#rt .rts-st b")[0]);
    $("#rt-f-c").value = window.__yk; $("#rt-f-c").dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); out.f.nY = $$("#rt .rts-list tbody tr").length;
    $("#rt-f-p").value = "all"; $("#rt-f-p").dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 300)); $("#rt-f-c").value = "all"; $("#rt-f-c").dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 500)); out.f.nAll = $$("#rt .rts-list tbody tr").length;
    out.f.oneLine = (() => { const e = $("#rt .rts-filters"), k = [...e.children].map(x => Math.round(x.getBoundingClientRect().top)); return Math.max(...k) - Math.min(...k) <= 3; })();
    $("#rt-new").click(); await new Promise(r => setTimeout(r, 600)); out.afterNew = { manual: !!$("#rt .rt-manual"), win: !!$("#rt-window") };
    return out;
  });
  t("الرأس والعنوان الفرعي وزر تسجيل الاستبدال", r.head === "المرتجعات" && /إدارة الطلبات الراجعة/.test(r.sub) && /تسجيل استبدال بعد التسليم/.test(r.newBtn), r);
  t("أربع بطاقات بترتيب التصميم (طرود/نسبة/Retourné/Retour à récupérer) وألوانها", JSON.stringify(r.stats.map(x => x.split("=")[0])) === JSON.stringify(["طرود راجعة", "نسبة الطلبات المرتجعة", "Retourné au vendeur", "Return à récupérer"]) && r.cls.join(",") === "amber,blue,pink,green" && /^طرود راجعة=4$/.test(r.stats[0]) && /^Retourné au vendeur=3$/.test(r.stats[2]) && /^Return à récupérer=1$/.test(r.stats[3]), r);
  t("بطاقة العدّاد (1 أخضر/2 برتقالي/3 أحمر + إعدادات الحظر) و«أكثر المنتجات إرجاعاً»", r.halves.join("|").replace(/\s+/g, " ") === "عدّاد الإرجاعات والحظر|أكثر المنتجات إرجاعاً" && r.cnts.join("") === "123" && /إعدادات الحظر/.test(r.set), r);
  t("جدول الطرود الراجعة: عنوان وأربعة أعمدة وشريط التحديد وشريط التقدّم، بلا السجلّ اليدوي افتراضياً", /طرود راجعة \(حسب حالة شركة التوصيل\)/.test(r.listTitle) && r.th.join("|") === "رقم الطلب عند الشركة|المنتجات|الزبون / الولاية|الهاتف / الإرجاعات|الحالة" && r.prodRight && /^WS-/.test(r.firstCell) && r.rows === 4 && r.bar && r.prog && !r.manual, r);
  t("التحديد: «محدَّد: 1» وشريط التقدّم يتبعه، وقائمة Action بعمودين (طباعة | تحميل)", /محدَّد: 1|محدّد: 1/.test(r.selTxt) && r.progW === "25%" && r.menu.open && r.menu.cols === "2" && r.menu.groups.join("|") === "طباعة|تحميل" && r.menu.items.length === 3, { selTxt: r.selTxt, progW: r.progW, menu: r.menu });
  t("زر «تسجيل استبدال بعد التسليم» يفتح السجلّ اليدوي (ومعه مهلة الإرجاع)", r.afterNew.manual && r.afterNew.win, r.afterNew);
  t("خلايا الجدول كل منها في سطر واحد والجدول يُسحب أفقياً (لا معلومتين تحت بعض)", r.oneLine && r.scrolls, { oneLine: r.oneLine, scrolls: r.scrolls });
  t("فلتر المدة وشركة التوصيل أعلى البطاقات: الافتراضي = الشركة الافتراضية، والتصفية تعمل (الشركة/المدة/الكل)", r.f.co && r.f.per && r.f.oneLine && r.f.opts[0] === "all" && r.f.n30 === 3 && r.f.stat30 === "3" && r.f.nY === 1 && r.f.nAll === 5, r.f);
  t("الصفحة بلا فيضان أفقي وبلا أخطاء JS", r.noOver && errs.length === 0, { noOver: r.noOver, errs });
  await b.close(); process.exit(bad ? 1 : 0);
})();
