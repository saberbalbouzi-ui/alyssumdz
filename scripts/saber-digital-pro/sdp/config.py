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

def page_url(lang, page=None):
    d = page_dir(lang, page)
    return BASE + "/" + (d + "/" if d else "")
