\pset format unaligned
\pset fieldsep '|'
\pset tuples_only on
\echo '=== TABLES (schema.table | rls | force | anon(sel,ins,upd,del) | auth(sel,ins,upd,del) | policies) ==='
select n.nspname||'.'||c.relname,
  case when c.relrowsecurity then 'RLS' else 'NO-RLS' end,
  case when c.relforcerowsecurity then 'FORCE' else '-' end,
  (case when has_table_privilege('anon',c.oid,'select') then 'S' else '-' end)||(case when has_table_privilege('anon',c.oid,'insert') then 'I' else '-' end)||(case when has_table_privilege('anon',c.oid,'update') then 'U' else '-' end)||(case when has_table_privilege('anon',c.oid,'delete') then 'D' else '-' end),
  (case when has_table_privilege('authenticated',c.oid,'select') then 'S' else '-' end)||(case when has_table_privilege('authenticated',c.oid,'insert') then 'I' else '-' end)||(case when has_table_privilege('authenticated',c.oid,'update') then 'U' else '-' end)||(case when has_table_privilege('authenticated',c.oid,'delete') then 'D' else '-' end),
  coalesce((select string_agg(p.polname||'['||case p.polcmd when 'r' then 'sel' when 'a' then 'ins' when 'w' then 'upd' when 'd' then 'del' else 'all' end||']'||'{'||coalesce((select string_agg(r.rolname,',') from pg_roles r where r.oid = any(p.polroles)),'public')||'}'||':'||regexp_replace(coalesce(pg_get_expr(p.polqual,p.polrelid),'-'),'\s+',' ','g'),' ; ') from pg_policy p where p.polrelid=c.oid),'(no policy)')
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind in ('r','p') and n.nspname in ('public','editor','storage')
order by 1;
\echo '=== FUNCTIONS (name | secdef | search_path | anon | authenticated | PUBLIC | identity-check-in-body) ==='
select p.oid::regprocedure::text,
  case when p.prosecdef then 'DEFINER' else 'invoker' end,
  coalesce((select regexp_replace(c,'^search_path=','sp=') from unnest(p.proconfig) c where c like 'search_path=%'),'NO-SEARCH-PATH'),
  case when has_function_privilege('anon',p.oid,'execute') then 'anon:X' else 'anon:-' end,
  case when has_function_privilege('authenticated',p.oid,'execute') then 'auth:X' else 'auth:-' end,
  case when exists (select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE') then 'PUBLIC:X' else 'PUBLIC:-' end,
  concat_ws(',',
    case when p.prosrc ~ 'is_admin\(\)' then 'is_admin' end,
    case when p.prosrc ~ 'is_saas_admin\(\)' then 'is_saas_admin' end,
    case when p.prosrc ~ 'has_perm' then 'has_perm' end,
    case when p.prosrc ~ 'auth\.uid\(\)' then 'auth.uid' end,
    case when p.prosrc ~ 'auth\.jwt\(\)' then 'jwt' end,
    case when p.prosrc ~ '_ex_auth|editor\._auth' then 'key' end,
    case when p.prosrc ~ '_cust_from_token' then 'custtoken' end,
    case when p.prosrc ~ '_rl_hit' then 'ratelimit' end)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','editor') and p.prokind='f'
  and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')
order by 1;
