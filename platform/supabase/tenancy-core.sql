-- ════════════════════════════════════════════════════════════════════
-- tenancy-core.sql — المرحلة 3-ب (نسخة مرشحة؛ **لم تُطبَّق على أي قاعدة غير الاختبار المحلي**)
-- نموذج التاجر المتعدد المواقع على جداول saas_* القائمة بلا جداول مستأجرين موازية:
--   مقبض تسلسلي (user001…) · عنوان لاتيني فريد للموقع · حدود الباقات من saas_plans · سجل تدقيق ثابت · حجز العناوين القديمة
--   سياسة عدم النشاط 30+14 (نشاط مصادَق فقط) · أرشفة ثم حذف منطقي مع استعادة · حجب الحذف عند وجود التزامات.
-- الأساس: portal-core.sql مطبَّق (حي منذ 2026-12-09). المرجع: docs/architecture/sabyor-gateway/TENANCY-3B-REPORT.md.
-- أليسوم: لا تدخل النموذج. لا backfill. كل ما يخص التاجر مشروط بـ saas_customers.tenant_managed (يُضبط للحسابات المنشأة من البوابة فقط).
-- لا يمسّ: saas_submit، admin.html، أي جدول orders/products، أي بيانات قائمة. idempotent: يُشغَّل مرات دون انجراف.
-- يغيّر دوال قائمة (4): _portal_customer · portal_request_site · _saas_deadline · (لا غيرها). التراجع: tenancy-core-rollback.sql (+hard).
-- التطبيق داخل معاملة واحدة صريحة مع lock_timeout (انظر خطة الترحيل).
-- ════════════════════════════════════════════════════════════════════

-- 1) أعمدة وفهارس -------------------------------------------------------------------------------------------------
alter table public.saas_customers add column if not exists handle text check (handle is null or handle ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$');
alter table public.saas_customers add column if not exists tenant_managed boolean not null default false;
alter table public.saas_customers add column if not exists sites_limit_override int check (sites_limit_override is null or sites_limit_override >= 0);
create unique index if not exists saas_customers_handle_uq on public.saas_customers (lower(handle)) where handle is not null;

alter table public.saas_plans add column if not exists max_sites int check (max_sites is null or max_sites >= 0);

alter table public.saas_sites add column if not exists lifecycle_managed boolean not null default false;
alter table public.saas_sites add column if not exists last_admin_activity_at timestamptz;
alter table public.saas_sites add column if not exists inactivity_notice_at timestamptz;
alter table public.saas_sites add column if not exists final_warning_at timestamptz;
alter table public.saas_sites add column if not exists delete_eligible_at timestamptz;
alter table public.saas_sites add column if not exists archived_at timestamptz;
alter table public.saas_sites add column if not exists blocked_notified_at timestamptz;
alter table public.saas_sites add column if not exists open_obligations int not null default 0 check (open_obligations >= 0);
-- موقع افتراضي واحد (بلا عنوان) لكل حساب تاجر؛ نطاق مستقل لا يتكرر عبر المواقع
create unique index if not exists saas_sites_default_site_uq on public.saas_sites (customer_id) where lifecycle_managed and sub is null and status <> 'deleted';
create unique index if not exists saas_sites_domain_uq on public.saas_sites (lower(domain)) where domain is not null and status <> 'deleted';
create index if not exists saas_sites_lifecycle_idx on public.saas_sites (status, last_admin_activity_at) where lifecycle_managed;

create sequence if not exists public.saas_handle_seq as bigint minvalue 1 start 1;
revoke all on sequence public.saas_handle_seq from public, anon, authenticated;

-- 2) جداول: حجز العناوين + تدقيق ثابت ---------------------------------------------------------------------------------
create table if not exists public.saas_site_labels (
  label text primary key check (label = lower(label)),
  site_id uuid references public.saas_sites (id) on delete set null,
  customer_id uuid references public.saas_customers (id) on delete cascade,
  reason text not null check (reason in ('renamed', 'purged')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now());
create index if not exists saas_site_labels_expires_idx on public.saas_site_labels (expires_at);

create table if not exists public.saas_site_events (
  id bigint generated always as identity primary key,
  site_id uuid, customer_id uuid,
  kind text not null check (char_length(kind) between 1 and 40),
  detail jsonb not null default '{}',
  actor text not null default 'system',
  created_at timestamptz not null default now());
create index if not exists saas_site_events_site_idx on public.saas_site_events (site_id, created_at desc);
create index if not exists saas_site_events_kind_idx on public.saas_site_events (kind, created_at desc);

create or replace function public._tenancy_events_immutable() returns trigger language plpgsql as $$
begin raise exception 'saas_site_events is append-only' using errcode = '42501'; end $$;
drop trigger if exists saas_site_events_immutable on public.saas_site_events;
create trigger saas_site_events_immutable before update or delete on public.saas_site_events for each row execute function public._tenancy_events_immutable();
revoke all on function public._tenancy_events_immutable() from public, anon, authenticated;

alter table public.saas_site_labels enable row level security;
alter table public.saas_site_events enable row level security;
drop policy if exists "saas admin all" on public.saas_site_labels;
create policy "saas admin all" on public.saas_site_labels for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
drop policy if exists "saas admin read" on public.saas_site_events;
create policy "saas admin read" on public.saas_site_events for select to authenticated using (public.is_saas_admin());
revoke all on public.saas_site_labels, public.saas_site_events from anon;
revoke insert, update, delete, truncate on public.saas_site_events from authenticated;   -- الكتابة عبر دوال الخادم فقط

-- 3) الباقات (الحدود قابلة للتعديل من هنا أو من لوحة المنصة بلا تعديل كود) + إعدادات مركزية + قوالب إشعار --------------------
-- حدود الباقات تعتمد على أن saas_plans محمي من الكتابة. إن كان RLS مفعَّلاً في الحي (متوقع) فلا يتغير شيء؛ وإلا يُفعَّل مع سياسة إدارة + قراءة عامة (القراءة كما كانت).
do $$ begin
  if not (select relrowsecurity from pg_class where oid = 'public.saas_plans'::regclass) then
    alter table public.saas_plans enable row level security;
    drop policy if exists "saas admin all" on public.saas_plans;
    create policy "saas admin all" on public.saas_plans for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
    drop policy if exists "saas plans read" on public.saas_plans;
    create policy "saas plans read" on public.saas_plans for select to anon, authenticated using (true);
    comment on table public.saas_plans is 'tenancy-core: rls enabled by migration';
  end if;
