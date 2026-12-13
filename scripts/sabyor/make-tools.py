#!/usr/bin/env python3
"""يولّد content/tools.json: قائمة كل أدوات المنصة (إضافات المتجر + أدوات ستوديو Design) بثلاث لغات لقسم «الأدوات» في /ecommerce/.
المصدر: assets/data/tools-catalog.json (الأدوات الـ42: الاسم والنبذة والفئة وPRO) + assets/data/i18n-fr.json (ترجمة اللوحة الفرنسية) + الإنجليزية والإضافات هنا يدوياً.
    python3 scripts/sabyor/make-tools.py     (ثم build.py)"""
import json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
cat = json.loads((ROOT / "assets/data/tools-catalog.json").read_text(encoding="utf-8"))["tools"]
fr = json.loads((ROOT / "assets/data/i18n-fr.json").read_text(encoding="utf-8"))["exact"]

# (اسم إنجليزي، نبذة إنجليزية) لكل أداة؛ ar/fr من الكتالوج والقاموس الفرنسي للوحة
EN = {
 "bg": ("Background remover", "Make any product background transparent in one click"),
 "st": ("Product studio", "A scene, shadow and uniform size for your product"),
 "vd": ("Image animator", "Turn your product photo into a short video"),
 "vgen": ("Video generator", "A promo video from an image, a prompt or a template"),
 "vad": ("Video ads", "UGC, TikTok and product ads with voice in several languages"),
 "gen": ("Image generator", "Generate product and ad images in platform sizes"),
 "v360": ("360° product view", "Your product spins as the visitor drags"),
 "fashion": ("Fashion studio", "Virtual model, ghost mannequin and flat lay"),
 "tryon": ("Virtual try-on", "See the item on a real person"),
 "txt2img": ("Text to image", "Type your idea and get a new image"),
 "mk": ("Mask", "Cut the image into any shape"),
 "pz": ("Puzzle", "Split the image into puzzle pieces"),
 "cap": ("Element capture", "Extract every element of the image separately"),
 "rt": ("Retouch & correction", "Automatic enhancement, lighting and colors"),
 "ff": ("Soft edges", "Melt the image edges into the background"),
 "fr": ("Frame & identity", "A frame, shadow and logo on the image"),
 "bl": ("Blend images", "Blend one image into another with soft edges"),
 "cl": ("Collage", "Combine several images in one design"),
 "xp": ("Background expand", "Extend the image beyond its frame"),
 "resize": ("Resize & extend", "Any platform size in one click"),
 "sl": ("Photo styles", "17 ready-made photography styles"),
 "ai": ("Edit by prompt", "Describe what you want changed in the image"),
 "erase": ("Eraser", "Brush away unwanted objects"),
 "blur": ("Blur", "Blur part of the image with a brush, or all of it"),
 "af": ("Auto focus", "Sharpen what you pick and blur the rest by distance"),
 "up": ("Quality boost", "Upscale, sharpen and reduce noise"),
 "brand": ("Visual identity", "Your brand colors, font and logo on every image"),
 "recolor": ("Garment recolor", "Many colors from a single picture"),
 "relight": ("Relight", "Fix bad lighting without changing the product"),
 "textrm": ("Text & mark removal", "Watermarks, stickers and signs"),
 "uncrop": ("Restore cropped part", "Complete a product cut off at the image edge"),
 "beautify": ("Product enhancer", "A weak photo becomes professional in one click"),
 "logo": ("Logo maker", "A logo in your brand colors"),
 "batch": ("Batch processing", "Edit hundreds of images at once"),
 "catalog": ("Product catalog", "Check and unify the covers of your whole store"),
 "pagerater": ("Product page rating", "A score for your product page and what improves it"),
 "ast": ("Asset library", "Images, icons and video with no watermarks"),
 "stk": ("Sticker library", "Thousands of colorful stickers"),
 "barcode": ("Barcode & QR generator", "A print-ready QR code and barcode as PNG or WebP"),
 "magiclayers": ("Magic Layers", "Turn any image into independent, editable layers"),
 "studio3d": ("3D studio", "3D boxes and packaging"),
 "pagepilot": ("Sabyor Page Builder", "From a product, a link or a description to a full landing page you can edit in minutes"),
}
AR_SHORT = {"magiclayers": ("Magic Layers", "حوّل أي صورة إلى طبقات مستقلة قابلة للتعديل")}
FR_SHORT = {"magiclayers": ("Magic Layers", "Transformez une image en calques indépendants et modifiables"),
            "pagepilot": ("Sabyor Page Builder", "D’un produit, d’un lien ou d’une description à une page d’atterrissage complète, modifiable en quelques minutes")}

