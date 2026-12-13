-- admin-console.sql — يدعم لوحة المدير العام لـSabyor (sabyor.com/dashboard): سجل تدقيق لتعديلات المديرين + إدارة فريق المديرين.
-- **غير مُطبَّق على أي قاعدة حيّة**: يُختبر محلياً فقط (PostgreSQL 16) ويلزم موافقة صريحة قبل أي تطبيق على Supabase الحي.
-- قابل لإعادة التشغيل (idempotent). لا يمسّ بيانات ALYSSUM ولا يغيّر أي دالة قائمة؛ يُضيف جدولاً واحداً + زنادات AFTER + ثلاث دوال.
--
-- 1) saas_admin_audit: سجل append-only (لا منح INSERT/UPDATE/DELETE لأي دور؛ تكتب فيه الزنادات فقط). القراءة للمديرين.
-- 2) _saas_admin_audit(): زناد AFTER على جداول المنصة؛ يسجّل فقط حين يكون المنفّذ مديراً (بريد JWT ∈ saas_admins) — فعمليات التجار
--    وعمليات الخادم الداخلية (security definer بلا بريد مدير) لا تُسجَّل هنا (لها saas_site_events). لا يُخزَّن api_token أبداً (يُسجَّل «rotated»).
-- 3) saas_admin_list / saas_admin_set / saas_admin_remove: إدارة الفريق؛ الكتابة للمالك (role='owner') فقط؛ لا حذف للنفس ولا لآخر مالك.
--    الأدوار تعريفية: كل مدير يملك الوصول الكامل لبيانات المنصة (is_saas_admin) — لا صلاحيات تفصيلية مفروضة بعد.

create table if not exists public.saas_admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  tbl text not null,
  op text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  row_id text,
  diff jsonb not null default '{}'::jsonb
);
create index if not exists saas_admin_audit_at_idx on public.saas_admin_audit (at desc);
create index if not exists saas_admin_audit_tbl_idx on public.saas_admin_audit (tbl, at desc);
alter table public.saas_admin_audit enable row level security;
revoke all on public.saas_admin_audit from anon, authenticated;
grant select on public.saas_admin_audit to authenticated;
drop policy if exists "saas admin read audit" on public.saas_admin_audit;
create policy "saas admin read audit" on public.saas_admin_audit for select to authenticated using (public.is_saas_admin());

create or replace function public._saas_admin_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  actor text := lower(coalesce(auth.jwt() ->> 'email', ''));
  nj jsonb; oj jsonb; d jsonb := '{}'::jsonb; k text; rid text;
  secret text[] := array['api_token'];
begin
  if actor = '' or not public.is_saas_admin() then return null; end if;
  nj := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  oj := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  rid := coalesce(nj ->> 'id', oj ->> 'id', nj ->> 'plan', oj ->> 'plan', nj ->> 'key', oj ->> 'key', nj ->> 'email', oj ->> 'email');
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(nj) loop
      if k in ('updated_at', 'last_seen') then continue; end if;
      if nj -> k is distinct from oj -> k then
        d := d || jsonb_build_object(k, case when k = any (secret) then jsonb_build_array('rotated', 'rotated') else jsonb_build_array(oj -> k, nj -> k) end);
      end if;
    end loop;
    if d = '{}'::jsonb then return null; end if;
  else
    d := coalesce(nj, oj) - secret;
  end if;
  insert into public.saas_admin_audit (actor, tbl, op, row_id, diff) values (actor, tg_table_name, tg_op, rid, d);
  return null;
end $$;
revoke all on function public._saas_admin_audit() from public, anon, authenticated;

do $$ declare t text;
begin
  foreach t in array array['saas_customers', 'saas_sites', 'saas_plans', 'saas_settings', 'saas_outbox', 'saas_tickets', 'saas_admins'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists saas_admin_audit_t on public.%I', t);
      execute format('create trigger saas_admin_audit_t after insert or update or delete on public.%I for each row execute function public._saas_admin_audit()', t);
    end if;
  end loop;
end $$;

-- ───── فريق المديرين ─────
create or replace function public._saas_is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.saas_admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) and role = 'owner');
$$;
revoke all on function public._saas_is_owner() from public, anon, authenticated;

create or replace function public.saas_admin_list() returns table (email text, name text, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_saas_admin() then raise exception 'unauthorized' using errcode = '42501'; end if;
  return query select a.email, a.name, a.role from public.saas_admins a order by (a.role = 'owner') desc, a.email;
end $$;

create or replace function public.saas_admin_set(p_email text, p_name text default null, p_role text default 'admin') returns void
language plpgsql security definer set search_path = public as $$
declare em text := lower(btrim(coalesce(p_email, ''))); rl text := lower(btrim(coalesce(p_role, 'admin')));
begin
  if not public._saas_is_owner() then raise exception 'owner_only' using errcode = '42501'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(em) > 200 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if rl not in ('owner', 'admin', 'support') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if rl <> 'owner' and exists (select 1 from public.saas_admins where lower(email) = em and role = 'owner')
     and (select count(*) from public.saas_admins where role = 'owner') <= 1 then
    raise exception 'last_owner' using errcode = '22023';
  end if;
  insert into public.saas_admins (email, name, role) values (em, nullif(btrim(coalesce(p_name, '')), ''), rl)
  on conflict (email) do update set name = coalesce(excluded.name, public.saas_admins.name), role = excluded.role;
end $$;

create or replace function public.saas_admin_remove(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare em text := lower(btrim(coalesce(p_email, '')));
begin
  if not public._saas_is_owner() then raise exception 'owner_only' using errcode = '42501'; end if;
  if em = lower(coalesce(auth.jwt() ->> 'email', '')) then raise exception 'cannot_remove_self' using errcode = '22023'; end if;
  if exists (select 1 from public.saas_admins where lower(email) = em and role = 'owner')
     and (select count(*) from public.saas_admins where role = 'owner') <= 1 then
    raise exception 'last_owner' using errcode = '22023';
  end if;
  delete from public.saas_admins where lower(email) = em;
end $$;

revoke all on function public.saas_admin_list() from public, anon;
revoke all on function public.saas_admin_set(text, text, text) from public, anon;
revoke all on function public.saas_admin_remove(text) from public, anon;
grant execute on function public.saas_admin_list() to authenticated;
grant execute on function public.saas_admin_set(text, text, text) to authenticated;
grant execute on function public.saas_admin_remove(text) to authenticated;
