#!/usr/bin/env python3
"""توقيع حزمة القالب بمفتاح المالك الخاص (خارج المستودع) — ECDSA P-256 + SHA-256 توقيع خام r||s (كقناة التحديث).

  keygen   --out ~/sabyor-template.key        ينشئ زوج مفاتيح: الخاص (0600، لا يُودَع ولا يُرسَل) + العام (.pub.pem) ويطبع العام
  sign     --key K --dir template-releases/1.0.0 [--latest]   يوقّع manifest.json ويكتب signed.json (وlatest.json عند --latest) ويطبع التوقيع (base64)
  assemble --sig B64 --dir template-releases/1.0.0 [--pubkey template-releases/pubkey.pem]   يركّب signed.json من توقيع جاهز بعد التحقق به من المفتاح العام (بلا مفتاح خاص)

التوقيع نفسه ليس سرّاً (يُنشر في signed.json): يمكن إرساله لمن يركّب الإصدار، أما الملف الخاص فلا يغادر جهازك أبداً."""
import argparse, json, os, pathlib, stat, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "sabyor" / "templates"))
import tplchan as T
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def die(m): sys.exit("❌ " + m)


def pub_pem(k): return k.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)


def manifest_text(d):
    f = d / "manifest.json"
    if not f.is_file(): die("manifest.json غير موجود في " + str(d))
    t = f.read_text(encoding="utf-8")
    try: m = json.loads(t)
    except Exception: die("manifest.json ليس JSON")
    if T.canon(m) != t: die("manifest.json غير قانوني")
    if m.get("channel") != T.CHANNEL or m.get("version") != d.name: die("manifest لا يطابق القناة/المجلد")
    return t


def write_latest(chan, signed):
    cur = chan / "latest.json"; v = json.loads(signed["manifest"])["version"]
    if cur.exists() and T.vkey(v) < T.vkey(json.loads(json.loads(cur.read_text(encoding="utf-8"))["manifest"])["version"]): die("latest.json لا يتراجع")
    cur.write_text(json.dumps(signed), encoding="utf-8")


ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest="cmd", required=True)
g = sp.add_parser("keygen"); g.add_argument("--out", required=True)
s = sp.add_parser("sign"); s.add_argument("--key", required=True); s.add_argument("--dir", required=True); s.add_argument("--latest", action="store_true")
c = sp.add_parser("assemble"); c.add_argument("--sig", required=True); c.add_argument("--dir", required=True); c.add_argument("--pubkey", default="template-releases/pubkey.pem"); c.add_argument("--latest", action="store_true")
a = ap.parse_args()

if a.cmd == "keygen":
    out = pathlib.Path(os.path.expanduser(a.out))
    if out.exists(): die("الملف موجود — لن أستبدل مفتاحاً")
    k = ec.generate_private_key(ec.SECP256R1())
    fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as f: f.write(k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    pub = pub_pem(k); pathlib.Path(str(out) + ".pub.pem").write_bytes(pub)
    print("المفتاح الخاص: %s (0600) — احتفظ بنسخة احتياطية آمنة ولا ترسله لأحد.\nالمفتاح العام (آمن للنشر):\n%s" % (out, pub.decode()))
elif a.cmd == "sign":
    d = pathlib.Path(a.dir).resolve(); t = manifest_text(d)
    kp = pathlib.Path(os.path.expanduser(a.key))
    if kp.stat().st_mode & (stat.S_IRWXG | stat.S_IRWXO): print("⚠️ أذونات المفتاح الخاص واسعة؛ يُفضَّل chmod 600", file=sys.stderr)
    k = serialization.load_pem_private_key(kp.read_bytes(), None)
    sig = T.sign(k, t); T.verify_sig(k.public_key(), t, sig)
    signed = {"manifest": t, "sig": sig}; (d / "signed.json").write_text(json.dumps(signed), encoding="utf-8")
    if a.latest: write_latest(d.parent, signed)
    print("✅ وُقِّع %s\nالتوقيع (غير سري): %s" % (d.name, sig))
else:
    d = pathlib.Path(a.dir).resolve(); t = manifest_text(d); pub = T.load_pub(pathlib.Path(a.pubkey).read_bytes())
    try: T.verify_sig(pub, t, a.sig.strip())
    except T.ChannelError as e: die("التوقيع لا يطابق المفتاح العام المثبّت: %s" % e)
    signed = {"manifest": t, "sig": a.sig.strip()}; (d / "signed.json").write_text(json.dumps(signed), encoding="utf-8")
    if a.latest: write_latest(d.parent, signed)
    print("✅ رُكِّب signed.json لـ%s بعد التحقق من التوقيع" % d.name)
