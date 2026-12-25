#!/usr/bin/env bash
# TASK 02 — يختبر web-kind.sql / web-kind-rollback.sql على PostgreSQL 16 محلي مؤقت (socket فقط، بلا شبكة، بلا أي قاعدة حية).
# سيناريوهان على قاعدتين منفصلتين: S1 = نسخة portal-core الحية اليوم، S2 = tenancy-core المرشحة + مجموعات t1..t6 الكاملة بعد التطبيق.
# رمز الخروج 0 فقط إن نجح كل شيء. المخرجات في ./out-web-kind
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SQLDIR=$(cd "$HERE/.." && pwd)
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}; D=${PGDIR:-/tmp/webkind-pg}; PORT=${PGPORT:-55547}
OUT="$HERE/out-web-kind"; rm -rf "$OUT"; mkdir -p "$OUT"
stoppg() { [ -d "$D/data" ] && runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"; }
startpg() {   # كل سيناريو على مجموعة PostgreSQL جديدة: base-live ينشئ أدواراً على مستوى المجموعة فلا يُعاد على قاعدة ثانية فيها
  stoppg; mkdir -p "$D"; chown postgres:postgres "$D"; chmod 700 "$D"
  runuser -u postgres -- "$PGBIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null || exit 9
  runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses='' -c fsync=off" -l "$D/log" -w start >/dev/null || exit 9
}
trap stoppg EXIT
SUM="$OUT/summary.txt"; : > "$SUM"
res() { echo "RESULT|$1|$2|$3" | tee -a "$SUM"; }
ps_() { "$PGBIN/psql" -h "$D" -p "$PORT" -X -q -U postgres -d "$1" -At -v ON_ERROR_STOP=1 "${@:2}"; }      # مالك
pa_() { "$PGBIN/psql" -h "$D" -p "$PORT" -X -q -U authenticator -d "$1" -At -v ON_ERROR_STOP=1 "${@:2}"; }   # session_user=authenticator كما PostgREST
fp() { ps_ "$1" -f "$HERE/fingerprint.sql"; }
alyssum() { ps_ "$1" -c "select md5(coalesce((select string_agg(to_jsonb(c)::text,'|' order by id) from saas_customers c where id='11111111-1111-1111-1111-111111111111'),'')||coalesce((select string_agg(to_jsonb(s)::text,'|' order by id) from saas_sites s where customer_id='11111111-1111-1111-1111-111111111111'),''))"; }
EXTRA_USERS="do \$\$ declare w text; i int := 100; begin for w in select unnest(array['W1','W2','W3','W4','W5','W6']) loop i := i + 1;
  insert into auth.users (id, email, email_confirmed_at) values (('bbbbbbbb-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, lower(w) || '@t.test', now());
  insert into tt.users values (w, ('bbbbbbbb-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, lower(w) || '@t.test'); end loop; end \$\$;"
mk() {   # mk <db>: قاعدة نظيفة بمخطط الحي + portal-core + أدوات الاختبار
  "$PGBIN/psql" -h "$D" -p "$PORT" -X -q -U postgres -c "create database $1" || exit 9
  for f in "$HERE/base-live.sql" "$HERE/fidelity.sql" "$SQLDIR/portal-core.sql" "$HERE/setup.sql"; do ps_ "$1" -f "$f" > "$OUT/$1-$(basename "$f").log" 2>&1 || { echo "SETUP FAIL $1 $f"; tail -4 "$OUT/$1-$(basename "$f").log"; exit 9; }; done
  ps_ "$1" -c "$EXTRA_USERS" > /dev/null || exit 9
}
phase() { pa_ "$1" -c "set tt.phase = '$2'" -f "$HERE/t7-web-kind.sql" > "$OUT/$1-t7-$2.log" 2>&1; }
apply() { { echo "begin; set local lock_timeout='5s';"; cat "$SQLDIR/$2"; echo "commit;"; } > "$OUT/$1-apply.sql"; ps_ "$1" -f "$OUT/$1-apply.sql" > "$OUT/$1-$2.log" 2>&1; }
asserts() { ps_ "$1" -c "select 'ASSERT|'||grp||'|'||name||'|'||case when pass then 'PASS' else 'FAIL' end||'|'||coalesce(info,'') from tt.results where grp ~ '^K' order by id" | tee -a "$SUM" > "$OUT/$1-asserts.txt"; }

# ═══════ S1: نسخة portal-core (الحية اليوم) ═══════
startpg; mk s1; fp s1 > "$OUT/s1-fp0.txt"; A0=$(alyssum s1)
PF() { ps_ "$1" -f "$SQLDIR/web-kind-preflight.sql" 2>&1; }
PF s1 > "$OUT/s1-pf0.txt"; fp s1 > "$OUT/s1-fp0b.txt"
res "S1.P0 preflight قبل التطبيق: READY، قراءة فقط، وبصمة المخطط لم تتغيّر بتشغيله" "$(grep -q '^VERDICT|READY$' "$OUT/s1-pf0.txt" && grep -q 'read_only=on' "$OUT/s1-pf0.txt" && diff -q "$OUT/s1-fp0.txt" "$OUT/s1-fp0b.txt" >/dev/null && echo PASS || echo FAIL)" "$(grep '^VERDICT' "$OUT/s1-pf0.txt")"
ps_ s1 -c "select string_agg(pg_get_functiondef(p.oid), E';\n') || ';' from pg_proc p where p.pronamespace='public'::regnamespace and ((p.proname='portal_request_site') or (p.proname='portal_workspace'))" > "$OUT/s1-preimage.sql"
phase s1 before; res "S1.0 قبل: المجموعة تعمل (web مرفوض كما هو حياً)" "$([ -s "$OUT/s1-t7-before.log" ] && echo FAIL || echo PASS)" "$(head -c 150 "$OUT/s1-t7-before.log")"
apply s1 web-kind.sql; rc=$?; res "S1.1 تطبيق web-kind.sql (معاملة + lock_timeout)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -3 "$OUT/s1-web-kind.sql.log"
PF s1 > "$OUT/s1-pf1.txt"; res "S1.P1 preflight بعد التطبيق: ALREADY_APPLIED" "$(grep -q '^VERDICT|ALREADY_APPLIED$' "$OUT/s1-pf1.txt" && echo PASS || echo FAIL)" "$(grep '^VERDICT' "$OUT/s1-pf1.txt")"
fp s1 > "$OUT/s1-fp1.txt"; DN=$(diff "$OUT/s1-fp0.txt" "$OUT/s1-fp1.txt" | grep -c '^[<>]')
res "S1.2 المخطط تغيّر في أربعة أسطر بصمة فقط (تعريفا portal_request_site وportal_workspace قبل/بعد) ولا شيء غيره" "$([ "$DN" = 4 ] && diff "$OUT/s1-fp0.txt" "$OUT/s1-fp1.txt" | grep '^[<>]' | grep -vcE '^[<>] fn\|(portal_request_site|portal_workspace)' | grep -qx 0 && echo PASS || echo FAIL)" "diff_lines=$DN"
apply s1 web-kind.sql; fp s1 > "$OUT/s1-fp2.txt"; res "S1.3 التطبيق الثاني idempotent (لا انجراف)" "$(diff -q "$OUT/s1-fp1.txt" "$OUT/s1-fp2.txt" >/dev/null && echo PASS || echo FAIL)" ""
phase s1 after; res "S1.4 مجموعة after تنفَّذ بلا خطأ" "$([ -s "$OUT/s1-t7-after.log" ] && echo FAIL || echo PASS)" "$(head -c 200 "$OUT/s1-t7-after.log")"
res "S1.5 أليسوم حرفياً كما كان" "$([ "$A0" = "$(alyssum s1)" ] && echo PASS || echo FAIL)" ""
apply s1 web-kind-rollback.sql; rc=$?; res "S1.6 تطبيق web-kind-rollback.sql" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
fp s1 > "$OUT/s1-fp3.txt"; res "S1.7 بعد التراجع: بصمة المخطط مطابقة حرفياً لما قبل (fp0)" "$(diff -q "$OUT/s1-fp0.txt" "$OUT/s1-fp3.txt" >/dev/null && echo PASS || echo FAIL)" ""
phase s1 rolled; res "S1.8 مجموعة rolled (web مرفوض ثانية والبيانات باقية)" "$([ -s "$OUT/s1-t7-rolled.log" ] && echo FAIL || echo PASS)" "$(head -c 200 "$OUT/s1-t7-rolled.log")"
apply s1 web-kind-rollback.sql; fp s1 > "$OUT/s1-fp4.txt"; res "S1.9 التراجع الثاني idempotent" "$(diff -q "$OUT/s1-fp3.txt" "$OUT/s1-fp4.txt" >/dev/null && echo PASS || echo FAIL)" ""
{ echo "begin; set local lock_timeout='5s';"; cat "$SQLDIR/web-kind.sql"; echo "select 1/0; commit;"; } > "$OUT/s1-atomic.sql"
ps_ s1 -f "$OUT/s1-atomic.sql" > "$OUT/s1-atomic.log" 2>&1; rc=$?; fp s1 > "$OUT/s1-fp5.txt"
res "S1.10 تطبيق يفشل في آخره (1/0) لا يترك أثراً" "$([ $rc -ne 0 ] && diff -q "$OUT/s1-fp4.txt" "$OUT/s1-fp5.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$rc"
asserts s1

PF s1 > "$OUT/s1-pf2.txt"; res "S1.P2 preflight بعد التراجع: READY ثانية" "$(grep -q '^VERDICT|READY$' "$OUT/s1-pf2.txt" && echo PASS || echo FAIL)" "$(grep '^VERDICT' "$OUT/s1-pf2.txt")"
apply s1 web-kind.sql >/dev/null; ps_ s1 -f "$OUT/s1-preimage.sql" > "$OUT/s1-restore.log" 2>&1; rc=$?; fp s1 > "$OUT/s1-fp4.txt"
res "S1.11 استعادة بديلة: إعادة تنفيذ التعريف الأصلي المحفوظ (preimage) بعد التطبيق تعيد البصمة حرفياً (تعريف + منح + security definer)" "$([ $rc = 0 ] && diff -q "$OUT/s1-fp0.txt" "$OUT/s1-fp4.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$rc"
# ═══════ S1b: الانجراف — دالة بشرط نوع مختلف: الملف يرفض ولا يغيّر شيئاً ═══════
startpg; "$PGBIN/psql" -h "$D" -p "$PORT" -X -q -U postgres -c "create database s1b" || exit 9
for f in "$HERE/base-live.sql" "$HERE/fidelity.sql" "$SQLDIR/portal-core.sql"; do ps_ s1b -f "$f" > /dev/null 2>&1 || exit 9; done
ps_ s1b -c "do \$\$ declare d text; begin select pg_get_functiondef(p.oid) into d from pg_proc p where p.proname='portal_request_site'; execute replace(d, \$q\$if kd not in ('physical', 'digital', 'ask') then\$q\$, \$q\$if kd not in ('physical', 'ask') then\$q\$); end \$\$" > /dev/null || exit 9
fp s1b > "$OUT/s1b-fp0.txt"; apply s1b web-kind.sql; rc=$?; fp s1b > "$OUT/s1b-fp1.txt"
PF s1b > "$OUT/s1b-pf.txt"; res "S1b.P preflight على دالة منجرفة: BLOCKED (لا يوصي بالتطبيق)" "$(grep -q '^VERDICT|BLOCKED' "$OUT/s1b-pf.txt" && echo PASS || echo FAIL)" "$(grep '^VERDICT' "$OUT/s1b-pf.txt")"
res "S1b.1 دالة منجرفة (شرط مختلف): web-kind.sql يرفض (خطأ) ولا يغيّر شيئاً" "$([ $rc -ne 0 ] && grep -q 'غير موجود مرة واحدة' "$OUT/s1b-web-kind.sql.log" && diff -q "$OUT/s1b-fp0.txt" "$OUT/s1b-fp1.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$rc"

# ═══════ S2: tenancy-core المرشحة + web-kind + المجموعات الكاملة t1..t6 ═══════
startpg; mk s2; ps_ s2 -f "$SQLDIR/tenancy-core.sql" > "$OUT/s2-tenancy-core.log" 2>&1 || { echo "TENANCY-CORE FAIL"; tail -4 "$OUT/s2-tenancy-core.log"; exit 9; }
fp s2 > "$OUT/s2-fp0.txt"; A0=$(alyssum s2)
res "S2.0 قبل (tenancy-core): شرط النوع في الدالة بلا web (لا استدعاء قبل t1: حساب أول يجب أن يبقى user001)" "$([ "$(ps_ s2 -c "select pg_get_functiondef(p.oid) like '%''web''%' from pg_proc p where p.proname='portal_request_site'")" = f ] && echo PASS || echo FAIL)" ""
apply s2 web-kind.sql; rc=$?; res "S2.1 تطبيق web-kind.sql فوق tenancy-core" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"
fp s2 > "$OUT/s2-fp1.txt"; DN=$(diff "$OUT/s2-fp0.txt" "$OUT/s2-fp1.txt" | grep -c '^[<>]')
res "S2.2 تغيّر أربعة أسطر بصمة الدالتين فقط" "$([ "$DN" = 4 ] && diff "$OUT/s2-fp0.txt" "$OUT/s2-fp1.txt" | grep '^[<>]' | grep -vcE '^[<>] fn\|(portal_request_site|portal_workspace)' | grep -qx 0 && echo PASS || echo FAIL)" "diff_lines=$DN"
for g in t1-accounts t2-sites t3-rename t4-activity t5-lifecycle t6-isolation; do
  pa_ s2 -f "$HERE/$g.sql" > "$OUT/s2-$g.log" 2>&1; rc=$?; res "S2.G $g (المجموعة الأصلية بعد web-kind)" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -4 "$OUT/s2-$g.log"
done
ps_ s2 -c "select 'ASSERT|'||grp||'|'||name||'|'||case when pass then 'PASS' else 'FAIL' end||'|'||coalesce(info,'') from tt.results where grp !~ '^K' order by id" > "$OUT/s2-orig-asserts.txt"
NP=$(grep -c '|PASS|' "$OUT/s2-orig-asserts.txt"); NF=$(grep -c '|FAIL|' "$OUT/s2-orig-asserts.txt")
res "S2.4 فحوص tenancy الأصلية بعد التطبيق: لا فشل ($NP ناجح)" "$([ "$NF" = 0 ] && [ "$NP" -gt 100 ] && echo PASS || echo FAIL)" "pass=$NP fail=$NF"; grep '|FAIL|' "$OUT/s2-orig-asserts.txt" | head -5
res "S2.5 أليسوم (أعمدته القديمة) كما كان" "$([ "$A0" = "$(alyssum s2)" ] && echo PASS || echo FAIL)" ""
phase s2 after; res "S2.5b مجموعة after (بعد t1..t6: web يعمل على نموذج المستأجرين وحدوده قائمة)" "$([ -s "$OUT/s2-t7-after.log" ] && echo FAIL || echo PASS)" "$(head -c 200 "$OUT/s2-t7-after.log")"
apply s2 web-kind-rollback.sql; rc=$?; fp s2 > "$OUT/s2-fp3.txt"
res "S2.6 التراجع على tenancy-core: الدالتان portal_request_site وportal_workspace مطابقتان حرفياً لما قبل التطبيق (fn فقط؛ بقية البصمة تغيّرت بالاختبارات)" "$([ $rc = 0 ] && diff <(grep -E 'fn\|(portal_request_site|portal_workspace)' "$OUT/s2-fp0.txt") <(grep -E 'fn\|(portal_request_site|portal_workspace)' "$OUT/s2-fp3.txt") >/dev/null && echo PASS || echo FAIL)" "rc=$rc"
phase s2 rolled; res "S2.7 بعد التراجع على tenancy-core: web مرفوض ثانية وتذكرة web السابقة باقية" "$([ -s "$OUT/s2-t7-rolled.log" ] && echo FAIL || echo PASS)" "$(head -c 200 "$OUT/s2-t7-rolled.log")"
asserts s2

echo "=== SUMMARY ==="; P=$(grep -c '|PASS' "$SUM"); F=$(grep -c '|FAIL' "$SUM"); echo "PASS=$P FAIL=$F"; grep '|FAIL' "$SUM" | head -40
[ "$F" = 0 ] && [ "$P" -gt 0 ]
