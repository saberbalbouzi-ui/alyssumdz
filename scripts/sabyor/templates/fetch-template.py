#!/usr/bin/env python3
"""يستهلك حزمة القالب الموثوقة فقط من قناة template-releases/ داخل هذا المستودع (لا سحب من ALYSSUMDZ مباشرة). يفشل مغلقاً عند أي شك:
  python3 scripts/sabyor/templates/fetch-template.py --channel template-releases --out dist/tpl [--version X.Y.Z]
1) المفتاح العام template-releases/pubkey.pem مثبّت هنا (لا يُؤخذ من الحزمة ولا من المصدر).
2) pin.json {"version": الحالي المعتمد, "trusted": {إصدار: sha256}}؛ الإصدار المطلوب (الافتراضي = version) يجب أن يكون في trusted.
3) signed.json للإصدار موقَّع بالمفتاح المثبّت، وsha256 في manifest يطابق المثبّت في pin.json وملف template.zip.
4) الاستخراج آمن (بلا مسارات خطرة) وبصمة الشجرة تطابق manifest الموقَّع.
التراجع: مرّر --version لإصدار سابق موجود في trusted (أو غيّر pin.version بإيداع مراجَع)."""
import argparse, json, os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import tplchan as T


def die(m):
    print("::error::رُفضت حزمة القالب: " + m); sys.exit(1)


def fetch(chan, out, version=None):
    chan, out = pathlib.Path(chan), pathlib.Path(out)
    pk = chan / "pubkey.pem"
    if not pk.is_file():
        raise T.ChannelError("المفتاح العام المثبّت غير موجود (template-releases/pubkey.pem)")
    pub = T.load_pub(pk.read_bytes())
    pf = chan / "pin.json"
    if not pf.is_file():
        raise T.ChannelError("pin.json غير موجود: لا إصدار معتمد")
    try:
        pin = json.loads(pf.read_text(encoding="utf-8"))
    except Exception:
        raise T.ChannelError("pin.json ليس JSON")
    trusted = pin.get("trusted") if isinstance(pin, dict) else None
    if not isinstance(trusted, dict) or not all(T.VER.fullmatch(k) and T.SHA.fullmatch(str(v)) for k, v in trusted.items()):
        raise T.ChannelError("pin.json.trusted غير صالح")
    cur = pin.get("version")
    if cur not in trusted:
        raise T.ChannelError("pin.version غير مدرج في trusted")
    want = version or cur
    if want not in trusted:
        raise T.ChannelError("الإصدار %s غير مثبّت (ليس في trusted)" % want)
    m, zp = T.load_version(chan, want, pub)
    if m["sha256"] != trusted[want]:
        raise T.ChannelError("sha256 الموقَّع لا يطابق المثبّت في pin.json")
    files = T.safe_extract(zp, out, m)
    (out / ".template-info.json").write_text(json.dumps({"version": want, "sha256": m["sha256"], "tree_sha256": m["tree_sha256"], "source_commit": m.get("source_commit", "")}, sort_keys=True), encoding="utf-8")
    return want, m, len(files)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--channel", default="template-releases"); ap.add_argument("--out", default="dist/tpl"); ap.add_argument("--version", default="")
    a = ap.parse_args()
    try:
        v, m, n = fetch(a.channel, a.out, a.version or None)
    except T.ChannelError as e:
        die(str(e))
    print("✅ حزمة القالب موثوقة: version=%s sha256=%s… ملفات=%d source=%s" % (v, m["sha256"][:16], n, m.get("source_commit", "")[:9]))
    go = os.environ.get("GITHUB_OUTPUT")
    if go:
        with open(go, "a") as f: f.write("template_version=%s\ntemplate_sha256=%s\n" % (v, m["sha256"]))
