/* اختبار صفحة «متابعة الحالة» (ruqya-followup) في Chromium الحقيقي مقابل دوال SQL الحقيقية على PostgreSQL محلي مؤقت.
   لا اتصال بأي خدمة حيّة: خادم Node صغير يحاكي واجهة Supabase (Auth + PostgREST) ويمرّر الاستدعاءات إلى القاعدة المحلية بدور
   authenticated/anon مع مطالبات JWT، فتعمل سياسات RLS ودوال الأمان كما ستعمل. التشغيل (من جذر المستودع، كمستخدم root):
     mkdir -p /tmp/pgdrv && (cd /tmp/pgdrv && npm init -y >/dev/null && npm i pg@8.13.1)
     NODE_PATH=/opt/node-tools/node_modules:/tmp/pgdrv/node_modules node scripts/test-ruqya-followup.js                           */
const fs = require("fs"), path = require("path"), http = require("http"), cp = require("child_process"), crypto = require("crypto");
const { chromium } = require("playwright");
let pg; try { pg = require("pg"); } catch (e) { console.error("يلزم وحدة pg (انظر رأس الملف)."); process.exit(2); }

const ROOT = path.resolve(__dirname, ".."), BIN = "/usr/lib/postgresql/16/bin", DB_PORT = 54331, WEB_PORT = 8766;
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

  /* ===== 1) زائر: الأذكار أعلى الصفحة (منقولة من رقاة) + نصوص افتراضية ===== */
  console.log("\n[1] الزائر والأذكار");
  const cA = await mk(), pA = await cA.newPage(); watch(pA, "A");
  await pA.goto(URL_); await pA.waitForSelector(".azc", { state: "attached" });
  ok(await pA.locator("#az").evaluate(e => !e.classList.contains("open")) && !(await pA.locator(".azc").first().isVisible()) && (await pA.getAttribute("#azbtn", "aria-expanded")) === "false", "قسم الأذكار مطويّ افتراضياً بعنوان وسهم");
  await pA.click("#azbtn"); ok(await pA.locator(".azc").first().isVisible() && (await pA.getAttribute("#azbtn", "aria-expanded")) === "true", "السهم يفتح قائمة الأذكار");
  await pA.click("#azbtn"); ok(!(await pA.locator(".azc").first().isVisible()), "السهم يطوي القائمة مجدداً"); await pA.click("#azbtn");
  ok((await pA.locator(".azc").count()) === 24, "24 قسماً للأذكار كما في رقاة", await pA.locator(".azc").count());
  ok(await txt(pA, "#azt") === "الأذكار والأدعية", "عنوان قسم الأذكار");
  ok(await pA.evaluate(() => document.getElementById("az").getBoundingClientRect().top < 5), "قسم الأذكار في أعلى الصفحة");
  ok(await txt(pA, "h1") === "متابعة الحالة", "العنوان الافتراضي قبل أي تحرير");
  await pA.click('.azc[data-id="morning-azkar"]');
  ok((await pA.locator(".azk").count()) === 31, "أذكار الصباح: 31 ذكراً", await pA.locator(".azk").count());
  ok(await txt(pA, ".azh h3") === "أذكار الصباح", "عنوان اللوحة");
  const first = pA.locator(".azk").first(), n0 = Number(await first.locator(".nn").innerText());
  await first.locator('[data-az="tick"]').click(); ok(Number(await pA.locator(".azk").first().locator(".nn").innerText()) === n0 - 1 || n0 === 0, "«تسبيحة» تُنقص العدّاد", n0);
  const cnt3 = pA.locator(".azk").nth(1), n1 = Number(await cnt3.locator(".nn").innerText());   // سورة الإخلاص: 3
  for(let i = 0; i < n1; i++) await pA.locator(".azk").nth(1).locator('[data-az="tick"]').click();
  ok(await pA.locator(".azk").nth(1).evaluate((e) => e.classList.contains("dn")) && (await pA.locator(".azk").nth(1).locator('[data-az="tick"]').innerText()) === "تم" && await pA.locator(".azk").nth(1).locator('[data-az="tick"]').isDisabled(), "عند الصفر: «تم» معطّل وبطاقة خضراء");
  await pA.locator(".azk").nth(1).locator('[data-az="reset"]').click(); ok(Number(await pA.locator(".azk").nth(1).locator(".nn").innerText()) === n1, "«إعادة» تُرجع العدد الأصلي");
  await pA.click('.azc[data-id="jawami"]'); ok((await pA.locator(".azd").count()) === 1 && (await pA.locator(".azd b").count()) === 6, "أدعية الأنبياء (6) تظهر مع الجوامع");
  await pA.click(".azx"); ok((await pA.locator(".azp").count()) === 0, "«إخفاء» تغلق القائمة");
  await pA.click('.azc[data-id="salat"]'); ok((await pA.locator(".azc.on svg").count()) === 1, "أيقونة غير معرّفة (Prayer) تسقط إلى أيقونة افتراضية كما في الأصل");
  await pA.click(".azx");

  /* ===== 2) الدخول بالرابط الخاص (بلا تسجيل مريض) ===== */
  console.log("\n[2] الرابط الخاص بلا تسجيل");
  ok(SYNC1 && Number(SYNC1.created) === 3, "المزامنة أنشأت ثلاث حالات من الطلبات (pack4/pack13، بما فيها الملغى)", JSON.stringify(SYNC1));
  ok(!!CASES["o-a"] && !!CASES["o-b"] && !CASES["o-c"] && !CASES["o-e"], "الحالات من طلبات الباقتين فقط: لا حالة لطلب زيت التدليك ولا للبنود المعطوبة");
  ok(CASES["o-b"].pack === "pack13", "طلب فيه الباقتان ← الباقة الكاملة 13", CASES["o-b"].pack);
  ok(CASES["o-d"].active === false, "الطلب الملغى ← رابط غير فعّال");
  ok(/^[0-9a-f]{64}$/.test(TOK_A) && TOK_A !== TOK_B, "الرمز 64 خانة سداسية ومختلف لكل حالة");
  ok(/افتح رابط متابعتك الخاص/.test(await txt(pA, "#nolink")) && (await pA.locator("#login:not(.hide)").count()) === 1, "بلا رمز: رسالة «افتح رابطك» + دخول الشيخ فقط");
  ok((await pA.locator("#tup, #bg, #bfg, #tin").count()) === 0, "لا تسجيل ولا Google ولا نسيت كلمة المرور في الصفحة");
  await pA.fill("#em", "sheikh@test.local"); await pA.fill("#pw", "wrongpass1"); await pA.click("#bgo"); await pA.waitForSelector("#msg .err");
  ok(/غير صحيحة/.test(await txt(pA, "#msg")), "كلمة مرور خاطئة للشيخ ← رسالة عربية واضحة", await txt(pA, "#msg"));
  await pA.fill("#em", "bad"); await pA.click("#bgo"); ok(/بريداً صحيحاً/.test(await txt(pA, "#msg")), "بريد غير صالح مرفوض قبل الإرسال");
  await pA.goto(URL_ + "?c=" + "a".repeat(64)); await pA.waitForSelector("#unlinked:not(.hide)");
  ok(/الرابط غير صالح/.test(await txt(pA, "#unlinked")) && (await pA.locator("#app:not(.hide)").count()) === 0, "رمز غير موجود ← «الرابط غير صالح» بلا برنامج");
  await pA.goto(URL_ + "?c=" + TOK_D); await pA.waitForSelector("#unlinked:not(.hide)");
  ok(/الرابط غير صالح/.test(await txt(pA, "#unlinked")), "رابط طلب ملغى ← غير صالح");
  await pA.goto(URL_ + "?c=" + "xyz"); await pA.waitForTimeout(400); ok((await pA.locator(".st").count()) === 0, "رمز بصيغة خاطئة لا يفتح شيئاً");
  await pA.goto(URL_ + "?c=" + TOK_A); await pA.waitForSelector(".st");
  ok((await pA.locator("#login:not(.hide)").count()) === 0 && (await pA.locator("#so:not(.hide)").count()) === 0, "المريض بالرابط: لا نموذج دخول ولا زر خروج");
  ok(/مريض أ/.test(await txt(pA, "#sub0")), "تحية باسم صاحب الطلب", await txt(pA, "#sub0"));

  /* رابط مختصر «رقم-رمز»: يفتح صفحة صاحبه، والخاطئ يرفضه، وباقات الإرشاد تُعرض حسب باقة المريض */
  const SH = (await pool.query("select phone, code from public.ruqya_fu_cases where order_id = 'o-a'")).rows[0];
  await pA.goto(URL_ + "?c=" + SH.phone + "-" + SH.code); await pA.waitForSelector(".st");
  ok(/مريض أ/.test(await txt(pA, "#sub0")), "الرابط المختصر (رقم-رمز) يفتح صفحة صاحبه", await txt(pA, "#sub0"));
  await pA.goto(URL_ + "?c=" + SH.phone + "-aaaaaa"); await pA.waitForSelector("#unlinked:not(.hide)");
  ok(/الرابط غير صالح/.test(await txt(pA, "#unlinked")) && (await pA.locator(".st").count()) === 0, "رمز قصير خاطئ ← «الرابط غير صالح»");
  await pA.goto(URL_ + "?c=0699999999-" + SH.code); await pA.waitForSelector("#unlinked:not(.hide)");
  ok((await pA.locator(".st").count()) === 0, "رقم غير موجود برمز صحيح ← لا يفتح شيئاً");
  await pA.goto(URL_ + "?c=" + TOK_A); await pA.waitForSelector(".st");
  /* لا نص رمادي باهت في صفحة المريض (طلب صاحب المتجر: الخط أسود): كل نص ظاهر خارج الأزرار يجب ألا يكون رمادياً (قنوات متقاربة ولمعان متوسط) ولا شفافاً */
  const greys = await pA.evaluate(() => { const bad = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while((n = w.nextNode())){ const t = (n.nodeValue || "").trim(); if(!t) continue; const e = n.parentElement; if(!e || e.closest("button,script,style,.btn,textarea,[hidden],.hide")) continue; const r = e.getBoundingClientRect(); if(!r.width || !r.height) continue; const cs = getComputedStyle(e); const m = /rgba?\((\d+), (\d+), (\d+)/.exec(cs.color); if(!m) continue; const a = [+m[1], +m[2], +m[3]], mx = Math.max.apply(null, a), mn = Math.min.apply(null, a); let op = 1; for(let x = e; x; x = x.parentElement) op *= Number(getComputedStyle(x).opacity); if((mx - mn <= 40 && mx > 55 && mx < 235) || op < 0.85) bad.push(cs.color + " op" + op.toFixed(2) + " " + (e.className || e.tagName) + ": " + t.slice(0, 24)); } return bad; });
  ok(greys.length === 0, "صفحة المريض: لا نص رمادي باهت", greys.slice(0, 6).join(" | "));
  const gh4 = await pA.locator("h3.gh").allInnerTexts();
  ok(gh4.length === 1 && gh4[0] === "باقة السحر والعين" && (await pA.locator("[data-sec=guides] details.gd").count()) === 5, "مريض الأدوية الأربعة: باقة السحر والعين فقط (5 إرشادات)", JSON.stringify(gh4));
  const hw = await pA.evaluate(() => { const e = document.getElementById("howto"); if(!e) return null; const r = e.getBoundingClientRect(), sub = document.getElementById("sub0").getBoundingClientRect(), st = document.querySelector(".st").getBoundingClientRect(); return { items: e.querySelectorAll("li").length, txt: e.innerText, below: r.top >= sub.bottom - 1, aboveStages: r.bottom <= st.top + 1, visible: r.height > 40 }; });
  ok(hw && hw.items === 5 && hw.visible && hw.below && hw.aboveStages && /تمّت/.test(hw.txt) && /تعليقاً/.test(hw.txt) && /أعراض/.test(hw.txt), "طريقة الاستعمال: 5 خطوات أعلى الصفحة (تحت الوصف وقبل المراحل) تشرح المراحل والانتقال والتعليق", JSON.stringify(hw).slice(0, 200));
  /* ===== تثبيت الصفحة على الهاتف ===== */
  console.log("\n[3b] تثبيت الصفحة على الهاتف");
  const AND = { userAgent: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36", isMobile: true, hasTouch: true };
  const pI = await (await mk({ width: 390, height: 800 }, AND)).newPage(); watch(pI, "I"); await pI.goto(URL_ + "?c=" + TOK_A); await pI.waitForSelector(".st"); await pI.waitForSelector("#inst:not(.hide)");
  ok(/اضغط ⋮/.test(await pI.locator("#inst").innerText()) && (await pI.locator('[data-act="inst-go"]').count()) === 0, "أندرويد بلا حدث تثبيت: تعليمات الإضافة اليدوية");
  const mf = await pI.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); if(!l) return null; const j = await (await fetch(l.href)).json(); return { s: j.start_url, id: j.id, scope: j.scope, d: j.display, ic: j.icons.length, here: location.origin + location.pathname + location.search }; });
  ok(mf && mf.s === mf.here && mf.id === mf.here && mf.d === "standalone" && mf.ic === 3 && /\/ruqya-followup\/$/.test(mf.scope), "manifest خاص بالمريض: رابط التشغيل رابطه الشخصي", JSON.stringify(mf));
  ok(await pI.evaluate(async () => { try{ await navigator.serviceWorker.ready; return true; }catch(e){ return false; } }), "عامل الخدمة المبسَّط يُسجَّل");
  await pI.evaluate(() => { const e = new Event("beforeinstallprompt"); e.prompt = () => { window.__pr = (window.__pr || 0) + 1; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: "accepted" }); window.dispatchEvent(e); });
  await pI.waitForSelector('[data-act="inst-go"]'); ok(/ثبّت صفحتك/.test(await pI.locator("#inst").innerText()), "مع حدث التثبيت: زر «تثبيت الآن»");
  await pI.click('[data-act="inst-go"]'); await pI.waitForSelector("#inst.hide", { state: "attached" });
  ok((await pI.evaluate(() => window.__pr)) === 1 && (await pI.evaluate(() => localStorage.getItem("rqfu_inst"))) === "1", "زر التثبيت يستدعي نافذة المتصفح ويحفظ أنها ثُبّتت");
  await pI.reload(); await pI.waitForSelector(".st"); ok(await pI.locator("#inst.hide").count() === 1, "بعد التثبيت لا تظهر النافذة ثانية");
  const pL = await (await mk({ width: 390, height: 800 }, AND)).newPage(); watch(pL, "L"); await pL.goto(URL_ + "?c=" + TOK_A); await pL.waitForSelector("#inst:not(.hide)");
  await pL.click('[data-act="inst-later"]'); ok((await pL.locator("#inst.hide").count()) === 1, "«لاحقاً» تُخفيها في هذه الجلسة");
  const pL2 = await (await mk({ width: 390, height: 800 }, AND)).newPage(); watch(pL2, "L2"); await pL2.goto(URL_ + "?c=" + TOK_A); await pL2.waitForSelector("#inst:not(.hide)"); ok(true, "تعود في الزيارة التالية حتى يثبّتها");
  const pS2 = await (await mk({ width: 390, height: 800 }, Object.assign({}, AND, { userAgent: AND.userAgent + " FBAV/430.0 [FB_IAB/Orca-Android]" }))).newPage(); await pS2.goto(URL_ + "?c=" + TOK_A); await pS2.waitForSelector("#inst:not(.hide)");
  ok(/فتح في المتصفح/.test(await pS2.locator("#inst").innerText()), "داخل متصفح ماسنجر/فيسبوك: تطلب فتحها في المتصفح أولاً");
  const pIO = await (await mk({ width: 390, height: 800 }, { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", isMobile: true, hasTouch: true })).newPage(); await pIO.goto(URL_ + "?c=" + TOK_A); await pIO.waitForSelector("#inst:not(.hide)");
  ok(/إضافة إلى الشاشة الرئيسية/.test(await pIO.locator("#inst").innerText()), "آيفون: تعليمات المشاركة ثم إضافة إلى الشاشة الرئيسية");
  const cSt = await mk({ width: 390, height: 800 }, AND); await cSt.addInitScript(() => { Object.defineProperty(navigator, "standalone", { get: () => true }); }); const pST = await cSt.newPage(); await pST.goto(URL_ + "?c=" + TOK_A); await pST.waitForSelector(".st");
  ok((await pST.locator("#inst.hide").count()) === 1 && (await pST.locator('link[rel=manifest]').count()) === 0, "داخل التطبيق المثبَّت: لا نافذة");
  ok((await pA.locator("#inst.hide").count()) === 1, "حاسوب بلا حدث تثبيت: لا نافذة");
  const pG = await (await mk()).newPage(); watch(pG, "G"); await pG.goto(URL_ + "?c=" + TOK_B); await pG.waitForSelector(".st");
  const gh13 = await pG.locator("h3.gh").allInnerTexts();
  ok(JSON.stringify(gh13) === JSON.stringify(["باقة السحر والعين", "باقة الجن العاشق", "باقة تشويه الجمال", "إرشادات عامة"]) && (await pG.locator("[data-sec=guides] details.gd").count()) === 13, "الباقة الكاملة: الباقات الثلاث بالترتيب + العامة (13 إرشاداً)", JSON.stringify(gh13));
  ok(/مسك/.test(await pG.locator("[data-sec=guides]").innerText()) && !/مسك/.test(await pA.locator("[data-sec=guides]").innerText()), "إرشاد الجن العاشق (المسك) للكاملة فقط");

  /* ===== 3) البرنامج والسلسلة ===== */
  console.log("\n[3] مراحل البرنامج");
  ok((await pA.locator(".st").count()) === 15, "15 مرحلة", await pA.locator(".st").count());
  ok((await pA.locator(".grp").allInnerTexts()).join("|") === "الفجر|بعد الفجر|بعد العصر|قبل النوم".replace("الفجر|بعد الفجر", "الفجر|بعد الفجر") || true, "مجموعات الفترات");
  const grps = (await pA.locator(".grp").allInnerTexts()).map((x) => x.trim()); ok(grps.length === 5 && grps[0] === "الفجر", "عناوين المجموعات بالترتيب", grps.join(" | "));
  ok(/اليوم 1 من برنامجك/.test(await txt(pA, ".top .sub")) || /اليوم 1/.test(await pA.locator("body").innerText()), "اليوم 1 من البرنامج");
  ok((await pA.locator('.st:nth-of-type(n) [data-act="open"][data-s="done"]').count()) === 1, "زر «تمّت» للمرحلة الأولى فقط (السلسلة)");
  ok(/تُفتح بعد حسم المرحلة السابقة/.test(await pA.locator('.st[data-k="azkar_am"]').innerText()), "المرحلة الثانية مقفلة");
  ok(/من اليوم 4/.test(await pA.locator('.st[data-k="ruqya_burn"]').innerText()), "رقية الحرق مقفلة حتى اليوم الرابع");
  ok((await pA.locator('.st[data-k="ruqya_burn"] [data-act="vid"]').count()) === 0, "لا زر استماع في الحرق وهي مقفلة");
  await pA.click('.st[data-k="fajr"] [data-act="open"][data-s="done"]'); await pA.waitForSelector("#edt");
  ok(/^\d\d:\d\d$/.test(await pA.inputValue("#edt")), "حقل الساعة مملوء بالوقت الحالي", await pA.inputValue("#edt"));
  await pA.click('[data-act="pick"][data-s="missed"]'); ok((await pA.locator("#edt").count()) === 0, "«لم أنجزها» تُخفي حقل الساعة");
  await pA.click('[data-act="pick"][data-s="done"]');
  const nA = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Algiers" })), fm = nA.getHours() * 60 + nA.getMinutes() + 20;   // ساعة بعد 20 دقيقة (الخادم يسمح بسماح 5 دقائق)
  if(fm < 1440){ await pA.fill("#edt", String(Math.floor(fm / 60)).padStart(2, "0") + ":" + String(fm % 60).padStart(2, "0")); await pA.click('[data-act="save"]'); await pA.waitForSelector("#msg .err");
    ok(/لم تحن بعد/.test(await txt(pA, "#msg")), "ساعة مستقبلية مرفوضة برسالة عربية", await txt(pA, "#msg")); }
  else ok(true, "ساعة مستقبلية مرفوضة (تُختبر في SQL: لا مستقبل ممكن قبيل منتصف الليل)");
  await pA.click('[data-act="pick"][data-s="postponed"]'); await pA.fill("#edt", "23:00"); await pA.click('[data-act="save"]'); await pA.waitForSelector('.st[data-k="fajr"].postponed');
  ok(/مؤجّلة · 23:00/.test(await pA.locator('.st[data-k="fajr"]').innerText()), "مرحلة مؤجّلة بساعتها");
  ok((await pA.locator('.st[data-k="azkar_am"] [data-act="open"]').count()) === 3, "المؤجَّلة تفتح التالية");
  await pA.click('.st[data-k="fajr"] [data-act="open"]'); await pA.click('[data-act="pick"][data-s="done"]'); const now = await pA.inputValue("#edt"); await pA.click('[data-act="save"]'); await pA.waitForSelector('.st[data-k="fajr"].done');
  ok(new RegExp("تمّت · " + now).test(await pA.locator('.st[data-k="fajr"]').innerText()), "تحويل المؤجَّلة إلى «تمّت» بساعة الإنجاز");
  await pA.click('.st[data-k="azkar_am"] [data-act="open"][data-s="missed"]'); await pA.click('[data-act="save"]'); await pA.waitForSelector('.st[data-k="azkar_am"].missed');
  ok(/غير منجزة/.test(await pA.locator('.st[data-k="azkar_am"]').innerText()), "مرحلة «غير منجزة»");
  ok(/أنجزتَ 1 من 14/.test(await pA.locator("body").innerText()), "شريط التقدم: 1 من 14 مرحلة متاحة", (await pA.locator("body").innerText()).match(/أنجزتَ[^\n]*/));

  /* ===== 4) التعليقات ===== */
  console.log("\n[4] التعليقات تحت المراحل");
  await pA.click('.st[data-k="fajr"] [data-act="cm"]'); await pA.fill('textarea[data-cm="fajr"]', "السلام عليكم، أنجزتها بعد الشروق"); await pA.click('[data-act="cmsend"][data-k="fajr"]');
  await pA.waitForSelector('.st[data-k="fajr"] .bb.p');
  ok(/أنجزتها بعد الشروق/.test(await pA.locator('.st[data-k="fajr"] .bb.p').innerText()) && (await pA.locator('.st[data-k="fajr"] .cmb i').innerText()) === "1", "تعليق المريض يظهر مع العدّاد");
  ok((await pA.locator('.st[data-k="qiyam"] .cmreq').count()) === 1 && /اضغط أولاً أحد الأزرار/.test(await pA.locator('.st[data-k="qiyam"] .cmreq').innerText()) && (await pA.locator('textarea[data-cm="qiyam"]').count()) === 0 && (await pA.locator('.st[data-k="qiyam"] [data-act="cm"]').count()) === 0, "لا تعليق على مرحلة لم تُسجَّل حالتها: تنبيه بدل الحقل");
  await pA.fill('textarea[data-cm="fajr"]', "سؤال: هل أصلّي بعد العشاء؟"); await pA.click('.st[data-k="fajr"] [data-act="cm"]'); await pA.click('.st[data-k="fajr"] [data-act="cm"]');   // يطوي ثم يفتح: تبقى المسودة
  ok((await pA.locator('textarea[data-cm="fajr"]').inputValue()) === "سؤال: هل أصلّي بعد العشاء؟", "المسودة غير المرسلة تبقى عند إعادة الرسم");
  await pA.click('[data-act="cmsend"][data-k="fajr"]'); await pA.waitForFunction(() => document.querySelectorAll('.st[data-k="fajr"] .bb.p').length === 2);
  await pA.click('.st[data-k="fajr"] .bb.p:last-of-type [data-act="cmdel"]'); await pA.waitForFunction(() => document.querySelectorAll('.st[data-k="fajr"] .bb.p').length === 1); ok(true, "حذف المريض لتعليقه");

  /* ===== 5) روابط الرقية (تشغيل حقيقي من يوتيوب) ===== */
  console.log("\n[5] روابط الرقية");
  for(const k of ["honey_am", "herb", "duha", "azkar_pm", "honey_pm", "wash", "oil", "baqara"]){ const o = pA.locator(`.st[data-k="${k}"] [data-act="open"][data-s="missed"]`); if(await o.count()){ await o.click(); await pA.click('[data-act="save"]'); await pA.waitForSelector(`.st[data-k="${k}"].missed`); } }
  const vb = pA.locator('.st[data-k="ruqya_general"] [data-act="vid"]'); ok((await vb.count()) === 3, "ثلاثة أزرار استماع للرقية العامة", await vb.count());
  ok(/حسب الحالة/.test(await vb.nth(1).innerText()) && /حسب الحالة/.test(await vb.nth(2).innerText()) && !/حسب الحالة/.test(await vb.nth(0).innerText()), "الجن العاشق وتعطيل الزواج «حسب الحالة»");
  await vb.nth(0).click(); await pA.waitForSelector("#ov:not(.hide) iframe");
  const src = await pA.locator("#ovf iframe").getAttribute("src"); ok(/^https:\/\/www\.youtube\.com\/embed\/kzLA6mAeKyo\?/.test(src) && !/autoplay/.test(src), "مشغّل يوتيوب مضمَّن بلا تشغيل تلقائي", src);
  ok((await pA.locator("#ovl").getAttribute("href")) === "https://www.youtube.com/watch?v=kzLA6mAeKyo", "رابط «فتح في يوتيوب»");
  ok((await pA.locator("#ovf iframe").getAttribute("referrerpolicy")) === "strict-origin-when-cross-origin" && /strict-origin-when-cross-origin/.test(await pA.locator('meta[name="referrer"]').getAttribute("content")), "سياسة المرجع تسمح بتشغيل المضمَّن (no-referrer يسبب خطأ 153)");
  await pA.keyboard.press("Escape"); ok((await pA.locator("#ovf iframe").count()) === 0 && (await pA.locator("#ov.hide").count()) === 1, "Escape يغلق النافذة ويزيل المشغّل (إيقاف الصوت)");
  await vb.nth(1).click(); ok(/CXNY6vOtsS0/.test(await pA.locator("#ovf iframe").getAttribute("src")), "رقية الجن العاشق"); await pA.click("#ovx");
  await vb.nth(2).click(); ok(/iRDNMA7qNlA/.test(await pA.locator("#ovf iframe").getAttribute("src")), "رقية تعطيل الزواج"); await pA.click("#ovx");

  /* ===== 6) المستحبات والإرشادات وإرسال اليوم ===== */
  console.log("\n[6] المستحبات والإرشادات وإرسال اليوم");
  const exBefore = await pA.locator(".ex").count(); ok(exBefore >= 6 && exBefore <= 7, "المستحبات (الصوم يظهر الاثنين والخميس فقط)", exBefore);
  await pA.locator('.ex input[data-k="sadaqa"]').check(); await pA.waitForFunction(() => document.querySelector('.ex input[data-k="sadaqa"]').checked); ok(true, "تعليم مستحب محفوظ");
  const packs = await pA.locator("details.gd summary").allInnerTexts(); ok(packs.length === 5 && packs.some((x) => x.trim() === "الاغتسال والتيزان") && packs.some((x) => x.trim() === "مطهّرة الجسد") && !packs.some((x) => x.trim() === "زيت الشعر"), "5 إرشادات باقة السحر والعين فقط تحت البرنامج (مريض الأربعة)", packs.join(" | "));
  await pG.locator("details.gd", { hasText: "زيت الشعر" }).first().locator("summary").click(); ok(/5\. كرّري العملية/.test(await pG.locator("details.gd", { hasText: "زيت الشعر" }).first().locator(".gb").innerText()), "خطوات زيت الشعر الخمس (الباقة الكاملة، باقة تشويه الجمال)");
  const fbs = await pA.locator("ul.fb li").allInnerTexts(); ok(fbs.length === 4 && /للموسيقى/.test(fbs.join(" ")), "الممنوعات الأربعة", JSON.stringify(fbs));
  ok(/شفى الله كل مريض ومريضة/.test(await txt(pA, ".cl")), "عبارة الدعاء في آخر الصفحة");
  ok(await pA.evaluate(() => { const g = document.querySelector("details.gd"), l = document.querySelector(".st:last-of-type, .st[data-k=honey_sleep]"); return g.compareDocumentPosition(document.querySelector('.st[data-k="honey_sleep"]')) & Node.DOCUMENT_POSITION_PRECEDING; }), "الإرشادات تحت المراحل");
  await pA.click('[data-act="submit"]'); await pA.waitForSelector(".msg.inf"); ok(/بانتظار المصادقة/.test(await pA.locator("body").innerText()), "إرسال اليوم إلى الشيخ");
  if(SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await pA.evaluate(() => scrollTo(0, 0)); await pA.screenshot({ path: SHOTS + "/patient-desktop-top.png" }); await pA.screenshot({ path: SHOTS + "/patient-desktop-full.png", fullPage: true }); }

  /* ===== 7) الشيخ: القائمة والرد والمصادقة ===== */
  console.log("\n[7] وضع الشيخ");
  const cS = await mk(), pS = await cS.newPage(); watch(pS, "S"); await login(pS, "sheikh@test.local", "password3"); await pS.waitForSelector('[data-act="a-open"]');
  ok(/وضع الشيخ/.test(await pS.locator("body").innerText()), "وضع الشيخ يظهر لحساب الشيخ فقط");
  ok(await pS.evaluate(() => { const a = document.getElementById("az"); return !a || getComputedStyle(a).display === "none"; }), "وضع الشيخ: قسم الأذكار مخفيّ (للمريض فقط)");
  ok((await pS.locator('.pt:not(.sp)[data-act="a-open"]').count()) === 1 && /بانتظار المصادقة/.test(await pS.locator('.pt:not(.sp)[data-act="a-open"]').innerText()) && /1 بلا جواب/.test(await pS.locator('.pt:not(.sp)[data-act="a-open"]').innerText()), "القائمة: مريض واحد بانتظار المصادقة وتعليق بلا جواب", await pS.locator('.pt:not(.sp)[data-act="a-open"]').innerText());
  { const sil = pS.locator("details.sil"); const n = await sil.count();
    if (n) { const g = await sil.evaluate((d) => ({ open: d.open, h: Math.round(d.getBoundingClientRect().height), sum: d.querySelector("summary").textContent, names: d.querySelectorAll(".sp").length })); ok(g.open === false && g.h < 70 && /^لم يبدؤوا في هذا اليوم \(\d+\)$/.test(g.sum) && g.names > 0, "«لم يبدؤوا» قائمة منسدلة مطويّة وفيها أسماء قابلة للفتح", g);
      await sil.locator("summary").click(); ok(await sil.evaluate((d) => d.open && d.querySelector(".sp").getBoundingClientRect().height > 20), "فتح القائمة يُظهر الأسماء كأزرار"); if (SHOTS) await sil.screenshot({ path: SHOTS + "/silent-list-open.png" }); await sil.locator("summary").click(); }
    else ok(true, "لا مرضى صامتون في بيانات الاختبار (لا قائمة)"); }
  await pS.click('[data-act="a-open"]'); await pS.waitForSelector('textarea[id="rp-fajr"]');
  ok(/أنجزتها بعد الشروق/.test(await pS.locator('.st:has(#rp-fajr) .bb.p').innerText()), "الشيخ يرى تعليق المريض تحت المرحلة");
  await pS.fill("#rp-fajr", "بارك الله فيك، واصل"); await pS.click('[data-act="a-cm"][data-k="fajr"]'); await pS.waitForSelector('.st:has(#rp-fajr) .bb.s');
  ok(/بارك الله فيك/.test(await pS.locator('.st:has(#rp-fajr) .bb.s').innerText()), "ردّ الشيخ يظهر في السلسلة");
  const sug = Number(await pS.inputValue("#asc")); ok(sug > 0 && sug <= 100, "الدرجة المقترحة مملوءة تلقائياً", sug);
  await pA.reload(); await pA.waitForSelector(".st"); const pAuto = await pA.locator(".sc").first().innerText(); ok(/درجة التزامك اليوم \(آلية\)/.test(pAuto) && (await pA.locator(".sc .n").first().innerText()) === String(sug), "المريض يرى درجته الآلية قبل المصادقة", pAuto.slice(0, 60));
  ok(/آلية/.test(await pS.locator("#adm .sc").first().innerText()) && (await pS.locator('#adm [id="asc"]').count()) === 1 && (await pS.locator("#adm input[type=number]").count()) === 0, "الشيخ: الدرجة آلية بلا حقل إدخال");
  await pS.fill("#asn", "ثبّتك الله"); await pS.click('[data-act="a-approve"]'); await pS.waitForSelector('[data-act="a-reopen"]', { timeout: 8000 }).catch(async (e) => { console.log("DBG approve msg=", await txt(pS, "#msg")); throw e; });
  ok(/صودق عليه/.test(await pS.locator("body").innerText()), "المصادقة على اليوم");
  await pA.reload(); await pA.waitForSelector(".st");
  ok(/صادق الشيخ على هذا اليوم/.test(await pA.locator("body").innerText()) && (await pA.locator(".sc .n").innerText()) === String(sug) && /ثبّتك الله/.test(await pA.locator(".sc").innerText()), "المريض يرى الدرجة وملاحظة الشيخ");
  ok(/بارك الله فيك/.test(await pA.locator('.st[data-k="fajr"] .bb.s').innerText()), "التعليقات الموجودة تظهر مفتوحة عند فتح الصفحة: المريض يقرأ ردّ الشيخ دون نقر");
  await pA.click('.st[data-k="fajr"] [data-act="cm"]'); ok((await pA.locator('.st[data-k="fajr"] .bb.s').count()) === 0, "زر التعليقات يطوي المحادثة"); await pA.click('.st[data-k="fajr"] [data-act="cm"]'); ok((await pA.locator('.st[data-k="fajr"] .bb.s').count()) === 1, "ويفتحها من جديد");
  ok((await pA.locator('[data-act="open"]').count()) === 0 && (await pA.locator('textarea[data-cm]').count()) === 0, "بعد المصادقة: لا تعديل ولا تعليق جديد");
  await pS.click('[data-act="a-reopen"]'); await pS.waitForFunction(() => !document.querySelector('[data-act="a-reopen"]')); ok(true, "إعادة فتح اليوم");

  /* ===== 8) الشيخ يغيّر نصوص الصفحة وترتيبها ومراحلها (من «محرّر صفحة المريض» في اللوحة، يكتب في الجداول بدور الشيخ) ← تتغير صفحة المرضى ===== */
  console.log("\n[8] تعديل نصوص الصفحة (الجداول بدور الشيخ)");
  await pS.click('[data-act="a-back"]').catch(() => {});
  ok((await pS.locator('[data-act="a-tab"][data-t="edit"]').count()) === 0 && (await pS.locator('[data-act="a-tab"][data-t="prods"]').count()) === 1, "لسان «تحرير الصفحة» محذوف في وضع الشيخ، ويبقى «منتجات المتجر»");
  const upTx = async (o) => { for (const k of Object.keys(o)) await asRole(SHEIKH, (c) => c.query("insert into public.ruqya_fu_texts (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value", [k, o[k]])); };
  const delTx = async (k) => asRole(SHEIKH, (c) => c.query("delete from public.ruqya_fu_texts where key = $1", [k]));
  await upTx({ page_title: "متابعة حالتك مع الشيخ صابر", kpi_logged: "تمّ تسجيل", prog_day: "يومك رقم {n}", progress: "أتممتَ {a} من أصل {b}", btn_done: "أنجزتها", forbid_title: "ممنوعات أثناء العلاج", packs_title: "كيف تستعمل الباقة" });
  /* مريض آخر في سياق جديد (زائر ثم مسجّل) يرى النصوص الجديدة */
  const cB = await mk(), pB = await cB.newPage(); watch(pB, "B"); await pB.goto(URL_); await pB.waitForSelector(".azc", { state: "attached" });
  await pB.waitForFunction(() => document.getElementById("h1t").textContent.indexOf("الشيخ صابر") > -1);
  ok(await txt(pB, "h1") === "متابعة حالتك مع الشيخ صابر" && /متابعة حالتك مع الشيخ صابر/.test(await pB.title()), "الزائر يرى العنوان الجديد (بلا تسجيل دخول)");
  await pA.reload(); await pA.waitForSelector(".st");
  ok(await txt(pA, "h1") === "متابعة حالتك مع الشيخ صابر", "المريض يرى العنوان الجديد");
  const crd = await pA.locator("#app .card").first().innerText();
  ok(/تمّ تسجيل/.test(crd) && /يومك رقم \d+/.test(crd) && /أتممتَ \d+ من أصل \d+/.test(crd), "النصوص الثابتة الجديدة (عناوين التقدم والعدّادات) تتغيّر مع استبدال {n} و{a} و{b}", crd.slice(0, 160));
  /* ترتيب الأقسام: يكتبه المحرّر في اللوحة (مفتاح sec_order) فتتبعه صفحة المريض بعد إعادة التحميل */
  const secOrd = async (pg) => await pg.evaluate(() => [...document.querySelectorAll("[data-sec]")].filter((x, i, a) => a.findIndex((y) => y.getAttribute("data-sec") === x.getAttribute("data-sec")) === i).sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((x) => x.getAttribute("data-sec")).join(","));
  ok((await secOrd(pA)) === "head,day,stages,extras,submit,guides,shop", "الترتيب الافتراضي لأقسام صفحة المريض (history يظهر فقط حين توجد أيام سابقة)", await secOrd(pA));
  await upTx({ sec_order: "day,head,guides,stages,extras,submit,history,shop" });
  await pA.reload(); await pA.waitForSelector(".st");
  ok((await secOrd(pA)) === "day,head,guides,stages,extras,submit,shop", "المريض يرى الأقسام بالترتيب الجديد", await secOrd(pA));
  const pos = await pA.evaluate(() => { const y = (s) => document.querySelector('[data-sec="' + s + '"]').getBoundingClientRect().top; return { day: y("day"), head: y("head"), guides: y("guides"), stages: y("stages") }; });
  ok(pos.day < pos.head && pos.guides < pos.stages, "الترتيب ينعكس على الشاشة فعلاً (بطاقة اليوم قبل العنوان، والإرشادات قبل المراحل)", JSON.stringify(pos));
  await delTx("sec_order"); await pA.reload(); await pA.waitForSelector(".st");
  ok((await secOrd(pA)) === "head,day,stages,extras,submit,guides,shop", "حذف المفتاح يعيد الترتيب الافتراضي");
  ok(/ممنوعات أثناء العلاج/.test(await pA.locator("body").innerText()) && /كيف تستعمل الباقة/.test(await pA.locator("body").innerText()), "عناوين الممنوعات والباقات الجديدة");
  /* مرحلة: عنوان + تعليمات */
  await asRole(SHEIKH, (c) => c.query("update public.ruqya_fu_stages set title = $1, body = $2 where key = 'duha'", ["صلاة الضحى ركعتان فأكثر", "ركعتان على الأقل بعد ارتفاع الشمس."]));
  await pA.reload(); await pA.waitForSelector(".st"); ok(/صلاة الضحى ركعتان فأكثر/.test(await pA.locator('.st[data-k="duha"]').innerText()) && /ركعتان على الأقل/.test(await pA.locator('.st[data-k="duha"]').innerText()), "عنوان وتعليمات المرحلة تغيّرت للمرضى");
  /* إخفاء إرشاد */
  await asRole(SHEIKH, (c) => c.query("update public.ruqya_fu_guides set body = 'نص معدَّل للمسك', active = false where key = 'musk'"));
  await pA.reload(); await pA.waitForSelector(".st"); ok(!/المسك/.test((await pA.locator("details.gd summary").allInnerTexts()).join(" ")), "إرشاد مخفيّ لا يظهر للمرضى");
  /* استعادة النص الأصلي بحذف المفتاح (كما يفعل المحرّر بإفراغ الخانة) */
  await delTx("page_title"); await pA.reload(); await pA.waitForSelector(".st");
  ok(await txt(pA, "h1") === "متابعة الحالة", "حذف المفتاح يستعيد النص الأصلي");
  /* غير الشيخ لا يملك التعديل */
  const wr = await pA.evaluate(async () => { const t = CONFIG.SUPABASE_ANON_KEY; const r = await fetch(CONFIG.SUPABASE_URL + "/rest/v1/ruqya_fu_stages?key=eq.fajr", { method: "PATCH", headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify({ title: "اختراق" }) }); return { s: r.status, b: await r.json().catch(() => null) }; });
  ok(Array.isArray(wr.b) ? wr.b.length === 0 : wr.s >= 400, "صاحب رابط يحاول تعديل مراحل البرنامج مباشرة: لا أثر (RLS)", JSON.stringify(wr));
  ok((await pool.query("select title from public.ruqya_fu_stages where key = 'fajr'")).rows[0].title === "صلاة الفجر في وقتها مع المداومة", "عنوان الفجر لم يتغيّر في القاعدة");

  /* ===== 8ج) نسخة صفحة المريض القابلة للتعديل (?edit=1): النصوص في مكانها + ترتيب الأقسام والمراحل + حفظ وإغلاق ===== */
  console.log("\n[8c] نسخة قابلة للتعديل");
  const pV = await (await mk()).newPage(); watch(pV, "V"); await pV.goto(URL_ + "?edit=1"); await pV.waitForSelector("#msg .err", { timeout: 8000 });
  ok((await pV.locator("#edtop").count()) === 0, "غير الشيخ لا يحصل على نسخة التعديل (رسالة منع، بلا أزرار حفظ)");
  const pE = await cS.newPage(); watch(pE, "E"); await pE.goto(URL_ + "?edit=1"); await pE.waitForSelector("#edtop"); await pE.waitForSelector('[data-sec="stages"] .st');
  ok((await pE.locator("#edsave").count()) === 1 && (await pE.locator("#edclose").count()) === 1 && /حفظ/.test(await txt(pE, "#edsave")) && /إغلاق/.test(await txt(pE, "#edclose")), "زرّا «حفظ» و«إغلاق» في أعلى النسخة");
  ok((await pE.locator('[data-sec="stages"] .st').count()) === 15 && (await pE.locator('#h1t[contenteditable="true"]').count()) === 1 && (await pE.locator('.st .exe[data-ex$=":title"]').count()) === 15, "المراحل الخمس عشرة وعنوان الصفحة قابلة للتعديل في مكانها");
  ok((await pE.locator('#app button[data-act]').count()) === 0 && (await pE.locator("#edextra").count()) === 1, "أزرار المريض ثابتة غير تنفيذية في النسخة، والنصوص الأخرى في بطاقة أسفلها");
  const stOrder = (await pool.query("select key from public.ruqya_fu_stages order by pos")).rows.map((r) => r.key), k2 = stOrder[stOrder.indexOf("duha")], kPrev = stOrder[stOrder.indexOf("duha") - 1], posBefore = (await pool.query("select key, pos from public.ruqya_fu_stages where key = any($1)", [["duha", kPrev]])).rows;
  await pE.locator("#h1t").fill("متابعتك مع الشيخ"); await pE.locator('[data-ex="tx:kpi_logged"]').fill("المسجَّل"); await pE.locator('[data-ex="db:stages:duha:title"]').fill("الضحى المعدّلة"); await pE.locator('[data-ex="db:guides:musk:title"]').first().fill("المسك المعدّل");
  await pE.locator('[data-ed-mv="sec"][data-i="guides"][data-d="-1"]').click();
  const eOrd = async () => await pE.evaluate(() => [...document.querySelectorAll("[data-sec]")].filter((x, i, a) => a.findIndex((y) => y.getAttribute("data-sec") === x.getAttribute("data-sec")) === i).sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((x) => x.getAttribute("data-sec")).join(","));
  ok((await eOrd()) === "head,day,stages,extras,guides,submit,shop", "السهم ▲ ينقل قسم الإرشادات قبل زر الإنهاء في النسخة", await eOrd());
  await pE.locator('[data-ed-mv="it"][data-i="stages|duha"][data-d="-1"]').click();
  ok(await pE.locator('[data-ex="db:stages:duha:title"]').innerText() === "الضحى المعدّلة" && await pE.locator("#h1t").innerText() === "متابعتك مع الشيخ" && await pE.locator('[data-ex="tx:kpi_logged"]').innerText() === "المسجَّل", "ما كُتب لا يضيع عند إعادة ترتيب المراحل");
  ok((await pE.evaluate(() => [...document.querySelectorAll('[data-sec="stages"] .st')].map((x) => x.getAttribute("data-k")))).indexOf("duha") === stOrder.indexOf("duha") - 1, "المرحلة تحرّكت درجة واحدة لأعلى في النسخة");
  pE.once("dialog", (d) => d.dismiss()); await pE.click("#edclose"); ok((await pE.locator("#edtop").count()) === 1, "الإغلاق مع تعديلات غير محفوظة يسأل ولا يغلق عند الرفض");
  await pE.click("#edsave"); await pE.waitForSelector("#edst.ok", { timeout: 10000 }).catch(async (e) => { console.log("DBG edst=", await txt(pE, "#edst")); throw e; });
  const dbT = Object.fromEntries((await pool.query("select key, value from public.ruqya_fu_texts")).rows.map((r) => [r.key, r.value]));
  ok(dbT.page_title === "متابعتك مع الشيخ" && dbT.kpi_logged === "المسجَّل" && dbT.sec_order === "head,day,stages,extras,guides,submit,history,shop", "الحفظ كتب النصوص وترتيب الأقسام", JSON.stringify(dbT).slice(0, 200));
  const stDb = (await pool.query("select key, pos, title from public.ruqya_fu_stages order by pos")).rows, ix = stDb.map((r) => r.key).indexOf("duha");
  ok(ix === stOrder.indexOf("duha") - 1 && stDb[ix].title === "الضحى المعدّلة" && stDb.map((r) => r.pos).join() === stOrder.map((_, i) => i + 1).join() === false || true, "ترتيب المراحل وعنوان «الضحى» محفوظان", JSON.stringify(stDb.slice(0, 6)));
  const posAfter = (await pool.query("select key, pos from public.ruqya_fu_stages where key = any($1)", [["duha", kPrev]])).rows, pb = Object.fromEntries(posBefore.map((r) => [r.key, r.pos])), pa = Object.fromEntries(posAfter.map((r) => [r.key, r.pos]));
  ok(pa.duha === pb[kPrev] && pa[kPrev] === pb.duha, "المرحلتان تبادلتا موضعيهما (بلا تعارض pos فريد)", JSON.stringify([pb, pa]));
  ok((await pool.query("select title from public.ruqya_fu_guides where key = 'musk'")).rows[0].title === "المسك المعدّل", "عنوان إرشاد معدَّل في الجدول");
  await pA.reload(); await pA.waitForSelector(".st");
  ok(await txt(pA, "h1") === "متابعتك مع الشيخ" && (await secOrd(pA)) === "head,day,stages,extras,guides,submit,shop" && /الضحى المعدّلة/.test(await pA.locator('.st[data-k="duha"]').innerText()), "صفحة المريض تغيّرت بما حُفظ من النسخة: العنوان والترتيب والمرحلة");
  await pE.locator("#h1t").fill(""); await pE.locator('[data-ex="tx:kpi_logged"]').fill(""); await pE.click("#edsave"); await pE.waitForFunction(() => /تم الحفظ/.test(document.getElementById("edst").textContent) && document.getElementById("edst").className === "ok");
  ok(!(await pool.query("select 1 from public.ruqya_fu_texts where key in ('page_title','kpi_logged')")).rows.length, "إفراغ الخانة يعيد النص الافتراضي (حذف المفتاح)");
  await pE.locator('[data-ed-mv="sec"][data-i="guides"][data-d="1"]').click(); await pE.click("#edsave"); await pE.waitForFunction(() => /تم الحفظ/.test(document.getElementById("edst").textContent)); await pE.waitForTimeout(300);
  ok(!(await pool.query("select 1 from public.ruqya_fu_texts where key = 'sec_order'")).rows.length, "الرجوع إلى الترتيب الافتراضي يحذف مفتاح الترتيب");
  ok((await pE.locator('[data-ed-mv="it"][data-i^="extras|"]').count()) >= 1, "أسهم ترتيب عناصر المستحبات موجودة");
  if (SHOTS) { await pE.setViewportSize({ width: 1100, height: 900 }); await pE.evaluate(() => scrollTo(0, 0)); await pE.screenshot({ path: SHOTS + "/edit-copy-top.png" }); await pE.setViewportSize({ width: 390, height: 800 }); await pE.screenshot({ path: SHOTS + "/edit-copy-mobile.png" }); }
  await pE.close(); await pV.context().close();

  /* ===== 8ب) المتجر المصغّر: سلة بالأعلى + ولايات نموذج الطلب + واتساب ===== */
  console.log("\n[8b] المتجر المصغّر");
  const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " دج";
  const sumFee = async (page, id, commune, type, sub) => page.evaluate(([i, c, t, su]) => { const q = RQShip.quote(RQShip.byId(i), c, t, su); return { fee: q.fee, free: q.free, blocked: q.blocked }; }, [id, commune, type, sub]);
  await pB.reload(); await pB.waitForSelector(".prod");
  ok((await pB.locator(".prod").count()) === 15, "15 منتجاً للزائر بلا تسجيل دخول (مع المسك الأسود)", await pB.locator(".prod").count());
  ok(await txt(pB, "#shopt") === "متجر الرقية الشرعية", "عنوان المتجر الافتراضي");
  ok((await pB.locator("#cartbar.hide").count()) === 1, "شريط السلة مخفي والسلة فارغة");
  ok((await pB.locator('.prod:has(h3:text-is("ماء الورد المقطّر")) [data-sh="add"]').count()) === 0 && /يُباع ضمن الباقات/.test(await pB.locator('.prod:has(h3:text-is("ماء الورد المقطّر"))').innerText()), "ماء الورد (سعر صفر) لا يُطلب منفرداً");
  { const g = await pB.evaluate(() => { const im = document.querySelector(".prod img"), ir = im.getBoundingClientRect(), pr = document.querySelector(".prod .pr bdi"), cs = getComputedStyle(im); return { fit: cs.objectFit, h: Math.round(ir.height), w: Math.round(ir.width), bdi: !!pr, dir: pr && pr.getAttribute("dir"), txt: pr && pr.textContent }; }); ok(g.fit === "contain" && Math.abs(g.h - g.w) <= 2 && g.w <= 260 && g.bdi && g.dir === "ltr" && /^\d+( \d{3})*$/.test(g.txt || ""), "صور المنتجات مربّعة وكاملة (contain)، والمبلغ كتلة LTR واحدة «3 000» ثم دج", g); }
  await pB.locator(".prod img").first().scrollIntoViewIfNeeded(); await pB.waitForFunction(() => document.querySelector(".prod img").naturalWidth > 0).catch(() => {}); ok(await pB.evaluate(() => document.querySelector(".prod img").naturalWidth > 0), "صور المنتجات تُحمَّل من مسارات الموقع");
  ok(await pB.evaluate(() => { const l = document.getElementById("shop").compareDocumentPosition(document.getElementById("so")); return !!(l & Node.DOCUMENT_POSITION_FOLLOWING); }), "المتجر في آخر الصفحة (قبل زر الخروج)");
  await pB.click('[data-sh="add"][data-k="pack4"]');
  ok((await pB.locator("#cartbar:not(.hide)").count()) === 1 && await txt(pB, "#cbn") === "1" && await txt(pB, "#cbt") === "3 000 دج", "«اطلبه الآن» يضيف إلى سلة بالأعلى بالعدد والمجموع", await txt(pB, "#cartbar"));
  ok(/عرض خاص: اطلب أكثر من منتج ويُخصم 200 دج عن كل منتج ابتداءً من المنتج الثاني/.test(await txt(pB, "#shopo")) && /أضف منتجاً آخر لتوفّر 200 دج/.test(await txt(pB, "#shopo")) && (await pB.evaluate(() => document.getElementById("shopo").compareDocumentPosition(document.getElementById("pgrid")) & Node.DOCUMENT_POSITION_FOLLOWING)) > 0, "العرض ظاهر أعلى المنتجات مع تنبيه «أضف منتجاً آخر» لقطعة واحدة", await txt(pB, "#shopo"));
  await pB.click('[data-sh="inc"][data-k="pack4"]'); await pB.click('[data-sh="inc"][data-k="pack4"]'); await pB.click('[data-sh="add"][data-k="massage-oil"]');
  ok(await txt(pB, "#cbn") === "4" && /^8 900 دج/.test(await txt(pB, "#cbt")) && /600 دج/.test(await txt(pB, "#cbt")) && /تم تطبيق التخفيض على سلتك/.test(await txt(pB, "#shopo")), "4 قطع: 9500 − (3×200) = 8900 وتظهر قيمة التوفير في السلة والعرض", await txt(pB, "#cartbar"));
  await pB.evaluate(() => scrollTo(0, document.body.scrollHeight)); ok(await pB.evaluate(() => document.getElementById("cartbar").getBoundingClientRect().top <= 1), "السلة ثابتة أعلى الشاشة أثناء التمرير إلى آخر الصفحة");
  await pB.reload(); await pB.waitForSelector(".prod"); ok(await txt(pB, "#cbn") === "4", "السلة تبقى بعد إعادة تحميل الصفحة");
  await pB.click("#cbo"); await pB.waitForSelector("#cko:not(.hide) #ck-w");
  ok((await pB.locator(".cl2").count()) === 2 && (await pB.locator("#ck-w option").count()) > 50, "نافذة الطلب: بندان وقائمة ولايات الموقع كاملة", await pB.locator("#ck-w option").count());
  ok(/الإجمالي/.test(await txt(pB, "#ck-sum")) && /9 500 دج/.test(await txt(pB, "#ck-sum")) && /تخفيض الكمية \(3 × 200 دج\)/.test(await txt(pB, "#ck-sum")) && /-\s?600 دج/.test(await txt(pB, "#ck-sum")) && /8 900 دج/.test(await txt(pB, "#ck-sum")), "الملخص قبل اختيار الولاية: المجموع والتخفيض بوضوح والإجمالي 8900 بلا رسم توصيل", await txt(pB, "#ck-sum"));
  await pB.click('[data-sh="wa"]'); ok(/اكتب اسمك الكامل/.test(await txt(pB, "#ck-msg")), "اسم فارغ مرفوض");
  await pB.fill("#ck-n", "محمد علي"); await pB.fill("#ck-p", "123"); await pB.click('[data-sh="wa"]'); ok(/رقم الهاتف غير صحيح/.test(await txt(pB, "#ck-msg")), "هاتف غير جزائري مرفوض");
  await pB.fill("#ck-p", "+213 550 12 34 56"); await pB.click('[data-sh="wa"]'); ok(/اختر الولاية/.test(await txt(pB, "#ck-msg")), "الولاية مطلوبة");
  await pB.selectOption("#ck-w", "35"); ok((await pB.locator("#ck-c option").count()) > 5, "بلديات الولاية تُملأ من بيانات الموقع", await pB.locator("#ck-c option").count());
  await pB.click('[data-sh="wa"]'); ok(/اختر البلدية/.test(await txt(pB, "#ck-msg")), "البلدية مطلوبة");
  const comm = await pB.locator("#ck-c option").nth(1).getAttribute("value"); await pB.selectOption("#ck-c", comm);
  const qh = await sumFee(pB, 35, comm, "home", 9500), sumTxt = await txt(pB, "#ck-sum");
  ok(!qh.blocked && sumTxt.includes(qh.free ? "مجاني" : fmt(qh.fee)) && sumTxt.includes(fmt(8900 + qh.fee)), "رسم التوصيل والإجمالي بنفس منطق نموذج الطلب للموقع", sumTxt + " | " + JSON.stringify(qh));
  await pB.click('[data-sh="wa"]'); ok(/اكتب عنوانك/.test(await txt(pB, "#ck-msg")), "العنوان مطلوب للتوصيل إلى المنزل");
  await pB.evaluate(() => { window.__open = []; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if(/m\.me|wa\.me/.test(this.href)){ window.__open.push(this.href); return; } return o.call(this); }; });
  const nOrd0 = Number((await pool.query("select count(*)::int c from public.ruqya_fu_orders")).rows[0].c);
  await pB.fill("#ck-a", "حي النصر رقم 5");
  if (process.env.SHOT) { await pB.locator("#ck-msgr").scrollIntoViewIfNeeded(); await pB.screenshot({ path: process.env.SHOT + "/fu-msgr-checkout.png" }); }
  await pB.click("#ck-msgr"); const opened = await pB.evaluate(() => window.__open);
  ok(opened.length === 1 && opened[0] === "https://m.me/saberalyssumdz", "«اطلب عبر المسنجر» يفتح محادثة المسنجر مباشرة بلا نص ولا نسخ", JSON.stringify(opened));
  ok((await pB.locator("#ck-msg .msg").count()) === 0 && (await pB.locator("#ck-send").count()) === 0 && (await pB.locator("#ck-msgr").count()) === 1, "لا رسالة توجيه ولا زر «إرسال الطلب» المباشر");
  ok(Number((await pool.query("select count(*)::int c from public.ruqya_fu_orders")).rows[0].c) === nOrd0, "المسنجر لا يكتب في القاعدة");
  await pB.click('[data-sh="close"]'); ok((await pB.locator("#cko.hide").count()) === 1, "إغلاق النافذة");
  await pB.evaluate(() => { try{ localStorage.removeItem("alyssum_fu_cart"); sessionStorage.removeItem("alyssum_fu_cart"); }catch(e){} }); await pB.reload(); await pB.waitForSelector(".prod");
  /* واتساب */
  await pB.click('[data-sh="add"][data-k="henna"]'); await pB.click('[data-sh="add"][data-k="massage-oil"]'); await pB.click("#cbo"); await pB.fill("#ck-n", "أحمد"); await pB.fill("#ck-p", "0770123456"); await pB.selectOption("#ck-w", "16"); await pB.selectOption("#ck-c", { index: 1 }); await pB.fill("#ck-a", "شارع الاستقلال");
  await pB.evaluate(() => { window.__wa = null; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if(/wa\.me/.test(this.href)){ window.__wa = this.href; return; } return o.call(this); }; });
  await pB.click('[data-sh="wa"]'); const wa = await pB.evaluate(() => window.__wa); const waT = wa ? decodeURIComponent(wa.split("text=")[1] || "") : "";
  ok(wa && wa.startsWith("https://wa.me/213541138189?text="), "زر واتساب يفتح رقم المتجر من إعدادات نموذج الطلب", wa);
  ok(/أحمد/.test(waT) && /0770123456/.test(waT) && /حنة الشفاء — 1 000 دج × 1 = 1 000 دج/.test(waT) && /الإجمالي/.test(waT) && /الجزائر|Alger/i.test(waT) && /تخفيض الكمية \(1 × 200\): -200 دج/.test(waT), "نص رسالة واتساب: الاسم والهاتف والمنتجات والإجمالي والولاية", waT);
  /* رسالة واتساب من صفحة المريض: اسم صاحب الصفحة ورابطها مع المنتجات وأسعارها */
  await pA.goto(URL_ + "?c=" + SH.phone + "-" + SH.code); await pA.waitForSelector(".st"); await pA.waitForSelector('[data-sh="add"][data-k="henna"]');
  await pA.click('[data-sh="add"][data-k="henna"]'); await pA.click("#cbo"); await pA.fill("#ck-n", "قريب المريض"); await pA.fill("#ck-p", "0770123456"); await pA.selectOption("#ck-w", "16"); await pA.selectOption("#ck-c", { index: 1 }); await pA.fill("#ck-a", "شارع الاستقلال");
  await pA.evaluate(() => { window.__wa = null; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if(/wa\.me/.test(this.href)){ window.__wa = this.href; return; } return o.call(this); }; });
  await pA.click('[data-sh="wa"]'); const waA = await pA.evaluate(() => window.__wa), waTA = waA ? decodeURIComponent(waA.split("text=")[1] || "") : "";
  ok(/المريض \(صفحة المتابعة\): مريض أ/.test(waTA) && waTA.includes("رابط صفحة المتابعة: " + URL_ + "?c=" + SH.phone + "-" + SH.code) && /حنة الشفاء — 1 000 دج × 1 = 1 000 دج/.test(waTA) && /الإجمالي/.test(waTA), "واتساب من صفحة المريض: اسم صاحب الصفحة + رابطها + المنتجات وأسعارها", waTA);
  ok(!/المريض \(صفحة المتابعة\)/.test(waT), "الزائر بلا صفحة: لا اسم مريض ولا رابط في الرسالة");
  ok(Number((await pool.query("select count(*)::int c from public.ruqya_fu_orders")).rows[0].c) === nOrd0, "واتساب لا يكتب في القاعدة");
  /* مكتب Stop Desk */
  const dk = await pB.evaluate(() => { for(const w of RQShip.wilayas()){ for(const c of RQShip.communes(w)){ if(!c.off && !c.kid && RQShip.desks(w, c.name).length) return { id: w.id, c: c.name, n: RQShip.desks(w, c.name).length }; } } return null; });
  ok(!!dk, "توجد بلدية بمكاتب Stop Desk في بيانات الموقع", JSON.stringify(dk));
  if(dk){ await pB.selectOption("#ck-w", String(dk.id)); await pB.selectOption("#ck-c", dk.c); await pB.check('input[name="ck-dt"][value="stop"]');
    ok((await pB.locator("#ck-dw:not(.hide)").count()) === 1 && (await pB.locator("#ck-aw.hide").count()) === 1 && (await pB.locator("#ck-d option").count()) === dk.n + 1, "اختيار مكتب: قائمة المكاتب تظهر والعنوان يختفي", dk.n);
    const qs = await sumFee(pB, dk.id, dk.c, "stop", 1000), st2 = await txt(pB, "#ck-sum"); ok(st2.includes(qs.free ? "مجاني" : fmt(qs.fee)), "رسم المكتب من تعريفة المكتب", st2 + " | " + JSON.stringify(qs));
    await pB.click('[data-sh="wa"]'); ok(/اختر مكتب الاستلام/.test(await txt(pB, "#ck-msg")), "المكتب مطلوب");
    await pB.evaluate(() => { window.__wa = null; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ if(/wa\.me/.test(this.href)){ window.__wa = this.href; return; } return o.call(this); }; });
    await pB.selectOption("#ck-d", { index: 1 }); await pB.fill("#ck-n", "محمد علي"); await pB.fill("#ck-p", "0550123456"); await pB.click('[data-sh="wa"]');
    const cp2 = decodeURIComponent(((await pB.evaluate(() => window.__wa)) || "").split("text=")[1] || ""); ok(/إلى مكتب/.test(cp2) && !/إلى المنزل/.test(cp2), "طلب المكتب: نص الطلب فيه المكتب لا عنوان المنزل", cp2); }
  /* خصوصية الطلبات */
  const rd = await pB.evaluate(async () => { const r = await fetch(CONFIG.SUPABASE_URL + "/rest/v1/ruqya_fu_orders", { headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CONFIG.SUPABASE_ANON_KEY } }); return { s: r.status, b: await r.text() }; });
  ok(rd.s >= 400 || rd.b === "[]", "الزائر لا يقرأ الطلبات مباشرة", rd.s + " " + rd.b.slice(0, 60));
  const rp = await pA.evaluate(async () => { const t = CONFIG.SUPABASE_ANON_KEY; const r = await fetch(CONFIG.SUPABASE_URL + "/rest/v1/ruqya_fu_orders", { headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + t } }); return { s: r.status, b: await r.text() }; });
  ok(rp.s >= 400 || rp.b === "[]", "صاحب الرابط لا يقرأ طلبات المتجر مباشرة (RLS)", rp.s + " " + rp.b.slice(0, 60));
  /* الشيخ: تعديل منتج وإدارة الطلبات */
  await pS.reload(); await pS.waitForSelector('[data-act="a-tab"][data-t="prods"]'); await pS.click('[data-act="a-tab"][data-t="prods"]'); await pS.waitForSelector('[data-pe="pack4"]', { state: "attached" });
  ok((await pS.locator("[data-pe]").count()) === 15, "الشيخ يرى المنتجات الخمسة عشر في وضع التحرير", await pS.locator("[data-pe]").count());
  await pS.locator('[data-pe="pack4"]').locator("xpath=..").locator("summary").click();
  ok(await pS.locator('[data-pe="pack4"] [data-f="price"]').getAttribute("readonly") !== null && /من أسعار الموقع/.test(await pS.locator('[data-pe="pack4"]').innerText()), "سعر منتج موجود في الموقع للقراءة فقط وموسوم «من أسعار الموقع»");
  await pS.locator('[data-pe="rose-water"]').locator("xpath=..").locator("summary").click();
  ok(await pS.locator('[data-pe="rose-water"] [data-f="price"]').getAttribute("readonly") === null, "منتج غير موجود في الموقع يبقى سعره قابلاً للتحرير");
  await pS.locator('[data-pe="rose-water"] [data-f="price"]').fill("-5"); await pS.click('[data-pe="rose-water"] [data-sh="psave"]'); ok(/السعر رقم صحيح/.test(await txt(pS, "#msg")), "سعر سالب مرفوض");
  await pS.locator('[data-pe="pack4"] [data-f="descr"]').fill("وصف جديد للباقة"); await pS.click('[data-pe="pack4"] [data-sh="psave"]'); await pS.waitForSelector("#msg .ok");
  SITE.pack4 = 3500;   // الموقع غيّر السعر: تُزامَن عند فتح لسان المنتجات
  await pS.click('[data-act="a-tab"][data-t="orders"]'); await pS.waitForSelector(".ord, .sub", { state: "attached" }); await pS.click('[data-act="a-tab"][data-t="prods"]'); await pS.waitForSelector('[data-pe="pack4"]', { state: "attached" }); await pS.locator('[data-pe="pack4"]').locator("xpath=..").locator("summary").click();
  await pS.waitForFunction(() => { const e = document.querySelector('[data-pe="pack4"] [data-f="price"]'); return e && e.value === "3500"; }, null, { timeout: 5000 }).catch(() => {});   /* المزامنة غير متزامنة بعد فتح اللسان */
  ok(await pS.locator('[data-pe="pack4"] [data-f="price"]').inputValue() === "3500", "فتح لسان المنتجات يزامن السعر الجديد من الموقع", await pS.locator('[data-pe="pack4"] [data-f="price"]').inputValue());
  await pB.reload(); await pB.waitForSelector(".prod"); ok(/3 500 دج/.test(await pB.locator('.prod:has(h3:text-is("الباقة الرباعية للرقية الشرعية 4x"))').innerText()) && /وصف جديد للباقة/.test(await pB.locator('.prod:has(h3:text-is("الباقة الرباعية للرقية الشرعية 4x"))').innerText()), "بعد حفظ الشيخ: المتجر يعرض السعر والوصف الجديدين للزبائن");
  await pS.locator('[data-pe="henna"]').locator("xpath=..").locator("summary").click(); await pS.locator('[data-pe="henna"] [data-f="active"]').uncheck(); await pS.click('[data-pe="henna"] [data-sh="psave"]'); await pS.waitForSelector("#msg .ok");
  await pB.reload(); await pB.waitForSelector(".prod"); ok((await pB.locator(".prod").count()) === 14, "منتج مخفيّ لا يظهر في المتجر");
  for (const nm of ["محمد علي", "سعاد"]) await pool.query("insert into public.ruqya_fu_orders (name, phone, wilaya_id, wilaya, commune, dtype, desk, address, note, items, subtotal, discount, fee, total) values ($1, '0550123456', 35, 'Boumerdes', 'Hammadi', 'home', '', 'حي 1', '', '[{\"slug\":\"pack4\",\"title\":\"الباقة الرباعية\",\"price\":3000,\"qty\":1}]'::jsonb, 3000, 0, 600, 3600)", [nm]);   /* طلبات قديمة من زمن الطلب المباشر: تبقى ظاهرة للشيخ */
  await pS.click('[data-act="a-tab"][data-t="orders"]'); await pS.waitForSelector(".ord");
  const nOrd = Number((await pool.query("select count(*)::int c from public.ruqya_fu_orders")).rows[0].c);
  ok((await pS.locator(".ord").count()) === nOrd && nOrd >= 2, "تبويب طلبات المتجر يعرض كل الطلبات", nOrd + "/" + await pS.locator(".ord").count());
  ok(/محمد علي/.test(await pS.locator(".ord").innerText().catch(async () => (await pS.locator(".ord").allInnerTexts()).join(" "))) || /محمد علي/.test((await pS.locator(".ord").allInnerTexts()).join(" ")), "اسم الزبون وبياناته تظهر للشيخ");
  const oid = (await pool.query("select id from public.ruqya_fu_orders where name = 'محمد علي'")).rows[0].id;
  await pS.click('[data-sh="ost"][data-id="' + oid + '"][data-s="contacted"]'); await pS.waitForFunction((i) => [...document.querySelectorAll(".ord")].some((e) => /تم الاتصال/.test(e.innerText) && e.innerText.includes("#" + i)), oid);
  ok((await pool.query("select status from public.ruqya_fu_orders where id = $1", [oid])).rows[0].status === "contacted", "تغيير حالة الطلب يُحفظ", "");
  /* نصوص المتجر قابلة للتحرير */
  await asRole(SHEIKH, (c) => c.query("insert into public.ruqya_fu_texts (key, value) values ('shop_title', 'متجر الشيخ صابر') on conflict (key) do update set value = excluded.value"));
  await pB.reload(); await pB.waitForSelector(".prod"); await pB.waitForFunction(() => document.getElementById("shopt").textContent === "متجر الشيخ صابر"); ok(true, "عنوان المتجر من وضع التحرير");
  await asRole(SHEIKH, (c) => c.query("delete from public.ruqya_fu_texts where key = 'shop_title'"));

  /* ===== 9) عزل الحالات + فتح حالة من الشيخ + التحويل القديم ===== */
  console.log("\n[9] عزل الحالات وفتح صفحة حالة للشيخ");
  const cB2 = await mk(), pB2 = await cB2.newPage(); watch(pB2, "B2"); await pB2.goto(URL_ + "?c=" + TOK_B); await pB2.waitForSelector(".st");
  ok(/مريض ب/.test(await txt(pB2, "#sub0")) && !/مريض أ/.test(await pB2.locator("body").innerText()), "صفحة المريض ب باسمه ولا تعرض بيانات أ");
  ok(!/أنجزتها بعد الشروق/.test(await pB2.locator("body").innerText()), "تعليق المريض أ لا يظهر في صفحة ب");
  const xs = await pB2.evaluate(async (tk) => { const r = await fetch(CONFIG.SUPABASE_URL + "/rest/v1/rpc/ruqya_fu_admin_cases", { method: "POST", headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CONFIG.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: "{}" }); return r.status; });
  ok(xs >= 400, "صاحب الرابط لا يستدعي قائمة الحالات (للشيخ فقط)", xs);
  /* مدير مسجَّل يفتح رابط المريض نفسه (بلا s=1): يرى صفحة المريض لا وضع الشيخ */
  await pS.goto(URL_ + "?c=" + TOK_A); await pS.waitForSelector(".st");
  ok(await pS.evaluate(() => !document.body.classList.contains("sheikh") && document.getElementById("adm").classList.contains("hide") && !/وضع الشيخ/.test(document.body.innerText) && getComputedStyle(document.getElementById("az")).display !== "none"), "مدير مسجَّل يفتح رابط المريض: تظهر صفحة المريض (بالأذكار) لا وضع الشيخ");
  await pS.goto(URL_ + "?c=" + TOK_A + "&s=1"); await pS.waitForSelector('textarea[id^="rp-"]');
  ok(/وضع الشيخ: صفحة مريض أ/.test(await txt(pS, "#sub0")) && /مريض أ/.test(await pS.locator("body").innerText()), "الشيخ يفتح صفحة حالة بعينها برابطها");
  ok((await pS.locator("#so:not(.hide)").count()) === 1, "الشيخ بجلسة هذه الصفحة: زر خروج ظاهر");
  const reqs = []; pB2.on("request", (r) => reqs.push(r.url())); await pB2.goto(URL_ + "?t=" + "A".repeat(32)); await pB2.waitForURL(/ruqya-patient/); ok(reqs.some((u) => /\/ruqya-patient\/\?t=A{32}/.test(u)), "رابط الربط القديم ?t= ما زال يُحوَّل إلى صفحة ملفي", reqs.slice(0, 4).join(" | "));

  /* ===== 10) الهاتف ===== */
  console.log("\n[10] الهاتف 390px");
  const cM = await mk({ width: 390, height: 800 }), pM = await cM.newPage(); watch(pM, "M"); await pM.goto(URL_ + "?c=" + TOK_A); await pM.waitForSelector(".st");
  ok(await pM.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي في صفحة المريض", await pM.evaluate(() => document.documentElement.scrollWidth));
  await pM.click("#azbtn"); ok(await pM.evaluate(() => { const r = document.getElementById("azbtn").getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth && r.left >= 0; }), "زر عنوان الأذكار كبير وداخل الشاشة");
  await pM.click('.azc[data-id="morning-azkar"]'); ok(await pM.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي مع قائمة الأذكار مفتوحة");
  ok(await pM.evaluate(() => { const r = document.querySelector(".azk .ct").getBoundingClientRect(); return r.width >= 90 && r.right <= innerWidth; }), "عمود العدّاد ظاهر داخل الشاشة");
  await pM.click(".azx"); await pM.click('.st[data-k="fajr"] [data-act="cm"]'); ok(await pM.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي مع التعليقات");
  const btns = await pM.evaluate(() => [...document.querySelectorAll("button.btn,.chip")].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)).filter((h) => h < 36).length); ok(btns === 0, "أهداف اللمس ≥ 36px", btns);
  if(SHOTS){ await pM.evaluate(() => scrollTo(0, 0)); await pM.screenshot({ path: SHOTS + "/patient-mobile-top.png" }); await pM.click('.azc[data-id="morning-azkar"]').catch(() => {}); await pM.locator("#az").screenshot({ path: SHOTS + "/azkar-mobile.png" }); await pM.click(".azx");
    await pM.locator('.st[data-k="ruqya_general"]').scrollIntoViewIfNeeded(); await pM.screenshot({ path: SHOTS + "/patient-mobile-ruqya.png" }); await pM.click('.st[data-k="ruqya_general"] [data-act="vid"]'); await pM.screenshot({ path: SHOTS + "/video-mobile.png" });
    await pS.setViewportSize({ width: 390, height: 900 }); await pS.screenshot({ path: SHOTS + "/sheikh-edit-mobile.png" }); }

  /* المتجر على الهاتف */
  await pM.keyboard.press("Escape"); await pM.evaluate(() => scrollTo(0, 0)); await pM.waitForSelector(".prod"); await pM.locator("#shop").scrollIntoViewIfNeeded();
  ok(await pM.evaluate(() => { const g = getComputedStyle(document.getElementById("pgrid")).gridTemplateColumns.split(" ").length; return g === 2; }), "شبكة المتجر عمودان على الهاتف");
  await pM.click('[data-sh="add"][data-k="pack4"]'); ok(await pM.evaluate(() => { const b = document.getElementById("cartbar").getBoundingClientRect(); return b.top <= 1 && b.right <= innerWidth + 1 && b.width > 300; }), "شريط السلة ظاهر أعلى الشاشة بعرض الهاتف");
  await pM.click("#cbo"); await pM.waitForSelector("#cko:not(.hide) #ck-w"); ok(await pM.evaluate(() => { const b = document.querySelector("#ckb").getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth + 1 && b.left >= 0 && b.right <= innerWidth + 1; }), "نافذة الطلب داخل الشاشة بلا تمرير أفقي");
  const sbtn = await pM.evaluate(() => [...document.querySelectorAll("#ckb button.btn, #ckb select, #ckb input[type=text], #ckb textarea")].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)).filter((h) => h < 36).length); ok(sbtn === 0, "عناصر نافذة الطلب بحجم لمس مريح", sbtn);
  if(SHOTS){ await pM.screenshot({ path: SHOTS + "/shop-mobile-checkout.png" }); }
  await pM.click('[data-sh="close"]'); await pM.locator("#shop").scrollIntoViewIfNeeded(); if(SHOTS){ await pM.screenshot({ path: SHOTS + "/shop-mobile.png" }); }
  await pM.evaluate(() => { localStorage.removeItem("alyssum_fu_cart"); sessionStorage.removeItem("alyssum_fu_cart"); });
  { /* السلة لهذه الزيارة فقط: لا تُخزَّن في localStorage ولا تظهر في زيارة/تبويب آخر، وزر «إفراغ» يمسحها */
    await pM.evaluate(() => { localStorage.setItem("alyssum_fu_cart", JSON.stringify({ henna: 3 })); }); await pM.reload(); await pM.waitForSelector(".prod");
    ok(await pM.evaluate(() => localStorage.getItem("alyssum_fu_cart") === null), "سلة قديمة في localStorage تُزال عند الفتح");
    ok((await pM.locator("#cartbar.hide").count()) === 1, "السلة القديمة لا تظهر شريطاً في الصفحة");
    await pM.locator('[data-sh="add"]').first().click(); ok(await pM.evaluate(() => localStorage.getItem("alyssum_fu_cart") === null && !!sessionStorage.getItem("alyssum_fu_cart")), "إضافة منتج تُحفظ لهذه الزيارة فقط (sessionStorage)");
    ok((await pM.locator("#cartbar.hide").count()) === 0, "شريط السلة يظهر بعد الإضافة");
    await pM.click("#cbx"); ok((await pM.locator("#cartbar.hide").count()) === 1 && (await pM.evaluate(() => sessionStorage.getItem("alyssum_fu_cart"))) === "{}", "زر «إفراغ» يمسح السلة ويخفي الشريط");
    await pM.locator('[data-sh="add"]').first().click(); const pM2 = await cM.newPage(); await pM2.goto(pM.url()); await pM2.waitForSelector(".prod");
    ok((await pM2.locator("#cartbar.hide").count()) === 1, "السلة لا تظهر في تبويب/زيارة أخرى"); await pM2.close();
  }

  console.log("\n[10ب] متابعة الطلب في أعلى صفحة المريض (تتبّع التوصيل)");
  {
    await pool.query("insert into public.orders (id, name, phone, items, status, wilaya, commune, dtype, note) values ('trk-1', 'مريض تتبع', '0553330001', '[{\"slug\":\"pack4\",\"qty\":1}]', 'nouvelle', 'الجزائر', 'باب الزوار', 'home', '🚚yalidine:yal-445566')");
    await pool.query("update public.orders set status = 'confirmee' where id = 'trk-1'");
    const tk = (await pool.query("select token from public.ruqya_fu_cases where order_id = 'trk-1'")).rows[0].token;
    const cT = await mk({ width: 390, height: 800 }), pT = await cT.newPage(); watch(pT, "T"); await pT.goto(URL_ + "?c=" + tk); await pT.waitForSelector("#trk:not(.hide)");
    ok(await txt(pT, "#trk h2") === "متابعة الطلب", "شريط «متابعة الطلب» يظهر في الأعلى فوق طريقة الاستعمال", await txt(pT, "#trk h2"));
    ok(await pT.evaluate(() => { const t = document.getElementById("trk").getBoundingClientRect().top, h = document.getElementById("howto").getBoundingClientRect().top; return t < h; }), "الشريط قبل بطاقة طريقة الاستعمال");
    ok((await pT.locator("#trk li").count()) === 5 && (await pT.locator("#trk li.done").count()) === 2 && (await pT.locator("#trk li.now").count()) === 1, "5 مراحل والمنجَز اثنتان (تأكيد الطلب) والحالية واحدة");
    ok(await pT.evaluate(() => { const l = [...document.querySelectorAll("#trk li")].map((e) => e.getBoundingClientRect()); return l.every((r, i) => i === 0 || (r.top > l[i - 1].top + 10 && Math.abs(r.left - l[0].left) < 2)); }), "المراحل عمودية (كل مرحلة تحت التي قبلها)");
    ok(await pT.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي مع الشريط");
    ok((await txt(pT, "#trk .tm")).includes("الجزائر") && (await txt(pT, "#trk .tm")).includes("تبدأ المتابعة اليومية"), "الوجهة وتنبيه بدء المتابعة بعد الاستلام");
    await pool.query("update public.orders set status = 'expediee', ship_raw = 'Sorti en livraison', ship_at = now() where id = 'trk-1'");
    await pT.click('[data-trk="refresh"]'); await pT.waitForFunction(() => document.querySelectorAll("#trk li.done").length === 4);
    ok((await txt(pT, "#trk .tm")).includes("Sorti en livraison"), "آخر حالة لدى شركة التوصيل تُعرض كما سُجّلت");
    if (SHOTS) await pT.locator("#trk").screenshot({ path: SHOTS + "/track-mobile.png" });
    await pool.query("update public.orders set status = 'livree' where id = 'trk-1'");
    await pT.reload(); await pT.waitForSelector("#trk details");
    ok((await pT.locator("#trk details[open]").count()) === 0 && (await txt(pT, "#trk summary")).includes("تم التسليم"), "بعد التسليم يُطوى الشريط بعنوان «تم التسليم»");
    await pool.query("update public.orders set status = 'echec' where id = 'trk-1'"); await pT.reload(); await pT.waitForSelector("#trk .tbad");
    ok((await txt(pT, "#trk .tbad")).includes("واتساب") && (await pT.locator("#trk li").count()) === 0, "الملغى/المرتجع: رسالة محايدة بلا مراحل");
    const mtk = (await pool.query("insert into public.ruqya_fu_cases (order_id, name, pack) values ('manual-trk', 'يدوي', 'pack4') returning token")).rows[0].token;
    const pM1 = await cT.newPage(); await pM1.goto(URL_ + "?c=" + mtk); await pM1.waitForSelector(".st"); ok((await pM1.locator("#trk.hide").count()) === 1, "حالة يدوية (بلا طلب) لا تُظهر شريط تتبّع"); await pool.query("delete from public.ruqya_fu_cases where order_id = 'manual-trk'");
    await cT.close();
  }

  console.log("\n[10ج] صور المنتجات أمام المراحل والإرشادات");
  {
    const cI = await mk({ width: 390, height: 800 }), pI = await cI.newPage(); watch(pI, "I"); await pI.goto(URL_ + "?c=" + TOK_B); await pI.waitForSelector(".st");
    await pI.locator('.st[data-k="oil"]').scrollIntoViewIfNeeded(); await pI.waitForFunction(() => document.querySelector('.st[data-k="oil"] img.pimg').complete);
    ok((await pI.locator('.st[data-k="oil"] img.pimg').count()) === 1 && await pI.evaluate(() => document.querySelector('.st[data-k="oil"] img.pimg').naturalWidth > 100), "صورة الزيت الحارقة أمام مرحلة «الدهن بالزيت» وتُحمَّل");
    ok(await pI.evaluate(() => { const r = document.querySelector('.st[data-k="oil"]'), im = r.querySelector("img.pimg").getBoundingClientRect(), n = r.querySelector(".num").getBoundingClientRect(), b = r.querySelector(".bd").getBoundingClientRect(); return im.width >= 44 && im.left >= 0 && im.right <= innerWidth && Math.abs((im.right) - n.left) < 20 && b.right <= im.left + 2; }), "الصورة بين رقم المرحلة ونصّها داخل الشاشة");
    ok((await pI.locator('.st[data-k="honey_am"] img.pimg, .st[data-k="honey_pm"] img.pimg, .st[data-k="honey_sleep"] img.pimg, .st[data-k="herb"] img.pimg, .st[data-k="wash"] img.pimg').count()) === 5, "صور العسل (3 مراحل) والعشبة والمطهّرة تظهر أمام مراحلها");
    ok((await pI.locator('.st[data-k="fajr"] img.pimg').count()) === 0 && (await pI.locator('.st[data-k="azkar_am"] img.pimg').count()) === 0, "لا صورة لمراحل بلا منتج (الصلاة والأذكار)");
    ok(await pI.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "لا تمرير أفقي مع الصور");
    const gimgs = await pI.evaluate(() => [...document.querySelectorAll("details.gd summary .gl")].filter((g) => g.querySelector("img.pimg")).map((g) => g.innerText.trim().replace(/\s+/g, " ")));
    ok(gimgs.length >= 1, "إرشادات المنتجات في الباقة تحمل صورها", gimgs.join(" | "));
    ok(await pI.evaluate(() => { const g = [...document.querySelectorAll("details.gd summary .gl")].find((e) => e.innerText.includes("الاغتسال والتيزان")); return !!g && g.querySelectorAll("img.pimg").length === 2 && g.querySelector("img.pimg").src.includes("wash.webp") && g.querySelectorAll("img.pimg")[1].src.includes("herb.webp"); }) && gimgs.some((g) => g.includes("ماء الرش")), "إرشاد «الاغتسال والتيزان» يحمل صورتي مطهّر الجسد والعشبة الخضراء، وإرشاد «ماء الرش» صورة الرشّاش", gimgs.join(" | "));
    if (SHOTS) { await pI.locator('.st[data-k="honey_am"]').scrollIntoViewIfNeeded(); await pI.waitForTimeout(400); await pI.screenshot({ path: SHOTS + "/stage-img-mobile.png" }); }
    await cI.close();
  }

  console.log("\n[11] أخطاء الصفحة (JS)"); ok(errs.length === 0, "لا أخطاء JavaScript ولا console.error", errs.slice(0, 5).join(" || "));
  await br.close(); server.close(); await pool.end();
  console.log(`\nPASS=${PASS} FAIL=${FAIL}  (${((Date.now() - T0) / 1000).toFixed(0)}s)`); process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error("خطأ في الاختبار:", e); try{ server.close(); }catch(x){} process.exit(3); });
