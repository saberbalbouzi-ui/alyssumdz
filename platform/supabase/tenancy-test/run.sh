#!/usr/bin/env bash
# يشغّل اختبارات tenancy-core.sql على PostgreSQL 16 محلي مؤقت (socket فقط، listen_addresses فارغ). لا اتصال بأي خدمة حيّة ولا أي بيانات اعتماد.
# رمز الخروج 0 فقط إن نجح كل شيء. المخرجات في ./out
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SQLDIR=$(cd "$HERE/.." && pwd)
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}; D=${PGDIR:-/tmp/tenancy-pg}; PORT=${PGPORT:-55546}
OUT="$HERE/out"; rm -rf "$OUT"; mkdir -p "$OUT"
rm -rf "$D"; mkdir -p "$D"; chown postgres:postgres "$D"; chmod 700 "$D"
runuser -u postgres -- "$PGBIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null || exit 9
runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses='' -c fsync=off" -l "$D/log" -w start >/dev/null || exit 9
trap 'runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
PS="$PGBIN/psql -h $D -p $PORT -X -q -U postgres -d t -At -v ON_ERROR_STOP=1"          # مالك (إعداد وقياس فقط)
PA="$PGBIN/psql -h $D -p $PORT -X -q -U authenticator -d t -At -v ON_ERROR_STOP=1"      # session_user=authenticator كما في PostgREST
$PGBIN/psql -h $D -p $PORT -X -q -U postgres -c "create database t" || exit 9
SUM="$OUT/summary.txt"; : > "$SUM"
res() { echo "RESULT|$1|$2|$3" | tee -a "$SUM"; }
fp() { $PS -f "$HERE/fingerprint.sql"; }
alyssum() { $PS -c "select md5(coalesce((select string_agg(to_jsonb(c)::text,'|' order by id) from saas_customers c where id='11111111-1111-1111-1111-111111111111'),'')||coalesce((select string_agg(to_jsonb(s)::text,'|' order by id) from saas_sites s where id='22222222-2222-2222-2222-222222222222'),'')||coalesce((select string_agg(to_jsonb(t)::text,'|' order by id) from saas_tickets t where customer_id='11111111-1111-1111-1111-111111111111'),''))"; }
alyssum_core() { $PS -c "select md5(coalesce((select string_agg((to_jsonb(c)-'handle'-'tenant_managed'-'sites_limit_override')::text,'|' order by id) from saas_customers c where id='11111111-1111-1111-1111-111111111111'),'')||coalesce((select string_agg((to_jsonb(s)-'lifecycle_managed'-'last_admin_activity_at'-'inactivity_notice_at'-'final_warning_at'-'delete_eligible_at'-'archived_at'-'blocked_notified_at'-'open_obligations')::text,'|' order by id) from saas_sites s where id='22222222-2222-2222-2222-222222222222'),'')||coalesce((select string_agg(to_jsonb(t)::text,'|' order by id) from saas_tickets t where customer_id='11111111-1111-1111-1111-111111111111'),''))"; }

# ── 0) الأساس: مخطط الحي + portal-core.sql (مطبَّق في الحي منذ 2026-12-09) ──────────────────────────────────────────
$PS -f "$HERE/base-live.sql" > "$OUT/base.log" 2>&1 || { echo "BASE FAIL"; tail -5 "$OUT/base.log"; exit 9; }
$PS -f "$HERE/fidelity.sql" > "$OUT/fidelity.log" 2>&1 || { echo "FIDELITY FAIL"; tail -5 "$OUT/fidelity.log"; exit 9; }
$PS -f "$SQLDIR/portal-core.sql" > "$OUT/portal-core.log" 2>&1 || { echo "PORTAL-CORE FAIL"; tail -5 "$OUT/portal-core.log"; exit 9; }
$PS -f "$HERE/setup.sql" > "$OUT/setup.log" 2>&1 || { echo "SETUP FAIL"; tail -5 "$OUT/setup.log"; exit 9; }
fp > "$OUT/fp-pre.txt"; PRE_N=$(wc -l < "$OUT/fp-pre.txt")
ALY0=$(alyssum)
res "B0 الأساس جاهز (portal-core مطبَّق، بصمة المخطط $PRE_N سطراً)" PASS "$ALY0"

