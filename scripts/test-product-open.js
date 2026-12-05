/* نافذة تعديل المنتج: تُفتح دائماً من أعلاها وعلى تبويب «الأساسي»، وزر × لا يغطي التبويبات */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 430, height: 900 } }), errs = [];
  p.on("pageerror", e => errs.push(String(e).slice(0, 300)));
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => {
    document.getElementById("login-box").classList.add("hidden"); document.getElementById("app").classList.remove("hidden"); document.documentElement.classList.remove("au-boot");
    Admin.products = JSON.parse(JSON.stringify(PRODUCTS)); const slug = (Admin.products.find(x => (x.offers || []).length > 1) || Admin.products[0]).slug;
    Admin.editProduct(slug); await new Promise(r => setTimeout(r, 300)); Admin.prodTab("price");
    const m = document.querySelector("#prod-modal-bg .modal"); m.scrollTop = 400; Admin.closeModal();
    Admin.editProduct(slug); await new Promise(r => setTimeout(r, 300));
    const t = document.getElementById("pm-tabs").getBoundingClientRect(), x = m.querySelector(".modal-x").getBoundingClientRect();
    return { st: m.scrollTop, tab: document.querySelector("#pm-tabs .pm-tab.on").dataset.pt, clear: t.left >= x.right - 1 };
  });
  const ok = r.st === 0 && r.tab === "basic" && r.clear && !errs.length;
  console.log(ok ? "OK" : "FAIL", JSON.stringify(r), JSON.stringify(errs)); await b.close(); process.exit(ok ? 0 : 1);
})();
