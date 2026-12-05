/* اختبار تفعيل كل إشعار زبون بمفرده: node scripts/test-notify-toggle.js (يتطلب python3 -m http.server 8765) */
const { chromium } = require("playwright");
let bad = 0; const ok = (n, c, x) => { if (!c) { bad++; console.log("✗", n, x === undefined ? "" : JSON.stringify(x)); } else console.log("✓", n); };
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 390, height: 900 } });
  pg.on("pageerror", e => console.log("PAGEERR", e.message.slice(0, 120)));
  await pg.goto("http://localhost:8765/admin.html"); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(async () => {
    document.getElementById("login-box") && (document.getElementById("login-box").style.display = "none"); document.getElementById("app").style.display = "block";
    const out = {}; let saved = null;
    GH.putFile = async (path, b64) => { saved = JSON.parse(decodeURIComponent(escape(atob(b64)))); return { content: { sha: "x" } }; };
    const t = document.getElementById("tab-notify"); t.classList.remove("hidden");
    Admin.notifyCfg = Admin.notifyDefaults(); Admin.notifyCfg.enabled = true; Admin.notifyCfg.off = { livree: true, annulee: true }; Admin.notifyQ = [];
    Admin.fillNotifyForm();
    const st = k => ({ on: document.getElementById("nt-on-" + k).checked, dim: document.getElementById("nt-m-" + k).classList.contains("off") });
    out.fill = { livree: st("livree"), expediee: st("expediee") };
    document.getElementById("nt-on-livree").checked = true; Admin.ntToggle("livree"); document.getElementById("nt-on-echec").checked = false; Admin.ntToggle("echec");
    out.after = { livree: st("livree"), echec: st("echec") };
    Admin.notifyQ = [{ id: "Q1", status: "echec", phone: "0550", name: "x" }, { id: "Q2", status: "expediee", phone: "0550", name: "x" }];
    await Admin.saveNotify(); out.saved = saved; out.q = Admin.notifyQ.map(x => x.id);
    const o = { id: "Z9", phone: "0550123456", name: "n", items: "[]" };
    Admin.notifyQ = []; Admin.enqueueNotify(o, "echec"); const a1 = Admin.notifyQ.length; Admin.enqueueNotify(o, "expediee"); out.enq = [a1, Admin.notifyQ.length];
    const h = document.getElementById("nt-m-expediee").getBoundingClientRect(); out.w = Math.round(h.width); out.sw = document.documentElement.scrollWidth;
    return out;
  });
  ok("التحميل: المعطَّل غير مُعلَّم والمُعتم", r.fill.livree.on === false && r.fill.livree.dim === true && r.fill.expediee.on === true && r.fill.expediee.dim === false, r.fill);
  ok("التبديل يحدّث الإعتام", r.after.livree.on && !r.after.livree.dim && !r.after.echec.on && r.after.echec.dim, r.after);
  ok("الحفظ: off يحوي المعطَّل فقط", JSON.stringify(Object.keys(r.saved.off).sort()) === JSON.stringify(["annulee", "echec"]) && r.saved.enabled === true, r.saved.off);
  ok("الحفظ يزيل طابور الحالة المعطَّلة فقط", r.q.join() === "Q2", r.q);
  ok("المعطَّل لا يدخل الطابور والمفعَّل يدخل", r.enq[0] === 0 && r.enq[1] === 1, r.enq);
  ok("بلا تمرير أفقي", r.sw <= 392, r.sw);
  await b.close(); console.log(bad ? "FAIL " + bad : "OK notify-toggle"); process.exit(bad ? 1 : 0);
})();
