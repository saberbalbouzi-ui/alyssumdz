#!/usr/bin/env python3
"""Sabyor — بوابة ثلاثية اللغة (EN/FR/AR): مجلد المخرجات من out.json (حالياً lp/saber-digital-pro/)
التشغيل:  python3 scripts/sabyor/build.py            ← يبني ويكتب المخرجات
          python3 scripts/sabyor/build.py --out DIR  ← يكتب في مجلد آخر (للاختبار؛ مع SABYOR_ACCOUNT=1 يشمل صفحات الحساب)
          SABYOR_ACCOUNT=1 ...                                     ← يُفعِّل صفحات حساب التاجر (معطَّل افتراضياً: المخرج الملتزم لا يتغيّر)
          python3 scripts/sabyor/build.py --check    ← يبني في الذاكرة ويقارن مع الملتزم بايتاً ببايت (خروج 0/1)
اختياري: SABYOR_BASE=https://نطاق/مسار لتغيير الروابط المطلقة (canonical/hreflang/OG/JSON-LD).
المصدر: pages.json (سجلّ الصفحات) + content/{en,fr,ar}.json + css/site.css + js/site.js؛ المنطق في الحزمة core/ (config/components/sections/render).
المخرجات ملفات ثابتة تُلتزم كما هي (لا أداة بناء في المتصفح)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core.config import OUT, ROOT, LANGS, pages, page_dir
from core.render import build_site, write_site, diff_site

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
    target = OUT
    if "--out" in argv:
        import pathlib
        target = pathlib.Path(argv[argv.index("--out") + 1]).resolve()
    write_site(files, target)
    outs = [(page_dir(l, p) + "/" if page_dir(l, p) else "") + "index.html" for p in pages() for l in LANGS]
    print("ok", ver, len(files), "ملفاً →", target)
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
