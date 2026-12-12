-- ═══════════════════════════════════════════════════════════════════════════
-- tenancy-core-check.sql — فحص للقراءة فقط (SELECT على الكتالوج والعدّادات؛ لا يكتب شيئاً).
-- يُشغَّل بلا أي تعديل: قبل تطبيق tenancy-core.sql (خط الأساس + فحوص ما قبل التطبيق 00) وبعده، ثم تُقارَن النتيجتان.
-- ok_after: false قبل التطبيق = «لم يُطبَّق بعد» (متوقع)، ويجب أن يصير true في كل صف بعده. null = معلوماتي: يجب أن يتطابق قبل/بعد.
-- صفوف 00 preflight: ok_after هنا = «آمن للتطبيق»؛ أي false فيها يوقف التطبيق.
-- ═══════════════════════════════════════════════════════════════════════════
with
 tbl(t) as (values ('saas_customers'),('saas_sites'),('saas_tickets'),('saas_messages'),('saas_outbox'),('saas_plans'),('saas_settings')),
 new_fn(n, anon_ok, auth_ok) as (values
   ('portal_account',false,true),('portal_rename_site',false,true),('saas_touch_activity',false,true),('portal_site_lifecycle',false,true),
   ('portal_restore_site',false,true),('saas_site_set_obligations',false,true),('saas_tenant_lifecycle_run',false,true),('tenancy_resolve_label',false,false),
   ('_tenancy_cfg',false,false),('_tenancy_next_handle',false,false),('_tenancy_addr_format',false,false),('_tenancy_addr_taken',false,false),
   ('_tenancy_event',false,false),('_tenancy_site_limit',false,false),('_tenancy_state',false,false),('_tenancy_events_immutable',false,false)),
 watch_fn(n) as (values ('saas_submit'),('_saas_site_notify'),('saas_lifecycle_run'),('saas_site_ping'),('is_saas_admin'),('_saas_queue'),('_saas_fill'),('_saas_site_bi'),('_saas_site_bu'),
   ('portal_request_site'),('_portal_customer'),('_saas_deadline'),('portal_my_sites'),('portal_workspace'),('portal_site_open'),('saas_admin_link_owner')),
 f as (select p.proname, count(*) n, md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::text)) h, bool_and(p.prosecdef) secdef,
              bool_or(has_function_privilege('anon', p.oid, 'execute')) anon_x, bool_or(has_function_privilege('authenticated', p.oid, 'execute')) auth_x
         from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname in (select n from new_fn union select n from watch_fn) or p.proname like '\_tenancy\_%') group by p.proname),
 hascol(t, c) as (values ('saas_customers','handle'),('saas_customers','tenant_managed'),('saas_customers','sites_limit_override'),('saas_plans','max_sites'),
   ('saas_sites','lifecycle_managed'),('saas_sites','last_admin_activity_at'),('saas_sites','inactivity_notice_at'),('saas_sites','final_warning_at'),
   ('saas_sites','delete_eligible_at'),('saas_sites','archived_at'),('saas_sites','blocked_notified_at'),('saas_sites','open_obligations'))
select '00 preflight' sec, 'saas_customers.owner_uid موجود (portal-core مطبَّق)' item, exists(select 1 from information_schema.columns where table_schema='public' and table_name='saas_customers' and column_name='owner_uid')::text val,
       exists(select 1 from information_schema.columns where table_schema='public' and table_name='saas_customers' and column_name='owner_uid') ok_after
union all select '00 preflight','دالة portal_request_site الحالية بنسخة portal-core (تحوي _portal_customer)', coalesce((select (pg_get_functiondef(p.oid) like '%_portal_customer%')::text from pg_proc p where p.proname='portal_request_site' and p.pronamespace='public'::regnamespace limit 1),'غير موجودة'),
       coalesce((select pg_get_functiondef(p.oid) like '%_portal_customer%' or pg_get_functiondef(p.oid) like '%_tenancy_%' from pg_proc p where p.proname='portal_request_site' and p.pronamespace='public'::regnamespace limit 1), false)
