begin;
-- ════════════════════════════════════════════════════════════════════
-- shared-settings.sql — الإعدادات العامة المشتركة + حماية ALYSSUM كمتجر تجريبي رسمي (Demo/Owner)
-- نسخة مرشحة؛ **لم تُطبَّق على أي قاعدة غير الاختبار المحلي** (PostgreSQL 16). التطبيق على الحي يلزمه إذن صريح.
-- الأساس: portal-core.sql ثم tenancy-core.sql. لا يمسّ saas_submit ولا orders/products ولا أي بيانات قائمة. idempotent.
--
-- المبدأ:
--   • سجل إعدادات مركزي (saas_setting_defs): كل مفتاح إما shared (يجوز نشره) أو private (خاص بمتجر ولا ينتقل أبداً).
--     المفاتيح التجارية (shop./orders./products./stock./customers./delivery./payments./alyssum.) لا تُسجَّل shared أصلاً.
--   • وضع كل مفتاح: default (للتاجر تخصيصه، والتخصيص لا يُلغى بتحديث عام) أو enforced (تفرضه المنصة على كل الحسابات).
--   • مصدر النشر: 'alyssum_panel' (الإعدادات العامة في لوحة أليسوم) أو 'platform_admin'؛ كل نشر يزيد الإصدار ويُسجَّل (سجل ثابت).
--   • كل موقع يقرأ إعداداته الفعلية برمز API الخاص به (saas_site_settings) فيُسجَّل وصول التحديث إليه؛ تقرير الوصول للمدير.
--   • ALYSSUM (باقة owner) = المصدر ومتجر تجريبي محمي: لا يتلقى تحديثات عامة، ولا يُحذف ولا تُغيَّر باقته ولا يُؤرشَف.
-- ════════════════════════════════════════════════════════════════════

-- 1) تعريف المتجر التجريبي (مصدر واحد للتعريف) --------------------------------------------------------------------
create or replace function public._saas_is_demo_plan(p_plan text) returns boolean language sql immutable as $$ select coalesce(p_plan, '') = 'owner' $$;

-- 2) سجل الإعدادات ---------------------------------------------------------------------------------------------------
create table if not exists public.saas_setting_defs (
  key text primary key check (key ~ '^[a-z][a-z0-9_.]{1,60}$'),
  label text not null check (char_length(label) between 1 and 120),
  kind text not null default 'shared' check (kind in ('shared', 'private')),
  mode text not null default 'default' check (mode in ('default', 'enforced')),
  value jsonb not null default 'null'::jsonb check (pg_column_size(value) <= 20000),
  version int not null default 0 check (version >= 0),
  source text check (source in ('alyssum_panel', 'platform_admin')),
  release text check (release is null or char_length(release) <= 40),
  changed_by text,
  changed_at timestamptz not null default now(),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  -- المفاتيح التجارية الخاصة لا يجوز أن تكون shared مهما كان الاسم
  constraint saas_setting_defs_no_commercial check (kind = 'private' or key !~ '^(shop|orders|products|stock|customers|delivery|payments|alyssum)\.')
);
create table if not exists public.saas_setting_log (
  id bigint generated always as identity primary key,
  key text not null,
  version int not null,
  mode text not null,
  value jsonb,
  source text,
  release text,
  actor text not null,
  at timestamptz not null default now()
);
create index if not exists saas_setting_log_key_idx on public.saas_setting_log (key, version desc);
create table if not exists public.saas_site_setting_overrides (
  site_id uuid not null references public.saas_sites(id) on delete cascade,
  key text not null references public.saas_setting_defs(key) on delete cascade,
  value jsonb not null check (pg_column_size(value) <= 20000),
  updated_at timestamptz not null default now(),
  updated_by text,
  primary key (site_id, key)
);
create table if not exists public.saas_setting_delivery (
  site_id uuid not null references public.saas_sites(id) on delete cascade,
  key text not null references public.saas_setting_defs(key) on delete cascade,
  version int not null,
  mode text not null,
  delivered_at timestamptz not null default now(),
  primary key (site_id, key)
);

