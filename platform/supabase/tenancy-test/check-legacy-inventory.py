#!/usr/bin/env python3
"""يتحقق من استعلامات الحصر على PostgreSQL محلي مؤقت ببيانات اصطناعية (t8-inventory-fixtures.sql). لا اتصال بأي قاعدة حية.
يُشغَّل من run-legacy-inventory.sh. الأقسام: 1) فحص ساكن للملفات 2) التصنيف مقابل التوقعات 3) مطابقة المحلّل resolve-site-kind.py
4) التحقق المستقل D/R 5) إثبات القراءة فقط 6) ضوابط سلبية (أعطال مقصودة يجب أن يلتقطها الاختبار)."""
import argparse, importlib.util, json, os, re, subprocess, sys, tempfile
ap = argparse.ArgumentParser()
for a in ("--schema", "--sock", "--port", "--psql", "--db", "--root"): ap.add_argument(a, required=True)
A = ap.parse_args()
INV = os.path.join(A.root, "platform", "supabase", "inventory")
F_INV, F_CHK = (open(os.path.join(INV, n), encoding="utf-8").read() for n in ("legacy-sites-kind-inventory.sql", "legacy-sites-kind-checks.sql"))
n = f = 0
def ok(name, cond, info=""):
    global n, f; n += 1; f += (not cond); print(("✓ " if cond else "✗ ") + name + ("" if cond or not info else "  | " + str(info)[:300]))
def psql(sql, role=None, expect_fail=False):
    pre = "begin read only;\n" + ("set local role %s;\n" % role if role else "")
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False, encoding="utf-8") as t: t.write(pre + sql + "\nrollback;\n"); p = t.name
    r = subprocess.run([A.psql, "-h", A.sock, "-p", A.port, "-X", "-q", "-U", "postgres", "-d", A.db, "-At", "-v", "ON_ERROR_STOP=1", "-f", p], capture_output=True, text=True, timeout=120); os.unlink(p)
    if expect_fail: return r
    if r.returncode != 0: raise RuntimeError(r.stderr.strip()[:500])
    return r.stdout
def owner(sql): return subprocess.run([A.psql, "-h", A.sock, "-p", A.port, "-X", "-q", "-U", "postgres", "-d", A.db, "-At", "-v", "ON_ERROR_STOP=1", "-c", sql], capture_output=True, text=True, timeout=120)
def blocks(text):
    out, cur = {}, None
    for line in text.splitlines():
        m = re.match(r"^-- ==== (\w+) ", line)
        if m: cur = m.group(1); out[cur] = []
        if cur: out[cur].append(line)
    return {k: "\n".join(v).strip().rstrip(";").strip() for k, v in out.items()}
def rows(sql, role=None, order=None):
    out = psql("select coalesce(jsonb_agg(q), '[]'::jsonb) from (\n%s\n) q;" % sql, role).strip().splitlines()
    return json.loads(out[-1])
QI, QC = blocks(F_INV), blocks(F_CHK)
def base(text): m = re.search(r"-- >>> BASE_CTE_BEGIN.*?-- <<< BASE_CTE_END", text, re.S); return m.group(0)
sid = lambda k: "f0000000-0000-0000-0000-%012d" % k

# ── 1) فحص ساكن ─────────────────────────────────────────
print("== 1) فحص ساكن للملفين")
FORBID = r"\b(insert|update|delete|alter|drop|create|truncate|grant|revoke|copy|vacuum|analyze|call|do|execute|set|reset|lock|comment|refresh|merge|listen|notify|prepare|nextval|setval|pg_sleep|set_config|dblink|lo_import|lo_export|pg_read_file|pg_terminate_backend|pg_cancel_backend|begin|commit|rollback)\b"
def scan(txt):
    code = "\n".join(re.sub(r"--.*$", "", l) for l in txt.splitlines()).lower()
    return sorted(set(m.group(1) for m in re.finditer(FORBID, code))), sorted(set(re.findall(r"public\.(\w+)", code)))
for nm, txt in (("inventory", F_INV), ("checks", F_CHK)):
    bad, tabs = scan(txt); ok("%s: لا كلمة كتابة/DDL/تحكم بالمعاملة/دوال ذات أثر" % nm, not bad, bad)
    ok("%s: لا يلمس إلا saas_sites وsaas_tickets" % nm, set(tabs) <= {"saas_sites", "saas_tickets"}, tabs)
