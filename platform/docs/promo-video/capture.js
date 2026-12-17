/* اختبار صفحة «متابعة الحالة» (ruqya-followup) في Chromium الحقيقي مقابل دوال SQL الحقيقية على PostgreSQL محلي مؤقت.
   لا اتصال بأي خدمة حيّة: خادم Node صغير يحاكي واجهة Supabase (Auth + PostgREST) ويمرّر الاستدعاءات إلى القاعدة المحلية بدور
   authenticated/anon مع مطالبات JWT، فتعمل سياسات RLS ودوال الأمان كما ستعمل. التشغيل (من جذر المستودع، كمستخدم root):
     mkdir -p /tmp/pgdrv && (cd /tmp/pgdrv && npm init -y >/dev/null && npm i pg@8.13.1)
     NODE_PATH=/opt/node-tools/node_modules:/tmp/pgdrv/node_modules node scripts/test-ruqya-followup.js                           */
const fs = require("fs"), path = require("path"), http = require("http"), cp = require("child_process"), crypto = require("crypto");
const { chromium } = require("playwright");
let pg; try { pg = require("pg"); } catch (e) { console.error("يلزم وحدة pg (انظر رأس الملف)."); process.exit(2); }

const ROOT = path.resolve(__dirname, "../../.."), BIN = "/usr/lib/postgresql/16/bin", DB_PORT = 54331, WEB_PORT = 8766;
const SHOTS = process.env.SHOTS || "";           // مجلد اللقطات (اختياري)
const T0 = Date.now(); let PASS = 0, FAIL = 0;
function ok(c, n, info){ if(c){ PASS++; console.log("  ✓ " + n); } else { FAIL++; console.log("  ✗ " + n + (info !== undefined ? "   ← " + info : "")); } }
const sh = (c, o) => cp.execSync(c, Object.assign({ stdio: "pipe", cwd: ROOT }, o || {})).toString();

const DIR = fs.mkdtempSync("/tmp/fu-it-"); sh("chown postgres " + DIR);
function dbStop(){ try{ sh(`su postgres -c "${BIN}/pg_ctl -D ${DIR}/data stop -m immediate"`); }catch(e){} try{ fs.rmSync(DIR, { recursive: true, force: true }); }catch(e){} }
process.on("exit", dbStop);

/* ---------- المستخدمون التجريبيون ---------- */
const USERS = {
  "sheikh@test.local": { pw: "password3", sub: crypto.randomUUID() }   // الشيخ فقط: المرضى بلا حسابات (رابط خاص)
};
const tokOf = (e) => "tok." + Buffer.from(JSON.stringify({ sub: USERS[e].sub, email: e })).toString("base64url");
const ANON = "anon-key";
function who(req){ const a = String(req.headers.authorization || "").replace(/^Bearer\s+/, ""); if(!a || a === ANON) return { role: "anon", claims: { role: "anon" } };
  try{ const j = JSON.parse(Buffer.from(a.replace(/^tok\./, ""), "base64url").toString()); return { role: "authenticated", claims: { sub: j.sub, email: j.email, role: "authenticated" } }; }catch(e){ return { role: "anon", claims: { role: "anon" } }; } }

