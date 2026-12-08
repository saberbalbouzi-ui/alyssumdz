"""صفحات حساب التاجر لبوابة SABER DIGITAL PRO (M2–M4): login / register / reset / verify / account × (EN, FR, AR).
تُبنى فقط حين SDP_ACCOUNT=1. قيود التصميم (docs/architecture/SDP-GATEWAY-FINAL-DELIVERY.md §5):
 - لا `input[type=password]` في HTML الخام: النماذج داخل <template> ويستنسخها portal-auth.js.
 - لا نصوص أخطاء في الشيفرة: قاموس بمفتاح الرمز مدمج كـJSON غير منفَّذ؛ لا JS مضمَّن ولا style مضمَّن (CSP عبر meta: script/style 'self').
 - noindex، ولا canonical/hreflang؛ <meta referrer=no-referrer>؛ جلسة `sdp_session` منفصلة.
 - لا روابط `?next=`؛ زر «افتح لوحة التحكم» رابط عادي إلى `origin` الذي يعيده الخادم فقط.
التصميم: صفحة فاتحة بمرجع المالك (مبدّل لغة EN|AR|FR أعلى اليمين، شعار، عنوان، فاصل «أو»، حقول عالية، مفتاح «تذكّرني»، زر داكن بسهم، ذيل)."""
import json, hashlib, re
from urllib.parse import urlparse

from .config import HERE, LANGS, NAME, API_URL, API_KEY, SOCIAL, TERMS_URL, PRIVACY_URL, PANEL_URL, ACCOUNT_PAGES, account_content, content, page_dir
from .components import esc, LOGO, rel

NOSCRIPT = {"en": "This page needs JavaScript to work.", "fr": "Cette page nécessite JavaScript.", "ar": "تحتاج هذه الصفحة إلى JavaScript لتعمل."}
ORDER = ("en", "ar", "fr")      # ترتيب المبدّل كما في التصميم المرجعي
ASSETS = {"assets/css/account.css": ("css", "account.css"), "assets/css/portal-nav.css": ("css", "portal-nav.css"),
          "assets/js/portal-auth.js": ("js", "portal-auth.js"), "assets/js/portal-account.js": ("js", "portal-account.js"),
          "assets/js/portal-nav.js": ("js", "portal-nav.js")}

def asset_files():
    return {out: (HERE / d / f).read_bytes() for out, (d, f) in ASSETS.items()}

def asset_version():
    h = hashlib.md5()
    for out in sorted(ASSETS): h.update((HERE / ASSETS[out][0] / ASSETS[out][1]).read_bytes())
    return h.hexdigest()[:8]

def _page(pid):
    return next(p for p in ACCOUNT_PAGES if p["id"] == pid)

def acct_url(lang, pid, from_page=None):
    """مسار نسبي من صفحة (لغة + مدخل سجل أو None للرئيسية) إلى صفحة حساب بنفس اللغة."""
    import posixpath
    cur = page_dir(lang, from_page) if from_page else page_dir(lang, None)
    return posixpath.relpath(page_dir(lang, _page(pid)), cur or ".") + "/"

ARROW = ('<svg class="arr" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4 10h12M11 5l5 5-5 5" fill="none" '
         'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>')
EYE = ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" fill="none" '
       'stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>')
G_LOGO = ('<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>'
          '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.1-10.36 7.1-17.65z"/>'
          '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>'
          '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>')
A_LOGO = ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M16.37 1.43c0 1.14-.46 2.23-1.2 3.03-.8.87-2.11 1.54-3.17 1.45-.14-1.1.41-2.25 1.13-3.01.8-.86 2.18-1.49 3.24-1.47zM20.5 17.2c-.56 1.29-.83 1.87-1.55 3.01-1.01 1.59-2.44 3.57-4.2 3.58-1.57.02-1.97-1.02-4.1-1-2.13.01-2.57 1.02-4.14 1-1.76-.02-3.11-1.8-4.12-3.39C-.34 16-.64 10.8 1.1 8.12c1.24-1.9 3.19-3.01 5.03-3.01 1.87 0 3.05 1.03 4.6 1.03 1.51 0 2.43-1.03 4.59-1.03 1.64 0 3.37.89 4.6 2.43-4.04 2.21-3.38 7.98.58 9.66z"/></svg>')

