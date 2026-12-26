-- S2 — نقل جداول ALYSSUM-only (ruqya_* و owner_inbox*) إلى مخطط alyssum مع views توافقية في public.
-- نُفِّذ على المشروع الحي بتاريخ 2026-12-26 بأمر المالك، بعد نسخة منطقية (alyssum_bak_20261226) وتجربتين ملغاتين.
-- ذرّي: أي اختلاف في عدّ الصفوف أو السياسات أو الصلاحيات يلغي كل شيء (RAISE EXCEPTION).
-- الدوال (SECURITY DEFINER، search_path=public) تعمل دون تعديل عبر الـviews.
-- ===== الترحيل =====
do $$
declare t text; g record; tabs text[]; n bigint; b jsonb:='{}'; a jsonb:='{}'; pol_b int; pol_a int; gr_b text; gr_a text;
begin
  select array_agg(c.relname order by c.relname) into tabs from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and ((c.relname like 'ruqya\_%' and c.relname<>'ruqya_visits_bak_20261112') or c.relname like 'owner\_inbox%');
  if array_length(tabs,1)<>21 then raise exception 'توقّف: عدد الجداول % وليس 21', array_length(tabs,1); end if;
  foreach t in array tabs loop execute format('select count(*) from public.%I', t) into n; b:=b||jsonb_build_object(t,n); end loop;
  select count(*) into pol_b from pg_policies where schemaname='public' and tablename=any(tabs);
  select string_agg(table_name||':'||grantee||':'||privilege_type, ',' order by table_name,grantee,privilege_type) into gr_b from information_schema.role_table_grants where table_schema='public' and table_name=any(tabs) and grantee in ('anon','authenticated','service_role');
  create schema alyssum;
  foreach t in array tabs loop execute format('alter table public.%I set schema alyssum', t); end loop;
  foreach t in array tabs loop
    execute format('create view public.%I with (security_invoker=on) as select * from alyssum.%I', t, t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    for g in select grantee, privilege_type from information_schema.role_table_grants where table_schema='alyssum' and table_name=t and grantee in ('anon','authenticated','service_role') loop
      execute format('grant %s on public.%I to %I', g.privilege_type, t, g.grantee);   -- نسخ الصلاحيات حرفياً (لا منح عام)
    end loop;
  end loop;
  grant usage on schema alyssum to authenticated, service_role;
  foreach t in array tabs loop execute format('select count(*) from public.%I', t) into n; a:=a||jsonb_build_object(t,n); end loop;
  select count(*) into pol_a from pg_policies where schemaname='alyssum' and tablename=any(tabs);
  select string_agg(table_name||':'||grantee||':'||privilege_type, ',' order by table_name,grantee,privilege_type) into gr_a from information_schema.role_table_grants where table_schema='public' and table_name=any(tabs) and grantee in ('anon','authenticated','service_role');
  if a<>b then raise exception 'إلغاء: عدّ الصفوف يختلف'; end if;
  if pol_a<>pol_b then raise exception 'إلغاء: السياسات'; end if;
  if coalesce(gr_a,'')<>coalesce(gr_b,'') then raise exception 'إلغاء: صلاحيات الـviews'; end if;
end $$;
-- ===== التراجع (يُشغَّل يدوياً عند الحاجة؛ يعيد الجداول إلى public ويحذف الـviews) =====
-- do $$ declare t text; begin
--   for t in select tablename from pg_tables where schemaname='alyssum' loop execute format('drop view if exists public.%I', t); end loop;
--   for t in select tablename from pg_tables where schemaname='alyssum' loop execute format('alter table alyssum.%I set schema public', t); end loop;
--   drop schema alyssum;
-- end $$;
