#!/usr/bin/env python3
"""M4: تبديل مشروع Supabase الذي تقرؤه واجهات المنصة (SABYOR) من ALYSSUMDZ إلى مشروع sabyor المستقل.

لا يلمس شيئاً خارج القائمة المسموحة (ملفات المنصة فقط). المفتاح المستعمل علني (publishable) فلا أسرار هنا.
  python3 scripts/sabyor/m4/switch-supabase.py            # تقرير فقط (dry-run)
  python3 scripts/sabyor/m4/switch-supabase.py --apply    # تطبيق
  python3 scripts/sabyor/m4/switch-supabase.py --rollback # عكس التطبيق
  --root DIR لتجربة على نسخة؛ --json لإخراج آلي.
قرار المالك: لا يُشغَّل --apply على الشجرة الفعلية قبل اجتياز بوابة M4 (docs/architecture/sabyor-gateway/M4-GATE.md)؛
لذلك يتطلب --apply الراية --gate-passed (على --root غير الحالي لا حاجة لها، لأنها نسخة اختبار).
الملفات خارج القائمة التي تحمل المرجع القديم تُسرد "للقرار اليدوي" ولا تُعدَّل (سجلات البيئات، المتجر، النسخ الاحتياطي...).
"""
import argparse, json, os, re, sys

OLD_REF = "qvdaiundlkfbmjlummni"
NEW_REF = "qsbhblhzhjbyufnzqhqo"
NEW_KEY = "sb_publishable_pJdDgr15GWNsvP1Tog5rCw_y6Ix5_Jm"  # علني (موجود في الواجهات أصلاً بحكم التصميم)
OLD_KEY_RE = re.compile(r"sb_publishable_1ZtNDb[A-Za-z0-9_-]*")

# القائمة المسموحة: واجهات المنصة وأدواتها فقط
ALLOW_PREFIX = ("lp/saber-digital-pro/",)
# عرض المتجر التجريبي يستدعي دوال المتجر (submit_order, track_*, validate_promo...) غير الموجودة في مشروع المنصة: يبقى على ALYSSUMDZ
DENY_PREFIX = ("lp/saber-digital-pro/demo/", "scripts/sabyor/demo/")
ALLOW_FILES = {
    "saas/config.js",
    "saas/app.js",
    "platform/sabyor-router/wrangler.toml",
    "platform/tools/publish-site.py",
    "platform/tools/resolve-site-kind.py",
    "platform/supabase/portal-core-postcheck.sh",
    "scripts/sabyor/core/config.py",
}
# استبدالات نصية إضافية لملف بعينه: في المشروع الجديد جداول saas_* في public لا في مخطط sabyor (Realtime)
EXTRA = {"saas/app.js": [('schema: "sabyor"', 'schema: "public"')]}
EXT = (".html", ".js", ".json", ".py", ".sh", ".toml", ".mjs")
SKIP_DIRS = {".git", "node_modules", "releases", "dist"}
# ملفات خارج القائمة نعرضها للقرار اليدوي إن حوت المرجع القديم (لا تُعدَّل آلياً)
MANUAL_NOTE = {
    "platform/tenancy/src/switch.mjs": "تعبير هوية المالك: يبقى (يضاف المشروع الجديد يدوياً إن لزم)",
    "platform/env/environments.json": "سجل البيئات: قرار معماري",
    "platform/api/src/env-registry.js": "مولَّد من environments.json",
    "platform/gateway/src/env-registry.js": "مولَّد من environments.json",
    ".github/workflows/backup.yml": "نسخ احتياطي لقاعدة ALYSSUMDZ: يبقى",
}


def walk(root):
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in SKIP_DIRS]
        for f in fn:
            if f.endswith(EXT):
                p = os.path.join(dp, f)
                yield os.path.relpath(p, root).replace(os.sep, "/"), p


def allowed(rel):
    return (rel in ALLOW_FILES or rel.startswith(ALLOW_PREFIX)) and not rel.startswith(DENY_PREFIX)


def read(p):
    try:
        return open(p, encoding="utf-8").read()
    except Exception:
        return None


def to_new(s, rel=""):
    for a, b in EXTRA.get(rel, []):
        s = s.replace(a, b)
    return OLD_KEY_RE.sub(NEW_KEY, s.replace(OLD_REF, NEW_REF))


def to_old_probe(s, rel=""):
    # للتراجع: نعيد المرجع القديم، أما المفتاح القديم فيُقرأ من --old-key (لم يُحفَظ هنا بقصد)
    for a, b in EXTRA.get(rel, []):
        s = s.replace(b, a)
    return s.replace(NEW_REF, OLD_REF)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--rollback", action="store_true")
    ap.add_argument("--old-key", default="", help="المفتاح العلني القديم للتراجع (يُنسخ من git)")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--gate-passed", action="store_true", help="إقرار بأن بوابة M4 اجتيزت (مطلوب لـ--apply على الشجرة الحالية)")
    a = ap.parse_args()
    root = os.path.abspath(a.root)
    if a.apply and os.path.realpath(root) == os.path.realpath(os.getcwd()) and not a.gate_passed:
        print("مرفوض: --apply على الشجرة الحالية يتطلب --gate-passed بعد اجتياز بوابة M4 (M4-GATE.md).", file=sys.stderr)
        return 3
    changed, manual, untouched_allowed = [], [], 0
    for rel, p in walk(root):
        s = read(p)
        if s is None:
            continue
        has_old = OLD_REF in s or OLD_KEY_RE.search(s) or any(x in s for x, _ in EXTRA.get(rel, []))
        has_new = NEW_REF in s or NEW_KEY in s or any(y in s for _, y in EXTRA.get(rel, []))
        if a.rollback:
            if allowed(rel) and has_new:
                if not a.old_key:
                    print("--rollback يحتاج --old-key (المفتاح العلني القديم؛ من git log -p أو الصفحات الحالية في ALYSSUMDZ)", file=sys.stderr)
                    return 2
                t = to_old_probe(s, rel).replace(NEW_KEY, a.old_key)
                changed.append(rel)
                if a.apply:
                    open(p, "w", encoding="utf-8").write(t)
            continue
        if not has_old:
            continue
        if allowed(rel):
            t = to_new(s, rel)
            if t != s:
                changed.append(rel)
                if a.apply:
                    open(p, "w", encoding="utf-8").write(t)
        else:
            manual.append((rel, MANUAL_NOTE.get(rel, "خارج نطاق المنصة (متجر/أدوات مشتركة): يُراجَع")))
    out = {"mode": "rollback" if a.rollback else "switch", "applied": bool(a.apply), "changed": len(changed), "manual": manual,
           "files": changed if len(changed) <= 12 else changed[:12] + [f"... +{len(changed) - 12}"]}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=1))
    else:
        print(("تطبيق" if a.apply else "تقرير فقط (dry-run)") + f" — ملفات {'تُعدَّل' if not a.apply else 'عُدِّلت'}: {len(changed)}")
        for f in out["files"]:
            print("  ", f)
        print(f"خارج القائمة (قرار يدوي): {len(manual)}")
        for r, n in manual:
            print("  ", r, "—", n)
    return 0


if __name__ == "__main__":
    sys.exit(main())
