-- مخطط محلي يطابق الحي: أعمدة/قيود/فهارس/زنادات/دوال منسوخة من الحي (قراءة فقط يوم المراجعة). لا اتصال بالحي.
create role anon nologin; create role authenticated nologin; create role authenticator login noinherit; grant anon, authenticated to authenticator;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('request.jwt.claim.email', true), 'sub', current_setting('request.jwt.claim.sub', true)) $$;
create table public.saas_admins (email text primary key);
create function public.is_saas_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists (select 1 from public.saas_admins where lower(email)=lower(coalesce(auth.jwt()->>'email',''))) $$;

create table public.saas_plans (plan text primary key, label text not null, inactive_days int, period_days int, text_credits int, image_credits int, price numeric, note text not null default '', active boolean not null default true, sort int not null default 0, created_at timestamptz not null default now());
insert into public.saas_plans (plan,label,inactive_days,period_days,text_credits,image_credits) values ('public','عام',30,null,30,3),('owner','مالك المنصة',null,null,null,null);
create table public.saas_settings (key text primary key, value jsonb not null default '{}', updated_at timestamptz not null default now());
insert into public.saas_settings (key,value) values
 ('templates', jsonb_build_object('warn',jsonb_build_object('subject','موقعك {site} سيُغلق بعد {days} يوم','body','{name}: {site} {date}'),'deleted',jsonb_build_object('subject','تم حذف موقعك {site}','body','{name}: حُذف {site} في {date} ({reason})'),'delwarn',jsonb_build_object('subject','x','body','x'),'deleting',jsonb_build_object('subject','يُحذف {site}','body','{date}'),'suspended',jsonb_build_object('subject','أُوقف {site}','body','{reason}'),'reactivated',jsonb_build_object('subject','أُعيد {site}','body','{url}'))),
 ('notify','{"country":"213","channels":["email","whatsapp"]}'),('lifecycle','{"warn_days":[7,3,1],"delete_warn_days":[7,1]}');