end $$;
insert into public.saas_plans (plan, label, inactive_days, period_days, text_credits, image_credits, max_sites, sort) values
  ('free', 'Free', null, null, 0, 0, 1, 10), ('starter', 'Starter', null, null, 0, 0, 3, 20), ('pro', 'Pro', null, null, 0, 0, 10, 30),
  ('business', 'Business', null, null, 0, 0, 25, 40), ('enterprise', 'Enterprise', null, null, 0, 0, null, 50)
on conflict (plan) do nothing;
insert into public.saas_settings (key, value) values
  ('tenancy', '{"inactive_days":30,"grace_days":14,"final_warn_days":3,"retention_days":30,"rename_cap":3,"rename_window_days":30,"redirect_days":90,"platform_domain":"sabyor.com","activity_throttle_minutes":5}')
on conflict (key) do nothing;
update public.saas_settings set value = jsonb_build_object(
  'inactive_notice', jsonb_build_object('subject', 'موقعك {site} بلا نشاط: يصبح مؤهلاً للحذف في {date}',
    'body', '{name}: لم نرصد أي نشاط إداري على {site} منذ مدة. سيصبح مؤهلاً للحذف في {date} (بعد {days} يوماً). ادخل إلى لوحتك ونفّذ أي تعديل لإلغاء ذلك تلقائياً.'),
  'inactive_final', jsonb_build_object('subject', 'تنبيه أخير: {site} يُؤرشف في {date}',
    'body', '{name}: هذا تنبيه أخير. سيُؤرشف {site} في {date} (بعد {days} أيام) إن لم تنفّذ أي نشاط إداري. حسابك ونطاقك الافتراضي لا يُحذفان.')
) || value where key = 'templates';

create or replace function public._tenancy_cfg() returns jsonb language sql stable set search_path = public as $$
  select '{"inactive_days":30,"grace_days":14,"final_warn_days":3,"retention_days":30,"rename_cap":3,"rename_window_days":30,"redirect_days":90,"platform_domain":"sabyor.com","activity_throttle_minutes":5}'::jsonb
         || coalesce((select value from public.saas_settings where key = 'tenancy'), '{}'::jsonb)
