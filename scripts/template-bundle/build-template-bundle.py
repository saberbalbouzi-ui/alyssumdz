#!/usr/bin/env python3
"""يبني حزمة القالب لنشر SABYOR (M4) من شجرة المتجر في ALYSSUMDZ — غير موقَّعة (التوقيع بمفتاح المالك خارج المستودع، sign-template.py).

  python3 scripts/template-bundle/build-template-bundle.py --version 1.0.0 [--notes "..."] [--out template-releases] [--allow-dirty]
                                                             [--saas-url https://<ref>.supabase.co --saas-key sb_publishable_…]

مجموعة الملفات تُستخرج بتتبّع **فعلي**: يُشغَّل make-template.py للأنواع الأربعة وتُجمَّع كل ملفات المستودع التي قرأها (ما لا يقرؤه لا يدخل).
ثم: استبعاد owner_only، تعقيم ما يخصّ ALYSSUM تشغيلياً (config.js ومعرّف المشروع/المفتاح العام القديم)، فحص أسرار وآثار تشغيلية (يفشل البناء عند أي إصابة)،
وتغليف حتمي (ترتيب/تواريخ/أذونات ثابتة). لا يكتب إلا template-releases/<الإصدار>/ (manifest.json + template.zip)، ولا يمسّ releases/ (قناة تحديث العملاء) ولا الموقع.
"""
import argparse, datetime, hashlib, json, os, pathlib, re, shutil, subprocess, sys, tempfile, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts" / "sabyor" / "templates"))
import tplchan as T

KINDS = ("web", "physical", "digital", "ask")
OLD_REF, OLD_KEY = "qvdaiundlkfbmjlummni", "sb_publishable_1ZtNDbkZ0uLFEdJeGkX0mw_zwXVI59h"
NEUTRAL_SITE = 'SITE: {\n    name: "Site",\n    domain: "example.com",\n    waNumber: "213550000000",\n    instagram: "",\n    repoOwner: "",\n    repoName: "",\n  },'
HOOK = '''import sys, os
LOG, ROOT = os.environ.get("TRACE_LOG"), os.environ.get("TRACE_ROOT")
def hook(ev, args):
    if ev == "open" and LOG and args and isinstance(args[0], (str, bytes, os.PathLike)):
        p = os.fsdecode(args[0]); mode = args[1] if len(args) > 1 else None
        if p.startswith(ROOT) and (mode is None or str(mode).startswith("r")):
            with open(LOG, "a") as f: f.write(p + "\\n")
if LOG: sys.addaudithook(hook)
'''
# أنماط أسرار وآثار تشغيلية: أي إصابة تُفشل البناء (لا استثناءات صامتة)
SECRET = [
    (r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "مفتاح خاص"), (r"sb_secret_[A-Za-z0-9_-]{10,}", "مفتاح Supabase السري"),
    (r"gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}", "رمز GitHub"), (r"AKIA[0-9A-Z]{16}", "مفتاح AWS"),
    (r"xox[abprs]-[A-Za-z0-9-]{10,}", "رمز Slack"), (r"sk-ant-[A-Za-z0-9_-]{20,}", "مفتاح Anthropic"),
    (r"(?:SERVICE_KEY|ADMIN_TOKEN|PLATFORM_SECRET|APP_ENCRYPTION_KEY|RELAY_SECRET|HUB_KEY)\s*[:=]\s*[\"'][A-Za-z0-9._-]{24,}[\"']", "قيمة سرّ مضمَّنة"),
    (r"pk_pub_[0-9a-f]{40}", "مفتاح منصة API خاص بأليسوم"), (r"script\.google\.com/macros/s/AKfy[A-Za-z0-9_-]{20,}", "رابط Apps Script خاص بأليسوم"),
    (OLD_REF, "معرّف مشروع ALYSSUMDZ"), (re.escape(OLD_KEY), "المفتاح العام لمشروع ALYSSUMDZ"),
]
JWT = re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}")


# أداة التوليد نفسها تحمل معرّف المشروع القديم كنمط (scrub + فحص تسرّب)؛ تعقيمها يُبطل عملها فتُستثنى من التعقيم وتُسمَح فيها هذه الإصابة وحدها.
KEEP_AS_IS = {"scripts/make-template.py": {"معرّف مشروع ALYSSUMDZ"}}