union all select '00 preflight','نطاقات مستقلة مكرّرة بين مواقع غير محذوفة (يجب 0)', (select count(*)::text from (select lower(domain) from public.saas_sites where domain is not null and status<>'deleted' group by 1 having count(*)>1) q), (select count(*)=0 from (select lower(domain) from public.saas_sites where domain is not null and status<>'deleted' group by 1 having count(*)>1) q)
union all select '00 preflight','عملاء مربوطون بمستخدم (owner_uid) — يجب ألا يُعامَلوا كمستأجرين', (select count(*)::text from public.saas_customers where owner_uid is not null), null
union all select '00 preflight','RLS على saas_plans (الحالة الحالية)', (select relrowsecurity::text from pg_class where oid='public.saas_plans'::regclass), null
union all select '00 preflight','مفتاحا القوالب inactive_* غير موجودين مسبقاً (وإلا يحافظ عليهما التطبيق ويحذفهما التراجع)', (select count(*)::text from public.saas_settings s where s.key='templates' and (s.value ? 'inactive_notice' or s.value ? 'inactive_final')), null
union all select '00 preflight','مفتاح الإعداد tenancy (الحالة الحالية)', (select count(*)::text from public.saas_settings where key='tenancy'), null
union all select '00 preflight','pg_cron مفعّل (المجدول يحتاج تشغيلاً خارجياً أو pg_cron)', coalesce((select 'موجود' from pg_extension where extname='pg_cron'),'غير موجود'), null
-- 01 الخادم
union all select '01 server','version', version(), null
union all select '01 server','current_user / session_user', current_user||' / '||session_user, null
union all select '01 server','long transactions (>1min، غير خاملة)', (select count(*)::text from pg_stat_activity where pid <> pg_backend_pid() and state <> 'idle' and xact_start < now() - interval '1 minute'), null
-- 02 أعداد السجلات (يجب أن تتطابق قبل/بعد حرفياً، عدا الجداول الجديدة)
union all select '02 rows', t, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I', t), false, true, '')))[1]::text, null from tbl where to_regclass('public.'||t) is not null
union all select '02 rows','auth.users', (select count(*)::text from auth.users), null
union all select '02 rows','saas_sites حسب الحالة', coalesce((select string_agg(status||'='||c, ' ' order by status) from (select status, count(*) c from public.saas_sites group by 1) q),'—'), null
union all select '02 rows','saas_outbox حسب النوع', coalesce((select string_agg(kind||'='||c, ' ' order by kind) from (select kind, count(*) c from public.saas_outbox group by 1) q),'—'), null
union all select '02 rows','saas_plans (خطة=حد)', coalesce((select string_agg(plan||'='||coalesce((to_jsonb(p)->>'max_sites'),'-'), ' ' order by plan) from public.saas_plans p),'—'), null
-- 03 المخطط الجديد (ok_after = موجود)
union all select '03 schema','عمود '||t||'.'||c, exists(select 1 from information_schema.columns where table_schema='public' and table_name=h.t and column_name=h.c)::text,
       exists(select 1 from information_schema.columns where table_schema='public' and table_name=h.t and column_name=h.c) from hascol h
union all select '03 schema','فهرس/قيد '||i, (to_regclass('public.'||i) is not null)::text, to_regclass('public.'||i) is not null from unnest(array['saas_customers_handle_uq','saas_sites_default_site_uq','saas_sites_domain_uq','saas_sites_lifecycle_idx']) i
union all select '03 schema','جدول '||t, (to_regclass('public.'||t) is not null)::text, to_regclass('public.'||t) is not null from unnest(array['saas_site_labels','saas_site_events']) t
union all select '03 schema','تسلسل saas_handle_seq', (to_regclass('public.saas_handle_seq') is not null)::text, to_regclass('public.saas_handle_seq') is not null
union all select '03 schema','RLS مفعّل على saas_plans / saas_site_events / saas_site_labels', coalesce((select string_agg(relname||'='||relrowsecurity, ' ' order by relname) from pg_class where relnamespace='public'::regnamespace and relname in ('saas_plans','saas_site_events','saas_site_labels')),'—'),
       (select count(*)=3 and bool_and(relrowsecurity) from pg_class where relnamespace='public'::regnamespace and relname in ('saas_plans','saas_site_events','saas_site_labels'))
