\pset format unaligned
\pset tuples_only on
\echo '--- views/matviews في public/editor وصلاحياتها:'
select c.oid::regclass::text || ' | kind=' || c.relkind || ' | anon=' || has_table_privilege('anon', c.oid, 'select') || ' | auth=' || has_table_privilege('authenticated', c.oid, 'select') || ' | opts=' || coalesce(c.reloptions::text,'-') from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('v','m') and n.nspname in ('public','editor');
select '(عدد الـviews = ' || count(*) || ')' from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('v','m') and n.nspname in ('public','editor');
\echo '--- supabase_realtime publication tables:'
select coalesce(string_agg(schemaname||'.'||tablename, ', '), '(لا جداول)') from pg_publication_tables where pubname='supabase_realtime';
\echo '--- default privileges (ما يمنحه Supabase لكل كائن جديد، كما حاكيناه):'
select defaclrole::regrole::text || ' ' || defaclobjtype || ' ' || defaclacl::text from pg_default_acl;
\echo '--- دوال DEFINER بلا search_path مثبّت وقابلة للتنفيذ من anon/authenticated:'
select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','editor') and p.prokind='f' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%') and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute'));
\echo '--- إحصاءات:'
select 'دوال قابلة للتنفيذ من anon: ' || count(*) filter (where has_function_privilege('anon',p.oid,'execute')) || ' | من authenticated: ' || count(*) filter (where has_function_privilege('authenticated',p.oid,'execute')) || ' | من authenticated وليس anon: ' || count(*) filter (where has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute')) || ' | الإجمالي: ' || count(*)
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','editor') and p.prokind='f' and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') and p.prorettype <> 'trigger'::regtype;
select 'جداول: ' || count(*) || ' | RLS مفعّل: ' || count(*) filter (where relrowsecurity) || ' | anon له أي صلاحية جدول: ' || count(*) filter (where has_table_privilege('anon',c.oid,'select,insert,update,delete')) || ' | authenticated له أي صلاحية: ' || count(*) filter (where has_table_privilege('authenticated',c.oid,'select') or has_table_privilege('authenticated',c.oid,'insert') or has_table_privilege('authenticated',c.oid,'update') or has_table_privilege('authenticated',c.oid,'delete')) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','editor');
