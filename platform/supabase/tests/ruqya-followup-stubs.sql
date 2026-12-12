-- تجهيزات محلية تحاكي ما توفره Supabase (أدوار وauth.uid وجداول الحجوزات والحسابات). للاختبار فقط، لا تُطبَّق على قاعدة حقيقية.
create role anon nologin; create role authenticated nologin;
create schema auth; create schema extensions;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table public.ruqya_bookings (id bigint generated always as identity primary key, day date not null default current_date, name text not null, phone text not null, commune text);
create table public.ruqya_portal_accounts (user_id uuid primary key, booking_id bigint not null references public.ruqya_bookings(id) on delete cascade, provider text);
create function public.is_admin() returns boolean language sql stable security definer as $$ select coalesce(auth.jwt() ->> 'email', '') = 'sheikh@test.local' $$;
create function public._rl_hit(k text, m int, w interval) returns void language sql as $$ select $$;
insert into public.ruqya_bookings (name, phone) values ('مريض أ', '0551110001'), ('مريض ب', '0551110002'), ('بلا حساب', '0551110003');
