/* بطاقة «تخفيض المنتجات الإضافية» في إعدادات نموذج الطلب: تفعيل/تعطيل + مبلغ/نسبة + الحفظ في autodisc.json دون المساس ببقية القواعد.
   python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-extra-discount-admin.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 420, height: 1600 } }); let pass = 0, fail = 0;
  const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : " " + JSON.stringify(x))); };
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = m => (out.toasts = out.toasts || []).push(String(m));
    const other = { id: "bx1", kind: "bxgy", name: "اشترِ 2", active: true };
    const store = { rules: [other], sha: "s1", writes: [] }, enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
    GH.cfg = () => ({ token: "t" });
    GH.getFile = async path => path.endsWith("autodisc.json") ? { sha: store.sha, content: enc(store.rules) } : { sha: "c1", content: enc({ waNumber: "213550000000" }) };
    GH.putFile = async (path, b64, sha, msg) => { const v = JSON.parse(decodeURIComponent(escape(atob(b64)))); if (path.endsWith("autodisc.json")) { store.rules = v; store.sha = "s" + (store.writes.length + 2); store.writes.push(v); } return { content: { sha: store.sha } }; };
    Priv.set = async () => { };
    Admin.tab("checkout"); await wait(400);
    await A.xdLoad(); A.xdRender();
    const G = id => document.getElementById(id);
    out.card = !!G("co-xd-card"); out.off0 = G("co-xd-on").checked === false; out.val0 = G("co-xd-val").value; out.disabled0 = G("co-xd-val").disabled;
    G("co-xd-on").checked = true; A.xdSync(); out.enabled1 = !G("co-xd-val").disabled; out.note1 = G("co-xd-note").textContent;
    out.ok1 = await A.xdSave(); out.w1 = JSON.parse(JSON.stringify(store.rules));
    G("co-xd-mode").value = "percent"; G("co-xd-val").value = "15"; A.xdSync(); out.unit = G("co-xd-unit").textContent;
    out.ok2 = await A.xdSave(); out.w2 = JSON.parse(JSON.stringify(store.rules));
    G("co-xd-val").value = "150"; out.ok3 = await A.xdSave(); out.n3 = store.writes.length;
    G("co-xd-val").value = "0"; out.ok4 = await A.xdSave(); out.n4 = store.writes.length;
    G("co-xd-val").value = "15"; out.ok4b = await A.xdSave(); out.n4b = store.writes.length;   // بلا تغيير: لا كتابة
    G("co-xd-on").checked = false; out.ok5 = await A.xdSave(); out.w5 = JSON.parse(JSON.stringify(store.rules));
    await A.xdLoad(); A.xdRender(); out.reload = { on: G("co-xd-on").checked, mode: G("co-xd-mode").value, val: G("co-xd-val").value };
    /* إعداد الصفحة في المطوّر (عنصر «نموذج الطلب»): يخصّ الصفحة فقط ولا يظهر في الإعداد العام */
    const dec = q => { const m = String(q).match(/[?&]oc=([^&]+)/); return m ? JSON.parse(decodeURIComponent(m[1])) : {}; };
    const ctl = PB.WIDGETS.orderorig.ctl.map(c => c.k);
    out.ctl = ["xdo", "xdm", "xdv"].every(k => ctl.indexOf(k) >= 0);
    out.spec = A.ofdSpec().map(c => c.k).filter(k => /^xd/.test(k));
    out.p0 = dec(PB.ofParam({ prod: "x" })).xd;
    out.p1 = dec(PB.ofParam({ prod: "x", xdo: "1", xdm: "percent", xdv: 15 })).xd;
    out.p2 = dec(PB.ofParam({ prod: "x", xdo: "1" })).xd;
    out.p3 = dec(PB.ofParam({ prod: "x", xdo: "0" })).xd;
    out.p4 = dec(PB.ofParam({ prod: "x", xdo: "1", xdm: "fixed", xdv: 300 })).xd;
    out.toOc = A.ofdToOc({ prod: "x", xdo: "1", xdm: "percent", xdv: 15, ottl: "عنوان" });
    return out; });
  const xr = R.w1.find(r => r.kind === "extra_fixed");
  ok("البطاقة موجودة في إعدادات نموذج الطلب", R.card, R);
  ok("غير مفعّلة افتراضياً والقيمة 200 والحقول معطّلة", R.off0 && R.val0 === "200" && R.disabled0, R);
  ok("التفعيل يفتح الحقول ويشرح بمثال", R.enabled1 && /المنتج الثاني/.test(R.note1), R.note1);
  ok("حفظ المفعّل: قاعدة extra_fixed بقيمة 200 ثابتة وفعّالة وتجتمع مع الكود", xr && xr.value === 200 && xr.mode === "fixed" && xr.active === true && xr.stack === true && R.ok1, R.w1);
  ok("بقية القواعد لم تُمَسّ", R.w1.some(r => r.id === "bx1" && r.kind === "bxgy" && r.name === "اشترِ 2") && R.w2.some(r => r.id === "bx1") && R.w5.some(r => r.id === "bx1"), R.w2);
  ok("لا قاعدة مكرّرة بعد التعديلات", R.w2.filter(r => r.kind === "extra_fixed").length === 1 && R.w5.filter(r => r.kind === "extra_fixed").length === 1, R.w5);
  ok("وحدة الحقل تتحوّل إلى النسبة", /النسبة/.test(R.unit), R.unit);
  ok("حفظ النسبة 15%", (r => r && r.mode === "percent" && r.value === 15 && r.active === true)(R.w2.find(r => r.kind === "extra_fixed")), R.w2);
  ok("نسبة 150% مرفوضة بلا كتابة", R.ok3 === false && R.n3 === 2, R);
  ok("قيمة 0 مرفوضة بلا كتابة", R.ok4 === false && R.n4 === 2, R);
  ok("حفظ بلا تغيير لا يكتب شيئاً", R.ok4b === true && R.n4b === 2, R);
  ok("التعطيل يُبقي القاعدة بـactive:false", (r => r && r.active === false && r.mode === "percent" && r.value === 15)(R.w5.find(r => r.kind === "extra_fixed")) && R.ok5, R.w5);
  ok("إعادة التحميل تعيد الحالة المحفوظة (معطّلة، نسبة، 15)", R.reload.on === false && R.reload.mode === "percent" && R.reload.val === "15", R.reload);
  ok("المطوّر: عناصر xdo/xdm/xdv موجودة في «نموذج الطلب»", R.ctl, R.ctl);
  ok("الإعداد العام لا يكرّر عناصر الصفحة (لها بطاقتها)", R.spec.length === 0, R.spec);
  ok("الافتراضي (حسب المتجر): لا xd في رابط التضمين", R.p0 === undefined, R.p0);
  ok("مفعّل بنسبة 15 لهذه الصفحة", R.p1 && R.p1.on === true && R.p1.m === "percent" && R.p1.v === 15, R.p1);
  ok("مفعّل بلا قيمة: بلا v (تُؤخذ قيمة المتجر)", R.p2 && R.p2.on === true && R.p2.m === "fixed" && R.p2.v === undefined, R.p2);
  ok("معطّل في هذه الصفحة", R.p3 && R.p3.on === false, R.p3);
  ok("مبلغ ثابت 300", R.p4 && R.p4.m === "fixed" && R.p4.v === 300, R.p4);
  ok("إعداد المتجر العام (oc) لا يحمل xd ويحفظ بقية الإعدادات", R.toOc && R.toOc.xd === undefined && R.toOc.t === "عنوان", R.toOc);
  ok("بلا أخطاء JS", errs.length === 0, errs.slice(0, 3));
  await p.screenshot({ path: "/tmp/xd-admin.png" }).catch(() => { });
  console.log(fail ? "فشل " + fail : "نجح " + pass + " من " + pass); await b.close(); process.exit(fail ? 1 : 0);
})();
