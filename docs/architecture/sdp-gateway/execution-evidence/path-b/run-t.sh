#!/usr/bin/env bash
# run-t.sh <db> <file.sql> : يشغّل ملف اختبار بدور authenticator (كما PostgREST) ويطبع أسطره
source "$(dirname "$0")/lib.sh"
$PGBIN/psql -h $PGDIR -p $PGPORT -X -U authenticator -d "$1" -v LIB="$EV/26-lib.sql" -v ON_ERROR_STOP=0 -f "$PB/$2" 2>&1
