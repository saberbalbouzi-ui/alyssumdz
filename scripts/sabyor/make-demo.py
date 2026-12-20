#!/usr/bin/env python3
"""يجمّع المعاينات الحيّة الثابتة لصفحة /ecommerce/ في scripts/sabyor/demo/ (يَنسخها build.py إلى <out_dir من out.json>/demo/).

المصدر: حزمتا متجر تجريبي محايد (Nova Shop / Boutique Nova) بُنيتا بـ scripts/make-template.py ثم نُشر فيهما قالب المنصة الحقيقي s-watches من
مطوّر الصفحات (PBApp.open ← PBApp.publish) ومنتجات الحزمة الافتراضية المحايدة (صور assets/img/tpl فقط).
    python3 scripts/sabyor/make-demo.py --ar dist/_shot --fr dist/_shotfr [--lp watches]

ما يفعله: يأخذ ملفات الحزمة الحقيقية (app.js وapi.js وstyle.css والبيانات…) كما هي، ويضيف shim.js (جدار شبكة: لا طلب خارج مجلد المعاينة،
لا تخزين دائم، لا فتح نوافذ، لا إرسال طلب)، وCSP صارمة في كل صفحة، ويُفرّغ الوحدات التي لا تلزم (وكيل الدردشة، الشات، تتبّع السلة المتروكة…).
لا يلمس shim.js (مكتوب يدوياً). لا شيء خاص بأليسوم: يفشل إن ظهر أثر لهويته."""
import argparse, json, pathlib, re, shutil, sys

HERE = pathlib.Path(__file__).resolve().parent
DEMO = HERE / "demo"
KEEP = {"shim.js"}

CSP = ("default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; "
       "connect-src 'self' data:; media-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
JS_KEEP = ["config.js", "wilayas.js", "api.js", "site-i18n.js", "app.js", "modern-icons.js"]
JS_STUB = ["agent-brain.js", "avatar-script.js", "anti-copy.js", "geo-pin.js", "platform-order.js", "upsell.js", "abandoned-cart.js", "digital-checkout.js",
           "social-icons.js", "chrome.js", "float-icons.js", "lp-pixels.js"]
DATA = ["checkout.json", "theme.json", "ship-co.json", "autodisc.json", "upsell.json", "pixels.json", "med-notes.json", "seo.json", "chrome.json", "apps.json", "float-icons.json", "site-i18n-fr.json"]
BAN = re.compile(r"alyssum|أليسوم", re.I)


def read(p): return pathlib.Path(p).read_text(encoding="utf-8")
def write(rel, data):
    p = DEMO / rel; p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data if isinstance(data, bytes) else data.encode("utf-8"))


def head_inject(html_, lang):
    html_ = re.sub(r"<html\b", f'<html data-demo-lang="{lang}"', html_, count=1)
    meta = (f'<meta http-equiv="Content-Security-Policy" content="{CSP}"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">'
            + '<script src="shim.js"></script>')
    return re.sub(r"<head>", "<head>" + meta, html_, count=1)


def clean_common(html_, lang):
    html_ = html_.replace("../../assets/", "assets/").replace('href="/assets/', 'href="assets/').replace("url(/assets/", "url(assets/")
    html_ = re.sub(r'<link rel="canonical"[^>]*>', "", html_)
    html_ = re.sub(r'<meta property="og:url"[^>]*>', "", html_)
    html_ = re.sub(r'<link rel="preconnect"[^>]*>', "", html_)
    html_ = re.sub(r'<link href="https://fonts\.googleapis\.com[^>]*>', "", html_)
    html_ = re.sub(r'<link rel="icon"[^>]*>', '<link rel="icon" href="data:,">', html_)
    html_ = html_.replace("'El Messiri',sans-serif", "'El Messiri','Cairo',sans-serif")
    html_ = re.sub(r'<script src="assets/js/(agent-brain|avatar-script)\.js"></script>', "", html_)
    html_ = html_.replace("https://wa.me/", "#demo-wa/")
    html_ = re.sub(r'href="(?:\.\./)+(?!assets/)[^"]*"', 'href="#demo"', html_)
    html_ = html_.replace('var REL="../../";', 'var REL="";').replace('var b="../../",', 'var b="",').replace('__pbBase="../../"', '__pbBase=""')
    html_ = re.sub(r"(?:&quot;|\"|')(?:\.\./)+index\.html#products(?:&quot;|\"|')", lambda m: m.group(0)[0] + "#demo" + m.group(0)[-1], html_)
    if lang == "fr": html_ = html_.replace("assets/js/data.js", "assets/js/data-fr.js")
    return head_inject(html_, lang)


