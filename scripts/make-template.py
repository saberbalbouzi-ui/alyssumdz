#!/usr/bin/env python3
"""يولّد نسخة قالب نظيفة للبيع في dist/template (بلا منتجاتك ولا صورك ولا طلباتك ولا مفاتيحك).

  python3 scripts/make-template.py [--out dist/template] [--name "اسم المتجر"] [--wa 2135XXXXXXXX]

ثم يفحص النسخة بحثاً عن أي أثر لهويتك (الاسم، النطاق، الرقم، المنتجات، المشروع…) ويفشل إن وجد.
"""
import os, argparse, json, pathlib, re, shutil, struct, sys, zlib, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="dist/template")
ap.add_argument("--name", default="اسم متجرك")
ap.add_argument("--wa", default="213000000000")
ap.add_argument("--ai-token", default="", help="رمز موقع العميل لخدمة التوليد (من لوحة المزوّد ← إعدادات API) يُضمَّن في config.js فلا يحتاج العميل مفتاحاً")
ap.add_argument("--update", action="store_true", help="مع --target php: حزمة تحديث تحوي الكود فقط ولا تمسّ بيانات الزبون")
ap.add_argument("--remote", action="store_true", help="مع --update: حزمة للتحديث عن بُعد (الملفات المشتركة فقط، بلا update.php)")
ap.add_argument("--channel", default="https://raw.githubusercontent.com/saberbalbouzi-ui/alyssumdz/main/releases", help="رابط قناة التحديث (مجلد releases)")
ap.add_argument("--pubkey", default="releases/pubkey.pem", help="المفتاح العام لتوقيع التحديثات")
ap.add_argument("--kind", choices=["physical", "digital", "ask", "web"], default="ask", help="نوع المتجر: web موقع ويب بلا تجارة (نسخة لوحة design، بلا منتج تجريبي ولا سكربتات تجارة) | physical مادي | digital رقمي | ask (الافتراضي) يختاره الزبون عند أول دخول للوحة")
ap.add_argument("--target", choices=["github", "php"], default="github", help="github: القالب الحالي (Supabase+GitHub) | php: حزمة للاستضافة العادية")
a = ap.parse_args()
OUT = (ROOT / a.out).resolve()

def _owner_only():
    """ما يخصّ متجر البائع ولا يصل أي عميل: قوالب/صور/ملفات مذكورة في shared-files.json تحت owner_only (أنماط glob)"""
    import fnmatch
    d = json.loads((ROOT / "shared-files.json").read_text(encoding="utf-8")).get("owner_only", {})
    pats = list(d.get("files", []))
    return (lambda rel: any(fnmatch.fnmatch(rel, g) for g in pats)), set(d.get("template_ids", []))

def _scrub_pairs(name, wa):
    return [("0559 23 72 39", wa), ("0541 13 81 89", wa), ("213541138189", "213550000000"), ("alyssum_", "store_"), ("alyssumdz.com", "example.com"), ("saberbalbouzi-ui", "your-account"), ("alyssumdz", "your-repo"),
            ("213559237239", "213550000000"), ("anti-acne", "demo"), ("ALYSSUM DZ", name), ("ALYSSUM", name), ("أليسوم", name), ("alyssum", "store"), ("qvdaiundlkfbmjlummni", "YOUR_PROJECT_REF")]

def _leak_scan(root_dir, slugs):
    """يفحص مجلداً (حزمة تثبيت أو تحديث) بحثاً عن أي أثر لهوية البائع: أسماء، أرقام، حسابات، مفاتيح، سلاجات منتجاته"""
    bad = [r"ruqya_(?:book|lookup|taken)|ruqya_bookings|admin-ruqya|tab-ruqya|admin-waqs|tab-waqs|WhatsApp Quick Sender|owner_inbox|tab-waqsin", r"SELLER:\s*true", r"alyssum", "أليسوم", "ألي<span", "213559237239", r"(?<!\d)0559(?!\d)", "saberbalbouzi", "balbouzi", "qvdaiundlkfbmjlummni", "AKfycb", "sb_publishable", "ADMIN-2026"] + [r"(?<=[\"'/])" + re.escape(x) + r"(?=[\"'/])" for x in slugs if x not in ("demo", "test")]
    _sk = re.search(r'SAAS_KEY:\s*"(sb_publishable_[^"]+)"', (ROOT / "assets/js/config.js").read_text(encoding="utf-8"))
    allowed = re.compile(r"alyssum\s+(?:api|الذكية|الذكي|3d|box|mockup|studio|pack)|تقنية\s+alyssum|technologie\s+(?:ia\s+)?alyssum|\(alyssum\)|issuer:\s*\"alyssum\"|\"alyssum \"\s*\+" + (r"|" + re.escape(_sk.group(1)) if _sk else ""), re.I)
    hits = []
    for f in root_dir.rglob("*"):
        if f.is_file() and f.suffix in {".html", ".js", ".json", ".md", ".sql", ".sh", ".py", ".svg", ".css", ".txt"}:
            t = allowed.sub(lambda m: " " * len(m.group(0)), f.read_text(encoding="utf-8", errors="ignore"))
            for b in bad:
                for m in re.finditer(b, t, re.I):
                    hits.append((str(f.relative_to(root_dir)), b, t[max(0, m.start() - 30):m.end() + 30].replace("\n", " ")))
    return hits
