"""أقسام صفحة البوابة (كل قسم دالة (محتوى، جذر الأصول) → HTML) + سجلّ SECTIONS الذي تستعمله الصفحات في pages.json.
نص الأقسام منقول حرفياً من build.py القديم (P0)؛ لإضافة قسم جديد: دالة + مدخل في SECTIONS (لا لمس لمنطق الكتابة)."""
from urllib.parse import quote
from .config import WA, WA_SHOW, EMAIL, NAME, ACCOUNT, rel_to, rel_pub
from .components import esc, em, plain, ic, pic, sh, IMG
import json, pathlib

def hero(c, A):
    h = c["hero"]; v = h["visual"]
    gids = [g["id"] for g in c["services"]["groups"]]
    # الوسوم الثلاثة تقابل مجموعات الخدمات بالترتيب: روابط حقيقية إلى المجموعة المقابلة (كانت نصاً يشبه الأزرار بلا وظيفة)
    assert len(h["tags"]) == len(gids), "hero.tags يجب أن تقابل مجموعات الخدمات"
    tags = "".join(f'<li><a href="#grp-{gid}">{esc(t)}</a></li>' for t, gid in zip(h["tags"], gids))
    return f'''<section class="hero" id="top" aria-labelledby="h-hero"><div class="wrap"><div class="grid">
<div class="hl"><p class="eyebrow rv">{esc(h["eyebrow"])}</p><h1 class="h1 rv" id="h-hero" style="--d:.06s">{em(h["title"])}</h1><p class="lead rv" style="--d:.12s">{esc(h["lead"])}</p>
<div class="cta-row rv" style="--d:.18s"><a class="btn primary" href="#contact">{esc(h["ctaPrimary"])}{ic("arrow","arr")}</a><a class="btn ghost" href="#work">{esc(h["ctaSecondary"])}</a></div>
<ul class="tags rv" style="--d:.24s">{tags}</ul></div>
<div class="hr rv" style="--d:.16s"><figure class="hv2">{pic("hero", v["label"], "(min-width:981px) 46vw, 92vw", A, True, "hv-img")}</figure></div>
</div></div></section>'''

def services(c, A):
    s = c["services"]; lst = s["list"]; L = s["labels"]
    groups = ""
    for gi, g in enumerate(s["groups"], 1):
        cards = ""
        for k, x in enumerate([y for y in lst if y["group"] == g["id"]], 1):
            checks = "".join(f'<li>{ic("check")}<span>{esc(t)}</span></li>' for t in x["items"])
            badge = f'<span class="bdg">{esc(L["badge"])}</span>' if x["priority"] else ""
            cards += f'''<li class="rv" style="--d:{.05*k}s"><article class="card{" pr" if x["priority"] else ""}" id="svc-{x["id"]}" aria-labelledby="h-{x["id"]}"><div class="ill-w">{pic("svc-" + x["id"], x["alt"], ("(min-width:1100px) 620px, (min-width:700px) 48vw, 92vw" if len([y for y in lst if y["group"] == g["id"]]) == 2 else "(min-width:1100px) 360px, (min-width:700px) 45vw, 92vw"), A)}{badge}</div>
<div class="cb"><h4 id="h-{x["id"]}">{esc(x["name"])}</h4><p class="sd">{esc(x["short"])}</p>
<details class="dt"><summary><span>{esc(L["details"])}</span><span class="pl" aria-hidden="true">{ic("plus")}</span></summary><div class="dd"><p class="lb">{esc(L["problem"])}</p><p>{esc(x["problem"])}</p><p class="lb">{esc(L["deliverables"])}</p><ul class="checks">{checks}</ul><p class="lb">{esc(L["bestFor"])}</p><p>{esc(x["bestFor"])}</p><p class="lb">{esc(L["provide"])}</p><p>{esc(x["provide"])}</p></div></details>
<a class="btn primary sm" href="{wa_url(c, x["name"])}" target="_blank" rel="noopener noreferrer" data-wa="{x["id"]}" aria-label="{esc(L["startWa"])}: {esc(x["name"])}">{esc(L["startWa"])}{ic("wa","arr")}</a></div></article></li>'''
        groups += f'<div class="grp" id="grp-{g["id"]}"><div class="gh rv"><span class="n" aria-hidden="true">{esc(g["n"])}</span><h3>{esc(g["t"])}</h3><p>{esc(g["d"])}</p></div><ul class="cards c{len([y for y in lst if y["group"] == g["id"]])}">{cards}</ul></div>'
    return f'''<section class="sec" id="services" aria-labelledby="h-services"><div class="wrap">{sh(1, "h-services", s["eyebrow"], s["title"], s["lead"])}{groups}</div></section>'''

