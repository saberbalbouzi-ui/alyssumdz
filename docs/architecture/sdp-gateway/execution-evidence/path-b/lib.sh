#!/usr/bin/env bash
# مكتبة مشتركة: عنقود PostgreSQL 16 محلي مؤقت (socket فقط) — لا اتصال بأي خدمة حيّة. يُحذف في النهاية.
PB=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO=$(cd "$PB/../../../../.." && pwd)
EV="$REPO/docs/architecture/sdp-gateway/evidence-security"
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
PGPORT=${PGPORT:-55497}
PGDIR=${PGDIR:-/tmp/sdp-m0-pg}
PSQL="$PGBIN/psql -h $PGDIR -p $PGPORT -X -q"
pg_start() {
  rm -rf "$PGDIR"; mkdir -p "$PGDIR"; chown postgres:postgres "$PGDIR"; chmod 700 "$PGDIR"
  runuser -u postgres -- "$PGBIN/initdb" -D "$PGDIR/data" -A trust -U postgres >/dev/null || return 1
  runuser -u postgres -- "$PGBIN/pg_ctl" -D "$PGDIR/data" -o "-p $PGPORT -k $PGDIR -c listen_addresses='' -c fsync=off -c synchronous_commit=off" -l "$PGDIR/log" -w start >/dev/null || return 1
}
pg_stop() { [ -d "$PGDIR/data" ] && runuser -u postgres -- "$PGBIN/pg_ctl" -D "$PGDIR/data" -m immediate stop >/dev/null 2>&1; rm -rf "$PGDIR"; }
# يحمّل ملفات المستودع (قراءة فقط) إلى قاعدة $1 بالترتيب الموثَّق، ثم البذور الاصطناعية
load_base() {
  local DB=$1 f
  $PSQL -U postgres -c "drop database if exists $DB" -c "create database $DB" || return 2
  $PSQL -U postgres -d $DB -v ON_ERROR_STOP=1 -f "$EV/00-setup.sql" || return 2
  for f in platform/supabase/schema.sql platform/sql/schema.sql platform/supabase/roles.sql platform/supabase/hub.sql platform/supabase/editor.sql platform/supabase/experts.sql platform/supabase/pixabay-cache.sql platform/supabase/ruqya.sql platform/supabase/owner-inbox.sql platform/supabase/owner-inbox-ingest.sql platform/sql/ai-video.sql platform/sql/ai-video-units.sql platform/sql/carrier-fixes.sql platform/sql/ai-credits.sql platform/supabase/hardening-v01.sql platform/supabase/hardening-v01b.sql platform/supabase/ruqya.sql; do
    out=$($PSQL -U postgres -d $DB -v ON_ERROR_STOP=1 -f "$REPO/$f" 2>&1) || { echo "LOAD-FAIL $f: $(echo "$out"|head -3)"; return 3; }
  done
  $PSQL -U postgres -d $DB -v ON_ERROR_STOP=1 -f "$EV/10-seed.sql" >/dev/null || return 4
  $PSQL -U postgres -d $DB -v ON_ERROR_STOP=1 -f "$EV/25-sectest.sql" >/dev/null || return 4
}
