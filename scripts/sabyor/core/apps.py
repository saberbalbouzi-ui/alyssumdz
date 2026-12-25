"""SABYOR APPS — مركز التطبيقات داخل منصة Sabyor: /apps ثم /apps/product-scout و/apps/account.
المصدر الوحيد لقائمة التطبيقات: content/apps-catalog.json (محايد اللغة) + نصوص كل تطبيق في content/apps.json (ثلاث لغات).
لا يغيّر مخرجات الصفحات الحالية: أصوله (css/js/صورة) ملفات منفصلة وأيقوناته في سبرايت خاص (a-…)."""
import hashlib, json
from urllib.parse import quote

from . import config
from .config import HERE, LANGS, content, page_dir, rel_to
from .components import esc, em, ic, LOGO, SPRITE, brand_img, head, footer, rel

_CAT = None
_TXT = None

def catalog():
    global _CAT
    if _CAT is None:
        _CAT = json.load(open(HERE / "content" / "apps-catalog.json", encoding="utf-8"))
    return _CAT

def texts(lang):
    global _TXT
    if _TXT is None:
        _TXT = json.load(open(HERE / "content" / "apps.json", encoding="utf-8"))
    return _TXT[lang]

# ───────── أيقونات (سبرايت خاص؛ المعرّفات a-…) ─────────
def _p(*d):
    return "".join(f'<path d="{x}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' for x in d)