$$;

-- 4) مساعدات داخلية -----------------------------------------------------------------------------------------------------
create or replace function public._tenancy_next_handle() returns text language plpgsql security definer set search_path = public as $$
declare h text;
begin
  loop
    h := 'user' || lpad(nextval('public.saas_handle_seq')::text, 3, '0');
    exit when not exists (select 1 from public.saas_customers where lower(handle) = h)
          and not exists (select 1 from public.saas_sites where lower(sub) = h and status <> 'deleted');
  end loop;
  return h;
end $$;

create or replace function public._tenancy_addr_format(p_v text) returns text language sql immutable as $$
  select case
    when coalesce(p_v, '') = '' then 'address_required'
    when p_v ~ '[^ -~]' then 'address_not_latin'
    when p_v like 'xn--%' then 'address_punycode'
    when char_length(p_v) < 3 or char_length(p_v) > 30 then 'address_length'
    when p_v like '%--%' then 'address_double_hyphen'
    when p_v !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' then 'address_invalid'
    when p_v = any (array['www','admin','api','app','mail','saas','platform','support','help','static','cdn','ftp','smtp','imap','pop','ns1','ns2','alyssum','alyssumdz','sdp','store','shop','hub','login','account','auth','service','status','dev','test','staging','blog','docs','dashboard','sabyor','saber','root','billing','checkout','cart'])
      or p_v ~ '^user[0-9]{3,}$' then 'address_reserved'
    else null end
$$;

-- العنوان محجوز لغير مالكه: موقع قائم، أو مقبض، أو حجز قديم لم ينتهِ (يستطيع مالكه استعادته)
create or replace function public._tenancy_addr_taken(p_v text, p_customer uuid, p_site uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.saas_sites s where (lower(s.sub) = p_v or lower(s.host) = p_v) and s.status <> 'deleted' and s.id is distinct from p_site)
      or exists (select 1 from public.saas_customers c where lower(c.handle) = p_v)
      or exists (select 1 from public.saas_site_labels l where l.label = p_v and l.expires_at > now() and l.customer_id is distinct from p_customer)
$$;

create or replace function public._tenancy_event(p_site uuid, p_customer uuid, p_kind text, p_detail jsonb default '{}', p_actor text default 'system') returns void
language sql security definer set search_path = public as $$
  insert into public.saas_site_events (site_id, customer_id, kind, detail, actor) values (p_site, p_customer, p_kind, coalesce(p_detail, '{}'), coalesce(p_actor, 'system'))
$$;

create or replace function public._tenancy_site_limit(p_customer uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce(c.sites_limit_override, (select p.max_sites from public.saas_plans p where p.plan = coalesce(nullif(c.plan, ''), 'free')))
    from public.saas_customers c where c.id = p_customer
$$;

create or replace function public._tenancy_state(s public.saas_sites) returns text language sql stable set search_path = public as $$
  select case
    when s.status = 'deleting' and s.archived_at is not null then 'archived'
    when s.status = 'deleted' then 'closed'
    when s.status = 'active' and s.final_warning_at is not null and s.open_obligations > 0 and s.blocked_notified_at is not null then 'deletion_blocked'
    when s.status = 'active' and s.final_warning_at is not null then 'final_warning'
    when s.status = 'active' and s.inactivity_notice_at is not null then 'inactive_notice'
    else s.status end
$$;
revoke all on function public._tenancy_next_handle(), public._tenancy_addr_format(text), public._tenancy_addr_taken(text, uuid, uuid),
  public._tenancy_event(uuid, uuid, text, jsonb, text), public._tenancy_site_limit(uuid), public._tenancy_state(public.saas_sites), public._tenancy_cfg() from public, anon, authenticated;

-- 5) حساب التاجر: المقبض يُولَّد عند إنشاء العميل من البوابة فقط (أليسوم والعملاء المربوطون إدارياً لا يُمسّون)
create or replace function public._portal_customer(p_create boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); c uuid; em text;
begin
  if u is null then return null; end if;
  select id into c from public.saas_customers where owner_uid = u;
  if c is null and p_create then
    select email into em from auth.users where id = u;
    insert into public.saas_customers (name, email, status, owner_uid, tenant_managed, handle)
    values (left(coalesce(nullif(split_part(coalesce(em, ''), '@', 1), ''), 'customer'), 120), left(em, 160), 'lead', u, true, public._tenancy_next_handle())
    on conflict (owner_uid) do nothing returning id into c;
    if c is null then select id into c from public.saas_customers where owner_uid = u; end if;
    if c is not null then perform public._tenancy_event(null, c, 'account_created', '{}', 'owner'); end if;
  end if;
  return c;
