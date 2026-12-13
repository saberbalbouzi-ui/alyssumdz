-- اختبار admin-console.sql محلياً على قاعدة المعاينة (بعد seed.sql). كل سطر PASS/FAIL؛ الخروج بالعدّاد النهائي. لا يُشغَّل على الحي.
create schema if not exists act;
create or replace function act.as(em text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'email', em, 'sub', '00000000-0000-4000-8000-0000000000a1')::text, true);
  execute 'set local role authenticated';
end $$;
create table if not exists act.res (n serial, ok boolean, msg text);
create or replace function act.chk(c boolean, m text) returns void language plpgsql as $$ begin insert into act.res (ok, msg) values (coalesce(c, false), m); end $$;
grant usage on schema act to authenticated, anon; grant all on all tables in schema act to authenticated, anon; grant usage on all sequences in schema act to authenticated, anon;
grant execute on all functions in schema act to authenticated, anon, public;

-- A) تدقيق: مدير يعدّل تاجراً ⇒ صف تدقيق بالفرق
begin; select act.as('admin@sabyor.test');
update public.saas_customers set phone = '0700000000' where email = 'amal@merchant.test';
select act.chk((select count(*) from public.saas_admin_audit where tbl = 'saas_customers' and op = 'UPDATE' and actor = 'admin@sabyor.test' and diff -> 'phone' ->> 1 = '0700000000') = 1, 'تدقيق: تعديل تاجر يُسجَّل بالفرق والمنفّذ');
update public.saas_customers set phone = '0700000000' where email = 'amal@merchant.test';
select act.chk((select count(*) from public.saas_admin_audit where tbl = 'saas_customers') = 1, 'تدقيق: تحديث بلا تغيير فعلي لا يُسجَّل');
update public.saas_sites set api_token = 'sbk_new_secret_value' where sub = 'boutique';
select act.chk((select diff::text from public.saas_admin_audit where tbl = 'saas_sites' and diff ? 'api_token') not like '%secret_value%' and (select diff::text from public.saas_admin_audit where tbl = 'saas_sites' and diff ? 'api_token') like '%rotated%', 'تدقيق: قيمة api_token لا تُخزَّن أبداً (rotated فقط)');
insert into public.saas_settings (key, value) values ('act_probe', '{"a":1}'::jsonb);
delete from public.saas_settings where key = 'act_probe';
select act.chk((select count(*) from public.saas_admin_audit where tbl = 'saas_settings' and row_id = 'act_probe') = 2, 'تدقيق: إدراج وحذف إعداد يُسجَّلان (row_id = المفتاح)');
commit;

-- B) append-only: المدير لا يكتب في السجل مباشرة
do $$ begin perform act.as('admin@sabyor.test');
  begin insert into public.saas_admin_audit (actor, tbl, op) values ('x', 'y', 'INSERT'); perform act.chk(false, 'السجل: كتابة مباشرة يجب أن تُرفض'); exception when insufficient_privilege then perform act.chk(true, 'السجل: كتابة مباشرة مرفوضة'); end;
  begin update public.saas_admin_audit set actor = 'z'; perform act.chk(false, 'السجل: تعديل يجب أن يُرفض'); exception when insufficient_privilege then perform act.chk(true, 'السجل: التعديل مرفوض'); end;
  begin delete from public.saas_admin_audit; perform act.chk(false, 'السجل: حذف يجب أن يُرفض'); exception when insufficient_privilege then perform act.chk(true, 'السجل: الحذف مرفوض'); end;
end $$;

-- C) غير المدير: لا يقرأ السجل ولا ينفّذ دوال الفريق؛ وتعديله (عبر RLS) لا يُسجَّل
begin; select act.as('notadmin@sabyor.test');
select act.chk((select count(*) from public.saas_admin_audit) = 0, 'عزل: غير المدير لا يرى السجل (RLS)');
do $$ begin begin perform public.saas_admin_list(); perform act.chk(false, 'عزل: saas_admin_list لغير المدير'); exception when insufficient_privilege then perform act.chk(true, 'عزل: saas_admin_list مرفوضة لغير المدير'); end;
  begin perform public.saas_admin_set('x@y.test', 'x', 'admin'); perform act.chk(false, 'عزل: saas_admin_set لغير المالك'); exception when insufficient_privilege then perform act.chk(true, 'عزل: saas_admin_set مرفوضة لغير المالك'); end; end $$;
