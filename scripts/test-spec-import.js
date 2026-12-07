/* اختبار «من رابط منتج» في «تصميم بطبقات»: تحليل HTML نقي + تدفق الواجهة (جلب الصفحة والصورة والنموذج مُحاكاة).
   تشغيل: python3 -m http.server 8765 & ثم NODE_PATH=/opt/node-tools/node_modules node scripts/test-spec-import.js */
const { chromium } = require("playwright");
let ok = 0, bad = 0; const t = (n, c, x) => { if (c) ok++; else { bad++; console.log("✗", n, x === undefined ? "" : JSON.stringify(x)); } };
const PAGE = `<!doctype html><html><head><title>x</title>
<meta property="og:title" content="عنوان og"><meta property="og:image" content="/img/og.jpg">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"عسل السدر الملكي","description":"<p>عسل  طبيعي&nbsp;خالص من جبال الأطلس.</p>","image":["/img/main.jpg","https://cdn.x.com/b.jpg"],"offers":{"@type":"Offer","price":"2500","priceCurrency":"DZD"}}]}</script></head>
<body><h1>h1</h1><img src="/img/logo.png"><img src="/img/gallery1.jpg" width="600"><img src="data:image/gif;base64,AAAA"><img data-src="/img/lazy.jpg" class="p"><img src="/img/tiny.jpg" width="40">
<ul><li>خالٍ من السكر المضاف تماماً</li><li>قصير</li></ul></body></html>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto("http://localhost:8765/admin.html"); await p.waitForTimeout(2500);
  const r = await p.evaluate(h => PBSpec.parseProduct(h, "https://shop.example.com/p/honey"), PAGE);
  t("عنوان من JSON-LD", r.title === "عسل السدر الملكي", r.title);
  t("وصف منظَّف من الوسوم", r.desc === "عسل طبيعي خالص من جبال الأطلس.", r.desc);
  t("سعر وعملة", r.price === "2500" && r.currency === "DZD", [r.price, r.currency]);
  t("صور مطلقة بلا تكرار", r.images[0] === "https://shop.example.com/img/main.jpg" && r.images.includes("https://cdn.x.com/b.jpg") && r.images.includes("https://shop.example.com/img/og.jpg"), r.images);
  t("يستبعد الشعار والصغيرة وdata:", !r.images.some(u => /logo|tiny|^data:/.test(u)) && r.images.includes("https://shop.example.com/img/lazy.jpg"), r.images);
  t("نقاط من القوائم", r.bullets.length === 1 && /السكر/.test(r.bullets[0]), r.bullets);
  const og = await p.evaluate(() => PBSpec.parseProduct('<html><head><meta property="og:title" content="T"><meta name="description" content="D"><meta property="product:price:amount" content="1,800 DA"></head><body></body></html>', "http://a.b/"));
  t("احتياط og/meta", og.title === "T" && og.desc === "D" && og.price === "1,800", og);
  t("رابط غير صالح يُرفض", await p.evaluate(async () => { try { await PBSpec.importProduct("foo"); return false; } catch (e) { return /رابطاً/.test(e.message); } }));

  /* صفحة تحقق (كابتشا) تُكشف برسالة واضحة، والإضافة تُستعمل إن وُجدت */
  const cap = await p.evaluate(async () => {
    const of = window.fetch, CAP = '<script>var url = "https://www.aliexpress.us//item/1.html/_____tmd_____/punish?x5secdata=abc";location.href=url</script>'+" ".repeat(400);
    window.fetch = async () => new Response(CAP, { status: 200 });
    let msg = ""; try { await PBSpec.importProduct("https://www.aliexpress.com/item/1.html"); } catch (e) { msg = e.message; }
    const html = '<html><head><title>x</title><meta property="og:title" content="مجفف شعر احترافي"><meta property="og:image" content="https://img.example.com/a.jpg"></head><body></body></html>';
    const on = e => { const d = e.data; if (e.source !== window || !d || d.alyReq !== 1) return; if (d.type === "ping") window.postMessage({ aly: 1, type: "pong", id: d.id, v: "1.2.0", ok: true }, location.origin); if (d.type === "fetch") window.postMessage({ aly: 1, type: "res", id: d.id, html }, location.origin); };
    window.addEventListener("message", on); let viaExt = null, say = []; try { viaExt = await PBSpec.importProduct("https://www.aliexpress.com/item/1.html", m => say.push(m)); } catch (e) { viaExt = { err: e.message }; }
    window.removeEventListener("message", on); window.fetch = of; return { msg, viaExt, say };
  });
  t("الكابتشا تُكشف برسالة واضحة", /كابتشا/.test(cap.msg) && /aliexpress\.com/.test(cap.msg), cap.msg);
  t("الإضافة تقرأ صفحة محجوبة", cap.viaExt && cap.viaExt.title === "مجفف شعر احترافي" && cap.say.some(m => /الإضافة/.test(m)), cap.viaExt);
  const sc = await p.evaluate(() => PBSpec.parseProduct('<html><head><title></title></head><body><script>window.runParams={"data":{"titleModule":{"subject":"Professional ionic hair dryer 2200W"},"imageModule":{"imagePathList":["https://ae01.alicdn.com/kf/A.jpg","https://ae01.alicdn.com/kf/B.jpg"]}}}</script></body></html>', "https://x.com/"));
  t("قراءة العنوان والصور من JSON داخل السكربت", /ionic hair dryer/.test(sc.title) && sc.images.length === 2, sc);

  const up = await p.evaluate(async () => {
    const ob = PBApp.uploadBlob; let n = 0; PBApp.uploadBlob = async () => "assets/img/pages/gen-x" + (++n) + ".webp";
    const d = "data:image/gif;base64,R0lGODlhAQABAAAAACw="; const pg = { sections: [{ free: [{ type: "image", set: { src: d } }, { type: "image", set: { src: d } }, { type: "image", set: { src: "assets/a.webp" } }] }] };
    const k = await PBSpec._t_upload(pg); PBApp.uploadBlob = ob; return { k, n, s: pg.sections[0].free.map(w => w.set.src), m: pg.media };
  });
  t("رفع data: مرة واحدة للصورة المكرّرة", up.n === 1 && up.k === 2 && up.s[0] === up.s[1] && /gen-x1/.test(up.s[0]) && up.s[2] === "assets/a.webp" && up.m && up.m.length === 1, up);
  t("بلا أخطاء صفحة", errs.length === 0, errs);
  console.log(ok + " ✓ / " + bad + " ✗"); await b.close(); process.exit(bad ? 1 : 0);
})();
