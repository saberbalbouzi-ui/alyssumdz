#!/usr/bin/env python3
"""يحدّد نوع الموقع (ask|physical|digital|web) من تذكرة site_create المسجَّلة له، ويرفض عند أي شك.
قرار صاحب المتجر: كل موقع يمتلك نوعاً موثَّقاً قبل النشر؛ لا تخمين، ولا رجوع إلى ask، ولا مسار «غير مسجَّل».
يقرأ بـGET فقط جدولي saas_sites وsaas_tickets بمفتاح service_role الموجود في الـworkflow (لا سرّ جديد ولا كتابة ولا طباعة للمفتاح).
البيئة: SITE_ID (UUID بحروف صغيرة) وSUPABASE_SERVICE_KEY و[SUPABASE_URL] و[KIND_OVERRIDE: تأكيد اختياري يجب أن يطابق المسجَّل].
المخرج: kind=<..> في $GITHUB_OUTPUT عند النجاح فقط. خروج ≠ 0 = لا بناء ولا نشر."""
import json, os, re, sys, urllib.error, urllib.request
KINDS = ("ask", "physical", "digital", "web")
BLOCKED_SITE_STATUS = ("suspended", "deleting", "deleted")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
class Refuse(Exception): pass

def resolve(site_id, override, site_rows, ticket_rows):
    """نقية (بلا شبكة): ترجع (kind, ملاحظات) أو ترمي Refuse."""
    override = (override or "").strip()
    if override and override not in KINDS: raise Refuse("kind_override_invalid: %r" % override)
    if not isinstance(site_id, str) or not UUID.match(site_id): raise Refuse("site_id_not_uuid: النوع المسجَّل يُقرأ بمعرّف UUID بحروف صغيرة فقط")
    if not isinstance(site_rows, list) or len(site_rows) != 1 or site_rows[0].get("id") != site_id: raise Refuse("site_not_found")
    site = site_rows[0]
    if site.get("status") in BLOCKED_SITE_STATUS: raise Refuse("site_status_" + str(site.get("status")))
    ticket_rows = ticket_rows if isinstance(ticket_rows, list) else []
    for t in ticket_rows:   # دفاعي: لا نثق بأن الاستعلام رجع تذاكر الموقع وحده
        if not isinstance(t, dict) or t.get("site_id") != site_id or t.get("kind") != "site_create": raise Refuse("ticket_site_mismatch")
        if site.get("customer_id") and t.get("customer_id") and t["customer_id"] != site["customer_id"]: raise Refuse("ticket_customer_mismatch")
    live = sorted([t for t in ticket_rows if t.get("status") != "rejected"], key=lambda t: t.get("created_at") or "", reverse=True)
    if not live: raise Refuse("no_site_create_ticket")
    def kind_of(t):
        p = t.get("payload"); n = p.get("new") if isinstance(p, dict) else None
        k = n.get("kind") if isinstance(n, dict) else None
        return k if isinstance(k, str) and k in KINDS else None
    rec = kind_of(live[0])
    if rec is None: raise Refuse("recorded_kind_missing_or_invalid")
    others = {kind_of(t) for t in live[1:]} - {None, rec}
    if others: raise Refuse("ambiguous_tickets: %s مقابل %s" % (sorted(others), rec))
    if override and override != rec: raise Refuse("kind_conflict: المسجَّل %s والمُدخَل %s" % (rec, override))
    return rec, (["تأكيد يدوي مطابق للمسجَّل"] if override else [])

def get(url, key, path):
    req = urllib.request.Request(url + "/rest/v1/" + path, method="GET", headers={"apikey": key, "Authorization": "Bearer " + key, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return json.load(r)
    except urllib.error.HTTPError as e: raise Refuse("rest_http_%s" % e.code)   # لا نطبع الجسم
    except Exception as e: raise Refuse("rest_failed: " + type(e).__name__)

def resolve_for_site(url, key, sid, override=""):
    """يقرأ (GET فقط) الموقع وتذاكر site_create ويُرجع (kind, notes) أو يرمي Refuse. تستعملها هذه الأداة وpublish-site.py معاً."""
    if not key: raise Refuse("service_key_missing")
    if not isinstance(sid, str) or not UUID.match(sid): raise Refuse("site_id_not_uuid: النوع المسجَّل يُقرأ بمعرّف UUID بحروف صغيرة فقط")
    site = get(url, key, "saas_sites?id=eq.%s&select=id,customer_id,status" % sid)
    tk = get(url, key, "saas_tickets?site_id=eq.%s&kind=eq.site_create&select=id,kind,status,site_id,customer_id,payload,created_at&order=created_at.desc&limit=20" % sid)
    return resolve(sid, override, site, tk)

def main():
    sid, key = os.environ.get("SITE_ID", ""), os.environ.get("SUPABASE_SERVICE_KEY", "")
    url = os.environ.get("SUPABASE_URL", "https://qvdaiundlkfbmjlummni.supabase.co").rstrip("/")
    try: kind, notes = resolve_for_site(url, key, sid, os.environ.get("KIND_OVERRIDE"))
    except Refuse as e:
        print("::error::رُفض النشر: %s" % e); sys.exit(1)
    print("نوع الموقع المعتمد: %s%s" % (kind, " (" + "؛ ".join(notes) + ")" if notes else ""))
    with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as f: f.write("kind=%s\n" % kind)

if __name__ == "__main__": main()
