"""مكوّنات HTML المشتركة لبوابة Sabyor: رموز، شعار، head/JSON-LD، ترويسة، رأس قسم، صور، تذييل.
منطق مُنتَقَل حرفياً من build.py القديم (P0)؛ الوحيد الجديد: معاملات `page` (مدخل السجل) لبناء المسارات/الروابط بدل ثوابت الصفحة الرئيسية — وتُنتج للصفحة home البايتات نفسها."""
import html, json, posixpath, re

from .config import HERE, BASE, LANGS, NAME, WA, WA_SHOW, EMAIL, content, page_dir, page_url, home_prefix, rel_to, _json_if_exists

def esc(s): return html.escape(str(s), quote=True)
def em(s):  return re.sub(r"\*([^*]+)\*", r"<em>\1</em>", esc(s))
def plain(s): return re.sub(r"\*([^*]+)\*", r"\1", str(s))

ICONS = {
 "arrow": '<path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
 "check": '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
 "plus": '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
 "menu": '<path d="M4 8h16M4 16h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
 "x": '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
 "wa": '<path d="M12 3.2a8.7 8.7 0 0 0-7.5 13.1L3.3 20.7l4.5-1.2A8.7 8.7 0 1 0 12 3.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 8.3c.2-.4.5-.4.8-.4l.6 1.4c0 .3-.5.8-.7 1 .6 1.2 1.6 2.1 2.8 2.7.3-.3.7-.9 1-.9l1.4.7c0 .4-.2 1.2-1 1.5-1.8.6-5.8-1.8-6.2-4.5 0-.6.4-1.1 1.3-1.5z" fill="currentColor"/>',
 "mail": '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4 7.5l8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
 "info": '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 11v5M12 8v.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
 "compass": '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.5 8.5l-2 5-5 2 2-5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
 "globe": '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.8 12h16.4M12 3.5c2.6 2.5 3.8 5.3 3.8 8.5s-1.2 6-3.8 8.5c-2.6-2.5-3.8-5.3-3.8-8.5s1.2-6 3.8-8.5z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
 "layers": '<path d="M12 4l8.5 4.5L12 13 3.5 8.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>',
 "funnel": '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
 "shield": '<path d="M12 3.5l7 2.8v5.4c0 4.2-2.9 7.3-7 8.8-4.1-1.5-7-4.6-7-8.8V6.3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.8 12.2l2.4 2.4 4-4.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
 "team": '<circle cx="8.5" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="16.5" cy="10" r="2.4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 19c.4-3 2.8-4.8 5.5-4.8S13.600 16 14 19M14.500 15.200c.7-.2 1.300-.3 2-.3 2.200 0 4 1.300 4.500 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
}
def ic(name, cls="i"):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><use href="#i-{name}"/></svg>'
SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' + "".join(f'<symbol id="i-{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in ICONS.items()) + '</defs></svg>'
def brand_img(A, cls="logo-img"):
    """شعار Sabyor (صورة شفافة 279×90 مع نسخة 2x) — مقدَّم من صاحب المتجر؛ يُولَّد بـmake-brand.py إلى assets/brand/."""
    return (f'<img class="{cls}" src="{A}brand/sabyor-logo.webp" srcset="{A}brand/sabyor-logo.webp 1x, {A}brand/sabyor-logo@2x.webp 2x" '
            f'width="279" height="90" alt="" decoding="async">')

def icon_links(A):
    """أيقونة العلامة: favicon (ico/png) + apple-touch-icon."""
    return (f'<link rel="icon" href="{A}brand/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" href="{A}brand/icon-32.png" type="image/png" sizes="32x32">'
            f'<link rel="icon" href="{A}brand/icon-192.png" type="image/png" sizes="192x192"><link rel="apple-touch-icon" href="{A}brand/apple-touch-icon.png" sizes="180x180"><link rel="manifest" href="{A}brand/sabyor.webmanifest">')

LOGO = '<svg class="mk" viewBox="0 0 34 34" aria-hidden="true" focusable="false"><rect x="1" y="1" width="32" height="32" rx="10" fill="none" stroke="rgba(255,255,255,.22)"/><path d="M23.200 11.200c-1.900-2.100-7.700-2.200-9.400.9-1.500 2.800 1 4.300 4 5 3.200.8 5.800 2.200 4.400 5.200-1.800 3.300-7.800 3-10 .6" fill="none" stroke="#c9ff2f" stroke-width="2.600" stroke-linecap="round"/><circle cx="26" cy="8" r="2" fill="#c9ff2f"/></svg>'

