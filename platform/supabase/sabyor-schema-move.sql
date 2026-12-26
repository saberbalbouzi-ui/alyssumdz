-- S2 — نقل جداول المنصة saas_* (13 جدولاً) إلى مخطط sabyor مع views توافقية في public.
-- نُفِّذ على المشروع الحي بتاريخ 2026-12-26 بأمر المالك، بعد نسخة منطقية (sabyor_bak_20261226) وتجربة ملغاة.
-- ذرّي: أي اختلاف في عدّ الصفوف أو السياسات أو صلاحيات DML أو جداول Realtime يلغي كل شيء.
-- خلاف عن alyssum-schema-move.sql: (1) نسخ صلاحيات DML فقط للـviews (لا TRUNCATE/REFERENCES/TRIGGER)،
--  (2) Realtime ينشر من الجدول الأصلي ⇒ يجب أن يشترك العميل بـschema=sabyor (saas/app.js عُدِّل لذلك).
do $$
declare t text; g record; tabs text[]; n bigint; b jsonb:='{}'; a jsonb:='{}'; pol_b int; pol_a int; gr_b text; gr_a text; rt_b text; rt_a text;
begin
  select array_agg(c.relname order by c.relname) into tabs from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'saas\_%';
  if array_length(tabs,1)<>13 then raise exception 'توقّف: عدد الجداول % وليس 13', array_length(tabs,1); end if;
  foreach t in array tabs loop execute format('select count(*) from public.%I', t) into n; b:=b||jsonb_build_object(t,n); end loop;
  select count(*) into pol_b from pg_policies where schemaname='public' and tablename=any(tabs);
  select string_agg(table_name||':'||grantee||':'||privilege_type, ',' order by 1) into gr_b from (select table_name,grantee,privilege_type from information_schema.role_table_grants where table_schema='public' and table_name=any(tabs) and grantee in ('anon','authenticated','service_role') and privilege_type in ('SELECT','INSERT','UPDATE','DELETE') order by 1,2,3) q;
  select string_agg(tablename,',' order by tablename) into rt_b from pg_publication_tables where pubname='supabase_realtime' and tablename=any(tabs);
  create schema sabyor;
  foreach t in array tabs loop execute format('alter table public.%I set schema sabyor', t); end loop;
  foreach t in array tabs loop
    execute format('create view public.%I with (security_invoker=on) as select * from sabyor.%I', t, t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    for g in select grantee, privilege_type from information_schema.role_table_grants where table_schema='sabyor' and table_name=t and grantee in ('anon','authenticated','service_role') and privilege_type in ('SELECT','INSERT','UPDATE','DELETE') loop
      execute format('grant %s on public.%I to %I', g.privilege_type, t, g.grantee);
    end loop;
  end loop;
  grant usage on schema sabyor to authenticated, service_role;
  foreach t in array tabs loop execute format('select count(*) from public.%I', t) into n; a:=a||jsonb_build_object(t,n); end loop;
  select count(*) into pol_a from pg_policies where schemaname='sabyor' and tablename=any(tabs);
  select string_agg(table_name||':'||grantee||':'||privilege_type, ',' order by 1) into gr_a from (select table_name,grantee,privilege_type from information_schema.role_table_grants where table_schema='public' and table_name=any(tabs) and grantee in ('anon','authenticated','service_role') and privilege_type in ('SELECT','INSERT','UPDATE','DELETE') order by 1,2,3) q;
  select string_agg(tablename,',' order by tablename) into rt_a from pg_publication_tables where pubname='supabase_realtime' and tablename=any(tabs) and schemaname='sabyor';
  if a<>b then raise exception 'إلغاء: عدّ الصفوف'; end if;
  if pol_a<>pol_b then raise exception 'إلغاء: السياسات'; end if;
  if coalesce(gr_a,'')<>coalesce(gr_b,'') then raise exception 'إلغاء: صلاحيات الـviews'; end if;
  if coalesce(rt_a,'')<>coalesce(rt_b,'') then raise exception 'إلغاء: Realtime'; end if;
end $$;
-- ===== التراجع =====
-- do $$ declare t text; begin
--   for t in select tablename from pg_tables where schemaname='sabyor' loop execute format('drop view if exists public.%I', t); end loop;
--   for t in select tablename from pg_tables where schemaname='sabyor' loop execute format('alter table sabyor.%I set schema public', t); end loop;
--   drop schema sabyor;
-- end $$;
-- (عند التراجع: أعد saas/app.js إلى schema "public" للبث المباشر.)
