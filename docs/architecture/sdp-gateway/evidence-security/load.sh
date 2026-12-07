#!/usr/bin/env bash
# يحمّل SQL المستودع (قراءة فقط من المستودع) إلى قاعدة محلية مؤقتة بترتيب الحزمة الموثّق + ruqya
R=/home/user/alyssumdz; D=/tmp/sdp-sec-pg; B=/usr/lib/postgresql/16/bin; SC=$(dirname "$0")
DB=${1:-prod}
P="$B/psql -h $D -p 55443 -U postgres -X -q -v ON_ERROR_STOP=1"
$B/psql -h $D -p 55443 -U postgres -X -q -c "drop database if exists $DB" -c "create database $DB" || exit 2
P="$P -d $DB"
$P -f $SC/00-setup.sql || { echo SETUP FAIL; exit 2; }
if [ "$DB" = beta ]; then
  FILES="platform/supabase/schema.sql platform/sql/schema.sql platform/supabase/roles.sql platform/supabase/hub.sql platform/supabase/editor.sql platform/supabase/experts.sql platform/supabase/pixabay-cache.sql platform/supabase/hardening-v01.sql platform/supabase/hardening-v01b.sql"
else
  FILES="platform/supabase/schema.sql platform/sql/schema.sql platform/supabase/roles.sql platform/supabase/hub.sql platform/supabase/editor.sql platform/supabase/experts.sql platform/supabase/pixabay-cache.sql platform/supabase/ruqya.sql platform/supabase/owner-inbox.sql platform/supabase/owner-inbox-ingest.sql platform/sql/ai-video.sql platform/sql/ai-video-units.sql platform/sql/carrier-fixes.sql platform/sql/ai-credits.sql platform/supabase/hardening-v01.sql platform/supabase/hardening-v01b.sql platform/supabase/ruqya.sql"
fi
for f in $FILES; do
  if out=$($P -f $R/$f 2>&1); then echo "OK   $f"; else echo "FAIL $f"; echo "$out" | head -5; fi
done
