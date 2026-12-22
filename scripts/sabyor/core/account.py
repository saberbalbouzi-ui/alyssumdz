"""صفحات حساب التاجر لبوابة Sabyor (M2–M4): login / register / reset / verify / account × (EN, FR, AR).
تُبنى فقط حين SABYOR_ACCOUNT=1. قيود التصميم (docs/architecture/sabyor-gateway/):
 - لا `input[type=password]` في HTML الخام: النماذج داخل <template> ويستنسخها portal-auth.js.
 - لا نصوص أخطاء في الشيفرة: قاموس بمفتاح الرمز مدمج كـJSON غير منفَّذ؛ لا JS مضمَّن ولا style مضمَّن (CSP عبر meta: script/style 'self').
 - noindex، ولا canonical/hreflang؛ <meta referrer=no-referrer>؛ جلسة `sabyor_session` منفصلة.
 - لا روابط `?next=`؛ زر «افتح لوحة التحكم» رابط عادي إلى `origin` الذي يعيده الخادم فقط.
التصميم: صفحة فاتحة بمرجع المالك (مبدّل لغة EN|AR|FR أعلى اليمين، شعار، عنوان، فاصل «أو»، حقول عالية، مفتاح «تذكّرني»، زر داكن بسهم، ذيل)."""
import json, hashlib, re
from urllib.parse import urlparse

from .config import HERE, LANGS, NAME, API_URL, API_KEY, SOCIAL, SIGNUP_OPEN, TERMS_URL, PRIVACY_URL, PANEL_URL, ACCOUNT_PAGES, account_content, content, page_dir, rel_to, rel_pub, home_prefix
from .components import esc, LOGO, rel, brand_img, icon_links

NOSCRIPT = {"en": "This page needs JavaScript to work.", "fr": "Cette page nécessite JavaScript.", "ar": "تحتاج هذه الصفحة إلى JavaScript لتعمل."}
ORDER = ("en", "fr", "ar")      # ترتيب المبدّل كما في التصميم المرجعي (EN FR AR)
ASSETS = {"assets/css/account.css": ("css", "account.css"), "assets/css/portal-nav.css": ("css", "portal-nav.css"),
          "assets/js/portal-auth.js": ("js", "portal-auth.js"), "assets/js/portal-account.js": ("js", "portal-account.js"),
          "assets/js/portal-nav.js": ("js", "portal-nav.js"), "assets/js/apps-card.js": ("js", "apps-card.js"),
          "assets/css/workspace.css": ("css", "workspace.css"), "assets/js/portal-sites.js": ("js", "portal-sites.js"), "assets/js/portal-theme.js": ("js", "portal-theme.js"),
          "assets/img/acct-hero.webp": ("img", "acct-hero.webp"), "assets/img/acct-waves.svg": ("img", "acct-waves.svg"), "assets/img/hub-platform.svg": ("img", "hub-platform.svg"), "assets/img/plat-store.webp": ("img", "plat-store.webp"),
          "assets/img/ecom-form.webp": ("img", "ecom/form.webp"), "assets/img/ecom-form-fr.webp": ("img", "ecom/form-fr.webp")}

