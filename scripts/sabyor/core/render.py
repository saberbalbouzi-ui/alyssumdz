"""بناء الموقع كقاموس {مسار نسبي من جذر المخرجات: بايتات} ثم الكتابة/المقارنة. لا I/O أثناء التوليد، لذا يُستعمل نفسه في --check."""
import hashlib, re

from .config import HERE, OUT, LANGS, ACCOUNT, ACCOUNT_PAGES, content, page_url, page_dir, pages
from .components import head, header, footer, rel
from .sections import SECTIONS, CTX_SECTIONS


def version(css, js):
    return hashlib.md5((css + js).encode()).hexdigest()[:8]

_IMG_REF = re.compile(r"(?P<pre>assets/)?img/(?P<f>[A-Za-z0-9_.-]+\.(?:webp|avif|png|jpe?g|svg))(?![A-Za-z0-9_.?-])")
_IMG_HASH = {}

def stamp_imgs(html_):
    """يضيف بصمة محتوى ?v=… لكل رابط صورة محلية: ملفات الصور تُخدَّم بكاش أسبوع، فاستبدال صورة بالاسم نفسه كان يبقى قديماً عند الزائر.
    البصمة من بايتات الملف في <المخرج>/assets/img، فلا تتغير إلا إذا تغيّرت الصورة (والبناء يبقى حتمياً ويطابقه --check)."""
    def one(m):
        f = m.group("f"); h = _IMG_HASH.get(f)
        if h is None:
            fp = OUT / "assets" / "img" / f
            h = _IMG_HASH[f] = hashlib.md5(fp.read_bytes()).hexdigest()[:8] if fp.is_file() else ""
        return m.group(0) + ("?v=" + h if h else "")
    return _IMG_REF.sub(one, html_)

def rtl_fixups(page):
    """مقابل إنجليزي بين قوسين داخل نص عربي: كتلة LTR مستقلة كي لا تنقسم الأقواس/تنعكس عند التفاف السطر (RTL)."""
    head_, body_ = page.split("<body>", 1)
    body_ = re.sub(r">([^<>{]*)<", lambda m: ">" + re.sub(r"\(([A-Za-z][A-Za-z0-9 /.\-]*)\)", r'<bdi dir="ltr">(\1)</bdi>', m.group(1)) + "<", body_)
    body_ = re.sub(r"<option[^>]*>.*?</option>", lambda m: re.sub(r"</?bdi[^>]*>", "", m.group(0)), body_, flags=re.S)   # <option> لا يقبل وسوماً داخلية
    return head_ + "<body>" + body_

def render_page(page, lang, ver, aver=None, apps_ver=None):
    if page.get("apps"):                                       # SABYOR APPS: ترويسة وأصول خاصة؛ حساب التاجر يُحقن في صفحة Verify وحدها (بطاقة «افتح» الحيّة) وحين يُفعَّل الحساب
        from .apps import render_apps_page
        html_ = render_apps_page(page, lang, ver, apps_ver)
        if aver and page["id"] == "apps_verify":
            from .account import inject_apps
            html_ = inject_apps(html_, lang, page, aver)
        html_ = stamp_imgs(html_)
        return rtl_fixups(html_) if lang == "ar" else html_
    c = content(lang); A = rel(lang, page)[0]
    body = "".join(SECTIONS[s](c, A, (page, lang)) if s in CTX_SECTIONS else SECTIONS[s](c, A) for s in page["sections"])
    html_ = (head(c, lang, ver, page) + header(c, lang, page) + body + footer(c, lang, page)).replace("JSVER", ver)
    if aver:                                                  # حساب التاجر مفعَّل: رابط دخول/حسابي (يُحقن قبل إصلاحات RTL كي يمرّ بها)
        from .account import inject_public
        html_ = inject_public(html_, lang, page, aver)
    html_ = stamp_imgs(html_)
    return rtl_fixups(html_) if lang == "ar" else html_

def build_site():
    """يعيد ({مسار: بايتات}, ver). المسارات نسبية من مجلد المخرجات (out.json)."""
    css = (HERE / "css" / "site.css").read_text(encoding="utf-8")
    js = (HERE / "js" / "site.js").read_text(encoding="utf-8")
    ver = version(css, js)
    files = {"assets/css/site.css": css.encode("utf-8"), "assets/js/site.js": js.encode("utf-8")}
    reg = pages()
    from .apps import asset_files as apps_files, asset_version as apps_asset_version
    files.update(apps_files()); apps_ver = apps_asset_version()      # SABYOR APPS: css/js/صورة منفصلة (الصفحات الحالية لا تحملها)
    aver = None
    if ACCOUNT:                                               # M2–M4: صفحات الحساب + أصولها (العلم معطَّل افتراضياً ⇒ المخرج الحالي لا يتغيّر)
        from .account import asset_files, asset_version, render_account_page
        aver = asset_version(); files.update(asset_files())
    for page in reg:
        for lang in LANGS:
            d = page_dir(lang, page)
            files[(d + "/" if d else "") + "index.html"] = render_page(page, lang, ver, aver, apps_ver).encode("utf-8")
    if ACCOUNT:
        for page in ACCOUNT_PAGES:                            # noindex: لا تدخل seo-urls.txt
            for lang in LANGS:
                files[page_dir(lang, page) + "/index.html"] = render_account_page(page, lang, ver, aver).encode("utf-8")
    from .dashboard import dashboard_files            # لوحة المدير العام /dashboard/ (SABYOR_DASHBOARD=1 افتراضياً)
    files.update(dashboard_files())
    demo = HERE / "demo"                                       # معاينتان حيّتان ثابتتان لصفحة /ecommerce/ (تُجمَّعان بـmake-demo.py): تُنسخ كما هي ويفحصها --check
    if demo.is_dir():
        for p in sorted(demo.rglob("*")):
            if p.is_file(): files["demo/" + p.relative_to(demo).as_posix()] = p.read_bytes()
    files["seo-urls.txt"] = ("\n".join(page_url(l, p) for p in reg if p.get("indexable") for l in LANGS) + "\n").encode("utf-8")
    return files, ver

def write_site(files, out):
    for rel_path, data in files.items():
        p = out / rel_path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)

def diff_site(files, out):
    """فروق بين المخرجات المولَّدة والمجلد المعطى: [(مسار، سبب)] — فارغة عند التطابق بايتاً ببايت."""
    bad = []
    for rel_path, data in files.items():
        p = out / rel_path
        if not p.exists(): bad.append((rel_path, "مفقود"))
        elif p.read_bytes() != data: bad.append((rel_path, "يختلف"))
    return bad
