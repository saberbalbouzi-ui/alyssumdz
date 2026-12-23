"""مكتبة الملكية: كل ملف متتبَّع في Git له مالك واحد (alyssum | engine | sabyor | repo | other) وقائمة مواقع نشر حالية.
المصدر الوحيد: scripts/ownership/ownership.json (+ shared-files.json لاشتقاق ملفات المحرّك تلقائياً).
الأولوية: (0) قواعد override  ←  (1) المشتق من shared-files.json  ←  (2) القواعد الأساسية (الأطول بادئة، ثم regex بترتيب الكتابة)."""
import json, os, re, subprocess
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
MANIFEST = ROOT / "scripts" / "ownership" / "ownership.json"
SHARED = ROOT / "shared-files.json"


def tracked_files():
    fl = os.environ.get("OWNERSHIP_FILELIST")   # للاختبارات فقط: شجرة مؤقتة بلا Git (قائمة ملفات بسطر لكل ملف)
    if fl:
        return [l for l in Path(fl).read_text(encoding="utf-8").split("\n") if l]
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, check=True, capture_output=True).stdout
    return [p.decode("utf-8") for p in out.split(b"\0") if p]


@lru_cache(maxsize=1)
def manifest():
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def _matches(rule, path):
    m = rule["match"]
    if m.startswith("re:"):
        return re.search(m[3:], path) is not None
    return path.startswith(m) if m.endswith("/") else path == m


def _spec(rule):
    m = rule["match"]
    if m.startswith("re:"):
        return (0, 0)
    return (2, len(m)) if not m.endswith("/") else (1, len(m))


@lru_cache(maxsize=1)
def _shared_sets():
    d = json.loads(SHARED.read_text(encoding="utf-8"))
    engine = set(d.get("shared", []))
    only = d.get("owner_only", {}).get("files", [])
    only_exact = {p for p in only if not p.endswith("/**")}
    only_pref = tuple(p[:-2] for p in only if p.endswith("/**"))
    return engine, only_exact, only_pref


def _best(rules, path):
    hits = [r for r in rules if _matches(r, path)]
    if not hits:
        return None
    return max(hits, key=_spec)


def resolve(path):
    """يعيد (owner, publish_on, rule_id) أو None إن لم يُملَك."""
    m = manifest()
    rules = m["rules"]
    r = _best([x for x in rules if x.get("override")], path)
    src = "override"
    if r is None:
        engine, only_exact, only_pref = _shared_sets()
        if path in only_exact or (only_pref and path.startswith(only_pref)):
            r = {"match": "shared-files.json#owner_only", "owner": "alyssum"}; src = "derived"
        elif path in engine:
            r = {"match": "shared-files.json#shared", "owner": "engine"}; src = "derived"
    if r is None:
        r = _best([x for x in rules if not x.get("override")], path)
        src = "base"
    if r is None:
        return None
    pub = r.get("publish_on", m["owners"][r["owner"]]["publish_on"])
    return r["owner"], list(pub), (r["match"], src)


def classify_all(files=None):
    files = tracked_files() if files is None else files
    out, unowned = {}, []
    for p in files:
        r = resolve(p)
        if r is None:
            unowned.append(p)
        else:
            out[p] = r
    return out, unowned


def published(site, files=None):
    cls, _ = classify_all(files)
    return sorted(p for p, (o, pub, _) in cls.items() if site in pub)


def owned_by(owners, files=None):
    cls, _ = classify_all(files)
    s = set(owners) if not isinstance(owners, str) else {owners}
    return sorted(p for p, (o, _, _) in cls.items() if o in s)


def maximal_dirs(paths, all_paths):
    """يختزل مجموعة ملفات إلى أقل عدد من أنماط (مجلد كامل/**، أو ملف): مجلد يدخل فقط إن كان كل ما تحته ضمن المجموعة."""
    sel = set(paths); allp = list(all_paths)
    tree = {}
    for p in allp:
        parts = p.split("/")
        for i in range(1, len(parts)):
            d = "/".join(parts[:i])
            t = tree.setdefault(d, [0, 0]); t[0] += 1; t[1] += (p in sel)
    pure = {d for d, (n, k) in tree.items() if n == k}
    pats = set()
    for p in sel:
        parts = p.split("/"); top = None
        for i in range(1, len(parts)):
            d = "/".join(parts[:i])
            if d in pure:
                top = d; break
        pats.add(f"{top}/**" if top else p)
    return sorted(pats)
