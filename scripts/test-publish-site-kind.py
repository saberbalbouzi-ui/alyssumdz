#!/usr/bin/env python3
"""اختبار «نوع الموقع من التذكرة» في publish-site (قرار صاحب المتجر: كل موقع بنوع موثَّق قبل النشر؛ لا تخمين ولا رجوع إلى ask ولا مسار «غير مسجَّل»).
بلا شبكة حقيقية ولا أسرار: خادم REST وهمي على 127.0.0.1 يثبت أن المحلّل يقرأ بـGET فقط جدولين وبالمفتاح في الترويسة فقط.
التشغيل: python3 scripts/test-publish-site-kind.py  (يحتاج PyYAML للفحص الساكن)"""
import importlib.util, json, os, re, subprocess, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RES = os.path.join(ROOT, "platform", "tools", "resolve-site-kind.py")
sp = importlib.util.spec_from_file_location("rsk", RES); r = importlib.util.module_from_spec(sp); sp.loader.exec_module(r)
S = "a1b2c3d4-2222-3333-4444-5555555555ee"; C = "cccccccc-0000-0000-0000-000000000001"; KEY = "FAKE-KEY-DO-NOT-LEAK-98765"
n = f = 0
def ok(name, cond, info=""):
    global n, f; n += 1; f += (not cond); print(("✓ " if cond else "✗ ") + name + ("" if cond or not info else "  " + str(info)[:200]))
def ref(name, fn, frag):
    try: v = fn(); ok(name + " ⇒ رُفض", False, "أرجع %r" % (v,))
    except r.Refuse as e: ok("%s ⇒ رُفض (%s)" % (name, frag), frag in str(e), e)
site = lambda **k: [dict({"id": S, "customer_id": C, "status": "requested"}, **k)]
tk = lambda sk, **k: dict({"id": "t", "kind": "site_create", "status": "new", "site_id": S, "customer_id": C, "created_at": "2026-12-20T10:00:00Z", "payload": {"new": {"kind": sk}}}, **k)