# رموز خطّية للقشرة (تُحقن مرة واحدة كـsprite وتُستدعى بـ<use>): حروف/ألوان بـcurrentColor كي يلوّنها CSS
_ICO = {
    "mk": ('0 0 48 48', '<path d="M24 3.5 42 14v20L24 44.5 6 34V14z" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round"/>'
           '<path d="M14.5 19.5 24 25l9.5-5.5M24 25v10.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    "mail": ('0 0 24 24', '<rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m3.5 7 8.5 6.2L20.5 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    "lock": ('0 0 24 24', '<rect x="4.5" y="10.5" width="15" height="10" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor"/>'),
    "globe": ('0 0 24 24', '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 12h18M12 3c2.6 2.5 4 5.600 4 9s-1.400 6.500-4 9c-2.600-2.500-4-5.600-4-9s1.400-6.500 4-9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'),
    "bars": ('0 0 24 24', '<path d="M5 20V12M12 20V5M19 20v-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M3 20.5h18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    "layers": ('0 0 24 24', '<path d="m12 3 9 4.500-9 4.500L3 7.500z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m3 12 9 4.500 9-4.500M3 16.500 12 21l9-4.500" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    "bolt": ('0 0 24 24', '<path d="M13.500 2.500 5 13.500h6l-1 8 8.500-11h-6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'),
}
SPRITE = '<svg class="sprite" aria-hidden="true" focusable="false" width="0" height="0"><defs>' + "".join(f'<symbol id="a-{k}" viewBox="{vb}">{body}</symbol>' for k, (vb, body) in _ICO.items()) + '</defs></svg>'
def _ic(name, cls="ic"): return f'<svg class="{cls}" aria-hidden="true" focusable="false"><use href="#a-{name}"/></svg>'
def _brand(cls, href, label, A):
    """شعار Sabyor: الكلمة الشعارية (صورة) + «COMMERCE» (لاتيني دائماً، LTR)."""
    return f'<a class="{cls}" href="{href}" aria-label="{esc(label)}" dir="ltr">{brand_img(A, "brand-img")}<span class="wm"><i>COMMERCE</i></span></a>'

# قائمة الولايات/البلديات (≈53KB، 18KB مضغوطة): تُحمَّل كسولاً في صفحة التسجيل وحدها، ولا تُشحن إلا في بناء يفتح التسجيل (الافتراضي المغلق لا يحوي شيئاً منها)
GEO_ASSET = ("assets/data/geo-dz.json", ("data", "geo-dz.json"))
def _assets():
    return dict(ASSETS, **({GEO_ASSET[0]: GEO_ASSET[1]} if SIGNUP_OPEN else {}))

def asset_files():
    return {out: (HERE / d / f).read_bytes() for out, (d, f) in _assets().items()}

def asset_version():
    h = hashlib.md5(); A = _assets()
    for out in sorted(A): h.update((HERE / A[out][0] / A[out][1]).read_bytes())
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

def _fld(label, name, typ="text", ac="", extra="", eye=None, icon=None, ph=None):
    # email/password: الاتجاه يُضبط بـCSS (العنصر الفارغ يتبع الصفحة فيُحاذى النص البديل كالمرجع، وما يُكتب يبقى LTR)
    ltr = ' dir="ltr"' if name in ("sub", "domain", "code") or typ == "url" else ""
    pha = f' placeholder="{esc(ph)}"' if ph else ""
    inp = f'<input name="{name}" type="{typ}"{(" autocomplete=" + chr(34) + ac + chr(34)) if ac else ""}{ltr}{pha} {extra}>'
    if eye:
        inp = (f'<span class="pw">{inp}<button class="eye" type="button" data-act="eye" aria-label="{esc(eye[0])}" data-show="{esc(eye[0])}" '
               f'data-hide="{esc(eye[1])}" aria-pressed="false">{EYE}</button></span>')
    lbl = f'<span class="lbl">{_ic(icon)}<span>{esc(label)}</span></span>' if icon else f'<span class="lbl"><span>{esc(label)}</span></span>'
    return f'<label class="fld">{lbl}{inp}</label>'

def _msg(): return '<div class="msg" role="alert" aria-live="polite" hidden></div>'

def _social(ui, only=None):
    """Google/Apple: لا يُرسَم شيء إلا إن فُعِّل SABYOR_SOCIAL عند البناء، ويبقى الزر مخفياً حتى يؤكد وقت التشغيل أن المزوّد مفعَّل فعلاً في إعدادات Auth."""
    prov = [p for p in SOCIAL if only is None or p in only]
    if not prov: return ""
    b = "".join(f'<button class="btn out" type="button" data-act="social" data-provider="{p}" disabled aria-disabled="true">{G_LOGO if p == "google" else A_LOGO}<span>{esc(ui[p])}</span><small class="soon">{esc(ui["soon"])}</small></button>' for p in sorted(prov, key=lambda x: 0 if x == "apple" else 1))
    return f'<div class="social" data-social>{b}<p class="or"><span>{esc(ui["or"])}</span></p></div>'

def _social_after(ui, only=None):
    """نفس زر _social لكنه يأتي بعد زر التسجيل مسبوقاً بفاصل «أو تابع عبر» (ترتيب مرجع المالك لصفحة التسجيل)."""
    prov = [p for p in SOCIAL if only is None or p in only]
    if not prov: return ""
    b = "".join(f'<button class="btn out" type="button" data-act="social" data-provider="{p}" disabled aria-disabled="true">{G_LOGO if p == "google" else A_LOGO}<span>{esc(ui[p])}</span><small class="soon">{esc(ui["soon"])}</small></button>' for p in prov)
    return f'<div class="social social-after" data-social><p class="or"><span>{esc(ui["orWith"])}</span></p>{b}</div>'

def _otp_tpl(a):
    o = a["otp"]
    return (f'<template id="t-otp"><form class="af" novalidate><h1 data-t-login="{esc(o["titleLogin"])}">{esc(o["title"])}</h1><p class="lead">{esc(o["lead"])} <bdi dir="ltr" data-email></bdi></p>{_msg()}'
            + _fld(o["code"], "code", "text", "one-time-code", 'required inputmode="numeric" maxlength="10" pattern="[0-9]*" autocapitalize="none" spellcheck="false" class="otp"')
            + f'<p class="hint">{esc(o["hint"])}</p><p class="hint nomail" data-signup-only>{esc(o["noMail"])} <a class="tl" href="#" data-login-link>{esc(o["noMailLink"])}</a></p><button class="btn primary" type="submit"><span>{esc(o["submit"])}</span>{ARROW}</button>'
            f'<p class="alt"><button class="link" type="button" data-act="otp-resend" data-lbl="{esc(o["resend"])}" data-wait="{esc(o["resendIn"])}">{esc(o["resend"])}</button></p>'
            f'<p class="alt"><button class="link" type="button" data-act="otp-change">{esc(o["change"])}</button></p></form></template>')

def _rf(name, label, ph="", typ="text", ac="", extra="", hint="", eye=None, opt=""):
    """حقل تسجيل بمرجع المالك: تسمية فوق الحقل، سطر مساعد اختياري، وسطر خطأ (aria-describedby؛ يضبط portal-auth.js حالة aria-invalid). معرّفات r-/e-/h- فريدة لأن قالباً واحداً فقط يُستنسخ."""
    ids = " ".join(x for x in ((f"h-{name}" if hint else ""), f"e-{name}") if x)
    pha = f' placeholder="{esc(ph)}"' if ph else ""
    aut = f' autocomplete="{ac}"' if ac else ""
    inp = f'<input id="r-{name}" name="{name}" type="{typ}"{aut}{pha} {extra} aria-describedby="{ids}">'
    if eye:
        inp = (f'<span class="pw">{inp}<button class="eye" type="button" data-act="eye" aria-label="{esc(eye[0])}" data-show="{esc(eye[0])}" '
               f'data-hide="{esc(eye[1])}" aria-pressed="false">{EYE}</button></span>')
    h = f'<p class="hint" id="h-{name}">{esc(hint)}</p>' if hint else ""
    o = f' <em class="opt">{esc(opt)}</em>' if opt else ""
    return f'<div class="fld" data-f="{name}"><label class="lbl" for="r-{name}"><span>{esc(label)}</span>{o}</label>{inp}{h}<p class="ferr" id="e-{name}" hidden></p></div>'

def _rsel(name, label, ph, hint="", disabled=False):
    ids = " ".join(x for x in ((f"h-{name}" if hint else ""), f"e-{name}") if x)
    h = f'<p class="hint" id="h-{name}">{esc(hint)}</p>' if hint else ""
    return (f'<div class="fld" data-f="{name}"><label class="lbl" for="r-{name}"><span>{esc(label)}</span></label>'
            f'<select id="r-{name}" name="{name}" required{" disabled" if disabled else ""} aria-describedby="{ids}"><option value="">{esc(ph)}</option></select>{h}<p class="ferr" id="e-{name}" hidden></p></div>')

def _register_tpl(a, U):
    """صفحة «أنشئ حسابك» (مرجع المالك، بالترتيب): عنوان، نص فرعي، Google، فاصل «أو»، الاسم، الهاتف، اسم المتجر، البريد، الولاية، البلدية، كلمة المرور، زر التسجيل، رابط الدخول.
    Google وحده (لا Apple). الولاية/البلدية تُملآن من assets/data/geo-dz.json كسولاً؛ بيانات الحقول الجديدة تذهب مع signUp ضمن data (بيانات وصفية للمستخدم) لا غير."""
    r = a["register"]; f = r["f"]; ui = a["ui"]
    return (f'<template id="t-register"><form class="af reg" novalidate><h1>{esc(a["title"]["register"])}</h1><p class="lead">{esc(r["lead"])}</p><div class="rgrid">'
            + _rf("name", f["name"]["label"], f["name"]["ph"], "text", "name", 'required maxlength="120"')
            + _rf("phone", f["phone"]["label"], f["phone"]["ph"], "tel", "tel", 'required inputmode="tel" maxlength="24"')
            + _rf("shop", f["shop"]["label"], f["shop"]["ph"], "text", "organization", 'maxlength="120"', f["shop"]["hint"], None, f["shop"]["opt"])
            + _rf("email", ui["email"], f["email"]["ph"], "email", "email", 'required inputmode="email" maxlength="254" autocapitalize="none" spellcheck="false"')
            + _rsel("wilaya", f["wilaya"]["label"], f["wilaya"]["ph"])
            + _rsel("commune", f["commune"]["label"], f["commune"]["ph"], f["commune"]["hint"], True)
            + _rf("password", ui["password"], f["password"]["ph"], "password", "new-password", 'required minlength="8" maxlength="72"', ui["passwordHint"], (ui["showPw"], ui["hidePw"]))
            + '</div>'
            + f'<p class="ferr geo-err" data-geo-err hidden><span>{esc(f["geoErr"])}</span> <button class="link" type="button" data-act="geo-retry">{esc(ui["retry"])}</button></p>'
            + _msg()
            + f'<button class="btn primary" type="submit"><span>{esc(r["submit"])}</span>{ARROW}</button>'
            + _social_after(ui, ("google",))
            + f'<p class="alt">{esc(r["have"])} <a class="red" data-rt href="{U("login")}">{esc(r["signinLink"])}</a></p></form></template>')

def _templates(lang, page):
    a = account_content(lang); ui = a["ui"]; P = page["id"]
    U = lambda pid: acct_url(lang, pid, page)
    eye = (ui["showPw"], ui["hidePw"])
    t = []
    if P == "login":
        t.append(f'<template id="t-login"><form class="af" novalidate><h1>{esc(a["title"]["login"])}</h1><p class="lead">{esc(a["login"]["lead"])}</p><p class="note" data-sites-note hidden>{esc(a["login"]["sitesNote"])}</p><p class="note" data-confirmed-note role="status" hidden>{esc(a["login"]["confirmedNote"])}</p>' + _social(ui) + _msg()
                 + _fld(ui["email"], "email", "email", "username", 'required inputmode="email"', icon="mail", ph=ui["emailPh"])
                 + _fld(ui["password"], "password", "password", "current-password", "required", eye, icon="lock", ph=ui["passwordPh"])
                 + f'<div class="opts"><label class="ck"><input type="checkbox" name="remember"><i class="box" aria-hidden="true"></i><span>{esc(ui["remember"])}</span></label>'
                 f'<a class="forgot" data-rt href="{U("reset")}">{esc(ui["forgot"])}</a></div>'
                 f'<button class="btn primary" type="submit"><span>{esc(a["login"]["submit"])}</span>{ARROW}</button>'
                 f'<p class="alt sm"><button class="link" type="button" data-act="login-otp">{esc(a["login"]["codeLink"])}</button></p>'
                 + (f'<p class="alt">{esc(ui["noAccount"])} <a class="red" data-rt href="{U("register")}">{esc(ui["signup"])}</a></p>')
                 + f'<p class="alt sm resend" hidden><button class="link" type="button" data-act="enter-code">{esc(a["login"]["enterCode"])}</button></p></form></template>')
        t.append(f'<template id="t-login-otp"><form class="af" novalidate><h1>{esc(a["login"]["codeTitle"])}</h1><p class="lead">{esc(a["login"]["codeLead"])}</p>{_msg()}'
                 + _fld(ui["email"], "email", "email", "username", 'required inputmode="email"', icon="mail", ph=ui["emailPh"])
                 + f'<button class="btn primary" type="submit"><span>{esc(a["login"]["codeSend"])}</span>{ARROW}</button>'
                 f'<p class="alt"><button class="link" type="button" data-act="login-pw">{esc(a["login"]["codeBack"])}</button></p></form></template>')
        t.append(_otp_tpl(a))
    elif P == "register" and not SIGNUP_OPEN:
        # التسجيل محجوب: لا نموذج ولا قالب رمز تسجيل في الصفحة أصلاً، فلا يوجد ما يستدعي signUp
        cl = a["register"]["closed"]
        t.append(f'<template id="t-register-closed"><div class="af done"><h1>{esc(cl["title"])}</h1><p class="lead">{esc(cl["text"])}</p>'
                 f'<a class="btn primary" data-rt href="{U("login")}"><span>{esc(ui["signin"])}</span>{ARROW}</a></div></template>')
    elif P == "register":
        t.append(_register_tpl(a, U))
        t.append(_otp_tpl(a))
    elif P == "reset":
        t.append(f'<template id="t-reset-request"><form class="af" novalidate><h1>{esc(a["title"]["reset"])}</h1><p class="lead">{esc(a["reset"]["lead"])}</p>{_msg()}'
                 + _fld(ui["email"], "email", "email", "username", 'required inputmode="email"', icon="mail", ph=ui["emailPh"])
                 + f'<button class="btn primary" type="submit"><span>{esc(a["reset"]["submit"])}</span>{ARROW}</button><p class="alt"><a class="red" data-rt href="{U("login")}">{esc(ui["signin"])}</a></p></form></template>')
        t.append(f'<template id="t-reset-new"><form class="af" novalidate><h1>{esc(a["title"]["reset"])}</h1><p class="lead">{esc(a["reset"]["newLead"])}</p>{_msg()}'
                 + _fld(ui["newPassword"], "password", "password", "new-password", 'required minlength="8"', eye, icon="lock", ph=ui["newPasswordPh"]) + f'<p class="hint">{esc(ui["passwordHint"])}</p>'
                 + _fld(ui["password2"], "password2", "password", "new-password", 'required minlength="8"', eye, icon="lock", ph=ui["password2Ph"])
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
                 f'<span class="row"><a class="btn out sm" href="{U("sites")}"><span>{esc(a["sites"]["label"])}</span></a><a class="btn out sm" href="{U("workspace")}"><span>{esc(a["workspace"]["label"])}</span></a><button class="btn out sm" type="button" data-act="signout"><span>{esc(ui["signout"])}</span></button></span></div>'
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

def _csp(same_origin=False):
    """connect-src: خدمة الحساب فقط؛ و'self' لصفحة التسجيل المفتوحة وحدها (لجلب قائمة الولايات من أصل الصفحة نفسه)."""
    api = urlparse(API_URL); origin = f"{api.scheme}://{api.netloc}" + (" 'self'" if same_origin else "")
    return (f"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src {origin}; "
            "base-uri 'none'; form-action 'none'; object-src 'none'")

def _legal(ui):
    def one(key, url):
        return f'<a href="{esc(url)}" rel="noopener">{esc(ui[key])}</a>' if url else f'<span>{esc(ui[key])}</span>'
    return f'<p class="legal">{one("terms", TERMS_URL)}<i class="sep" aria-hidden="true"></i>{one("privacy", PRIVACY_URL)}</p>'

def _hero(a, A):
    """عمود الترحيب (الصفحات غير «حسابي»): العنوان بسطرين، النص الفرعي، الرسم الرئيسي، وصف الميزات الثلاث (للحاسوب فقط)."""
    h = a["hero"]
    feats = "".join(f'<li>{_ic(ic, "fi")}<span>{esc(h[k])}</span></li>' for ic, k in (("bars", "f1"), ("layers", "f2"), ("bolt", "f3")))
    return (f'<div class="hcopy"><p class="hh" role="presentation"><span class="ha">{esc(h["a"])}</span> <span class="hb">{esc(h["b"])}</span> <em class="hc">{esc(h["c"])}</em></p>'
            f'<p class="hs">{esc(h["sub"])}</p></div>'
            f'<figure class="afig"><img src="{A}img/acct-hero.webp" width="550" height="396" alt="{esc(h["alt"])}" decoding="async"></figure>'
            f'<ul class="feats">{feats}</ul>')

def render_account_page(page, lang, ver_site, ver_acct):
    if page["id"] == "sites":                           # «مواقعي»: وجهة منصة التجارة (core/sites.py)
        from .sites import render_sites_page
        return render_sites_page(page, lang, ver_site, ver_acct)
    if page["id"] == "workspace":                       # «مساحة عملي»: بوابة خدمات Sabyor (core/hub.py)
        from .hub import render_workspace_page
        return render_workspace_page(page, lang, ver_site, ver_acct)
    a = account_content(lang); c = content(lang); P = page["id"]
    A, L = rel(lang, page)
    import posixpath
    home_rel = posixpath.relpath(page_dir(lang, None) or ".", page_dir(lang, page)) + "/"
    metas = {"sabyor-api": API_URL, "sabyor-key": API_KEY, "sabyor-page": P, "sabyor-lang": lang, "sabyor-url-home": home_rel, "sabyor-social": ",".join(SOCIAL), "sabyor-signup": "1" if SIGNUP_OPEN else "0", "sabyor-panel": PANEL_URL}
    if P == "register" and SIGNUP_OPEN: metas["sabyor-geo"] = f"{A}data/geo-dz.json?v={ver_acct}"
    for pg in ACCOUNT_PAGES: metas["sabyor-url-" + pg["id"]] = acct_url(lang, pg["id"], page)
    metas["sabyor-url-ecommerce"] = rel_to(lang, "ecommerce", page)
    metas["sabyor-url-apps"] = rel_pub(lang, "apps", page); metas["sabyor-url-appverify"] = rel_pub(lang, "verify", page)     # وجهتا returnTo=apps|appverify (قائمة بيضاء في portal-auth.js)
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
<meta http-equiv="Content-Security-Policy" content="{esc(_csp(P == "register" and SIGNUP_OPEN))}">
<meta name="theme-color" content="#080e10">
<meta name="color-scheme" content="dark">
{mt}
{icon_links(A)}
<link rel="preload" href="{A}fonts/{font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{A}css/account.css?v={ver_acct}">
</head>
<body class="acct-body{" is-account" if P == "account" else " is-auth"}">
{SPRITE}
<header class="atop">{_brand("abrand", home_rel, c["ui"]["home"], A)}<div class="alang" role="group" aria-label="{esc(a["ui"]["langLabel"])}" dir="ltr">{_ic("globe", "gl")}{sw}</div></header>
<main id="main" class="acct"><section class="ahero">{_brand("alogo", home_rel, c["ui"]["home"], A)}{"" if P == "account" else _hero(a, A)}</section>
<div class="acard">{_brand("clogo", home_rel, c["ui"]["home"], A)}<div id="app" aria-live="polite"><noscript><p>{esc(NOSCRIPT[lang])}</p></noscript></div></div></main>
<footer class="afoot"><p class="cp"><span>{esc(a["ui"]["rights"])}</span> <span class="rm">{esc(a["ui"]["rightsMore"])}</span></p>{_legal(a["ui"])}</footer>
{_templates(lang, page)}
<script type="application/json" id="sabyor-i18n">{i18n}</script>
<script src="{A}js/portal-auth.js?v={ver_acct}" defer></script>
{extra_js}
</body></html>
'''

def inject_public(html_, lang, page, ver_acct):
    """يضيف إلى الصفحات العامة (حين يُفعَّل العلم فقط): رابط «دخول/حسابي» + portal-nav.css + portal-nav.js. لا يمسّ الصفحة حين يكون العلم معطّلاً."""
    a = account_content(lang)["ui"]
    A, _ = rel(lang, page)
    url = acct_url(lang, "login", page); acc = acct_url(lang, "sites", page)
    link = f'<a class="btn ghost sm acct-link" data-acct data-login="{url}" data-account="{acc}" data-l-in="{esc(a["signin"])}" data-l-my="{esc(a["mysites"])}" href="{url}">{esc(a["signin"])}</a>'
    ws = acct_url(lang, "workspace", page)
    # «حسابي» ⇒ مساحة خدماتك (بوابة Sabyor): مخفي بلا جلسة، ويظهر مع جلسة صالحة بجانب «مواقعي» (يقرر portal-nav.js)
    me = f'<a class="btn ghost sm acct-link acct-me" data-acct-me hidden href="{ws}">{esc(a["myaccount"])}</a>'
    link = link + me
    n = html_.count('<div class="actions"><div class="lang"')
    assert n == 1, "inject_public: الترويسة لا تطابق القالب المتوقَّع"
    html_ = html_.replace('<div class="actions"><div class="lang"', '<div class="actions">' + link + '<div class="lang"', 1)
    # على الهاتف تُخفى أزرار الترويسة وتبقى قائمة الهاتف: نكرّر الرابط فيها (قبل زر الدعوة الرئيسي)
    hp = home_prefix(lang, page)
    assert html_.count('</nav><a class="btn primary" href="' + hp + '#contact">') == 1, "inject_public: قائمة الهاتف لا تطابق القالب المتوقَّع"
    html_ = html_.replace('</nav><a class="btn primary" href="' + hp + '#contact">', '</nav>' + link.replace("btn ghost sm", "btn ghost").replace("btn ghost sm", "btn ghost") + '<a class="btn primary" href="' + hp + '#contact">', 1)
    html_ = html_.replace("</head>", f'<link rel="stylesheet" href="{A}css/portal-nav.css?v={ver_acct}">\n</head>', 1)
    html_ = html_.replace("</body>", f'<script src="{A}js/portal-nav.js?v={ver_acct}" defer></script>\n</body>', 1)
    return html_


def inject_apps(html_, lang, page, ver_acct):
    """صفحتا /apps/ و/apps/sabyor-verify/ (حين يُفعَّل الحساب): يحقن ميتا خدمة الحساب العامة (رابط ومفتاح publishable كما في صفحات الحساب) + portal-auth.js (الجلسة sabyor_session وتجديدها وقفل التبويبات: مصدر واحد)
    + apps-card.js (بطاقة التطبيق). لا شيء يُحقن في غيرهما."""
    if page.get("id") not in ("apps", "verify"): return html_
    A, _ = rel(lang, page)
    mt = f'<meta name="sabyor-api" content="{esc(API_URL)}"><meta name="sabyor-key" content="{esc(API_KEY)}"><meta name="sabyor-lang" content="{lang}">'
    assert html_.count("</head>") == 1 and html_.count("</body>") == 1, "inject_apps: القالب لا يطابق المتوقَّع"
    html_ = html_.replace("</head>", mt + "\n</head>", 1)
    return html_.replace("</body>", f'<script src="{A}js/portal-auth.js?v={ver_acct}" defer></script>\n<script src="{A}js/apps-card.js?v={ver_acct}" defer></script>\n</body>', 1)
