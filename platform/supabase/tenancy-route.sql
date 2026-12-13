-- tenancy-route: التوجيه العلني للموزّع + طلب/إزالة نطاق خاص بالموقع (يأتي بعد tenancy-core.sql).
-- idempotent. لا جداول جديدة. لا تلمس أي صف قائم. موقع أليسوم (lifecycle_managed=false) لا يظهر هنا أبداً.

-- 1) tenancy_route: يستدعيه موزّع Cloudflare بالمفتاح العام (anon). يعيد الحد الأدنى فقط: النوع والحالة، بلا أسماء ولا بريد ولا معرّفات.
create or replace function public.tenancy_route(p_host text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h text := lower(btrim(coalesce(p_host, '')));
  pd text := lower(public._tenancy_cfg() ->> 'platform_domain');
  lbl text; s public.saas_sites; c public.saas_customers; l public.saas_site_labels;
begin
  if char_length(h) not between 3 and 253 or h !~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$' then return jsonb_build_object('kind', 'unknown'); end if;
  if h like '%.' || pd then
    lbl := left(h, char_length(h) - char_length(pd) - 1);
    if lbl = '' or position('.' in lbl) > 0 then return jsonb_build_object('kind', 'unknown'); end if;
    select * into s from public.saas_sites where lower(sub) = lbl and lifecycle_managed and status <> 'deleted';
    if s.id is not null then
      return jsonb_strip_nulls(jsonb_build_object('kind', 'site', 'state', public._tenancy_state(s), 'status', s.status, 'source', case when s.status = 'active' then s.source end));
    end if;
    select * into c from public.saas_customers where lower(handle) = lbl and tenant_managed;
    if c.id is not null then
      select * into s from public.saas_sites where customer_id = c.id and lifecycle_managed and sub is null and status <> 'deleted';
      return jsonb_strip_nulls(jsonb_build_object('kind', 'account', 'state', case when s.id is null then 'no_site' else public._tenancy_state(s) end,
                                                  'status', s.status, 'source', case when s.status = 'active' then s.source end));
    end if;
    select * into l from public.saas_site_labels where label = lbl and expires_at > now();
    if l.label is not null then
      select * into s from public.saas_sites where id = l.site_id;
      if l.reason = 'renamed' and s.id is not null and s.status <> 'deleted' and s.sub is not null then
        return jsonb_build_object('kind', 'redirect', 'to', s.sub);
      end if;
      return jsonb_build_object('kind', 'gone');
    end if;
    return jsonb_build_object('kind', 'unknown');
  end if;
  -- نطاق خاص بالتاجر
  select * into s from public.saas_sites where lower(domain) = h and lifecycle_managed and status <> 'deleted';
  if s.id is not null then
    return jsonb_strip_nulls(jsonb_build_object('kind', 'site', 'state', public._tenancy_state(s), 'status', s.status, 'source', case when s.status = 'active' then s.source end));
  end if;
  return jsonb_build_object('kind', 'unknown');
end $$;

-- 2) portal_set_domain: التاجر يطلب ربط نطاقه بموقعه. لا يستهلك حصة مواقع ولا ينشئ موقعاً. التفعيل الفعلي (Cloudflare) يتم لاحقاً.
create or replace function public.portal_set_domain(p_site uuid, p_domain text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._portal_uid(); s public.saas_sites; cfg jsonb := public._tenancy_cfg(); pd text := lower(cfg ->> 'platform_domain');
  dm text := lower(btrim(coalesce(p_domain, '')));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(dm) > 120 or dm !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' or dm = pd or dm like '%.' || pd then
    return jsonb_build_object('ok', false, 'error', 'bad_domain');
  end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed
   where s2.id = p_site and s2.lifecycle_managed for update of s2;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if s.status not in ('requested', 'provisioning', 'active') then return jsonb_build_object('ok', false, 'error', 'not_active'); end if;
  if lower(coalesce(s.domain, '')) = dm then return jsonb_build_object('ok', true, 'domain', dm, 'status', coalesce(s.domain_status, 'requested'), 'unchanged', true, 'target', 'origin.' || pd); end if;
  if exists (select 1 from public.saas_sites where lower(domain) = dm and status <> 'deleted' and id <> s.id) then return jsonb_build_object('ok', false, 'error', 'domain_taken'); end if;
  begin
    update public.saas_sites set domain = dm, domain_mode = 'own', domain_status = 'requested', cf_hostname_id = null, cf_status = null, ssl_status = null, cf_checked_at = null where id = s.id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'domain_taken');
  end;
  perform public._tenancy_event(s.id, s.customer_id, case when s.domain is null then 'domain_requested' else 'domain_changed' end, jsonb_build_object('from', s.domain, 'to', dm), 'owner');
  return jsonb_build_object('ok', true, 'domain', dm, 'status', 'requested', 'target', 'origin.' || pd);
end $$;

-- 3) portal_remove_domain: يفصل النطاق عن الموقع فقط (الموقع والنطاق الفرعي يبقيان). ملكية النطاق لصاحبه لا تُمسّ.
create or replace function public.portal_remove_domain(p_site uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); s public.saas_sites;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s2.* into s from public.saas_sites s2 join public.saas_customers c on c.id = s2.customer_id and c.owner_uid = u and c.tenant_managed
   where s2.id = p_site and s2.lifecycle_managed for update of s2;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if s.domain is null then return jsonb_build_object('ok', true, 'unchanged', true); end if;
  update public.saas_sites set domain = null, domain_mode = 'platform', domain_status = 'none', cf_status = null, ssl_status = null, cf_checked_at = null where id = s.id;
  perform public._tenancy_event(s.id, s.customer_id, 'domain_removed', jsonb_build_object('domain', s.domain, 'cf_hostname_id', s.cf_hostname_id), 'owner');
  return jsonb_build_object('ok', true, 'cf_hostname_id', s.cf_hostname_id);
end $$;

revoke all on function public.tenancy_route(text), public.portal_set_domain(uuid, text), public.portal_remove_domain(uuid) from public, anon, authenticated;
grant execute on function public.tenancy_route(text) to anon, authenticated;          -- علني بالتصميم: يعيد النوع والحالة فقط
grant execute on function public.portal_set_domain(uuid, text), public.portal_remove_domain(uuid) to authenticated;
