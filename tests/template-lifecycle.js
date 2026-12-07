// دورة حياة القالب على متجر تجريبي حقيقي (خادم PHP محلي + لوحة إدارة + واجهة المتجر): تثبيت ← تحرير ونشر ← طلب جديد ← «تعطيل» (استرجاع الأصل) ←
// تثبيت قالب آخر ← عودة إلى الأول، مع لقطة كاملة لبيانات المتجر (كل الملفات + كل جداول قاعدة البيانات) قبل كل خطوة وبعدها.
// القاعدة المفحوصة: التثبيت/التفعيل/التبديل/الاسترجاع لا تلمس بيانات المتجر (منتجات، فئات، طلبات، عملاء، إعدادات، وسائط)؛ المسموح تغييره
// وحده ما يملكه القالب (الرئيسية/المتجر/السلة/حسابي وصفحات القالب)، والاستثناءات مسجَّلة بنص صريح ولا تُخفى.
// التشغيل: NODE_PATH=/opt/node-tools/node_modules node tests/template-lifecycle.js   (يبني حزمة عميل نظيفة ويثبّتها على PHP محلي بنفسه؛ لا إنتاج)
const { chromium } = require("playwright"), declareProtect = require("./_declared-protect");
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { spawnSync, spawn } = require("child_process");
const PW = "TestPass12345", OUT = process.env.TL_OUT || "/tmp/tlout", sleep = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(OUT, { recursive: true });
const root = path.join(__dirname, ".."), work = fs.mkdtempSync(path.join(os.tmpdir(), "tl-")), pkg = path.join(root, "dist", "tl-store-" + process.pid), upd = path.join(root, "dist", "tl-update-" + process.pid);
const mkb = (extra, out) => spawnSync("python3", ["scripts/make-template.py", "--target", "php", "--out", path.relative(root, out), "--name", "Mystore", "--wa", "213000000000"].concat(extra), { cwd: root, encoding: "utf8" });
const b = mkb(["--kind", "physical"], pkg), code = ((b.stdout || "").match(/[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}/) || [])[0]; if (!code) { console.log("تعذّر بناء الحزمة", (b.stdout || "").slice(-300)); process.exit(2); }
mkb(["--update"], upd);
const STORE = path.join(work, "www"); fs.mkdirSync(STORE, { recursive: true }); fs.cpSync(pkg, STORE, { recursive: true }); fs.cpSync(upd, STORE, { recursive: true, force: true }); fs.rmSync(pkg, { recursive: true, force: true }); fs.rmSync(upd, { recursive: true, force: true });
const port = 19000 + Math.floor(Math.random() * 900), BASE = "http://127.0.0.1:" + port, php = spawn("php", ["-S", "127.0.0.1:" + port, "-t", STORE], { stdio: "ignore" });
process.on("exit", () => { try { php.kill(); fs.rmSync(work, { recursive: true, force: true }); } catch (e) { } });
spawnSync("sleep", ["2"]); const ins = spawnSync("curl", ["-s", "-X", "POST", BASE + "/install.php", "-d", `code=${code}&pw=${PW}&pw2=${PW}&name=Mystore&wa=213000000000`], { encoding: "utf8" });
if (!/تم التثبيت/.test(ins.stdout || "")) { console.log("فشل تثبيت المتجر التجريبي", (ins.stdout || "").slice(0, 200)); process.exit(2); }
const DB = path.join(STORE, "api/_data/store.db");
let pass = 0, fail = 0; const failures = [], notes = [];
const ck = (g, n, c, x) => { if (c) pass++; else { fail++; failures.push(g + ": " + n); } console.log((c ? "PASS " : "FAIL ") + `[${g}] ${n}` + (x !== undefined && x !== "" ? "  — " + (typeof x === "string" ? x : JSON.stringify(x)).slice(0, 260) : "")); };
const resetRate = () => { try { spawnSync("python3", ["-c", "import sqlite3,sys;c=sqlite3.connect(sys.argv[1]);c.execute(\"UPDATE orders SET ip_hash='x'||ip_hash WHERE ip_hash NOT LIKE 'x%'\");c.execute('DELETE FROM rl');c.commit()", DB]); } catch (e) { } };
const uniqPhone = () => "055" + String(Math.floor(1000000 + Math.random() * 8999999));

