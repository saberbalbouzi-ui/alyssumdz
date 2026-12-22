#!/usr/bin/env python3
"""يتحقق من حزمة dist/sabyor-pages/site قبل أي رفع (بلا شبكة). رمز الخروج 0 فقط إن نجحت كل الفحوص."""
import os, sys, re, pathlib, json, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[3]
SITE = ROOT / "dist/sabyor-pages/site"; ZIP = ROOT / "dist/sabyor-site.zip"
BASE = "https://sabyor.com"; PANEL = "https://alyssumdz.com/admin.html"
res = []
def ok(name, cond, info=""): res.append((name, bool(cond), info)); print(("PASS " if cond else "FAIL ") + name + (" | " + str(info) if info and not cond else ""))

htmls = sorted(SITE.rglob("*.html"))
files = [f for f in SITE.rglob("*") if f.is_file()]
ok("الحزمة موجودة وفيها صفحات", len(htmls) > 20, len(htmls))
ok("حدود Pages: أقل من 20000 ملف، وكل ملف أقل من 25MiB", len(files) < 20000 and all(f.stat().st_size < 25 * 1048576 for f in files), len(files))
ok("الزِّب موجود وأقل من 25MB", ZIP.exists() and ZIP.stat().st_size < 25 * 1048576, ZIP.stat().st_size if ZIP.exists() else 0)
if ZIP.exists():
    names = set(zipfile.ZipFile(ZIP).namelist()); disk = {f.relative_to(SITE).as_posix() for f in files}
    ok("الزِّب يطابق المجلد حرفياً (نفس الملفات)", names == disk, len(names ^ disk))
for need in ("index.html", "ar/index.html", "fr/index.html", "ecommerce/index.html", "apps/index.html", "fr/apps/index.html", "ar/apps/index.html", "apps/product-scout/index.html", "apps/sabyor-verify/index.html", "fr/apps/sabyor-verify/index.html", "ar/apps/sabyor-verify/index.html", "account/login/index.html", "account/register/index.html", "account/workspace/index.html", "account/sites/index.html", "dashboard/index.html", "404.html", "robots.txt", "sitemap.xml", "_worker.js"):
    ok("وجود " + need, (SITE / need).exists())
ok("لا مسار lp/saber-digital-pro في أي ملف", not any("lp/saber-digital-pro" in f.read_text(encoding="utf-8", errors="ignore") for f in files if f.suffix in (".html", ".js", ".css", ".xml", ".txt", ".json")))
# alyssumdz.com مسموح فقط كرابط لوحة الإدارة
bad = []
for f in files:
    if f.suffix not in (".html", ".js", ".css", ".xml", ".txt", ".json"): continue
    for m in re.finditer(r"alyssumdz\.com[^\"'\s<)]*", f.read_text(encoding="utf-8", errors="ignore")):
        if m.group(0) != "alyssumdz.com/admin.html" and not m.group(0).startswith("alyssumdz.com/admin.html"): bad.append((f.name, m.group(0)))
ok("alyssumdz.com لا يظهر إلا كرابط لوحة الإدارة", not bad, bad[:3])
# canonical / hreflang / og:url على sabyor.com
idx = [f for f in htmls if "demo" not in f.parts and "dashboard" not in f.parts and f.name == "index.html"]
badc = [f.relative_to(SITE).as_posix() for f in idx if f.parent.name not in ("login", "register", "reset", "verify", "account", "sites", "workspace") and not re.search(r'rel="canonical" href="%s/' % re.escape(BASE), f.read_text(encoding="utf-8"))]
ok("canonical على sabyor.com في صفحات الفهرسة", not badc, badc[:3])
badh = [f.relative_to(SITE).as_posix() for f in idx if 'hreflang=' in f.read_text(encoding="utf-8") and re.search(r'hreflang="[^"]+" href="(?!%s)' % re.escape(BASE), f.read_text(encoding="utf-8"))]
ok("كل hreflang على sabyor.com", not badh, badh[:3])
badog = [f.relative_to(SITE).as_posix() for f in idx if re.search(r'property="og:(url|image)" content="https?://(?!sabyor\.com)', f.read_text(encoding="utf-8"))]
ok("og:url وog:image على sabyor.com", not badog, badog[:3])
# الروابط المحلية والأصول تحل إلى ملفات فعلية
def resolve(page, ref):
    if re.search(r"[$'+{}]", ref): return True                    # قوالب JS داخل الصفحة لا روابط فعلية
    ref = ref.split("#")[0].split("?")[0]
    if not ref or re.match(r"^(https?:|mailto:|tel:|data:|javascript:|//)", ref): return True
    t = (SITE / ref.lstrip("/")) if ref.startswith("/") else (page.parent / ref)
    t = t.resolve()
    return t.exists() if t.is_file() or not str(t).endswith("/") and t.suffix else (t / "index.html").exists() or t.is_file()
