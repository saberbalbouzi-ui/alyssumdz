// المراحل 4–8 على متجر PHP معزول حقيقي (منفذ 8791): دخول المالك ← إنشاء موقع ← مكتبة القوالب ← معاينة ← تثبيت على الرئيسية ← المطوّر ← حفظ ونشر
const { open, OUT, STORE } = require("./lib");
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOTDIR = "/home/user/alyssumdz/.claude/worktrees/agent-a26c94f202e244703/dist/mj-store";
const sleep = ms => new Promise(r => setTimeout(r, ms));
function walk(dir, rel, out) { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n), r = rel ? rel + "/" + n : n; const st = fs.statSync(p); if (st.isDirectory()) { if (!/^api\/_data$/.test(r)) walk(p, r, out); } else out[r] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } return out; }
const R = { stages: {} };
const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 900)); };
(async () => {
  const { b, ctx, pg, external, errs } = await open({ state: "/tmp/mj-state.json", vp: { width: 1360, height: 900 } });
  const popups = []; ctx.on("page", pp => popups.push(pp.url())); const dialogs = []; pg.on("dialog", d => { dialogs.push(d.message().slice(0, 140).replace(/\n/g, " / ")); d.accept(); });
  const toasts = async () => pg.evaluate(() => [...document.querySelectorAll("#toast, .toast")].map(e => e.innerText).filter(Boolean));
  const snapA = walk(ROOTDIR, "", {});
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  // نوع المتجر إن ظهر
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2500 }); await sleep(1200); } catch (e) { }
  // ── المرحلة 4: الهوية والصلاحيات ──
  const ident = await pg.evaluate(async () => {
    const who = {}; try { who.role = Admin.role || Admin._role || (typeof ROLE !== "undefined" ? ROLE : null); } catch (e) { }
    try { const r = await fetch("api/index.php?r=me", { credentials: "include" }); who.me = (await r.text()).slice(0, 200); } catch (e) { who.meErr = String(e); }
    try { const r = await fetch("api/index.php?r=whoami", { credentials: "include" }); who.whoami = r.status + " " + (await r.text()).slice(0, 160); } catch (e) { }
    who.cfg = { BACKEND: CONFIG.BACKEND, SELLER: CONFIG.SELLER, SAAS_URL: CONFIG.SAAS_URL, PLATFORM_DOMAIN: CONFIG.PLATFORM_DOMAIN };
    who.cookies = document.cookie.split(";").map(s => s.trim().split("=")[0]).filter(Boolean);
    return who;
  });
  log("identity", ident);
  // طلب مباشر بلا جلسة (يجب أن يُرفض): تحقق أن الصلاحية حقيقية لا واجهة فقط
  const noAuth = await b.newContext(); const npg = await noAuth.newPage();
  const na = await npg.request.post(STORE + "/api/index.php?r=login", { data: { password: "x" } }).then(r => r.status()).catch(e => String(e));
  const na2 = await npg.request.get(STORE + "/api/index.php?r=orders").then(r => r.status() + " " + String(r.url()).slice(-30)).catch(e => String(e));
  log("noSessionChecks", { badLoginStatus: na, ordersWithoutSession: na2 }); await noAuth.close();
  await pg.screenshot({ path: OUT + "/screens/08-admin-home.png" });

  // ── المرحلة 5: إنشاء موقع جديد من داخل النظام ──
  await pg.evaluate(() => Admin.tab("store")); await sleep(2500);
  await pg.screenshot({ path: OUT + "/screens/09-my-sites.png" });
  try { await pg.locator("button", { hasText: "إنشاء موقع جديد" }).first().click({ timeout: 4000 }); await sleep(1500); } catch (e) { console.log("no new-site button"); }
  await pg.screenshot({ path: OUT + "/screens/09b-new-site-card.png" });
  const addInput = await pg.$("#stp-nw-n");
  let s5 = { hasAddCard: !!addInput };
  if (addInput) {
    await pg.fill("#stp-nw-n", "boutique-marchand-test"); await sleep(3500);
    s5.checkText = await pg.evaluate(() => (document.getElementById("stp-nw-res") || {}).innerText);
    await pg.screenshot({ path: OUT + "/screens/10-site-create-filled.png" });
    await pg.evaluate(() => AdminStores.createSite("platform")); await sleep(5000);
    s5.toasts = await toasts();
    s5.lsStores = await pg.evaluate(() => localStorage.getItem("alyssum_stores")); s5.saasClientOn = await pg.evaluate(() => !!(window.SaasClient && SaasClient.on())); s5.popups = popups.slice();
    await pg.screenshot({ path: OUT + "/screens/11-site-create-result.png" });
  }
  s5.externalAttempts = [...new Set(external)].filter(x => /supabase|example\.com|YOUR_PROJECT/.test(x)).slice(0, 8);
  log("stage5", s5);

  // ── المرحلة 6: مكتبة القوالب ← قالب متجر كامل ← معاينة ← تثبيت على الرئيسية ──
  await pg.evaluate(() => Admin.tab("builder")); await sleep(2500);
  await pg.screenshot({ path: OUT + "/screens/12-pages.png" });
  await pg.click("#pbx-nbtn"); await sleep(400);
  await pg.screenshot({ path: OUT + "/screens/13-new-menu.png" });
  await pg.locator("#pbx-nmenu button", { hasText: "استعمال قالب" }).click(); await sleep(2500);
  await pg.screenshot({ path: OUT + "/screens/14-tpl-tab.png" });
  await pg.locator("button:visible", { hasText: "مكتبة القوالب" }).first().click(); await sleep(3500);
  await pg.screenshot({ path: OUT + "/screens/15-library.png" });
  const cards = await pg.evaluate(() => [...document.querySelectorAll("#tl-lib .tl-c")].map(c => ({ n: c.querySelector(".ap-h b")?.innerText, full: !!c.querySelector(".tl-adv")?.innerText.includes("قالب كامل") })));
  log("libraryCards", { total: cards.length, full: cards.filter(c => c.full).length, firstFull: cards.filter(c => c.full).slice(0, 12).map(c => c.n) });
  const fl = await pg.evaluate(() => [...document.querySelectorAll("#tl-lib select, #tl-lib .tl-f button")].slice(0, 20).map(e => e.tagName + ":" + (e.id || e.className) + ":" + (e.innerText || "").slice(0, 30)));
  log("libraryFilters", fl);
  await ctx.storageState({ path: "/tmp/mj-state.json" });
  await b.close();
  fs.writeFileSync(OUT + "/evidence-b-partial.json", JSON.stringify(R, null, 1));
  console.log("dialogs:", dialogs); console.log("ext:", [...new Set(external)].slice(0, 10)); console.log("errs:", errs.slice(0, 6));
})();
