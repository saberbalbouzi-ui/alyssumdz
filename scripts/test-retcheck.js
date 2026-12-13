/* مطابقة الطرود مع الشركة (admin-retcheck.js، أسفل صفحة المرتجعات): مفقود = مسجَّل ومرّت المهلة وليس في كشف دفع ولا في ملف المرتجعات؛ استيراد ملف مرتجعات؛ تعديل حالة؛ الفرنسية. */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1700 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000));
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, M = {};
    Priv.get = async (k, d) => (k in M ? M[k] : d); Priv.set = async (k, v) => { M[k] = JSON.parse(JSON.stringify(v)); };
    const old = new Date(Date.now() - 30 * 864e5).toISOString(), recent = new Date(Date.now() - 2 * 864e5).toISOString();
    const mk = (id, trk, st, date, co) => ({ id, name: "ز" + id, phone: "0550000" + id.slice(-3), date, status: st, total: 3000, note: "🚚" + (co || "wecan") + ":" + trk });
    Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true }, yalidine: { enabled: true } };
    Admin.orders = [mk("O1", "WC-AAA11111", "livree", old), mk("O2", "WC-BBB22222", "echec", old), mk("O3", "WC-CCC33333", "livree", old), mk("O4", "WC-DDD44444", "expediee", old), mk("O5", "WC-EEE55555", "livree", recent), mk("O6", "WC-FFF66666", "annulee", old), mk("O7", "WC-GGG77777", "livree", old, "yalidine")];
    Admin.ydActual = { "WC-AAA11111": { net: 1, co: "wecan", ts: Date.now() } };   // O1 مدفوع
    Admin.products = []; Admin.shipRaw = {};
    // ملف مرتجعات CSV: O2 (راجع وحالته echec = مطابق)، O3 (راجع وحالته livree = يلزم تعديل)، وطرد مجهول
    const csv = ["Order #,Client,Status", "WC-BBB22222,x,Retourné", "WC-CCC33333,y,Retourné", "WC-ZZZ99999,z,Retourné"].join("\n");
    await Admin.tab("returns", null); await wait(1500);
    const host = document.getElementById("rc-host"); out.hasHost = !!host;
    AdminRetCheck.S.co = "wecan";
    const r0 = AdminRetCheck.compare(AdminRetCheck._t.parcels(), Admin.ydActual, {}, 10, "wecan", Date.now());
    out.before = { missing: r0.missing.map(x => x.trk).sort(), fix: r0.fix.length, match: r0.match };
    const rr = await AdminRetCheck.importFile(new File([csv], "retours.csv"), "wecan"); out.imp = rr && rr.n;
    const r1 = AdminRetCheck.compare(AdminRetCheck._t.parcels(), Admin.ydActual, AdminRetCheck.S.data.trk, 10, "wecan", Date.now());
    out.after = { missing: r1.missing.map(x => x.trk).sort(), fix: r1.fix.map(x => x.trk), unknown: r1.unknown.map(x => x.trk), match: r1.match };
    const all = AdminRetCheck.compare(AdminRetCheck._t.parcels(), Admin.ydActual, AdminRetCheck.S.data.trk, 10, "all", Date.now());
    out.allMissing = all.missing.map(x => x.trk).sort();
    AdminRetCheck.S.msg = ""; await AdminRetCheck.mount(document.getElementById("rc-host"), "wecan"); await wait(200);
    out.ui = { box: !!document.getElementById("rc-box"), miss: !!document.getElementById("rc-missing"), fixBtn: document.querySelectorAll("[data-rcfix]").length, w: document.documentElement.scrollWidth <= innerWidth + 2 };
    document.querySelector("[data-rcfix]").click(); await wait(200);
    out.fixed = Admin.orders.find(o => o.id === "O3").status;
    out.csv = AdminRetCheck._t.csvOf(r1.missing).split("\n").length;
    return out;
  });
  t("الصفحة تحوي حاوية المطابقة أسفل المرتجعات", R.hasHost, R);
  t("قبل الملف: المفقود = الطرود المسلَّمة/الراجعة/في الطريق بعد المهلة بلا كشف دفع (O2,O3,O4) بلا O1 المدفوع ولا O5 الحديث ولا O6 الملغى", JSON.stringify(R.before.missing) === JSON.stringify(["WC-BBB22222", "WC-CCC33333", "WC-DDD44444"]) && R.before.match === 1, R.before);
  t("استيراد ملف المرتجعات: 3 طرود", R.imp === 3, R);
  t("بعد الملف: المفقود الوحيد O4 (في الطريق ولا أثر له)", JSON.stringify(R.after.missing) === JSON.stringify(["WC-DDD44444"]), R.after);
  t("يلزم تعديل حالته: O3 (راجع عند الشركة وحالته مسلَّم عندك)", JSON.stringify(R.after.fix) === JSON.stringify(["WC-CCC33333"]), R.after);
  t("غير معروف: الرقم المجهول", JSON.stringify(R.after.unknown) === JSON.stringify(["WC-ZZZ99999"]), R.after);
  t("كل الشركات: يضيف O7 (طرد ياليدين مسلَّم بلا كشف) إلى المفقود", JSON.stringify(R.allMissing) === JSON.stringify(["WC-DDD44444", "WC-GGG77777"]), R.allMissing);
  t("الواجهة: البطاقات وزر الاعتماد بلا فيضان أفقي", R.ui.box && R.ui.miss && R.ui.fixBtn === 1 && R.ui.w, R.ui);
  t("اعتماد O3 يجعل حالته «فشل» (مرتجع)", R.fixed === "echec", R);
  t("تصدير CSV: عنوان + صف للمفقود", R.csv === 2, R);
  // الضغط الحقيقي على الزر: الشركة الافتراضية مختارة، ونافذة الملفات تُفتح، والاستيراد يعمل حتى لو أُعيد رسم الصفحة أثناء الاختيار
  await p.evaluate(async () => { Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true }, yalidine: { enabled: true } }; const S = AdminRetCheck.S; S.coSet = false; S.data = { files: [], trk: {} }; await Admin.tab("returns", null); await new Promise(r => setTimeout(r, 800)); });
  const coNow = await p.evaluate(() => AdminRetCheck.S.co); t("الشركة المبدئية = الافتراضية (لا «كل الشركات»)", coNow === "wecan", coNow);
  const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 5000 }).catch(() => null), p.click("#rc-imp")]);
  t("زر الاستيراد يفتح نافذة اختيار الملف", !!chooser, null);
  if (chooser) {
    await p.evaluate(() => { AdminReturns.redraw && AdminReturns.redraw(); });   // إعادة رسم أثناء نافذة الاختيار
    await chooser.setFiles({ name: "retours.csv", mimeType: "text/csv", buffer: Buffer.from("Order #,Client,Status\nWC-BBB22222,x,Retourne\nWC-ZZZ99999,z,Retourne\n") }); await p.waitForTimeout(900);
    const imp = await p.evaluate(() => ({ files: AdminRetCheck.S.data.files.length, n: AdminRetCheck.S.data.files[0] && AdminRetCheck.S.data.files[0].n, msg: (document.getElementById("rc-msg") || {}).textContent || "" }));
    t("الاستيراد ينجح بعد إعادة الرسم: ملف واحد وطرداه ورسالة نجاح", imp.files === 1 && imp.n === 2 && /استُوردت/.test(imp.msg), imp);
  }
  const allCo = await p.evaluate(async () => { const S = AdminRetCheck.S; S.co = "all"; AdminRetCheck.S.msg = ""; await AdminRetCheck.mount(document.getElementById("rc-host"), "all"); document.getElementById("rc-imp").click(); await new Promise(r => setTimeout(r, 100)); return (document.getElementById("rc-msg") || {}).textContent || ""; });
  t("«كل الشركات»: رسالة تطلب اختيار شركة", /اختر شركة/.test(allCo), allCo);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