OFFERS_OLD = '"offers":[{"qty":1,"price":6800,"free":0},{"qty":2,"price":12240,"free":0}]'
OFFERS_NEW = '"offers":[{"qty":1,"price":6800,"free":0},{"qty":2,"price":12240,"free":0},{"qty":3,"price":12240,"free":1}]'


RV = [("أمينة بن علي", "الجزائر العاصمة", 5, "وصلتني الساعة في يومين، والتغليف أنيق جداً. السوار مريح وحجمها مناسب لمعصمي.",
       "Amina Benali", "Alger", "J’ai reçu la montre en deux jours, l’emballage est très soigné. Le bracelet est confortable et la taille me va parfaitement."),
      ("كريم مزياني", "وهران", 5, "جودة تفوق السعر. جرّبتها أسبوعين ولا تأخر في الوقت، والتوصيل كان في الموعد.",
       "Karim Meziani", "Oran", "Une qualité au-dessus du prix. Deux semaines d’essai sans aucun retard, et la livraison est arrivée à la date prévue."),
      ("سارة بوعلام", "قسنطينة", 5, "طلبتها هدية لزوجي وأعجبته كثيراً. اتصلوا بي لتأكيد الطلب قبل الشحن.",
       "Sara Boualem", "Constantine", "Je l’ai commandée en cadeau pour mon mari, il l’adore. Ils m’ont appelée pour confirmer la commande avant l’expédition."),
      ("ياسين حداد", "سطيف", 4, "الدفع عند الاستلام أعطاني ثقة. فتحت الطرد وفحصت الساعة قبل أن أدفع.",
       "Yacine Haddad", "Sétif", "Le paiement à la livraison m’a mis en confiance. J’ai ouvert le colis et vérifié la montre avant de payer."),
      ("نور الهدى قاسمي", "عنابة", 5, "ضبطوا لي السوار قبل الشحن كما طلبت. خدمة محترمة وسريعة الرد.",
       "Nour El Houda Kassemi", "Annaba", "Ils ont ajusté le bracelet avant l’expédition comme demandé. Un service sérieux et très réactif."),
      ("بلال عمراوي", "بجاية", 5, "ثاني طلب لي من عندهم. نفس الجودة ونفس التغليف، وأنصح بهم.",
       "Bilal Amraoui", "Béjaïa", "C’est ma deuxième commande chez eux. Même qualité, même emballage, je les recommande.")]
RV_TITLE = ("ماذا قال زبائننا؟", "Ce que disent nos clients")
RV_SUB = ("آراء نموذجية في المعاينة، تستبدلها بآراء زبائنك في متجرك.", "Avis d’exemple pour l’aperçu, à remplacer par les avis de vos clients.")
RV_OK = ("طلب مؤكَّد", "Commande confirmée")


def _reviews_html():
    cards = ""
    for (n, c, st, t, _n, _c, _t) in RV:
        cards += (f'<div class="dm-rv"><div class="st" aria-label="{st}/5">{"★" * st}<i>{"★" * (5 - st)}</i></div><p>{t}</p>'
                  f'<div class="by"><span class="av" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-4 3.6-6 7-6s6.200 2 7 6"/></svg></span><div><b>{n}</b><small>{c} <span class="ok">{RV_OK[0]}</span></small></div></div></div>')
    return (f'<section class="pb-sec k-flow dm-reviews" data-demo-reviews="1"><div class="pb-in"><h2 class="dm-rv-h">{RV_TITLE[0]}</h2>'
            f'<p class="dm-rv-sub">{RV_SUB[0]}</p><div class="dm-rv-grid">{cards}</div></div></section>')


