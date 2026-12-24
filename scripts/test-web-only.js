/* فصل «النواة الويب» عن التجارة — اختبار قبول على حزمتين حقيقيتين (PHP محلي، تثبيت حقيقي، تسجيل دخول حقيقي):
     • web:      make-template.py --kind web      (موقع بلا تجارة)
     • physical: make-template.py --kind physical (متجر قائم — شاهد للتأكد أن السلوك القديم لم يتغيّر)
   يثبت: (A) موقع ويب يُنشأ وتفتح لوحته بلا منتجات ولا نافذة «ماذا ستبيع؟»، ويفتح المحرر وتُحفظ صفحة وتُعرض؛
         (B) المتجر القائم يحمّل سكربتات التجارة كما كان؛ (C) موقع الويب لا يحمّلها.
   لا يمسّ قواعد حية ولا شبكة خارجية. التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/test-web-only.js */
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const { chromium } = require("playwright");
const root = path.join(__dirname, ".."), PW = "TestPass12345";
let fails = 0, total = 0;
const ok = (name, cond, extra) => { total++; if (!cond) { fails++; console.log("✗", name, extra === undefined ? "" : JSON.stringify(extra)); } else console.log("✓", name); };
const COMMERCE_JS = /assets\/js\/(platform-order|upsell|addmore|abandoned-cart|tryon-shopper|digital-checkout|geo-pin)\.js/;
const kids = [];

async function boot(kind, port) {
  const outRel = "dist/webonly-" + kind, out = path.join(root, outRel), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wo-" + kind + "-"));
  fs.rmSync(out, { recursive: true, force: true });
  const b = spawnSync("python3", ["scripts/make-template.py", "--target", "php", "--out", outRel, "--name", "Mysite", "--wa", "213000000000", "--kind", kind], { cwd: root, encoding: "utf8" });
  const code = (/([0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4})/.exec(b.stdout) || [])[1];
  if (!code) { console.log("تعذّر بناء حزمة", kind, b.stdout.slice(-300), b.stderr.slice(-300)); process.exit(2); }
  fs.cpSync(out, tmp, { recursive: true }); fs.rmSync(out, { recursive: true, force: true });
  const php = spawn("php", ["-S", "127.0.0.1:" + port, "-t", tmp], { stdio: "ignore" });
  kids.push(() => { try { php.kill(); } catch (e) { } fs.rmSync(tmp, { recursive: true, force: true }); });
  await new Promise(r => setTimeout(r, 1500));
  const base = "http://127.0.0.1:" + port;
  const inst = await (await fetch(base + "/install.php", { method: "POST", body: new URLSearchParams({ code, pw: PW, pw2: PW, name: "Mysite", wa: "213000000000" }) })).text();
  if (!/تم التثبيت/.test(inst)) { console.log("فشل التثبيت", kind); process.exit(2); }
  return { base, dir: tmp };
}

