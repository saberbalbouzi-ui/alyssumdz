#!/usr/bin/env python3
"""يجمّع المعاينات الحيّة الثابتة لصفحة /ecommerce/ في scripts/saber-digital-pro/demo/ (يَنسخها build.py إلى lp/saber-digital-pro/demo/).

المصدر: حزمتا متجر تجريبي محايد (Nova Shop / Boutique Nova) بُنيتا بـ scripts/make-template.py ثم نُشر فيهما قالب المنصة الحقيقي s-watches من
مطوّر الصفحات (PBApp.open ← PBApp.publish) ومنتجات الحزمة الافتراضية المحايدة (صور assets/img/tpl فقط).
    python3 scripts/saber-digital-pro/make-demo.py --ar dist/_shot --fr dist/_shotfr [--lp watches]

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
            + ('<style>html.site-fr body,html.site-fr body *{direction:ltr}</style>' if lang == "fr" else "")   # اتجاه LTR للفرنسية في المعاينة فقط (تفادي انعكاس الأرقام والنقاط)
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ar", required=True); ap.add_argument("--fr", required=True); ap.add_argument("--lp", default="watches")
    a = ap.parse_args()
    AR, FR = pathlib.Path(a.ar), pathlib.Path(a.fr)
    for p in DEMO.glob("*"):
        if p.name in KEEP: continue
        shutil.rmtree(p) if p.is_dir() else p.unlink()

    # صفحات HTML
    form = read(AR / "order-embed.html"); tpl = read(AR / "lp" / a.lp / "index.html")
    for lang in ("ar", "fr"):
        write(f"form-{lang}.html", clean_common(form, lang))
        # الفرنسية أطول من العربية والتخطيط الحر لا يُعيد التدفق: عنوان الهيرو أصغر قليلاً في المعاينة الفرنسية فقط كي لا يتداخل مع الفقرة
        write(f"tpl-{lang}.html", clean_common(tpl, lang).replace("</head>", ("<style>h1.pb-hd{font-size:30px!important;line-height:36px!important}</style>" if lang == "fr" else "") + "</head>", 1))

    # JS: الحزمة الحقيقية + بدائل فارغة للوحدات غير اللازمة (تُحمَّل ديناميكياً من app.js فلا 404)
    for f in JS_KEEP:
        t = read(AR / "assets/js" / f).replace("Alyssum API", "API")
        t = t.replace("https://YOUR_PROJECT_REF.supabase.co", "")          # عنوان افتراضي وهمي غير مستعمل في المعاينة
        if f == "api.js": t = t.replace('issuer: "Alyssum"', 'issuer: "Store"')   # نص داخلي لتسجيل المصادقة الثنائية، لا يُستعمل في المعاينة
        write(f"assets/js/{f}", t)
    write("assets/js/data.js", read(AR / "assets/js/data.js")); write("assets/js/data-fr.js", read(FR / "assets/js/data.js"))
    for f in JS_STUB: write(f"assets/js/{f}", "/* وحدة غير مضمَّنة في المعاينة التجريبية */\n")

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
