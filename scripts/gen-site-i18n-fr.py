#!/usr/bin/env python3
"""يولّد assets/data/site-i18n-fr.json (قاموس الفرنسية لواجهة الزبون وقوالب المتجر) من:
  scripts/site-i18n/pairs-templates.json   (نصوص قوالب المكتبة: عربي ← فرنسي)
  scripts/site-i18n/pairs-storefront.json  (نصوص واجهة المتجر: السلة/الطلب/الحساب/الولايات...)
  + أنماط للأرقام والمبالغ.  لإضافة ترجمة: أضف زوجاً إلى أحد الملفين ثم شغّل: python3 scripts/gen-site-i18n-fr.py
  وللتحقق من نصوص القوالب غير المترجمة: python3 scripts/site-i18n-extract.py ثم python3 scripts/gen-site-i18n-fr.py --check"""
import json, os, sys, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = R + "/scripts/site-i18n/"
NB, NN = "\u00a0", "\u202f"
def typo(s):
    """طباعة فرنسية موحَّدة (idempotent): فاصلة ضيقة غير قابلة للكسر قبل ; ! ? % ونقطتين ونحوها قبل : وداخل « »، وبين الرقم ووحدته، وفاصل الآلاف."""
    s = s.replace("'", "\u2019")
    s = re.sub(r"[ \u202f\u00a0]+(?=[;!?%])", NN, s); s = re.sub(r"[ \u202f\u00a0]+(?=:)", NB, s)
    s = re.sub(r"«[ \u202f\u00a0]*", "«" + NB, s); s = re.sub(r"[ \u202f\u00a0]*»", NB + "»", s)
    s = re.sub(r"(?<=\d) (?=\d{3}(?!\d))", NN, s)
    s = re.sub(r"(?<=\d) (?=(?:DA|h|min|s|jours?|pièces?|g|Go|To|kg|ml|cl|mois|ans|wilayas?|produits?|%)\b)", NB, s)
    return s
ex = {}
for f in ("pairs-templates.json", "pairs-storefront.json"):
    p = D + f
    if os.path.exists(p): ex.update(json.load(open(p, encoding="utf-8")))
pat = [
    [r"^(\d[\d\s.,]*)\s*دج$", r"\1 DA"],
    [r"^(\d+)\s*منتج$", r"\1 produits"],
    [r"^(\d+)\s*ولاية$", r"\1 wilayas"],
    [r"^(\d+)\s*يوم$", r"\1 jours"],
    [r"^(\d+)\s*أيام$", r"\1 jours"],
    [r"^لماذا عسل (.+) هو الخيار الأفضل؟$", r"Pourquoi le miel \1 est-il le meilleur choix ?"],
    [r"^شحن مجاني فوق (\d+) دج$", r"Livraison gratuite dès \1 DA"],
    [r"^توصيل مجاني فوق (\d+) دج!?$", r"Livraison gratuite dès \1 DA !"],
    [r"^([\d\s.,]+)\s*دج للقطعة$", r"\1 DA la pièce"],
    [r"^وفّ?ر (\d+)\s*%$", r"Économisez \1 %"],
    [r"^(\d+)\s*قطع(?:ة)?$", r"\1 pièces"],
    [r"^([\d\s.,]+)\s*دج\s*/\s*وحدة$", r"\1 DA / unité"],
    [r"^الرقم أطول من 10 أرقام \((\d+)\) — تأكد منه$", r"Le numéro compte plus de 10 chiffres (\1) — vérifiez-le"],
    [r"^شكراً لك (.+)، تم استلام طلبك$", r"Merci \1, votre commande a bien été reçue"],
    [r"^تمت إضافة «(.*)» إلى السلة( ✓)?$", r"« ‹\1› » ajouté au panier\2"],
    [r"^مزيج (.+)$", r"Mélange \1"],
    [r"^© (\d{4}) (.+) — جميع الحقوق محفوظة$", r"© \1 \2 — Tous droits réservés"],
    [r"^✔ عسل (.+)$", r"✔ Miel \1"],
]

# ── الإنجليزية: القاموس scripts/site-i18n/pairs-en.json (عربي ← إنجليزي، يغطي كل مفاتيح الفرنسية) + أنماط الأرقام ──
EN_PAT = [
    [r"^(\d[\d\s.,]*)\s*دج$", r"\1 DA"],
    [r"^(\d+)\s*منتج$", r"\1 products"],
    [r"^(\d+)\s*ولاية$", r"\1 wilayas"],
    [r"^(\d+)\s*يوم$", r"\1 days"],
    [r"^(\d+)\s*أيام$", r"\1 days"],
    [r"^لماذا عسل (.+) هو الخيار الأفضل؟$", r"Why is \1 honey the best choice?"],
    [r"^شحن مجاني فوق (\d+) دج$", r"Free shipping over \1 DA"],
    [r"^توصيل مجاني فوق (\d+) دج!?$", r"Free delivery over \1 DA!"],
    [r"^([\d\s.,]+)\s*دج للقطعة$", r"\1 DA per piece"],
    [r"^وفّ?ر (\d+)\s*%$", r"Save \1%"],
    [r"^(\d+)\s*قطع(?:ة)?$", r"\1 pieces"],
    [r"^([\d\s.,]+)\s*دج\s*/\s*وحدة$", r"\1 DA / unit"],
    [r"^الرقم أطول من 10 أرقام \((\d+)\) — تأكد منه$", r"The number is longer than 10 digits (\1) — please check it"],
    [r"^شكراً لك (.+)، تم استلام طلبك$", r"Thank you \1, your order has been received"],
    [r"^تمت إضافة «(.*)» إلى السلة( ✓)?$", r"“‹\1›” added to cart\2"],
    [r"^مزيج (.+)$", r"\1 blend"],
    [r"^© (\d{4}) (.+) — جميع الحقوق محفوظة$", r"© \1 \2 — All rights reserved"],
    [r"^✔ عسل (.+)$", r"✔ \1 honey"],
]
EN = {}
if os.path.exists(D + "pairs-en.json"): EN = json.load(open(D + "pairs-en.json", encoding="utf-8"))
if "--check" in sys.argv:
    ar = json.load(open(D + "ar-templates.json", encoding="utf-8")); miss = [a for a in ar if a not in ex and not any(re.search(p[0], a) for p in pat)]
    print(len(miss), "نصاً بلا ترجمة فرنسية"); [print(" ", m) for m in miss[:20]]
    miss_en = [a for a in ar if a not in EN and not any(re.search(p[0], a) for p in EN_PAT)]; print(len(miss_en), "نصاً بلا ترجمة إنجليزية"); [print(" ", m) for m in miss_en[:20]]
    sys.exit(1 if (miss or miss_en) else 0)
ex = {k: typo(v) for k, v in ex.items()}; pat = [[a, typo(b)] for a, b in pat]
out = {"exact": ex, "patterns": pat}
json.dump(out, open(R + "/assets/data/site-i18n-fr.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("ok", len(ex), "عبارة،", os.path.getsize(R + "/assets/data/site-i18n-fr.json") // 1024, "KB")
miss_en = [k for k in ex if k not in EN]
exe = {k: EN[k] for k in ex if k in EN}
json.dump({"exact": exe, "patterns": EN_PAT}, open(R + "/assets/data/site-i18n-en.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("ok EN", len(exe), "عبارة،", os.path.getsize(R + "/assets/data/site-i18n-en.json") // 1024, "KB", ("— بلا إنجليزية: %d" % len(miss_en)) if miss_en else "")
