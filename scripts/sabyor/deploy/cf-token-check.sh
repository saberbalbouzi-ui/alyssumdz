#!/usr/bin/env bash
# فحص نطاق صلاحيات رمز Cloudflare — قراءة فقط (GET). يطبع رمز الحالة فقط، ولا يطبع الرمز ولا أي محتوى استجابة.
# الاستعمال:  bash scripts/sabyor/deploy/cf-token-check.sh <sabyor-pages|sabyor-dns|alyssum-dns>
#   يطلب الرمز بإدخال مخفي (لا يُكتب في سجل الصدفة ولا في أي ملف). للعرض بلا شبكة:  ... --list
# الحكم:  ✓ = السلوك المتوقع، ✗ = مخالف (الرمز أوسع أو أضيق من المطلوب).
set -u
ACCT=1dffae72b40ca6558da19b84eff8c864
Z_SABYOR=435d09c6474ccdad557d304fe6aa3571
Z_ALYSSUM=25596d1a50b0cca1e778bf9b2847cc8f
API=https://api.cloudflare.com/client/v4

role="${1:-}"; mode="${2:-run}"
# كل بند: وصف|مسار GET|المتوقع (allow = 200، deny = 401/403)
case "$role" in
  sabyor-pages) T=(
    "قراءة مشروع Pages sabyor-site|/accounts/$ACCT/pages/projects/sabyor-site|allow"
    "قراءة DNS منطقة sabyor.com|/zones/$Z_SABYOR/dns_records?per_page=1|deny"
    "قراءة DNS منطقة alyssumdz.com|/zones/$Z_ALYSSUM/dns_records?per_page=1|deny"
    "قراءة Workers الحساب|/accounts/$ACCT/workers/scripts|deny"
    "قراءة قواعد D1|/accounts/$ACCT/d1/database|deny") ;;
  sabyor-dns) T=(
    "قراءة DNS منطقة sabyor.com|/zones/$Z_SABYOR/dns_records?per_page=1|allow"
    "قراءة DNS منطقة alyssumdz.com|/zones/$Z_ALYSSUM/dns_records?per_page=1|deny"
    "قراءة مشاريع Pages|/accounts/$ACCT/pages/projects|deny"
    "قراءة Workers الحساب|/accounts/$ACCT/workers/scripts|deny") ;;
  alyssum-dns) T=(
    "قراءة DNS منطقة alyssumdz.com|/zones/$Z_ALYSSUM/dns_records?per_page=1|allow"
    "قراءة DNS منطقة sabyor.com|/zones/$Z_SABYOR/dns_records?per_page=1|deny"
    "قراءة مشاريع Pages|/accounts/$ACCT/pages/projects|deny"
    "قراءة Workers الحساب|/accounts/$ACCT/workers/scripts|deny") ;;
  *) echo "الاستعمال: $0 <sabyor-pages|sabyor-dns|alyssum-dns> [--list]"; exit 2 ;;
esac

if [ "$mode" = "--list" ]; then
  echo "[$role] بنود الفحص (GET فقط):"
  for r in "${T[@]}"; do IFS='|' read -r d p e <<<"$r"; printf '  %-8s %s\n' "$e" "$d"; done; exit 0
fi

# إدخال مخفي؛ المتغير محلي لهذه العملية فقط
read -rs -p "الصق رمز [$role] (لن يظهر): " TOKEN; echo
[ -n "$TOKEN" ] || { echo "لا رمز"; exit 2; }
# الرمز يمرّ إلى curl عبر ملف إعداد مؤقت بصلاحية 600 كي لا يظهر في قائمة العمليات
CFG="$(mktemp)"; chmod 600 "$CFG"; trap 'rm -f "$CFG"' EXIT
printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" > "$CFG"; unset TOKEN

code(){ curl -s -m 25 -K "$CFG" -o /dev/null -w '%{http_code}' "$API$1"; }
fail=0
# صلاحية الرمز نفسه (رمز مستخدم أو رمز حساب)
v=$(code /user/tokens/verify); [ "$v" = 200 ] || v=$(code /accounts/$ACCT/tokens/verify)
if [ "$v" = 200 ]; then echo "✓ الرمز فعّال (verify=200)"; else echo "✗ الرمز غير فعّال أو منسوخ خطأً (verify=$v)"; fail=1; fi
for r in "${T[@]}"; do
  IFS='|' read -r d p e <<<"$r"; c=$(code "$p")
  if [ "$e" = allow ]; then [ "$c" = 200 ] && s="✓" || { s="✗"; fail=1; }
  else case "$c" in 401|403) s="✓";; *) s="✗"; fail=1;; esac; fi
  printf '%s %-34s متوقَّع=%-5s فعلي=%s\n' "$s" "$d" "$e" "$c"
done
[ $fail = 0 ] && echo "النتيجة: نطاق الرمز مطابق." || echo "النتيجة: ✗ يوجد اختلاف — راجع صلاحيات الرمز/موارده قبل اعتماده."
exit $fail
