/* SABYOR WEB — رحلة التاجر كاملة على حزمة حقيقية (PHP محلي، تثبيت وتسجيل دخول وتحديث موقَّع حقيقيان، Chromium):
   (1) تثبيت موقع web  (2) إنشاء صفحة بمحرر الصفحات وإدراج نموذج اتصال  (3) رفع صورة واستعمالها  (4) نشر الصفحة وفتحها
   (5) عرض على الهاتف والتابلت والحاسوب بلا تمرير أفقي  (6) إرسال النموذج واستقباله (وجهة webhook محلية) والتحقق من حقوله
   (7) تحديث موقَّع (update_apply حقيقي بقناة محلية ومفتاح اختبار) لا يمسّ محتوى الموقع ولا يزيل عزل التجارة
   (8) تفعيل التجارة لاحقاً على الموقع نفسه بلا إعادة إنشاء (المحتوى يبقى والتجارة تعمل)  (9) موقع تجاري بجانبه لم يتأثر.
   كل شيء محلي: لا شبكة خارجية ولا قواعد حية ولا أسرار. المحاكاة الوحيدة: قناة التحديث (مفتاح توقيع اختبار بدل مفتاح الإصدار الحقيقي).
   لا يغطي: Apache/Nginx (يلزم خادم غير php -S)، ولا Worker/D1، ولا استضافة حقيقية.
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/test-web-e2e.js [مجلد اللقطات] */
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), crypto = require("crypto");
const { chromium } = require("playwright");
const root = path.join(__dirname, ".."), PW = "TestPass12345", SHOTS = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "web-e2e-"));
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0, total = 0; const kids = [];
const ok = (name, cond, extra) => { total++; if (!cond) { fails++; console.log("✗", name, extra === undefined ? "" : JSON.stringify(extra).slice(0, 400)); } else console.log("✓", name); };
const H = (u, o = {}) => new Promise((res, rej) => { const q = http.request(u, { method: o.method || "GET", headers: o.headers || {} }, r => { const c = []; r.on("data", d => c.push(d)); r.on("end", () => { const body = Buffer.concat(c); res({ status: r.statusCode, headers: { get: k => r.headers[String(k).toLowerCase()] || null }, buf: body, text: async () => body.toString("utf8"), json: async () => JSON.parse(body.toString("utf8")) }); }); }); q.on("error", rej); if (o.body) q.write(o.body); q.end(); });   // عميل http بسيط: fetch في Node 22 ينهار (undici assert) مع خادم php -S بعد إغلاق اتصالات
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (args, o = {}) => spawnSync("python3", args, { cwd: root, encoding: "utf8", ...o });