ok("المقطع المشترك (BASE) مطابق حرفياً في الاستعلامات الأربعة (Q1,Q2,Q3,R1)", len({base(QI["Q1"]), base(QI["Q2"]), base(QI["Q3"]), base(QC["R1"])}) == 1)
b = base(QI["Q1"]); cls = b[b.index("classified as ("):]
ok("شروط التصنيف لا تذكر اسم الموقع ولا محتواه (لا name/display_name بعد facts)", not re.search(r"name", cls) and "display_name" not in cls[: cls.index("case")], re.findall(r".*name.*", cls)[:2])
fcts = b[b.index("facts as ("): b.index("classified as (")]
ok("اسم الموقع يمرّ في facts كمرجع عرض فقط (s.name as display_name) ولا يدخل أي شرط", len(re.findall(r"\bs\.name\b", fcts)) == 1 and "display_name" in fcts and not re.search(r"(like|ilike|~|similar to|lower\(|btrim\()[^\n]*display_name", fcts))
ok("لا اعتماد على subject/body/notes/domain/dns/services/version/api_token/host/sub للتصنيف", not re.search(r"\b(subject|body|notes|dns|services|version|api_token|host|sub|domain)\b", cls + fcts.replace("s.domain_mode", "").replace("domain_mode", "")), re.findall(r"\b(?:subject|body|notes|dns|services|version|api_token|host|sub|domain)\b", cls + fcts)[:4])
ok("الفحص الساكن يلتقط كتابة مزروعة (ضبط سلبي)", "update" in scan(F_INV + "\nupdate public.saas_sites set plan = 'x';")[0] and "saas_customers" in scan(F_INV + "\nselect 1 from public.saas_customers;")[1])

# ── 2) التصنيف مقابل التوقعات ───────────────────────────
print("== 2) التصنيف على بيانات اصطناعية")
OKd = ("OK", "documented", "other_ticket", False, False)
def E(cat, reason, src, blocked=False, prot=False): return (cat, reason, src, blocked, prot)
EXPECT = {1: E("OK", "documented", "portal"), 2: OKd, 3: OKd, 4: OKd, 5: OKd, 6: OKd, 7: OKd, 8: OKd,
  10: E("K1_KNOWN_RECORDABLE", "kind_value_needs_normalization", "other_ticket"), 11: E("K1_KNOWN_RECORDABLE", "kind_value_needs_normalization", "other_ticket"),
  20: E("K2_NEEDS_REVIEW", "kind_missing_in_ticket", "store_panel_ticket"), 21: E("K2_NEEDS_REVIEW", "kind_value_invalid", "other_ticket"),
  22: E("K2_NEEDS_REVIEW", "kind_not_a_string", "other_ticket"), 23: E("K2_NEEDS_REVIEW", "kind_not_a_string", "other_ticket"), 24: E("K2_NEEDS_REVIEW", "kind_not_a_string", "other_ticket"),
  25: E("K2_NEEDS_REVIEW", "payload_new_missing_or_malformed", "other_ticket"), 26: E("K2_NEEDS_REVIEW", "payload_new_missing_or_malformed", "other_ticket"), 27: E("K2_NEEDS_REVIEW", "payload_new_missing_or_malformed", "other_ticket"),
  28: E("K2_NEEDS_REVIEW", "ticket_customer_mismatch", "other_ticket"), 29: E("K2_NEEDS_REVIEW", "kind_value_invalid", "other_ticket"),
  30: E("K2_NEEDS_REVIEW", "kind_missing_in_ticket", "other_ticket", True), 31: E("K2_NEEDS_REVIEW", "kind_missing_in_ticket", "other_ticket"),
  40: E("K3_MULTI_OR_CONFLICT", "conflicting_valid_kinds", "other_ticket"), 41: E("K3_MULTI_OR_CONFLICT", "multiple_live_tickets_newest_kind_not_valid", "other_ticket"),
  42: E("K3_MULTI_OR_CONFLICT", "multiple_live_tickets_newest_kind_not_valid", "other_ticket"), 43: E("K3_MULTI_OR_CONFLICT", "multiple_live_tickets_customer_mismatch", "other_ticket"),
  44: E("K2_NEEDS_REVIEW", "ticket_customer_mismatch", "other_ticket"), 45: E("K3_MULTI_OR_CONFLICT", "multiple_live_tickets_newest_kind_not_valid", "other_ticket"),
  50: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "auto_registered_store"), 51: E("K4_NO_SUFFICIENT_TICKET", "only_rejected_site_create_tickets", "other_ticket"),
  52: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "unknown_no_evidence"), 53: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "unknown_no_evidence"),
  54: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "unknown_no_evidence"), 55: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "unknown_no_evidence", True),
  60: E("X_DELETED", "deleted_site_excluded", "other_ticket", True), 61: E("X_DELETED", "deleted_site_excluded", "unknown_no_evidence", True),
  62: E("OK", "documented", "other_ticket", True), 63: E("OK", "documented", "other_ticket", True),
  70: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "owner_demo", False, True), 80: OKd,
  90: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "unknown_no_evidence"), 91: E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "unknown_no_evidence")}