def work(c, A):
    w = c["work"]
    items = ""
    for k, x in enumerate(w["cases"]):
        pts = "".join(f'<li>{ic("check")}<span>{esc(t)}</span></li>' for t in x["points"])
        items += f'''<li class="rv"><article class="show" aria-labelledby="h-show-{x["id"]}"><figure class="shot{" baked" if x.get("baked") else ""}{" chip-in" if x.get("baked") == "all" else ""}"{(" style=" + chr(34) + "--r:" + str(IMG["case-" + x["id"]]["w"]) + "/" + str(IMG["case-" + x["id"]]["h"]) + chr(34)) if x.get("baked") else ""}><span class="demo-chip">{esc(c["ui"]["demoLabel"])}</span>{pic("case-" + x["id"], x["alt"], "(min-width:901px) 52vw, 92vw", A)}{"" if x.get("baked") else f'<figcaption class="cap"><b>{esc(x["mock"]["brand"])}</b><span class="ch">{esc(x["mock"]["head"])}</span><span class="cs">{esc(x["mock"]["sub"])}</span><span class="cb2">{esc(x["mock"]["cta"])}</span></figcaption>'}</figure>
<div class="sx"><span class="tg">{esc(x["tag"])}</span><h3 id="h-show-{x["id"]}">{esc(x["title"])}</h3><p>{esc(x["context"])}</p><ul class="pts">{pts}</ul></div></article></li>'''
    return f'''<section class="sec band" id="work" aria-labelledby="h-work"><div class="wrap">{sh(2, "h-work", w["eyebrow"], w["title"], w["lead"])}<ul class="shows">{items}</ul></div></section>'''

def approach(c, A):
    a = c["approach"]; Lb = a["labels"]
    steps = "".join(f'<li class="step rv" style="--d:{.07*k}s"><span class="dot" aria-hidden="true">{esc(x["n"])}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p><div class="appr"><b>{esc(Lb["approve"])}</b><span>{esc(x["approve"])}</span></div></li>' for k, x in enumerate(a["steps"]))
    fig = f'<figure class="proc-fig rv">{pic("process", a["visual"]["alt"], "(min-width:1200px) 1160px, 94vw", A)}' + "".join(f'<span class="pn" aria-hidden="true" style="--p:{[15.5, 38, 63, 87.5][k]}%">{esc(x["n"])}</span>' for k, x in enumerate(a["steps"])) + "</figure>"
    return f'''<section class="sec" id="approach" aria-labelledby="h-approach"><div class="wrap">{sh(3, "h-approach", a["eyebrow"], a["title"], a["lead"])}{fig}<ol class="steps">{steps}</ol></div></section>'''

