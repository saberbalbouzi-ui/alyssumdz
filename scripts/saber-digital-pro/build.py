#!/usr/bin/env python3
"""SABER DIGITAL PRO — صفحة هبوط ثلاثية اللغة (EN/FR/AR) ضمن موقع أليسوم: lp/saber-digital-pro/{index,fr/index,ar/index}.html
التشغيل: python3 scripts/saber-digital-pro/build.py   (اختياري: SDP_BASE=https://نطاق/مسار لتغيير الروابط المطلقة: canonical/hreflang/OG/JSON-LD)
المصدر: content/{en,fr,ar}.json (نصوص) + css/site.css + js/site.js؛ المخرجات ملفات ثابتة تُلتزم كما هي (لا أداة بناء في المتصفح)."""
import json, os, re, html, pathlib, hashlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "lp" / "saber-digital-pro"
BASE = os.environ.get("SDP_BASE", "https://alyssumdz.com/lp/saber-digital-pro").rstrip("/")
LANGS = ["en", "fr", "ar"]
URLS = {"en": BASE + "/", "fr": BASE + "/fr/", "ar": BASE + "/ar/"}
WA, WA_SHOW, EMAIL = "213697236128", "+213 697 23 61 28", "saberdigitpro@gmail.com"
NAME = "SABER DIGITAL PRO"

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
LOGO = '<svg class="mk" viewBox="0 0 34 34" aria-hidden="true" focusable="false"><rect x="1" y="1" width="32" height="32" rx="10" fill="none" stroke="rgba(255,255,255,.22)"/><path d="M23.200 11.200c-1.900-2.100-7.700-2.200-9.400.9-1.500 2.800 1 4.300 4 5 3.200.8 5.800 2.200 4.400 5.200-1.800 3.300-7.800 3-10 .6" fill="none" stroke="#c9ff2f" stroke-width="2.600" stroke-linecap="round"/><circle cx="26" cy="8" r="2" fill="#c9ff2f"/></svg>'

def rel(lang):
    """مسارات نسبية من صفحة اللغة: (جذر الأصول، رابط كل لغة، رابط الصفحة الرئيسية)"""
    if lang == "en": return "assets/", {"en": "./", "fr": "fr/", "ar": "ar/"}
    if lang == "fr": return "../assets/", {"en": "../", "fr": "./", "ar": "../ar/"}
    return "../assets/", {"en": "../", "fr": "../fr/", "ar": "./"}