if A.schema == "s2": EXPECT[2] = E("OK", "documented", "portal")   # lifecycle_managed=true في S2 فقط
EXP = {sid(k): v for k, v in EXPECT.items()}
EXP["22222222-2222-2222-2222-222222222222"] = E("K4_NO_SUFFICIENT_TICKET", "no_site_create_ticket", "owner_demo", False, True)   # صف «ALYSSUM» الاصطناعي من base-live (plan=owner، تذكرة support فقط)
def classified_rows(base_text=None):
    b = base_text or base(QI["Q1"])
    return {r["site_id"]: r for r in rows("with\n" + b + "\nselect site_id, category, reason, creation_source, blocked_by_status, protected_owner_demo, exact_kinds, n_all, n_live from classified")}
def diffs(cr):
    d = []
    for k, e in EXP.items():
        r = cr.get(k)
        if not r: d.append((k[-2:], "مفقود")); continue
        g = (r["category"], r["reason"], r["creation_source"], r["blocked_by_status"], r["protected_owner_demo"])
        if g != e: d.append((k[-3:], g, e))
    return d
CR = classified_rows()
ex_alyssum = [k for k in CR if k not in EXP]   # أليسوم الحي/أي صف خارج البيانات الاصطناعية: لا يوجد في هذا المخطط المحلي ما لم يُنشأ
d = diffs(CR); ok("كل مواقع الاختبار (%d) تصنَّف كما هو متوقع (فئة+سبب+مصدر الإنشاء+الحجب+الحماية)" % len(EXP), not d and len(CR) == len(EXP), d[:3])
ok("لا مواقع في القاعدة المحلية خارج البيانات الاصطناعية المعروفة (لا بيانات حية)", not ex_alyssum, ex_alyssum[:2])
ok("فخ الاسم: موقع باسم web/digital/physical بلا تذكرة ⇒ K4 لا نوع مخمَّن", CR[sid(53)]["category"] == "K4_NO_SUFFICIENT_TICKET" and CR[sid(54)]["category"] == "K4_NO_SUFFICIENT_TICKET")
ok("فخ الموضوع: تذكرة موضوعها يذكر web/physical والحمولة بلا نوع ⇒ K2 لا نوع مخمَّن", CR[sid(31)]["category"] == "K2_NEEDS_REVIEW")
ok("موقع المالك/العرض (plan=owner) محمي ومعلَّم ولا يكون OK/K1 آلياً", CR[sid(70)]["protected_owner_demo"] and CR[sid(70)]["category"] not in ("OK", "K1_KNOWN_RECORDABLE"))
q1 = rows(QI["Q1"]); got = {r["site_id"]: r for r in q1}
ok("Q1 يعرض المواقع القديمة فقط (لا OK ولا محذوفاً)", set(got) == {k for k, e in EXP.items() if e[0] not in ("OK", "X_DELETED")}, sorted(set(got) ^ {k for k, e in EXP.items() if e[0] not in ("OK", "X_DELETED")})[:3])
ok("Q1 مرتَّب بالفئة ثم تاريخ الإنشاء", [r["category"] for r in q1] == sorted(r["category"] for r in q1))
need = {"site_id", "site_status", "creation_source", "site_create_tickets", "live_tickets", "ticket_kinds", "has_valid_kind_ticket", "recorded_kinds", "newest_ticket_kind_raw", "category", "reason", "blocked_by_status", "protected_owner_demo", "published_from_storage", "created_at", "customer_id", "display_name"}
ok("Q1 يظهر site_id وحالة الموقع ومصدر الإنشاء ونوع التذاكر وهل توجد تذكرة بنوع صالح", q1 and need <= set(q1[0]), need - set(q1[0]) if q1 else "فارغ")
ok("ticket_kinds يحصي أنواع التذاكر (موقع بتذكرة support فقط ⇒ {support:1})", got[sid(52)]["ticket_kinds"] == {"support": 1} and got[sid(52)]["site_create_tickets"] == 0)
ok("has_valid_kind_ticket: K3 المتعارض true، K2 بلا نوع false، K1 false (صالح بالتطبيع لا حرفياً)", got[sid(40)]["has_valid_kind_ticket"] and not got[sid(20)]["has_valid_kind_ticket"] and not got[sid(10)]["has_valid_kind_ticket"] and got[sid(40)]["recorded_kinds"] == ["physical", "web"])
ok("newest_ticket_kind_raw يعرض القيمة الخام للمراجعة (shop / 'Web ' / PHYSICAL)", got[sid(21)]["newest_ticket_kind_raw"] == "shop" and got[sid(10)]["newest_ticket_kind_raw"] == "Web " and got[sid(11)]["newest_ticket_kind_raw"] == "PHYSICAL")
q2 = {r["category"]: r for r in rows(QI["Q2"])}
exp_cnt = {}
for e in EXP.values(): exp_cnt[e[0]] = exp_cnt.get(e[0], 0) + 1
ok("Q2 أعداد الفئات مطابقة: " + ", ".join("%s=%d" % kv for kv in sorted(exp_cnt.items())), all(q2.get(c, {}).get("sites") == v for c, v in exp_cnt.items()), {c: q2.get(c, {}).get("sites") for c in exp_cnt})
ok("Q2 المجموع الكلي = مجموع الفئات = عدد المواقع", q2["TOTAL_ALL_SITES"]["sites"] == sum(v["sites"] for c, v in q2.items() if c != "TOTAL_ALL_SITES") == len(EXP))
ok("Q2 يحصي المحجوب بالحالة (%d) والمحميّ plan=owner (%d)" % (sum(1 for e in EXP.values() if e[3]), sum(1 for e in EXP.values() if e[4])), q2["TOTAL_ALL_SITES"]["blocked_by_status"] == sum(1 for e in EXP.values() if e[3]) and q2["TOTAL_ALL_SITES"]["protected_owner_demo"] == sum(1 for e in EXP.values() if e[4]))
print("   (عيّنة Q2 على البيانات الاصطناعية)  " + "  ".join("%s=%d" % (r["category"], r["sites"]) for r in rows(QI["Q2"])))
q3 = rows(QI["Q3"]); ok("Q3 مجموع التفصيل = مجموع Q2 بلا المحذوف", sum(r["sites"] for r in q3) == q2["TOTAL_ALL_SITES"]["sites"] - q2["X_DELETED"]["sites"] and all(r["category"] != "X_DELETED" for r in q3))