def _fld(label, name, typ="text", ac="", extra="", eye=None):
    ltr = ' dir="ltr"' if typ in ("email", "url", "password") or name in ("sub", "domain", "code") else ""
    inp = f'<input name="{name}" type="{typ}"{(" autocomplete=" + chr(34) + ac + chr(34)) if ac else ""}{ltr} {extra}>'
    if eye:
        inp = (f'<span class="pw">{inp}<button class="eye" type="button" data-act="eye" aria-label="{esc(eye[0])}" data-show="{esc(eye[0])}" '
               f'data-hide="{esc(eye[1])}" aria-pressed="false">{EYE}</button></span>')
    return f'<label class="fld"><span>{esc(label)}</span>{inp}</label>'

def _msg(): return '<div class="msg" role="alert" aria-live="polite" hidden></div>'

def _social(ui):
    """Google/Apple: لا يُرسَم شيء إلا إن فُعِّل SDP_SOCIAL عند البناء، ويبقى الزر مخفياً حتى يؤكد وقت التشغيل أن المزوّد مفعَّل فعلاً في إعدادات Auth."""
    if not SOCIAL: return ""
    b = "".join(f'<button class="btn out" type="button" data-act="social" data-provider="{p}" hidden>{G_LOGO if p == "google" else A_LOGO}<span>{esc(ui[p])}</span></button>' for p in SOCIAL)
    return f'<div class="social" data-social hidden>{b}<p class="or"><span>{esc(ui["or"])}</span></p></div>'

def _otp_tpl(a):
    o = a["otp"]
    return (f'<template id="t-otp"><form class="af" novalidate><h1>{esc(o["title"])}</h1><p class="lead">{esc(o["lead"])} <bdi dir="ltr" data-email></bdi></p>{_msg()}'
            + _fld(o["code"], "code", "text", "one-time-code", 'required inputmode="numeric" maxlength="10" pattern="[0-9]*" autocapitalize="none" spellcheck="false" class="otp"')
            + f'<p class="hint">{esc(o["hint"])}</p><button class="btn primary" type="submit"><span>{esc(o["submit"])}</span>{ARROW}</button>'
            f'<p class="alt"><button class="link" type="button" data-act="otp-resend" data-lbl="{esc(o["resend"])}" data-wait="{esc(o["resendIn"])}">{esc(o["resend"])}</button></p>'
            f'<p class="alt"><button class="link" type="button" data-act="otp-change">{esc(o["change"])}</button></p></form></template>')

