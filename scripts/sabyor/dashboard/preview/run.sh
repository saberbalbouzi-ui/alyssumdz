#!/usr/bin/env bash
# يشغّل معاينة لوحة المدير العام محلياً: قاعدة PostgreSQL مبنية من ملفات المستودع + بوابة REST/GoTrue اختبارية (shim.py) + خادم ثابت.
# لا اتصال بأي خدمة حيّة. ينتج رابط المعاينة وبيانات دخول عشوائية لهذه الجولة (تُحفظ في ملف creds خارج المستودع).
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); R=$(cd "$HERE/../../../.." && pwd); W=${PREVIEW_DIR:-/tmp/sabyor-dash-preview}
SHIM_PORT=${SHIM_PORT:-55610}; WEB_PORT=${WEB_PORT:-8766}; PGB=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
# إيقاف تشغيل سابق (بمعرّفات العمليات المحفوظة فقط)
for f in shim.pid web.pid; do [ -f "$W/$f" ] && kill "$(cat "$W/$f")" 2>/dev/null || true; done
[ -d "$W/pg/data" ] && runuser -u postgres -- "$PGB/pg_ctl" -D "$W/pg/data" stop -m fast >/dev/null 2>&1 || true
mkdir -p "$W"; PGENV="$W/pg.env" PGDIR="$W/pg" bash "$HERE/mkdb.sh" >"$W/mkdb.log" 2>&1
grep -q "^== platform/supabase/admin-console.sql" "$W/mkdb.log" || { echo "فشل بناء القاعدة: $W/mkdb.log"; exit 1; }
"$PGB/psql" -h "$W/pg" -p 55601 -X -q -U postgres -d t -v ON_ERROR_STOP=1 -f "$HERE/seed.sql" >/dev/null
SECRET=$(python3 -c 'import secrets;print(secrets.token_hex(32))'); PW=$(python3 -c 'import secrets;print("T-"+secrets.token_urlsafe(9))')
python3 - "$W" "$PW" <<'PY'
import json, sys
w, pw = sys.argv[1:3]
json.dump({"admin@sabyor.test": {"id": "00000000-0000-4000-8000-0000000000a1", "password": pw, "meta": {}},
           "notadmin@sabyor.test": {"id": "00000000-0000-4000-8000-0000000000b1", "password": pw, "meta": {}}}, open(w + "/users.json", "w"))
PY
SABYOR_API_URL="http://127.0.0.1:$SHIM_PORT" SABYOR_ENV_LABEL="بيئة اختبار محلية — بيانات تجريبية، لا اتصال بالإنتاج" python3 "$R/scripts/sabyor/build.py" --out "$W/site" >/dev/null
mkdir -p "$W/site/assets/brand" && cp "$R"/lp/saber-digital-pro/assets/brand/* "$W/site/assets/brand/"   # شعارات المعاينة (الإنتاج يحملها من الحزمة)
mkdir -p "$W/site/assets/img" && cp "$R"/lp/saber-digital-pro/assets/img/svc-*-480.webp "$W/site/assets/img/"   # صور بطاقات الكتالوج (الإنتاج يحملها من الحزمة)
SHIM_PORT=$SHIM_PORT SHIM_PG_SOCK="$W/pg/.s.PGSQL.55601" SHIM_JWT_SECRET=$SECRET SHIM_USERS="$W/users.json" setsid nohup python3 "$HERE/shim.py" >"$W/shim.log" 2>&1 </dev/null &
echo $! >"$W/shim.pid"
cd "$W/site"; setsid nohup python3 -m http.server "$WEB_PORT" --bind 127.0.0.1 >"$W/web.log" 2>&1 </dev/null &
echo $! >"$W/web.pid"; cd "$HERE"
umask 077; printf 'url=http://127.0.0.1:%s/dashboard/\nadmin=admin@sabyor.test\nnon_admin=notadmin@sabyor.test\npassword=%s\n' "$WEB_PORT" "$PW" >"$W/creds.txt"
echo "المعاينة: http://127.0.0.1:$WEB_PORT/dashboard/  — بيانات الدخول في $W/creds.txt"
