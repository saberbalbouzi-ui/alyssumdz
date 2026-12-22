"""لوحة المدير العام لمنصة Sabyor: `/dashboard/` (صفحة ثابتة + CSS + JS، ثلاث لغات ع/FR/EN، بلا مكتبات خارجية).
مستقلة وظيفياً عن لوحة التاجر (admin.html): جلسة مختلفة (`sabyor_admin_session`)، وبوابة دخول تتحقق من أن الحساب مدير منصة
(الدالة saas_stats ترفض غير المديرين في الخادم؛ الواجهة ليست الحماية). تتصل بنفس واجهة REST الموجودة (جداول saas_* + دوالها).
العلم SABYOR_DASHBOARD=1 (افتراضي). متغير SABYOR_ENV_LABEL يضيف شريط «بيئة اختبار» (للمعاينة المحلية فقط)."""
import hashlib, os
from urllib.parse import urlparse

from .config import HERE, NAME, API_URL, API_KEY
from .components import esc, icon_links

ENABLED = os.environ.get("SABYOR_DASHBOARD", "1") == "1"
ENV_LABEL = os.environ.get("SABYOR_ENV_LABEL", "")
ASSETS = [("assets/css/dashboard.css", "dashboard.css")] + [(f"assets/js/{n}", n) for n in
          ("dash-i18n.js", "dashboard.js", "dash-views-a.js", "dash-views-b.js", "dash-views-c.js", "dash-boot.js")]
APPS_DATA = "assets/js/dash-apps-data.js"      # مولَّد من الكتالوج الواحد (content/apps-catalog.json + apps.json): السياسة CSP تمنع جلب JSON، فيُضمَّن كسكربت
JS_ORDER = [out for out, _ in ASSETS if out.endswith(".js")]
JS_ORDER.insert(JS_ORDER.index("assets/js/dash-views-c.js"), APPS_DATA)

def _csp():
    api = urlparse(API_URL)
    return (f"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src {api.scheme}://{api.netloc}; "
            "base-uri 'none'; form-action 'none'; object-src 'none'")

def apps_data():
    """بيانات كتالوج SABYOR APPS للقراءة في اللوحة: التطبيقات وحالاتها وصفحاتها + نصوص اللغات الثلاث. لا يُحدَّث إلا بإعادة بناء الموقع."""
    import json
    from .apps import catalog, texts
    cat = catalog()
    d = {"cats": cat["categories"], "apps": [{k: a[k] for k in ("id", "cat", "icon", "status", "featured", "page", "href") if k in a} for a in cat["apps"]],
         "tx": {l: {k: texts(l)[k] for k in ("cats", "status", "items")} for l in ("en", "fr", "ar")}}
    return ("window.SBD_APPS = " + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n").encode("utf-8")

def asset_files():
    files = {out: (HERE / "dashboard" / f).read_bytes() for out, f in ASSETS}
    files[APPS_DATA] = apps_data()
    return files

def asset_version():
    h = hashlib.md5()
    for out, f in ASSETS: h.update((HERE / "dashboard" / f).read_bytes())
    h.update(apps_data())
    return h.hexdigest()[:8]

def render_dashboard(ver):
    env = f'<div class="envbar" role="note">{esc(ENV_LABEL)}</div>' if ENV_LABEL else ""
    metas = f'<meta name="sabyor-api" content="{esc(API_URL)}"><meta name="sabyor-key" content="{esc(API_KEY)}">'
    scripts = "\n".join(f'<script src="../{o}?v={ver}" defer></script>' for o in JS_ORDER)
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
{icon_links('../assets/')}
<link rel="preload" href="../assets/fonts/cairo-arabic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../assets/css/dashboard.css?v={ver}">
</head>
<body class="dash">
{env}
<noscript><p class="ns">تحتاج هذه الصفحة إلى JavaScript لتعمل.</p></noscript>
<div id="root"></div>
<div id="mod" class="mod" hidden role="dialog" aria-modal="true"><div class="mbox" id="mbox"></div></div>
<div id="cfm" class="mod cfm" hidden role="alertdialog" aria-modal="true"><div class="mbox sm" id="cbox"></div></div>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
{scripts}
</body>
</html>
'''

def dashboard_files():
    if not ENABLED: return {}
    ver = asset_version()
    files = {out: data for out, data in asset_files().items()}
    files["dashboard/index.html"] = render_dashboard(ver).encode("utf-8")
    return files
