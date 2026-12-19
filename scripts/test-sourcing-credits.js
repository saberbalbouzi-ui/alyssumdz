/* ماسح المنتجات: الاستخراج الذكي يخصم 0.5 رصيد (يُسترد عند الفشل، ويُمنع عند نفاد الرصيد، وتظهر العملة على الزر)
   التشغيل: python3 -m http.server 8765 & NODE_PATH=/opt/node-tools/node_modules node scripts/test-sourcing-credits.js */
const { chromium, devices } = require("playwright");
(async () => {
  let fails = 0; const t = (n, ok, d) => { if (!ok) fails++; console.log((ok ? "✓ " : "✗ ") + n + (ok ? "" : " " + JSON.stringify(d || "").slice(0, 300))); };
  const b = await chromium.launch(); const ctx = await b.newContext(devices["iPhone 13"]), p = await ctx.newPage(); let mode = "ok", calls = 0;
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, r => r.abort());
  await p.route(/generativelanguage\.googleapis\.com/, r => { calls++; const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if (mode === "fail") return r.fulfill({ status: 400, contentType: "application/json", headers: cors, body: JSON.stringify({ error: { message: "bad" } }) });
    r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"productName":"سماعة اختبار","buyPrice":12,"market":"france","weightGrams":300,"aiSummary":"تم"}' }] } }] }) }); });
  await p.route(/supabase\.co/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.setItem("alyssum_gp_gkey", "test-key"); localStorage.setItem("alyssum_credits", JSON.stringify({ total: 220, left: 1, log: [] })); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(6500);
  await p.evaluate(() => { setInterval(() => { const a = document.getElementById("app"); if (a) a.classList.remove("hidden"); }, 150); }); await p.waitForTimeout(1200);
  for (let k = 0; k < 8; k++) { await p.evaluate(() => { AdminNav.group("apps"); Admin.tab("sourcing", document.querySelector('.nav-btn[onclick*="\'sourcing\'"]')); }); await p.waitForTimeout(1000); if (await p.evaluate(() => !!document.getElementById("src-app"))) break; }
  const clickX = () => p.evaluate(() => document.querySelector('#src-body [data-a="extract"]').click());
  const left = () => p.evaluate(() => Credits.left());
  const setMode = async () => { await p.evaluate(() => { const x = document.querySelector('#src-body [data-a="exmode"][data-v="text"]'); x && x.click(); }); await p.waitForTimeout(500); };
  await setMode("text");
  await p.evaluate(() => { const ta = document.querySelector('#src-body textarea[data-k="ex.text"]'); if (ta) { ta.value = "سماعة بلوتوث 12 يورو"; ta.dispatchEvent(new Event("input", { bubbles: true })); } }); await p.waitForTimeout(300);
  const coin = await p.evaluate(() => { const bt = document.querySelector('#src-body [data-a="extract"]'); return bt ? (bt.querySelector(".cr-coin") || {}).textContent || "" : "NOBTN"; });
  t("العملة 0.5 تظهر على زر الاستخراج", /0\.5/.test(coin), coin);
  /* رصيد 1: ينجح مرتين ثم يُمنع */
  await clickX(); await p.waitForTimeout(1500);
  t("النجاح يخصم 0.5 (1 ← 0.5) والفاحص امتلأ", (await left()) === 0.5 && /سماعة اختبار/.test(await p.evaluate(() => document.getElementById("src-app").innerText + [...document.querySelectorAll("#src-app input")].map(i => i.value).join(" "))), await left());
  mode = "fail"; await clickX(); await p.waitForTimeout(1500);
  t("الفشل يُسترد: الرصيد يبقى 0.5", (await left()) === 0.5, await left());
  mode = "ok"; await clickX(); await p.waitForTimeout(1500);
  t("خصم ثانٍ ← 0", (await left()) === 0, await left());
  const before = calls; await clickX(); await p.waitForTimeout(1200);
  const msg = await p.evaluate(() => document.getElementById("src-app").innerText);
  t("نفاد الرصيد يمنع النداء ويُظهر الرسالة", calls === before && /رصيدك لا يكفي/.test(msg) && (await left()) === 0, { calls, before, msg: msg.slice(-160) });
  await b.close(); console.log(fails ? "FAIL " + fails : "ALL OK"); process.exit(fails ? 1 : 0);
})();