let pool;
async function asRole(w, fn){ const c = await pool.connect(); try{ await c.query("begin"); await c.query("set local role " + w.role); await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(w.claims)]); const r = await fn(c); await c.query("commit"); return r; }catch(e){ try{ await c.query("rollback"); }catch(e2){} throw e; }finally{ c.release(); } }
const body = (req) => new Promise((r) => { let b = ""; req.on("data", (d) => b += d); req.on("end", () => { try{ r(b ? JSON.parse(b) : {}); }catch(e){ r({}); } }); });
const TBL = { ruqya_fu_stages: ["title", "grp", "body", "videos", "active", "pos"], ruqya_fu_extras: ["title", "body", "active", "pos"], ruqya_fu_guides: ["title", "body", "active", "pos"], ruqya_fu_texts: ["key", "value"], ruqya_fu_products: ["title", "descr", "price", "img", "active"], ruqya_fu_orders: ["status"] };
const KEYCOL = { ruqya_fu_products: "slug", ruqya_fu_orders: "id" }, ORDER = { ruqya_fu_texts: "key", ruqya_fu_orders: "id desc" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), p = u.pathname, send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
  try{
    if(p === "/assets/js/config.js"){ res.writeHead(200, { "Content-Type": "application/javascript" }); return res.end(`var CONFIG={SUPABASE_URL:"http://127.0.0.1:${WEB_PORT}",SUPABASE_ANON_KEY:"${ANON}"};`); }
    if(p === "/auth/v1/settings") return send(200, { external: { google: true, apple: false } });
    if(p === "/auth/v1/token"){ const b = await body(req); if(u.searchParams.get("grant_type") === "refresh_token") return send(400, { error: "no" });
      const us = USERS[String(b.email || "").toLowerCase()]; if(!us || us.pw !== b.password) return send(400, { error: "invalid_grant", msg: "Invalid login credentials" });
      return send(200, { access_token: tokOf(b.email), refresh_token: "r", expires_in: 3600 }); }
    if(p === "/auth/v1/signup"){ const b = await body(req); if(USERS[b.email]) return send(200, { user: { identities: [] } }); USERS[b.email] = { pw: b.password, sub: crypto.randomUUID() }; return send(200, { user: { identities: [{}] } }); }
    if(p === "/auth/v1/recover") return send(200, {});
    if(p === "/auth/v1/user" && req.method === "PUT"){ const b = await body(req), w = who(req); const e = Object.keys(USERS).filter((k) => USERS[k].sub === w.claims.sub)[0]; if(!e) return send(401, { msg: "no" }); USERS[e].pw = b.password; return send(200, {}); }
    if(p.startsWith("/rest/v1/") && String(req.headers.authorization || "").replace(/^Bearer\s+/, "") === ANON && req.headers.authorization){ return send(401, { code: "PGRST301", message: "Expected 3 parts in JWT; got 1" }); }   /* كالخادم الحقيقي: مفتاح sb_publishable ليس JWT فلا يجوز وضعه في Authorization */
    if(p.startsWith("/rest/v1/rpc/")){
      const fn = p.slice(13); if(!/^[a-z_]+$/.test(fn)) return send(404, {}); const b = await body(req), ks = Object.keys(b); if(ks.some((k) => !/^p_[a-z_]+$/.test(k))) return send(400, { message: "bad_args" });
      const vals = ks.map((k) => b[k] === null ? null : typeof b[k] === "object" ? JSON.stringify(b[k]) : String(b[k]));
      const q = `select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
      try{ const r = await asRole(who(req), (c) => c.query(q, vals)); return send(200, r.rows[0].r); }catch(e){ return send(/permission denied/.test(e.message) ? 403 : 400, { message: e.message }); }
    }
    if(p.startsWith("/rest/v1/")){
      const t = p.slice(9), cols = TBL[t]; if(!cols) return send(404, {}); const w = who(req);
      try{
        if(req.method === "GET"){ const r = await asRole(w, (c) => c.query(`select * from public.${t} order by ${ORDER[t] || "pos"}`)); return send(200, r.rows); }
        if(req.method === "PATCH"){ const b = await body(req), kc = KEYCOL[t] || "key", m = /^eq\.(.+)$/.exec(u.searchParams.get(kc) || ""); if(!m) return send(400, { message: "no key" });
          const sets = [], vals = []; for(const k of Object.keys(b)){ if(!cols.includes(k)) return send(400, { message: "bad column " + k }); vals.push(k === "videos" ? JSON.stringify(b[k]) : b[k]); sets.push(`${k} = $${vals.length}${k === "videos" ? "::jsonb" : ""}`); }
          vals.push(decodeURIComponent(m[1])); const r = await asRole(w, (c) => c.query(`update public.${t} set ${sets.join(", ")} where ${kc} = $${vals.length} returning *`, vals)); return send(200, r.rows); }
        if(req.method === "POST" && t === "ruqya_fu_texts"){ const b = await body(req); for(const x of b){ await asRole(w, (c) => c.query("insert into public.ruqya_fu_texts (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value", [x.key, x.value])); } return send(201, {}); }
        if(req.method === "DELETE" && t === "ruqya_fu_texts"){ const m = /^in\.\((.*)\)$/.exec(u.searchParams.get("key") || ""); const keys = m ? m[1].split(",").map(decodeURIComponent) : []; await asRole(w, (c) => c.query("delete from public.ruqya_fu_texts where key = any($1)", [keys])); return send(204, {}); }
      }catch(e){ return send(/permission denied/.test(e.message) ? 403 : 400, { message: e.message }); }
      return send(405, {});
    }
    let f = path.join(ROOT, decodeURIComponent(p)); if(!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); } if(fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    if(!fs.existsSync(f)){ res.writeHead(404); return res.end("nf"); } res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  }catch(e){ send(500, { message: String(e) }); }
});

const URL_ = `http://127.0.0.1:${WEB_PORT}/ruqya-followup/`;
async function login(page, email, pw, up){ await page.goto(URL_); await page.waitForSelector("#login:not(.hide)"); if(up) await page.click("#tup"); await page.fill("#em", email); await page.fill("#pw", pw); await page.click("#bgo"); }
const txt = async (page, sel) => (await page.locator(sel).first().innerText().catch(() => "")).replace(/\s+/g, " ").trim();

(async () => {
  console.log("PostgreSQL محلي مؤقت…");
  sh(`su postgres -c "${BIN}/initdb -D ${DIR}/data -A trust >/dev/null && ${BIN}/pg_ctl -D ${DIR}/data -o '-p ${DB_PORT} -k ${DIR} -c listen_addresses=' -l ${DIR}/log -w start >/dev/null"`);
  const psql = (f) => sh(`su postgres -c "${BIN}/psql -h ${DIR} -p ${DB_PORT} -d postgres -q -v ON_ERROR_STOP=1 -f ${f}"`);
  psql(path.join(ROOT, "platform/supabase/tests/ruqya-followup-stubs.sql")); psql(path.join(ROOT, "platform/supabase/ruqya-followup.sql"));
  pool = new pg.Pool({ host: DIR, port: DB_PORT, user: "postgres", database: "postgres", max: 4 });
  const SHEIKH = { role: "authenticated", claims: { sub: USERS["sheikh@test.local"].sub, email: "sheikh@test.local", role: "authenticated" } };
  const syn = await asRole(SHEIKH, (c) => c.query("select public.ruqya_fu_sync() as r")); const SYNC1 = syn.rows[0].r;
  const CASES = {}; (await pool.query("select token, name, pack, active, order_id from public.ruqya_fu_cases")).rows.forEach((r) => { CASES[r.order_id] = r; });
  const TOK_A = CASES["o-a"].token, TOK_B = CASES["o-b"].token, TOK_D = CASES["o-d"].token;
  await new Promise((r) => server.listen(WEB_PORT, "127.0.0.1", r));

  const br = await chromium.launch(), errs = [];
  const SITE = { pack13: 9000, pack4: 3000, "tachouih-pack": 3000, "pack-djin-el-achiq": 3000, "massage-oil": 500, "tachouih-el-jamal": 900, "creme-tachouih": 1000, "anti-chute": 1000, henna: 1000, ithmed: 1000, eczema: 900, hemorroides: 1000, tarkiz: 1500, "misk-noir": 1600 };   // أسعار كتالوج الموقع (assets/js/data.js) في الاختبار؛ ماء الورد غير موجود فلا يُزامَن
  const mk = async (vp, extra) => { const c = await br.newContext(Object.assign({ viewport: vp || { width: 1100, height: 900 }, timezoneId: "Africa/Algiers", locale: "ar-DZ" }, extra || {})); await c.route(/\/assets\/js\/data\.js/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: "var CATEGORIES={};var PRODUCTS=" + JSON.stringify(Object.keys(SITE).map((k) => ({ slug: k, price: SITE[k] }))) + ";" })); return c; };
  const watch = (page, tag) => { page.on("pageerror", (e) => errs.push(tag + ": " + e.message)); page.on("console", (m) => { if(m.type() === "error" && !/Failed to load resource|status of 4/.test(m.text())) errs.push(tag + ": " + m.text()); }); };


  const OUT = SHOTS; fs.mkdirSync(OUT, { recursive: true });
  await pool.query("update public.ruqya_fu_cases set name = 'أم عبد الله'");
  const VP = { width: 390, height: 844 };
  const ctx = await br.newContext({ viewport: VP, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: "Africa/Algiers", locale: "ar-DZ" });
  await ctx.route(/\/assets\/js\/data\.js/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: "var CATEGORIES={};var PRODUCTS=[];" }));
  const p = await ctx.newPage(); watch(p, "V");
  const META = {}; const rect = async (sel, key) => { META[key] = await p.evaluate((q) => { const e = document.querySelector(q); if(!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, pageY: r.top + scrollY }; }, sel); };
  const shot = async (name, opt) => { await p.waitForTimeout(350); await p.screenshot(Object.assign({ path: OUT + "/" + name + ".png" }, opt || {})); };
  const hide = async () => { await p.addStyleTag({ content: "#inst,.cartbar{display:none!important}" }).catch(()=>{}); };
  await p.goto(URL_ + "?c=" + TOK_A); await p.waitForSelector(".st"); await p.waitForTimeout(600);
  await p.evaluate(() => { try{ localStorage.clear(); }catch(e){} });
  // 1) الأعلى: الأذكار + الوصف + طريقة الاستعمال
  await shot("s01-top");
  await p.evaluate(() => scrollTo(0, document.getElementById("howto").getBoundingClientRect().top + scrollY - 40)); await shot("s02-howto");
  // 2) المراحل (صفحة كاملة)
  await p.evaluate(() => scrollTo(0, document.querySelector("[data-sec=day]").getBoundingClientRect().top + scrollY - 20)); await shot("s03-day");
  await rect("[data-sec=day]", "day"); await rect('.st[data-k="fajr"]', "fajr"); await rect('.st[data-k="azkar_am"]', "azkar"); await rect('.st[data-k="honey_am"]', "honey"); await rect("#howto", "howto"); await rect("#az", "az");
  await p.screenshot({ path: OUT + "/full-before.png", fullPage: true });
  // 3) مرحلة الفجر: فتح الأزرار
  await p.evaluate(() => scrollTo(0, document.querySelector('.st[data-k="fajr"]').getBoundingClientRect().top + scrollY - 120));
  await shot("s04-fajr-before");
  await rect('.st[data-k="fajr"] [data-act="open"][data-s="done"]', "tapDone");
  await p.click('.st[data-k="fajr"] [data-act="open"][data-s="done"]'); await p.waitForSelector("#edt"); await shot("s05-fajr-open");
  await rect('[data-act="save"]', "tapSave");
  await p.click('[data-act="save"]'); await p.waitForSelector('.st[data-k="fajr"].done'); await p.waitForTimeout(500);
  await p.evaluate(() => scrollTo(0, document.querySelector('.st[data-k="fajr"]').getBoundingClientRect().top + scrollY - 120)); await shot("s06-fajr-done");
  // 4) التالية تُفتح + تأجيل
  await p.evaluate(() => scrollTo(0, document.querySelector('.st[data-k="azkar_am"]').getBoundingClientRect().top + scrollY - 120)); await shot("s07-next-open");
  // 5) التعليق
  await p.click('.st[data-k="fajr"] [data-act="cm"]'); await p.fill('textarea[data-cm="fajr"]', "السلام عليكم، شعرت بثقل في الكتف أثناء الرقية"); 
  await p.evaluate(() => scrollTo(0, document.querySelector('.st[data-k="fajr"]').getBoundingClientRect().top + scrollY - 120)); await shot("s08-comment");
  await rect('.st[data-k="fajr"] [data-act="cm"]', "tapCm"); await rect('[data-act="cmsend"][data-k="fajr"]', "tapSend");
  await p.click('[data-act="cmsend"][data-k="fajr"]'); await p.waitForTimeout(500); await shot("s09-comment-sent");
  // 6) إكمال المراحل وبطاقة الدرجة
  for(const k of ["azkar_am", "honey_am", "herb", "duha", "azkar_pm", "honey_pm", "wash", "oil", "baqara"]){ const o = p.locator(`.st[data-k="${k}"] [data-act="open"][data-s="done"]`); if(await o.count()){ await o.click(); await p.click('[data-act="save"]').catch(()=>{}); await p.waitForTimeout(250); } }
  await p.waitForTimeout(500);
  await p.evaluate(() => scrollTo(0, document.querySelector("[data-sec=day]").getBoundingClientRect().top + scrollY - 20)); await shot("s10-progress");
  await p.screenshot({ path: OUT + "/full-after.png", fullPage: true });
  // 7) إرسال اليوم
  await p.evaluate(() => scrollTo(0, document.querySelector('[data-act="submit"]').getBoundingClientRect().top + scrollY - 400)); await shot("s11-submit");
  // 8) المتجر
  await p.evaluate(() => scrollTo(0, document.querySelector("#shopo").getBoundingClientRect().top + scrollY - 60)); await shot("s12-shop-offer");
  await rect('[data-sh="add"][data-k="pack4"]', "tapAdd");
  await p.click('[data-sh="add"][data-k="pack4"]'); await p.click('[data-sh="add"][data-k="massage-oil"]'); await p.waitForTimeout(400);
  await p.evaluate(() => scrollTo(0, document.querySelector("#shopo").getBoundingClientRect().top + scrollY - 120)); await shot("s13-shop-cart");
  await rect("#cbo", "tapCart");
  await p.click("#cbo"); await p.waitForSelector("#cko:not(.hide) #ck-w"); await shot("s14-checkout");
  await p.fill("#ck-n", "أم عبد الله"); await p.fill("#ck-p", "0550123456"); await p.selectOption("#ck-w", "35"); await p.waitForTimeout(300);
  const comm = await p.locator("#ck-c option").nth(2).getAttribute("value"); await p.selectOption("#ck-c", comm); await p.waitForTimeout(400); await shot("s15-checkout-filled");
  await p.evaluate(() => { const s = document.getElementById("ck-sum"); if(s) s.scrollIntoView({ block: "center" }); }); await shot("s16-checkout-sum");
  // 9) الشيخ
  const ps = await (await br.newContext({ viewport: VP, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: "Africa/Algiers", locale: "ar-DZ" })).newPage();
  await ps.route(/\/assets\/js\/data\.js/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: "var CATEGORIES={};var PRODUCTS=[];" }));
  await login(ps, "sheikh@test.local", "password3"); await ps.waitForSelector('[data-act="a-open"]'); await ps.waitForTimeout(500);
  await ps.screenshot({ path: OUT + "/s17-sheikh-list.png" });
  await ps.click('[data-act="a-open"]'); await ps.waitForSelector('textarea[id="rp-fajr"]'); await ps.waitForTimeout(600);
  await ps.evaluate(() => scrollTo(0, 0)); await ps.screenshot({ path: OUT + "/s18-sheikh-day.png" });
  await ps.evaluate(() => scrollTo(0, document.querySelector('.st:has(#rp-fajr)').getBoundingClientRect().top + scrollY - 140)); await ps.waitForTimeout(300); await ps.screenshot({ path: OUT + "/s19-sheikh-comment.png" });
  await ps.fill("#rp-fajr", "بارك الله فيك، واصلي وأخبريني إن زاد الثقل"); await ps.screenshot({ path: OUT + "/s20-sheikh-reply.png" });
  const pa = await (await br.newContext({ viewport: VP, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36", timezoneId: "Africa/Algiers", locale: "ar-DZ" })).newPage();
  await pa.route(/\/assets\/js\/data\.js/, (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: "var CATEGORIES={};var PRODUCTS=[];" }));
  await pa.goto(URL_ + "?c=" + TOK_A); await pa.waitForSelector(".st"); await pa.evaluate(() => { window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt(){}, userChoice: Promise.resolve({}) })); }); await pa.waitForTimeout(900);
  await pa.screenshot({ path: OUT + "/s21-install.png" });
  fs.writeFileSync(OUT + "/meta.json", JSON.stringify(META, null, 1));
  console.log("DONE shots", fs.readdirSync(OUT).length, "errs", JSON.stringify(errs.slice(0, 3)));
  await br.close(); server.close(); process.exit(0);
})();
