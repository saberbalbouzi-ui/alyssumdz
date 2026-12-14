#!/usr/bin/env python3
"""يولّد معاينة صفحة الهبوط الحقيقية: demo/landing-ar.html وdemo/landing-fr.html (تُنسخ إلى <out>/demo/ مع بقية المعاينات).

المصدر: صفحة «تركيز» المنشورة فعلاً (lp/tarkiz/index.html، بعلامة أليسوم بقرار صاحب المتجر)، تُعالَج بالدالة نفسها التي تعالج معاينة القالب
(make-demo.py: clean_common) فتأخذ الجدار الشبكي shim.js وCSP صارمة ولا ترسل طلباً. إطار نموذج الطلب فيها يشير إلى form-<lang>.html
(النموذج الحقيقي نفسه، بمظهر نموذج الصفحة الأصلية: المعامل oc) وتُضاف إلى بيانات المعاينة بطاقة المنتج tarkiz بعنوان محايد.
الفرنسية: demo-src/landing-fr.json يُضاف إلى قاموس وقت التشغيل site-i18n (exact). شغّله بعد make-demo.py (يحتاج demo/assets).
    python3 scripts/sabyor/make-landing-demo.py
قرار صاحب المتجر: هذه الصفحة وحدها تحمل علامة أليسوم؛ باقي المعاينات (النموذج والقالب) تبقى محايدة، وحارس CI يفحص ذلك."""
import importlib.util, json, pathlib, re, shutil, sys, urllib.parse

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DEMO = HERE / "demo"
SRC = ROOT / "lp" / "tarkiz" / "index.html"
spec = importlib.util.spec_from_file_location("make_demo", HERE / "make-demo.py"); md = importlib.util.module_from_spec(spec); spec.loader.exec_module(md)
FR = json.loads((HERE / "demo-src" / "landing-fr.json").read_text(encoding="utf-8"))
FRAME_SRC = re.compile(r"frame-src 'none'")
IMG_RE = re.compile(r"assets/img/[A-Za-z0-9_./-]+\.(?:webp|jpg|jpeg|png|svg)")
PROD_RE = re.compile(r"var PRODUCTS = (\[.*?\]);\n", re.S)

# بطاقة المنتج في بيانات المعاينة: عنوان محايد بلا علامة، وعرضان فقط يطابقان نص الصفحة (1800 / 3200 مع قارورة هدية)
PRODUCT = {"slug": "tarkiz", "price": 1800, "old": 3100, "cover": "assets/img/tarkiz/presentation/01.webp",
           "images": ["assets/img/tarkiz/presentation/01.webp", "assets/img/tarkiz/presentation/03.webp", "assets/img/tarkiz/presentation/04.webp"],
           "cat": "care", "active": True, "stock": None, "seoTitle": "", "seoDesc": "", "route": "tarkiz",
           "offers": [{"qty": 1, "price": 1800}, {"qty": 3, "price": 3200, "free": 1}]}
TITLE = {"data.js": ("عسل التركيز و تنشيط الذاكرة", "عسل طبيعي للأطفال يساعد على دعم التركيز في روتين الدراسة اليومي."),
         "data-fr.js": ("Miel Concentration & Mémoire", "Miel naturel pour enfants, pour soutenir la concentration dans la routine d’étude.")}


def patch_data():
    """يضيف بطاقة tarkiz إلى data.js/data-fr.js (يزيل أي نسخة سابقة منها أولاً: إعادة التشغيل آمنة)."""
    for fn, (title, desc) in TITLE.items():
        f = DEMO / "assets/js" / fn; t = f.read_text(encoding="utf-8"); m = PROD_RE.search(t)
        P = [p for p in json.loads(m.group(1)) if p.get("slug") != "tarkiz"] + [{**PRODUCT, "title": title, "desc": desc}]
        f.write_text(t[:m.start(1)] + json.dumps(P, ensure_ascii=False, separators=(",", ":")) + t[m.end(1):], encoding="utf-8")


def build(raw, lang):
    h = raw
    def frame(m):
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(m.group(2).replace("&amp;", "&")).query)
        oc = urllib.parse.quote(q.get("oc", [""])[0], safe="")
        return f'{m.group(1)} src="form-{lang}.html?p=tarkiz&amp;embed=1' + (f"&amp;oc={oc}" if oc else "") + '"'
    h = re.sub(r'(<iframe class="pb-ofr"[^>]*?) src="([^"]*)"', frame, h, count=1)
    h = h.replace('href="https://alyssumdz.com/tarkiz/"', 'href="#demo"')
    h = re.sub(r'<meta (?:property|name)="(?:og|twitter):[^>]*>', "", h)                      # لا روابط اجتماعية للنطاق الأصلي
    h = re.sub(r'<script type="application/ld\+json">.*?</script>', "", h, flags=re.S)
    h = h.replace("alyssumdz.com 2026", "ALYSSUM 2026")
    h = re.sub(r"""(["'(])/assets/""", r"\1assets/", h).replace("&quot;/assets/", "&quot;assets/")   # مسارات الصور نسبية: المعاينة تُخدَّم من /demo/ لا من الجذر
    h = md.clean_common(h, lang)
    if lang == "fr":   # تخطيط الصفحة مصمَّم لاتجاه RTL بإزاحات أفقية فيزيائية (translate): نُلغي الإزاحة الأفقية فقط في النسخة الفرنسية (LTR) وتبقى الرأسية
        h = h.replace("</head>", "<style>html[data-demo-lang=fr] .pb-w:not(.pb-free){translate:0 var(--ty,0px)!important}</style></head>", 1)
    return FRAME_SRC.sub("frame-src 'self'", h, count=1)


def main():
    if not (DEMO / "assets").is_dir(): sys.exit("FAIL: شغّل make-demo.py أولاً (demo/assets غير موجود)")
    raw = SRC.read_text(encoding="utf-8")
    patch_data()
    pages = {lang: build(raw, lang) for lang in ("ar", "fr")}
    for lang, h in pages.items(): (DEMO / f"landing-{lang}.html").write_text(h, encoding="utf-8")
    # الصور المشار إليها (وصور إطار النموذج داخل المعامل oc المشفَّر) تُنسخ من المستودع إلى المعاينة
    refs = set(); miss = []
    for h in pages.values(): refs |= set(IMG_RE.findall(urllib.parse.unquote(h)))
    for r in sorted(refs):
        s, d = ROOT / r, DEMO / r
        if not s.exists(): miss.append(r); continue
        d.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(s, d)
    # قاموس الفرنسية: يُضاف إلى exact دون المساس بالموجود
    f = DEMO / "assets/data/site-i18n-fr.json"; d = json.loads(f.read_text(encoding="utf-8")); ex = d["exact"]; added = 0
    for k, v in FR.items():
        if ex.get(k) != v: ex[k] = v; added += 1
    f.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    bad = [p.name for p in DEMO.glob("landing-*.html") if re.search(r"supabase\.co|googleapis|gstatic|https?://wa\.me|213550000000", p.read_text(encoding="utf-8"))]
    if bad or miss: sys.exit("FAIL: خدمة خارجية/رقم في " + ", ".join(bad) + " | صور غير موجودة: " + ", ".join(miss))
    print("ok landing demo (تركيز): ar+fr،", len(refs), "صورة،", added, "ترجمة مضافة")


if __name__ == "__main__":
    main()
