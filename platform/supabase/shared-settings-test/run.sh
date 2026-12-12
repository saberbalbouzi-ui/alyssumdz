#!/usr/bin/env bash
# اختبار shared-settings.sql على PostgreSQL 16 محلي مؤقت (socket فقط). لا اتصال بأي خدمة حيّة ولا بيانات اعتماد. يعيد استعمال أساس tenancy-test.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SQLDIR=$(cd "$HERE/.." && pwd); TT="$SQLDIR/tenancy-test"
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}; D=${PGDIR:-/tmp/shset-pg}; PORT=${PGPORT:-55547}
OUT="$HERE/out"; rm -rf "$OUT"; mkdir -p "$OUT"; rm -rf "$D"; mkdir -p "$D"; chown postgres:postgres "$D"; chmod 700 "$D"
runuser -u postgres -- "$PGBIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null || exit 9
runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses='' -c fsync=off" -l "$D/log" -w start >/dev/null || exit 9
trap 'runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
PS="$PGBIN/psql -h $D -p $PORT -X -q -U postgres -d t -At -v ON_ERROR_STOP=1"; PA="$PGBIN/psql -h $D -p $PORT -X -q -U authenticator -d t -At -v ON_ERROR_STOP=1"
$PGBIN/psql -h $D -p $PORT -X -q -U postgres -c "create database t" || exit 9
SUM="$OUT/summary.txt"; : > "$SUM"; res() { echo "RESULT|$1|$2|$3" | tee -a "$SUM"; }
fp() { $PS -f "$TT/fingerprint.sql"; }
alyssum() { $PS -c "select md5(coalesce((select string_agg(to_jsonb(c)::text,'|' order by id) from saas_customers c where id='11111111-1111-1111-1111-111111111111'),'')||coalesce((select string_agg(to_jsonb(s)::text,'|' order by id) from saas_sites s where id='22222222-2222-2222-2222-222222222222'),'')||coalesce((select string_agg(to_jsonb(t)::text,'|' order by id) from saas_tickets t where customer_id='11111111-1111-1111-1111-111111111111'),''))"; }
for f in "$TT/base-live.sql" "$TT/fidelity.sql" "$SQLDIR/portal-core.sql" "$TT/setup.sql" "$SQLDIR/tenancy-core.sql"; do
  $PS -f "$f" > "$OUT/pre.log" 2>&1 || { echo "PRE FAIL: $f"; tail -5 "$OUT/pre.log"; exit 9; }; done
fp > "$OUT/fp-pre.txt"; ALY0=$(alyssum)
res "B0 الأساس جاهز (portal-core + tenancy-core)" PASS "$ALY0"
for i in 1 2 3; do
  { echo "begin; set local lock_timeout='5s';"; cat "$SQLDIR/shared-settings.sql"; echo "commit;"; } > "$OUT/apply.sql"
  $PS -f "$OUT/apply.sql" > "$OUT/apply-$i.log" 2>&1; rc=$?; res "P$i تطبيق shared-settings.sql (المرة $i)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -4 "$OUT/apply-$i.log"
  fp > "$OUT/fp-apply-$i.txt"; done
res "P4 بصمة المخطط بعد المرة 3 = بعد المرة 1 (لا انجراف)" "$(diff -q "$OUT/fp-apply-1.txt" "$OUT/fp-apply-3.txt" >/dev/null && echo PASS || echo FAIL)" ""
res "P5 صفوف أليسوم لم تتغير بعد 3 تطبيقات" "$([ "$ALY0" = "$(alyssum)" ] && echo PASS || echo FAIL)" ""
res "P6 الملف لا يستدعي saas_submit ولا يكتب في orders/products (خارج التعليقات)" "$([ "$(grep -v '^ *--' "$SQLDIR/shared-settings.sql" | grep -ciE 'saas_submit|public\.orders|public\.products')" = 0 ] && echo PASS || echo FAIL)" ""
ALY1=$(alyssum)
$PA -f "$HERE/t7-shared.sql" > "$OUT/t7.log" 2>&1; rc=$?; res "G t7-shared (تنفيذ المجموعة)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -6 "$OUT/t7.log"
$PS -c "select 'ASSERT|'||grp||'|'||name||'|'||case when pass then 'PASS' else 'FAIL' end||'|'||coalesce(info,'') from tt.results order by id" > "$OUT/asserts.txt"; cat "$OUT/asserts.txt" >> "$SUM"
res "G9 أليسوم بعد كل الاختبارات: صفوفه حرفياً كما كانت" "$([ "$(alyssum)" = "$ALY1" ] && echo PASS || echo FAIL)" ""
# التراجع
$PS -f "$SQLDIR/shared-settings-rollback.sql" > "$OUT/rb.log" 2>&1; rc=$?; fp > "$OUT/fp-rb.txt"
res "R1 التراجع ينفَّذ بلا خطأ" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
res "R2 المخطط بعد التراجع = قبل التطبيق حرفياً" "$(diff -q "$OUT/fp-pre.txt" "$OUT/fp-rb.txt" >/dev/null && echo PASS || echo FAIL)" "$(diff "$OUT/fp-pre.txt" "$OUT/fp-rb.txt" | head -3 | tr '\n' ' ')"
res "R3 أليسوم بعد التراجع كما كان" "$([ "$(alyssum)" = "$ALY1" ] && echo PASS || echo FAIL)" ""
{ echo "begin;"; cat "$SQLDIR/shared-settings.sql"; echo "commit;"; } > "$OUT/apply.sql"; $PS -f "$OUT/apply.sql" > "$OUT/apply-4.log" 2>&1; rc=$?; fp > "$OUT/fp-apply-4.txt"
res "R4 إعادة التطبيق بعد التراجع تنجح وتطابق بصمة التطبيق الأول" "$([ $rc = 0 ] && diff -q "$OUT/fp-apply-1.txt" "$OUT/fp-apply-4.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$rc"
echo "=== SUMMARY ==="; P=$(grep -c '|PASS' "$SUM"); F=$(grep -c '|FAIL' "$SUM"); echo "PASS=$P FAIL=$F"; grep '|FAIL' "$SUM" | head -40
[ "$F" = 0 ] && [ "$P" -gt 0 ]
