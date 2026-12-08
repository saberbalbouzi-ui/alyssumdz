#!/usr/bin/env python3
"""SABER DIGITAL PRO — بوابة ثلاثية اللغة (EN/FR/AR): lp/saber-digital-pro/**
التشغيل:  python3 scripts/saber-digital-pro/build.py            ← يبني ويكتب المخرجات
          python3 scripts/saber-digital-pro/build.py --check    ← يبني في الذاكرة ويقارن مع الملتزم بايتاً ببايت (خروج 0/1)
اختياري: SDP_BASE=https://نطاق/مسار لتغيير الروابط المطلقة (canonical/hreflang/OG/JSON-LD).
المصدر: pages.json (سجلّ الصفحات) + content/{en,fr,ar}.json + css/site.css + js/site.js؛ المنطق في الحزمة sdp/ (config/components/sections/render).
المخرجات ملفات ثابتة تُلتزم كما هي (لا أداة بناء في المتصفح)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sdp.config import OUT, ROOT, LANGS, pages, page_dir
from sdp.render import build_site, write_site, diff_site

def main(argv):
    files, ver = build_site()
    if "--check" in argv:
        bad = diff_site(files, OUT)
        if bad:
            print("FAIL: المخرجات الملتزمة لا تطابق المصدر — أعد تشغيل build.py:")
            for p, why in bad: print("  -", p, why)
            return 1
        print(f"OK check {ver}: {len(files)} ملفاً مطابقاً بايتاً ببايت")
        return 0
    write_site(files, OUT)
    outs = [(page_dir(l, p) + "/" if page_dir(l, p) else "") + "index.html" for p in pages() for l in LANGS]
    print("ok", ver, [str((OUT / o).relative_to(ROOT)) for o in outs])
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
