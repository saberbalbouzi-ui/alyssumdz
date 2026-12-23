#!/usr/bin/env python3
"""ماسح الحواف بين ALYSSUM وSABYOR وفق خريطة الملكية (scripts/ownership/ownership.json).

أنواع الحواف (kind):
  S-in-A  ملف يملكه alyssum/engine يذكر مكوّنات SABYOR (اسم المنتج/مساراته/خدماته).
  A-in-S  ملف يملكه sabyor يذكر نطاق/قاعدة/لوحة ALYSSUM (alyssumdz.com، مشروع Supabase، admin.html).
  PUB     ملف يملكه sabyor ويُنشَر اليوم على alyssumdz.com (انتقالي).
  DEP-A   ملف يملكه alyssum (غير المحرّك) يستدعي حساب/رصيد/قاعدة المنصة (saas_*، platform-proxy، alyssumhub).

القاعدة: كل حافة موجودة يجب أن تُسجَّل في scripts/ownership/edges.json مع قرار (decision). حافة جديدة غير مسجَّلة = فشل.
  python3 scripts/ownership/edges.py            فحص (يفشل عند حافة جديدة)
  python3 scripts/ownership/edges.py --write    يعيد كتابة baseline من الحالة الحالية (قرار بشري صريح)
  python3 scripts/ownership/edges.py --report   جدول ملخص
"""
import json, re, sys, os, collections
sys.path.insert(0, os.path.dirname(__file__))
import lib

EDGES = lib.ROOT / "scripts" / "ownership" / "edges.json"
TXT = {".html", ".js", ".mjs", ".cjs", ".ts", ".json", ".css", ".md", ".py", ".yml", ".yaml", ".toml", ".sql", ".txt", ".xml", ".sh", ".php", ".gs", ".webmanifest"}
BRAND = re.compile(r"Sabyor (?:Builder|Studio|Form|Page Builder)", re.I)
S_RX = re.compile(r"sabyor|saber-digital-pro|platform/verify|verify-vision|scout[-_]proxy|scout_tenants|product[- ]scout|scout-workspace", re.I)
A_RX = re.compile(r"alyssumdz\.com|qvdaiundlkfbmjlummni|(?<![\w/-])admin\.html", re.I)
DEP_RX = re.compile(r"saas_sites|saas_wallet|saas_admins|hub_sites|platform-proxy|PLATFORM_URL|alyssumhub\.fyi|sabyor_session", re.I)
MAXSIZE = 3_000_000


def _read(p):
    fp = lib.ROOT / p
    try:
        if not fp.is_file() or fp.stat().st_size > MAXSIZE:
            return None
        return fp.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return None


def scan(files=None):
    files = lib.tracked_files() if files is None else files
    cls, _ = lib.classify_all(files)
    edges = {}
    for p in files:
        o, pub, _r = cls[p]
        if o == "sabyor" and "alyssum" in pub:
            edges[(p, "PUB")] = 1
        if os.path.splitext(p)[1].lower() not in TXT:
            continue
        if o in ("alyssum", "engine") or (o == "repo" and not p.startswith(("scripts/ownership/", ".claude/", "CLAUDE.md", "docs/"))):
            t = _read(p)
            if t is None:
                continue
            n = sum(1 for m in S_RX.finditer(t) if not BRAND.match(t, m.start()))
            if n:
                edges[(p, "S-in-A")] = n
            if o == "alyssum":
                d = len(DEP_RX.findall(t))
                if d:
                    edges[(p, "DEP-A")] = d
        elif o == "sabyor":
            t = _read(p)
            if t is None:
                continue
            n = len(A_RX.findall(t))
            if n:
                edges[(p, "A-in-S")] = n
    return edges, cls


def load():
    return json.loads(EDGES.read_text(encoding="utf-8"))


def decision_for(p, kind, rules):
    for r in rules:
        if r["kind"] == kind and (lib._matches({"match": r["match"]}, p)):
            return r["decision"]
    return None


def check():
    edges, cls = scan()
    base = load()
    rules = base["classify"]
    new = []
    seen = {(e["file"], e["kind"]) for e in base.get("edges", [])}
    for (p, k), n in sorted(edges.items()):
        if (p, k) not in seen:   # السجل (edges) هو المرجع: قاعدة classify وحدها لا تجعل الحافة الجديدة مقبولة
            new.append((p, k, n))
    return edges, new, base


def write():
    edges, cls = scan()
    base = load()
    rules = base["classify"]
    out, undecided = [], []
    for (p, k), n in sorted(edges.items()):
        d = decision_for(p, k, rules)
        if d is None:
            undecided.append((p, k)); continue
        out.append({"file": p, "kind": k, "decision": d, "n": n})
    base["edges"] = out
    EDGES.write_text(json.dumps(base, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return out, undecided


if __name__ == "__main__":
    if "--write" in sys.argv:
        out, und = write()
        print(f"edges.json: {len(out)} حافة مسجَّلة، {len(und)} بلا قرار")
        for p, k in und[:40]:
            print("  بلا قرار:", k, p)
        sys.exit(1 if und else 0)
    edges, new, base = check()
    c = collections.Counter(k for (_p, k) in edges)
    if "--report" in sys.argv:
        for k, v in sorted(c.items()): print(f"{k:8s} {v}")
        dec = collections.Counter()
        for e in base["edges"]: dec[(e["kind"], e["decision"])] += 1
        for (k, d), v in sorted(dec.items()): print(f"  {k:8s} {d:22s} {v}")
    if new:
        print(f"حواف جديدة غير مسجَّلة: {len(new)}")
        for p, k, n in new[:60]: print(f"  {k:7s} {p} ({n})")
        sys.exit(1)
    print(f"edges: {len(edges)} حافة كلها مسجَّلة")
