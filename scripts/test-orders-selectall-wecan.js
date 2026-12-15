/* الطلبات: (1) «تحديد الكل» يُعلّم الصفوف وخانة الرأس (✓) ويُظهر شريط الإجراءات؛ (2) WeCan: رد 429 يُعاد تلقائياً بعد المدة التي تذكرها الشركة بدل رفض الطلب، وغير WeCan بلا تغيير. NODE_PATH=/opt/node-tools/node_modules + خادم 8765 */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "dark" }), p = await c.newPage();
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "dark"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); window.toast = () => { };
    const mk = (id, st, d) => ({ id, date: new Date(Date.now() - d * 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 0, total: 2000, status: st });
    document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    Admin.orders = [mk("B1", "confirmee", 0), mk("B2", "confirmee", 1), mk("B3", "nouvelle", 2)]; Admin.tab("orders"); await new Promise(r => setTimeout(r, 1500));
    try { Admin.renderOrders(); } catch (e) { } await new Promise(r => setTimeout(r, 600));
    const T = "#orders-table ", rows = () => [...document.querySelectorAll(T + "input.op-ck[data-id]")], head = () => document.querySelector(T + "input.op-ck[data-all]");
    const out = { n: rows().length, before: rows().filter(x => x.checked).length };
    head().click(); await new Promise(r => setTimeout(r, 400));
    out.afterAll = { rows: rows().filter(x => x.checked).length, head: head().checked, bar: document.getElementById("op-bulk").classList.contains("on"), cnt: (document.querySelector("#op-bulk b") || {}).textContent, trSel: document.querySelectorAll(T + "tr.op-sel").length };
    rows()[0].click(); await new Promise(r => setTimeout(r, 400));
    out.afterOne = { rows: rows().filter(x => x.checked).length, head: head().checked, ind: head().indeterminate, cnt: (document.querySelector("#op-bulk b") || {}).textContent };
    head().click(); await new Promise(r => setTimeout(r, 400));
    out.reAll = { rows: rows().filter(x => x.checked).length, head: head().checked };
    head().click(); await new Promise(r => setTimeout(r, 400));
    out.none = { rows: rows().filter(x => x.checked).length, head: head().checked, bar: document.getElementById("op-bulk").classList.contains("on") };
    /* معرّف «شبح» في التحديد (طلب لم يعد موجوداً): لا شريط ولا عدّاد بعد الرسم */
    AdminOrdersPlus.sel.add("ghost-9"); Admin.renderOrders(); await new Promise(r => setTimeout(r, 400));
    out.ghost = { size: AdminOrdersPlus.sel.size, bar: document.getElementById("op-bulk").classList.contains("on") };
    /* زر ✕ بجانب العدّاد يلغي التحديد */
    rows()[0].click(); await new Promise(r => setTimeout(r, 300)); const xb = document.querySelector('#op-bulk [data-b="clear"]'); out.xbtn = { has: !!xb, before: AdminOrdersPlus.sel.size };
    if (xb) { xb.click(); await new Promise(r => setTimeout(r, 400)); } out.xbtn.after = AdminOrdersPlus.sel.size; out.xbtn.rows = rows().filter(x => x.checked).length; out.xbtn.bar = document.getElementById("op-bulk").classList.contains("on");
    /* WeCan 429 */
    const ra = Admin._courierRaw; let calls = 0; Admin._rl = {};
    Admin._courierRaw = async () => { calls++; return calls < 3 ? { ok: false, status: 429, text: '{"errors":[{"status":"429","detail":"Rate limit exceeded: 60 requests per minute. Try again in 1 seconds."}]}' } : { ok: true, status: 200, text: '{"ok":1}' }; };
    const t0 = Date.now(), w = await Admin.courierFetch({ url: "https://wecanservices.com/api/v1/shipments", method: "POST" }); out.wc = { ok: w.ok, calls, sec: Math.round((Date.now() - t0) / 1000) };
    calls = 0; Admin._courierRaw = async () => { calls++; return { ok: false, status: 429, text: "x" }; }; const o = await Admin.courierFetch({ url: "https://example.com/api", method: "GET" }); out.other = { status: o.status, calls };
    calls = 0; Admin._rl = {}; Admin._courierRaw = async () => { calls++; return { ok: true, status: 200, text: "{}" }; }; const o2 = await Admin.courierFetch({ url: "https://wecanservices.com/api/v1/x" }); out.fine = { ok: o2.ok, calls };
    Admin._courierRaw = ra; return out;
  });
  t("الجدول فيه 3 صفوف ولا شيء محدَّد قبل الضغط", r.n === 3 && r.before === 0, r);
  t("«تحديد الكل»: كل الصفوف ✓ وخانة الرأس ✓ والشريط ظاهر والعدّاد 3", r.afterAll.rows === 3 && r.afterAll.head === true && r.afterAll.bar === true && r.afterAll.cnt === "3" && r.afterAll.trSel === 3, r.afterAll);
  t("إلغاء صف واحد: الرأس غير مكتمل (indeterminate) والعدّاد 2", r.afterOne.rows === 2 && r.afterOne.head === false && r.afterOne.ind === true && r.afterOne.cnt === "2", r.afterOne);
  t("«تحديد الكل» ثانية يكمّل الباقي", r.reAll.rows === 3 && r.reAll.head === true, r.reAll);
  t("إلغاء «تحديد الكل» يمسح الصفوف ويُخفي الشريط", r.none.rows === 0 && r.none.head === false && r.none.bar === false, r.none);
  t("WeCan 429 مرتين ثم نجاح: الطلب يُعاد تلقائياً (3 محاولات) بعد انتظار المدة", r.wc.ok === true && r.wc.calls === 3 && r.wc.sec >= 4, r.wc);
  t("غير WeCan: 429 يُرجَع كما هو بمحاولة واحدة (بلا تغيير)", r.other.status === 429 && r.other.calls === 1, r.other);
  t("WeCan بلا 429: طلب واحد فقط", r.fine.ok === true && r.fine.calls === 1, r.fine);
  await p.screenshot({ path: "/tmp/selectall.png" });
  t("معرّف طلب غير موجود في التحديد يُنظَّف: لا عدّاد ولا شريط", r.ghost.size === 0 && r.ghost.bar === false, r.ghost);
  t("زر ✕ يلغي التحديد ويُخفي الشريط ويفرغ الخانات", r.xbtn.has && r.xbtn.before === 1 && r.xbtn.after === 0 && r.xbtn.rows === 0 && r.xbtn.bar === false, r.xbtn);
  await b.close(); process.exit(bad ? 1 : 0);
})();
