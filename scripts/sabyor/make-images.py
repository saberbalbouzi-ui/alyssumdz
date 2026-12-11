#!/usr/bin/env python3
"""يحوّل الصور الأصلية للصفحة (JPEG مربّعة من مولّد الصور) إلى WebP + AVIF متعددة العروض في <out_dir من out.json>/assets/img/
ويكتب images.json (الأسماء والعروض والأبعاد) الذي يقرؤه build.py ليولّد <picture> مع srcset وwidth/height.

التشغيل: python3 scripts/sabyor/make-images.py <مجلد-الأصول>
المجلد الأصلي خارج المستودع (لا تُنشر الأصول الخام). أسماء الملفات المتوقعة فيه مذكورة في SRC أدناه."""
import json, pathlib, sys
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent.parent / json.load(open(HERE / "out.json", encoding="utf-8"))["out_dir"] / "assets" / "img"
# name: (ملف الأصل، صندوق القص (x0,y0,x1,y1) أو None، العروض المولَّدة)
CARD, WIDE = (480, 800, 1200), (640, 1200, 1800)   # 1800 = مضاعفة Lanczos + توضيح خفيف للشاشات عالية الكثافة (الأصل المولَّد 1200px)
SRC = {
    "hero":       ("hero.jpg", (0, 180, 1200, 1080), (640, 960, 1200)),
    "svc-blog":      ("s1.jpg", (0, 150, 1200, 1050), CARD),
    "svc-refresh":   ("s2.jpg", (0, 120, 1200, 1020), CARD),
    "svc-landing":   ("s3.jpg", (0, 150, 1200, 1050), CARD),
    "svc-product":   ("s4.jpg", (0, 120, 1200, 1020), CARD),
    "svc-guides":    ("s5.jpg", (0, 150, 1200, 1050), CARD),
    "svc-website":   ("s6.jpg", (0, 150, 1200, 1050), CARD),
    "svc-ecommerce": ("s7.jpg", (0, 150, 1200, 1050), CARD),
    "svc-audit":     ("s8.jpg", (0, 150, 1200, 1050), CARD),
    "svc-ai":        ("s9.jpg", (0, 150, 1200, 1050), CARD),
    "case-realestate": ("c1.jpg", (0, 170, 1200, 1070), WIDE),
    "case-clinic":     ("c2.jpg", (0, 150, 1200, 1050), WIDE),
    "case-ecom":       ("c3.jpg", (0, 150, 1200, 1050), WIDE),
    "case-dash":       ("c4.jpg", (0, 150, 1200, 1050), WIDE),
    "process":    ("proc.png", (0, 384, 1200, 864), (640, 1000, 1200, 1800)),
    "why":        ("why.jpg", None, (480, 800, 1200, 1800)),
}

def main(raw):
    raw = pathlib.Path(raw); OUT.mkdir(parents=True, exist_ok=True)
    man = {}
    for name, (f, box, widths) in SRC.items():
        im = Image.open(raw / f).convert("RGB")
        if box: im = im.crop(box)
        W, H = im.size; man[name] = {"w": max(widths), "h": round(max(widths) * H / W), "widths": list(widths)}
        for w in widths:
            r = im.resize((w, round(w * H / W)), Image.LANCZOS)
            if w > W: r = r.filter(ImageFilter.UnsharpMask(radius=1.4, percent=45, threshold=2))   # لا تفاصيل جديدة: يحسّن حدّة الحواف فقط
            r.save(OUT / f"{name}-{w}.webp", "WEBP", quality=76, method=6)
            r.save(OUT / f"{name}-{w}.avif", "AVIF", quality=48, speed=6)
    (HERE / "images.json").write_text(json.dumps(man, indent=1) + "\n", encoding="utf-8")
    tot = sum(p.stat().st_size for p in OUT.iterdir())
    print(f"ok: {len(man)} images, {len(list(OUT.iterdir()))} files, {tot/1024:.0f} KB total")

if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1])
