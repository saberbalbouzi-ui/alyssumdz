"""صفحة «مساحة عملك» (My Workspace) لبوابة SABER DIGITAL PRO: الوجهة الافتراضية للتاجر بعد الدخول (account/workspace/ × EN/FR/AR).
تُبنى مع صفحات الحساب (SDP_ACCOUNT=1) ويستدعيها render_account_page حين يكون معرّف الصفحة «workspace».
 - هيكل ثابت فقط: الشريط العلوي، بطاقة الترحيب، رأس «متاجري» (بحث/فرز)، الشريط السفلي. بطاقات المتاجر وحالاتها يرسمها portal-workspace.js من portal_workspace (DOM بـtextContent).
 - لا JS ولا style مضمَّن (CSP: script/style 'self')؛ سمة الألوان تُحدَّد بـportal-theme.js المتزامن في head كي لا يومض (تلقائي/فاتح/داكن).
 - لا نصوص في الشيفرة: كل نص من content/account.json (workspace.*). الروابط نسبية من الصفحة نفسها.
التصميم: المرجع الملزِم من المالك (داكن بليموني SDP؛ الفاتح بالهيكل نفسه)."""
import json
import posixpath

from .config import API_URL, API_KEY, NAME, SOCIAL, PANEL_URL, ACCOUNT_PAGES, account_content, content, page_dir
from .components import esc, rel
from .account import SPRITE, _ic, _csp, ORDER, NOSCRIPT, acct_url

# رموز الصفحة (viewBox 24؛ خطّية بـcurrentColor). تُحقن مرة واحدة وتُستدعى بـ<use href="#w-…"> من HTML ومن JS.
_W = {
    "store": '<path d="M4 9.5 5.5 4.5h13L20 9.5" /><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0"/><path d="M5.5 12.3V20h13v-7.7M10 20v-4.5h4V20"/>',
    "box": '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
    "file": '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M12 11v5.2M9.6 14l2.4 2.4 2.4-2.4"/>',
    "link": '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
    "check": '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 2.800 2.800 5.200-5.600"/>',
    "cross": '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    "clock": '<circle cx="12" cy="12" r="9"/><path d="M12 7.500V12l3 2"/>',
    "alert": '<path d="M12 4 21 19.500H3z"/><path d="M12 10v4.500M12 17.200v.1"/>',
    "pause": '<circle cx="12" cy="12" r="9"/><path d="M9.700 9v6M14.300 9v6"/>',
    "ext": '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    "gear": '<path d="M12.220 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.730l-.43.250a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.730.73l-.22.380a2 2 0 0 0 .73 2.730l.15.100a2 2 0 0 1 1 1.720v.51a2 2 0 0 1-1 1.740l-.15.090a2 2 0 0 0-.73 2.730l.22.380a2 2 0 0 0 2.730.73l.15-.08a2 2 0 0 1 2 0l.43.250a2 2 0 0 1 1 1.730V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.730l.43-.250a2 2 0 0 1 2 0l.15.080a2 2 0 0 0 2.730-.73l.22-.390a2 2 0 0 0-.73-2.730l-.15-.08a2 2 0 0 1-1-1.740v-.5a2 2 0 0 1 1-1.740l.15-.09a2 2 0 0 0 .73-2.730l-.22-.380a2 2 0 0 0-2.730-.73l-.15.080a2 2 0 0 1-2 0l-.43-.250a2 2 0 0 1-1-1.730V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    "arrow": '<path d="M4 12h16M14 6l6 6-6 6"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "search": '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
    "sliders": '<path d="M4 7h8M17 7h3M4 17h3M12 17h8"/><circle cx="14.500" cy="7" r="2.200"/><circle cx="9.500" cy="17" r="2.200"/>',
    "bell": '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15z"/><path d="M10 21a2.200 2.200 0 0 0 4 0"/>',
    "user": '<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20.500c.6-4 3.800-6 7.500-6s6.900 2 7.500 6"/>',
    "help": '<circle cx="12" cy="12" r="9"/><path d="M9.600 9.400a2.500 2.500 0 1 1 3.600 2.200c-.8.500-1.200 1-1.200 2M12 17v.1"/>',
    "book": '<path d="M12 6.500C10 5 7 4.500 3.500 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500z"/><path d="M12 6.500v13"/>',
    "logout": '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
    "chev": '<path d="m6 9 6 6 6-6"/>',
    "dots": '<circle cx="5.500" cy="12" r="1.700"/><circle cx="12" cy="12" r="1.700"/><circle cx="18.500" cy="12" r="1.700"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.600 2.500 4 5.600 4 9s-1.400 6.500-4 9c-2.600-2.500-4-5.600-4-9s1.400-6.500 4-9z"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
}
W_SPRITE = ('<svg class="sprite" aria-hidden="true" focusable="false" width="0" height="0"><defs>'
            + "".join(f'<symbol id="w-{k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{v}</symbol>' for k, v in _W.items())
            + '</defs></svg>')

