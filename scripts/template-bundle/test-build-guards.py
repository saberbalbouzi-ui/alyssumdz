#!/usr/bin/env python3
"""يختبر حراس بناء الحزمة (سريع، بلا تتبّع make-template): فحص الأسرار والآثار التشغيلية، تعقيم config.js، استبعاد owner_only،
ورفض: إصدار موجود/غير أحدث، شجرة غير نظيفة، مفتاح سرّي بدل العام، رابط ليس لمشروع Supabase."""
import base64, importlib.util, json, pathlib, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
sp = importlib.util.spec_from_file_location("btb", ROOT / "scripts/template-bundle/build-template-bundle.py"); B = importlib.util.module_from_spec(sp); sp.loader.exec_module(B)
ok = bad = 0
def check(n, c):
    global ok, bad
    ok += bool(c); bad += (not c); print(("✓ " if c else "✗ ") + n)
def jwt(role): 
    e = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    return e({"alg": "HS256"}) + "." + e({"role": role, "ref": "x"}) + "." + "s" * 20
whats = lambda rel, t: [w for _, w in B.scan(rel, t.encode())]
check("نص سليم بلا إصابات", whats("a.js", "const a = 1; // hello") == [])
check("يكشف مفتاحاً خاصاً", "مفتاح خاص" in whats("k.pem", "-----BEGIN PRIVATE KEY-----\nabc"))
check("يكشف sb_secret_", "مفتاح Supabase السري" in whats("a.js", 'k="sb_secret_' + "a" * 30 + '"'))
check("يكشف JWT بدور service_role", "JWT بدور service_role" in whats("a.js", 'k="' + jwt("service_role") + '"'))
check("لا يرفض JWT بدور anon", "JWT بدور service_role" not in whats("a.js", 'k="' + jwt("anon") + '"'))
check("يكشف رمز GitHub", "رمز GitHub" in whats("a.sh", "T=ghp_" + "A" * 36))
check("يكشف سرّاً مضمَّناً (ADMIN_TOKEN)", "قيمة سرّ مضمَّنة" in whats("a.js", 'ADMIN_TOKEN = "' + "ab" * 20 + '"'))
check("يكشف مفتاح منصة ALYSSUM (pk_pub_)", "مفتاح منصة API خاص بأليسوم" in whats("c.js", 'x:"pk_pub_' + "a" * 40 + '"'))
check("يكشف معرّف مشروع ALYSSUMDZ", "معرّف مشروع ALYSSUMDZ" in whats("a.js", "https://" + B.OLD_REF + ".supabase.co"))
check("يكشف مفتاح ALYSSUMDZ العام", "المفتاح العام لمشروع ALYSSUMDZ" in whats("a.js", B.OLD_KEY))
check("make-template.py وحده يُسمَح فيه نمط المعرّف القديم", whats("scripts/make-template.py", "x='" + B.OLD_REF + "'") == [] and "معرّف مشروع ALYSSUMDZ" in whats("scripts/other.py", B.OLD_REF))
cfg = (ROOT / "assets/js/config.js").read_text(encoding="utf-8").encode()
out = B.sanitize("assets/js/config.js", cfg).decode()
check("config.js: لا SELLER ولا اسم/نطاق/هاتف/مفاتيح خاصة بأليسوم", all(x not in out for x in ("SELLER", "alyssumdz", "213541138189", "213559237239", "pk_pub_", "script.google.com", 'HUB_SITE: "alyssum"', "saberbalbouzi")))
check("config.js: لا معرّف مشروع ولا مفتاح عام قديم", B.OLD_REF not in out and B.OLD_KEY not in out and 'SAAS_KEY: ""' in out and "YOUR_PROJECT_REF" in out)
check("config.js المعقَّم يجتاز الفحص", B.scan("assets/js/config.js", out.encode()) == [])
o2 = B.sanitize("assets/js/config.js", cfg, "https://abcdefghijklmnopqrst.supabase.co", "sb_publishable_" + "x" * 24).decode()
check("--saas-url/--saas-key يُطبَّقان على config.js", 'SAAS_URL: "https://abcdefghijklmnopqrst.supabase.co"' in o2 and 'SAAS_KEY: "sb_publishable_' + "x" * 24 + '"' in o2)
check("أداة make-template لا تُعقَّم (تبقى سليمة)", B.sanitize("scripts/make-template.py", ("'" + B.OLD_REF + "'").encode()) == ("'" + B.OLD_REF + "'").encode())
io = B.owner_only()
check("owner_only: ملف مطابق وglob مطابق", io("assets/js/packs-admin.js") and io("ruqya-followup/x/y.sql") and not io("assets/js/app.js"))
def run(*a): return subprocess.run([sys.executable, str(ROOT / "scripts/template-bundle/build-template-bundle.py"), *a], capture_output=True, text=True, cwd=ROOT)
r = run("--version", "1.0", "--allow-dirty"); check("رقم إصدار غير x.y.z يُرفض", r.returncode != 0 and "x.y.z" in r.stderr + r.stdout)
r = run("--version", "1.0.0", "--saas-url", "https://abcdefghijklmnopqrst.supabase.co", "--allow-dirty"); check("--saas-url بلا --saas-key يُرفض", r.returncode != 0 and "معاً" in r.stderr + r.stdout)
r = run("--version", "1.0.0", "--saas-url", "https://abcdefghijklmnopqrst.supabase.co", "--saas-key", "sb_secret_" + "x" * 30, "--allow-dirty"); check("مفتاح سرّي بدل العام يُرفض", r.returncode != 0 and "المفتاح العام" in r.stderr + r.stdout)
r = run("--version", "1.0.0", "--saas-url", "https://evil.example.com", "--saas-key", "sb_publishable_" + "x" * 24, "--allow-dirty"); check("رابط ليس لمشروع Supabase يُرفض", r.returncode != 0 and "Supabase" in r.stderr + r.stdout)
(ROOT / "dist").mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=ROOT / "dist") as td:
    t = pathlib.Path(td); rel = str(t.relative_to(ROOT)); (t / "2.0.0").mkdir(); (t / "2.0.0" / "x").write_text("1")
    r = run("--version", "2.0.0", "--out", rel, "--allow-dirty"); check("إصدار موجود يُرفض (غير قابل للتعديل)", r.returncode != 0 and "موجود" in r.stderr + r.stdout)
    r = run("--version", "1.9.9", "--out", rel, "--allow-dirty"); check("إصدار ليس أحدث من الموجود يُرفض", r.returncode != 0 and "ليس أحدث" in r.stderr + r.stdout)
f = ROOT / ".nojekyll"; orig = f.read_bytes()      # ملف متتبَّع صغير: نعدّله مؤقتاً ثم نعيده دائماً
try:
    f.write_bytes(orig + b"\n"); r = run("--version", "3.0.0", "--out", "dist/_unused")
    check("شجرة فيها تعديلات غير مودَعة تُرفض بلا --allow-dirty", r.returncode != 0 and "غير مودَعة" in r.stderr + r.stdout)
finally:
    f.write_bytes(orig)
print("PASS=%d FAIL=%d" % (ok, bad)); sys.exit(1 if bad else 0)