print("== 1) منطق الاختيار")
for k in ("web", "physical", "digital", "ask"): ok("المسجَّل %s ⇒ %s" % (k, k), r.resolve(S, "", site(), [tk(k)])[0] == k)
ok("تأكيد يدوي مطابق (web=web)", r.resolve(S, "web", site(), [tk("web")])[0] == "web")
ref("تأكيد ask والمسجَّل web", lambda: r.resolve(S, "ask", site(), [tk("web")]), "kind_conflict")
ref("تأكيد web والمسجَّل physical", lambda: r.resolve(S, "web", site(), [tk("physical")]), "kind_conflict")
ref("تأكيد digital والمسجَّل ask", lambda: r.resolve(S, "digital", site(), [tk("ask")]), "kind_conflict")
for bad in ("shop", "WEB", "Web", "web,ask", "ask "): ref("تأكيد غير صالح %r" % bad, lambda b=bad: r.resolve(S, b, site(), [tk("web")]), "kind_override_invalid" if bad.strip() != "ask" else "kind_conflict")
ref("لا تذكرة", lambda: r.resolve(S, "", site(), []), "no_site_create_ticket")
ref("لا تذكرة مع تأكيد صريح: لا يعوّض الغياب", lambda: r.resolve(S, "web", site(), []), "no_site_create_ticket")
ref("كل التذاكر مرفوضة", lambda: r.resolve(S, "", site(), [tk("web", status="rejected")]), "no_site_create_ticket")
for bad in ("WEB", "shop", "", None, 5, ["web"]): ref("نوع مسجَّل غير صالح %r" % (bad,), lambda b=bad: r.resolve(S, "", site(), [tk(b)]), "recorded_kind_missing")
ref("حمولة بلا new", lambda: r.resolve(S, "", site(), [tk("web", payload={})]), "recorded_kind_missing")
ref("حمولة ليست كائناً", lambda: r.resolve(S, "", site(), [tk("web", payload="x")]), "recorded_kind_missing")
ref("حمولة فارغة None", lambda: r.resolve(S, "", site(), [tk("web", payload=None)]), "recorded_kind_missing")
ref("تذكرتان بنوعين مختلفين", lambda: r.resolve(S, "", site(), [tk("web", created_at="2026-12-21T00:00:00Z"), tk("physical")]), "ambiguous_tickets")
ok("تذكرتان بنوع واحد", r.resolve(S, "", site(), [tk("web", created_at="2026-12-21T00:00:00Z"), tk("web")])[0] == "web")
ok("الأقدم المرفوضة بنوع آخر تُهمَل", r.resolve(S, "", site(), [tk("web", created_at="2026-12-21T00:00:00Z"), tk("physical", status="rejected")])[0] == "web")
ok("الأقدم بلا نوع تُهمَل", r.resolve(S, "", site(), [tk("web", created_at="2026-12-21T00:00:00Z"), tk(None)])[0] == "web")
ref("الأحدث بلا نوع: لا رجوع إلى الأقدم", lambda: r.resolve(S, "", site(), [tk(None, created_at="2026-12-21T00:00:00Z"), tk("web")]), "recorded_kind_missing")
ref("تذكرة لموقع آخر", lambda: r.resolve(S, "", site(), [tk("web", site_id="99999999-0000-0000-0000-000000000000")]), "ticket_site_mismatch")
ref("تذكرة من نوع آخر (support)", lambda: r.resolve(S, "", site(), [tk("web", kind="support")]), "ticket_site_mismatch")
ref("تذكرة لعميل آخر", lambda: r.resolve(S, "", site(), [tk("web", customer_id="dddddddd-0000-0000-0000-000000000009")]), "ticket_customer_mismatch")
ref("موقع غير موجود", lambda: r.resolve(S, "", [], [tk("web")]), "site_not_found")
ref("صفّا موقع", lambda: r.resolve(S, "", site() + site(), [tk("web")]), "site_not_found")
ref("موقع بمعرّف مختلف في الصف", lambda: r.resolve(S, "", [{"id": "99999999-0000-0000-0000-000000000000", "status": "active"}], [tk("web")]), "site_not_found")
for st in ("suspended", "deleting", "deleted"): ref("حالة الموقع " + st, lambda s=st: r.resolve(S, "", site(status=s), [tk("web")]), "site_status_" + st)
for st in ("requested", "provisioning", "active"): ok("حالة الموقع " + st + " تُقبل", r.resolve(S, "", site(status=st), [tk("web")])[0] == "web")
for sid in ("demo", "", S.upper(), S + "x", None): ref("معرّف غير صالح %r (حتى مع تأكيد صريح)" % (sid,), lambda s=sid: r.resolve(s, "web", site(), [tk("web")]), "site_id_not_uuid")
ok("لا يوجد في المحلّل مسار «غير مسجَّل»", not re.search(r"unrecorded", open(RES, encoding="utf-8").read(), re.I))

print("== 2) main() على خادم REST وهمي محلي (قراءة فقط، المفتاح في الترويسة فقط)")
LOG = []; DATA = {}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        LOG.append(("GET", self.path, self.headers.get("apikey"), self.headers.get("Authorization")))
        m = re.match(r"^/rest/v1/(saas_sites|saas_tickets)\?(.*)$", self.path)
        code, body = (200, DATA.get(m.group(1), [])) if m else (404, {})
        if DATA.get("http_error") and m: code, body = DATA["http_error"], {"secret": KEY}   # يتأكد أن الجسم لا يُطبَع
        b = json.dumps(body).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b)
    def do_POST(self): LOG.append(("POST", self.path, None, None)); self.send_response(405); self.end_headers()
    do_PUT = do_PATCH = do_DELETE = do_POST
srv = HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = "http://127.0.0.1:%d" % srv.server_port
def run(sid=S, override="", extra=None, data=None, key=KEY):
    DATA.clear(); DATA.update(data or {}); LOG.clear()
    out = tempfile.NamedTemporaryFile("w+", delete=False); out.close(); os.unlink(out.name)
    env = {"PATH": os.environ["PATH"], "SITE_ID": sid, "SUPABASE_URL": URL, "GITHUB_OUTPUT": out.name}
    if key: env["SUPABASE_SERVICE_KEY"] = key
    if override: env["KIND_OVERRIDE"] = override
    env.update(extra or {})
    p = subprocess.run([sys.executable, RES], env=env, capture_output=True, text=True, timeout=60)
    o = open(out.name).read() if os.path.exists(out.name) else None
    if o is not None: os.unlink(out.name)
    return p.returncode, p.stdout + p.stderr, o
