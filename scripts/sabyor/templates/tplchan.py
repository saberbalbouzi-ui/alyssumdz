#!/usr/bin/env python3
"""قناة حزمة القالب الموقَّعة (M4): مكتبة التحقق المشتركة. بلا شبكة ولا أسرار.

الحزمة (template.zip) = شجرة المصدر اللازمة لـmake-template.py (تُبنى في ALYSSUMDZ)، وتُوقَّع manifest-ها بـECDSA P-256 (r||s خام)
بالمفتاح الخاص للمالك (لا يدخل أي مستودع). المفتاح العام مثبّت في SABYOR (template-releases/pubkey.pem) ولا يُؤخذ من المصدر.

manifest (JSON ASCII ثابت الترتيب، يُوقَّع نصّه حرفياً):
  channel="sabyor-template" (فصل نطاق: توقيع قناة تحديث العملاء لا يُقبل هنا) · version · sha256/size (للـzip) ·
  url="<version>/template.zip" · files (العدد) · tree_sha256 (بصمة قائمة الملفات) · source_commit · kinds · released · notes
"""
import base64, hashlib, json, pathlib, re, stat, zipfile
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

CHANNEL = "sabyor-template"
VER = re.compile(r"\d+\.\d+\.\d+")
SHA = re.compile(r"[0-9a-f]{64}")
MAX_FILES, MAX_TOTAL, MAX_ONE = 20000, 400 * 1024 * 1024, 64 * 1024 * 1024
FIELDS = ("channel", "version", "sha256", "size", "url", "files", "tree_sha256", "source_commit", "kinds", "released", "notes")


class ChannelError(Exception):
    pass


def vkey(v):
    return tuple(int(x) for x in v.split("."))


