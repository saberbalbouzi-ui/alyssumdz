/* ماسح المنتجات للعملاء: يظهر لغير البائع، الفرنسية بلا بقايا عربية، الهواتف (iPhone/Android) بلا تمرير أفقي، التقاط الصفحة بالزر على الأجهزة، والاكتشاف التلقائي يعتذر بلطف.
   التشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-sourcing-customer.js */
const { chromium, devices } = require("playwright");
(async () => {
  let fails = 0, total = 0; const t = (n, ok, d) => { total++; if (!ok) fails++; console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(d || "").slice(0, 400))); };
  const b = await chromium.launch();
  const mk = async (opts, lang) => {
    const ctx = await b.newContext(opts), p = await ctx.newPage();
    await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
    await p.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
    await p.addInitScript(l => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); if (l) localStorage.setItem("alyssum_lang", l); else localStorage.removeItem("alyssum_lang"); } catch (e) { } }, lang || "");
    await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
    await p.evaluate(() => { setInterval(() => { const a = document.getElementById("app"); if (a) a.classList.remove("hidden"); }, 150); }); await p.waitForTimeout(1200);
    return { ctx, p };
  };
  const open = async p => { for (let k = 0; k < 8; k++) { await p.evaluate(() => { AdminNav.group("apps"); Admin.tab("sourcing", document.querySelector('.nav-btn[onclick*="\'sourcing\'"]')); }); await p.waitForTimeout(1000); if (await p.evaluate(() => !document.getElementById("tab-sourcing").classList.contains("hidden") && document.querySelectorAll("#src-app .sr-tabs button").length === 5)) break; } await p.waitForTimeout(500); };

  /* 1) عميل عادي (بلا SELLER): الأداة موجودة وظاهرة ومسموحة لدور المنتجات */
  { const { ctx, p } = await mk({ viewport: { width: 1280, height: 800 } });
    const r = await p.evaluate(() => ({ seller: typeof CONFIG !== "undefined" && CONFIG.SELLER === true, mod: typeof AdminSourcing !== "undefined", btn: !!document.querySelector('.nav-btn[onclick*="\'sourcing\'"]'), owner: !!document.querySelector('.nav-btn[onclick*="\'sourcing\'"][data-owner]'), perm: AdminRoles && AdminRoles.TAB_PERM && AdminRoles.TAB_PERM.sourcing }));
    t("الوحدة محمَّلة والزر ظاهر بلا علامة owner", r.mod && r.btn && !r.owner, r);
    t("صلاحية القسم = المنتجات", r.perm === "products", r);
    await open(p);
    t("التبويب يفتح ويعرض الفاحص", await p.evaluate(() => !document.getElementById("tab-sourcing").classList.contains("hidden") && document.querySelectorAll("#src-app .sr-tabs button").length === 5), await p.evaluate(() => ({ cls: document.getElementById("tab-sourcing").className, n: document.querySelectorAll("#src-app .sr-tabs button").length })));
    await p.evaluate(() => { const b = [...document.querySelectorAll("#src-app .sr-tabs button")].pop(); b.click(); }); await p.waitForTimeout(1200);
    const au = await p.evaluate(() => document.getElementById("src-app").innerText);
    t("الاكتشاف التلقائي لا يكسر الصفحة عند غياب الخدمة (اعتذار أو حالة)", /غير متاحة|غير مضبوط|الاكتشاف/.test(au), au.slice(0, 200));
    await ctx.close(); }

  /* 2) الفرنسية: لا بقايا عربية ظاهرة في التبويبات الخمسة */
  { const { ctx, p } = await mk({ viewport: { width: 1280, height: 800 } }, "fr");
    await p.evaluate(async () => { await AdminI18n.set("fr", true); }); await p.waitForTimeout(600); await open(p);
    const left = [];
    for (let i = 0; i < 5; i++) {
      await p.evaluate(k => { document.querySelectorAll("#src-app .sr-tabs button")[k].click(); }, i); await p.waitForTimeout(900);
      const ar = await p.evaluate(() => { const out = []; const w = document.createTreeWalker(document.getElementById("src-app"), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const s = n.nodeValue.trim(); if (/[؀-ۿ]/.test(s) && n.parentElement && n.parentElement.offsetParent !== null) out.push(s); } document.querySelectorAll("#src-app [placeholder],#src-app [title]").forEach(e => { const s = (e.getAttribute("placeholder") || "") + (e.getAttribute("title") || ""); if (/[؀-ۿ]/.test(s)) out.push("attr:" + s); }); return out; });
      left.push(...ar.map(s => i + ":" + s));
      const len = await p.evaluate(() => document.getElementById("src-app").innerText.length); if (len < 150) left.push("tab " + i + " فارغ: " + len);
    }
    t("الفرنسية: الواجهة تعرض كلمات فرنسية فعلاً", await p.evaluate(() => /Bénéfice|Coût|Colis|Scanner/.test(document.getElementById("src-app").innerText)));
    t("الفرنسية: لا نص عربي ظاهر في التبويبات الخمسة", left.length === 0, left.slice(0, 8));
    await ctx.close(); }

  /* 3) هواتف: بلا تمرير أفقي، وزر الالتقاط والتحميل ظاهران، والالتقاط من الرابط يملأ الفاحص */
  for (const name of ["iPhone 13", "Pixel 7", "Galaxy S9+", "iPad Mini"]) {
    const { ctx, p } = await mk({ ...devices[name] }); await open(p);
    for (let i = 0; i < 5; i++) {
      await p.evaluate(k => { document.querySelectorAll("#src-app .sr-tabs button")[k].click(); }, i); await p.waitForTimeout(500);
      const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bsw: document.body.scrollWidth }));
      if (o.sw > o.cw + 1 || !(await p.evaluate(() => document.getElementById('tab-sourcing').offsetParent !== null))) { t(name + ": بلا تمرير أفقي (تبويب " + i + ")", false, o); }
    }
    await p.evaluate(() => { document.querySelectorAll("#src-app .sr-tabs button")[0].click(); }); await p.waitForTimeout(500);
    const cap = await p.evaluate(() => ({ bm: !!document.getElementById("src-bm"), copy: !!document.querySelector('#src-app [data-a="bmcopy"]'), dl: !!document.querySelector('#src-app a[href*="product-grabber.zip"]'), touch: window.matchMedia("(pointer:coarse)").matches }));
    t(name + ": بطاقة الالتقاط وأزرارها ظاهرة", cap.bm && cap.copy && cap.dl, cap);
    // الالتقاط عبر الرابط (ما يُنتجه الزر) يملأ الفاحص على هذا الجهاز
    const pl = Buffer.from(JSON.stringify({ v: 1, t: "product", name: "Mic", price: 12, cur: "USD", rating: 4.8, sales: 900, url: "https://x.com/p", miss: ["weight"] })).toString("base64");
    const p2 = await ctx.newPage(); await p2.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort()); await p2.route(/supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
    await p2.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); } catch (e) { } });
    await p2.goto("http://localhost:8765/admin.html#src=" + encodeURIComponent(pl), { waitUntil: "commit" }); await p2.waitForTimeout(6500);
    await p2.evaluate(() => { setInterval(() => document.getElementById("app").classList.remove("hidden"), 150); });
    await p2.waitForFunction(() => { const e = document.getElementById("tab-sourcing"); return e && !e.classList.contains("hidden"); }, null, { timeout: 15000 }).catch(() => { }); await p2.waitForTimeout(800);
    const g = await p2.evaluate(() => ({ F: AdminSourcing.S.F, hash: location.hash }));
    t(name + ": الالتقاط عبر الرابط يملأ الفاحص (دولار ← الصين) ويمسح الرابط", g.F.market === "CN" && g.F.buy === 12 && g.hash === "", g);
    await ctx.close();
  }
  await b.close(); console.log(fails ? `\nFAIL ${fails}/${total}` : `\nALL OK (${total})`); process.exit(fails ? 1 : 0);
})();