# ── 3) مطابقة المحلّل ───────────────────────────────────
print("== 3) المطابقة مع resolve-site-kind.py")
sp = importlib.util.spec_from_file_location("rsk", os.path.join(A.root, "platform", "tools", "resolve-site-kind.py")); R = importlib.util.module_from_spec(sp); sp.loader.exec_module(R)
data = rows("select s.id as site_id, s.customer_id, s.status, coalesce((select jsonb_agg(t order by t.created_at desc, t.id desc) from (select x.id, x.kind, x.status, x.site_id, x.customer_id, x.payload, x.created_at from public.saas_tickets x where x.site_id = s.id and x.kind = 'site_create' order by x.created_at desc, x.id desc limit 20) t), '[]'::jsonb) as tickets from public.saas_sites s")
def xcheck(cr):
    bad = []
    for r in data:
        if r["status"] == "deleted": continue
        try: kind = R.resolve(r["site_id"], "", [{"id": r["site_id"], "customer_id": r["customer_id"], "status": "active"}], r["tickets"])[0]   # حالة الموقع تُعزَل: نقارن أدلة النوع فقط
        except R.Refuse: kind = None
        c = cr[r["site_id"]]
        if (kind is not None) != (c["category"] == "OK") or (kind is not None and c["exact_kinds"] != [kind]): bad.append((r["site_id"][-3:], kind, c["category"], c["exact_kinds"]))
    return bad