WHY_ICONS = ["compass", "layers", "globe", "shield", "funnel", "team"]
def why(c, A):
    w = c["why"]; sp = w["specimen"]; se = w["sectors"]
    items = "".join(f'<li class="rv" style="--d:{.05*k}s"><span class="ic">{ic(WHY_ICONS[k])}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></li>' for k, x in enumerate(w["items"]))
    spec = "".join(f'<li><span class="lg" aria-hidden="true">{esc(x["lang"].upper())}</span><span lang="{x["lang"]}" dir="{x["dir"]}">{esc(x["text"])}</span></li>' for x in sp["items"])
    sec = "".join(f"<li>{esc(t)}</li>" for t in se["items"])
    # آخر عنصر رابط حقيقي إلى نموذج التواصل لمن لا يجد قطاعه في القائمة
    sec += f'<li class="more"><a href="#contact">{esc(se["more"])}</a></li>'
    return f'''<section class="sec band" id="why" aria-labelledby="h-why"><div class="wrap">{sh(4, "h-why", w["eyebrow"], w["title"], w["lead"])}<div class="why-wrap"><figure class="why-fig rv">{pic("why", w["visual"]["alt"], "(min-width:981px) 40vw, 92vw", A)}</figure><ul class="why-grid">{items}</ul></div>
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


def wa_url(c, service):
    """رابط واتساب برسالة محدَّدة مسبقاً بلغة الصفحة تذكر اسم الخدمة (النص من services.labels.waMsg)."""
    return f"https://wa.me/{WA}?text=" + quote(c["services"]["labels"]["waMsg"].replace("{service}", service), safe="")

def _gate(lang, page):
    """وجهة «إنشاء متجر»: بلا جلسة ⇒ الدخول مع returnTo=sites (المفتاح من قائمة بيضاء، لا مسار حرّ)؛ portal-nav.js يبدّله إلى «مواقعي» مباشرةً إن وُجدت جلسة."""
    return rel_to(lang, "login", page) + "?returnTo=sites", rel_to(lang, "sites", page)

def platform(c, A, ctx):
    """بطاقة منصة التجارة الإلكترونية الرئيسية في الصفحة العامة (تُعرض فقط حين تكون صفحات الحساب مبنيّة، فهي تحتاج إليها)."""
    if not ACCOUNT: return ""
    page, lang = ctx; p = c["platform"]; h = p["hl"]
    login, sites = _gate(lang, page); more = rel_to(lang, "ecommerce", page)
    pts = "".join(f'<li>{ic("check")}<span>{esc(t)}</span></li>' for t in p["points"])
    return f'''<section class="sec band plat" id="platform" aria-labelledby="h-platform"><div class="wrap"><div class="plat-card rv">
<div class="pl-copy"><span class="plat-badge">{esc(p["badge"])}</span><p class="eyebrow">{esc(p["eyebrow"])}</p><h2 class="h2" id="h-platform">{em(p["title"])}</h2><p class="lead">{esc(p["lead"])}</p>
<div class="pl-hl rv"><span class="hl-badge">{esc(h["badge"])}</span><h3>{esc(h["t"])}</h3><p>{esc(h["d"])}</p><ul class="hl-chips">{"".join("<li>" + esc(x) + "</li>" for x in h["chips"])}</ul><p class="hl-all">{esc(h["all"])}</p></div>
<ul class="checks">{pts}</ul>
<div class="cta-row"><a class="btn primary" href="{login}" data-gate data-sites="{sites}">{esc(p["cta"])}{ic("arrow","arr")}</a><a class="btn ghost" href="{more}">{esc(p["more"])}</a></div><p class="pl-note">{esc(p["note"])}</p></div>
<figure class="pl-fig pl-store"><img src="{A}img/plat-store.webp" width="860" height="615" alt="{esc(p["altCard"])}" loading="lazy" decoding="async"></figure></div></div></section>'''

SHOT_SIZE = {"form": (600, 2305)}
# أبعاد لقطة النموذج الفرنسية (بطاقات العرض بثلاثة أسطر فتطول قليلاً)
SHOT_SIZE_FR = {"form": (600, 2385)}
_TOOLS = json.loads((pathlib.Path(__file__).resolve().parent.parent / "content" / "tools.json").read_text(encoding="utf-8"))   # من make-tools.py

def _shot(c, A, key, eager=False, lang="ar"):
    """لقطة صفحة المتجر على الهاتف (تبقى حتى تجهز المعاينة الحيّة): width/height صريحة وalt بلغة الصفحة؛ اللقطة بلغة الصفحة (ar أو fr؛ الإنجليزية تأخذ الفرنسية).
    لا لقطات من لوحة التحكم في هذه الصفحة (قرار صاحب المتجر)."""
    s = c["ecom"]["shots"][key]
    sfx = "" if lang == "ar" else "-fr"
    w, h = SHOT_SIZE_FR.get(key, SHOT_SIZE[key]) if sfx else SHOT_SIZE[key]
    load = 'fetchpriority="high" decoding="async"' if eager else 'loading="lazy" decoding="async"'
    return f'<img src="{A}img/ecom-{key}{sfx}.webp" width="{w}" height="{h}" alt="{esc(s["alt"])}" {load}>', s["cap"]

def _txt(hid, eyebrow, title, lead="", rv=True):
    r = " rv" if rv else ""
    return (f'<p class="eyebrow{r}">{esc(eyebrow)}</p><h2 class="h2{r}" id="{hid}" style="--d:.06s">{em(title)}</h2>'
            + (f'<p class="lead{r}" style="--d:.12s">{esc(lead)}</p>' if lead else ""))

def _pts(items, k0=0):
    return '<ul class="epts">' + "".join(f'<li class="rv" style="--d:{.06 * (k0 + k)}s">{ic("check")}<div><b>{esc(x["t"])}</b><span>{esc(x["d"])}</span></div></li>' for k, x in enumerate(items)) + '</ul>'

def ecom_hero(c, A, ctx):
    page, lang = ctx; h = c["ecom"]["hero"]
    login, sites = _gate(lang, page)
    tags = "".join(f'<li><a href="#{a}">{esc(t)}</a></li>' for t, a in h["tags"])
    return f'''<section class="hero ecom-hero" id="top" aria-labelledby="h-ecom"><div class="wrap"><div class="grid">