def jld(c, lang):
    url = URLS[lang]
    svcs = c["services"]["list"]
    org = {"@type": ["Organization", "ProfessionalService"], "@id": BASE + "/#org", "name": NAME, "url": BASE + "/", "email": EMAIL, "telephone": "+" + WA,
           "description": c["ld"]["orgDescription"], "areaServed": c["ld"]["areaServed"], "knowsLanguage": ["en", "fr", "ar"],
           "contactPoint": [{"@type": "ContactPoint", "contactType": "sales", "email": EMAIL, "telephone": "+" + WA, "availableLanguage": ["English", "French", "Arabic"]}],
           "makesOffer": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": s["name"], "description": s["short"], "provider": {"@id": BASE + "/#org"}, "serviceType": c["ld"]["serviceType"]}} for s in svcs]}
    page = {"@type": "WebPage", "@id": url + "#page", "url": url, "name": c["meta"]["title"], "description": c["meta"]["description"], "inLanguage": lang, "isPartOf": {"@id": BASE + "/#site"}, "about": {"@id": BASE + "/#org"}}
    site = {"@type": "WebSite", "@id": BASE + "/#site", "url": BASE + "/", "name": NAME, "inLanguage": ["en", "fr", "ar"], "publisher": {"@id": BASE + "/#org"}}
    faq = {"@type": "FAQPage", "@id": url + "#faq", "inLanguage": lang, "mainEntity": [{"@type": "Question", "name": q["q"], "acceptedAnswer": {"@type": "Answer", "text": q["a"]}} for q in c["faq"]["items"]]}
    return json.dumps({"@context": "https://schema.org", "@graph": [org, site, page, faq]}, ensure_ascii=False, separators=(",", ":"))

def head(c, lang, ver):
    A, L = rel(lang)
    t, d = c["meta"]["title"], c["meta"]["description"]
    og = f"{BASE}/assets/og-{lang}.jpg"
    pre = ['cairo-latin-wght-normal.woff2'] if lang != "ar" else ['cairo-arabic-wght-normal.woff2', 'cairo-latin-wght-normal.woff2']
    alts = "".join(f'<link rel="alternate" hreflang="{l}" href="{URLS[l]}">' for l in LANGS) + f'<link rel="alternate" hreflang="x-default" href="{URLS["en"]}">'
    return f'''<!doctype html>
<html lang="{lang}" dir="{c["dir"]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{esc(t)}</title>
<meta name="description" content="{esc(d)}">
<link rel="canonical" href="{URLS[lang]}">
{alts}
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#090b0a">
<meta name="color-scheme" content="dark">
<meta property="og:type" content="website"><meta property="og:site_name" content="{NAME}"><meta property="og:locale" content="{c["locale"]}">
{"".join(f'<meta property="og:locale:alternate" content="{json.load(open(HERE/"content"/f"{l}.json",encoding="utf-8"))["locale"]}">' for l in LANGS if l != lang)}
<meta property="og:title" content="{esc(c["meta"]["ogTitle"])}"><meta property="og:description" content="{esc(c["meta"]["ogDescription"])}">
<meta property="og:url" content="{URLS[lang]}"><meta property="og:image" content="{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{esc(plain(c["hero"]["title"]))}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(c["meta"]["ogTitle"])}"><meta name="twitter:description" content="{esc(c["meta"]["ogDescription"])}"><meta name="twitter:image" content="{og}">
<link rel="icon" href="{A}favicon.svg" type="image/svg+xml">
{"".join(f'<link rel="preload" href="{A}fonts/{f}" as="font" type="font/woff2" crossorigin>' for f in pre)}
<link rel="stylesheet" href="{A}css/site.css?v={ver}">
<script>document.documentElement.classList.add("js")</script>
<script type="application/ld+json">{jld(c, lang)}</script>
</head>'''

def header(c, lang):
    A, L = rel(lang)
    nav = "".join(f'<a href="#{i["id"]}" data-spy="{i["id"]}">{esc(i["label"])}</a>' for i in c["nav"]["items"])
    sw = "".join(f'<a href="{L[l]}" data-lang-link hreflang="{l}" lang="{l}" title="{esc(json.load(open(HERE/"content"/f"{l}.json",encoding="utf-8"))["name"])}"' + (' aria-current="true"' if l == lang else "") + f'>{l.upper()}</a>' for l in LANGS)
    return f'''<body>
{SPRITE}
<a class="skip" href="#main">{esc(c["ui"]["skip"])}</a>
<header class="hdr" id="hdr"><div class="wrap in">
<a class="logo" href="{L[lang]}" aria-label="{esc(c["ui"]["home"])}">{LOGO}<span><b>SABER</b> <i>DIGITAL PRO</i></span></a>
<nav class="nav" aria-label="{esc(c["ui"]["mainNav"])}">{nav}</nav>
<div class="actions"><div class="lang" role="group" aria-label="{esc(c["ui"]["langLabel"])}">{sw}</div><a class="btn primary sm" href="#contact">{esc(c["nav"]["cta"])}{ic("arrow","arr")}</a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="panel" aria-label="{esc(c["ui"]["menuOpen"])}" data-open="{esc(c["ui"]["menuOpen"])}" data-close="{esc(c["ui"]["menuClose"])}">{ic("menu","b")}{ic("x","x")}</button></div>
</div></header>
<div class="panel" id="panel" aria-hidden="true"><nav aria-label="{esc(c["ui"]["mainNav"])}">{"".join(f'<a href="#{i["id"]}">{esc(i["label"])}{ic("arrow","arr")}</a>' for i in c["nav"]["items"])}</nav><a class="btn primary" href="#contact">{esc(c["nav"]["cta"])}{ic("arrow","arr")}</a></div>
<main id="main">'''

def sh(n, hid, eyebrow, title, lead=""):
    """رأس قسم: رقم + عنوان صغير، ثم العنوان الكبير والمقدمة (قصيرة)."""
    return (f'<div class="sh"><p class="eyebrow rv"><span class="sn">{n:02d}</span>{esc(eyebrow)}</p><div class="st">'
            f'<h2 class="h2 rv" id="{hid}" style="--d:.06s">{em(title)}</h2>' + (f'<p class="lead rv" style="--d:.12s">{esc(lead)}</p>' if lead else "") + '</div></div>')

# ───────── رسوم توضيحية متجهية (مكتوبة هنا، بلا صور خارجية: حادة على كل الشاشات وبحجم بضع مئات البايتات) ─────────
def svg(inner, vb="0 0 320 200", cls="ill"):
    return f'<svg class="{cls}" viewBox="{vb}" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">{inner}</svg>'

ILL = {
 "blog": '<rect class="f s" x="46" y="26" width="132" height="150" rx="10"/><rect class="w" x="62" y="44" width="72" height="9" rx="4"/><rect class="d" x="62" y="66" width="100" height="6" rx="3"/><rect class="d" x="62" y="80" width="88" height="6" rx="3"/><rect class="d" x="62" y="94" width="100" height="6" rx="3"/><rect class="l" x="62" y="116" width="40" height="14" rx="7"/><rect class="d" x="108" y="116" width="40" height="14" rx="7"/><rect class="d" x="62" y="142" width="64" height="6" rx="3"/><circle class="f" cx="234" cy="86" r="38"/><circle class="ls" cx="234" cy="86" r="34"/><path class="ls" d="M259 112l28 28"/><rect class="d" x="214" y="92" width="9" height="16" rx="2"/><rect class="d" x="228" y="82" width="9" height="26" rx="2"/><rect class="l" x="242" y="70" width="9" height="38" rx="2"/>',
 "refresh": '<rect class="f s" x="46" y="26" width="128" height="150" rx="10"/><rect class="w" x="62" y="44" width="64" height="9" rx="4"/><rect class="d" x="62" y="66" width="96" height="6" rx="3"/><rect class="d" x="62" y="80" width="80" height="6" rx="3"/><rect class="d" x="62" y="94" width="96" height="6" rx="3"/><rect class="d" x="62" y="108" width="60" height="6" rx="3"/><circle class="f" cx="236" cy="100" r="46"/><path class="ls" d="M270 80a36 36 0 1 0 4 26"/><path class="ls" d="M272 64v18h-18"/><path class="ls" d="M219 102l12 12 22-26"/>',
 "landing": '<rect class="f s" x="30" y="26" width="260" height="148" rx="12"/><circle class="d" cx="46" cy="42" r="3.5"/><circle class="d" cx="58" cy="42" r="3.5"/><circle class="d" cx="70" cy="42" r="3.5"/><rect class="f" x="46" y="56" width="228" height="58" rx="8"/><rect class="w" x="62" y="70" width="112" height="10" rx="5"/><rect class="d" x="62" y="88" width="150" height="6" rx="3"/><rect class="l" x="62" y="100" width="64" height="18" rx="9"/><path class="l" d="M142 108l10 24 5-9 9-4z"/><rect class="d" x="46" y="130" width="70" height="32" rx="6"/><rect class="d" x="126" y="130" width="70" height="32" rx="6"/><rect class="d" x="206" y="130" width="68" height="32" rx="6"/>',
 "product": '<rect class="f s" x="40" y="26" width="112" height="72" rx="10"/><rect class="d" x="52" y="36" width="88" height="36" rx="6"/><rect class="w" x="52" y="80" width="50" height="6" rx="3"/><rect class="l" x="112" y="78" width="28" height="10" rx="5"/><rect class="f s" x="168" y="26" width="112" height="72" rx="10"/><rect class="d" x="180" y="36" width="88" height="36" rx="6"/><rect class="w" x="180" y="80" width="50" height="6" rx="3"/><rect class="l" x="240" y="78" width="28" height="10" rx="5"/><rect class="f s" x="40" y="108" width="112" height="72" rx="10"/><rect class="d" x="52" y="118" width="88" height="36" rx="6"/><rect class="w" x="52" y="162" width="50" height="6" rx="3"/><rect class="l" x="112" y="160" width="28" height="10" rx="5"/><rect class="f s" x="168" y="108" width="112" height="72" rx="10"/><rect class="d" x="180" y="118" width="88" height="36" rx="6"/><rect class="w" x="180" y="162" width="50" height="6" rx="3"/><rect class="l" x="240" y="160" width="28" height="10" rx="5"/>',
 "guides": '<rect class="f s" x="34" y="30" width="124" height="140" rx="10"/><rect class="l" x="48" y="44" width="56" height="10" rx="5"/><path class="ls" d="M50 76l6 6 11-13"/><rect class="d" x="76" y="74" width="66" height="6" rx="3"/><path class="ls" d="M50 102l6 6 11-13"/><rect class="d" x="76" y="100" width="56" height="6" rx="3"/><path class="ls" d="M50 128l6 6 11-13"/><rect class="d" x="76" y="126" width="62" height="6" rx="3"/><rect class="f s" x="166" y="30" width="120" height="140" rx="10"/><rect class="w" x="180" y="44" width="56" height="10" rx="5"/><rect class="d" x="180" y="74" width="92" height="6" rx="3"/><rect class="d" x="180" y="92" width="76" height="6" rx="3"/><rect class="d" x="180" y="110" width="92" height="6" rx="3"/><rect class="d" x="180" y="128" width="64" height="6" rx="3"/>',
 "website": '<rect class="f s" x="30" y="34" width="196" height="122" rx="10"/><path class="f s" d="M18 160h220l-14 14H32z"/><rect class="d" x="44" y="46" width="168" height="8" rx="4"/><rect class="f" x="44" y="62" width="168" height="46" rx="6"/><rect class="w" x="56" y="74" width="80" height="9" rx="4"/><rect class="l" x="56" y="90" width="44" height="12" rx="6"/><rect class="d" x="44" y="116" width="52" height="26" rx="5"/><rect class="d" x="102" y="116" width="52" height="26" rx="5"/><rect class="d" x="160" y="116" width="52" height="26" rx="5"/><rect class="f s" x="236" y="62" width="58" height="112" rx="12"/><rect class="d" x="246" y="76" width="38" height="6" rx="3"/><rect class="f" x="246" y="90" width="38" height="30" rx="5"/><rect class="l" x="246" y="130" width="38" height="12" rx="6"/><rect class="d" x="246" y="150" width="38" height="6" rx="3"/>',
 "ecommerce": '<path class="f s" d="M40 34h142l-46 54v46l-50 24V88z"/><path class="l" d="M64 52h94l-12 14H76z"/><path class="d" d="M82 78h58l-8 10H90z"/><path class="ls" d="M206 64h22l12 52h46l10-38H234"/><circle class="l" cx="252" cy="136" r="7"/><circle class="l" cx="288" cy="136" r="7"/><path class="ls" d="M226 150h74"/>',
 "audit": '<path class="s" d="M52 144a74 74 0 0 1 148 0"/><path class="ls" d="M52 144A74 74 0 0 1 187 102"/><path class="ls" d="M126 144l40-38"/><circle class="l" cx="126" cy="144" r="7"/><rect class="d" x="54" y="160" width="144" height="6" rx="3"/><rect class="f s" x="214" y="34" width="76" height="132" rx="10"/><path class="ls" d="M226 62l6 6 11-13"/><rect class="d" x="248" y="60" width="32" height="6" rx="3"/><path class="ls" d="M226 94l6 6 11-13"/><rect class="d" x="248" y="92" width="32" height="6" rx="3"/><circle class="s" cx="232" cy="130" r="7"/><rect class="l" x="248" y="127" width="32" height="6" rx="3"/>',
 "ai": '<rect class="f s" x="34" y="32" width="150" height="48" rx="16"/><rect class="w" x="50" y="48" width="86" height="7" rx="3"/><rect class="d" x="50" y="62" width="64" height="6" rx="3"/><rect class="l" x="120" y="96" width="158" height="48" rx="16"/><rect x="136" y="112" width="92" height="7" rx="3" fill="#0a0c07"/><rect x="136" y="126" width="68" height="6" rx="3" fill="#0a0c07" opacity=".55"/><rect class="f s" x="34" y="156" width="110" height="28" rx="12"/><circle class="l" cx="52" cy="170" r="4"/><circle class="d" cx="66" cy="170" r="4"/><circle class="d" cx="80" cy="170" r="4"/><circle class="f s" cx="252" cy="52" r="22"/><circle class="l" cx="244" cy="50" r="3"/><circle class="l" cx="260" cy="50" r="3"/><path class="ls" d="M243 62q9 6 18 0"/>',
}

HERO_SVG = '''<svg class="hv-svg" viewBox="0 0 600 470" focusable="false" aria-hidden="true"><defs><radialGradient id="hg" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#c9ff2f" stop-opacity=".22"/><stop offset="1" stop-color="#c9ff2f" stop-opacity="0"/></radialGradient><linearGradient id="hb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9ff2f" stop-opacity=".30"/><stop offset="1" stop-color="#c9ff2f" stop-opacity=".04"/></linearGradient></defs>
<ellipse cx="300" cy="240" rx="290" ry="220" fill="url(#hg)"/>
<g class="lap"><rect class="f s" x="44" y="42" width="410" height="270" rx="20"/><circle class="d" cx="68" cy="66" r="5"/><circle class="d" cx="86" cy="66" r="5"/><circle class="d" cx="104" cy="66" r="5"/><rect class="d" x="130" y="59" width="150" height="14" rx="7"/><rect class="d" x="320" y="62" width="30" height="8" rx="4"/><rect class="d" x="360" y="62" width="30" height="8" rx="4"/><rect class="d" x="400" y="62" width="30" height="8" rx="4"/>
<rect x="66" y="92" width="366" height="126" rx="14" fill="url(#hb)" stroke="rgba(201,255,47,.25)"/><rect class="w" x="90" y="116" width="190" height="16" rx="8"/><rect class="w" x="90" y="142" width="140" height="16" rx="8"/><rect class="d" x="90" y="170" width="170" height="8" rx="4"/><rect class="l" x="90" y="188" width="92" height="22" rx="11"/>
<rect class="d" x="318" y="116" width="96" height="84" rx="10"/><path class="ls" d="M330 184l22-28 18 18 16-34 20 26"/>
<rect class="f s" x="66" y="232" width="112" height="62" rx="10"/><rect class="f s" x="190" y="232" width="112" height="62" rx="10"/><rect class="f s" x="314" y="232" width="118" height="62" rx="10"/><rect class="d" x="78" y="244" width="60" height="7" rx="3"/><rect class="d" x="202" y="244" width="60" height="7" rx="3"/><rect class="d" x="326" y="244" width="60" height="7" rx="3"/><rect class="l" x="78" y="268" width="34" height="10" rx="5"/><rect class="l" x="202" y="268" width="34" height="10" rx="5"/><rect class="l" x="326" y="268" width="34" height="10" rx="5"/></g>
<path class="f s" d="M24 322h450l-26 28H50z"/>
<g class="dash"><rect class="f s dc" x="22" y="316" width="232" height="132" rx="18"/><rect class="w" x="42" y="336" width="86" height="10" rx="5"/><rect class="d" x="42" y="354" width="56" height="7" rx="3"/><rect class="d" x="44" y="404" width="22" height="30" rx="4"/><rect class="d" x="76" y="392" width="22" height="42" rx="4"/><rect class="d" x="108" y="380" width="22" height="54" rx="4"/><rect class="d" x="140" y="388" width="22" height="46" rx="4"/><rect class="l" x="172" y="366" width="22" height="68" rx="4"/><path class="ls" d="M44 392l32-14 32-14 32 10 32-24 30-18"/><circle class="l" cx="206" cy="332" r="6"/></g>
<g class="ph"><rect class="f s pc" x="388" y="150" width="170" height="300" rx="30"/><rect class="d" x="440" y="162" width="66" height="8" rx="4"/><rect class="f" x="406" y="184" width="134" height="86" rx="12"/><path class="ls" d="M418 252l28-30 22 20 22-34 36 30"/><rect class="w" x="406" y="284" width="104" height="10" rx="5"/><rect class="d" x="406" y="302" width="80" height="7" rx="3"/><rect class="f s" x="406" y="322" width="62" height="58" rx="9"/><rect class="f s" x="478" y="322" width="62" height="58" rx="9"/><rect class="d" x="414" y="330" width="46" height="26" rx="5"/><rect class="d" x="486" y="330" width="46" height="26" rx="5"/><rect class="l" x="414" y="364" width="28" height="9" rx="4"/><rect class="l" x="486" y="364" width="28" height="9" rx="4"/><rect class="l" x="406" y="396" width="134" height="30" rx="15"/></g>
<g class="orb"><circle class="f s" cx="520" cy="86" r="34"/><circle class="ls" cx="516" cy="82" r="13"/><path class="ls" d="M526 92l12 12"/></g>
<g class="orb"><rect class="f s" x="40" y="12" width="94" height="40" rx="20"/><circle class="l" cx="62" cy="32" r="6"/><rect class="d" x="76" y="28" width="44" height="8" rx="4"/></g></svg>'''

# صور مصغّرة لعيّنات الحلول (لقطات واجهات): مشاهد صغيرة بلا نصوص
SCENE = {
 "realestate": '<rect class="d" x="0" y="0" width="300" height="120" opacity=".0"/><path class="f" d="M0 96h300v24H0z"/><path class="ls" d="M0 100q25-8 50 0t50 0 50 0 50 0 50 0 50 0" opacity=".5"/><rect class="f s" x="40" y="40" width="46" height="60" rx="3"/><rect class="f s" x="92" y="22" width="54" height="78" rx="3"/><rect class="f s" x="152" y="48" width="40" height="52" rx="3"/><rect class="f s" x="198" y="34" width="60" height="66" rx="3"/><g class="l"><rect x="52" y="52" width="8" height="8" rx="1.5"/><rect x="66" y="52" width="8" height="8" rx="1.5"/><rect x="104" y="36" width="8" height="8" rx="1.5"/><rect x="122" y="52" width="8" height="8" rx="1.5"/><rect x="210" y="48" width="8" height="8" rx="1.5"/><rect x="228" y="64" width="8" height="8" rx="1.5"/></g><g class="d"><rect x="52" y="70" width="8" height="8" rx="1.5"/><rect x="104" y="56" width="8" height="8" rx="1.5"/><rect x="122" y="72" width="8" height="8" rx="1.5"/><rect x="164" y="62" width="8" height="8" rx="1.5"/><rect x="210" y="68" width="8" height="8" rx="1.5"/></g>',
 "clinic": '<circle class="f" cx="236" cy="52" r="54"/><circle class="f" cx="70" cy="86" r="34"/><rect class="l" x="224" y="28" width="24" height="48" rx="6"/><rect class="l" x="212" y="40" width="48" height="24" rx="6"/><path class="ls" d="M20 92h48l10-24 16 44 14-30h40" opacity=".9"/><rect class="d" x="150" y="96" width="100" height="6" rx="3"/>',
 "ecom": '<rect class="f s" x="22" y="26" width="76" height="70" rx="8"/><rect class="d" x="30" y="34" width="60" height="38" rx="5"/><rect class="l" x="30" y="80" width="26" height="8" rx="4"/><rect class="f s" x="112" y="26" width="76" height="70" rx="8"/><rect class="d" x="120" y="34" width="60" height="38" rx="5"/><rect class="l" x="120" y="80" width="26" height="8" rx="4"/><rect class="f s" x="202" y="26" width="76" height="70" rx="8"/><rect class="d" x="210" y="34" width="60" height="38" rx="5"/><rect class="l" x="210" y="80" width="26" height="8" rx="4"/>',
 "dash": '<rect class="d" x="26" y="64" width="22" height="36" rx="4"/><rect class="d" x="58" y="50" width="22" height="50" rx="4"/><rect class="d" x="90" y="38" width="22" height="62" rx="4"/><rect class="d" x="122" y="48" width="22" height="52" rx="4"/><rect class="l" x="154" y="24" width="22" height="76" rx="4"/><path class="ls" d="M26 62l32-14 32-14 32 10 32-24" opacity=".9"/><circle class="s" cx="238" cy="62" r="30"/><path class="ls" d="M238 32a30 30 0 0 1 28 40"/>',
}

def hero(c):
    h = c["hero"]; v = h["visual"]
    tags = "".join(f"<li>{esc(t)}</li>" for t in h["tags"])
    chips = "".join(f"<li>{esc(t)}</li>" for t in v["chips"])
    return f'''<section class="hero" id="top" aria-labelledby="h-hero"><div class="wrap"><div class="grid">
<div class="hl"><p class="eyebrow rv">{esc(h["eyebrow"])}</p><h1 class="h1 rv" id="h-hero" style="--d:.06s">{em(h["title"])}</h1><p class="lead rv" style="--d:.12s">{esc(h["lead"])}</p>
<div class="cta-row rv" style="--d:.18s"><a class="btn primary" href="#contact">{esc(h["ctaPrimary"])}{ic("arrow","arr")}</a><a class="btn ghost" href="#work">{esc(h["ctaSecondary"])}</a></div>
<ul class="tags rv" style="--d:.24s">{tags}</ul></div>
<div class="hr rv" style="--d:.16s"><div class="hv2" role="img" aria-label="{esc(v["label"])}">{HERO_SVG}</div><ul class="vchips" aria-hidden="true">{chips}</ul></div>
</div></div></section>'''

def services(c):
    s = c["services"]; lst = s["list"]; L = s["labels"]
    groups = ""
    for gi, g in enumerate(s["groups"], 1):
        cards = ""
        for k, x in enumerate([y for y in lst if y["group"] == g["id"]], 1):
            checks = "".join(f'<li>{ic("check")}<span>{esc(t)}</span></li>' for t in x["items"])
            badge = f'<span class="bdg">{esc(L["badge"])}</span>' if x["priority"] else ""
            cards += f'''<li class="rv" style="--d:{.05*k}s"><article class="card{" pr" if x["priority"] else ""}" id="svc-{x["id"]}" aria-labelledby="h-{x["id"]}"><div class="ill-w">{svg(ILL[x["id"]])}{badge}</div>
<div class="cb"><h4 id="h-{x["id"]}">{esc(x["name"])}</h4><p class="sd">{esc(x["short"])}</p>
<details class="dt"><summary><span>{esc(L["details"])}</span><span class="pl" aria-hidden="true">{ic("plus")}</span></summary><div class="dd"><p class="lb">{esc(L["problem"])}</p><p>{esc(x["problem"])}</p><p class="lb">{esc(L["deliverables"])}</p><ul class="checks">{checks}</ul><p class="lb">{esc(L["bestFor"])}</p><p>{esc(x["bestFor"])}</p><p class="lb">{esc(L["provide"])}</p><p>{esc(x["provide"])}</p></div></details>
<a class="btn primary sm" href="#contact" data-service="{esc(x["name"])}" aria-label="{esc(L["start"])}: {esc(x["name"])}">{esc(L["start"])}{ic("arrow","arr")}</a></div></article></li>'''
        groups += f'<div class="grp" id="grp-{g["id"]}"><div class="gh rv"><span class="n" aria-hidden="true">{esc(g["n"])}</span><h3>{esc(g["t"])}</h3><p>{esc(g["d"])}</p></div><ul class="cards">{cards}</ul></div>'
    return f'''<section class="sec" id="services" aria-labelledby="h-services"><div class="wrap">{sh(1, "h-services", s["eyebrow"], s["title"], s["lead"])}{groups}</div></section>'''

def work(c):
    w = c["work"]
    items = ""
    for k, x in enumerate(w["cases"]):
        m = x["mock"]
        pts = "".join(f'<li>{ic("check")}<span>{esc(t)}</span></li>' for t in x["points"])
        tg = "".join(f"<span>{esc(t)}</span>" for t in m["tags"])
        items += f'''<li class="rv"><article class="show" aria-labelledby="h-show-{x["id"]}"><div class="mk-w"><span class="demo-chip">{esc(c["ui"]["demoLabel"])}</span>
<div class="mk mk-{x["id"]}" role="group" aria-label="{esc(x["title"])}"><div class="mk-bar" aria-hidden="true"><i></i><i></i><i></i><b>{esc(m["brand"])}</b></div><div class="mk-art" aria-hidden="true">{svg(SCENE[x["id"]], "0 0 300 120", "scn")}</div>
<div class="mk-body"><div class="mk-h">{esc(m["head"])}</div><div class="mk-s">{esc(m["sub"])}</div><span class="mk-b">{esc(m["cta"])}</span><div class="mk-t">{tg}</div></div></div></div>
<div class="sx"><span class="tg">{esc(x["tag"])}</span><h3 id="h-show-{x["id"]}">{esc(x["title"])}</h3><p>{esc(x["context"])}</p><ul class="pts">{pts}</ul></div></article></li>'''
    return f'''<section class="sec band" id="work" aria-labelledby="h-work"><div class="wrap">{sh(2, "h-work", w["eyebrow"], w["title"], w["lead"])}<ul class="shows">{items}</ul></div></section>'''

def approach(c):
    a = c["approach"]; Lb = a["labels"]
    steps = "".join(f'<li class="step rv" style="--d:{.07*k}s"><span class="dot" aria-hidden="true">{esc(x["n"])}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p><div class="appr"><b>{esc(Lb["approve"])}</b><span>{esc(x["approve"])}</span></div></li>' for k, x in enumerate(a["steps"]))
    return f'''<section class="sec" id="approach" aria-labelledby="h-approach"><div class="wrap">{sh(3, "h-approach", a["eyebrow"], a["title"], a["lead"])}<ol class="steps">{steps}</ol></div></section>'''

WHY_ICONS = ["compass", "layers", "globe", "shield", "funnel", "team"]
def why(c):
    w = c["why"]; sp = w["specimen"]; se = w["sectors"]
    items = "".join(f'<li class="rv" style="--d:{.05*k}s"><span class="ic">{ic(WHY_ICONS[k])}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></li>' for k, x in enumerate(w["items"]))
    spec = "".join(f'<li><span class="lg" aria-hidden="true">{esc(x["lang"].upper())}</span><span lang="{x["lang"]}" dir="{x["dir"]}">{esc(x["text"])}</span></li>' for x in sp["items"])
    sec = "".join(f"<li>{esc(t)}</li>" for t in se["items"])
    return f'''<section class="sec band" id="why" aria-labelledby="h-why"><div class="wrap">{sh(4, "h-why", w["eyebrow"], w["title"], w["lead"])}<ul class="why-grid">{items}</ul>
<div class="why-foot"><div class="spc rv"><p class="lb" id="sp-l">{esc(sp["label"])}</p><ul aria-labelledby="sp-l">{spec}</ul></div><div class="sec-l rv" style="--d:.08s"><p class="lb" id="se-l">{esc(se["label"])}</p><ul aria-labelledby="se-l">{sec}</ul></div></div></div></section>'''

def faq(c):
    f = c["faq"]
    items = "".join(f'<details class="q"><summary><span>{esc(x["q"])}</span><span class="pl" aria-hidden="true">{ic("plus")}</span></summary><div class="a"><p>{esc(x["a"])}</p></div></details>' for x in f["items"])
    return f'''<section class="sec" id="faq" aria-labelledby="h-faq"><div class="wrap"><div class="faq-wrap"><div class="head rv"><p class="eyebrow"><span class="sn">05</span>{esc(f["eyebrow"])}</p><h2 class="h2" id="h-faq">{em(f["title"])}</h2></div><div class="rv" style="--d:.1s">{items}</div></div></div></section>'''

def contact(c):
    t, f = c["cta"], c["form"]; F = f["fields"]
    opts = '<option value="" selected disabled>' + esc(F["service"]["placeholder"]) + '</option>' + "".join(f'<option value="{esc(s["name"])}">{esc(s["name"])}</option>' for s in c["services"]["list"]) + f'<option value="{esc(f["other"])}">{esc(f["other"])}</option>'
    def fld(k, typ, ac, req=True, extra="", tag="input"):
        e = f["errors"]["email" if k == "email" else ("website" if k == "website" else "required")]
        mark = f'<small>{esc(c["ui"]["required"])}</small>' if req else ""
        ctl = (f'<textarea id="f-{k}" name="{k}" rows="4" placeholder="{esc(F[k]["placeholder"])}" aria-describedby="err-{k}"' + (" required" if req else "") + '></textarea>') if tag == "textarea" else \
              (f'<input id="f-{k}" name="{k}" type="{typ}" autocomplete="{ac}" placeholder="{esc(F[k]["placeholder"])}"' + (" required" if req else "") + f' aria-describedby="err-{k}" {extra}>')
        return f'<div class="fld"><label for="f-{k}"><span>{esc(F[k]["label"])}</span>{mark}</label>{ctl}<span class="err" id="err-{k}" data-for="{k}">{esc(e)}</span></div>'
    cfg = {"intro": f["msgIntro"], "labels": f["msgLabels"], "errors": f["errors"], "copied": f["ready"]["copied"], "subject": f["emailSubject"], "wa": WA, "email": EMAIL, "brand": NAME}
    nxt = "".join(f"<li>{esc(x)}</li>" for x in t["next"]["steps"])
    return f'''<section class="cta" id="contact" aria-labelledby="h-cta"><div class="wrap"><div class="shell">
<div class="col"><p class="eyebrow rv">{esc(t["eyebrow"])}</p><h2 class="h2 rv" id="h-cta" style="--d:.06s">{em(t["title"])}</h2><p class="lead rv" style="--d:.12s">{esc(t["text"])}</p>
<div class="chan rv" style="--d:.18s"><a href="https://wa.me/{WA}" target="_blank" rel="noopener noreferrer">{ic("wa")}<span><b>{esc(t["whatsapp"])}</b><span>{WA_SHOW}</span></span></a><a href="mailto:{EMAIL}">{ic("mail")}<span><b>{esc(t["email"])}</b><span>{EMAIL}</span></span></a></div>
<div class="next rv" style="--d:.24s"><p class="lb">{esc(t["next"]["title"])}</p><ol>{nxt}</ol></div></div>
<div class="col rv" style="--d:.14s"><form class="f" id="contact-form" novalidate action="mailto:{EMAIL}" method="post" enctype="text/plain" aria-labelledby="h-form"><p class="stage">{esc(f["stage1"])}</p><h3 id="h-form">{esc(f["title"])}</h3><p class="intro-t">{esc(f["intro"])}</p>
<div class="summary" id="form-summary" role="alert" tabindex="-1">{esc(f["errors"]["summary"])}</div>
<div class="row2">{fld("name","text","name")}{fld("email","email","email",extra='inputmode="email"')}</div>
<div class="fld"><label for="f-service"><span>{esc(F["service"]["label"])}</span><small>{esc(c["ui"]["required"])}</small></label><select id="f-service" name="service" required aria-describedby="err-service">{opts}</select><span class="err" id="err-service" data-for="service">{esc(f["errors"]["select"])}</span></div>
{fld("message","text","off",tag="textarea")}
<details class="more" id="more"><summary><span>{esc(f["more"])}</span><span class="pl" aria-hidden="true">{ic("plus")}</span></summary><div class="row2">{fld("company","text","organization",req=False)}{fld("website","text","url",req=False,extra='inputmode="url"')}</div></details>
<button class="btn primary" type="submit" aria-describedby="form-help">{esc(f["submit"])}{ic("arrow","arr")}</button><p class="help" id="form-help">{esc(f["helper"])}</p><p class="priv">{esc(f["privacy"])}</p></form>
<div class="ok" id="form-ok" tabindex="-1" role="region" aria-labelledby="ok-h"><p class="stage">{esc(f["ready"]["stage"])}</p><h3 id="ok-h">{esc(f["ready"]["title"])}</h3><p>{esc(f["ready"]["text"])}</p><pre id="ok-msg"></pre>
<div class="acts"><a class="btn primary sm" id="ok-wa" target="_blank" rel="noopener noreferrer" href="https://wa.me/{WA}">{ic("wa")}{esc(f["ready"]["whatsapp"])}</a><a class="btn sm" id="ok-mail" href="mailto:{EMAIL}">{ic("mail")}{esc(f["ready"]["email"])}</a><button class="btn ghost sm" type="button" id="ok-copy">{esc(f["ready"]["copy"])}</button><button class="btn ghost sm" type="button" id="ok-edit">{esc(f["ready"]["edit"])}</button></div><p class="live" id="ok-live" role="status"></p></div>
<script type="application/json" id="form-cfg">{json.dumps(cfg, ensure_ascii=False).replace("</", "<\\/")}</script></div>
</div></div></section>'''

def footer(c, lang):
    A, L = rel(lang); f = c["footer"]
    soc = json.load(open(HERE / "social.json", encoding="utf-8")) if (HERE / "social.json").exists() else {}
    social_html = ("<ul class=\"soc\" aria-label=\"" + esc(f["social"]) + "\">" + "".join(f'<li><a href="{esc(u)}" target="_blank" rel="noopener noreferrer me">{esc(n)}</a></li>' for n, u in soc.items()) + "</ul>") if soc else ""
    svc = "".join(f'<li><a href="#svc-{s["id"]}">{esc(s["name"])}</a></li>' for s in c["services"]["list"])
    nav = "".join(f'<li><a href="#{i["id"]}">{esc(i["label"])}</a></li>' for i in c["nav"]["items"])
    sw = "".join(f'<a href="{L[l]}" data-lang-link hreflang="{l}" lang="{l}" title="{esc(json.load(open(HERE/"content"/f"{l}.json",encoding="utf-8"))["name"])}"' + (' aria-current="true"' if l == lang else "") + f'>{l.upper()}</a>' for l in LANGS)
    return f'''</main>
<footer class="ft"><div class="wrap"><div class="top"><div class="about"><a class="logo" href="{L[lang]}" aria-label="{esc(c["ui"]["home"])}">{LOGO}<span><b>SABER</b> <i>DIGITAL PRO</i></span></a><p>{esc(f["tagline"])}</p><div class="lang" role="group" aria-label="{esc(c["ui"]["langLabel"])}">{sw}</div></div>
<nav aria-label="{esc(f["colServices"])}"><h4>{esc(f["colServices"])}</h4><ul>{svc}</ul></nav><nav aria-label="{esc(c["ui"]["footerNav"])}"><h4>{esc(f["colCompany"])}</h4><ul>{nav}<li><a href="#contact">{esc(c["nav"]["cta"])}</a></li></ul></nav>
<div class="ct"><h4>{esc(f["colContact"])}</h4><ul><li><a href="https://wa.me/{WA}" target="_blank" rel="noopener noreferrer">{ic("wa")}<span>{esc(f["whatsapp"])} · <bdi dir="ltr">{WA_SHOW}</bdi></span></a></li><li><a href="mailto:{EMAIL}">{ic("mail")}<span><bdi dir="ltr">{EMAIL}</bdi></span></a></li></ul>{social_html}<p class="avail">{esc(f["availability"])}</p></div></div>
<div class="bot"><span>{esc(f["legal"])}</span><a href="#top">{esc(c["ui"]["backToTop"])} ↑</a></div></div></footer>
<script src="{A}js/site.js?v=JSVER" defer></script>
</body></html>'''

def build():
    css = (HERE / "css" / "site.css").read_text(encoding="utf-8")
    js = (HERE / "js" / "site.js").read_text(encoding="utf-8")
    (OUT / "assets" / "css").mkdir(parents=True, exist_ok=True); (OUT / "assets" / "js").mkdir(parents=True, exist_ok=True)
    (OUT / "assets" / "css" / "site.css").write_text(css, encoding="utf-8")
    (OUT / "assets" / "js" / "site.js").write_text(js, encoding="utf-8")
    ver = hashlib.md5((css + js).encode()).hexdigest()[:8]
    for lang in LANGS:
        c = json.load(open(HERE / "content" / f"{lang}.json", encoding="utf-8"))
        page = head(c, lang, ver) + header(c, lang) + hero(c) + services(c) + work(c) + approach(c) + why(c) + faq(c) + contact(c) + footer(c, lang)
        page = page.replace("JSVER", ver)
        if lang == "ar":   # مقابل إنجليزي بين قوسين داخل نص عربي: كتلة LTR مستقلة كي لا تنقسم الأقواس/تنعكس عند التفاف السطر (RTL)
            head_, body_ = page.split("<body>", 1)
            body_ = re.sub(r">([^<>{]*)<", lambda m: ">" + re.sub(r"\(([A-Za-z][A-Za-z0-9 /.\-]*)\)", r'<bdi dir="ltr">(\1)</bdi>', m.group(1)) + "<", body_)
            body_ = re.sub(r"<option[^>]*>.*?</option>", lambda m: re.sub(r"</?bdi[^>]*>", "", m.group(0)), body_, flags=re.S)   # <option> لا يقبل وسوماً داخلية
            page = head_ + "<body>" + body_
        d = OUT if lang == "en" else OUT / lang
        d.mkdir(exist_ok=True); (d / "index.html").write_text(page, encoding="utf-8")
    (OUT / "seo-urls.txt").write_text("\n".join(URLS[l] for l in LANGS) + "\n", encoding="utf-8")
    (OUT / "assets" / "favicon.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="#090b0a"/><path d="M23.2 11.2c-1.9-2.1-7.7-2.2-9.4.9-1.5 2.8 1 4.300 4 5 3.200.8 5.800 2.200 4.400 5.200-1.800 3.300-7.800 3-10 .6" fill="none" stroke="#c9ff2f" stroke-width="2.600" stroke-linecap="round"/><circle cx="26" cy="8" r="2" fill="#c9ff2f"/></svg>', encoding="utf-8")
    print("ok", ver, [str(p.relative_to(ROOT)) for p in [OUT / "index.html", OUT / "fr" / "index.html", OUT / "ar" / "index.html"]])

if __name__ == "__main__":
    build()
