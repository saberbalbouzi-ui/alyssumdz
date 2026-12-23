#!/usr/bin/env python3
"""يولّد فلاتر paths للـworkflows من خريطة الملكية، فيكون ownership.json المصدر الوحيد لما يشغّل أي دورة بناء/اختبار.

  python3 scripts/ownership/workflow_paths.py --check   يقارن الكتل الموجودة في الـworkflows بالمولَّدة (يفشل عند الاختلاف)
  python3 scripts/ownership/workflow_paths.py --write   يعيد كتابة الكتل بين علامتي BEGIN/END

الدورات:
  alyssum-deploy  : ما يغيّر مخرجات alyssumdz.com (publish_on يتضمّن alyssum) + أدوات البناء.
  sabyor-tests    : كل ما يملكه sabyor + أدوات الملكية.
  engine-tests    : كل شيء ما عدا ما يملكه sabyor وحده (تغيير SABYOR فقط لا يشغّل اختبارات ALYSSUM/المحرّك) + أدوات الملكية.
دلالة GitHub: القائمة تُقيَّم بالترتيب؛ النمط المسبوق بـ! ينفي ما طابقه سابقاً؛ والأخير المطابق يحسم.
"""
import re, sys, os
from functools import lru_cache
sys.path.insert(0, os.path.dirname(__file__))
import lib

TOOLING_COMMON = ["scripts/ownership/**"]
CFG = {
    "alyssum-deploy": {"file": ".github/workflows/alyssum-pages.yml", "event": "push", "indent": "    ",
                       "tooling": TOOLING_COMMON + ["scripts/build-alyssum-site.py", ".github/workflows/alyssum-pages.yml"]},
    "sabyor-tests": {"file": ".github/workflows/sabyor-tests.yml", "event": "push", "indent": "    ",
                     "tooling": TOOLING_COMMON + [".github/workflows/sabyor-tests.yml"]},
    "sabyor-tests-pr": {"file": ".github/workflows/sabyor-tests.yml", "event": "pull_request", "indent": "    ",
                        "tooling": TOOLING_COMMON + [".github/workflows/sabyor-tests.yml"]},
    "engine-tests": {"file": ".github/workflows/tests.yml", "event": "push", "indent": "    ",
                     "tooling": TOOLING_COMMON + [".github/workflows/tests.yml"]},
    "engine-tests-pr": {"file": ".github/workflows/tests.yml", "event": "pull_request", "indent": "    ",
                        "tooling": TOOLING_COMMON + [".github/workflows/tests.yml"]},
}


def selection(name, cls):
    """يعيد (included:set) = الملفات التي يجب أن تشغّل الدورة."""
    base = name.replace("-pr", "")
    allp = set(cls)
    if base == "alyssum-deploy":
        return {p for p, (o, pub, _) in cls.items() if "alyssum" in pub}
    if base == "sabyor-tests":
        return {p for p, (o, pub, _) in cls.items() if o == "sabyor"}
    if base == "engine-tests":
        return {p for p, (o, pub, _) in cls.items() if o != "sabyor"}
    raise KeyError(name)


@lru_cache(maxsize=None)
def _glob_to_re(pat):
    out, i = "", 0
    while i < len(pat):
        c = pat[i]
        if pat.startswith("**", i):
            out += ".*"; i += 2
            if pat[i:i + 1] == "/":
                i += 1; out = out[:-2] + "(?:.*/)?"
        elif c == "*":
            out += "[^/]*"; i += 1
        elif c == "?":
            out += "[^/]"; i += 1
        else:
            out += re.escape(c); i += 1
    return re.compile("^" + out + "$")


def evaluate(patterns, path):
    hit = False
    for pat in patterns:
        neg = pat.startswith("!")
        rx = _glob_to_re(pat[1:] if neg else pat)
        if rx.match(path):
            hit = not neg
    return hit


def build_patterns(included, all_files, tooling):
    """['**', '!dir/**', 'file', ...]: يستثني المجلدات غير المشمولة ويعيد إدراج الملفات المشمولة داخلها."""
    files = sorted(all_files)
    tree = {}
    for p in files:
        parts = p.split("/")
        for i in range(1, len(parts)):
            tree.setdefault("/".join(parts[:i]), []).append(p)
    pats = ["**"]

    def walk(d, children):
        """أقل قائمة أنماط تنفي غير المشمول داخل d: إما نفي d كاملاً مع إعادة إدراج المشمول، أو النزول إلى المجلدات الفرعية (يُفضَّل النزول عند التعادل لثبات القائمة أمام ملفات جديدة)."""
        inc = [f for f in children if f in included]
        exc = [f for f in children if f not in included]
        if not exc:
            return []
        if not inc:
            return [f"!{d}/**"]
        a = [f"!{d}/**"] + inc
        direct = [f for f in children if "/" not in f[len(d) + 1:]]
        b = [f"!{f}" for f in direct if f not in included]
        for sd in sorted({f"{d}/{f[len(d) + 1:].split('/')[0]}" for f in children if "/" in f[len(d) + 1:]}):
            b += walk(sd, tree[sd])
        return b if len(b) <= len(a) else a

    for f in [f for f in files if "/" not in f]:
        if f not in included:
            pats.append(f"!{f}")
    for t in sorted({f.split("/")[0] for f in files if "/" in f}):
        pats.extend(walk(t, tree[t]))
    pats.extend(tooling)
    positive = lib.maximal_dirs(included, files) + list(tooling)
    return positive if len(positive) < len(pats) else pats


def generate(name, files=None):
    files = lib.tracked_files() if files is None else files
    cls, _ = lib.classify_all(files)
    inc = selection(name, cls)
    return build_patterns(inc, set(cls), CFG[name]["tooling"]), inc, cls


def block(name, pats):
    ind = CFG[name]["indent"]
    body = "\n".join(f"{ind}  - \"{p}\"" for p in pats)
    return f"{ind}# BEGIN ownership-paths:{name} (مولَّد من scripts/ownership/ownership.json — لا تعدّله يدوياً)\n{ind}paths:\n{body}\n{ind}# END ownership-paths:{name}"


def _rx(name):
    return re.compile(r"[ ]*# BEGIN ownership-paths:%s[^\n]*\n.*?# END ownership-paths:%s" % (re.escape(name), re.escape(name)), re.S)


def current(name):
    t = (lib.ROOT / CFG[name]["file"]).read_text(encoding="utf-8")
    m = _rx(name).search(t)
    return t, m


def check():
    bad = []
    for name in CFG:
        pats, inc, cls = generate(name)
        t, m = current(name)
        if not m:
            bad.append((name, "الكتلة غير موجودة")); continue
        if m.group(0) != block(name, pats):
            bad.append((name, "الكتلة لا تطابق المولَّدة (شغّل --write)"))
    return bad


def write():
    for name in CFG:
        pats, inc, cls = generate(name)
        t, m = current(name)
        if not m:
            continue
        p = lib.ROOT / CFG[name]["file"]
        p.write_text(t[:m.start()] + block(name, pats) + t[m.end():], encoding="utf-8")


if __name__ == "__main__":
    if "--write" in sys.argv:
        write(); print("written")
    else:
        b = check()
        for n, why in b: print("✗", n, why)
        for name in CFG:
            pats, _, _ = generate(name); print(f"{name:18s} {len(pats)} نمطاً")
        sys.exit(1 if b else 0)
