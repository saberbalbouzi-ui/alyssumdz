#!/usr/bin/env python3
"""اختبار استقلال ALYSSUM وSABYOR (محلي، بلا شبكة ولا Git ولا أسرار): خريطة الملكية، الحواف، دورات البناء والنشر والـCI.

  python3 scripts/ownership/test-independence.py [--fast]     (--fast يتخطى بناء الأشجار المؤقتة)

يثبت بالفعل لا بالتصريح:
  1 كل ملف متتبَّع له مالك واحد؛ القواعد حيّة وصالحة؛ مسار جديد بلا قاعدة يُكشَف.
  2 كل حافة بين المشروعين مسجَّلة بقرار؛ حافة جديدة (في الاتجاهين) تُكشَف.
  3 بناء ALYSSUM: المخرجات متطابقة بايتاً حين تُحذف أو تُشوَّه كل ملفات SABYOR غير المنشورة (أشجار مؤقتة حقيقية).
  4 بناء SABYOR: حزمة sabyor.com متطابقة بايتاً حين تُحذف أو تُشوَّه كل ملفات ALYSSUM والمحرّك والحوكمة.
  5 الـCI: فلاتر paths في الـworkflows = المولَّدة من الملكية؛ تغيير SABYOR وحده لا يُطلق اختبارات ALYSSUM ولا نشره، وتغيير ALYSSUM/المحرّك لا يُطلق اختبارات SABYOR؛ لا workflow دفع/PR خارج الفلاتر إلا المعتمَد.
  6 ALYSSUM لا يعتمد على حساب/رصيد/قاعدة SABYOR: ميزات المنصة في المتجر اختيارية (تُختبر فعلاً بإعداد فارغ).
"""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lib, edges, workflow_paths as wp   # noqa: E402

ROOT = lib.ROOT
FAST = "--fast" in sys.argv
ok_n = fail_n = 0


def ok(m, c, x=""):
    global ok_n, fail_n
    if c:
        ok_n += 1; print("✓", m)
    else:
        fail_n += 1; print("✗", m, str(x)[:500])


files = lib.tracked_files()
cls, unowned = lib.classify_all(files)
fset = set(files)

# ───────── 1 الملكية
m = lib.manifest()
ok(f"[ملكية] كل الملفات المتتبَّعة ({len(files)}) لها مالك واحد", not unowned, unowned[:6])
if unowned:   # لا معنى لمتابعة الفحوص على ملفات بلا مالك
    print("\nالنتيجة:", ok_n, "ناجح،", fail_n, "فاشل (أضف قاعدة في scripts/ownership/ownership.json لكل ملف بلا مالك)"); sys.exit(1)
ok("[ملكية] مسار جديد بلا قاعدة يُكشَف (لا مالك افتراضي)", lib.resolve("zz-new-dir/page.html") is None)
bad_owner = [r for r in m["rules"] if r["owner"] not in m["owners"]]
ok("[ملكية] كل قاعدة تشير إلى مالك معرَّف", not bad_owner, bad_owner[:3])
bad_pub = [r for r in m["rules"] if not set(r.get("publish_on", [])) <= {"alyssum", "sabyor"}]
ok("[ملكية] publish_on ⊂ {alyssum, sabyor}", not bad_pub, bad_pub[:3])
dead = [r["match"] for r in m["rules"] if not any(lib._matches(r, p) for p in files)]
ok("[ملكية] لا قاعدة ميتة (كل قاعدة تطابق ملفاً)", not dead, dead)
cnt = {}
for p, (o, pub, _r) in cls.items():
    cnt[o] = cnt.get(o, 0) + 1
print("   توزيع الملكية:", {k: cnt[k] for k in sorted(cnt)})
ok("[ملكية] ملفات SABYOR المنشورة على sabyor.com لا تُنشَر على alyssum", not [p for p, (o, pub, _r) in cls.items() if "sabyor" in pub and "alyssum" in pub])
ok("[ملكية] مصدر الموقع العام لـSABYOR (lp/saber-digital-pro، scripts/sabyor) يملكه sabyor حصراً", all(cls[p][0] == "sabyor" for p in files if p.startswith(("lp/saber-digital-pro/", "scripts/sabyor/"))))
ok("[ملكية] خدمات Verify/Scout/Apps/sabyor-router يملكها sabyor", all(cls[p][0] == "sabyor" for p in files if re.match(r"platform/(verify|sabyor-router)/|platform/supabase/functions/(sabyor-apps-proxy|verify-vision|scout-proxy)/", p)))
ok("[ملكية] واجهة المتجر ولوحة التحكم والقوالب لا يملكها sabyor", all(cls[p][0] != "sabyor" for p in ["index.html", "shop.html", "admin.html", "assets/js/app.js", "assets/js/admin-nav.js", "scripts/pagebuilder-editor.js"] if p in fset))

