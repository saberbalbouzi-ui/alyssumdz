/* اختبار الصور المتجاوبة في مُصيِّر المطوّر (PB.imgR): بلا سجلّ imv ⇒ المخرج كما كان؛ مع السجلّ ⇒ srcset وأبعاد وأول صورة بأولوية؛ إيقاف الصفحة/القماش ⇒ كما كان.
   NODE_PATH=/opt/node-tools/node_modules node scripts/test-pb-imgopt.js */
const path = require("path"), fs = require("fs"), { chromium } = require("playwright"); let fails = 0;
const ok = (n, c, x) => { if (!c) { fails++; console.log("✗", n, x === undefined ? "" : JSON.stringify(x).slice(0, 300)); } else console.log("✓", n); };
const code = fs.readFileSync(path.join(__dirname, "pagebuilder.js"), "utf8");
(async () => {
  const br = await chromium.launch(), p = await br.newPage(); await p.goto("about:blank");
  const r = await p.evaluate(c => {
    const PB = new Function(c + ";return PB;")(); const ctx = { base: "../../", site: { name: "x", domain: "x.com", wa: "1" }, products: [] };
    const mk = () => { const pg = PB.newPage("t", "t-1"); const I = n => PB.mkW("image", { src: "assets/img/pages/i" + n + ".webp", alt: "a" + n }); pg.sections = [PB.mkS([PB.mkC([I(1)])], {}), PB.mkS([PB.mkC([I(2), PB.mkW("gallery", { grid: true, gcols: 2, grows: 1, cells: ["assets/img/pages/g1.webp", "assets/img/pages/g2.webp"] })])], {})]; return pg; };
    const base = mk(), cl = o => JSON.parse(JSON.stringify(o));      // ‏uid عشوائي: كل المقارنات على نسخ من الصفحة نفسها
    const plain = PB.fullHtml(cl(base), Object.assign({}, ctx));
    const pg = cl(base); pg.imv = {}; ["i1", "i2", "g1", "g2"].forEach(n => pg.imv["assets/img/pages/" + n + ".webp"] = { v: 1, ow: 1600, oh: 1200, w: [480, 720, 960, 1280] });
    const opt = PB.fullHtml(cl(pg), Object.assign({}, ctx));
    const off = cl(pg); off.noImgOpt = true; const offH = PB.fullHtml(off, Object.assign({}, ctx));
    const edit = PB.fullHtml(cl(pg), Object.assign({ edit: true }, ctx)), editPlain = PB.fullHtml(cl(base), Object.assign({ edit: true }, ctx));
    return { plain, opt, offH, edit, editPlain, v: PB.imgVar("assets/img/pages/i1.webp", 480) };
  }, code);
  ok("بلا سجلّ: لا srcset ولا width/height", !/srcset=/.test(r.plain) && !/<img[^>]*\swidth="/.test(r.plain) && /loading="lazy"/.test(r.plain));
  ok("مع السجلّ: srcset بالمقاسات الأربعة + الأصل", /i1-w480\.webp 480w.*i1-w720\.webp 720w.*i1-w960\.webp 960w.*i1-w1280\.webp 1280w.*i1\.webp 1600w/.test(r.opt));
  ok("مع السجلّ: width/height من الأبعاد الأصلية", /width="1600" height="1200"/.test(r.opt));
  ok("أول صورة بأولوية عالية وبلا lazy", /<img[^>]*i1[^>]*fetchpriority="high"/.test(r.opt) && !/<img[^>]*i1[^>]*loading="lazy"/.test(r.opt));
  ok("بقية الصور lazy", /<img[^>]*i2[^>]*loading="lazy"/.test(r.opt));
  ok("المعرض يستعمل srcset أيضاً", /g1-w480\.webp 480w/.test(r.opt));
  ok("إيقاف الصفحة (noImgOpt) ⇒ مطابق تماماً لما قبل التحسين", r.offH === r.plain);
  ok("قماش التحرير ⇒ لا تغيير", r.edit === r.editPlain && !/srcset=/.test(r.edit));
  ok("اسم النسخة بلا نقطتين (توافق خادم PHP)", r.v === "assets/img/pages/i1-w480.webp");
  await br.close(); console.log(fails ? "فشل " + fails : "نجح كل شيء"); process.exit(fails ? 1 : 0);
})();
