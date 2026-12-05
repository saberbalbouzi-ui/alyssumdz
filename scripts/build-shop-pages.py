#!/usr/bin/env python3
"""يولّد shop.html (المتجر/التصنيفات/الفئات) و account.html (حسابي) و suivi/index.html (تتبّع الطلب) من هيدر وفوتر وسلة index.html نفسه،
فتحمل الصفحتان هوية الموقع كما هي. يُستعمل للموقع الحالي ولقالب الزبائن:
    python3 scripts/build-shop-pages.py [index.html المصدر] [مجلد الإخراج]
"""
import sys, re
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else "index.html")
out = Path(sys.argv[2] if len(sys.argv) > 2 else ".")
t = src.read_text(encoding="utf-8")

# الرأس: من البداية حتى أيقونة الموقع (بلا العنوان/الوصف/JSON-LD الخاصة بالرئيسية)
head = t[: t.index('<link rel="icon"')]
head = re.sub(r'<link rel="preload"[^>]*>', "", head)
icon = re.search(r'<link rel="icon"[^>]*>', t).group(0)
name_m = re.search(r"<title>(.*?)</title>", t, re.S)
site = (name_m.group(1).split("|")[0].split("—")[0].strip() if name_m else "المتجر")

# قالب المتجر المثبَّت على الرئيسية (مثل أليسوم): نحمل CSSه إلى صفحتي المتجر/حسابي فيبقيان بالهوية نفسها (الخلفية والزجاج والبطاقات)
tpl = re.search(r'<style id="pb-tpl-css">.*?</style>', t, re.S)
tplcss = tpl.group(0) if tpl else ""
ALY = "aly-grid" in t
# تكملة هوية أليسوم لصفحات الفئات: لافتة بصورة الفئة (يضع initShop المتغيّر --shop-hero)، شرائح زجاجية، وعنوان بتدرّج
ALYSHOP = """<style id="aly-shop-css">
.shop-page .sec-title{position:relative;margin:0 auto 22px;padding:44px 22px 36px;border-radius:26px;overflow:hidden;border:1px solid rgba(134,239,172,.28);background:linear-gradient(0deg,rgba(3,16,9,.9),rgba(3,16,9,.5)),var(--shop-hero,linear-gradient(145deg,rgba(12,54,29,.88),rgba(3,16,9,.94))) center/cover no-repeat;box-shadow:0 22px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.14)}
.shop-page .sec-title h1{color:#ecfdf5;text-shadow:0 2px 22px rgba(0,0,0,.55)}.shop-page .sec-title p{color:#c5dccd}.shop-page .sec-title .kicker{color:#bef264}
#shop-chips{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-bottom:24px}
#shop-chips .chip{background:rgba(255,255,255,.07)!important;border:1px solid rgba(134,239,172,.3)!important;color:#d1fae5!important;border-radius:999px;padding:.5rem 1.2rem;font-weight:800;backdrop-filter:blur(10px);transition:transform .2s,border-color .2s}
#shop-chips .chip:hover{transform:translateY(-2px);border-color:#86efac!important}
#shop-chips .chip.active{background:rgba(74,222,128,.22)!important;border-color:#bef264!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}
.shop-page .grid .card .cta{background:rgba(74,222,128,.2)!important;border:1px solid rgba(134,239,172,.4);color:#ecfdf5!important;border-radius:14px;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 -6px 12px rgba(0,0,0,.18);backdrop-filter:blur(8px)}
.shop-page .grid .card:hover .cta{background:rgba(74,222,128,.34)!important;transform:translateY(-2px)}
#acct-box{background:linear-gradient(145deg,rgba(12,54,29,.88),rgba(3,16,9,.94))!important;border:1px solid rgba(134,239,172,.28)!important;color:#ecfdf5;backdrop-filter:blur(14px)}
</style>"""
if ALY: tplcss += ALYSHOP

# جسم الصفحة: الشريط العلوي + الهيدر
b0 = t.index("<body>") + len("<body>")
b1 = t.index("<main")
top = t[b0:b1]
# هيدر قالب المطوّر يقع داخل <main> كقسم (الشريط العلوي وحده خارجه): يُنقل مع نمطه إلى الصفحات المولَّدة كي لا تفقد التنقّل (يُتجاوز إن كان الهيدر خارج main أصلاً)
hdr_html = ""
if "<header" not in top:
    hi = t.find("<header", b1)
    if hi > b1:
        s0 = t.rfind("<section", 0, hi); st0 = t.rfind("<style", 0, s0); e0 = t.find("</section>", hi)
        if s0 > b1 and st0 >= b1 and e0 > hi and st0 > t.rfind("</section>", 0, s0): hdr_html = t[st0:e0 + len("</section>")]
top = top.strip() + hdr_html + '<main id="main">'