create or replace function public._saas_setting_log_immutable() returns trigger language plpgsql as $$ begin raise exception 'saas_setting_log is append-only' using errcode = '42501'; end $$;
drop trigger if exists saas_setting_log_immutable on public.saas_setting_log;
create trigger saas_setting_log_immutable before update or delete on public.saas_setting_log for each row execute function public._saas_setting_log_immutable();

alter table public.saas_setting_defs enable row level security;
alter table public.saas_setting_log enable row level security;
alter table public.saas_site_setting_overrides enable row level security;
alter table public.saas_setting_delivery enable row level security;
revoke all on public.saas_setting_defs, public.saas_setting_log, public.saas_site_setting_overrides, public.saas_setting_delivery from anon, authenticated;
grant select on public.saas_setting_defs, public.saas_setting_log, public.saas_site_setting_overrides, public.saas_setting_delivery to authenticated;   -- القراءة للمديرين فقط (سياسة)؛ التجار عبر الدوال
drop policy if exists "saas admin read" on public.saas_setting_defs;
create policy "saas admin read" on public.saas_setting_defs for select to authenticated using (public.is_saas_admin());
drop policy if exists "saas admin read" on public.saas_setting_log;
create policy "saas admin read" on public.saas_setting_log for select to authenticated using (public.is_saas_admin());
drop policy if exists "saas admin read" on public.saas_site_setting_overrides;
create policy "saas admin read" on public.saas_site_setting_overrides for select to authenticated using (public.is_saas_admin());
drop policy if exists "saas admin read" on public.saas_setting_delivery;
create policy "saas admin read" on public.saas_setting_delivery for select to authenticated using (public.is_saas_admin());

