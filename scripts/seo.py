#!/usr/bin/env python3
"""Generate sitemap, robots, product metadata and legacy redirects from the current store data."""
import json, re, html, pathlib, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
cfg = (ROOT / "assets/js/config.js").read_text(encoding="utf-8")
m = re.search(r'domain:\s*"([^"]+)"', cfg)
DOMAIN = m.group(1) if m else "example.com"
BASE = f"https://{DOMAIN}"
SITE = (re.search(r'name:\s*"([^"]+)"', cfg) or [0, DOMAIN])[1]
# بادئة روابط المنتجات النظيفة (CONFIG.SITE.productPrefix): "produit" ⟵ alyssumdz.com/produit/<slug>/ ويبقى الرابط القديم /<slug>/ يحوّل إليه؛ فارغة (الافتراضي) ⟵ الجذر كما كان.
# منتج حُوِّل مساره إلى صفحة هبوط (route) يُعامَل كصفحة: رابطه في الجذر alyssumdz.com/<slug>/ (للتفريق بين الصفحات والمنتجات)
PFX = (re.search(r'productPrefix:\s*"([a-z0-9-]*)"', cfg) or [0, ""])[1]
src = (ROOT / "assets/js/data.js").read_text(encoding="utf-8")
products = json.loads(re.search(r"var PRODUCTS\s*=\s*(\[.*?\]);\s*\n", src, re.S).group(1))
by_slug = {p["slug"]: p for p in products if p.get("slug")}
SEO_PATH = ROOT / "assets/data/seo.json"
try:
    seo = json.loads(SEO_PATH.read_text(encoding="utf-8")) if SEO_PATH.exists() else {}
except (OSError, json.JSONDecodeError):
    seo = {}
# مصدر واحد لهوية الرئيسية: «مواقعي ← SEO الموقع» تكتب في theme.json (ogImage وseoTitle وseoDesc وnoindex) ولها الأسبقية على seo.json؛
# وإلا أعادت هذه الأداة (عند أي دفع) صورة المشاركة والعنوان والوصف الافتراضية القديمة إلى index.html فتعود الصورة القديمة.
try:
    _theme = json.loads((ROOT / "assets/data/theme.json").read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError):
    _theme = {}
if not isinstance(_theme, dict):
    _theme = {}
if str(_theme.get("ogImage") or "").strip():
    seo["ogImage"] = str(_theme["ogImage"]).strip()
if str(_theme.get("seoTitle") or "").strip():
    seo["siteTitle"] = str(_theme["seoTitle"]).strip()
if str(_theme.get("seoDesc") or "").strip():
    seo["siteDesc"] = str(_theme["seoDesc"]).strip()
_site_noindex = _theme.get("noindex") is True
seo_products = seo.get("products") if isinstance(seo.get("products"), dict) else {}
raw_noindex = seo.get("noindex", []) if isinstance(seo.get("noindex", []), list) else []
noindex = {str(x).strip().lower() for x in raw_noindex if str(x).strip()}

def esc(s):
    return html.escape(str(s), quote=True)

def path_key(value):
    value = str(value or "").strip().lower()
    value = re.sub(r"^https?://[^/]+", "", value)
    return "/" + value.strip("/")

noindex_paths = {path_key(x) for x in noindex}

def excluded(slug, path):
    normalized = path_key(path)
    keys = {str(slug or "").strip("/").lower(), normalized, normalized.lstrip("/")}
    return any(k and k in noindex for k in keys) or normalized in noindex_paths

def url_path(slug):
    """الرابط النظيف الأساسي للمنتج؛ يبقى /p/<slug>/ يعمل كنسخة قديمة.
    مع البادئة (produit): المنتج دائماً تحت /produit/<slug>/، والمنتج ذو المسار رابطه المعتمد صفحة الهبوط نفسها (جذرها)."""
    if slug in MIRROR_SLUGS:
        if PFX:
            r = ROUTED.get(slug)
            return page_url(r) if r else f"{BASE}/{PFX}/{slug}/"
        return f"{BASE}/{slug}/"
    return f"{BASE}/p/{slug}/"

def abs_img(value):
    value = str(value or "")
    if re.match(r"^(?:https?:|data:)", value, re.I):
        return value
    return f"{BASE}/" + urllib.parse.quote(value.lstrip("/"))