good = {"saas_sites": site(), "saas_tickets": [tk("web")]}
rc, txt, go = run(data=good); ok("نجاح web: خروج 0 ويُكتب kind=web", rc == 0 and go == "kind=web\n", (rc, txt, go))
ok("طلبان فقط، GET فقط، على saas_sites ثم saas_tickets", [(m, p.split("?")[0]) for m, p, *_ in LOG] == [("GET", "/rest/v1/saas_sites"), ("GET", "/rest/v1/saas_tickets")], LOG)
ok("الاستعلام مقيَّد بالموقع ونوع التذكرة", "id=eq." + S in LOG[0][1] and "site_id=eq." + S in LOG[1][1] and "kind=eq.site_create" in LOG[1][1], LOG)
ok("المفتاح في الترويسة فقط (apikey وBearer)", all(a == KEY and b == "Bearer " + KEY for _, _, a, b in LOG) and not any(KEY in p for _, p, *_ in LOG), LOG)
ok("المفتاح لم يُطبَع في المخرج", KEY not in txt)
for k in ("physical", "digital", "ask"):
    rc, txt, go = run(data={"saas_sites": site(), "saas_tickets": [tk(k)]}); ok("نجاح %s عبر HTTP" % k, rc == 0 and go == "kind=%s\n" % k, (rc, txt))
rc, txt, go = run(override="web", data=good); ok("تأكيد مطابق عبر HTTP", rc == 0 and go == "kind=web\n", (rc, txt))
for name, kw, frag in (
    ("تعارض مع المسجَّل", dict(override="ask", data=good), "kind_conflict"),
    ("تأكيد غير صالح", dict(override="shop", data=good), "kind_override_invalid"),
    ("تذكرة مفقودة", dict(data={"saas_sites": site(), "saas_tickets": []}), "no_site_create_ticket"),
    ("نوع مسجَّل غير صالح", dict(data={"saas_sites": site(), "saas_tickets": [tk("WEB")]}), "recorded_kind_missing"),
    ("تذكرتان مختلفتان", dict(data={"saas_sites": site(), "saas_tickets": [tk("web", created_at="2026-12-21T00:00:00Z"), tk("physical")]}), "ambiguous_tickets"),
    ("تذكرة لموقع آخر", dict(data={"saas_sites": site(), "saas_tickets": [tk("web", site_id="99999999-0000-0000-0000-000000000000")]}), "ticket_site_mismatch"),
    ("موقع غير موجود", dict(data={"saas_sites": [], "saas_tickets": [tk("web")]}), "site_not_found"),
    ("موقع معلّق", dict(data={"saas_sites": site(status="suspended"), "saas_tickets": [tk("web")]}), "site_status_suspended"),
    ("موقع قيد الحذف", dict(data={"saas_sites": site(status="deleting"), "saas_tickets": [tk("web")]}), "site_status_deleting"),
    ("موقع محذوف", dict(data={"saas_sites": site(status="deleted"), "saas_tickets": [tk("web")]}), "site_status_deleted"),
    ("خطأ HTTP 500 من REST", dict(data={"http_error": 500}), "rest_http_500"),
    ("خطأ HTTP 401 من REST", dict(data={"http_error": 401}), "rest_http_401"),
    ("معرّف غير UUID", dict(sid="demo", override="web", data=good), "site_id_not_uuid"),
    ("UUID بحروف كبيرة", dict(sid=S.upper(), data=good), "site_id_not_uuid"),
    ("لا سرّ", dict(key="", data=good), "service_key_missing"),
    ("UNRECORDED_OK=yes لا يغيّر شيئاً (تذكرة مفقودة)", dict(extra={"UNRECORDED_OK": "yes"}, override="web", data={"saas_sites": site(), "saas_tickets": []}), "no_site_create_ticket"),
    ("UNRECORDED_OK=yes لا يغيّر شيئاً (معرّف غير UUID)", dict(sid="demo", extra={"UNRECORDED_OK": "yes"}, override="web", data=good), "site_id_not_uuid")):
    rc, txt, go = run(**kw); ok("%s ⇒ خروج 1، لا kind، المفتاح لم يُطبَع" % name, rc == 1 and go is None and frag in txt and KEY not in txt, (rc, txt, go))
