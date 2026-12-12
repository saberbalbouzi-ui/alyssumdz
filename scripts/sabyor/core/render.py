"""بناء الموقع كقاموس {مسار نسبي من جذر المخرجات: بايتات} ثم الكتابة/المقارنة. لا I/O أثناء التوليد، لذا يُستعمل نفسه في --check."""
import hashlib, re

from .config import HERE, LANGS, ACCOUNT, ACCOUNT_PAGES, content, page_url, page_dir, pages
from .components import head, header, footer, rel
from .sections import SECTIONS, CTX_SECTIONS

FAVICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="#090b0a"/><path d="M23.2 11.2c-1.9-2.1-7.7-2.2-9.4.9-1.5 2.8 1 4.300 4 5 3.200.8 5.800 2.200 4.400 5.200-1.800 3.300-7.800 3-10 .6" fill="none" stroke="#c9ff2f" stroke-width="2.600" stroke-linecap="round"/><circle cx="26" cy="8" r="2" fill="#c9ff2f"/></svg>'

def version(css, js):
    return hashlib.md5((css + js).encode()).hexdigest()[:8]

def rtl_fixups(page):
    """مقابل إنجليزي بين قوسين داخل نص عربي: كتلة LTR مستقلة كي لا تنقسم الأقواس/تنعكس عند التفاف السطر (RTL)."""
    head_, body_ = page.split("<body>", 1)
    body_ = re.sub(r">([^<>{]*)<", lambda m: ">" + re.sub(r"\(([A-Za-z][A-Za-z0-9 /.\-]*)\)", r'<bdi dir="ltr">(\1)</bdi>', m.group(1)) + "<", body_)
    body_ = re.sub(r"<option[^>]*>.*?</option>", lambda m: re.sub(r"</?bdi[^>]*>", "", m.group(0)), body_, flags=re.S)   # <option> لا يقبل وسوماً داخلية
    return head_ + "<body>" + body_

def render_page(page, lang, ver, aver=None):
    c = content(lang); A = rel(lang, page)[0]
    body = "".join(SECTIONS[s](c, A, (page, lang)) if s in CTX_SECTIONS else SECTIONS[s](c, A) for s in page["sections"])
    html_ = (head(c, lang, ver, page) + header(c, lang, page) + body + footer(c, lang, page)).replace("JSVER", ver)
    if aver:                                                  # حساب التاجر مفعَّل: رابط دخول/حسابي (يُحقن قبل إصلاحات RTL كي يمرّ بها)
        from .account import inject_public
        html_ = inject_public(html_, lang, page, aver)
    return rtl_fixups(html_) if lang == "ar" else html_

def build_site():
    """يعيد ({مسار: بايتات}, ver). المسارات نسبية من مجلد المخرجات (out.json)."""
    css = (HERE / "css" / "site.css").read_text(encoding="utf-8")
    js = (HERE / "js" / "site.js").read_text(encoding="utf-8")
    ver = version(css, js)
    files = {"assets/css/site.css": css.encode("utf-8"), "assets/js/site.js": js.encode("utf-8")}
    reg = pages()
    aver = None
    if ACCOUNT:                                               # M2–M4: صفحات الحساب + أصولها (العلم معطَّل افتراضياً ⇒ المخرج الحالي لا يتغيّر)
        from .account import asset_files, asset_version, render_account_page
        aver = asset_version(); files.update(asset_files())
    for page in reg:
        for lang in LANGS:
            d = page_dir(lang, page)
            files[(d + "/" if d else "") + "index.html"] = render_page(page, lang, ver, aver).encode("utf-8")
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
    files["assets/favicon.svg"] = FAVICON.encode("utf-8")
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