-- 3) تسجيل مفتاح (مدير) ---------------------------------------------------------------------------------------------
create or replace function public.saas_setting_def_set(p_key text, p_label text, p_kind text default 'shared', p_mode text default 'default', p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text := lower(btrim(coalesce(p_key, ''))); d public.saas_setting_defs; actor text := coalesce(auth.jwt() ->> 'email', session_user);
begin
  if not (public.is_saas_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin')) then raise exception 'unauthorized' using errcode = '42501'; end if;
  if p_kind not in ('shared', 'private') or p_mode not in ('default', 'enforced') then return jsonb_build_object('ok', false, 'error', 'bad_args'); end if;
  if k !~ '^[a-z][a-z0-9_.]{1,60}$' then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  if p_kind = 'shared' and k ~ '^(shop|orders|products|stock|customers|delivery|payments|alyssum)\.' then return jsonb_build_object('ok', false, 'error', 'commercial_key'); end if;
  select * into d from public.saas_setting_defs where key = k;
  if d.key is not null and d.kind = 'private' and p_kind = 'shared' and d.version > 0 then return jsonb_build_object('ok', false, 'error', 'private_key'); end if;
  insert into public.saas_setting_defs (key, label, kind, mode, note, changed_by) values (k, btrim(p_label), p_kind, p_mode, coalesce(p_note, ''), actor)
  on conflict (key) do update set label = excluded.label, kind = excluded.kind, mode = excluded.mode, note = excluded.note, changed_by = excluded.changed_by, changed_at = now();
  if d.key is not null and d.mode is distinct from p_mode then
    insert into public.saas_setting_log (key, version, mode, value, source, release, actor) values (k, d.version, p_mode, d.value, 'platform_admin', null, actor);
  end if;
  return jsonb_build_object('ok', true, 'key', k, 'kind', p_kind, 'mode', p_mode);
end $$;

-- 4) نشر إعداد عام (مدير أو دور الخدمة): لا يكتب إلا في جداول هذه الوحدة -----------------------------------------------
create or replace function public.saas_setting_publish(p_key text, p_value jsonb, p_source text default 'platform_admin', p_release text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.saas_setting_defs; actor text := coalesce(auth.jwt() ->> 'email', session_user); v int;
begin
  if not (public.is_saas_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin')) then raise exception 'unauthorized' using errcode = '42501'; end if;
  if p_source not in ('alyssum_panel', 'platform_admin') then return jsonb_build_object('ok', false, 'error', 'bad_source'); end if;
  select * into d from public.saas_setting_defs where key = lower(btrim(coalesce(p_key, ''))) for update;
  if d.key is null then return jsonb_build_object('ok', false, 'error', 'unknown_key'); end if;
  if d.kind <> 'shared' then return jsonb_build_object('ok', false, 'error', 'private_key'); end if;
  if p_value is null or pg_column_size(p_value) > 20000 then return jsonb_build_object('ok', false, 'error', 'bad_value'); end if;
  v := d.version + 1;
  update public.saas_setting_defs set value = p_value, version = v, source = p_source, release = p_release, changed_by = actor, changed_at = now() where key = d.key;
  insert into public.saas_setting_log (key, version, mode, value, source, release, actor) values (d.key, v, d.mode, p_value, p_source, p_release, actor);
  return jsonb_build_object('ok', true, 'key', d.key, 'version', v, 'mode', d.mode);
end $$;

-- 5) قراءة الموقع لإعداداته الفعلية برمز API (لا حاجة لجلسة): تُسجِّل وصول الإصدار إليه ---------------------------------
create or replace function public.saas_site_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.saas_sites; d public.saas_setting_defs; o jsonb; res jsonb := '{}'::jsonb; eff jsonb; cust boolean;
begin
  select * into s from public.saas_sites where api_token = nullif(p ->> 'token', '') and status in ('requested', 'provisioning', 'active', 'suspended');
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if public._saas_is_demo_plan(s.plan) then return jsonb_build_object('ok', true, 'demo', true, 'settings', '{}'::jsonb); end if;   -- المتجر التجريبي هو المصدر؛ لا يتلقى تحديثات عامة
  for d in select * from public.saas_setting_defs where kind = 'shared' and version > 0 order by key loop
    select value into o from public.saas_site_setting_overrides where site_id = s.id and key = d.key;
    cust := d.mode = 'default' and o is not null;
    eff := case when cust then o else d.value end;
    res := res || jsonb_build_object(d.key, jsonb_build_object('value', eff, 'version', d.version, 'mode', d.mode, 'locked', d.mode = 'enforced', 'customized', cust,
                                                              'source', d.source, 'release', d.release, 'changed_at', d.changed_at));
    insert into public.saas_setting_delivery (site_id, key, version, mode) values (s.id, d.key, d.version, d.mode)
    on conflict (site_id, key) do update set version = excluded.version, mode = excluded.mode, delivered_at = now() where public.saas_setting_delivery.version <> excluded.version or public.saas_setting_delivery.mode <> excluded.mode;
  end loop;
  return jsonb_build_object('ok', true, 'demo', false, 'settings', res);
end $$;

-- 6) تخصيص التاجر لموقعه (للمفاتيح default فقط) --------------------------------------------------------------------
create or replace function public.portal_site_setting_set(p_site uuid, p_key text, p_value jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); s public.saas_sites; d public.saas_setting_defs; k text := lower(btrim(coalesce(p_key, '')));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed
   where s2.id = p_site and s2.lifecycle_managed and s2.status in ('requested', 'provisioning', 'active');
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if public._saas_is_demo_plan(s.plan) then return jsonb_build_object('ok', false, 'error', 'demo_site'); end if;
  select * into d from public.saas_setting_defs where key = k;
  if d.key is null or d.kind <> 'shared' or d.version = 0 then return jsonb_build_object('ok', false, 'error', 'unknown_key'); end if;
  if d.mode = 'enforced' then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if p_value is null or p_value = 'null'::jsonb then
    delete from public.saas_site_setting_overrides where site_id = s.id and key = k;
    return jsonb_build_object('ok', true, 'key', k, 'customized', false);
  end if;
  if pg_column_size(p_value) > 20000 then return jsonb_build_object('ok', false, 'error', 'bad_value'); end if;
  insert into public.saas_site_setting_overrides (site_id, key, value, updated_by) values (s.id, k, p_value, coalesce(auth.jwt() ->> 'email', 'merchant'))
  on conflict (site_id, key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  return jsonb_build_object('ok', true, 'key', k, 'customized', true);
end $$;

-- 7) تقرير الوصول (مدير): من وصله الإصدار الحالي ومن ينتظر ------------------------------------------------------------
create or replace function public.saas_setting_delivery_report(p_key text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_saas_admin() then raise exception 'unauthorized' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('key', d.key, 'mode', d.mode, 'version', d.version, 'source', d.source, 'release', d.release, 'changed_at', d.changed_at,
      'eligible', (select count(*) from public.saas_sites s where not public._saas_is_demo_plan(s.plan) and s.status in ('requested', 'provisioning', 'active', 'suspended')),
      'delivered_current', (select count(*) from public.saas_setting_delivery x join public.saas_sites s on s.id = x.site_id where x.key = d.key and x.version = d.version and not public._saas_is_demo_plan(s.plan)),
      'pending', coalesce((select jsonb_agg(s.id order by s.created_at) from public.saas_sites s where not public._saas_is_demo_plan(s.plan) and s.status in ('requested', 'provisioning', 'active', 'suspended')
                            and not exists (select 1 from public.saas_setting_delivery x where x.site_id = s.id and x.key = d.key and x.version = d.version)), '[]'::jsonb),
      'customized', (select count(*) from public.saas_site_setting_overrides o where o.key = d.key)) order by d.key)
      from public.saas_setting_defs d where d.kind = 'shared' and d.version > 0 and (p_key is null or d.key = lower(p_key))), '[]'::jsonb);
