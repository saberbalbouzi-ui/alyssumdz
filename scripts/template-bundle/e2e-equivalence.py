#!/usr/bin/env python3
"""اختبار تكافؤ شامل (بطيء ~3 دقائق): يبني الحزمة → يوقّعها بمفتاح مؤقت → يستهلكها بـfetch-template.py → يولّد المواقع الأربعة من الشجرة المستخرجة
ويقارنها بتوليدها مباشرة من شجرة ALYSSUMDZ. المقبول فقط: فروق معروفة ومعدودة (المفتاح العام القديم، رموز عشوائية). أي فرق آخر = فشل.
  python3 scripts/template-bundle/e2e-equivalence.py [--keep]"""
import filecmp, hashlib, json, os, pathlib, re, shutil, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts" / "sabyor" / "templates"))
import tplchan as T
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
OLD_KEY = "sb_publishable_1ZtNDbkZ0uLFEdJeGkX0mw_zwXVI59h"
KINDS = ("web", "physical", "digital", "ask")
W = "dist/_e2e"
shutil.rmtree(ROOT / W, ignore_errors=True)
def run(cmd, cwd=ROOT):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if r.returncode: sys.exit("❌ فشل: %s\n%s" % (" ".join(map(str, cmd))[:160], (r.stdout + r.stderr)[-500:]))
    return r.stdout
run([sys.executable, "scripts/template-bundle/build-template-bundle.py", "--version", "9.9.9", "--out", W + "/chan", "--allow-dirty"])
k = ec.generate_private_key(ec.SECP256R1()); chan = ROOT / W / "chan"
(chan / "pubkey.pem").write_bytes(k.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo))
mt = (chan / "9.9.9/manifest.json").read_text(encoding="utf-8"); (chan / "9.9.9/signed.json").write_text(json.dumps({"manifest": mt, "sig": T.sign(k, mt)}))
(chan / "pin.json").write_text(json.dumps({"version": "9.9.9", "trusted": {"9.9.9": json.loads(mt)["sha256"]}}))
run([sys.executable, "scripts/sabyor/templates/fetch-template.py", "--channel", W + "/chan", "--out", W + "/tpl"])
bad = 0; RAND = re.compile(rb"[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}|\$2y\$10\$[./A-Za-z0-9]{53}")   # رمز التثبيت وbcrypt عشوائيان لكل توليد
# فرق مقصود وحيد في الملفات: ملف owner_only يتيم يتسرّب من التوليد المباشر ولا يُشحن في الحزمة (لا يشير إليه أي ملف عميل؛ صفحته product-packs-admin.html مستبعدة أصلاً)
ONLY_DIRECT_OK = {"assets/js/packs-admin.js"}
for kind in KINDS:
    a = ["--target", "php", "--name", "E2E", "--wa", "213000000000", "--kind", kind]
    run([sys.executable, "scripts/make-template.py", *a, "--out", W + "/direct_" + kind])
    run([sys.executable, "scripts/make-template.py", *a, "--out", W + "/bundle_" + kind], cwd=ROOT / W / "tpl")
    d, b = ROOT / W / ("direct_" + kind), ROOT / W / "tpl" / W / ("bundle_" + kind)
    df = {str(p.relative_to(d)) for p in d.rglob("*") if p.is_file()}; bf = {str(p.relative_to(b)) for p in b.rglob("*") if p.is_file()}
    diffs = []
    for f in sorted(df | bf):
        if f in ONLY_DIRECT_OK and f in df and f not in bf: continue
        if f not in df or f not in bf: diffs.append((f, "موجود في جهة واحدة")); continue
        x, y = (d / f).read_bytes(), (b / f).read_bytes()
        if x == y: continue
        x2, y2 = x.replace(OLD_KEY.encode(), b""), y                      # فرق مقصود: المفتاح العام القديم يُفرَّغ في الحزمة
        if x2 == y2 or RAND.sub(b"X", x2) == RAND.sub(b"X", y2): continue
        diffs.append((f, "محتوى مختلف"))
        if (os.access(d / f, os.X_OK)) != (os.access(b / f, os.X_OK)): diffs.append((f, "بت التنفيذ"))
    print(("✓" if not diffs else "✗"), kind, "ملفات=%d" % len(df), "فروق غير مبرَّرة=%d" % len(diffs))
    for f, why in diffs[:12]: print("    ", f, "—", why)
    bad += bool(diffs)
if "--keep" not in sys.argv: shutil.rmtree(ROOT / W, ignore_errors=True)
sys.exit(1 if bad else 0)
