#!/usr/bin/env bash
# تطبيق قالب بريد «Confirm signup» على إعدادات Auth للمشروع — يطبّقه المالك، لم يُنفَّذ من أي جلسة آلية.
#   الاستعمال:   SUPABASE_ACCESS_TOKEN=… bash platform/supabase/auth-templates/apply-confirmation-template.sh           ← يجلب الإعدادات الحالية ويحفظ نسخة احتياطية ويعرض ما سيتغيّر فقط (dry-run)
#                SUPABASE_ACCESS_TOKEN=… bash platform/supabase/auth-templates/apply-confirmation-template.sh --apply   ← يطبّق
#   التراجع:     bash …/apply-confirmation-template.sh --restore <ملف النسخة الاحتياطية>
# يغيّر حقلين فقط: mailer_templates_confirmation_content و mailer_subjects_confirmation. لا يمسّ uri_allow_list ولا site_url ولا القوالب الأخرى (recovery/magic_link…).
set -euo pipefail
REF="${SDP_PROJECT_REF:-qvdaiundlkfbmjlummni}"
: "${SUPABASE_ACCESS_TOKEN:?ضع SUPABASE_ACCESS_TOKEN في البيئة (لا تكتبه في الملف ولا في المستودع)}"
API="https://api.supabase.com/v1/projects/$REF/config/auth"
DIR="$(cd "$(dirname "$0")" && pwd)"
SUBJECT='{{ .Token }} — Confirmation / تأكيد / Confirmation'
H=(-H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json")

if [ "${1:-}" = "--restore" ]; then
  f="${2:?مسار النسخة الاحتياطية}"
  python3 - "$f" > /tmp/sdp-auth-restore.json <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
print(json.dumps({k: c.get(k) for k in ("mailer_templates_confirmation_content", "mailer_subjects_confirmation")}))
PY
  curl -fsS -X PATCH "${H[@]}" --data @/tmp/sdp-auth-restore.json "$API" > /dev/null && echo "تمت الاستعادة من $f"
  exit 0
fi

BK="$DIR/auth-config-backup-$(date +%Y%m%d-%H%M%S).json"
curl -fsS "${H[@]}" "$API" > "$BK"
echo "نسخة احتياطية من الإعدادات الحالية: $BK  (تحتوي إعدادات حسّاسة: لا تُدخلها في git)"
python3 - "$BK" "$DIR/confirmation.html" "$SUBJECT" <<'PY'
import json, sys
c = json.load(open(sys.argv[1])); new = open(sys.argv[2], encoding="utf-8").read()
print("OTP length الحالي:", c.get("mailer_otp_length"), "· OTP exp:", c.get("mailer_otp_exp"), "· تأكيد البريد مفعَّل:", not c.get("mailer_autoconfirm"))
print("الموضوع الحالي :", c.get("mailer_subjects_confirmation"))
print("الموضوع الجديد:", sys.argv[3])
print("القالب الحالي يحوي {{ .Token }}:", "{{ .Token }}" in (c.get("mailer_templates_confirmation_content") or ""), "· الجديد يحويه:", "{{ .Token }}" in new, "· الجديد يُبقي الرابط:", "{{ .ConfirmationURL }}" in new)
print("allow-list الحالية (لن تُعدَّل هنا):", c.get("uri_allow_list"))
PY
if [ "${1:-}" != "--apply" ]; then echo "dry-run: لم يُغيَّر شيء. أضف --apply للتطبيق."; exit 0; fi
python3 - "$DIR/confirmation.html" "$SUBJECT" > /tmp/sdp-auth-patch.json <<'PY'
import json, sys
print(json.dumps({"mailer_templates_confirmation_content": open(sys.argv[1], encoding="utf-8").read(), "mailer_subjects_confirmation": sys.argv[2]}))
PY
curl -fsS -X PATCH "${H[@]}" --data @/tmp/sdp-auth-patch.json "$API" > /dev/null && echo "طُبِّق القالب. اختبر الآن: تسجيل تاجر جديد + مريض رقية جديد برابط البريد."
