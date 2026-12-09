-- ═══════════════════════════════════════════════════════════════════════════
-- portal-core-check.sql — فحص للقراءة فقط (SELECT على الكتالوج والعدّادات؛ لا يكتب شيئاً).
-- يُشغَّل مرتين بلا أي تعديل: قبل تطبيق portal-core.sql (خط الأساس) وبعده، ثم تُقارَن النتيجتان.
-- العمود ok_after: false قبل التطبيق = «لم يُطبَّق بعد» (متوقع)، ويجب أن يصير true في كل صف بعده (انظر APPLY-PLAN.md).
-- الصفوف بلا ok_after (null) معلوماتية: يجب أن تتطابق قبل/بعد (أعداد السجلات، بصمة saas_submit، الزنادات الأخرى، السياسات).
-- ═══════════════════════════════════════════════════════════════════════════
with
 tbl(t) as (values ('saas_customers'),('saas_sites'),('saas_tickets'),('saas_messages'),('saas_outbox'),('saas_ai_usage'),('saas_plans'),('saas_settings')),
 portal_fn(n, anon_ok, auth_ok) as (values
   ('portal_request_site',false,true),('portal_my_sites',false,true),('portal_cancel_request',false,true),('portal_my_tickets',false,true),
   ('portal_open_ticket',false,true),('portal_ticket_reply',false,true),('portal_workspace',false,true),('portal_site_open',false,true),
   ('saas_admin_link_owner',false,true),('_portal_stage',false,false),('_portal_customer',false,false),('_portal_uid',false,false)),
 watch_fn(n) as (values ('_saas_site_notify'),('saas_submit'),('saas_ai_charge'),('saas_lifecycle_run'),('is_saas_admin'),('_saas_queue'),('_saas_fill'),('_saas_deadline'),('_saas_site_bi'),('_saas_site_bu')),
 f as (select p.proname, count(*) n, md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::text)) h, bool_and(p.prosecdef) secdef,
              bool_or(has_function_privilege('anon', p.oid, 'execute')) anon_x, bool_or(has_function_privilege('authenticated', p.oid, 'execute')) auth_x
         from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname in (select n from portal_fn union select n from watch_fn) or p.proname like 'portal%') group by p.proname)
select '01 server' sec, 'version' item, version() val, null::boolean ok_after
union all select '01 server','current_user / session_user', current_user||' / '||session_user, null
union all select '01 server','long transactions (>1min, غير خاملة)', (select count(*)::text from pg_stat_activity where pid <> pg_backend_pid() and state <> 'idle' and xact_start < now() - interval '1 minute'), null
union all select '01 server','pg_cron', coalesce((select 'موجود' from pg_extension where extname='pg_cron'),'غير موجود'), null
-- 02 أعداد السجلات (يجب أن تتطابق قبل/بعد حرفياً)
union all select '02 rows', t, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I', t), false, true, '')))[1]::text, null from tbl where to_regclass('public.'||t) is not null
union all select '02 rows','auth.users', (select count(*)::text from auth.users), null
union all select '02 rows','saas_sites حسب الحالة', coalesce((select string_agg(status||'='||c, ' ' order by status) from (select status, count(*) c from public.saas_sites group by 1) q),'—'), null
union all select '02 rows','saas_customers مربوطة بمستخدم (owner_uid)', (select count(*) filter (where to_jsonb(c)->>'owner_uid' is not null)::text from public.saas_customers c), null
union all select '02 rows','saas_outbox حسب النوع', coalesce((select string_agg(kind||'='||c, ' ' order by kind) from (select kind, count(*) c from public.saas_outbox group by 1) q),'—'), null
-- 03 الأعمدة والقيود والفهرس الجديدة (ok_after = موجودة)
union all select '03 schema','عمود saas_customers.owner_uid', exists(select 1 from information_schema.columns where table_schema='public' and table_name='saas_customers' and column_name='owner_uid')::text, exists(select 1 from information_schema.columns where table_schema='public' and table_name='saas_customers' and column_name='owner_uid')
union all select '03 schema','عمود saas_tickets.opened_by', exists(select 1 from information_schema.columns where table_schema='public' and table_name='saas_tickets' and column_name='opened_by')::text, exists(select 1 from information_schema.columns where table_schema='public' and table_name='saas_tickets' and column_name='opened_by')
union all select '03 schema','قيد '||c, exists(select 1 from pg_constraint where conname=c)::text, exists(select 1 from pg_constraint where conname=c) from unnest(array['saas_customers_owner_uid_key','saas_customers_owner_uid_fkey','saas_tickets_opened_by_fkey']) c
union all select '03 schema','فهرس saas_tickets_opened_by_idx', (to_regclass('public.saas_tickets_opened_by_idx') is not null)::text, to_regclass('public.saas_tickets_opened_by_idx') is not null
-- 04 دوال البوابة والصلاحيات (ok_after = موجودة بنسخة واحدة، security definer، وصلاحيات anon/authenticated كما صُمِّمت)
union all select '04 portal fn', pf.n, coalesce('n='||f.n||' secdef='||f.secdef||' anon='||f.anon_x||' auth='||f.auth_x||' md5='||f.h,'غير موجودة'),
       coalesce(f.n=1 and (f.secdef or pf.n='_portal_stage') and f.anon_x=pf.anon_ok and f.auth_x=pf.auth_ok, false) from portal_fn pf left join f on f.proname=pf.n
