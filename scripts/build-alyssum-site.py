#!/usr/bin/env python3
"""يبني مخرجات نشر alyssumdz.com: كل الملفات المتتبَّعة في Git ما عدا مسارات SABYOR (scripts/alyssum-pages-exclude.txt).

  python3 scripts/build-alyssum-site.py [--out dist/alyssum-site]

- لا يعدّل أي ملف في المستودع ولا يلمس الشبكة؛ يكتب المجلد --out فقط (داخل dist/ أو مسار مؤقت) ويمسحه قبل البناء.
- ما عدا الاستثناءات، المخرجات مطابقة بايتاً ببايت لما كان يُنشَر من جذر main (نسخ حرفي، بلا تحويل).
- يستعمله workflow ‎.github/workflows/alyssum-pages.yml‎ (غير مفعّل حتى يُحوَّل مصدر Pages إلى GitHub Actions) ويستعمله test-alyssum-isolation.py.
"""
import argparse, os, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXCLUDE_FILE = ROOT / "scripts" / "alyssum-pages-exclude.txt"


def load_rules():
    rules = []
    for line in EXCLUDE_FILE.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if s and not s.startswith("#"):
            rules.append(s)
    return rules


def is_excluded(path, rules):
    return any(path.startswith(r) if r.endswith("/") else path == r for r in rules)


def tracked_files():
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, check=True, capture_output=True).stdout
    return [p.decode("utf-8") for p in out.split(b"\0") if p]


def build(out_dir):
    out = Path(out_dir).resolve()
    if out == ROOT or ROOT.is_relative_to(out) or (out / ".git").exists():
        sys.exit(f"مسار مخرجات غير آمن: {out}")
    rules = load_rules()
    kept, dropped = [], []
    for p in tracked_files():
        (dropped if is_excluded(p, rules) else kept).append(p)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for p in kept:
        src = ROOT / p
        if not src.is_file():  # ملف متتبَّع محذوف من شجرة العمل: يُتجاهل كما يتجاهله النشر من main
            continue
        dst = out / p
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
    return out, kept, dropped, rules


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "dist" / "alyssum-site"))
    a = ap.parse_args()
    out, kept, dropped, rules = build(a.out)
    print(f"alyssum-site: {len(kept)} ملفاً منشوراً، {len(dropped)} ملف SABYOR مستثنى ({len(rules)} قاعدة) → {out}")