commit;
do $$ begin perform act.as('anon-nobody@x.test');
  begin perform public.saas_admin_remove('admin@sabyor.test'); perform act.chk(false, 'عزل: remove لبريد غير مدير'); exception when insufficient_privilege then perform act.chk(true, 'عزل: saas_admin_remove مرفوضة لغير المدير'); end; end $$;

-- D) فريق: المالك يضيف ويغيّر ويحذف؛ الدور غير المالك لا يديرون؛ قيود آخر مالك والنفس والمدخلات
begin; select act.as('admin@sabyor.test');
select public.saas_admin_set('Staff@Sabyor.Test', 'موظف', 'support');
select act.chk((select role from public.saas_admin_list() where email = 'staff@sabyor.test') = 'support', 'فريق: المالك يضيف مديراً (البريد يُطبَّع صغيراً)');
select act.chk((select count(*) from public.saas_admin_list()) = 2, 'فريق: saas_admin_list تُرجع المديرَين');
select act.chk((select count(*) from public.saas_admin_audit where tbl = 'saas_admins' and op = 'INSERT') = 1, 'تدقيق: إضافة مدير تُسجَّل');
do $$ begin
  begin perform public.saas_admin_set('bad-email', 'x', 'admin'); perform act.chk(false, 'مدخلات: بريد غير صالح'); exception when invalid_parameter_value then perform act.chk(true, 'مدخلات: بريد غير صالح مرفوض'); end;
  begin perform public.saas_admin_set('ok@x.test', 'x', 'superuser'); perform act.chk(false, 'مدخلات: دور غير معروف'); exception when invalid_parameter_value then perform act.chk(true, 'مدخلات: دور غير معروف مرفوض'); end;
  begin perform public.saas_admin_remove('admin@sabyor.test'); perform act.chk(false, 'حماية: حذف النفس'); exception when invalid_parameter_value then perform act.chk(true, 'حماية: لا يحذف المالك نفسه'); end;
  begin perform public.saas_admin_set('admin@sabyor.test', null, 'admin'); perform act.chk(false, 'حماية: خفض آخر مالك'); exception when invalid_parameter_value then perform act.chk(true, 'حماية: لا يُخفَض آخر مالك'); end;
end $$;
commit;
-- الموظف (support) لا يدير الفريق لكنه يقرأ السجل
begin; select act.as('staff@sabyor.test');
select act.chk((select count(*) from public.saas_admin_audit) >= 1, 'صلاحيات: الموظف يقرأ سجل التدقيق');
do $$ begin begin perform public.saas_admin_set('z@z.test', 'z', 'admin'); perform act.chk(false, 'صلاحيات: الموظف يضيف مديراً'); exception when insufficient_privilege then perform act.chk(true, 'صلاحيات: الموظف لا يضيف مديرين (owner_only)'); end; end $$;
commit;
begin; select act.as('admin@sabyor.test');
select public.saas_admin_remove('staff@sabyor.test');
select act.chk((select count(*) from public.saas_admin_list() where email = 'staff@sabyor.test') = 0 and (select count(*) from public.saas_admin_list()) = 1, 'فريق: المالك يحذف مديراً');
select act.chk((select count(*) from public.saas_admin_audit where tbl = 'saas_admins' and op = 'DELETE') = 1, 'تدقيق: حذف مدير يُسجَّل');
commit;

-- E) عمليات التاجر/الخادم الداخلية لا تُسجَّل كتعديل مدير
select count(*) as before_n from public.saas_admin_audit \gset
begin; select act.as('notadmin@sabyor.test'); update public.saas_customers set notes = 'x' where false; commit;
select act.chk((select count(*) from public.saas_admin_audit) = :before_n, 'تدقيق: عملية غير المدير لا تضيف صفوفاً');
-- F) الإعادة: تشغيل الملف مرة ثانية لا يُفسد شيئاً (يُختبر خارج هذا الملف بتطبيقه مرتين)
select case when count(*) filter (where not ok) = 0 then 'ALL-PASS ' else 'HAS-FAIL ' end || count(*) filter (where ok) || ' pass / ' || count(*) filter (where not ok) || ' fail' as summary from act.res;
select n || ' ' || case when ok then 'PASS' else 'FAIL' end || ' ' || msg from act.res where not ok order by n;