ADDONS = [
 ("builder", ("Sabyor Builder", "محرّر مرئي لصفحات الهبوط والرئيسية وصفحات المنتجات بالسحب والإفلات"),
             ("Sabyor Builder", "Éditeur visuel par glisser-déposer pour pages d’atterrissage, accueil et fiches produit"),
             ("Sabyor Builder", "Drag-and-drop visual editor for landing, home and product pages")),
 ("smart", ("المطوّر الذكي", "يحوّل صورة تصميم واحدة إلى صفحة قابلة للتعديل"),
           ("Développeur intelligent", "Transforme une seule image de design en page modifiable"),
           ("Smart builder", "Turns a single design image into an editable page")),
 ("agent", ("الوكيل الذكي", "يجيب زبائن موقعك تلقائياً ويقترح عليهم المنتجات"),
           ("Agent intelligent", "Répond automatiquement aux clients du site et leur suggère des produits"),
           ("Smart agent", "Answers your visitors automatically and suggests products")),
 ("voice", ("الوكيل الناطق", "أفاتار ناطق يقرأ الصفحة ويدفع الزبون إلى الطلب"),
           ("Agent vocal", "Avatar parlant qui présente la page et pousse à commander"),
           ("Voice agent", "A talking avatar that reads the page and nudges visitors to order")),
 ("ask", ("اسألني", "مساعد اللوحة: يجيبك فوراً عن أي أداة أو إعداد"),
         ("Demandez-moi", "L’assistant du panneau : répond aussitôt sur n’importe quel outil ou réglage"),
         ("Ask me", "The dashboard assistant: instant answers about any tool or setting")),
 ("protect", ("حماية الموقع", "يحمي موقعك ومحتواه وصوره من النسخ والقرصنة"),
             ("Protection du site", "Protège votre site, son contenu et ses images contre la copie et le piratage"),
             ("Site protection", "Protects your site, content and images from copying and piracy")),
 ("floaters", ("الأيقونات العائمة", "أزرار واتساب واتصال وماسنجر فوق صفحاتك"),
              ("Icônes flottantes", "Boutons WhatsApp, appel et Messenger sur vos pages"),
              ("Floating icons", "WhatsApp, call and Messenger buttons over your pages")),
 ("checkout", ("Sabyor Form", "تخصيص نموذج الطلب: ألوانه وحقوله وعروضه"),
              ("Sabyor Form", "Personnalisez le formulaire de commande : couleurs, champs et offres"),
              ("Sabyor Form", "Customize the order form: colors, fields and offers")),
 ("speed", ("سرعة الموقع", "يحلّل أداء موقعك ويشرح كيف تصل إلى 100"),
           ("Vitesse du site", "Analyse les performances du site et explique comment atteindre 100"),
           ("Site speed", "Analyzes your site's performance and how to reach 100")),
 ("naht", ("مولّد أسماء العلامات", "أسماء علامات سهلة النطق مع تراكيب النطاق"),
          ("Générateur de noms de marque", "Des noms de marque faciles à prononcer, avec les combinaisons de domaine"),
          ("Brand name generator", "Easy-to-pronounce brand names with domain combinations")),
 ("cloner", ("ناسخ القوالب", "ينسخ تصميم أي موقع إلى عناصر قابلة للتعديل"),
            ("Cloneur de modèles", "Copie le design d’un site en éléments modifiables"),
            ("Template cloner", "Copies any site's design into editable elements")),
]
GROUPS = {"إنشاء": "create", "تعديل": "edit", "أتمتة وتوسّع": "scale"}

def tool(t):
    i = t["id"]; arn, art = AR_SHORT.get(i, (t["name"], t["tag"]))
    frn, frt = FR_SHORT.get(i, (fr.get(t["name"], t["name"]), fr.get(t["tag"], t["tag"])))
    en = EN[i]
    return {"id": i, "g": GROUPS[t["g"]], "pro": t.get("needs") == "ai",
            "ar": {"n": arn, "d": art}, "fr": {"n": frn, "d": frt}, "en": {"n": en[0], "d": en[1]}}

out = {"addons": [{"id": i, "ar": {"n": a[0], "d": a[1]}, "fr": {"n": f[0], "d": f[1]}, "en": {"n": e[0], "d": e[1]}} for i, a, f, e in ADDONS],
       "tools": [tool(t) for t in cat]}
assert all(t["id"] in EN for t in cat) and len(EN) == len(cat), "كل أداة يلزمها اسم إنجليزي"
(ROOT / "scripts/sabyor/content/tools.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
from collections import Counter
print("ok", len(out["addons"]), "إضافة،", len(out["tools"]), "أداة", dict(Counter(t["g"] for t in out["tools"])), "PRO:", sum(t["pro"] for t in out["tools"]))
