/* الأرباح: مرشّح الفترة والشركة. الشريط ظاهر على الهاتف خارج شريط التبويبات، وكل خيار فترة (اليوم/أمس/7/30/هذا الشهر/الشهر الماضي/الكل/مخصص من–إلى بما فيه المقلوب) وكل شركة يعطي ربحاً = (عدد الطلبات المسلَّمة داخل النافذة التي تحسبها هذه الاختبار نفسه) × ربح الطلب الواحد U (يُعايَر من فترة «اليوم» وفيها طلب واحد، ويقع قرب 1400 − 400 − 100 − 50 = 850). NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices["iPhone 13"] })).newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); try { Priv.set = async () => { }; } catch (e) { }
    const wait = ms => new Promise(r => setTimeout(r, ms)), $ = id => document.getElementById(id), DAY = 864e5, d0 = new Date(); d0.setHours(0, 0, 0, 0); const T0 = d0.getTime(), nz = s => String(s == null ? "" : s).replace(/[\s  ]+/g, " ").trim();
    Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true }, dhd: { enabled: true } }; Admin.ydFees = null; Admin.ydActual = {};
    Admin.products = [{ slug: "pf", title: "منتج", price: 1000, stock: 99, active: true, cat: "x", offers: [{ qty: 1, price: 1000 }], images: [] }];
    Admin.fin.costs = { pf: 400 }; Admin.fin.ads = {}; Admin.fin.adh = []; Admin.fin.oc = {};
    Admin.fin.set = Object.assign({}, Admin.fin.set, { packaging: 50, delMode: "val", delVal: 0, retMode: "val", retVal: 0, insMode: "val", insVal: 0, useReal: true, ad: { method: "fixed", a: 0 } });
    const pmStart = new Date(d0.getFullYear(), d0.getMonth() - 1, 1).getTime(), mStart = new Date(d0.getFullYear(), d0.getMonth(), 1).getTime();
    const at = (ms, hh) => new Date(ms + (hh == null ? 12 : hh) * 36e5).toISOString();
    const defs = [["O0", T0, "wecan"], ["O1", T0 - DAY, "dhd"], ["O3", T0 - 3 * DAY, "wecan"], ["O10", T0 - 10 * DAY, "dhd"], ["O20", T0 - 20 * DAY, "wecan"], ["O60", T0 - 60 * DAY, "dhd"], ["OPM", pmStart + 14 * DAY, "wecan"], ["OPM2", pmStart + 3 * DAY, "dhd"]];
    Admin.orders = defs.map(([id, ms, co]) => ({ id, date: at(ms), name: "ز" + id, phone: "0550000" + String(id.length) + String(ms % 1000), wilaya: "Alger", commune: "x", dtype: "home", items: "منتج ×1 = 1000 DA", subtotal: 1000, fee: 400, total: 1400, status: "livree", note: "🚚" + co + ":T" + id }));
    Admin.shipRaw = {}; Admin.orders.forEach(o => { Admin.shipRaw[o.id] = { raw: "Livré", fin: { fee: 100, price: 1000, tp: 0, tr: 0 } }; });
    const orders = Admin.orders.map(o => ({ ms: new Date(o.date).getTime(), co: (o.note.match(/🚚(\w+)/) || [])[1] }));
    const cnt = (f, to, co) => orders.filter(o => o.ms >= f && (to == null || o.ms < to) && (!co || o.co === co)).length;
    const nav = Admin.tab("home"); await wait(800); const gb = document.querySelector('#ahome [data-go="finance"]'); if (gb) gb.click(); else Admin.tab("finance"); await wait(2500);
    const sel = $("fin-period"), co = $("fin-co"), out = { exp: {}, got: {} };
    const setP = async (v, c) => { sel.value = v; co.value = c || "all"; Admin.finPeriodSet(); Admin.finCoSet(c || "all"); await wait(250); };
    const real = () => { const F = Admin.finRange(); return Admin.computeFinance(F.days, F.range).K.real; }, shown = () => { const e = document.querySelector("#fin-hero .fx-net .fx-nt b"); return e ? nz(e.textContent) : ""; };
    out.bar = (() => { const f = $("fin-flt"), r = f.getBoundingClientRect(), a = sel.getBoundingClientRect(), c = co.getBoundingClientRect(); return { inSeg: !!$("fin-seg").contains(f), vis: f.offsetParent !== null, inView: a.left >= 0 && a.right <= innerWidth && c.left >= 0 && c.right <= innerWidth, w: innerWidth, opts: [...sel.options].map(o => o.value).join(",") }; })();
    await setP("t"); out.U = Math.round(real());
    const cases = [["t", T0, T0 + DAY], ["y", T0 - DAY, T0], ["7", Date.now() - 7 * DAY, null], ["30", Date.now() - 30 * DAY, null], ["m", mStart, null], ["pm", pmStart, mStart], ["0", 0, null]];
    for (const [v, f, to] of cases) { await setP(v); out.exp[v] = cnt(f, to) * out.U; out.got[v] = Math.round(real()); out["sh" + v] = shown(); }
    // الشركة
    await setP("0", "wecan"); out.exp.cw = cnt(0, null, "wecan") * out.U; out.got.cw = Math.round(real()); out.shcw = shown();
    await setP("0", "dhd"); out.exp.cd = cnt(0, null, "dhd") * out.U; out.got.cd = Math.round(real());
    await setP("30", "wecan"); out.exp.c30 = cnt(Date.now() - 30 * DAY, null, "wecan") * out.U; out.got.c30 = Math.round(real()); out.note = nz($("fin-fn").textContent);
    // مخصص (+ مقلوب)
    await setP("c"); $("fin-from").value = Admin.isoDay(new Date(T0 - 12 * DAY)); $("fin-to").value = Admin.isoDay(new Date(T0 - 2 * DAY)); Admin.renderFinance(); await wait(250); out.exp.c = cnt(T0 - 12 * DAY, T0 - 1 * DAY) * out.U; out.got.c = Math.round(real()); out.shown = $("fin-rng").hidden === false;
    $("fin-from").value = Admin.isoDay(new Date(T0 - 2 * DAY)); $("fin-to").value = Admin.isoDay(new Date(T0 - 12 * DAY)); Admin.renderFinance(); await wait(250); out.got.cr = Math.round(real());
    out.cnote = nz($("fin-fn").textContent);
    // العرض الحقيقي يخفي الشريط
    Admin.finView("real"); await wait(400); out.hiddenReal = $("fin-flt").classList.contains("hidden"); Admin.finView("prod"); await wait(300); out.backVisible = !$("fin-flt").classList.contains("hidden");
    return out;
  });
  t("ربح الطلب المسلَّم الواحد U قريب من الحساب اليدوي 850 (±15)", R.U > 835 && R.U <= 850, R.U);
  t("الشريط: خارج شريط التبويبات، ظاهر، والقائمتان ضمن عرض الهاتف، وبخيارات اليوم/أمس/الشهر/الماضي/مخصص", !R.bar.inSeg && R.bar.vis && R.bar.inView && /t,y,7,30,90,m,pm,0,c/.test(R.bar.opts), R.bar);
  for (const [v, n] of [["t", "اليوم"], ["y", "أمس"], ["7", "آخر 7 أيام"], ["30", "آخر 30 يوماً"], ["m", "هذا الشهر"], ["pm", "الشهر الماضي"], ["0", "كل الفترة"]]) t("فترة «" + n + "»: الربح = " + R.exp[v] + " دج (عدد الطلبات × U)", R.got[v] === R.exp[v], { exp: R.exp[v], got: R.got[v] });
  t("شركة: WeCan (" + R.exp.cw + ") وDHD (" + R.exp.cd + ") وWeCan في آخر 30 يوماً (" + R.exp.c30 + ")", R.got.cw === R.exp.cw && R.got.cd === R.exp.cd && R.got.c30 === R.exp.c30, R);
  t("مخصص من/إلى: يطابق النافذة (" + R.exp.c + ")، والمقلوب (من > إلى) يُصحَّح لنفس الأرقام، والحقلان ظاهران", R.got.c === R.exp.c && R.got.cr === R.exp.c && R.shown, { exp: R.exp.c, c: R.got.c, cr: R.got.cr });
  t("السطر التوضيحي يذكر الفترة والشركة والتواريخ", /الأرقام أدناه:/.test(R.note) && /WeCan/i.test(R.note) && /آخر 30 يوماً/.test(R.note) && /\d{4}-\d{2}-\d{2}/.test(R.cnote), { note: R.note, cnote: R.cnote });
  t("الشريط يُخفى في «الربح الحقيقي» ويعود في المنتجات", R.hiddenReal && R.backVisible, R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