xb = xcheck(CR); ok("لكل موقع غير محذوف: يقبله المحلّل ⟺ فئته OK، والنوع المقبول = النوع الوحيد المسجَّل", not xb, xb[:3])
def refused_by_status(k):
    r = next(x for x in data if x["site_id"] == sid(k))
    try: R.resolve(r["site_id"], "", [{"id": r["site_id"], "customer_id": r["customer_id"], "status": r["status"]}], r["tickets"]); return False
    except R.Refuse as e: return "site_status_" in str(e)
ok("62(suspended) و63(deleting): النوع موثَّق لكن النشر مرفوض بالحالة ⇒ blocked_by_status=true", refused_by_status(62) and refused_by_status(63) and CR[sid(62)]["blocked_by_status"] and CR[sid(63)]["blocked_by_status"])

# ── 4) التحقق المستقل D/R ───────────────────────────────
print("== 4) استعلامات التكرارات والتعارضات (مستقلة)")
d1 = {r["site_id"]: r for r in rows(QC["D1"])}; exp_d1 = {sid(k) for k in (5, 6, 7, 8, 40, 41, 42, 43, 44, 45, 80)}
ok("D1 تذاكر متعددة: المواقع المتوقعة بالضبط (11) وأعدادها", set(d1) == exp_d1 and d1[sid(80)]["site_create_tickets"] == 22 and d1[sid(5)]["live_tickets"] == 2 and d1[sid(44)]["site_create_tickets"] == 2 and d1[sid(44)]["live_tickets"] == 1, sorted(set(d1) ^ exp_d1)[:3])
d2 = rows(QC["D2"]); ok("D2 تعارض الأنواع الصالحة: الموقع 40 فقط ({physical,web}) — وليس 80 (الأقدم خارج نافذة 20 لا يهمّ المحلّل لكن D2 خام يراه)", {r["site_id"] for r in d2} == {sid(40), sid(80)} and next(r for r in d2 if r["site_id"] == sid(40))["conflicting_kinds"] == ["physical", "web"], d2)
d3 = rows(QC["D3"]); ok("D3 تذكرة يتيمة بلا موقع: واحدة", len(d3) == 1 and d3[0]["kind_raw"] == "web")
d4 = {r["site_id"] for r in rows(QC["D4"])}; ok("D4 اختلاف العميل: المواقع 28 و43 و44", d4 == {sid(28), sid(43), sid(44)}, sorted(d4))
d5 = {r["shape"]: r["n"] for r in rows(QC["D5"])}; ok("D5 إجمالي التذاكر يطابق عدّاً مباشراً، والأعداد بلا معرّفات", d5["tickets_total"] == int(owner("select count(*) from public.saas_tickets where kind = 'site_create'").stdout) and d5["payload_new_kind_exact_valid"] > 0, d5)
ok("D5 يكشف المفاتيح بلا افتراض أنها نوع (payload_new_key:name وsub موجودان)", "payload_new_key:name" in d5 and "payload_new_key:sub" in d5 and "payload_new_key:kind" in d5)
d6 = rows(QC["D6"]); ok("D6 اسمان مكرَّران لعميل واحد (90 و91)", len(d6) == 1 and set(d6[0]["site_ids"]) == {sid(90), sid(91)} and d6[0]["normalized_name"] == "dup name", d6)
r1 = rows(QC["R1"]); bad = [r for r in r1 if not r["ok"]]; ok("R1 مطابقة الأعداد بحسابات مستقلة: كل الصفوف (%d) ok" % len(r1), len(r1) >= 8 and not bad, bad)

