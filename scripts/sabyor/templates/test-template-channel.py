#!/usr/bin/env python3
"""يختبر قناة حزمة القالب (tplchan + fetch-template + mirror-templates) بمفاتيح مؤقتة وحزم صغيرة مصطنعة. بلا شبكة ولا أسرار.
يثبت: قبول إصدار صحيح · رفض توقيع غير صحيح/مفتاح آخر/manifest معدَّل/zip معدَّل/قناة أخرى · رفض إصدار غير مثبّت أو غير موجود ·
رفض sha مثبّت مختلف · رفض مسارات خطرة وروابط وتكرار وملف زائد · التراجع لإصدار سابق موثوق · وعكس mirror إضافي فقط."""
import hashlib, json, pathlib, shutil, subprocess, sys, tempfile, zipfile
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import tplchan as T
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

FETCH, MIRROR = HERE / "fetch-template.py", HERE / "mirror-templates.py"
ok = bad = 0


def newkey(): return ec.generate_private_key(ec.SECP256R1())
def pem(k): return k.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)


def make_zip(path, files, extra=None):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for n, b in sorted(files.items()):
            zi = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); zi.external_attr = 0o644 << 16; z.writestr(zi, b)
        for zi, b in (extra or []): z.writestr(zi, b)


def mk(chan, key, ver, files=None, channel=T.CHANNEL, latest=False, mutate=None):
    """يبني إصداراً موقَّعاً في chan/<ver>. mutate(manifest) يعدّل قبل التوقيع (لحالات مقصودة)."""
    files = files or {"scripts/make-template.py": b"print('hi')\n", "assets/a.txt": ("v" + ver).encode()}
    d = pathlib.Path(chan) / ver; d.mkdir(parents=True, exist_ok=True)
    make_zip(d / "template.zip", files)
    zb = (d / "template.zip").read_bytes()
    m = {"channel": channel, "version": ver, "sha256": hashlib.sha256(zb).hexdigest(), "size": len(zb), "url": ver + "/template.zip", "files": len(files),
         "tree_sha256": T.tree_hash({n: hashlib.sha256(b).hexdigest() for n, b in files.items()}), "source_commit": "a" * 40, "kinds": ["web"], "released": "2026-12-26T00:00:00Z", "notes": ""}
    if mutate: mutate(m)
    text = T.canon(m)
    (d / "manifest.json").write_text(text, encoding="utf-8")
    sj = {"manifest": text, "sig": T.sign(key, text)}
    (d / "signed.json").write_text(json.dumps(sj), encoding="utf-8")
    if latest: (pathlib.Path(chan) / "latest.json").write_text(json.dumps(sj), encoding="utf-8")
    (pathlib.Path(chan) / "pubkey.pem").write_bytes(pem(key))
    return m


def pin(chan, version, trusted): pathlib.Path(chan, "pin.json").write_text(json.dumps({"version": version, "trusted": trusted}), encoding="utf-8")
def fetch(chan, out, version=None):
    r = subprocess.run([sys.executable, str(FETCH), "--channel", str(chan), "--out", str(out)] + (["--version", version] if version else []), capture_output=True, text=True); return r
def mirror(src, dst): return subprocess.run([sys.executable, str(MIRROR), "--src", str(src), "--dst", str(dst)], capture_output=True, text=True)


def expect(name, r, want_ok, needle=None):
    global ok, bad
    g = (r.returncode == 0) == want_ok
    if g and needle and not want_ok: g = needle in (r.stdout + r.stderr)
    ok += g; bad += not g
    print(("✓ " if g else "✗ ") + name + ("" if g else "  ← " + (r.stdout + r.stderr).strip()[-220:]))


def check(name, cond):
    global ok, bad
    ok += bool(cond); bad += (not cond)
    print(("✓ " if cond else "✗ ") + name)