def rel(lang, page=None):
    """مسارات نسبية من صفحة (لغة + مسار الصفحة في السجل): (جذر الأصول، رابط كل لغة لهذه الصفحة).
    للصفحة home (المسار فارغ) تُنتج القيم نفسها التي كانت مكتوبة يدوياً: en → assets/ و ./ fr/ ar/ ..."""
    cur = page_dir(lang, page)
    r = lambda target: (posixpath.relpath(target or ".", cur or ".") + "/")
    return r("assets"), {l: r(page_dir(l, page)) for l in LANGS}

def _own_meta(c, page):
    """بيانات SEO الخاصة بصفحة غير الرئيسية (content[<id>].meta)، وإلا بيانات الرئيسية."""
    if page and page.get("apps") and "apps" in c:               # SABYOR APPS: بيانات SEO من content/apps.json
        m = dict(c["meta"]); m.update(c["apps"]["pages"][page["apps"]]["meta"]); return m
    if page and page.get("path", "").strip("/"):
        k = {"ecommerce": "ecom"}.get(page["id"], page["id"])
        if k in c and "meta" in c[k]:
            m = dict(c["meta"]); m.update(c[k]["meta"]); return m
    return c["meta"]

def jld(c, lang, page=None):
    url = page_url(lang, page)
    svcs = c["services"]["list"]
    org = {"@type": ["Organization", "ProfessionalService"], "@id": BASE + "/#org", "name": NAME, "url": BASE + "/", "email": EMAIL, "telephone": "+" + WA,
           "description": c["ld"]["orgDescription"], "areaServed": c["ld"]["areaServed"], "knowsLanguage": ["en", "fr", "ar"],
           "contactPoint": [{"@type": "ContactPoint", "contactType": "sales", "email": EMAIL, "telephone": "+" + WA, "availableLanguage": ["English", "French", "Arabic"]}],
           "makesOffer": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": s["name"], "description": s["short"], "provider": {"@id": BASE + "/#org"}, "serviceType": c["ld"]["serviceType"]}} for s in svcs]}
    own = _own_meta(c, page)
    webpage = {"@type": "WebPage", "@id": url + "#page", "url": url, "name": own["title"], "description": own["description"], "inLanguage": lang, "isPartOf": {"@id": BASE + "/#site"}, "about": {"@id": BASE + "/#org"}}
    site = {"@type": "WebSite", "@id": BASE + "/#site", "url": BASE + "/", "name": NAME, "inLanguage": ["en", "fr", "ar"], "publisher": {"@id": BASE + "/#org"}}
    faq = {"@type": "FAQPage", "@id": url + "#faq", "inLanguage": lang, "mainEntity": [{"@type": "Question", "name": q["q"], "acceptedAnswer": {"@type": "Answer", "text": q["a"]}} for q in c["faq"]["items"]]}
    graph = [org, site, webpage] + ([faq] if not (page and page.get("path", "").strip("/")) else [])   # الأسئلة الشائعة في الرئيسية فقط
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, separators=(",", ":"))

# صفحة منصة التجارة تضمّ معاينتين حيّتين (iframe) من مجلد demo/ في الأصل نفسه: لا إطار من أي أصل آخر
FRAME_CSP = '<meta http-equiv="Content-Security-Policy" content="frame-src \'self\'">\n'

