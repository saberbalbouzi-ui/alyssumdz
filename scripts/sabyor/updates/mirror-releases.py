#!/usr/bin/env python3
"""يعكس قناة التحديث releases/ من مستودع alyssumdz إلى هذا المستودع بعد التحقق (يفشل مغلقاً عند أي شك):
  python3 scripts/sabyor/updates/mirror-releases.py --src <releases المصدر> --dst releases
1) pubkey.pem في المصدر مطابق لما هو مثبّت هنا (لا نثق بمفتاح يأتي من المصدر نفسه).
2) توقيع latest.json صحيح (ECDSA P-256 SHA-256، توقيع WebCrypto خام r||s) على نص manifest.
3) update.zip لكل إصدار يطابق sha256 وsize في manifest.json.
4) إضافي فقط: لا حذف، ولا استبدال إصدار موجود بمحتوى مختلف، ولا تراجع في latest.json."""
import argparse, base64, hashlib, json, pathlib, re, shutil, sys
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

VER = re.compile(r"\d+\.\d+\.\d+")
key = lambda v: tuple(int(x) for x in v.split("."))
def die(m): sys.exit("❌ " + m)

ap = argparse.ArgumentParser(); ap.add_argument("--src", required=True); ap.add_argument("--dst", default="releases")
a = ap.parse_args(); src, dst = pathlib.Path(a.src), pathlib.Path(a.dst)
if not (dst / "pubkey.pem").exists(): die("المفتاح العام المثبّت غير موجود في الوجهة")
if (src / "pubkey.pem").read_bytes() != (dst / "pubkey.pem").read_bytes(): die("pubkey.pem في المصدر يختلف عن المثبّت هنا — توقّف")
pub = serialization.load_pem_public_key((dst / "pubkey.pem").read_bytes())

def check_version(d):
    m = json.loads((d / "manifest.json").read_text(encoding="utf-8")); z = (d / "update.zip").read_bytes()
    if m.get("version") != d.name or hashlib.sha256(z).hexdigest() != m.get("sha256") or len(z) != m.get("size"): die(f"الإصدار {d.name}: update.zip لا يطابق manifest")

added = []
for d in sorted((p for p in src.iterdir() if p.is_dir() and VER.fullmatch(p.name)), key=lambda p: key(p.name)):
    for f in ("manifest.json", "update.zip"):
        if not (d / f).is_file(): die(f"الإصدار {d.name}: ينقصه {f}")
    check_version(d); t = dst / d.name
    if t.exists():
        for f in ("manifest.json", "update.zip"):
            if not (t / f).is_file() or (t / f).read_bytes() != (d / f).read_bytes(): die(f"الإصدار {d.name} موجود هنا بمحتوى مختلف (غير قابل للتعديل)")
    else:
        shutil.copytree(d, t); added.append(d.name)

lj = src / "latest.json"
if lj.exists():
    j = json.loads(lj.read_text(encoding="utf-8")); raw = base64.b64decode(j["sig"], validate=True)
    if len(raw) != 64: die("توقيع latest.json بطول غير متوقع")
    try: pub.verify(encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")), j["manifest"].encode("utf-8"), ec.ECDSA(hashes.SHA256()))
    except InvalidSignature: die("توقيع latest.json غير صالح")
    m = json.loads(j["manifest"]); v = m.get("version", "")
    if not VER.fullmatch(v) or not (dst / v / "update.zip").is_file(): die(f"latest.json يشير لإصدار {v} غير موجود/غير صالح")
    if hashlib.sha256((dst / v / "update.zip").read_bytes()).hexdigest() != m["sha256"]: die("latest.json: sha256 لا يطابق update.zip")
    cur = dst / "latest.json"
    if cur.exists():
        cv = json.loads(json.loads(cur.read_text(encoding="utf-8"))["manifest"])["version"]
        if key(v) < key(cv): die(f"latest.json يتراجع من {cv} إلى {v} — مرفوض")
    if not cur.exists() or cur.read_bytes() != lj.read_bytes(): shutil.copyfile(lj, cur); added.append("latest.json=" + v)
print("✅ لا جديد" if not added else "✅ عُكس: " + ", ".join(added))
