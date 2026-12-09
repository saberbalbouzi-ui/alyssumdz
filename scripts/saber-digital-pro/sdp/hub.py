"""صفحة «مساحة عملي» (My Workspace) لبوابة SABER DIGITAL PRO: «مساحة خدماتك» — بوابة ما بعد التسجيل لأي زبون (account/workspace/ × EN/FR/AR).
 - ليست لوحة متجر ولا صفحة إنشاء موقع ولا تعرض بطاقات متاجر إطلاقاً (هذه «مواقعي»، sdp/sites.py)؛ لا تُنشئ متجراً تلقائياً.
 - التصميم ملزِم (لقطة المالك): شريط علوي، عنوان بأيقونة طبقات، بطاقة المنتج الرئيسي (منصة التجارة ← «مواقعي»)، «خدماتنا» بثلاث مجموعات
   من content/<lang>.json (المصدر نفسه للصفحة العامة) كلٌّ منها يقود إلى قسمها في الصفحة العامة (#grp-<id>)، صف «مشاريعي وطلباتي» ← تبويب الطلبات
   في «حسابي»، وشريط سفلي بعنصرين (حسابي + الصفحة العامة).
 - القشرة (الشريط العلوي وقائمة الحساب والسمة) مشتركة مع «مواقعي» عبر sites.document؛ لا JS ولا style مضمَّن (CSP)."""
from .config import account_content, content, rel_to
from .components import esc, rel
from .sites import document, _w, _ic, acct_url

_GROUP_ICON = {"content": "doc", "web": "browser", "optimize": "chip"}


def render_workspace_page(page, lang, ver_site, ver_acct):
    a = account_content(lang); c = content(lang); h = a["workspace"]
    A, L = rel(lang, page)
    sites = rel_to(lang, "sites", page); home = rel_to(lang, "home", page)
    account = acct_url(lang, "account", page)
    S = c["services"]; pl = h["platform"]; sv = h["svc"]; pj = h["projects"]
    cards = "".join(
        f'<li class="hub-card"><span class="hub-ic">{_w(_GROUP_ICON.get(g["id"], "grid"))}</span>'
        f'<div class="hub-tx"><h3>{esc(g["t"])}</h3><p>{esc(g["d"])}</p></div>'
        f'<a class="btn line" href="{home}#grp-{g["id"]}" data-grp="{g["id"]}" aria-label="{esc(h["explore"])}: {esc(g["t"])}"><span>{esc(h["explore"])}</span>{_w("arrow", "wi go")}</a></li>'
        for g in S["groups"])
    main = f'''<main id="main" class="ws hub">
<section class="hub-head" aria-labelledby="ws-title"><h1 id="ws-title">{_ic("layers", "wi hi")}<span>{esc(h["title"])}</span></h1><p class="sub">{esc(h["sub"])}</p></section>
<section class="hub-plat" aria-labelledby="hub-pn"><div class="hp-copy"><p class="hub-badge">{_w("star", "wi")}<span>{esc(pl["badge"])}</span></p>
<h2 id="hub-pn">{esc(pl["name"])}</h2><p class="hp-t">{esc(pl["text"])}</p>
<a class="btn primary" href="{sites}" data-to-sites><span>{esc(pl["cta"])}</span>{_w("arrow", "wi go")}</a></div>
<figure class="hp-fig"><img src="{A}img/hub-platform.webp" width="836" height="500" alt="" decoding="async"></figure></section>
<section class="hub-svc" aria-labelledby="hub-h2"><div class="hub-sh"><h2 id="hub-h2">{_w("grid", "wi hi")}<span>{esc(sv["title"])}</span></h2><p>{esc(sv["lead"])}</p></div>
<ul class="hub-cards">{cards}</ul></section>
<a class="hub-proj" href="{account}#support" data-to-projects><span class="hub-ic">{_w("clip")}</span><span class="hub-tx"><b>{esc(pj["title"])}</b><span>{esc(pj["sub"])}</span></span>{_w("chevi", "wi go")}</a>
</main>'''
    bar = (f'<a class="bi" href="{account}">{_w("user")}<span>{esc(h["bar"]["account"])}</span></a>'
           f'<a class="bi hot" href="{home}" data-to-home>{_w("home")}<span>{esc(h["bar"]["home"])}</span></a>')
    return document(page, lang, ver_acct, main, "workspace", True, h["sub"], "hub-page", bar)
