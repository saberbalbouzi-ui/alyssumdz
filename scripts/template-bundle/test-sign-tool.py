#!/usr/bin/env python3
"""يختبر sign-template.py: keygen (0600، لا استبدال)، sign (يُنتج signed.json يقبله fetch)، assemble بتوقيع صحيح/خاطئ، latest لا يتراجع."""
import hashlib, json, os, pathlib, stat, subprocess, sys, tempfile, zipfile
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts/sabyor/templates")); import tplchan as T
S = ROOT / "scripts/template-bundle/sign-template.py"; F = ROOT / "scripts/sabyor/templates/fetch-template.py"
ok = bad = 0
def check(n, c):
    global ok, bad
    ok += bool(c); bad += (not c); print(("✓ " if c else "✗ ") + n)
def sh(*a): return subprocess.run([sys.executable, *map(str, a)], capture_output=True, text=True)
def mkver(chan, ver):
    d = chan / ver; d.mkdir(parents=True)
    with zipfile.ZipFile(d / "template.zip", "w") as z:
        zi = zipfile.ZipInfo("a.txt", (2026, 1, 1, 0, 0, 0)); zi.external_attr = 0o644 << 16; z.writestr(zi, ver.encode())
    zb = (d / "template.zip").read_bytes()
    m = {"channel": T.CHANNEL, "version": ver, "sha256": hashlib.sha256(zb).hexdigest(), "size": len(zb), "url": ver + "/template.zip", "files": 1,
         "tree_sha256": T.tree_hash({"a.txt": hashlib.sha256(ver.encode()).hexdigest()}), "source_commit": "", "kinds": [], "released": "", "notes": ""}
    (d / "manifest.json").write_text(T.canon(m), encoding="utf-8"); return m
with tempfile.TemporaryDirectory() as t:
    t = pathlib.Path(t); key = t / "k.key"; chan = t / "chan"; chan.mkdir()
    r = sh(S, "keygen", "--out", key); check("keygen ينجح ويطبع المفتاح العام فقط", r.returncode == 0 and "BEGIN PUBLIC KEY" in r.stdout and "PRIVATE" not in r.stdout)
    check("المفتاح الخاص بأذونات 0600", stat.S_IMODE(key.stat().st_mode) == 0o600)
    check("keygen لا يستبدل مفتاحاً موجوداً", sh(S, "keygen", "--out", key).returncode != 0)
    (chan / "pubkey.pem").write_bytes((t / "k.key.pub.pem").read_bytes())
    m1 = mkver(chan, "1.0.0"); r = sh(S, "sign", "--key", key, "--dir", chan / "1.0.0", "--latest"); check("sign ينجح ويكتب signed.json وlatest.json", r.returncode == 0 and (chan / "1.0.0/signed.json").is_file() and (chan / "latest.json").is_file())
    (chan / "pin.json").write_text(json.dumps({"version": "1.0.0", "trusted": {"1.0.0": m1["sha256"]}}))
    r = sh(F, "--channel", chan, "--out", t / "out"); check("إصدار موقَّع بالأداة يقبله fetch-template", r.returncode == 0)
    sig = json.loads((chan / "1.0.0/signed.json").read_text())["sig"]; (chan / "1.0.0/signed.json").unlink()
    r = sh(S, "assemble", "--sig", sig, "--dir", chan / "1.0.0", "--pubkey", chan / "pubkey.pem"); check("assemble بتوقيع صحيح (بلا مفتاح خاص) ينجح", r.returncode == 0 and (chan / "1.0.0/signed.json").is_file())
    (chan / "1.0.0/signed.json").unlink(); bad_sig = ("A" * 86) + "=="
    r = sh(S, "assemble", "--sig", bad_sig, "--dir", chan / "1.0.0", "--pubkey", chan / "pubkey.pem"); check("assemble بتوقيع خاطئ يُرفض ولا يكتب شيئاً", r.returncode != 0 and not (chan / "1.0.0/signed.json").exists())
    mkver(chan, "1.1.0"); sh(S, "sign", "--key", key, "--dir", chan / "1.1.0", "--latest"); lv = lambda: json.loads(json.loads((chan / "latest.json").read_text())["manifest"])["version"]
    check("latest.json يتقدّم إلى 1.1.0", lv() == "1.1.0")
    r = sh(S, "sign", "--key", key, "--dir", chan / "1.0.0", "--latest"); check("latest.json لا يتراجع إلى 1.0.0", r.returncode != 0 and lv() == "1.1.0")
    d = chan / "1.0.0"; mt = json.loads((d / "manifest.json").read_text()); mt["channel"] = "other"; (d / "manifest.json").write_text(T.canon(mt))
    check("manifest لقناة أخرى لا يُوقَّع", sh(S, "sign", "--key", key, "--dir", d).returncode != 0)
print("PASS=%d FAIL=%d" % (ok, bad)); sys.exit(1 if bad else 0)