<div class="hl"><p class="eyebrow">{esc(h["eyebrow"])}</p><h1 class="h1" id="h-ecom">{em(h["title"])}</h1><p class="lead">{esc(h["lead"])}</p>
<div class="cta-row"><a class="btn primary" href="{login}" data-gate data-sites="{sites}" id="ecom-create">{esc(h["cta"])}{ic("arrow","arr")}</a><a class="btn ghost" href="#how">{esc(h["cta2"])}</a></div>
<ul class="tags">{tags}</ul></div>
<div class="hr"><figure class="pl-fig pl-store"><img src="{A}img/plat-store.webp" width="860" height="615" alt="{esc(h["alt"])}" fetchpriority="high" decoding="async"></figure></div>
</div></div></section>'''

def _demo(A, kind, lang):
    """رابط صفحة المعاينة التجريبية الثابتة (demo/form-*.html أو demo/tpl-*.html أو demo/landing-*.html): العربية للعربية، والفرنسية للفرنسية والإنجليزية."""
    return f'{A[:-len("assets/")]}demo/{kind}-{"ar" if lang == "ar" else "fr"}.html'

def _dlg_btn(href, kind, label, dlg, cls, bid):
    """زر يفتح نافذة المعاينة الحيّة (هاتف/حاسوب)؛ بلا JS يفتح الرابط الصفحة التجريبية في تبويب."""
    return (f'<a class="btn {cls} demo-open" href="{href}" target="_blank" rel="noopener" data-demo-open="{kind}" id="{bid}" data-title="{esc(dlg["title"])}" data-phone="{esc(dlg["phone"])}" '
            f'data-desktop="{esc(dlg["desktop"])}" data-close="{esc(dlg["close"])}" data-newtab="{esc(dlg["newtab"])}" data-frame="{esc(dlg["frame"])}">{esc(label)}{ic("arrow","arr")}</a>')

def _live_frame(c, A, lang, kind, src, title, cap, note, openlbl, poster):
    """معاينة حيّة داخل إطار هاتف: اللقطة تظهر أولاً (وتبقى إن تعذّر التحميل)، والإطار كسول من الأصل نفسه، وsite.js يكشفه بعد جاهزيته (النموذج الحقيقي ظهر فعلاً)."""
    page = _demo(A, kind, lang)
    poster = poster.replace("<img ", '<img class="live-poster" ', 1)
    return (f'<figure class="ph live" data-live="{kind}"><div class="ph-s live-s">{poster}'
            f'<iframe class="live-frame" src="{page}{src}" title="{esc(title)}" loading="lazy" referrerpolicy="no-referrer"></iframe></div>'
            f'<figcaption>{esc(cap)} <span class="live-note">{esc(note)}</span> <a href="{page}" target="_blank" rel="noopener">{esc(openlbl)}</a></figcaption></figure>')

def _live(c, A, lang):
    """نموذج الطلب الحقيقي وحده داخل إطار هاتف."""
    o = c["ecom"]["order"]; img, _ = _shot(c, A, "form", False, lang)
    return _live_frame(c, A, lang, "form", "?p=leather-bag&amp;embed=1", o["liveTitle"], o["liveCap"], o["liveNote"], o["liveOpen"], img)

def ecom_landing(c, A, ctx):
    """صفحات الهبوط: نص وزرّا معاينة حقيقيتين فقط (صفحة هبوط حقيقية ثم قالب متجر كامل) بلا لقطة/إطار مصغّر مشوَّه."""
    p = c["ecom"]["landing"]; lang = ctx[1]; d = p["dlg"]; d2 = {**d, **p["dlg2"]}
    btns = (_dlg_btn(_demo(A, "landing", lang), "landing", p["open"], d2, "primary", "ecom-preview-landing")
            + _dlg_btn(_demo(A, "tpl", lang), "tpl", p["preview"], d, "ghost", "ecom-preview-tpl"))
    return f'''<section class="sec ecs esh" id="landing" aria-labelledby="h-landing"><div class="wrap"><div class="sg one">
