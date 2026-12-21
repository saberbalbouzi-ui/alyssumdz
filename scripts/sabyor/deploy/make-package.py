#!/usr/bin/env python3
"""يجهّز حزمة sabyor.com لـCloudflare Pages: dist/sabyor-pages/site (مجلد الرفع) + dist/sabyor-site.zip. لا نشر ولا شبكة.
التشغيل من جذر المستودع:  python3 scripts/sabyor/deploy/make-package.py
- يبني الموقع بـSABYOR_BASE=https://sabyor.com وSABYOR_PANEL_URL=https://alyssumdz.com/admin.html (يمرّ عبر build.py --out فلا يلمس المخرجات الحية lp/saber-digital-pro).
- التسجيل العام **مفتوح** في الحزمة (قرار صاحب المنتج 2026-12-13)؛ SABYOR_SIGNUP_OPEN=0 يعيد إغلاقه. النسخة القديمة على alyssumdz.com/lp/saber-digital-pro لا تُلمس. يضيف robots.txt وsitemap.xml (3 لغات + hreflang) و404.html و_worker.js."""
import os, sys, shutil, subprocess, zipfile, pathlib, re
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DIST = ROOT / "dist"
PKG = DIST / "sabyor-pages"
SITE = PKG / "site"
BASE = "https://sabyor.com"
PANEL = "https://alyssumdz.com/admin.html"

def build():
    if PKG.exists(): shutil.rmtree(PKG)
    env = dict(os.environ, SABYOR_BASE=BASE, SABYOR_PANEL_URL=PANEL, SABYOR_SCOUT_URL=BASE + "/apps/scout/")
    env["SABYOR_SIGNUP_OPEN"] = os.environ.get("SABYOR_SIGNUP_OPEN", "1")
    r = subprocess.run([sys.executable, str(ROOT / "scripts/sabyor/build.py"), "--out", str(SITE)], env=env, cwd=ROOT, capture_output=True, text=True)
    if r.returncode: print(r.stdout, r.stderr); sys.exit(1)
    print(r.stdout.strip())

def static_assets():
    """الأصول الثنائية غير المولَّدة (صور WebP/AVIF وخطوط وصور المشاركة) تُنسخ من المخرجات الملتزمة؛ build.py لا يولّدها."""
    src = ROOT / "lp/saber-digital-pro"
    n = 0
    for sub in ("assets/img", "assets/fonts", "assets/brand"):
        for f in (src / sub).rglob("*"):
            if f.is_file(): d = SITE / f.relative_to(src); d.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(f, d); n += 1
    for f in (src / "assets").glob("og-*.jpg"): shutil.copy2(f, SITE / "assets" / f.name); n += 1
    return n

SCOUT_HTML = """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Product Scout — Sabyor</title>
<meta name="robots" content="noindex, nofollow">
<link rel="stylesheet" href="/apps/scout/scout-workspace.css">
<script src="/apps/scout/scout-cfg.js"></script>
</head>
<body>
<div id="sw-root" aria-live="polite"></div>
<noscript>JavaScript is required.</noscript>
<script src="/apps/scout/scout-workspace.js"></script>
</body>
</html>
"""

def scout_workspace():
    """مساحة عمل Product Scout على /apps/scout/ (صفحة واحدة ثلاثية اللغة داخلياً). الإعداد من config.py (رابط الخدمة والمفتاح العام فقط، لا أسرار): scout-cfg.js."""
    sys.path.insert(0, str(ROOT / "scripts/sabyor"))
    from core import config
    d = SITE / "apps" / "scout"; d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text(SCOUT_HTML, encoding="utf-8")
    shutil.copy(ROOT / "assets/css/scout-workspace.css", d / "scout-workspace.css")
    shutil.copy(ROOT / "assets/js/scout-workspace.js", d / "scout-workspace.js")
    cfg = {"auth": config.API_URL + "/auth/v1", "anon": config.API_KEY, "proxy": config.API_URL + "/functions/v1/scout-proxy"}
    (d / "scout-cfg.js").write_text("window.SCOUT_CFG=" + __import__("json").dumps(cfg, separators=(",", ":")) + ";\n", encoding="utf-8")