end $$;

-- 8) حماية المتجر التجريبي (ALYSSUM): لا حذف، لا تغيير باقة، لا أرشفة/حذف منطقي، ولا إدخاله في إدارة التاجر ---------------
create or replace function public._saas_demo_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if public._saas_is_demo_plan(old.plan) then raise exception 'demo_protected: المتجر التجريبي لا يُحذف' using errcode = '42501'; end if;
    return old;
  end if;
  if public._saas_is_demo_plan(old.plan) then
    if not public._saas_is_demo_plan(new.plan) then raise exception 'demo_protected: لا تُغيَّر باقة المتجر التجريبي' using errcode = '42501'; end if;
    if new.status in ('deleting', 'deleted') then raise exception 'demo_protected: لا أرشفة ولا حذف للمتجر التجريبي' using errcode = '42501'; end if;
    if coalesce(new.lifecycle_managed, false) then raise exception 'demo_protected: المتجر التجريبي خارج دورة حياة التجار' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
drop trigger if exists saas_sites_demo_guard on public.saas_sites;
create trigger saas_sites_demo_guard before update or delete on public.saas_sites for each row execute function public._saas_demo_guard();

create or replace function public._saas_demo_guard_customer() returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.saas_sites s where s.customer_id = old.id and public._saas_is_demo_plan(s.plan)) then
    raise exception 'demo_protected: حساب المتجر التجريبي لا يُحذف' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists saas_customers_demo_guard on public.saas_customers;
create trigger saas_customers_demo_guard before delete on public.saas_customers for each row execute function public._saas_demo_guard_customer();

-- 9) الصلاحيات ---------------------------------------------------------------------------------------------------------
revoke all on function public._saas_is_demo_plan(text), public._saas_setting_log_immutable(), public._saas_demo_guard(), public._saas_demo_guard_customer(),
  public.saas_setting_def_set(text, text, text, text, text), public.saas_setting_publish(text, jsonb, text, text), public.saas_site_settings(jsonb),
  public.portal_site_setting_set(uuid, text, jsonb), public.saas_setting_delivery_report(text) from public, anon, authenticated;
grant execute on function public._saas_is_demo_plan(text) to authenticated, anon, service_role;
grant execute on function public.saas_setting_def_set(text, text, text, text, text), public.saas_setting_publish(text, jsonb, text, text), public.saas_setting_delivery_report(text),
  public.portal_site_setting_set(uuid, text, jsonb) to authenticated;                                  -- فحص الصلاحية داخل كل دالة
grant execute on function public.saas_site_settings(jsonb) to anon, authenticated;                       -- بوابتها رمز API الخاص بالموقع
commit;
