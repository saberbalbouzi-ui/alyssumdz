/* زر «الأرشيف» في الطلبات: يعرض الطلبات المُرسَلة للشركات (ولها تتبع) + المؤرشف، وصفوفه مقروءة (لا بيضاء بنص فاتح). NODE_PATH=/opt/node-tools/node_modules */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 800 } }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => { document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.getElementById("login-box") && document.getElementById("login-box").classList.add("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    const mk = (id, st, d, note) => ({ id, date: new Date(Date.now() - d * 864e5).toISOString(), name: "ز" + id, phone: "0550000" + id.slice(-3), wilaya: "Alger", commune: "x", dtype: "home", items: "عسل", subtotal: 2000, fee: 0, total: 2000, status: st, note: note || "" });
    Admin.orders = [mk("D1", "livree", 5, "🚚wecan:W1"), mk("D2", "echec", 4, "🚚yalidine:Y2"), mk("D3", "annulee", 3), mk("N1", "nouvelle", 1), mk("E1", "expediee", 2, "🚚wecan:W5")];
    Admin.tab("orders"); await new Promise(r => setTimeout(r, 900)); Admin.tab("orders"); await new Promise(r => setTimeout(r, 800)); try { AdminArchive.mountBtns(); } catch (e) { }
    const btn = document.getElementById("arch-btn"), lbl = btn ? btn.textContent : ""; if (btn) btn.click(); await new Promise(r => setTimeout(r, 400));
    const bg = document.getElementById("arch-bg"), rows = bg ? [...bg.querySelectorAll("tbody tr")].map(x => x.textContent) : [];
    const bgc = bg ? [...bg.querySelectorAll("tbody td")].map(td => getComputedStyle(td).backgroundColor) : []; return { lbl, open: !!bg, n: rows.length, hasLive: rows.some(x => /زN1|زD3/.test(x)), unreadable: bgc.some(c => c === "rgb(255, 255, 255)" || c === "rgb(248, 250, 252)") };
  });
  t("زر الأرشيف يحمل العدد (3) ويفتح الطلبات المُرسَلة فقط بصفوف مقروءة", /\(3\)/.test(r.lbl) && r.open && r.n === 3 && !r.hasLive && !r.unreadable, r);
  await b.close(); process.exit(bad ? 1 : 0);
})();