<div class="stx">{_txt("h-landing", p["eyebrow"], p["title"], p["lead"])}{_pts(p["points"])}<div class="cta-row rv">{btns}</div><p class="pv-note rv">{esc(p["previewNote"])}</p></div>
</div></div></section>'''

def ecom_order(c, A, ctx):
    page, lang = ctx; p = c["ecom"]["order"]
    login, sites = _gate(lang, page)
    return f'''<section class="sec ecs esh band" id="order" aria-labelledby="h-order"><div class="wrap"><div class="sg rev">
<div class="stx">{_txt("h-order", p["eyebrow"], p["title"], p["lead"])}{_pts(p["points"])}
<div class="cta-row rv"><a class="btn primary" href="{login}" data-gate data-sites="{sites}" id="ecom-create-mid">{esc(p["cta"])}{ic("arrow","arr")}</a></div></div>
<div class="svis rv">{_live(c, A, lang)}</div>
</div></div></section>'''

def ecom_builder(c, A, ctx):
    p = c["ecom"]["builder"]
    trio = "".join(f'<div class="rv" style="--d:{.06 * k}s"><b>{esc(x["t"])}</b><span>{esc(x["d"])}</span></div>' for k, x in enumerate(p["points"]))
    cb = p["combo"]; combo = '<i class="bc-plus" aria-hidden="true">+</i>'.join(f'<span class="bc-i">{esc(x)}</span>' for x in cb["items"])
    return f'''<section class="sec ecs esh" id="builder" aria-labelledby="h-builder"><div class="wrap"><div class="center-h">{_txt("h-builder", p["eyebrow"], p["title"], p["lead"])}</div>
<div class="bcombo rv"><div class="bc-row"><div class="bc-names">{combo}</div><div class="bc-res"><i class="bc-eq" aria-hidden="true">=</i><strong class="bc-one">{esc(cb["eq"])}</strong></div></div><p>{esc(cb["note"])}</p></div>
<div class="trio">{trio}</div></div></section>'''

def ecom_tools(c, A, ctx):
    """كل الأدوات المتاحة في المنصة (إضافات المتجر + أدوات ستوديو Design) بنبذة قصيرة لكل منها؛ المصدر content/tools.json (يولّده make-tools.py من كتالوج اللوحة)."""
    lang = ctx[1]; L = lang if lang in ("ar", "fr") else "en"; p = c["ecom"]["tools"]; g = p["groups"]
    total = len(_TOOLS["addons"]) + len(_TOOLS["tools"])
    def card(x, pro):
        badge = f'<em class="pro">{esc(p["pro"])}</em>' if pro else ""
        return f'<li><b>{esc(x[L]["n"])}{badge}</b><span>{esc(x[L]["d"])}</span></li>'
    def grp(key, items, pro_flag):
        rows = "".join(card(x, pro_flag and x.get("pro")) for x in items)
        return f'<div class="tg rv"><h3>{esc(g[key])}<small>{len(items)}</small></h3><ul class="tgrid">{rows}</ul></div>'
    groups = grp("addons", _TOOLS["addons"], False) + "".join(grp(k, [t for t in _TOOLS["tools"] if t["g"] == k], True) for k in ("create", "edit", "scale"))
    return f'''<section class="sec ecs esh band" id="tools" aria-labelledby="h-tools"><div class="wrap"><div class="center-h">{_txt("h-tools", p["eyebrow"], p["title"], p["lead"].replace("{n}", str(total)))}</div>