union all select '04 portal fn','دوال portal% غير متوقعة', coalesce((select string_agg(proname,',') from f where proname like 'portal%' and proname not in (select n from portal_fn)),'لا شيء'), (select count(*)=0 from f where proname like 'portal%' and proname not in (select n from portal_fn))
-- 05 دوال قائمة تُراقَب: بصمتها تتغير فقط لـ _saas_site_notify؛ الباقي يجب أن يتطابق قبل/بعد
union all select '05 watched fn', w.n, coalesce('n='||f.n||' secdef='||f.secdef||' anon='||f.anon_x||' auth='||f.auth_x||' md5='||f.h,'غير موجودة'), null from watch_fn w left join f on f.proname=w.n
union all select '05 watched fn','_saas_site_notify يحوي حارس requested→deleted', coalesce((select (pg_get_functiondef(p.oid) like '%old.status = ''requested'' and new.status = ''deleted''%')::text from pg_proc p where p.proname='_saas_site_notify' and p.pronamespace='public'::regnamespace),'غير موجودة'),
       coalesce((select pg_get_functiondef(p.oid) like '%old.status = ''requested'' and new.status = ''deleted''%' from pg_proc p where p.proname='_saas_site_notify' and p.pronamespace='public'::regnamespace), false)
-- 06 الزنادات (يجب أن تتطابق قبل/بعد)
union all select '06 triggers', c.relname||'.'||t.tgname, 'enabled='||t.tgenabled::text||' fn='||t.tgfoid::regproc::text, null
  from pg_trigger t join pg_class c on c.oid=t.tgrelid where not t.tgisinternal and c.relnamespace='public'::regnamespace and c.relname like 'saas\_%'
-- 07 RLS والسياسات والمنح على الجداول (يجب أن تتطابق قبل/بعد)
union all select '07 rls', c.relname, 'rls='||c.relrowsecurity::text||' force='||c.relforcerowsecurity::text||' policies='||(select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname), null
  from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'saas\_%'
union all select '07 grants', c.relname, 'anon='||concat_ws('',case when has_table_privilege('anon',c.oid,'select') then 'S' end,case when has_table_privilege('anon',c.oid,'insert') then 'I' end,case when has_table_privilege('anon',c.oid,'update') then 'U' end,case when has_table_privilege('anon',c.oid,'delete') then 'D' end)
   ||' authenticated='||concat_ws('',case when has_table_privilege('authenticated',c.oid,'select') then 'S' end,case when has_table_privilege('authenticated',c.oid,'insert') then 'I' end,case when has_table_privilege('authenticated',c.oid,'update') then 'U' end,case when has_table_privilege('authenticated',c.oid,'delete') then 'D' end), null
  from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'saas\_%'
order by 1, 2;