ok("لم يُرسَل أي طلب كتابة في أي حالة", not any(m != "GET" for m, *_ in LOG))
srv.shutdown()
rc, txt, go = subprocess.run([sys.executable, RES], env={"PATH": os.environ["PATH"], "SITE_ID": S, "SUPABASE_SERVICE_KEY": KEY, "SUPABASE_URL": "http://127.0.0.1:9"}, capture_output=True, text=True, timeout=60), None, None
ok("REST غير متاح (منفذ مغلق) ⇒ خروج 1 دون تسرّب", rc.returncode == 1 and "rest_failed" in rc.stdout + rc.stderr and KEY not in rc.stdout + rc.stderr, rc.stdout + rc.stderr)

_wfp = os.path.join(ROOT, ".github", "workflows", "publish-site.yml")
if not os.path.exists(_wfp):  # صار الـworkflow ملك مستودع sabyor (فصل المنصة)؛ فحصه الساكن هناك
    print("== 3) publish-site.yml منقول إلى مستودع sabyor — يُتجاوز الفحص الساكن هنا")
    print("\n%d فحصاً، %d فشل" % (n, f)); sys.exit(1 if f else 0)
print("== 3) الفحص الساكن لـpublish-site.yml")
import yaml
wf = yaml.safe_load(open(os.path.join(ROOT, ".github", "workflows", "publish-site.yml"), encoding="utf-8")); txtwf = open(os.path.join(ROOT, ".github", "workflows", "publish-site.yml"), encoding="utf-8").read()
on = wf.get("on") or wf.get(True); inp = (on.get("workflow_dispatch") or {}).get("inputs") or {}
ok("مدخل kind اختياري بلا قيمة افتراضية ask", "kind" in inp and inp["kind"].get("required") is False and inp["kind"].get("default", "") == "", inp.get("kind"))
ok("لا مدخل unrecorded_ok ولا أي أثر له", "unrecorded_ok" not in inp and not re.search(r"unrecorded", txtwf, re.I))
steps = wf["jobs"]["publish"]["steps"]; names = [s.get("name", "") for s in steps]
iR = next((i for i, s in enumerate(steps) if "resolve-site-kind.py" in str(s.get("run", ""))), -1); iB = next((i for i, s in enumerate(steps) if "publish-site.py" in str(s.get("run", ""))), -1)
ok("خطوة تحديد النوع موجودة وتسبق البناء/النشر", iR >= 0 and iB >= 0 and iR < iB, (iR, iB))
res, bld = (steps[iR] if iR >= 0 else {}), (steps[iB] if iB >= 0 else {})
ok("خطوة التحديد لها id=kind وتأخذ KIND_OVERRIDE من inputs.kind", res.get("id") == "kind" and (res.get("env") or {}).get("KIND_OVERRIDE") == "${{ inputs.kind }}", res.get("env"))
ok("خطوة التحديد تستعمل SITE_ID والسرّ الموجود فقط", set((res.get("env") or {})) == {"SUPABASE_SERVICE_KEY", "SITE_ID", "KIND_OVERRIDE"} and (res["env"]["SUPABASE_SERVICE_KEY"] == "${{ secrets.SUPABASE_SERVICE_KEY }}"), res.get("env"))
ok("خطوة البناء تأخذ SITE_KIND من مخرج الخطوة لا من المدخل", (bld.get("env") or {}).get("SITE_KIND") == "${{ steps.kind.outputs.kind }}" and "inputs.kind" not in json.dumps(bld), bld.get("env"))
ok("البناء يمرّر --kind من SITE_KIND (لا قيمة ثابتة ask)", '--kind "$SITE_KIND"' in str(bld.get("run", "")) and not re.search(r'--kind\s+"?ask', txtwf))
ok("لا أسرار سوى SUPABASE_SERVICE_KEY", set(re.findall(r"secrets\.([A-Za-z0-9_]+)", txtwf)) == {"SUPABASE_SERVICE_KEY"}, re.findall(r"secrets\.(\w+)", txtwf))
ok("الصلاحيات contents: read فقط", (wf.get("permissions") or {}) == {"contents": "read"}, wf.get("permissions"))
ok("لا Cloudflare ولا wrangler", not re.search(r"CLOUDFLARE|CF_API|wrangler", txtwf, re.I))
ok("المشغّل workflow_dispatch وحده", list(on) == ["workflow_dispatch"], list(on))
print("\n%d فحصاً، %d فشل" % (n, f)); sys.exit(1 if f else 0)