(async () => {
  process.on("exit", () => kids.forEach(k => k()));
  const W = await boot("web", 8600 + Math.floor(Math.random() * 150)), P = await boot("physical", 8800 + Math.floor(Math.random() * 150));
  const browser = await chromium.launch();

  /* ---------- مخرجات التوليد ---------- */
  const store = JSON.parse(fs.readFileSync(path.join(W.dir, "assets/data/store.json"), "utf8"));
  ok("A0 web: store.json يزرع نسخة design ويمنع سؤال النوع", store.edition === "design" && store.kindAsk === false, store);
  ok("A0 web: data.js بلا منتجات (PRODUCTS فارغة)", /var PRODUCTS = \[\];/.test(fs.readFileSync(path.join(W.dir, "assets/js/data.js"), "utf8")));
  ok("A0 web: لا صفحة منتج تجريبي", !fs.existsSync(path.join(W.dir, "p/demo")));
  ok("A0 web: config.js فيه COMMERCE:false", /COMMERCE:\s*false/.test(fs.readFileSync(path.join(W.dir, "assets/js/config.js"), "utf8")));
  ok("B0 physical: المتجر القائم يحتفظ بمنتجه التجريبي وبلا COMMERCE", fs.existsSync(path.join(P.dir, "p/demo/index.html")) && /"slug": ?"demo"/.test(fs.readFileSync(path.join(P.dir, "assets/js/data.js"), "utf8")) && !/COMMERCE/.test(fs.readFileSync(path.join(P.dir, "assets/js/config.js"), "utf8")));

  /* ---------- A: لوحة موقع الويب ---------- */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 } }), p = await ctx.newPage(), errs = [], reqs = [];
  p.on("pageerror", e => errs.push(e.message)); p.on("request", r => reqs.push(r.url()));
  const apiCalls = []; p.on("response", async r => { const u = r.url(); if (/\/api\/index\.php\?r=/.test(u)) { let b = ""; try { b = await r.text(); } catch (e) { } apiCalls.push({ route: /[?&]r=([a-z_]+)/.exec(u)[1], status: r.status(), blocked: /commerce_disabled/.test(b) }); } });
  await p.goto(W.base + "/admin.html"); await p.waitForTimeout(1200);
  await p.evaluate(pw => { const e = document.getElementById("login-pass"); e.classList.remove("hidden"); e.value = pw; Admin.login(); }, PW);
  await p.waitForFunction(() => typeof Admin !== "undefined" && Admin.products && document.querySelector("#app .top"), null, { timeout: 25000 });
  await p.waitForTimeout(6000);                                   // مهلة كافية لو ظهرت نافذة «ماذا ستبيع؟» (تنتظر حتى 64ث لكن تبدأ فور جاهزية اللوحة)
  const st = await p.evaluate(() => ({ cls: document.documentElement.className, prods: Admin.products.length, body: document.body.innerText, nav: [...document.querySelectorAll(".side-nav .nav-btn")].filter(b => b.offsetParent !== null).length }));
  ok("A1 web: اللوحة تفتح بلا أخطاء JS ومنتجاتها صفر", errs.length === 0 && st.prods === 0, { errs: errs.slice(0, 3), prods: st.prods });
  ok("A1 web: نسخة design فعّالة", /ed-design/.test(st.cls), st.cls);
  ok("A1 web: لا نافذة «ماذا ستبيع؟» (مادي/رقمي)", !/ماذا ستبيع/.test(st.body));
  ok("A1 web: القائمة قصيرة (أقسام الموقع فقط)", st.nav > 0 && st.nav <= 10, st.nav);
  const commerceReqs = reqs.filter(u => /[?&]action=(orders|questions)|\/api\/.*orders|orders\.php|\bsheets\b/.test(u));
  ok("A1 web: لا طلبات تجارة (طلبات/أسئلة/حزم) أثناء إقلاع اللوحة", commerceReqs.length === 0, commerceReqs.slice(0, 4).map(u => u.replace(W.base, "")));
  const routes = [...new Set(apiCalls.map(c => c.route))].sort(); console.log("ℹ مسارات api/index.php التي استدعتها لوحة web أثناء الإقلاع:", routes.join(", "));
  /* بعد استثناء TASK 01 المحدود (سطر في admin-shipagg.js): موقع web لا يطلب ship_carriers ولا أي مسار تجارة محجوب أثناء الإقلاع */
  ok("A1 web: لا يُرسَل طلب ship_carriers أثناء الإقلاع", !apiCalls.some(c => c.route === "ship_carriers"), apiCalls.filter(c => c.route === "ship_carriers").length);
  ok("A1 web (خادمياً): لا استدعاء من اللوحة لأي مسار تجارة محجوب أثناء الإقلاع", apiCalls.filter(c => c.blocked).length === 0, apiCalls.filter(c => c.blocked));
  const bodyTxt = await p.evaluate(() => document.body.innerText);
  ok("A1 web: الرفض الخادمي الصامت لا يظهر للمستخدم (لا commerce_disabled ولا ❌ في الصفحة)", !/commerce_disabled|❌/.test(bodyTxt), bodyTxt.slice(0, 120));

  await p.evaluate(() => Admin.tab("builder", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'builder'")))); await p.waitForTimeout(2500);
  ok("A2 web: قسم مطوّر الصفحات يفتح", await p.evaluate(() => typeof PBAdmin !== "undefined" && !!document.getElementById("pb-list")));
  /* إنشاء صفحة ويب جديدة (PBAdmin.newPage({title})) ثم «حفظ ونشر» كما يفعل المستخدم */
  await p.evaluate(() => PBAdmin.newPage({ title: "Web only test" })); await p.waitForSelector("#pbx-pubb", { timeout: 20000 });
  await p.waitForTimeout(800);
  const cur = await p.evaluate(() => (typeof PBApp !== "undefined" && PBApp.page && PBApp.page() && PBApp.page().slug) || "");
  await p.evaluate(() => PBApp.publish());
  for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); const done = await p.evaluate(() => !document.getElementById("pbx-pubbar")); if (done && i > 2) break; }
  await p.waitForTimeout(800);
  const idx = await (await fetch(W.base + "/assets/pages/index.json")).json().catch(() => []);
  const saved = Array.isArray(idx) && idx.length ? idx[idx.length - 1].slug : null;
  ok("A3 web: حفظ صفحة ونشرها يعمل بلا متجر (فهرس الصفحات يحوي الصفحة الجديدة)", !!saved, { idx: Array.isArray(idx) ? idx.length : idx, cur });
  if (saved) {
    const lp = await fetch(W.base + "/lp/" + saved + "/");
    const html = await lp.text();
    ok("A3 web: الصفحة المنشورة تُعرض (HTTP 200، وفيها المحتوى)", lp.status === 200 && html.length > 2000, { status: lp.status, len: html.length });
    ok("A3 web: الصفحة المنشورة لا تحمّل كود السلة/المنتجات (app.js/data.js)", !/assets\/js\/(app|data)\.js/.test(html));
    const pg = await ctx.newPage(), pr = []; pg.on("request", r => pr.push(r.url())); const pe = []; pg.on("pageerror", e => pe.push(e.message));
    await pg.goto(W.base + "/lp/" + saved + "/"); await pg.waitForTimeout(2500);
    ok("A3 web: عرض الصفحة بلا أخطاء JS", pe.length === 0, pe.slice(0, 2)); await pg.close();
  }

  /* ---------- C: الصفحات العامة لموقع الويب لا تحمّل التجارة ---------- */
  async function publicLoad(base, label) {
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }), pg = await c2.newPage(), r2 = [], e2 = [];
    pg.on("request", r => r2.push(r.url())); pg.on("pageerror", e => e2.push(e.message));
    await pg.goto(base + "/index.html"); await pg.waitForTimeout(2500);
    await pg.mouse.move(100, 100); await pg.mouse.wheel(0, 300); await pg.keyboard.press("Tab"); await pg.waitForTimeout(3500);   // يُطلق التحميل الكسول للسكربتات غير الحرجة
    await c2.close(); return { reqs: r2, errs: e2 };
  }
  const pw = await publicLoad(W.base), pp = await publicLoad(P.base);
  ok("C1 web: الصفحة العامة بلا أخطاء JS", pw.errs.length === 0, pw.errs.slice(0, 3));
  ok("C1 web: لا يُحمَّل أي سكربت تجارة كسول (طلب/عروض/سلة متروكة/دفع رقمي/دبوس)", !pw.reqs.some(u => COMMERCE_JS.test(u)), pw.reqs.filter(u => COMMERCE_JS.test(u)).map(u => u.replace(W.base, "")));
  ok("C1 web: لا يُجلب ship-co.json (تعريفة الشحن)", !pw.reqs.some(u => /ship-co\.json/.test(u)));
  ok("B1 physical: المتجر القائم يحمّل سكربتات التجارة كما كان (بوابة COMMERCE لا تمسّه)", pp.reqs.some(u => COMMERCE_JS.test(u)), pp.reqs.filter(u => /\.js/.test(u)).map(u => u.replace(P.base, "")).slice(-8));
  ok("B1 physical: ويجلب ship-co.json كما كان", pp.reqs.some(u => /ship-co\.json/.test(u)));
  ok("B1 physical: بلا أخطاء JS", pp.errs.length === 0, pp.errs.slice(0, 3));

  /* ---------- B: المتجر القائم: اللوحة كما كانت (pro + سؤال النوع يظهر) ---------- */
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 850 } }), q = await ctx2.newPage(), qe = [];
  q.on("pageerror", e => qe.push(e.message));
  const qApi = []; q.on("request", r => { const m = /\/api\/index\.php\?r=([a-z_]+)/.exec(r.url()); if (m) qApi.push(m[1]); });
  await q.goto(P.base + "/admin.html"); await q.waitForTimeout(1200);
  await q.evaluate(pw => { const e = document.getElementById("login-pass"); e.classList.remove("hidden"); e.value = pw; Admin.login(); }, PW);
  await q.waitForFunction(() => typeof Admin !== "undefined" && Admin.products && document.querySelector("#app .top"), null, { timeout: 25000 });
  await q.waitForTimeout(3000);
  const sp = await q.evaluate(() => ({ cls: document.documentElement.className, prods: Admin.products.length, nav: document.querySelectorAll(".side-nav .nav-btn").length }));
  ok("B2 physical: لوحة المتجر تفتح كاملة (pro) وبمنتجها التجريبي وكل أزرار أقسامها (أكثر من 10 في الصفحة)", !/ed-design/.test(sp.cls) && sp.prods >= 1 && sp.nav > 10 && qe.length === 0, { sp, qe: qe.slice(0, 2) });
  ok("B3 physical: لوحة المتجر القائم ما زالت ترسل ship_carriers عند الإقلاع (السلوك التجاري محفوظ)", qApi.includes("ship_carriers"), [...new Set(qApi)]);

  await browser.close();
  console.log("\n" + (total - fails) + "/" + total + " نجح" + (fails ? " — " + fails + " فشل" : ""));
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log("CRASH", e && e.stack || e); process.exit(3); });
