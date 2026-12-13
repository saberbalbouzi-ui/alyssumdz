-- مخطط يطابق أعمدة قاعدة alyssumdz الحية (قراءة information_schema) + بدائل auth
create role anon nologin; create role authenticated nologin; create role authenticator login noinherit; grant anon, authenticated to authenticator;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('request.jwt.claim.email', true), 'sub', current_setting('request.jwt.claim.sub', true)) $$;
create table public.saas_admins (email text primary key);
create function public.is_saas_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists (select 1 from public.saas_admins where lower(email)=lower(coalesce(auth.jwt()->>'email',''))) $$;
create table public.saas_customers (id uuid primary key default gen_random_uuid(), name text, email text, phone text, plan text, status text default 'lead', notes text, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.saas_sites (id uuid primary key default gen_random_uuid(), customer_id uuid references public.saas_customers(id), name text, sub text, origin text unique, domain_mode text default 'platform', domain text, domain_status text default 'none', dns jsonb, status text default 'requested', plan text, deletion_at timestamptz, version text, last_seen timestamptz, notes text, created_at timestamptz default now(), updated_at timestamptz default now(), activated_at timestamptz, api_token text, host text, source text, services jsonb);
create unique index saas_sites_sub_uq on public.saas_sites (lower(sub)) where sub is not null and status <> 'deleted';
create table public.saas_tickets (id uuid primary key default gen_random_uuid(), num bigserial, kind text, status text default 'new', priority text default 'normal', subject text, body text, payload jsonb default '{}', site_id uuid references public.saas_sites(id), customer_id uuid references public.saas_customers(id), origin text, contact jsonb, assignee text, admin_read boolean default false, first_response_at timestamptz, resolved_at timestamptz, last_customer_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now());
create table public.saas_messages (id uuid primary key default gen_random_uuid(), ticket_id uuid references public.saas_tickets(id) on delete cascade, author text, body text, internal boolean default false, created_at timestamptz default now());
alter table public.saas_customers enable row level security; alter table public.saas_sites enable row level security; alter table public.saas_tickets enable row level security; alter table public.saas_messages enable row level security;
create policy "saas admin all" on public.saas_customers for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_sites for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_tickets for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
create policy "saas admin all" on public.saas_messages for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
grant usage on schema public, auth to anon, authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
-- بيانات «حية» موجودة مسبقاً: عميل أليسوم + موقعان + تذاكر (لا تتغير بعد التطبيق)
insert into auth.users (id,email,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000aa','owner@alyssum.test',now());
insert into public.saas_admins values ('owner@alyssum.test');
insert into public.saas_customers (id,name,email,status) values ('11111111-1111-1111-1111-111111111111','Alyssum','owner@alyssum.test','active');
insert into public.saas_sites (id,customer_id,name,origin,status) values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','ALYSSUM','https://alyssumdz.com','active');
insert into public.saas_tickets (kind,subject,customer_id,site_id,status) values ('support','قديمة','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','open');