def tune():
    """تعديلات عرض معاينة نموذج الطلب (من demo-src/form-tune.*): عرض ثالث «الثالثة هدية»، عناوين الأقسام، بلا سعر القطعة المكرَّر، زر واتساب بارز. idempotent."""
    write("assets/css/form-tune.css", read(HERE / "demo-src" / "form-tune.css")); write("assets/js/form-tune.js", read(HERE / "demo-src" / "form-tune.js"))
    for lang in ("ar", "fr"):
        f = DEMO / f"form-{lang}.html"; h = f.read_text(encoding="utf-8")
        if "form-tune.js" not in h:
            h = h.replace("</head>", '<link rel="stylesheet" href="assets/css/form-tune.css"></head>', 1)
            h = h.replace("</body>", '<script src="assets/js/form-tune.js"></script></body>', 1)
            f.write_text(h, encoding="utf-8")
    for f in DEMO.glob("*.html"):      # وسوم سكربتات البدائل الفارغة (78 بايت) تكلّف طلباً شبكياً كل منها بلا فائدة: تُحذف من صفحات المعاينة
        h = f.read_text(encoding="utf-8"); h2 = re.sub(r'<script src="assets/js/(?:anti-copy|lp-pixels|social-icons|chrome)\.js[^"]*"[^>]*></script>', "", h)
        if h2 != h: f.write_text(h2, encoding="utf-8")
    write("assets/css/tpl-tune.css", read(HERE / "demo-src" / "tpl-tune.css"))
    for lang in ("ar", "fr"):       # قالب المتجر: آراء زبائن نموذجية قبل «أسئلة شائعة»، صور كسولة (باستثناء أول صورتين)، وCSS الآراء
        f = DEMO / f"tpl-{lang}.html"; h = f.read_text(encoding="utf-8")
        if "data-demo-reviews" not in h:
            m = re.search(r'<section class="pb-sec k-flow[^"]*">(?:(?!</section>).)*?أسئلة شائعة', h, re.S)
            if m: h = h[:m.start()] + _reviews_html() + h[m.start():]
            if "tpl-tune.css" not in h: h = h.replace("</head>", '<link rel="stylesheet" href="assets/css/tpl-tune.css"></head>', 1)
            seen = [0]
            def lz(mm):
                seen[0] += 1; t = mm.group(0)
                return t if (seen[0] <= 2 or "loading=" in t) else t.replace("<img ", '<img loading="lazy" decoding="async" ', 1)
            h = re.sub(r"<img\b[^>]*>", lz, h)
            f.write_text(h, encoding="utf-8")
    fj = DEMO / "assets/data/site-i18n-fr.json"; dd = json.loads(fj.read_text(encoding="utf-8")); ex = dd["exact"]
    for (n, c, st, t, n2, c2, t2) in RV: ex.setdefault(n, n2); ex.setdefault(c, c2); ex.setdefault(t, t2)
    ex.setdefault(RV_TITLE[0], RV_TITLE[1]); ex.setdefault(RV_SUB[0], RV_SUB[1]); ex.setdefault(RV_OK[0], RV_OK[1])
    fj.write_text(json.dumps(dd, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for d in ("data.js", "data-fr.js"):
        f = DEMO / "assets/js" / d; t = f.read_text(encoding="utf-8")
        if OFFERS_OLD in t: f.write_text(t.replace(OFFERS_OLD, OFFERS_NEW, 1), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ar"); ap.add_argument("--fr"); ap.add_argument("--lp", default="watches")
    ap.add_argument("--tune-only", action="store_true", help="يطبّق التعديلات على المعاينة الموجودة دون إعادة توليدها من الحزمة")
    a = ap.parse_args()
    if a.tune_only: tune(); print("ok tune"); return
    if not (a.ar and a.fr): ap.error("--ar و--fr مطلوبان")
    AR, FR = pathlib.Path(a.ar), pathlib.Path(a.fr)
    for p in DEMO.glob("*"):
        if p.name in KEEP: continue
        shutil.rmtree(p) if p.is_dir() else p.unlink()

    # صفحات HTML
    form = read(AR / "order-embed.html"); tpl = read(AR / "lp" / a.lp / "index.html")
    for lang in ("ar", "fr"):
        write(f"form-{lang}.html", clean_common(form, lang))
        write(f"tpl-{lang}.html", clean_common(tpl, lang))

    # JS: الحزمة الحقيقية + بدائل فارغة للوحدات غير اللازمة (تُحمَّل ديناميكياً من app.js فلا 404)
    for f in JS_KEEP:
        t = read(AR / "assets/js" / f).replace("Alyssum API", "API")
        t = t.replace("https://YOUR_PROJECT_REF.supabase.co", "")          # عنوان افتراضي وهمي غير مستعمل في المعاينة
        if f == "api.js": t = t.replace('issuer: "Alyssum"', 'issuer: "Store"')   # نص داخلي لتسجيل المصادقة الثنائية، لا يُستعمل في المعاينة
        write(f"assets/js/{f}", t)
    write("assets/js/data.js", read(AR / "assets/js/data.js")); write("assets/js/data-fr.js", read(FR / "assets/js/data.js"))
    for f in JS_STUB: write(f"assets/js/{f}", "/* وحدة غير مضمَّنة في المعاينة التجريبية */\n")
    write("assets/js/geo-pin.js", read(HERE / "demo-src" / "geo-pin.js"))   # دبوس الموقع: نسخة المعاينة (خريطة مرسومة بلا شبكة) بدل البديل الفارغ

    # CSS والخطوط
    write("assets/css/style.css", read(AR / "assets/css/style.css"))
    for f in ("cairo-arabic.woff2", "cairo-latin.woff2"): write(f"assets/fonts/{f}", (AR / "assets/fonts" / f).read_bytes())

    # البيانات (محايدة)
    for f in DATA: write(f"assets/data/{f}", (AR / "assets/data" / f).read_bytes())
    write("assets/data/store.json", (AR / "assets/data/store.json").read_bytes()); write("assets/data/store-fr.json", (FR / "assets/data/store.json").read_bytes())
    for f, key in (("checkout.json", "waNumber"), ("store.json", "wa"), ("store-fr.json", "wa")):     # لا رقم تواصل في المعاينة
        j = json.loads(read(DEMO / "assets/data" / f)); j[key] = ""
        if f.startswith("store"): j["langSwitch"] = False     # بلا مبدّل لغة داخل المعاينة (اللغة تتبع صفحة البوابة)
        write(f"assets/data/{f}", json.dumps(j, ensure_ascii=False, indent=2) + "\n")
    th = json.loads(read(DEMO / "assets/data/theme.json"))
    th["fontUrl"] = ""; th["logo"] = {"url": "", "width": "46px", "height": "46px"}; th["ogImage"] = ""
    write("assets/data/theme.json", json.dumps(th, ensure_ascii=False, indent=2) + "\n")

    tune()
    for p in DEMO.rglob("*"):       # رقم تجريبي في الحزمة: لا يبقى أي رقم تواصل في المعاينة
        if p.is_file() and p.suffix in (".html", ".js", ".json"):
            s = p.read_text(encoding="utf-8")
            if "213550000000" in s: p.write_text(s.replace("213550000000", ""), encoding="utf-8")

    # الصور المشار إليها فقط (عامة من assets/img/tpl + placeholder)
    refs = set()
    for p in DEMO.rglob("*"):
        if p.is_file() and p.suffix in (".html", ".js", ".json", ".css"):
            refs |= set(re.findall(r"assets/img/[A-Za-z0-9_./-]+\.(?:webp|jpg|png|svg)", p.read_text(encoding="utf-8", errors="ignore")))
    missing = []
    for r in sorted(refs):
        src = AR / r
        if src.exists(): write(r, src.read_bytes())
        else: missing.append(r)
    bad = [p for p in DEMO.rglob("*") if p.is_file() and p.suffix in (".html", ".js", ".json", ".css") and BAN.search(p.read_text(encoding="utf-8", errors="ignore"))]
    for p in bad: print("FAIL: أثر لهوية البائع في", p.relative_to(DEMO))
    if bad: sys.exit(1)
    tot = sum(p.stat().st_size for p in DEMO.rglob("*") if p.is_file())
    print("ok demo", len(list(DEMO.rglob('*'))), "عنصراً،", tot // 1024, "KB؛ صور غير موجودة:", missing)


if __name__ == "__main__":
    main()
