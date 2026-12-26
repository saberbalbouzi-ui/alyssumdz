#!/usr/bin/env python3
"""تقرير تباعد الملفات المشتركة بين alyssumdz@main وهذا المستودع (قراءة فقط، لا يغيّر شيئاً):
  python3 scripts/sabyor/sync/shared-drift.py --src <مستنسخ alyssumdz> [--json out.json]
لكل مسار مشترك (shared-paths.txt) يقارن blob: a=alyssumdz الآن، s=هنا الآن، m=alyssumdz عند الفصل (fork-baseline.json):
  synced (a==s) | sabyor-new (غير موجود في alyssumdz أصلاً) | sabyor-only (a==m≠s: تعديل خاص بالمنصة) | PORT (a≠m، s==m: تغيّر في alyssumdz يُنقل) | CONFLICT (تغيّر في الطرفين) | removed-in-alyssumdz."""
import argparse, collections, json, pathlib, subprocess, sys
ap = argparse.ArgumentParser(); ap.add_argument("--src", required=True); ap.add_argument("--json"); ap.add_argument("--strict", action="store_true", help="رمز خروج 1 عند وجود CONFLICT")
a = ap.parse_args(); here = pathlib.Path(__file__).resolve().parent; root = here.parent.parent.parent
def tree(repo, rev="HEAD"):
    out = subprocess.run(["git", "-C", str(repo), "ls-tree", "-r", "-z", rev], capture_output=True, check=True).stdout; d = {}
    for ent in out.split(b"\0"):
        if ent: meta, p = ent.split(b"\t", 1); d[p.decode()] = meta.split()[2].decode()
    return d
A, S = tree(a.src), tree(root)
base = json.loads((here / "fork-baseline.json").read_text(encoding="utf-8"))["blobs"]
ackf = here / "acknowledged.json"; ack = json.loads(ackf.read_text(encoding="utf-8")) if ackf.exists() else {}   # مسار -> blob من alyssumdz جرى نقله هنا فعلاً
paths = [l.strip() for l in (here / "shared-paths.txt").read_text(encoding="utf-8").splitlines() if l.strip()]
res = collections.defaultdict(list)
for p in paths:
    x, s, m = A.get(p), S.get(p), base.get(p)
    if x is None and s is not None: k = "sabyor-new" if m is None else "removed-in-alyssumdz"
    elif x == s: k = "synced"
    elif ack.get(p) == x: k = "sabyor-only"   # تغيّر alyssumdz منقول هنا مسبقاً (acknowledged.json)
    elif x == m: k = "sabyor-only"
    elif s == m: k = "PORT"
    else: k = "CONFLICT"
    res[k].append(p)
print("مسارات مشتركة:", len(paths), "|", " | ".join(f"{k}={len(v)}" for k, v in sorted(res.items())))
for k in ("PORT", "CONFLICT", "removed-in-alyssumdz"):
    for p in res.get(k, [])[:40]: print(f"  {k}: {p}")
if a.json: pathlib.Path(a.json).write_text(json.dumps({k: v for k, v in res.items()}, ensure_ascii=False, indent=1), encoding="utf-8")
sys.exit(1 if a.strict and res.get("CONFLICT") else 0)
