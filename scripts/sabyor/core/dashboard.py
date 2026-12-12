"""لوحة المدير العام لمنصة Sabyor: `/dashboard/` (صفحة ثابتة + CSS + JS، عربية، بلا مكتبات خارجية).
مستقلة وظيفياً عن لوحة التاجر (admin.html): جلسة مختلفة (`sabyor_admin_session`)، وبوابة دخول تتحقق من أن الحساب مدير منصة
(الدالة saas_stats ترفض غير المديرين في الخادم؛ الواجهة ليست الحماية). تتصل بنفس واجهة REST الموجودة (جداول saas_* + دوالها).
العلم SABYOR_DASHBOARD=1 (افتراضي). متغير SABYOR_ENV_LABEL يضيف شريط «بيئة اختبار» (للمعاينة المحلية فقط)."""
import hashlib, os
from urllib.parse import urlparse

from .config import HERE, NAME, API_URL, API_KEY
from .components import esc

ENABLED = os.environ.get("SABYOR_DASHBOARD", "1") == "1"
ENV_LABEL = os.environ.get("SABYOR_ENV_LABEL", "")
ASSETS = {"assets/css/dashboard.css": "dashboard.css", "assets/js/dashboard.js": "dashboard.js"}

NAV = [("overview", "الرئيسية", "grid"), ("merchants", "التجار", "users"), ("sites", "المواقع", "globe"), ("plans", "الباقات والاشتراكات", "layers"),
       ("wallets", "المحافظ", "wallet"), ("billing", "الفوترة", "receipt"), ("api", "API", "key"), ("notices", "الإشعارات", "bell"),
       ("settings", "إعدادات المنصة", "cog"), ("audit", "سجل التدقيق", "shield")]

_ICONS = {
    "grid": '<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"/>',
    "users": '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.400 1.600 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M17.500 14.200c2.200.2 3.500 1.600 4 4.300"/>',
    "globe": '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.500 2.400 3.800 5.300 3.800 8.500s-1.300 6.100-3.800 8.500c-2.500-2.400-3.800-5.300-3.800-8.500S9.500 5.900 12 3.500z"/>',
    "layers": '<path d="m12 3.500 8.500 4.300-8.500 4.300-8.500-4.300z"/><path d="m3.500 12 8.500 4.300 8.500-4.300M3.500 16.200l8.500 4.300 8.500-4.300"/>',
    "wallet": '<path d="M4 7.500A2.500 2.500 0 0 1 6.500 5H18v3"/><path d="M4 7.500V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.500A2.500 2.500 0 0 1 4 7.500z"/><circle cx="16" cy="13.500" r="1.200"/>',
    "receipt": '<path d="M6 3.500h12v17l-3-1.800-3 1.800-3-1.800-3 1.800z"/><path d="M9 8.500h6M9 12h6"/>',
    "key": '<circle cx="8" cy="14" r="3.800"/><path d="m10.800 11.300 8.700-8.300M16 6.500l2.500 2.500M13.500 9l2 2"/>',
    "bell": '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15z"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/>',
    "cog": '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v2.600M12 18.400V21M3 12h2.600M18.400 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
    "shield": '<path d="M12 3.500 19 6v5.500c0 4.300-2.900 7.600-7 9-4.100-1.400-7-4.700-7-9V6z"/><path d="m9 12 2.200 2.200L15.200 10"/>',
    "out": '<path d="M9 4.500H6.500A2 2 0 0 0 4.500 6.500v11a2 2 0 0 0 2 2H9M15 8l4 4-4 4M19 12H9.500"/>',
    "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
}
def _ic(n, cls="ic"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{_ICONS[n]}</svg>'

MARK = ('<svg class="mk" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 3.5 42 14v20L24 44.5 6 34V14z" fill="none" stroke="currentColor" stroke-width="3.600" stroke-linejoin="round"/>'
        '<path d="M14.500 19.500 24 25l9.500-5.500M24 25v10.500" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/></svg>')

def _csp():
    api = urlparse(API_URL)
    return (f"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src {api.scheme}://{api.netloc}; "
            "base-uri 'none'; form-action 'none'; object-src 'none'")

def asset_files():
    return {out: (HERE / "dashboard" / f).read_bytes() for out, f in ASSETS.items()}

def asset_version():
    h = hashlib.md5()
    for out in sorted(ASSETS): h.update((HERE / "dashboard" / ASSETS[out]).read_bytes())
    return h.hexdigest()[:8]

def render_dashboard(ver):
    nav = "".join(f'<a class="nv" href="#/{k}" data-nav="{k}">{_ic(i)}<span>{esc(t)}</span></a>' for k, t, i in NAV)
    env = f'<div class="envbar" role="note">{esc(ENV_LABEL)}</div>' if ENV_LABEL else ""
    metas = f'<meta name="sabyor-api" content="{esc(API_URL)}"><meta name="sabyor-key" content="{esc(API_KEY)}">'
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>لوحة المدير العام · {NAME}</title>
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="{esc(_csp())}">
<meta name="theme-color" content="#080e10">
<meta name="color-scheme" content="dark">
{metas}
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="../assets/fonts/cairo-arabic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../assets/css/dashboard.css?v={ver}">
</head>
<body class="dash">
{env}
<noscript><p class="ns">تحتاج هذه الصفحة إلى JavaScript لتعمل.</p></noscript>
<section id="v-login" class="lg" hidden>
<div class="lgc"><a class="brand" href="../" dir="ltr">{MARK}<span class="wm"><b>SABYOR</b><i>ADMIN</i></span></a>
<h1>لوحة المدير العام</h1><p class="lead">دخول مديري المنصة فقط. هذه اللوحة منفصلة عن لوحة التاجر.</p>
<div id="lg-slot"></div></div></section>
<div id="v-app" class="app" hidden>
<aside class="sb" id="sb"><a class="brand" href="../" dir="ltr">{MARK}<span class="wm"><b>SABYOR</b><i>ADMIN</i></span></a><nav aria-label="الأقسام">{nav}</nav>
<div class="sbf"><div class="who" id="who"></div><button class="btn g sm" type="button" data-a="logout">{_ic("out")}<span>تسجيل الخروج</span></button></div></aside>
<div class="mn"><header class="tp"><button class="ib mb" type="button" data-a="menu" aria-label="القائمة">{_ic("menu")}</button><h2 id="ttl"></h2><span class="sp"></span></header>
<main id="view" tabindex="-1"></main></div></div>
<div id="mod" class="mod" hidden role="dialog" aria-modal="true"><div class="mbox" id="mbox"></div></div>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
<template id="t-login"><form class="af" novalidate><label class="fld"><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" autocomplete="username" required></label>
<label class="fld"><span>كلمة المرور</span><input name="password" type="password" dir="ltr" autocomplete="current-password" required></label>
<p class="msg" id="lg-msg" role="alert" hidden></p><button class="btn" type="submit">دخول</button></form></template>
<script src="../assets/js/dashboard.js?v={ver}" defer></script>
</body>
</html>
'''

def dashboard_files():
    if not ENABLED: return {}
    ver = asset_version()
    files = {out: data for out, data in asset_files().items()}
    files["dashboard/index.html"] = render_dashboard(ver).encode("utf-8")
    return files
