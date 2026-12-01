/* العملاء ← «رسالة جماعية حسب المنتج»: (1) الزبائن الذين استلموا طلباتهم (livree فقط) مجمَّعون بالمنتج وبعددهم، دون من في القائمة السوداء ودون غير المسلَّم؛ (2) تحديد منتج واحد أو أكثر (زبون بمنتجين = مرة واحدة) وإلغاء تحديد زبون؛ (3) نص الرسالة أسفل القائمة بقالبَي «عرض المنتج نفسه» و«تخفيض خاص» والعناصر النائبة (الاسم/المنتج/الرابط)؛ (4) الإرسال: طابور يفتح واتساب برسالة كل زبون (نقرة لكل زبون) ويُعلَّم المُرسَل فلا يتكرّر. NODE_PATH=/opt/node-tools/node_modules  (خادم: python3 -m http.server 8765) */
const { chromium } = require("playwright");
(async () => {
  let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 1500 } }), errs = [];
  p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_bulk_sent"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(8000);
  const R = await p.evaluate(async () => {
    const A = Admin, out = {}, wait = ms => new Promise(r => setTimeout(r, ms)); window.toast = () => { };
    A.products = [{ slug: "honey", title: "عسل التركيز", price: 1800, active: true, stock: 9, cat: "x", offers: [], images: [] }, { slug: "cream", title: "كريمة الوجه", price: 2400, active: true, stock: 9, cat: "x", offers: [], images: [] }];
    const o = (id, name, phone, st, items, d) => ({ id, name, phone, wilaya: "Alger", commune: "x", dtype: "home", items, subtotal: 1800, fee: 600, total: 2400, status: st, date: d || "2026-11-20T10:00:00Z", extra: {}, note: "" });
    A.orders = [o("1", "أحمد", "0550000001", "livree", "عسل التركيز ×1 = 1800 DA"), o("2", "سارة", "0550000002", "livree", "عسل التركيز ×2 = 3600 DA"), o("3", "ياسين", "0550000003", "livree", "كريمة الوجه ×1 = 2400 DA"),
      o("4", "أحمد", "0550000001", "livree", "كريمة الوجه ×1 = 2400 DA", "2026-11-25T10:00:00Z"), o("5", "كمال", "0550000004", "nouvelle", "عسل التركيز ×1 = 1800 DA"), o("6", "منع", "0550000005", "livree", "عسل التركيز ×1 = 1800 DA"), o("7", "فشل", "0550000006", "echec", "كريمة الوجه ×1 = 2400 DA")];
    A.blacklist = [{ phone: "0550000005", reason: "x" }];
    A.tab("customers"); await wait(800);
    document.querySelector('#customers-app [data-act="bulk"]').click(); await wait(300);
    const g = AdminCustomers.productGroups(); out.groups = g.map(x => [x.title, x.customers.length, x.customers.map(c => c.name).sort().join("،")]);
    out.chips = Array.from(document.querySelectorAll("#customers-app [data-bp]")).map(i => i.dataset.bp + ":" + i.parentElement.querySelector("b").textContent);
    out.view = AdminCustomers.bulkState().view;
    const sel = p => { const i = document.querySelector('#customers-app [data-bp="' + p + '"]'); i.checked = !i.checked; i.dispatchEvent(new Event("change", { bubbles: true })); };
    out.rowsNone = document.querySelectorAll("#customers-app [data-bc]").length;
    sel("عسل التركيز"); await wait(200); out.honey = Array.from(document.querySelectorAll("#customers-app [data-bc]")).map(i => i.closest("tr").children[1].textContent).sort().join("،");
    sel("كريمة الوجه"); await wait(200); out.both = Array.from(document.querySelectorAll("#customers-app [data-bc]")).map(i => i.closest("tr").children[1].textContent).sort().join("،");
    const c1 = document.querySelector('#customers-app [data-bc]'); const nm = c1.closest("tr").children[1].textContent; c1.checked = false; c1.dispatchEvent(new Event("change", { bubbles: true })); await wait(200);
    out.afterOff = { txt: document.querySelector('[data-bk="send"]').textContent, dis: document.querySelector('[data-bk="send"]').disabled, off: nm };
    document.querySelector('[data-bk="sale"]').click(); await wait(200); out.sale = { msg: document.getElementById("bk-msg").value, prev: (document.getElementById("bk-prev") || {}).textContent || "", dis: document.querySelector('[data-bk="send"]').disabled };
    document.querySelector('[data-bk="again"]').click(); await wait(200); out.again = document.getElementById("bk-msg").value.slice(0, 40);
    // تحديد الكل ثم إرسال
    sel("عسل التركيز"); await wait(150); out.single = Array.from(document.querySelectorAll("#customers-app [data-bc]")).map(i => i.closest("tr").children[1].textContent).sort().join("،");
    const opened = []; window.open = u => { opened.push(String(u)); return null; };
    document.querySelector('[data-bk="send"]').click(); await wait(300); out.queue = { has: !!document.getElementById("sq-body"), head: document.querySelector("#sq-body p").textContent };
    document.getElementById("sq-next").click(); await wait(150); document.getElementById("sq-next").click(); await wait(150);
    out.opened = opened.map(u => ({ to: (u.match(/wa\.me\/(\d+)/) || [])[1], text: decodeURIComponent(u.split("?text=")[1] || "") }));
    out.after = document.querySelector("#sq-body p").textContent; out.saved = Object.keys(JSON.parse(localStorage.getItem("alyssum_bulk_sent") || "{}")).length;
    document.getElementById("sq-next").click(); await wait(150); out.third = opened.length; out.nextDis = document.getElementById("sq-next").disabled;
    return out; });
  t("المجموعات: عسل التركيز (أحمد، سارة؛ ليس كمال غير المسلَّم ولا «منع» في القائمة السوداء) وكريمة الوجه (أحمد، ياسين؛ ليس «فشل»)، الأكثر زبائن أولاً", JSON.stringify(R.groups) === JSON.stringify([["عسل التركيز", 2, "أحمد،سارة"], ["كريمة الوجه", 2, "أحمد،ياسين"]]), R.groups);
  t("الواجهة: زر «رسالة جماعية حسب المنتج» ينقل لعرض المجموعات (شريحة لكل منتج بعدد زبائنه) وبلا تحديد لا زبائن", R.view === "bulk" && R.chips.length === 2 && /عسل التركيز:2/.test(R.chips[0]) && R.rowsNone === 0, { v: R.view, c: R.chips });
  t("تحديد منتج وحده يعرض زبائنه فقط، وتحديد منتجين يضمّهم بلا تكرار (أحمد مرة واحدة)", R.honey === "أحمد،سارة" && R.both === "أحمد،سارة،ياسين", { h: R.honey, b: R.both });
  t("إلغاء تحديد زبون ينقص العدد (3 ← 2) والزر يتعطّل بلا نص رسالة", /\(2\)/.test(R.afterOff.txt) && R.afterOff.dis === true, R.afterOff);
  t("«تخفيض خاص» يملأ النص، ومعاينة أول زبون بعناصر نائبة مستبدلة (الاسم والمنتج والرابط)، والزر يعمل", /تخفيضاً خاصاً/.test(R.sale.msg) && !/\{name\}|\{product\}|\{link\}/.test(R.sale.prev) && /\/p\/(honey|cream)\//.test(R.sale.prev) && R.sale.dis === false, R.sale);
  t("«عرض المنتج نفسه مرة أخرى» يبدّل النص", /السلام عليكم \{name\}/.test(R.again), R.again);
  t("منتج واحد فقط (كريمة الوجه) يعرض زبائنه الاثنين", R.single === "أحمد،ياسين", R.single);
  t("الإرسال: طابور بعدد 2، كل نقرة تفتح واتساب برسالة زبون واحد باسمه ومنتجه، ولا يتكرر المُرسَل", R.queue.has && /0 من 2/.test(R.queue.head) && R.opened.length === 2 && R.opened.every(o => /^213550000\d{3}$/.test(o.to)) && R.opened[0].to !== R.opened[1].to && /^السلام عليكم (أحمد|ياسين)/.test(R.opened[0].text) && /كريمة الوجه/.test(R.opened[0].text) && /2 من 2/.test(R.after) && R.saved === 1 && R.third === 2 && R.nextDis === true, R);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