def robots_tag(text, enabled):
    marker = r"<!--seo:noindex:start-->.*?<!--seo:noindex:end-->\s*"
    text = re.sub(marker, "", text, flags=re.S)
    if not enabled:
        return text
    block = '<!--seo:noindex:start--><meta name="robots" content="noindex" data-seo-managed="1"><!--seo:noindex:end-->\n'
    return re.sub(r"</head>", block + "</head>", text, count=1, flags=re.I)

live = [p for p in products if p.get("active", True) and p["slug"] != "test" and (ROOT / "p" / p["slug"] / "index.html").exists()]

# ── روابط نظيفة بلا /p و/lp: نسخة حقيقية من كل صفحة في جذر الموقع (alyssumdz.com/<slug>/) تُولَّد هنا ──
REDIRECT_MARK, MIRROR_MARK = "<!--seo-redirect-->", "<!--seo-mirror-->"
RESERVED = {"p", "lp", "assets", "admin", "api", "supabase", "scripts", "releases", "platform", "php-edition", "sales", "dist", "apps-script", "blog", "policy", "editor", "extension", "docs", "saas", "node_modules", "cart", "shop", "account", "index"}
if PFX:
    RESERVED = RESERVED | {PFX}
SLUG_OK = re.compile(r"[a-z0-9][a-z0-9_-]*")
def managed_dir(name, base=None):
    d = (base or ROOT) / name; t = d / "index.html"
    if not d.exists():
        return True
    if not d.is_dir() or not t.is_file():
        return False
    txt = t.read_text(encoding="utf-8")
    return MIRROR_MARK in txt or REDIRECT_MARK in txt