<div class="tgroups">{groups}</div><p class="tnote rv">{esc(p["proNote"])}</p></div></section>'''

def ecom_more(c, A, ctx):
    p = c["ecom"]["more"]
    rows = "".join(f'<li class="rv" style="--d:{.05 * k}s"><span class="mn" aria-hidden="true">{k + 1:02d}</span><div><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></div></li>' for k, x in enumerate(p["items"]))
    return f'''<section class="sec ecs band" id="more" aria-labelledby="h-more"><div class="wrap">{sh(7, "h-more", p["eyebrow"], p["title"])}<ul class="mlist">{rows}</ul></div></section>'''

def ecom_how(c, A, ctx):
    h = c["ecom"]["how"]
    steps = "".join(f'<li class="rv" style="--d:{.06*k}s"><span class="dot" aria-hidden="true">{k + 1}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></li>' for k, x in enumerate(h["steps"]))
    return f'''<section class="sec ecs" id="how" aria-labelledby="h-how"><div class="wrap">{sh(8, "h-how", h["eyebrow"], h["title"], h["lead"])}<ol class="esteps">{steps}</ol></div></section>'''

def ecom_cta(c, A, ctx):
    page, lang = ctx; t = c["ecom"]["cta"]
    login, sites = _gate(lang, page); hp = rel_to(lang, "home", page)
    wa = f"https://wa.me/{WA}?text=" + quote(t["waMsg"], safe="")
    return f'''<section class="sec ecs band" id="start" aria-labelledby="h-start"><div class="wrap"><div class="ecta rv"><h2 class="h2" id="h-start">{esc(t["title"])}</h2><p class="lead">{esc(t["text"])}</p>
<div class="cta-row"><a class="btn primary" href="{login}" data-gate data-sites="{sites}" id="ecom-create-2">{esc(t["button"])}{ic("arrow","arr")}</a></div>
<p class="eother">{esc(t["otherText"])} <a class="tl" href="{wa}" target="_blank" rel="noopener noreferrer">{esc(t["otherWa"])}</a> · <a class="tl" href="{hp}#services">{esc(t["otherAll"])}</a></p></div></div></section>'''

# ───────── صفحة تطبيق SABYOR Verify داخل SABYOR Apps (/apps/sabyor-verify/): صفحة تعريف عامة بحالة حقيقية (وصول مبكر؛ CCP قيد التطوير) ─────────
def _wa(msg): return f"https://wa.me/{WA}?text=" + quote(msg, safe="")

def _chip(c, x):
    """رقاقة الحالة: «@ccp» تُستبدل بنص الحالة الوحيد content.verify.ccp.chip (مكان واحد لتعديل حالة CCP في كل الصفحات)."""
    return c["verify"]["ccp"]["chip"] if x == "@ccp" else x

def _appcard(c, lang, page, mode):
    """حاوية بطاقة التطبيق الحيّة (js/apps-card.js تملؤها بعد فحص الجلسة). محتوى الاحتياط يعمل بلا JS: رابط الدخول (أو واتساب إن عُطّل الحساب).
    كل نصوص الواجهة تُدمج هنا كـJSON غير منفَّذ (لا ترجمة وقت التشغيل). المفتاح/الرابط يأتيان من الميتا (sabyor-api/key) الذي يحقنه account.inject_apps."""
    ui = c["appcard"]; login = ""
    if ACCOUNT:
        from .account import acct_url
        login = acct_url(lang, "login", page) + "?returnTo=" + ("appverify" if page["id"] == "verify" else "apps")
    wa = _wa(ui["waMsg"])
    fb = (f'<a class="btn primary sm" href="{login}" data-ac-fb>{esc(ui["signIn"])}</a>' if login else f'<a class="btn primary sm" href="{wa}" target="_blank" rel="noopener noreferrer" data-ac-fb>{esc(ui["wa"])}</a>')
    blob = json.dumps(ui, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return (f'<div class="appcard" data-appcard="{mode}" data-login="{login}" data-wa="{esc(wa)}" data-plans="{rel_pub(lang, "verify", page)}#myapp" aria-live="polite">'
            f'<p class="ac-msg">{esc(ui["signedOut"])}</p><div class="ac-act">{fb}</div></div>'
            f'<script type="application/json" id="appcard-i18n">{blob}</script>')

def vf_app(c, A, ctx):
    page, lang = ctx; p = c["verify"]["app"]
    return f'''<section class="sec ecs" id="myapp" aria-labelledby="h-app"><div class="wrap"><div class="sg"><div class="stx">{_txt("h-app", p["eyebrow"], p["title"], p["lead"])}</div><div class="svis">{_appcard(c, lang, page, "full")}</div></div></div></section>'''

def ap_hero(c, A, ctx):
    h = c["apps"]["hero"]
    return f'''<section class="hero ecom-hero apps-hero" id="top" aria-labelledby="h-apps"><div class="wrap"><div class="hl"><p class="eyebrow">{esc(h["eyebrow"])}</p><h1 class="h1" id="h-apps">{em(h["title"])}</h1><p class="lead">{esc(h["lead"])}</p></div></div></section>'''

def ap_catalog(c, A, ctx):
    page, lang = ctx; p = c["apps"]["catalog"]; k = p["card"]
    app = rel_pub(lang, "verify", page)
    chips = "".join(f"<li>{esc(_chip(c, x))}</li>" for x in k["chips"])
    return f'''<section class="sec ecs" id="catalog" aria-labelledby="h-catalog"><div class="wrap"><div class="sh"><p class="eyebrow rv">{esc(p["eyebrow"])}</p><div class="st"><h2 class="h2 rv" id="h-catalog" style="--d:.06s">{em(p["title"])}</h2></div></div>