# الفوتر + السلة + السكربتات حتى سكربت التهيئة الأخير
f0 = t.index("</main>") + len("</main>")
tail = t[f0:]
tail = tail[: tail.rindex("<script>document.addEventListener")]

SHOP = '''<section class="shop-page"><div class="container">
  <div class="sec-title"><span class="kicker">تسوّق بسهولة</span><h1 id="shop-title" style="font-size:clamp(1.6rem,4vw,2.4rem);margin:.2rem 0">المتجر</h1><p id="shop-sub"></p></div>
  <div class="chips" id="shop-chips"></div>
  <div class="grid%GRID%" id="shop-grid"></div>
</div></section>
'''
ACCT = '''<section class="shop-page"><div class="container" style="max-width:560px;text-align:center">
  <div class="sec-title"><span class="kicker">حسابي</span><h1 style="font-size:clamp(1.6rem,4vw,2.2rem);margin:.2rem 0">👤 حسابي</h1></div>
  <div id="acct-box" style="background:#fff;border:1px solid var(--line);border-radius:20px;padding:1.6rem"></div>
</div></section>
'''
CART = '''<section class="shop-page"><div class="container" style="max-width:820px">
  <div class="sec-title"><span class="kicker">سلتي</span><h1 style="font-size:clamp(1.6rem,4vw,2.3rem);margin:.2rem 0">سلة التسوق</h1><p>راجع منتجاتك وعدّل الكميات ثم أكّد طلبك — الدفع عند الاستلام</p></div>
  <div id="cart-page" class="cart-page"></div>
  <p style="text-align:center;margin-top:1.2rem"><a href="shop.html" style="font-weight:800">← متابعة التسوق</a></p>
</div></section>
'''
TRACK = '''<section class="shop-page"><div class="container" style="max-width:560px;text-align:center">
  <div class="sec-title"><span class="kicker">تتبّع طلبك</span><h1 style="font-size:clamp(1.6rem,4vw,2.2rem);margin:.2rem 0">📦 تتبّع طلبي</h1></div>
  <div id="trk-page" style="background:#fff;border:1px solid var(--line);border-radius:20px;padding:1.6rem;text-align:start"></div>
</div></section>
'''
INIT = '<script>document.addEventListener("DOMContentLoaded",()=>{bootStore().then(()=>{%s;initCartDrawer();fillCartWilayas();initReveal();});});</script></body></html>'


def page(title, desc, body, init, noindex=False):
    body = body.replace("%GRID%", " aly-grid" if ALY else "")
    h = head + icon + "\n<title>%s | %s</title><meta name=\"description\" content=\"%s\">%s\n%s</head><body>\n" % (title, site, desc, '<meta name="robots" content="noindex">' if noindex else "", tplcss)
    return h + top + "\n" + body + "</main>" + tail + INIT % init


out.mkdir(parents=True, exist_ok=True)
(out / "shop.html").write_text(page("المتجر", "تصفّح كل المنتجات والتصنيفات والعروض — الدفع عند الاستلام", SHOP, "initShop()"), encoding="utf-8")
(out / "account.html").write_text(page("حسابي", "سجّل الدخول أو أنشئ حساباً جديداً لتتبّع طلباتك", ACCT, "initAccountPage()", True), encoding="utf-8")
(out / "cart.html").write_text(page("السلة", "راجع منتجاتك وعدّل الكميات ثم أكّد طلبك — الدفع عند الاستلام", CART, "initCartPage()", True), encoding="utf-8")
# صفحة التتبّع في مجلد (suivi/index.html) فيعمل الرابط النظيف /suivi/ على أي استضافة: تُبدَّل المسارات النسبية إلى ../
_sv = page("تتبّع طلبي", "تتبّع طلبك برقم التتبع من الاستلام حتى التسليم", TRACK, "initTrackPage()", True)
_sv = re.sub(r'(href|src)="(?!https?:|//|/|#|mailto:|tel:|data:|\.\./)([^"]+)"', r'\1="../\2"', _sv).replace('const REL="";', 'const REL="../";')
# ترويسة الهاتف في صفحة التتبّع: الشعار في الوسط وزر القائمة (ثلاث خطوط) في أقصى اليمين وبقية الأزرار يساراً
_sv = _sv.replace("</head>", '<style>@media(max-width:860px){html body header.site.pb-hd .container{position:relative}html body header.site.pb-hd .mb-burger{order:-1;margin-inline-start:0}html body header.site.pb-hd .pb-sp{display:none}html body header.site.pb-hd .logo.pb-lg{position:absolute;left:50%;right:auto;top:50%;transform:translate(-50%,-50%);margin:0;z-index:1}html body header.site.pb-hd .hd-soc{margin-inline-start:auto}}</style></head>', 1)
(out / "suivi").mkdir(parents=True, exist_ok=True)
(out / "suivi" / "index.html").write_text(_sv, encoding="utf-8")
print("ok: shop.html, account.html, cart.html, suivi/index.html ←", src)
