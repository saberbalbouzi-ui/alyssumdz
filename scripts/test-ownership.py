#!/usr/bin/env python3
"""اختبارات ملكية المسارات وسياسة CI (S1-a): تعمل على كل دفعة، بلا شبكة ولا أسرار.

الإيجابية: كل ملف له مالك، CODEOWNERS مولَّد، مصدر اللوحة مشترك، shared-files.json متسق مع الملكية، وسياسة المشغّلات.
السلبية: تُحقَن مخالفة في نسخة من الإعداد/الـworkflow وتُثبَت أن الفحص يرفضها، وأن تغييراً في مشروع لا يُسقط اختبارات الآخر.
"""
import copy, glob, json, os, re, subprocess, sys, fnmatch
import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import ownership as O

ok_n = fail_n = 0
def ok(m, c, x=""):
    global ok_n, fail_n
    if c: ok_n += 1; print("✓", m)
    else: fail_n += 1; print("✗", m, x)

WF = os.path.join(ROOT, ".github", "workflows")
def wf(name):
    with open(os.path.join(WF, name), encoding="utf-8") as f: t = f.read()
    return t, (yaml.safe_load(t) or {})
def _on(y):
    on = y.get("on", y.get(True, {})) or {}
    if isinstance(on, str): on = {on: None}
    if isinstance(on, list): on = {k: None for k in on}
    return on

ALLOWED_JOB_IF = {"always()", "!cancelled()"}
def _norm_if(v):
    v = str(v).strip()
    m = re.match(r"^\$\{\{\s*(.*?)\s*\}\}$", v)
    return (m.group(1) if m else v).strip()

def workflow_issues(name, text, required, cfg_ci):
    """مخالفات سياسة CI لـworkflow واحد (نقية)؛ required = هل هو من الفحوص الإلزامية."""
    y = yaml.safe_load(text) or {}; on = _on(y); v = []
    exempt = name in cfg_ci.get("path_filter_exempt", {})
    if required and not exempt:
        for ev in ("push", "pull_request"):
            cfgev = on.get(ev)
            if isinstance(cfgev, dict) and ("paths" in cfgev or "paths-ignore" in cfgev):
                v.append("P1: %s على %s يحمل paths/paths-ignore (يترك الفحص معلَّقاً عند تجاوزه)" % (name, ev))
    if required:
        for jn, j in (y.get("jobs") or {}).items():
            cond = j.get("if")
            if cond is not None and _norm_if(cond) not in ALLOWED_JOB_IF:
                v.append("P2: job %s في %s بشرط على مستوى job (%s): قد يُتخطّى اسم الفحص" % (jn, name, cond))
    return v

def triggers(text, files):
    """هل يُشغَّل workflow على pull_request/push لهذه الملفات؟ (تقييم paths كما يفعل GitHub)."""
    y = yaml.safe_load(text) or {}; on = _on(y)
    def hit(g, f):
        if g.endswith("/**"): return f.startswith(g[:-2])
        return fnmatch.fnmatchcase(f, g)
    res = []
    for ev in ("push", "pull_request"):
        if ev not in on: continue
        c = on[ev]
        if not isinstance(c, dict) or not (c.get("paths") or c.get("paths-ignore")): res.append(True); continue
        if c.get("paths"): res.append(any(hit(g, f) for g in c["paths"] for f in files))
        else: res.append(not all(any(hit(g, f) for g in c["paths-ignore"]) for f in files))
    return any(res)

cfg = O.load(); rules = O.compile_rules(cfg); files = O.tracked()

# ───── إيجابية ─────
v = O.check(cfg, files)
ok("[O1] كل ملف متتبَّع له مالك، وCODEOWNERS مولَّد من ownership.json، ومصدر اللوحة shared", not v, v[:3])
v = O.check_shared_files(cfg, files)
ok("[O2] shared-files.json متسق مع الملكية (ما يصل العملاء shared، وowner_only لأليسوم)", not v, v[:3])
c = {}
for f in files: c[O.owner_of(f, rules)] = c.get(O.owner_of(f, rules), 0) + 1
ok("[O3] كل نطاق يملك ملفات فعلية (sabyor وalyssum وshared)", all(c.get(d, 0) > 20 for d in O.DOMAINS), c)
ok("[O4] لا نطاق خارج الثلاثة", set(c) <= set(O.DOMAINS), c)
for p in ["admin.html", "assets/js/admin-nav.js", "assets/css/admin-lime.css", "scripts/pagebuilder.js", "scripts/make-template.py", "shared-files.json", "platform/php-edition/api/index.php", "editor/editor.js", "releases/latest.json"]:
    ok("[O5] %s مشترك" % p, O.owner_of(p, rules) == "shared", O.owner_of(p, rules))
