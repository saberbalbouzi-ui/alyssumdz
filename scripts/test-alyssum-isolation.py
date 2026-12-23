#!/usr/bin/env python3
"""اختبار عزل نشر alyssumdz.com عن SABYOR (محلي، بلا شبكة خارجية؛ يبني مخرجات النشر من خريطة الملكية في مجلد مؤقت ويفحصها).

  python3 scripts/test-alyssum-isolation.py

يثبت: (1) كل قاعدة استثناء تطابق ملفاً فعلياً؛ (2) لا اسم SABYOR متتبَّع خارج القائمة؛ (3) مجموعة ملفات المخرجات = المتتبَّع − المستثنى بلا زيادة ولا نقص؛
(4) كل ملف منشور مطابق بايتاً لنسخة Git (بما فيها لوحة الإدارة والمتجر)؛ (5) خريطة الموقع وrobots بلا SABYOR وكل رابط فيها له ملف؛
(6) لا إشارة لمسارات SABYOR داخل محتوى الويب المنشور؛ (7) خادم حقيقي على المخرجات: صفحات SABYOR وملفاتها → 404، وصفحات ALYSSUM الأساسية → 200؛
(8) مصدر SABYOR ما زال في Git وفي مكانه.
"""
import functools, hashlib, http.server, importlib.util, re, subprocess, sys, tempfile, threading, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("bas", ROOT / "scripts" / "build-alyssum-site.py")
bas = importlib.util.module_from_spec(spec); spec.loader.exec_module(bas)
sys.path.insert(0, str(ROOT / "scripts" / "ownership"))
import lib  # noqa: E402

ok_n = fail_n = 0
def ok(m, c, x=""):
    global ok_n, fail_n
    if c: ok_n += 1; print("✓", m)
    else: fail_n += 1; print("✗", m, str(x)[:400])

def blob_sha(data): return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()

tracked = lib.tracked_files()
tset = set(tracked)
_cls, _un = lib.classify_all(tracked)
ok("[ملكية] كل الملفات المتتبَّعة لها مالك", not _un, _un[:5])
pubset = {p for p, (_o, pub, _r) in _cls.items() if "alyssum" in pub}
def is_excluded(p): return p not in pubset
# «قواعد» الاستثناء المشتقّة: مجلدات/ملفات يملكها sabyor ولا تُنشَر على alyssum (تُستعمل للعيّنات)
rules = [r[:-2] if r.endswith("/**") else r for r in lib.maximal_dirs([p for p, (o, pub, _r) in _cls.items() if o == "sabyor" and "alyssum" not in pub], tracked)]

# (1) القواعد حيّة
for r in rules:
    n = sum(1 for p in tracked if (p.startswith(r) if r.endswith("/") else p == r))
    ok(f"[قاعدة] {r} تطابق {n} ملفاً", n > 0)

# (2) حارس الأسماء: أي مسار متتبَّع باسم SABYOR ولم يُستثنَ = فشل (يمنع نسيان مسار جديد)
NAME_RX = re.compile(r"sabyor|saber-digital-pro|(^|/)platform/verify/", re.I)
unlisted = [p for p in tracked if NAME_RX.search(p) and p in pubset]
ok("[حارس] لا مسار باسم SABYOR منشور على alyssumdz.com", not unlisted, unlisted[:8])

