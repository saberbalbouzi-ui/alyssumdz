/* صفحة التنبيهات: لا قفز عند الضغط على أي زر (الصف الحاوي هو المرساة لا الزر ذو data-id) + حفظ نصوص الرسائل تلقائياً وبزر «حفظ الرسالة». NODE_PATH=/opt/node-tools/node_modules node scripts/test-dlv-jump.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_priv_dlv_alerts"); localStorage.removeItem("alyssum_lang"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)), A = Admin; document.getElementById("app").classList.remove("hidden"); document.querySelectorAll("#acg-ov").forEach(e => e.remove()); window.open = () => null;
    const mk = (i, dt) => ({ id: "S" + i, date: new Date().toISOString(), name: "زبون " + i, phone: "0550123456", wilaya: "Alger", commune: "x", dtype: dt, items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: "expediee", note: "🚚yalidine:yal-" + i, extra: {} });
    A.orders = Array.from({ length: 14 }, (_, i) => mk(i, i % 3 ? "home" : "stop")); A.orders.forEach((o, i) => A.setShipRaw(o.id, i % 2 ? "En attente du client" : "Tentative échouée"));
    window.__toasts = []; window.toast = m => window.__toasts.push(String(m));
    await AdminDlvAlerts.load(); await W(1200); AdminDlvAlerts.tick(); await W(300); A.tab("alerts", null); await W(600);
  });
  const R = {};
  for (const k of ["wa", "call", "snooze", "done"]) {
    const a = await p.evaluate(k => { const rows = [...document.querySelectorAll("#dlv-alerts-p .dla-row")], r = rows[3]; r.scrollIntoView({ block: "center" }); return k; }, k); await p.waitForTimeout(300);
    const pos = await p.evaluate(k => { const rows = [...document.querySelectorAll("#dlv-alerts-p .dla-row")], r = rows[3], bt = r.querySelector("[data-dla=" + k + "]"); window.__id = r.dataset.id; window.__nx = rows[4].dataset.id; window.__t0 = r.getBoundingClientRect().top; const rc = bt.getBoundingClientRect(); return { x: rc.x + rc.width / 2, y: rc.y + rc.height / 2 }; }, k);
    await p.touchscreen.tap(pos.x, pos.y); await p.waitForTimeout(1000);
    R[k] = await p.evaluate(() => { const g = id => { const e = document.querySelector('#dlv-alerts-p [data-id="' + id + '"]'); return e ? e.getBoundingClientRect().top : null; }; return { t0: __t0, tgt: g(__id), nx: g(__nx) }; });
  }
  t("اتصال/واتساب: الصف يبقى مكانه", ["wa", "call"].every(k => R[k].tgt !== null && Math.abs(R[k].tgt - R[k].t0) < 3), [R.wa, R.call]);
  t("لاحقاً/تمّت المعالجة: الصف التالي يحلّ مكان المُزال", ["snooze", "done"].every(k => R[k].tgt === null && R[k].nx !== null && Math.abs(R[k].nx - R[k].t0) < 3), [R.snooze, R.done]);
  /* الإعدادات: حفظ الرسالة */
  const S = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; window.scrollTo(0, 0); document.querySelector("[data-dla=pt][data-t=set]").click(); await W(400);
    const ta = document.querySelector('#dlv-alerts-p textarea[data-dlas="msgDesk"]'); ta.focus(); ta.value = "مرحباً {name} — نص تجريبي"; ta.dispatchEvent(new Event("input", { bubbles: true })); await W(900);
    o.live = AdminDlvAlerts.D.cfg.msgDesk; o.mark = (document.querySelector('#dlv-alerts-p [data-ok="msgDesk"]') || {}).textContent; AdminDlvAlerts.tick(); await W(300);
    o.stillFocused = document.activeElement === document.querySelector('#dlv-alerts-p textarea[data-dlas="msgDesk"]'); o.stillVal = document.querySelector('#dlv-alerts-p textarea[data-dlas="msgDesk"]').value;
    const ta2 = document.querySelector('#dlv-alerts-p textarea[data-dlas="msgOut"]'); ta2.value = "خرج طردك {name}"; document.querySelector('#dlv-alerts-p [data-dla=msgsave][data-k=msgOut]').click(); await W(100);
    o.saveBtn = AdminDlvAlerts.D.cfg.msgOut; o.toast = window.__toasts.slice(-1)[0]; o.saved = !!document.querySelector('#dlv-alerts-p [data-ok="msgOut"]').textContent;
    return o;
  });
  t("الكتابة تُحفظ تلقائياً مع علامة «حُفظ»", S.live === "مرحباً {name} — نص تجريبي" && /حُفظ/.test(S.mark || ""), [S.live, S.mark]);
  t("لا إعادة رسم أثناء الكتابة (التركيز والنص باقيان)", S.stillFocused && S.stillVal === "مرحباً {name} — نص تجريبي", [S.stillFocused, S.stillVal]);
  t("زر «حفظ الرسالة» يحفظ فوراً مع تأكيد", S.saveBtn === "خرج طردك {name}" && /حُفظت/.test(S.toast || "") && S.saved, S);
  t("لا أخطاء JS", errs.length === 0, errs);
  console.log(bad ? "FAILED " + bad : "ALL OK"); await b.close(); process.exit(bad ? 1 : 0);
})();
