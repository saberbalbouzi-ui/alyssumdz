"""إعدادات بوابة SABER DIGITAL PRO: المسارات، الثوابت، محمِّل المحتوى (مخزَّن)، وسجلّ الصفحات (pages.json).
`SDP_BASE` يغيّر الروابط المطلقة (canonical/hreflang/OG/JSON-LD) كما كان في build.py القديم."""
import json, os, pathlib

HERE = pathlib.Path(__file__).resolve().parent.parent          # scripts/saber-digital-pro
ROOT = HERE.parents[1]
OUT = ROOT / "lp" / "saber-digital-pro"
BASE = os.environ.get("SDP_BASE", "https://alyssumdz.com/lp/saber-digital-pro").rstrip("/")
LANGS = ["en", "fr", "ar"]
WA, WA_SHOW, EMAIL = "213697236128", "+213 697 23 61 28", "saberdigitpro@gmail.com"
NAME = "SABER DIGITAL PRO"

def _json_if_exists(p):
    return json.load(open(p, encoding="utf-8")) if p.exists() else {}

_CONTENT = {}
def content(lang):
    """نصوص لغة واحدة من content/<lang>.json (تُقرأ مرة واحدة)."""
    if lang not in _CONTENT:
        _CONTENT[lang] = json.load(open(HERE / "content" / f"{lang}.json", encoding="utf-8"))
    return _CONTENT[lang]

def pages():
    """سجلّ الصفحات: قائمة مدخلات {id, path, indexable, sections}. المسار فارغ للرئيسية، وإلا مقطع/مقاطع ASCII (مثل "services")."""
    reg = json.load(open(HERE / "pages.json", encoding="utf-8"))["pages"]
    ids = [p["id"] for p in reg]
    assert len(ids) == len(set(ids)), "pages.json: معرّفات مكررة"
    paths = [p["path"] for p in reg]
    assert len(paths) == len(set(paths)), "pages.json: مسارات مكررة"
    return reg

def page_dir(lang, page=None):
    """مجلد صفحة داخل أصل البوابة (نسبي، بلا شرطة مائلة طرفية): en بلا بادئة، وغيرها تحت <lang>/."""
    parts = ([] if lang == "en" else [lang]) + ([page["path"].strip("/")] if page and page["path"].strip("/") else [])
    return "/".join(parts)

def find_page(pid):
    """مدخل صفحة بمعرّفه: صفحات الحساب أولاً ثم سجلّ pages.json (للروابط النسبية بين الصفحات العامة وصفحات الحساب)."""
    for p in ACCOUNT_PAGES:
        if p["id"] == pid: return p
    for p in pages():
        if p["id"] == pid: return p
    raise KeyError(pid)

def rel_to(lang, pid, from_page=None):
    """رابط نسبي (ينتهي بشرطة مائلة) من صفحة (أو None للرئيسية) إلى صفحة أخرى بمعرّفها وبنفس اللغة."""
    import posixpath
    cur = page_dir(lang, from_page) if from_page else page_dir(lang, None)
    return posixpath.relpath(page_dir(lang, find_page(pid)) or ".", cur or ".") + "/"

def home_prefix(lang, page=None):
    """بادئة روابط المراسي (#services…) في الصفحات غير الرئيسية: رابط الرئيسية النسبي؛ فارغة في الرئيسية نفسها."""
    return rel_to(lang, "home", page) if page and page.get("path", "").strip("/") else ""

def page_url(lang, page=None):
    d = page_dir(lang, page)
    return BASE + "/" + (d + "/" if d else "")


# ───────── حساب التاجر (M2–M4): خلف علم SDP_ACCOUNT — معطَّل افتراضياً ليبقى المخرج الحالي مطابقاً بايتاً ببايت ─────────
ACCOUNT = os.environ.get("SDP_ACCOUNT", "1") == "1"
# خدمة الحساب: مشروع المنصة نفسه (alyssumdz). الرابط والمفتاح العام (publishable) آمنان للنشر العلني، وهما نفسهما في assets/js/config.js.
# لا تضع هنا أبداً مفتاح service_role. للاختبار المحلي: SDP_API_URL=http://127.0.0.1:PORT (محاكاة).
API_URL = os.environ.get("SDP_API_URL", "https://qvdaiundlkfbmjlummni.supabase.co").rstrip("/")
API_KEY = os.environ.get("SDP_API_KEY", "sb_publishable_1ZtNDbkZ0uLFEdJeGkX0mw_zwXVI59h")
# Google: الزر ظاهر افتراضياً في صفحة الدخول (قرار المالك) لكنه يبقى معطَّلاً ومعتَّماً بلا أي طلب شبكة لمزوّد غير مفعَّل: وقت التشغيل يقرأ
# /auth/v1/settings ولا يُفعِّل الزر إلا إذا كان external.google === true. Apple مخفي إلى أن يُضاف صراحةً: SDP_SOCIAL=google,apple (يلزمه حساب مطوّر).
# SDP_SOCIAL= (فارغ) يُخفي كل الأزرار والفاصل «أو».
SOCIAL = [s for s in os.environ.get("SDP_SOCIAL", "google").split(",") if s in ("google", "apple")]
# التسجيل العام: محجوب افتراضياً (قرار المالك) إلى أن تُطبَّق قوالب البريد ويُضبط SMTP وتُفعَّل حماية كلمات المرور المسرَّبة ويُختبر التسجيل الحقيقي.
# SDP_SIGNUP_OPEN=1 يفتحه عند البناء (للاختبار أو بعد استيفاء الشروط). مغلقاً: صفحة التسجيل بلا نموذج ولا استدعاء signUp، وتُحذف روابط «إنشاء حساب».
SIGNUP_OPEN = os.environ.get("SDP_SIGNUP_OPEN", "0") == "1"
# روابط الشروط والخصوصية (قرارا المالك D6/D12 معلّقان): بلا رابط تُعرض نصاً غير قابل للنقر ولا نُنشئ رابطاً ميتاً.
TERMS_URL = os.environ.get("SDP_TERMS_URL", "")
PRIVACY_URL = os.environ.get("SDP_PRIVACY_URL", "")
PANEL_URL = os.environ.get("SDP_PANEL_URL", "/admin.html")   # لوحة تحكم المنصة (نفس الأصل)؛ تظهر لحساب المدير/الموظف فقط
ACCOUNT_PAGES = [{"id": i, "path": "account/" + i} for i in ("login", "register", "reset", "verify", "account", "sites", "workspace")]
_ACC = {}
def account_content(lang):
    """نصوص صفحات الحساب من content/account.json (مفصولة عن content/<lang>.json كي لا تتغير مخرجات الصفحات العامة)."""
    if not _ACC:
        _ACC.update(json.load(open(HERE / "content" / "account.json", encoding="utf-8")))
    return _ACC[lang]
