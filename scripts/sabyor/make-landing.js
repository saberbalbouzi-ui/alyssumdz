/* يولّد HTML صفحة الهبوط التجريبية الحقيقية (scripts/sabyor/demo-src/landing.json) بمُصيِّر مطوّر الصفحات نفسه (PB.fullHtml) دون لوحة تحكم ودون أي بيانات متجر.
   تشغيل (يستدعيه make-landing-demo.py): NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/make-landing.js <خادم_المستودع> <مخرج.html>
   خادم المستودع: python3 -m http.server PORT من جذر المستودع (لتحميل scripts/pagebuilder.js). */
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
const HERE = __dirname, ROOT = path.join(HERE, "..", ".."), base = process.argv[2], out = process.argv[3];
if (!base || !out) { console.error("usage: make-landing.js <http://localhost:PORT> <out.html>"); process.exit(1); }
const page = JSON.parse(fs.readFileSync(path.join(HERE, "demo-src", "landing.json"), "utf8"));
const dataJs = fs.readFileSync(path.join(HERE, "demo", "assets", "js", "data.js"), "utf8");
const products = JSON.parse(/var PRODUCTS = (\[.*?\]);\n/s.exec(dataJs)[1]);
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto(base + "/scripts/sabyor/demo-src/blank.html"); await p.addScriptTag({ url: base + "/scripts/pagebuilder.js" });
  const html = await p.evaluate(({ pg, products }) => {
    pg = PB.migrate ? PB.migrate(pg) : pg; pg.demo = false;
    return PB.fullHtml(pg, { base: "", site: { name: "Sabyor Demo" }, products, path: "demo/landing.html", pageSlug: "nova-serum" });
  }, { pg: page, products });
  fs.writeFileSync(out, html); console.log("landing html", html.length, errs.length ? errs : "ok"); await b.close();
})();