# ───────── 2 الحواف
found, new, base = edges.check()
ok(f"[حواف] {len(found)} حافة قائمة كلها مسجَّلة بقرار (لا حافة جديدة)", not new, new[:6])
reg = {(e["file"], e["kind"]) for e in base["edges"]}
ok("[حواف] السجل لا يحوي حافة زائلة (نظّفه بـ --write)", not [k for k in reg if k not in found], [k for k in reg if k not in found][:5])
ok("[حواف] كل قرار مستعمل معرَّف بسبب ومخرج", all(e["decision"] in base["decisions"] and base["decisions"][e["decision"]].get("why") and base["decisions"][e["decision"]].get("exit") for e in base["edges"]))
orig = edges._read
try:
    edges._read = lambda p: "load /apps/sabyor-verify/ and Product Scout" if p == "index.html" else orig(p)
    _, new1, _ = edges.check()
    ok("[حواف] ذكر SABYOR داخل ملف ALYSSUM جديد يُكشَف (S-in-A)", ("index.html", "S-in-A", 2) in new1 or any(n[0] == "index.html" for n in new1), new1[:3])
    edges._read = lambda p: "fetch('https://alyssumdz.com/admin.html')" if p == "platform/api/src/modules/verify.js" else orig(p)
    _, new2, _ = edges.check()
    ok("[حواف] ذكر ALYSSUM داخل ملف SABYOR جديد يُكشَف (A-in-S)", any(n[0] == "platform/api/src/modules/verify.js" and n[1] == "A-in-S" for n in new2), new2[:3])
finally:
    edges._read = orig
ok("[حواف] كود محرّك Verify (platform/verify، بلا الوثائق) بلا نطاق/قاعدة/لوحة ALYSSUM", not [k for k in found if k[1] == "A-in-S" and k[0].startswith("platform/verify/") and not k[0].endswith(".md")], [k for k in found if k[0].startswith("platform/verify/")][:3])
pub_edges = {f for (f, k) in found if k == "PUB"}
ok("[حواف] ما يملكه sabyor ويُنشَر على alyssumdz.com محصور فيما سُجّل انتقالياً", pub_edges == {p for p, (o, pub, _r) in cls.items() if o == "sabyor" and "alyssum" in pub})
print(f"   حواف انتقالية منشورة: {len(pub_edges)} ملفاً (saas/ أدوات المزوّد + واجهات scout/packs) — خروجها: edges.json › decisions")

# ───────── 5 الـCI (قبل الأشجار الثقيلة)
bad = wp.check()
ok("[CI] فلاتر paths في الـworkflows مطابقة للمولَّدة من الملكية", not bad, bad)
import yaml  # noqa: E402


def block_patterns(name):
    t, mt = wp.current(name)
    return [l.split('"')[1] for l in mt.group(0).split("\n") if l.strip().startswith('- "')]


