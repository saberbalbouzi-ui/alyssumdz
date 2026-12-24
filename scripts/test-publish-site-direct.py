#!/usr/bin/env python3
"""يثبت أن بوابة النوع داخل platform/tools/publish-site.py نفسها (لا في الـworkflow وحده): الاستدعاء المباشر بمفتاح الخدمة لا ينشر موقعاً بنوع
مفقود/غير صالح/متعارض/موقع معلّق أو محذوف/حزمة لا تطابق النوع، ولا يكتب شيئاً في Storage عند الرفض. خادم REST+Storage وهمي محلي (127.0.0.1)، بلا أسرار ولا شبكة حقيقية.
التشغيل: python3 scripts/test-publish-site-direct.py [--no-real]   (الحزم الحقيقية: make-template --kind web/ask ≈ 25 ثانية)"""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
ROOT = pathlib.Path(__file__).resolve().parent.parent
TOOL = ROOT / "platform" / "tools" / "publish-site.py"
S = "a1b2c3d4-2222-3333-4444-5555555555ee"; C = "cccccccc-0000-0000-0000-000000000001"; KEY = "FAKE-KEY-DO-NOT-LEAK-24680"
n = f = 0
def ok(name, cond, info=""):
    global n, f; n += 1; f += (not cond); print(("✓ " if cond else "✗ ") + name + ("" if cond or not info else "  | " + str(info)[:260]))
DATA, LOG = {}, []
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body): b = json.dumps(body).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        LOG.append(("GET", self.path)); m = re.match(r"^/rest/v1/(saas_sites|saas_tickets)\?", self.path)
        if m and DATA.get("http_error"): return self._send(DATA["http_error"], {"leak": KEY})
        self._send(200 if m else 404, DATA.get(m.group(1), []) if m else {})
    def _body(self): return self.rfile.read(int(self.headers.get("Content-Length") or 0))
    def do_POST(self):
        b = self._body(); LOG.append(("POST", self.path))
        if self.path.startswith("/storage/v1/object/list/"): return self._send(200, [])
        self._send(200, {"Key": "ok"})
    def do_DELETE(self): self._body(); LOG.append(("DELETE", self.path)); self._send(200, {})
srv = HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = "http://127.0.0.1:%d" % srv.server_port
site = lambda **k: [dict({"id": S, "customer_id": C, "status": "active"}, **k)]
tk = lambda sk, **k: dict({"id": "t", "kind": "site_create", "status": "new", "site_id": S, "customer_id": C, "created_at": "2026-12-20T10:00:00Z", "payload": {"new": {"kind": sk}}}, **k)
def pkg(commerce_false, tmp):
    d = pathlib.Path(tempfile.mkdtemp(dir=tmp)); (d / "assets/js").mkdir(parents=True); (d / "assets/img").mkdir(parents=True)
    (d / "index.html").write_text("<!doctype html><title>t</title>"); (d / "assets/img/a.svg").write_text("<svg/>")
    (d / "assets/js/config.js").write_text("var CONFIG = {\n  " + ("COMMERCE: false,\n  " if commerce_false else "") + 'ORDERS_BACKEND: "supabase"\n};\n'); return d
def run(d, sid=S, data=None, extra=(), env=None, key=KEY, tool=TOOL):
    DATA.clear(); DATA.update(data or {}); LOG.clear()
    e = {"PATH": os.environ["PATH"]}; e.update(env or {})
    if key: e["SUPABASE_SERVICE_KEY"] = key
    p = subprocess.run([sys.executable, "-I", str(tool), str(d), sid, "--url", URL, *extra], env=e, capture_output=True, text=True, timeout=120)
    w = [(m, x) for m, x in LOG if m != "GET"]; return p.returncode, p.stdout + p.stderr, w
good = lambda k: {"saas_sites": site(), "saas_tickets": [tk(k)]}
def scenarios(tool, tmp, tag=""):
    res = []
    web, com = pkg(True, tmp), pkg(False, tmp)
    def rec(name, cond, info=""): res.append((tag + name, cond, info))
    rc, out, w = run(web, data=good("web"), tool=tool); rec("web مسجَّل + حزمة web ⇒ نُشر (رفع %d ملفاً)" % sum(1 for m, _ in w if m == "POST"), rc == 0 and sum(1 for m, _ in w if m == "POST") == 3 and "نوع الموقع المعتمد: web" in out, (rc, out))
    for k in ("physical", "digital", "ask"):
        rc, out, w = run(com, data=good(k), tool=tool); rec("%s مسجَّل + حزمة تجارية ⇒ نُشر" % k, rc == 0 and len(w) == 3, (rc, out))
    rc, out, w = run(com, data=good("web"), tool=tool); rec("web مسجَّل + حزمة تجارية ⇒ رُفض بلا أي كتابة", rc != 0 and not w and "الحزمة تجارية" in out, (rc, out, w))
    for k in ("physical", "digital", "ask"):
        rc, out, w = run(web, data=good(k), tool=tool); rec("%s مسجَّل + حزمة web ⇒ رُفض بلا أي كتابة" % k, rc != 0 and not w and "حزمة web" in out, (rc, out, w))
    return res, web, com