with tempfile.TemporaryDirectory() as TMP:
    TMP = pathlib.Path(TMP); K = newkey(); n = [0]
    def fresh():
        n[0] += 1; c = TMP / ("c%d" % n[0]); c.mkdir(); return c

    # ── fetch: قبول ──
    c = fresh(); m1 = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m1["sha256"]}); o = TMP / "o1"
    expect("إصدار صحيح مثبّت يُستهلك", fetch(c, o), True)
    check("الملفات استُخرجت بمحتواها", (o / "assets/a.txt").read_bytes() == b"v1.0.0" and (o / ".template-info.json").is_file())

    # ── fetch: رفض ──
    c = fresh(); m = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m["sha256"]})
    sj = json.loads((c / "1.0.0/signed.json").read_text()); sj["sig"] = __import__("base64").b64encode(b"\x01" * 64).decode(); (c / "1.0.0/signed.json").write_text(json.dumps(sj))
    expect("توقيع غير صحيح يُرفض", fetch(c, TMP / "o2"), False, "التوقيع غير صالح")

    c = fresh(); m = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m["sha256"]}); (c / "pubkey.pem").write_bytes(pem(newkey()))
    expect("مفتاح عام مثبّت مختلف (توقيع بمفتاح آخر) يُرفض", fetch(c, TMP / "o3"), False, "التوقيع غير صالح")

    c = fresh(); m = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m["sha256"]}); z = c / "1.0.0/template.zip"
    make_zip(z, {"scripts/make-template.py": b"print('EVIL')\n", "assets/a.txt": b"v1.0.0"})
    expect("حزمة معدَّلة (zip مختلف) تُرفض", fetch(c, TMP / "o4"), False, "template.zip لا يطابق")

    c = fresh(); m = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m["sha256"]})
    sj = json.loads((c / "1.0.0/signed.json").read_text()); sj["manifest"] = sj["manifest"].replace('"notes":""', '"notes":"x"'); (c / "1.0.0/signed.json").write_text(json.dumps(sj))
    expect("manifest معدَّل بعد التوقيع يُرفض", fetch(c, TMP / "o5"), False, "التوقيع غير صالح")

    c = fresh(); m = mk(c, K, "1.0.0", channel="sabyor-update"); pin(c, "1.0.0", {"1.0.0": m["sha256"]})
    expect("manifest لقناة أخرى (إعادة استعمال توقيع) يُرفض", fetch(c, TMP / "o6"), False, "لقناة أخرى")

    c = fresh(); m1 = mk(c, K, "1.0.0"); m2 = mk(c, K, "1.0.1"); pin(c, "1.0.0", {"1.0.0": m1["sha256"]})
    expect("إصدار موقَّع وسليم لكن غير مثبّت يُرفض", fetch(c, TMP / "o7", "1.0.1"), False, "غير مثبّت")

    c = fresh(); m1 = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m1["sha256"], "1.0.9": "a" * 64})
    expect("إصدار مثبّت لكنه غير موجود في القناة يُرفض", fetch(c, TMP / "o8", "1.0.9"), False, "غير موجود")

    c = fresh(); m1 = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": "b" * 64})
    expect("sha مثبّت في pin.json لا يطابق الموقَّع يُرفض", fetch(c, TMP / "o9"), False, "لا يطابق المثبّت")

    c = fresh(); m1 = mk(c, K, "1.0.0"); expect("بلا pin.json يُرفض", fetch(c, TMP / "o10"), False, "pin.json")
    c = fresh(); m1 = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m1["sha256"]}); (c / "pubkey.pem").unlink()
    expect("بلا مفتاح عام مثبّت يُرفض", fetch(c, TMP / "o11"), False, "المفتاح العام")
    c = fresh(); m1 = mk(c, K, "1.0.0"); pin(c, "2.0.0", {"1.0.0": m1["sha256"]})
    expect("pin.version خارج trusted يُرفض", fetch(c, TMP / "o12"), False, "pin.version")

    # ── مسارات خطرة وبنية الحزمة (موقَّعة بمفتاح صحيح لكن المحتوى خبيث) ──
    def evil(name, files=None, extra=None):
        c = fresh(); files = files or {"assets/a.txt": b"x"}
        d = c / "1.0.0"; d.mkdir()
        make_zip(d / "template.zip", files, extra); zb = (d / "template.zip").read_bytes()
        tree = {n: hashlib.sha256(b).hexdigest() for n, b in files.items()}
        m = {"channel": T.CHANNEL, "version": "1.0.0", "sha256": hashlib.sha256(zb).hexdigest(), "size": len(zb), "url": "1.0.0/template.zip", "files": len(zipfile.ZipFile(d / "template.zip").infolist()),
             "tree_sha256": T.tree_hash(tree), "source_commit": "", "kinds": [], "released": "", "notes": ""}
        text = T.canon(m); (d / "signed.json").write_text(json.dumps({"manifest": text, "sig": T.sign(K, text)})); (c / "pubkey.pem").write_bytes(pem(K)); pin(c, "1.0.0", {"1.0.0": m["sha256"]})
        return c
    zi = zipfile.ZipInfo("../escape.txt"); zi.external_attr = 0o644 << 16
    expect("مسار يهرب من الوجهة (..) يُرفض", fetch(evil("slip", extra=[(zi, b"x")]), TMP / "e1"), False, "مسار غير آمن")
    zi = zipfile.ZipInfo("/abs.txt"); zi.external_attr = 0o644 << 16
    expect("مسار مطلق يُرفض", fetch(evil("abs", extra=[(zi, b"x")]), TMP / "e2"), False, "مسار غير آمن")
    zi = zipfile.ZipInfo("link"); zi.external_attr = (0o120777 << 16); zi.create_system = 3
    expect("رابط رمزي في الحزمة يُرفض", fetch(evil("sym", extra=[(zi, b"/etc/passwd")]), TMP / "e3"), False, "غير عادي")
    zi = zipfile.ZipInfo("assets/a.txt"); zi.external_attr = 0o644 << 16
    expect("مدخل مكرَّر يُرفض", fetch(evil("dup", extra=[(zi, b"y")]), TMP / "e4"), False, "مكرَّر")
    zi = zipfile.ZipInfo("assets/extra.txt"); zi.external_attr = 0o644 << 16   # ملف زائد خارج بصمة الشجرة لكن العدد في manifest مضبوط على الحقيقي
    c = evil("extra", extra=[(zi, b"hidden")]); expect("ملف زائد خارج بصمة الشجرة يُرفض", fetch(c, TMP / "e5"), False, "بصمة الشجرة")
    zi = zipfile.ZipInfo("a\\b.txt"); zi.external_attr = 0o644 << 16
    expect("اسم بشرطة عكسية يُرفض", fetch(evil("bs", extra=[(zi, b"x")]), TMP / "e6"), False, "مسار غير آمن")
    c = fresh(); m = mk(c, K, "1.0.0"); pin(c, "1.0.0", {"1.0.0": m["sha256"]}); (TMP / "e7").mkdir(); (TMP / "e7/x").write_text("1")
    expect("وجهة استخراج غير فارغة تُرفض", fetch(c, TMP / "e7"), False, "غير فارغة")

    # ── التراجع ──
    c = fresh(); m1 = mk(c, K, "1.0.0"); m2 = mk(c, K, "1.1.0"); pin(c, "1.1.0", {"1.0.0": m1["sha256"], "1.1.0": m2["sha256"]})
    expect("الافتراضي = الإصدار المعتمد 1.1.0", fetch(c, TMP / "r1"), True); check("محتوى 1.1.0", (TMP / "r1/assets/a.txt").read_bytes() == b"v1.1.0")
    expect("التراجع لإصدار سابق موثوق 1.0.0", fetch(c, TMP / "r2", "1.0.0"), True); check("محتوى 1.0.0", (TMP / "r2/assets/a.txt").read_bytes() == b"v1.0.0")

    # ── mirror ──
    def mfresh(k=K):
        s, d = fresh(), fresh(); (d / "pubkey.pem").write_bytes(pem(k)); return s, d
    s, d = mfresh(); mk(s, K, "1.0.0", latest=True)
    expect("mirror: إصدار صحيح يُعكس", mirror(s, d), True); check("mirror: latest.json وsigned.json وtemplate.zip", all((d / p).is_file() for p in ("latest.json", "1.0.0/signed.json", "1.0.0/template.zip")))
    check("mirror: لا يلمس/ينشئ pin.json", not (d / "pin.json").exists())
    expect("mirror: إعادة التشغيل بلا تغيير", mirror(s, d), True)
    mk(s, K, "1.0.1", latest=True); expect("mirror: إصدار أحدث يُعكس", mirror(s, d), True)
    s2, d2 = mfresh(); mk(s2, newkey(), "1.0.0", latest=True); expect("mirror: مفتاح عام مختلف في المصدر يُرفض", mirror(s2, d2), False, "يختلف عن المثبّت")
    s3, d3 = mfresh(); mk(s3, K, "1.0.0", latest=True); sj = json.loads((s3 / "1.0.0/signed.json").read_text()); sj["sig"] = __import__("base64").b64encode(b"\x02" * 64).decode(); (s3 / "1.0.0/signed.json").write_text(json.dumps(sj))
    expect("mirror: توقيع مزوَّر يُرفض", mirror(s3, d3), False, "التوقيع غير صالح")
    s4, d4 = mfresh(); mk(s4, K, "1.0.0", latest=True); make_zip(s4 / "1.0.0/template.zip", {"x": b"y"})
    expect("mirror: zip معدَّل يُرفض", mirror(s4, d4), False, "لا يطابق")
    s5, d5 = mfresh(); mk(s5, K, "1.0.0"); mirror(s5, d5); (d5 / "1.0.0/template.zip").write_bytes(b"z")
    expect("mirror: إصدار موجود بمحتوى مختلف يُرفض", mirror(s5, d5), False, "محتوى مختلف")
    s6, d6 = mfresh(); mk(s6, K, "1.0.1", latest=True); mirror(s6, d6); s7 = fresh(); mk(s7, K, "1.0.0", latest=True); (s7 / "pubkey.pem").write_bytes(pem(K))
    expect("mirror: تراجع latest.json يُرفض", mirror(s7, d6), False, "يتراجع")
    s8, d8 = mfresh(); mk(s8, K, "1.0.0", channel="sabyor-update", latest=True); expect("mirror: manifest لقناة أخرى يُرفض", mirror(s8, d8), False, "لقناة أخرى")
    s9 = TMP / "nosrc"; d9 = fresh(); (d9 / "pubkey.pem").write_bytes(pem(K)); expect("mirror: مصدر بلا قناة بعد = لا شيء (ينجح)", mirror(s9, d9), True)

print("PASS=%d FAIL=%d" % (ok, bad)); sys.exit(1 if bad else 0)