def canon(m):
    return json.dumps(m, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def load_pub(pem):
    try:
        k = serialization.load_pem_public_key(pem)
    except Exception:
        raise ChannelError("المفتاح العام غير صالح")
    if not isinstance(k, ec.EllipticCurvePublicKey) or not isinstance(k.curve, ec.SECP256R1):
        raise ChannelError("المفتاح العام ليس ECDSA P-256")
    return k


def sign(priv, text):
    r, s = decode_dss_signature(priv.sign(text.encode("utf-8"), ec.ECDSA(hashes.SHA256())))
    return base64.b64encode(r.to_bytes(32, "big") + s.to_bytes(32, "big")).decode()


def verify_sig(pub, text, sig_b64):
    try:
        raw = base64.b64decode(sig_b64, validate=True)
    except Exception:
        raise ChannelError("توقيع بترميز غير صالح")
    if len(raw) != 64:
        raise ChannelError("توقيع بطول غير متوقع")
    try:
        pub.verify(encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big")), text.encode("utf-8"), ec.ECDSA(hashes.SHA256()))
    except InvalidSignature:
        raise ChannelError("التوقيع غير صالح")


def verify_signed(pub, signed):
    """signed = {"manifest": <نص>, "sig": <base64>} → dict المانيفست بعد التحقق من التوقيع والبنية. يرمي ChannelError."""
    if not isinstance(signed, dict) or not isinstance(signed.get("manifest"), str) or not isinstance(signed.get("sig"), str):
        raise ChannelError("signed.json بنية غير صالحة")
    verify_sig(pub, signed["manifest"], signed["sig"])           # التوقيع على النص حرفياً قبل أي تحليل
    try:
        m = json.loads(signed["manifest"])
    except Exception:
        raise ChannelError("manifest ليس JSON")
    if not isinstance(m, dict) or canon(m) != signed["manifest"]:
        raise ChannelError("manifest غير قانوني (ترتيب/ترميز)")
    if m.get("channel") != CHANNEL:
        raise ChannelError("manifest لقناة أخرى (channel)")
    if not VER.fullmatch(str(m.get("version", ""))):
        raise ChannelError("version غير صالح")
    if not SHA.fullmatch(str(m.get("sha256", ""))) or not SHA.fullmatch(str(m.get("tree_sha256", ""))):
        raise ChannelError("بصمة غير صالحة")
    if m.get("url") != m["version"] + "/template.zip":
        raise ChannelError("url لا يطابق version")
    if not isinstance(m.get("size"), int) or not isinstance(m.get("files"), int) or m["files"] < 1:
        raise ChannelError("size/files غير صالحة")
    return m


def verify_zip(zbytes, m):
    if len(zbytes) != m["size"] or hashlib.sha256(zbytes).hexdigest() != m["sha256"]:
        raise ChannelError("template.zip لا يطابق manifest (sha256/size)")


def tree_hash(files):
    """files: {path: sha256hex} → بصمة قائمة الملفات (مرتبة)."""
    h = hashlib.sha256()
    for p in sorted(files):
        h.update(p.encode("utf-8") + b"\0" + files[p].encode() + b"\n")
    return h.hexdigest()


def _bad_name(n):
    p = pathlib.PurePosixPath(n)
    return (not n or n.startswith("/") or "\\" in n or "\0" in n or n.endswith("/") or p.is_absolute()
            or any(part in ("", ".", "..") for part in n.split("/")) or re.match(r"^[A-Za-z]:", n) is not None)


def safe_extract(zip_path, dst, m):
    """يستخرج بعد فحص كل مدخل (لا مسارات مطلقة/.. /روابط/ملفات خاصة/تكرار/حدود حجم) ثم يطابق بصمة الشجرة مع manifest الموقَّع."""
    dst = pathlib.Path(dst)
    if dst.exists() and any(dst.iterdir()):
        raise ChannelError("وجهة الاستخراج غير فارغة")
    dst.mkdir(parents=True, exist_ok=True)
    try:
        z = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile:
        raise ChannelError("template.zip ليس zip صالحاً")
    infos = z.infolist()
    if len(infos) != m["files"] or len(infos) > MAX_FILES:
        raise ChannelError("عدد الملفات لا يطابق manifest")
    seen, total, files = set(), 0, {}
    for i in infos:
        n = i.filename
        if _bad_name(n):
            raise ChannelError("مسار غير آمن في الحزمة: " + n[:80])
        if n in seen:
            raise ChannelError("مدخل مكرَّر: " + n[:80])
        seen.add(n)
        mode = (i.external_attr >> 16) & 0xFFFF
        if stat.S_IFMT(mode) not in (0, stat.S_IFREG):
            raise ChannelError("مدخل غير عادي (رابط/ملف خاص): " + n[:80])
        if i.file_size > MAX_ONE:
            raise ChannelError("ملف أكبر من الحد: " + n[:80])
        total += i.file_size
        if total > MAX_TOTAL:
            raise ChannelError("الحجم الكلي بعد الفك يتجاوز الحد")
        data = z.read(n)
        if len(data) != i.file_size:
            raise ChannelError("حجم مدخل لا يطابق ترويسته")
        files[n] = hashlib.sha256(data).hexdigest()
        t = dst / n
        t.parent.mkdir(parents=True, exist_ok=True)
        t.write_bytes(data)
        if mode & 0o111:
            t.chmod(t.stat().st_mode | 0o111)         # بت التنفيذ فقط (سكربتات sh) — لا setuid ولا غيره
    if tree_hash(files) != m["tree_sha256"]:
        raise ChannelError("بصمة الشجرة لا تطابق manifest")
    return files


def load_version(chan, ver, pub):
    """يقرأ ويتحقق (توقيع + zip) من chan/<ver>: يرجع (manifest, zip_path). يرمي ChannelError."""
    chan = pathlib.Path(chan)
    if not VER.fullmatch(ver):
        raise ChannelError("رقم إصدار غير صالح")
    d = chan / ver
    sj, zp = d / "signed.json", d / "template.zip"
    if not sj.is_file() or not zp.is_file():
        raise ChannelError("الإصدار %s غير موجود في القناة" % ver)
    try:
        m = verify_signed(pub, json.loads(sj.read_text(encoding="utf-8")))
    except json.JSONDecodeError:
        raise ChannelError("signed.json ليس JSON")
    if m["version"] != ver:
        raise ChannelError("signed.json لإصدار آخر")
    verify_zip(zp.read_bytes(), m)
    mf = d / "manifest.json"
    if mf.is_file() and mf.read_text(encoding="utf-8") != json.loads(sj.read_text(encoding="utf-8"))["manifest"]:
        raise ChannelError("manifest.json لا يطابق النص الموقَّع")
    return m, zp
