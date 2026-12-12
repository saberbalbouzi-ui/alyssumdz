-- بصمة المخطط العام (اسم|قيمة): أعمدة، دوال (تعريف+صلاحيات)، فهارس، قيود، زنادات، سياسات، RLS، منح الجداول
select 'col|'||table_name||'.'||column_name||'|'||data_type||'|'||is_nullable||'|'||coalesce(column_default,'') from information_schema.columns where table_schema='public' and table_name like 'saas\_%'
union all select 'fn|'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')|'||md5(pg_get_functiondef(p.oid))||'|secdef='||p.prosecdef||'|anon='||has_function_privilege('anon',p.oid,'execute')||'|auth='||has_function_privilege('authenticated',p.oid,'execute') from pg_proc p where p.pronamespace='public'::regnamespace
union all select 'idx|'||indexdef from pg_indexes where schemaname='public' and tablename like 'saas\_%'
union all select 'con|'||conrelid::regclass||'|'||conname||'|'||pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace
union all select 'trg|'||c.relname||'|'||t.tgname||'|'||pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where not t.tgisinternal and c.relnamespace='public'::regnamespace
union all select 'pol|'||tablename||'|'||policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,'')||'|'||coalesce(with_check,'') from pg_policies where schemaname='public'
union all select 'rls|'||relname||'|'||relrowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r'
union all select 'grant|'||c.relname||'|'||r.rolname||'|'||concat_ws('',case when has_table_privilege(r.rolname,c.oid,'select') then 'S' end,case when has_table_privilege(r.rolname,c.oid,'insert') then 'I' end,case when has_table_privilege(r.rolname,c.oid,'update') then 'U' end,case when has_table_privilege(r.rolname,c.oid,'delete') then 'D' end) from pg_class c cross join (select rolname from pg_roles where rolname in ('anon','authenticated')) r where c.relnamespace='public'::regnamespace and c.relkind='r'
order by 1;
