#!/usr/bin/env python3
"""يولّد صفحة الهبوط التجريبية الحقيقية: demo/landing-ar.html وdemo/landing-fr.html (تُنسخ إلى <out>/demo/ مع بقية المعاينات).

المصدر: demo-src/landing.json (صفحة بصيغة مطوّر الصفحات) تُصيَّر بمُصيِّر المطوّر نفسه (PB.fullHtml عبر make-landing.js)، ثم تُعالَج بالدوال نفسها
التي تعالج معاينة القالب (make-demo.py: clean_common) فتأخذ الجدار الشبكي shim.js ولا ترسل طلباً. إطار نموذج الطلب فيها يشير إلى demo/form-<lang>.html
(النموذج الحقيقي نفسه) لا إلى order-embed.html. شغّله بعد make-demo.py (يحتاج demo/assets) وخادماً من جذر المستودع:
    python3 -m http.server 8766        # من جذر المستودع
    python3 scripts/sabyor/make-landing-demo.py [--server http://localhost:8766]"""
import argparse, importlib.util, json, os, pathlib, re, shutil, subprocess, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DEMO = HERE / "demo"
spec = importlib.util.spec_from_file_location("make_demo", HERE / "make-demo.py"); md = importlib.util.module_from_spec(spec); spec.loader.exec_module(md)

# ترجمة نصوص الصفحة الفرنسية (قاموس وقت التشغيل site-i18n: «exact» نص كامل ← ترجمة)
FR = {
    "عرض خاص": "Offre spéciale",
    "ترطيب يدوم طوال اليوم": "Une hydratation qui dure toute la journée",
    "سيروم خفيف بقوام حريري": "Un sérum léger à la texture soyeuse",
    "يمنح بشرتك نضارة من أول استعمال، وهو مناسب لكل أنواع البشرة.": "Il donne de l’éclat à votre peau dès la première utilisation et convient à tous les types de peau.",
    "اطلب الآن — الدفع عند الاستلام": "Commandez maintenant — paiement à la livraison",
    "سيروم ترطيب": "Sérum hydratant",
    "لماذا سيروم ترطيب؟": "Pourquoi ce sérum hydratant ?",
    "عبوة السيروم بقطارة": "Flacon de sérum avec pipette",
    "قوام خفيف سريع الامتصاص": "Texture légère à absorption rapide",
    "مناسب لجميع أنواع البشرة": "Adapté à tous les types de peau",
    "عبوة عملية بقطارة": "Flacon pratique avec pipette",
    "تغليف أنيق يصلح هدية": "Emballage élégant, idéal en cadeau",
    "طريقة الاستعمال: ثلاث خطوات": "Mode d’emploi en trois étapes",
    "نظّف بشرتك، ضع قطرتين على الوجه، ثم دلّكه برفق حتى يُمتصّ.": "Nettoyez votre peau, déposez deux gouttes sur le visage, puis massez doucement jusqu’à absorption.",
    "كيف أطلب؟": "Comment commander ?",
    "اضغط «اطلب الآن»، املأ الاسم والهاتف والولاية والبلدية، ثم أكّد طلبك.": "Appuyez sur « Commander », remplissez le nom, le téléphone, la wilaya et la commune, puis confirmez votre commande.",
    "هل الدفع عند الاستلام؟": "Le paiement se fait-il à la livraison ?",
    "نعم، تدفع بعد استلام طلبك ومعاينته.": "Oui, vous payez après avoir reçu et vérifié votre commande.",
    "كم يستغرق التوصيل؟": "Quel est le délai de livraison ?",
    "من 24 إلى 72 ساعة حسب الولاية، مع خيار التوصيل إلى المنزل أو إلى مكتب شركة التوصيل.": "De 24 à 72 heures selon la wilaya, avec livraison à domicile ou au bureau du transporteur.",
    "اطلب الآن واستلم في بيتك": "Commandez maintenant et recevez chez vous",
}
FRAME_SRC = re.compile(r"frame-src 'none'")


def render(server, out):
    env = {**os.environ, "NODE_PATH": os.environ.get("NODE_PATH") or "/opt/node-tools/node_modules"}
    r = subprocess.run(["node", str(HERE / "make-landing.js"), server, str(out)], env=env, capture_output=True, text=True)
    if r.returncode or "ok" not in r.stdout: sys.exit("FAIL make-landing: " + r.stdout + r.stderr)


def build(raw, lang):
    h = raw
    h = re.sub(r'(<iframe class="pb-ofr"[^>]*?) src="[^"]*"', lambda m: m.group(1) + f' src="form-{lang}.html?p=glow-serum&amp;embed=1"', h, count=1)
    h = md.clean_common(h, lang)
    h = FRAME_SRC.sub("frame-src 'self'", h, count=1)
    return h


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--server", default="http://localhost:8766"); a = ap.parse_args()
    tmp = pathlib.Path(tempfile.mkdtemp()); raw_f = tmp / "landing.raw.html"; render(a.server, raw_f); raw = raw_f.read_text(encoding="utf-8")
    if not (DEMO / "assets").is_dir(): sys.exit("FAIL: شغّل make-demo.py أولاً (demo/assets غير موجود)")
    for lang in ("ar", "fr"): (DEMO / f"landing-{lang}.html").write_text(build(raw, lang), encoding="utf-8")
    # المنتج: زجاجة سيروم مقصوصة من صورة المنتج العامة المحايدة skin_serum.webp (بلا خلفية) تُنسخ إلى المعاينة
    src = HERE / "demo-src/serum-cutout.webp"; dst = DEMO / "assets/img/tpl/serum-cutout.webp"
    dst.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(src, dst)
    # عرضان فقط لمنتج الصفحة (قرار صاحب المتجر: لا عرض ثالث في النموذج التجريبي)، يُطبَّق على بيانات المعاينة بعد make-demo
    for fn in ("data.js", "data-fr.js"):
        f = DEMO / "assets/js" / fn; t = f.read_text(encoding="utf-8"); t2 = t.replace(',{"qty":3,"price":5400,"free":1}', "")
        if t2 != t: f.write_text(t2, encoding="utf-8")
    # قاموس الفرنسية: يُضاف إلى exact دون المساس بالموجود
    f = DEMO / "assets/data/site-i18n-fr.json"; d = json.loads(f.read_text(encoding="utf-8")); ex = d["exact"]; added = 0
    for k, v in FR.items():
        if k not in ex: ex[k] = v; added += 1
    f.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    bad = [p.name for p in DEMO.glob("landing-*.html") if md.BAN.search(p.read_text(encoding="utf-8"))]
    if bad: sys.exit("FAIL: أثر لهوية البائع في " + ", ".join(bad))
    print("ok landing demo: ar+fr،", added, "ترجمة مضافة")


if __name__ == "__main__":
    main()
