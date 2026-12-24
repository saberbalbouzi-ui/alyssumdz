#!/usr/bin/env python3
"""يحدّد نوع الموقع (ask|physical|digital|web) من تذكرة site_create المسجَّلة للموقع، ويرفض عند أي شك. لا رجوع صامت إلى ask.
البيئة: SITE_ID, SUPABASE_SERVICE_KEY, [SUPABASE_URL], [KIND_OVERRIDE], [UNRECORDED_OK=yes]. المخرج: kind=<..> في $GITHUB_OUTPUT. خروج ≠ 0 = لا نشر."""
import json, os, re, sys, urllib.error, urllib.request
KINDS = ("ask", "physical", "digital", "web")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
class Refuse(Exception): pass

def resolve(site_id, override, site_rows, ticket_rows, unrecorded_ok=False):
    """نقية (بلا شبكة): ترجع (kind, ملاحظات) أو ترمي Refuse."""
    override = (override or "").strip()
    if override and override not in KINDS: raise Refuse("kind_override_invalid: %r" % override)
    if site_rows is None:   # معرّف ليس UUID: لا صف ولا تذكرة ممكنة
        if unrecorded_ok and override: return override, ["غير مسجَّل في القاعدة: نوع صريح بتصريح UNRECORDED_OK"]
        raise Refuse("site_id_not_uuid: لا يمكن قراءة النوع المسجَّل")
    if len(site_rows) != 1 or site_rows[0].get("id") != site_id: raise Refuse("site_not_found")
    site = site_rows[0]
    if site.get("status") in ("deleting", "deleted"): raise Refuse("site_status_" + str(site.get("status")))
    for t in ticket_rows:   # دفاعي: لا نثق بأن الاستعلام رجع تذاكر الموقع وحده
        if t.get("site_id") != site_id or t.get("kind", "site_create") != "site_create": raise Refuse("ticket_site_mismatch")
        if site.get("customer_id") and t.get("customer_id") and t["customer_id"] != site["customer_id"]: raise Refuse("ticket_customer_mismatch")
    live = sorted([t for t in ticket_rows if t.get("status") != "rejected"], key=lambda t: t.get("created_at") or "", reverse=True)
    if not live:
        if unrecorded_ok and override: return override, ["لا تذكرة site_create: نوع صريح بتصريح UNRECORDED_OK"]
        raise Refuse("no_site_create_ticket")
    def kind_of(t):
        p = t.get("payload"); n = p.get("new") if isinstance(p, dict) else None
        k = n.get("kind") if isinstance(n, dict) else None
        return k if isinstance(k, str) and k in KINDS else None
    rec = kind_of(live[0])
    if rec is None:
        if unrecorded_ok and override: return override, ["أحدث تذكرة بلا نوع صالح: نوع صريح بتصريح UNRECORDED_OK"]
        raise Refuse("recorded_kind_missing_or_invalid")
    others = {kind_of(t) for t in live[1:]} - {None, rec}
    if others: raise Refuse("ambiguous_tickets: %s مقابل %s" % (sorted(others), rec))
    if override and override != rec: raise Refuse("kind_conflict: المسجَّل %s والمُدخَل %s" % (rec, override))
    return rec, (["تجاوز يدوي مطابق للمسجَّل"] if override else [])

def get(url, key, path):
    req = urllib.request.Request(url + "/rest/v1/" + path, headers={"apikey": key, "Authorization": "Bearer " + key, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return json.load(r)
    except urllib.error.HTTPError as e: raise Refuse("rest_http_%s" % e.code)   # لا نطبع الجسم
    except Exception as e: raise Refuse("rest_failed: " + type(e).__name__)

def main():
    sid, key = os.environ.get("SITE_ID", ""), os.environ.get("SUPABASE_SERVICE_KEY", "")
    url = os.environ.get("SUPABASE_URL", "https://qvdaiundlkfbmjlummni.supabase.co").rstrip("/")
    try:
        if not key: raise Refuse("service_key_missing")
        if UUID.match(sid.lower()) and sid == sid.lower():
            site = get(url, key, "saas_sites?id=eq.%s&select=id,customer_id,status" % sid)
            tk = get(url, key, "saas_tickets?site_id=eq.%s&kind=eq.site_create&select=id,kind,status,site_id,customer_id,payload,created_at&order=created_at.desc&limit=20" % sid)
        else: site = tk = None
        kind, notes = resolve(sid, os.environ.get("KIND_OVERRIDE"), site, tk or [], os.environ.get("UNRECORDED_OK", "").lower() == "yes")
    except Refuse as e:
        print("::error::رُفض النشر: %s" % e); sys.exit(1)
    print("نوع الموقع المعتمد: %s%s" % (kind, " (" + "؛ ".join(notes) + ")" if notes else ""))
    with open(os.environ.get("GITHUB_OUTPUT", os.devnull), "a") as f: f.write("kind=%s\n" % kind)

if __name__ == "__main__": main()