end $$;
revoke all on function public._portal_customer(boolean) from public, anon, authenticated;

-- 6) نشاط الموقع القديم لا يطبَّق على مواقع التاجر: تُستثنى مهلة last_seen (النبضة العامة قابلة للانتحال)؛ ينتهي الاشتراك كما كان
create or replace function public._saas_deadline(s saas_sites) returns timestamptz language plpgsql stable set search_path to 'public' as $$
declare p public.saas_plans; d1 timestamptz; d timestamptz;
begin
  if coalesce(s.plan, '') = 'owner' then return null; end if;                           -- المتجر التجريبي (ALYSSUM): لا موعد إغلاق ولا انتهاء اشتراك
  select * into p from public.saas_plans where plan = coalesce(s.plan, 'public');
  if p.inactive_days is not null and not coalesce(s.lifecycle_managed, false) then d1 := coalesce(s.last_seen, s.created_at) + (p.inactive_days || ' days')::interval; end if;
  d := case when d1 is null then s.sub_ends_at when s.sub_ends_at is null then d1 else least(d1, s.sub_ends_at) end;
  if d is not null and s.extended_until is not null then d := greatest(d, s.extended_until); end if;
  return d;
end $$;

-- 7) طلب موقع جديد (يحلّ محل نسخة portal-core): عنوان لاتيني فريد، الموقع الأول بلا عنوان على مقبض الحساب، حدود الباقة في الخادم
create or replace function public.portal_request_site(p_name text, p_sub text default null, p_kind text default 'ask', p_mode text default 'platform', p_domain text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid; cid uuid; sid uuid; tid uuid; tnum bigint; em text; cust public.saas_customers; lim int; used int; err text; cfg jsonb := public._tenancy_cfg();
  nm text := btrim(coalesce(p_name, ''));
  sb text := lower(btrim(coalesce(p_sub, '')));
  kd text := coalesce(nullif(btrim(p_kind), ''), 'ask');
  md text := coalesce(nullif(btrim(p_mode), ''), 'platform');
  dm text := lower(btrim(coalesce(p_domain, '')));
  pd text := lower(cfg ->> 'platform_domain');
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  u := public._portal_uid();
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(nm) not between 2 and 120 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if kd not in ('physical', 'digital', 'ask') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if md not in ('platform', 'own', 'request') then return jsonb_build_object('ok', false, 'error', 'bad_mode'); end if;
  if sb <> '' then
    err := public._tenancy_addr_format(sb);
    if err is not null then return jsonb_build_object('ok', false, 'error', err); end if;
  end if;
  if md in ('own', 'request') then
    if char_length(dm) > 120 or dm !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' or dm = pd or dm like '%.' || pd then return jsonb_build_object('ok', false, 'error', 'bad_domain'); end if;
  else dm := ''; end if;

  cid := public._portal_customer(true);
  select * into cust from public.saas_customers where id = cid for update;                 -- يسلسل طلبات الحساب الواحد: لا تجاوز للحد بتزامن
  if not coalesce(cust.tenant_managed, false) then return jsonb_build_object('ok', false, 'error', 'account_not_tenant'); end if;
  if sb <> '' and public._tenancy_addr_taken(sb, cid) then return jsonb_build_object('ok', false, 'error', 'address_taken'); end if;
  if sb = '' and exists (select 1 from public.saas_sites where customer_id = cid and lifecycle_managed and sub is null and status <> 'deleted') then
    return jsonb_build_object('ok', false, 'error', 'address_required');                   -- أي موقع إضافي يتطلب عنواناً لاتينياً
  end if;
  if dm <> '' and exists (select 1 from public.saas_sites where lower(domain) = dm and status <> 'deleted') then return jsonb_build_object('ok', false, 'error', 'domain_taken'); end if;

  lim := public._tenancy_site_limit(cid);
  if lim is null then return jsonb_build_object('ok', false, 'error', 'limit_not_configured'); end if;
  select count(*) into used from public.saas_sites where customer_id = cid and status <> 'deleted';   -- المسودة والأرشيف يُحتسبان؛ المحذوف نهائياً/الملغى لا
  if used >= lim then return jsonb_build_object('ok', false, 'error', 'site_limit_reached', 'limit', lim, 'used', used); end if;

  if (select count(*) from public.saas_sites where customer_id = cid and status in ('requested', 'provisioning')) >= 3 then return jsonb_build_object('ok', false, 'error', 'too_many_open'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 hour') >= 3 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 day') >= 5 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;

  begin
    insert into public.saas_sites (customer_id, name, sub, domain_mode, domain, domain_status, status, lifecycle_managed, last_admin_activity_at)
    values (cid, nm, nullif(sb, ''), md, nullif(dm, ''), case when md in ('own', 'request') then 'requested' else 'none' end, 'requested', true, now())
    returning id into sid;
  exception when unique_violation then
    get stacked diagnostics err = constraint_name;
    return jsonb_build_object('ok', false, 'error', case err when 'saas_sites_domain_uq' then 'domain_taken' when 'saas_sites_default_site_uq' then 'address_required' else 'address_taken' end);
  end;
  select email into em from auth.users where id = u;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority, opened_by)
  values ('site_create', left('طلب موقع جديد: ' || nm, 200), '',
          jsonb_build_object('new', jsonb_strip_nulls(jsonb_build_object('name', nm, 'sub', nullif(sb, ''), 'mode', md, 'domain', nullif(dm, ''), 'kind', kd, 'source', 'portal'))),
          sid, cid, null, jsonb_build_object('email', em), 'normal', u)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', left('طلب موقع جديد: ' || nm, 200));
  perform public._tenancy_event(sid, cid, 'site_requested', jsonb_build_object('address', nullif(sb, ''), 'mode', md), 'owner');
  return jsonb_build_object('ok', true, 'site_id', sid, 'ticket_num', tnum, 'stage', 'review', 'address', nullif(sb, ''),
                            'host', coalesce(nullif(sb, ''), cust.handle) || '.' || pd);
