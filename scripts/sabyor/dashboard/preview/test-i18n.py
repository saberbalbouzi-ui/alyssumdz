#!/usr/bin/env python3
"""يتحقق أن كل نص t("…")/T("…") في ملفات لوحة المدير له ترجمة فرنسية وإنجليزية، وأن المتغيّرات {x} محفوظة، وألا مفاتيح يتيمة."""
import json, re, sys, pathlib
D = pathlib.Path(__file__).resolve().parents[1]
FILES = ["dashboard.js", "dash-views-a.js", "dash-views-b.js", "dash-views-c.js"]
pat = re.compile(r'\b(?:SBD\.)?[tT]\(\s*"((?:[^"\\]|\\.)*)"')
src = []
for f in FILES:
    for m in pat.finditer((D / f).read_text(encoding="utf-8")):
        v = json.loads('"' + m.group(1) + '"')
        if re.search(r"[\u0600-\u06FF]", v) and v not in src: src.append(v)
raw = (D / "dash-i18n.js").read_text(encoding="utf-8")
tr = json.loads(raw[raw.index("{"):raw.rindex("}") + 1])
bad = 0
for lang in ("fr", "en"):
    d = tr[lang]
    for s in src:
        if s not in d or not d[s].strip(): print("MISSING", lang, s); bad += 1; continue
        if re.search(r"[\u0600-\u06FF]", d[s]) and s not in ("واتساب",): print("ARABIC-LEFT", lang, s); bad += 1
        if sorted(re.findall(r"\{\w+\}", s)) != sorted(re.findall(r"\{\w+\}", d[s])): print("VARS", lang, s); bad += 1
    for k in d:
        if k not in src: print("ORPHAN", lang, k); bad += 1
print(f"strings={len(src)} problems={bad}")
sys.exit(1 if bad else 0)