create table public.saas_customers (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 1 and 120), email text check (char_length(email)<=160), phone text check (char_length(phone)<=40), plan text check (char_length(plan)<=30), status text not null default 'lead' check (status in ('lead','active','suspended','churned')), notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.saas_sites (id uuid primary key default gen_random_uuid(), customer_id uuid references public.saas_customers(id) on delete set null, name text not null check (char_length(name) between 1 and 120), sub text check (char_length(sub)<=40), origin text unique check (char_length(origin)<=200), domain_mode text not null default 'platform' check (domain_mode in ('platform','own','request')), domain text check (char_length(domain)<=120), domain_status text not null default 'none' check (domain_status in ('none','requested','dns_ready','connected','rejected')), dns jsonb, status text not null default 'requested' check (status in ('requested','provisioning','active','suspended','deleting','deleted')), plan text check (char_length(plan)<=30), deletion_at timestamptz, version text, last_seen timestamptz, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), activated_at timestamptz, api_mode text not null default 'shared' check (api_mode in ('shared','own','off')), api_token text default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''), ai_text_left int, ai_image_left int, sub_ends_at timestamptz, extended_until timestamptz, closed_reason text, services jsonb not null default '{}', host text, source text, ai_video_left int default 0);
create unique index saas_sites_sub_uq on public.saas_sites (lower(sub)) where sub is not null and status <> 'deleted';
create unique index saas_sites_api_token_uq on public.saas_sites (api_token);
create table public.saas_tickets (id uuid primary key default gen_random_uuid(), num bigserial, kind text not null check (kind in ('site_create','site_delete','site_delete_cancel','domain_request','domain_link','domain_dns','support','billing','service_activation','other')), status text not null default 'new' check (status in ('new','open','waiting','resolved','rejected')), priority text not null default 'normal' check (priority in ('low','normal','high','urgent')), subject text not null check (char_length(subject) between 1 and 200), body text check (char_length(body)<=6000), payload jsonb default '{}', site_id uuid references public.saas_sites(id) on delete set null, customer_id uuid references public.saas_customers(id) on delete set null, origin text, contact jsonb, assignee text, admin_read boolean default false, first_response_at timestamptz, resolved_at timestamptz, last_customer_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.saas_messages (id uuid primary key default gen_random_uuid(), ticket_id uuid references public.saas_tickets(id) on delete cascade, author text not null check (author in ('customer','admin','system')), body text not null check (char_length(body) between 1 and 6000), internal boolean not null default false, created_at timestamptz not null default now());
create table public.saas_outbox (id bigserial primary key, site_id uuid, customer_id uuid, kind text not null, channel text not null, to_addr text not null, subject text not null default '', body text not null, dedupe text, status text not null default 'pending' check (status in ('pending','sent','failed','skipped')), error text, attempts int not null default 0, created_at timestamptz not null default now(), sent_at timestamptz);
create unique index saas_outbox_dedupe_uq on public.saas_outbox (site_id, kind, channel, dedupe) where dedupe is not null;
create table public.saas_ai_usage (id bigserial primary key, site_id uuid, kind text not null, ok boolean not null default true, at timestamptz not null default now(), units int not null default 1);

-- دوال الحي حرفياً
create function public._saas_touch() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create function public._saas_origin(o text) returns text language sql immutable as $$ select case when o ~* '^https?://[a-z0-9.-]+(:[0-9]+)?(/.*)?$' then lower(regexp_replace(o, '^(https?://[^/]+).*$', '\1')) else null end; $$;
create function public._saas_site_bi() returns trigger language plpgsql as $$
declare p public.saas_plans;
begin
  if new.plan is null then new.plan := 'public'; end if;
  select * into p from public.saas_plans where plan = new.plan;
  if found then
    new.ai_text_left := coalesce(new.ai_text_left, p.text_credits);
    new.ai_image_left := coalesce(new.ai_image_left, p.image_credits);
    if new.sub_ends_at is null and p.period_days is not null then new.sub_ends_at := now() + (p.period_days || ' days')::interval; end if;
  end if;
  return new;
end $$;
create function public._saas_site_bu() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'active' and new.activated_at is null then new.activated_at := now(); end if;
  if new.status = 'deleting' and new.deletion_at is null then new.deletion_at := now() + interval '14 days'; end if;
  if new.status <> 'deleting' and old.status = 'deleting' and new.status <> 'deleted' then new.deletion_at := null; end if;
  return new;
end $$;
create function public._saas_ticket_bu() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status in ('resolved', 'rejected') and old.status not in ('resolved', 'rejected') then new.resolved_at := now(); end if;
  if new.status not in ('resolved', 'rejected') and old.status in ('resolved', 'rejected') then new.resolved_at := null; end if;
  return new;
end $$;
create function public._saas_ticket_au() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare lbl jsonb := '{"new":"جديد","open":"قيد المعالجة","waiting":"بانتظار الزبون","resolved":"تم الحل","rejected":"مرفوض","low":"منخفضة","normal":"عادية","high":"عالية","urgent":"عاجلة"}'::jsonb;
begin
  if new.status is distinct from old.status then
    insert into public.saas_messages (ticket_id, author, body, internal) values (new.id, 'system', 'الحالة: ' || coalesce(lbl ->> old.status, old.status) || ' ← ' || coalesce(lbl ->> new.status, new.status), false);
  end if;
  if new.priority is distinct from old.priority then
    insert into public.saas_messages (ticket_id, author, body, internal) values (new.id, 'system', 'الأولوية: ' || coalesce(lbl ->> old.priority, old.priority) || ' ← ' || coalesce(lbl ->> new.priority, new.priority), true);
  end if;
  if new.assignee is distinct from old.assignee then
    insert into public.saas_messages (ticket_id, author, body, internal) values (new.id, 'system', 'المسؤول: ' || coalesce(new.assignee, 'بلا'), true);
  end if;
  return new;
end $$;
create function public._saas_fill(t text, s saas_sites, c saas_customers, v jsonb) returns text language plpgsql immutable as $$
declare r text := coalesce(t, '');
begin
  r := replace(r, '{site}', coalesce(s.name, ''));
  r := replace(r, '{name}', coalesce(c.name, 'عميلنا'));
  r := replace(r, '{url}', coalesce(s.origin, '') || case when s.origin is null then '' else '/admin.html' end);
  r := replace(r, '{days}', coalesce(v ->> 'days', ''));
  r := replace(r, '{date}', coalesce(v ->> 'date', ''));
  r := replace(r, '{reason}', coalesce(v ->> 'reason', ''));
  r := replace(r, '{plan}', coalesce(s.plan, ''));
  return r;
end $$;
create function public._saas_queue(s saas_sites, k text, dd text, v jsonb) returns integer language plpgsql security definer set search_path to 'public' as $$
declare c public.saas_customers; tpl jsonb; chs jsonb; cc text; ph text; n int := 0; r int; subj text; bdy text;
begin
  select * into c from public.saas_customers where id = s.customer_id;
  if c.id is null then return 0; end if;
  select value -> k into tpl from public.saas_settings where key = 'templates'; if tpl is null then return 0; end if;
  select coalesce(value -> 'channels', '["email","whatsapp"]'::jsonb), coalesce(value ->> 'country', '213') into chs, cc from public.saas_settings where key = 'notify';
  if chs is null then chs := '["email","whatsapp"]'::jsonb; cc := '213'; end if;
  subj := public._saas_fill(tpl ->> 'subject', s, c, v); bdy := public._saas_fill(tpl ->> 'body', s, c, v);
  if chs ? 'email' and coalesce(btrim(c.email), '') <> '' then
    insert into public.saas_outbox (site_id, customer_id, kind, channel, to_addr, subject, body, dedupe) values (s.id, c.id, k, 'email', btrim(c.email), subj, bdy, dd) on conflict do nothing;
    get diagnostics r = row_count; n := n + r;
  end if;
  ph := regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g');
  if ph like '00%' then ph := substr(ph, 3); elsif ph like '0%' then ph := cc || substr(ph, 2); end if;
  if chs ? 'whatsapp' and char_length(ph) >= 9 then
    insert into public.saas_outbox (site_id, customer_id, kind, channel, to_addr, subject, body, dedupe) values (s.id, c.id, k, 'whatsapp', ph, subj, bdy, dd) on conflict do nothing;
    get diagnostics r = row_count; n := n + r;
  end if;
  return n;
end $$;
-- زناد الإشعار: نسخة الحي الأصلية (قبل الإصلاح)
create function public._saas_site_notify() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k text; v jsonb;
begin
  if new.status is not distinct from old.status then return new; end if;
  v := jsonb_build_object('date', to_char(coalesce(new.deletion_at, now()), 'YYYY-MM-DD'), 'reason', case coalesce(new.closed_reason, '') when 'inactive' then 'لعدم الاستعمال خلال المدة المحددة' when 'expired' then 'لانتهاء الاشتراك' else 'بقرار إداري' end);
  k := case when new.status = 'suspended' then 'suspended' when new.status = 'active' and old.status = 'suspended' then 'reactivated' when new.status = 'deleting' then 'deleting' when new.status = 'deleted' then 'deleted' else null end;
  if k is not null then perform public._saas_queue(new, k, new.status || ':' || extract(epoch from now())::bigint, v); end if;
  return new;
end $$;
create function public._saas_deadline(s saas_sites) returns timestamptz language plpgsql stable set search_path to 'public' as $$
declare p public.saas_plans; d1 timestamptz; d timestamptz;
begin
  select * into p from public.saas_plans where plan = coalesce(s.plan, 'public');
  if p.inactive_days is not null then d1 := coalesce(s.last_seen, s.created_at) + (p.inactive_days || ' days')::interval; end if;
  d := case when d1 is null then s.sub_ends_at when s.sub_ends_at is null then d1 else least(d1, s.sub_ends_at) end;
  if d is not null and s.extended_until is not null then d := greatest(d, s.extended_until); end if;
  return d;
end $$;
create function public.saas_lifecycle_run() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s public.saas_sites; d timestamptz; dl int; w int; lc jsonb; wd jsonb; dw jsonb; susp int := 0; warned int := 0; queued int := 0; r int;
begin
  if not (public.is_saas_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin')) then raise exception 'unauthorized' using errcode = '42501'; end if;
  select value into lc from public.saas_settings where key = 'lifecycle'; lc := coalesce(lc, '{}'::jsonb);
  wd := coalesce(lc -> 'warn_days', '[7,3,1]'::jsonb); dw := coalesce(lc -> 'delete_warn_days', '[7,1]'::jsonb);
  for s in select * from public.saas_sites where status in ('active', 'provisioning') loop
    d := public._saas_deadline(s); continue when d is null;
    dl := ceil(extract(epoch from (d - now())) / 86400)::int;
    if d <= now() then
      update public.saas_sites set status = 'suspended', closed_reason = case when sub_ends_at is not null and sub_ends_at <= now() then 'expired' else 'inactive' end where id = s.id;
      susp := susp + 1;
    else
      select min(x::int) into w from jsonb_array_elements_text(wd) x where x::int >= dl;
      if w is not null then
        r := public._saas_queue(s, 'warn', 'w' || w || ':' || to_char(d, 'YYYY-MM-DD'), jsonb_build_object('days', dl, 'date', to_char(d, 'YYYY-MM-DD')));
        if r > 0 then warned := warned + 1; queued := queued + r; end if;
      end if;
    end if;
  end loop;
  for s in select * from public.saas_sites where status = 'deleting' and deletion_at is not null and deletion_at > now() loop
    dl := ceil(extract(epoch from (s.deletion_at - now())) / 86400)::int;
    select min(x::int) into w from jsonb_array_elements_text(dw) x where x::int >= dl;
    if w is not null then
      r := public._saas_queue(s, 'delwarn', 'w' || w || ':' || to_char(s.deletion_at, 'YYYY-MM-DD'), jsonb_build_object('days', dl, 'date', to_char(s.deletion_at, 'YYYY-MM-DD')));
      if r > 0 then queued := queued + r; end if;
    end if;
  end loop;
  insert into public.saas_settings (key, value) values ('lifecycle', lc || jsonb_build_object('last_run', now())) on conflict (key) do update set value = excluded.value, updated_at = now();
  return jsonb_build_object('suspended', susp, 'warned', warned, 'queued', queued);
end $$;
create function public.saas_ai_charge(p_token text, p_kind text) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s public.saas_sites; l int;
begin
  if p_kind not in ('text', 'image', 'video') then return jsonb_build_object('ok', false, 'reason', 'bad_kind'); end if;
  select * into s from public.saas_sites where api_token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_token'); end if;
  if s.status <> 'active' or s.api_mode <> 'shared' then return jsonb_build_object('ok', false, 'reason', 'suspended'); end if;
  if s.sub_ends_at is not null and s.sub_ends_at < now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  l := case p_kind when 'text' then s.ai_text_left when 'image' then s.ai_image_left else s.ai_video_left end;
  if l is not null and l <= 0 then return jsonb_build_object('ok', false, 'reason', 'no_credits'); end if;
  if l is not null then
    if p_kind = 'text' then update public.saas_sites set ai_text_left = ai_text_left - 1 where id = s.id;
    elsif p_kind = 'image' then update public.saas_sites set ai_image_left = ai_image_left - 1 where id = s.id;
    else update public.saas_sites set ai_video_left = ai_video_left - 1 where id = s.id; end if;
  end if;
  insert into public.saas_ai_usage (site_id, kind) values (s.id, p_kind);
  return jsonb_build_object('ok', true, 'left', case when l is null then null else l - 1 end);
end $$;
-- صلاحيات الحي: الدوال الحساسة مغلقة على anon/authenticated
revoke all on function public.saas_ai_charge(text,text), public._saas_queue(saas_sites,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.saas_lifecycle_run() from public, anon;
grant execute on function public.saas_lifecycle_run() to authenticated;

create trigger saas_customers_touch before update on public.saas_customers for each row execute function public._saas_touch();
create trigger saas_sites_bi before insert on public.saas_sites for each row execute function public._saas_site_bi();
create trigger saas_sites_bu before update on public.saas_sites for each row execute function public._saas_site_bu();
create trigger saas_sites_notify after update of status on public.saas_sites for each row execute function public._saas_site_notify();
create trigger saas_tickets_bu before update on public.saas_tickets for each row execute function public._saas_ticket_bu();
create trigger saas_tickets_au after update on public.saas_tickets for each row execute function public._saas_ticket_au();

alter table public.saas_customers enable row level security; alter table public.saas_sites enable row level security; alter table public.saas_tickets enable row level security; alter table public.saas_messages enable row level security; alter table public.saas_outbox enable row level security; alter table public.saas_ai_usage enable row level security;
create policy "saas admin all" on public.saas_customers for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_sites for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_tickets for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_messages for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_outbox for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin read" on public.saas_ai_usage for select to authenticated using (public.is_saas_admin());
grant usage on schema public, auth to anon, authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
-- بيانات الحي القائمة: عميل أليسوم + موقع + تذكرة (يجب ألا تتغير بعد التطبيق)
insert into auth.users (id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000aa','owner@alyssum.test',now());
insert into public.saas_admins values ('owner@alyssum.test');
insert into public.saas_customers (id,name,email,status,plan) values ('11111111-1111-1111-1111-111111111111','Alyssum','owner@alyssum.test','active','owner');   -- كما في الحي: باقة owner
insert into public.saas_sites (id,customer_id,name,origin,status,plan) values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','ALYSSUM','https://alyssumdz.com','active','owner');   -- كما في الحي: باقة owner
insert into public.saas_tickets (kind,subject,customer_id,site_id,status) values ('support','قديمة','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','open');
