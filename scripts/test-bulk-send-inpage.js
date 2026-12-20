/* «إرسال المحدد للشركة» على الهاتف بلمس حقيقي: لا نافذة متصفح أصلية (confirm محجوبة في بعض المتصفحات فكان الزر «لا يعمل»)، نافذة التأكيد داخل الصفحة، ثم الإرسال يصل فعلاً (طلبات POST للشركة)، والتمرير ثابت.
   كما يفحص أن رسالة التنبيه السفلية لا يغطيها شريط الإجراءات. التشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-bulk-send-inpage.js */
const { chromium, devices } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x).slice(0, 400))); if (!ok) bad++; };
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "dark" }), p = await c.newPage();
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "dark"); } catch (e) { } window.confirm = () => false; window.alert = () => { }; });
  let native = 0; p.on("dialog", d => { native++; d.dismiss(); });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const sl = ms => new Promise(r => setTimeout(r, ms)), mk = (id, d) => ({ id, date: new Date(Date.now() - d * 36e5).toISOString(), name: "زبون" + id, phone: "0550" + (100000 + +id.slice(1)), wilaya: "Alger", commune: "Bab El Oued", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 500, total: 2500, status: "confirmee", note: "", extra: {} });
    Admin.orders = ["C001", "C002", "C003", "C004"].map((x, i) => mk(x, i + 1));
    Admin.deliveryCfg = Object.assign({}, Admin.deliveryCfg, { wecan: { enabled: true, apiKey: "k", apiSecret: "s", legacy: "7" } }); Admin.activeCompanyKey = () => "wecan"; Admin.enabledCompanyKeys = () => ["wecan"];
    Admin.saveDeliveryCfgToStorage = () => { }; try { API.updateOrder = async () => ({ ok: true }); } catch (e) { }
    window.__reqs = []; Admin.courierFetch = async req => { window.__reqs.push(req.method + " " + req.url.replace(/https:\/\/wecanservices.com\/api\/v1/, "").slice(0, 50)); await sl(80); const J = (o, st = 200) => ({ ok: st < 300, status: st, text: JSON.stringify(o) });
      if (req.method === "POST" && /\/parcels$/.test(req.url)) { const b = JSON.parse(req.body)[0]; return J({ [b.order_id]: { success: true, order_id: b.order_id, tracking: "WS-ALY-" + b.order_id, label: "" } }, 201); }
      if (/\/orders\?filter/.test(req.url)) { const k = decodeURIComponent((req.url.match(/search%5D=([^&]+)/) || [])[1] || ""); return J({ data: [{ id: "u" + k, attributes: { uuid: "u" + k, order_number: k, tracking_number: k, status: "confirmed" } }] }); }
      if (req.method === "PATCH") return J({ data: { attributes: { price: 2500 } } }); return J({ data: [] }); };
    Admin._pvDelay = 400; Admin._pvDelay2 = 900; Admin.tab("orders"); await sl(1500); try { Admin.renderOrders(); } catch (e) { } await sl(500);
  });
  await p.tap("#orders-table input.op-ck[data-all]"); await p.waitForTimeout(500);
  t("الشريط ظاهر والعدّاد 4", await p.evaluate(() => document.getElementById("op-bulk").classList.contains("on") && document.querySelector("#op-bulk b").textContent === "4"));
  await p.tap('#op-bulk [data-b="send"]'); await p.waitForTimeout(600);
  const m = await p.evaluate(() => { const bg = document.getElementById("ask-modal-bg"); if (!bg) return null; const r = bg.querySelector(".modal").getBoundingClientRect(); return { title: bg.querySelector("h3").textContent, btns: [...bg.querySelectorAll("button")].map(x => x.textContent), inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, y: Math.round(window.scrollY) }; });
  t("تظهر نافذة تأكيد داخل الصفحة (لا confirm أصلية) بزرّي «إرسال» و«إلغاء» وهي كلها ضمن الشاشة", !!m && /إرسال 4/.test(m.title) && m.btns.length === 2 && m.inView, m);
  t("لم تظهر أي نافذة متصفح أصلية", native === 0, native);
  const y0 = await p.evaluate(() => Math.round(window.scrollY));
  await p.tap("#ask-modal-bg .action-bar button.small:not(.gray)"); await p.waitForTimeout(6500);
  const r = await p.evaluate(() => ({ reqs: window.__reqs.filter(x => /^POST/.test(x)).length, sent: Admin.orders.filter(o => /WS-ALY/.test(o.note || "")).length, modalGone: !document.getElementById("ask-modal-bg"), notice: !!document.querySelector("#notice-modal-bg.open"), y: Math.round(window.scrollY) }));
  t("بعد «إرسال»: 4 طلبات POST للشركة و4 طلبات سُجّل لها تتبّع", r.reqs === 4 && r.sent === 4 && r.modalGone, r);
  t("نافذة «نتيجة الإرسال الجماعي» تظهر مرة واحدة", r.notice === true, r);
  t("موضع التمرير لم يقفز", Math.abs(r.y - y0) < 40, { y0, y: r.y });
  /* الإلغاء لا يُرسل شيئاً */
  await p.evaluate(() => { document.getElementById("notice-modal-bg") && document.getElementById("notice-modal-bg").classList.remove("open"); Admin.orders.forEach(o => { o.status = "confirmee"; o.note = ""; o.extra = {}; try { delete Admin.shipTrack[o.id]; } catch (e) { } }); window.__reqs.length = 0; });
  const n2 = await p.evaluate(async () => { const sl = ms => new Promise(r => setTimeout(r, ms)); const pr = Admin.bulkSend(Admin.orders.slice(0, 2).filter(o => !Admin.trackingOf(o))); await sl(300); const gray = document.querySelector("#ask-modal-bg .action-bar button.gray"); if (gray) gray.click(); const res = await pr; return { res, posts: window.__reqs.filter(x => /^POST/.test(x)).length, hadModal: !!gray }; });
  t("«إلغاء» في النافذة لا يرسل شيئاً ويُرجع false", n2.hadModal && n2.res === false && n2.posts === 0, n2);
  /* قائمة Action وعناصرها بلمس حقيقي (كانت كل نقرات الشريط تُصيب ما خلفه) */
  await p.evaluate(() => { AdminOrdersPlus.sel.clear(); Admin.renderOrders(); }); await p.waitForTimeout(400);
  await p.tap("#orders-table input.op-ck[data-all]"); await p.waitForTimeout(400);
  await p.tap("#op-bulk .ts-btn, #op-bulk .ts-act"); await p.waitForTimeout(400);
  const mo = await p.evaluate(() => { const m = document.querySelector("#op-bulk .ts-menu"); return { open: !!m && !m.hidden, items: m ? [...m.querySelectorAll("[data-b]")].map(x => x.dataset.b) : [] }; });
  t("اللمس على «Action» يفتح قائمته", mo.open && mo.items.includes("clear"), mo);
  await p.tap('#op-bulk .ts-menu [data-b="clear"]'); await p.waitForTimeout(500);
  t("اللمس على «إلغاء التحديد» داخل القائمة يمسح التحديد", await p.evaluate(() => AdminOrdersPlus.sel.size === 0));
  await p.tap("#orders-table input.op-ck[data-all]"); await p.waitForTimeout(400); await p.tap('#op-bulk [data-b="clear"]'); await p.waitForTimeout(400);
  t("لمس ✕ يلغي التحديد", await p.evaluate(() => AdminOrdersPlus.sel.size === 0));
  await b.close(); console.log(bad ? "FAIL" : "ALL OK"); process.exit(bad ? 1 : 0);
})();
