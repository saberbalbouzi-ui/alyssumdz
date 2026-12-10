#!/usr/bin/env python3
"""يولّد data/geo-dz.json (ولايات الجزائر وبلدياتها بالاسمين الفرنسي والعربي) لقائمتَي «الولاية/البلدية» في صفحة التسجيل.
المصدر: أسماء الولايات الـ69 والبلديات الـ1541 من حزمة geoalgeria (ترخيص MIT للتجميع نفسه؛ الأسماء فقط، بلا حدود ولا إحداثيات).
تُفكّ الحزمة في مجلد خارج المستودع (npm pack geoalgeria) ثم:  python3 scripts/saber-digital-pro/make-geo.py <مجلد geoalgeria/data>
الصيغة المضغوطة: {"v":1,"w":[[رمز، "fr", "ar", [["fr","ar"], …]], …]} مرتَّبة برمز الولاية. لا تعدّل الملف يدوياً."""
import json, sys, pathlib

NOTICE = "Names compiled from geoalgeria (c) 2025-2026 Yasser's studio, MIT License, https://github.com/yasserstudio/geoalgeria"

def build(src):
    src = pathlib.Path(src)
    W = json.load(open(src / "wilayas.json", encoding="utf-8"))["wilayas"]
    C = []
    for f in ("communes_w1_w23", "communes_w24_w48", "communes_w49_w69"):
        C += json.load(open(src / (f + ".json"), encoding="utf-8"))
    by = {}
    for c in C:
        by.setdefault(c["wilaya_code"], []).append([c["name_fr"].strip(), c["name_ar"].strip()])
    out = []
    for w in sorted(W, key=lambda x: x["code"]):
        cs = sorted(by.get(w["code"], []), key=lambda p: p[0].lower())
        assert cs, w["code"]
        out.append([w["code"], w["name_fr"].strip(), w["name_ar"].strip(), cs])
    assert len(out) == 69 and sum(len(w[3]) for w in out) == 1541
    return {"v": 1, "src": NOTICE, "w": out}

if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    data = build(sys.argv[1])
    dest = pathlib.Path(__file__).resolve().parent / "data" / "geo-dz.json"
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("ok", dest, dest.stat().st_size, "bytes")
