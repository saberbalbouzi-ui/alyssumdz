#!/usr/bin/env bash
# حارس انجراف التعريفات قبل ترقية hardening-v02 (للتشغيل بإذن المالك على Beta ثم الحي؛ قراءة فقط — لا يكتب في القاعدة).
# الاستعمال:
#   guard-fn-md5.sh print            [psql args...]   يطبع «md5  schema.fn(args)» لكل دالة في guard-fn-list.txt (MISSING إن لم توجد)
#   guard-fn-md5.sh check BASELINE   [psql args...]   يقارن بملف مرجعي (ناتج print على القاعدة المرجعية)؛ يخرج 1 عند أي فرق
# مثال:  ./guard-fn-md5.sh print -h /tmp/pg -p 55497 -U postgres -d base > baseline.txt
#        ./guard-fn-md5.sh check baseline.txt "$DATABASE_URL"
# الاتصال: أي وسائط بعد الأمر تُمرَّر إلى psql كما هي (سلسلة اتصال أو علَم). لا يُطبع أي سر.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
LIST="$HERE/guard-fn-list.txt"
PSQL=${PSQL_BIN:-psql}
mode=${1:-}; shift || true
base=""; [ "$mode" = check ] && { base=${1:-}; shift || true; }
[ -n "$mode" ] || { sed -n 2,9p "$0"; exit 2; }
print_md5() {
  local f out
  grep -vE '^\s*(#|$)' "$LIST" | while read -r f; do
    # أسماء الدوال من القائمة ثابتة (لا إدخال خارجي) — تُمرَّر كوسيط regprocedure
    out=$($PSQL "$@" -X -A -t -v ON_ERROR_STOP=1 -c "select coalesce((select md5(pg_get_functiondef(to_regprocedure('$f'))) where to_regprocedure('$f') is not null),'MISSING')" 2>&1) || { echo "ERROR  $f  ($out)" >&2; echo "ERROR  $f"; continue; }
    printf '%s  %s\n' "$out" "$f"
  done
}
case "$mode" in
  print) print_md5 "$@" ;;
  check)
    [ -f "$base" ] || { echo "ملف مرجعي غير موجود: $base" >&2; exit 2; }
    cur=$(print_md5 "$@"); rc=0
    while read -r h f; do
      b=$(awk -v f="$f" '$2==f{print $1}' "$base")
      if [ -z "$b" ]; then echo "UNKNOWN  $f (غير موجودة في المرجع)"; rc=1
      elif [ "$h" != "$b" ]; then echo "DRIFT    $f  حيّ=$h  مرجع=$b"; rc=1
      else echo "OK       $f"; fi
    done <<< "$cur"
    [ $rc = 0 ] && echo "الحارس: لا انجراف — آمن للتطبيق." || echo "الحارس: انجراف — لا تطبّق hardening-v02 قبل مراجعة الفروق." >&2
    exit $rc ;;
  *) echo "أمر غير معروف: $mode" >&2; exit 2 ;;
esac