AICONS = {
 "home": _p("M4 11l8-6.5 8 6.5v8a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"),
 "grid": _p("M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z"),
 "help": _p("M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z", "M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.9-1.1 1.7", "M12 16.6v.1"),
 "cube": _p("M12 3.5l7.5 4v9l-7.5 4-7.5-4v-9z", "M4.5 7.5L12 11.500l7.500-4M12 11.500v9"),
 "search": _p("M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13z", "M15.300 15.300L20 20"),
 "cart": _p("M3.500 4.500h2.300l2 10.200h9.500l1.800-7.200H6.700", "M9.500 19.300v.1M16.500 19.300v.1"),
 "image": _p("M4.500 5.500h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z", "M3.800 16.500l4.700-4.700 3.500 3.500 2.500-2.500 5.700 5.700", "M15.500 9.500v.1"),
 "megaphone": _p("M4 10v4h3l8 4V6L7 10z", "M18.500 9.500a3.500 3.500 0 0 1 0 5M7.500 14.500l1 4.500h2.500l-.8-3.500"),
 "doc": _p("M7 3.500h7l4 4v13H7z", "M14 3.500v4h4M9.500 12h6M9.500 15.500h6"),
 "chip": _p("M8 8h8v8H8z", "M10 4v4M14 4v4M10 16v4M14 16v4M4 10h4M4 14h4M16 10h4M16 14h4"),
 "code": _p("M8.500 8l-4 4 4 4M15.500 8l4 4-4 4M13.500 6l-3 12"),
 "star": _p("M12 4l2.400 5 5.400.7-4 3.800 1 5.400L12 16.200 7.200 18.900l1-5.400-4-3.800 5.400-.7z"),
 "gear": _p("M12 15.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z", "M19 12l1.700-1-1.200-2.800-2 .3-1.400-1.400.300-2L13.600 3.500l-1 1.700h-2L9.600 3.500 6.800 4.700l.3 2-1.400 1.400-2-.3L2.500 10.600l1.700 1v2l-1.700 1 1.200 2.800 2-.3 1.400 1.400-.3 2 2.800 1.200 1-1.700h2l1 1.700 2.800-1.200-.3-2 1.400-1.400 2 .3 1.200-2.800-1.700-1z"),
 "rocket": _p("M14 4.500c3 .2 5.300 2.500 5.500 5.500-2 3.500-5 6-8.500 7.500l-4.500-4.500C8 9.500 10.500 6.500 14 4.500z", "M15.500 8.500v.1M7.500 13.500c-2 .5-3 2.500-3 5 2.500 0 4.500-1 5-3", "M12 19l.5 3 3-2"),
 "diamond": _p("M7 4.500h10l3.500 5L12 20 3.500 9.500z", "M3.500 9.500h17M9.500 4.500L8 9.500l4 10.500 4-10.500-1.500-5"),
 "user": _p("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4.500 20c.6-3.600 3.500-5.500 7.500-5.500s6.900 1.900 7.500 5.500"),
 "login": _p("M13.500 4.500h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-5", "M4 12h10M10.500 8L14.500 12l-4 4"),
 "bag": _p("M5.500 8.500h13l-.9 11h-11.200z", "M9 8.500V7a3 3 0 0 1 6 0v1.500", "M9.500 12.500c.3 1.200 1.300 1.800 2.500 1.800s2.200-.6 2.500-1.800"),
 "form": _p("M6 3.500h12a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z", "M8.500 8.500h7M8.500 12h7M8.500 15.500h4"),
 "play": _p("M8.500 6.500v11l9-5.500z"),
 "link": _p("M10 14a3.500 3.500 0 0 0 5 0l3-3a3.500 3.500 0 0 0-5-5l-.8.8", "M14 10a3.500 3.500 0 0 0-5 0l-3 3a3.500 3.500 0 0 0 5 5l.8-.8"),
 "layers": _p("M12 4l8.500 4.500L12 13 3.500 8.500z", "M3.500 12.500L12 17l8.500-4.500M3.500 16.500L12 21l8.500-4.500"),
 "bolt": _p("M13 3.500L5.500 13.500H11l-1 7 7.500-10H12z"),
 "shield": _p("M12 3.500l7 2.800v5.400c0 4.200-2.900 7.300-7 8.800-4.100-1.500-7-4.600-7-8.800V6.300z", "M8.800 12.200l2.400 2.400 4-4.400"),
 "box": _p("M4.500 8.500l7.500 4 7.500-4M12 12.500v8M4.500 8.500v8l7.500 4 7.500-4v-8L12 4.500z"),
 "calc": _p("M6.500 3.500h11a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z", "M8.500 7.500h7M9 12v.1M12 12v.1M15 12v.1M9 16v.1M12 16v.1M15 16v.1"),
 "scale": _p("M12 4v16M7 20h10M5 7.500h14", "M5 7.500l-2.500 6a3 3 0 0 0 5 0zM19 7.500l-2.500 6a3 3 0 0 0 5 0z"),
 "chart": _p("M4.500 19.500h15", "M7 16v-4.500M12 16V7.500M17 16v-7"),
 "capture": _p("M4.500 9V5.500a1 1 0 0 1 1-1H9M15 4.500h3.500a1 1 0 0 1 1 1V9M19.500 15v3.500a1 1 0 0 1-1 1H15M9 19.500H5.500a1 1 0 0 1-1-1V15", "M12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z"),
 "ai": _p("M10.500 5l1.300 3.700L15.500 10l-3.700 1.300L10.500 15l-1.300-3.700L5.500 10l3.700-1.300z", "M17.500 13l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z"),
 "globe": _p("M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z", "M3.800 12h16.400M12 3.500c2.600 2.500 3.800 5.300 3.800 8.500s-1.200 6-3.800 8.500c-2.600-2.500-3.800-5.300-3.800-8.500s1.200-6 3.800-8.500z"),
 "chev": _p("M6 9.500l6 6 6-6"),
 "arrow": _p("M5 12h14M13 6l6 6-6 6"),
 "check": _p("M5 12.500l4.500 4.500L19 7.500"),
 "clock": _p("M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z", "M12 7.500V12l3 2"),
 "menu": _p("M4 8h16M4 16h16"),
 "x": _p("M6 6l12 12M18 6L6 18"),
}
ASPRITE = ('<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>'
           + "".join(f'<symbol id="a-{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in AICONS.items()) + '</defs></svg>')

def ai(name, cls="ai"):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><use href="#a-{name}"/></svg>'

# ───────── أصول الصفحات ─────────
def _assets():
    return {"assets/css/apps.css": ("css", "apps.css"), "assets/js/apps.js": ("js", "apps.js"),
            "assets/img/apps/scout-ar.webp": ("img/apps", "scout-ar.webp")}

def asset_files():
    return {out: (HERE / d / f).read_bytes() for out, (d, f) in _assets().items()}

def asset_version():
    h = hashlib.md5()
    for out in sorted(_assets()):
        d, f = _assets()[out]; h.update((HERE / d / f).read_bytes())
    return h.hexdigest()[:8]

# ───────── روابط ─────────
def link(lang, page, target):
    """رابط نسبي من صفحة إلى معرّف صفحة، أو مسار «معرّف#مرساة» لصفحة موجودة."""
    pid, _, frag = target.partition("#")
    return rel_to(lang, pid, page) + ("#" + frag if frag else "")

def _app_href(lang, page, a):
    if a.get("page"): return link(lang, page, a["page"])
    if a.get("href"): return link(lang, page, a["href"])
    return ""

# ───────── الترويسة ─────────
LANG_NAMES = {"en": "English", "fr": "Français", "ar": "العربية"}

def apps_header(c, lang, page, active):
    T = c["apps"]; N = T["nav"]; A, L = rel(lang, page)
    home = link(lang, page, "apps"); hub = lambda frag: home + "#" + frag
    # أول عنصر «الموقع» = عودة إلى الموقع العام SABYOR (الشعار يبقى رابط مركز التطبيقات)
    items = [("home", "home", link(lang, page, "home"), N["site"], "home"), ("explore", "grid", hub("apps"), N["explore"], "explore"),
             ("cats", "grid", hub("cats"), N["cats"], "cats"), ("how", "help", hub("how"), N["how"], "how"),
             ("mine", "cube", link(lang, page, "apps_account"), N["mine"], "mine")]
    icons = {"home": "home", "explore": "search", "cats": "grid", "how": "help", "mine": "cube"}
    def a(it, cls=""):
        k, _, href, label, _k = it
        cur = ' aria-current="page"' if k == active else ""
        return f'<a href="{href}"{cur}>{ai(icons[k])}<span>{esc(label)}</span></a>'
    nav = "".join(a(it) for it in items)
    login, register = link(lang, page, "login"), link(lang, page, "register")
    cur = LANG_NAMES[lang]
    langs = "".join(f'<a href="{L[l]}" data-lang-link hreflang="{l}" lang="{l}"' + (' aria-current="true"' if l == lang else "") + f'><b>{l.upper()}</b><span>{LANG_NAMES[l]}</span></a>' for l in LANGS)
    panel_nav = "".join(f'<a href="{it[2]}">{esc(it[3])}{ai("arrow","arr")}</a>' for it in items)
    return f'''<body>
{SPRITE}{ASPRITE}
<a class="skip" href="#main">{esc(c["ui"]["skip"])}</a>
<header class="hdr a-hdr" id="hdr"><div class="wrap in">
<a class="logo a-logo" href="{home}" aria-label="{esc(N["logo"])}">{brand_img(A)}<span class="a-tag">APPS</span></a>
<nav class="nav a-nav" aria-label="{esc(N["aria"])}">{nav}</nav>
<div class="actions"><details class="a-lang"><summary aria-label="{esc(c["ui"]["langLabel"])}">{ai("globe")}<b>{lang.upper()}</b>{ai("chev","chev")}</summary><div class="a-lang-m" role="group" aria-label="{esc(c["ui"]["langLabel"])}">{langs}</div></details>
<a class="btn sm a-in" href="{login}">{esc(N["signin"])}{ai("login")}</a><a class="btn primary sm a-up" href="{register}">{ai("user")}{esc(N["signup"])}</a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="panel" aria-label="{esc(c["ui"]["menuOpen"])}" data-open="{esc(c["ui"]["menuOpen"])}" data-close="{esc(c["ui"]["menuClose"])}">{ic("menu","b")}{ic("x","x")}</button></div>
</div></header>
<div class="panel a-panel" id="panel" aria-hidden="true"><nav aria-label="{esc(N["aria"])}">{panel_nav}</nav><div class="a-pbtn"><a class="btn" href="{login}">{esc(N["signin"])}{ai("login")}</a><a class="btn primary" href="{register}">{ai("user")}{esc(N["signup"])}</a></div></div>
<main id="main" class="a-main">'''

# ───────── بطاقة التطبيق (مكوّن موحّد) ─────────
def app_card(c, lang, page, a):
    T = c["apps"]; it = T["items"][a["id"]]; st = a["status"]
    href = _app_href(lang, page, a)
    live = bool(href) and st != "soon"
    badge = f'<span class="a-badge s-{st}">{esc(T["status"][st])}{ai("check" if st != "soon" else "clock")}</span>'
    if live:
        label = T["act"]["details"] if a.get("featured_cta") or a.get("page") else T["act"]["more"]
        cta = f'<a class="btn sm {"primary" if a.get("page") else ""}" href="{href}" aria-label="{esc(label)} — {esc(it["name"])}">{ai("arrow","arr")}{esc(label)}</a>'
    else:
        cta = f'<span class="btn sm a-off" role="text">{esc(T["act"]["soon"])}</span>'
    hi = " is-hi" if a.get("page") else ""
    return (f'<article class="a-card{hi}" data-cat="{a["cat"]}" data-app="{a["id"]}"><div class="a-card-top"><span class="a-ico t-{a["tone"]}">{ai(a["icon"])}</span>'
            f'<div class="a-card-id"><h3>{esc(it["name"])}</h3><p class="a-sub">{esc(it["tag"])}</p></div>{badge}</div>'
            f'<p class="a-desc">{esc(it["desc"])}</p>{cta}</article>')

# ───────── أقسام الرئيسية ─────────
def _tiles():
    return ('<span class="a-tile a-t1 t-orange" aria-hidden="true">' + ai("cart") + '</span><span class="a-tile a-t2 t-purple" aria-hidden="true">' + ai("ai") +
            '</span><span class="a-tile a-t3 t-teal" aria-hidden="true">' + ai("image") + '</span><span class="a-tile a-t4 t-green" aria-hidden="true">' + ai("chart") + '</span>')

SWOOSH = ('<svg class="a-swoosh" viewBox="0 0 640 320" aria-hidden="true" focusable="false" preserveAspectRatio="none"><defs><linearGradient id="a-sw" x1="0" x2="1">'
          '<stop offset="0" stop-color="#c9ff2f" stop-opacity="0"/><stop offset=".45" stop-color="#c9ff2f" stop-opacity=".9"/><stop offset="1" stop-color="#c9ff2f" stop-opacity="0"/></linearGradient></defs>'
          '<path d="M10 250C150 300 330 300 470 230S620 90 632 40" fill="none" stroke="url(#a-sw)" stroke-width="3" stroke-linecap="round"/>'
          '<path d="M30 270C170 318 350 312 490 244S626 120 636 70" fill="none" stroke="url(#a-sw)" stroke-width="1.4" stroke-linecap="round" opacity=".6"/></svg>')

def _scout_img(A, alt, eager=False):
    h = hashlib.md5((HERE / "img/apps/scout-ar.webp").read_bytes()).hexdigest()[:8]
    load = 'fetchpriority="high" decoding="async"' if eager else 'loading="lazy" decoding="async"'
    return f'<img src="{A}img/apps/scout-ar.webp?v={h}" width="1400" height="873" alt="{esc(alt)}" {load}>'

def s_hero(c, A):
    H = c["apps"]["pages"]["home"]["hero"]; link_apps = "#apps"
    return f'''<section class="a-hero" id="top" aria-labelledby="h-hero"><div class="wrap a-hero-in">
<div class="a-hero-txt"><span class="a-pill rv">{esc(H["badge"])}</span><h1 class="h1 a-h1 rv" id="h-hero" style="--d:.05s">{em(H["title"])}</h1><p class="lead rv" style="--d:.1s">{esc(H["lead"])}</p>
<div class="a-cta rv" style="--d:.15s"><a class="btn primary" href="{link_apps}">{ai("grid")}{esc(H["cta1"])}</a><a class="btn" href="#how">{ai("play")}{esc(H["cta2"])}</a></div></div>
<div class="a-vis rv" style="--d:.12s">{SWOOSH}<div class="a-lap"><div class="a-lap-scr">{_scout_img(A, H["alt"], True)}</div><div class="a-lap-base" aria-hidden="true"></div></div>{_tiles()}</div>
</div></section>'''

def s_cats(c, A):
    T = c["apps"]; cat = catalog()
    first = cat["categories"][0]
    items = "".join(f'<li><button type="button" class="a-cat{" on" if k == first else ""}" data-cat="{k}" aria-pressed="false">{ai(ic_)}<span>{esc(T["cats"][k])}</span></button></li>'
                    for k, ic_ in zip(cat["categories"], ["search", "cart", "image", "megaphone", "doc", "chip", "code"]))
    return f'<section class="a-cats" id="cats" aria-label="{esc(T["pages"]["home"]["catsTitle"])}"><div class="wrap"><ul class="a-cat-row">{items}</ul></div></section>'

def s_featured(c, A, ctx):
    page, lang = ctx
    T = c["apps"]; F = T["pages"]["home"]["feat"]
    cards = "".join(app_card(c, lang, page, a) for a in catalog()["apps"] if a.get("featured"))
    return f'''<section class="a-feat" id="apps" aria-labelledby="h-feat"><div class="wrap"><div class="a-feat-head"><h2 class="a-h2" id="h-feat">{ai("star")}<span data-title data-all="{esc(F["title"])}" data-one="{esc(F["filter"])}">{esc(F["title"])}</span></h2>
<a class="btn sm" href="#apps" data-reset>{ai("arrow","arr")}{esc(F["all"])}</a></div><div class="a-grid" data-grid>{cards}</div><p class="a-empty" data-empty hidden>{esc(F["empty"])}</p></div></section>'''

def s_how(c, A):
    H = c["apps"]["pages"]["home"]; icons = ["grid", "cart", "rocket"]
    steps = "".join(f'<li><span class="a-n">{i + 1}</span><span class="a-sico">{ai(icons[i])}</span><h3>{esc(s["t"])}</h3><p>{esc(s["d"])}</p></li>' for i, s in enumerate(H["how"]["steps"]))
    icw = ["layers", "bolt", "star", "link"]
    why = "".join(f'<li><span class="a-wico">{ai(icw[i])}</span><h3>{esc(s["t"])}</h3><p>{esc(s["d"])}</p></li>' for i, s in enumerate(H["why"]["items"]))
    return f'''<section class="a-duo" id="how" aria-label="{esc(H["how"]["title"])}"><div class="wrap a-duo-in">
<div class="a-panelbox" id="how-box"><h2 class="a-h2">{ai("gear")}{esc(H["how"]["title"])}</h2><ol class="a-steps">{steps}</ol></div>
<div class="a-panelbox" id="why"><h2 class="a-h2">{ai("diamond")}{esc(H["why"]["title"])}</h2><ul class="a-why">{why}</ul></div></div></section>'''

def _cta_art():
    return f'<div class="a-cta-art" aria-hidden="true"><span class="a-box">{LOGO}</span><span class="a-tile a-c1 t-orange">{ai("cart")}</span><span class="a-tile a-c2 t-purple">{ai("ai")}</span><span class="a-tile a-c3 t-teal">{ai("image")}</span><span class="a-tile a-c4 t-green">{ai("chart")}</span></div>'

def s_cta(c, A):
    C = c["apps"]["pages"]["home"]["cta"]
    return f'''<section class="a-ctas" aria-labelledby="h-cta"><div class="wrap"><div class="a-ctabox"><div class="a-ctatxt"><h2 class="a-h2 big" id="h-cta">{esc(C["title"])}</h2><p class="lead">{esc(C["text"])}</p></div>
<a class="btn primary a-ctabtn" href="#apps">{esc(C["btn"])}{ai("arrow","arr")}</a>{_cta_art()}</div></div></section>'''

# ───────── صفحة Product Scout ─────────
def _head(eyebrow, title, lead="", hid=None):
    return f'<div class="a-sh"><p class="a-eyebrow">{esc(eyebrow)}</p><h2 class="a-h2 big"' + (f' id="{hid}"' if hid else "") + f'>{em(title)}</h2>' + (f'<p class="lead">{esc(lead)}</p>' if lead else "") + '</div>'

def _open_cta(H):
    """زر فتح مساحة العمل الفعلية: يظهر فقط حين يُضبَط SABYOR_SCOUT_URL (https) عند البناء."""
    return f'<a class="btn primary" href="{esc(config.SCOUT_URL)}" rel="noopener">{ai("arrow")}{esc(H["open_app"])}</a>' if config.SCOUT_URL else ""

def sc_hero(c, A, ctx):
    page, lang = ctx
    S = c["apps"]["pages"]["scout"]; H = S["hero"]; it = c["apps"]["items"]["product-scout"]
    return f'''<section class="a-hero a-shero" id="top" aria-labelledby="h-sc"><div class="wrap a-hero-in">
<div class="a-hero-txt"><nav class="a-crumb" aria-label="{esc(S["crumb"])}"><a href="{link(lang, page, "apps")}#apps">{ai("arrow","back")}{esc(S["crumb"])}</a></nav>
<span class="a-pill rv">{esc(H["badge"])}</span><h1 class="h1 a-h1 rv" id="h-sc" style="--d:.05s">{em(H["title"])}</h1><p class="a-sub2 rv" style="--d:.08s">{esc(it["tag"])}</p><p class="lead rv" style="--d:.1s">{esc(H["lead"])}</p>
<div class="a-cta rv" style="--d:.15s">{_open_cta(H)}<a class="btn{'' if config.SCOUT_URL else ' primary'}" href="{link(lang, page, "login")}">{ai("login")}{esc(H["cta1"])}</a><a class="btn" href="#how">{ai("play")}{esc(H["cta2"])}</a></div></div>
<figure class="a-shot rv" style="--d:.12s"><div class="a-frame">{_scout_img(A, H["alt"], True)}</div></figure></div></section>'''

def sc_problem(c, A):
    P = c["apps"]["pages"]["scout"]["problem"]
    pts = "".join(f'<li><span class="a-n sm">{i + 1}</span><h3>{esc(p["t"])}</h3><p>{esc(p["d"])}</p></li>' for i, p in enumerate(P["points"]))
    return f'<section class="a-sec" id="problem" aria-labelledby="h-pr"><div class="wrap">{_head(P["eyebrow"], P["title"], P["lead"], "h-pr")}<ul class="a-cols">{pts}</ul></div></section>'

def sc_how(c, A):
    P = c["apps"]["pages"]["scout"]["how"]; icons = ["grid", "calc", "rocket"]
    st = "".join(f'<li><span class="a-n">{i + 1}</span><span class="a-sico">{ai(icons[i])}</span><h3>{esc(s["t"])}</h3><p>{esc(s["d"])}</p></li>' for i, s in enumerate(P["steps"]))
    return f'<section class="a-sec alt" id="how" aria-labelledby="h-hw"><div class="wrap">{_head(P["eyebrow"], P["title"], "", "h-hw")}<ol class="a-steps wide">{st}</ol></div></section>'

def sc_features(c, A):
    P = c["apps"]["pages"]["scout"]["features"]
    it = "".join(f'<li><span class="a-wico">{ai(f["icon"])}</span><h3>{esc(f["t"])}</h3><p>{esc(f["d"])}</p></li>' for f in P["items"])
    return f'<section class="a-sec" id="features" aria-labelledby="h-ft"><div class="wrap">{_head(P["eyebrow"], P["title"], "", "h-ft")}<ul class="a-feats">{it}</ul></div></section>'

def sc_shots(c, A):
    P = c["apps"]["pages"]["scout"]["shots"]
    return f'''<section class="a-sec alt" id="shots" aria-labelledby="h-sh"><div class="wrap">{_head(P["eyebrow"], P["title"], P["lead"], "h-sh")}
<figure class="a-big"><div class="a-frame">{_scout_img(A, P["alt"])}</div><figcaption>{esc(P["cap"])}</figcaption></figure></div></section>'''

def sc_use(c, A):
    P = c["apps"]["pages"]["scout"]["use"]
    st = "".join(f'<li><span class="a-n">{i + 1}</span><h3>{esc(s["t"])}</h3><p>{esc(s["d"])}</p></li>' for i, s in enumerate(P["steps"]))
    return f'<section class="a-sec" id="use" aria-labelledby="h-us"><div class="wrap">{_head(P["eyebrow"], P["title"], "", "h-us")}<ol class="a-steps wide four">{st}</ol></div></section>'

def sc_access(c, A):
    P = c["apps"]["pages"]["scout"]["access"]
    now = "".join(f'<li>{ai("check")}<span>{esc(x)}</span></li>' for x in P["nowItems"])
    soon = "".join(f'<li>{ai("clock")}<span>{esc(x)}</span></li>' for x in P["soonItems"])
    return f'''<section class="a-sec alt" id="access" aria-labelledby="h-ac"><div class="wrap">{_head(P["eyebrow"], P["title"], P["lead"], "h-ac")}
<div class="a-two"><div class="a-list yes"><h3>{esc(P["now"])}</h3><ul>{now}</ul></div><div class="a-list soon"><h3>{esc(P["soon"])}</h3><ul>{soon}</ul></div></div>
<div class="a-price"><h3>{esc(P["priceTitle"])}</h3><p>{esc(P["price"])}</p></div></div></section>'''

def sc_faq(c, A):
    P = c["apps"]["pages"]["scout"]["faq"]
    it = "".join(f'<details class="a-q"><summary>{esc(q["q"])}{ai("chev","chev")}</summary><p>{esc(q["a"])}</p></details>' for q in P["items"])
    return f'<section class="a-sec alt" id="faq" aria-labelledby="h-fq"><div class="wrap a-narrow">{_head(P["eyebrow"], P["title"], "", "h-fq")}<div class="a-faq">{it}</div></div></section>'

def sc_cta(c, A, ctx):
    page, lang = ctx
    P = c["apps"]["pages"]["scout"]["cta"]
    return f'''<section class="a-ctas" aria-labelledby="h-sc-cta"><div class="wrap"><div class="a-ctabox"><div class="a-ctatxt"><h2 class="a-h2 big" id="h-sc-cta">{esc(P["title"])}</h2><p class="lead">{esc(P["text"])}</p>
</div><div class="a-cta a-ctabtn"><a class="btn primary" href="{link(lang, page, "login")}">{esc(P["btn"])}{ai("arrow","arr")}</a><a class="btn" href="{link(lang, page, "apps")}#apps">{esc(P["back"])}</a></div>{_cta_art()}</div></div></section>'''

# ───────── صفحة SABYOR Verify (/apps/sabyor-verify): تعريف عام بحالة صادقة + بطاقة «افتح» الحيّة (SSO) ─────────
def _vp(c):
    return c["apps"]["pages"]["verify"]

def _wa(msg):
    return f"https://wa.me/{config.WA}?text=" + quote(msg, safe="")

def _vchip(V, x):
    """رقاقة الحالة: «@ccp» تُستبدل بنص الحالة الوحيد pages.verify.ccp.chip (مكان واحد لتعديل حالة CCP في كل الصفحة)."""
    return V["ccp"]["chip"] if x == "@ccp" else x

def _appcard(V, lang, page):
    """حاوية البطاقة الحيّة (js/apps-card.js تملؤها بعد فحص الجلسة). محتوى الاحتياط يعمل بلا JS: رابط الدخول (أو واتساب إن عُطّل الحساب).
    نصوص الواجهة تُدمج كـJSON غير منفَّذ (لا ترجمة وقت التشغيل). مفتاح خدمة الحساب ورابطها من ميتا يحقنه account.inject_apps."""
    ui = V["card"]; login = ""
    if config.ACCOUNT:
        login = link(lang, page, "login") + "?returnTo=appverify"
    wa = _wa(ui["waMsg"])
    fb = (f'<a class="btn primary sm" href="{esc(login)}" data-ac-fb>{esc(ui["signIn"])}</a>' if login
          else f'<a class="btn primary sm" href="{esc(wa)}" target="_blank" rel="noopener noreferrer" data-ac-fb>{esc(ui["wa"])}</a>')
    blob = json.dumps(ui, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return (f'<div class="appcard" data-appcard="full" data-login="{esc(login)}" data-wa="{esc(wa)}" aria-live="polite">'
            f'<p class="ac-msg">{esc(ui["signedOut"])}</p><div class="ac-act">{fb}</div></div>'
            f'<script type="application/json" id="appcard-i18n">{blob}</script>')

_VI = {  # أيقونات رسم الواجهة التوضيحية (خطية، تأخذ لون النص)
 "coins": '<ellipse cx="9" cy="7" rx="5.5" ry="2.8"/><path d="M3.5 7v4c0 1.500 2.500 2.800 5.500 2.800S14.500 12.500 14.500 11V7M3.500 11v4c0 1.500 2.500 2.800 5.500 2.800s5.500-1.300 5.500-2.800v-4"/><path d="M14.700 9.700c2.700.2 5.800 1.200 5.800 2.800v4c0 1.500-2.700 2.700-5.800 2.800"/>',
 "phone": '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
 "card": '<rect x="2.500" y="5" width="19" height="14" rx="3"/><path d="M2.500 10h19M6 15h4"/>',
 "mail": '<rect x="2.500" y="4.500" width="19" height="15" rx="3"/><path d="M3.500 7l8.500 6.500L20.500 7"/>',
 "info": '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.800v.1"/>',
 "tick": '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
 "star": '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900 6.800 19.700l1-5.900L3.500 9.700l5.900-.8z"/>',
 "diag": '<path d="M7 17L17 7M9 7h8v8"/>',
 "plus": '<path d="M12 5v14M5 12h14"/>',
 "x": '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
 "bars": '<path d="M6 20v-6M12 20V8M18 20V4" stroke-width="3.2"/>',
 "gear": '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v2.200M12 18.300v2.200M3.500 12h2.200M18.300 12h2.200M6 6l1.500 1.500M16.500 16.500L18 18M18 6l-1.500 1.500M7.500 16.500L6 18"/>',
 "bell": '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>',
 "chevl": '<path d="M14.500 6l-6 6 6 6"/>',
 "rocket": '<path d="M12 3c3.200 2 5 5 5 9l-2 3H9l-2-3c0-4 1.800-7 5-9zM9 15l-2.500 4 3.500-1M15 15l2.500 4-3.500-1"/><circle cx="12" cy="10" r="1.600"/>',
 "headset": '<path d="M4.500 14v-2a7.500 7.500 0 0 1 15 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.500"/><rect x="17" y="13" width="4" height="6" rx="1.500"/><path d="M19 19c0 1.500-2 2.500-5 2.500"/>',
 "bolt": '<path d="M13 3.500L5.500 13.500H11l-1 7 7.500-10H12z"/>',
 "pkg": '<path d="M12 3l7.500 4v8.500L12 20 4.500 15.500V7z"/><path d="M4.500 7L12 11l7.500-4M12 11v9"/><path d="M14.500 15.500l1.500 1.500 3-3.200" stroke-width="1.600"/>',
 "bank": '<path d="M3.500 9.500L12 4l8.500 5.500zM5.500 9.500v8M9.500 9.500v8M14.500 9.500v8M18.500 9.500v8M3.500 20h17M4.500 17.500h15"/>',
 "clipb": '<rect x="5.500" y="4.500" width="13" height="16" rx="2.500"/><path d="M9 4.500V3.500h6v1M9 13l2.200 2.200L15.500 11"/>',
 "docq": '<path d="M13.500 3.500H7a1.500 1.500 0 0 0-1.500 1.500v14A1.500 1.500 0 0 0 7 20.500h10a1.500 1.500 0 0 0 1.500-1.500V8.500zM13.500 3.500v5h5"/><circle cx="11" cy="14" r="2.300"/><path d="M12.700 15.700l2 2"/>',
 "tickc": '<circle cx="12" cy="12" r="8.500"/><path d="M8.200 12.300l2.600 2.600 5-5.200"/>'}
def _vi(n, cls="vfh-i"):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{_VI[n]}</svg>'

def _vf_art(H):
    """الواجهة التوضيحية (بطاقة ثلاثية الأبعاد على منصة متوهجة): رسم CSS/SVG بلا صور، المبلغ توضيحي والعبارة تحته تصرّح بذلك."""
    K = H["art"]
    m = K["methods"]
    shield = '<svg class="vfh-sh" aria-hidden="true" viewBox="0 0 120 140"><defs><linearGradient id="vfg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8ff5a"/><stop offset="1" stop-color="#7fb800"/></linearGradient></defs><path d="M60 8l46 18v36c0 34-19 58-46 70C33 120 14 96 14 62V26z" fill="url(#vfg)" fill-opacity=".92"/><path d="M60 8l46 18v36c0 34-19 58-46 70" fill="none" stroke="#f3ffc4" stroke-opacity=".55" stroke-width="2"/><path d="M38 70l16 16 30-34" fill="none" stroke="#f2ffb8" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".95"/></svg>'
    return (f'<figure class="vfh-art" role="img" aria-label="{esc(K["cap"])}"><div class="vfh-stage" aria-hidden="true">'
            f'<span class="vfh-disc"></span><span class="vfh-ring r1"></span><span class="vfh-ring r2"></span>{shield}'
            f'<div class="vfh-card"><div class="vfh-top"><span class="vfh-brand">{ai("shield","vfh-bi")}<span>SABYOR <b>Verify</b></span></span><span class="vfh-chip">{esc(K["chip"])}</span></div>'
            f'<div class="vfh-mid"><div class="vfh-scan"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i><div class="vfh-rc"><b>CCP</b><u></u><u></u><u></u><u class="s"></u></div><span class="vfh-ck">{_vi("tick","vfh-ci")}</span></div>'
            f'<div class="vfh-rt"><div class="vfh-amt">{_vi("coins","vfh-co")}<b>{esc(K["amount"])}</b><small>{esc(K["cur"])}</small></div><div class="vfh-ok">{_vi("tick","vfh-oi")}<span>{esc(K["status"])}</span></div></div></div>'
            f'<div class="vfh-ms"><span>{_vi("phone")}{esc(m[0])}</span><i></i><span>{_vi("card")}{esc(m[1])}</span><i></i><span>{_vi("mail")}{esc(m[2])}</span></div></div></div>'
            f'<figcaption class="vfh-cap">{_vi("info","vfh-ii")}<span>{esc(K["cap"])}</span></figcaption></figure>')

def vf_hero(c, A, ctx):
    page, lang = ctx
    V = _vp(c); H = V["hero"]
    return f'''<section class="a-hero vf-hero" id="top" aria-labelledby="h-vf"><div class="wrap vfh-in">
<span class="vfh-pill vfh-ph rv">{ai("shield","vfh-pi")}<span>{esc(H["badge"])}</span></span>
<h1 class="vfh-h1 rv" id="h-vf" style="--d:.05s"><span>{em(H["title"])}</span><span>{em(H["title2"])}</span></h1>
<p class="vfh-lead rv" style="--d:.1s">{esc(H["lead"])}</p>
<div class="vfh-cta rv" style="--d:.15s"><a class="btn primary" href="#myapp"><span>{esc(H["cta1"])}</span>{ai("arrow","ai vfh-arr")}</a><a class="btn" href="#value"><span>{esc(H["cta2"])}</span>{ai("play")}</a></div>
<div class="rv" style="--d:.12s">{_vf_art(H)}</div></div></section>'''

def vf_app(c, A, ctx):
    page, lang = ctx
    V = _vp(c); P = V["app"]
    return f'''<section class="a-sec alt" id="myapp" aria-labelledby="h-vapp"><div class="wrap a-narrow">{_head(P["eyebrow"], P["title"], P["lead"], "h-vapp")}{_appcard(V, lang, page)}</div></section>'''

_MART = {  # رسوم وسائل الدفع: أجهزة/بطاقات عامة بنصّ الاسم فقط. لا تقليد لشعارات الجهات الرسمية (تُضاف الأصول الرسمية المزوَّدة من أصحابها فقط)
 "phone": '<rect x="38" y="6" width="58" height="104" rx="12" transform="rotate(10 67 58)" fill="url(#vfD)" stroke="#6b736a" stroke-width="3"/><g transform="rotate(10 67 58)"><rect x="43" y="14" width="48" height="88" rx="7" fill="#0b0e0a"/><text x="67" y="64" text-anchor="middle" font-family="Cairo,Arial,sans-serif" font-weight="800" font-size="11" fill="#f2f5ef">{n}</text></g>',
 "card": '<rect x="10" y="24" width="96" height="62" rx="10" transform="rotate(-8 58 55)" fill="url(#vfG)"/><text x="58" y="62" transform="rotate(-8 58 55)" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="22" fill="#23406b">CCP</text>',
 "mail": '<g transform="rotate(-8 58 60)"><rect x="12" y="30" width="92" height="64" rx="9" fill="url(#vfG)"/><path d="M14 34l44 32 44-32" fill="none" stroke="#9aa597" stroke-width="3" stroke-linejoin="round"/><text x="58" y="26" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="16" fill="#23406b" transform="rotate(-2 58 26)">ECCP</text></g>'}
_MICON = {"phone": "phone", "card": "card", "mail": "mail"}

def vf_methods(c, A):
    V = _vp(c); P = V["methods"]
    items = [dict(x, **V[x["ref"]]) if "ref" in x else x for x in P["items"]]            # CCP: وصف البطاقة من مفتاح واحد pages.verify.ccp
    it = ""
    for x in items:
        k = x["icon"]
        art = _MART[k].replace("{n}", esc(x["t"]))
        it += (f'<li><span class="vfm-ico">{_vi(_MICON[k], "vfm-i")}</span><div class="vfm-tx"><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></div><i class="vfm-sep" aria-hidden="true"></i>'
               f'<span class="vfm-art"><svg aria-hidden="true" focusable="false" viewBox="0 0 116 116">{art}</svg><span class="vfm-ok">{_vi("tick", "vfm-oi")}</span></span></li>')
    return (f'<section class="a-sec vfm" id="methods" aria-labelledby="h-vmt"><div class="wrap"><div class="vfv-head"><span class="vfh-pill vfh-ph">{_vi("card","vfh-pi")}<span>{esc(P["eyebrow"])}</span></span>'
            f'<h2 class="vfv-h2 vfm-h2" id="h-vmt">{em(P["title"])}</h2><p class="vfv-lead">{esc(P["lead"])}</p></div><ul class="vfm-list">{it}</ul>'
            f'<div class="vfv-open"><a class="btn primary vfv-btn" href="#myapp"><span>{esc(P["btn"])}</span>{ai("arrow","ai vfh-arr")}</a></div></div></section>')

def _vf_cards(c, key, sid, hid, alt=False):
    P = _vp(c)[key]
    it = "".join(f'<li><span class="a-wico">{ai(x["icon"])}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></li>' for x in P["items"])
    return f'<section class="a-sec{" alt" if alt else ""}" id="{sid}" aria-labelledby="{hid}"><div class="wrap">{_head(P["eyebrow"], P["title"], P.get("lead", ""), hid)}<ul class="a-feats">{it}</ul></div></section>'

_VG = ('<svg class="vfv-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
       '<linearGradient id="vfL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e4ff7a"/><stop offset="1" stop-color="#8fc800"/></linearGradient>'
       '<linearGradient id="vfD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a332a"/><stop offset="1" stop-color="#101410"/></linearGradient>'
       '<linearGradient id="vfG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f3ee"/><stop offset="1" stop-color="#8f978c"/></linearGradient></defs></svg>')
_VART = {  # رسوم البطاقات (SVG خطي/متدرّج، لا صور)
 "shield": '<ellipse cx="48" cy="82" rx="34" ry="7" fill="none" stroke="#c9ff2f" stroke-width="3" opacity=".85"/><ellipse cx="48" cy="82" rx="26" ry="4.500" fill="#c9ff2f" opacity=".18"/><path d="M48 10l28 10v26c0 18-12 30-28 36C32 76 20 64 20 46V20z" fill="url(#vfD)" stroke="url(#vfL)" stroke-width="5" stroke-linejoin="round"/><path d="M34 46l10 10 20-22" fill="none" stroke="#c9ff2f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
 "list": '<rect x="20" y="16" width="56" height="70" rx="9" fill="url(#vfG)"/><rect x="27" y="25" width="42" height="55" rx="5" fill="#f4f6f1"/><rect x="36" y="8" width="24" height="14" rx="5" fill="url(#vfL)" stroke="#161d12" stroke-width="3"/><g fill="none" stroke="#7fb800" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"><path d="M32 38l3 3 5-6M32 53l3 3 5-6M32 68l3 3 5-6"/></g><g stroke="#5c645a" stroke-width="3.500" stroke-linecap="round"><path d="M46 38h17M46 53h17M46 68h17"/></g>',
 "timer": '<g stroke="#c9ff2f" stroke-width="3.500" stroke-linecap="round"><path d="M4 40h18M8 52h16M2 64h14"/></g><rect x="44" y="6" width="16" height="9" rx="3" fill="url(#vfG)"/><circle cx="55" cy="55" r="30" fill="url(#vfG)"/><circle cx="55" cy="55" r="23" fill="#151b12" stroke="url(#vfL)" stroke-width="3"/><path d="M55 55V38M55 55l12 7" stroke="#c9ff2f" stroke-width="4" stroke-linecap="round"/><circle cx="55" cy="55" r="3" fill="#c9ff2f"/>',
 "local": '<rect x="10" y="8" width="42" height="76" rx="9" fill="url(#vfD)" stroke="url(#vfL)" stroke-width="4"/><circle cx="31" cy="38" r="14" fill="url(#vfL)"/><path d="M26 46V30h7a5 5 0 0 1 0 10h-7" fill="none" stroke="#10140e" stroke-width="3.500" stroke-linecap="round"/><rect x="20" y="66" width="22" height="5" rx="2.500" fill="#c9ff2f"/><rect x="46" y="38" width="46" height="32" rx="6" fill="url(#vfG)"/><text x="69" y="60" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="14" fill="#2b312a">CCP</text>',
 "chart": '<rect x="18" y="14" width="64" height="46" rx="5" fill="url(#vfD)" stroke="url(#vfG)" stroke-width="4"/><g fill="url(#vfL)"><rect x="28" y="42" width="9" height="10" rx="1.500"/><rect x="42" y="34" width="9" height="18" rx="1.500"/><rect x="56" y="26" width="9" height="26" rx="1.500"/></g><path d="M26 28h14M26 34h9" stroke="#9aa597" stroke-width="2.500" stroke-linecap="round"/><path d="M6 66h88l-8 10H14z" fill="url(#vfG)"/>',
 "layers": '<path d="M48 54l32 14-32 14-32-14z" fill="url(#vfD)" stroke="#c9ff2f" stroke-width="2.500" stroke-linejoin="round"/><path d="M48 40l32 14-32 14-32-14z" fill="url(#vfL)" stroke="#e4ff7a" stroke-width="2" stroke-linejoin="round"/><path d="M48 24l32 14-32 14-32-14z" fill="url(#vfG)" stroke="#f1f3ee" stroke-width="2" stroke-linejoin="round"/>'}
_VART.update({
 "lock": '<path d="M30 42V32a18 18 0 0 1 36 0v10" fill="none" stroke="url(#vfG)" stroke-width="8" stroke-linecap="round"/><rect x="18" y="42" width="60" height="44" rx="11" fill="url(#vfL)"/><circle cx="48" cy="60" r="6.500" fill="#161d12"/><rect x="45" y="62" width="6" height="14" rx="3" fill="#161d12"/>',
 "eye": '<path d="M6 48c10-18 24-27 42-27s32 9 42 27c-10 18-24 27-42 27S16 66 6 48z" fill="url(#vfD)" stroke="url(#vfL)" stroke-width="5" stroke-linejoin="round"/><circle cx="48" cy="48" r="15" fill="url(#vfL)"/><circle cx="48" cy="48" r="6.500" fill="#10140e"/>',
 "pulse": '<rect x="8" y="14" width="80" height="62" rx="12" fill="url(#vfD)" stroke="url(#vfG)" stroke-width="4"/><path d="M16 48h18l8-20 12 38 8-18h18" fill="none" stroke="#c9ff2f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="30" y="80" width="36" height="6" rx="3" fill="url(#vfG)"/>',
 "award": '<path d="M30 54L22 88l26-10 26 10-8-34" fill="url(#vfD)" stroke="url(#vfL)" stroke-width="4" stroke-linejoin="round"/><circle cx="48" cy="36" r="26" fill="url(#vfL)"/><circle cx="48" cy="36" r="18" fill="none" stroke="#10140e" stroke-width="3.500"/><path d="M38 36l7 7 13-14" fill="none" stroke="#10140e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'})
_VORDER = ["shield", "list", "timer", "local", "chart", "layers"]

def vf_value(c, A, ctx):
    page, lang = ctx
    P = _vp(c)["value"]
    it = "".join(f'<li><svg class="vfv-ic" aria-hidden="true" focusable="false" viewBox="0 0 96 96">{_VART[_VORDER[i]]}</svg><div class="vfv-tx"><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></div></li>' for i, x in enumerate(P["items"]))
    return (f'<section class="a-sec vfv" id="value" aria-labelledby="h-vva"><div class="wrap">{_VG}<div class="vfv-head"><span class="vfh-pill">{_vi("star","vfh-pi")}<span>{esc(P["eyebrow"])}</span></span>'
            f'<h2 class="vfv-h2" id="h-vva">{em(P["title"])}</h2><p class="vfv-lead">{esc(P["lead"])}</p></div><ul class="vfv-grid">{it}</ul>'
            f'<div class="vfv-open"><a class="btn primary vfv-btn" href="#myapp"><span>{esc(P["cta"]["btn"])}</span>{ai("arrow","ai vfh-arr")}</a></div></div></section>')

_DROWS = [("#ORD-4587", 0, "12,500", "ok", 1), ("#ORD-4586", 1, "7,900", "wait", 2), ("#ORD-4585", 2, "9,500", "bad", 3)]
def vf_dash(c, A):
    P = _vp(c)["dash"]; U = P["phone"]
    rows = ""
    for oid, mi, amt, st, si in _DROWS:
        ico = ["phone", "card", "mail"][mi]
        mark = {"ok": "tick", "wait": "info", "bad": "x"}[st]
        rows += (f'<div class="vfd-row"><span class="vfd-id">{oid}</span><span class="vfd-m">{_vi(ico)}{esc(U["methods"][mi])}</span>'
                 f'<span class="vfd-amt">{amt} DZD</span><span class="vfd-st s-{st}">{esc(U["status"][si - 1])}{_vi(mark)}</span>{_vi("chevl","vfd-ch")}</div>')
    nav = "".join(f'<span class="{"on" if i == 1 else ""}">{ico}<em>{esc(U["nav"][i if i < 2 else i - 1])}</em></span>' if i != 2 else '<span class="vfd-plus">' + _vi("plus") + '</span>'
                  for i, ico in enumerate([ai("home"), ai("cube"), "", _vi("bars"), _vi("gear")]))
    phone = (f'<div class="vfd-phone" aria-hidden="true"><div class="vfd-scr"><div class="vfd-sb"><span>10:24</span><i></i><span>5G</span></div>'
             f'<div class="vfd-hd"><span class="vfd-lg">{ai("shield")}<b>SABYOR <u>Verify</u></b></span><span class="vfd-bell">{_vi("bell")}</span></div>'
             f'<div class="vfd-tabs"><span class="on">{ai("cube")}{esc(U["tabs"][0])}</span><span>{_vi("bars")}{esc(U["tabs"][1])}</span></div>{rows}<div class="vfd-nav">{nav}</div></div></div>')
    chips = "".join(f'<li>{ai(ic) if ic in ("shield", "layers", "bolt") else _vi(ic)}<span>{esc(t)}</span></li>' for ic, t in zip(["shield", "layers", "bolt", "bars"], P["chips"]))
    lines = ('<svg class="vfd-lines" aria-hidden="true" viewBox="0 0 100 102" preserveAspectRatio="none"><g fill="none" stroke="#c9ff2f" stroke-width=".5" stroke-linecap="round">'
             '<path d="M25 24C28 24 27 30 30 30"/><path d="M75 24C72 24 73 30 70 30"/><path d="M25 56C28 56 27 50 30 50"/><path d="M75 56C72 56 73 50 70 50"/></g></svg>')
    return (f'<section class="a-sec vfd" id="dashboard" aria-labelledby="h-vdb"><div class="wrap"><div class="vfv-head"><span class="vfh-pill vfh-ph">{_vi("bars","vfh-pi")}<span>{esc(P["eyebrow"])}</span></span>'
            f'<h2 class="vfv-h2 vfm-h2" id="h-vdb">{em(P["title"])}</h2><p class="vfv-lead">{esc(P["lead"])}</p></div>'
            f'<div class="vfd-stage"><span class="vfd-disc"></span><span class="vfd-ring"></span>{lines}{phone}<ul class="vfd-chips">{chips}</ul></div>'
            f'<p class="vfd-cap">{esc(P["cap"])}</p><div class="vfv-open"><a class="btn primary vfv-btn" href="#myapp"><span>{esc(P["btn"])}</span>{ai("arrow","ai vfh-arr")}</a></div></div></section>')

def vf_trust(c, A):
    P = _vp(c)["trust"]
    it = "".join(f'<li><svg class="vfv-ic" aria-hidden="true" focusable="false" viewBox="0 0 96 96">{_VART[k]}</svg><div class="vfv-tx"><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></div></li>' for k, x in zip(["lock", "eye", "pulse", "award"], P["items"]))
    return (f'<section class="a-sec vfv vft" id="trust" aria-labelledby="h-vtr"><div class="wrap"><div class="vfv-head"><span class="vfh-pill vfh-ph">{ai("shield","vfh-pi")}<span>{esc(P["eyebrow"])}</span></span>'
            f'<h2 class="vfv-h2 vfm-h2" id="h-vtr">{em(P["title"])}</h2><p class="vfv-lead">{esc(P["lead"])}</p></div><ul class="vfv-grid">{it}</ul>'
            f'<div class="vfv-open"><a class="btn primary vfv-btn" href="#myapp"><span>{esc(P["btn"])}</span>{ai("arrow","ai vfh-arr")}</a></div></div></section>')

def vf_results(c, A):
    return _vf_cards(c, "results", "results", "h-vrs")

def vf_limits(c, A):
    P = _vp(c)["limits"]
    pts = list(P["points"]) + [{"t": _vp(c)["ccp"]["chip"], "d": _vp(c)["ccp"]["st"]}]            # الوصول المبكر وحالة CCP من مفتاح واحد
    it = "".join(f'<li>{ai("clock")}<span><b>{esc(x["t"])}</b>{esc(x["d"])}</span></li>' for x in pts)
    return f'<section class="a-sec" id="limits" aria-labelledby="h-vlm"><div class="wrap a-narrow">{_head(P["eyebrow"], P["title"], P["lead"], "h-vlm")}<div class="a-list soon"><ul>{it}</ul></div></div></section>'

def vf_transparency(c, A):
    """مركز الشفافية: عنوان بسطرين + بطاقة «مراحل التحقق» (ثلاث مراحل بأيقونة ومؤشر حالة) + فقرة ختامية. نص فقط، بلا ادعاء ضمان."""
    P = _vp(c)["transparency"]
    tile = ["pkg", "bank", "clipb"]; state = ["tickc", "docq", None]
    rows = "".join(f'<li><span class="vtc-tile">{_vi(tile[i], "vtc-ti")}</span><div class="vtc-tx"><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></div>'
                   f'<span class="vtc-st">{_vi(state[i], "vtc-si") if state[i] else ai("shield", "vtc-si")}</span></li>' for i, x in enumerate(P["steps"]))
    return (f'<section class="a-sec vtc" id="transparency" aria-labelledby="h-vtc"><div class="wrap a-narrow"><div class="vtc-top"><span class="vfh-pill vfh-ph">{ai("shield","vfh-pi")}<span>{esc(P["pill"])}</span></span><span class="vtc-lb">{esc(P["label"])}</span></div>'
            f'<h2 class="vtc-h2" id="h-vtc"><span>{em(P["title"])}</span><span>{em(P["title2"])}</span></h2><p class="vtc-lead">{esc(P["lead"])}</p>'
            f'<div class="vtc-card"><div class="vtc-ch"><h3>{esc(P["cardTitle"])}</h3><span class="vtc-chip">{esc(P["cardPill"])}</span></div><ul class="vtc-rows">{rows}</ul></div>'
            f'<div class="vtc-foot"><h3>{esc(P["footT"])}</h3><p>{esc(P["footD"])}</p></div></div></section>')

_FIC = ["layers", "card", "mail", "shield", "bell", "rocket"]
_FART = ('<svg class="vff-art" aria-hidden="true" focusable="false" viewBox="0 0 150 130"><defs><linearGradient id="vfb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8e04a" stop-opacity=".95"/><stop offset="1" stop-color="#2f7a1e" stop-opacity=".95"/></linearGradient></defs>'
         '<ellipse cx="75" cy="112" rx="64" ry="12" fill="#070906" stroke="rgba(255,255,255,.1)"/><ellipse cx="75" cy="108" rx="48" ry="8" fill="none" stroke="#c9ff2f" stroke-width="3" opacity=".9"/>'
         '<g stroke="#c9ff2f" stroke-width="3" stroke-linecap="round"><path d="M104 22l8-9M116 34l11-4M92 14l2-10"/></g>'
         '<path d="M92 46h26a14 14 0 0 1 14 14v24a14 14 0 0 1-14 14h-4l4 14-18-14H92a14 14 0 0 1-14-14V60a14 14 0 0 1 14-14z" fill="url(#vfb)" opacity=".7"/>'
         '<path d="M28 20h58a18 18 0 0 1 18 18v32a18 18 0 0 1-18 18H58l-22 18 4-18h-12a18 18 0 0 1-18-18V38a18 18 0 0 1 18-18z" fill="url(#vfb)" stroke="#e7ffa6" stroke-opacity=".6" stroke-width="2"/>'
         '<text x="57" y="72" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="48" fill="#d9ff4a" stroke="#f3ffc4" stroke-width="1.500">?</text></svg>')
_FHEAD = ('<svg class="vff-hs" aria-hidden="true" focusable="false" viewBox="0 0 150 130"><ellipse cx="75" cy="114" rx="62" ry="11" fill="#12170d" stroke="rgba(255,255,255,.25)"/><ellipse cx="75" cy="110" rx="46" ry="7" fill="none" stroke="#e7ff7a" stroke-width="3"/>'
          '<path d="M30 74V62a45 45 0 0 1 90 0v12" fill="none" stroke="#f1f3ee" stroke-width="8" stroke-linecap="round"/><rect x="18" y="62" width="20" height="36" rx="10" fill="#1c2118" stroke="#f1f3ee" stroke-width="3"/><rect x="112" y="62" width="20" height="36" rx="10" fill="#1c2118" stroke="#f1f3ee" stroke-width="3"/>'
          '<path d="M122 96c0 12-14 16-32 16" fill="none" stroke="#1c2118" stroke-width="5" stroke-linecap="round"/><rect x="78" y="104" width="14" height="10" rx="5" fill="#1c2118"/>'
          '<rect x="42" y="42" width="66" height="46" rx="16" fill="url(#vfL)"/><path d="M62 88l-8 14 20-14z" fill="#9fd800"/><g fill="#f4ffd0"><circle cx="60" cy="65" r="4.500"/><circle cx="75" cy="65" r="4.500"/><circle cx="90" cy="65" r="4.500"/></g></svg>')

def vf_faq(c, A, ctx):
    page, lang = ctx
    V = _vp(c); P = V["faq"]; S = P["support"]; F = V["foot"]
    it = "".join(f'<details class="a-q vff-q"><summary><span class="vff-ic">{ai(_FIC[i]) if _FIC[i] in ("layers", "shield") else _vi(_FIC[i], "vff-i")}</span><span class="vff-qt">{esc(q["q"])}</span><span class="vff-chev">{ai("chev","chev")}</span></summary><p>{esc(q["a"])}</p></details>' for i, q in enumerate(P["items"]))
    foot = "".join(f'<li>{ai(ic) if ic == "shield" else _vi(ic, "vff-fi")}<span>{esc(t)}</span></li>' for ic, t in zip(["headset", "bolt", "shield"], F["items"]))
    return (f'<section class="a-sec vff" id="faq" aria-labelledby="h-vfq"><div class="wrap"><div class="vff-head"><div class="vff-ht"><span class="vfh-pill vfh-ph">{ai("help","vfh-pi")}<span>{esc(P["eyebrow"])}</span></span>'
            f'<h2 class="vfv-h2 vfm-h2" id="h-vfq">{em(P["title"])}</h2><p class="vfv-lead">{esc(P["lead"])}</p></div>{_FART}</div><div class="vff-list">{it}</div>'
            f'<div class="vff-help"><div class="vff-hx"><h3>{esc(S["title"])}</h3><p>{esc(S["text"])}</p><a class="vff-hb" href="#myapp"><span>{esc(S["btn"])}</span>{ai("arrow","ai vfh-arr")}</a>'
            f'<a class="vff-wa" href="{esc(_wa(V["cta"]["waMsg"]))}" target="_blank" rel="noopener noreferrer">{esc(S["wa"])}</a></div><i class="vff-sep" aria-hidden="true"></i>{_FHEAD}</div>'
            f'<div class="vff-foot"><span class="vff-brand">{brand_img(A)}</span><ul>{foot}</ul></div></div></section>')

def vf_cta(c, A, ctx):
    page, lang = ctx
    P = _vp(c)["cta"]
    return f'''<section class="a-ctas" aria-labelledby="h-vf-cta"><div class="wrap"><div class="a-ctabox"><div class="a-ctatxt"><h2 class="a-h2 big" id="h-vf-cta">{esc(P["title"])}</h2><p class="lead">{esc(P["text"])}</p>
</div><div class="a-cta a-ctabtn"><a class="btn primary" href="{esc(_wa(P["waMsg"]))}" target="_blank" rel="noopener noreferrer">{esc(P["btn"])}{ai("arrow","arr")}</a><a class="btn" href="{link(lang, page, "apps")}#apps">{esc(P["back"])}</a></div>{_cta_art()}</div></div></section>'''

# ───────── تطبيقاتي ─────────
def acc_main(c, A, ctx):
    page, lang = ctx
    P = c["apps"]["pages"]["account"]
    return f'''<section class="a-sec a-acc" id="top" aria-labelledby="h-acc"><div class="wrap a-narrow"><h1 class="h1 a-h1" id="h-acc">{esc(P["title"])}</h1><p class="lead">{esc(P["lead"])}</p>
<div class="a-empty-box">{ai("cube","big")}<p>{esc(P["empty"])}</p><p class="muted">{esc(P["note"])}</p>
<div class="a-cta"><a class="btn primary" href="{link(lang, page, "login")}">{ai("login")}{esc(P["signin"])}</a><a class="btn" href="{link(lang, page, "apps")}#apps">{esc(P["explore"])}</a></div></div></div></section>'''

APPS_SECTIONS = {"apps_hero": s_hero, "apps_cats": s_cats, "apps_featured": s_featured, "apps_how": s_how, "apps_cta": s_cta,
                 "scout_hero": sc_hero, "scout_problem": sc_problem, "scout_how": sc_how, "scout_features": sc_features, "scout_shots": sc_shots,
                 "scout_use": sc_use, "scout_access": sc_access, "scout_faq": sc_faq, "scout_cta": sc_cta, "apps_account": acc_main,
                 "verify_hero": vf_hero, "verify_app": vf_app, "verify_methods": vf_methods, "verify_value": vf_value, "verify_dash": vf_dash, "verify_trust": vf_trust, "verify_results": vf_results,
                 "verify_transparency": vf_transparency, "verify_limits": vf_limits, "verify_faq": vf_faq, "verify_cta": vf_cta}
CTX = {"verify_faq", "apps_featured", "scout_hero", "scout_cta", "apps_account", "verify_hero", "verify_app", "verify_value", "verify_cta"}

def validate():
    """اتساق الكتالوج مع النصوص (3 لغات) والصفحات: يُستدعى من الاختبار."""
    cat = catalog(); ids = [a["id"] for a in cat["apps"]]
    assert len(ids) == len(set(ids))
    for l in LANGS:
        T = texts(l)
        assert set(T["items"]) == set(ids), (l, "items")
        assert set(T["cats"]) == set(cat["categories"]), (l, "cats")
        for a in cat["apps"]:
            assert a["cat"] in cat["categories"] and a["status"] in T["status"], a["id"]
    for a in cat["apps"]:
        if a.get("page"): config.find_page(a["page"])                  # صفحة التفاصيل المذكورة موجودة في pages.json (وإلا KeyError)

def render_apps_page(page, lang, ver, aver):
    c = dict(content(lang)); c["apps"] = texts(lang)
    kind = page["apps"]
    active = {"home": "explore", "scout": "explore", "verify": "explore", "account": "mine"}[kind]
    A = rel(lang, page)[0]
    body = "".join(APPS_SECTIONS[s](c, A, (page, lang)) if s in CTX else APPS_SECTIONS[s](c, A) for s in page["sections"])
    h = head(c, lang, ver, page).replace("</head>", f'<link rel="stylesheet" href="{A}css/apps.css?v={aver}">\n</head>', 1)
    html_ = h + apps_header(c, lang, page, active) + body + footer(c, lang, page)
    html_ = html_.replace("JSVER", ver).replace("</body>", f'<script src="{A}js/apps.js?v={aver}" defer></script>\n</body>', 1)
    return html_