tmp = tempfile.mkdtemp(prefix="pubdirect-", dir=str(ROOT / "dist")) if (ROOT / "dist").is_dir() else tempfile.mkdtemp(prefix="pubdirect-")
try:
    print("== 1) النشر المباشر عبر الأداة (خادم REST+Storage وهمي)")
    res, web, com = scenarios(TOOL, tmp)
    for name, c, i in res: ok(name, c, i)
    REF = [("لا تذكرة", {"saas_sites": site(), "saas_tickets": []}, "no_site_create_ticket"), ("كل التذاكر مرفوضة", {"saas_sites": site(), "saas_tickets": [tk("web", status="rejected")]}, "no_site_create_ticket"),
           ("نوع مفقود", {"saas_sites": site(), "saas_tickets": [tk(None, payload={"new": {"name": "x"}})]}, "recorded_kind_missing"),
           ("نوع غير صالح WEB", {"saas_sites": site(), "saas_tickets": [tk("WEB")]}, "recorded_kind_missing"), ("نوع غير صالح shop", {"saas_sites": site(), "saas_tickets": [tk("shop")]}, "recorded_kind_missing"),
           ("حمولة تالفة", {"saas_sites": site(), "saas_tickets": [tk("web", payload="x")]}, "recorded_kind_missing"),
           ("تذكرتان متعارضتان", {"saas_sites": site(), "saas_tickets": [tk("web", created_at="2026-12-21T00:00:00Z"), tk("physical")]}, "ambiguous_tickets"),
           ("تذكرة لموقع آخر", {"saas_sites": site(), "saas_tickets": [tk("web", site_id="99999999-0000-0000-0000-000000000000")]}, "ticket_site_mismatch"),
           ("تذكرة لعميل آخر", {"saas_sites": site(), "saas_tickets": [tk("web", customer_id="dddddddd-0000-0000-0000-000000000009")]}, "ticket_customer_mismatch"),
           ("موقع غير موجود", {"saas_sites": [], "saas_tickets": [tk("web")]}, "site_not_found"),
           ("موقع suspended", {"saas_sites": site(status="suspended"), "saas_tickets": [tk("web")]}, "site_status_suspended"), ("موقع deleting", {"saas_sites": site(status="deleting"), "saas_tickets": [tk("web")]}, "site_status_deleting"),
           ("موقع deleted", {"saas_sites": site(status="deleted"), "saas_tickets": [tk("web")]}, "site_status_deleted"), ("خطأ REST 500", {"http_error": 500}, "rest_http_500"), ("خطأ REST 401", {"http_error": 401}, "rest_http_401")]
    for nm, data, frag in REF:
        rc, out, w = run(web, data=data, extra=("--prune",)); ok("%s ⇒ رُفض (%s)، لا رفع ولا حذف (حتى مع --prune)، المفتاح لم يُطبَع" % (nm, frag), rc != 0 and not w and frag in out and KEY not in out, (rc, out, w))
    rc, out, w = run(web, sid="demo", data=good("web")); ok("معرّف ليس UUID ⇒ رُفض بلا كتابة", rc != 0 and not w and "site_id_not_uuid" in out, (rc, out))
    rc, out, w = run(web, key="", data=good("web")); ok("بلا مفتاح ⇒ رُفض بلا كتابة", rc != 0 and not w, (rc, out))
    print("== 2) لا تجاوز للبوابة")
    nt = {"saas_sites": site(), "saas_tickets": []}
    for label, kw in (("--force", dict(extra=("--force",))), ("--with-admin", dict(extra=("--with-admin",))), ("--skip-kind-check", dict(extra=("--skip-kind-check",))),
                      ("KIND_OVERRIDE=web", dict(env={"KIND_OVERRIDE": "web"})), ("UNRECORDED_OK=yes", dict(env={"UNRECORDED_OK": "yes", "KIND_OVERRIDE": "web"})), ("SITE_KIND=web", dict(env={"SITE_KIND": "web"}))):
        rc, out, w = run(web, data=nt, **kw); ok("%s لا يتجاوز غياب النوع المسجَّل" % label, rc != 0 and not w and "no_site_create_ticket" in out, (rc, out, w))
    rc, out, w = run(web, data=nt, extra=("--kind", "web")); ok("--kind web لا يُقبل خياراً (استعمال/رفض) ولا يكتب", rc != 0 and not w, (rc, out))
    rc, out, w = run(web, data=good("web"), extra=("--prune",)); ok("--prune بعد قبول النوع يعمل (طلب قائمة Storage) والبوابة سبقته", rc == 0 and any("/object/list/" in x for _, x in w), (rc, out, w))
    d = pkg(True, tmp); (d / "assets/js/config.js").unlink(); rc, out, w = run(d, data=good("web")); ok("حزمة بلا config.js ⇒ رُفض (لا يمكن التحقق من نوعها)", rc != 0 and not w and "config.js" in out, (rc, out, w))
    print("== 3) فحص ساكن للأداة")
    src = TOOL.read_text(encoding="utf-8"); main = src[src.index("def main():"):]
    ok("kind_gate تُستدعى في main قبل collect وقبل أي رفع/حذف", main.index("kind_gate(") < main.index("collect(") < main.index('"POST"') and main.index("kind_gate(") < main.index("DELETE"), "")
    ok("لا خيار سطر أوامر ولا متغير بيئة يعطّل البوابة: الخيارات المعرَّفة بين علامات اقتباس فقط --url و--with-admin و--prune", set(re.findall(r'"(--[a-z-]+)"', src)) == {"--url", "--with-admin", "--prune"} and not re.search(r"UNRECORDED|KIND_OVERRIDE", src), re.findall(r'"(--[a-z-]+)"', src))
    ok("الأداة لا تكتب في قاعدة البيانات: طلبات REST كلها GET عبر resolve_for_site", "rest/v1" not in src and "resolve_for_site" in src)
    ok("لا أسرار جديدة: المتغير الوحيد SUPABASE_SERVICE_KEY", set(re.findall(r'os\.environ\.get\("([A-Z_]+)"', src)) == {"SUPABASE_SERVICE_KEY"}, re.findall(r'os\.environ\.get\("([A-Z_]+)"', src))
    print("== 4) ضوابط سلبية (أعطال مقصودة يجب أن يلتقطها الاختبار)")
    for name, mut in (("عطل 1: حذف استدعاء kind_gate", lambda s: s.replace("    kind = kind_gate(root, sid, url, key)", "    kind = 'web'")),
                      ("عطل 2: تعطيل فحص مطابقة الحزمة", lambda s: s.replace("    bad = package_matches_kind(root, kind)", "    bad = None")),
                      ("عطل 3: قبول حالة suspended (تعديل المحلّل)", None)):
        md = pathlib.Path(tempfile.mkdtemp(dir=tmp)); shutil.copy(ROOT / "platform/tools/resolve-site-kind.py", md / "resolve-site-kind.py")
        if mut: (md / "publish-site.py").write_text(mut(src), encoding="utf-8")
        else:
            shutil.copy(TOOL, md / "publish-site.py"); r = (md / "resolve-site-kind.py").read_text(encoding="utf-8"); (md / "resolve-site-kind.py").write_text(r.replace('BLOCKED_SITE_STATUS = ("suspended", "deleting", "deleted")', 'BLOCKED_SITE_STATUS = ("deleting", "deleted")'), encoding="utf-8")
        assert (md / "publish-site.py").read_text() != src or mut is None
        r2, _, _ = scenarios(md / "publish-site.py", tmp, "[mut] ")
        caught = any(not c for _, c, _ in r2)
        if mut is None:
            rc, out, w = run(web, data={"saas_sites": site(status="suspended"), "saas_tickets": [tk("web")]}, tool=md / "publish-site.py"); caught = rc == 0 and bool(w)
        ok(name + " ⇒ الاختبار يلتقطه", caught)
    if "--no-real" not in sys.argv:
        print("== 5) حزم make-template الحقيقية (web وask)")
        pk = {}
        for k in ("web", "ask"):
            out = ROOT / "dist" / ("_pubtest-" + k); shutil.rmtree(out, ignore_errors=True)
            p = subprocess.run([sys.executable, str(ROOT / "scripts/make-template.py"), "--target", "php", "--out", "dist/_pubtest-" + k, "--name", "T", "--wa", "213000000000", "--kind", k], capture_output=True, text=True, timeout=300); pk[k] = out
            ok("make-template --kind %s ينجح" % k, p.returncode == 0 and (out / "assets/js/config.js").is_file(), p.stdout[-200:] + p.stderr[-200:])
        rc, out, w = run(pk["web"], data=good("web")); ok("حزمة web الحقيقية + مسجَّل web ⇒ نُشرت", rc == 0 and len(w) > 100, (rc, out[:200], len(w)))
        rc, out, w = run(pk["ask"], data=good("ask")); ok("حزمة ask الحقيقية + مسجَّل ask ⇒ نُشرت", rc == 0 and len(w) > 100, (rc, out[:200], len(w)))
        rc, out, w = run(pk["ask"], data=good("web")); ok("حزمة تجارية حقيقية + مسجَّل web ⇒ رُفض بلا كتابة", rc != 0 and not w, (rc, out[:200]))
        rc, out, w = run(pk["web"], data=good("physical")); ok("حزمة web حقيقية + مسجَّل physical ⇒ رُفض بلا كتابة", rc != 0 and not w, (rc, out[:200]))
        for k in pk.values(): shutil.rmtree(k, ignore_errors=True)
finally:
    shutil.rmtree(tmp, ignore_errors=True); srv.shutdown()
print("\n%d فحصاً، %d فشل" % (n, f)); sys.exit(1 if f else 0)
