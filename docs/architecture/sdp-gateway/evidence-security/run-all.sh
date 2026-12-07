#!/usr/bin/env bash
# تشغيل كامل قابل للإعادة على عنقود PostgreSQL محلي مؤقت (socket فقط، منفذ 55443). لا اتصال بأي خدمة حيّة.
set -u
SC=$(cd "$(dirname "$0")" && pwd); D=/tmp/sdp-sec-pg; B=/usr/lib/postgresql/16/bin
PG="$B/psql -h $D -p 55443 -X"
bash $SC/load.sh prod                                                   # 1) تحميل ملفات SQL كما هي من المستودع (قراءة فقط)
$PG -U postgres -d prod -q -v ON_ERROR_STOP=1 -f $SC/10-seed.sql > /dev/null && echo "seed OK"   # 2) بيانات اصطناعية
$PG -U postgres -d prod -q -v ON_ERROR_STOP=1 -f $SC/25-sectest.sql > /dev/null && echo "sectest OK"
$PG -U postgres -d prod -f $SC/20-inventory.sql > $SC/inventory-prod.txt 2>&1               # 3) الجرد من الكتالوج
$PG -U postgres -d prod -f $SC/21-views.sql > $SC/out-21-views.txt 2>&1
for t in 30-tables 32-insert 31-funcs 40-attacks; do                    # 4) الاختبارات بدور authenticator (كـPostgREST)
  $PG -U authenticator -d prod -f $SC/$t.sql > $SC/out-$t.txt 2>&1; echo "$t -> $(wc -l < $SC/out-$t.txt) سطراً"
done
node $SC/60-okpath.js > $SC/out-60-okpath.txt                           # 5) فحص regex لـhub
