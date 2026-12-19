/* «إرسال المحدد للشركة» (WeCan): لا إعادة رسم للجدول أثناء الحلقة (كان كل طلب يُعيد الرسم فتنزلق الصفوف وتقفز الصفحة)، رسمة واحدة بعد الانتهاء بتمرير محفوظ، وأن التحقق اللاحق لا يعيد الرسم إن لم يتغيّر شيء. NODE_PATH=/opt/node-tools/node_modules + خادم 8765 */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "dark" }), p = await c.newPage();
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "dark"); } catch (e) { } });
  p.on("pageerror", e => console.log("pageerror", String(e).slice(0, 160)));
  p.on("dialog", d => { console.log("✗ نافذة المتصفح الأصلية ظهرت: " + d.type()); d.accept(); });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const sl = ms => new Promise(r => setTimeout(r, ms)), out = {};
    const mk = (id, st, d) => ({ id, date: new Date(Date.now() - d * 36e5).toISOString(), name: "زبون" + id, phone: "0550" + (100000 + +id.slice(1)), wilaya: "Alger", commune: "Bab El Oued", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 500, total: 2500, status: st, note: "", extra: {} });
    const arr = []; for (let i = 1; i <= 40; i++) arr.push(mk("M" + String(i).padStart(3, "0"), i % 3 ? "confirmee" : "nouvelle", i)); Admin.orders = arr;
    Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { wecan: { enabled: true, apiKey: "k", apiSecret: "s", legacy: "7" } }); Admin.activeCompanyKey = () => "wecan"; Admin.enabledCompanyKeys = () => ["wecan"];
    Admin.saveDeliveryCfgToStorage = () => { }; try { API.updateOrder = async () => ({ ok: true }); } catch (e) { }
    const reqs = []; Admin.courierFetch = async req => {
      reqs.push(req.method + " " + req.url.replace(/https:\/\/wecanservices.com\/api\/v1/, "").slice(0, 60)); await sl(120);
      const J = (o, st = 200) => ({ ok: st < 300, status: st, text: JSON.stringify(o) });
      if (req.method === "POST" && /\/parcels$/.test(req.url)) { const b = JSON.parse(req.body)[0]; return J({ [b.order_id]: { success: true, order_id: b.order_id, tracking: "WS-ALY-" + b.order_id, label: "" } }, 201); }
      if (/\/orders\?filter/.test(req.url)) { const k = decodeURIComponent((req.url.match(/search%5D=([^&]+)/) || [])[1] || ""); return J({ data: [{ id: "u" + k, attributes: { uuid: "u" + k, order_number: k, tracking_number: k, status: "confirmed" } }] }); }
      if (req.method === "PATCH") return J({ data: { attributes: { price: 2500 } } });
      return J({ data: [] });
    };
    Admin.tab("orders"); await sl(1500); try { Admin.renderOrders(); } catch (e) { } await sl(500);
    /* مرّر للأسفل ثم حدّد صفين مؤكَّدين */
    const rows = () => [...document.querySelectorAll("#orders-table input.op-ck[data-id]")];
    const target = rows().filter(x => /^M0(0[1-9]|1[0-9])$/.test(x.dataset.id) && Admin.orders.find(o => o.id === x.dataset.id).status === "confirmee").slice(0, 3);
    out.target = target.map(x => x.dataset.id);
    const trEl = target[2].closest("tr"); window.scrollTo(0, trEl.getBoundingClientRect().top + window.scrollY - 200); await sl(300);
    target.forEach(x => x.click()); await sl(300);
    const y0 = window.scrollY; out.y0 = y0; out.rowsBefore = document.querySelectorAll("#orders-table tr").length; out.filtBefore = Admin.getFilteredOrders().length; out.pageSize = Admin.ORDER_PAGE_SIZE; out.page = Admin.orderPage;
    /* سجّل scrollY وموضع النوافذ كل 40ms */
    const samples = []; let run = true; const t0 = Date.now();
    (async () => { while (run) { const m = document.querySelector("#notice-modal-bg.open .modal"); const tt = document.getElementById("toast2"); samples.push({ t: Date.now() - t0, y: Math.round(window.scrollY), m: m ? Math.round(m.getBoundingClientRect().top) : null, tt: tt ? tt.textContent.slice(0,20) : "", h: document.documentElement.scrollHeight }); await sl(40); } })();
    let rc = 0, rcLoop = 0; const ro = Admin.renderOrders; Admin.renderOrders = function () { rc++; if (Admin._bulkBusy) rcLoop++; return ro.apply(this, arguments); }; Admin._pvDelay = 400; Admin._pvDelay2 = 900; const btn = document.querySelector('#op-bulk [data-b="send"]'); out.btn = !!btn; btn.click(); await sl(300); { const okb = document.querySelector("#ask-modal-bg .action-bar button"); out.modal = !!okb; if (okb) okb.click(); }
    await sl(7000); out.renders = rc; out.rcLoop = rcLoop; out.rowsAfter = document.querySelectorAll("#orders-table tr").length; out.filtAfter = Admin.getFilteredOrders().length; out.trk = Admin.orders.slice(0,5).map(o => String(Admin.trackingOf(o) && Admin.trackingOf(o).tracking)); run = false; await sl(100);
    out.reqs = reqs.slice(0, 40); out.sent = Admin.orders.filter(o => /WS-ALY/.test(o.note || "")).length;
    const ys = samples.map(s => s.y); out.minY = Math.min(...ys); out.maxY = Math.max(...ys); out.jumps = samples.filter((s, i) => i && Math.abs(s.y - samples[i - 1].y) > 30).map(s => s.t + "ms y=" + s.y).slice(0, 15);
    const hs = samples.map(s => s.h); out.hChange = [Math.min(...hs), Math.max(...hs)];
    out.modalTop = [...new Set(samples.map(s => s.m))].slice(0, 12); out.toasts = [...new Set(samples.map(s => s.tt))].slice(0, 12); out.noticeTitle = (document.getElementById("notice-title") || {}).textContent;
    return out;
  });
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  t("أُرسل الطلبات الثلاثة المحدَّدة", r.sent === 3, r.sent);
  t("لا أي إعادة رسم للجدول أثناء حلقة الإرسال (الرسم مؤجَّل لما بعد الانتهاء)", r.rcLoop === 0, r.rcLoop);
  t("إعادة الرسم بعد الإرسال محدودة (≤ 2: النهائية + التحقق إن تغيّر شيء)", r.renders >= 1 && r.renders <= 2, r.renders);
  t("موضع التمرير ثابت طوال الإرسال وبعده (بلا قفزة)", r.minY === r.y0 && r.maxY === r.y0 && r.jumps.length === 0, [r.y0, r.minY, r.maxY, r.jumps]);
  t("تظهر نافذة «نتيجة الإرسال الجماعي» مرة واحدة", /نتيجة الإرسال الجماعي/.test(r.noticeTitle || ""), r.noticeTitle);
  await b.close(); process.exit(bad ? 1 : 0);
})();
