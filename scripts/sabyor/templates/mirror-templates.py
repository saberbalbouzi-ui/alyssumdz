#!/usr/bin/env python3
"""يعكس قناة template-releases/ من ALYSSUMDZ إلى هذا المستودع بعد التحقق (يفشل مغلقاً؛ على نمط mirror-releases.py):
  python3 scripts/sabyor/templates/mirror-templates.py --src <template-releases المصدر> --dst template-releases
1) pubkey.pem في المصدر مطابق للمثبّت هنا. 2) كل إصدار: signed.json موقَّع، zip يطابق manifest، manifest.json يطابق النص الموقَّع.
3) إضافي فقط: لا حذف ولا استبدال إصدار موجود بمحتوى مختلف. 4) latest.json (إن وُجد) موقَّع ولا يتراجع.
لا يلمس pin.json أبداً: اعتماد إصدار للنشر قرار مراجَع منفصل (وصول إصدار جديد إلى هنا لا يجعله قيد الاستعمال)."""
import argparse, json, pathlib, shutil, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import tplchan as T


def die(m): sys.exit("❌ " + m)


ap = argparse.ArgumentParser(); ap.add_argument("--src", required=True); ap.add_argument("--dst", default="template-releases")
a = ap.parse_args(); src, dst = pathlib.Path(a.src), pathlib.Path(a.dst)
if not (src.is_dir()): print("✅ لا قناة في المصدر بعد"); sys.exit(0)
if not (dst / "pubkey.pem").is_file(): die("المفتاح العام المثبّت غير موجود في الوجهة")
if not (src / "pubkey.pem").is_file() or (src / "pubkey.pem").read_bytes() != (dst / "pubkey.pem").read_bytes(): die("pubkey.pem في المصدر يختلف عن المثبّت هنا — توقّف")
pub = T.load_pub((dst / "pubkey.pem").read_bytes())
FILES = ("signed.json", "template.zip", "manifest.json")
added = []
for d in sorted((p for p in src.iterdir() if p.is_dir() and T.VER.fullmatch(p.name)), key=lambda p: T.vkey(p.name)):
    for f in ("signed.json", "template.zip"):
        if not (d / f).is_file(): die("الإصدار %s: ينقصه %s" % (d.name, f))
    try: T.load_version(src, d.name, pub)
    except T.ChannelError as e: die("الإصدار %s: %s" % (d.name, e))
    t = dst / d.name
    if t.exists():
        for f in FILES:
            if (d / f).is_file() != (t / f).is_file() or ((d / f).is_file() and (t / f).read_bytes() != (d / f).read_bytes()): die("الإصدار %s موجود هنا بمحتوى مختلف (غير قابل للتعديل)" % d.name)
    else:
        t.mkdir(parents=True)
        for f in FILES:
            if (d / f).is_file(): shutil.copyfile(d / f, t / f)
        added.append(d.name)
lj = src / "latest.json"
if lj.is_file():
    try: m = T.verify_signed(pub, json.loads(lj.read_text(encoding="utf-8")))
    except (T.ChannelError, json.JSONDecodeError) as e: die("latest.json: %s" % e)
    v = m["version"]
    if not (dst / v / "signed.json").is_file(): die("latest.json يشير لإصدار %s غير معكوس" % v)
    if json.loads((dst / v / "signed.json").read_text(encoding="utf-8"))["manifest"] != json.loads(lj.read_text(encoding="utf-8"))["manifest"]: die("latest.json لا يطابق signed.json للإصدار")
    cur = dst / "latest.json"
    if cur.exists():
        cv = json.loads(json.loads(cur.read_text(encoding="utf-8"))["manifest"])["version"]
        if T.vkey(v) < T.vkey(cv): die("latest.json يتراجع من %s إلى %s — مرفوض" % (cv, v))
    if not cur.exists() or cur.read_bytes() != lj.read_bytes(): shutil.copyfile(lj, cur); added.append("latest.json=" + v)
print("✅ لا جديد" if not added else "✅ عُكس: " + ", ".join(added))
