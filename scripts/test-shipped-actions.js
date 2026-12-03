/* الطلبات المرسلة: أول تحديد يفتح قائمة Action تلقائياً + إجراءات تعديل/حذف الطرد قيد التحضير (WeCan بلا تعديل آلي: يُحذف الطرد ثم يُفتح الطلب للتعديل الكامل). NODE_PATH=/opt/node-tools/node_modules node scripts/test-shipped-actions.js */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 160)); });
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)); document.querySelectorAll("#login,#login-box,.login").forEach(e => e.remove()); document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.documentElement.classList.add("white"); try { AdminRoles.can = () => true; } catch (e) { } const A = Admin, o = {};
    const mk = (i, st, key) => ({ id: "R" + i, date: new Date().toISOString(), name: "زبون" + i, phone: "0550123" + String(i).padStart(3, "0"), wilaya: "Alger", commune: "Bab", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: st, note: "🚚" + key + ":trk" + i, extra: {} });
    A.orders = [mk(1, "confirmee", "wecan"), mk(2, "expediee", "wecan")]; A.setShipRaw("R1", "En préparation"); A.setShipRaw("R2", "En livraison");
    o.prep1 = A.isPrepared(A.orders[0]); o.prep2 = A.isPrepared(A.orders[1]); o.full1 = A.canFullEdit(A.orders[0]);
    document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); try { A.tab("shipped"); } catch (e) { o.err = String(e.stack).slice(0, 300); } document.getElementById("tab-shipped").classList.remove("hidden"); await W(2500); document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); A.tab("shipped"); document.getElementById("tab-shipped").classList.remove("hidden"); await W(2500); try { AdminShippedSoft.draw(); } catch (e) { } await W(1500);
    o.dbg = { all: [...document.querySelectorAll("[id^=tab-]:not(.hidden)")].map(e => e.id), app: document.getElementById("app").className, soft: !!document.getElementById("sh-soft"), vis: !!document.getElementById("tab-shipped").offsetParent, cls: document.getElementById("tab-shipped").className }; if (!document.getElementById("sh-tools")) return o; o.toolsBefore = !document.getElementById("sh-tools").hidden; const cks = [...document.querySelectorAll("#sh-soft .sh-ck")]; o.n = cks.length;
    const c1 = cks.find(x => x.dataset.t === "trk1"); c1.click(); await W(500);
    o.toolsAfter = !document.getElementById("sh-tools").hidden; const bar = document.querySelector("#sh-tools .sh-tsel"); o.bar = !!bar; o.others = [...document.querySelectorAll("#sh-tools .sh-tg:not(.sh-tsel)")].every(e => getComputedStyle(e).display === "none"); o.btns = [...bar.querySelectorAll("button")].map(x => x.textContent.trim());
    document.querySelector("#sh-soft .sh-ck[data-t=trk1]").click(); await W(300); document.querySelector("#sh-soft .sh-ck[data-t=trk2]").click(); await W(500);
    o.btns2 = [...document.querySelector("#sh-tools .sh-tsel").querySelectorAll("button")].map(x => x.textContent.trim());
    const A2 = Admin; A2.orders = [mk(1, "confirmee", "wecan")]; A2.setShipRaw("R1", "En préparation"); let cancelCalls = 0, opened = null; A2.deliveryCfg = Object.assign({}, A2.deliveryCfg, { wecan: { enabled: true, apiKey: "k", apiSecret: "s" } });
    A2.courierFetch = async q => { if (q && q.method === "DELETE") cancelCalls++; return { ok: true, status: 200, text: "{}" }; }; window.confirm = () => true; ManualOrder.open = x => { opened = x; };
    await A2.editShipped(0); o.flow = { cancelCalls, opened: !!opened && opened.mode === "edit", noTrk: !A2.trackingOf(A2.orders[0]), full: A2.canFullEdit(A2.orders[0]) };
    A2.orders = [mk(1, "confirmee", "wecan")]; A2.setShipRaw("R1", "En préparation"); A2.trash = []; cancelCalls = 0; A2.deleteOrders = async l => { A2.trash.push(...l); A2.orders = A2.orders.filter(x => !l.includes(x)); return true; };
    await A2.deleteShipped(0); o.del = { cancelCalls, inOrders: A2.orders.length > 0, trash: A2.trash.length };
    return o; });
  t("الطلب قيد التحضير: isPrepared صحيح، وطلب «في الطريق» لا", R.prep1 === true && R.prep2 === false, R);
  t("الصف ظاهر والقائمة مغلقة قبل التحديد", R.n >= 2 && R.toolsBefore === false, R);
  t("أول تحديد يفتح قائمة Action تلقائياً وفيها إجراءات المحدَّد وحدها (أدوات الصفحة مخفية)", R.toolsAfter === true && R.bar === true && R.others === true && R.btns.some(x => /طباعة المحدد|Imprimer la sélection/.test(x)), R);
  t("طلب قيد التحضير: تظهر «تعديل الطلب» و«حذف الطلب»", R.btns.some(x => /تعديل الطلب|Modifier/.test(x)) && R.btns.some(x => /حذف الطلب|Supprimer/.test(x)), R.btns);
  t("حذف طلب قيد التحضير: يُحذف الطرد عند الشركة ثم ينتقل الطلب إلى السلة ويختفي من القائمة", R.del && R.del.cancelCalls === 1 && R.del.inOrders === false && R.del.trash === 1, R.del);
  t("تعديل WeCan قيد التحضير: يُحذف الطرد ثم يُفتح التعديل الكامل بلا طرد", R.flow && R.flow.opened === true && R.flow.cancelCalls === 1 && R.flow.noTrk === true && R.flow.full === true, R.flow);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
