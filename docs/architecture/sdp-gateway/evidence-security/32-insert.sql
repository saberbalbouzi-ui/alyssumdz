\pset format unaligned
\pset tuples_only on
\pset fieldsep ' | '
\i /tmp/claude-0/-home-user-alyssumdz/a91d070d-656e-5a3b-a190-b97a117fe484/scratchpad/sec/26-lib.sql
\echo '=== T1b: اختبار الإدخال (insert default values): RLS-BLOCK = منعته السياسة؛ RLS-PASS = تجاوزت السياسة وسقط عند القيد (أي كان الإدخال سيُقبَل لو اكتملت الحقول)؛ PRIV-DENY = بلا صلاحية ==='
select format('%-26s', c.oid::regclass::text)
  || ' | anon=' || pg_temp.insrow(c.oid::regclass, 'anon')
  || ' | A=' || pg_temp.insrow(c.oid::regclass, 'A')
  || ' | agent=' || pg_temp.insrow(c.oid::regclass, 'agent')
  || ' | admin=' || pg_temp.insrow(c.oid::regclass, 'admin')
  || ' | mfaadm@aal1=' || pg_temp.insrow(c.oid::regclass, 'mfaadm1')
  || ' | saas=' || pg_temp.insrow(c.oid::regclass, 'saas')
  || ' | mfasaas@aal1=' || pg_temp.insrow(c.oid::regclass, 'mfasaas1')
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and n.nspname = 'public' and has_table_privilege('authenticated', c.oid, 'insert')
order by 1;
