#!/usr/bin/env python3
"""يختبر mirror-releases.py بمفتاح مؤقت: قبول سليم، ورفض (توقيع مزوَّر، zip معدَّل، مفتاح مختلف، تراجع، تعديل إصدار موجود)."""
import base64, hashlib, json, pathlib, shutil, subprocess, sys, tempfile
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
S = pathlib.Path(__file__).with_name("mirror-releases.py"); ok = bad = 0
def key(): return ec.generate_private_key(ec.SECP256R1())
def pem(k): return k.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
def mk(root, k, ver, body=b"x" * 200, latest=True):
    d = root / ver; d.mkdir(parents=True, exist_ok=True); (d / "update.zip").write_bytes(body)
    m = {"version": ver, "sha256": hashlib.sha256(body).hexdigest(), "size": len(body), "url": ver + "/update.zip"}
    (d / "manifest.json").write_text(json.dumps(m, sort_keys=True)); (root / "pubkey.pem").write_bytes(pem(k))
    if latest:
        t = json.dumps(m, sort_keys=True, separators=(",", ":")); r, s = decode_dss_signature(k.sign(t.encode(), ec.ECDSA(hashes.SHA256())))
        (root / "latest.json").write_text(json.dumps({"manifest": t, "sig": base64.b64encode(r.to_bytes(32, "big") + s.to_bytes(32, "big")).decode()}))
def run(src, dst): return subprocess.run([sys.executable, str(S), "--src", str(src), "--dst", str(dst)], capture_output=True, text=True)
def expect(name, r, want_ok):
    global ok, bad
    good = (r.returncode == 0) == want_ok; ok += good; bad += not good
    print(("✓ " if good else "✗ ") + name + ("" if good else "  ← " + (r.stdout + r.stderr).strip()[:160]))
with tempfile.TemporaryDirectory() as T:
    T = pathlib.Path(T); k = key()
    def fresh(n):
        s, d = T / (n + "-s"), T / (n + "-d"); s.mkdir(); d.mkdir(); (d / "pubkey.pem").write_bytes(pem(k)); return s, d
    s, d = fresh("a"); mk(s, k, "1.0.0"); expect("إصدار سليم يُعكس", run(s, d), True)
    expect("إعادة التشغيل بلا تغيير", run(s, d), True); assert (d / "latest.json").exists()
    mk(s, k, "1.0.1"); expect("إصدار أحدث يُعكس", run(s, d), True)
    s2, d2 = fresh("b"); mk(s2, key(), "1.0.0"); expect("مفتاح عام مختلف في المصدر يُرفض", run(s2, d2), False)
    s3, d3 = fresh("c"); mk(s3, k, "1.0.0"); lj = json.loads((s3 / "latest.json").read_text()); lj["sig"] = base64.b64encode(b"\x01" * 64).decode(); (s3 / "latest.json").write_text(json.dumps(lj)); expect("توقيع مزوَّر يُرفض", run(s3, d3), False)
    s4, d4 = fresh("d"); mk(s4, k, "1.0.0"); (s4 / "1.0.0" / "update.zip").write_bytes(b"y" * 200); expect("zip معدَّل يُرفض", run(s4, d4), False)
    s5, d5 = fresh("e"); mk(s5, k, "1.0.0"); run(s5, d5); (d5 / "1.0.0" / "update.zip").write_bytes(b"z" * 200); expect("إصدار موجود بمحتوى مختلف يُرفض", run(s5, d5), False)
    s6, d6 = fresh("f"); mk(s6, k, "1.0.1"); run(s6, d6); s7 = T / "g-s"; s7.mkdir(); mk(s7, k, "1.0.0"); expect("تراجع latest.json يُرفض", run(s7, d6), False)
print(f"PASS={ok} FAIL={bad}"); sys.exit(1 if bad else 0)
