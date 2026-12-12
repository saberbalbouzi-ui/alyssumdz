#!/usr/bin/env bash
# يشغّل ruqya-followup-test.sql على PostgreSQL 16 مؤقت (يُحذف بعد الانتهاء). لا اتصال بأي قاعدة حقيقية.
# الاستعمال: bash platform/supabase/tests/ruqya-followup-test.sh   (من جذر المستودع؛ يلزم root لأن initdb يرفض تشغيله، فيُنفَّذ بمستخدم postgres)
set -u
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; BIN=/usr/lib/postgresql/16/bin; D="$(mktemp -d)"; chown postgres "$D"; PORT=54329
cleanup(){ su postgres -c "$BIN/pg_ctl -D $D/data stop -m immediate >/dev/null 2>&1"; rm -rf "$D"; }; trap cleanup EXIT
su postgres -c "$BIN/initdb -D $D/data -A trust >/dev/null && $BIN/pg_ctl -D $D/data -o '-p $PORT -k $D -c listen_addresses=' -l $D/log -w start >/dev/null" || { echo "تعذّر تشغيل PostgreSQL"; exit 2; }
cd "$ROOT" && su postgres -c "$BIN/psql -h $D -p $PORT -d postgres -q -t -A -f ${1:-$ROOT/platform/supabase/tests/ruqya-followup-test.sql}" 2>&1 | grep -v "^SET$\|^$\|NOTICE"
exit ${PIPESTATUS[0]}