with tempfile.TemporaryDirectory(prefix="alyssum-site-") as tmp:
    out, kept, dropped = bas.build(Path(tmp) / "site")
    files = {str(p.relative_to(out)).replace("\\", "/") for p in out.rglob("*") if p.is_file()}
    expected = {p for p in kept if (ROOT / p).is_file()}
    # (3) المجموعة
    ok(f"[مخرجات] {len(files)} ملفاً = المتتبَّع ({len(tracked)}) − المستثنى ({len(dropped)})", files == expected, (sorted(files ^ expected))[:6])
    ok("[مخرجات] لا ملف مستثنى وصل إلى المخرجات", not [f for f in files if is_excluded(f)])
    ok("[مخرجات] مجلد lp/saber-digital-pro غير موجود", not (out / "lp" / "saber-digital-pro").exists())
    # (4) مطابقة بايتية لـGit
    ls = subprocess.run(["git", "ls-files", "-s", "-z"], cwd=ROOT, check=True, capture_output=True).stdout.split(b"\0")
    blobs = {}
    for e in ls:
        if e:
            meta, path = e.split(b"\t", 1); blobs[path.decode("utf-8")] = meta.split()[1].decode()
    bad = [f for f in files if blob_sha((out / f).read_bytes()) != blobs.get(f)]
    ok(f"[بايتات] كل الملفات المنشورة ({len(files)}) مطابقة لنسخة Git (blob sha1)", not bad, f"{bad[:6]} — إن كانت شجرة العمل فيها تعديلات غير مُضافة فاعمل git add/commit ثم أعد التشغيل")
    frozen = [f for f in files if f == "admin.html" or re.match(r"assets/js/admin-.*\.js$|assets/css/admin-.*\.css$|scripts/pagebuilder.*\.js$", f)]
    ok(f"[لوحة ALYSSUM] {len(frozen)} ملف لوحة منشور بلا أي اختلاف عن Git", len(frozen) > 30 and not [f for f in frozen if f in bad], len(frozen))
    for must in ["index.html", "admin.html", "VERSION", "CNAME", "sitemap.xml", "robots.txt", "assets/js/app.js", "shop.html", "account.html"]:
        if must in tset: ok(f"[ALYSSUM] {must} منشور", must in files)
    # (5) الخريطة
    sm = (out / "sitemap.xml").read_text(encoding="utf-8"); rb = (out / "robots.txt").read_text(encoding="utf-8")
    ok("[SEO] sitemap.xml بلا saber-digital-pro/sabyor", not re.search(r"saber-digital-pro|sabyor", sm, re.I))
    ok("[SEO] robots.txt بلا saber-digital-pro/sabyor", not re.search(r"saber-digital-pro|sabyor", rb, re.I))
    locs = re.findall(r"<loc>https://alyssumdz\.com(/[^<]*)</loc>", sm)
    def served(path):
        rel = path.lstrip("/")
        return (not rel and "index.html" in files) or rel in files or (rel.rstrip("/") + "/index.html") in files
    dangling = [l for l in locs if not served(l)]
    ok(f"[SEO] كل رابط في الخريطة ({len(locs)}) له ملف في المخرجات", not dangling, dangling[:6])
    # (6) إشارات داخل محتوى الويب
    WEB_RX = re.compile(r"lp/saber-digital-pro|apps/sabyor-verify|platform/verify/")
    ALLOW = {}   # بطاقة Sabyor أُزيلت من assets/data/static-pages.json: لا استثناءات
    web = [f for f in files if re.match(r"(assets|p|lp|blog|policy)/", f) or "/" not in f]
    hits = []
    for f in web:
        if f.rsplit(".", 1)[-1].lower() not in ("html", "js", "json", "css", "xml", "txt", "svg", "webmanifest"): continue
        t = (out / f).read_text(encoding="utf-8", errors="ignore")
        if WEB_RX.search(t) and f not in ALLOW: hits.append(f)
    ok(f"[محتوى] لا إشارة لمسارات SABYOR داخل {len(web)} ملف ويب منشور ", not hits, hits[:8])
    # (7) خادم حقيقي على المخرجات
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    class S(http.server.ThreadingHTTPServer):
        def handle_error(self, *a): pass  # انقطاع اتصال العميل بعد قراءة الحالة ليس خطأ اختبار
    srv = S(("127.0.0.1", 0), functools.partial(Q, directory=str(out)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    def code(path):
        try:
            with urllib.request.urlopen(base + path, timeout=10) as r:
                r.read(); return r.status
        except urllib.error.HTTPError as e: return e.code
    sab = ["/lp/saber-digital-pro/", "/lp/saber-digital-pro/index.html", "/lp/saber-digital-pro/ar/", "/lp/saber-digital-pro/fr/",
           "/lp/saber-digital-pro/apps/", "/lp/saber-digital-pro/apps/sabyor-verify/", "/lp/saber-digital-pro/ar/apps/sabyor-verify/",
           "/lp/saber-digital-pro/fr/apps/sabyor-verify/", "/lp/saber-digital-pro/apps/product-scout/", "/lp/saber-digital-pro/account/login/",
           "/lp/saber-digital-pro/assets/css/apps.css", "/lp/saber-digital-pro/assets/js/apps-card.js", "/lp/saber-digital-pro/seo-urls.txt",
           "/platform/verify/README.md", "/platform/verify/SECURITY.md", "/platform/verify/docs/CCP-FORENSICS.md", "/platform/verify/src/ccp/engine.js",
           "/platform/supabase/functions/verify-vision/core.js", "/platform/supabase/functions/sabyor-apps-proxy/core.js",
           "/scripts/sabyor/build.py", "/scripts/sabyor/content/apps.json", "/docs/architecture/sabyor-gateway/MIGRATION-SABYOR-COM.md"]
    missing_src = [u for u in sab if u.lstrip("/").rstrip("/") not in tset and not any(p.startswith(u.lstrip("/")) for p in tset)]
    ok(f"[404] قائمة روابط SABYOR ({len(sab)}) كلها مسارات حقيقية في Git (فلا يكون 404 بسبب خطأ إملائي)", not missing_src, missing_src)
    got = {u: code(u) for u in sab}
    ok(f"[404] كل روابط SABYOR ({len(sab)}) ترجع 404 على خادم المخرجات", all(c == 404 for c in got.values()), {u: c for u, c in got.items() if c != 404})
    sample = [p for r in rules for p in [q for q in tracked if (q.startswith(r) if r.endswith("/") else q == r)][:3]]
    got2 = {p: code("/" + p) for p in sample}
    ok(f"[404] عيّنة تلقائية ({len(sample)}) من كل قاعدة استثناء ترجع 404", all(c == 404 for c in got2.values()), {u: c for u, c in got2.items() if c != 404})
    al = [u for u in ["/", "/index.html", "/admin.html", "/shop.html", "/account.html", "/VERSION", "/sitemap.xml", "/robots.txt", "/assets/js/app.js", "/lp/honey-focus/", "/lp/ruqya-booking/", "/p/"] if (u.lstrip("/") in tset or (u.lstrip("/") + "index.html") in tset or u == "/" or (u.lstrip("/").rstrip("/") + "/index.html") in tset)]
    gal = {u: code(u) for u in al}
    ok(f"[200] صفحات ALYSSUM الأساسية ({len(al)}) تعمل على خادم المخرجات", len(al) >= 8 and all(c == 200 for c in gal.values()), gal)
    srv.shutdown()

# (8) المصدر باقٍ في Git
for must in ["scripts/sabyor/build.py", "scripts/sabyor/pages.json", "platform/verify/wrangler.toml", "lp/saber-digital-pro/index.html", "lp/saber-digital-pro/apps/sabyor-verify/index.html", "platform/supabase/functions/verify-vision/core.js"]:
    ok(f"[Git] {must} ما زال متتبَّعاً", must in tset)
print(f"\nالنتيجة: {ok_n} ناجح، {fail_n} فاشل"); sys.exit(1 if fail_n else 0)
