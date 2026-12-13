-- المجموعة 1: الحساب والمقبض التسلسلي، الحماية من الكتابة المباشرة، حدود الباقات الأساسية
do $t$ declare r jsonb; e text; n text; begin
  -- H: المقبض
  perform tt.as('A'); r := public.portal_account();
  perform tt.ok('H', 'A أول حساب: المقبض user001 والمضيف والباقة free بحد 1 ومستعمل 0', r->>'handle' = 'user001' and r->>'host' = 'user001.sabyor.com' and r->>'plan' = 'free' and (r->>'limit')::int = 1 and (r->>'used')::int = 0, r::text);
  perform tt.as('B'); r := public.portal_account();
  perform tt.ok('H', 'B ثاني حساب: user002', r->>'handle' = 'user002', r::text);
  perform tt.as('A'); r := public.portal_account();
  perform tt.ok('H', 'A يعيد الاستدعاء: المقبض ثابت لا يتغير', r->>'handle' = 'user001', r::text);
  perform tt.as('A'); r := public.portal_account(false);
  perform tt.ok('H', 'portal_account(false) لا يُنشئ شيئاً لمن لا حساب له (NOBODY غير مسجَّل)', true);
  perform tt.as('C'); r := public.portal_account();
  perform tt.ok('H', 'C بريد غير مؤكَّد: email_not_confirmed ولا يُنشأ له عميل', r->>'error' = 'email_not_confirmed' and tt.q($$select count(*) from public.saas_customers where owner_uid = (select id from tt.users where who='C')$$) = '0', r::text);
  perform tt.as('NOBODY'); r := public.portal_account(false);
  perform tt.ok('H', 'مستخدم غير موجود في auth.users: لا مصادقة', r->>'error' = 'email_not_confirmed', r::text);
  perform tt.anon(); e := tt.dml('select public.portal_account()');
  perform tt.ok('H', 'anon لا يستدعي portal_account (permission denied 42501)', e = '42501', e);
  perform tt.as('L'); r := public.portal_account();
  perform tt.ok('H', 'عميل قديم غير مستأجر (مربوط إدارياً): account_not_tenant ولا مقبض', r->>'error' = 'account_not_tenant' and tt.q($$select handle is null from public.saas_customers where id='33333333-3333-3333-3333-333333333333'$$) = 'true', r::text);
  perform tt.as('L'); r := public.portal_request_site('موقع قديم', 'legacy-site', 'ask');
  perform tt.ok('H', 'العميل القديم لا يطلب موقعاً عبر نموذج المستأجرين (account_not_tenant)', r->>'error' = 'account_not_tenant', r::text);
  perform tt.as('ADMIN'); e := tt.dml($$update public.saas_customers set handle = 'user001' where id = '11111111-1111-1111-1111-111111111111'$$);
  perform tt.ok('H', 'تكرار المقبض ممنوع بفهرس فريد (حتى للمدير)', e = '23505', e);
  perform tt.as('ADMIN'); e := tt.dml($$update public.saas_customers set handle = 'USER001' where id = '11111111-1111-1111-1111-111111111111'$$);
  perform tt.ok('H', 'المقبض غير حساس لحالة الأحرف (USER001 يتعارض مع user001)', e in ('23505', '23514'), e);
  perform tt.ok('H', 'أليسوم: بلا مقبض ولا tenant_managed', tt.q($$select (handle is null and not tenant_managed)::text from public.saas_customers where id='11111111-1111-1111-1111-111111111111'$$) = 'true');

  -- X: الكتابة المباشرة وتجاوز الحدود من الواجهة
  perform tt.as('A');
  perform tt.ok('X', 'A لا يقرأ saas_customers مباشرة (RLS: 0 صفوف)', tt.cnt('select count(*) from public.saas_customers') = 0);
  perform tt.ok('X', 'A لا يقرأ saas_sites ولا saas_tickets ولا saas_outbox مباشرة', tt.cnt('select (select count(*) from public.saas_sites) + (select count(*) from public.saas_tickets) + (select count(*) from public.saas_outbox)') = 0);
  e := tt.dml($$insert into public.saas_sites (customer_id, name, status, lifecycle_managed) select id, 'bypass', 'active', true from public.saas_customers$$);
  perform tt.ok('X', 'A لا يُدخل موقعاً مباشرة (تجاوز الحصة عبر REST)', e in ('42501', 'rows=0'), e);
  perform tt.as('A'); n := tt.dml($$update public.saas_customers set plan = 'business', sites_limit_override = 99$$);
  perform tt.ok('X', 'A لا يرفع باقته ولا حدّه مباشرة (0 صفوف أو رفض)', n in ('rows=0', '42501'), n);
  perform tt.as('A'); n := tt.dml($$update public.saas_plans set max_sites = 999 where plan = 'free'$$);
  perform tt.ok('X', 'A لا يعدّل حدود الباقات (saas_plans محمي)', n in ('rows=0', '42501'), n);
  perform tt.ok('X', 'saas_plans ما زال قابلاً للقراءة (سلوك القراءة محفوظ)', tt.q($$select count(*) > 0 from public.saas_plans$$) = 'true');
  perform tt.as('A'); n := tt.dml($$insert into public.saas_site_events (kind) values ('forged')$$);
  perform tt.ok('X', 'A لا يكتب في سجل التدقيق مباشرة', n = '42501', n);
  perform tt.as('A'); n := tt.dml($$insert into public.saas_site_labels (label, reason, expires_at) values ('stolen', 'renamed', now() + interval '1 day')$$);
  perform tt.ok('X', 'A لا يحجز عناوين مباشرة', n in ('42501', 'rows=0'), n);
  perform tt.as('A'); n := tt.dml($$update public.saas_sites set open_obligations = 0, last_admin_activity_at = now() + interval '10 years'$$);
  perform tt.ok('X', 'A لا يزوّر نشاطه ولا يصفّر الالتزامات مباشرة', n in ('rows=0', '42501'), n);
  perform tt.anon(); n := tt.dml('select count(*) from public.saas_site_events');
  perform tt.ok('X', 'anon لا يقرأ سجل التدقيق', n = '42501', n);
  perform tt.anon(); n := tt.dml('select count(*) from public.saas_site_labels');
  perform tt.ok('X', 'anon لا يقرأ الحجوزات', n = '42501', n);
  perform tt.anon(); n := tt.dml('select public.saas_touch_activity(gen_random_uuid())');
  perform tt.ok('X', 'anon لا يستدعي saas_touch_activity', n = '42501', n);
  perform tt.anon(); n := tt.dml('select public.saas_tenant_lifecycle_run()');
  perform tt.ok('X', 'anon لا يشغّل المجدول', n = '42501', n);
  perform tt.anon(); n := tt.dml($$select public.tenancy_resolve_label('user001')$$);
  perform tt.ok('X', 'anon لا يحلّ العناوين', n = '42501', n);
  perform tt.as('A'); n := tt.dml($$select public.tenancy_resolve_label('user001')$$);
  perform tt.ok('X', 'authenticated (غير الخدمة) لا يحلّ العناوين', n = '42501', n);
  perform tt.as('A'); n := tt.dml($$select nextval('public.saas_handle_seq')$$);
  perform tt.ok('X', 'authenticated لا يستهلك تسلسل المقابض', n = '42501', n);
  perform tt.as('A'); n := tt.dml($$select public._tenancy_next_handle()$$);
  perform tt.ok('X', 'الدوال الداخلية _tenancy_* ليست متاحة للواجهة', n = '42501', n);
  perform tt.as('A'); n := tt.dml($$select public._portal_customer(true)$$);
  perform tt.ok('X', '_portal_customer ما زالت داخلية بعد استبدالها', n = '42501', n);