def die(m):
    sys.exit("❌ " + m)


def git(*a):
    return subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True).stdout


def owner_only():
    d = json.loads((ROOT / "shared-files.json").read_text(encoding="utf-8")).get("owner_only", {}).get("files", [])
    ex = {p for p in d if not p.endswith("/**")}; pre = tuple(p[:-3] + "/" for p in d if p.endswith("/**"))
    return lambda rel: rel in ex or rel.startswith(pre)


def trace_files():
    """يشغّل make-template للأنواع الأربعة بخطّاف تدقيق ويجمع ملفات المستودع (المتتبَّعة في git) التي قُرئت."""
    tracked = set(git("ls-files", "-z").split("\0"))
    used = set()
    with tempfile.TemporaryDirectory() as td:
        hk = pathlib.Path(td, "hook"); hk.mkdir(); (hk / "sitecustomize.py").write_text(HOOK, encoding="utf-8")
        for k in KINDS:
            log = pathlib.Path(td, "log-" + k); out = "dist/_tb_" + k
            shutil.rmtree(ROOT / out, ignore_errors=True)
            env = dict(os.environ, TRACE_LOG=str(log), TRACE_ROOT=str(ROOT) + os.sep, PYTHONPATH=str(hk))
            r = subprocess.run([sys.executable, "scripts/make-template.py", "--target", "php", "--out", out, "--name", "Bundle", "--wa", "213000000000", "--kind", k], cwd=ROOT, env=env, capture_output=True, text=True)
            shutil.rmtree(ROOT / out, ignore_errors=True)
            if r.returncode != 0:
                die("فشل make-template للنوع %s: %s" % (k, (r.stdout + r.stderr)[-300:]))
            for line in log.read_text(encoding="utf-8", errors="replace").splitlines():
                rel = os.path.relpath(line, ROOT).replace(os.sep, "/")
                if rel in tracked and not rel.startswith(("dist/", ".git/")):
                    used.add(rel)
    return sorted(used)


def sanitize(rel, data, saas_url="", saas_key=""):
    """تعقيم ما يخصّ ALYSSUM تشغيلياً بنفس صيغ make-template (فلا يتغيّر ناتجه) — النص فقط."""
    if rel in KEEP_AS_IS:
        return data
    try:
        t = data.decode("utf-8")
    except UnicodeDecodeError:
        return data
    if rel == "assets/js/config.js":
        t = re.sub(r"^\s*SELLER:.*\n", "", t, flags=re.M)
        t = re.sub(r"SITE:\s*\{.*?\n  \},", lambda m: NEUTRAL_SITE, t, flags=re.S)
        t = re.sub(r'SUPPORT_WA:\s*"[^"]*"', 'SUPPORT_WA: "213550000000"', t)
        t = re.sub(r'PLATFORM_DOMAIN:\s*"[^"]*"', 'PLATFORM_DOMAIN: "example.com"', t)
        t = re.sub(r'PLATFORM_(?:URL|CART_KEY|ORDER_KEY|TRYON_KEY):\s*"[^"]*",?\s*', "", t)
        for k in ("API_URL", "SUPABASE_URL", "SUPABASE_ANON_KEY", "HUB_SITE"):
            t = re.sub(k + r':\s*"[^"]*"', k + ': ""', t)
        if saas_url:
            t = re.sub(r'SAAS_URL:\s*"[^"]*"', lambda m: 'SAAS_URL: "%s"' % saas_url, t)
    t = t.replace(OLD_REF, "YOUR_PROJECT_REF")                 # مثل scrub في make-template تماماً
    t = t.replace(OLD_KEY, saas_key)                            # المفتاح العام القديم: يُستبدل بمفتاح منصة SABYOR (أو يُفرَّغ)
    return t.encode("utf-8")