union all select '03 schema','زناد منع تعديل/حذف سجل التدقيق', (exists(select 1 from pg_trigger where tgname='saas_site_events_immutable' and not tgisinternal))::text, exists(select 1 from pg_trigger where tgname='saas_site_events_immutable' and not tgisinternal)
union all select '03 schema','الحدود: free/starter/pro/business مضبوطة (1/3/10/25) وenterprise فارغ', coalesce((select string_agg(plan||'='||coalesce(to_jsonb(p)->>'max_sites','-'), ' ' order by plan) from public.saas_plans p where plan in ('free','starter','pro','business','enterprise')),'—'),
       coalesce((select bool_and(case plan when 'free' then (to_jsonb(p)->>'max_sites')='1' when 'starter' then (to_jsonb(p)->>'max_sites')='3' when 'pro' then (to_jsonb(p)->>'max_sites')='10' when 'business' then (to_jsonb(p)->>'max_sites')='25' else (to_jsonb(p)->>'max_sites') is null end) and count(*)=5 from public.saas_plans p where plan in ('free','starter','pro','business','enterprise')), false)
union all select '03 schema','saas_settings.tenancy موجود بنوافذ 30/14/3', coalesce((select value::text from public.saas_settings where key='tenancy'),'غير موجود'),
       coalesce((select (value->>'inactive_days')='30' and (value->>'grace_days')='14' and (value->>'final_warn_days')='3' from public.saas_settings where key='tenancy'), false)
-- 04 الدوال الجديدة وصلاحياتها (ok_after = بنسخة واحدة، security definer، وصلاحيات anon/authenticated كما صُمِّمت). saas_site_set_obligations وsaas_tenant_lifecycle_run ممنوحتان لـauthenticated لكن بفحص مدير/خدمة داخلي (يرفضهما التاجر بـ42501)
union all select '04 new fn', nf.n, coalesce('n='||f.n||' secdef='||f.secdef||' anon='||f.anon_x||' auth='||f.auth_x||' md5='||f.h,'غير موجودة'),
       coalesce(f.n=1 and f.anon_x=nf.anon_ok and f.auth_x=nf.auth_ok and (f.secdef or nf.n in ('_tenancy_events_immutable','_tenancy_cfg','_tenancy_next_handle','_tenancy_addr_format','_tenancy_addr_taken','_tenancy_site_limit','_tenancy_state')), false) from new_fn nf left join f on f.proname=nf.n
union all select '04 new fn','دوال tenancy/_tenancy_ غير متوقعة', coalesce((select string_agg(proname,',') from f where proname like '\_tenancy\_%' and proname not in (select n from new_fn)),'لا شيء'), (select count(*)=0 from f where proname like '\_tenancy\_%' and proname not in (select n from new_fn))
-- 05 دوال قائمة تُراقَب: saas_submit/_saas_site_notify/saas_lifecycle_run... يجب أن تتطابق بصماتها قبل/بعد؛ الثلاث المُستبدَلة (portal_request_site/_portal_customer/_saas_deadline) تتغير بالتصميم
union all select '05 watched fn', w.n, coalesce('n='||f.n||' secdef='||f.secdef||' anon='||f.anon_x||' auth='||f.auth_x||' md5='||f.h,'غير موجودة'), null from watch_fn w left join f on f.proname=w.n
union all select '05 watched fn','portal_request_site الجديدة تحوي حد الباقات', coalesce((select (pg_get_functiondef(p.oid) like '%site_limit_reached%')::text from pg_proc p where p.proname='portal_request_site' and p.pronamespace='public'::regnamespace limit 1),'غير موجودة'),
       coalesce((select pg_get_functiondef(p.oid) like '%site_limit_reached%' from pg_proc p where p.proname='portal_request_site' and p.pronamespace='public'::regnamespace limit 1), false)
-- 06 أليسوم لم يدخل نموذج المستأجرين (ok_after = لا صف أليسوم مُدار)
union all select '06 alyssum','عملاء/مواقع مُدارة (tenant_managed/lifecycle_managed) — يجب 0 قبل أول تاجر حقيقي', (select (select count(*) from public.saas_customers c where to_jsonb(c)->>'tenant_managed' = 'true')||'/'||(select count(*) from public.saas_sites s where to_jsonb(s)->>'lifecycle_managed' = 'true')), null
union all select '06 alyssum','أحداث تدقيق مرتبطة بعملاء غير مُدارين (يجب 0؛ يظهر الصف بعد التطبيق فقط)', (xpath('/row/c/text()', query_to_xml('select count(*) c from public.saas_site_events e join public.saas_customers c on c.id=e.customer_id where not c.tenant_managed', false, true, '')))[1]::text, null from (select 1) x where to_regclass('public.saas_site_events') is not null
order by 1, 2;