def _w(name, cls="wi"):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false"><use href="#w-{name}"/></svg>'

def _brand(href, label):
    """شعار SDP: سداسي + «SDP» + «SABER DIGITAL PRO» (لاتيني دائماً، LTR)."""
    return f'<a class="ws-brand" href="{href}" aria-label="{esc(label)}" dir="ltr">{_ic("mk", "mk")}<span class="wm"><b>SDP</b><i>SABER DIGITAL PRO</i></span></a>'

def render_workspace_page(page, lang, ver_site, ver_acct):
    a = account_content(lang); c = content(lang); w = a["workspace"]; ui = a["ui"]; P = page["id"]
    A, L = rel(lang, page)
    home_rel = posixpath.relpath(page_dir(lang, None) or ".", page_dir(lang, page)) + "/"
    account = acct_url(lang, "account", page)
    metas = {"sdp-api": API_URL, "sdp-key": API_KEY, "sdp-page": P, "sdp-lang": lang, "sdp-url-home": home_rel, "sdp-social": ",".join(SOCIAL), "sdp-panel": PANEL_URL}
    for pg in ACCOUNT_PAGES: metas["sdp-url-" + pg["id"]] = acct_url(lang, pg["id"], page)
    mt = "".join(f'<meta name="{k}" content="{esc(v)}">' for k, v in metas.items())
    font = "cairo-arabic-wght-normal.woff2" if lang == "ar" else "cairo-latin-wght-normal.woff2"
    i18n = json.dumps(a, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    langs = "".join(f'<a class="chip" href="{L[l]}" hreflang="{l}" lang="{l}" title="{esc(content(l)["name"])}"' + (' aria-current="true"' if l == lang else "") + f'>{l.upper()}</a>' for l in ORDER)
    themes = "".join(f'<button class="chip" type="button" data-theme-set="{k}" aria-pressed="false">{esc(w["menu"][k])}</button>' for k in ("auto", "light", "dark"))
    sorts = "".join(f'<button class="mi" type="button" data-sort="{k}" aria-pressed="{"true" if k == "recent" else "false"}"><span>{esc(v)}</span>{_w("check", "wi tick")}</button>' for k, v in w["sort"].items())
    bar = (f'<a class="bi" href="{account}">{_w("user")}<span>{esc(w["bar"]["account"])}</span></a>'
           f'<a class="bi" href="{account}#support">{_w("help")}<span>{esc(w["bar"]["help"])}</span></a>'
           f'<button class="bi" type="button" disabled aria-disabled="true" title="{esc(w["bar"]["guideSoon"])}" aria-label="{esc(w["bar"]["guide"] + " — " + w["bar"]["guideSoon"])}">{_w("book")}<span>{esc(w["bar"]["guide"])}</span></button>'
           f'<button class="bi out" type="button" data-act="signout">{_w("logout")}<span>{esc(ui["signout"])}</span></button>')
    return f'''<!doctype html>
<html lang="{lang}" dir="{c["dir"]}" data-theme="auto">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(a["title"][P])} · {NAME}</title>
<meta name="description" content="{esc(w["sub"])}">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="{esc(_csp())}">
<meta name="theme-color" content="#060b0c">
<meta name="color-scheme" content="dark light">
{mt}
<link rel="icon" href="{A}favicon.svg" type="image/svg+xml">
<link rel="preload" href="{A}fonts/{font}" as="font" type="font/woff2" crossorigin>
<script src="{A}js/portal-theme.js?v={ver_acct}"></script>
<link rel="stylesheet" href="{A}css/workspace.css?v={ver_acct}">
</head>
<body class="ws-body">
{SPRITE}{W_SPRITE}
<header class="ws-top">{_brand(home_rel, c["ui"]["home"])}
<div class="ws-tools">
<a class="ws-bell" href="{account}#support" data-bell aria-label="{esc(w["bell"]["label"])}" title="{esc(w["bell"]["label"])}">{_w("bell")}<i class="dot" data-bell-dot hidden></i></a>
<div class="ws-acct"><button class="ws-me" type="button" id="ws-me" aria-haspopup="true" aria-expanded="false" aria-controls="ws-menu" aria-label="{esc(w["menu"]["label"])}"><span class="av" data-av aria-hidden="true"></span>{_w("chev", "wi ch")}</button>
<div class="ws-pop ws-menu" id="ws-menu" hidden>
<p class="who"><bdi dir="ltr" data-who></bdi></p>
<a class="mi" href="{account}">{_w("user")}<span>{esc(w["menu"]["account"])}</span></a>
<a class="mi" data-panel href="{esc(PANEL_URL)}" hidden>{_w("gear")}<span>{esc(w["menu"]["panel"])}</span></a>
<p class="gl">{_w("globe")}<span>{esc(w["menu"]["language"])}</span></p><div class="grp" role="group" aria-label="{esc(w["menu"]["language"])}">{langs}</div>
<p class="gl">{_w("sun")}<span>{esc(w["menu"]["theme"])}</span></p><div class="grp" role="group" aria-label="{esc(w["menu"]["theme"])}">{themes}</div>
<button class="mi out" type="button" data-act="signout">{_w("logout")}<span>{esc(ui["signout"])}</span></button>
</div></div>
</div>
</header>
<main id="main" class="ws">
<section class="ws-hero" aria-labelledby="ws-title"><div class="copy"><p class="kick">{_ic("layers", "wi")}<span>{esc(w["label"])}</span></p>
<h1 id="ws-title">{esc(w["title"])}</h1><p class="sub">{esc(w["sub"])}</p>
<a class="btn primary" href="{account}#request" data-create>{_w("plus")}<span>{esc(w["create"])}</span></a></div>
<figure class="fig"><img src="{A}img/acct-hero.webp" width="550" height="396" alt="" decoding="async"></figure></section>
<section class="ws-stores" aria-labelledby="ws-h2">
<div class="ws-sh"><h2 id="ws-h2">{_w("store", "wi hi")}<span>{esc(w["stores"])}</span> <span class="n" data-count></span></h2>
<div class="ws-find" data-find hidden>
<label class="ws-search"><span class="sr">{esc(w["searchLabel"])}</span>{_w("search")}<input type="search" data-search placeholder="{esc(w["searchPh"])}" autocomplete="off" spellcheck="false" maxlength="80"></label>
<div class="ws-sortw"><button class="ws-sortb" type="button" data-sort-btn aria-haspopup="true" aria-expanded="false" aria-controls="ws-sort" aria-label="{esc(w["sortLabel"])}" title="{esc(w["sortLabel"])}">{_w("sliders")}</button>
<div class="ws-pop" id="ws-sort" data-sort-menu hidden>{sorts}</div></div></div></div>
<div id="ws-list" class="ws-list" aria-live="polite" aria-busy="true"><div class="ws-skel" role="status"><span class="sr">{esc(w["loading"])}</span><i></i><i></i></div></div>
<noscript><p class="ws-ns">{esc(NOSCRIPT[lang])}</p></noscript>
</section>
</main>
<nav class="ws-bar" aria-label="{esc(w["menu"]["label"])}">{bar}</nav>
<script type="application/json" id="sdp-i18n">{i18n}</script>
<script src="{A}js/portal-auth.js?v={ver_acct}" defer></script>
<script src="{A}js/portal-workspace.js?v={ver_acct}" defer></script>
</body></html>
'''