P = {n: block_patterns(n) for n in wp.CFG}
tools = {n: [wp._glob_to_re(t) for t in wp.CFG[n]["tooling"]] for n in wp.CFG}
sab_only = [p for p, (o, pub, _r) in cls.items() if o == "sabyor" and "alyssum" not in pub and not any(r.match(p) for r in tools["engine-tests"])]
al_side = [p for p, (o, pub, _r) in cls.items() if o in ("alyssum", "engine") and not any(r.match(p) for r in tools["sabyor-tests"])]
leak1 = [p for p in sab_only if wp.evaluate(P["engine-tests"], p) or wp.evaluate(P["engine-tests-pr"], p)]
leak2 = [p for p in sab_only if wp.evaluate(P["alyssum-deploy"], p)]
leak3 = [p for p in al_side if wp.evaluate(P["sabyor-tests"], p) or wp.evaluate(P["sabyor-tests-pr"], p)]
ok(f"[CI] تغيير ملف SABYOR وحده ({len(sab_only)} ملفاً) لا يُطلق اختبارات ALYSSUM/المحرّك", not leak1, leak1[:4])
ok("[CI] تغيير ملف SABYOR وحده لا يُطلق نشر alyssumdz.com", not leak2, leak2[:4])
ok(f"[CI] تغيير ملف ALYSSUM/المحرّك ({len(al_side)} ملفاً) لا يُطلق اختبارات SABYOR", not leak3, leak3[:4])
trig_sab = [p for p, (o, pub, _r) in cls.items() if o == "sabyor" and not wp.evaluate(P["sabyor-tests"], p)]
ok("[CI] كل ملف يملكه sabyor يُطلق اختبارات SABYOR", not trig_sab, trig_sab[:4])
trig_eng = [p for p, (o, pub, _r) in cls.items() if o in ("alyssum", "engine") and not wp.evaluate(P["engine-tests"], p)]
ok("[CI] كل ملف ALYSSUM/المحرّك يُطلق اختبارات المحرّك", not trig_eng, trig_eng[:4])
trig_dep = [p for p, (o, pub, _r) in cls.items() if "alyssum" in pub and not wp.evaluate(P["alyssum-deploy"], p)]
ok("[CI] كل ملف منشور على alyssumdz.com يُطلق نشره", not trig_dep, trig_dep[:4])
ok("[CI] أدوات الملكية المشتركة تُطلق الدورتين (فشل الحارس يظهر في الاثنتين)", all(wp.evaluate(P[n], "scripts/ownership/lib.py") for n in ("engine-tests", "sabyor-tests", "alyssum-deploy")))


def triggers(doc):
    on = doc.get("on", doc.get(True)) or {}
    return on if isinstance(on, dict) else {k: None for k in (on if isinstance(on, list) else [on])}


ALLOWED_UNFILTERED = {"panel-freeze": "حارس تجميد اللوحة (حوكمة المستودع: فحص خفيف يعمل على كل دفع ولا يبني ولا ينشر)"}
wf_bad = []
for f in sorted((ROOT / ".github" / "workflows").glob("*.yml")):
    d = yaml.safe_load(f.read_text(encoding="utf-8"))
    tr = triggers(d)
    for ev in ("push", "pull_request"):
        if ev in tr:
            cfg = tr[ev] or {}
            if f.stem in ALLOWED_UNFILTERED:
                continue
            if "paths" not in cfg and "paths-ignore" not in cfg:
                wf_bad.append(f"{f.name}:{ev}")
ok("[CI] كل workflow يعمل على دفع/PR مقيَّد بمسارات (الملكية) إلا المعتمَد", not wf_bad, wf_bad)
seo = yaml.safe_load((ROOT / ".github/workflows/seo.yml").read_text(encoding="utf-8"))
seo_paths = triggers(seo)["push"]["paths"]
seo_hit = sorted(p for p in files if cls[p][0] == "sabyor" and wp.evaluate(seo_paths, p))
ok("[CI] مسارات seo-refresh لا تطابق أي ملف يملكه sabyor", not seo_hit, seo_hit[:4])
pol = subprocess.run([sys.executable, str(ROOT / "scripts" / "test-workflow-policy.py")], capture_output=True, text=True)
ok("[CI] سياسة الـworkflows (W1…W9: بلا أسرار نشر ولا أدوات نشر) تمرّ على كل الملفات بما فيها sabyor-tests", pol.returncode == 0, (pol.stdout + pol.stderr)[-300:])