async function build(kind, port, channelUrl, pubPath, tag) {
  const outRel = "dist/_e2e-" + tag, out = path.join(root, outRel), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "e2e-" + tag + "-"));
  fs.rmSync(out, { recursive: true, force: true });
  const a = ["scripts/make-template.py", "--target", "php", "--out", outRel, "--name", "Mysite", "--wa", "213000000000", "--kind", kind];
  if (channelUrl) a.push("--channel", channelUrl, "--pubkey", pubPath);
  const b = run(a), code = (/([0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4})/.exec(b.stdout) || [])[1];
  if (!code) { console.log("تعذّر بناء حزمة", kind, b.stdout.slice(-300), b.stderr.slice(-300)); process.exit(2); }
  fs.cpSync(out, tmp, { recursive: true }); fs.rmSync(out, { recursive: true, force: true });
  const php = spawn("php", ["-S", "127.0.0.1:" + port, "-t", tmp], { stdio: "ignore" });
  kids.push(() => { try { php.kill(); } catch (e) { } fs.rmSync(tmp, { recursive: true, force: true }); });
  await sleep(1500);
  const base = "http://127.0.0.1:" + port, inst = await (await H(base + "/install.php", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, pw: PW, pw2: PW, name: "Mysite", wa: "213000000000" }).toString() })).text();
  if (!/تم التثبيت/.test(inst)) { console.log("فشل التثبيت", kind); process.exit(2); }
  return { base, dir: tmp };
}
async function login(browser, base, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 850 } }), p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.goto(base + "/admin.html"); await p.waitForTimeout(1200);
  await p.evaluate(pw => { const e = document.getElementById("login-pass"); e.classList.remove("hidden"); e.value = pw; Admin.login(); }, PW);
  await p.waitForFunction(() => typeof Admin !== "undefined" && Admin.products && document.querySelector("#app .top"), null, { timeout: 25000 }); await p.waitForTimeout(3000);
  return { ctx, p };
}
const api = (p, route, method, body) => p.evaluate(async ([route, method, body]) => { const r = await fetch("api/index.php?r=" + route, { method, headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { } return { status: r.status, j }; }, [route, method, body]);
const fileApi = (p, pathq, method, body) => p.evaluate(async ([pathq, method, body]) => { const r = await fetch("api/index.php?r=file" + (pathq ? "&path=" + encodeURIComponent(pathq) : ""), { method, headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) { } return { status: r.status, j }; }, [pathq, method, body]);

(async () => {
  process.on("exit", () => kids.forEach(k => k()));
  /* ---- قناة تحديث موقَّعة محلياً: مفتاح اختبار + حزمة تحديث حقيقية بأرقام إصدار أعلى ---- */
  const kp = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }), pubPem = kp.publicKey.export({ type: "spki", format: "pem" });
  const pubRel = "dist/_e2e-pub.pem"; fs.mkdirSync(path.join(root, "dist"), { recursive: true }); fs.writeFileSync(path.join(root, pubRel), pubPem);
  const updRel = "dist/_e2e-upd", updDir = path.join(root, updRel); fs.rmSync(updDir, { recursive: true, force: true });
  const ub = run(["scripts/make-template.py", "--target", "php", "--update", "--remote", "--out", updRel, "--name", "Mysite", "--wa", "213000000000"]);
  if (ub.status !== 0 || !fs.existsSync(updDir)) { console.log("تعذّر بناء حزمة التحديث", ub.stdout.slice(-300), ub.stderr.slice(-300)); process.exit(2); }
  const NEWV = "99.0.0", zipPath = path.join(os.tmpdir(), "e2e-update.zip"); fs.rmSync(zipPath, { force: true });
  const zp = spawnSync("python3", ["-c", "import zipfile,sys,os\nz=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED)\nfor d,_,fs in os.walk(sys.argv[2]):\n  for f in fs:\n    p=os.path.join(d,f); z.write(p,os.path.relpath(p,sys.argv[2]))\nz.close()", zipPath, updDir]);
  const zipBuf = fs.readFileSync(zipPath), manifest = JSON.stringify({ version: NEWV, url: NEWV + "/update.zip", sha256: crypto.createHash("sha256").update(zipBuf).digest("hex"), size: zipBuf.length, notes: "e2e" });
  const sig = crypto.sign("sha256", Buffer.from(manifest), { key: kp.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64");
  const chan = http.createServer((q, s) => { if (q.url === "/latest.json") { s.setHeader("Content-Type", "application/json"); s.end(JSON.stringify({ manifest, sig })); } else if (q.url === "/" + NEWV + "/update.zip") { s.end(zipBuf); } else { s.statusCode = 404; s.end(); } });
  await new Promise(r => chan.listen(0, "127.0.0.1", r)); kids.push(() => chan.close()); const CH = "http://127.0.0.1:" + chan.address().port;
  /* ---- وجهة استقبال النموذج (webhook محلي) ---- */
  const got = []; const hook = http.createServer((q, s) => { let b = ""; q.on("data", c => b += c); q.on("end", () => { got.push({ method: q.method, body: b }); s.setHeader("Content-Type", "application/json"); s.setHeader("Access-Control-Allow-Origin", "*"); if (q.method === "OPTIONS") { s.setHeader("Access-Control-Allow-Headers", "*"); s.statusCode = 204; return s.end(); } s.end("{\"ok\":true}"); }); });
  await new Promise(r => hook.listen(0, "127.0.0.1", r)); kids.push(() => hook.close()); const HOOK = "http://127.0.0.1:" + hook.address().port + "/rcv";

  const W = await build("web", 9100 + Math.floor(Math.random() * 100), CH, pubRel, "web"), P = await build("physical", 9250 + Math.floor(Math.random() * 100), CH, pubRel, "phys");
  const browser = await chromium.launch();
  const { ctx, p } = await login(browser, W.base);
  ok("1 web: التثبيت وتسجيل الدخول ولوحة الموقع بلا أخطاء JS", p.errs.length === 0, p.errs.slice(0, 2));

  /* ---- 2) صفحة بمحرر الصفحات + نموذج اتصال + صورة ---- */
  await p.evaluate(() => Admin.tab("builder", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'builder'")))); await p.waitForTimeout(2500);
  await p.evaluate(() => PBAdmin.newPage({ title: "Contact E2E" })); await p.waitForSelector("#pbx-pubb", { timeout: 20000 }); await p.waitForTimeout(800);
  /* صورة حقيقية عبر المسار الذي تستعمله اللوحة (file) */
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64").toString("base64");
  const up = await fileApi(p, "", "PUT", { path: "assets/img/web-e2e/test-pic.png", content: png, message: "e2e" });
  ok("2 web: رفع صورة حقيقية عبر مسار الملفات يعمل (بلا متجر)", up.status === 200 || up.status === 201, up);
  const dl = await H(W.base + "/assets/img/web-e2e/test-pic.png"); ok("2 web: الصورة تُخدَّم بنوع image/png", dl.status === 200 && /image\/png/.test(dl.headers.get("content-type") || ""), { s: dl.status, t: dl.headers.get("content-type") });
  const bad1 = await fileApi(p, "", "PUT", { path: "assets/img/web-e2e/fake.png", content: Buffer.from("<?php echo 1;").toString("base64") }); ok("2 web: ملف غير صورة بامتداد صورة يُرفض (415)", bad1.status === 415, bad1);
  const bad2 = await fileApi(p, "", "PUT", { path: "assets/img/../../api/config.php", content: png }); ok("2 web: مسار خارج المسموح يُرفض (400)", bad2.status === 400, bad2);
  const bad3 = await fileApi(p, "", "PUT", { path: "assets/img/web-e2e/x.php", content: png }); ok("2 web: امتداد php مرفوض", bad3.status === 400, bad3);
  const ins = await p.evaluate(({ hook, img }) => {
    const sec = PB.DFLT.find(x => x.k === "cta").f(), col = sec.cols[0];
    col.widgets = [PB.mkW("image", { src: img, alt: "E2E" }), PB.mkW("contact", { dest: "webhook", url: hook, ok: "تم الإرسال E2E", dzPhone: false, cd: 0 })];
    PBApp.insertSections([sec], "e2e"); return { n: col.widgets.length };
  }, { hook: HOOK, img: "assets/img/web-e2e/test-pic.png" });
  ok("2 web: إدراج نموذج اتصال وصورة في الصفحة عبر المحرر", ins.n === 2, ins);
  await p.waitForTimeout(600);
  await p.evaluate(() => PBApp.publish());
  for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); if (await p.evaluate(() => !document.getElementById("pbx-pubbar")) && i > 2) break; }
  await p.waitForTimeout(800);
  const idx = await (await H(W.base + "/assets/pages/index.json")).json().catch(() => []), slug = Array.isArray(idx) && idx.length ? idx[idx.length - 1].slug : null;
  ok("3 web: الصفحة نُشرت وسُجّلت في فهرس الصفحات", !!slug, idx);
  if (!slug) { console.log(`\n${total - fails}/${total}`); process.exit(1); }
  const pageUrl = W.base + "/lp/" + slug + "/", html = await (await H(pageUrl)).text();
  ok("3 web: الصفحة المنشورة 200 وفيها نموذج الاتصال والصورة ولا كود سلة", /pb-cf/.test(html) && !/assets\/js\/(app|data)\.js/.test(html), { len: html.length, cf: /pb-cf/.test(html) });
  ok("3 web: الصفحة المنشورة بلا مفاتيح/مسارات خادم مسرَّبة", !/config\.php|SUPABASE_SERVICE|api\/_data/.test(html));

  /* ---- 5) العرض على ثلاث مقاسات بلا تمرير أفقي ---- */
  for (const [nm, w, h] of [["phone", 390, 800], ["tablet", 820, 1100], ["desktop", 1366, 850]]) {
    const c2 = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }), pg = await c2.newPage(), e2 = []; pg.on("pageerror", e => e2.push(e.message));
    await pg.goto(pageUrl); await pg.waitForTimeout(2500);
    const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, form: !!document.querySelector(".pb-cf"), imgOk: [...document.images].every(i => i.complete && i.naturalWidth > 0) }));
    await pg.screenshot({ path: path.join(SHOTS, "web-" + nm + ".png"), fullPage: true });
    ok(`5 web ${nm} (${w}px): بلا تمرير أفقي ولا أخطاء JS والنموذج ظاهر`, m.sw <= m.cw + 1 && e2.length === 0 && m.form, { m, e2: e2.slice(0, 2) }); await c2.close();
  }

  /* ---- 6) إرسال النموذج: تحقق الحقول ثم الاستقبال ---- */
  const fp = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage(); const freqs = []; fp.on("request", r => freqs.push(r.url()));
  await fp.goto(pageUrl); await fp.waitForTimeout(2500); await fp.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); });   // حارس «الوصول الآلي» (anti-copy.js) يغطي الصفحة في Chromium الآلي كما في بقية الاختبارات
  await fp.click(".pb-cf button[type=submit]"); await fp.waitForTimeout(500);
  const m1 = await fp.evaluate(() => (document.querySelector(".pb-cf-msg") || {}).textContent || "");
  ok("6 web: إرسال فارغ يُرفض برسالة تحقق ولا يخرج طلب", /يرجى/.test(m1) && got.length === 0, { m1, got: got.length });
  const fields = await fp.$$eval(".pb-cf [data-f]", els => els.map(e => ({ n: e.name, t: e.type, req: e.hasAttribute("data-req"), l: e.getAttribute("data-l") })));
  for (const f of fields) { const sel = `.pb-cf [name=${f.n}]`; if (f.t === "checkbox") await fp.check(sel); else if (f.t === "tel") await fp.fill(sel, "0555123456"); else if (f.t === "email") await fp.fill(sel, "a@b.co"); else if (f.t === "select-one") { const o = await fp.$$eval(sel + " option", os => os.map(x => x.value || x.textContent).filter(Boolean)); if (o.length) await fp.selectOption(sel, { index: 1 }).catch(() => { }); } else await fp.fill(sel, "قيمة E2E " + f.n); }
  await fp.click(".pb-cf button[type=submit]"); await fp.waitForTimeout(1500);
  const m2 = await fp.evaluate(() => (document.querySelector(".pb-cf-msg") || {}).textContent || "");
  ok("6 web: إرسال صحيح يصل إلى وجهة الاستقبال بحقوله وبرسالة نجاح", got.some(g => g.method === "POST" && /E2E/.test(g.body) && /"fields"/.test(g.body)) && /E2E/.test(m2), { got: got.map(g => g.method + ":" + g.body.slice(0, 160)), m2 });
  ok("6 web: لا طلب تجارة (order/form_token) خرج من صفحة موقع الويب", !freqs.some(u => /[?&]r=(order|form_token|track)/.test(u)), freqs.filter(u => /api\//.test(u)));
  await fp.context().close();

  /* ---- 7) تحديث موقَّع حقيقي لا يمسّ المحتوى ولا يزيل عزل التجارة ---- */
  const before = { cfgjs: fs.readFileSync(path.join(W.dir, "assets/js/config.js"), "utf8"), cfgphp: fs.readFileSync(path.join(W.dir, "api/config.php"), "utf8"), store: fs.readFileSync(path.join(W.dir, "assets/data/store.json"), "utf8"), page: fs.readFileSync(path.join(W.dir, "lp/" + slug + "/index.html"), "utf8"), pj: fs.readFileSync(path.join(W.dir, "assets/pages/" + slug + ".json"), "utf8"), img: fs.readFileSync(path.join(W.dir, "assets/img/web-e2e/test-pic.png")) };
  const chk = await api(p, "update_check", "GET"); ok("7 web: update_check يرى الإصدار الأحدث الموقَّع", chk.status === 200 && JSON.stringify(chk.j).includes(NEWV), chk);
  const ap = await api(p, "update_apply", "POST", {}); ok("7 web: update_apply يعمل بحزمة موقَّعة حقيقية", ap.status === 200 && ap.j && ap.j.ok === true && ap.j.version === NEWV, ap);
  const after = { cfgjs: fs.readFileSync(path.join(W.dir, "assets/js/config.js"), "utf8"), cfgphp: fs.readFileSync(path.join(W.dir, "api/config.php"), "utf8"), store: fs.readFileSync(path.join(W.dir, "assets/data/store.json"), "utf8"), page: fs.readFileSync(path.join(W.dir, "lp/" + slug + "/index.html"), "utf8"), pj: fs.readFileSync(path.join(W.dir, "assets/pages/" + slug + ".json"), "utf8"), img: fs.readFileSync(path.join(W.dir, "assets/img/web-e2e/test-pic.png")) };
  ok("7 web: التحديث لم يغيّر config.js ولا config.php ولا store.json (هوية وإعدادات الموقع)", before.cfgjs === after.cfgjs && before.cfgphp === after.cfgphp && before.store === after.store);
  ok("7 web: التحديث لم يغيّر صفحة الموقع ولا ملف مصدرها ولا صورته", before.page === after.page && before.pj === after.pj && before.img.equals(after.img));
  ok("7 web: عزل التجارة باقٍ بعد التحديث (COMMERCE:false في config.js وcommerce=false في config.php)", /COMMERCE:\s*false/.test(after.cfgjs) && /'commerce'\s*=>\s*false/.test(after.cfgphp));
  const blk = await H(W.base + "/api/index.php?r=orders", { headers: { "X-Requested-With": "XMLHttpRequest" } }); ok("7 web: مسارات التجارة ما زالت محجوبة خادمياً بعد التحديث (403)", blk.status === 403, blk.status);
  const pa = await (await ctx.newPage()).goto(pageUrl).then(r => r.status()); ok("7 web: الصفحة المنشورة ما زالت تُعرض بعد التحديث", pa === 200, pa);
  const rb = await api(p, "update_rollback", "POST", {}); ok("7 web: update_rollback يعيد الإصدار السابق ويبقى المحتوى", rb.status === 200 && fs.readFileSync(path.join(W.dir, "lp/" + slug + "/index.html"), "utf8") === before.page, rb);

  /* ---- 8) تفعيل التجارة لاحقاً على الموقع نفسه بلا إعادة إنشاء ---- */
  const cj = path.join(W.dir, "assets/js/config.js"), cp = path.join(W.dir, "api/config.php");
  fs.writeFileSync(cj, fs.readFileSync(cj, "utf8").replace(/^\s*COMMERCE:\s*false,.*\n/m, "")); fs.writeFileSync(cp, fs.readFileSync(cp, "utf8").replace(/'commerce'\s*=>\s*false,?\s*/, ""));
  let on = null;   // opcache قد يبقي config.php القديم ثوانيَ (revalidate_freq=2 افتراضياً): ننتظر حتى 15 ثانية قبل الحكم
  for (let i = 0; i < 15; i++) { on = await H(W.base + "/api/index.php?r=track", { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: JSON.stringify({ tracking: "ABCD1234" }) }); if (on.status === 200) break; await sleep(1000); }
  ok("8 web→تجارة: بعد التفعيل مسارات التجارة لا تُحجب (track يعمل)", on.status === 200, { s: on.status, b: (await on.text()).slice(0, 120) });
  const pc = await login(browser, W.base); ok("8 web→تجارة: اللوحة تفتح بعد التفعيل بلا أخطاء JS", pc.p.errs.length === 0, pc.p.errs.slice(0, 2));
  const cm = await pc.p.evaluate(() => typeof CONFIG !== "undefined" && CONFIG.COMMERCE !== false); ok("8 web→تجارة: CONFIG.COMMERCE لم يعد false في اللوحة (الواجهة تجارية)", cm === true);
  ok("8 web→تجارة: الصفحة والصورة وسجل الموقع بقيت (لا إعادة إنشاء)", (await H(pageUrl)).status === 200 && (await H(W.base + "/assets/img/web-e2e/test-pic.png")).status === 200);
  await pc.ctx.close();

  /* ---- 9) موقع تجاري بجانبه لم يتأثر ---- */
  const pp = await login(browser, P.base);
  ok("9 physical: المتجر التجاري يفتح كاملاً بمنتجه ولا يُحجب شيء", pp.p.errs.length === 0 && (await pp.p.evaluate(() => Admin.products.length)) >= 1);
  const ordP = await H(P.base + "/api/index.php?r=track", { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: JSON.stringify({ tracking: "ABCD1234" }) }); ok("9 physical: مسارات التجارة تعمل (track 200)", ordP.status === 200, ordP.status);
  const apP = await api(pp.p, "update_apply", "POST", {}); ok("9 physical: التحديث الموقَّع يعمل على المتجر كما كان", apP.status === 200 && apP.j && apP.j.ok === true, apP);
  ok("9 physical: بعد التحديث لا يزال بلا COMMERCE:false (متجر تجاري) ومنتجه باقٍ", !/COMMERCE:\s*false/.test(fs.readFileSync(path.join(P.dir, "assets/js/config.js"), "utf8")) && fs.existsSync(path.join(P.dir, "p/demo/index.html")));
  await browser.close();
  for (const r of ["dist/_e2e-pub.pem", "dist/_e2e-upd"]) fs.rmSync(path.join(root, r), { recursive: true, force: true });
  console.log(`\nSABYOR WEB e2e: ${total - fails}/${total} ناجح، ${fails} فشل — لقطات: ${SHOTS}`); process.exit(fails ? 1 : 0);
})().catch(e => { console.log("CRASH", e && e.stack || e); process.exit(3); });
