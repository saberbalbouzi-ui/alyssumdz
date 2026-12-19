#!/usr/bin/env python3
"""يبني إضافة الالتقاط: ينسخ assets/js/src-grab.js إلى extensions/product-grabber/grab.js ويضغطها في assets/downloads/product-grabber.zip
(يُنزَّل من الماسح). شغّله بعد أي تعديل على src-grab.js أو ملفات الإضافة؛ test-src-grab.js يتحقق أن النسخة مطابقة."""
import shutil, zipfile, pathlib
R = pathlib.Path(__file__).resolve().parent.parent; E = R / "extensions/product-grabber"
shutil.copyfile(R / "assets/js/src-grab.js", E / "grab.js")
out = R / "assets/downloads/product-grabber.zip"; out.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in ("manifest.json", "grab.js", "content.js"): z.write(E / f, "product-grabber/" + f)
print("ok", out.stat().st_size, "bytes")
