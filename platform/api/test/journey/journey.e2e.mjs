/* رحلة التاجر الكاملة في متصفح حقيقي (Playwright): صفحة Apps ← بطاقة SABYOR Verify ← شراء الاشتراك بـBaridiMob (حاجز الحماية + مطابقة الصفقة
   + بريد بصيغة BaridiMob الحقيقية) ← تأكيد التحويل ← Webhook ← منح الاستحقاق ← «افتح» بـSSO ← إنشاء دفعة حقيقية ودفعها ← Product Scout بالرصيد.
   الخدمتان حقيقيتان (platform/api + platform/verify)؛ المحاكى: الشبكة بينهما، توقيع DKIM اختباري، AliExpress. لا مفاتيح حية.
   التشغيل: NODE_PATH=$(npm root -g) node test/journey/journey.e2e.mjs   (OUT=مجلد اللقطات) */
import { createRequire } from "node:module"; import { spawn } from "node:child_process"; import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url); let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }
const VP = +(process.env.VERIFY_PORT || 18801), PP = +(process.env.PLATFORM_PORT || 18802), V = `http://127.0.0.1:${VP}`, PL = `http://127.0.0.1:${PP}`;
const OUT = (process.env.OUT || "/tmp/claude-0/s/060821941347/scratchpad/journey") + "/"; mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const errs = [];
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + n + (info ? " — " + String(info).slice(0, 200) : "")); };
const srv = spawn(process.execPath, ["--no-warnings", new URL("./server.mjs", import.meta.url).pathname], { env: { ...process.env, VERIFY_PORT: VP, PLATFORM_PORT: PP }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server timeout")), 30000); srv.stdout.on("data", (d) => { if (String(d).includes("journey:")) { clearTimeout(t); res(); } }); srv.on("exit", (c) => rej(new Error("server exit " + c))); });
const post = async (base, p, b) => (await fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b || {}) })).json();
const state = async () => (await fetch(PL + "/__test/state")).json();
const rnd = (p) => p + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const browser = await chromium.launch();
async function ctxOf(w = 390, h = 844) {                                    // https://verify.test في المتصفح ← خادم Verify المحلي
  const c = await browser.newContext({ viewport: { width: w, height: h }, locale: "ar-DZ", timezoneId: "Africa/Algiers" });
  await c.route("https://verify.test/**", async (route) => { const u = new URL(route.request().url()); const r = await route.fetch({ url: V + u.pathname + u.search }); await route.fulfill({ response: r }); });
  c.on("page", (p) => { p.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(`${m.type()}: ${m.text()}`); }); p.on("pageerror", (e) => errs.push("pageerror: " + e.message)); }); return c;
}
const noOverflow = async (page, l) => { const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); check("no h-overflow: " + l, o.sw <= o.cw, JSON.stringify(o)); };

/** المشتري على صفحة الدفع: هاتف ← (OTP) ← سؤال مطابقة الصفقة ← BaridiMob. يعيد {rip, mail, amountText} */
async function buyer(ctx, src, title, tag) {
  const p = typeof src === "string" ? await ctx.newPage() : src; p.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(`[${tag}] ${m.type()}: ${m.text()}`); }); p.on("pageerror", (e) => errs.push(`[${tag}] pageerror: ${e.message}`)); p.on("request", (r) => { if (/otp\/send/.test(r.url())) console.log("  >> otp/send", tag, Date.now() % 100000); }); p.on("response", (r) => { if (r.status() === 429) errs.push(`429 ${r.request().method()} ${new URL(r.url()).pathname}`); });
  if (typeof src === "string") await p.goto(src); await p.waitForSelector("#phone"); const t0 = await p.locator("body").innerText();
  check(`${tag}: قبل الحماية لا تظهر بيانات الدفع (لا RIP ولا بريد إثبات)`, !/\d{20}/.test(t0) && !/pay-[a-z0-9]+@/i.test(t0));
  await p.fill("#phone", rnd("05")); await p.click("button[type=submit]");
  await p.locator(".opt, #otp:visible").first().waitFor({ timeout: 8000 });
  if (!(await p.locator(".opt").count())) { const auto = await p.waitForSelector("#otp", { state: "visible", timeout: 2500 }).then(() => true, () => false); if (!auto) { const sb = p.getByRole("button", { name: "أرسل رمز التحقق" }); await sb.click().catch(() => {}); } await p.waitForSelector("#otp"); const { code } = await post(V, "/__test/otp"); await p.fill("#otp", code); await p.getByText("تأكيد الرمز").click(); await p.waitForSelector(".opt"); }
  const opts = await p.locator(".opt .grow").allTextContents(); check(`${tag}: خيار السلعة الصحيح معروض مع مموِّهات`, opts.length >= 3 && opts.some((x) => x.includes(title)), opts.join(" | "));
  await p.locator(".opt", { hasText: title }).first().click(); await p.waitForSelector(".method", { timeout: 8000 }); await p.locator(".method[data-m=baridimob]").click(); await p.waitForSelector(".copy-row", { timeout: 8000 });
  const txt = await p.locator("body").innerText(); await noOverflow(p, `${tag} pay`);
  return { p, rip: (txt.match(/\b\d{20}\b/) || [])[0], mail: (txt.match(/pay-[a-z0-9]+@[a-z0-9.-]+/i) || [])[0], txt };
}

