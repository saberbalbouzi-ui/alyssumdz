/* كشوف الدفع المستوردة: صفّ «TOTAL» ليس طرداً (كان يُضاعف صافي كشف ويكان: 251 100 بدل 125 550)، وتتبع ويكان الحروف فقط (WC-ALY-qEhyOtkF) طرد صحيح، وتنظيف البيانات القديمة (TOTAL في أرقام الشركة والكشف المحفوظ، وكشف مكرَّر) ينعكس على المستلم في المدفوعات والرئيسية. الأرقام يدوية. NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    window.toast = () => { }; document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000));
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, M = {};
    Priv.get = async (k, d) => (k in M ? M[k] : d); Priv.set = async (k, v) => { M[k] = JSON.parse(JSON.stringify(v)); };
    const S = AdminStmt;
    out.trk = { total: ["TOTAL", "Total", "المجموع", "الإجمالي", "Somme", "Grand Total", "125550.0"].map(x => S.isTrk(x)), real: ["WC-ALY-qEhyOtkF", "WS-ALY-rCVen6wU", "yal-AAA111", "ECO1234567"].map(x => S.isTrk(x)) };
    const L = (nets, lastNet) => nets.concat([lastNet]).map((n, i) => ({ k: "K" + i, net: n }));
    out.drop = { yes: S.dropTotal(L([1850, 2000, 4250], 8100)).drop.length, no: S.dropTotal(L([1850, 2000, 4250], 8000)).drop.length, few: S.dropTotal(L([100], 100)).drop.length };
    // تنظيف بيانات قديمة: TOTAL في أرقام الشركة + كشفان مكرَّران فيهما صف TOTAL
    Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true } };
    const mkA = (n, co) => ({ price: n + 650, del: 650, cod: 0, ret: 0, ins: 0, net: n, st: "Completed", co, ts: Date.now() });
    Admin.ydActual = { "WC-ALY-qEhyOtkF": mkA(1800, "wecan"), "WS-ALY-rCVen6wU": mkA(1850, "wecan"), "WS-ALY-tZKxwvlI": mkA(3200, "wecan"), TOTAL: mkA(6850, "wecan") };
    const hdr = ["Order #", "Client", "Status", "Order Amount", "Net Amount"], row = (k, n) => [k, "ز", "Completed", String(n + 650), String(n)], st = () => ({ id: "x", co: "wecan", pend: "", ts: Date.now(), file: "payment-collection-COL-T.xlsx", n: 4, net: 13700, hdr, trk: 0, rows: [row("WC-ALY-qEhyOtkF", 1800), row("WS-ALY-rCVen6wU", 1850), row("WS-ALY-tZKxwvlI", 3200), row("TOTAL", 6850)] });
    Admin.stmts = [st(), st()];
    out.before = { actN: Object.keys(Admin.ydActual).length, st: Admin.stmts.length };
    out.changed = await Admin.cleanStmtData();
    out.after = { keys: Object.keys(Admin.ydActual).sort().join(","), st: Admin.stmts.length, n: (Admin.stmts[0] || {}).n, net: (Admin.stmts[0] || {}).net, rows: ((Admin.stmts[0] || {}).rows || []).length, savedAct: Object.keys(M.ydactual || {}).length, savedSt: (M.stmts || []).length };
    Admin.products = [{ slug: "p", title: "م", price: 2000, stock: 9, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }];
    Admin.orders = []; Admin.shipRaw = {}; await AdminPayments.load();
    out.recv = { wecan: AdminPayments.totals("wecan").received, all: AdminPayments.totals("all").received };
    // استيراد فعلي لملف CSV على نسق ويكان: تتبع بلا أرقام + صف TOTAL
    Admin.ydActual = {}; Admin.stmts = []; for (const k of Object.keys(M)) delete M[k];
    const csv = ["Order #,Client,Status,Order Amount,COD Fee,Shipping Fee,Insurance Fee,Confirmation Fee,Return Fee,Other Fees,Net Amount,Date", "WC-ALY-qEhyOtkF,a,Completed,2500.0,0.0,650.0,0.0,0.0,0.0,,1850.0,2026-11-18", "WS-ALY-rCVen6wU,b,Completed,2000.0,0.0,650.0,0.0,0.0,0.0,,1350.0,2026-11-18", "WS-ALY-tZKxwvlI,c,Completed,4250.0,0.0,650.0,0.0,0.0,0.0,,3600.0,2026-11-18", "TOTAL,,,8750.0,0.0,1950.0,0.0,0.0,0.0,0.0,6800.0,"].join("\n");
    const rows = Admin.csvRows(csv), plan = AdminStmt.analyze(rows), sg = AdminStmt.sig(plan.hdr, "wecan"); M.stmtmap = { [sg]: { idx: { trk: 0, st: 2, price: 3, cod: 4, del: 5, ins: 6, ret: 8, net: 10 }, ts: 1 } };
    await Admin.importCoPayment({ files: [new File([csv], "payment-collection-COL-T.csv")], dataset: { co: "wecan" }, value: "x" }); await wait(300);
    out.modal1 = document.getElementById("notice-modal-bg") && document.getElementById("notice-modal-bg").classList.contains("open");
    try{ document.getElementById("notice-modal-bg").classList.remove("open"); }catch(e){}
    Admin.orders = [{ id: "a", note: "🚚wecan:WC-ALY-qEhyOtkF" }, { id: "b", note: "🚚wecan:WS-ALY-rCVen6wU" }, { id: "c", note: "🚚wecan:WS-ALY-tZKxwvlI" }]; let toasts = []; const tz = window.toast; window.toast = m => { toasts.push(String(m)); };
    await Admin.importCoPayment({ files: [new File([csv], "payment-collection-COL-T2.csv")], dataset: { co: "wecan" }, value: "x" }); await wait(300); window.toast = tz;
    out.modal2 = document.getElementById("notice-modal-bg") && document.getElementById("notice-modal-bg").classList.contains("open"); out.toasts = toasts;
    const sv = (M.stmts || [])[0] || {}; out.imp = { keys: Object.keys(Admin.ydActual).sort().join(","), n: sv.n, net: sv.net, rows: (sv.rows || []).length };
    return out;
  });
  t("التسميات: TOTAL/Total/المجموع/الإجمالي/Somme/Grand Total/125550.0 ليست تتبعاً، وتتبع ويكان الحروف فقط وياليدين وغيرها تتبع", R.trk.total.every(x => x === false) && R.trk.real.every(x => x === true), R.trk);
  t("صف مجموع بلا تسمية (صافيه = مجموع ما قبله) يُستبعد، وغيره لا، ولا يُستبعد بأقل من 3 صفوف", R.drop.yes === 1 && R.drop.no === 0 && R.drop.few === 0, R.drop);
  t("تنظيف القديم: يُحذف TOTAL من أرقام الشركة، ويُدمج الكشفان المكرَّران في واحد، وعدده 3 وصافيه 6 850 (1800+1850+3200) وصفوفه 3، ويُحفظ", R.changed === true && R.after.keys === "WC-ALY-qEhyOtkF,WS-ALY-rCVen6wU,WS-ALY-tZKxwvlI" && R.after.st === 1 && R.after.n === 3 && R.after.net === 6850 && R.after.rows === 3 && R.after.savedAct === 3 && R.after.savedSt === 1, R);
  t("المدفوعات بعد التنظيف: المستلَم لويكان وللكل 6 850 لا 13 700 (كان TOTAL يضاعفه)", R.recv.wecan === 6850 && R.recv.all === 6850, R.recv);
  t("استيراد كشف حقيقي: 3 طرود (التتبع الحروف فقط مقبول) وصافي الكشف 6 800 (1850+1350+3600) وبلا صف TOTAL", R.imp.keys === "WC-ALY-qEhyOtkF,WS-ALY-rCVen6wU,WS-ALY-tZKxwvlI" && R.imp.n === 3 && R.imp.net === 6800 && R.imp.rows === 3, R.imp);
  t("الإشعار: عند وجود طرود غير مطابقة لطلباتك تظهر نافذة التفصيل، وعند نجاح كامل بصيغة أعمدة معتمدة سابقاً (كل الطرود مرتبطة) يظهر سطر قصير فقط بلا نافذة", R.modal1 === true && R.modal2 === false && R.toasts.length === 1 && /3 طرد/.test(R.toasts[0]) && /6\s?800/.test(R.toasts[0].replace(/[\u00a0\u202f]/g, " ")), { m1: R.modal1, m2: R.modal2, t: R.toasts });
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