// ─────── لقطة بيانات المتجر ───────
const SKIP_DIR = /^(api\/_data\/(?!.*\.json$)|dist\/)/;
function walk(dir, rel, out) { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n), r = rel ? rel + "/" + n : n; const st = fs.statSync(p); if (st.isDirectory()) walk(p, r, out); else if (!/^api\/_data\/store\.db/.test(r) && !SKIP_DIR.test(r)) out[r] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } return out; }
function dbDump() { const r = spawnSync("python3", ["-c", "import sqlite3,sys,json\nc=sqlite3.connect(sys.argv[1]);o={}\nfor (t,) in c.execute(\"select name from sqlite_master where type='table' and name not like 'sqlite_%'\").fetchall():\n  cols=[x[1] for x in c.execute('pragma table_info(%s)'%t)]\n  rows=[dict(zip(cols,[str(v) for v in r])) for r in c.execute('select * from %s'%t)]\n  if t=='admin_kv':\n    for r in rows: r.pop('updated',None)\n  o[t]=rows\nprint(json.dumps(o,ensure_ascii=False))", DB], { encoding: "utf8", maxBuffer: 1 << 28 }); try { return JSON.parse(r.stdout); } catch (e) { return {}; } }
const snap = () => ({ files: walk(STORE, "", {}), db: dbDump() });
// ما يملكه القالب (مسموح أن يتغيّر عند التثبيت/النشر)؛ كل ما عداه بيانات متجر
const OWNED = [/^assets\/img\/tpl\/[^/]+-w\d+\.webp$/, /^(index|shop|cart|account)\.html$/, /^assets\/pages\//, /^lp\//, /^sw\.js$/, /^version\.json$/];
const OWNED_PROD = /^p\/[a-z0-9-]+\/index\.html$/;      // صفحات المنتجات: يملك مظهرها القالب عند «تطبيق على صفحات المنتجات» فقط
function diff(a, b) { const ch = [], add = [], del = []; for (const k of Object.keys(b.files)) { if (!(k in a.files)) add.push(k); else if (a.files[k] !== b.files[k]) ch.push(k); } for (const k of Object.keys(a.files)) if (!(k in b.files)) del.push(k); return { ch, add, del }; }
function dbDiff(a, b) { const r = {}; for (const t of new Set([...Object.keys(a.db), ...Object.keys(b.db)])) { const A = a.db[t] || [], B = b.db[t] || [], ja = new Set(A.map(x => JSON.stringify(x))), jb = new Set(B.map(x => JSON.stringify(x))); const lost = A.filter(x => !jb.has(JSON.stringify(x))).length, gained = B.filter(x => !ja.has(JSON.stringify(x))).length; if (lost || gained) r[t] = { lost, gained, keys: A.filter(x => !jb.has(JSON.stringify(x))).slice(0, 3).map(x => String(x.k || x.key || x.name || Object.values(x)[0]).slice(0, 60)) }; } return r; }
// يتحقق أن الانتقال لم يمسّ بيانات المتجر: لا ملف بيانات تغيّر/حُذف، لا صف قاعدة بيانات ضاع (يُسمح بإضافة صفوف فقط عبر allowRows)
function dataSafe(g, label, a, b, o = {}) {
  const d = diff(a, b), dd = dbDiff(a, b), own = f => OWNED.some(re => re.test(f)) || (o.prodPages && OWNED_PROD.test(f));
  const badCh = d.ch.filter(f => !own(f)), badDel = d.del.filter(f => !own(f)), badAdd = d.add.filter(f => !own(f) && !(o.allowAdd || []).some(re => re.test(f)));
  ck(g, `${label}: لا ملف بيانات تغيّر أو حُذف (منتجات/إعدادات/وسائط/بيانات)`, !badCh.length && !badDel.length, { changed: badCh.slice(0, 6), deleted: badDel.slice(0, 6) });
  ck(g, `${label}: لا ملف جديد خارج ما يملكه القالب`, !badAdd.length, badAdd.slice(0, 6));
  const TELE = /^(visits|presence|rl|rate|events|sessions)$/; for (const t of Object.keys(dd)) if (TELE.test(t)) delete dd[t];
  const lostRows = Object.entries(dd).filter(([, v]) => v.lost); ck(g, `${label}: لا صف ضاع من أي جدول (طلبات/عملاء/إعدادات…)`, !lostRows.length, lostRows);
  if (!o.allowRows) { const gained = Object.entries(dd).filter(([, v]) => v.gained); ck(g, `${label}: لا صفوف مضافة بلا سبب`, !gained.length, gained); }
  return { d, dd };
}

const IM = n => "assets/img/tpl/" + n + ".webp";
const prod = (i, o = {}) => Object.assign({ slug: "tl-p" + i, title: "منتج دورة حياة " + i, price: 2000 + i * 100, old: i % 2 ? 2600 + i * 100 : 0, cover: IM("acc_pink"), images: [IM("acc_pink"), IM("acc_round")], stock: 20, cat: i % 2 ? "fashion" : "tech", tags: i === 1 ? ["best"] : [], active: true, desc: "وصف تجريبي", offers: [{ qty: 1, price: 2000 + i * 100 }, { qty: 2, price: 3600 + i * 100 }] }, o);
function writeCatalog(prods, cats) {
  const df = path.join(STORE, "assets/js/data.js"); let t = fs.readFileSync(df, "utf8");
  t = t.replace(/var CATEGORIES = .*;\n/, "var CATEGORIES = " + JSON.stringify(cats) + ";\n").replace(/var PRODUCTS = .*;\n?/, "var PRODUCTS = " + JSON.stringify(prods) + ";\n"); fs.writeFileSync(df, t);
  const tpl = fs.readFileSync(path.join(STORE, "p/_template/index.html"), "utf8");
  for (const p of prods) { const d = path.join(STORE, "p", p.slug); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "index.html"), ((tpl, p, cat) => { const e = t => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), v = { SLUG: p.slug, TITLE: e(p.title), TITLE_URL: encodeURIComponent(p.title || p.slug), DESC: e(p.desc || p.title), SUB: e(cat), CAT: e(cat), SITE_NAME: "Mystore", SITE_EN: "Mystore", WA: "213000000000", YEAR: String(new Date().getFullYear()) }; return tpl.replace(/<meta name="robots" content="noindex" data-template>\n?/, "").replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => k in v ? v[k] : m); })(tpl, p, cats[p.cat] || "")); }
}

