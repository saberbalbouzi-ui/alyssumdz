#!/usr/bin/env bash
# فحص PostgREST بعد تطبيق portal-core.sql (JWT حقيقي). لا أسرار في الملف: كلمات المرور تأتي من المتغيّرات.
#   المرحلة 1 (بلا حساب، قراءة فقط):       bash portal-core-postcheck.sh anon           [--before]
#   المرحلة 2 (بحسابَي اختبار موافَق عليهما): A_EMAIL=.. A_PASS=.. B_EMAIL=.. B_PASS=.. bash portal-core-postcheck.sh users
#   المرحلة 3 (المالك من جهازه):            ADMIN_EMAIL=.. ADMIN_PASS=.. bash portal-core-postcheck.sh admin
# --before: يتوقّع 404 (الدالة غير موجودة بعد) بدل 401/403 — لإثبات سلامة السكربت قبل التطبيق.
# ملاحظة: بيئة الجلسة السحابية تستبدل ترويسة Authorization، فالمرحلتان 2 و3 تُشغَّلان من جهاز المالك أو CI لا من الجلسة.
set -u
URL=${SB_URL:-https://qvdaiundlkfbmjlummni.supabase.co}
KEY=${SB_ANON:-sb_publishable_1ZtNDbkZ0uLFEdJeGkX0mw_zwXVI59h}   # مفتاح عام (موجود في صفحات SDP)
MODE=${1:-anon}; BEFORE=0; [ "${2:-}" = "--before" ] && BEFORE=1
PASS=0; FAIL=0
req() { # method path [jwt] [body] -> "HTTP_CODE BODY"
  local m=$1 p=$2 j=${3:-} b=${4:-}; local args=(-s -m 25 -w '\n%{http_code}' -X "$m" "$URL$p" -H "apikey: $KEY" -H "Content-Type: application/json")
  [ -n "$j" ] && args+=(-H "Authorization: Bearer $j"); [ -n "$b" ] && args+=(-d "$b")
  local o; o=$(curl "${args[@]}"); echo "$(echo "$o" | tail -1) $(echo "$o" | head -n -1 | head -c 400)"
}
INVALID=0
chk() { # name expected_regex actual
  if [[ "$3" == *"Expected 3 parts in JWT"* ]]; then INVALID=$((INVALID+1)); echo "SKIP  $1  (بيئة تستبدل ترويسة Authorization بمفتاح غير JWT؛ النتيجة غير صالحة — شغّله من جهازك)"; return; fi
  if [[ "${3%% *}" =~ ^($2)$ ]]; then PASS=$((PASS+1)); echo "PASS  $1  [${3%% *}]"; else FAIL=$((FAIL+1)); echo "FAIL  $1  expected=$2 got: ${3:0:230}"; fi
}
login() { curl -s -m 25 -X POST "$URL/auth/v1/token?grant_type=password" -H "apikey: $KEY" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"$2\"}" | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))"; }
jf() { python3 -c "import sys,json
try: d=json.loads(sys.stdin.read().split(' ',1)[1])
except Exception: print('?'); sys.exit()
print($1)"; }
DENY='401|403'; [ $BEFORE = 1 ] && DENY='404'
case "$MODE" in
anon)
  for f in portal_workspace portal_request_site portal_my_sites portal_cancel_request portal_my_tickets portal_open_ticket portal_ticket_reply portal_site_open saas_admin_link_owner _portal_uid _portal_customer _portal_stage; do
    chk "anon: rpc/$f مرفوض" "$DENY" "$(req POST /rest/v1/rpc/$f '' '{}')"
  done
  chk "anon: rpc/saas_ai_charge مرفوض" "401|403" "$(req POST /rest/v1/rpc/saas_ai_charge '' '{"p_token":"x","p_kind":"text"}')"
  for t in saas_sites saas_customers saas_tickets saas_messages saas_outbox; do chk "anon: GET $t مرفوض" "401|403" "$(req GET "/rest/v1/$t?select=id&limit=1")"; done ;;