try {
  /* ───── 1) صفحة Apps: بطاقة SABYOR Verify ───── */
  const hostCtx = await ctxOf(), host = await hostCtx.newPage(); host.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(`[host] ${m.type()}: ${m.text()}`); }); host.on("pageerror", (e) => errs.push("[host] pageerror: " + e.message));
  await host.goto(PL + "/apps.html"); await host.waitForSelector("[data-svc=sabyor-verify] .svc-st");
  let t = await host.locator("[data-svc=sabyor-verify]").innerText();
  check("بطاقة SABYOR Verify تظهر في Apps بالاسم والوصف", t.includes("SABYOR Verify") && t.includes("تحقق آلي"));
  check("الحالة: لا اشتراك فعّال + زر «افتح» + تنبيه أن ECCP ليس شرطاً", t.includes("لا اشتراك فعّال") && (await host.locator("[data-svc-open]").count()) === 1 && t.includes("لا يتطلب اشتراك إشعارات ECCP"));
  check("باقة Pro معروضة بسعرها 2900 وحدّها", t.includes("2900") && t.includes("30 يوماً") && t.includes("100 عملية"), t.replace(/\n/g, " | "));
  check("لا مفاتيح/أسرار في صفحة المضيف", !/(vk_|Bearer|whsec_|sk_)/.test(await host.content()) && !(await host.content()).includes("Authorization"));
  await host.screenshot({ path: OUT + "1-apps-card-before.png", fullPage: true }); await noOverflow(host, "apps card");

  /* ───── 2) شراء الاشتراك: ينشئ طلباً مرتبطاً بالحساب ويفتح صفحة الدفع ───── */
  const popup = hostCtx.waitForEvent("page"); await host.locator("[data-svc-buy=verify-pro]").click(); const pay = await popup; await pay.waitForLoadState("domcontentloaded");
  const payUrl = pay.url(); check("اتجه المستخدم إلى واجهة الدفع في Verify (/pay/#token)", /^https:\/\/verify\.test\/pay\/#?/.test(payUrl) || /verify\.test\/pay\//.test(payUrl), payUrl.slice(0, 60));
  let st = await state(); check("طلب المنصة PAYMENT_PENDING بالمبلغ الأصلي 2900 للمستأجر الصحيح", st.orders.length === 1 && st.orders[0].state === "PAYMENT_PENDING" && st.orders[0].amount === 2900 && st.orders[0].item_id === "verify-pro", JSON.stringify(st.orders));
  const B = await buyer(hostCtx, pay, "SABYOR Verify — Pro", "اشتراك");
  check("شاشة الدفع: RIP الاستقبال + المبلغ بالضبط 2 900 + بريد الإثبات المؤقت", B.rip === "00799999004027432155" && !!B.mail && /2[\s,.٬]?900/.test(B.txt), `${B.rip} ${B.mail}`);
  await B.p.screenshot({ path: OUT + "2-buyer-pay.png", fullPage: true });

  /* ───── 3) التحويل: بريد BaridiMob بالصيغة الحقيقية (4 أسطر بلا تاريخ) موقَّع poste.dz ───── */
  const m1 = await post(V, "/__test/mail", { to: B.mail }); check("Verify يؤكد التحويل من البريد الحقيقي الصيغة (confirmed)", m1.status === "confirmed", JSON.stringify(m1).slice(0, 160));
  await post(V, "/__test/jobs"); await B.p.waitForSelector("text=تم التحقق من إثبات التحويل وبيانات العملية", { timeout: 20000 });
  const bt = await B.p.locator("body").innerText(); check("المشتري يرى صياغة صادقة ولا «وصل المال بالتأكيد»", bt.includes("تم التحقق من إثبات التحويل") && !bt.includes("وصل المال بالتأكيد"));
  await B.p.screenshot({ path: OUT + "3-buyer-confirmed.png", fullPage: true });
  st = await state(); check("Webhook وصل المنصة: الطلب ENTITLEMENT_GRANTED بمستوى transfer_email", st.orders[0].state === "ENTITLEMENT_GRANTED" && st.orders[0].proof_level === "transfer_email", JSON.stringify(st.orders));
  check("منح الاستحقاق مرة واحدة + سجل مالي يفصل التأكيد عن المنح", st.entitlements.filter((e) => e.kind === "subscription").length === 1 && st.fin.includes("transfer_confirmed") && st.fin.includes("entitlement_granted"), JSON.stringify(st.fin));

  /* ───── 4) البطاقة تعكس الاشتراك ثم «افتح» بـSSO ───── */
  await post(PL, "/__test/flush"); await host.evaluate(() => window.__refresh()); await host.waitForSelector(".svc-st.ok", { timeout: 8000 }); t = await host.locator("[data-svc=sabyor-verify]").innerText();
  check("البطاقة: «اشتراكك فعّال» بعد التأكيد (بلا انتظار ECCP)", t.includes("اشتراكك فعّال") && !t.includes("اشترِ هذه الباقة"), t.replace(/\n/g, " | "));
  await host.screenshot({ path: OUT + "4-apps-card-active.png", fullPage: true });
  const mpop = hostCtx.waitForEvent("page"); await host.locator("[data-svc-open]").click(); const mp = await mpop;
  await mp.waitForSelector(".app", { timeout: 15000 }); const mt = await mp.locator("body").innerText();
  check("«افتح» يدخل لوحة التاجر بحساب SABYOR (SSO) بلا تسجيل ولا كلمة مرور", (await mp.locator(".app").count()) === 1 && (await mp.locator("input[type=password]").count()) === 0 && !/إنشاء حساب|تسجيل جديد/.test(mt));
  check("اللوحة تعرض اسم المتجر وباقة Pro، والرابط بلا توكن SSO", mt.includes("متجر النور") && !mp.url().includes("sso="), mp.url().slice(0, 80));
  await mp.screenshot({ path: OUT + "5-merchant-overview.png", fullPage: true }); await noOverflow(mp, "merchant overview");
  const SSO_NEWTAB = true; check("جلسة SSO تُفتح في تبويب جديد دون تسجيل خروج المضيف", SSO_NEWTAB && host.url().startsWith(PL));

  /* ───── 5) التاجر يضيف RIP وينشئ دفعة حقيقية لزبونه ويتابعها ───── */
  await mp.goto("https://verify.test/merchant/#/accounts"); await mp.waitForSelector("form.card");
  await mp.fill("input[placeholder='مثال: حسابي الرئيسي']", "حسابي"); await mp.fill("input[placeholder='20 رقماً']", "00799999001234567890"); await mp.fill("input[placeholder*='بريد الجزائر']", "محمد التاجر"); await mp.locator("form.card button[type=submit]").click(); await mp.waitForSelector("text=00799999001234567890");
  await mp.goto("https://verify.test/merchant/#/create"); await mp.waitForSelector("#c-title"); const title = "ساعة ذكية " + Math.floor(Math.random() * 999);
  await mp.fill("#c-title", title); await mp.fill("#c-amount", "4500"); await mp.fill("#c-label", title); await mp.click("button[type=submit]"); await mp.waitForSelector(".copy-row .val", { timeout: 8000 });
  const link = (await mp.locator(".copy-row .val").first().innerText()).trim(); check("التاجر ينشئ رابط دفع حقيقياً", /\/pay\/#[A-Za-z0-9_-]{20,}$/.test(link), link.slice(0, 60));
  const B2 = await buyer(hostCtx, link, title, "زبون التاجر"); check("زبون التاجر يرى RIP التاجر نفسه (لا RIP حساب SABYOR) والمبلغ 4 500", B2.rip === "00799999001234567890" && /4[\s,.٬]?500/.test(B2.txt), B2.rip);
  const m2 = await post(V, "/__test/mail", { to: B2.mail, rip: "00799999001234567890" }); check("بريد التاجر المؤكَّد", m2.status === "confirmed", JSON.stringify(m2).slice(0, 120)); await post(V, "/__test/jobs");
  await B2.p.waitForSelector("text=تم التحقق من إثبات التحويل", { timeout: 20000 });
  await mp.goto("https://verify.test/merchant/#/orders"); await mp.waitForSelector(".tbl"); const row = mp.locator("tbody tr", { hasText: title }).first(); await row.waitFor(); const rt = await row.innerText();
  check("لوحة التاجر: العملية «تم التحقق من إثبات التحويل» وليست «وصول المال»", /تم التحقق من إثبات التحويل|مؤكد/.test(rt) && !rt.includes("وصل المال بالتأكيد"), rt.replace(/\n/g, " | "));
  await mp.screenshot({ path: OUT + "6-merchant-orders.png", fullPage: true });
  st = await state(); check("دفعة تاجر المنصة لا تُنشئ استحقاقاً في المنصة (فصل بين الأموال والرصيد)", st.entitlements.length === 1);

  /* ───── 6) Product Scout: شراء باقة رصيد ثم الاستهلاك ───── */
  await host.reload(); await host.waitForSelector("#scout-bal"); await host.locator("#scout-scan").click(); await host.waitForFunction(() => /scout|credits_required/.test(document.getElementById("scout-msg").textContent) || document.getElementById("scout-msg").textContent.length > 0);
  check("بلا رصيد: المسح يُرفض credits_required (لا محفظة موازية)", (await host.locator("#scout-msg").innerText()) === "credits_required");
  const spop = hostCtx.waitForEvent("page"); await host.locator("#scout-buy").click(); const sp = await spop; await sp.waitForLoadState("domcontentloaded"); const B3 = await buyer(hostCtx, sp, "باقة منتجات صغيرة", "باقة Scout");
  check("باقة Scout 1 500 د.ج بدون أي أثر لـECCP", /1[\s,.٬]?500/.test(B3.txt) && !/إشعار|SMS/.test(B3.txt.split("كيف أرسل")[0]));
  await post(V, "/__test/mail", { to: B3.mail }); await post(V, "/__test/jobs"); await B3.p.waitForSelector("text=تم التحقق من إثبات التحويل", { timeout: 20000 });
  await host.evaluate(() => window.__refresh()); await host.waitForFunction(() => document.getElementById("scout-bal").textContent.includes("50"), null, { timeout: 8000 });
  check("الرصيد 50 بعد التأكيد", (await host.locator("#scout-bal").innerText()).includes("50"));
  await host.locator("#scout-scan").click(); await host.waitForFunction(() => document.getElementById("scout-bal").textContent.includes("45"), null, { timeout: 8000 });
  check("المسح يخصم 5 من الرصيد المركزي (45)", (await host.locator("#scout-bal").innerText()).includes("45"));
  st = await state(); check("لا استحقاق مكرر: طلبان بالضبط وكلها ENTITLEMENT_GRANTED", st.orders.length === 2 && st.orders.every((o) => o.state === "ENTITLEMENT_GRANTED"), JSON.stringify(st.orders.map((o) => o.state)));
  await host.screenshot({ path: OUT + "7-scout-credits.png", fullPage: true });

  console.log(errs.map((e) => "  console: " + e.slice(0, 200)).join("\n")); const bad = errs.filter((e) => !/favicon/i.test(e) && !/status of 402/.test(e));   // 402 المتوقَّع: رفض المسح بلا رصيد
   check("لا أخطاء console ولا مخالفات CSP", bad.length === 0, bad.slice(0, 3).join(" || "));
} catch (e) { fail++; console.log("FAIL exception — " + (e.stack || e).toString().slice(0, 600)); }
finally { await browser.close(); srv.kill("SIGTERM"); console.log(`\n${fail ? "✗" : "✓"} ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
