#!/usr/bin/env bash
# هل إعادة تطبيق hardening-v01b.sql على القاعدة الكاملة تُنزِل دوالاً أحدث؟  (prod2 = نسخة من prod + v01b مرة ثانية)
SC=$(cd "$(dirname "$0")" && pwd); D=/tmp/sdp-sec-pg; B=/usr/lib/postgresql/16/bin; P="$B/psql -h $D -p 55443 -U postgres -X -q"
$P -c "drop database if exists prod2" -c "create database prod2 template prod" 2>/dev/null
$P -d prod2 -v ON_ERROR_STOP=1 -f /home/user/alyssumdz/platform/supabase/hardening-v01b.sql >/dev/null 2>&1
Q="select p.oid::regprocedure::text || ' | len=' || length(pg_get_functiondef(p.oid)) || ' | md5=' || md5(pg_get_functiondef(p.oid)) from pg_proc p where pronamespace in ('public'::regnamespace,'editor'::regnamespace) and prokind='f' order by 1"
$B/psql -h $D -p 55443 -U postgres -X -At -d prod -c "$Q" > $SC/defs-prod.txt
$B/psql -h $D -p 55443 -U postgres -X -At -d prod2 -c "$Q" > $SC/defs-prod2.txt
echo "الدوال التي تغيّر تعريفها بعد إعادة v01b (prod ← prod2):"
diff $SC/defs-prod.txt $SC/defs-prod2.txt | grep '^[<>]' | sed 's/ | md5=.*//' | sort
echo "(عدد الدوال المقارَنة: $(wc -l < $SC/defs-prod.txt))"