<ul class="apps-list"><li class="rv"><article class="appc" aria-labelledby="h-app-verify"><div class="appc-head"><span class="appc-ic" aria-hidden="true">{ic("shield")}</span><div class="appc-t"><h3 id="h-app-verify">{esc(k["name"])}</h3><p class="appc-badges"><span class="hl-badge">{esc(k["badge"])}</span><span class="hl-badge soft">{esc(k["stage"])}</span></p></div></div>
<p class="appc-d">{esc(k["d"])}</p><ul class="hl-chips">{chips}</ul>
<div class="cta-row"><a class="btn primary" href="{app}" id="apps-open-verify" aria-label="{esc(k["openLabel"])}">{esc(k["open"])}{ic("arrow","arr")}</a><a class="tl" href="{app}#how">{esc(k["learn"])}</a></div>
{_appcard(c, lang, page, "compact")}</article></li></ul>
<p class="eother">{esc(p["note"])}</p></div></section>'''

def vf_hero(c, A, ctx):
    page, lang = ctx; h = c["verify"]["hero"]; k = h["card"]
    tags = "".join(f'<li><a href="#{a}">{esc(t)}</a></li>' for t, a in h["tags"])
    chips = "".join(f"<li>{esc(_chip(c, x))}</li>" for x in k["chips"])
    return f'''<section class="hero ecom-hero" id="top" aria-labelledby="h-vf"><div class="wrap"><div class="grid">