REMOTE_SKIP = {"manifest-admin.webmanifest"}   # v1.89.1208 أدرجته في shared-files.json دون القائمة البيضاء للمحدِّث ← رفض forbidden_path لأي تحديث عن بُعد
if a.update:
    if a.target != "php": sys.exit("--update يتطلب --target php")
    import subprocess, tempfile
    tmp = ROOT / "dist" / ("_upd_" + OUT.name)
    r = subprocess.run([sys.executable, __file__, "--target", "php", "--out", str(tmp.relative_to(ROOT)), "--name", a.name, "--wa", a.wa, "--channel", a.channel, "--pubkey", a.pubkey], capture_output=True, text=True)
    if r.returncode != 0: print(r.stdout, r.stderr); sys.exit("فشل توليد الحزمة (فحص التسرّب؟)")
    if OUT.exists(): shutil.rmtree(OUT)
    keep = json.loads((ROOT / "shared-files.json").read_text(encoding="utf-8"))["shared"] + ["version.json"]
    exp = []
    for rel in keep:                                            # «dir/**» = كل ملفات المجلد (مكتبة الملصقات)
        if rel.endswith("/**"): exp += sorted(str(f.relative_to(ROOT)) for f in (ROOT / rel[:-3]).rglob("*") if f.is_file())
        else: exp.append(rel)
    exp = [r for r in exp if not r.startswith("scripts/")]      # سكربتات البناء تخص مستودع GitHub لا استضافة PHP (والمحدِّث يرفضها)
    if a.remote: exp = [r for r in exp if r not in REMOTE_SKIP]   # ملفات لا يقبلها محدِّث المواقع القائمة (قائمته البيضاء أقدم من الإصدار الذي أضافها): تُشحن بالتثبيت الأول فقط
    is_owner, owner_ids = _owner_only()
    TEXT = {".html", ".js", ".json", ".md", ".css", ".sql", ".sh", ".py", ".webmanifest", ".txt", ".svg"}
    for rel in exp:
        if is_owner(rel): continue                                  # ملفات متجر البائع (قالب أليسوم وصوره…) لا تصل أي عميل
        from_src = not (tmp / rel).exists()
        src = ROOT / rel if from_src else tmp / rel               # ما لا يدخل الحزمة الأساسية (قوالب، صور) يُنسخ من المصدر
        if not src.exists(): print("تحذير: ملف مشترك مفقود في المصدر:", rel); continue
        (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
        if rel == "assets/pages/templates/index.json":              # فهرس المكتبة للعميل بلا قوالب البائع (alyssum/owner)
            idx = [x for x in json.loads(src.read_text(encoding="utf-8")) if not (x.get("alyssum") or x.get("owner") or x.get("id") in owner_ids)]
            (OUT / rel).write_text(json.dumps(idx, ensure_ascii=False, indent=1), encoding="utf-8")
        elif from_src and src.suffix in TEXT:                       # ملف منسوخ من المصدر لم يمرّ بتنظيف الحزمة الأساسية: يُنظَّف بالقواعد نفسها
            t = src.read_text(encoding="utf-8")
            for o, nw in _scrub_pairs(a.name.replace('"', "'").replace("\\", ""), a.wa): t = t.replace(o, nw)
            (OUT / rel).write_text(t, encoding="utf-8")
        else: shutil.copy2(src, OUT / rel)
    if not a.remote:
        # تحديث يدوي: يحمل أيضاً ملفات إعداد المحدِّث لتفعيل التحديث عن بُعد في المواقع القديمة (لا تدخل القناة البعيدة)
        (OUT / "api").mkdir(parents=True, exist_ok=True)
        for rel in ("api/update-config.php", "api/update-key.pem", "api/index.php"):   # index.php يحمل بوابة التحديث (updAllowed) ومنطق الخادم: لا يصل للمواقع القديمة إلا بالتحديث اليدوي
            if (tmp / rel).exists(): shutil.copy2(tmp / rel, OUT / rel)
        if (tmp / "api/shipping").exists(): shutil.copytree(tmp / "api/shipping", OUT / "api/shipping", dirs_exist_ok=True)
        upd = (ROOT / "platform/php-edition/update.php").read_text(encoding="utf-8").replace("__DEFAULT_NAME__", a.name).replace("__DEFAULT_WA__", a.wa)
        (OUT / "update.php").write_text(upd, encoding="utf-8")
    shutil.rmtree(tmp)
    ver = json.loads((OUT / "version.json").read_text())["version"]
    if not a.remote: (OUT / "README-UPDATE.txt").write_text(f"""تحديث الموقع إلى الإصدار {ver}

1) ارفع محتوى هذا المجلد فوق ملفات الموقع في الاستضافة واقبل استبدال الملفات المتشابهة.
2) سجّل الدخول من admin.html كمدير، ثم افتح https://نطاقك/update.php (مرة واحدة، يحذف نفسه).
لا يمسّ هذا التحديث: كلمة المرور، الطلبات، المنتجات، الصور، الإعدادات، رسوم التوصيل.
احتفظ بنسخة احتياطية من مجلد الموقع قبل التحديث.
""", encoding="utf-8")
    _slugs = re.findall(r'"slug":"([^"]+)"', (ROOT / "assets/js/data.js").read_text(encoding="utf-8"))
    hits = _leak_scan(OUT, _slugs)                               # حزمة التحديث تُفحص كالحزمة الأساسية: لا أثر لهوية البائع (اسم/رقم/حساب/صور) يصل العميل
    for h in hits[:60]: print("تسرّب:", *h)
    if hits: sys.exit(f"{len(hits)} أثر لهوية البائع في حزمة التحديث — لم تُعتمد")
    print(f"✅ حزمة تحديث الإصدار {ver}:", OUT, "—", sum(1 for x in OUT.rglob("*") if x.is_file()), "ملفاً — ✅ لا آثار لهوية البائع")
    sys.exit(0)
if ROOT not in OUT.parents:
    sys.exit("المسار يجب أن يكون داخل المستودع")

# اقرأ منتجاتك الحالية لاستعمالها في فحص التسرّب فقط
data = (ROOT / "assets/js/data.js").read_text(encoding="utf-8")
slugs = re.findall(r'"slug":"([^"]+)"', data)

if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)

