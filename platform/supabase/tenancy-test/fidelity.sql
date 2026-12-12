-- يقرّب مخطط الاختبار من Supabase الحي: دور service_role، صلاحيات افتراضية للدوال/الجداول، وclaim باسم role في auth.jwt().
create role service_role nologin bypassrls; grant service_role to authenticator;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select jsonb_build_object('email', current_setting('request.jwt.claim.email', true), 'sub', current_setting('request.jwt.claim.sub', true), 'role', current_setting('request.jwt.claim.role', true)) $$;
grant usage on schema public, auth to service_role;
grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role; grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
