-- تجهيزات محلية تحاكي ما توفره Supabase (أدوار وauth.uid وجداول الحجوزات والحسابات). للاختبار فقط، لا تُطبَّق على قاعدة حقيقية.
create role anon nologin; create role authenticated nologin;
create schema auth; create schema extensions;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table public.orders (id text primary key, created_at timestamptz not null default now(), name text not null, phone text not null, items jsonb not null default '[]'::jsonb, status text not null default 'nouvelle', extra jsonb, wilaya text, commune text, dtype text, note text, ship_raw text, ship_at timestamptz);
create function public.is_admin() returns boolean language sql stable security definer as $$ select coalesce(auth.jwt() ->> 'email', '') = 'sheikh@test.local' $$;
create function public._rl_hit(k text, m int, w interval) returns void language sql as $$ select $$;
insert into public.orders (id, name, phone, items, status) values
  ('o-a', 'مريض أ', '0551110001', '[{"slug":"pack4","qty":1}]', 'confirmee'),
  ('o-b', 'مريض ب', '0551110002', '[{"slug":"massage-oil","qty":1},{"slug":"pack13","qty":1},{"slug":"pack4","qty":1}]', 'nouvelle'),
  ('o-c', 'بلا باقة', '0551110003', '[{"slug":"massage-oil","qty":2}]', 'nouvelle'),
  ('o-d', 'ملغى', '0551110004', '[{"slug":"pack4","qty":1}]', 'annulee'),
  ('o-e', 'عناصر معطوبة', '0551110005', '{"x":1}', 'nouvelle');
insert into public.orders (id, name, phone, items, status, extra) values
  ('o-x', 'استبدال', '0551110006', '[{"slug":"pack4","qty":1}]', 'nouvelle', '{"🔄 الطلب الأصلي":"WS-1","🔄 استبدال":"x"}');
