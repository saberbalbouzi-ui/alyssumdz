-- مستخدمو الاختبار + مساعدات tt (تعمل بصلاحية المالك؛ للاختبار فقط ولا تُطبَّق على أي قاعدة حية)
create schema tt;
create table tt.users (who text primary key, id uuid not null, email text not null);
do $$ declare w text; i int := 0; begin
  for w in select unnest(array['A','B','C','L','U1','U2','U3','U4','U5','U6','U7','U8','U9','U10','U11','U12','U13','U14','U15','U16','U17','U18']) loop
    i := i + 1;
    insert into auth.users (id, email, email_confirmed_at) values (('aaaaaaaa-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, lower(w) || '@t.test', case when w = 'C' then null else now() end);
    insert into tt.users values (w, ('aaaaaaaa-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, lower(w) || '@t.test');
  end loop;
  insert into tt.users values ('ADMIN', '00000000-0000-0000-0000-0000000000aa', 'owner@alyssum.test'), ('NOBODY', gen_random_uuid(), 'nobody@t.test'), ('SVC', gen_random_uuid(), 'svc@t.test');
end $$;
-- عميل قديم غير مستأجر مربوط بمستخدم L (يماثل عميلاً رُبط إدارياً): يجب ألا يدخل نموذج التاجر
insert into public.saas_customers (id, name, email, status, owner_uid) select '33333333-3333-3333-3333-333333333333', 'Legacy', 'l@t.test', 'active', id from tt.users where who = 'L';
create table tt.results (id serial primary key, grp text not null, name text not null, pass boolean not null, info text);
create function tt.ok(p_grp text, p_name text, p_cond boolean, p_info text default null) returns void language sql security definer set search_path = tt, pg_temp as $$
  insert into tt.results (grp, name, pass, info) values (p_grp, p_name, coalesce(p_cond, false), left(p_info, 400)) $$;
create function tt.q(p_sql text) returns text language plpgsql security definer set search_path = public, pg_temp as $$ declare r text; begin execute p_sql into r; return r; end $$;
create function tt.x(p_sql text) returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin execute p_sql; end $$;
create function tt.as(p_who text, p_role text default 'authenticated') returns void language plpgsql as $$
declare u tt.users;
begin
  select * into u from tt.users where who = p_who;
  -- كما يفعل PostgREST: claims JSON فقط (لا GUCs قديمة)
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claim.email', '', true); perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('role', p_role, 'sub', u.id, 'email', u.email, 'aud', 'authenticated', 'user_metadata', jsonb_build_object('lang', null)))::text, true);
  execute format('set local role %I', p_role);
end $$;
create function tt.anon() returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', '', true); perform set_config('request.jwt.claim.email', '', true); perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon; end $$;
-- تنفيذ جملة تحت الدور الحالي: يعيد SQLSTATE عند الخطأ أو rows=N (للتحقق من الحمايات)
create function tt.dml(p_sql text) returns text language plpgsql as $$ declare n bigint; begin execute p_sql; get diagnostics n = row_count; return 'rows=' || n; exception when others then return sqlstate; end $$;
create function tt.cnt(p_sql text) returns bigint language plpgsql as $$ declare n bigint; begin execute p_sql into n; return n; exception when others then return -1; end $$;   -- يعدّ تحت الدور الحالي (invoker)
create function tt.uid(p_who text) returns uuid language sql stable as $$ select id from tt.users where who = p_who $$;
-- «مرور الزمن»: يُرجع كل الأزمنة المخزَّنة N يوماً إلى الوراء فيصير now() الحقيقي = الآن + N يوماً. أليسوم مستثنى (يبقى حقيقياً).
create function tt.age(p_days numeric) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t text; sets text; iv interval := (p_days || ' days')::interval; filt text;
begin
  perform set_config('session_replication_role', 'replica', true);
  for t in select unnest(array['saas_customers','saas_sites','saas_tickets','saas_messages','saas_outbox','saas_site_labels','saas_site_events','saas_ai_usage']) loop
    continue when to_regclass('public.' || t) is null;
    select string_agg(format('%I = %I - %L::interval', column_name, column_name, iv), ', ') into sets from information_schema.columns
     where table_schema = 'public' and table_name = t and data_type = 'timestamp with time zone';
    filt := case t when 'saas_customers' then 'id <> ''11111111-1111-1111-1111-111111111111''' when 'saas_sites' then 'id <> ''22222222-2222-2222-2222-222222222222'''
                   when 'saas_tickets' then 'customer_id is distinct from ''11111111-1111-1111-1111-111111111111''::uuid'
                   when 'saas_messages' then 'ticket_id not in (select id from public.saas_tickets where customer_id = ''11111111-1111-1111-1111-111111111111'')'
                   when 'saas_outbox' then 'customer_id is distinct from ''11111111-1111-1111-1111-111111111111''::uuid' else 'true' end;
    execute format('update public.%I set %s where %s', t, sets, filt);
  end loop;
  perform set_config('session_replication_role', 'origin', true);   -- أعِد الزنادات (المعاملة واحدة داخل DO)
end $$;
-- موافقة المزوّد على موقع طُلب (تجاوز تدفق التذاكر): يجعله active بأصل عام
create function tt.approve(p_site uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin update public.saas_sites set status = 'active', origin = 'https://' || coalesce(sub, 'site' || substr(id::text, 1, 6)) || '.sabyor.com' where id = p_site; end $$;
create function tt.run(p_now timestamptz default now()) returns jsonb language plpgsql as $$ begin perform tt.as('ADMIN'); return public.saas_tenant_lifecycle_run(p_now); end $$;
create function tt.state(p_site uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$ declare r text; begin select public._tenancy_state(s) into r from public.saas_sites s where s.id = p_site; return r; end $$;
create function tt.col(p_site uuid, p_col text) returns text language plpgsql security definer set search_path = public, pg_temp as $$ declare r text; begin execute format('select %I::text from public.saas_sites where id = $1', p_col) into r using p_site; return r; end $$;
create function tt.n(p_sql text, variadic p_args text[] default '{}') returns bigint language plpgsql security definer set search_path = public, pg_temp as $$ declare r bigint; begin execute p_sql into r using p_args[1], p_args[2]; return r; end $$;
grant usage on schema tt to authenticator, authenticated, anon, service_role;
grant select on tt.users to authenticator, authenticated, anon, service_role;
grant execute on all functions in schema tt to authenticator, authenticated, anon, service_role;