pages_path = ROOT / "assets/pages/index.json"
pages = []
if pages_path.exists():
    try:
        pages = json.loads(pages_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        pages = []
live_pages = {}
for page in pages if isinstance(pages, list) else []:
    ps = str(page.get("slug") or "").strip("/") if isinstance(page, dict) else ""
    if ps and page.get("live", True) and (ROOT / "lp" / ps / "index.html").is_file():
        live_pages[ps] = page
ROUTED = {p["slug"]: p["route"] for p in live if p.get("route") in live_pages}          # منتج ← صفحة الهبوط المختارة مساراً له
ROUTE_TARGETS = set(ROUTED.values())
MIRROR_SLUGS = {p["slug"] for p in live if SLUG_OK.fullmatch(p["slug"]) and p["slug"] not in RESERVED and managed_dir(p["slug"]) and (not PFX or not (ROOT / PFX).exists() or (ROOT / PFX).is_dir())}
all_slugs = {p.get("slug") for p in products}
PAGE_MIRRORS = {s for s in live_pages if (s not in ROUTE_TARGETS or PFX) and (s not in all_slugs or PFX) and SLUG_OK.fullmatch(s) and s not in RESERVED and managed_dir(s)}      # مع البادئة: كل صفحة هبوط في جذرها (حتى لو كانت مسار منتج أو باسم منتج)
def page_url(slug):
    """رابط صفحة الهبوط: مساراً لمنتج ← رابط المنتج؛ وإلا جذرها النظيف أو /lp/ القديم."""
    for ps, r in ROUTED.items():
        if not PFX and r == slug and ps in MIRROR_SLUGS:
            return f"{BASE}/{ps}/"      # مسار منتج ⟵ جذر المنتج (كصفحة هبوط)
    return f"{BASE}/{slug}/" if slug in PAGE_MIRRORS else f"{BASE}/lp/{slug}/"
# سكربت صغير: يجعل شريط العنوان نظيفاً إن فتح الزائر الرابط القديم (العنوان المعتمد canonical في الجذر)
CLEAN_JS = ("<script>try{var c=document.querySelector('link[rel=canonical]');if(c&&self===top&&!/[?&](noroute|embed|preview)=/.test(location.search)){var u=new URL(c.href);"
            "if(u.host===location.host&&u.pathname!==location.pathname)history.replaceState(null,'',u.pathname+location.search+location.hash)}}catch(e){}</script>")

# Sitemap contains the home page plus active, published products and live page-builder pages.
urls = [] if excluded("", "/") else [f"{BASE}/"]
urls += [url_path(p["slug"]) for p in live if not excluded(p["slug"], f"/p/{p['slug']}/")]
for slug in live_pages:
    if (slug in ROUTE_TARGETS and not PFX) or excluded(slug, f"/lp/{slug}/"):
        continue
    urls.append(page_url(slug))
# Published blog articles and policy pages are included once their generated files exist.
blog_path = ROOT / "assets/data/blog.json"
published_posts = []
if blog_path.exists():
    try:
        blog_data = json.loads(blog_path.read_text(encoding="utf-8"))
        raw_posts = blog_data.get("posts", []) if isinstance(blog_data, dict) else []
        published_posts = [p for p in raw_posts if isinstance(p, dict) and p.get("published") is True
                           and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", str(p.get("slug") or ""))]
    except (OSError, json.JSONDecodeError):
        published_posts = []
if published_posts and (ROOT / "blog" / "index.html").exists() and not excluded("", "/blog/"):
    urls.append(f"{BASE}/blog/")
for post in published_posts:
    slug = str(post["slug"])
    path = f"/blog/{slug}/"
    if (ROOT / "blog" / slug / "index.html").exists() and not excluded(slug, path):
        urls.append(f"{BASE}{path}")
for slug in ("privacy", "returns", "shipping", "terms"):
    path = f"/policy/{slug}/"
    if (ROOT / "policy" / slug / "index.html").exists() and not excluded(slug, path):
        urls.append(f"{BASE}{path}")
if (ROOT / "shop.html").exists() and not excluded("", "/shop.html"):
    urls.append(f"{BASE}/shop.html")
# صفحات هبوط مستقلة مكتوبة يدوياً (lp/<slug>/seo-urls.txt: رابط مطلق في كل سطر، مثل lp/saber-digital-pro): تُضاف إلى الخريطة كما هي
# صفحات SABYOR (scripts/alyssum-pages-exclude.txt) لا تدخل خريطة أليسوم: تُنشَر على sabyor.com ولها خريطتها هناك
_SABYOR_LP = {l.strip() for l in (ROOT / "scripts" / "alyssum-pages-exclude.txt").read_text(encoding="utf-8").splitlines() if l.strip().startswith("lp/") and l.strip().endswith("/")}
for f in sorted((ROOT / "lp").glob("*/seo-urls.txt")):
    if f"lp/{f.parent.name}/" in _SABYOR_LP:
        continue
    for line in f.read_text(encoding="utf-8").splitlines():
        u = line.strip()
        if u.startswith(BASE + "/") and u not in urls:
            urls.append(u)
urls = list(dict.fromkeys(urls))
import subprocess, datetime
def lastmod(u):
    """تاريخ آخر تعديل للصفحة (آخر commit يمسّ ملفها، وإلا تاريخ الملف) — لجنة الخبراء v1.89.132"""
    path = u[len(BASE):].strip("/")
    cands = [ROOT / "index.html"] if not path else [ROOT / path / "index.html", ROOT / "p" / path / "index.html", ROOT / "p" / path.split("/")[-1] / "index.html", ROOT / path]
    f = next((c for c in cands if c.exists()), None)
    if not f:
        return ""
    try:
        d = subprocess.run(["git", "log", "-1", "--format=%cs", "--", str(f.relative_to(ROOT))], cwd=ROOT, capture_output=True, text=True, timeout=10).stdout.strip()
        if d:
            return d
    except Exception:
        pass
    return datetime.date.fromtimestamp(f.stat().st_mtime).isoformat()
(ROOT / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    "".join(f"  <url><loc>{esc(u)}</loc>" + (f"<lastmod>{lastmod(u)}</lastmod>" if lastmod(u) else "") + "</url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
(ROOT / "robots.txt").write_text(
    f"User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /admin\n\nSitemap: {BASE}/sitemap.xml\n", encoding="utf-8")

# Canonical, Open Graph, Product JSON-LD and noindex for published product pages.
S, E = "<!--seo:start-->", "<!--seo:end-->"
n_seo = 0
for p in live:
    f = ROOT / "p" / p["slug"] / "index.html"
    text = f.read_text(encoding="utf-8")
    text = re.sub(re.escape(S) + r".*?" + re.escape(E) + r"\n?", "", text, flags=re.S)
    record = seo_products.get(p["slug"], {}) if isinstance(seo_products, dict) else {}
    # العنوان/الوصف المكتوبان يدوياً في الصفحة يبقيان ما لم يحدّد التاجر قيمة صريحة (seo.json أو seoTitle/seoDesc للمنتج)
    t_match = re.search(r"<title>(.*?)</title>", text, re.S)
    existing_title = html.unescape(t_match.group(1)).strip() if t_match else ""
    custom_title = p.get("seoTitle") or record.get("title")
    title = custom_title or existing_title or f'{p["title"]} | {SITE}'
    desc_match = re.search(r'<meta name="description" content="([^"]*)"', text)
    fallback_desc = html.unescape(desc_match.group(1)) if desc_match else ""
    desc = p.get("seoDesc") or record.get("desc") or fallback_desc or p.get("desc") or seo.get("siteDesc") or ""
    if custom_title:
        text = re.sub(r"<title>.*?</title>", f"<title>{esc(title)}</title>", text, count=1, flags=re.S)
    if desc:
        description_meta = f'<meta name="description" content="{esc(desc)}">'
        if re.search(r'<meta\s+name="description"[^>]*>', text, re.I):
            text = re.sub(r'<meta\s+name="description"[^>]*>', description_meta, text, count=1, flags=re.I)
        else:
            text = text.replace("</head>", description_meta + "\n</head>", 1)
    og_image = p.get("seoImg") or record.get("ogImage") or p.get("cover") or (p.get("images") or [None])[0] or seo.get("ogImage")
    images = [abs_img(og_image)] if og_image else [abs_img(i) for i in (p.get("images") or [])[:5]]
    stock = p.get("stock")
    is_out = stock is not None and int(stock) <= 0
    ld = {"@context": "https://schema.org", "@type": "Product", "name": p["title"], "description": desc, "image": images, "sku": p["slug"],
          "brand": {"@type": "Brand", "name": SITE},
          "offers": {"@type": "Offer", "url": url_path(p["slug"]), "priceCurrency": "DZD", "price": str(int(p.get("price") or 0)),
                     "availability": "https://schema.org/OutOfStock" if is_out else "https://schema.org/InStock",
                     "itemCondition": "https://schema.org/NewCondition"}}
    no_idx = bool(p.get("noindex")) or excluded(p["slug"], f"/p/{p['slug']}/")
    block = (f'{S}\n<link rel="canonical" href="{esc(url_path(p["slug"]))}">\n<meta property="og:locale" content="ar_DZ"><meta property="og:site_name" content="{esc(SITE)}">\n' +
             (f'<meta name="keywords" content="{esc(", ".join(x for x in [p.get("seoFocus"), p.get("seoKw")] if x))}">' if (p.get("seoFocus") or p.get("seoKw")) else "") +
             f'<meta property="og:type" content="product"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{esc(url_path(p["slug"]))}">'
             + (f'<meta property="og:image" content="{esc(images[0])}">' if images else "") +
             ( '<!--seo:noindex:start--><meta name="robots" content="noindex" data-seo-managed="1"><!--seo:noindex:end-->' if no_idx else "") +
             f'\n<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n' +
             f'<script type="application/ld+json">{json.dumps({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": SITE, "item": BASE + "/"}, {"@type": "ListItem", "position": 2, "name": p["title"], "item": url_path(p["slug"])}]}, ensure_ascii=False)}</script>\n' + (CLEAN_JS + "\n" if p["slug"] in MIRROR_SLUGS else "") + f'{E}\n')
    text = text.replace("</head>", block + "</head>", 1)
    f.write_text(text, encoding="utf-8")
    n_seo += 1

# Homepage receives the global title/description and Organization/WebSite JSON-LD.
index = ROOT / "index.html"
text = index.read_text(encoding="utf-8")
text = re.sub(re.escape(S) + r".*?" + re.escape(E) + r"\n?", "", text, flags=re.S)
custom_site_title = str(seo.get("siteTitle") or "").strip()
hm = re.search(r"<title>(.*?)</title>", text, re.S)
site_title = custom_site_title or (html.unescape(hm.group(1)).split("|")[0].split("—")[0].strip() if hm else "") or SITE
site_desc = str(seo.get("siteDesc") or "").strip()
if custom_site_title:      # عنوان الرئيسية الحالي لا يُستبدل إلا إذا حدّد التاجر عنواناً صريحاً
    text = re.sub(r"<title>.*?</title>", f"<title>{esc(site_title)}</title>", text, count=1, flags=re.S)
if site_desc:
    meta = f'<meta name="description" content="{esc(site_desc)}">'
    if re.search(r'<meta\s+name="description"[^>]*>', text, re.I):
        text = re.sub(r'<meta\s+name="description"[^>]*>', meta, text, count=1, flags=re.I)
    else:
        text = text.replace("</head>", meta + "\n</head>", 1)
try:
    _soc = [u for u in (json.loads((ROOT / "assets/data/store.json").read_text(encoding="utf-8")).get("social") or {}).values() if isinstance(u, str) and u.startswith("http")]
except (OSError, ValueError):
    _soc = []
_org = {"@type": "Organization", "name": site_title, "url": BASE + "/", "logo": BASE + "/assets/img/icon-512.png"}
if _soc:
    _org["sameAs"] = _soc
ld = {"@context": "https://schema.org", "@graph": [_org,
                                                   {"@type": "WebSite", "name": site_title, "url": BASE + "/"}]}
home_block = (f'{S}\n<link rel="canonical" href="{BASE}/">\n<meta property="og:locale" content="ar_DZ"><meta property="og:site_name" content="{esc(site_title)}"><meta property="og:url" content="{BASE}/">' + ('<!--seo:noindex:start--><meta name="robots" content="noindex"><!--seo:noindex:end-->' if (excluded("", "/") or _site_noindex) else "")
              + f'<meta property="og:type" content="website"><meta property="og:title" content="{esc(site_title)}">' + (f'<meta property="og:description" content="{esc(site_desc)}">' if site_desc else "")
              + '<meta name="twitter:card" content="summary_large_image">'
              + (f'<meta property="og:image" content="{esc(abs_img(seo.get("ogImage")))}">' if seo.get("ogImage") else "")
              + f'\n<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n{E}\n')
text = text.replace("</head>", home_block + "</head>", 1)
index.write_text(text, encoding="utf-8")

# صفحات الهبوط: noindex عند الاستبعاد، والرابط المعتمد (canonical/og:url) هو الجذر النظيف أو رابط المنتج الذي هي مساره
LS_, LE_ = "<!--seo:lp:start-->", "<!--seo:lp:end-->"
n_pages = 0
for slug in live_pages:
    target = ROOT / "lp" / slug / "index.html"
    text = target.read_text(encoding="utf-8")
    text = robots_tag(text, excluded(slug, f"/lp/{slug}/"))
    text = re.sub(re.escape(LS_) + r".*?" + re.escape(LE_) + r"\s*", "", text, flags=re.S)
    canon = page_url(slug)
    if canon != f"{BASE}/lp/{slug}/":
        text = re.sub(r'(<link rel="canonical" href=")[^"]*(")', lambda m: m.group(1) + esc(canon) + m.group(2), text, count=1)
        text = re.sub(r'(<meta property="og:url" content=")[^"]*(")', lambda m: m.group(1) + esc(canon) + m.group(2), text, count=1)
        text = text.replace("</head>", LS_ + CLEAN_JS + LE_ + "\n</head>", 1)
    target.write_text(text, encoding="utf-8")
    n_pages += 1

# نسخ جذرية حقيقية (بلا تحويل): المنتج ← صفحته أو صفحة الهبوط المختارة مساراً له؛ وصفحات الهبوط الأخرى ← جذرها
def write_mirror(name, src_file, deep=False, strip_clean=False):
    text = src_file.read_text(encoding="utf-8")
    if strip_clean:      # نسخة المنتج ذي المسار تحت /produit/: لا سكربت يبدّل شريط العنوان إلى رابط الصفحة المعتمد (يبقى رابط المنتج ظاهراً)
        text = re.sub(re.escape(LS_) + r".*?" + re.escape(LE_) + r"\s*", "", text, flags=re.S)
    if not deep:
        text = text.replace("../../", "../")      # الجذر: عمق 1؛ تحت البادئة (produit/<slug>/) العمق 2 كمصدره فلا تغيير للمسارات
    text = text.replace(MIRROR_MARK, "")
    text = re.sub(r"<head>", "<head>" + MIRROR_MARK, text, count=1) if "<head>" in text else MIRROR_MARK + text
    d = (ROOT / PFX / name) if deep else (ROOT / name)
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text(text, encoding="utf-8")
def write_redirect(old, href, abs_target, title):
    directory = ROOT / old
    directory.mkdir(exist_ok=True)
    (directory / "index.html").write_text(f'<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head>{REDIRECT_MARK}<meta charset="utf-8"><title>{esc(title)} — {esc(SITE)}</title>'
                      f'<link rel="canonical" href="{esc(abs_target)}"><meta http-equiv="refresh" content="0;url={esc(href)}"><meta name="viewport" content="width=device-width,initial-scale=1">'
                      f'<script>location.replace({json.dumps(href)}+location.search+location.hash)</script></head>'
                      f'<body><p>انتقلت هذه الصفحة إلى <a href="{esc(href)}">{esc(title)}</a></p></body></html>\n', encoding="utf-8")
made = 0
for slug in sorted(MIRROR_SLUGS):
    route = ROUTED.get(slug)
    src_f = ROOT / "lp" / route / "index.html" if route else ROOT / "p" / slug / "index.html"
    if PFX:
        write_mirror(slug, src_f, deep=True, strip_clean=bool(route))
        if slug not in PAGE_MIRRORS:      # صفحة هبوط بالاسم نفسه تحتل الجذر فلا تحويل هناك
            write_redirect(slug, f"/{PFX}/{slug}/", url_path(slug), by_slug[slug]["title"])      # الرابط القديم /<slug>/ يبقى يعمل (روابط الإعلانات المنشورة)
    else:
        write_mirror(slug, src_f)      # منتج بمسار صفحة هبوط (أو بلا بادئة): النسخة في الجذر
    made += 1
for slug in sorted(PAGE_MIRRORS):
    write_mirror(slug, ROOT / "lp" / slug / "index.html")
    made += 1

# روابط ووردبريس القديمة تحوّل إلى الرابط النظيف الجديد
aliases = {k: v for k, v in json.loads((ROOT / "redirects.json").read_text(encoding="utf-8")).items() if not k.startswith("_")}
stubs = 0
alias_names = set()
for old, new in aliases.items():
    if new not in by_slug or not SLUG_OK.fullmatch(old) or old in RESERVED or old in MIRROR_SLUGS or old in PAGE_MIRRORS:
        continue
    directory = ROOT / old
    target = directory / "index.html"
    if directory.exists() and not (target.exists() and REDIRECT_MARK in target.read_text(encoding="utf-8")):
        continue
    directory.mkdir(exist_ok=True)
    href = ((f"/{PFX}/{new}/" if PFX else f"/{new}/") if new in MIRROR_SLUGS else f"/p/{new}/")
    abs_target = url_path(new)
    title = by_slug[new]["title"]
    target.write_text(f'<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head>{REDIRECT_MARK}<meta charset="utf-8"><title>{esc(title)} — {esc(SITE)}</title>'
                      f'<link rel="canonical" href="{esc(abs_target)}"><meta http-equiv="refresh" content="0;url={esc(href)}"><meta name="viewport" content="width=device-width,initial-scale=1">'
                      f'<script>location.replace({json.dumps(href)}+location.search+location.hash)</script></head>'
                      f'<body><p>انتقلت هذه الصفحة إلى <a href="{esc(href)}">{esc(title)}</a></p></body></html>\n', encoding="utf-8")
    alias_names.add(old)
    stubs += 1
# ما لم يعد له مصدر (منتج مُعطَّل أو صفحة محذوفة) تُحذف نسخته الجذرية
keep = MIRROR_SLUGS | PAGE_MIRRORS | alias_names
for directory in ROOT.iterdir():
    target = directory / "index.html"
    if directory.is_dir() and directory.name not in keep and target.exists():
        txt = target.read_text(encoding="utf-8")
        if MIRROR_MARK in txt or REDIRECT_MARK in txt:
            target.unlink()
            directory.rmdir()
if PFX and (ROOT / PFX).is_dir():      # نسخ تحت البادئة لم يعد لها منتج (مُعطَّل/محذوف) تُحذف
    for directory in (ROOT / PFX).iterdir():
        target = directory / "index.html"
        if directory.is_dir() and directory.name not in MIRROR_SLUGS and target.exists() and MIRROR_MARK in target.read_text(encoding="utf-8"):
            target.unlink(); directory.rmdir()
# صفحة حساب الزبون لا تُفهرَس
_acc = ROOT / "account.html"
if _acc.exists():
    _t = _acc.read_text(encoding="utf-8")
    if 'name="robots"' not in _t:
        _acc.write_text(_t.replace("</head>", '<meta name="robots" content="noindex,nofollow">\n</head>', 1), encoding="utf-8")
print(f"sitemap: {len(urls)} رابط | SEO: {n_seo} منتج، {n_pages} صفحة منشورة | نسخ جذرية: {made} | تحويلات قديمة: {stubs} | النطاق: {DOMAIN}")
