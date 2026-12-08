#!/usr/bin/env bash
# run-m0.sh — يشغّل كل اختبارات M0 المحلية في استدعاء واحد على عنقود PostgreSQL 16 مؤقت (socket فقط، لا شبكة، لا اتصال بأي خدمة حيّة).
# يحمّل ملفات المستودع كما هي في 3 قواعد: base (قبل) · after (hardening-v02) · after_ss (hardening-v02 + hardening-v02-saas-submit المعلَّق بـD19).
# الناتج: out/*.txt + ملخص PASS/FAIL على stdout؛ رمز الخروج 0 فقط إن نجح كل شرط. التشغيل: bash docs/architecture/sdp-gateway/execution-evidence/path-b/run-m0.sh
set -u
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
OUT="$PB/out"; rm -rf "$OUT"; mkdir -p "$OUT"
export PATH="$PGBIN:$PATH"
trap 'pg_stop' EXIT
PASS=0; FAIL=0
res() { # res <id> <PASS|FAIL> <detail>
  if [ "$2" = PASS ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi
  echo "RESULT|$1|$2|${3:-}" | tee -a "$OUT/summary.txt"
}
pg_start || { echo "تعذّر تشغيل PostgreSQL المحلي"; exit 9; }
for d in base after after_ss; do load_base "$d" > "$OUT/load-$d.log" 2>&1 || { echo "LOAD FAIL $d"; tail -5 "$OUT/load-$d.log"; exit 9; }; done
V02="$REPO/platform/supabase/hardening-v02.sql"; SS="$REPO/platform/supabase/hardening-v02-saas-submit.sql"
for d in after after_ss; do   # التطبيق مرّتين = idempotent
  for i in 1 2; do $PSQL -U postgres -d $d -v ON_ERROR_STOP=1 -f "$V02" > "$OUT/apply-v02-$d-$i.log" 2>&1; rc=$?; res "APPLY-v02-$d-run$i" $([ $rc = 0 ] && echo PASS || echo FAIL) "rc=$rc"; done
done
$PSQL -U postgres -d after_ss -v ON_ERROR_STOP=1 -f "$SS" > "$OUT/apply-ss.log" 2>&1; rc=$?; res "APPLY-saas-submit-after_ss" $([ $rc = 0 ] && echo PASS || echo FAIL) "rc=$rc"
$PSQL -U postgres -d after_ss -v ON_ERROR_STOP=1 -f "$SS" > "$OUT/apply-ss2.log" 2>&1; rc=$?; res "APPLY-saas-submit-idempotent" $([ $rc = 0 ] && echo PASS || echo FAIL) "rc=$rc"

# ── 1) اختبارات F7/F5/F4 الأساسية: قبل (يجب أن تُظهر الثغرة = FAIL) وبعد (كلها PASS) ──
"$PB/run-t.sh" base  t1-core.sql > "$OUT/t1-base.txt"  2>&1
"$PB/run-t.sh" after t1-core.sql > "$OUT/t1-after.txt" 2>&1
nb=$(grep -c '^RESULT|.*|FAIL' "$OUT/t1-base.txt"); na=$(grep -c '^RESULT|.*|PASS' "$OUT/t1-after.txt"); nf=$(grep -c '^RESULT|.*|FAIL' "$OUT/t1-after.txt")
res "T1-after-all-pass" $([ "$nf" = 0 ] && [ "$na" -gt 0 ] && echo PASS || echo FAIL) "pass=$na fail=$nf"
res "T1-base-shows-vulnerabilities" $([ "$nb" -gt 0 ] && echo PASS || echo FAIL) "base_fail=$nb (المتوقَّع >0: الاختبار يكشف الثغرة قبل الإصلاح)"

# ── 2) golden: saas_submit في الترقية الرئيسية متطابق مع الأساس تماماً؛ والنسخة المعلَّقة مقيسة ──
for d in base after after_ss; do "$PB/run-t.sh" $d t2-golden-saas-submit.sql > "$OUT/t2-$d.txt" 2>&1; grep '^G|' "$OUT/t2-$d.txt" > "$OUT/g-$d.txt"; done
diff -q "$OUT/g-base.txt" "$OUT/g-after.txt" > /dev/null && res "T2-golden-base==after" PASS "$(wc -l < $OUT/g-base.txt) حالة متطابقة" || res "T2-golden-base==after" FAIL "راجع out/g-*.txt"
diff "$OUT/g-base.txt" "$OUT/g-after_ss.txt" > "$OUT/g-diff-base-vs-after_ss.txt"; echo "INFO|فروق saas_submit المعلَّقة عن الحالي: $(grep -c '^[<>]' $OUT/g-diff-base-vs-after_ss.txt) سطراً (out/g-diff-base-vs-after_ss.txt) — قرار D19" | tee -a "$OUT/summary.txt"
grep -h '^INFO|M0-1' "$OUT/t2-base.txt" "$OUT/t2-after_ss.txt" > "$OUT/m0-1-measure.txt"

# ── 3) مصفوفة العزل: كل جدول في public/editor × 9 هويات، base مقابل after ──
for d in base after; do "$PB/run-t.sh" $d t3-matrix.sql 2>&1 | grep '|' | sed -E 's/\s+\|\s+/ | /g' > "$OUT/t3-$d.txt"; done
nt=$(grep -c ' | anon=' "$OUT/t3-base.txt")
diff "$OUT/t3-base.txt" "$OUT/t3-after.txt" > "$OUT/t3-diff.txt"
# التغيير المسموح الوحيد: لا شيء في العزل (verified عمود فقط). أي فرق = FAIL
res "T3-isolation-matrix-tables" $([ "$nt" -ge 50 ] && echo PASS || echo FAIL) "$nt جدولاً"
res "T3-isolation-unchanged" $([ ! -s "$OUT/t3-diff.txt" ] && echo PASS || echo FAIL) "فروق=$(grep -c '^[<>]' $OUT/t3-diff.txt)"
# ثابت أمني على after: anon لا يقرأ أي صف من أي جدول، والمستخدم العادي A/B لا يقرأ/يكتب في جداول المنصة
bad_anon=$(awk -F' \\| ' '{for(i=1;i<=NF;i++) if($i ~ /^anon=/){split(substr($i,6),a,"/"); if(a[1]!="x" && a[1]+0>0) print $1}}' "$OUT/t3-after.txt" | tr '\n' ' ')
res "T3-anon-reads-nothing" $([ -z "$bad_anon" ] && echo PASS || echo FAIL) "anon يقرأ: ${bad_anon:-لا شيء}"
bad_ab=$(grep -E '^(saas_|experts_|expert_|owner_inbox|ruqya_portal|hub_|staff|saas_admins|admin_kv|audit_log)' "$OUT/t3-after.txt" | awk -F' \\| ' '{for(i=1;i<=NF;i++) if($i ~ /^(A|B)=/){split(substr($i,index($i,"=")+1),a,"/"); if(a[1]+0>0||a[2]+0>0||a[3]+0>0) {print $1"("$i")"}}}' | tr '\n' ' ')
res "T3-regular-user-no-platform-access" $([ -z "$bad_ab" ] && echo PASS || echo FAIL) "A/B وصول: ${bad_ab:-لا شيء}"

# ── 4) نصف قطر الأثر: لقطة الكتالوج (دوال/سياسات/صلاحيات/أعمدة/محفّزات) base→after ──
for d in base after after_ss; do $PSQL -U postgres -d $d -f "$PB/t5-catalog.sql" > "$OUT/t5-$d.txt" 2>&1; done
diff "$OUT/t5-base.txt" "$OUT/t5-after.txt" > "$OUT/t5-diff.txt"
changed=$(grep '^[<>] F|' "$OUT/t5-diff.txt" | sed -E 's/^[<>] F\|([^|]*)\|.*/\1/' | sort -u | tr '\n' ' ')
expected="editor._auth(k text) editor._nt_fail(p_kind text, p_win_secs integer) public._ex_auth(eid uuid, k text) public._ex_site(o text) public._saas_site_verify() public.is_saas_admin() public.ruqya_portal_claim2(p_token text, p_pin text) "
res "T5-functions-changed-exactly-expected" $([ "$changed" = "$expected" ] && echo PASS || echo FAIL) "$changed"
nopol=$(grep -c '^[<>] P|' "$OUT/t5-diff.txt"); res "T5-no-policy-change" $([ "$nopol" = 0 ] && echo PASS || echo FAIL) "policies diff=$nopol"
notacl=$(grep '^[<>] T|' "$OUT/t5-diff.txt" | grep -vc 'saas_sites') ; res "T5-no-table-acl-change" $([ "$notacl" = 0 ] && echo PASS || echo FAIL) "diff(other than saas_sites)=$notacl"
cols=$(grep '^[<>] C|' "$OUT/t5-diff.txt" | sed -E 's/^[<>] //' | cut -d'|' -f2,3 | sort -u | tr '\n' ' '); res "T5-only-new-column-verified" $([ "$cols" = "saas_sites|verified " ] && echo PASS || echo FAIL) "$cols"
trg=$(grep '^[<>] TR|' "$OUT/t5-diff.txt" | tr '\n' ' '); res "T5-only-new-trigger" $([ "$trg" = "> TR|saas_sites|saas_sites_verify " ] && echo PASS || echo FAIL) "$trg"
ss_changed=$(diff "$OUT/t5-after.txt" "$OUT/t5-after_ss.txt" | grep '^[<>] F|' | sed -E 's/^[<>] F\|([^|]*)\|.*/\1/' | sort -u | tr '\n' ' '); res "T5-saas-submit-isolated" $([ "$ss_changed" = "public.saas_submit(p jsonb) " ] && echo PASS || echo FAIL) "$ss_changed"
sub_acl_same=$(diff <(grep 'F|public.saas_submit' "$OUT/t5-after.txt" | cut -d'|' -f1,2,4,5) <(grep 'F|public.saas_submit' "$OUT/t5-after_ss.txt" | cut -d'|' -f1,2,4,5) | wc -l); res "T5-saas-submit-acl-unchanged" $([ "$sub_acl_same" = 0 ] && echo PASS || echo FAIL) "diff=$sub_acl_same"

# ── 5) حارس md5 للدوال ──
export PSQL_BIN="$PGBIN/psql"; G="$REPO/platform/supabase/scripts/guard-fn-md5.sh"; CONN="-h $PGDIR -p $PGPORT -U postgres"
$G print $CONN -d base > "$OUT/guard-baseline.txt"
$G check "$OUT/guard-baseline.txt" $CONN -d base > "$OUT/guard-check-base.txt" 2>&1; rc=$?; res "GUARD-base-matches-baseline" $([ $rc = 0 ] && echo PASS || echo FAIL) "rc=$rc"
$G check "$OUT/guard-baseline.txt" $CONN -d after > "$OUT/guard-check-after.txt" 2>&1; rc=$?; nd=$(grep -c '^DRIFT' "$OUT/guard-check-after.txt")
res "GUARD-detects-drift-after" $([ $rc = 1 ] && [ "$nd" = 5 ] && echo PASS || echo FAIL) "rc=$rc drift=$nd (المتوقَّع 5: is_saas_admin/_auth/_ex_auth/_ex_site/claim2)"
# حقن انجراف: تعريف مختلف لدالة في قاعدة منسوخة يجب أن يُكشف
$PSQL -U postgres -c "drop database if exists drift" -c "create database drift template base" && $PSQL -U postgres -d drift -c "create or replace function public._ex_site(o text) returns uuid language sql stable security definer set search_path = public as \$\$ select null::uuid \$\$" >/dev/null
$G check "$OUT/guard-baseline.txt" $CONN -d drift > "$OUT/guard-check-drift.txt" 2>&1; rc=$?; res "GUARD-detects-injected-drift" $([ $rc = 1 ] && grep -q '^DRIFT    public._ex_site' "$OUT/guard-check-drift.txt" && echo PASS || echo FAIL) "rc=$rc"

# ── 6) F8 ──
$PSQL -U postgres -c "drop database if exists f8db" -c "create database f8db template after" >/dev/null && $PSQL -U postgres -d f8db -v ON_ERROR_STOP=1 -f "$PB/t4-f8-seed.sql" >/dev/null
$PSQL -U postgres -d f8db -A -t -F'|' -f "$REPO/platform/supabase/scripts/check-privileged-emails.sql" > "$OUT/t4-f8.txt" 2>&1
grep -q '^admins|f8-noacct@test.local|بلا حساب' "$OUT/t4-f8.txt" && r=PASS || r=FAIL; res "F8-flags-privileged-email-without-account" $r "$(grep -c . $OUT/t4-f8.txt) صفاً"
grep -q '^staff|f8-unconf@test.local|حساب غير مؤكَّد' "$OUT/t4-f8.txt" && r=PASS || r=FAIL; res "F8-flags-unconfirmed-account" $r ""
{ ! grep -q 'f8-ok@test.local' "$OUT/t4-f8.txt" && ! grep -q 'f8-inactive' "$OUT/t4-f8.txt"; } && r=PASS || r=FAIL; res "F8-ignores-confirmed-and-inactive" $r ""
$PSQL -U postgres -d after -f "$REPO/platform/supabase/scripts/review-unverified-sites.sql" > "$OUT/review-unverified.txt" 2>&1; res "REVIEW-unverified-sites-runs" $(grep -q ERROR "$OUT/review-unverified.txt" && echo FAIL || echo PASS) "قراءة فقط"

# ── 7) توافق الحزم الحالية: اختبار الخبراء الموجود في المستودع على base وafter ──
for d in base after; do
  $PSQL -U postgres -c "drop database if exists exp_$d" -c "create database exp_$d template $d" >/dev/null
  $PSQL -U postgres -d exp_$d -c "truncate public.experts_profiles, public.saas_sites, public.saas_customers, public.saas_admins cascade" >/dev/null 2>&1   # نسخة مؤقتة: اختبار الخبراء يفترض قاعدة نظيفة
  $PSQL -U postgres -d exp_$d -v ON_ERROR_STOP=0 -f "$REPO/scripts/test-experts.sql" > "$OUT/experts-$d.txt" 2>&1
  p=$(grep -cE '^[0-9]+\|PASS|\| *PASS' "$OUT/experts-$d.txt"); f=$(grep -cE '\| *FAIL' "$OUT/experts-$d.txt"); echo "INFO|experts-sql $d: PASS=$p FAIL=$f" | tee -a "$OUT/summary.txt"
done
ea=$(grep -cE '\| *FAIL' "$OUT/experts-after.txt"); eb=$(grep -cE '\| *FAIL' "$OUT/experts-base.txt"); epa=$(grep -cE '\| *PASS' "$OUT/experts-after.txt"); epb=$(grep -cE '\| *PASS' "$OUT/experts-base.txt")
res "COMPAT-test-experts.sql-after==base" $([ "$ea" = "$eb" ] && [ "$epa" = "$epb" ] && [ "$epa" -gt 0 ] && echo PASS || echo FAIL) "base pass=$epb fail=$eb · after pass=$epa fail=$ea"

# ── 8) اختبارات المستودع الأخرى ──
cd "$REPO"
node scripts/test-hub.js > "$OUT/test-hub.txt" 2>&1; rc=$?; res "REPO-test-hub.js" $([ $rc = 0 ] && echo PASS || echo FAIL) "$(tail -1 $OUT/test-hub.txt)"
node scripts/test-roles.js > "$OUT/test-roles.txt" 2>&1; rc=$?; res "REPO-test-roles.js" $([ $rc = 0 ] && echo PASS || echo FAIL) "$(tail -1 $OUT/test-roles.txt)"
python3 tests/package-audit.py > "$OUT/package-audit.txt" 2>&1; rc=$?; res "REPO-package-audit.py" $([ $rc = 0 ] && echo PASS || echo FAIL) "$(tail -1 $OUT/package-audit.txt)"

echo "════ الملخص: PASS=$PASS FAIL=$FAIL ════" | tee -a "$OUT/summary.txt"
[ "$FAIL" = 0 ]
