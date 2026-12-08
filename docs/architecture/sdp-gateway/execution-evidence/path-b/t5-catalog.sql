-- t5: لقطة كتالوج مطبَّعة (تعريفات الدوال md5 + صلاحياتها + سياسات RLS + صلاحيات الجداول + تفعيل RLS). تُقارَن base مقابل after
-- لإثبات «نصف قطر الأثر»: لا يتغيّر إلا ما تقصده الترقية. يُشغَّل كـpostgres.
\pset format unaligned
\pset tuples_only on
select 'F|' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')|' || md5(pg_get_functiondef(p.oid)) || '|' || coalesce(p.proacl::text, 'default') || '|secdef=' || p.prosecdef
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'editor') and p.prokind = 'f' order by 1;
select 'P|' || schemaname || '.' || tablename || '|' || policyname || '|' || cmd || '|' || roles::text || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') from pg_policies where schemaname in ('public', 'editor') order by 1;
select 'T|' || c.oid::regclass::text || '|rls=' || c.relrowsecurity || '|force=' || c.relforcerowsecurity || '|' || coalesce(c.relacl::text, 'default') from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'v') and n.nspname in ('public', 'editor') order by 1;
select 'C|' || table_name || '|' || column_name || '|' || data_type || '|' || coalesce(column_default, '') || '|' || is_nullable from information_schema.columns where table_schema in ('public', 'editor') order by 1;
select 'TR|' || tgrelid::regclass::text || '|' || tgname from pg_trigger where not tgisinternal order by 1;