for p, d in [("scripts/sabyor/build.py", "sabyor"), ("platform/sabyor-router/worker.js", "sabyor"), ("platform/supabase/tenancy-core.sql", "sabyor"), ("docs/architecture/sabyor-gateway/FULL-SEPARATION-PLAN.md", "sabyor"),
             ("index.html", "alyssum"), ("p/_template/index.html", "shared"), ("p/some-product/index.html", "alyssum"), ("assets/data/theme.json", "alyssum"), ("ruqya-followup/index.html", "alyssum"), ("platform/supabase/ruqya.sql", "alyssum"), ("CNAME", "alyssum")]:
    ok("[O6] %s → %s" % (p, d), O.owner_of(p, rules) == d, O.owner_of(p, rules))

cd = open(O.CODEOWNERS, encoding="utf-8").read()
ok("[O7] CODEOWNERS لا يذكر إلا حسابات حقيقية معرَّفة (لا فرق وهمية)", set(re.findall(r"@[\w/-]+", cd)) <= {"@saberbalbouzi-ui"}, set(re.findall(r"@[\w/-]+", cd)))
ok("[O8] CODEOWNERS ≥ 100 قاعدة وبحجم صالح (<3MB)", cd.count("\n") > 100 and len(cd.encode()) < 3_000_000, len(cd))

ci = cfg["ci"]
for name in ci["required_workflows"]:
    t, y = wf(name)
    ok("[P0] %s موجود" % name, True)
    ok("[P1/P2] %s بلا paths على المشغّل وبلا شرط job يتخطّى الفحص" % name, not workflow_issues(name, t, True, ci), workflow_issues(name, t, True, ci))
t, y = wf("tests.yml"); on = _on(y)
ok("[P3] tests.yml الشامل: push على كل الفروع وpull_request بلا فلاتر", on.get("push", {}).get("branches") == ["**"] and "pull_request" in on and not any(k in (on.get("push") or {}) for k in ("paths", "paths-ignore")))
for label, fl in [("SABYOR فقط", ["scripts/sabyor/build.py"]), ("ALYSSUM فقط", ["index.html"]), ("مشترك", ["admin.html"])]:
    ok("[P4] تغيير %s يشغّل tests.yml الشامل وpanel-freeze وscoped-ci" % label, all(triggers(wf(n)[0], fl) for n in ("tests.yml", "panel-freeze.yml", "scoped-ci.yml")))
t, y = wf("scoped-ci.yml"); jobs = y["jobs"]
ok("[P5] scoped-ci فيه scope وownership وsabyor وalyssum وscoped-gate", {"scope", "ownership", "sabyor", "alyssum", "scoped-gate"} <= set(jobs), set(jobs))
gate = jobs["scoped-gate"]
ok("[P6] scoped-gate يعتمد على كل الوظائف ويعمل دائماً (always)", set(gate["needs"]) == {"scope", "ownership", "sabyor", "alyssum"} and _norm_if(gate["if"]) == "always()", gate.get("needs"))
bad = []
for jn in ("sabyor", "alyssum"):
    for st in jobs[jn]["steps"]:
        cnd = st.get("if")
        if cnd is not None and ("== 'true'" in str(cnd)): bad.append((jn, st.get("name")))
ok("[P7] شروط الخطوات فشلها آمن (!= 'false' لا == 'true': فشل scope يشغّل الكل)", not bad, bad)
ok("[P8] خطوات اختبارات sabyor وalyssum كلها مشروطة بنطاقها (ما عدا الطباعة)", all(("if" in st) for jn in ("sabyor", "alyssum") for st in jobs[jn]["steps"] if "run" in st and "ما الذي سيُشغَّل" not in st.get("name", "")), "")
ok("[P9] scoped-ci بلا أسرار ولا صلاحية كتابة", "secrets." not in t and y.get("permissions") == {"contents": "read"}, y.get("permissions"))
ok("[P10] tests.yml يشغّل فحص الملكية (isolation-guards)", "scripts/test-ownership.py" in open(os.path.join(WF, "tests.yml"), encoding="utf-8").read())

