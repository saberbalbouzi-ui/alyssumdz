-- web-kind-preflight.sql — قراءة فقط (SELECT على الكتالوج؛ لا كتابة ولا DDL ولا لمس لبيانات الجداول عدا عدّ).
-- يُشغَّل على القاعدة المستهدفة قبل web-kind.sql وبعده ليُثبت: هل الشرط المتوقع موجود مرة واحدة بالضبط، وما سمات الدالتين
-- (security definer، search_path، المنح) كي يطابقها التطبيق. صف VERDICT: READY | ALREADY_APPLIED | BLOCKED.
-- احفظ مخرجات صفوف PREIMAGE قبل التطبيق: هي التعريف الأصلي الكامل للدالتين (نسخة احتياطية منطقية تسمح بالاستعادة الحرفية).
begin read only;      -- معاملة قراءة فقط فعلية: أي كتابة تفشل
with f as (
  select p.proname, p.oid, pg_get_functiondef(p.oid) d,
         $q$if kd not in ('physical', 'digital', 'ask') then$q$ as old_c, $q$if kd not in ('physical', 'digital', 'ask', 'web') then$q$ as new_c
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_request_site'
     and pg_get_function_identity_arguments(p.oid) = 'p_name text, p_sub text, p_kind text, p_mode text, p_domain text'
  union all
  select p.proname, p.oid, pg_get_functiondef(p.oid),
         $q$'kind', case when tk.skind in ('physical', 'digital') then tk.skind end,$q$, $q$'kind', case when tk.skind in ('physical', 'digital', 'web') then tk.skind end,$q$
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_workspace' and pg_get_function_identity_arguments(p.oid) = ''
), c as (
  select proname, oid, d, (length(d) - length(replace(d, old_c, ''))) / nullif(length(old_c), 0) as n_old, (length(d) - length(replace(d, new_c, ''))) / nullif(length(new_c), 0) as n_new from f
)
select 'ENV|server_version='||current_setting('server_version')||'|db='||current_database()||'|user='||current_user||'|read_only='||current_setting('transaction_read_only')
union all select 'FN|'||proname||'|n_old='||n_old||'|n_new='||n_new||'|md5='||md5(d)||'|secdef='||(select prosecdef from pg_proc where oid = c.oid)
   ||'|config='||coalesce((select array_to_string(proconfig, ',') from pg_proc where oid = c.oid), '')
   ||'|owner='||(select pg_get_userbyid(proowner) from pg_proc where oid = c.oid)
   ||'|anon_exec='||has_function_privilege('anon', c.oid, 'execute')||'|auth_exec='||has_function_privilege('authenticated', c.oid, 'execute') from c
union all select 'DATA|web_tickets='||(select count(*) from public.saas_tickets where payload -> 'new' ->> 'kind' = 'web')||'|site_create_total='||(select count(*) from public.saas_tickets where kind = 'site_create')
union all select 'VERDICT|'||case when (select count(*) from c) <> 2 then 'BLOCKED|function_missing'
  when (select bool_and(n_old = 1 and n_new = 0) from c) then 'READY'
  when (select bool_and(n_old = 0 and n_new = 1) from c) then 'ALREADY_APPLIED'
  else 'BLOCKED|unexpected_definition' end
union all select 'PREIMAGE|'||proname||'|'||replace(d, E'\n', E'\n  ') from c
order by 1;
rollback;