def _templates(lang, page):
    a = account_content(lang); ui = a["ui"]; P = page["id"]
    U = lambda pid: acct_url(lang, pid, page)
    eye = (ui["showPw"], ui["hidePw"])
    t = []
    if P == "login":
        t.append(f'<template id="t-login"><form class="af" novalidate><h1>{esc(a["title"]["login"])}</h1><p class="lead">{esc(a["login"]["lead"])}</p>' + _social(ui) + _msg()
                 + _fld(ui["email"], "email", "email", "username", 'required inputmode="email"') + _fld(ui["password"], "password", "password", "current-password", "required", eye)
                 + f'<label class="tg"><span>{esc(ui["remember"])}</span><input type="checkbox" name="remember" role="switch"><i class="knob" aria-hidden="true"></i></label>'
                 f'<button class="btn primary" type="submit"><span>{esc(a["login"]["submit"])}</span>{ARROW}</button>'
                 f'<p class="alt">{esc(ui["noAccount"])} <a class="red" href="{U("register")}">{esc(ui["signup"])}</a></p>'
                 f'<p class="alt sm"><a href="{U("reset")}">{esc(ui["forgot"])}</a></p>'
                 f'<p class="alt sm resend" hidden><button class="link" type="button" data-act="enter-code">{esc(a["login"]["enterCode"])}</button></p></form></template>')
        t.append(_otp_tpl(a))
    elif P == "register":
        t.append(f'<template id="t-register"><form class="af" novalidate><h1>{esc(a["title"]["register"])}</h1><p class="lead">{esc(a["register"]["lead"])}</p>' + _social(ui) + _msg()
                 + _fld(ui["email"], "email", "email", "email", 'required inputmode="email"') + _fld(ui["password"], "password", "password", "new-password", 'required minlength="8"', eye)
                 + f'<p class="hint">{esc(ui["passwordHint"])}</p>' + _fld(ui["password2"], "password2", "password", "new-password", 'required minlength="8"', eye)
                 + f'<button class="btn primary" type="submit"><span>{esc(a["register"]["submit"])}</span>{ARROW}</button>'
                 f'<p class="alt">{esc(ui["haveAccount"])} <a class="red" href="{U("login")}">{esc(ui["signin"])}</a></p></form></template>')
        t.append(_otp_tpl(a))
    elif P == "reset":
        t.append(f'<template id="t-reset-request"><form class="af" novalidate><h1>{esc(a["title"]["reset"])}</h1><p class="lead">{esc(a["reset"]["lead"])}</p>{_msg()}'
                 + _fld(ui["email"], "email", "email", "username", 'required inputmode="email"')
                 + f'<button class="btn primary" type="submit"><span>{esc(a["reset"]["submit"])}</span>{ARROW}</button><p class="alt"><a class="red" href="{U("login")}">{esc(ui["signin"])}</a></p></form></template>')
        t.append(f'<template id="t-reset-new"><form class="af" novalidate><h1>{esc(a["title"]["reset"])}</h1><p class="lead">{esc(a["reset"]["newLead"])}</p>{_msg()}'
                 + _fld(ui["newPassword"], "password", "password", "new-password", 'required minlength="8"', eye) + f'<p class="hint">{esc(ui["passwordHint"])}</p>'
                 + _fld(ui["password2"], "password2", "password", "new-password", 'required minlength="8"', eye)
                 + f'<button class="btn primary" type="submit"><span>{esc(a["reset"]["newSubmit"])}</span>{ARROW}</button></form></template>')
        t.append(f'<template id="t-reset-done"><div class="af done"><h1>{esc(a["title"]["reset"])}</h1><p class="lead">{esc(a["reset"]["done"])}</p>'
                 f'<a class="btn primary" href="{U("login")}"><span>{esc(ui["signin"])}</span>{ARROW}</a></div></template>')
        t.append(f'<template id="t-reset-sent"><div class="af done"><h1>{esc(a["title"]["reset"])}</h1><p class="lead">{esc(a["reset"]["sent"])}</p>'
                 f'<a class="btn out" href="{U("login")}"><span>{esc(ui["signin"])}</span></a></div></template>')
    elif P == "verify":
        t.append(f'<template id="t-verify-ok"><div class="af done"><h1>{esc(a["title"]["verify"])}</h1><p class="lead">{esc(a["verify"]["ok"])}</p></div></template>')
        t.append(f'<template id="t-verify-bad"><div class="af done"><h1>{esc(a["title"]["verify"])}</h1><p class="lead">{esc(a["verify"]["expired"])}</p>'
                 f'<a class="btn primary" href="{U("login")}"><span>{esc(a["verify"]["toLogin"])}</span>{ARROW}</a></div></template>')
    elif P == "account":
        ac = a["account"]; rq = ac["request"]; sp = ac["support"]
        opts = lambda d: "".join(f'<option value="{k}">{esc(v)}</option>' for k, v in d.items())
        t.append(f'<template id="t-account"><div class="ac-top"><p class="ac-who"><span>{esc(ac["hello"])}</span> <bdi dir="ltr" data-who></bdi></p>'
                 f'<button class="btn out sm" type="button" data-act="signout"><span>{esc(ui["signout"])}</span></button></div>'
                 f'<h1 class="ac-h">{esc(a["title"]["account"])}</h1>'
                 f'<section class="staff" data-staff hidden><h2>{esc(ac["staff"]["title"])}</h2><p class="note">{esc(ac["staff"]["text"])}</p>'
                 f'<p class="row"><a class="btn primary" data-panel href="{esc(PANEL_URL)}"><span>{esc(ac["staff"]["open"])}</span>{ARROW}</a></p></section>'
                 f'<div data-cust>'
                 f'<div class="tabs" role="tablist">' + "".join(f'<button class="tab" role="tab" type="button" data-tab="{k}" aria-selected="{"true" if k == "sites" else "false"}">{esc(v)}</button>' for k, v in ac["tabs"].items()) + '</div>'
                 f'<section class="view" data-view="sites" role="tabpanel"><h2>{esc(ac["sites"]["title"])}</h2><p class="note">{esc(ac["sites"]["manual"])}</p>{_msg()}<div data-list="sites"></div>'
                 f'<p class="row"><button class="btn out sm" type="button" data-act="refresh"><span>{esc(ac["sites"]["refresh"])}</span></button></p></section>'
                 f'<section class="view" data-view="request" role="tabpanel" hidden><h2>{esc(rq["title"])}</h2><p class="note">{esc(rq["lead"])}</p>'
                 f'<form class="af" data-form="request" novalidate>{_msg()}'
                 + _fld(rq["name"], "name", "text", "organization", 'required maxlength="120"')
                 + f'<label class="fld"><span>{esc(rq["kind"])}</span><select name="kind">{opts(rq["kinds"])}</select></label>'
                 + f'<label class="fld"><span>{esc(rq["mode"])}</span><select name="mode">{opts(rq["modes"])}</select></label>'
                 + f'<div data-when="platform">' + _fld(rq["sub"], "sub", "text", "off", 'maxlength="40" autocapitalize="none" spellcheck="false"') + f'<p class="hint">{esc(rq["subHint"])}</p></div>'
                 + f'<div data-when="own request" hidden>' + _fld(rq["domain"], "domain", "text", "off", 'maxlength="120" autocapitalize="none" spellcheck="false"') + '</div>'
                 + f'<button class="btn primary" type="submit"><span>{esc(rq["submit"])}</span>{ARROW}</button></form></section>'
                 f'<section class="view" data-view="support" role="tabpanel" hidden><h2>{esc(sp["title"])}</h2>{_msg()}<div data-list="tickets"></div>'
                 f'<h3>{esc(sp["new"])}</h3><form class="af" data-form="ticket" novalidate>{_msg()}'
                 f'<label class="fld"><span>{esc(sp["kind"])}</span><select name="kind">{opts(sp["kinds"])}</select></label>'
                 + _fld(sp["subject"], "subject", "text", "off", 'required maxlength="200"')
                 + f'<label class="fld"><span>{esc(sp["body"])}</span><textarea name="body" rows="4" maxlength="6000"></textarea></label>'
                 f'<button class="btn primary" type="submit"><span>{esc(sp["send"])}</span>{ARROW}</button></form></section></div></template>')
    return "".join(t)

