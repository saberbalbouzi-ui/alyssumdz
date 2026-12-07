/* التجهيز: عمود «المبلغ» لمن تتوفّر له بيانات الطلبات فقط. NODE_PATH=/opt/node-tools/node_modules node scripts/test-pack-price.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 430, height: 900 } }); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden");
    const rows = [{ id: "P1", name: "ليلى", items: "منتج أ ×1 = 1800", wilaya: "Alger", status: "confirmee", tracking: "T1", packed: false }, { id: "P2", name: "فاطمة", items: "منتج أ ×2 = 3000", wilaya: "Alger", status: "confirmee", tracking: "T2", packed: false }];
    const S = AdminPack._S; S.rows = JSON.parse(JSON.stringify(rows)); S.f = "all"; S.busy = false; S.err = ""; const host = document.createElement("div"); document.body.appendChild(host); S.host = host;
    const o0 = Admin.orders; Admin.orders = []; AdminPack.draw(); const noOrders = { th: [...host.querySelectorAll("thead th")].map(x => x.innerText.trim()), pr: host.querySelectorAll("td.pr").length };
    Admin.orders = [{ id: "P1", name: "ليلى", wilaya: "Alger", items: "منتج أ ×1 = 1800 DA", status: "confirmee", total: 2300 }, { id: "P2", name: "فاطمة", wilaya: "Alger", items: "منتج أ ×2 = 3000 DA", status: "confirmee", total: 3800 }];
    S.rows = JSON.parse(JSON.stringify(rows)); AdminPack.draw(); const withOrders = { th: [...host.querySelectorAll("thead th")].map(x => x.innerText.trim()), pr: [...host.querySelectorAll("td.pr")].map(x => x.innerText.replace(/\s+/g, " ").trim()) };
    Admin.orders = o0; return { noOrders, withOrders };
  });
  t("بلا بيانات طلبات (أمين المخزن): لا عمود مبلغ", !R.noOrders.th.includes("المبلغ") && R.noOrders.pr === 0, R.noOrders);
  t("مع بيانات الطلبات: عمود «المبلغ» بإجمالي كل طلب", R.withOrders.th.includes("المبلغ") && R.withOrders.pr.length === 2 && /2\s?300/.test(R.withOrders.pr[0]) && /3\s?800/.test(R.withOrders.pr[1]), R.withOrders);
  await b.close(); process.exit(bad ? 1 : 0);
})();