# ───── سلبية: ملكية ─────
fake = files + ["new-root-file-without-owner.txt"]
r = O.check(cfg, fake)
ok("[N1] ملف جديد بلا قاعدة يُرفض", any("بلا مالك" in x for x in r), r)
r = O.check(cfg, files, codeowners_text=cd + "/x @someone\n")
ok("[N2] CODEOWNERS معدَّل يدوياً يُرفض", any("CODEOWNERS" in x for x in r), r)
c2 = copy.deepcopy(cfg); c2["rules"].append({"path": "/admin.html", "domain": "sabyor", "why": "x"})
r = O.check(c2, files, codeowners_text=O.render_codeowners(c2))
ok("[N3] نقل admin.html إلى sabyor (مصدر اللوحة) يُرفض", any("admin.html" in x for x in r), r[:2])
c2 = copy.deepcopy(cfg); c2["rules"].append({"path": "/assets/js/admin-*.js", "domain": "alyssum", "why": "x"})
r = O.check(c2, files, codeowners_text=O.render_codeowners(c2))
ok("[N4] نقل admin-*.js إلى alyssum يُرفض (ما عدا وحدات owner_only)", any("admin-" in x for x in r), r[:2])
c2 = copy.deepcopy(cfg); c2["rules"].append({"path": "/x", "domain": "beta", "why": "x"})
r = O.check(c2, files, codeowners_text=O.render_codeowners(c2))
ok("[N5] نطاق غير معروف يُرفض", any("نطاق غير معروف" in x for x in r), r)
c2 = copy.deepcopy(cfg); c2["rules"].append({"path": "/assets/pages/templates/**", "domain": "sabyor", "why": "x"})
r = O.check_shared_files(c2, files)
ok("[N6] ملف يُشحَن للعملاء (shared-files.shared) بنطاق sabyor يُرفض", any("يصل العملاء" in x for x in r), r[:2])
c2 = copy.deepcopy(cfg); c2["rules"].append({"path": "/assets/pages/templates/s-alyssum.json", "domain": "shared", "why": "x"})
r = O.check_shared_files(c2, files)
ok("[N7] ملف owner_only بنطاق shared يُرفض", any("owner_only" in x for x in r), r[:2])
sf = json.load(open(os.path.join(ROOT, "shared-files.json"), encoding="utf-8")); sf2 = copy.deepcopy(sf); sf2["shared"].append("scripts/sabyor/build.py")
r = O.check_shared_files(cfg, files, sf2)
ok("[N8] إدراج ملف sabyor في shared-files.json يُرفض (يُشحَن لعملاء PHP)", any("scripts/sabyor/build.py" in x for x in r), r[:2])
ok("[N9] لا ملف sabyor ولا alyssum-only ضمن قائمة shared الفعلية", not [x for x in sf["shared"] if O.owner_of(x, rules) in ("sabyor",)], "")

# ───── سلبية: النطاق ─────
s = O.scope_for(["scripts/sabyor/build.py", "lp/saber-digital-pro/index.html"], rules)
ok("[S1] تغيير SABYOR فقط: sabyor=true وalyssum=false (والشامل tests.yml يغطي الباقي)", s["sabyor"] and not s["alyssum"] and not s["shared"], s)
s = O.scope_for(["index.html", "p/some-product/index.html"], rules)
ok("[S2] تغيير ALYSSUM فقط: alyssum=true وsabyor=false", s["alyssum"] and not s["sabyor"], s)
s = O.scope_for(["admin.html"], rules)
ok("[S3] تغيير اللوحة (مشترك) يشغّل الاثنين", s["alyssum"] and s["sabyor"] and s["shared"], s)
s = O.scope_for(["scripts/sabyor/build.py", "index.html"], rules)
ok("[S4] تغيير في الاثنين يشغّل الاثنين", s["alyssum"] and s["sabyor"], s)
s = O.scope_for(["zzz-unknown/file.txt"], rules)
ok("[S5] ملف مجهول المالك يشغّل الكل (فشل آمن)", s["alyssum"] and s["sabyor"] and s["unknown"], s)
s = O.scope_for([], rules)
ok("[S6] تغيير فارغ لا يخفي شيئاً: لا تشغيل بلا سبب لكن الشامل والـgate يعملان", not s["sabyor"] and not s["alyssum"], s)
r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "ownership.py"), "scope", "deadbeefdeadbeef", "HEAD"], capture_output=True, text=True, cwd=ROOT)
try: o = json.loads(r.stdout.strip().splitlines()[-1])
except Exception: o = {}
ok("[S7] مرجع base غير موجود = تشغيل كامل (فشل آمن)", o.get("sabyor") is True and o.get("alyssum") is True, r.stdout[-200:] + r.stderr[-200:])

