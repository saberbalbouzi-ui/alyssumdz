// المرحلة 1-3: فحص صفحة SDP في متصفح حقيقي (بلا أي طلب كتابة خارجي)
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = "/home/user/alyssumdz/.claude/worktrees/agent-a26c94f202e244703/platform/docs/reports/merchant-journey";
const BASE = "http://127.0.0.1:8792/lp/saber-digital-pro/";
(async () => {
  const b = await chromium.launch();
  const res = {};
  for (const lang of ["", "fr/", "ar/"]) {
    const key = lang ? lang.replace("/", "") : "en";
    for (const [vn, vp] of [["m", { width: 390, height: 844 }], ["d", { width: 1280, height: 800 }]]) {
      const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 });
      const pg = await ctx.newPage();
      const reqs = [];
      pg.on("request", r => { if (!r.url().startsWith("http://127.0.0.1")) reqs.push(r.method() + " " + r.url().slice(0, 100)); });
      await pg.goto(BASE + lang, { waitUntil: "load" });
      if (vn === "m") { // افتح قائمة الجوال لعدّ كل الروابط
        const mb = await pg.$("button[aria-controls], .nav-toggle, [data-menu]"); if (mb) { try { await mb.click({ timeout: 1500 }); } catch (e) { } }
      }
      const info = await pg.evaluate(() => {
        const t = e => (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
        return {
          title: document.title,
          links: [...document.querySelectorAll("a[href]")].filter(a => !a.getAttribute("href").startsWith("#i-")).map(a => ({ t: t(a), h: a.getAttribute("href") })),
          buttons: [...document.querySelectorAll("button")].map(t),
          forms: [...document.querySelectorAll("form")].map(f => ({ action: f.getAttribute("action"), method: f.method, fields: [...f.elements].map(e => (e.type || e.tagName) + ":" + (e.name || e.id)).slice(0, 14) })),
          pw: document.querySelectorAll("input[type=password]").length,
          hasSupabaseRef: /supabase|auth\/v1|signUp|sign_up|oauth/i.test(document.documentElement.outerHTML)
        };
      });
      const re = /register|sign ?up|sign ?in|log ?in|account|create (a )?(store|shop|site)|start (a )?(store|shop)|merchant|admin|dashboard|inscri|connexion|compte|cr[ée]er (un )?(site|boutique)|حساب|تسجيل|دخول|إنشاء (متجر|موقع)|تاجر|لوحة/i;
      info.accountLike = [...info.links.filter(l => re.test(l.t + " " + l.h)), ...info.buttons.filter(x => re.test(x)).map(x => ({ t: x, h: "(button)" }))];
      info.externalRequests = reqs;
      res[key + "-" + vn] = info;
      if (key === "en" || vn === "m") await pg.screenshot({ path: `${OUT}/screens/01-sdp-${key}-${vn}.png`, fullPage: false });
      if (key === "en" && vn === "d") await pg.screenshot({ path: `${OUT}/screens/01-sdp-en-d-full.png`, fullPage: true });
      await ctx.close();
    }
  }
  // النموذج: ما الذي يحدث فعلياً عند الإرسال؟
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  const posts = [];
  pg.on("request", r => { if (r.method() !== "GET") posts.push(r.method() + " " + r.url()); });
  await pg.goto(BASE + "#contact", { waitUntil: "load" });
  const f = await pg.$("form");
  const names = await f.evaluate(fm => [...fm.elements].map(e => e.name || e.id));
  const fill = async (sel, v) => { const e = await pg.$(sel); if (e) { try { await e.fill(v); } catch (er) { } } };
  await pg.evaluate(() => { const s = document.querySelector("form select"); if (s && s.options.length > 1) s.selectedIndex = 1; });
  for (const n of names) {
    if (/name/i.test(n)) await fill(`[name="${n}"]`, "Test Merchant");
    else if (/mail/i.test(n)) await fill(`[name="${n}"]`, "merchant.test@example.invalid");
    else if (/brief|message|project|summary/i.test(n)) await fill(`[name="${n}"]`, "I want an online store for natural products.");
  }
  await pg.screenshot({ path: `${OUT}/screens/02-sdp-form-filled.png` });
  const sub = await pg.$("form button[type=submit], form [type=submit]"); if (sub) await sub.click();
  await pg.waitForTimeout(800);
  const after = await pg.evaluate(() => ({ text: (document.querySelector("form")?.closest("section")?.innerText || "").replace(/\s+/g, " ").slice(0, 600) }));
  await pg.screenshot({ path: `${OUT}/screens/02-sdp-form-submitted.png` });
  res.form = { names, nonGetRequestsAfterSubmit: posts, after };
  await b.close();
  fs.writeFileSync(OUT + "/evidence-a-sdp.json", JSON.stringify(res, null, 1));
  const sum = {};
  for (const k of Object.keys(res)) if (k !== "form") sum[k] = { links: res[k].links.length, forms: res[k].forms.length, pw: res[k].pw, supabaseRef: res[k].hasSupabaseRef, accountLike: res[k].accountLike, ext: res[k].externalRequests.length };
  console.log(JSON.stringify(sum, null, 1)); console.log(JSON.stringify(res.form, null, 1));
})();
