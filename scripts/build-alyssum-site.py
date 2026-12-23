#!/usr/bin/env python3
"""يبني مخرجات نشر alyssumdz.com من خريطة الملكية (scripts/ownership/ownership.json): كل ملف متتبَّع publish_on له يتضمّن "alyssum".

  python3 scripts/build-alyssum-site.py [--out dist/alyssum-site]

- قائمة سماح مشتقّة من الملكية (لا قائمة استثناء): ملف جديد غير مملوك أو مملوك لـSABYOR/الحوكمة لا يدخل المخرجات أبداً.
- لا يعدّل أي ملف في المستودع ولا يلمس الشبكة؛ يكتب المجلد --out فقط ويمسحه قبل البناء. النسخ حرفي بايتاً ببايت.
- يستعمله workflow ‎.github/workflows/alyssum-pages.yml‎ (غير مفعّل حتى يُحوَّل مصدر Pages إلى GitHub Actions).
"""
import argparse, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts" / "ownership"))
import lib  # noqa: E402


def build(out_dir):
    out = Path(out_dir).resolve()
    if out == ROOT or ROOT.is_relative_to(out) or (out / ".git").exists():
        sys.exit(f"مسار مخرجات غير آمن: {out}")
    files = lib.tracked_files()
    cls, unowned = lib.classify_all(files)
    if unowned:
        sys.exit("ملفات بلا مالك في ownership.json (أضف قاعدة): " + ", ".join(unowned[:10]))
    kept = sorted(p for p, (_o, pub, _r) in cls.items() if "alyssum" in pub)
    dropped = [p for p in files if p not in set(kept)]
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for p in kept:
        src = ROOT / p
        if not src.is_file():  # ملف متتبَّع محذوف من شجرة العمل: يُتجاهل
            continue
        dst = out / p
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
    return out, kept, dropped


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "dist" / "alyssum-site"))
    a = ap.parse_args()
    out, kept, dropped = build(a.out)
    print(f"alyssum-site: {len(kept)} ملفاً منشوراً (مالكه alyssum/engine أو انتقالي)، {len(dropped)} غير منشور → {out}")