# ───────── 6 ALYSSUM بلا اعتماد على SABYOR تشغيلياً
node = shutil.which("node")
guard_files = ["assets/js/abandoned-cart.js", "assets/js/platform-order.js", "assets/js/tryon-shopper.js", "assets/js/digital-checkout.js"]
if node:
    harness = r"""
const fs=require('fs'),vm=require('vm');let calls=0,err=null;
const f=process.argv[2];
const el=()=>new Proxy(function(){},{get:(t,k)=>k==='length'?0:(k==='style'||k==='dataset'||k==='classList'?el():el()),apply:()=>el(),set:()=>true});
const win={CONFIG:{PLATFORM_URL:'',PLATFORM_ORDER_KEY:'',PLATFORM_CART_KEY:'',PLATFORM_TRYON_KEY:''},addEventListener(){},removeEventListener(){},dispatchEvent(){return true},location:{href:'https://alyssumdz.com/',origin:'https://alyssumdz.com',pathname:'/',search:'',hostname:'alyssumdz.com'},localStorage:{getItem(){return null},setItem(){}},sessionStorage:{getItem(){return null},setItem(){}},fetch(){calls++;return Promise.resolve({ok:false,json:async()=>({})})},navigator:{sendBeacon(){calls++}},setTimeout(){},setInterval(){}};
win.window=win;
const doc={addEventListener(){},removeEventListener(){},dispatchEvent(){return true},querySelector(){return null},querySelectorAll(){return[]},getElementById(){return null},createElement(){return el()},body:el(),head:el(),documentElement:el(),readyState:'loading',cookie:''};
win.document=doc;
const ctx=vm.createContext(Object.assign(win,{Event:class{},CustomEvent:class{},URL,URLSearchParams,CONFIG:win.CONFIG,fetch:win.fetch,console,document:doc,localStorage:win.localStorage,sessionStorage:win.sessionStorage,location:win.location,navigator:win.navigator,setTimeout:()=>0,setInterval:()=>0,Promise,JSON}));
try{vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{timeout:2000})}catch(e){err=String(e&&e.message||e).slice(0,120)}
console.log(JSON.stringify({calls,err}));
"""
    hp = Path(tempfile.mkdtemp(prefix="own-")) / "h.js"
    hp.write_text(harness, encoding="utf-8")
    for g in guard_files:
        r = subprocess.run([node, str(hp), str(ROOT / g)], capture_output=True, text=True, timeout=30)
        try:
            j = json.loads(r.stdout.strip().splitlines()[-1])
        except Exception:
            j = {"calls": -1, "err": r.stderr[-120:]}
        ok(f"[ALYSSUM] {g}: بلا PLATFORM_URL لا استدعاء للمنصة ولا خطأ", j["calls"] == 0 and not j["err"], j)
    shutil.rmtree(hp.parent, ignore_errors=True)
else:
    print("⚠ node غير متاح: اختبار تعطيل ميزات المنصة في المتجر لم يُجرَ")
ok("[ALYSSUM] لا ملف متجر (alyssum) يستعمل رصيد/محفظة SABYOR أو جلسة SABYOR", not [k for k in found if k[1] == "DEP-A" and not (k[0] == "assets/js/config.js" or k[0].startswith("admin-preview/"))], [k for k in found if k[1] == "DEP-A"][:4])

# ───────── 3/4 أشجار مؤقتة حقيقية
def hashes(root, sub=""):
    out = {}
    base = Path(root) / sub
    for p in sorted(base.rglob("*")):
        if p.is_file():
            out[str(p.relative_to(base)).replace("\\", "/")] = hashlib.sha1(p.read_bytes()).hexdigest()
    return out


TOOLING = ("scripts/ownership/", "scripts/build-alyssum-site.py")


def make_tree(dest, keep, mutate=(), real_prefixes=()):
    dest = Path(dest)
    listing = []
    for p in files:
        src = ROOT / p
        if not src.is_file():
            continue
        if p in mutate:
            tgt = dest / p; tgt.parent.mkdir(parents=True, exist_ok=True); tgt.write_bytes(b"MUTATED\n"); listing.append(p); continue
        if p not in keep:
            continue
        tgt = dest / p; tgt.parent.mkdir(parents=True, exist_ok=True)
        if p.startswith(TOOLING) or p.startswith(real_prefixes):
            shutil.copy2(src, tgt)
        else:
            os.symlink(src, tgt)
        listing.append(p)
    fl = dest.parent / (dest.name + ".files")
    fl.write_text("\n".join(listing) + "\n", encoding="utf-8")
    return fl


def run(cmd, cwd, env=None, timeout=280):
    e = dict(os.environ); e.update(env or {})
    return subprocess.run(cmd, cwd=cwd, env=e, capture_output=True, text=True, timeout=timeout)


if FAST:
    print("⚠ --fast: بناء الأشجار المؤقتة (3/4) لم يُجرَ")
