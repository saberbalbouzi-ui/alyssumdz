/* مصدر قالب «موقع أعمال وخدمات» (kind=web): أربع صفحات HTML تُحوَّل إلى أقسام المطوّر بـscripts/gen-web-templates.js
   الروابط نسبية لجذر الموقع (تُسبَق تلقائياً بمسار الصفحة عند العرض). صور القالب من assets/img/tpl فقط. لا أرقام ولا ادعاءات حقيقية. */
const CSS = `
:root{--c1:#14325c;--c2:#1f5fa8;--acc:#e8833a;--bg:#f4f7fb;--ink:#17233a;--mut:#5b6a82;--line:#dde5f0}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',system-ui,sans-serif;background:#fff;color:var(--ink);line-height:1.8}
a{color:inherit;text-decoration:none}
img{max-width:100%;height:auto;display:block}
.container{width:min(1140px,100% - 32px);margin-inline:auto}
header.site{background:#fff;border-bottom:1px solid var(--line)}
header.site .container{display:flex;align-items:center;gap:20px;min-height:68px}
.logo{font-weight:800;font-size:1.3rem;color:var(--c1)}
.menu{display:flex;gap:22px;margin-inline-start:auto;font-weight:600}
.hd-wa{background:var(--acc);color:#fff;padding:.5rem 1.2rem;border-radius:999px;font-weight:700}
.hero{background:linear-gradient(135deg,var(--c1),var(--c2));color:#fff;padding:72px 0}
.hero .container{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:36px;align-items:center}
.hero h1{font-size:clamp(1.9rem,4.6vw,2.9rem);line-height:1.35;font-weight:800}
.hero p{font-size:1.08rem;opacity:.92;margin:14px 0 26px}
.hero-cta{display:flex;flex-wrap:wrap;gap:12px}
.btn{display:inline-block;padding:.85rem 1.7rem;border-radius:14px;font-weight:800}
.btn-acc{background:var(--acc);color:#fff}
.btn-ghost{border:2px solid rgba(255,255,255,.55);color:#fff}
.hero img{width:100%;border-radius:22px;box-shadow:0 20px 50px rgba(0,0,0,.28)}
section{padding:60px 0}
.sec-title{text-align:center;margin-bottom:34px}
.kicker{display:inline-block;color:var(--acc);font-weight:800}
.sec-title h2{font-size:clamp(1.5rem,3.4vw,2.1rem);color:var(--c1)}
.sec-title p{color:var(--mut);margin-top:6px}
.feats{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:20px}
.feat{background:var(--bg);border:1px solid var(--line);border-radius:18px;padding:26px}
.feat .ic{width:46px;height:46px;border-radius:14px;background:var(--c1);color:#fff;display:grid;place-items:center;font-weight:800;margin-bottom:14px}
.feat h3{color:var(--c1);margin-bottom:6px}
.feat p{color:var(--mut)}
.alt{background:var(--bg)}
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:34px;align-items:center}
.split img{width:100%;border-radius:20px}
.split h2{color:var(--c1);font-size:clamp(1.5rem,3.2vw,2rem);margin-bottom:10px}
.split p{color:var(--mut);margin-bottom:12px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px}
.stat{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px;text-align:center}
.stat b{display:block;font-size:1.7rem;color:var(--c1)}
.stat span{color:var(--mut);font-size:.9rem}
.cta{background:var(--c1);color:#fff;text-align:center}
.cta h2{font-size:clamp(1.5rem,3.4vw,2.1rem)}
.cta p{opacity:.9;margin:10px auto 22px;max-width:560px}
.quote{background:#fff;border:1px solid var(--line);border-radius:18px;padding:24px}
.quote p{color:var(--ink);margin-bottom:10px}
.quote small{color:var(--mut)}
.faq details{border:1px solid var(--line);border-radius:14px;padding:14px 18px;margin-bottom:10px}
.faq summary{font-weight:700;color:var(--c1);cursor:pointer}
.faq details p{color:var(--mut);margin-top:8px}
.page-hero{background:linear-gradient(135deg,var(--c1),var(--c2));color:#fff;padding:54px 0;text-align:center}
.page-hero h1{font-size:clamp(1.8rem,4vw,2.5rem)}
.page-hero p{opacity:.9;margin-top:6px}
.cbox{border:1px solid var(--line);border-radius:18px;padding:22px;background:#fff}
.cbox h3{color:var(--c1);margin-bottom:6px}
.cinfo{display:grid;gap:14px}
footer.site{background:#0f2342;color:#c9d4e6;padding:40px 0 22px}
footer.site .fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:26px}
footer.site h4{color:#fff;margin-bottom:8px}
footer.site a{display:block;opacity:.88;padding:2px 0}
footer.site .copy{border-top:1px solid rgba(255,255,255,.14);margin-top:24px;padding-top:14px;font-size:.88rem;opacity:.8;text-align:center}
@media(max-width:760px){.menu{display:none}.hero .container,.split{grid-template-columns:minmax(0,1fr)}.hero{padding:48px 0}section{padding:44px 0}}
`;
const HEAD = n => `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${n}</title><style>${CSS}</style></head><body>`;
const HDR = `<header class="site"><div class="container"><a class="logo" href="index.html">اسم نشاطك</a><nav class="menu"><a href="index.html">الرئيسية</a><a href="lp/services/">خدماتنا</a><a href="lp/about/">من نحن</a><a href="lp/contact/">اتصل بنا</a></nav><a class="hd-wa" href="lp/contact/">تواصل معنا</a></div></header>`;
const FTR = `<footer class="site"><div class="container"><div class="fgrid"><div><h4>اسم نشاطك</h4><p>اكتب هنا نبذة قصيرة عن نشاطك وما تقدّمه.</p></div><div><h4>روابط سريعة</h4><a href="index.html">الرئيسية</a><a href="lp/services/">خدماتنا</a><a href="lp/about/">من نحن</a><a href="lp/contact/">اتصل بنا</a></div><div><h4>تواصل معنا</h4><a href="lp/contact/">نموذج المراسلة</a><span>05XX XX XX XX</span></div></div><div class="copy">© جميع الحقوق محفوظة</div></div></footer></body></html>`;
const feat = (n, t, d) => `<div class="feat"><div class="ic">${n}</div><h3>${t}</h3><p>${d}</p></div>`;
const PAGES = {
  home: { title: "الرئيسية", slug: "", html: HEAD("الرئيسية") + HDR + `<main>
<section class="hero"><div class="container"><div><h1>حلول احترافية تساعدك على تحقيق أهدافك</h1><p>نقدّم لك خدمات واضحة وجودة موثوقة، مع متابعة تجعل التجربة سهلة من أول رسالة حتى التسليم. هذا نص نموذجي: عدّله ليصف نشاطك.</p><div class="hero-cta"><a class="btn btn-acc" href="lp/contact/">اطلب استشارة</a><a class="btn btn-ghost" href="lp/services/">تعرّف على خدماتنا</a></div></div><div><img src="assets/img/tpl/it_laptop.webp" alt="فريق يعمل على مشروع"></div></div></section>
<section><div class="container"><div class="sec-title"><span class="kicker">ماذا نقدّم</span><h2>خدماتنا</h2><p>أهم ما يمكننا مساعدتك فيه</p></div><div class="feats">${feat(1, "تحليل الاحتياج", "نفهم هدفك وجمهورك أولاً ثم نقترح الحل الأنسب بوضوح.")}${feat(2, "تنفيذ احترافي", "نعمل بخطوات واضحة وبجدول زمني متّفق عليه بيننا.")}${feat(3, "متابعة ودعم", "نبقى معك بعد التسليم للإجابة والتحسين المستمر.")}</div></div></section>
<section class="alt"><div class="container split"><div><span class="kicker">لماذا نحن</span><h2>نعمل بوضوح وبنتائج يمكن قياسها</h2><p>نشرح لك كل خطوة قبل أن نبدأ، ونلتزم بما نتفق عليه. عدّل هذا القسم ليعكس ما يميّزك فعلاً.</p><p>يمكنك تغيير النص والصورة وترتيب الأقسام بحرية من المطوّر.</p></div><div><img src="assets/img/tpl/dig_dash.webp" alt="لوحة مؤشرات"></div></div></section>
<section><div class="container"><div class="sec-title"><span class="kicker">خطوات العمل</span><h2>كيف نعمل معك</h2></div><div class="feats">${feat(1, "تواصل أولي", "تراسلنا فنفهم طلبك ونردّ عليك بسرعة.")}${feat(2, "عرض واتفاق", "نقدّم لك تصوّراً واضحاً للمدة والمخرجات.")}${feat(3, "تنفيذ وتسليم", "ننفّذ ونسلّم مع شرح ومراجعة معك.")}</div></div></section>
<section class="alt"><div class="container"><div class="sec-title"><span class="kicker">آراء العملاء</span><h2>ماذا يقول عملاؤنا</h2><p>آراء نموذجية — استبدلها بآراء عملائك الحقيقيين</p></div><div class="feats"><div class="quote"><p>«تعامل راقٍ وتنفيذ في الوقت المحدد.»</p><small>عميل — رأي نموذجي</small></div><div class="quote"><p>«شرحوا لي كل شيء بوضوح قبل البدء.»</p><small>عميل — رأي نموذجي</small></div><div class="quote"><p>«استجابة سريعة ومتابعة بعد التسليم.»</p><small>عميل — رأي نموذجي</small></div></div></div></section>
<section class="cta"><div class="container"><h2>هل أنت مستعد للبدء؟</h2><p>راسلنا اليوم وأخبرنا بما تحتاجه وسنعود إليك في أقرب وقت.</p><a class="btn btn-acc" href="lp/contact/">تواصل معنا</a></div></section>
</main>` + FTR },
  about: { title: "من نحن", slug: "about", html: HEAD("من نحن") + HDR + `<main>
<section class="page-hero"><div class="container"><h1>من نحن</h1><p>تعرّف على قصتنا وقيمنا</p></div></section>
<section><div class="container split"><div><span class="kicker">قصتنا</span><h2>نبذة عن نشاطنا</h2><p>اكتب هنا من أنت، ومتى بدأت، وما الذي دفعك لتقديم هذه الخدمة. اجعلها قصيرة وصادقة.</p><p>هذا نص نموذجي، استبدله بمعلوماتك الحقيقية.</p></div><div><img src="assets/img/tpl/it_code.webp" alt="فريق العمل"></div></div></section>
<section class="alt"><div class="container"><div class="sec-title"><span class="kicker">قيمنا</span><h2>ما نلتزم به</h2></div><div class="feats">${feat(1, "الوضوح", "نشرح كل خطوة قبل تنفيذها دون مفاجآت.")}${feat(2, "الجودة", "نراجع عملنا قبل تسليمه إليك.")}${feat(3, "الالتزام", "نحترم المواعيد التي نتفق عليها معك.")}</div></div></section>
<section class="cta"><div class="container"><h2>لنعمل معاً</h2><p>يسعدنا أن نسمع منك.</p><a class="btn btn-acc" href="lp/contact/">اتصل بنا</a></div></section>
</main>` + FTR },
  services: { title: "خدماتنا", slug: "services", html: HEAD("خدماتنا") + HDR + `<main>
<section class="page-hero"><div class="container"><h1>خدماتنا</h1><p>كل ما نقدّمه في مكان واحد</p></div></section>
<section><div class="container"><div class="feats">${feat(1, "الاستشارة", "جلسة لفهم هدفك وتحديد الأولويات والحل الأنسب.")}${feat(2, "التخطيط", "خطة واضحة بمراحل ومخرجات ومدة تقديرية.")}${feat(3, "التنفيذ", "تنفيذ احترافي مع تحديثات منتظمة لك.")}${feat(4, "المراجعة", "مراجعة ما أُنجز وتعديله حتى ترضى عنه.")}${feat(5, "التدريب", "نشرح لك طريقة الاستفادة مما سلّمناه.")}${feat(6, "الدعم", "نجيب عن أسئلتك بعد التسليم.")}</div></div></section>
<section class="alt"><div class="container" style="max-width:780px"><div class="sec-title"><span class="kicker">أسئلة شائعة</span><h2>قبل أن تتواصل معنا</h2></div><div class="faq"><details open><summary>كيف أبدأ؟</summary><p>راسلنا من صفحة «اتصل بنا» وأخبرنا بما تحتاجه، وسنعود إليك.</p></details><details><summary>كم تستغرق المدة؟</summary><p>تختلف المدة بحسب الطلب، ونحدّدها معك قبل البدء. عدّل هذه الإجابة بحسب نشاطك.</p></details><details><summary>هل يمكنني تعديل الطلب لاحقاً؟</summary><p>نعم، نناقش معك أي تعديل ونتّفق عليه بوضوح.</p></details></div></div></section>
<section class="cta"><div class="container"><h2>جاهز لطلب خدمة؟</h2><p>أرسل لنا تفاصيل طلبك.</p><a class="btn btn-acc" href="lp/contact/">اتصل بنا</a></div></section>
</main>` + FTR },
  contact: { title: "اتصل بنا", slug: "contact", html: HEAD("اتصل بنا") + HDR + `<main>
<section class="page-hero"><div class="container"><h1>اتصل بنا</h1><p>اكتب لنا وسنردّ عليك في أقرب وقت</p></div></section>
<section><div class="container split" style="align-items:flex-start"><div class="cbox"><h3>أرسل لنا رسالة</h3><p style="color:#5b6a82">املأ النموذج وسيصلك الرد بعد مراجعته.</p></div><div class="cinfo"><div class="cbox"><h3>الهاتف</h3><p dir="ltr">05XX XX XX XX</p></div><div class="cbox"><h3>البريد الإلكتروني</h3><p dir="ltr">name@example.com</p></div><div class="cbox"><h3>العنوان</h3><p>اكتب هنا عنوانك أو مدينتك</p></div></div></div></section>
</main>` + FTR }
};
module.exports = { PAGES, id: "web-business", title: "موقع أعمال وخدمات", fld: "أعمال وخدمات", desc: "موقع تعريفي كامل بأربع صفحات (الرئيسية، من نحن، خدماتنا، اتصل بنا) بنموذج مراسلة يصل إلى «رسائل الموقع». بلا سلة ولا منتجات؛ كل أقسامه قابلة للتحرير بالمطوّر الحر." };
