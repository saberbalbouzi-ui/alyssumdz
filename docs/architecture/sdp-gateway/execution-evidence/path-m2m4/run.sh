#!/usr/bin/env bash
# run.sh — اختبارات M2–M4 (portal.sql) على عنقود PostgreSQL 16 محلي مؤقت (socket فقط، لا شبكة، لا اتصال بأي خدمة حيّة).
# يحمّل ملفات المستودع كما هي (بيانات اصطناعية فقط) ثم hardening-v02.sql ثم portal.sql (مرتين: idempotent) ويشغّل t-portal.sql بدور authenticator كما PostgREST.
# التشغيل: bash docs/architecture/sdp-gateway/execution-evidence/path-m2m4/run.sh   — رمز الخروج 0 فقط إن نجح كل شرط.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
export PGPORT=${PGPORT:-55511} PGDIR=${PGDIR:-/tmp/sdp-m2m4-pg}
source "$HERE/../path-b/lib.sh"
OUT="$HERE/out"; rm -rf "$OUT"; mkdir -p "$OUT"
trap 'pg_stop' EXIT
pg_start || { echo "تعذّر تشغيل PostgreSQL المحلي"; exit 9; }
load_base portal > "$OUT/load.log" 2>&1 || { echo "LOAD FAIL"; tail -5 "$OUT/load.log"; exit 9; }
$PSQL -U postgres -d portal -v ON_ERROR_STOP=1 -f "$REPO/platform/supabase/hardening-v02.sql" > "$OUT/apply-v02.log" 2>&1 || { echo "v02 FAIL"; tail "$OUT/apply-v02.log"; exit 9; }
$PSQL -U postgres -d portal -v ON_ERROR_STOP=1 -f "$HERE/m-setup.sql" > /dev/null || exit 9
for i in 1 2; do
  $PSQL -U postgres -d portal -v ON_ERROR_STOP=1 -f "$REPO/platform/supabase/portal.sql" > "$OUT/apply-portal-$i.log" 2>&1; rc=$?
  echo "RESULT|APPLY-portal-run$i|$([ $rc = 0 ] && echo PASS || echo FAIL)|rc=$rc" | tee -a "$OUT/summary.txt"
  [ $rc = 0 ] || tail -5 "$OUT/apply-portal-$i.log"
done
$PGBIN/psql -h $PGDIR -p $PGPORT -X -U authenticator -d portal -v LIB="$EV/26-lib.sql" -v ON_ERROR_STOP=0 -f "$HERE/t-portal.sql" > "$OUT/t-portal.txt" 2>&1
grep '^RESULT|' "$OUT/t-portal.txt" | tee -a "$OUT/summary.txt" | grep -v '|PASS|'
grep -v '^RESULT|' "$OUT/t-portal.txt" | grep -iE 'error|fatal' | head -5
np=$(grep -c '^RESULT|.*|PASS|' "$OUT/summary.txt"); nf=$(grep -c '^RESULT|.*|FAIL' "$OUT/summary.txt")
echo "الخلاصة: PASS=$np FAIL=$nf"
[ "$nf" = 0 ] && [ "$np" -gt 0 ]