end $$;

-- 8) حساب التاجر (للوحة «مساحة عملي»/«مواقعي»): المقبض والباقة والحد والمستعمل. p_create=true ينشئ الحساب والمقبض عند أول دخول مؤكَّد.
create or replace function public.portal_account(p_create boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); cid uuid; c public.saas_customers; used int; cfg jsonb := public._tenancy_cfg();
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  cid := public._portal_customer(coalesce(p_create, false));
  if cid is null then return jsonb_build_object('ok', true, 'exists', false); end if;
  select * into c from public.saas_customers where id = cid;
  if not coalesce(c.tenant_managed, false) then return jsonb_build_object('ok', false, 'error', 'account_not_tenant'); end if;
  select count(*) into used from public.saas_sites where customer_id = cid and status <> 'deleted';
  return jsonb_build_object('ok', true, 'exists', true, 'handle', c.handle, 'host', c.handle || '.' || (cfg ->> 'platform_domain'),
                            'plan', coalesce(nullif(c.plan, ''), 'free'), 'limit', public._tenancy_site_limit(cid), 'used', used);
end $$;

-- 9) إعادة تسمية عنوان الموقع: سقف التغيير، حجز العنوان القديم، تحويل 301 مدة redirect_days
create or replace function public.portal_rename_site(p_site uuid, p_sub text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); s public.saas_sites; cid uuid; v text := lower(btrim(coalesce(p_sub, ''))); err text; cfg jsonb := public._tenancy_cfg(); n int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed
   where s2.id = p_site and s2.lifecycle_managed for update of s2;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  cid := s.customer_id;
  if s.status not in ('requested', 'provisioning', 'active') then return jsonb_build_object('ok', false, 'error', 'not_active'); end if;
  err := public._tenancy_addr_format(v);
  if err is not null then return jsonb_build_object('ok', false, 'error', err); end if;
  if v = lower(coalesce(s.sub, '')) then return jsonb_build_object('ok', true, 'address', v, 'unchanged', true); end if;
  if public._tenancy_addr_taken(v, cid, s.id) then return jsonb_build_object('ok', false, 'error', 'address_taken'); end if;
  select count(*) into n from public.saas_site_events where site_id = s.id and kind = 'address_renamed' and created_at > now() - ((cfg ->> 'rename_window_days')::int || ' days')::interval;
  if n >= (cfg ->> 'rename_cap')::int then return jsonb_build_object('ok', false, 'error', 'rename_limit'); end if;
  begin
    update public.saas_sites set sub = v where id = s.id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'address_taken');
  end;
  if s.sub is not null then
    insert into public.saas_site_labels (label, site_id, customer_id, reason, expires_at)
    values (lower(s.sub), s.id, cid, 'renamed', now() + ((cfg ->> 'redirect_days')::int || ' days')::interval)
    on conflict (label) do update set site_id = excluded.site_id, customer_id = excluded.customer_id, reason = 'renamed', expires_at = excluded.expires_at;
  end if;
  delete from public.saas_site_labels where label = v and customer_id = cid;                -- أخذ المالك عنوانه القديم يرفع حجزه
  perform public._tenancy_event(s.id, cid, case when s.sub is null then 'address_set' else 'address_renamed' end, jsonb_build_object('from', s.sub, 'to', v), 'owner');   -- التسمية الأولى لا تُحتسب ضمن السقف
  return jsonb_build_object('ok', true, 'address', v);