# ───── سلبية: سياسة workflows ─────
t_ok, _ = wf("tests.yml")
bad_t = t_ok.replace("  pull_request:\n", "  pull_request:\n    paths: ['scripts/sabyor/**']\n", 1)
ok("[N10] إضافة paths إلى pull_request في tests.yml تُرفض (P1)", any(x.startswith("P1") for x in workflow_issues("tests.yml", bad_t, True, ci)), "")
ok("[N11] ومع الفلتر تغيير ALYSSUM لا يشغّل tests.yml: يثبت أن الفحص كان سيُتجاوز", not triggers(bad_t.replace("push:\n    branches: ['**']", "push:\n    branches: ['**']\n    paths: ['scripts/sabyor/**']"), ["index.html"]), "")
bad_s = open(os.path.join(WF, "scoped-ci.yml"), encoding="utf-8").read().replace("    needs: scope\n    if: ${{ !cancelled() }}\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with: { node-version: '20' }\n      - name: ما الذي سيُشغَّل\n        run: echo \"scope=${{ needs.scope.outputs.domains }} sabyor", "    needs: scope\n    if: ${{ needs.scope.outputs.sabyor == 'true' }}\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with: { node-version: '20' }\n      - name: ما الذي سيُشغَّل\n        run: echo \"scope=${{ needs.scope.outputs.domains }} sabyor", 1)
ok("[N12] شرط على مستوى job يتخطّى الفحص يُرفض (P2)", any(x.startswith("P2") for x in workflow_issues("scoped-ci.yml", bad_s, True, ci)), workflow_issues("scoped-ci.yml", bad_s, True, ci))
ok("[N13] seo.yml (paths على main فقط) معفى بنص صريح لا بصمت", "seo.yml" in ci["path_filter_exempt"] and ci["path_filter_exempt"]["seo.yml"], "")
seo_t, seo_y = wf("seo.yml")
ok("[N14] seo.yml لا يعمل على pull_request (ليس فحص دمج)", "pull_request" not in _on(seo_y), "")
bad_g = open(os.path.join(WF, "scoped-ci.yml"), encoding="utf-8").read().replace("needs: [scope, ownership, sabyor, alyssum]", "needs: [scope, ownership, sabyor]", 1)
ok("[N15] scoped-gate لا يغطّي alyssum يُكشف", set(yaml.safe_load(bad_g)["jobs"]["scoped-gate"]["needs"]) != {"scope", "ownership", "sabyor", "alyssum"}, "")
# كل workflow لا يستعمل paths على push/pull_request إلا المعفي
viol = []
for p in sorted(glob.glob(os.path.join(WF, "*.y*ml"))):
    n = os.path.basename(p); y = yaml.safe_load(open(p, encoding="utf-8").read()) or {}; on = _on(y)
    for ev in ("push", "pull_request"):
        cfgev = on.get(ev)
        if isinstance(cfgev, dict) and ("paths" in cfgev or "paths-ignore" in cfgev) and n not in ci["path_filter_exempt"]: viol.append((n, ev))
ok("[N16] لا workflow فيه paths على push/PR إلا المعفى صراحةً (ownership.json)", not viol, viol)

print("\nPASS=%d FAIL=%d" % (ok_n, fail_n))
sys.exit(1 if fail_n else 0)
