/* قائمة «الصفحات» في المطوّر: كل صفحة في سطر واحد (صف واحد) مع شريط سحب أفقي، بلا فيضان للصفحة. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices["iPhone 13"], colorScheme: "light" }), p = await c.newPage(); let bad = 0; const t = (n, ok, x) => { console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(x))); if (!ok) bad++; };
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|generativelanguage/, r => r.abort());
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("admin_theme", "white"); } catch (e) { } });
  await p.goto("http://localhost:" + (process.env.PORT || 8765) + "/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const r = await p.evaluate(async () => { document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; document.getElementById("login-box") && document.getElementById("login-box").classList.add("hidden"); document.dispatchEvent(new Event("pointerdown")); await new Promise(r => setTimeout(r, 4000));
    Admin.tab("builder"); await new Promise(r => setTimeout(r, 800)); PBAdmin.list = [{ slug: "tarkiz", title: "ALYSSUM MEMORY", live: true, updated: "2026-11-28", thumb: "" }, { slug: "ruqya-avis", title: "تجارب الباقة العلاجية", live: true, updated: "2026-11-11", thumb: "" }]; PBAdmin.statics = [{ slug: "saber-digital-pro", title: "SABER DIGITAL PRO", langs: [{ k: "EN", p: "" }, { k: "FR", p: "fr/" }, { k: "AR", p: "ar/" }], updated: "2026-11-28" }];
    try { await PBAdmin.load(true); } catch (e) { } await new Promise(r => setTimeout(r, 800));
    const cards = [...document.querySelectorAll("#pb-list .pbx-pc")].filter(x => x.offsetParent), hs = cards.map(x => Math.round(x.getBoundingClientRect().height)), lst = document.querySelector("#pb-list .pbx-pl");
    const left = sel => cards.map(c => { const e = c.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().left) : null; }).filter(v => v !== null), same = a => a.length > 1 && a.every(v => v === a[0]); return { aligned: same(left(".pbx-url")) && same(left(".pbx-pact")) && same(left(".pbx-pin > b")), n: cards.length, hs, scroll: lst ? lst.scrollWidth > lst.clientWidth : null, noOver: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  t("كل صفحة في سطر واحد، وأعمدتها (الاسم/الرابط/الأزرار) تصطف تحت بعضها بخط مستقيم، وبلا فيضان للصفحة", r.n >= 3 && r.hs.every(h => h < 90) && r.noOver && r.aligned, r);
  await b.close(); process.exit(bad ? 1 : 0);
})();