def sitemap():
    urls = [u.strip() for u in (SITE / "seo-urls.txt").read_text(encoding="utf-8").splitlines() if u.strip()]
    def key(u):
        p = u[len(BASE):] if u.startswith(BASE) else u
        return re.sub(r"^/(fr|ar)/", "/", p)
    groups = {}
    for u in urls: groups.setdefault(key(u), []).append(u)
    def lang(u): m = re.match(re.escape(BASE) + r"/(fr|ar)/", u); return m.group(1) if m else "en"
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for k in sorted(groups):
        alts = sorted(groups[k], key=lambda x: ("en", "fr", "ar").index(lang(x)))
        xdef = next(u for u in alts if lang(u) == "en")
        for u in alts:
            out.append("  <url><loc>%s</loc>" % u)
            for a in alts: out.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (lang(a), a))
            out.append('    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % xdef)
            out.append("  </url>")
    out.append("</urlset>")
    (SITE / "sitemap.xml").write_text("\n".join(out) + "\n", encoding="utf-8")
    (SITE / "robots.txt").write_text("User-agent: *\nAllow: /\nDisallow: /account/\nDisallow: /fr/account/\nDisallow: /ar/account/\nDisallow: /dashboard/\nDisallow: /demo/\nDisallow: /apps/scout/\n\nSitemap: %s/sitemap.xml\n" % BASE, encoding="utf-8")
    return len(urls)

NF = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>404 · Sabyor</title>
<style>:root{--bg:#0b0b0c;--fg:#f4f4f2;--mut:#a8a8a3;--lime:#e2fe17;--card:#151517;--line:#26262a}@media(prefers-color-scheme:light){:root{--bg:#f6f6f2;--fg:#151517;--mut:#55554f;--card:#fff;--line:#deded6}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px}
main{width:100%;max-width:520px;text-align:center}.code{font-size:56px;font-weight:800;margin:0}.logo{font-weight:800;font-size:22px;margin-bottom:18px}.logo b{background:var(--lime);color:#1f2123;border-radius:12px;padding:1px 10px;margin-inline-start:4px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin-top:12px;font-size:15px;line-height:1.7}.card a{display:inline-block;margin-top:6px;background:var(--lime);color:#1f2123;text-decoration:none;font-weight:700;border-radius:14px;padding:10px 18px;min-height:44px}
</style></head><body><main>
<div class="logo">Saby<b>or</b></div><p class="code">404</p>
<section class="card" lang="ar" dir="rtl">الصفحة غير موجودة.<br><a href="/ar/">العودة إلى الرئيسية</a></section>
<section class="card" lang="fr" dir="ltr">Page introuvable.<br><a href="/fr/">Retour à l'accueil</a></section>
<section class="card" lang="en" dir="ltr">Page not found.<br><a href="/">Back to home</a></section>
</main></body></html>
"""

def main():
    build()
    ns = static_assets()
    scout_workspace()
    n = sitemap()
    (SITE / "404.html").write_text(NF, encoding="utf-8")
    shutil.copy(HERE / "_worker.js", SITE / "_worker.js")
    (SITE / "seo-urls.txt").unlink()                                  # أداة بناء داخلية لا تُنشر
    zp = DIST / "sabyor-site.zip"
    if zp.exists(): zp.unlink()
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in sorted(SITE.rglob("*")):
            if f.is_file(): z.write(f, f.relative_to(SITE).as_posix())
    files = sum(1 for f in SITE.rglob("*") if f.is_file())
    print("package:", SITE, "| static assets:", ns, "| files:", files, "| sitemap urls:", n, "| zip: %s (%.1f MB)" % (zp, zp.stat().st_size / 1048576))

if __name__ == "__main__":
    main()