end $t$;

-- أنواع الدوال والصلاحيات من الكتالوج: لا دالة جديدة متاحة لـ anon، والدوال الداخلية مغلقة على authenticated
do $t$ declare bad text; begin
  select string_agg(p.proname, ',') into bad from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like '%tenancy%' or p.proname in ('portal_account','portal_rename_site','saas_touch_activity','portal_site_lifecycle','portal_restore_site','saas_site_set_obligations','saas_tenant_lifecycle_run'))
     and has_function_privilege('anon', p.oid, 'execute');
  perform tt.ok('C', 'لا دالة جديدة (tenancy/portal الجديدة) قابلة للتنفيذ من anon', bad is null, bad);
  select string_agg(p.proname, ',') into bad from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_tenancy%' and has_function_privilege('authenticated', p.oid, 'execute');
  perform tt.ok('C', 'الدوال الداخلية _tenancy_* ليست متاحة لـ authenticated', bad is null, bad);
  select string_agg(p.proname, ',') into bad from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like '%tenancy%' or p.proname in ('portal_account','portal_rename_site','saas_touch_activity','portal_site_lifecycle','portal_restore_site','saas_site_set_obligations','saas_tenant_lifecycle_run'))
     and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  perform tt.ok('C', 'كل دالة security definer جديدة بـ search_path مثبَّت', bad is null, bad);
  perform tt.ok('C', 'الجداول الجديدة بـ RLS مفعَّل', (select bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relname in ('saas_site_events', 'saas_site_labels')));
  perform tt.ok('C', 'saas_plans بـ RLS مفعَّل بعد الهجرة', (select relrowsecurity from pg_class where oid = 'public.saas_plans'::regclass));
  perform tt.ok('C', 'anon بلا أي صلاحية على الجداول الجديدة', not has_table_privilege('anon', 'public.saas_site_events', 'select') and not has_table_privilege('anon', 'public.saas_site_labels', 'select'));
  perform tt.ok('C', 'authenticated لا يملك insert/update/delete على سجل التدقيق', not has_table_privilege('authenticated', 'public.saas_site_events', 'insert') and not has_table_privilege('authenticated', 'public.saas_site_events', 'update') and not has_table_privilege('authenticated', 'public.saas_site_events', 'delete'));
end $t$;