def head(c, lang, ver, page=None):
    A, L = rel(lang, page)
    m = _own_meta(c, page)
    t, d = m["title"], m["description"]
    og = f"{BASE}/assets/og-{lang}.jpg"
    pre = ['cairo-latin-wght-normal.woff2'] if lang != "ar" else ['cairo-arabic-wght-normal.woff2', 'cairo-latin-wght-normal.woff2']
    alts = "".join(f'<link rel="alternate" hreflang="{l}" href="{page_url(l, page)}">' for l in LANGS) + f'<link rel="alternate" hreflang="x-default" href="{page_url("en", page)}">'
    return f'''<!doctype html>
<html lang="{lang}" dir="{c["dir"]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(t)}</title>
<meta name="description" content="{esc(d)}">
<link rel="canonical" href="{page_url(lang, page)}">
{alts}
<meta name="robots" content="{"index,follow,max-image-preview:large" if not page or page.get("indexable", True) else "noindex,follow"}">
{FRAME_CSP if page and page.get("id") == "ecommerce" else ""}<meta name="theme-color" content="#090b0a">
<meta name="color-scheme" content="dark">
<meta property="og:type" content="website"><meta property="og:site_name" content="{NAME}"><meta property="og:locale" content="{c["locale"]}">
{"".join(f'<meta property="og:locale:alternate" content="{content(l)["locale"]}">' for l in LANGS if l != lang)}
<meta property="og:title" content="{esc(m["ogTitle"])}"><meta property="og:description" content="{esc(m["ogDescription"])}">
<meta property="og:url" content="{page_url(lang, page)}"><meta property="og:image" content="{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{esc(plain(c["hero"]["title"]))}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(m["ogTitle"])}"><meta name="twitter:description" content="{esc(m["ogDescription"])}"><meta name="twitter:image" content="{og}">
{icon_links(A)}
{"".join(f'<link rel="preload" href="{A}fonts/{f}" as="font" type="font/woff2" crossorigin>' for f in pre)}
<link rel="stylesheet" href="{A}css/site.css?v={ver}">
<script>document.documentElement.classList.add("js")</script>
<script type="application/ld+json">{jld(c, lang, page)}</script>
</head>'''

def apps_link(c, lang, page=None, li=False, arrow=False, key="nav"):
    """رابط SABYOR Apps (/apps/) في الترويسة والقائمة والتذييل: مسار نسبي من rel_to (مركز التطبيقات صفحة واحدة؛ لا كتالوج موازٍ).
    في صفحات المركز نفسها (apps/…) يحمل aria-current حين تكون الصفحة هي /apps/ نفسها."""
    href = rel_to(lang, "apps", page)
    cur = ' aria-current="page"' if page and page.get("id") == "apps" else ""
    a = f'<a class="nav-apps" href="{href}"{cur}>{esc(c[key]["apps"])}{ic("arrow","arr") if arrow else ""}</a>'
    return f"<li>{a}</li>" if li else a

def header(c, lang, page=None):
    A, L = rel(lang, page)
    hp = home_prefix(lang, page); logo_href = hp or L[lang]
    nav = "".join(f'<a href="{hp}#{i["id"]}" data-spy="{i["id"]}">{esc(i["label"])}</a>' for i in c["nav"]["items"]) + apps_link(c, lang, page)
    sw = "".join(f'<a href="{L[l]}" data-lang-link hreflang="{l}" lang="{l}" title="{esc(content(l)["name"])}"' + (' aria-current="true"' if l == lang else "") + f'>{l.upper()}</a>' for l in LANGS)
    return f'''<body>
{SPRITE}
<a class="skip" href="#main">{esc(c["ui"]["skip"])}</a>
<header class="hdr" id="hdr"><div class="wrap in">
<a class="logo" href="{logo_href}" aria-label="{esc(c["ui"]["home"])}">{brand_img(A)}</a>
<nav class="nav" aria-label="{esc(c["ui"]["mainNav"])}">{nav}</nav>
<div class="actions"><div class="lang" role="group" aria-label="{esc(c["ui"]["langLabel"])}">{sw}</div><a class="btn primary sm" href="{hp}#contact">{esc(c["nav"]["cta"])}{ic("arrow","arr")}</a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="panel" aria-label="{esc(c["ui"]["menuOpen"])}" data-open="{esc(c["ui"]["menuOpen"])}" data-close="{esc(c["ui"]["menuClose"])}">{ic("menu","b")}{ic("x","x")}</button></div>
</div></header>
<div class="panel" id="panel" aria-hidden="true"><nav aria-label="{esc(c["ui"]["mainNav"])}">{"".join(f'<a href="{hp}#{i["id"]}">{esc(i["label"])}{ic("arrow","arr")}</a>' for i in c["nav"]["items"])}{apps_link(c, lang, page, arrow=True)}</nav><a class="btn primary" href="{hp}#contact">{esc(c["nav"]["cta"])}{ic("arrow","arr")}</a></div>
<main id="main">'''

def sh(n, hid, eyebrow, title, lead=""):
    """رأس قسم: رقم + عنوان صغير، ثم العنوان الكبير والمقدمة (قصيرة)."""
    return (f'<div class="sh"><p class="eyebrow rv"><span class="sn">{n:02d}</span>{esc(eyebrow)}</p><div class="st">'
            f'<h2 class="h2 rv" id="{hid}" style="--d:.06s">{em(title)}</h2>' + (f'<p class="lead rv" style="--d:.12s">{esc(lead)}</p>' if lead else "") + '</div></div>')