end $$;

-- 10) نشاط مؤهل: مالك مصادَق بإجراء إداري فعلي فقط. لا زيارات ولا روبوتات ولا نبضة عامة. يلغي تنبيه عدم النشاط تلقائياً.
create or replace function public.saas_touch_activity(p_site uuid, p_kind text default 'admin_action') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); s public.saas_sites; cfg jsonb := public._tenancy_cfg(); cancelled boolean := false;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if coalesce(p_kind, '') not in ('site_edit', 'product_edit', 'settings_edit', 'admin_action') then return jsonb_build_object('ok', false, 'error', 'not_qualifying'); end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed
   where s2.id = p_site and s2.lifecycle_managed for update of s2;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if s.status = 'deleting' and s.archived_at is not null then return jsonb_build_object('ok', false, 'error', 'archived'); end if;
  if s.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'not_active'); end if;
  if s.inactivity_notice_at is null and s.last_admin_activity_at is not null
     and s.last_admin_activity_at > now() - ((cfg ->> 'activity_throttle_minutes')::int || ' minutes')::interval then
    return jsonb_build_object('ok', true, 'throttled', true);
  end if;
  cancelled := s.inactivity_notice_at is not null;
  update public.saas_sites set last_admin_activity_at = now(), inactivity_notice_at = null, final_warning_at = null, delete_eligible_at = null, blocked_notified_at = null where id = s.id;
  if cancelled then perform public._tenancy_event(s.id, s.customer_id, 'deletion_cancelled', jsonb_build_object('reason', 'activity', 'kind', p_kind), 'owner'); end if;
  return jsonb_build_object('ok', true, 'cancelled', cancelled);
end $$;

-- 11) حالة دورة حياة موقعي (للمالك فقط) + استعادة موقع مؤرشف خلال المهلة
create or replace function public.portal_site_lifecycle(p_site uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); s public.saas_sites;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed where s2.id = p_site and s2.lifecycle_managed;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'state', public._tenancy_state(s), 'last_activity_at', s.last_admin_activity_at,
    'notice_at', s.inactivity_notice_at, 'delete_eligible_at', s.delete_eligible_at, 'final_warning_at', s.final_warning_at,
    'archived_at', s.archived_at, 'purge_at', case when s.archived_at is not null then s.deletion_at end, 'has_obligations', s.open_obligations > 0));
end $$;

create or replace function public.portal_restore_site(p_site uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); s public.saas_sites;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed
   where s2.id = p_site and s2.lifecycle_managed for update of s2;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not (s.status = 'deleting' and s.archived_at is not null) then return jsonb_build_object('ok', false, 'error', 'not_archived'); end if;
  update public.saas_sites set status = 'active', closed_reason = null, archived_at = null, inactivity_notice_at = null, final_warning_at = null,
         delete_eligible_at = null, blocked_notified_at = null, last_admin_activity_at = now() where id = s.id;
  perform public._tenancy_event(s.id, s.customer_id, 'restored', '{}', 'owner');
  return jsonb_build_object('ok', true);
end $$;