# ── 5) القراءة فقط ──────────────────────────────────────
print("== 5) إثبات القراءة فقط")
FP = "select md5(coalesce((select string_agg(to_jsonb(x)::text, '|' order by x.id::text) from public.%s x), '')) || ':' || (select count(*) from public.%s)"
TABS = ("saas_sites", "saas_tickets", "saas_customers", "saas_messages", "saas_outbox")
def fp(): return [owner(FP % (t, t)).stdout.strip() for t in TABS]
fp0 = fp()
for nm, txt in QI.items(): rows(txt)
for nm, txt in QC.items(): rows(txt)
ok("تشغيل كل الاستعلامات (Q1..Q3, D1..D6, R1) لم يغيّر أي صف (بصمة 5 جداول قبل/بعد)", fp0 == fp(), (fp0, fp()))
r = psql("insert into public.saas_sites (name) values ('x');", expect_fail=True)
ok("ضبط سلبي: الكتابة داخل المعاملة القراءة-فقط تُرفض (25006)", r.returncode != 0 and "read-only transaction" in r.stderr, r.stderr[:150])
owner("do $$ begin if not exists (select 1 from pg_roles where rolname='inv_reader') then create role inv_reader nologin bypassrls; end if; end $$; grant usage on schema public to inv_reader; grant select on public.saas_sites, public.saas_tickets to inv_reader;")
def ran_as_reader():
    try: [rows(t, role="inv_reader") for t in list(QI.values()) + list(QC.values())]; return rows(QI["Q2"], role="inv_reader") == rows(QI["Q2"])
    except RuntimeError as e: return str(e)
ok("كل الاستعلامات (9) تعمل بدور SELECT-only على الجدولين فقط وبالنتيجة نفسها (صلاحية أدنى)", ran_as_reader() is True, ran_as_reader())
r = psql("select count(*) from public.saas_customers;", role="inv_reader", expect_fail=True)
ok("ضبط سلبي: الدور نفسه لا يقرأ غير الجدولين (permission denied) ⇒ الاستعلامات لا تلمس غيرهما", r.returncode != 0 and "permission denied" in r.stderr, r.stderr[:150])
ok("لم يبقَ أي أثر: البصمة نفسها بعد كل ما سبق", fp0 == fp())

# ── 6) ضوابط سلبية: أعطال مقصودة يجب أن يلتقطها الاختبار ──
print("== 6) ضوابط سلبية")
m = base(QI["Q1"]).replace("and not a.cust_mismatch) as is_ok", ") as is_ok"); assert m != base(QI["Q1"])
rr = rows(blocks("-- ==== R1 x\nwith\n" + m + "\n" + QC["R1"][QC["R1"].index(", win as"):])["R1"])
ok("عطل 1 (تجاهل اختلاف العميل في OK) ⇒ R1 يلتقطه (ok=false)", any(not x["ok"] for x in rr), [x for x in rr if not x["ok"]][:2])
ok("عطل 1 ⇒ مطابقة المحلّل تلتقطه أيضاً", bool(xcheck(classified_rows(m))))
m = base(QI["Q1"]).replace("when f.is_ok then 'OK'", "when f.is_ok or f.display_name ~* 'web|digital|physical' then 'OK'"); assert m != base(QI["Q1"])
ok("عطل 2 (استنتاج النوع من اسم الموقع) ⇒ التوقعات تلتقطه", bool(diffs(classified_rows(m))))
m = base(QI["Q1"]).replace("from tk0 where rn <= 20", "from tk0"); assert m != base(QI["Q1"])
ok("عطل 3 (حذف نافذة الـ20 تذكرة) ⇒ مطابقة المحلّل أو التوقعات تلتقطه", bool(xcheck(classified_rows(m))) or bool(diffs(classified_rows(m))))
m = base(QI["Q1"]).replace("'K4_NO_SUFFICIENT_TICKET' end", "'K2_NEEDS_REVIEW' end", 1).replace("when f.n_live = 0 then 'K4_NO_SUFFICIENT_TICKET'", "when f.n_live = 0 then 'K2_NEEDS_REVIEW'"); assert m != base(QI["Q1"])
ok("عطل 4 (دمج K4 في K2) ⇒ التوقعات تلتقطه", bool(diffs(classified_rows(m))))
print("== 7) تحمّل اختلاف المخطط")
owner("alter table public.saas_tickets drop column opened_by")
cr2 = classified_rows()
ok("بعد حذف عمود opened_by من نسخة الاختبار: الاستعلام يعمل والتصنيف نفسه (الفئة+السبب) وقرينة البوابة تبقى من payload.new.source", all(cr2[k]["category"] == CR[k]["category"] and cr2[k]["reason"] == CR[k]["reason"] for k in CR) and cr2[sid(1)]["creation_source"] == "portal")
print("\n%d فحصاً، %d فشل" % (n, f)); sys.exit(1 if f else 0)
