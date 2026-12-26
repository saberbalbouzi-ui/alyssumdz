#!/usr/bin/env python3
"""اختبار سكربت M4 على شجرة مؤقتة: dry-run لا يعدّل، apply يبدّل داخل القائمة فقط، idempotent، rollback يعيد البايتات نفسها."""
import os, subprocess, sys, tempfile, shutil
H = os.path.dirname(os.path.abspath(__file__)); S = os.path.join(H, "switch-supabase.py")
OLDK = "sb_publishable_1ZtNDbTESTKEY0000000000000"
files = {
    "lp/saber-digital-pro/account/login/index.html": '<meta name="sabyor-api" content="https://qvdaiundlkfbmjlummni.supabase.co"><meta name="sabyor-key" content="%s">' % OLDK,
    "saas/config.js": 'URL: "https://qvdaiundlkfbmjlummni.supabase.co", KEY: "%s"' % OLDK,
    "saas/app.js": '.on("postgres_changes", { event: "*", schema: "sabyor", table: "saas_tickets" }, soon)',
    "lp/saber-digital-pro/demo/assets/js/config.js": 'SAAS_KEY: "%s"' % OLDK,
    "assets/js/app.js": 'const U="https://qvdaiundlkfbmjlummni.supabase.co"; // متجر: لا يُمسّ',
    "platform/env/environments.json": '{"ref":"qvdaiundlkfbmjlummni"}',
}
ok = True
def chk(n, c):
    global ok; ok &= bool(c); print(("OK  " if c else "FAIL"), n)
def run(*a): return subprocess.run([sys.executable, S, "--root", d, *a], capture_output=True, text=True)
d = tempfile.mkdtemp()
try:
    for r, t in files.items():
        p = os.path.join(d, r); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "w", encoding="utf-8").write(t)
    snap = {r: open(os.path.join(d, r), encoding="utf-8").read() for r in files}
    run()
    cwd_guard = subprocess.run([sys.executable, S, "--apply"], capture_output=True, text=True, cwd=d)
    chk("--apply على الشجرة الحالية بلا --gate-passed مرفوض", cwd_guard.returncode == 3 and all(open(os.path.join(d, r), encoding="utf-8").read() == snap[r] for r in files))
    chk("dry-run لا يعدّل", all(open(os.path.join(d, r), encoding="utf-8").read() == snap[r] for r in files))
    run("--apply")
    rd = lambda r: open(os.path.join(d, r), encoding="utf-8").read()
    chk("المنصة تُبدَّل (ref+key)", "qsbhblhzhjbyufnzqhqo" in rd("saas/config.js") and OLDK not in rd("saas/config.js") and "qvdaiundlkfbmjlummni" not in rd("lp/saber-digital-pro/account/login/index.html"))
    chk("Realtime: مخطط sabyor -> public", 'schema: "public"' in rd("saas/app.js") and 'schema: "sabyor"' not in rd("saas/app.js"))
    chk("عرض المتجر التجريبي (demo) لا يُمسّ", rd("lp/saber-digital-pro/demo/assets/js/config.js") == snap["lp/saber-digital-pro/demo/assets/js/config.js"])
    chk("المتجر لا يُمسّ", rd("assets/js/app.js") == snap["assets/js/app.js"])
    chk("سجل البيئات لا يُمسّ", rd("platform/env/environments.json") == snap["platform/env/environments.json"])
    chk("idempotent (لا تعديل ثانٍ)", "عُدِّلت: 0" in run("--apply").stdout)
    chk("rollback بلا --old-key يرفض", run("--rollback", "--apply").returncode == 2)
    run("--rollback", "--apply", "--old-key", OLDK)
    chk("rollback يعيد البايتات نفسها", all(rd(r) == snap[r] for r in files))
finally:
    shutil.rmtree(d, ignore_errors=True)
print("النتيجة:", "نجح" if ok else "فشل"); sys.exit(0 if ok else 1)
