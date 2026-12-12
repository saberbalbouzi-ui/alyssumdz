# مصدَّر من run.sh (يُحمَّل بـ source): يستعمل PS PA PGBIN D PORT OUT HERE SQLDIR ودوال res/fp.
# ── 4أ) تراجع ناعم على قاعدة فيها بيانات الاختبارات ──────────────────────────────────────
fp > "$OUT/fp-before-soft.txt"
CNT_BEFORE=$($PS -c "select (select count(*) from saas_customers where tenant_managed)||'/'||(select count(*) from saas_site_events)||'/'||(select count(*) from saas_site_labels)||'/'||(select count(*) from saas_sites where lifecycle_managed)")
ALY_B=$(alyssum_core)
{ echo "begin;"; cat "$SQLDIR/tenancy-core-rollback.sql"; echo "commit;"; } > "$OUT/soft.sql"
$PS -f "$OUT/soft.sql" > "$OUT/soft.log" 2>&1; rc=$?
res "R1 التراجع الناعم ينفَّذ بلا خطأ" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -4 "$OUT/soft.log"
fp > "$OUT/fp-after-soft.txt"
# الدوال الثلاث تعود حرفياً (تعريف+صلاحيات) كما في fp-pre
OKF=PASS; for f in 'portal_request_site(' '_portal_customer(' '_saas_deadline('; do
  a=$(grep -F "fn|$f" "$OUT/fp-pre.txt"); b=$(grep -F "fn|$f" "$OUT/fp-after-soft.txt")
  [ -n "$a" ] && [ "$a" = "$b" ] || { OKF=FAIL; echo "DIFF $f"; }