def cp(rel, dest=None):
    s = ROOT / rel; d = OUT / (dest or rel)
    d.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(s, d) if s.is_dir() else shutil.copy2(s, d)

for rel in ["admin.html", "assets/css", "assets/js", "assets/data", ("platform/supabase", "supabase"), "p/_template", "order-embed.html", "assets/fonts", "assets/img/placeholder", "assets/img/stickers", "assets/img/tools", "scripts/rebrand.py", "scripts/build-page-template.py", "scripts/setup-supabase.sh", "scripts/clone-render.js", ".github/workflows/clone-page.yml", ".github/workflows/speed-test.yml", "scripts/speed-run.mjs", "assets/ext"]:
    cp(*rel) if isinstance(rel, tuple) else cp(rel)

# موقع web: «Sabyor Studio» (ستوديو التصميم ومولّد الصور) غير مثبَّتة افتراضياً وتُضاف بالاختيار من «الإضافات» (rm = غير مثبَّتة)
if a.kind == "web":
    _ap = OUT / "assets/data/apps.json"; _aj = json.loads(_ap.read_text(encoding="utf-8")) if _ap.exists() else {"v": 1, "off": [], "rm": []}
    _aj["rm"] = sorted(set(_aj.get("rm") or []) | {"studio"}); _aj["off"] = sorted(set(_aj.get("off") or []) | {"studio"})
    _ap.write_text(json.dumps(_aj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
# موقع web: مكتبة قوالب «موقع كامل» جاهزة من أول تثبيت (الفهرس يحوي قوالب web فقط؛ قوالب المتاجر ونماذج الطلب لا تدخل نسخة بلا تجارة)
if a.kind == "web":
    _td = ROOT / "assets/pages/templates"; _wi = [x for x in json.loads((_td / "index.json").read_text(encoding="utf-8")) if x.get("web")]
    (OUT / "assets/pages/templates/thumbs").mkdir(parents=True, exist_ok=True)
    (OUT / "assets/pages/templates/index.json").write_text(json.dumps(_wi, ensure_ascii=False, indent=1), encoding="utf-8")
    for _x in _wi:
        shutil.copy2(_td / (_x["id"] + ".json"), OUT / "assets/pages/templates" / (_x["id"] + ".json"))
        for _im in sorted(set(re.findall(r"assets/img/tpl/[A-Za-z0-9_./-]+\.(?:webp|png|jpg|svg)", (_td / (_x["id"] + ".json")).read_text(encoding="utf-8")))):
            if (ROOT / _im).exists(): (OUT / _im).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(ROOT / _im, OUT / _im)
        for _sfx in (".jpg", "-full.jpg"):
            if (_td / "thumbs" / (_x["id"] + _sfx)).exists(): shutil.copy2(_td / "thumbs" / (_x["id"] + _sfx), OUT / "assets/pages/templates/thumbs" / (_x["id"] + _sfx))

# مواعيد الرقية والحجز خاصة بموقع البائع فقط: لا تدخل أي حزمة عميل (لوحة/إعدادات/مساعدة/قاعدة بيانات/بيانات صفحات)
_adm = OUT / "admin.html"; _t = _adm.read_text(encoding="utf-8")
_t = re.sub(r"<!--RUQYA:start-->.*?<!--RUQYA:end-->\n?", "", _t, flags=re.S); _t = re.sub(r"^[ \t]*ruqya:'[^\n]*\n", "", _t, flags=re.M); _t = re.sub(r"<!--WAQS:start-->.*?<!--WAQS:end-->\n?", "", _t, flags=re.S); _t = re.sub(r"^[ \t]*waqs(?:in)?:'[^\n]*\n", "", _t, flags=re.M); _adm.write_text(_t, encoding="utf-8")
for _f in ("assets/js/admin-waqs.js", "assets/js/admin-waqs-lib.js", "assets/js/admin-waqs-inbox.js", "supabase/owner-inbox.sql", "supabase/owner-inbox-ingest.sql", "supabase/tests/owner-inbox-test.sql", "assets/js/admin-ruqya.js", "assets/data/ruqya-avis.json", "assets/data/names-fr.json", "supabase/ruqya.sql"): (OUT / _f).unlink(missing_ok=True)
# ملفات قاعدة البيانات الخاصة بمزوّد المنصة/صاحب الموقع لا تدخل حزمة العميل (apply-pending يحوي بريد المالك، وhub.sql لمشروع المزوّد)
for _f in ("supabase/apply-pending.sql", "supabase/hub.sql"): (OUT / _f).unlink(missing_ok=True)
# متابعة حالة مرضى الرقية (ruqya_fu_*) خاصة بالمالك: SQL واختباراته لا تصل أي حزمة عميل
for _f in ("supabase/ruqya-followup.sql", "supabase/ruqya-followup-v2-migrate.sql", "supabase/tests/ruqya-followup-stubs.sql", "supabase/tests/ruqya-followup-test.sql", "supabase/tests/ruqya-followup-test.sh"): (OUT / _f).unlink(missing_ok=True)
# دالتا ruqya_lookup وruqya_book في hardening-v01b.sql وسطر ruqya في اختبار RLS: تُحذفان من حزمة العميل (الرقية للبائع فقط)
_hs = OUT / "supabase/hardening-v01b.sql"
if _hs.exists():
    _t = _hs.read_text(encoding="utf-8"); _t = re.sub(r"-- RUQYA:start.*?-- RUQYA:end\n?", "", _t, flags=re.S); _hs.write_text(_t, encoding="utf-8")
_ts = OUT / "supabase/tests/v01-rls-test.sql"
if _ts.exists():
    _t = _ts.read_text(encoding="utf-8"); _t = re.sub(r"'ruqya_bookings',", "", _t); _t = re.sub(r"'public\.ruqya_taken\(''[0-9-]+''\)',", "", _t); _ts.write_text(_t, encoding="utf-8")
for _hn in ("admin-help.json", "admin-help.fr.json"):      # مقالات الرقية وWhatsApp Quick Sender (للبائع فقط) تُحذف من المساعدة بالعربية والفرنسية
    _hp = OUT / "assets/data" / _hn
    if not _hp.exists(): continue
    _h = json.loads(_hp.read_text(encoding="utf-8"))
    _hp.write_text(json.dumps([x for x in _h if "ruqya" not in json.dumps(x, ensure_ascii=False).lower() and "waqs" not in json.dumps(x, ensure_ascii=False).lower()], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

vals = {"SITE_NAME": a.name, "SITE_EN": a.name, "WA": a.wa, "YEAR": str(datetime.date.today().year)}
fill = lambda t: re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: vals.get(m.group(1), m.group(0)), t)

# الصفحة الرئيسية + صفحة منتج تجريبي
# موقع ويب (kind=web): رئيسية محايدة بلا سلة ولا منتجات ولا نصوص تجارة، ولا صفحات متجر/حسابي/تتبّع
(OUT / "index.html").write_text(fill((ROOT / "scripts/template" / ("index-web.html" if a.kind == "web" else "index.html")).read_text(encoding="utf-8")), encoding="utf-8")
# صفحتا المتجر وحسابي (تُولَّدان من هيدر وفوتر الرئيسية الجاهزة فتحملان هوية الزبون)
import subprocess, sys as _sys
if a.kind != "web": subprocess.run([_sys.executable, str(ROOT / "scripts/build-shop-pages.py"), str(OUT / "index.html"), str(OUT)], check=True)
demo = {"SLUG": "demo", "TITLE": "منتج تجريبي", "TITLE_URL": "%D9%85%D9%86%D8%AA%D8%AC%20%D8%AA%D8%AC%D8%B1%D9%8A%D8%A8%D9%8A", "DESC": "وصف المنتج التجريبي — عدّله أو احذفه من لوحة التحكم.", "SUB": "المنتجات", "CAT": "المنتجات"}
if a.kind != "web":   # موقع ويب بلا تجارة: لا صفحة منتج تجريبي
  page = (ROOT / "p/_template/index.html").read_text(encoding="utf-8").replace('<meta name="robots" content="noindex" data-template>\n', "")
  (OUT / "p/demo").mkdir(parents=True, exist_ok=True)
  (OUT / "p/demo/index.html").write_text(re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: {**vals, **demo}.get(m.group(1), m.group(0)), page), encoding="utf-8")

# صور محايدة
(OUT / "assets/img/demo").mkdir(parents=True, exist_ok=True)
shutil.copy2(ROOT / "scripts/template/demo.svg", OUT / "assets/img/demo/0.svg")
def png(w, h, rgb):
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b"")
(OUT / "assets/img/favicon.png").write_bytes(png(64, 64, (23, 63, 53)))

# تثبيت الموقع على الهاتف (PWA): مانيفست باسم الزبون + عامل الخدمة + أيقونات محايدة (يستبدلها الزبون بشعاره)
mf = json.loads((ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
mf["name"] = a.name; mf["short_name"] = a.name.split()[0][:12]; mf["description"] = a.name
(OUT / "manifest.webmanifest").write_text(json.dumps(mf, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
shutil.copy2(ROOT / "sw.js", OUT / "sw.js")
shutil.copy2(ROOT / "manifest-admin.webmanifest", OUT / "manifest-admin.webmanifest")      # لوحة التحكم قابلة للتثبيت كتطبيق (اسم عام بلا هوية)
for fn, sz in (("icon-192.png", 192), ("icon-512.png", 512), ("icon-maskable-512.png", 512), ("apple-touch-icon.png", 180)):
    (OUT / "assets/img" / fn).write_bytes(png(sz, sz, (23, 63, 53)))

# بيانات المتجر
(OUT / "assets/js/data.js").write_text(
    "/* منتجات المتجر — يُعدَّل تلقائياً من لوحة التحكم admin.html */\n"
    'var CATEGORIES = {"general":"المنتجات"};\n'
    "var PRODUCTS = " + json.dumps([] if a.kind == "web" else [{"slug": "demo", "title": "منتج تجريبي", "price": 2000, "old": 2800, "images": ["assets/img/demo/0.svg"],
        "desc": "وصف المنتج التجريبي — عدّله أو احذفه من لوحة التحكم.", "cat": "general", "active": True, "stock": None, "seoTitle": "", "seoDesc": "",
        "offers": [{"qty": 1, "price": 2000}, {"qty": 2, "price": 3600}, {"qty": 3, "price": 4800, "free": 1}]}], ensure_ascii=False) + ";\n", encoding="utf-8")
for f, v in {"coupons": "[]", "autodisc": "[]", "pixels": "[]", "agent-faq": "[]", "agent-training": '{"version":1,"scopes":{}}', "welcome": '{"enabled":false}', "payments": '{"byOrder":{},"manual":[],"updatedAt":""}'}.items():   # payments: أرقام طلبات ومبالغ المتجر الأصلي لا تنتقل (تسرّب سابق)
    (OUT / "assets/data" / (f + ".json")).write_text(v + "\n", encoding="utf-8")
# بيانات الموقع الخاصة بك لا تنتقل للزبون: إعدادات محايدة باسم الزبون ورقمه، ومنشورات/حملات فارغة
(OUT / "assets/data/store.json").write_text(json.dumps({"name": a.name, "tagline": "", "email": "", "phone": "", "wa": a.wa, "instagram": "", "address": "", "lang": "ar", "tz": "Africa/Algiers", "dateFmt": "DD/MM/YYYY", "timeFmt": "24", "weekStart": "sat", "currency": "دج", "maintenance": False, "maintMsg": "", "domain": {"mode": "own", "value": "", "status": ""}, **({"edition": "design", "kindAsk": False} if a.kind == "web" else {"kindAsk": True} if a.kind == "ask" else {"kind": a.kind, "kindAsk": False})}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(OUT / "assets/data/social.json").write_text(json.dumps({"v": 1, "settings": {"domain": "", "runner": False, "fbNative": True, "hashtags": []}, "rule": {"perDay": 3, "start": "10:00", "end": "21:00", "days": [0, 1, 2, 3, 4, 5, 6], "channels": ["fb", "ig"], "jitter": True}, "posts": [], "campaigns": []}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
(OUT / "assets/data/float-icons.json").write_text(json.dumps({"v": 1}, ensure_ascii=False) + "\n", encoding="utf-8")   # إعداد الأيقونات العائمة (صفحات/منتجات متجرك المحدّدة) لا ينتقل للزبون: الافتراضي كلها مطفأة
(OUT / "assets/data/med-notes.json").write_text(json.dumps({"slugs": [], "text": json.loads((ROOT / "assets/data/med-notes.json").read_text(encoding="utf-8"))["text"]}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")   # قائمة المنتجات الصحية خاصة بكل موقع (أسماء منتجاتك لا تُشحن)
for f in ("checkout.json", "landing-template-anti-acne.txt", "static-pages.json", "page-aliases.json"):   # الثاني: تعليمات صور منتجك الخاصة
    (OUT / "assets/data" / f).unlink(missing_ok=True)

# الإعدادات: هوية محايدة وبلا مفاتيح
cfg = (ROOT / "assets/js/config.js").read_text(encoding="utf-8")
cfg = re.sub(r"^\s*SELLER:.*\n", "", cfg, flags=re.M)
cfg = re.sub(r'API_URL:\s*"[^"]*"', 'API_URL: ""', cfg)
cfg = re.sub(r'ORDERS_BACKEND:\s*"[^"]*"', 'ORDERS_BACKEND: "supabase"', cfg)
if a.kind == "web": cfg = cfg.replace('ORDERS_BACKEND: "supabase",', 'COMMERCE: false,   /* موقع ويب بلا تجارة: فعّل التجارة لاحقاً بحذف هذا السطر وضبط نسخة اللوحة */\n  ORDERS_BACKEND: "supabase",', 1)
cfg = re.sub(r'SUPABASE_URL:\s*"[^"]*"', 'SUPABASE_URL: ""', cfg)
cfg = re.sub(r'SUPABASE_ANON_KEY:\s*"[^"]*"', 'SUPABASE_ANON_KEY: ""', cfg)
cfg = re.sub(r'PLATFORM_(?:URL|CART_KEY|ORDER_KEY|TRYON_KEY):\s*"[^"]*",?\s*', '', cfg)   # مفتاح التقاط السلال خاص بأليسوم
cfg = re.sub(r'AI_TOKEN:\s*"[^"]*"', 'AI_TOKEN: ' + json.dumps(a.ai_token if re.fullmatch(r"[a-f0-9]{32,80}", a.ai_token or "") else ""), cfg)   # رمز العميل لا رمزنا
cfg = re.sub(r'HUB_SITE:\s*"[^"]*"', 'HUB_SITE: ""', cfg)      # معرّف متجر أليسوم في خدمة النشر لا يدخل قوالب العملاء
site = 'SITE: {\n    name: %s,\n    domain: "example.com",\n    waNumber: %s,\n    instagram: "",\n    repoOwner: "",\n    repoName: "",\n  },' % (json.dumps(a.name, ensure_ascii=False), json.dumps(a.wa))
cfg = re.sub(r"SITE:\s*\{.*?\n  \},", site, cfg, flags=re.S)
(OUT / "assets/js/config.js").write_text(cfg, encoding="utf-8")

(OUT / "README.md").write_text("""# قالب متجر بالدفع عند الاستلام (عربي)

متجر ثابت على GitHub Pages مع لوحة تحكم (`admin.html`) وSupabase للطلبات والإحصاءات.

## البدء
1. أنشئ مستودعاً جديداً وارفع هذه الملفات، وفعّل GitHub Pages (وضع النطاق في ملف `CNAME`).
2. عدّل `CONFIG.SITE` في `assets/js/config.js` (الاسم، النطاق، واتساب، حساب GitHub والمستودع).
3. أنشئ مشروع Supabase وشغّل: `SUPABASE_PAT=... ./scripts/setup-supabase.sh <project_ref> <بريدك>` ثم ضع الرابط والمفتاح العام في `config.js`.
4. أنشئ مستخدم المدير في Supabase ← Authentication ← Users، وعطّل التسجيل العام.
5. افتح `admin.html`، سجّل الدخول، وأدخل توكن GitHub (Contents: write) في إعدادات GitHub، ثم أضف منتجاتك: تُنشأ صفحة كل منتج تلقائياً.
6. احذف المنتج التجريبي `demo` (ومجلد `p/demo`) بعد إضافة منتجاتك.

تفاصيل الأمان في `supabase/README.md`. لا تضع مفتاح `service_role` في المستودع أبداً.
""", encoding="utf-8")

# الوكيل الذكي: أفرغ معرفة منتجاتك (KNOWLEDGE/COMPLEMENTS) ونوايا المنتجات الخاصة بها؛ يتدرّب المشتري على منتجاته من اللوحة
ag = OUT / "assets/js/agent.js"
t = ag.read_text(encoding="utf-8")
for const in ("KNOWLEDGE", "COMPLEMENTS"):
    t, n = re.subn(r"(  const %s = )\{.*?\n  \};" % const, r"\1{};", t, count=1, flags=re.S)
    assert n == 1, const
sl = "|".join(re.escape(x) for x in slugs)
t = re.sub(r'^[ \t]*\{ re: /[^\n]*?, act: "(?:%s)" \},?\n' % sl, "", t, flags=re.M)
ag.write_text(t, encoding="utf-8")

# إزالة أي أثر لهويتك من نصوص الشيفرة (مفاتيح التخزين، أمثلة، اسم العلامة…)
NAME = a.name.replace('"', "'").replace("\\", "")
SCRUB = [("0559 23 72 39", a.wa), ("0541 13 81 89", a.wa), ("213541138189", "213550000000"), ("alyssum_", "store_"), ("alyssumdz.com", "example.com"), ("saberbalbouzi-ui", "your-account"), ("alyssumdz", "your-repo"),
         ("213559237239", "213550000000"), ("anti-acne", "demo"), ("ALYSSUM DZ", NAME), ("ALYSSUM", NAME), ("أليسوم", NAME), ("alyssum", "store"), ("qvdaiundlkfbmjlummni", "YOUR_PROJECT_REF")]
for f in OUT.rglob("*"):
    if f.is_file() and f.suffix in {".html", ".js", ".json", ".md", ".css", ".sql", ".sh", ".py", ".webmanifest"} and f.name not in ("make-template.py",):
        t = f.read_text(encoding="utf-8"); n = t
        for o, new in SCRUB:
            n = n.replace(o, new)
        if n != t:
            f.write_text(n, encoding="utf-8")

# عناصر المكتبة المدمجة الخاصة بالبائع (owner: true في admin-nav.js، مثل «هبوط: عسل التركيز») تُحذف من كود العميل (وفي الكود حارس وقت التشغيل أيضاً)
_nav = OUT / "assets/js/admin-nav.js"
if _nav.exists():
    _ls = _nav.read_text(encoding="utf-8").split("\n")
    _keep = [l for l in _ls if not re.match(r'^\s*\{ id: "[^"]+".*\bowner: true \},?\s*$', l)]
    if len(_keep) != len(_ls):
        for _i in range(1, len(_keep)):                          # آخر عنصر في المصفوفة: لا فاصلة قبل «];»
            if _keep[_i].strip() == "];" and _keep[_i - 1].rstrip().endswith("},"): _keep[_i - 1] = _keep[_i - 1].rstrip()[:-1]
        _nav.write_text("\n".join(_keep), encoding="utf-8")

# نقاط دخول هبوط «عسل التركيز» (صفحة البائع): زرّ شريط المنشئ في admin.html ومصفوفة TPL القديمة في admin-nav.js؛ الملف نفسه لا يُشحن للعميل
_adm = OUT / "admin.html"
if _adm.exists():
    _t = _adm.read_text(encoding="utf-8"); _n = "\n".join(l for l in _t.split("\n") if "PBAdmin.openTemplate('focus-honey')" not in l)
    if _n != _t: _adm.write_text(_n, encoding="utf-8")
if _nav.exists():
    _t = _nav.read_text(encoding="utf-8"); _n = re.sub(r'const TPL = \[\{ id: "focus-honey"[^\n]*\}\];', "const TPL = [];", _t)
    if _n != _t: _nav.write_text(_n, encoding="utf-8")

(OUT / "LICENSE.md").write_text("""# ترخيص استعمال القالب

> نص مبدئي للتعديل فقط، وليس استشارة قانونية. اعرضه على محامٍ قبل اعتماده.

1. يمنح البائع المشتري ترخيصاً غير حصري وغير قابل للتحويل لاستعمال هذا القالب وتعديله في **متجر واحد** يملكه المشتري.
2. لا يجوز إعادة بيع القالب أو توزيعه أو نشره علناً، كلياً أو جزئياً، ولا استعماله في أكثر من متجر دون اتفاق مكتوب.
3. يبقى البائع مالكاً للشيفرة الأصلية وله حق بيعها لآخرين.
4. يُقدَّم القالب «كما هو» دون ضمان نتيجة تجارية. مسؤولية المنتجات والمحتوى والزبائن والامتثال للقوانين على المشتري.
5. بيانات الزبائن والطلبات في مشروع Supabase الخاص بالمشتري ملك له، ولا يحتفظ البائع بأي نسخة منها.
""", encoding="utf-8")

# ── الهدف php: حزمة للرفع على أي استضافة PHP (بدون Supabase وGitHub)
if a.target == "php":
    import secrets
    shutil.rmtree(OUT / "supabase", ignore_errors=True)
    shutil.rmtree(OUT / "scripts", ignore_errors=True)          # أدوات البائع (Python) لا تلزم الزبون، وتمنع استيراد Hostinger للأرشيف
    (OUT / "scripts/setup-supabase.sh").unlink(missing_ok=True)
    shutil.copytree(ROOT / "platform/php-edition/api", OUT / "api")
    shutil.copytree(ROOT / "platform/php-edition/nginx", OUT / "nginx")      # حماية Nginx الجاهزة (قاعدة + سكربت تطبيق تلقائي وفحص فعلي)
    os.chmod(OUT / "nginx/apply-nginx-protection.sh", 0o755)
    # وحدة تجميع شركات التوصيل: المصدر + الربط + مخطط SQLite فقط (بلا webhook/bootstrap/README/data المستقلة)
    _sh = OUT / "api/shipping"; shutil.copytree(ROOT / "platform/php-edition/shipping/src", _sh / "src")
    for _f in ("integration.php", "schema.sqlite.sql"): shutil.copy2(ROOT / "platform/php-edition/shipping" / _f, _sh / _f)
    (_sh / "data").mkdir(exist_ok=True); shutil.copy2(ROOT / "platform/php-edition/shipping/data/status-dict.json", _sh / "data/status-dict.json")   # قواميس الحالات (StatusMapper)
    shutil.copy2(ROOT / "platform/php-edition/shipping/data/geo.json", _sh / "data/geo.json")   # كتالوجنا للولايات/البلديات (المعايرة عند أول ربط)
    (_sh / ".htaccess").write_text("<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n", encoding="utf-8")
    code = "-".join(secrets.token_hex(2).upper() for _ in range(4))
    import subprocess
    h = subprocess.check_output(["php", "-r", "echo password_hash($argv[1], PASSWORD_DEFAULT);", code], text=True)
    ins = (ROOT / "platform/php-edition/install.php").read_text(encoding="utf-8").replace("__INSTALL_CODE_HASH__", h).replace("__DEFAULT_NAME__", a.name).replace("__DEFAULT_WA__", a.wa).replace("__COMMERCE__", "0" if a.kind == "web" else "1")
    (OUT / "install.php").write_text(ins, encoding="utf-8")
    (OUT / "api/update-config.php").write_text("<?php\nreturn " + "['channel' => " + json.dumps(a.channel) + "];\n", encoding="utf-8")
    pk = ROOT / a.pubkey
    if pk.exists(): shutil.copy2(pk, OUT / "api/update-key.pem")
    else: print("⚠️ لا يوجد مفتاح توقيع (" + a.pubkey + "): التحديث عن بُعد معطّل في هذه الحزمة")
    cfgp = OUT / "assets/js/config.js"; c = cfgp.read_text(encoding="utf-8")
    c = c.replace('ORDERS_BACKEND: "supabase",', 'ORDERS_BACKEND: "sheets",\n  BACKEND: "php",')
    cfgp.write_text(c, encoding="utf-8")
    (OUT / "README.md").write_text("""# متجرك — دليل التثبيت

1. ارفع محتويات هذا المجلد كاملة إلى مجلد الموقع في الاستضافة (public_html).
2. افتح `https://نطاقك/install.php` وأدخل رمز التثبيت الذي سلّمه لك البائع، واختر كلمة مرور قوية.
3. بعد النجاح يُحذف ملف التثبيت تلقائياً. ادخل إلى `https://نطاقك/admin.html` بكلمة المرور.
4. أضف منتجاتك من اللوحة: تُنشأ صفحة كل منتج تلقائياً. احذف المنتج التجريبي `demo` بعد ذلك.

المتطلبات: PHP 8.1 فأعلى مع `pdo_sqlite` و`fileinfo` و`mbstring`، وصلاحية الكتابة على المجلدات.
النسخ الاحتياطي: انسخ مجلد الموقع كاملاً (يشمل `api/_data` الذي فيه الطلبات).

## حماية قاعدة البيانات (مهم على خادم Nginx)
يكتب النظام ملف حماية يعمل على Apache وLiteSpeed وIIS. على **Nginx** لا يعمل، لذا تأتي الحزمة بمجلد `nginx/` جاهز:
```
sudo bash nginx/apply-nginx-protection.sh --site "$(pwd)" --host نطاقك.com
```
يضيف الحماية إلى إعداد الموقع (بنسخة احتياطية وتراجع تلقائي عند فشل `nginx -t`)، ثم **يفحص فعلياً** طلب `/api/_data/store.db` ويؤكد 403/404. للفحص وحده: أضف `--check`.
يدوياً: أضف داخل كتلة `server`: `include /المسار/nginx/sabyor-protect.conf;`
صفحة نجاح التثبيت ولوحة التحكم تفحصان الحماية فعلياً؛ **لا تعتمد الموقع للإنتاج على Nginx قبل ظهور «محميّ»**، وعند اكتشاف الكشف يوقف الموقع حفظ الرسائل الجديدة تلقائياً. على استضافة مشتركة بلا وصول للخادم اطلب من المزوّد تطبيق القاعدة.
""", encoding="utf-8")
    print("🔑 رمز التثبيت (سلّمه للمشتري فقط، لا يُحفظ في أي ملف):", code)

(OUT / "version.json").write_text(json.dumps({"version": (ROOT / "VERSION").read_text(encoding="utf-8").strip()}) + "\n", encoding="utf-8")

# فحص التسرّب
hits = _leak_scan(OUT, slugs)
for h in hits[:60]:
    print("تسرّب:", *h)
print(f"{len(hits)} أثر" if hits else "✅ لا آثار لهويتك في النسخة", "—", OUT)
sys.exit(1 if hits else 0)
