#!/usr/bin/env python3
"""ملكية مسارات المستودع (S1-a): مصدرها .github/ownership.json، ويُولَّد منها .github/CODEOWNERS.

  python3 scripts/ownership.py check            يفشل إن بقي ملف بلا مالك، أو انحرف CODEOWNERS، أو خُرقت قواعد المصدر المشترك
  python3 scripts/ownership.py write            يعيد توليد .github/CODEOWNERS
  python3 scripts/ownership.py classify P...    يطبع مالك كل مسار
  python3 scripts/ownership.py list DOMAIN     يطبع ملفات نطاق (sabyor|alyssum|shared) للتخطيط (مثل مسارات نقل المصدر)
  python3 scripts/ownership.py scope BASE HEAD  نطاق تغيير بين مرجعين (JSON + مخرجات GitHub إن وُجد GITHUB_OUTPUT)

قراءة فقط ما عدا write. لا شبكة. لا أسرار.
"""
import fnmatch, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OWN = os.path.join(ROOT, ".github", "ownership.json")
CODEOWNERS = os.path.join(ROOT, ".github", "CODEOWNERS")
DOMAINS = ("sabyor", "alyssum", "shared")


def load(path=OWN):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _rx(pat):
    """نمط gitignore/CODEOWNERS مرتكز بـ / ← تعبير نمطي (** يعبر المجلدات، * لا يعبر /)."""
    if not pat.startswith("/"):
        raise ValueError("النمط يجب أن يبدأ بـ /: " + pat)
    out, i, p = "", 1, pat
    while i < len(p):
        c = p[i]
        if p.startswith("**", i):
            out += ".*"; i += 2
            if p[i:i + 1] == "/":
                out = out[:-2] + "(?:.*/)?"; i += 1
        elif c == "*":
            out += "[^/]*"; i += 1
        elif c == "?":
            out += "[^/]"; i += 1
        else:
            out += re.escape(c); i += 1
    return re.compile("^" + out + "$")


def compile_rules(cfg):
    return [(_rx(r["path"]), r["domain"], r["path"]) for r in cfg["rules"]]


def owner_of(path, rules):
    """مالك مسار: آخر قاعدة مطابِقة تفوز (دلالة CODEOWNERS). None إن لم تطابقه قاعدة."""
    res = None
    for rx, dom, _ in rules:
        if rx.match(path):
            res = dom
    return res


def tracked():
    out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True).stdout.decode("utf-8", "replace")
    return [p for p in out.split("\0") if p]


def render_codeowners(cfg):
    rv = cfg["reviewers"]
    lines = ["# مولَّد من .github/ownership.json بـ python3 scripts/ownership.py write — لا تعدّله يدوياً (يفحصه CI).",
             "# آخر نمط مطابِق يفوز. shared يتطلب مراجِعي النطاقين.",
             "# ملاحظة: كل المراجعين اليوم حساب واحد؛ افصلهم في ownership.json عند وجود فريقين فعليين."]
    for r in cfg["rules"]:
        dom = r["domain"]
        who = rv["sabyor"] + [h for h in rv["alyssum"] if h not in rv["sabyor"]] if dom == "shared" else rv.get(dom, [])
        # CODEOWNERS لا يقبل أحرفاً عربية في الأنماط ولا نصاً غير المالكين على السطر؛ السبب يبقى في JSON
        lines.append("%s %s" % (r["path"], " ".join(who)))
    return "\n".join(lines) + "\n"


def scope_for(files, rules):
    """نطاق تغيير: أي ملف مجهول المالك يُعامَل كتغيير مشترك (فشل آمن: يشغّل كل شيء)."""
    doms = set()
    unknown = []
    for f in files:
        d = owner_of(f, rules)
        if d is None:
            unknown.append(f); doms.add("shared")
        else:
            doms.add(d)
    run_sabyor = "sabyor" in doms or "shared" in doms
    run_alyssum = "alyssum" in doms or "shared" in doms
    return {"domains": sorted(doms), "sabyor": run_sabyor, "alyssum": run_alyssum, "shared": "shared" in doms,
            "unknown": unknown, "files": len(files)}


def _glob_hit(pattern, path):
    if pattern.endswith("/**"):
        return path.startswith(pattern[:-2])
    return fnmatch.fnmatchcase(path, pattern)