# ───────── الصور: WebP/AVIF متعددة العروض من make-images.py (images.json = الأسماء والعروض والأبعاد) ─────────
IMG = _json_if_exists(HERE / "images.json")

def pic(name, alt, sizes, A, eager=False, cls=""):
    """<picture> بمصدرَي AVIF وWebP وsrcset وأبعاد صريحة (لا CLS). الصورة العلوية (LCP) eager + fetchpriority، والباقي lazy."""
    m = IMG[name]; ws = m["widths"]
    ss = lambda ext: ", ".join(f"{A}img/{name}-{w}.{ext} {w}w" for w in ws)
    load = 'fetchpriority="high" decoding="async"' if eager else 'loading="lazy" decoding="async"'
    return (f'<picture><source type="image/avif" srcset="{ss("avif")}" sizes="{sizes}"><source type="image/webp" srcset="{ss("webp")}" sizes="{sizes}">'
            f'<img{(" class=" + chr(34) + cls + chr(34)) if cls else ""} src="{A}img/{name}-{ws[-1]}.webp" width="{m["w"]}" height="{m["h"]}" alt="{esc(alt)}" {load}></picture>')


def footer(c, lang, page=None):
    A, L = rel(lang, page); f = c["footer"]; hp = home_prefix(lang, page); logo_href = hp or L[lang]
    soc = _json_if_exists(HERE / "social.json")
    social_html = ("<ul class=\"soc\" aria-label=\"" + esc(f["social"]) + "\">" + "".join(f'<li><a href="{esc(u)}" target="_blank" rel="noopener noreferrer me">{esc(n)}</a></li>' for n, u in soc.items()) + "</ul>") if soc else ""
    # الخدمات في الذيل: مجموعات بعناوين قصيرة وروابط على شكل أزرار صغيرة (بدل قائمة جمل طويلة)
    svc = "".join(f'<div class="fg"><h5>{esc(g["ft"])}</h5><ul class="chips">' + "".join(f'<li><a href="{hp}#svc-{s["id"]}">{esc(s["ft"])}</a></li>' for s in c["services"]["list"] if s["group"] == g["id"]) + '</ul></div>' for g in c["services"]["groups"])
    nav = "".join(f'<li><a href="{hp}#{i["id"]}">{esc(i["label"])}</a></li>' for i in c["nav"]["items"])
    sw = "".join(f'<a href="{L[l]}" data-lang-link hreflang="{l}" lang="{l}" title="{esc(content(l)["name"])}"' + (' aria-current="true"' if l == lang else "") + f'>{l.upper()}</a>' for l in LANGS)
    return f'''</main>
<footer class="ft"><div class="wrap"><div class="top"><div class="about"><a class="logo" href="{logo_href}" aria-label="{esc(c["ui"]["home"])}">{brand_img(A)}</a><p>{esc(f["tagline"])}</p><div class="lang" role="group" aria-label="{esc(c["ui"]["langLabel"])}">{sw}</div></div>
<nav aria-label="{esc(c["ui"]["footerNav"])}"><h4>{esc(f["colCompany"])}</h4><ul>{nav}{apps_link(c, lang, page, li=True, key="footer")}<li><a href="{hp}#contact">{esc(c["nav"]["cta"])}</a></li></ul></nav>
<div class="ct"><h4>{esc(f["colContact"])}</h4><ul><li><a href="https://wa.me/{WA}" target="_blank" rel="noopener noreferrer">{ic("wa")}<span>{esc(f["whatsapp"])} · <bdi dir="ltr">{WA_SHOW}</bdi></span></a></li><li><a href="mailto:{EMAIL}">{ic("mail")}<span><bdi dir="ltr">{EMAIL}</bdi></span></a></li></ul>{social_html}<p class="avail">{esc(f["availability"])}</p></div></div>
<nav class="fsvc" aria-label="{esc(f["colServices"])}"><h4>{esc(f["colServices"])}</h4><div class="fgs">{svc}</div></nav>
<div class="bot"><span>{esc(f["legal"])}</span><a href="#top">{esc(c["ui"]["backToTop"])} ↑</a></div></div></footer>
<script src="{A}js/site.js?v=JSVER" defer></script>
</body></html>'''