def scan(rel, data):
    """أسرار/آثار تشغيلية في ملف نصي؛ يرجع قائمة (ملف، نوع)."""
    t = data.decode("utf-8", errors="ignore"); hits = []
    for pat, what in SECRET:
        if re.search(pat, t) and what not in KEEP_AS_IS.get(rel, ()): hits.append((rel, what))
    for m in JWT.finditer(t):
        try:
            import base64
            pl = json.loads(base64.urlsafe_b64decode(m.group(1) + "=" * (-len(m.group(1)) % 4)))
            if isinstance(pl, dict) and pl.get("role") in ("service_role", "supabase_admin"): hits.append((rel, "JWT بدور service_role"))
        except Exception:
            pass
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True); ap.add_argument("--notes", default=""); ap.add_argument("--out", default="template-releases")
    ap.add_argument("--allow-dirty", action="store_true"); ap.add_argument("--saas-url", default=""); ap.add_argument("--saas-key", default="")
    a = ap.parse_args()
    if not T.VER.fullmatch(a.version): die("رقم الإصدار x.y.z")
    if bool(a.saas_url) != bool(a.saas_key): die("--saas-url و--saas-key معاً أو لا شيء")
    if a.saas_url and not re.fullmatch(r"https://[a-z0-9]{20}\.supabase\.co", a.saas_url): die("--saas-url ليس رابط مشروع Supabase")
    if a.saas_key and not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]{20,}", a.saas_key): die("--saas-key يجب أن يكون المفتاح العام (sb_publishable_…) لا السري")
    out = ROOT / a.out; commit = git("rev-parse", "HEAD").strip()
    dirty = [l for l in git("status", "--porcelain", "--untracked-files=no").splitlines() if l.strip()]
    if dirty and not a.allow_dirty: die("الشجرة فيها تعديلات غير مودَعة (%d) — أودعها أو استعمل --allow-dirty للتجربة فقط" % len(dirty))
    ex = sorted(d.name for d in out.iterdir() if d.is_dir() and T.VER.fullmatch(d.name)) if out.is_dir() else []
    if (out / a.version).exists(): die("الإصدار %s موجود (غير قابل للتعديل)" % a.version)
    if ex and T.vkey(a.version) <= T.vkey(max(ex, key=T.vkey)): die("الإصدار %s ليس أحدث من %s" % (a.version, max(ex, key=T.vkey)))
    is_owner = owner_only()
    used = trace_files(); skipped = [r for r in used if is_owner(r)]; files = [r for r in used if not is_owner(r)]
    data, hits = {}, []
    for rel in files:
        b = sanitize(rel, (ROOT / rel).read_bytes(), a.saas_url, a.saas_key); data[rel] = b; hits += scan(rel, b)
    if hits:
        die("فحص الأسرار/الآثار التشغيلية فشل:\n  " + "\n  ".join("%s — %s" % h for h in hits[:20]))
    d = out / a.version; d.mkdir(parents=True)
    zp = d / "template.zip"
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in sorted(data):
            zi = zipfile.ZipInfo(rel, (2026, 1, 1, 0, 0, 0)); zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = (0o755 if os.access(ROOT / rel, os.X_OK) else 0o644) << 16; z.writestr(zi, data[rel])
    zb = zp.read_bytes()
    m = {"channel": T.CHANNEL, "version": a.version, "sha256": hashlib.sha256(zb).hexdigest(), "size": len(zb), "url": a.version + "/template.zip", "files": len(data),
         "tree_sha256": T.tree_hash({r: hashlib.sha256(b).hexdigest() for r, b in data.items()}), "source_commit": commit, "kinds": list(KINDS),
         "released": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "notes": a.notes[:2000]}
    (d / "manifest.json").write_text(T.canon(m), encoding="utf-8")
    print("✅ حزمة القالب %s: %d ملفاً (استُبعد owner_only: %d)، %d بايت" % (a.version, len(data), len(skipped), len(zb)))
    print("   sha256=%s\n   tree=%s\n   source=%s%s" % (m["sha256"], m["tree_sha256"], commit[:12], "  (شجرة غير نظيفة!)" if dirty else ""))
    print("   saas: %s" % (a.saas_url or "بلا تجاوز (معرّف مؤقت YOUR_PROJECT_REF والمفتاح فارغ)"))
    print("   التالي: وقّع manifest.json بمفتاحك الخاص (sign-template.py) ثم أودع template-releases/%s/" % a.version)


if __name__ == "__main__":
    main()