def check(cfg=None, files=None, codeowners_text=None):
    """مخالفات الملكية (قائمة نصوص؛ فارغة = سليم). دالة نقية قابلة للاختبار السلبي."""
    cfg = cfg or load()
    v = []
    rules = []
    for r in cfg["rules"]:
        if r.get("domain") not in DOMAINS:
            v.append("نطاق غير معروف: %s في %s" % (r.get("domain"), r.get("path")))
        else:
            rules.append((_rx(r["path"]), r["domain"], r["path"]))
    files = tracked() if files is None else files
    bad = [f for f in files if owner_of(f, rules) is None]
    if bad:
        v.append("ملفات بلا مالك (%d): %s" % (len(bad), ", ".join(bad[:8]) + (" …" if len(bad) > 8 else "")))
    want = render_codeowners(cfg)
    have = codeowners_text if codeowners_text is not None else (open(CODEOWNERS, encoding="utf-8").read() if os.path.exists(CODEOWNERS) else "")
    if have != want:
        v.append("CODEOWNERS لا يطابق المولَّد من ownership.json (شغّل: python3 scripts/ownership.py write)")
    # مصدر اللوحة والمحرر كله مشترك
    pats = cfg.get("panel_sources", {}).get("paths", [])
    try:
        with open(os.path.join(ROOT, "shared-files.json"), encoding="utf-8") as fh:
            oo = json.load(fh).get("owner_only", {}).get("files", [])
    except OSError:
        oo = []
    for f in files:
        if any(_glob_hit(g, f) for g in oo):
            continue  # وحدات لوحة خاصة بالبائع (owner_only): تعيش في شجرة اللوحة ولا تُشحَن، فنطاقها alyssum
        if any(_glob_hit(p, f) for p in pats) and owner_of(f, rules) != "shared":
            v.append("مصدر لوحة/محرر/تحديث بنطاق غير shared: %s (%s)" % (f, owner_of(f, rules)))
    return v


def check_shared_files(cfg=None, files=None, sf=None):
    """قائمة shared-files.json تطابق الملكية: ما يصل العملاء = shared؛ owner_only = alyssum؛ لا ملف sabyor يُشحن للعملاء."""
    cfg = cfg or load()
    rules = compile_rules(cfg)
    files = tracked() if files is None else files
    if sf is None:
        with open(os.path.join(ROOT, "shared-files.json"), encoding="utf-8") as f:
            sf = json.load(f)
    v = []
    fileset = set(files)
    for pat in sf.get("shared", []):
        hits = [f for f in files if _glob_hit(pat, f)] if ("*" in pat or pat.endswith("/")) else ([pat] if pat in fileset else [])
        for f in hits:
            d = owner_of(f, rules)
            if d != "shared":
                v.append("ملف يصل العملاء (shared-files.shared) لكنه ليس shared: %s → %s" % (f, d))
    for pat in sf.get("owner_only", {}).get("files", []):
        for f in [f for f in files if _glob_hit(pat, f)]:
            d = owner_of(f, rules)
            if d != "alyssum":
                v.append("ملف owner_only ليس alyssum: %s → %s" % (f, d))
    return v


def main(argv):
    if len(argv) < 2:
        print(__doc__); return 2
    cmd = argv[1]
    cfg = load()
    rules = compile_rules(cfg)
    if cmd == "write":
        open(CODEOWNERS, "w", encoding="utf-8").write(render_codeowners(cfg))
        print("كُتب", os.path.relpath(CODEOWNERS, ROOT)); return 0
    if cmd == "check":
        v = check(cfg) + check_shared_files(cfg)
        for x in v:
            print("::error::" + x if os.environ.get("GITHUB_ACTIONS") else "✗ " + x)
        files = tracked()
        c = {}
        for f in files:
            d = owner_of(f, rules); c[d] = c.get(d, 0) + 1
        print("ملفات:", len(files), "| توزيع:", ", ".join("%s=%d" % (k, c[k]) for k in sorted(c, key=str)))
        print("OK" if not v else "FAIL (%d)" % len(v))
        return 0 if not v else 1
    if cmd == "classify":
        for p in argv[2:]:
            print("%-60s %s" % (p, owner_of(p.lstrip("/"), rules)))
        return 0
    if cmd == "list":
        dom = argv[2]
        if dom not in DOMAINS:
            print("نطاق غير معروف:", dom); return 2
        for f in tracked():
            if owner_of(f, rules) == dom:
                print(f)
        return 0
    if cmd == "scope":
        base, head = argv[2], argv[3]
        r = subprocess.run(["git", "diff", "--name-only", base, head], cwd=ROOT, capture_output=True, text=True)
        if r.returncode != 0:
            # مرجع مفقود (دفعة أولى/فرع جديد): فشل آمن = تشغيل الكل
            s = {"domains": ["shared"], "sabyor": True, "alyssum": True, "shared": True, "unknown": [], "files": -1, "note": "base غير متاح: تشغيل كامل"}
        else:
            s = scope_for([x for x in r.stdout.split("\n") if x], rules)
        print(json.dumps(s, ensure_ascii=False))
        go = os.environ.get("GITHUB_OUTPUT")
        if go:
            with open(go, "a", encoding="utf-8") as f:
                f.write("sabyor=%s\nalyssum=%s\nshared=%s\ndomains=%s\n" % (str(s["sabyor"]).lower(), str(s["alyssum"]).lower(), str(s["shared"]).lower(), ",".join(s["domains"])))
        return 0
    print(__doc__); return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
