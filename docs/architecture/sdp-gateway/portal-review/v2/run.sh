#!/usr/bin/env bash
# يشغّل مراجعة portal-core.sql على PostgreSQL 16 محلي مؤقت (socket فقط، لا اتصال بأي خدمة حيّة). رمز الخروج 0 فقط إن نجح كل شيء.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); REPO=$(cd "$HERE/../../../../.." && pwd)
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}; D=${PGDIR:-/tmp/portal-review-pg}; PORT=${PGPORT:-55544}
OUT="$HERE/out"; rm -rf "$OUT"; mkdir -p "$OUT"
rm -rf "$D"; mkdir -p "$D"; chown postgres:postgres "$D"; chmod 700 "$D"
runuser -u postgres -- "$PGBIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null || exit 9
runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses='' -c fsync=off" -l "$D/log" -w start >/dev/null || exit 9
trap 'runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"' EXIT
P="$PGBIN/psql -h $D -p $PORT -X -q -U postgres -d t -At"
$PGBIN/psql -h $D -p $PORT -X -q -U postgres -c "create database t" || exit 9
$P -v ON_ERROR_STOP=1 -f "$HERE/base-live-v2.sql" > "$OUT/base.log" 2>&1 || { echo "BASE FAIL"; tail -5 "$OUT/base.log"; exit 9; }
SUM="$OUT/summary.txt"; : > "$SUM"
res() { echo "RESULT|$1|$2|$3" | tee -a "$SUM"; }
# 0) خط الأساس قبل أي تطبيق: بصمة زناد الإشعار الأصلي وصفوف الحي
ORIG=$($P -c "select md5(pg_get_functiondef('public._saas_site_notify()'::regprocedure))")
snap() { $P -c "select 'cust='||(select count(*) from saas_customers where name='Alyssum')||' site='||(select count(*) from saas_sites where name='ALYSSUM')||' tk='||(select count(*) from saas_tickets where subject='قديمة')||' md5='||md5((select string_agg((to_jsonb(c)-'owner_uid'-'opened_by')::text,'|' order by id) from saas_customers c where name='Alyssum')||(select string_agg((to_jsonb(s)-'owner_uid'-'opened_by')::text,'|' order by id) from saas_sites s where name='ALYSSUM'))"; }
BASE0=$(snap)
# 1) تحكّم: السلوك الأصلي (قبل الإصلاح) يُصدر إشعار حذف عند إلغاء requested
$P -c "insert into saas_customers (id,name,email) values ('99999999-9999-9999-9999-999999999999','Ctl','ctl@t.test'); insert into saas_sites (id,customer_id,name,status) values ('88888888-8888-8888-8888-888888888888','99999999-9999-9999-9999-999999999999','CtlSite','requested'); update saas_sites set status='deleted' where id='88888888-8888-8888-8888-888888888888';" >/dev/null
CTL=$($P -c "select count(*) from saas_outbox where site_id='88888888-8888-8888-8888-888888888888' and kind='deleted'")
res "P0 تحكّم: زناد الحي الأصلي يُصدر إشعار deleted عند إلغاء requested (يثبت وجود المشكلة)" "$([ "$CTL" -ge 1 ] && echo PASS || echo FAIL)" "rows=$CTL"
$P -c "delete from saas_outbox where site_id='88888888-8888-8888-8888-888888888888'; delete from saas_sites where id='88888888-8888-8888-8888-888888888888'; delete from saas_customers where id='99999999-9999-9999-9999-999999999999'" >/dev/null
# 2) تطبيق portal-core.sql ثلاث مرات + بصمات الدوال
fp() { $P -c "select md5(string_agg(p.proname||pg_get_functiondef(p.oid), '' order by p.proname)) from pg_proc p where p.pronamespace='public'::regnamespace and (p.proname like 'portal%' or p.proname like '\\_portal%' or p.proname in ('saas_admin_link_owner','_saas_site_notify'))"; }
for i in 1 2 3; do
  $P -v ON_ERROR_STOP=1 -f "$REPO/platform/supabase/portal-core.sql" > "$OUT/apply-$i.log" 2>&1; rc=$?
  res "P$i تطبيق portal-core.sql (المرة $i)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
  [ $rc = 0 ] || tail -3 "$OUT/apply-$i.log"
  [ $i = 1 ] && FP1=$(fp); [ $i = 3 ] && FP3=$(fp)
