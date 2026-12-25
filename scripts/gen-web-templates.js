/* يولّد قوالب «موقع كامل» لنسخة web من مصدر HTML (scripts/web-templates/*.js) إلى أقسام المطوّر الحقيقية، بتحويل المحرّر نفسه (PBConvert):
     assets/pages/templates/<id>.json   (الرئيسية + pages[] للصفحات الأخرى)  +  thumbs/<id>.jpg  +  سطر في index.json
   التشغيل:  NODE_PATH=/opt/node-tools/node_modules node scripts/gen-web-templates.js [business ...] */
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright"), S = require("./lib/web-sandbox");
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ["business"];
(async () => {
  const W = await S.build("web", 9400 + Math.floor(Math.random() * 90), "", "", "genw");
  const browser = await chromium.launch(), { p } = await S.login(browser, W.base);
  await p.waitForTimeout(4000);
  await p.evaluate(() => Admin.tab("builder", [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'builder'")))); await p.waitForTimeout(2500);
  const tdir = path.join(S.root, "assets/pages/templates"); fs.mkdirSync(path.join(tdir, "thumbs"), { recursive: true });
  const idxP = path.join(tdir, "index.json"), idx = JSON.parse(fs.readFileSync(idxP, "utf8"));
  for (const id of ids) {
    const T = require("./web-templates/" + id + ".js"), out = {};
    for (const [key, def] of Object.entries(T.PAGES)) {
      out[key] = await p.evaluate(async ({ key, def }) => {
        const pg = await PBConvert.build("home", "", def.title, def.html);
        delete pg.origin; delete pg.shell; pg.slug = def.slug; pg.title = def.title; pg.header = false; pg.footer = false; pg.bg = "#ffffff";
        /* الهيدر مخصّص لهذه الصفحة وبلا سلة: القالب لا يرث هيدر الموقع المحفوظ (الذي قد يحمل زر السلة) */
        pg.sections.forEach(sec => (sec.cols || []).forEach(c => c.widgets.forEach(w => { if (w.type === "shdr") { w.set.hsite = ""; w.set.cart = false; w.set.wa = false; } })));
        if (key === "home") pg.sample = 1;
        if (key === "contact") {
          let done = false;
          for (const sec of pg.sections) for (const col of (sec.cols || [])) { const i = col.widgets.findIndex(w => w.type === "heading" && /أرسل لنا رسالة/.test(JSON.stringify(w.set))); if (i >= 0 && !done) { col.widgets.splice(i + 2, 0, PB.mkW("contact", { dest: "site", ok: "تم إرسال رسالتك، سنردّ عليك قريباً.", dzPhone: false, cd: 0 })); done = true; } }
          if (!done) throw new Error("لم أجد موضع نموذج الاتصال");
        }
        return JSON.parse(JSON.stringify(pg));
      }, { key, def });
      console.log(id, key, "sections:", out[key].sections.length, "css:", (out[key].css || "").length);
    }
    const home = out.home, tpl = Object.assign({}, home, { pages: ["about", "services", "contact"].map(k => ({ key: k, slug: T.PAGES[k].slug, title: T.PAGES[k].title, page: out[k] })) });
    fs.writeFileSync(path.join(tdir, id.startsWith("web-") ? id + ".json" : "web-" + id + ".json"), JSON.stringify(tpl));
    /* صورة مصغّرة للمكتبة من مصدر الرئيسية نفسه */
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } }), pg = await ctx.newPage();
    await pg.route("**/__t/home.html", r => r.fulfill({ contentType: "text/html; charset=utf-8", body: T.PAGES.home.html.replace("<head>", "<head><base href=\"" + W.base + "/\">") }));
    await pg.goto(W.base + "/__t/home.html"); await pg.waitForTimeout(1500);
    await pg.screenshot({ path: path.join(tdir, "thumbs", "web-" + id + ".jpg"), type: "jpeg", quality: 80, clip: { x: 0, y: 0, width: 1100, height: 760 } });
    await pg.screenshot({ path: path.join(tdir, "thumbs", "web-" + id + "-full.jpg"), type: "jpeg", quality: 72, fullPage: true }); await ctx.close();
    const row = { id: "web-" + id, cat: "store", fld: T.fld, n: T.title, d: T.desc, kind: "page", web: true, pages: tpl.pages.length };
    const at = idx.findIndex(x => x.id === row.id); if (at >= 0) idx[at] = row; else idx.push(row);      // في الآخر: ترتيب قوالب المتاجر في المقدمة مثبَّت باختبار NEXUS
  }
  fs.writeFileSync(idxP, JSON.stringify(idx, null, 1));
  console.log("errs", JSON.stringify(p.errs)); await browser.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
