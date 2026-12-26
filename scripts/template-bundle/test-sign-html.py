#!/usr/bin/env python3
"""يختبر sign.html (توقيع المالك في المتصفح بلا Python): التوقيع الناتج يتحقق به tplchan، ونص مختلف يُرفض، وmanifest لقناة أخرى يُرفض داخل الصفحة."""
import os, pathlib, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts/sabyor/templates")); import tplchan as T
ok = bad = 0
def check(n, c):
    global ok, bad
    ok += bool(c); bad += (not c); print(("✓ " if c else "✗ ") + n)
env = dict(os.environ); env.setdefault("NODE_PATH", "/opt/node-tools/node_modules")
with tempfile.TemporaryDirectory() as t:
    t = pathlib.Path(t)
    m = {"channel": T.CHANNEL, "version": "1.0.0", "sha256": "a" * 64, "size": 1, "url": "1.0.0/template.zip", "files": 1, "tree_sha256": "b" * 64, "source_commit": "", "kinds": [], "released": "", "notes": "تجربة"}
    text = T.canon(m); (t / "manifest.json").write_text(text, encoding="utf-8")
    r = subprocess.run(["node", str(ROOT / "scripts/template-bundle/test-sign-html.js"), str(t)], capture_output=True, text=True, env=env, timeout=120)
    check("الصفحة تعمل بلا أخطاء (مفتاح ثم توقيع)", r.returncode == 0 and (t / "errs.txt").read_text() == "")
    if r.returncode == 0:
        pub = T.load_pub((t / "pub.pem").read_bytes()); sig = (t / "sig.txt").read_text().strip()
        try: T.verify_sig(pub, text, sig); good = True
        except T.ChannelError: good = False
        check("توقيع المتصفح يتحقق به tplchan بالمفتاح العام المُصدَّر", good)
        try: T.verify_sig(pub, text + " ", sig); diff = False
        except T.ChannelError: diff = True
        check("نص مختلف عن الموقَّع يُرفض", diff)
        check("الصفحة ترفض manifest لقناة أخرى", "sabyor-template" in (t / "reject.txt").read_text())
        check("المفتاح الخاص المنزَّل PKCS8 PEM", (t / "k.pem").read_text().startswith("-----BEGIN PRIVATE KEY-----"))
    else: print(r.stdout[-300:], r.stderr[-300:])
print("PASS=%d FAIL=%d" % (ok, bad)); sys.exit(1 if bad else 0)