# ── 1) ذرية التطبيق: معاملة فاشلة في منتصفها لا تترك أثراً، والتراجع (rollback) لمعاملة كاملة لا يترك أثراً ─────────────────
{ echo "begin; set local lock_timeout='5s';"; cat "$SQLDIR/tenancy-core.sql"; echo "select 1/0; commit;"; } > "$OUT/atomic-fail.sql"
$PS -f "$OUT/atomic-fail.sql" > "$OUT/atomic-fail.log" 2>&1; RC=$?
fp > "$OUT/fp-after-fail.txt"
res "A1 تطبيق فاشل في آخره (1/0) يرجع بلا أثر" "$([ $RC -ne 0 ] && diff -q "$OUT/fp-pre.txt" "$OUT/fp-after-fail.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$RC"
{ echo "begin;"; cat "$SQLDIR/tenancy-core.sql"; echo "rollback;"; } > "$OUT/atomic-rb.sql"
$PS -f "$OUT/atomic-rb.sql" > "$OUT/atomic-rb.log" 2>&1; RC=$?
fp > "$OUT/fp-after-rb.txt"
res "A2 تطبيق كامل ثم rollback يرجع بلا أثر" "$([ $RC -eq 0 ] && diff -q "$OUT/fp-pre.txt" "$OUT/fp-after-rb.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$RC"

# ── 2) التطبيق ثلاث مرات (idempotent) ─────────────────────────────────────────────────────────────────────────────
for i in 1 2 3; do
  { echo "begin; set local lock_timeout='5s';"; cat "$SQLDIR/tenancy-core.sql"; echo "commit;"; } > "$OUT/apply.sql"
  $PS -f "$OUT/apply.sql" > "$OUT/apply-$i.log" 2>&1; rc=$?
  res "P$i تطبيق tenancy-core.sql (المرة $i)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
  [ $rc = 0 ] || { tail -4 "$OUT/apply-$i.log"; }
  fp > "$OUT/fp-apply-$i.txt"
done
res "P4 بصمة المخطط بعد المرة 3 = بعد المرة 1 (لا انجراف)" "$(diff -q "$OUT/fp-apply-1.txt" "$OUT/fp-apply-3.txt" >/dev/null && echo PASS || echo FAIL)" ""
ALY1=$(alyssum_core)
res "P5 صفوف أليسوم (أعمدتها القديمة) لم تتغير بعد 3 تطبيقات" "$([ "$ALY0" = "$ALY1" ] && echo PASS || echo FAIL)" "$ALY1"
$PS -c "select 'alyssum_new_cols='||(select handle is null and not tenant_managed and sites_limit_override is null from saas_customers where id='11111111-1111-1111-1111-111111111111')||'/'||(select not lifecycle_managed and last_admin_activity_at is null and inactivity_notice_at is null and archived_at is null from saas_sites where id='22222222-2222-2222-2222-222222222222')" > "$OUT/alyssum-newcols.txt"
res "P6 أليسوم: الأعمدة الجديدة فارغة/false (لم يدخل نموذج المستأجرين)" "$([ "$(cat "$OUT/alyssum-newcols.txt")" = "alyssum_new_cols=true/true" ] && echo PASS || echo FAIL)" "$(cat "$OUT/alyssum-newcols.txt")"
res "P7 الملف لا يستدعي ولا يعدّل saas_submit (خارج التعليقات)" "$([ "$(grep -v '^ *--' "$SQLDIR/tenancy-core.sql" | grep -c 'saas_submit')" = 0 ] && echo PASS || echo FAIL)" ""

# ── 3) المجموعات (كلها بجلسة session_user=authenticator؛ الأدوار anon/authenticated/service_role عبر set local role) ──────────
for g in t1-accounts t2-sites t3-rename t4-activity t5-lifecycle t6-isolation; do
  [ -f "$HERE/$g.sql" ] || continue
  $PA -f "$HERE/$g.sql" > "$OUT/$g.log" 2>&1; rc=$?
  res "G $g (تنفيذ المجموعة)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
  [ $rc = 0 ] || tail -6 "$OUT/$g.log"
done
$PS -c "select 'ASSERT|'||grp||'|'||name||'|'||case when pass then 'PASS' else 'FAIL' end||'|'||coalesce(info,'') from tt.results order by id" > "$OUT/asserts.txt"
cat "$OUT/asserts.txt" >> "$SUM"
ALY2=$(alyssum_core)
res "G9 أليسوم بعد كل الاختبارات: صفوفه حرفياً كما كانت (بما فيها الأعمدة الجديدة فارغة)" "$([ "$ALY2" = "$ALY1" ] && $PS -c "select (select handle is null and not tenant_managed from saas_customers where id='11111111-1111-1111-1111-111111111111') and (select not lifecycle_managed and inactivity_notice_at is null from saas_sites where id='22222222-2222-2222-2222-222222222222')" | grep -q '^t$' && echo PASS || echo FAIL)" "$ALY2"

# ── 4) التراجع الناعم ثم إعادة التطبيق ثم التراجع الكامل ────────────────────────────────────────────────────────────
[ -f "$HERE/rollback.sh" ] && source "$HERE/rollback.sh"

echo "=== SUMMARY ==="; P=$(grep -c '|PASS' "$SUM"); F=$(grep -c '|FAIL' "$SUM"); echo "PASS=$P FAIL=$F"; grep '|FAIL' "$SUM" | head -40
[ "$F" = 0 ] && [ "$P" -gt 0 ]
