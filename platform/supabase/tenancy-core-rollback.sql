-- tenancy-core-rollback.sql — تراجع «ناعم» عن tenancy-core.sql: يعيد الدوال الثلاث القائمة حرفياً ويُسقط الدوال الجديدة والسياسات والقوالب.
-- **لا يحذف أي عمود ولا جدول ولا بيانات** (المقابض/السجل/الحجوزات تبقى) فلا فقد بيانات بعد وجود تجار. للتنظيف الكامل: tenancy-core-rollback-hard.sql.
-- بعد التراجع تعود بوابة SDP إلى سلوك portal-core.sql (عنوان إجباري للوضع «platform»، بلا حدود باقات، بلا مقبض جديد).

drop function if exists public.portal_account(boolean), public.portal_rename_site(uuid, text), public.saas_touch_activity(uuid, text), public.portal_site_lifecycle(uuid),
  public.portal_restore_site(uuid), public.saas_site_set_obligations(uuid, int), public.saas_tenant_lifecycle_run(timestamptz), public.tenancy_resolve_label(text);

create or replace function public.portal_request_site(p_name text, p_sub text default null, p_kind text default 'ask', p_mode text default 'platform', p_domain text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid; cid uuid; sid uuid; tid uuid; tnum bigint; em text;
  nm text := btrim(coalesce(p_name, ''));
  sb text := lower(btrim(coalesce(p_sub, '')));
  kd text := coalesce(nullif(btrim(p_kind), ''), 'ask');
  md text := coalesce(nullif(btrim(p_mode), ''), 'platform');
  dm text := lower(btrim(coalesce(p_domain, '')));
  reserved text[] := array['www', 'admin', 'api', 'app', 'mail', 'saas', 'platform', 'support', 'help', 'static', 'cdn', 'ftp', 'smtp', 'imap', 'pop', 'ns1', 'ns2', 'alyssum', 'alyssumdz', 'sdp', 'store', 'shop', 'hub', 'login', 'account', 'auth', 'service', 'status', 'dev', 'test', 'staging', 'blog', 'docs'];
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  u := public._portal_uid();
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(nm) not between 2 and 120 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if kd not in ('physical', 'digital', 'ask') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if md not in ('platform', 'own', 'request') then return jsonb_build_object('ok', false, 'error', 'bad_mode'); end if;
  if md = 'platform' or sb <> '' then
    if sb !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or sb like '%--%' then return jsonb_build_object('ok', false, 'error', 'bad_sub'); end if;
    if sb = any (reserved) then return jsonb_build_object('ok', false, 'error', 'sub_reserved'); end if;
  else sb := null; end if;
  if md in ('own', 'request') then
    if char_length(dm) > 120 or dm !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then return jsonb_build_object('ok', false, 'error', 'bad_domain'); end if;
  else dm := ''; end if;
  if sb is not null and exists (select 1 from public.saas_sites where (lower(sub) = sb or lower(host) = sb) and status <> 'deleted') then
    return jsonb_build_object('ok', false, 'error', 'sub_taken');
  end if;

  cid := public._portal_customer(true);
  -- حدود لكل uid (سطل مستقل عن سقف saas_submit العالمي): ≤3 مفتوحة، 3/ساعة، 5/يوم — تُعاد قيمة لا استثناء
  if (select count(*) from public.saas_sites where customer_id = cid and status in ('requested', 'provisioning')) >= 3 then return jsonb_build_object('ok', false, 'error', 'too_many_open'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 hour') >= 3 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 day') >= 5 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;

  begin
    insert into public.saas_sites (customer_id, name, sub, domain_mode, domain, domain_status, status)
    values (cid, nm, sb, md, nullif(dm, ''), case when md in ('own', 'request') then 'requested' else 'none' end, 'requested')
    returning id into sid;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'sub_taken');
  end;
  select email into em from auth.users where id = u;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority, opened_by)
  values ('site_create', left('طلب موقع جديد: ' || nm, 200), '',
          jsonb_build_object('new', jsonb_strip_nulls(jsonb_build_object('name', nm, 'sub', sb, 'mode', md, 'domain', nullif(dm, ''), 'kind', kd, 'source', 'portal'))),
          sid, cid, null, jsonb_build_object('email', em), 'normal', u)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', left('طلب موقع جديد: ' || nm, 200));
  return jsonb_build_object('ok', true, 'site_id', sid, 'ticket_num', tnum, 'stage', 'review');
end $$;

create or replace function public._portal_customer(p_create boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); c uuid; em text;
begin
  if u is null then return null; end if;
  select id into c from public.saas_customers where owner_uid = u;
  if c is null and p_create then
    select email into em from auth.users where id = u;
    insert into public.saas_customers (name, email, status, owner_uid)
    values (left(coalesce(nullif(split_part(coalesce(em, ''), '@', 1), ''), 'customer'), 120), left(em, 160), 'lead', u)
    on conflict (owner_uid) do nothing returning id into c;
    if c is null then select id into c from public.saas_customers where owner_uid = u; end if;
  end if;
  return c;
end $$;

create or replace function public._saas_deadline(s saas_sites) returns timestamptz language plpgsql stable set search_path to 'public' as $$
declare p public.saas_plans; d1 timestamptz; d timestamptz;
begin
  select * into p from public.saas_plans where plan = coalesce(s.plan, 'public');
  if p.inactive_days is not null then d1 := coalesce(s.last_seen, s.created_at) + (p.inactive_days || ' days')::interval; end if;
  d := case when d1 is null then s.sub_ends_at when s.sub_ends_at is null then d1 else least(d1, s.sub_ends_at) end;
  if d is not null and s.extended_until is not null then d := greatest(d, s.extended_until); end if;
  return d;
end $$;

drop function if exists public._tenancy_state(public.saas_sites), public._tenancy_site_limit(uuid), public._tenancy_event(uuid, uuid, text, jsonb, text),
  public._tenancy_addr_taken(text, uuid, uuid), public._tenancy_addr_format(text), public._tenancy_next_handle(), public._tenancy_cfg();
update public.saas_settings set value = value - 'inactive_notice' - 'inactive_final' where key = 'templates';