-- 12) للخلفية/المنصة فقط: عدّاد الالتزامات المعلّقة (طلبات/عمليات/نزاعات) الذي يمنع الحذف. المالك لا يستطيع كتابته.
create or replace function public.saas_site_set_obligations(p_site uuid, p_count int) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_saas_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin')) then raise exception 'unauthorized' using errcode = '42501'; end if;
  if p_count is null or p_count < 0 then return jsonb_build_object('ok', false, 'error', 'bad_count'); end if;
  update public.saas_sites set open_obligations = p_count, blocked_notified_at = case when p_count = 0 then null else blocked_notified_at end where id = p_site and lifecycle_managed;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 13) المجدول: يُستدعى من مهمة مجدولة أو من المزوّد. p_now للاختبار/المنصة فقط (لا يُمرَّر للمالك: الاستدعاء يتحقق من الصلاحية).
create or replace function public.saas_tenant_lifecycle_run(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.saas_sites; cfg jsonb := public._tenancy_cfg(); inact interval; grace interval; fw interval; ret interval; elig timestamptz; late boolean;
        noticed int := 0; warned int := 0; archived int := 0; blocked int := 0; purged int := 0; r int;
begin
  if not (public.is_saas_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin')) then raise exception 'unauthorized' using errcode = '42501'; end if;
  inact := ((cfg ->> 'inactive_days')::int || ' days')::interval; grace := ((cfg ->> 'grace_days')::int || ' days')::interval;
  fw := ((cfg ->> 'final_warn_days')::int || ' days')::interval; ret := ((cfg ->> 'retention_days')::int || ' days')::interval;

  for s in select * from public.saas_sites where lifecycle_managed and status = 'active' and coalesce(plan, '') <> 'owner' order by id for update skip locked loop   -- استثناء: باقة owner (ALYSSUM) لا تخضع لسياسة عدم النشاط
    if s.inactivity_notice_at is null then
      if p_now - greatest(coalesce(s.last_admin_activity_at, s.created_at), coalesce(s.activated_at, s.created_at)) >= inact then   -- التفعيل يبدأ العدّ لا انتظار الموافقة
        elig := p_now + grace;
        update public.saas_sites set inactivity_notice_at = p_now, delete_eligible_at = elig, final_warning_at = null, blocked_notified_at = null where id = s.id;
        select * into s from public.saas_sites where id = s.id;
        r := public._saas_queue(s, 'inactive_notice', 'n:' || to_char(elig, 'YYYY-MM-DD'), jsonb_build_object('days', (cfg ->> 'grace_days')::int, 'date', to_char(elig, 'YYYY-MM-DD')));
        perform public._tenancy_event(s.id, s.customer_id, 'inactivity_notice', jsonb_build_object('delete_eligible_at', elig, 'queued', r));
        noticed := noticed + 1;
      end if;
    elsif s.final_warning_at is null then
      if p_now >= s.delete_eligible_at - fw then                                        -- لا حذف قبل تنبيه أخير بثلاثة أيام على الأقل ولو تأخر المجدول
        late := p_now >= s.delete_eligible_at;
        elig := case when late then p_now + fw else s.delete_eligible_at end;
        update public.saas_sites set final_warning_at = p_now, delete_eligible_at = elig where id = s.id;
        select * into s from public.saas_sites where id = s.id;
        r := public._saas_queue(s, 'inactive_final', 'f:' || to_char(elig, 'YYYY-MM-DD'), jsonb_build_object('days', (cfg ->> 'final_warn_days')::int, 'date', to_char(elig, 'YYYY-MM-DD')));
        perform public._tenancy_event(s.id, s.customer_id, 'final_warning', jsonb_build_object('delete_eligible_at', elig, 'postponed', late, 'queued', r));
        warned := warned + 1;
      end if;
    elsif p_now >= s.delete_eligible_at then
      if s.open_obligations > 0 then
        if s.blocked_notified_at is null then
          update public.saas_sites set blocked_notified_at = p_now where id = s.id;
          perform public._tenancy_event(s.id, s.customer_id, 'deletion_blocked', jsonb_build_object('obligations', s.open_obligations));
          blocked := blocked + 1;
        end if;
      else
        update public.saas_sites set status = 'deleting', closed_reason = 'inactive', archived_at = p_now, deletion_at = p_now + ret, blocked_notified_at = null where id = s.id;
        perform public._tenancy_event(s.id, s.customer_id, 'archived', jsonb_build_object('purge_at', p_now + ret));
        archived := archived + 1;
      end if;
    end if;
  end loop;

  for s in select * from public.saas_sites where lifecycle_managed and status = 'deleting' and archived_at is not null and deletion_at <= p_now and coalesce(plan, '') <> 'owner' order by id for update skip locked loop
    if s.open_obligations > 0 then
      if s.blocked_notified_at is null then
        update public.saas_sites set blocked_notified_at = p_now where id = s.id;
        perform public._tenancy_event(s.id, s.customer_id, 'purge_blocked', jsonb_build_object('obligations', s.open_obligations));
        blocked := blocked + 1;
      end if;
    else
      update public.saas_sites set status = 'deleted' where id = s.id;                  -- حذف منطقي؛ الحساب والمقبض والنطاق الافتراضي والطلبات والسجلات المالية لا تُمسّ
      if s.sub is not null then
        insert into public.saas_site_labels (label, site_id, customer_id, reason, expires_at)
        values (lower(s.sub), s.id, s.customer_id, 'purged', p_now + ((cfg ->> 'redirect_days')::int || ' days')::interval)
        on conflict (label) do update set site_id = excluded.site_id, customer_id = excluded.customer_id, reason = 'purged', expires_at = excluded.expires_at;
      end if;
      perform public._tenancy_event(s.id, s.customer_id, 'purged', '{}');
      purged := purged + 1;
    end if;
  end loop;
  return jsonb_build_object('noticed', noticed, 'final_warned', warned, 'archived', archived, 'blocked', blocked, 'purged', purged);
end $$;

-- 14) حلّ عنوان فرعي (للموزّع/Worker بدور الخدمة فقط): حساب | موقع | تحويل من عنوان قديم | مجهول
create or replace function public.tenancy_resolve_label(p_label text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text := lower(btrim(coalesce(p_label, ''))); c public.saas_customers; s public.saas_sites; l public.saas_site_labels;
begin
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin')) then raise exception 'unauthorized' using errcode = '42501'; end if;
  select * into s from public.saas_sites where lower(sub) = v and lifecycle_managed and status <> 'deleted';
  if s.id is not null then return jsonb_build_object('kind', 'site', 'site_id', s.id, 'customer_id', s.customer_id, 'status', s.status, 'state', public._tenancy_state(s)); end if;
  select * into c from public.saas_customers where lower(handle) = v and tenant_managed;
  if c.id is not null then
    select * into s from public.saas_sites where customer_id = c.id and lifecycle_managed and sub is null and status <> 'deleted';
    return jsonb_strip_nulls(jsonb_build_object('kind', 'account', 'customer_id', c.id, 'default_site_id', s.id, 'default_site_status', s.status));
  end if;
  select * into l from public.saas_site_labels where label = v and expires_at > now();
  if l.label is not null then
    select * into s from public.saas_sites where id = l.site_id;
    return jsonb_strip_nulls(jsonb_build_object('kind', case when l.reason = 'renamed' and s.id is not null and s.status <> 'deleted' then 'redirect' else 'gone' end,
                                                'site_id', s.id, 'to', s.sub, 'customer_id', l.customer_id));
  end if;
  return jsonb_build_object('kind', 'unknown');
end $$;

-- 15) الصلاحيات
revoke all on function public.portal_account(boolean), public.portal_rename_site(uuid, text), public.saas_touch_activity(uuid, text), public.portal_site_lifecycle(uuid),
  public.portal_restore_site(uuid), public.saas_site_set_obligations(uuid, int), public.saas_tenant_lifecycle_run(timestamptz), public.tenancy_resolve_label(text) from public, anon;
grant execute on function public.portal_account(boolean), public.portal_rename_site(uuid, text), public.saas_touch_activity(uuid, text), public.portal_site_lifecycle(uuid),
  public.portal_restore_site(uuid), public.saas_site_set_obligations(uuid, int), public.saas_tenant_lifecycle_run(timestamptz) to authenticated;   -- الأخيرتان: فحص الصلاحية داخل الدالة
revoke all on function public.tenancy_resolve_label(text) from authenticated;                                                                          -- الموزّع بدور الخدمة فقط

-- 16) دوال مساعدة غير مميّزة: تثبيت search_path (طُبّق حياً كترحيل tenancy_core_v1_search_path).
alter function public._tenancy_events_immutable() set search_path = public;
alter function public._tenancy_addr_format(text) set search_path = public;