def _csp():
    api = urlparse(API_URL); origin = f"{api.scheme}://{api.netloc}"
    return (f"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src {origin}; "
            "base-uri 'none'; form-action 'none'; object-src 'none'")

def _legal(ui):
    def one(key, url):
        return f'<a href="{esc(url)}" rel="noopener">{esc(ui[key])}</a>' if url else f'<span>{esc(ui[key])}</span>'
    return f'<p class="legal">{one("terms", TERMS_URL)}{one("privacy", PRIVACY_URL)}</p>'

def render_account_page(page, lang, ver_site, ver_acct):
    a = account_content(lang); c = content(lang); P = page["id"]
    A, L = rel(lang, page)
    import posixpath
    home_rel = posixpath.relpath(page_dir(lang, None) or ".", page_dir(lang, page)) + "/"
    metas = {"sdp-api": API_URL, "sdp-key": API_KEY, "sdp-page": P, "sdp-lang": lang, "sdp-url-home": home_rel, "sdp-social": ",".join(SOCIAL)}
    for pg in ACCOUNT_PAGES: metas["sdp-url-" + pg["id"]] = acct_url(lang, pg["id"], page)
    mt = "".join(f'<meta name="{k}" content="{esc(v)}">' for k, v in metas.items())
    sw = "".join(f'<a href="{L[l]}" hreflang="{l}" lang="{l}" title="{esc(content(l)["name"])}"' + (' aria-current="true"' if l == lang else "") + f'>{l.upper()}</a>' for l in ORDER)
    i18n = json.dumps(a, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    extra_js = f'<script src="{A}js/portal-account.js?v={ver_acct}" defer></script>' if P == "account" else ""
    font = "cairo-arabic-wght-normal.woff2" if lang == "ar" else "cairo-latin-wght-normal.woff2"
    return f'''<!doctype html>
<html lang="{lang}" dir="{c["dir"]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(a["title"][P])} · {NAME}</title>
<meta name="description" content="{esc(a["desc"])}">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="{esc(_csp())}">
<meta name="theme-color" content="#fafbfc">
<meta name="color-scheme" content="light">
{mt}
<link rel="icon" href="{A}favicon.svg" type="image/svg+xml">
<link rel="preload" href="{A}fonts/{font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{A}css/account.css?v={ver_acct}">
</head>
<body class="acct-body{" is-account" if P == "account" else ""}">
<header class="ahdr"><div class="alang" role="group" aria-label="{esc(a["ui"]["langLabel"])}">{sw}</div></header>
<main id="main" class="acct"><a class="alogo" href="{home_rel}" aria-label="{esc(c["ui"]["home"])}">{LOGO}<span><b>SABER</b><i>DIGITAL PRO</i></span></a>
<div id="app" class="acard" aria-live="polite"><noscript><p>{esc(NOSCRIPT[lang])}</p></noscript></div></main>
<footer class="afoot"><p>{esc(a["ui"]["rights"])}</p>{_legal(a["ui"])}</footer>
{_templates(lang, page)}
<script type="application/json" id="sdp-i18n">{i18n}</script>
<script src="{A}js/portal-auth.js?v={ver_acct}" defer></script>
{extra_js}
</body></html>
'''

def inject_public(html_, lang, page, ver_acct):
    """يضيف إلى الصفحات العامة (حين يُفعَّل العلم فقط): رابط «دخول/حسابي» + portal-nav.css + portal-nav.js. لا يمسّ الصفحة حين يكون العلم معطّلاً."""
    a = account_content(lang)["ui"]
    A, _ = rel(lang, page)
    url = acct_url(lang, "login", page); acc = acct_url(lang, "account", page)
    link = f'<a class="btn ghost sm acct-link" data-acct data-login="{url}" data-account="{acc}" data-l-in="{esc(a["signin"])}" data-l-my="{esc(a["myaccount"])}" href="{url}">{esc(a["signin"])}</a>'
    n = html_.count('<div class="actions"><div class="lang"')
    assert n == 1, "inject_public: الترويسة لا تطابق القالب المتوقَّع"
    html_ = html_.replace('<div class="actions"><div class="lang"', '<div class="actions">' + link + '<div class="lang"', 1)
    # على الهاتف تُخفى أزرار الترويسة وتبقى قائمة الهاتف: نكرّر الرابط فيها (قبل زر الدعوة الرئيسي)
    assert html_.count('</nav><a class="btn primary" href="#contact">') == 1, "inject_public: قائمة الهاتف لا تطابق القالب المتوقَّع"
    html_ = html_.replace('</nav><a class="btn primary" href="#contact">', '</nav>' + link.replace("btn ghost sm", "btn ghost", 1) + '<a class="btn primary" href="#contact">', 1)
    html_ = html_.replace("</head>", f'<link rel="stylesheet" href="{A}css/portal-nav.css?v={ver_acct}">\n</head>', 1)
    html_ = html_.replace("</body>", f'<script src="{A}js/portal-nav.js?v={ver_acct}" defer></script>\n</body>', 1)
    return html_
