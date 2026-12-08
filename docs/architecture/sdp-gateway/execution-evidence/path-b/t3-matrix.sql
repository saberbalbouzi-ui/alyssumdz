-- t3: مصفوفة العزل الديناميكية لكل جدول في public/editor (select/update/delete لكل هوية) — تُشغَّل على base وafter ويُقارَن الناتج.
\pset format unaligned
\pset tuples_only on
\pset fieldsep ' | '
\i :LIB
\echo '=== T3: مصفوفة العزل (select/update/delete لكل هوية؛ x=ممنوع بالصلاحية، e=خطأ)'
\echo 'الأعمدة: table | anon | A | B | agent(staff orders) | packer | admin | saas_admin | (المجموع الفعلي بالجدول)'
select format('%-32s', c.oid::regclass::text)
  || ' | anon=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'anon')
  || ' | A=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'A')
  || ' | B=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'B')
  || ' | agent=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'agent')
  || ' | packer=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'packer')
  || ' | admin=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'admin')
  || ' | saas=' || pg_temp.tabrow(c.oid::regclass, a.attname, 'saas')
  || ' | total=' || sectest.peek('select count(*) from ' || c.oid::regclass::text)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
join lateral (select attname from pg_attribute where attrelid = c.oid and attnum > 0 and not attisdropped and attgenerated = '' and attidentity = '' order by attnum limit 1) a on true
where c.relkind = 'r' and n.nspname in ('public','editor') 
order by 1;