<div class="hl"><p class="eyebrow">{esc(h["eyebrow"])}</p><h1 class="h1" id="h-vf">{em(h["title"])}</h1><p class="lead">{esc(h["lead"])}</p>
<div class="cta-row"><a class="btn primary" href="{_wa(h["waMsg"])}" target="_blank" rel="noopener noreferrer" id="vf-access">{esc(h["cta"])}{ic("arrow","arr")}</a><a class="btn ghost" href="#how">{esc(h["cta2"])}</a></div>
<ul class="tags">{tags}</ul></div>
<div class="hr"><div class="pl-hl rv"><span class="hl-badge">{esc(k["badge"])}</span><h3>{esc(k["name"])}</h3><p>{esc(k["d"])}</p><ul class="hl-chips">{chips}</ul><p class="hl-all">{esc(k["note"])}</p></div></div>
</div></div></section>'''

def vf_how(c, A, ctx):
    h = c["verify"]["how"]
    steps = "".join(f'<li class="rv" style="--d:{.06*k}s"><span class="dot" aria-hidden="true">{k + 1}</span><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></li>' for k, x in enumerate(h["steps"]))
    return f'''<section class="sec ecs" id="how" aria-labelledby="h-how"><div class="wrap">{sh(1, "h-how", h["eyebrow"], h["title"], h["lead"])}<ol class="esteps">{steps}</ol></div></section>'''

def vf_methods(c, A, ctx):
    p = c["verify"]["methods"]
    items = [dict(x, **c["verify"][x["ref"]]) if "ref" in x else x for x in p["items"]]     # CCP: الحالة من مفتاح واحد content.verify.ccp
    rows = "".join(f'<li class="rv" style="--d:{.06 * k}s">{ic("check")}<div><b>{esc(x["t"])} <em class="pro">{esc(x["st"])}</em></b><span>{esc(x["d"])}</span></div></li>' for k, x in enumerate(items))
    return f'''<section class="sec ecs esh band" id="methods" aria-labelledby="h-methods"><div class="wrap"><div class="sg"><div class="stx">{_txt("h-methods", p["eyebrow"], p["title"], p["lead"])}</div><div class="svis"><ul class="epts">{rows}</ul></div></div></div></section>'''

def vf_protect(c, A, ctx):
    p = c["verify"]["protect"]
    rows = "".join(f'<li class="rv" style="--d:{.05 * k}s"><span class="mn" aria-hidden="true">{k + 1:02d}</span><div><h3>{esc(x["t"])}</h3><p>{esc(x["d"])}</p></div></li>' for k, x in enumerate(p["items"]))
    return f'''<section class="sec ecs" id="protect" aria-labelledby="h-protect"><div class="wrap">{sh(2, "h-protect", p["eyebrow"], p["title"])}<ul class="mlist">{rows}</ul></div></section>'''

def vf_limits(c, A, ctx):
    p = c["verify"]["limits"]
    return f'''<section class="sec ecs esh band" id="limits" aria-labelledby="h-limits"><div class="wrap"><div class="sg rev"><div class="stx">{_txt("h-limits", p["eyebrow"], p["title"], p["lead"])}</div><div class="svis">{_pts(p["points"])}</div></div></div></section>'''

def vf_cta(c, A, ctx):
    page, lang = ctx; t = c["verify"]["cta"]
    more = rel_to(lang, "ecommerce", page); hp = rel_to(lang, "home", page)
    return f'''<section class="sec ecs band" id="start" aria-labelledby="h-start"><div class="wrap"><div class="ecta rv"><h2 class="h2" id="h-start">{esc(t["title"])}</h2><p class="lead">{esc(t["text"])}</p>
<div class="cta-row"><a class="btn primary" href="{_wa(t["waMsg"])}" target="_blank" rel="noopener noreferrer" id="vf-access-2">{esc(t["button"])}{ic("arrow","arr")}</a></div>
<p class="eother">{esc(t["otherText"])} <a class="tl" href="{more}">{esc(t["otherEcom"])}</a> · <a class="tl" href="{hp}#services">{esc(t["otherAll"])}</a></p></div></div></section>'''

# أقسام تحتاج سياق الصفحة (الصفحة + اللغة) لبناء روابط نسبية
CTX_SECTIONS = {"platform", "ecom_hero", "ecom_landing", "ecom_order", "ecom_builder", "ecom_tools", "ecom_more", "ecom_how", "ecom_cta", "vf_hero", "vf_app", "vf_how", "vf_methods", "vf_protect", "vf_limits", "vf_cta", "ap_hero", "ap_catalog"}

SECTIONS = {
    "hero": hero, "services": services, "work": work, "approach": approach, "why": why,
    "faq": lambda c, A: faq(c), "contact": lambda c, A: contact(c),
    "platform": platform, "ecom_hero": ecom_hero, "ecom_landing": ecom_landing, "ecom_order": ecom_order, "ecom_builder": ecom_builder, "ecom_tools": ecom_tools, "ecom_more": ecom_more, "ecom_how": ecom_how, "ecom_cta": ecom_cta,
    "vf_hero": vf_hero, "vf_app": vf_app, "ap_hero": ap_hero, "ap_catalog": ap_catalog, "vf_how": vf_how, "vf_methods": vf_methods, "vf_protect": vf_protect, "vf_limits": vf_limits, "vf_cta": vf_cta,
}