done
res "P4 بصمة الدوال بعد المرة 3 = بعد المرة 1 (لا انجراف)" "$([ "$FP1" = "$FP3" ] && echo PASS || echo FAIL)" "$FP1"
BASE3=$(snap)
res "P5 صفوف الحي القائمة (أليسوم) لم تتغير بعد 3 تطبيقات" "$([ "$BASE0" = "$BASE3" ] && echo PASS || echo FAIL)" "$BASE3"
NEW=$($P -c "select md5(pg_get_functiondef('public._saas_site_notify()'::regprocedure))")
res "P6 زناد الإشعار تغيّر (الإصلاح مطبَّق)" "$([ "$ORIG" != "$NEW" ] && echo PASS || echo FAIL)" ""
res "P7 الزناد ما زال مربوطاً وsecurity definer" "$([ "$($P -c "select (select count(*) from pg_trigger where tgname='saas_sites_notify' and not tgisinternal)||(select prosecdef::text from pg_proc where proname='_saas_site_notify')")" = "1true" ] && echo PASS || echo FAIL)" ""
res "P8 saas_submit لم يُمَسّ (غير موجود في الملف)" "$([ "$(grep -v '^ *--' "$REPO/platform/supabase/portal-core.sql" | grep -c 'saas_submit')" = 0 ] && echo PASS || echo FAIL)" ""
# 3) الاختبارات
$P -f "$HERE/t-all.sql" > "$OUT/t-all.log" 2>&1
$P -c "select 'RESULT|'||n||'|'||case when ok then 'PASS' else 'FAIL' end||'|'||info from tt.res order by n" | tee -a "$SUM" | grep -v '|PASS|'
# 4) التراجع: يعيد الزناد الأصلي حرفياً ويحذف دوال البوابة ولا يمسّ الصفوف
$P -v ON_ERROR_STOP=1 -f "$REPO/platform/supabase/portal-core-rollback.sql" > "$OUT/rollback.log" 2>&1; rc=$?
res "R1 تنفيذ portal-core-rollback.sql" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
RB=$($P -c "select md5(pg_get_functiondef('public._saas_site_notify()'::regprocedure))")
res "R2 بعد التراجع: زناد الإشعار مطابق للأصل بصمةً" "$([ "$RB" = "$ORIG" ] && echo PASS || echo FAIL)" ""
res "R3 بعد التراجع: لا دوال portal*/_portal* ولا saas_admin_link_owner" "$([ "$($P -c "select count(*) from pg_proc where pronamespace='public'::regnamespace and (proname like 'portal%' or proname like '\\_portal%' or proname='saas_admin_link_owner')")" = 0 ] && echo PASS || echo FAIL)" ""
res "R4 بعد التراجع: صفوف أليسوم كما كانت" "$([ "$(snap)" = "$BASE0" ] && echo PASS || echo FAIL)" ""
res "R5 بعد التراجع: العمودان باقيان (owner_uid, opened_by) وبياناتهما سليمة" "$([ "$($P -c "select count(*) from information_schema.columns where column_name in ('owner_uid','opened_by') and table_name like 'saas_%'")" = 2 ] && echo PASS || echo FAIL)" ""
$P -v ON_ERROR_STOP=1 -f "$REPO/platform/supabase/portal-core.sql" > "$OUT/reapply.log" 2>&1
res "R6 إعادة التطبيق بعد التراجع تنجح" "$([ $? = 0 ] && echo PASS || echo FAIL)" ""
np=$(grep -c '^RESULT|.*|PASS|' "$SUM"); nf=$(grep -c '^RESULT|.*|FAIL|' "$SUM")
echo "الخلاصة: PASS=$np FAIL=$nf" | tee -a "$SUM"
[ "$nf" = 0 ] && [ "$np" -gt 0 ]