done
res "R2 الدوال الثلاث المستبدَلة عادت حرفياً (تعريف+صلاحيات = قبل التطبيق)" "$OKF" ""
NEWFN=$($PS -c "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and ((p.proname like '\\_tenancy\\_%' and p.proname <> '_tenancy_events_immutable') or p.proname in ('portal_account','portal_rename_site','saas_touch_activity','portal_site_lifecycle','portal_restore_site','saas_site_set_obligations','saas_tenant_lifecycle_run','tenancy_resolve_label'))")
res "R3 كل دوال المستأجرين الجديدة أُسقطت (عدا دالة زناد سجل التدقيق: جدول السجل باقٍ فيبقى زنادُه)" "$([ "$NEWFN" = 0 ] && echo PASS || echo FAIL)" "left=$NEWFN"
CNT_AFTER=$($PS -c "select (select count(*) from saas_customers where tenant_managed)||'/'||(select count(*) from saas_site_events)||'/'||(select count(*) from saas_site_labels)||'/'||(select count(*) from saas_sites where lifecycle_managed)")
res "R4 البيانات محفوظة بعد التراجع الناعم (حسابات/أحداث/حجوزات/مواقع مُدارة)" "$([ "$CNT_BEFORE" = "$CNT_AFTER" ] && echo PASS || echo FAIL)" "$CNT_BEFORE -> $CNT_AFTER"
res "R5 أليسوم لم يتأثر بالتراجع الناعم" "$([ "$ALY_B" = "$(alyssum_core)" ] && echo PASS || echo FAIL)" ""
# الفروق المتبقية عن fp-pre يجب أن تكون إضافات فقط (أعمدة/جداول/فهارس/قيود/سياسات/زنادات) لا حذفاً ولا تعديلاً لما كان قائماً
$PS -c "select 1" >/dev/null
comm -23 "$OUT/fp-pre.txt" "$OUT/fp-after-soft.txt" | grep -vxF 'rls|saas_plans|false' > "$OUT/soft-missing.txt"   # الاستثناء الوحيد المقصود: RLS على saas_plans يبقى مفعَّلاً (مع سياسات قراءة عامة + مدير) — أمان لا يُسحَب
res "R6 لا شيء مما كان قائماً قبل التطبيق اختفى أو تغيّر بعد التراجع الناعم (الفرق إضافات فقط)" "$([ ! -s "$OUT/soft-missing.txt" ] && echo PASS || echo FAIL)" "$(wc -l < "$OUT/soft-missing.txt") سطراً"
[ -s "$OUT/soft-missing.txt" ] && head -8 "$OUT/soft-missing.txt" | cut -c1-200
# بوابة الحي القديمة تعمل بعد التراجع: مستخدم جديد، portal_request_site القديمة
$PS -c "insert into auth.users(id,email,email_confirmed_at) values ('99999999-9999-9999-9999-999999999999','rb-user@t.test',now())" >/dev/null
RB=$($PA -c "begin; set local role authenticated; select set_config('request.jwt.claim.sub','99999999-9999-9999-9999-999999999999',true), set_config('request.jwt.claim.role','authenticated',true), set_config('request.jwt.claim.email','rb-user@t.test',true); select (public.portal_request_site('Old Gate','old-gate','physical','platform',null))->>'ok'; commit;" 2>&1 | tail -3 | tr '\n' ' ')
res "R7 بوابة portal-core القديمة تعمل بعد التراجع (إنشاء طلب بعنوان)" "$(echo "$RB" | grep -q true && echo PASS || echo FAIL)" "$RB"
# ── 4ب) إعادة التطبيق بعد التراجع الناعم ────────────────────────────────────────
{ echo "begin; set local lock_timeout='5s';"; cat "$SQLDIR/tenancy-core.sql"; echo "commit;"; } > "$OUT/reapply.sql"
$PS -f "$OUT/reapply.sql" > "$OUT/reapply.log" 2>&1; rc=$?
res "R8 إعادة التطبيق بعد التراجع الناعم تنجح" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -4 "$OUT/reapply.log"
fp > "$OUT/fp-reapply.txt"
res "R9 بصمة المخطط بعد إعادة التطبيق = بصمة ما قبل التراجع (تماثل كامل)" "$(diff -q "$OUT/fp-before-soft.txt" "$OUT/fp-reapply.txt" >/dev/null && echo PASS || echo FAIL)" ""
diff "$OUT/fp-before-soft.txt" "$OUT/fp-reapply.txt" | head -6 | cut -c1-200
# ── 4ج) الحارس: التراجع الكامل يُرفض مع وجود بيانات مستأجرين ────────────────────────────────
{ echo "begin;"; cat "$SQLDIR/tenancy-core-rollback-hard.sql"; echo "commit;"; } > "$OUT/hard-guard.sql"
$PS -f "$OUT/hard-guard.sql" > "$OUT/hard-guard.log" 2>&1; rc=$?
fp > "$OUT/fp-after-guard.txt"
res "R10 التراجع الكامل يُرفض مع وجود بيانات مستأجرين ولا يترك أثراً" "$([ $rc -ne 0 ] && grep -q 'hard rollback refused' "$OUT/hard-guard.log" && diff -q "$OUT/fp-reapply.txt" "$OUT/fp-after-guard.txt" >/dev/null && echo PASS || echo FAIL)" "rc=$rc"
# ── 4د) على قاعدة نظيفة (بلا بيانات مستأجرين): تطبيق ثم تراجع كامل ⇒ المخطط حرفياً كما قبل ──────────────
$PGBIN/psql -h $D -p $PORT -X -q -U postgres -c "create database t2" >/dev/null
PS2="$PGBIN/psql -h $D -p $PORT -X -q -U postgres -d t2 -At -v ON_ERROR_STOP=1"
fp2() { $PS2 -f "$HERE/fingerprint.sql"; }
sed -E 's/create role [^;]*;//g' "$HERE/base-live.sql" | $PS2 -f - >/dev/null 2>"$OUT/fresh-base.err" && sed -E 's/create role [^;]*;//g' "$HERE/fidelity.sql" | $PS2 -f - >/dev/null 2>>"$OUT/fresh-base.err" && $PS2 -f "$SQLDIR/portal-core.sql" >/dev/null 2>>"$OUT/fresh-base.err" || { echo "FRESH BASE FAIL"; head -3 "$OUT/fresh-base.err"; }
fp2 > "$OUT/fp2-pre.txt"
{ echo "begin;"; cat "$SQLDIR/tenancy-core.sql"; echo "commit;"; } | $PS2 -f - > "$OUT/fresh-apply.log" 2>&1; rc1=$?
{ echo "begin;"; cat "$SQLDIR/tenancy-core-rollback-hard.sql"; echo "commit;"; } | $PS2 -f - > "$OUT/fresh-hard.log" 2>&1; rc2=$?
fp2 > "$OUT/fp2-after-hard.txt"
res "R11 قاعدة نظيفة: تطبيق ثم تراجع كامل بلا قوة (لا بيانات) ينجحان" "$([ $rc1 = 0 ] && [ $rc2 = 0 ] && echo PASS || echo FAIL)" "apply=$rc1 hard=$rc2"; [ $rc2 = 0 ] || tail -4 "$OUT/fresh-hard.log"
res "R12 قاعدة نظيفة: المخطط بعد التراجع الكامل مطابق حرفياً لما قبل التطبيق" "$(diff -q "$OUT/fp2-pre.txt" "$OUT/fp2-after-hard.txt" >/dev/null && echo PASS || echo FAIL)" "$(wc -l < "$OUT/fp2-pre.txt") سطراً"
diff "$OUT/fp2-pre.txt" "$OUT/fp2-after-hard.txt" | head -8 | cut -c1-220
# ── 4هـ) قاعدة الاختبارات الرئيسية: تراجع كامل مفروض (بقرار صريح) ⇒ المخطط حرفياً كما قبل أيضاً ──────────────
{ echo "begin; set local tenancy.force_hard_rollback='yes';"; cat "$SQLDIR/tenancy-core-rollback-hard.sql"; echo "commit;"; } > "$OUT/hard-force.sql"
$PS -f "$OUT/hard-force.sql" > "$OUT/hard-force.log" 2>&1; rc=$?
fp > "$OUT/fp-after-force.txt"
res "R13 تراجع كامل مفروض على قاعدة فيها بيانات مستأجرين ينجح" "$([ $rc = 0 ] && echo PASS || echo FAIL)" "rc=$rc"; [ $rc = 0 ] || tail -4 "$OUT/hard-force.log"
res "R14 المخطط بعد التراجع الكامل المفروض مطابق حرفياً لبصمة ما قبل التطبيق (fp-pre)" "$(diff -q "$OUT/fp-pre.txt" "$OUT/fp-after-force.txt" >/dev/null && echo PASS || echo FAIL)" ""
diff "$OUT/fp-pre.txt" "$OUT/fp-after-force.txt" | head -8 | cut -c1-220
res "R15 أليسوم بعد التراجع الكامل: صفوفه (الأعمدة القديمة) كما كانت" "$([ "$ALY_B" = "$(alyssum_core)" ] && echo PASS || echo FAIL)" ""
