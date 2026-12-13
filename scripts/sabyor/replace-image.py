#!/usr/bin/env python3
"""يبدّل صورة واحدة من صور الصفحة (مثل svc-blog أو svc-refresh) دون إعادة توليد الباقي.

    python3 scripts/sabyor/replace-image.py <الاسم كما في images.json> <ملف-الصورة-الجديدة>

يُنتج <الاسم>-<العرض>.webp و.avif لكل عرض مسجَّل في images.json (بالإعدادات نفسها في make-images.py) داخل <out_dir من out.json>/assets/img/.
نسبة الأبعاد تُحفظ كما في images.json: إن اختلفت نسبة الصورة الجديدة تُقصّ من الوسط، وإن لم تتغيّر لا يُكتب شيء في images.json."""
import json, pathlib, sys
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent.parent / json.load(open(HERE / "out.json", encoding="utf-8"))["out_dir"] / "assets" / "img"


def main(name, src):
    man = json.load(open(HERE / "images.json", encoding="utf-8"))
    if name not in man: sys.exit(f"الاسم غير موجود في images.json: {name}")
    m = man[name]; widths, ratio = m["widths"], m["w"] / m["h"]
    im = Image.open(src).convert("RGB"); W, H = im.size
    if abs(W / H - ratio) > 0.002:            # قصّ من الوسط إلى نسبة الصورة المسجَّلة
        if W / H > ratio: nw = round(H * ratio); im = im.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
        else: nh = round(W / ratio); im = im.crop((0, (H - nh) // 2, W, (H - nh) // 2 + nh))
        W, H = im.size
    for w in widths:
        r = im.resize((w, round(w * H / W)), Image.LANCZOS)
        if w > W: r = r.filter(ImageFilter.UnsharpMask(radius=1.4, percent=45, threshold=2))
        r.save(OUT / f"{name}-{w}.webp", "WEBP", quality=76, method=6)
        r.save(OUT / f"{name}-{w}.avif", "AVIF", quality=48, speed=6)
        print(f"{name}-{w}: {r.size[0]}x{r.size[1]}")


if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
