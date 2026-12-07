\pset format unaligned
\pset tuples_only on
select 'الدالة | prod(الترتيب الأصلي) md5 | أحدث تعريف؟';
select p.oid::regprocedure::text || ' | ' || md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','editor') and p.prokind='f' order by 1;
