#!/usr/bin/env bash
# يبني قاعدة معاينة محلية من ملفات المستودع الفعلية (لا من نسخة الاختبار): stub لـauth + schema.sql + portal.sql + portal-core.sql + tenancy-core.sql
set -u
R=$(cd "$(dirname "$0")/../../../.." && pwd); PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1); D=${PGDIR:-/tmp/dash-pg}; PORT=${PGPORT:-55601}
rm -rf $D; mkdir -p $D; chown postgres:postgres $D; chmod 700 $D
runuser -u postgres -- $PGBIN/initdb -D $D/data -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null
runuser -u postgres -- $PGBIN/pg_ctl -D $D/data -o "-p $PORT -k $D -c listen_addresses='' -c fsync=off" -l $D/log -w start >/dev/null
P="$PGBIN/psql -h $D -p $PORT -X -q -U postgres -At -v ON_ERROR_STOP=0"
$P -c "create database t" -d postgres
P="$P -d t"
$P <<'SQL'
create role anon nologin; create role authenticated nologin; create role authenticator login noinherit; create role service_role nologin bypassrls;
grant anon, authenticated, service_role to authenticator;
create schema auth; create schema storage; create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint);
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz, banned_until timestamptz, raw_user_meta_data jsonb default '{}', encrypted_password text);
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim', true), ''), nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
create function auth.role() returns text language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')::text $$;
grant usage on schema public, auth to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
SQL
for f in platform/sql/schema.sql platform/supabase/portal.sql platform/supabase/portal-core.sql platform/supabase/tenancy-core.sql platform/supabase/admin-console.sql platform/supabase/service-orders.sql; do
  echo "== $f"; $P -f $R/$f 2>&1 | grep -v "NOTICE\|^$" | head -8
done
echo "PORT=$PORT D=$D" > ${PGENV:-/tmp/sabyor-dash-preview.env}