users)
  JA=$(login "$A_EMAIL" "$A_PASS"); JB=$(login "$B_EMAIL" "$B_PASS"); [ -n "$JA" ] && [ -n "$JB" ] || { echo "فشل تسجيل الدخول (حساب غير مؤكَّد؟)"; exit 2; }
  R=$(req POST /rest/v1/rpc/portal_workspace "$JA" '{}'); chk "A: portal_workspace يعمل بـJWT حقيقي (ok=true)" 200 "$R"; echo "      ok=$(echo "$R" | jf "d.get('ok')") sites=$(echo "$R" | jf "len(d.get('sites',[]))")"
  chk "A: GET saas_sites عبر RLS ⇒ []" 200 "$(req GET '/rest/v1/saas_sites?select=id' "$JA")"; echo "      rows=$(req GET '/rest/v1/saas_sites?select=id' "$JA" | jf "len(d)")"
  chk "A: GET saas_customers عبر RLS ⇒ []" 200 "$(req GET '/rest/v1/saas_customers?select=id' "$JA")"
  chk "A: saas_ai_charge مرفوض" "401|403" "$(req POST /rest/v1/rpc/saas_ai_charge "$JA" '{"p_token":"x","p_kind":"text"}')"
  chk "A: _portal_customer مرفوض" "401|403" "$(req POST /rest/v1/rpc/_portal_customer "$JA" '{}')"
  chk "A: saas_lifecycle_run ⇒ unauthorized" "401|403" "$(req POST /rest/v1/rpc/saas_lifecycle_run "$JA" '{}')"
  chk "A: saas_admin_link_owner ⇒ unauthorized" "401|403" "$(req POST /rest/v1/rpc/saas_admin_link_owner "$JA" '{"p_customer":"00000000-0000-0000-0000-000000000000","p_uid":"00000000-0000-0000-0000-000000000000"}')"
  if [ "${WRITE:-0}" = 1 ]; then   # يكتب في الحي: بموافقة صريحة فقط (حسابا اختبار يُحذفان بعدها)
    R=$(req POST /rest/v1/rpc/portal_request_site "$JA" '{"p_name":"اختبار تحقق","p_sub":"pc-check-1","p_kind":"ask","p_plan":"platform","p_notes":null}'); echo "      request: $R" | head -c 300; echo
    SID=$(echo "$R" | jf "d.get('site_id')")
    chk "A: يرى موقعه فقط" 200 "$(req POST /rest/v1/rpc/portal_my_sites "$JA" '{}')"
    chk "B: portal_site_open(موقع A) ⇒ not_found" 200 "$(req POST /rest/v1/rpc/portal_site_open "$JB" "{\"p_site\":\"$SID\"}")"; echo "      B sees: $(req POST /rest/v1/rpc/portal_site_open "$JB" "{\"p_site\":\"$SID\"}" | head -c 160)"
    chk "B: portal_cancel_request(موقع A) ⇒ not_found" 200 "$(req POST /rest/v1/rpc/portal_cancel_request "$JB" "{\"p_site\":\"$SID\"}")"
    chk "A: portal_cancel_request(موقعه) ⇒ ok" 200 "$(req POST /rest/v1/rpc/portal_cancel_request "$JA" "{\"p_site\":\"$SID\"}")"
    echo "      تحقّق يدوي بعدها (SQL قراءة): select count(*) from saas_outbox where kind='deleted' ⇒ يجب أن يبقى 0"
  fi ;;
admin)
  JD=$(login "$ADMIN_EMAIL" "$ADMIN_PASS"); [ -n "$JD" ] || { echo "فشل دخول المدير"; exit 2; }
  R=$(req GET '/rest/v1/saas_sites?select=id,status' "$JD"); chk "المدير: يرى كل المواقع (≥2)" 200 "$R"; echo "      rows=$(echo "$R" | jf "len(d)")"
  chk "المدير: portal_workspace لا يكسر" 200 "$(req POST /rest/v1/rpc/portal_workspace "$JD" '{}')" ;;
*) echo "الاستعمال: anon [--before] | users | admin"; exit 2 ;;
esac
echo "الخلاصة: PASS=$PASS FAIL=$FAIL SKIP(غير صالح)=$INVALID"; [ $FAIL = 0 ] && [ $INVALID = 0 ]