else:
    tmp = Path(tempfile.mkdtemp(prefix="own-trees-"))
    try:
        sab_np = {p for p, (o, pub, _r) in cls.items() if o == "sabyor" and "alyssum" not in pub}
        # ── 3: ALYSSUM
        spec_cmd = lambda tree, out: [sys.executable, str(tree / "scripts" / "build-alyssum-site.py"), "--out", str(out)]
        base_out = tmp / "alyssum-base"
        sys.path.insert(0, str(ROOT / "scripts"))
        import importlib.util
        spec = importlib.util.spec_from_file_location("bas", ROOT / "scripts" / "build-alyssum-site.py")
        bas = importlib.util.module_from_spec(spec); spec.loader.exec_module(bas)
        bas.build(base_out)
        H0 = hashes(base_out)
        for label, mut, keep in (("تُشوَّه كل ملفات SABYOR غير المنشورة", sab_np, set(files)), ("تُحذف كل ملفات SABYOR غير المنشورة", set(), set(files) - sab_np)):
            t = tmp / ("a-" + str(abs(hash(label))))
            fl = make_tree(t, keep, mutate=mut)
            r = run(spec_cmd(t, t.parent / (t.name + "-out")), t, {"OWNERSHIP_FILELIST": str(fl)})
            H1 = hashes(t.parent / (t.name + "-out")) if r.returncode == 0 else None
            ok(f"[بناء ALYSSUM] حين {label} ({len(sab_np)} ملفاً): المخرجات ({len(H0)} ملفاً) متطابقة بايتاً", H1 == H0, (r.stdout + r.stderr)[-300:] if H1 is None else sorted(set(H0) ^ set(H1))[:5])
        # ── 4: SABYOR
        sab_site = {p for p in files if p.startswith(("lp/saber-digital-pro/", "scripts/sabyor/"))}
        non_sab = {p for p in files if cls[p][0] != "sabyor"}
        outs = {}
        for label, keep, mut in (("الكل (مرجع)", set(files), ()), ("كل ما ليس SABYOR مُشوَّه", sab_site, non_sab), ("كل ما ليس SABYOR محذوف", sab_site, ())):
            t = tmp / ("s-" + str(abs(hash(label))))
            fl = make_tree(t, keep, mutate=mut, real_prefixes=("lp/saber-digital-pro/", "scripts/sabyor/"))
            env = {"OWNERSHIP_FILELIST": str(fl)}
            r1 = run([sys.executable, "scripts/sabyor/build.py", "--check"], t, env)
            r2 = run([sys.executable, "scripts/sabyor/deploy/make-package.py"], t, env)
            r3 = run([sys.executable, "scripts/sabyor/deploy/verify-package.py", "dist/sabyor-pages/site"], t, env)
            good = r1.returncode == 0 and r2.returncode == 0 and r3.returncode == 0
            ok(f"[بناء SABYOR] ({label}) build --check ثم الحزمة ثم verify-package تنجح", good, ((r1.stdout + r1.stderr)[-150:], (r2.stdout + r2.stderr)[-150:], (r3.stdout + r3.stderr)[-150:]))
            outs[label] = hashes(t, "dist/sabyor-pages/site") if good else None
        refs = list(outs.values())
        ok(f"[بناء SABYOR] حزمة sabyor.com ({len(refs[0] or {})} ملفاً) متطابقة بايتاً سواء وُجد ALYSSUM والمحرّك أم شُوِّها أم حُذفا", all(r == refs[0] for r in refs) and refs[0], [sorted(set(r or {}) ^ set(refs[0] or {}))[:3] for r in refs[1:]])
        t_del = tmp / ("s-" + str(abs(hash("كل ما ليس SABYOR محذوف"))))
        r4 = run(["node", "scripts/sabyor/deploy/test-package.js"], t_del, {"OWNERSHIP_FILELIST": str(t_del.parent / (t_del.name + ".files"))})
        ok("[بناء SABYOR] اختبار الحزمة (test-package.js) ينجح على شجرة بلا أي ملف ALYSSUM", r4.returncode == 0 and "FAIL=0" in r4.stdout, (r4.stdout + r4.stderr)[-250:])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

print(f"\nالنتيجة: {ok_n} ناجح، {fail_n} فاشل")
sys.exit(1 if fail_n else 0)