(async () => {
  const browser = await chromium.launch(); const mkc = async (w = 1360, h = 900, mob = false, sw = "block") => { const c = await browser.newContext(mob ? { serviceWorkers: sw, viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { serviceWorkers: sw, viewport: { width: w, height: h } }); await declareProtect(c); return c; };
  const CATS = { fashion: "فئة اختبار أولى", tech: "فئة اختبار ثانية" }; const P1 = [1, 2, 3, 4, 5, 6].map(i => prod(i)); writeCatalog(P1, CATS);
  // وسائط التاجر + إعدادات + فئة حقيقية: ملفات يملكها المتجر لا القالب (يجب أن تبقى بايتاً بايت)
  fs.mkdirSync(path.join(STORE, "assets/img/pages"), { recursive: true }); fs.copyFileSync(path.join(STORE, IM("acc_pink")), path.join(STORE, "assets/img/pages/merchant-photo.webp"));
  const storeJson = path.join(STORE, "assets/data/store.json"); const sj = fs.existsSync(storeJson) ? JSON.parse(fs.readFileSync(storeJson, "utf8")) : {}; sj.name = "متجر دورة الحياة"; sj.tagline = "إعدادات التاجر"; fs.writeFileSync(storeJson, JSON.stringify(sj));
  fs.writeFileSync(path.join(STORE, "assets/data/checkout.json"), JSON.stringify({ steps: true, guard: { dup: false } }));
  const actx = await mkc(1360, 900, false, "allow"), admin = await actx.newPage(); admin.on("dialog", d => d.accept()); const jsErrs = []; admin.on("pageerror", e => jsErrs.push(e.message.slice(0, 160)));
  const openAdmin = async () => { await admin.goto(BASE + "/admin.html", { waitUntil: "commit", timeout: 90000 }); await sleep(3500); await admin.evaluate(pw => { const e = document.getElementById("login-pass"); if (e) { e.classList.remove("hidden"); e.value = pw; Admin.login(); } }, PW); await admin.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined" && typeof PBApp !== "undefined" && typeof PBConvert !== "undefined" && Admin.products && Admin.products.length, null, { timeout: 60000 }); await sleep(2000); };
  await openAdmin();
  const placeOrder = async (slug, tag) => {
    resetRate(); const c = await mkc(1360, 900), p = await c.newPage(), reqs = []; p.on("response", r => { if (r.request().method() === "POST" && /[?&]r=(submit_order|order)/.test(r.url())) reqs.push(r.status()); });
    await p.goto(BASE + "/p/" + slug + "/", { waitUntil: "load" }); await sleep(2800);
    await p.waitForFunction(() => typeof OrderSteps !== "undefined" && OrderSteps.state && (OrderSteps.state.on || OrderSteps.state.why || OrderSteps.state.done), null, { timeout: 9000 }).catch(() => { }); await sleep(600);
    const staged = await p.evaluate(() => typeof OrderSteps !== "undefined" && !!(OrderSteps.state && OrderSteps.state.on));
    await p.locator("#offers .offer").nth(1).click().catch(() => { }); await sleep(400); await p.selectOption("#wilaya", { index: 16 }); await sleep(800);
    const cm = await p.$$eval("#commune option", o => o.length).catch(() => 0); if (cm > 1) await p.selectOption("#commune", { index: 1 }); else await p.fill("#commune", "بلدية").catch(() => { });
    if (staged) { await p.click(".os-next"); await p.waitForSelector("#name", { state: "visible", timeout: 6000 }); }
    await p.fill("#name", "عميل " + tag); await p.fill("#phone", uniqPhone());
    await p.locator("#order-form .btn-order, #order-form button[type=submit]").first().click(); await sleep(7000);
    const ok = await p.evaluate(() => /شكراً|تم استلام|تم تسجيل/.test(document.body.innerText) || (!!document.getElementById("thx") && getComputedStyle(document.getElementById("thx")).display !== "none")); await c.close(); return ok && reqs.includes(200);
  };
  const publishHome = async () => admin.evaluate(async () => { try { await PBApp.publish("direct"); } catch (e) { return "ERR " + e.message; } await new Promise(r => setTimeout(r, 7500)); return "ok"; });
  const installHome = async id => admin.evaluate(async id => { await AdminNav.libOpen(); try { await AdminNav.tplInstallHome(id); } catch (e) { return { err: e.message }; } for (let i = 0; i < 60 && !(PBApp.E && PBApp.E.page && PBApp.E.page.origin); i++) await new Promise(r => setTimeout(r, 250)); await new Promise(r => setTimeout(r, 1500)); return { ok: !!(PBApp.E && PBApp.E.page && PBApp.E.page.origin), secs: PBApp.E.page.sections.length }; }, id);
  const setMark = async mark => admin.evaluate(mark => { let done = null; const walk = n => { if (done || !n) return; (n.widgets || []).concat(n.free || []).forEach(w => { if (!done && w.type === "heading" && w.set && typeof w.set.text === "string") { w.set.text = mark; done = w.id; } }); (n.cols || []).forEach(walk); }; PBApp.E.page.sections.forEach(walk); PBApp.E.dirty = true; PBApp.renderCanvas(); return done; }, mark);
  const home = async () => (await fetch(BASE + "/index.html")).text();
  const html0 = await home();

  // ═════════ L0 — الحالة الأولية ═════════
  const S0 = snap(); ck("L0", "متجر الاختبار: منتجات وفئات ووسائط وإعدادات موجودة", P1.length === 6 && fs.existsSync(path.join(STORE, "assets/img/pages/merchant-photo.webp")), { files: Object.keys(S0.files).length, tables: Object.keys(S0.db).length });
  ck("L0", "طلب قبل أي قالب (تسجيل طلب حقيقي)", await placeOrder("tl-p1", "قبل-القالب")); const S0b = snap(); ck("L0", "الطلب سُجّل في قاعدة البيانات", (S0b.db.orders || []).length >= 1, (S0b.db.orders || []).length);

  // ═════════ L1 — تثبيت القالب الأول وتفعيله (رئيسية + صفحات المنتجات) ═════════
  const i1 = await installHome("s-nexus"); ck("L1", "تثبيت «s-nexus» على الرئيسية يفتح المطوّر بأقسام القالب", i1.ok && i1.secs >= 5, i1);
  const Sinst = snap(); dataSafe("L1", "بعد التثبيت وقبل النشر", S0b, Sinst);
  ck("L1", "التثبيت وحده لا ينشر شيئاً (الرئيسية المنشورة كما كانت)", (await home()) === html0);
  const m1 = "LIFECYCLE-MARK-A-" + Date.now().toString(36); const mid = await setMark(m1); ck("L1", "تعديل نص عنوان في المحرر", !!mid, mid);
  const pub1 = await publishHome(); const h1 = await home(); ck("L1", "«حفظ ونشر»: الرئيسية تحمل القالب وتعديل التاجر", pub1 === "ok" && h1.includes(m1) && /pb-sec/.test(h1), { len: h1.length });
  const prodRes = await admin.evaluate(async () => { try { return await AdminNav.tplInstallProducts("s-nexus", ["tl-p1", "tl-p2", "tl-p3"]); } catch (e) { return { err: e.message }; } }); ck("L1", "تطبيق القالب على صفحات المنتجات", prodRes && !prodRes.err, prodRes);
  const S1 = snap(); dataSafe("L1", "بعد التفعيل والنشر", S0b, S1, { prodPages: true });
  ck("L1", "ملف وسائط التاجر لم يتغيّر بايتاً", S1.files["assets/img/pages/merchant-photo.webp"] === S0.files["assets/img/pages/merchant-photo.webp"]);
  ck("L1", "إعدادات المتجر (store.json) لم تتغيّر", S1.files["assets/data/store.json"] === S0.files["assets/data/store.json"]);
  ck("L1", "data.js (المنتجات والفئات) لم يتغيّر", S1.files["assets/js/data.js"] === S0.files["assets/js/data.js"]);
  { const pgC = await mkc(1360, 900), pg = await pgC.newPage(), errs = []; pg.on("pageerror", e => errs.push(e.message.slice(0, 120))); await pg.goto(BASE + "/index.html", { waitUntil: "load" }); await sleep(2500);
    const v = await pg.evaluate(() => ({ cards: document.querySelectorAll("#grid .card, .pb-pc, .card").length, txt: document.body.innerText })); ck("L1", "المتجر المنشور يعرض منتجات التاجر الحقيقية (لا التجريبية) بلا أخطاء JS", /منتج دورة حياة/.test(v.txt) && errs.length === 0, { errs, cards: v.cards });
    await pg.screenshot({ path: OUT + "/L1-home.png" }); await pgC.close(); }

  // ═════════ لقطات: الرئيسية / المنتج / السلة / نموذج الطلب (حاسوب، تابلت، جوال) على القالب المثبَّت ═════════
  if (process.env.TL_SHOTS !== "0") {
    for (const [nm, w, h, mob] of [["desk", 1360, 900, false], ["tab", 820, 1100, true], ["mob", 390, 844, true]]) {
      const c = await mkc(w, h, mob), pg = await c.newPage(), errs = []; pg.on("pageerror", e => errs.push(e.message.slice(0, 120)));
      await pg.goto(BASE + "/index.html", { waitUntil: "load" }); await sleep(2500); await pg.screenshot({ path: `${OUT}/shot-home-${nm}.png`, fullPage: false });
      await pg.goto(BASE + "/p/tl-p1/", { waitUntil: "load" }); await sleep(3000); await pg.screenshot({ path: `${OUT}/shot-product-${nm}.png`, fullPage: false });
      await pg.evaluate(() => { const f = document.getElementById("order-form"); if (f) f.scrollIntoView({ block: "start" }); }); await sleep(900); await pg.screenshot({ path: `${OUT}/shot-checkout-${nm}.png`, fullPage: false });
      await pg.locator("#add-cart").click().catch(() => { }); await sleep(900); await pg.goto(BASE + "/cart.html", { waitUntil: "load" }); await sleep(2500); await pg.screenshot({ path: `${OUT}/shot-cart-${nm}.png`, fullPage: false });
      const ov = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ck("L1", `لقطات ${nm}: السلة بلا تعدٍّ أفقي ولا أخطاء JS`, ov <= 1 && !errs.length, { ov, errs }); await c.close();
    }
  }

  // ═════════ اللغات الثلاث: الرئيسية المنشورة بالقالب بالعربية والفرنسية والإنجليزية (حاسوب/جوال): اتجاه، lang، وبلا نص عربي من القالب (بيانات التاجر مستثناة) ═════════
  if (process.env.TL_SHOTS !== "0") {
    for (const [nm, w, h, mob] of [["desk", 1360, 900, false], ["mob", 390, 844, true]]) for (const L of ["ar", "fr", "en"]) {
      const c = await mkc(w, h, mob), pg = await c.newPage(), errs = []; pg.on("pageerror", e => errs.push(e.message.slice(0, 120)));
      await pg.goto(BASE + "/index.html?lang=" + L, { waitUntil: "load" }); await sleep(3200);
      const v = await pg.evaluate(() => { const t = document.body.innerText.split("\n").filter(x => /[؀-ۿ]/.test(x) && !/منتج دورة حياة|فئة اختبار|متجر دورة الحياة|إعدادات التاجر|LIFECYCLE/.test(x)); return { dir: document.documentElement.dir, lang: document.documentElement.lang, left: t.length, sample: t.slice(0, 4), sx: document.documentElement.scrollWidth - innerWidth }; });
      await pg.screenshot({ path: `${OUT}/shot-home-${L}-${nm}.png` });
      ck("LANG", `الرئيسية ${L}/${nm}: ${L === "ar" ? "RTL" : "LTR"} وlang=${L} ${L === "ar" ? "" : "وبلا نص عربي متبقٍّ من القالب"} وبلا تمرير أفقي وبلا أخطاء JS`, v.lang === L && (L === "ar" ? v.dir !== "ltr" : v.dir === "ltr" && v.left <= 2) && v.sx <= 1 && !errs.length, { v, errs }); await c.close();
    }
  }

  if (process.env.TL_HOLD) { console.log("HOLD " + BASE + " " + STORE); await sleep(+process.env.TL_HOLD * 1000); }
  // ═════════ L2 — تغيّر بيانات المتجر أثناء استعمال القالب (منتج جديد + طلب جديد) ═════════
  const P2 = P1.concat([prod(7, { title: "منتج أُضيف أثناء القالب الأول" })]); writeCatalog(P2, CATS);
  ck("L2", "طلب جديد أثناء استعمال القالب الأول", await placeOrder("tl-p7", "أثناء-القالب-A")); const S2 = snap(); ck("L2", "عدد الطلبات 2 على الأقل", (S2.db.orders || []).length >= 2, (S2.db.orders || []).length);

  // ═════════ L3 — «تعطيل» القالب = استرجاع الصفحة الأصلية (آلية المنصة) ═════════
  const rs = await admin.evaluate(async () => { window.confirm = () => true; try { await PBConvert.restore("home", "home"); } catch (e) { try { await PBConvert.restore("page", "home"); } catch (e2) { return "ERR " + e2.message; } } await new Promise(r => setTimeout(r, 7000)); return "ok"; });
  const h3 = await home(); ck("L3", "الاسترجاع يعيد الرئيسية السابقة للقالب (لا أثر لتعديل القالب)", rs === "ok" && !h3.includes(m1), { rs });
  const S3 = snap(); dataSafe("L3", "بعد تعطيل القالب (استرجاع الأصل)", S2, S3, { prodPages: true });
  { const pgC = await mkc(1360, 900), pg = await pgC.newPage(), errs = []; pg.on("pageerror", e => errs.push(e.message.slice(0, 120))); await pg.goto(BASE + "/index.html", { waitUntil: "load" }); await sleep(2500); const v = await pg.evaluate(() => document.body.innerText); ck("L3", "المتجر بعد التعطيل يعمل ويعرض كل المنتجات بما فيها المضاف حديثاً", /منتج أُضيف أثناء القالب الأول/.test(v) && errs.length === 0, errs); await pgC.close(); }
  ck("L3", "صفحات المنتجات ما زالت تفتح (لم تُحذف)", (await fetch(BASE + "/p/tl-p1/")).status === 200 && (await fetch(BASE + "/p/tl-p7/")).status === 200);

  // ═════════ L4 — تثبيت قالب آخر وتفعيله ═════════
  const i2 = await installHome("s-nexus-fashion"); ck("L4", "تثبيت «s-nexus-fashion»", i2.ok && i2.secs >= 5, i2);
  const m2 = "LIFECYCLE-MARK-B-" + Date.now().toString(36); await setMark(m2); const pub2 = await publishHome(); const h4 = await home(); ck("L4", "نشر القالب الثاني", pub2 === "ok" && h4.includes(m2) && !h4.includes(m1), { len: h4.length });
  const S4 = snap(); dataSafe("L4", "بعد تبديل القالب", S3, S4);
  ck("L4", "طلب جديد بعد تبديل القالب", await placeOrder("tl-p2", "بعد-التبديل"));

  // ═════════ L5 — العودة إلى القالب الأول: استعادة إعداداته المحفوظة ═════════
  const S5a = snap(); const i3 = await installHome("s-nexus"); ck("L5", "إعادة تثبيت «s-nexus»", i3.ok, i3);
  const back = await admin.evaluate(m => JSON.stringify(PBApp.E.page).includes(m), m1);
  ck("L5", "العودة للقالب الأول تستعيد تعديلاتي المحفوظة عليه (إعدادات القالب السابق)", back === true, { restoredEdit: back });
  await publishHome(); const S5 = snap(); dataSafe("L5", "بعد العودة للقالب الأول ونشره", S5a, S5, { allowRows: false });
  const hFinal = await home(); ck("L5", "الرئيسية النهائية بهوية القالب الأول", /pb-sec/.test(hFinal) && !hFinal.includes(m2));

  // ═════════ L6 — مقارنة شاملة قبل/بعد ═════════
  const SF = snap(); const finalDiff = diff(S0, SF), fd = dbDiff(S0, SF);
  const touchedData = finalDiff.ch.filter(f => !OWNED.some(re => re.test(f)) && !OWNED_PROD.test(f) && f !== "assets/js/data.js" && !/^p\/tl-p7\//.test(f));
  ck("L6", "من البداية إلى النهاية: لا ملف بيانات/وسائط/إعدادات تغيّر إلا ما فعلتُه عمداً (منتج جديد)", !touchedData.length, touchedData);
  ck("L6", "الطلبات: كل الطلبات الأولى باقية + 3 طلبات جديدة", !(fd.orders && fd.orders.lost) && (SF.db.orders || []).length === (S0.db.orders || []).length + 3, { before: (S0.db.orders || []).length, after: (SF.db.orders || []).length });
  const lostAny = Object.entries(fd).filter(([, v]) => v.lost); ck("L6", "لا صف ضاع من أي جدول طوال الدورة", !lostAny.length, lostAny);
  ck("L6", "عدد المنتجات في data.js = 7 (الستة + المضاف)", ((fs.readFileSync(path.join(STORE, "assets/js/data.js"), "utf8").match(/"slug":"tl-p\d+"/g)) || []).length === 7);
  fs.writeFileSync(OUT + "/lifecycle-diff.json", JSON.stringify({ filesChanged: finalDiff.ch, filesAdded: finalDiff.add, filesDeleted: finalDiff.del, db: fd, jsErrs }, null, 1));
  ck("L7", "لا أخطاء JS في اللوحة طوال الدورة", jsErrs.length === 0, jsErrs.slice(0, 4));
  // ═════════ L8 — أكثر من 4 قوالب: لا استبدال صامت؛ استعادة؛ إعادة تثبيت؛ تحديث إصدار القالب ═════════
  {
    const HOME_JSON = path.join(STORE, "assets/pages/_conv/home.json"), savedKeys = () => { try { return Object.keys(JSON.parse(fs.readFileSync(HOME_JSON, "utf8")).tplSaved || {}); } catch (e) { return null; } };
    const setAns = async m => admin.evaluate(m => { window.__cf = []; window.confirm = msg => { msg = String(msg); window.__cf.push(msg); if (msg.indexOf("نسخة محفوظة") >= 0) return m.restore; if (msg.indexOf("حدّ القوالب") >= 0) return m.drop; return true; }; }, m);
    const cfs = async () => admin.evaluate(() => window.__cf || []);
    const homeSecs = async () => admin.evaluate(() => JSON.stringify(PBApp.E.page.sections).length);
    const hasMark = async mk => admin.evaluate(m => JSON.stringify(PBApp.E.page.sections).indexOf(m) >= 0, mk);
    const skinNow = async () => admin.evaluate(() => PBApp.E.page.tplSkin);
    await openAdmin(); await setAns({ restore: true, drop: true });
    const SEQ = ["s-nexus-beauty", "s-nexus-tech", "s-nexus-food"], marks = {}; let prev = snap();
    for (const id of SEQ) { const r = await installHome(id); marks[id] = "L8-MARK-" + id + "-" + Date.now().toString(36); await setMark(marks[id]); const pb = await publishHome(); const cur = snap(); ck("L8", `تثبيت ${id} ونشره`, r.ok && pb === "ok" && (await home()).includes(marks[id]), r); dataSafe("L8", `بعد ${id}`, prev, cur); prev = cur; }
    let keys = savedKeys(); ck("L8", "بعد 4 قوالب: المحفوظ بتعديلاتها داخل مصدر الرئيسية ≥ 3 ولا شيء ضاع", keys && keys.length >= 3 && ["s-nexus-fashion", "s-nexus", "s-nexus-beauty", "s-nexus-tech"].filter(k => keys.includes(k)).length >= 3, keys);
    // القالب الخامس يتجاوز الحد: الإلغاء = لا تغيير إطلاقاً
    const before = { keys: savedKeys(), home: await home(), skin: await skinNow() }; await setAns({ restore: true, drop: false });
    const rej = await installHome("s-men"); const c1 = await cfs();
    ck("L8", "تجاوز الحد 4: يُسأل المستخدم ويذكر القالب الذي سيُحذف", c1.some(m => m.indexOf("حدّ القوالب") >= 0), c1.map(m => m.slice(0, 120)));
    ck("L8", "الإلغاء: لا تثبيت ولا تغيير في الصفحة المنشورة ولا في المحفوظ (لا فقدان صامت)", (await skinNow()) === before.skin && (await home()) === before.home && JSON.stringify(savedKeys()) === JSON.stringify(before.keys), { skin: await skinNow(), keys: savedKeys() });
    // الموافقة: يُحذف الأقدم فقط وبعد إذن
    await setAns({ restore: true, drop: true }); const ok5 = await installHome("s-men"); const mk5 = "L8-MARK-men-" + Date.now().toString(36); await setMark(mk5); await publishHome(); keys = savedKeys(); const cd = await cfs();
    ck("L8", "الموافقة على الحذف: تثبيت القالب الخامس ونشره", ok5.ok && (await home()).includes(mk5), ok5);
    ck("L8", "المحفوظ ≤ 4 والأقدم وحده حُذف بإذن صريح", keys && keys.length <= 4 && !keys.includes("s-nexus-fashion") && keys.includes("s-nexus-beauty") && keys.includes("s-nexus-tech") && keys.includes("s-nexus-food"), keys);
    dataSafe("L8", "بعد القالب الخامس", prev, snap()); prev = snap();
    // العودة إلى قالب محفوظ تستعيد تعديلاته
    await setAns({ restore: true, drop: true }); const rb = await installHome("s-nexus-beauty"); const cb = await cfs();
    ck("L8", "العودة إلى beauty: عُرض خيار الاستعادة وعادت تعديلاته المحفوظة", cb.some(m => m.indexOf("نسخة محفوظة") >= 0) && (await hasMark(marks["s-nexus-beauty"])), { rb });
    await publishHome(); ck("L8", "نشر beauty المستعاد يظهر في المتجر", (await home()).includes(marks["s-nexus-beauty"]));
    // إعادة تثبيت قالب مرفوض الاستعادة = نسخة القالب الأصلية مع بقاء نسخة تعديلاتك محفوظة
    await setAns({ restore: false, drop: true }); await installHome("s-nexus-tech"); ck("L8", "إعادة تثبيت tech بالنسخة الأصلية (رفض الاستعادة): تعديلاتك السابقة ليست فيها", !(await hasMark(marks["s-nexus-tech"])));
    await setMark("L8-MARK-tech2"); await publishHome(); keys = savedKeys(); ck("L8", "نسخة tech بتعديلاتك القديمة بقيت محفوظة (لم تُستبدل صامتاً)", !!keys && keys.includes("s-nexus-tech"), keys);
    // تحديث إصدار القالب: ملف القالب في المتجر يتغيّر؛ التثبيت الجديد يأخذ المحتوى الجديد ولا يمسّ نسخك المحفوظة
    const tf = path.join(STORE, "assets/pages/templates/s-nexus-food.json"), orig = fs.readFileSync(tf, "utf8"); const NEWV = "L8-NEW-VERSION-TEXT";
    let upd = orig; const tj = JSON.parse(orig); let done = false; const wk = n => { if (done || !n) return; if (n.type === "heading" && n.set && typeof n.set.text === "string") { n.set.text = NEWV; done = true; return; } Object.values(n).forEach(v => { if (v && typeof v === "object") wk(v); }); }; wk(tj); upd = JSON.stringify(tj); fs.writeFileSync(tf, upd);
    await setAns({ restore: false, drop: true }); await installHome("s-nexus-food"); ck("L8", "تحديث إصدار القالب: التثبيت الجديد يحمل محتوى الإصدار الجديد", await hasMark(NEWV));
    await publishHome(); keys = savedKeys(); ck("L8", "نسخة food القديمة بتعديلاتك بقيت محفوظة بعد التحديث", !!keys && keys.includes("s-nexus-food"), keys);
    fs.writeFileSync(tf, orig);
    const fin = snap(); dataSafe("L8", "نهاية L8 مقارنة بالبداية", prev, fin, { prodPages: false });
    const lost = Object.entries(dbDiff(SF, fin)).filter(([, v]) => v.lost); ck("L8", "لا صف ضاع من أي جدول عبر كل سيناريوهات L8", !lost.length, lost);
    ck("L8", "لا أخطاء JS في اللوحة أثناء L8", jsErrs.length === 0, jsErrs.slice(0, 3));
  }
  await browser.close(); console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`); if (failures.length) console.log("الإخفاقات:\n - " + failures.join("\n - ")); process.exit(fail ? 1 : 0);
})();
