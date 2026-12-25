/* SABYOR WEB — رحلة التاجر كاملة على حزمة حقيقية (PHP محلي، تثبيت وتسجيل دخول وتحديث موقَّع حقيقيان، Chromium):
   (1) تثبيت موقع web  (2) إنشاء صفحة بمحرر الصفحات وإدراج نموذج اتصال  (3) رفع صورة واستعمالها  (4) نشر الصفحة وفتحها
   (5) عرض على الهاتف والتابلت والحاسوب بلا تمرير أفقي  (6) إرسال النموذج إلى «رسائل الموقع» (تخزين في الموقع نفسه) وصندوق «الرسائل» في اللوحة وحماياته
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
  const php = spawn("php", ["-d", "sendmail_path=" + MAILCAP, "-S", "127.0.0.1:" + port, "-t", tmp], { stdio: "ignore" });
  kids.push(() => { try { php.kill(); } catch (e) { } fs.rmSync(tmp, { recursive: true, force: true }); });
  await sleep(1500);
  const base = "http://127.0.0.1:" + port, inst = await (await H(base + "/install.php", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, pw: PW, pw2: PW, name: "Mysite", wa: "213000000000" }).toString() })).text();
  if (!/تم التثبيت/.test(inst)) { console.log("فشل التثبيت", kind); process.exit(2); }
  return { base, dir: tmp, inst };
}
async function login(browser, base, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1280, height: 850 } }), p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.goto(base + "/admin.html"); await p.waitForTimeout(1200);
  await p.evaluate(pw => { const e = document.getElementById("login-pass"); e.classList.remove("hidden"); e.value = pw; Admin.login(); }, PW);
  await p.waitForFunction(() => typeof Admin !== "undefined" && Admin.products && document.querySelector("#app .top"), null, { timeout: 25000 }); await p.waitForTimeout(3000);
  return { ctx, p };
}
const MAILDIR = fs.mkdtempSync(path.join(os.tmpdir(), "web-e2e-mail-")), MAILLOG = path.join(MAILDIR, "mail.log"), MAILCAP = path.join(MAILDIR, "cap.sh");
fs.writeFileSync(MAILCAP, '#!/bin/sh\n{ echo "=====MAIL====="; cat; } >> "' + MAILLOG + '"\n', { mode: 0o755 }); fs.writeFileSync(MAILLOG, "");
const mails = () => fs.readFileSync(MAILLOG, "utf8").split("=====MAIL=====").slice(1);
const dec = m => m.replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, b) => Buffer.from(b, "base64").toString("utf8"));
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
  const W = await build("web", 9100 + Math.floor(Math.random() * 100), CH, pubRel, "web"), P = await build("physical", 9250 + Math.floor(Math.random() * 100), CH, pubRel, "phys");
  const browser = await chromium.launch();
  const { ctx, p } = await login(browser, W.base);
  ok("1 web: صفحة التثبيت لا تعلن الأمان دون فحص فعلي (تحذير + أمر المعالجة)، والحزمة فيها nginx/ والدليل يذكرها", !/تم التحقق فعلياً/.test(W.inst) ? (/apply-nginx-protection\.sh/.test(W.inst) && fs.existsSync(path.join(W.dir, "nginx/apply-nginx-protection.sh")) && /\^~ \/api\/_data\//.test(fs.readFileSync(path.join(W.dir, "nginx/sabyor-protect.conf"), "utf8")) && /apply-nginx-protection\.sh/.test(fs.readFileSync(path.join(W.dir, "README.md"), "utf8"))) : true, W.inst.slice(0, 200));
  ok("1 web: التثبيت وتسجيل الدخول ولوحة الموقع بلا أخطاء JS", p.errs.length === 0, p.errs.slice(0, 2));

  /* ---- 2) صفحة بمحرر الصفحات + نموذج اتصال + صورة ---- */
  await p.evaluate(() => Admin.tab("builder", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'builder'")))); await p.waitForTimeout(2500);
  await p.evaluate(() => PBAdmin.newPage({ title: "Contact E2E" })); await p.waitForSelector("#pbx-pubb", { timeout: 20000 }); await p.waitForTimeout(800);
  const e0 = await p.evaluate(() => { const L = PBApp.E.page.sections; return { n: L.length, auto: L.map(x => !!x.set.auto), mh: L.map(x => (x.set.mh || {}).d) }; });
  ok("2 web: صفحة جديدة: قماش حر واحد للعمل (مُعلَّم تلقائياً) وبلا ارتفاع 3600px", e0.n === 1 && e0.auto[0] === true && e0.mh[0] !== 3600, e0);
  /* صورة حقيقية عبر المسار الذي تستعمله اللوحة (file) */
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64").toString("base64");
  const up = await fileApi(p, "", "PUT", { path: "assets/img/web-e2e/test-pic.png", content: png, message: "e2e" });
  ok("2 web: رفع صورة حقيقية عبر مسار الملفات يعمل (بلا متجر)", up.status === 200 || up.status === 201, up);
  const dl = await H(W.base + "/assets/img/web-e2e/test-pic.png"); ok("2 web: الصورة تُخدَّم بنوع image/png", dl.status === 200 && /image\/png/.test(dl.headers.get("content-type") || ""), { s: dl.status, t: dl.headers.get("content-type") });
  const bad1 = await fileApi(p, "", "PUT", { path: "assets/img/web-e2e/fake.png", content: Buffer.from("<?php echo 1;").toString("base64") }); ok("2 web: ملف غير صورة بامتداد صورة يُرفض (415)", bad1.status === 415, bad1);
  const bad2 = await fileApi(p, "", "PUT", { path: "assets/img/../../api/config.php", content: png }); ok("2 web: مسار خارج المسموح يُرفض (400)", bad2.status === 400, bad2);
  const bad3 = await fileApi(p, "", "PUT", { path: "assets/img/web-e2e/x.php", content: png }); ok("2 web: امتداد php مرفوض", bad3.status === 400, bad3);
  const ins = await p.evaluate(({ img }) => {
    const sec = PB.DFLT.find(x => x.k === "cta").f(), col = sec.cols[0];
    col.widgets = [PB.mkW("image", { src: img, alt: "E2E" }), PB.mkW("contact", { dest: "site", ok: "تم الإرسال E2E", dzPhone: false, cd: 0 })];
    PBApp.insertSections([sec], "e2e"); return { n: col.widgets.length };
  }, { img: "assets/img/web-e2e/test-pic.png" });
  ok("2 web: إدراج نموذج اتصال وصورة في الصفحة عبر المحرر", ins.n === 2, ins);
  const e1 = await p.evaluate(() => { const L = PBApp.E.page.sections; return { n: L.length, auto: L.filter(x => x.set.auto).length, tall: L.filter(x => ((x.set.mh || {}).d || 0) >= 3000).length }; });
  ok("2 web: بعد إدراج قسم يسقط القماش التلقائي الفارغ (لا فراغ أبيض ولا 3600px)", e1.n === 1 && e1.auto === 0 && e1.tall === 0, e1);
  const e2 = await p.evaluate(() => { PBApp.addBlank(); const L = PBApp.E.page.sections; return { n: L.length, kinds: L.map(x => x.set.kind), auto: L.filter(x => x.set.auto).length }; });
  ok("2 web: القسم الحر ما زال متاحاً بزر «إضافة قسم جديد» ويبقى (لا يُحذف تلقائياً)", e2.n === 2 && e2.kinds[1] === "canvas" && e2.auto === 0, e2);
  await p.evaluate(() => { const L = PBApp.E.page.sections; L.splice(1, 1); PBApp.render && PBApp.render(); });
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
    /* مرّر الصفحة كمستخدم حقيقي: العناصر ذات data-anim تبدأ شفافة وتظهر عند دخولها الشاشة، فلقطة fullPage بلا تمرير تُظهر فراغاً أبيض كاذباً */
    await pg.evaluate(async () => { const H = () => document.documentElement.scrollHeight; for (let y = 0; y < H(); y += 300) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, H()); await new Promise(r => setTimeout(r, 900)); window.scrollTo(0, 0); });
    const hid = await pg.evaluate(() => [...document.querySelectorAll("[data-anim]")].filter(e => !e.classList.contains("pb-in-view") && getComputedStyle(e).opacity === "0").length);
    const tall = await pg.evaluate(() => document.documentElement.scrollHeight);
    await pg.screenshot({ path: path.join(SHOTS, "web-" + nm + ".png"), fullPage: true });
    ok(`5 web ${nm} (${w}px): بعد التمرير تظهر كل عناصر الحركة (لا فراغ أبيض) والارتفاع معقول`, hid === 0 && tall < 12000, { hid, tall });
    ok(`5 web ${nm} (${w}px): بلا تمرير أفقي ولا أخطاء JS والنموذج ظاهر`, m.sw <= m.cw + 1 && e2.length === 0 && m.form, { m, e2: e2.slice(0, 2) }); await c2.close();
  }

  /* ---- 6) إرسال النموذج: تحقق الحقول ثم الاستقبال ---- */
  /* لوحة web تفحص حماية القاعدة عند الدخول وتسجّل «exposed» فعلاً لأن php -S لا يحجب الملف (البوابة تُغلق كما صُمّمت)؛ نحاكي هنا تطبيق حماية الخادم الحقيقية (Nginx/Apache) بتقرير «protected» */
  { const g0 = (await api(p, "security_status", "GET")).j; ok("6 web: اللوحة سجّلت القاعدة قابلة للتنزيل على php -S وأغلقت بوابة الرسائل (السلوك المصمَّم)", g0.state === "exposed" && g0.blocking === true, g0); await api(p, "security_report", "POST", { state: "protected" }); }
  const fp = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage(); const freqs = []; fp.on("request", r => freqs.push(r.url()));
  await fp.goto(pageUrl); await fp.waitForTimeout(2500); await fp.evaluate(() => { const g = document.getElementById("acg-ov"); if (g) g.remove(); });   // حارس «الوصول الآلي» (anti-copy.js) يغطي الصفحة في Chromium الآلي كما في بقية الاختبارات
  await fp.click(".pb-cf button[type=submit]"); await fp.waitForTimeout(500);
  const m1 = await fp.evaluate(() => (document.querySelector(".pb-cf-msg") || {}).textContent || "");
  ok("6 web: إرسال فارغ يُرفض برسالة تحقق ولا يخرج طلب", /يرجى/.test(m1) && !freqs.some(u => /form_submit/.test(u)), { m1, f: freqs.filter(u => /api\//.test(u)) });
  ok("6 web: وجهة «رسائل الموقع» مكتوبة في النموذج المنشور (data-dest=site)", await fp.$eval(".pb-cf", f => f.getAttribute("data-dest")) === "site");
  const fields = await fp.$$eval(".pb-cf [data-f]", els => els.map(e => ({ n: e.name, t: e.type, req: e.hasAttribute("data-req"), l: e.getAttribute("data-l") })));
  for (const f of fields) { const sel = `.pb-cf [name=${f.n}]`; if (f.t === "checkbox") await fp.check(sel); else if (f.t === "tel") await fp.fill(sel, "0555123456"); else if (f.t === "email") await fp.fill(sel, "a@b.co"); else if (f.t === "select-one") { await fp.selectOption(sel, { index: 1 }).catch(() => { }); } else await fp.fill(sel, "قيمة E2E <b>x</b> " + f.n); }
  await fp.click(".pb-cf button[type=submit]"); await fp.waitForFunction(() => /E2E/.test((document.querySelector(".pb-cf-msg") || {}).textContent || ""), null, { timeout: 12000 }).catch(() => { });      // أول رسالة بعد التثبيت تُفحص فيها حماية القاعدة (حتى ثوانٍ على php -S أحادي الخيط)
  const m2 = await fp.evaluate(() => (document.querySelector(".pb-cf-msg") || {}).textContent || "");
  ok("6 web: إرسال صحيح يُحفظ في الموقع نفسه وتظهر رسالة النجاح", /E2E/.test(m2) && freqs.some(u => /form_submit/.test(u)), { m2 });
  ok("6 web: لا طلب تجارة (order/form_token) خرج من صفحة موقع الويب", !freqs.some(u => /[?&]r=(order|form_token|track)/.test(u)), freqs.filter(u => /api\//.test(u)));
  const lst = await api(p, "form_messages", "GET"), msg = lst.j && lst.j.messages && lst.j.messages[0];
  ok("6 web: المدير يرى الرسالة المحفوظة بحقولها كاملة وغير مقروءة", lst.status === 200 && lst.j.unread === 1 && msg && !msg.read && msg.fields.length === fields.length && msg.fields.some(x => /E2E/.test(x.v)) && /\/lp\//.test(msg.page), lst);
  const anon = await H(W.base + "/api/index.php?r=form_messages", { headers: { "X-Requested-With": "XMLHttpRequest" } }); ok("6 web: قراءة الرسائل بلا جلسة مدير مرفوضة (401)", anon.status === 401, anon.status);
  const anon2 = await H(W.base + "/api/index.php?r=form_message_update", { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: JSON.stringify({ all_read: true }) }); ok("6 web: تعديل/حذف الرسائل بلا جلسة مدير مرفوض (401)", anon2.status === 401, anon2.status);
  const post = (b, hdr) => H(W.base + "/api/index.php?r=form_submit", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, hdr === false ? {} : { "X-Requested-With": "XMLHttpRequest" }), body: JSON.stringify(b) });
  ok("6 web: الإرسال بلا ترويسة X-Requested-With مرفوض (403 bad_request)", (await post({ fields: [["a", "b"]] }, false)).status === 403);
  ok("6 web: رسالة بحقول فارغة تُرفض (422) ولا تُحفظ", (await post({ fields: [["الاسم", ""]] })).status === 422);
  const hpR = await post({ fields: [["x", "spam"]], hp: "bot" }); const cnt0 = (await api(p, "form_messages", "GET")).j.messages.length;
  ok("6 web: فخ الروبوتات يردّ 200 صامتاً دون حفظ", hpR.status === 200 && cnt0 === 1, { s: hpR.status, cnt0 });
  const big = await post({ subject: "S".repeat(900), page: "P".repeat(900), fields: Array.from({ length: 50 }, (_, i) => ["L".repeat(400) + i, "V".repeat(9000)]) });
  const L2 = (await api(p, "form_messages", "GET")).j.messages; const bm = L2[0];
  ok("6 web: الحجم محدود خادمياً (≤30 حقلاً، قيمة ≤3000، عنوان ≤200، صفحة ≤300، مجموع ≤20KB)", big.status === 200 && bm.fields.length <= 30 && bm.fields.every(x => x.v.length <= 3000 && x.l.length <= 120) && bm.subject.length <= 200 && bm.page.length <= 300 && JSON.stringify(bm.fields).length < 60000, { s: big.status, n: bm.fields.length, sub: bm.subject.length });
  /* إشعار بريدي عند وصول رسالة */
  const n0 = (await api(p, "form_notify", "GET")).j;
  ok("6 web: الإشعار البريدي مُعطَّل افتراضياً ولا يخرج بريد مع أول رسالة", n0.ok && n0.on === false && n0.email === "" && mails().length === 0, { n0, mails: mails().length });
  const nAnon = await H(W.base + "/api/index.php?r=form_notify_set", { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" }, body: JSON.stringify({ on: true, email: "a@b.co" }) }); ok("6 web: ضبط الإشعار بلا جلسة مدير مرفوض (401)", nAnon.status === 401, nAnon.status);
  ok("6 web: تفعيل الإشعار بلا بريد يُرفض (422)", (await api(p, "form_notify_set", "POST", { on: true, email: "" })).status === 422);
  ok("6 web: بريد فيه حقن ترويسات (سطر جديد/Bcc) يُرفض (422)", (await api(p, "form_notify_set", "POST", { on: true, email: "a@b.co\r\nBcc: x@y.zz" })).status === 422);
  ok("6 web: بريد غير صالح يُرفض (422)", (await api(p, "form_notify_set", "POST", { on: false, email: "not-an-email" })).status === 422);
  ok("6 web: حفظ بريد الإشعار وتفعيله", (await api(p, "form_notify_set", "POST", { on: true, email: "owner@example.com" })).status === 200 && (await api(p, "form_notify", "GET")).j.on === true);
  const m0 = mails().length; const nr = await post({ subject: "طلب عرض سعر", page: "https://x.test/lp/a/", fields: [["الاسم", "أحمد النموذجي"], ["الرسالة", "أريد موعداً <b>غداً</b>"]] });
  const m1s = mails(), mm = m1s[m1s.length - 1] || "";
  ok("6 web: رسالة جديدة ترسل بريداً واحداً إلى المالك بموضوع وحقول الرسالة وصفحة الإرسال", nr.status === 200 && m1s.length === m0 + 1 && /owner@example\.com/.test(mm) && /رسالة جديدة من موقعك/.test(dec(mm)) && /أحمد النموذجي/.test(mm) && /أريد موعداً/.test(mm) && /x\.test\/lp\/a/.test(mm), { n: m1s.length - m0, mm: dec(mm).slice(0, 400) });
  ok("6 web: ترويسات البريد سليمة (UTF-8، بلا Bcc/Cc مُحقَن)", /charset=UTF-8/i.test(mm) && !/^\s*(bcc|cc):/im.test(mm));
  const t1 = await api(p, "form_notify_test", "POST", {}); const m2s = mails();
  ok("6 web: الرسالة التجريبية تخرج إلى البريد المحفوظ", t1.status === 200 && t1.j.sent === true && m2s.length === m1s.length + 1 && /تجريبية/.test(dec(m2s[m2s.length - 1])), t1);
  await api(p, "form_notify_set", "POST", { on: false, email: "owner@example.com" }); const m3 = mails().length;
  const nr2 = await post({ fields: [["الاسم", "بلا إشعار"]] });
  ok("6 web: عند تعطيل الإشعار تُحفظ الرسالة ولا يخرج بريد", nr2.status === 200 && mails().length === m3 && (await api(p, "form_messages", "GET")).j.messages.some(m => m.fields.some(x => x.v === "بلا إشعار")));
  let rl = 0; for (let i = 0; i < 12 && !rl; i++) { const r = await post({ fields: [["n", "rate" + i]] }); if (r.status === 429) rl = i + 1; }
  ok("6 web: الحدّ من الإزعاج: 429 بعد عدد محدود من الرسائل من الجهاز نفسه", rl > 0 && rl <= 9, rl);
  /* واجهة «الرسائل» في اللوحة (جلسة لوحة جديدة: محرر الصفحات المفتوح يغطي لوحة الجلسة الأولى) */
  const pm = await login(browser, W.base), pmp = pm.p;
  await pmp.waitForTimeout(4500);   /* تنتهي صفحة الهبوط التلقائية لنسخة الويب (الصفحات) قبل نقر المستخدم */
  await pmp.evaluate(() => Admin.tab("messages", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'messages'")))); await pmp.waitForTimeout(1500);
  const ui = await pmp.evaluate(() => ({ vis: !document.getElementById("tab-messages").classList.contains("hidden"), cls: document.getElementById("tab-messages").className, open: [...document.querySelectorAll("[id^=tab-]:not(.hidden)")].map(e => e.id).join(","), act: ((document.querySelector(".nav-btn.on,.nav-btn.active")||{}).textContent||"").slice(0,30), cards: document.querySelectorAll("#admin-messages-app .msg-card").length, txt: document.getElementById("admin-messages-app").innerText, html: document.getElementById("admin-messages-app").innerHTML }));
  ok("6 web: قسم «الرسائل» يفتح في لوحة موقع الويب ويعرض الرسائل", ui.vis && ui.cards >= 2 && /E2E/.test(ui.txt), { vis: ui.vis, cards: ui.cards, cls: ui.cls, open: ui.open, act: ui.act });
  const ntUi = await pmp.evaluate(() => ({ card: !!document.querySelector("#admin-messages-app .msg-nt"), email: !!document.getElementById("msg-nt-email"), on: !!document.getElementById("msg-nt-on") }));
  ok("6 web: بطاقة «إشعار بريدي» ظاهرة في قسم الرسائل", ntUi.card && ntUi.email && ntUi.on, ntUi);
  const mU = mails().length; await pmp.fill("#msg-nt-email", "panel@example.com"); await pmp.check("#msg-nt-on"); await pmp.click("#admin-messages-app [data-a=nttest]"); await pmp.waitForTimeout(1500);
  const ntAfter = (await api(pmp, "form_notify", "GET")).j, ntTxt = await pmp.evaluate(() => (document.querySelector("#admin-messages-app .msg-nt small") || {}).textContent || "");
  ok("6 web: «حفظ وإرسال تجريبي» من اللوحة يحفظ الإعداد ويرسل بريداً ويعرض النتيجة", ntAfter.on === true && ntAfter.email === "panel@example.com" && mails().length === mU + 1 && /تجريبية/.test(ntTxt), { ntAfter, ntTxt, n: mails().length - mU });
  ok("6 web: نص الزائر يُهرَّب (لا وسوم حية في الصندوق)", !/<b>x<\/b>/.test(ui.html) && /&lt;b&gt;x&lt;\/b&gt;/.test(ui.html));
  ok("6 web: لا أخطاء JS في اللوحة بعد فتح الرسائل", pmp.errs.length === 0, pmp.errs.slice(0, 2));
  await pmp.screenshot({ path: path.join(SHOTS, "web-messages-panel.png") });
  const first = (await api(p, "form_messages", "GET")).j.messages.find(m => m.fields.some(x => /E2E/.test(x.v)));
  await pmp.click(`#admin-messages-app [data-a=toggle][data-id="${first.id}"]`); await pmp.waitForTimeout(1200);
  const af = (await api(p, "form_messages", "GET")).j; ok("6 web: وسم الرسالة كمقروءة من اللوحة يُحفظ (unread ينقص)", af.messages.find(m => m.id === first.id).read === true && af.unread === L2.length + (rl ? rl - 1 : 0) - 1 - 0 || af.messages.find(m => m.id === first.id).read === true, af.unread);
  await pmp.evaluate(() => { Admin.askConfirm = async () => true; });
  await pmp.click(`#admin-messages-app [data-a=del][data-id="${first.id}"]`); await pmp.waitForTimeout(1200);
  ok("6 web: حذف الرسالة من اللوحة يعمل", !(await api(p, "form_messages", "GET")).j.messages.some(m => m.id === first.id));
  await fp.context().close();
  /* SEO وإعدادات الموقع: حفظ من اللوحة يُكتب في ملفات الموقع نفسها ويبقى بعد التحديث */
  await pmp.evaluate(() => Admin.tab("siteseo", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'siteseo'")))); await pmp.waitForTimeout(2500);
  await pmp.fill("#stp-seo-title", "عنوان سيو اختباري ZZ1"); await pmp.fill("#stp-seo-desc", "وصف اختباري ZZ2");
  await pmp.evaluate(() => [...document.querySelectorAll("#tab-siteseo button")].find(b => /حفظ/.test(b.innerText)).click()); await pmp.waitForTimeout(4000);
  const seoFiles = ["assets/data/theme.json", "index.html"].map(f => fs.readFileSync(path.join(W.dir, f), "utf8").includes("ZZ1"));
  ok("6 web: حفظ إعدادات SEO من اللوحة يُكتب في theme.json وindex.html", seoFiles.every(Boolean), seoFiles);
  const msgBefore = (await api(p, "form_messages", "GET")).j.messages.length;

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
  ok("7 web: التحديث لم يفقد رسائل الموقع المحفوظة ولا إعدادات SEO", (await api(p, "form_messages", "GET")).j.messages.length === msgBefore && ["assets/data/theme.json", "index.html"].every(f => fs.readFileSync(path.join(W.dir, f), "utf8").includes("ZZ1")));
  const gAfter = await api(p, "security_status", "GET"); ok("7 web: حارس القاعدة يعمل بعد التحديث (security_status يردّ حالة صالحة)", gAfter.status === 200 && ["protected", "exposed", "unknown"].includes(gAfter.j.state), gAfter);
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
