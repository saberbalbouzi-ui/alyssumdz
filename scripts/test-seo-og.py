#!/usr/bin/env python3
"""صورة المشاركة في index.html تتبع theme.json (لا seo.json القديم): تشغيل scripts/seo.py لا يُرجع الصورة الافتراضية. شغّله: python3 scripts/test-seo-og.py"""
import json, re, subprocess, sys, pathlib, shutil
R = pathlib.Path(__file__).resolve().parents[1]
idx, th = R / "index.html", R / "assets/data/theme.json"
bak = idx.read_text(encoding="utf-8"), (R / "sitemap.xml").read_bytes() if (R / "sitemap.xml").exists() else None
ok = True
def t(n, c):
    global ok; print(("✓ " if c else "✗ ") + n); ok = ok and c
try:
    theme = json.loads(th.read_text(encoding="utf-8")); og = str(theme.get("ogImage") or "")
    subprocess.run([sys.executable, str(R / "scripts/seo.py")], cwd=R, check=True, capture_output=True)
    m = re.search(r'<meta property="og:image" content="([^"]+)"', idx.read_text(encoding="utf-8"))
    t("بعد seo.py: og:image في الرئيسية = ogImage في theme.json (لا الافتراضي القديم)", bool(m) and (not og or m.group(1).endswith(og)))
finally:
    idx.write_text(bak[0], encoding="utf-8")
    if bak[1] is not None: (R / "sitemap.xml").write_bytes(bak[1])
sys.exit(0 if ok else 1)
