/* تعديل طلب: إن تغيّر سعر المنتج بعد تسجيل الطلب يظهر الفرق بزر «تحديث إلى السعر الحالي»؛ الضغط يحدّث سطر الطلب والإجمالي ثم الحفظ يرسل السعر الجديد. */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 900 } }); let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else fail++; console.log((v ? "✓ " : "✗ ") + n + (v ? "" : " " + JSON.stringify(x))); };
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => {
    const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    A.products = [{ slug: "pk", title: "باقة الأعشاب", bord: "اعشاب", price: 3800, active: true, offers: [{ qty: 1, price: 3800 }, { qty: 2, price: 7000 }], images: [] }, { slug: "zz", title: "منتج ثابت", price: 1000, active: true, offers: [{ qty: 1, price: 1000 }], images: [] }];
    A.renderStats = () => { }; A.renderOrders = () => { }; A.openOrderPreview = () => { }; A.canFullEdit = () => true;
    let fields = null; API.updateOrderFields = async (k, id, f) => { fields = f; return true; };
    const o = { id: "P1", name: "زبون", phone: "0550123456", wilaya: "Ouargla", commune: "Ouargla", dtype: "home", items: "اعشاب ×1 = 4000 DA\nمنتج ثابت ×1 = 1000 DA", subtotal: 5000, fee: 0, total: 5000, status: "nouvelle", note: "", extra: {} }; A.orders = [o];
    ManualOrder.open({ mode: "edit", order: o }); await wait(700); const bg = document.getElementById("mo-bg"), box = bg.querySelector("#mo-pup");
    out.bar = box.textContent; out.btn = !!bg.querySelector("#mo-pup-go");
    out.before = bg.querySelector("#mo-tot") ? bg.querySelector("#mo-tot").value : null;
    bg.querySelector("#mo-pup-go").click(); await wait(300);
    out.after = { bar: bg.querySelector("#mo-pup").innerHTML === "", prices: [...bg.querySelectorAll('#mo-lines input[data-f="price"]')].map(i => i.value) };
    bg.querySelector("#mo-save").click(); await wait(1200);
    out.saved = fields ? { sub: fields.subtotal, total: fields.total, txt: fields.items_text } : null;
    // طلب لا فرق في سعره: لا شريط
    document.getElementById("mo-bg") && document.getElementById("mo-bg").remove(); const o2 = Object.assign({}, o, { id: "P2", items: "اعشاب ×1 = 3800 DA", subtotal: 3800, total: 3800 }); A.orders = [o2]; ManualOrder.open({ mode: "edit", order: o2 }); await wait(600); out.noBar = document.querySelector("#mo-pup").innerHTML === "";
    // مضاعف العرض (كمية 2 بسعر قديم)
    document.getElementById("mo-bg").remove(); const o3 = Object.assign({}, o, { id: "P3", items: "اعشاب ×2 = 7600 DA", subtotal: 7600, total: 7600 }); A.orders = [o3]; ManualOrder.open({ mode: "edit", order: o3 }); await wait(600); document.querySelector("#mo-pup-go").click(); await wait(250); out.two = [...document.querySelectorAll("#mo-lines input")].map(i => i.value).includes("7000") && document.querySelector("#mo-pup").innerHTML === "";
    return out; });
  ok("يظهر شريط الفرق لسطر «اعشاب» فقط (4000 ← 3800)", /4.?000 ← 3.?800/.test(R.bar) && !/منتج ثابت/.test(R.bar) && R.btn, R.bar);
  ok("الضغط على «تحديث» يزيل الشريط ويضع 3800 لسعر الاعشاب ويُبقي الثاني", R.after.bar && R.after.prices[0] === "3800" && R.after.prices[1] === "1000", R.after);
  ok("الحفظ يرسل الإجمالي الجديد 4800 ونص الأصناف بالسعر الجديد", R.saved && R.saved.total === 4800 && /اعشاب ×1 = 3800 DA/.test(R.saved.txt), R.saved);
  ok("لا شريط إن تطابق السعر الحالي", R.noBar, R.noBar);
  ok("كمية 2 تتبع عرض الكمية 2 (7000)", R.two, R.two);
  ok("بلا أخطاء JS", errs.length === 0, errs);
  console.log(fail ? "فشل " + fail : "نجح " + pass + " من " + pass); await b.close(); process.exit(fail ? 1 : 0);
})();
