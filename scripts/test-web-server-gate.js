/* TASK 02 — الحجب الخادمي لمسارات التجارة في موقع web: طلبات HTTP مباشرة على الخادم (لا واجهة لوحة، لا متصفح).
   يبني أربع حزم PHP حقيقية (web / physical / digital / ask)، يثبّتها على php -S محلي، ثم:
     web      : كل مسار تجارة = 403 {error:"commerce_disabled"} للزائر وللمدير المسجَّل معاً؛ لا صف يُكتب في orders/customers؛ المسارات غير التجارية تعمل.
     بقية الأنواع: لا مسار يُحجَب، وطلب حقيقي يُنشأ ويظهر للمدير (توافق المواقع التجارية).
   لا شبكة خارجية ولا قاعدة حية. التشغيل:  node scripts/test-web-server-gate.js   (يحتاج php وpython3) */
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const root = path.join(__dirname, ".."), PW = "TestPass12345";
let fails = 0, total = 0; const kids = [];
const ok = (name, cond, extra) => { total++; if (!cond) { fails++; console.log("✗", name, extra === undefined ? "" : JSON.stringify(extra)); } else console.log("✓", name); };

async function boot(kind, port) {
  const outRel = "dist/gate-" + kind, out = path.join(root, outRel), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gate-" + kind + "-"));
  fs.rmSync(out, { recursive: true, force: true });
  const b = spawnSync("python3", ["scripts/make-template.py", "--target", "php", "--out", outRel, "--name", "Mysite", "--wa", "213000000000", "--kind", kind], { cwd: root, encoding: "utf8" });
  const code = (/([0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4})/.exec(b.stdout) || [])[1];
  if (!code) { console.log("تعذّر بناء حزمة", kind, b.stdout.slice(-300), b.stderr.slice(-300)); process.exit(2); }
  fs.cpSync(out, tmp, { recursive: true }); fs.rmSync(out, { recursive: true, force: true });
  const php = spawn("php", ["-S", "127.0.0.1:" + port, "-t", tmp], { stdio: "ignore" });
  kids.push(() => { try { php.kill(); } catch (e) { } fs.rmSync(tmp, { recursive: true, force: true }); });
  await new Promise(r => setTimeout(r, 1200));
  const base = "http://127.0.0.1:" + port;
  const inst = await (await fetch(base + "/install.php", { method: "POST", body: new URLSearchParams({ code, pw: PW, pw2: PW, name: "Mysite", wa: "213000000000" }) })).text();
  if (!/تم التثبيت/.test(inst)) { console.log("فشل التثبيت", kind); process.exit(2); }
  if (kind === "web" && process.env.GATE_NEGATIVE === "1") {            // ضابط سلبي: يزيل المفتاح ليثبت أن الاختبار يكشف غيابه
    const f = path.join(tmp, "api/config.php"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/'commerce'\s*=>\s*false,?/, ""));
  }
  const cfg = fs.readFileSync(path.join(tmp, "api/config.php"), "utf8");
  return { kind, base, dir: tmp, cfg };
}
/* طلب مباشر إلى api/index.php؛ cookie = جلسة المدير إن وُجدت */
async function call(site, route, { method = "GET", body, cookie, query = "" } = {}) {
  const h = { "X-Requested-With": "XMLHttpRequest" }; if (cookie) h.Cookie = cookie; if (body !== undefined) h["Content-Type"] = "application/json";
  const r = await fetch(site.base + "/api/index.php?r=" + route + query, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { }
  return { status: r.status, j, text: t, setCookie: r.headers.get("set-cookie") };
}
async function adminCookie(site) {
  const r = await call(site, "login", { method: "POST", body: { password: PW } });
  if (r.status !== 200 || !r.setCookie) { console.log("فشل دخول المدير", site.kind, r.status, r.text.slice(0, 120)); process.exit(2); }
  return r.setCookie.split(";")[0];
}
function dbCount(site, table) {
  const r = spawnSync("python3", ["-c", "import sqlite3,sys;c=sqlite3.connect(sys.argv[1]);print(c.execute('select count(*) from '+sys.argv[2]).fetchone()[0])", path.join(site.dir, "api/_data/store.db"), table], { encoding: "utf8" });
  return r.status === 0 ? parseInt(r.stdout.trim(), 10) : null;
}

/* مصفوفة مسارات التجارة (الطريقة والجسم كما يستعملها العميل الحقيقي) */
const ORDER = { order: { name: "Test Client", phone: "0550123456", items: [{ slug: "demo", qty: 1, name: "x", price: 100 }], total: 100 } };
const COMMERCE = [
  ["order", "POST", ORDER], ["form_token", "GET"], ["track", "POST", { tracking: "ABC1234" }], ["promo_check", "POST", { code: "X" }],
  ["customer_register", "POST", { phone: "0550123456", name: "T", pass: "x12345678" }], ["customer_login", "POST", { phone: "0550123456", pass: "x" }],
  ["customer_me", "GET"], ["customer_update", "POST", {}], ["customer_logout", "POST", {}], ["customer_link_order", "POST", {}],
  ["customer_claim_gift", "POST", {}], ["customer_my_gifts", "GET"], ["promo_create", "POST", {}],
  ["webhook", "GET"], ["webhook", "POST", {}], ["ship_webhook", "POST", {}],
  ["orders", "GET"], ["pack_orders", "GET"], ["pack_mark", "POST", {}], ["order_update", "POST", {}], ["order_delete", "POST", {}],
  ["courier", "POST", { url: "https://example.com", method: "GET" }],
  ["ship_carriers", "GET"], ["ship_connect", "POST", {}], ["ship_disconnect", "POST", {}], ["ship_send", "POST", {}], ["ship_track", "POST", {}],
  ["ship_cancel", "POST", {}], ["ship_label", "POST", {}], ["ship_ping", "POST", {}], ["ship_unknown", "GET"], ["ship_calibrate", "POST", {}], ["ship_fixes", "GET"],
  ["ship_zzz_future", "GET"]                                                      // أي ship_* مستقبلي يُحجَب بالبادئة
];
const blocked = r => r.status === 403 && r.j && r.j.error === "commerce_disabled";

(async () => {
  process.on("exit", () => kids.forEach(k => k()));
  const rnd = 8300 + Math.floor(Math.random() * 300);
  const sites = {};
  for (const [i, k] of ["web", "physical", "digital", "ask"].entries()) sites[k] = await boot(k, rnd + i * 7);

  /* ---------- مصدر الحقيقة: config.php ---------- */
  ok("web: config.php يحمل commerce=false", /'commerce'\s*=>\s*false/.test(sites.web.cfg), sites.web.cfg.slice(0, 160));
  for (const k of ["physical", "digital", "ask"]) ok(k + ": config.php بلا مفتاح commerce (السلوك القديم)", !/commerce/.test(sites[k].cfg));

  /* ---------- web: حجب كامل، للزائر وللمدير ---------- */
  const W = sites.web, wc = await adminCookie(W);
  const ordersBefore = dbCount(W, "orders"), custBefore = dbCount(W, "customers");
  const leaks = [];
  for (const [route, method, body] of COMMERCE) {
    const anon = await call(W, route, { method, body }), adm = await call(W, route, { method, body, cookie: wc });
    if (!blocked(anon)) leaks.push(["anon", route, method, anon.status, anon.text.slice(0, 60)]);
    if (!blocked(adm)) leaks.push(["admin", route, method, adm.status, adm.text.slice(0, 60)]);
  }
  ok("web: كل مسارات التجارة (" + COMMERCE.length + ") محجوبة 403 commerce_disabled للزائر وللمدير المسجَّل", leaks.length === 0, leaks.slice(0, 6));
  ok("web: لا صف كُتب في orders ولا customers بعد محاولات الإنشاء المباشرة", dbCount(W, "orders") === ordersBefore && dbCount(W, "customers") === custBefore, { o: [ordersBefore, dbCount(W, "orders")], c: [custBefore, dbCount(W, "customers")] });
  /* طلب مباشر بترويسة ثانية/طريقة مختلفة لا يتجاوز الحجب */
  const alt = await fetch(W.base + "/api/index.php?r=order&x=1", { method: "POST", headers: { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/json" }, body: JSON.stringify(ORDER) });
  ok("web: لا تجاوز بمعاملات إضافية في الرابط", alt.status === 403);
  const alt2 = await fetch(W.base + "/api/index.php?R=order", { method: "POST", headers: { "X-Requested-With": "XMLHttpRequest" }, body: "{}" });
  ok("web: اسم المعامل بحالة أحرف مختلفة لا يصل لمسار تجارة (يُرفض أو لا مسار)", alt2.status !== 200);
  /* مسارات غير تجارية تعمل (لا نحجب أكثر من اللازم) */
  const me = await call(W, "me", { cookie: wc }), an = await call(W, "analytics", { cookie: wc }), kv = await call(W, "kv", { cookie: wc, query: "&k=pages" });
  const hit = await call(W, "hit", { method: "POST", body: { page: "/", vid: "t1", new: 1 } });
  ok("web: المسارات غير التجارية تعمل (me/analytics/kv/hit)", me.status === 200 && an.status === 200 && kv.status === 200 && hit.status === 200, { me: me.status, an: an.status, kv: kv.status, hit: hit.status });
  /* ملفات PHP أخرى في الحزمة لا تُسرّب بيانات تجارة */
  const direct = await fetch(W.base + "/api/shipping/integration.php"); const dt = await direct.text();
  ok("web: ملف shipping/integration.php مباشرةً لا يُظهر بيانات", !/"orders"|"phone"/.test(dt) && dt.length < 400, { status: direct.status, len: dt.length });
  ok("web: ملفات البيانات محمية (config.php وstore.db)", (await fetch(W.base + "/api/config.php")).status !== 200 || !(await (await fetch(W.base + "/api/config.php")).text()).includes("admin_hash"));

  /* ---------- بقية الأنواع: لا حجب، وتدفق طلب حقيقي يعمل ---------- */
  for (const k of ["physical", "digital", "ask"]) {
    const S = sites[k], c = await adminCookie(S), bl = [];
    for (const [route, method, body] of COMMERCE) { const r = await call(S, route, { method, body, cookie: c }); if (blocked(r)) bl.push(route); }
    ok(k + ": لا مسار تجارة محجوب (السلوك القديم)", bl.length === 0, bl);
    const before = dbCount(S, "orders"), anon = await call(S, "orders");
    ok(k + ": مسار الطلبات للزائر يبقى 401 (حماية المدير القديمة لم تتغيّر)", anon.status === 401, anon.status);
    const o = await call(S, "order", { method: "POST", body: ORDER });
    ok(k + ": إنشاء طلب مباشر ينجح", o.status === 200 && o.j && (o.j.ok || o.j.id || o.j.num), { s: o.status, t: o.text.slice(0, 120) });
    const ol = await call(S, "orders", { cookie: c });
    ok(k + ": الطلب يظهر للمدير (القراءة تعمل)", ol.status === 200 && JSON.stringify(ol.j).includes("Test Client") && dbCount(S, "orders") === before + 1, { s: ol.status, n: dbCount(S, "orders"), before });
  }

  console.log("\n" + (total - fails) + "/" + total + " نجح" + (fails ? " — " + fails + " فشل" : ""));
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log("CRASH", e && e.stack || e); process.exit(3); });
