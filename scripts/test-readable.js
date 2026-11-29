/* حدّ أدنى لخط اللوحة على الهاتف: بعد رسم الصفحة لا نص مرئي أصغر من 12.5px (كانت 9–11px)، وبلا فيضان أفقي. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices["iPhone 13"] })).newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  const errs = []; p.on("pageerror", e => { const m = String(e); if (!/sandboxed|allow-same-origin/.test(m)) errs.push(m.slice(0, 160)); });
  await p.route(/fonts\.|generativelanguage/, r => r.abort()); await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  const R = await p.evaluate(async () => {
    document.getElementById("app").classList.remove("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 3000)); window.toast = () => { }; try { Priv.set = async () => { }; } catch (e) { }
    Admin.deliveryCfg = { wecan: { enabled: true, isDefault: true } }; Admin.products = [{ slug: "p1", title: "عسل", price: 2000, stock: 5, active: true, cat: "x", offers: [{ qty: 1, price: 2000 }], images: [] }]; Admin.fin.costs = { p1: 600 };
    const st = ["livree", "echec", "expediee", "confirmee", "nouvelle"]; Admin.orders = Array.from({ length: 15 }, (_, i) => ({ id: "R" + i, date: new Date(Date.now() - i * 18e6).toISOString(), name: "ز" + i, phone: "05500004" + String(10 + i), wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×1 = 2000 DA", subtotal: 2000, fee: 400, total: 2400, status: st[i % 5], note: i % 5 < 3 ? "🚚wecan:T" + i : "" })); Admin.shipRaw = {};
    const wait = ms => new Promise(r => setTimeout(r, ms)), res = {};
    for (const [tab, id] of [["finance", "tab-finance"], ["shipped", "tab-shipped"], ["payments", "tab-payments"], ["orders", "tab-orders"], ["ads", "tab-ads"], ["inventory", "tab-inventory"]]) {
      Admin.tab("home"); await wait(300); const g = document.querySelector('#ahome [data-go="' + tab + '"]'); try { if (g) g.click(); else Admin.tab(tab); } catch (e) { } await wait(2200); if (tab === "shipped") { try { Admin.tab("shipped"); } catch (e) { } await wait(900); }
      const root = document.getElementById(id), w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n, small = 0, tot = 0, ex = "";
      while ((n = w.nextNode())) { const tx = n.textContent.trim(); if (tx.length < 2) continue; const e = n.parentElement; if (!e || /SCRIPT|STYLE|OPTION/.test(e.tagName) || e.closest("svg")) continue; const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden" || !e.getClientRects().length) continue; tot++; if (parseFloat(cs.fontSize) < 12.45) { small++; ex = ex || tx.slice(0, 20) + ":" + cs.fontSize; } }
      res[tab] = { tot, small, ex, ov: document.documentElement.scrollWidth > innerWidth + 1 };
    }
    return res;
  });
  for (const [k, v] of Object.entries(R)) t("صفحة " + k + ": لا نص أصغر من 12.5px ولا فيضان أفقي (" + v.tot + " نصاً)", v.tot > 5 && v.small === 0 && !v.ov, v);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