broken = []
for p in htmls:
    t = p.read_text(encoding="utf-8")
    for m in re.finditer(r'(?:href|src)="([^"]+)"', t):
        if not resolve(p, m.group(1)): broken.append((p.relative_to(SITE).as_posix(), m.group(1)))
ok("لا روابط/أصول محلية مكسورة في أي صفحة", not broken, broken[:5])
# robots / sitemap
sm = (SITE / "sitemap.xml").read_text(encoding="utf-8"); locs = re.findall(r"<loc>([^<]+)</loc>", sm)
ok("كل loc في sitemap على sabyor.com ويقابل ملفاً", locs and all(u.startswith(BASE + "/") and ((SITE / u[len(BASE) + 1:]) / "index.html").exists() or u == BASE + "/" for u in locs), len(locs))
rb = (SITE / "robots.txt").read_text(encoding="utf-8")
ok("robots.txt يشير إلى sitemap ويحجب الحساب واللوحة والمعاينات", "Sitemap: %s/sitemap.xml" % BASE in rb and all(x in rb for x in ("/account/", "/dashboard/", "/demo/")))
# الدخول والتسجيل
reg = (SITE / "account/register/index.html").read_text(encoding="utf-8")
OPEN = os.environ.get("SABYOR_SIGNUP_OPEN", "1") == "1"
ok("حالة التسجيل في الحزمة مطابقة للمقصود (%s)" % ("مفتوح" if OPEN else "مغلق"), (('type="password"' in reg or 'data-signup-form' in reg or 'sabyor-geo' in reg) if OPEN else ('sabyor-geo' not in reg)), re.findall(r'<meta name="sabyor-[a-z]+"[^>]*>', reg)[:3])
if OPEN: ok("بيانات الولايات والبلديات موجودة في الحزمة", (SITE / "assets/data/geo-dz.json").is_file())
login = (SITE / "account/login/index.html").read_text(encoding="utf-8")
ok("رابط لوحة الإدارة المطلق موجود وهو الوحيد المطلق إلى alyssumdz.com", PANEL in (SITE / "account/account/index.html").read_text(encoding="utf-8"))
import base64
def _jwt_roles(txt):
    roles = []
    for m in re.finditer(r"eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}", txt):
        s = m.group(1); s += "=" * (-len(s) % 4)
        try: roles.append(json.loads(base64.urlsafe_b64decode(s)).get("role"))
        except Exception: pass
    return roles
allroles = [r for f in files if f.suffix in (".html", ".js", ".json") for r in _jwt_roles(f.read_text(encoding="utf-8", errors="ignore"))]
ok("لا مفتاح service_role حقيقي ولا مفاتيح Stripe: أي JWT في الحزمة دوره anon فقط", all(r == "anon" for r in allroles) and not any(re.search(r"sk_live|sk_test", f.read_text(encoding="utf-8", errors="ignore")) for f in files if f.suffix in (".html", ".js", ".json")), allroles)
w = (SITE / "_worker.js").read_text(encoding="utf-8")
ok("_worker.js يحوّل /apps/sabyour-verify (الاسم البديل) إلى /apps/sabyor-verify/", "sabyour-verify" in w and "apps/sabyor-verify/" in w)
ok("الحزمة تحوي سكربتا بطاقة التطبيق وصفحتي المركز والتطبيق في sitemap (وصفحة apps/account خارجه)", (SITE / "assets/js/apps-card.js").is_file() and (SITE / "assets/js/portal-auth.js").is_file() and BASE + "/apps/" in sm and BASE + "/apps/product-scout/" in sm and BASE + "/apps/sabyor-verify/" in sm and "/apps/account/" not in sm)
def _h(p): return (SITE / p / "index.html").read_text(encoding="utf-8")
ok("صفحة Verify (3 لغات) تحمل البطاقة وميتا الحساب وسكربتيها؛ وصفحتا المركز وProduct Scout لا تحملانها", all("data-appcard" in _h(p) and 'name="sabyor-api"' in _h(p) and "apps-card.js" in _h(p) for p in ("apps/sabyor-verify", "fr/apps/sabyor-verify", "ar/apps/sabyor-verify")) and not any("data-appcard" in _h(p) or "apps-card.js" in _h(p) for p in ("apps", "ar/apps", "fr/apps", "apps/product-scout")))
ok("ميتا returnTo=appverify في صفحة الدخول تشير إلى /apps/sabyor-verify/ (لا المسار القديم)", 'name="sabyor-url-appverify" content="../../apps/sabyor-verify/"' in _h("account/login") and 'name="sabyor-url-apps"' not in _h("account/login"))
ok("بطاقة Verify في كتالوج /apps/ تقود إلى صفحتها", 'data-app="sabyor-verify"' in _h("apps") and 'href="sabyor-verify/"' in _h("apps"))
ok("_worker.js يحوّل www إلى النطاق الأساسي ويمرّر ASSETS", "www.sabyor.com" in w and "env.ASSETS.fetch" in w)
f = sum(1 for _, c, _ in res if not c); print("\nPASS=%d FAIL=%d" % (len(res) - f, f)); sys.exit(1 if f else 0)
