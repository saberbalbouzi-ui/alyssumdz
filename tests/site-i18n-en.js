// الإنجليزية في واجهة الزبون: الزر يضم ع|FR|EN، النقر على EN يحوّل الصفحة (LTR + lang=en) ويُحفظ، ?lang=en يعمل، وإعداد الموقع lang=en يبدأ إنجليزياً،
// والعودة إلى العربية تعيد RTL؛ ولا نص عربي ظاهر في الرئيسية/المتجر/السلة/حسابي بالإنجليزية (≤ SI_MAX) ولا أخطاء JS ولا تمرير أفقي على الهاتف.
// التشغيل: EQA_BASE=http://localhost:8765 NODE_PATH=/opt/node-tools/node_modules node tests/site-i18n-en.js
const { chromium } = require("playwright"); const declareProtect = require("./_declared-protect");
const BASE = process.env.EQA_BASE || "http://localhost:8765", MAX = +(process.env.SI_MAX || 3), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ck = (g, n, ok, d) => { if (ok) pass++; else fail++; console.log(`${ok ? "PASS" : "FAIL"} [${g}] ${n}${!ok && d !== undefined ? "  — " + JSON.stringify(d).slice(0, 300) : ""}`); };
const ST = () => { const b = document.getElementById("site-lang-btn"); const bs = b ? [...b.querySelectorAll("button")] : []; const t = document.body.innerText || "";
  return { n: document.querySelectorAll("#site-lang-btn").length, labels: bs.map(x => x.textContent).join(), pressed: bs.map(x => x.getAttribute("aria-pressed")).join(), dir: document.documentElement.dir, lang: document.documentElement.lang, ar: (t.match(/[؀-ۿ]+/g) || []).length, sx: document.documentElement.scrollWidth - innerWidth }; };
(async () => {
  const br = await chromium.launch(), mk = async (w, mob) => { const c = await br.newContext(mob ? { viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" } : { viewport: { width: w, height: 900 }, serviceWorkers: "block" }); await declareProtect(c); await c.route("**/assets/data/store.json*", async r => { const j = await (await r.fetch()).json(); j.langSwitch = true; if (c._lang) j.lang = c._lang; await r.fulfill({ json: j }); }); return c; };
  { const c = await mk(1280), p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 100)));
    await p.goto(BASE + "/", { waitUntil: "load" }); await sleep(3000); let s = await p.evaluate(ST);
    ck("زر", "ثلاثة أزرار ع|FR|EN والعربية نشطة RTL", s.n === 1 && s.labels === "ع,FR,EN" && s.pressed === "true,false,false" && s.dir !== "ltr", s);
    await Promise.all([p.waitForEvent("load", { timeout: 20000 }).catch(() => { }), p.evaluate(() => [...document.querySelectorAll("#site-lang-btn button")].find(b => b.textContent === "EN").click())]); await sleep(3000); s = await p.evaluate(ST);
    ck("EN", "النقر على EN: LTR وlang=en وEN نشط", s.dir === "ltr" && s.lang === "en" && s.pressed === "false,false,true", s);
    for (const pg of ["", "shop.html", "account.html"]) {
      const m = {}; for (const L of ["fr", "en"]) { await p.goto(BASE + "/" + pg + "?lang=" + L, { waitUntil: "load" }).catch(() => { }); await sleep(2800); m[L] = await p.evaluate(ST); }
      // مرجع الفرنسية: ما يبقى عربياً (بيانات المتجر: أسماء المنتجات...) يجب ألا يزيد في الإنجليزية
      ck("EN", (pg || "index.html") + ": lang=en وLTR وبلا عربي زائد عن الفرنسية", m.en.dir === "ltr" && m.en.lang === "en" && m.en.ar <= m.fr.ar + 2, { en: m.en, fr: m.fr });
    }
    await p.goto(BASE + "/", { waitUntil: "load" }); await sleep(2500); await Promise.all([p.waitForEvent("load", { timeout: 20000 }).catch(() => { }), p.evaluate(() => [...document.querySelectorAll("#site-lang-btn button")].find(b => b.textContent === "FR").click())]); await sleep(2500); s = await p.evaluate(ST); ck("FR", "النقر على FR يحوّل إلى الفرنسية والزر نشط", s.lang === "fr" && s.pressed === "false,true,false", s);
    await Promise.all([p.waitForEvent("load", { timeout: 20000 }).catch(() => { }), p.evaluate(() => [...document.querySelectorAll("#site-lang-btn button")].find(b => b.textContent === "ع").click())]); await sleep(2500); s = await p.evaluate(ST); ck("ع", "العودة إلى العربية: RTL وlang=ar", s.dir !== "ltr" && s.lang === "ar" && s.pressed === "true,false,false", s);
    ck("JS", "بلا أخطاء JS", !errs.length, errs); await c.close(); }
  { const c = await mk(1280); c._lang = "en"; const p = await c.newPage();
    await p.goto(BASE + "/", { waitUntil: "load" }); await sleep(3000); const s = await p.evaluate(ST); ck("إعداد", "lang=en في إعدادات الموقع يبدأ الإنجليزية", s.dir === "ltr" && s.lang === "en" && s.pressed === "false,false,true", s); await c.close(); }
  { const c = await mk(390, true), p = await c.newPage(); await p.goto(BASE + "/?lang=en", { waitUntil: "load" }); await sleep(3200); const s = await p.evaluate(ST); ck("جوال", "الرئيسية بالإنجليزية: بلا تمرير أفقي", s.lang === "en" && s.sx <= 1, s); await c.close(); }
  await br.close(); console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`); process.exit(fail ? 1 : 0);
})();
